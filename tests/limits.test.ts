import { afterEach, describe, expect, it, vi } from "vitest";
import { LIMITS, counters, enforceLimit, estimateCost, visitorAddress } from "../src/lib/limits";

const from = (address?: string) =>
  new Request("http://x", { headers: address ? { "cloudfront-viewer-address": address } : {} });
const cancelled = (...codes: string[]) =>
  Object.assign(new Error("cancelled"), { CancellationReasons: codes.map((Code) => ({ Code })) });

afterEach(() => vi.unstubAllEnvs());

describe("visitorAddress", () => {
  it("drops the port", () => expect(visitorAddress(from("203.0.113.7:5123"))).toBe("203.0.113.7"));
  it("groups an IPv6 /64", () => {
    expect(visitorAddress(from("2001:db8:1:2:aaaa:bbbb:cccc:dddd:443"))).toBe("2001:db8:1:2");
    expect(visitorAddress(from("2001:db8:1:2::9:443"))).toBe("2001:db8:1:2");
  });
  it("ignores a visitor's own forwarded header", () => {
    expect(visitorAddress(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4" } }))).toBe("unknown");
  });
});

describe("counters", () => {
  it("never stores the address", () => {
    const keys = counters("turn", "203.0.113.7", new Date("2026-12-09T10:11:12Z")).map((c) => c.key);
    expect(keys.join()).not.toContain("203.0.113.7");
    expect(keys[2]).toBe("turn#everyone#2026-12-09");
  });
});

describe("enforceLimit", () => {
  const deployed = () => vi.stubEnv("LIMITS_TABLE", "t");

  it("allows a request and counts all four limits at once", async () => {
    deployed();
    const send = vi.fn().mockResolvedValue({});
    expect(await enforceLimit(from("203.0.113.7:1"), "speech", 0, send)).toBeNull();
    expect(send.mock.calls[0][0].input.TransactItems).toHaveLength(4);
    expect(send.mock.calls[0][0].input.TransactItems[2].Update.ExpressionAttributeValues[":max"].N).toBe(
      String(LIMITS.speech.everyone),
    );
  });
  it.each([
    [["ConditionalCheckFailed", "None", "None"], "wait a minute"],
    [["None", "ConditionalCheckFailed", "None"], "You've reached today's limit"],
    [["ConditionalCheckFailed", "None", "ConditionalCheckFailed"], "This demo has reached"],
    [["None", "None", "None", "ConditionalCheckFailed"], "used up its budget"],
  ])("refuses with 429 when a counter is full %#", async (codes, message) => {
    deployed();
    const response = await enforceLimit(from(), "turn", 5, () => Promise.reject(cancelled(...codes)));
    expect(response?.status).toBe(429);
    expect((await response!.json()).error).toContain(message);
  });
  it("retries when counters collide", async () => {
    deployed();
    const send = vi.fn().mockRejectedValueOnce(cancelled("None", "None", "TransactionConflict")).mockResolvedValue({});
    expect(await enforceLimit(from(), "turn", 5, send)).toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("adds the estimated cost to a total that never expires", async () => {
    deployed();
    vi.stubEnv("SPEND_CAP_USD", "40");
    const send = vi.fn().mockResolvedValue({});
    await enforceLimit(from(), "speech", 0, send);
    const total = send.mock.calls[0][0].input.TransactItems[3].Update;
    expect(total.UpdateExpression).toBe("ADD used :cost");
    expect(total.ExpressionAttributeValues[":cost"].N).toBe(String(estimateCost("speech")));
    expect(total.ExpressionAttributeValues[":room"].N).toBe(String(40_000_000 - estimateCost("speech")));
  });
  it("stops everything once the cap is too small for the request", async () => {
    deployed();
    vi.stubEnv("SPEND_CAP_USD", "0");
    const send = vi.fn();
    expect((await enforceLimit(from(), "turn", 5, send))?.status).toBe(429);
    expect(send).not.toHaveBeenCalled();
  });
  it("stays closed if the table cannot be reached", async () => {
    deployed();
    const response = await enforceLimit(from(), "turn", 5, () => Promise.reject(new Error("down")));
    expect(response?.status).toBe(503);
  });
  it("stays closed when deployed without a table, and open in local development", async () => {
    vi.stubEnv("LIMITS_TABLE", "");
    vi.stubEnv("NODE_ENV", "production");
    expect((await enforceLimit(from(), "turn"))?.status).toBe(503);
    vi.stubEnv("NODE_ENV", "development");
    expect(await enforceLimit(from(), "turn")).toBeNull();
  });
});
