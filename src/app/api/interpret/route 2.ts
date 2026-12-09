import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { bedrockRegion, isCrossSite, modelId, speechRegion } from "@/lib/config";
import { parseRequest, systemPrompt } from "@/lib/interpret";
import { LANGUAGES, type LangCode } from "@/lib/languages";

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
  const translation = result.output?.message?.content?.map((c) => c.text ?? "").join("").trim();
  // A cut-off translation is worse than none: it can silently lose a date or amount.
  if (!translation || result.stopReason !== "end_turn") throw new Error("IncompleteTranslation");
  return translation;
}

async function speak(text: string, lang: LangCode) {
  const client = new PollyClient({ region: speechRegion() });
  const { voice, pollyCode } = LANGUAGES[lang];
  const result = await client.send(
    new SynthesizeSpeechCommand({
      Text: text,
      VoiceId: voice,
      LanguageCode: pollyCode,
      Engine: "neural",
      OutputFormat: "mp3",
    }),
  );
  const bytes = await result.AudioStream!.transformToByteArray();
  return Buffer.from(bytes).toString("base64");
}

export async function POST(request: Request) {
  if (isCrossSite(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const parsed = parseRequest(await request.json().catch(() => null));
  if ("error" in parsed) return Response.json(parsed, { status: 400 });

  let translation: string;
  try {
    translation = await translate(parsed.text, parsed.from, parsed.to);
  } catch (error) {
    console.error("translate failed", (error as Error).name);
    return Response.json({ error: "Translation failed. Please repeat that or get a human interpreter." }, { status: 502 });
  }

  const audio = await speak(translation, parsed.to).catch((error: Error) => {
    console.error("speech failed", error.name);
    return null;
  });
  return Response.json({ translation, audio });
}
