export type LangCode = "hi" | "en" | "fr";
/** Languages the office side can choose. The newcomer side is Hindi. */
export type OfficeLang = Exclude<LangCode, "hi">;
export const OFFICE_LANGS: OfficeLang[] = ["en", "fr"];

export const LANGUAGES: Record<
  LangCode,
  { name: string; transcribe: string; voice: "Kajal" | "Joanna" | "Gabrielle"; pollyCode: "hi-IN" | "en-US" | "fr-CA" }
> = {
  hi: { name: "Hindi", transcribe: "hi-IN", voice: "Kajal", pollyCode: "hi-IN" },
  en: { name: "English", transcribe: "en-US", voice: "Joanna", pollyCode: "en-US" },
  fr: { name: "Canadian French", transcribe: "fr-CA", voice: "Gabrielle", pollyCode: "fr-CA" },
};

export const isLang = (value: unknown): value is LangCode => value === "hi" || value === "en" || value === "fr";
