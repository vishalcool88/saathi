// Server-side only. Counts requests per country and region per day. It stores no addresses and nothing per visitor.
import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { speechRegion } from "./config";

/** CloudFront sets these headers itself. They give a coarse place, never a city. */
export function placeOf(request: Request): { country: string; region: string } {
  const clean = (value: string | null, pattern: RegExp) => {
    const text = (value ?? "").trim().toUpperCase();
    return pattern.test(text) ? text : "unknown";
  };
  return {
    country: clean(request.headers.get("cloudfront-viewer-country"), /^[A-Z]{2}$/),
    region: clean(request.headers.get("cloudfront-viewer-country-region"), /^[A-Z0-9]{1,3}$/),
  };
}

let client: DynamoDBClient | undefined;

/** Best effort: a failure here must never block a request. */
export async function recordPlace(
  request: Request,
  action: "turn" | "speech",
  send = (command: UpdateItemCommand): Promise<unknown> =>
    (client ??= new DynamoDBClient({ region: speechRegion() })).send(command),
): Promise<void> {
  const table = process.env.LIMITS_TABLE;
  if (!table) return;
  try {
    const now = new Date();
    const { country, region } = placeOf(request);
    await send(
      new UpdateItemCommand({
        TableName: table,
        Key: { pk: { S: `geo#${now.toISOString().slice(0, 10)}#${country}#${region}#${action}` } },
        UpdateExpression: "SET expires = :expires ADD n :one",
        ExpressionAttributeValues: {
          ":one": { N: "1" },
          ":expires": { N: String(Math.floor(now.getTime() / 1000) + 120 * 24 * 60 * 60) },
        },
      }),
    );
  } catch {
    console.error("place count failed");
  }
}
