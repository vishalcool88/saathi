"use client";

import { useRef, useState } from "react";
import { MAX_CHARS } from "@/lib/interpret";
import { LANGUAGES, LANGUAGE_LIST, NEWCOMER_LANGS, OFFICE_LANGS, isLang, isNewcomer, type LangCode } from "@/lib/languages";
import { listen, type Listener } from "@/lib/listen";
import { AccountBar, AccountProvider, SavedCalls } from "./Account";
import styles from "./page.module.css";

const MAX_LISTEN_MS = 60_000;

type Turn = { id: number; side: "a" | "b"; from: LangCode; to: LangCode; original: string; translation: string; audio: string | null };

const SIDES = {
  hi: { title: "आप · Newcomer", language: "हिन्दी", talk: "बोलें · Speak", stop: "रोकें · Done", type: "यहाँ लिखें", send: "भेजें" },
  pa: { title: "ਤੁਸੀਂ · Newcomer", language: "ਪੰਜਾਬੀ", talk: "ਬੋਲੋ · Speak", stop: "ਰੋਕੋ · Done", type: "ਇੱਥੇ ਲਿਖੋ", send: "ਭੇਜੋ" },
  en: { title: "Office", language: "English", talk: "Speak", stop: "Done", type: "Type here", send: "Send" },
  fr: { title: "Bureau", language: "Français", talk: "Parler", stop: "Terminé", type: "Écrivez ici", send: "Envoyer" },
} as const;

/** Words for each side. A language without its own set uses English words and its name. */
const GENERIC = { talk: "Speak", stop: "Done", type: "Type here", send: "Send" };
const wordsFor = (lang: LangCode) => (lang in SIDES ? SIDES[lang as keyof typeof SIDES] : { ...GENERIC, title: LANGUAGES[lang].name, language: LANGUAGES[lang].native });

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

const play = (audio: string) => new Audio(`data:audio/mp3;base64,${audio}`).play().catch(() => {});

export default function Home() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [active, setActive] = useState<LangCode | null>(null);
  const [phase, setPhase] = useState<"idle" | "connecting" | "listening" | "translating">("idle");
  const [partial, setPartial] = useState("");
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [advanced, setAdvanced] = useState(false);
  // The left card is the newcomer in the simple view. The right card is the office.
  const [langA, setLangA] = useState<LangCode>("hi");
  const [langB, setLangB] = useState<LangCode>("en");
  const listener = useRef<Listener | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = () => {
    clearTimeout(timeout.current);
    listener.current = null;
    setActive(null);
    setPartial("");
    setPhase("idle");
  };

  async function interpret(from: LangCode, text: string) {
    setActive(from);
    setPhase("translating");
    try {
      const side = from === langA ? "a" : "b";
      const to: LangCode = side === "a" ? langB : langA;
      const response = await fetch("/api/interpret", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, from, to }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setTurns((t) => [...t, { id: t.length, side, from, to, original: text, translation: data.translation, audio: data.audio }]);
      setDrafts((d) => ({ ...d, [from]: "" }));
      if (data.audio) void play(data.audio);
      else if (LANGUAGES[to].voice) setError("Translated, but the voice is unavailable. Please read the text.");
    } catch (e) {
      // Keep the words so the speaker can retry without repeating them.
      setDrafts((d) => ({ ...d, [from]: text.slice(0, MAX_CHARS) }));
      setError((e as Error).message || "Something went wrong.");
    }
    reset();
  }

  async function finish(lang: LangCode) {
    const current = listener.current;
    if (!current) return;
    listener.current = null;
    clearTimeout(timeout.current);
    setPhase("translating");
    const heard = await current.stop();
    if (heard) await interpret(lang, heard.slice(0, MAX_CHARS));
    else {
      reset();
      setError("I didn't hear anything. Please try again.");
    }
  }

  async function toggle(lang: LangCode) {
    setError("");
    if (listener.current) return finish(lang);
    setActive(lang);
    setPhase("connecting");
    try {
      listener.current = await listen(lang, setPartial, (message) => {
        setError(message);
        reset();
      });
      setPhase("listening");
      timeout.current = setTimeout(() => void finish(lang), MAX_LISTEN_MS);
    } catch (e) {
      reset();
      setError(
        (e as Error).name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in your browser, or type instead."
          : (e as Error).message,
      );
    }
  }

  return (
    <AccountProvider turns={turns} onNewCall={() => { setTurns([]); setDrafts({}); setError(""); }}>
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.topbar}><AccountBar /></div>
          <h1>Saathi <span lang="hi">साथी</span></h1>
          <p className={styles.tagline}>A companion on every call. Speak your language, be heard in theirs.</p>
          <div className={styles.chips}>
            <span>{advanced ? `${LANGUAGE_LIST.length} languages, any to any` : "Hindi · ਪੰਜਾਬੀ ↔ English · Français"}</span>
            <span>Not a replacement for a certified interpreter</span>
            <span>Prototype: use made-up details only</span>
          </div>
        </div>
      </header>
    <main className={styles.main}>

      <p role="alert" className={styles.error}>{error}</p>

      <label className={styles.advanced}>
        <input
          type="checkbox"
          checked={advanced}
          disabled={phase !== "idle"}
          onChange={(e) => {
            setError("");
            setAdvanced(e.target.checked);
            if (!e.target.checked) {
              if (!isNewcomer(langA)) setLangA("hi");
              if (!OFFICE_LANGS.includes(langB as "en" | "fr")) setLangB("en");
            }
          }}
        />
        <span>
          <strong>Advanced</strong>: choose any language to any other language
        </span>
      </label>
      {advanced && (
        <p className={styles.note}>
          Translation quality varies by language and has not been reviewed by speakers of each one. Languages marked “text only” have no spoken voice, so replies in them appear as text.
        </p>
      )}

      <div className={styles.sides}>
        {([[langA, "a"], [langB, "b"]] as const).map(([lang, which]) => {
          const side = wordsFor(lang);
          const mine = active === lang;
          const busy = phase !== "idle" && !(mine && phase === "listening");
          const other = which === "a" ? langB : langA;
          const choices = which === "a" ? NEWCOMER_LANGS : OFFICE_LANGS;
          const setLang = which === "a" ? setLangA : setLangB;
          const textOnly = !LANGUAGES[lang].voice;
          return (
            <section key={which} lang={lang} data-side={which === "a" ? "newcomer" : "office"} className={styles.side}>
              <div className={styles.heading}>
                <h2>{advanced ? `Person ${which.toUpperCase()}` : side.title} <span>{advanced ? "" : side.language}</span></h2>
                {advanced ? (
                  <select
                    aria-label={`Language for person ${which.toUpperCase()}`}
                    className={styles.picker}
                    value={lang}
                    disabled={phase !== "idle"}
                    onChange={(e) => {
                      if (isLang(e.target.value)) {
                        setError("");
                        setLang(e.target.value);
                      }
                    }}
                  >
                    {LANGUAGE_LIST.filter((l) => l.code !== other).map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} · {l.native}
                        {l.voice ? "" : " (text only)"}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div role="group" aria-label={which === "a" ? "Newcomer language" : "Office language"} className={styles.choice}>
                    {choices.map((code) => (
                      <button key={code} type="button" lang={code} aria-pressed={code === lang} disabled={phase !== "idle"} onClick={() => { setError(""); setLang(code); }}>
                        {code === "hi" ? "हिं" : code === "pa" ? "ਪੰ" : code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {advanced && <p className={styles.langName} lang={lang}>{LANGUAGES[lang].native}</p>}
              {textOnly && (
                <p className={styles.note}>
                  {LANGUAGES[lang].name} has no spoken voice, so replies to this side appear as text.
                  {lang === "pa" ? " Punjabi is in early testing and has not yet been reviewed by a Punjabi speaker." : ""}
                </p>
              )}
              <div className={styles.micWrap}>
                <button
                  className={`${styles.mic} ${mine && phase === "listening" ? styles.live : ""}`}
                  disabled={busy}
                  onClick={() => toggle(lang)}
                  aria-label={mine && phase === "listening" ? side.stop : side.talk}
                >
                  <MicIcon />
                </button>
                <span className={styles.micLabel}>{mine && phase === "listening" ? side.stop : side.talk}</span>
              </div>
              <p className={styles.partial} aria-live="polite">
                {mine && (phase === "connecting" ? "…" : phase === "translating" ? "Translating…" : partial)}
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setError("");
                  if ((drafts[lang] ?? "").trim()) void interpret(lang, drafts[lang]);
                }}
              >
                <input aria-label={side.type} placeholder={side.type} maxLength={MAX_CHARS} value={drafts[lang] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [lang]: e.target.value }))} />
                <button className={styles.send} disabled={phase !== "idle" || !(drafts[lang] ?? "").trim()}>{side.send}</button>
              </form>
            </section>
          );
        })}
      </div>

      <div className={styles.transcriptWrap}>
        {turns.length === 0 && (
          <p className={styles.empty}>Press a microphone and speak, or type a sentence. The translation appears here and is spoken aloud.</p>
        )}
        <ol className={styles.transcript} aria-label="Transcript">
          {turns.map((turn) => (
            <li key={turn.id} data-from={turn.side === "a" ? "newcomer" : "office"}>
              <p lang={turn.from} className={styles.original}>{turn.original}</p>
              <p lang={turn.to} className={styles.translation}>{turn.translation}</p>
              {turn.audio && <button className={styles.play} onClick={() => play(turn.audio!)}>▶ Play</button>}
            </li>
          ))}
        </ol>
      </div>

      <SavedCalls />
    </main>
    </AccountProvider>
  );
}
