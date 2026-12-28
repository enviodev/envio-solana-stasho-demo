export const DAY = 86_400;

export const $ = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!;
export const esc = (value: unknown) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const int = (n: number) => Math.round(n).toLocaleString("en-US");
export const day = (time: number, year = false) =>
  new Date(time * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: "UTC" });
export const clock = (time: number) =>
  new Date(time * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }) + " UTC";
/** "12 s", "4 min", "3 h", "2 days". */
export const span = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < DAY) return `${Math.floor(s / 3600)} h`;
  return s < 2 * DAY ? "1 day" : `${Math.floor(s / DAY)} days`;
};
/** "9 seconds", "3.4 minutes". */
export const lasting = (seconds: number) => (seconds < 100 ? `${Math.round(seconds)} seconds` : `${(seconds / 60).toFixed(1).replace(/\.0$/, "")} minutes`);
export const short = (text: string) => (text.length > 14 ? text.slice(0, 5) + "…" + text.slice(-5) : text);
/** A commit is known by its first seven letters. Other versions are short already. */
export const version = (text: string) => (/^[0-9a-f]{40}$/.test(text) ? text.slice(0, 7) : text);
export const txUrl = (signature: string) => "https://solscan.io/tx/" + encodeURIComponent(signature);
export const accountUrl = (address: string) => "https://solscan.io/account/" + encodeURIComponent(address);
export const buildUrl = (cid: string) => `https://${encodeURIComponent(cid)}.ipfs.aleph.sh/`;

/** A build's fingerprint drawn as bars, so two can be compared at a glance. */
export function bars(cid: string) {
  const letters = [...cid.slice(-28)];
  const rects = letters.map((c, i) => {
    const n = "abcdefghijklmnopqrstuvwxyz234567".indexOf(c), height = 6 + (Math.max(0, n) / 31) * 26;
    return `<rect x="${i * 7}" y="${(32 - height).toFixed(1)}" width="4.5" height="${height.toFixed(1)}" rx="1.5" style="fill:hsl(${190 + ((n * 11) % 45)} 100% ${52 + (n % 4) * 6}%)"/>`;
  });
  return `<svg class="bars" viewBox="0 0 194 32" role="img" aria-label="Fingerprint ending ${esc(cid.slice(-5))}">${rects.join("")}</svg>`;
}
