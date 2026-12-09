// Wire format of Transcribe's streaming WebSocket.
import { EventStreamCodec } from "@smithy/eventstream-codec";
import { fromUtf8, toUtf8 } from "@smithy/util-utf8";

const codec = new EventStreamCodec(toUtf8, fromUtf8);

export const encodeAudio = (chunk: Uint8Array) =>
  codec.encode({
    headers: {
      ":message-type": { type: "string", value: "event" },
      ":event-type": { type: "string", value: "AudioEvent" },
      ":content-type": { type: "string", value: "application/octet-stream" },
    },
    body: chunk,
  });

export type Segment = { id: string; text: string; partial: boolean };

export function decodeMessage(data: Uint8Array): Segment[] {
  const message = codec.decode(data);
  const body = JSON.parse(toUtf8(message.body) || "{}");
  if (message.headers[":message-type"]?.value !== "event") {
    throw new Error(body.Message ?? "Speech recognition stopped.");
  }
  type Result = { ResultId: string; IsPartial: boolean; Alternatives?: { Transcript: string }[] };
  return ((body.Transcript?.Results ?? []) as Result[]).map((r) => ({
    id: r.ResultId,
    text: r.Alternatives?.[0]?.Transcript ?? "",
    partial: r.IsPartial,
  }));
}
