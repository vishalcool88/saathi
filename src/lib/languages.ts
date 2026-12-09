export type LangCode = "hi" | "pa" | "en" | "fr";
/** Languages the newcomer can speak. */
export type NewcomerLang = "hi" | "pa";
export const NEWCOMER_LANGS: NewcomerLang[] = ["hi", "pa"];
/** Languages the office side can choose. */
export type OfficeLang = Exclude<LangCode, NewcomerLang>;
export const OFFICE_LANGS: OfficeLang[] = ["en", "fr"];

export const LANGUAGES: Record<
  LangCode,
  {
    name: string;
    transcribe: string;
    /** Null where Amazon Polly has no voice: the translation is shown as text only. */
    voice: "Kajal" | "Joanna" | "Gabrielle" | null;
    pollyCode: "hi-IN" | "en-US" | "fr-CA" | null;
  }
> = {
  hi: { name: "Hindi", transcribe: "hi-IN", voice: "Kajal", pollyCode: "hi-IN" },
  pa: { name: "Punjabi", transcribe: "pa-IN", voice: null, pollyCode: null },
  en: { name: "English", transcribe: "en-US", voice: "Joanna", pollyCode: "en-US" },
  fr: { name: "Canadian French", transcribe: "fr-CA", voice: "Gabrielle", pollyCode: "fr-CA" },
};

export const isLang = (value: unknown): value is LangCode => typeof value === "string" && value in LANGUAGES;
export const isNewcomer = (value: LangCode): value is NewcomerLang => value === "hi" || value === "pa";
