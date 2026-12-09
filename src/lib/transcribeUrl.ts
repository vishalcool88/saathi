// Server-side only: signs a short-lived URL so the browser can stream audio to Transcribe itself.
import { Sha256 } from "@aws-crypto/sha256-js";
import { formatUrl } from "@aws-sdk/util-format-url";
import { HttpRequest } from "@smithy/protocol-http";
import { SignatureV4 } from "@smithy/signature-v4";
import type { AwsCredentialIdentity, Provider } from "@smithy/types";

export async function presignTranscribeUrl(options: {
  region: string;
  languageCode: string;
  sampleRate: number;
  credentials: AwsCredentialIdentity | Provider<AwsCredentialIdentity>;
}): Promise<string> {
  const hostname = `transcribestreaming.${options.region}.amazonaws.com`;
  const signer = new SignatureV4({
    service: "transcribe",
    region: options.region,
    credentials: options.credentials,
    sha256: Sha256,
  });
  const request = new HttpRequest({
    method: "GET",
    protocol: "wss:",
    hostname,
    port: 8443,
    path: "/stream-transcription-websocket",
    headers: { host: `${hostname}:8443` },
    query: {
      "language-code": options.languageCode,
      "media-encoding": "pcm",
      "sample-rate": String(options.sampleRate),
    },
  });
  return formatUrl(await signer.presign(request, { expiresIn: 60 }));
}
