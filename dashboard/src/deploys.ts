/** Deploy times worked out from Stasho's public records. Only totals are kept: no wallets and no domains. */
export type Times = { deploys: number; median: number; withinMinute: number; /** How many went live in each step of `step` seconds. The last one holds the rest. */ step: number; bins: number[] };
export type Deploys = {
  takenAt: number;
  since: number;
  site: Times;
  server: Times;
  /** Deployments since the log says who started them, and how many an agent key did. */
  agents: { since: number; deploys: number; byAgent: number };
  /** Seconds from a record entering the log to the log's state landing on Solana. */
  proof: { records: number; median: number; max: number };
  /** One real deploy, from start to proof. Times are Unix seconds, and `proof` is a transaction. */
  example: { started: number; live: number; proved: number; proof: string };
};

export const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
export function timesOf(seconds: number[], step: number, count: number): Times {
  const bins = Array<number>(count + 1).fill(0);
  for (const s of seconds) bins[Math.min(count, Math.floor(s / step))]!++;
  return { deploys: seconds.length, median: median(seconds), withinMinute: seconds.filter((s) => s < 60).length / seconds.length, step, bins };
}
