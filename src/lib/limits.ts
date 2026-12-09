// Server-side only. Caps how much the public app can spend on AWS.
// Counters live in DynamoDB so every server instance shares them.
import { createHash } from "node:crypto";
import { DynamoDBClient, TransactWriteItemsCommand } from "@aws-sdk/client-dynamodb";
import { speechRegion } from "./config";

export type Action = "turn" | "speech";

export const LIMITS: Record<Action, { minute: number; day: number; everyone: number }> = {
  /** A translation, with its spoken reply. */
  turn: { minute: 15, day: 100, everyone: 1000 },
  /** A microphone session. */
  speech: { minute: 10, day: 60, everyone: 200 },
};

/** Total the deployed app may spend, ever. Set below the $50 AWS credit to leave a margin. */
const spendCapUsd = () => Number(process.env.SPEND_CAP_USD ?? 40);

/** Estimated cost of one request in millionths of a dollar, rounded up on purpose. */
export function estimateCost(action: Action, characters = 0): number {
  if (action === "speech") return 10_000; // a full 60 seconds of Transcribe at $0.01 a minute
  // Translation, plus a Polly neural voice at $16 per million characters for a reply up to twice as long.
  return 100 + 16 * Math.min(1500, characters * 2);
}

const MESSAGES = [
  "Too many requests. Please wait a minute.",
  "You've reached today's limit for this demo. Please come back tomorrow.",
  "This demo has reached its limit for today. Please come back tomorrow.",
  "This demo has used up its budget and is paused.",
];

/** CloudFront sets this header itself, so a visitor cannot fake it. */
export function visitorAddress(request: Request): string {
  const header = request.headers.get("cloudfront-viewer-address") ?? "";
  const address = header.slice(0, header.lastIndexOf(":")).replace(/[[\]]/g, "");
  if (!address) return "unknown";
  if (!address.includes(":")) return address;
  // One household or phone usually holds a whole IPv6 /64, so count it as one visitor.
  const [head, tail] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(gap).fill("0"), ...right].slice(0, 4).join(":");
}

export function counters(action: Action, address: string, now: Date) {
  const iso = now.toISOString();
  const day = iso.slice(0, 10);
  const minute = iso.slice(0, 16);
  // Stored hashed, and different each day, so the table holds no addresses.
  const visitor = createHash("sha256").update(`${day}|${address}`).digest("hex").slice(0, 24);
  const limit = LIMITS[action];
  return [
    { key: `${action}#visitor#${visitor}#${minute}`, max: limit.minute },
    { key: `${action}#visitor#${visitor}#${day}`, max: limit.day },
    { key: `${action}#everyone#${day}`, max: limit.everyone },
  ];
}

let client: DynamoDBClient | undefined;

/** Counts this request. Returns a response to send instead if it must be refused. */
export async function enforceLimit(
  request: Request,
  action: Action,
  characters = 0,
  send = (command: TransactWriteItemsCommand): Promise<unknown> =>
    (client ??= new DynamoDBClient({ region: speechRegion() })).send(command),
): Promise<Response | null> {
  const table = process.env.LIMITS_TABLE;
  const unavailable = () =>
    Response.json({ error: "The demo is temporarily unavailable. Please try again." }, { status: 503 });
  if (!table) {
    // Local development runs without limits. A deployed app without them stays closed.
    if (process.env.NODE_ENV !== "production") return null;
    console.error("LIMITS_TABLE is not set");
    return unavailable();
  }

  const now = new Date();
  const expires = String(Math.floor(now.getTime() / 1000) + 2 * 24 * 60 * 60);
  const cost = estimateCost(action, characters);
  const cap = Math.round(spendCapUsd() * 1_000_000);
  if (!Number.isFinite(cap) || cost > cap) return Response.json({ error: MESSAGES[3] }, { status: 429 });
  // All four counters move together, so a refused request uses up nobody's allowance.
  const command = new TransactWriteItemsCommand({
    TransactItems: [
      ...counters(action, visitorAddress(request), now).map(({ key, max }) => ({
        Update: {
          TableName: table,
          Key: { pk: { S: key } },
          UpdateExpression: "SET expires = :expires ADD used :one",
          ConditionExpression: "attribute_not_exists(used) OR used < :max",
          ExpressionAttributeValues: { ":one": { N: "1" }, ":max": { N: String(max) }, ":expires": { N: expires } },
        },
      })),
      {
        // Running total across all days. It has no expiry, so it is never reset.
        Update: {
          TableName: table,
          Key: { pk: { S: "spend#total" } },
          UpdateExpression: "ADD used :cost",
          ConditionExpression: "attribute_not_exists(used) OR used <= :room",
          ExpressionAttributeValues: { ":cost": { N: String(cost) }, ":room": { N: String(cap - cost) } },
        },
      },
    ],
  });

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await send(command);
      return null;
    } catch (error) {
      const { name, CancellationReasons } = error as Error & { CancellationReasons?: { Code?: string }[] };
      const full = CancellationReasons?.findLastIndex((r) => r.Code === "ConditionalCheckFailed") ?? -1;
      if (full >= 0) return Response.json({ error: MESSAGES[full] }, { status: 429 });
      const busy = CancellationReasons?.some((r) => r.Code === "TransactionConflict");
      if (!busy) {
        console.error("limit check failed", name);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
  return unavailable();
}
