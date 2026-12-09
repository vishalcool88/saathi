import { describe, expect, it } from "vitest";
import { placeOf, recordPlace } from "../src/lib/geo";

const req = (headers: Record<string, string>) => new Request("https://x.test", { headers });

describe("placeOf", () => {
  it("reads country and region", () => {
    expect(placeOf(req({ "cloudfront-viewer-country": "ca", "cloudfront-viewer-country-region": "bc" }))).toEqual({ country: "CA", region: "BC" });
  });
  it("falls back to unknown and rejects odd values", () => {
    expect(placeOf(req({}))).toEqual({ country: "unknown", region: "unknown" });
    expect(placeOf(req({ "cloudfront-viewer-country": "<script>", "cloudfront-viewer-country-region": "x".repeat(40) }))).toEqual({ country: "unknown", region: "unknown" });
  });
});

describe("recordPlace", () => {
  it("never throws when the table call fails", async () => {
    process.env.LIMITS_TABLE = "t";
    await expect(recordPlace(req({}), "turn", () => Promise.reject(new Error("down")))).resolves.toBeUndefined();
    delete process.env.LIMITS_TABLE;
  });
});
