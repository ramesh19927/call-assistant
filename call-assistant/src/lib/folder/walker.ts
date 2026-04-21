export interface FileEntry {
  relPath: string;
  file: File;
  mtime: number;
  size: number;
}

export async function* walkFolder(
  root: FileSystemDirectoryHandle,
  prefix = "",
): AsyncGenerator<FileEntry, void, unknown> {
  for await (const child of (root as any).values() as AsyncIterable<FileSystemHandle>) {
    if (child.name.startsWith(".")) continue;
    const path = prefix ? `${prefix}/${child.name}` : child.name;
    if (child.kind === "directory") {
      yield* walkFolder(child as FileSystemDirectoryHandle, path);
    } else {
      const file = await (child as FileSystemFileHandle).getFile();
      yield { relPath: path, file, mtime: file.lastModified, size: file.size };
    }
  }
}
