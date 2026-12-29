/** The indexer's GraphQL API on Envio Cloud. Each deployment has its own URL. */
export const GRAPHQL_URL: string = import.meta.env?.VITE_GRAPHQL_URL ?? "https://indexer.dev.hyperindex.xyz/eb756bd/v1/graphql";

export async function gql<T>(query: string, variables: Record<string, unknown> = {}, url = GRAPHQL_URL): Promise<T> {
  if (!url) throw new Error("No API to ask yet");
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`The API answered with HTTP ${response.status}`);
  const body = await response.json();
  if (body.errors) throw new Error(body.errors.map((e: { message: string }) => e.message).join("; "));
  return body.data as T;
}

export type LogName = "Records" | "Audit" | "Updates";
export type SiteRecord = {
  id: string; domain_id: string; kind: "Publish" | "Bind" | "Unbind" | "Transfer" | "Accept";
  signer: string; cid: string | null; version: string | null; key: string | null; time: number;
};
export type Anchor = { id: string; log: LogName; hash: string; entries: number; time: number };
export type Data = {
  _meta: { startBlock: number; progressBlock: number; progressBlockTime: string | null; sourceBlock: number; isReady: boolean }[];
  Domain: { id: string; key: string | null }[];
  SiteRecord: SiteRecord[];
  Anchor: Anchor[];
  AnchorDay: { log: LogName; date: number; anchors: number }[];
};

const RECORD = "id domain_id kind signer cid version key time", ANCHOR = "id log hash entries time";
// The API gives at most 1,000 rows, so the newest come first.
export const DATA_QUERY = `{
  _meta { startBlock progressBlock progressBlockTime sourceBlock isReady }
  Domain { id key }
  SiteRecord(order_by: { slot: desc }, limit: 1000) { ${RECORD} }
  Anchor(order_by: { slot: desc }, limit: 1000) { ${ANCHOR} }
  AnchorDay(order_by: { date: desc }, limit: 1000) { log date anchors }
}`;
/** Everything on Solana that names a hash, a commit or a transaction. */
export const FIND_QUERY = `query Find($text: String!, $start: String!) {
  SiteRecord(where: { _or: [{ id: { _eq: $text } }, { cid: { _eq: $text } }, { version: { _like: $start } }] }, order_by: { slot: desc }, limit: 1) { ${RECORD} }
  Anchor(where: { _or: [{ id: { _eq: $text } }, { hash: { _eq: $text } }] }, order_by: { slot: desc }, limit: 1) { ${ANCHOR} }
}`;
