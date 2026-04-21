import { getHandle } from "~/lib/storage/db";
import { requestPermissionIfNeeded } from "~/lib/folder/handle";
import { indexFolder, type IndexStats } from "~/lib/index-pipeline/indexFolder";
import { getChunksForProfile } from "~/lib/storage/db";
import { buildIndex, search as bm25Search, type SearchHit } from "~/lib/retrieval/bm25";

export interface RefreshResult {
  stats: IndexStats;
  search: (query: string, k: number) => Promise<SearchHit[]>;
}

export async function refreshAndSearch(profileId: string): Promise<RefreshResult> {
  const handle = await getHandle(profileId);
  if (!handle) throw new Error("No folder configured for this profile");
  const ok = await requestPermissionIfNeeded(handle);
  if (!ok) throw new Error("Folder permission denied");

  const stats = await indexFolder(profileId, handle);
  const chunks = await getChunksForProfile(profileId);
  const idx = buildIndex(chunks);

  return {
    stats,
    search: async (query: string, k: number) => bm25Search(idx, query, k),
  };
}
