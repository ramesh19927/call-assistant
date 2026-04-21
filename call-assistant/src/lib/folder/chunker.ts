import { countTokens } from "~/lib/tokens/tokens";

export interface Chunk {
  id: string;
  text: string;
  tokens: number;
}

export interface ChunkerOptions {
  targetTokens: number;
  overlapTokens: number;
}

export function chunkText(input: string, opts: ChunkerOptions, idPrefix = "c"): Chunk[] {
  const words = input.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const chunks: Chunk[] = [];
  let i = 0;
  let n = 0;

  while (i < words.length) {
    // Grow a window until we hit targetTokens (approx)
    let end = i;
    let windowText = "";
    while (end < words.length) {
      const candidate = windowText ? `${windowText} ${words[end]}` : words[end]!;
      const t = countTokens(candidate);
      if (t > opts.targetTokens && end > i) break;
      windowText = candidate;
      end++;
    }
    const text = windowText;
    const tokens = countTokens(text);
    chunks.push({ id: `${idPrefix}-${n}`, text, tokens });
    n++;
    if (end >= words.length) break;
    // Advance start index with overlap — measured in tokens, approximated via words.
    // Binary-search-like: back up until the tail of this chunk has >= overlapTokens.
    let back = end;
    while (back > i + 1) {
      const tail = words.slice(back - 1, end).join(" ");
      if (countTokens(tail) >= opts.overlapTokens) break;
      back--;
    }
    i = Math.max(i + 1, back);
  }
  return chunks;
}
