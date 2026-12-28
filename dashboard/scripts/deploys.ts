// Works out how long Stasho's deploys take from its public records, and saves
// the totals to src/deploys.json. Records from before 23 December 2026 are
// on the Aleph network, later ones in Stasho's own log.
// Run it after snapshot.ts, which has the Solana side.
import { readFileSync, writeFileSync } from "node:fs";
import type { Data } from "../src/api.ts";
import { readCheckpoint } from "../src/check.ts";
import { median, timesOf, type Deploys } from "../src/deploys.ts";

const LOG = "https://api.stasho.xyz/records-log/";
const ALEPH = "https://api.aleph.im/api/v0/messages.json?channels=STASHO_CHANNEL_V1&msgTypes=POST&contentTypes=aleph-cloud-deployment,amend&pagination=200&page=";

async function ask(url: string): Promise<Response | undefined> {
  for (let tries = 1; ; tries++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch(() => undefined);
    if (response?.ok) return response;
    // An erased record's text is gone for good.
    if (response?.status === 404) return undefined;
    if (tries === 5) throw new Error(`${url} answered with ${response?.status ?? "nothing"}`);
    await new Promise((resolve) => setTimeout(resolve, tries * 1_500));
  }
}
/** Runs `work` on each item, a few at a time. */
async function each<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (next < items.length) { const i = next++; results[i] = await work(items[i]!); } }));
  return results;
}

type State = { status: string; bundleHash: string | null; url: string | null; createdAt: string; finishedAt: string | null };
type Content = { deploymentId?: string; projectId?: string; public?: State };
const states = new Map<string, { state: State; written: number }>();
/** Keeps each deployment's newest state, whatever order they come in. */
const keep = ({ deploymentId, public: state }: Content = {}, written = 0) => {
  if (deploymentId && state && written >= (states.get(deploymentId)?.written ?? 0)) states.set(deploymentId, { state, written });
};

type AlephPage = { pagination_total: number; messages: { content?: { time: number; content?: Content } }[] };
const page = async (n: number) => (await (await ask(ALEPH + n))!.json()) as AlephPage;
const first = await page(1), rest = await each(Array.from({ length: Math.ceil(first.pagination_total / 200) - 1 }, (_, i) => i + 2), page);
for (const { messages } of [first, ...rest]) for (const m of messages) keep(m.content?.content, m.content?.time);

type Entry = { pos: number; at: number; class?: string; msg?: { item_hash: string } };
const { entries: size } = readCheckpoint(await (await ask(LOG + "checkpoint"))!.text());
const tiles = await each(Array.from({ length: Math.ceil(size / 256) }, (_, i) => i), async (i) => {
  const width = Math.min(256, size - i * 256), path = String(i).padStart(3, "0") + (width < 256 ? `.p/${width}` : "");
  const bytes = Buffer.from(await (await ask(`${LOG}tile/entries/${path}`))!.arrayBuffer()), found: Entry[] = [];
  for (let at = 0; at + 2 <= bytes.length; ) { const length = bytes.readUInt16BE(at); found.push(JSON.parse(bytes.toString("utf8", at + 2, at + 2 + length))); at += 2 + length; }
  return found;
});
const entries = tiles.flat();
let deploys = 0, byAgent = 0;
const finished: { pos: number; projectId: string; state: State }[] = [], ownProjects = new Set<string>();
type Project = { public?: { customDomains?: string[] } };
await each(entries.filter((e) => e.class === "project"), async (e) => {
  const body = (await (await ask(`${LOG}body/${e.msg!.item_hash}`))?.json()) as { content: { projects?: Record<string, Project> } } | undefined;
  const projects = body && ((body.content.projects ?? body.content) as Record<string, Project>);
  for (const [id, project] of Object.entries(projects ?? {})) if (project.public?.customDomains?.some((d) => d.endsWith(".stasho.xyz"))) ownProjects.add(id);
});
await each(entries.filter((e) => e.class === "deployment" || e.class === "deployment-amend"), async (e) => {
  const body = (await (await ask(`${LOG}body/${e.msg!.item_hash}`))?.json()) as { time: number; act?: object; content: Content } | undefined;
  if (body && e.class === "deployment") { deploys++; if (body.act) byAgent++; }
  // The log's newer bodies count in milliseconds, Aleph's in seconds.
  if (body) keep(body.content, body.time / (body.time > 1e11 ? 1_000 : 1));
  const state = body?.content.public;
  if (state?.status === "live" && state.finishedAt && !state.bundleHash) finished.push({ pos: e.pos, projectId: body!.content.projectId!, state });
});

const { data } = JSON.parse(readFileSync(new URL("../public/snapshot.json", import.meta.url), "utf8")) as { data: Data };
const anchors = data.Anchor.filter((a) => a.log === "Records").toSorted((a, b) => a.entries - b.entries);
const proofOf = (pos: number) => anchors.find((a) => a.entries > pos);
const waits = entries.flatMap((e) => { const proof = proofOf(e.pos); return proof ? [proof.time - e.at / 1000] : []; });

const time = (iso: string) => Date.parse(iso) / 1000;
const live = [...states.values()].map((s) => s.state).filter((s) => s.status === "live" && s.finishedAt);
const seconds = (of: State[]) => of.map((s) => time(s.finishedAt!) - time(s.createdAt));

// The newest deploy to one of Stasho's own domains, so no customer's is shown.
const own = finished.filter((f) => ownProjects.has(f.projectId)).flatMap(({ pos, state }) => {
  const proof = proofOf(pos);
  return proof ? [{ started: time(state.createdAt), live: time(state.finishedAt!), proved: proof.time, proof: proof.id }] : [];
});
const example = own.toSorted((a, b) => b.started - a.started)[0];
if (!example) throw new Error("None of Stasho's own deploys is proved on Solana yet");

const result: Deploys = {
  takenAt: Math.floor(Date.now() / 1000),
  since: Math.min(...live.map((s) => time(s.createdAt))),
  site: timesOf(seconds(live.filter((s) => !s.bundleHash)), 5, 12),
  server: timesOf(seconds(live.filter((s) => s.bundleHash)), 15, 12),
  agents: { since: entries[0]!.at / 1000, deploys, byAgent },
  proof: { records: waits.length, median: median(waits), max: Math.max(...waits) },
  example,
};
writeFileSync(new URL("../src/deploys.json", import.meta.url), JSON.stringify(result));
console.log(result);
