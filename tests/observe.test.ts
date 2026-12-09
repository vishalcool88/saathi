import { afterEach, describe, expect, it, vi } from "vitest";
import { timed } from "../src/lib/observe";

afterEach(() => vi.restoreAllMocks());

describe("request logging", () => {
  it("writes one JSON line with timings and never the words", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    timed("interpret")("ok", 200, { from: "hi", to: "en", chars: 42, voice: true });
    expect(log).toHaveBeenCalledOnce();
    const line = JSON.parse(log.mock.calls[0][0] as string);
    expect(line).toMatchObject({ event: "saathi_request", route: "interpret", outcome: "ok", status: 200, from: "hi", to: "en", chars: 42, voice: true });
    expect(typeof line.ms).toBe("number");
    expect(Object.keys(line)).not.toContain("text");
  });
});
