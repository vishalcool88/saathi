import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { isCrossSite, speechRegion } from "@/lib/config";
import { LANGUAGES, isLang } from "@/lib/languages";
import { recordPlace } from "@/lib/geo";
import { enforceLimit } from "@/lib/limits";
import { timed } from "@/lib/observe";
import { presignTranscribeUrl } from "@/lib/transcribeUrl";

export async function POST(request: Request) {
  const done = timed("transcribe-url");
  if (isCrossSite(request)) {
    done("refused", 403);
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const { lang, sampleRate } = await request.json().catch(() => ({}));
  if (!isLang(lang) || !Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 48000) {
    done("bad_request", 400);
    return Response.json({ error: "Unsupported language or sample rate." }, { status: 400 });
  }
  const refused = await enforceLimit(request, "speech");
  if (refused) {
    done(refused.status === 429 ? "limited" : "error", refused.status, { from: lang });
    return refused;
  }
  await recordPlace(request, "speech");
  try {
    const url = await presignTranscribeUrl({
      region: speechRegion(),
      languageCode: LANGUAGES[lang].transcribe,
      sampleRate,
      credentials: fromNodeProviderChain(),
    });
    done("ok", 200, { from: lang });
    return Response.json({ url });
  } catch (error) {
    console.error("transcribe-url failed", (error as Error).name);
    done("error", 502, { from: lang });
    return Response.json({ error: "Speech recognition is unavailable. You can type instead." }, { status: 502 });
  }
}
