import { $ } from "./format.ts";

/** The code behind the page, in the last section's tabs. */
const SNIPPETS: Record<string, string> = {
  "config.yaml": `<s># Name the memos you care about</s>
<em>ecosystem</em>: svm
<em>chains</em>:
  - <em>id</em>: solana
    <em>start_slot</em>: 443500000
<em>programs</em>:
  - <em>name</em>: Memo
    <em>program_id</em>: MemoSq4gqABAXKb96qn…
    <em>instructions</em>:
      - <em>name</em>: siteRecord
        <s># the text starts with "stasho-v"</s>
        <em>discriminator</em>: "0x73746173686f2d76"
        <em>accounts</em>: [signer]`,
  "sites.ts": `<s>// Only the memos you need reach you</s>
indexer.<em>onInstruction</em>({
  program: "Memo",
  instruction: "siteRecord",
  <em>fields</em>: {
    instruction: ["data", "accounts"],
    transaction: ["signature", "feePayer"],
  },
}, async ({ instruction, context }) =&gt; {
  <s>// who signed which build, and when</s>
  context.<em>SiteRecord</em>.set({ … });
});`,
  "live.graphql": `<s># Every new build, pushed to your app</s>
<em>subscription</em> SignedBuilds {
  <em>SiteRecord</em>(
    where: { kind: { _eq: Publish } }
    order_by: { time: desc }
    limit: 10
  ) {
    domain_id
    cid
    version
    signer
  }
}`,
};
function snippet(name: string) {
  $("#tabs").innerHTML = Object.keys(SNIPPETS).map((n) => `<button role="tab" aria-selected="${n === name}">${n}</button>`).join("");
  for (const tab of document.querySelectorAll<HTMLElement>("#tabs button")) tab.onclick = () => snippet(tab.textContent!);
  $("#code").innerHTML = SNIPPETS[name]!;
}

export function snippets() {
  snippet("config.yaml");
  $("#copy").onclick = async () => {
    try { await navigator.clipboard.writeText($("#cmd").textContent!); $("#copy").textContent = "Copied"; }
    catch { getSelection()?.selectAllChildren($("#cmd")); }
  };
}
