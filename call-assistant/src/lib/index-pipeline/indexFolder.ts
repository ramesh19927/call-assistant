import { walkFolder } from "~/lib/folder/walker";
import { parseFile } from "~/lib/folder/parsers";
import { chunkText } from "~/lib/folder/chunker";
import { putChunk, getChunksForProfile, openDb } from "~/lib/storage/db";

export interface IndexStats {
  filesIndexed: number;
  filesSkipped: number;
  filesReused: number;
  chunks: number;
  totalTokens: number;
}

export interface IndexOptions {
  targetTokens?: number;
  overlapTokens?: number;
}

export async function indexFolder(
  profileId: string,
  root: FileSystemDirectoryHandle,
  opts: IndexOptions = {},
): Promise<IndexStats> {
  const { targetTokens = 500, overlapTokens = 100 } = opts;

  // Build a map of existing chunks by source path for mtime reuse
  const existing = await getChunksForProfile(profileId);
  const existingBySource = new Map<string, { mtime: number; ids: string[] }>();
  for (const c of existing) {
    const row = existingBySource.get(c.source) ?? { mtime: c.mtime, ids: [] };
    row.mtime = c.mtime;
    row.ids.push(c.id);
    existingBySource.set(c.source, row);
  }

  const stats: IndexStats = { filesIndexed: 0, filesSkipped: 0, filesReused: 0, chunks: 0, totalTokens: 0 };
  const seenSources = new Set<string>();

  for await (const entry of walkFolder(root)) {
    seenSources.add(entry.relPath);
    const prev = existingBySource.get(entry.relPath);
    if (prev && prev.mtime === entry.mtime) {
      stats.filesReused++;
      stats.chunks += prev.ids.length;
      continue;
    }

    const parsed = await parseFile(entry.file);
    if (!parsed) { stats.filesSkipped++; continue; }

    // Replace any previous chunks for this source
    if (prev) await deleteChunksByIds(profileId, prev.ids);

    const pieces = chunkText(parsed.text, { targetTokens, overlapTokens }, `${entry.relPath}#`);
    for (const p of pieces) {
      await putChunk({
        profileId,
        id: p.id,
        source: entry.relPath,
        text: p.text,
        tokens: p.tokens,
        mtime: entry.mtime,
      });
    }
    stats.filesIndexed++;
    stats.chunks += pieces.length;
    stats.totalTokens += pieces.reduce((s, p) => s + p.tokens, 0);
  }

  // Drop chunks for files that disappeared from the folder
  for (const [source, row] of existingBySource) {
    if (!seenSources.has(source)) await deleteChunksByIds(profileId, row.ids);
  }

  // Recompute total tokens including reused chunks
  const finalChunks = await getChunksForProfile(profileId);
  stats.totalTokens = finalChunks.reduce((s, c) => s + c.tokens, 0);
  return stats;
}

async function deleteChunksByIds(profileId: string, ids: string[]) {
  const db = await openDb();
  const tx = db.transaction("chunks", "readwrite");
  for (const id of ids) await tx.store.delete([profileId, id]);
  await tx.done;
}
