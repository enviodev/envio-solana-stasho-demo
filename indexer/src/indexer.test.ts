import { describe, it } from "vitest";
import { createTestIndexer } from "envio";
import { PAYERS } from "./shared.js";

const SOLANA = 7565164;
const START_SLOT = 443_500_000;
const T0 = 1_797_033_600; // Midnight UTC.
const OWNER = "E1EqDjbWfhm1Ssk2QA8w791qGF4GdQyjUY8AeAWWVAZP";
const NEXT_OWNER = "9xswc8jSF6sdDR9a5bRVf9TMTKKweJXhFjhWeTudMNqn";
const STRANGER = "4cpJynkdNTcvdfLPvLPmriC1FxR86d7h6T5hjsZx4p4F";

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** A valid 64-byte transaction signature, distinct per n. */
const signature = (n: number) => {
  let value = 2n ** 511n + BigInt(n), out = "";
  for (; value > 0n; value /= 58n) out = BASE58[Number(value % 58n)] + out;
  return out;
};
type Name = "siteRecord" | "recordsAnchor" | "auditAnchor" | "updatesAnchor";
/** The nth memo of a test: its text, who signed it and who paid for it. */
const memo = (n: number, instruction: Name, text: string, signer: string, feePayer: string, time = T0 + n) => ({
  program: "Memo" as const,
  instruction,
  slot: START_SLOT + n,
  block: { time },
  data: new TextEncoder().encode(text),
  accounts: { signer: { address: signer } },
  transaction: { signature: signature(n), feePayer },
});
const run = async (simulate: ReturnType<typeof memo>[]) => {
  const indexer = createTestIndexer();
  await indexer.process({ chains: { [SOLANA]: { simulate } } });
  return indexer;
};

describe("site records", () => {
  const site = (n: number, kind: string, fields: object, signer: string, feePayer: string = PAYERS.sites) =>
    memo(n, "siteRecord", `stasho-vf:1:${kind}:${JSON.stringify({ d: "a.example", ...fields })}`, signer, feePayer);

  it("follows a domain from its first build to a new key", async (t) => {
    const indexer = await run([
      site(1, "pub", { c: "one", v: "v1" }, OWNER),
      site(2, "bind", { vault: `solana:${OWNER}`, op: "bind" }, PAYERS.sites),
      // The same build signed again isn't another build.
      site(3, "pub", { c: "one", v: "v1-again" }, OWNER),
      site(4, "transfer", { newVault: `solana:${NEXT_OWNER}` }, OWNER),
      site(5, "accept", { transfer: signature(4) }, NEXT_OWNER),
      site(6, "bind", { vault: `solana:${NEXT_OWNER}`, op: "bind" }, PAYERS.sites),
      site(7, "pub", { c: "two", v: "v2" }, NEXT_OWNER),
    ]);
    t.expect({
      domains: await indexer.Domain.getAll(),
      records: (await indexer.SiteRecord.getAll()).sort((a, b) => a.slot - b.slot).map((r) => [r.kind, r.signer, r.cid ?? r.key]),
    }).toEqual({
      domains: [{ id: "a.example", key: NEXT_OWNER, cid: "two", version: "v2", publishedAt: T0 + 7, builds: 2 }],
      records: [
        ["Publish", OWNER, "one"],
        ["Bind", PAYERS.sites, OWNER],
        ["Publish", OWNER, "one"],
        ["Transfer", OWNER, NEXT_OWNER],
        ["Accept", NEXT_OWNER, undefined],
        ["Bind", PAYERS.sites, NEXT_OWNER],
        ["Publish", NEXT_OWNER, "two"],
      ],
    });
  });

  it("ignores builds that only look signed", async (t) => {
    const indexer = await run([
      site(1, "pub", { c: "real", v: "v1" }, OWNER),
      site(2, "bind", { vault: `solana:${OWNER}`, op: "bind" }, PAYERS.sites),
      // The right text, but Stasho didn't pay for it.
      site(3, "pub", { c: "fake", v: "v2" }, STRANGER, STRANGER),
      // Not the key bound to the domain.
      site(4, "pub", { c: "fake", v: "v2" }, STRANGER),
      // Only Stasho binds a key.
      site(5, "bind", { vault: `solana:${STRANGER}`, op: "bind" }, STRANGER),
      memo(6, "siteRecord", "stasho-vf:1:pub:{not json", OWNER, PAYERS.sites),
    ]);
    t.expect({ domains: await indexer.Domain.getAll(), records: (await indexer.SiteRecord.getAll()).length }).toEqual({
      domains: [{ id: "a.example", key: OWNER, cid: "real", version: "v1", publishedAt: T0 + 1, builds: 1 }],
      records: 2,
    });
  });
});

it("keeps what each log wrote, by day, and nothing a stranger wrote", async (t) => {
  const records = (n: number, size: number, payer: string = PAYERS.Records, time = T0 + n) =>
    memo(n, "recordsAnchor", `stasho-log:1:{"size":${size},"root":"root${size}"}`, payer, payer, time);
  const indexer = await run([
    records(1, 10),
    records(2, 12),
    records(3, 999, STRANGER),
    memo(4, "auditAnchor", 'stasho-audit:9:{"seq":8,"entryHash":"other"}', PAYERS.Audit, PAYERS.Audit),
    memo(5, "auditAnchor", 'stasho-anchor:1:{"seq":7,"entryHash":"audit7","ts":"","epoch":1}', PAYERS.Audit, PAYERS.Audit),
    memo(6, "updatesAnchor", 'stasho-update-anchor:1:{"root":"batch","count":2,"from":3,"to":4,"seq":1}', PAYERS.Updates, PAYERS.Updates),
    records(7, 15, PAYERS.Records, T0 + 86_400),
  ]);
  const anchor = (n: number, log: "Records" | "Audit" | "Updates", hash: string, entries: number, time = T0 + n) =>
    ({ id: signature(n), log, hash, entries, slot: START_SLOT + n, time });
  const day = (log: "Records" | "Audit" | "Updates", date: number, anchors: number, entries: number) => ({ id: `${log}:${date}`, log, date, anchors, entries });
  t.expect({
    anchors: (await indexer.Anchor.getAll()).sort((a, b) => a.slot - b.slot),
    days: (await indexer.AnchorDay.getAll()).sort((a, b) => a.date - b.date || b.entries - a.entries),
  }).toEqual({
    anchors: [
      anchor(1, "Records", "root10", 10), anchor(2, "Records", "root12", 12), anchor(5, "Audit", "audit7", 7),
      anchor(6, "Updates", "batch", 4), anchor(7, "Records", "root15", 15, T0 + 86_400),
    ],
    days: [day("Records", T0, 2, 12), day("Audit", T0, 1, 7), day("Updates", T0, 1, 4), day("Records", T0 + 86_400, 1, 15)],
  });
});
