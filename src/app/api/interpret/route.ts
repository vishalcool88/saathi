import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { PollyClient, SynthesizeSpeechCommand, type LanguageCode, type VoiceId } from "@aws-sdk/client-polly";
import { bedrockRegion, isCrossSite, modelId, speechRegion } from "@/lib/config";
import { cleanTranslation, parseRequest, systemPrompt } from "@/lib/interpret";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { recordPlace } from "@/lib/geo";
import { enforceLimit } from "@/lib/limits";
import { timed } from "@/lib/observe";

const MAX_SPOKEN_CHARS = 1500;

async function translate(text: string, from: LangCode, to: LangCode) {
  const client = new BedrockRuntimeClient({ region: bedrockRegion() });
  const result = await client.send(
    new ConverseCommand({
      modelId: modelId(),
      system: [{ text: systemPrompt(from, to) }],
      messages: [{ role: "user", content: [{ text: `<speech>${text}</speech>` }] }],
      inferenceConfig: { maxTokens: 800, temperature: 0 },
    }),
  );
  const translation = cleanTranslation(result.output?.message?.content?.map((c) => c.text ?? "").join("") ?? "");
  // A cut-off translation is worse than none: it can silently lose a date or amount.
  if (!translation || result.stopReason !== "end_turn") throw new Error("IncompleteTranslation");
  return translation;
}

async function speak(text: string, lang: LangCode) {
  const { voice, pollyCode } = LANGUAGES[lang];
  // Some languages (Punjabi) have no Polly voice: the translation is text only.
  if (!voice || !pollyCode) return null;
  const client = new PollyClient({ region: speechRegion() });
  const result = await client.send(
    new SynthesizeSpeechCommand({
      Text: text,
      VoiceId: voice as VoiceId,
      LanguageCode: pollyCode as LanguageCode,
      Engine: "neural",
      OutputFormat: "mp3",
    }),
  );
  const bytes = await result.AudioStream!.transformToByteArray();
  return Buffer.from(bytes).toString("base64");
}

export async function POST(request: Request) {
  const done = timed("interpret");
  if (isCrossSite(request)) {
    done("refused", 403);
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const parsed = parseRequest(await request.json().catch(() => null));
  if ("error" in parsed) {
    done("bad_request", 400);
    return Response.json(parsed, { status: 400 });
  }
  const seen = { from: parsed.from, to: parsed.to, chars: parsed.text.length };
  const refused = await enforceLimit(request, "turn", parsed.text.length);
  if (refused) {
    done(refused.status === 429 ? "limited" : "error", refused.status, seen);
    return refused;
  }
  await recordPlace(request, "turn");

  let translation: string;
  try {
    translation = await translate(parsed.text, parsed.from, parsed.to);
  } catch (error) {
    console.error("translate failed", (error as Error).name);
    done("translate_failed", 502, seen);
    return Response.json({ error: "Translation failed. Please repeat that or get a human interpreter." }, { status: 502 });
  }

  // A normal turn is far shorter. Skipping the voice for a runaway reply bounds its cost.
  const audio =
    translation.length > MAX_SPOKEN_CHARS
      ? null
      : await speak(translation, parsed.to).catch((error: Error) => {
          console.error("speech failed", error.name);
          return null;
        });
  const wantsVoice = Boolean(LANGUAGES[parsed.to].voice);
  done(wantsVoice && !audio ? "speech_failed" : "ok", 200, { ...seen, voice: Boolean(audio) });
  return Response.json({ translation, audio });
}
