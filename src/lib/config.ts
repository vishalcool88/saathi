// Server-side only.
export const speechRegion = () => process.env.SPEECH_REGION ?? "us-east-1";
export const bedrockRegion = () => process.env.BEDROCK_REGION ?? speechRegion();
export const modelId = () =>
  process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID ?? "us.amazon.nova-lite-v1:0";

/** Blocks other websites from spending this app's AWS budget. It is not sign-in. */
export const isCrossSite = (request: Request) => request.headers.get("sec-fetch-site") === "cross-site";
