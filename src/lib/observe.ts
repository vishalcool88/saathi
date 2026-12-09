// Server-side only. One JSON line per request for CloudWatch.
// It records what happened and how long it took. It never records what anyone said.
export type Outcome = "ok" | "refused" | "limited" | "bad_request" | "translate_failed" | "speech_failed" | "error";

export function logRequest(fields: {
  route: "interpret" | "transcribe-url";
  outcome: Outcome;
  status: number;
  ms: number;
  from?: string;
  to?: string;
  /** Length only, never the words. */
  chars?: number;
  voice?: boolean;
}): void {
  console.log(JSON.stringify({ event: "saathi_request", ...fields }));
}

/** Times a request and logs it once. */
export function timed(route: "interpret" | "transcribe-url") {
  const start = Date.now();
  return (outcome: Outcome, status: number, extra: { from?: string; to?: string; chars?: number; voice?: boolean } = {}) =>
    logRequest({ route, outcome, status, ms: Date.now() - start, ...extra });
}
