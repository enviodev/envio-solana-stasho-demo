import saved from "./deploys.json" with { type: "json" };
import type { Deploys, Times } from "./deploys.ts";
import { clock, day, int, lasting, txUrl } from "./format.ts";

const { site, server, agents, proof, example, since, takenAt }: Deploys = saved;

function histogram({ bins, step, median }: Times, what: string) {
  const top = Math.max(...bins), middle = Math.floor(median / step), end = step * (bins.length - 1);
  const label = (i: number) => (i === bins.length - 1 ? `${end} s or more` : `${i * step}–${(i + 1) * step} s`);
  return `<div class="hist" role="img" aria-label="How long ${what} took to go live. Half took less than ${lasting(median)}.">${bins.map((n, i) => `<i${i === middle ? ' class="mid"' : ""} title="${label(i)}: ${int(n)} deploys" style="height:${n ? Math.max(2, (n / top) * 100) : 0}%"></i>`).join("")}</div>
    <div class="hist-ax" aria-hidden="true"><span>0 s</span><span>${end / 2} s</span><span>${end} s+</span></div>`;
}
const box = (title: string, times: Times, what: string, note: string) =>
  `<div class="box"><h3>${title}</h3><b class="huge">${Math.round(times.median)} s</b><p class="note">${note}</p>${histogram(times, what)}</div>`;

/** How fast deploys go live and get their proof, from Stasho's public records. */
export const speed = () => `<h2>Live about ${lasting(site.median)} after a deploy starts</h2>
  <p>Stasho records when each deploy starts and when it is live. Then it writes the proof to Solana.</p>
  <div class="pair">
    ${box("Static sites", site, "static sites", `Half were live sooner. ${Math.floor(site.withinMinute * 100)}% of ${int(site.deploys)} took under a minute.`)}
    ${box("Server apps", server, "server apps", `Half of ${int(server.deploys)} were live sooner, each on its owner’s own confidential machine.`)}
  </div>
  <div class="box wide"><h3>One real deploy, step by step</h3><ol class="steps">
    <li><b>Started</b><span>${clock(example.started)}</span></li>
    <li><b>Live after ${lasting(example.live - example.started)}</b><span>On its own address, open to everyone</span></li>
    <li><b>On Solana ${lasting(example.proved - example.live)} later</b><span><a href="${txUrl(example.proof)}">See the transaction</a></span></li>
  </ol></div>
  <div class="pair" style="margin-top:20px">
    <div class="box"><h3>Proof on Solana</h3><b class="huge">${(proof.median / 60).toFixed(1)} min</b><p class="note">The usual wait before a new record is locked in on Solana. The longest was ${lasting(proof.max)}.</p></div>
    <div class="box"><h3>Agents deploy too</h3><b class="huge">${agents.byAgent} of ${agents.deploys}</b><p class="note">Deploys since ${day(agents.since)} made with an agent key, so by a coding agent or a script.</p></div>
  </div>
  <p class="note source">Successful deploys from ${day(since)} to ${day(takenAt)}, from <a href="https://docs.stasho.xyz/reference/records-api.html">Stasho’s public records</a> and timed by its own clock. The times on Solana are read with Envio.</p>`;
