import type { SiteRecord } from "./api.ts";
import { clock, day } from "./format.ts";

/** What the web says a domain serves, read by the visitor's own browser. */
export type Seen = { dns?: string; served?: string; at: number };

const quiet = <T>(promise: Promise<T>) => promise.catch(() => undefined);
const ask = (url: string, init: RequestInit = {}) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(12_000) });

/** The build the domain's DNS names. */
async function dnsBuild(domain: string) {
  const response = await ask(`https://dns.google/resolve?type=TXT&name=_dnslink.${encodeURIComponent(domain)}`);
  const { Answer = [] } = (await response.json()) as { Answer?: { data: string }[] };
  return Answer.map((a) => /dnslink=\/ipfs\/([a-z0-9]+)/i.exec(a.data)?.[1]).find(Boolean);
}
/** The build the site's gateway says it is sending. */
async function servedBuild(domain: string) {
  const response = await ask(`https://${domain}/`, { method: "HEAD", credentials: "omit" });
  return response.headers.get("x-ipfs-roots")?.split(",")[0]?.trim() || undefined;
}

export async function look(domain: string): Promise<Seen> {
  const [dns, served] = await Promise.all([quiet(dnsBuild(domain)), quiet(servedBuild(domain))]);
  return { dns, served, at: Date.now() / 1000 };
}

export type Verdict = { state: "match" | "older" | "differs" | "unsigned" | "unknown"; title: string; detail: string };

/** Compares a domain's newest signed build with what the web says it serves. `records` are its own, newest first,
 * and hold everything signed up to `known`. A build signed after that must not be called unsigned. */
export function verdict(records: SiteRecord[], seen: Seen | undefined, known: number): Verdict {
  const builds = records.filter((r) => r.kind === "Publish"), signed = builds[0];
  const waiting = (detail: string): Verdict => ({ state: "unknown", title: "Can’t tell yet", detail: `${detail} The Solana data here is from ${clock(known)}.` });
  if (!signed) {
    // A few seconds behind is normal, and a domain's first build is rare.
    if (seen && seen.at - known > 60) return waiting("No signed build so far.");
    return { state: "unsigned", title: "No signed build", detail: "Nothing on Solana says what this site should serve." };
  }
  if (!seen) return { state: "unknown", title: "Checking", detail: "Asking the site and its DNS." };
  const found = [seen.served, seen.dns].filter((cid) => cid !== undefined);
  if (!found.length) return { state: "unknown", title: "Couldn’t reach the site", detail: "Its newest signed build is on Solana, but the site didn’t answer." };
  const other = found.find((cid) => cid !== signed.cid);
  if (!other) {
    return found.length === 2
      ? { state: "match", title: "Yes, it’s the signed one", detail: "Solana, DNS and the site itself all name the same build." }
      : { state: "match", title: "Yes, it’s the signed one", detail: `Solana and ${seen.served ? "the site itself" : "DNS"} name the same build.` };
  }
  const older = builds.find((r) => r.cid === other);
  if (!older && known < seen.at) return waiting("The site serves a build that may have just been signed.");
  return older
    ? { state: "older", title: "It’s an earlier signed build", detail: `The owner signed it on ${day(older.time)}. A newer one can take a while to spread.` }
    : { state: "differs", title: "It’s a build nobody signed", detail: "What the site serves has no record on Solana." };
}

/** The newest signed state of Stasho's records log: its size and its root in hex. */
export async function newestCheckpoint(): Promise<{ entries: number; root: string }> {
  const response = await ask("https://api.stasho.xyz/records-log/checkpoint");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return readCheckpoint(await response.text());
}
export function readCheckpoint(note: string) {
  const [, size = "", root = ""] = note.split("\n");
  return { entries: Number(size), root: Array.from(atob(root), (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("") };
}
