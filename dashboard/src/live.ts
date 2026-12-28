import { DATA_QUERY, FIND_QUERY, GRAPHQL_URL, gql, type Anchor, type Data, type SiteRecord } from "./api.ts";
import type { Seen } from "./check.ts";
import { statusOf, type Connection } from "./status.ts";

const POLL_MS = 10_000;
/** How long the page waits for live data before it opens on the snapshot. */
const PATIENCE_MS = 1_200;

type Snapshot = { takenAt: number; seen: Record<string, Seen>; data: Data };
export const live = {} as { data: Data; seen: Record<string, Seen> };
const connection: Connection = { answeredAt: 0, movedAt: 0, failing: false };
export const status = () => statusOf(connection, Date.now() / 1000);

/** Everything on Solana up to this time, in Unix seconds, is in the data on the page. */
export const known = () => connection.snapshotAt ?? connection.chain?.blockTime ?? 0;

const listeners: (() => void)[] = [];
export const onData = (listener: () => void) => listeners.push(listener);

async function poll() {
  const data = await gql<Data>(DATA_QUERY), meta = data._meta[0]!, known = connection.chain, now = Date.now() / 1000;
  if (known && meta.progressBlock > known.block) connection.movedAt = now;
  Object.assign(connection, {
    chain: {
      block: meta.progressBlock, startBlock: meta.startBlock, sourceBlock: meta.sourceBlock, ready: meta.isReady,
      blockTime: meta.progressBlockTime ? Date.parse(meta.progressBlockTime) / 1000 : undefined,
    },
    answeredAt: now, failing: false,
  });
  if (!meta.isReady) return;
  live.data = data;
  connection.snapshotAt = undefined;
}

let failures = 0, timer = 0;
async function tick() {
  if (document.hidden) return;
  try { await poll(); failures = 0; }
  catch (error) { connection.failing = true; failures++; if (GRAPHQL_URL) console.warn("Live data:", error); }
  if (live.data) for (const listener of listeners) listener();
  clearTimeout(timer);
  // Ease off when the API is down or busy.
  if (GRAPHQL_URL) timer = window.setTimeout(tick, Math.min(120_000, POLL_MS * 2 ** failures));
}

/** Resolves once there is something to show: live data, or the snapshot when that takes too long. */
export async function start() {
  live.seen = {};
  document.addEventListener("visibilitychange", tick);
  await Promise.race([tick(), new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
  if (live.data) return;
  const saved = document.querySelector("#snapshot")?.textContent;
  const { takenAt, data, seen } = (saved ? JSON.parse(saved) : await fetch(`${import.meta.env.BASE_URL}snapshot.json`).then((r) => r.json())) as Snapshot;
  if (live.data) return;
  connection.snapshotAt = takenAt;
  Object.assign(live, { data, seen });
}

export type Found = { record?: SiteRecord; anchor?: Anchor };
/** Looks a hash, a commit or a transaction up in everything Stasho has written. */
export async function find(text: string): Promise<Found> {
  if (connection.chain?.ready) {
    const start = text.length >= 7 ? text.replace(/[%_\\]/g, "\\$&") + "%" : text;
    const { SiteRecord, Anchor } = await gql<Pick<Data, "SiteRecord" | "Anchor">>(FIND_QUERY, { text, start });
    return { record: SiteRecord[0], anchor: Anchor[0] };
  }
  const { SiteRecord, Anchor } = live.data;
  return {
    record: SiteRecord.find((r) => r.id === text || r.cid === text || (text.length >= 7 ? r.version?.startsWith(text) : r.version === text)),
    anchor: Anchor.find((a) => a.id === text || a.hash === text),
  };
}
