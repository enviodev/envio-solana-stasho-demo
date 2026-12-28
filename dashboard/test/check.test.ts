import assert from "node:assert/strict";
import { test } from "node:test";
import type { SiteRecord } from "../src/api.ts";
import { readCheckpoint, verdict, type Seen } from "../src/check.ts";

const record = (cid: string, time: number, kind: SiteRecord["kind"] = "Publish"): SiteRecord =>
  ({ id: cid, domain_id: "a.example", kind, signer: "key", cid, version: "1", key: null, time });
// Newest first, as the API gives them. The key was bound after the newest build.
const records = [record("bound", 30, "Bind"), record("new", 20), record("old", 10)];

const cases: [name: string, records: SiteRecord[], seen: Omit<Seen, "at"> | undefined, state: string][] = [
  ["all three name the same build", records, { dns: "new", served: "new" }, "match"],
  ["the site matches and DNS didn't answer", records, { served: "new" }, "match"],
  ["the site still serves the build before", records, { dns: "new", served: "old" }, "older"],
  ["the site matches but DNS names a stranger's build", records, { dns: "stranger", served: "new" }, "differs"],
  ["the site serves a build nobody signed", records, { dns: "new", served: "stranger" }, "differs"],
  ["neither answered", records, {}, "unknown"],
  ["they haven't been asked yet", records, undefined, "unknown"],
  ["the domain has a key but no build", records.slice(0, 1), { dns: "new", served: "new" }, "unsigned"],
];
for (const [name, records, seen, state] of cases) {
  test(`${state} when ${name}`, () => assert.equal(verdict(records, seen && { ...seen, at: 100 }, 100).state, state));
}

test("never calls a build unsigned on data older than the look at the site", () => {
  const says = (records: SiteRecord[], served: string, known: number) => verdict(records, { served, at: 1_000 }, known).state;
  assert.deepEqual(
    [says(records, "stranger", 999), says(records, "new", 999), says(records, "old", 999), says([], "stranger", 900), says([], "stranger", 990)],
    ["unknown", "match", "older", "unknown", "unsigned"],
  );
});

test("reads the size and root out of a signed checkpoint", () => {
  const note = "stasho.xyz/records-log\n362\nSrl2h25ZQ1IAJ8pw/rMMJdXCIKwOZIt+m4/H8BP+x5g=\n\n— stasho.xyz/records-log jNe6s2IY6p9RaP6j\n";
  assert.deepEqual(readCheckpoint(note), { entries: 362, root: "4ab976876e5943520027ca70feb30c25d5c220ac0e648b7e9b8fc7f013fec798" });
});
