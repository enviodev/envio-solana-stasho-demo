import { indexer, type Domain, type SiteRecord } from "envio";
import { PAYERS, readMemo } from "../shared.js";

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const key = (value: unknown) => text(value)?.replace("solana:", "");

indexer.onInstruction(
  {
    program: "Memo",
    instruction: "siteRecord",
    fields: { instruction: ["data", "accounts"], transaction: ["signature", "feePayer"], block: ["time"] },
  },
  async ({ instruction, context }) => {
    const { transaction, block } = instruction;
    const memo = readMemo(instruction.data), signer = instruction.accounts.signer?.address;
    if (!memo || !signer || transaction.feePayer !== PAYERS.sites) return;
    const { prefix, fields } = memo, name = text(fields.d);
    if (!name) return;

    const domain: Domain = (await context.Domain.get(name)) ?? {
      id: name, key: undefined, cid: undefined, version: undefined, publishedAt: undefined, builds: 0,
    };
    const save = (kind: SiteRecord["kind"], about: Partial<Pick<SiteRecord, "cid" | "version" | "key">>, change: Partial<Domain> = {}) => {
      const { cid, version, key } = about;
      context.SiteRecord.set({ id: transaction.signature, domain_id: name, kind, signer, cid, version, key, slot: block.slot, time: block.time });
      context.Domain.set({ ...domain, ...change });
    };

    if (prefix === "stasho-vf:1:pub") {
      const cid = text(fields.c), version = text(fields.v);
      // Once a key is bound, only that key can publish.
      if (!cid || (domain.key && domain.key !== signer)) return;
      save("Publish", { cid, version }, { cid, version, publishedAt: block.time, builds: domain.builds + (cid === domain.cid ? 0 : 1) });
    } else if (prefix === "stasho-vf:1:bind" && signer === PAYERS.sites) {
      const vault = key(fields.vault), unbind = fields.op === "unbind";
      save(unbind ? "Unbind" : "Bind", { key: vault }, { key: unbind ? undefined : vault });
    } else if (prefix === "stasho-vf:1:transfer") {
      save("Transfer", { key: key(fields.newVault) });
    } else if (prefix === "stasho-vf:1:accept") {
      save("Accept", {});
    }
  },
);
