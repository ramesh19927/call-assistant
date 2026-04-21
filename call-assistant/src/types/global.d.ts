declare global {
  interface Window {
    showDirectoryPicker(options?: { mode?: "read" | "readwrite" }): Promise<FileSystemDirectoryHandle>;
  }
  interface FileSystemDirectoryHandle {
    queryPermission(opts?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
    requestPermission(opts?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  }
  interface FileSystemHandle {
    queryPermission(opts?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
    requestPermission(opts?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  }
}
export {};
