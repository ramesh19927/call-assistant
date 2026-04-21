import { putHandle, getHandle } from "~/lib/storage/db";

export async function pickFolder(profileId: string): Promise<FileSystemDirectoryHandle> {
  const handle = await window.showDirectoryPicker({ mode: "read" });
  await putHandle(profileId, handle);
  return handle;
}

export async function restoreFolder(profileId: string): Promise<FileSystemDirectoryHandle | undefined> {
  return getHandle(profileId);
}

export async function requestPermissionIfNeeded(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const current = await handle.queryPermission({ mode: "read" });
  if (current === "granted") return true;
  const asked = await handle.requestPermission({ mode: "read" });
  return asked === "granted";
}
