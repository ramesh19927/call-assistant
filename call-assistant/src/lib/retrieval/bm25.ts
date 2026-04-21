import MiniSearch from "minisearch";

export interface IndexChunk {
  id: string;
  source: string;
  text: string;
  tokens: number;
}

export interface SearchHit extends IndexChunk {
  score: number;
}

export interface Bm25Index {
  ms: MiniSearch<IndexChunk>;
  byId: Map<string, IndexChunk>;
}

export function buildIndex(chunks: IndexChunk[]): Bm25Index {
  const ms = new MiniSearch<IndexChunk>({
    idField: "id",
    fields: ["text", "source"],
    storeFields: ["id", "source", "text", "tokens"],
    searchOptions: { boost: { source: 0.3 }, prefix: false, fuzzy: 0 },
  });
  ms.addAll(chunks);
  const byId = new Map(chunks.map((c) => [c.id, c]));
  return { ms, byId };
}

export function search(idx: Bm25Index, query: string, k: number): SearchHit[] {
  if (!query.trim()) return [];
  const results = idx.ms.search(query).slice(0, k);
  return results.map((r) => {
    const c = idx.byId.get(r.id as string)!;
    return { ...c, score: r.score };
  });
}
