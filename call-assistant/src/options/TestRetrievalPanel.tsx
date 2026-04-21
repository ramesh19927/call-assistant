import { useState } from "preact/hooks";
import { refreshAndSearch } from "~/background/indexService";
import type { SearchHit } from "~/lib/retrieval/bm25";

export function TestRetrievalPanel({ profileId }: { profileId: string }) {
  const [stats, setStats] = useState<{ filesIndexed: number; chunks: number; totalTokens: number } | null>(null);
  const [searchFn, setSearchFn] = useState<null | ((q: string, k: number) => Promise<SearchHit[]>)>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function onRefresh() {
    setError(null);
    try {
      const r = await refreshAndSearch(profileId);
      setStats({ filesIndexed: r.stats.filesIndexed, chunks: r.stats.chunks, totalTokens: r.stats.totalTokens });
      setSearchFn(() => r.search);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onSearch() {
    if (!searchFn) return;
    setHits(await searchFn(query, 5));
  }

  return (
    <div class="pane">
      <button onClick={onRefresh}>Refresh index</button>
      {error && <span class="danger">{error}</span>}
      {stats && (
        <p class="muted">
          Files indexed: {stats.filesIndexed} · Chunks: {stats.chunks} · Tokens: {stats.totalTokens}
        </p>
      )}
      <label>
        Query
        <input value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
      </label>
      <button onClick={onSearch} disabled={!searchFn}>Search</button>
      <ul class="list">
        {hits.map((h) => (
          <li key={h.id}>
            <strong>{h.source}</strong>
            <span class="muted"> score {h.score.toFixed(2)} · {h.tokens} tok</span>
            <pre style="white-space:pre-wrap">{h.text.slice(0, 300)}{h.text.length > 300 ? "…" : ""}</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
