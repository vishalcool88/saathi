"use client";

import { useRef, useState } from "react";
import { MAX_CHARS } from "@/lib/interpret";
import { OFFICE_LANGS, type LangCode, type OfficeLang } from "@/lib/languages";
import { listen, type Listener } from "@/lib/listen";
import Account from "./Account";
import styles from "./page.module.css";

const MAX_LISTEN_MS = 60_000;

type Turn = { id: number; from: LangCode; to: LangCode; original: string; translation: string; audio: string | null };

const SIDES = {
  hi: { title: "आप · Newcomer", language: "हिन्दी", talk: "बोलें · Speak", stop: "रोकें · Done", type: "यहाँ लिखें", send: "भेजें" },
  en: { title: "Office", language: "English", talk: "Speak", stop: "Done", type: "Type here", send: "Send" },
  fr: { title: "Bureau", language: "Français", talk: "Parler", stop: "Terminé", type: "Écrivez ici", send: "Envoyer" },
} as const;

const play = (audio: string) => new Audio(`data:audio/mp3;base64,${audio}`).play().catch(() => {});

export default function Home() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [active, setActive] = useState<LangCode | null>(null);
  const [phase, setPhase] = useState<"idle" | "connecting" | "listening" | "translating">("idle");
  const [partial, setPartial] = useState("");
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState({ hi: "", en: "", fr: "" });
  const [officeLang, setOfficeLang] = useState<OfficeLang>("en");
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
      const to: LangCode = from === "hi" ? officeLang : "hi";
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
      else setError("Translated, but the voice is unavailable. Please read the text.");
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
    <main className={styles.main}>
      <header>
        <h1>Saathi · साथी</h1>
        <p>An AI interpreter for routine calls. Not a replacement for a certified medical or legal interpreter.</p>
        <p className={styles.note}>Prototype: use made-up names, numbers and appointments only.</p>
      </header>

      <p role="alert" className={styles.error}>{error}</p>

      <div className={styles.sides}>
        {(["hi", officeLang] as const).map((lang) => {
          const side = SIDES[lang];
          const mine = active === lang;
          const busy = phase !== "idle" && !(mine && phase === "listening");
          return (
            <section key={lang === "hi" ? "newcomer" : "office"} lang={lang} className={styles.side}>
              <div className={styles.heading}>
                <h2>{side.title} <span>{side.language}</span></h2>
                {lang !== "hi" && (
                  <div role="group" aria-label="Office language" className={styles.choice}>
                    {OFFICE_LANGS.map((code) => (
                      <button key={code} type="button" lang={code} aria-pressed={code === officeLang} disabled={phase !== "idle"} onClick={() => { setError(""); setOfficeLang(code); }}>
                        {code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button className={mine && phase === "listening" ? styles.recording : styles.talk} disabled={busy} onClick={() => toggle(lang)}>
                {mine && phase === "listening" ? side.stop : side.talk}
              </button>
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
                <button disabled={phase !== "idle" || !drafts[lang].trim()}>{side.send}</button>
              </form>
            </section>
          );
        })}
      </div>

      <ol className={styles.transcript} aria-label="Transcript">
        {turns.map((turn) => (
          <li key={turn.id} data-from={turn.from === "hi" ? "newcomer" : "office"}>
            <p lang={turn.from}>{turn.original}</p>
            <p lang={turn.to} className={styles.translation}>{turn.translation}</p>
            {turn.audio && <button onClick={() => play(turn.audio!)}>▶ Play</button>}
          </li>
        ))}
      </ol>

      <Account turns={turns} onNewCall={() => { setTurns([]); setDrafts({ hi: "", en: "", fr: "" }); setError(""); }} />
    </main>
  );
}
