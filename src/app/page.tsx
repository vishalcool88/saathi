"use client";

import { useRef, useState } from "react";
import { MAX_CHARS } from "@/lib/interpret";
import { LANGUAGES, NEWCOMER_LANGS, OFFICE_LANGS, isNewcomer, type LangCode, type NewcomerLang, type OfficeLang } from "@/lib/languages";
import { listen, type Listener } from "@/lib/listen";
import { AccountBar, AccountProvider, SavedCalls } from "./Account";
import styles from "./page.module.css";

const MAX_LISTEN_MS = 60_000;

type Turn = { id: number; from: LangCode; to: LangCode; original: string; translation: string; audio: string | null };

const SIDES = {
  hi: { title: "आप · Newcomer", language: "हिन्दी", talk: "बोलें · Speak", stop: "रोकें · Done", type: "यहाँ लिखें", send: "भेजें" },
  pa: { title: "ਤੁਸੀਂ · Newcomer", language: "ਪੰਜਾਬੀ", talk: "ਬੋਲੋ · Speak", stop: "ਰੋਕੋ · Done", type: "ਇੱਥੇ ਲਿਖੋ", send: "ਭੇਜੋ" },
  en: { title: "Office", language: "English", talk: "Speak", stop: "Done", type: "Type here", send: "Send" },
  fr: { title: "Bureau", language: "Français", talk: "Parler", stop: "Terminé", type: "Écrivez ici", send: "Envoyer" },
} as const;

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
  const [drafts, setDrafts] = useState({ hi: "", pa: "", en: "", fr: "" });
  const [officeLang, setOfficeLang] = useState<OfficeLang>("en");
  const [newcomerLang, setNewcomerLang] = useState<NewcomerLang>("hi");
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
      const to: LangCode = isNewcomer(from) ? officeLang : newcomerLang;
      const response = await fetch("/api/interpret", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, from, to }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setTurns((t) => [...t, { id: t.length, from, to, original: text, translation: data.translation, audio: data.audio }]);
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
    <AccountProvider turns={turns} onNewCall={() => { setTurns([]); setDrafts({ hi: "", pa: "", en: "", fr: "" }); setError(""); }}>
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.topbar}><AccountBar /></div>
          <h1>Saathi <span lang="hi">साथी</span></h1>
          <p className={styles.tagline}>A companion on every call. Speak your language, be heard in theirs.</p>
          <div className={styles.chips}>
            <span>Hindi · ਪੰਜਾਬੀ ↔ English · Français</span>
            <span>Not a replacement for a certified interpreter</span>
            <span>Prototype: use made-up details only</span>
          </div>
        </div>
      </header>
    <main className={styles.main}>

      <p role="alert" className={styles.error}>{error}</p>

      <div className={styles.sides}>
        {([newcomerLang, officeLang] as const).map((lang) => {
          const side = SIDES[lang];
          const mine = active === lang;
          const busy = phase !== "idle" && !(mine && phase === "listening");
          return (
            <section key={isNewcomer(lang) ? "newcomer" : "office"} lang={lang} data-side={isNewcomer(lang) ? "newcomer" : "office"} className={styles.side}>
              <div className={styles.heading}>
                <h2>{side.title} <span>{side.language}</span></h2>
                {isNewcomer(lang) ? (
                  <div role="group" aria-label="Newcomer language" className={styles.choice}>
                    {NEWCOMER_LANGS.map((code) => (
                      <button key={code} type="button" lang={code} aria-pressed={code === newcomerLang} disabled={phase !== "idle"} onClick={() => { setError(""); setNewcomerLang(code); }}>
                        {code === "hi" ? "हिं" : "ਪੰ"}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div role="group" aria-label="Office language" className={styles.choice}>
                    {OFFICE_LANGS.map((code) => (
                      <button key={code} type="button" lang={code} aria-pressed={code === officeLang} disabled={phase !== "idle"} onClick={() => { setError(""); setOfficeLang(code); }}>
                        {code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {lang === "pa" && (
                <p className={styles.note}>Punjabi is in early testing: replies to you appear as text and are not spoken, and a Punjabi speaker has not yet reviewed the translations.</p>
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
                  if (drafts[lang].trim()) void interpret(lang, drafts[lang]);
                }}
              >
                <input aria-label={side.type} placeholder={side.type} maxLength={MAX_CHARS} value={drafts[lang]} onChange={(e) => setDrafts((d) => ({ ...d, [lang]: e.target.value }))} />
                <button className={styles.send} disabled={phase !== "idle" || !drafts[lang].trim()}>{side.send}</button>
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
            <li key={turn.id} data-from={isNewcomer(turn.from) ? "newcomer" : "office"}>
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
