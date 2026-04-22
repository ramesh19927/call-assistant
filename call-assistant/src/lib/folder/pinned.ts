import { parseFile } from "./parsers";

const MAX_PINNED_FILE_CHARS = 8_000;
const MAX_PINNED_TOTAL_CHARS = 24_000;

export function normalizePinnedPath(path: string): string | null {
  const normalized = path.trim().replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (!normalized) return null;

  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.some((part) => part === "." || part === "..")) return null;

  return parts.join("/");
}

export async function buildPinnedContext(
  root: FileSystemDirectoryHandle,
  pinnedFilePaths: string[],
): Promise<string> {
  const sections: string[] = [];
  let remaining = MAX_PINNED_TOTAL_CHARS;

  for (const rawPath of pinnedFilePaths) {
    if (remaining <= 0) break;

    const relPath = normalizePinnedPath(rawPath);
    if (!relPath) continue;

    try {
      const file = await getFileForRelativePath(root, relPath);
      const parsed = await parseFile(file);
      const text = parsed?.text.trim();
      if (!text) continue;

      const clipped = text.slice(0, Math.min(MAX_PINNED_FILE_CHARS, remaining));
      const truncated = clipped.length < text.length ? "\n[truncated]" : "";
      sections.push(`File: ${relPath}\n${clipped}${truncated}`);
      remaining -= clipped.length;
    } catch (error) {
      console.warn("[call-assistant] failed to load pinned file", relPath, error);
    }
  }

  return sections.join("\n\n").trim();
}

async function getFileForRelativePath(
  root: FileSystemDirectoryHandle,
  relPath: string,
): Promise<File> {
  const parts = relPath.split("/");
  let dir = root;

  for (const part of parts.slice(0, -1)) {
    dir = await dir.getDirectoryHandle(part);
  }

  const fileHandle = await dir.getFileHandle(parts[parts.length - 1]!);
  return fileHandle.getFile();
}
