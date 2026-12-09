import { describe, expect, it } from "vitest";
import { MAX_CHARS, cleanTranslation, parseRequest, systemPrompt } from "../src/lib/interpret";
import { LANGUAGES, LANGUAGE_LIST } from "../src/lib/languages";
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
    { text: "hi", from: "xx", to: "en" },
    { text: "hi", from: "xx", to: "hi" },
    { text: "hi", from: "constructor", to: "en" },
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
    expect(parseRequest({ text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", from: "pa", to: "en" })).not.toHaveProperty("error");
    expect(parseRequest({ text: "Hello", from: "fr", to: "pa" })).not.toHaveProperty("error");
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

describe("Punjabi", () => {
  it("writes Gurmukhi, with the glossary in Punjabi", () => {
    const prompt = systemPrompt("en", "pa");
    expect(prompt).toContain("Gurmukhi");
    expect(prompt).toContain("ਸਕਿਓਰਿਟੀ ਡਿਪਾਜ਼ਿਟ");
  });
  it("has no voice, so it is shown as text", () => {
    expect(LANGUAGES.pa.voice).toBeNull();
    expect(LANGUAGES.pa.transcribe).toBe("pa-IN");
  });
});

describe("Advanced: any language to any other", () => {
  it("accepts any two different languages", () => {
    expect(parseRequest({ text: "Hola", from: "es", to: "ja" })).not.toHaveProperty("error");
    expect(parseRequest({ text: "Hello", from: "en", to: "fr" })).not.toHaveProperty("error");
    expect(parseRequest({ text: "Hola", from: "es", to: "es" })).toHaveProperty("error");
  });
  it("gives every language a speech code, and a voice only where one was verified", () => {
    for (const language of LANGUAGE_LIST) {
      expect(language.transcribe).toMatch(/^[a-z]{2,3}-[A-Z]{2}$/);
      expect(Boolean(language.voice)).toBe(Boolean(language.pollyCode));
    }
    expect(LANGUAGE_LIST.length).toBeGreaterThan(40);
  });
  it("names the target language in the prompt", () => {
    expect(systemPrompt("es", "ja")).toContain("Japanese");
  });
});
