"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { backend } from "@/lib/backend";
import { toRow, type SavedCall, type SavedTurn } from "@/lib/calls";
import styles from "./page.module.css";

const UNREACHABLE = "Can't reach the account service. The interpreter still works.";

export default function Account({ turns, onNewCall }: { turns: SavedTurn[]; onNewCall: () => void }) {
  const [email, setEmail] = useState<string | null>(null);
  const [form, setForm] = useState({ email: "", password: "" });
  const [calls, setCalls] = useState<SavedCall[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [deleting, setDeleting] = useState<number | null>(null);

  const loadCalls = useCallback(async () => {
    if (!backend) return;
    const { data, error } = await backend
      .from("calls")
      .select("id, office_lang, turns, created_at")
      .order("created_at", { ascending: false })
      .limit(20);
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

  if (!backend) return null;
  const client = backend;

  async function sign(event: FormEvent, create: boolean) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = create
      ? await client.auth.signUp.email({ ...form, name: form.email.split("@")[0] })
      : await client.auth.signIn.email(form);
    if (error) setMessage(error.status ? (error.message ?? "That didn't work.") : UNREACHABLE);
    else {
      setEmail(form.email);
      setForm({ email: "", password: "" });
      await loadCalls();
    }
    setBusy(false);
  }

  async function signOut() {
    await client.auth.signOut();
    // A front-desk tablet is shared: leave nothing of this person on screen.
    setEmail(null);
    setCalls([]);
    setSavedCount(0);
    setMessage("");
    onNewCall();
  }

  async function save() {
    setBusy(true);
    const { error } = await client.from("calls").insert(toRow(turns));
    if (error) setMessage("This call could not be saved. Please try again.");
    else {
      setSavedCount(turns.length);
      setMessage("Call saved.");
      await loadCalls();
    }
    setBusy(false);
  }

  async function remove(id: number) {
    const { error } = await client.from("calls").delete().eq("id", id);
    setDeleting(null);
    if (error) setMessage("That call could not be deleted.");
    else await loadCalls();
  }

  return (
    <section className={styles.account} aria-label="Account and saved calls">
      <div className={styles.actions}>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSavedCount(0);
              setMessage("");
              onNewCall();
            }}
          >
            New call
          </button>
        )}
        {email && turns.length > 0 && (
          <button type="button" disabled={busy || savedCount === turns.length} onClick={save}>
            Save this call
          </button>
        )}
      </div>

      {email ? (
        <>
          <p className={styles.note}>
            Signed in as {email} <button type="button" onClick={signOut}>Sign out</button>
          </p>
          <h2>Saved calls</h2>
          {calls.length === 0 && <p className={styles.note}>None yet.</p>}
          <ul className={styles.calls}>
            {calls.map((call) => (
              <li key={call.id}>
                <details>
                  <summary>
                    {new Date(call.created_at).toLocaleString()} · Hindi ↔ {call.office_lang === "fr" ? "French" : "English"} · {call.turns.length}{" "}
                    {call.turns.length === 1 ? "turn" : "turns"}
                  </summary>
                  {call.turns.map((turn, index) => (
                    <div key={index}>
                      <p lang={turn.from}>{turn.original}</p>
                      <p lang={turn.to}><strong>{turn.translation}</strong></p>
                    </div>
                  ))}
                  <button type="button" onClick={() => (deleting === call.id ? remove(call.id) : setDeleting(call.id))}>
                    {deleting === call.id ? "Press again to delete" : "Delete"}
                  </button>
                </details>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <details>
          <summary>Sign in to save calls (optional)</summary>
          <form className={styles.signin} onSubmit={(event) => sign(event, false)}>
            <input type="email" required aria-label="Email" placeholder="Email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input type="password" required minLength={10} aria-label="Password" placeholder="Password (10+ characters)" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button disabled={busy}>Sign in</button>
            <button type="button" disabled={busy} onClick={(event) => event.currentTarget.form?.reportValidity() && sign(event, true)}>
              Create account
            </button>
          </form>
        </details>
      )}
      <p role="status" className={styles.note}>{message}</p>
    </section>
  );
}
