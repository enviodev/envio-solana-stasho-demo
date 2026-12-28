// Saves what the page shows first to public/snapshot.json, so it opens at once
// and still has something to show when the API can't be reached.
import { writeFileSync } from "node:fs";
import { DATA_QUERY, GRAPHQL_URL, gql } from "../src/api.ts";
import { look } from "../src/check.ts";

const SITE = "stasho.xyz";
const [data, seen] = await Promise.all([gql<object>(DATA_QUERY, {}, process.env.GRAPHQL_URL ?? GRAPHQL_URL), look(SITE)]);
if (!seen.dns || !seen.served) throw new Error(`${SITE} didn't answer: ${JSON.stringify(seen)}`);
const text = JSON.stringify({ takenAt: Math.floor(Date.now() / 1000), seen: { [SITE]: seen }, data });
writeFileSync(new URL("../public/snapshot.json", import.meta.url), text);
console.log(`snapshot.json: ${text.length.toLocaleString("en-US")} bytes`);
