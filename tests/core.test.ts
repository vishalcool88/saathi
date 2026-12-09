import { describe, expect, it } from "vitest";
import { MAX_CHARS, cleanTranslation, parseRequest, systemPrompt } from "../src/lib/interpret";
import { decodeMessage, encodeAudio } from "../src/lib/transcribeEvents";
import { presignTranscribeUrl } from "../src/lib/transcribeUrl";
import { EventStreamCodec } from "@smithy/eventstream-codec";
import { fromUtf8, toUtf8 } from "@smithy/util-utf8";

const codec = new EventStreamCodec(toUtf8, fromUtf8);
const message = (type: string, body: object) =>
  codec.encode({ headers: { ":message-type": { type: "string", value: type } }, body: fromUtf8(JSON.stringify(body)) });

describe("parseRequest", () => {
  it("accepts a Hindi turn and trims it", () => {
    expect(parseRequest({ text: " नमस्ते ", from: "hi", to: "en" })).toEqual({ text: "नमस्ते", from: "hi", to: "en" });
  });
  it.each([
    null,
    { text: "  ", from: "hi", to: "en" },
    { text: "x".repeat(MAX_CHARS + 1), from: "hi", to: "en" },
    { text: "hi", from: "en", to: "en" },
    { text: "hi", from: "en", to: "fr" },
    { text: "hi", from: "pa", to: "en" },
  ])("rejects bad input %#", (body) => {
    expect(parseRequest(body)).toHaveProperty("error");
  });
});

describe("systemPrompt", () => {
  it("carries the glossary and the target script", () => {
    const prompt = systemPrompt("en", "hi");
    expect(prompt).toContain("damage deposit");
    expect(prompt).toContain("Devanagari");
  });
});

describe("French", () => {
  it("pairs with Hindi in both directions", () => {
    expect(parseRequest({ text: "Bonjour", from: "fr", to: "hi" })).not.toHaveProperty("error");
    expect(parseRequest({ text: "नमस्ते", from: "hi", to: "fr" })).not.toHaveProperty("error");
  });
  it("uses the French glossary wording", () => {
    const prompt = systemPrompt("hi", "fr");
    expect(prompt).toContain('write "dépôt de garantie"');
    expect(prompt).not.toContain("सिक्योरिटी");
  });
});

describe("cleanTranslation", () => {
  it("removes echoed speech tags", () => {
    expect(cleanTranslation(" <speech>नमस्ते</speech>\n")).toBe("नमस्ते");
  });
});

describe("Transcribe wire format", () => {
  it("wraps audio in an AudioEvent", () => {
    const decoded = codec.decode(encodeAudio(new Uint8Array([1, 2])));
    expect(decoded.headers[":event-type"].value).toBe("AudioEvent");
    expect([...decoded.body]).toEqual([1, 2]);
  });
  it("reads partial results", () => {
    const body = { Transcript: { Results: [{ ResultId: "a", IsPartial: true, Alternatives: [{ Transcript: "कल" }] }] } };
    expect(decodeMessage(message("event", body))).toEqual([{ id: "a", text: "कल", partial: true }]);
  });
  it("throws on a service exception", () => {
    expect(() => decodeMessage(message("exception", { Message: "denied" }))).toThrow("denied");
  });
});

describe("presignTranscribeUrl", () => {
  it("signs a short-lived WebSocket URL without exposing the secret", async () => {
    const url = new URL(
      await presignTranscribeUrl({
        region: "us-east-1",
        languageCode: "hi-IN",
        sampleRate: 16000,
        credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "not-a-real-secret" },
      }),
    );
    expect(url.protocol).toBe("wss:");
    expect(url.host).toBe("transcribestreaming.us-east-1.amazonaws.com:8443");
    expect(url.searchParams.get("language-code")).toBe("hi-IN");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(url.href).not.toContain("not-a-real-secret");
  });
});
