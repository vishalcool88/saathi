/** Every language the app can interpret. Each speech code and voice was checked against AWS on December 9, 2026. */
type Entry = {
  code: string;
  name: string;
  /** The language written in itself, for the picker. */
  native: string;
  /** Amazon Transcribe streaming language code. */
  transcribe: string;
  /** Amazon Polly neural voice. Null where there is none: the translation is shown as text only. */
  voice: string | null;
  pollyCode: string | null;
};

const CORE = [
  { code: "hi", name: "Hindi", native: "हिन्दी", transcribe: "hi-IN", voice: "Kajal", pollyCode: "hi-IN" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ", transcribe: "pa-IN", voice: null, pollyCode: null },
  { code: "en", name: "English", native: "English", transcribe: "en-US", voice: "Joanna", pollyCode: "en-US" },
  { code: "fr", name: "Canadian French", native: "Français", transcribe: "fr-CA", voice: "Gabrielle", pollyCode: "fr-CA" },
] as const satisfies readonly Entry[];

/** Offered only when the user turns on Advanced. */
const MORE = [
  { code: "ar", name: "Arabic", native: "العربية", transcribe: "ar-AE", voice: "Hala", pollyCode: "ar-AE" },
  { code: "yue", name: "Cantonese", native: "粵語", transcribe: "zh-HK", voice: "Hiujin", pollyCode: "yue-CN" },
  { code: "zh", name: "Mandarin Chinese", native: "普通话", transcribe: "zh-CN", voice: "Zhiyu", pollyCode: "cmn-CN" },
  { code: "cs", name: "Czech", native: "Čeština", transcribe: "cs-CZ", voice: "Jitka", pollyCode: "cs-CZ" },
  { code: "da", name: "Danish", native: "Dansk", transcribe: "da-DK", voice: "Sofie", pollyCode: "da-DK" },
  { code: "nl", name: "Dutch", native: "Nederlands", transcribe: "nl-NL", voice: "Laura", pollyCode: "nl-NL" },
  { code: "fi", name: "Finnish", native: "Suomi", transcribe: "fi-FI", voice: "Suvi", pollyCode: "fi-FI" },
  { code: "de", name: "German", native: "Deutsch", transcribe: "de-DE", voice: "Vicki", pollyCode: "de-DE" },
  { code: "it", name: "Italian", native: "Italiano", transcribe: "it-IT", voice: "Bianca", pollyCode: "it-IT" },
  { code: "ja", name: "Japanese", native: "日本語", transcribe: "ja-JP", voice: "Kazuha", pollyCode: "ja-JP" },
  { code: "ko", name: "Korean", native: "한국어", transcribe: "ko-KR", voice: "Seoyeon", pollyCode: "ko-KR" },
  { code: "no", name: "Norwegian", native: "Norsk", transcribe: "no-NO", voice: "Ida", pollyCode: "nb-NO" },
  { code: "pl", name: "Polish", native: "Polski", transcribe: "pl-PL", voice: "Ola", pollyCode: "pl-PL" },
  { code: "pt", name: "Portuguese", native: "Português", transcribe: "pt-BR", voice: "Camila", pollyCode: "pt-BR" },
  { code: "es", name: "Spanish", native: "Español", transcribe: "es-US", voice: "Lupe", pollyCode: "es-US" },
  { code: "sv", name: "Swedish", native: "Svenska", transcribe: "sv-SE", voice: "Elin", pollyCode: "sv-SE" },
  { code: "tr", name: "Turkish", native: "Türkçe", transcribe: "tr-TR", voice: "Burcu", pollyCode: "tr-TR" },
  { code: "ca", name: "Catalan", native: "Català", transcribe: "ca-ES", voice: "Arlet", pollyCode: "ca-ES" },
  { code: "ta", name: "Tamil", native: "தமிழ்", transcribe: "ta-IN", voice: null, pollyCode: null },
  { code: "te", name: "Telugu", native: "తెలుగు", transcribe: "te-IN", voice: null, pollyCode: null },
  { code: "bn", name: "Bengali", native: "বাংলা", transcribe: "bn-IN", voice: null, pollyCode: null },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી", transcribe: "gu-IN", voice: null, pollyCode: null },
  { code: "mr", name: "Marathi", native: "मराठी", transcribe: "mr-IN", voice: null, pollyCode: null },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", transcribe: "kn-IN", voice: null, pollyCode: null },
  { code: "ml", name: "Malayalam", native: "മലയാളം", transcribe: "ml-IN", voice: null, pollyCode: null },
  { code: "tl", name: "Tagalog (Filipino)", native: "Tagalog", transcribe: "tl-PH", voice: null, pollyCode: null },
  { code: "vi", name: "Vietnamese", native: "Tiếng Việt", transcribe: "vi-VN", voice: null, pollyCode: null },
  { code: "fa", name: "Farsi (Persian)", native: "فارسی", transcribe: "fa-IR", voice: null, pollyCode: null },
  { code: "uk", name: "Ukrainian", native: "Українська", transcribe: "uk-UA", voice: null, pollyCode: null },
  { code: "ru", name: "Russian", native: "Русский", transcribe: "ru-RU", voice: null, pollyCode: null },
  { code: "el", name: "Greek", native: "Ελληνικά", transcribe: "el-GR", voice: null, pollyCode: null },
  { code: "he", name: "Hebrew", native: "עברית", transcribe: "he-IL", voice: null, pollyCode: null },
  { code: "id", name: "Indonesian", native: "Bahasa Indonesia", transcribe: "id-ID", voice: null, pollyCode: null },
  { code: "th", name: "Thai", native: "ไทย", transcribe: "th-TH", voice: null, pollyCode: null },
  { code: "ro", name: "Romanian", native: "Română", transcribe: "ro-RO", voice: null, pollyCode: null },
  { code: "hu", name: "Hungarian", native: "Magyar", transcribe: "hu-HU", voice: null, pollyCode: null },
  { code: "bg", name: "Bulgarian", native: "Български", transcribe: "bg-BG", voice: null, pollyCode: null },
  { code: "hr", name: "Croatian", native: "Hrvatski", transcribe: "hr-HR", voice: null, pollyCode: null },
  { code: "sr", name: "Serbian", native: "Српски", transcribe: "sr-RS", voice: null, pollyCode: null },
  { code: "sk", name: "Slovak", native: "Slovenčina", transcribe: "sk-SK", voice: null, pollyCode: null },
  { code: "sl", name: "Slovenian", native: "Slovenščina", transcribe: "sl-SI", voice: null, pollyCode: null },
  { code: "ne", name: "Nepali", native: "नेपाली", transcribe: "ne-NP", voice: null, pollyCode: null },
  { code: "so", name: "Somali", native: "Soomaali", transcribe: "so-SO", voice: null, pollyCode: null },
  { code: "sw", name: "Swahili", native: "Kiswahili", transcribe: "sw-KE", voice: null, pollyCode: null },
  { code: "am", name: "Amharic", native: "አማርኛ", transcribe: "am-ET", voice: null, pollyCode: null },
  { code: "ps", name: "Pashto", native: "پښتو", transcribe: "ps-AF", voice: null, pollyCode: null },
  { code: "si", name: "Sinhala", native: "සිංහල", transcribe: "si-LK", voice: null, pollyCode: null },
] as const satisfies readonly Entry[];

export type LangCode = (typeof CORE)[number]["code"] | (typeof MORE)[number]["code"];
/** Languages the newcomer can speak in the simple view. */
export type NewcomerLang = "hi" | "pa";
export const NEWCOMER_LANGS: NewcomerLang[] = ["hi", "pa"];
/** Languages the office can choose in the simple view. */
export type OfficeLang = "en" | "fr";
export const OFFICE_LANGS: OfficeLang[] = ["en", "fr"];

export const LANGUAGES = Object.fromEntries([...CORE, ...MORE].map((entry) => [entry.code, entry as Entry])) as Record<LangCode, Entry>;
/** Sorted by name, for the Advanced pickers. */
export const LANGUAGE_LIST: Entry[] = Object.values(LANGUAGES).sort((a, b) => a.name.localeCompare(b.name));

export const isLang = (value: unknown): value is LangCode => typeof value === "string" && Object.hasOwn(LANGUAGES, value);
export const isNewcomer = (value: LangCode): value is NewcomerLang => value === "hi" || value === "pa";
