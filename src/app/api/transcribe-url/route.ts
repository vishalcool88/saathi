import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { isCrossSite, speechRegion } from "@/lib/config";
import { LANGUAGES, isLang } from "@/lib/languages";
import { recordPlace } from "@/lib/geo";
import { enforceLimit } from "@/lib/limits";
import { presignTranscribeUrl } from "@/lib/transcribeUrl";

export async function POST(request: Request) {
  if (isCrossSite(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { lang, sampleRate } = await request.json().catch(() => ({}));
  if (!isLang(lang) || !Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 48000) {
    return Response.json({ error: "Unsupported language or sample rate." }, { status: 400 });
  }
  const refused = await enforceLimit(request, "speech");
  if (refused) return refused;
  await recordPlace(request, "speech");
  try {
    const url = await presignTranscribeUrl({
      region: speechRegion(),
      languageCode: LANGUAGES[lang].transcribe,
      sampleRate,
      credentials: fromNodeProviderChain(),
    });
    return Response.json({ url });
  } catch (error) {
    console.error("transcribe-url failed", (error as Error).name);
    return Response.json({ error: "Speech recognition is unavailable. You can type instead." }, { status: 502 });
  }
}
