import { describe, expect, it } from "vitest";
import { toRow } from "../src/lib/calls";

const turn = { from: "fr" as const, to: "hi" as const, original: "Bonjour", translation: "नमस्ते" };

describe("toRow", () => {
  it("stores the words and the office language, never audio", () => {
    const row = toRow([{ ...turn, audio: "AAAA", id: 0 } as never]);
    expect(row).toEqual({ office_lang: "fr", turns: [turn] });
  });
  it("reads the office language from a Hindi turn too", () => {
    expect(toRow([{ ...turn, from: "hi", to: "en" }]).office_lang).toBe("en");
  });
});

describe("toRow in Advanced", () => {
  it("stores the second language when neither side is a newcomer language", () => {
    expect(toRow([{ from: "es", to: "ja", original: "Hola", translation: "こんにちは" }]).office_lang).toBe("ja");
  });
});
