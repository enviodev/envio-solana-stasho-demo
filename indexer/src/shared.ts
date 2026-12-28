/** The keys Stasho pays for its memos with, listed at https://api.stasho.xyz/api/health.
 * Anyone can write the same text, so only a memo one of these paid for counts. */
export const PAYERS = {
  sites: "9NW8Q41TLccp4uMAD6Nd5bLR11smCHUTZy9uDdbTUfps",
  Records: "CNgixBmYq1JA2wGp1yEAK1Wg7WX7ecKZ4uHg32WueyrQ",
  Audit: "2Bhf6sNReQQirMptevFTFTNz1dZcv5owhPYG3jRKHqoD",
  Updates: "2VUcuju3qhDVo3qnjQVMRBxLebhiifnhSccuSUixoTos",
} as const;

export const dayStart = (time: number) => time - (time % 86_400);

/** Splits `prefix:{json}` and reads the JSON's text fields. Undefined if it is neither. */
export function readMemo(data: Uint8Array): { prefix: string; fields: Record<string, unknown> } | undefined {
  const text = new TextDecoder().decode(data);
  const start = text.indexOf(":{");
  if (start < 0) return undefined;
  try {
    return { prefix: text.slice(0, start), fields: JSON.parse(text.slice(start + 1)) as Record<string, unknown> };
  } catch {
    return undefined;
  }
}
