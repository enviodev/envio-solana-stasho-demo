import { indexer, type Anchor } from "envio";
import { PAYERS, dayStart, readMemo } from "../shared.js";

/** Where each log's memo keeps its hash and its size. */
const LOGS = [
  { instruction: "recordsAnchor", prefix: "stasho-log:1", log: "Records", hash: "root", entries: "size" },
  { instruction: "auditAnchor", prefix: "stasho-anchor:1", log: "Audit", hash: "entryHash", entries: "seq" },
  { instruction: "updatesAnchor", prefix: "stasho-update-anchor:1", log: "Updates", hash: "root", entries: "to" },
] as const satisfies { log: Anchor["log"]; [key: string]: string }[];

for (const { instruction: name, prefix, log, hash: hashField, entries: entriesField } of LOGS) {
  indexer.onInstruction(
    {
      program: "Memo",
      instruction: name,
      fields: { instruction: ["data"], transaction: ["signature", "feePayer"], block: ["time"] },
    },
    async ({ instruction, context }) => {
      const { transaction, block } = instruction;
      if (transaction.feePayer !== PAYERS[log]) return;
      const memo = readMemo(instruction.data);
      if (memo?.prefix !== prefix) return;
      const hash = memo.fields[hashField], entries = memo.fields[entriesField];
      if (typeof hash !== "string" || typeof entries !== "number") return;

      context.Anchor.set({ id: transaction.signature, log, hash, entries, slot: block.slot, time: block.time });
      const date = dayStart(block.time), id = `${log}:${date}`, day = await context.AnchorDay.get(id);
      context.AnchorDay.set({ id, log, date, anchors: (day?.anchors ?? 0) + 1, entries: Math.max(entries, day?.entries ?? 0) });
    },
  );
}
