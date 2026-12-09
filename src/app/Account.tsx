"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { backend } from "@/lib/backend";
import { toRow, type SavedCall, type SavedTurn } from "@/lib/calls";
import { LANGUAGES, isNewcomer } from "@/lib/languages";
import styles from "./page.module.css";

const UNREACHABLE = "Can't reach the account service. The interpreter still works.";

type Value = {
  email: string | null;
  calls: SavedCall[];
  message: string;
  busy: boolean;
  savedCount: number;
  deleting: number | null;
  turns: SavedTurn[];
  sign: (form: { email: string; password: string }, create: boolean) => Promise<boolean>;
  signOut: () => Promise<void>;
  save: () => Promise<void>;
  remove: (id: number) => Promise<void>;
  newCall: () => void;
};

const Context = createContext<Value | null>(null);
const useAccount = () => useContext(Context)!;

export function AccountProvider({ turns, onNewCall, children }: { turns: SavedTurn[]; onNewCall: () => void; children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [calls, setCalls] = useState<SavedCall[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [deleting, setDeleting] = useState<number | null>(null);

  const loadCalls = useCallback(async () => {
    if (!backend) return;
    const { data, error } = await backend.from("calls").select("id, office_lang, turns, created_at").order("created_at", { ascending: false }).limit(20);
    if (error) setMessage("Your saved calls could not be loaded.");
    else setCalls(data as SavedCall[]);
  }, []);

  useEffect(() => {
    void backend?.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      setEmail(data.session.user.email ?? "your account");
      void loadCalls();
    });
  }, [loadCalls]);

  const value: Value = {
    email, calls, message, busy, savedCount, deleting, turns,
    async sign(form, create) {
      if (!backend) return false;
      setBusy(true);
      setMessage("");
      const { error } = create
        ? await backend.auth.signUp.email({ ...form, name: form.email.split("@")[0] })
        : await backend.auth.signIn.email(form);
      let ok = false;
      if (error) setMessage(error.status ? (error.message ?? "That didn't work.") : UNREACHABLE);
      else {
        ok = true;
        setEmail(form.email);
        await loadCalls();
      }
      setBusy(false);
      return ok;
    },
    async signOut() {
      await backend?.auth.signOut();
      // A front-desk tablet is shared: leave nothing of this person on screen.
      setEmail(null);
      setCalls([]);
      setSavedCount(0);
      setMessage("");
      onNewCall();
    },
    async save() {
      if (!backend) return;
      setBusy(true);
      const { error } = await backend.from("calls").insert(toRow(turns));
      if (error) setMessage("This call could not be saved. Please try again.");
      else {
        setSavedCount(turns.length);
        setMessage("Call saved.");
        await loadCalls();
      }
      setBusy(false);
    },
    async remove(id) {
      if (!backend) return;
      const { error } = await backend.from("calls").delete().eq("id", id);
      setDeleting(null);
      if (error) setMessage("That call could not be deleted.");
      else await loadCalls();
    },
    newCall() {
      setSavedCount(0);
      setMessage("");
      onNewCall();
    },
  };
  const askDelete = (id: number) => setDeleting(id);
  return <Context.Provider value={{ ...value, remove: async (id) => (deleting === id ? value.remove(id) : askDelete(id)) }}>{children}</Context.Provider>;
}

/** Top right of the page. */
export function AccountBar() {
  const { email, busy, message, sign, signOut } = useAccount();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  if (!backend) return null;

  async function submit(event: FormEvent, create: boolean) {
    event.preventDefault();
    if (await sign(form, create)) {
      setForm({ email: "", password: "" });
      setOpen(false);
    }
  }

  if (email) {
    return (
      <div className={styles.accountBar}>
        <span className={styles.who}>{email}</span>
        <button type="button" className={styles.barButton} onClick={signOut}>Sign out</button>
      </div>
    );
  }
  return (
    <div className={styles.accountBar}>
      <button type="button" className={styles.barButton} aria-expanded={open} aria-controls="signin-panel" onClick={() => setOpen(!open)}>
        Sign in to save calls
      </button>
      {open && (
        <form id="signin-panel" className={styles.signinPanel} onSubmit={(event) => submit(event, false)}>
          <p className={styles.note}>Optional. The interpreter works without an account.</p>
          <input type="email" required aria-label="Email" placeholder="Email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input type="password" required minLength={10} aria-label="Password" placeholder="Password (10+ characters)" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <div className={styles.actions}>
            <button className={styles.send} disabled={busy}>Sign in</button>
            <button type="button" disabled={busy} onClick={(event) => event.currentTarget.form?.reportValidity() && submit(event, true)}>Create account</button>
          </div>
          <p role="status" className={styles.note}>{message}</p>
        </form>
      )}
    </div>
  );
}

/** Below the transcript: save the call and see saved calls. */
export function SavedCalls() {
  const { email, calls, message, busy, savedCount, deleting, turns, save, remove, newCall } = useAccount();
  if (!backend) return null;
  if (!email && turns.length === 0) return null;
  return (
    <section className={styles.account} aria-label="Saved calls">
      <div className={styles.actions}>
        {turns.length > 0 && <button type="button" onClick={newCall}>New call</button>}
        {email && turns.length > 0 && (
          <button type="button" className={styles.send} disabled={busy || savedCount === turns.length} onClick={save}>Save this call</button>
        )}
      </div>
      {!email && <p className={styles.note}>Sign in at the top right to save this call.</p>}
      {email && (
        <>
          <h2>Saved calls</h2>
          {calls.length === 0 && <p className={styles.note}>None yet.</p>}
          <ul className={styles.calls}>
            {calls.map((call) => (
              <li key={call.id}>
                <details>
                  <summary>
                    {new Date(call.created_at).toLocaleString()} · {LANGUAGES[call.turns.map((t) => t.from).find(isNewcomer) ?? "hi"].name} ↔ {call.office_lang === "fr" ? "French" : "English"} · {call.turns.length} {call.turns.length === 1 ? "turn" : "turns"}
                  </summary>
                  {call.turns.map((turn, index) => (
                    <div key={index}>
                      <p lang={turn.from}>{turn.original}</p>
                      <p lang={turn.to}><strong>{turn.translation}</strong></p>
                    </div>
                  ))}
                  <button type="button" onClick={() => remove(call.id)}>{deleting === call.id ? "Press again to delete" : "Delete"}</button>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
      <p role="status" className={styles.note}>{email ? message : ""}</p>
    </section>
  );
}
