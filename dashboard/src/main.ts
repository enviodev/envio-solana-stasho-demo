import "./style.css";
import type { Anchor, LogName, SiteRecord } from "./api.ts";
import { look, newestCheckpoint, verdict, type Seen, type Verdict } from "./check.ts";
import { $, DAY, accountUrl, bars, buildUrl, clock, day, esc, int, short, span, txUrl, version } from "./format.ts";
import { find, known, live, onData, start, status, type Found } from "./live.ts";
import { speed } from "./speed.ts";
import { snippets } from "./snippets.ts";

const MARKS: Record<Verdict["state"], string> = { match: "✓", older: "↺", differs: "!", unsigned: "–", unknown: "…" };
const LOGS: Record<LogName, { title: string; about: string; unit: string }> = {
  Records: { title: "Records", about: "Projects, deployments and keys", unit: "entries" },
  Audit: { title: "Audit", about: "Stasho’s own audit trail", unit: "entries" },
  Updates: { title: "App VM updates", about: "Signed reports from the machines", unit: "reports" },
};
const tx = (id: string, label: string) => `<a href="${txUrl(id)}">${label}</a>`;

let domain = "stasho.xyz";
/** What the browser itself has seen of the domain on screen. */
let seen: Seen | undefined;
let picked: string | undefined;

const recordsOf = (name: string) => live.data.SiteRecord.filter((r) => r.domain_id === name);

function drawVerdict() {
  const records = recordsOf(domain), build = records.find((r) => r.kind === "Publish"), says = verdict(records, seen, known());
  const side = (title: string, note: string, cid: string | null | undefined, missing: string) =>
    `<div class="side${cid && build && cid !== build.cid ? " off" : ""}"><div><b>${title}</b><small>${note}</small></div>${cid ? bars(cid) : `<div class="none">${missing}</div>`}</div>`;
  const waiting = seen ? "No answer" : "Asking…";
  $("#verdict").dataset.verdict = says.state;
  $("#verdict").innerHTML = `<div class="says"><div class="mark" aria-hidden="true">${MARKS[says.state]}</div><div><h2>${says.title}</h2><p>${says.detail}</p></div></div>
    ${side("Signed on Solana", build ? `${tx(build.id, clock(build.time))} by <a class="mono" href="${accountUrl(build.signer)}">${esc(short(build.signer))}</a>` : "No record for this domain", build?.cid, "None")}
    ${side("Named in DNS", "Through Google’s public resolver", seen?.dns, waiting)}
    ${side("Served by the site", seen ? `Asked ${clock(seen.at)}` : esc(domain), seen?.served, waiting)}
    ${build?.cid ? `<p class="small mono" style="margin-top:18px;font-size:13px!important">${esc(build.cid)}</p>` : ""}`;
}

async function check(name: string) {
  domain = name;
  picked = undefined;
  seen = undefined;
  drawVerdict();
  drawHistory();
  const found = await look(name);
  if (domain !== name) return;
  // The snapshot has an answer from when it was taken, shown with its own time.
  seen = found.dns || found.served ? found : (live.seen[name] ?? found);
  drawVerdict();
}

/** The domain's signed builds, oldest first. */
const buildsOf = (name: string) => recordsOf(name).filter((r) => r.kind === "Publish").reverse();

function drawHistory() {
  const builds = buildsOf(domain);
  $("#builds").hidden = !builds.length;
  if (!builds.length) return;
  const from = builds[0]!.time - 2 * DAY, to = Math.max(Date.now() / 1000, builds.at(-1)!.time), at = (time: number) => (((time - from) / (to - from)) * 100).toFixed(2);
  const months: string[] = [];
  for (let d = new Date(from * 1000), m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1)); m.getTime() / 1000 < to; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1)))
    months.push(`<span style="left:${at(m.getTime() / 1000)}%">${m.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</span>`);
  $("#history").innerHTML = `<h2>Every build ${esc(domain)} has signed</h2><p>Pick one to open the site as it was that day.</p>
    <div class="track">${builds.map((b) => `<button data-id="${esc(b.id)}" tabindex="-1" aria-label="${clock(b.time)}" style="left:${at(b.time)}%"><i></i></button>`).join("")}</div>
    <div class="months" aria-hidden="true">${months.join("")}</div>
    <input class="pick" id="pick" type="range" min="0" max="${builds.length - 1}" aria-label="Choose a build"><div class="build" id="build"></div>`;
  for (const button of document.querySelectorAll<HTMLElement>(".track button")) button.onclick = () => pick(builds, builds.findIndex((b) => b.id === button.dataset.id));
  $<HTMLInputElement>("#pick").oninput = (e) => pick(builds, Number((e.target as HTMLInputElement).value));
  const kept = builds.findIndex((b) => b.id === picked);
  pick(builds, kept < 0 ? builds.length - 1 : kept);
}

function pick(builds: SiteRecord[], index: number) {
  const build = builds[index]!, newest = index === builds.length - 1, cid = build.cid!;
  picked = newest ? undefined : build.id;
  const range = $<HTMLInputElement>("#pick");
  range.value = String(index);
  range.setAttribute("aria-valuetext", clock(build.time));
  for (const button of document.querySelectorAll<HTMLElement>(".track button")) button.setAttribute("aria-pressed", String(button.dataset.id === build.id));
  $("#build").innerHTML = `<div><div class="when">${clock(build.time)}</div>${bars(cid)}
    <div class="btns"><a class="btn on" href="${buildUrl(cid)}">Open this build</a><a class="btn" href="${txUrl(build.id)}">See the signature</a></div></div>
    <dl><dt>Version</dt><dd class="mono">${esc(version(build.version ?? "–"))}${newest ? " (newest)" : ""}</dd><dt>Signed by</dt><dd><a class="mono" href="${accountUrl(build.signer)}">${esc(short(build.signer))}</a></dd><dt>Fingerprint</dt><dd class="mono">${esc(cid)}</dd></dl>`;
}

type Line = { id: string; time: number; tag: string; text: string };
const recordLine = (r: SiteRecord): Line => {
  const who = `<b>${esc(r.domain_id)}</b>`, key = r.key ? ` <span class="mono">${esc(short(r.key))}</span>` : "";
  const text = {
    Publish: `${who} signed <span class="mono">${esc(version(r.version ?? ""))}</span>`,
    Bind: `${who} got the key${key}`, Unbind: `${who} let go of the key${key}`,
    Transfer: `${who} asked to move to${key}`, Accept: `${who}’s new key accepted`,
  }[r.kind];
  return { id: r.id, time: r.time, tag: r.kind === "Publish" ? "Build" : "Key", text };
};
const anchorLine = (a: Anchor): Line => ({
  id: a.id, time: a.time, tag: { Records: "Records", Audit: "Audit", Updates: "Updates" }[a.log],
  text: `${LOGS[a.log].title} log at ${int(a.entries)} ${LOGS[a.log].unit}`,
});

let shown: Set<string> | undefined;
function drawFeed() {
  const lines = [...live.data.SiteRecord.slice(0, 7).map(recordLine), ...live.data.Anchor.slice(0, 7).map(anchorLine)].sort((a, b) => b.time - a.time).slice(0, 7);
  const now = Date.now() / 1000;
  $("#feed").innerHTML = lines.map((l) => `<li class="${shown && !shown.has(l.id) ? "new" : ""}"><span class="tag ${l.tag}">${l.tag}</span><span>${l.text}</span><span class="at">${tx(l.id, `${span(now - l.time)} ago`)}</span></li>`).join("");
  shown = new Set(lines.map((l) => l.id));
}

function drawDays() {
  const days = live.data.AnchorDay, first = Math.min(...days.map((d) => d.date)), today = Math.floor(Date.now() / 1000 / DAY) * DAY, dates: number[] = [];
  for (let d = first; d <= today; d += DAY) dates.push(d);
  $("#days").innerHTML = (Object.keys(LOGS) as LogName[]).map((log) => {
    const counts = new Map(days.filter((d) => d.log === log).map((d) => [d.date, d.anchors])), max = Math.max(1, ...counts.values()), newest = live.data.Anchor.find((a) => a.log === log);
    return `<div class="log"><div><h3>${LOGS[log].title}</h3><p>${LOGS[log].about}${newest ? `<br>Last written ${tx(newest.id, `${span(Date.now() / 1000 - newest.time)} ago`)}` : ""}</p></div>
      <div class="cells" role="img" aria-label="${LOGS[log].title} log: days it was written to Solana">${dates.map((d) => { const n = counts.get(d) ?? 0; return `<i title="${day(d)}: ${n || "none"}"${n ? ` style="background:color-mix(in srgb,var(--cyan) ${Math.round(28 + 72 * Math.sqrt(n / max))}%,#12204a)"` : ""}></i>`; }).join("")}</div></div>`;
  }).join("") + `<div class="scale"><span>${day(first)}</span><span>Brighter means more writes that day</span><span>Today</span></div>`;
}

const answer = (html: string) => { $("#answer").innerHTML = html; };
function told({ record, anchor }: Found, missing: string) {
  const line = record ? recordLine(record) : anchor && anchorLine(anchor);
  answer(line ? `<p><b>Found.</b> ${line.text}</p><p>Written to Solana on ${tx(line.id, clock(line.time))}.</p>` : `<p>${missing}</p>`);
}
async function lookUp(text: string) {
  answer("<p>Looking…</p>");
  try { told(await find(text), `Stasho hadn’t written that to Solana by ${clock(known())}. Paste a whole hash, or at least seven letters of a commit.`); }
  catch { answer("<p>The API can’t be reached right now. Try again in a minute.</p>"); }
}
async function newest() {
  answer("<p>Asking Stasho for its newest state…</p>");
  try {
    const { entries, root } = await newestCheckpoint();
    $<HTMLInputElement>("#hash").value = root;
    told(await find(root), `Stasho’s log is at ${int(entries)} entries, newer than the data on this page. Try again in a minute.`);
  } catch {
    const last = live.data.Anchor.find((a) => a.log === "Records");
    if (!last) return answer("<p>Stasho can’t be reached right now. Try again in a minute.</p>");
    $<HTMLInputElement>("#hash").value = last.hash;
    told({ anchor: last }, "");
  }
}

function showStatus() {
  const { state, label, detail } = status();
  document.body.dataset.state = state;
  $("#status").title = detail;
  for (const el of document.querySelectorAll(".status-label")) el.textContent = label;
  for (const el of document.querySelectorAll(".status-detail")) el.textContent = detail;
}

/** Tells whether there is anything new to draw, so the page stays still otherwise. */
const newestId = () => [live.data.SiteRecord[0]?.id, live.data.Anchor[0]?.id].join();

snippets();
$("#deploys").innerHTML = speed();
$("#site-form").onsubmit = (e) => {
  e.preventDefault();
  const name = $<HTMLInputElement>("#site").value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "");
  if (/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(name)) void check(name);
  else $("#site").focus();
};
$("#hash-form").onsubmit = (e) => {
  e.preventDefault();
  const text = $<HTMLInputElement>("#hash").value.trim();
  if (text) void lookUp(text); else $("#hash").focus();
};
$("#newest").onclick = () => void newest();

await start();
let drawn = newestId();
drawFeed();
drawDays();
showStatus();
setInterval(showStatus, 1000);
onData(() => {
  // An answer that waited for newer Solana data may be ready now.
  if ($("#verdict").dataset.verdict !== verdict(recordsOf(domain), seen, known()).state) drawVerdict();
  if (newestId() !== drawn) {
    drawn = newestId();
    drawDays(); drawHistory(); drawVerdict();
    // A new build means the site is changing too.
    const name = domain;
    if (!document.hidden) void look(name).then((found) => { if (name === domain && (found.dns || found.served)) { seen = found; drawVerdict(); } });
  }
  drawFeed();
  showStatus();
});
void check(domain);
