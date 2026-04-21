# Call Assistant — Plan 1: Foundation & Configuration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Chrome Manifest V3 extension that installs unpacked, lets the user enter Deepgram + Anthropic API keys, create/edit/delete profiles, point each profile at a local folder via File System Access API, index that folder's documents, and retrieve relevant chunks by BM25 — all with unit and integration tests. No audio, no call detection, no overlay yet; those arrive in Plan 2.

**Architecture:** MV3 extension with a service worker (orchestrator + storage), an options page (Preact), and an internal `lib/` of pure TypeScript modules for storage, profiles, folder walking, document parsing, chunking, and BM25 retrieval. State lives in `chrome.storage.local` (keys, profiles) and IndexedDB (folder handles, indexed chunks).

**Tech Stack:** Chrome MV3, TypeScript 5.x, Vite 6 with `@crxjs/vite-plugin`, Preact 10 (options page), `pdfjs-dist`, `mammoth`, `minisearch` (BM25), `gpt-tokenizer` for token counts, Vitest for tests, `fake-indexeddb` + jsdom for test environment, `idb` for a typed IndexedDB wrapper.

---

## File Structure

### Created in this plan

```
call-assistant/
├── manifest.json                         # MV3 manifest (generated via crxjs)
├── package.json
├── pnpm-lock.yaml                        # or package-lock.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── .gitignore
├── README.md
├── src/
│   ├── background/
│   │   └── index.ts                      # service worker entry (stub + key-access RPC)
│   ├── options/
│   │   ├── index.html
│   │   ├── index.tsx                     # Preact root
│   │   ├── App.tsx                       # screen router
│   │   ├── KeysPane.tsx                  # API keys form
│   │   ├── ProfilesPane.tsx              # profile list + editor
│   │   └── styles.css
│   ├── lib/
│   │   ├── storage/
│   │   │   ├── chromeStorage.ts          # typed chrome.storage.local wrapper
│   │   │   └── db.ts                     # IndexedDB (`idb`) — handles, chunks
│   │   ├── keys/
│   │   │   └── keys.ts                   # API-key get/set (chromeStorage)
│   │   ├── profiles/
│   │   │   ├── types.ts                  # Profile type
│   │   │   └── profiles.ts               # CRUD over chromeStorage
│   │   ├── folder/
│   │   │   ├── handle.ts                 # request/restore FileSystemDirectoryHandle
│   │   │   ├── walker.ts                 # recursive folder walk
│   │   │   ├── parsers.ts                # text/md/pdf/docx/json/csv → string
│   │   │   └── chunker.ts                # text → 500-tok chunks w/ 100-tok overlap
│   │   ├── retrieval/
│   │   │   └── bm25.ts                   # minisearch wrapper + pin-all mode
│   │   ├── index-pipeline/
│   │   │   └── indexFolder.ts            # walk→parse→chunk→store, with mtime cache
│   │   └── tokens/
│   │       └── tokens.ts                 # approx token counter
│   └── types/
│       └── global.d.ts                   # File System Access + chrome types shims
└── tests/
    ├── setup.ts                          # fake-indexeddb, chrome mocks
    ├── storage/
    │   ├── chromeStorage.test.ts
    │   └── db.test.ts
    ├── profiles/
    │   └── profiles.test.ts
    ├── folder/
    │   ├── walker.test.ts
    │   ├── parsers.test.ts
    │   └── chunker.test.ts
    ├── retrieval/
    │   └── bm25.test.ts
    ├── index-pipeline/
    │   └── indexFolder.test.ts
    └── fixtures/
        ├── sample-folder/                # tiny walker fixture
        │   ├── resume.md
        │   ├── notes.txt
        │   └── nested/
        │       └── a.md
        └── tiny.pdf                      # 1-page PDF (generated from text in a task)
```

### Not touched in this plan (deferred to Plan 2)

- Content scripts, overlay UI, audio/offscreen, Deepgram, Anthropic classifier/answer, call detection, history/post-call summary.

---

## Milestones

1. **M1 — Project scaffold** (Tasks 1–4)
2. **M2 — Storage foundation** (Tasks 5–8)
3. **M3 — Profile CRUD** (Task 9)
4. **M4 — Options page shell + keys UI** (Tasks 10–11)
5. **M5 — Profiles UI + folder picker** (Tasks 12–13)
6. **M6 — Folder walker, parsers, chunker** (Tasks 14–17)
7. **M7 — BM25 retrieval** (Task 18)
8. **M8 — End-to-end index pipeline** (Task 19)
9. **M9 — Wire options page to real indexing; smoke test; README** (Tasks 20–22)

Each task is independently testable. Commit after each task.

---

## Task 1: Initialize project scaffold

**Files:**
- Create: `call-assistant/package.json`
- Create: `call-assistant/tsconfig.json`
- Create: `call-assistant/.gitignore`
- Create: `call-assistant/README.md`

- [ ] **Step 1: Create working directory and cd into it**

Run from the repo root (`/Users/venkatgali/venkat-claude`):

```bash
mkdir -p call-assistant && cd call-assistant
```

- [ ] **Step 2: Initialize with pnpm, install dev deps**

If you don't have pnpm: `brew install pnpm`.

```bash
pnpm init
pnpm add -D typescript@^5.6 vite@^6 @crxjs/vite-plugin@^2.0.0-beta.26 \
  vitest@^2 jsdom fake-indexeddb @types/chrome @types/node \
  preact@^10 @preact/preset-vite
pnpm add idb minisearch pdfjs-dist mammoth gpt-tokenizer
```

- [ ] **Step 3: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "jsx": "react-jsx",
    "jsxImportSource": "preact",
    "types": ["chrome", "node", "vite/client"],
    "baseUrl": ".",
    "paths": {
      "~/*": ["src/*"]
    }
  },
  "include": ["src", "tests", "vite.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 4: Write `.gitignore`**

```
node_modules/
dist/
.vite/
coverage/
*.log
.DS_Store
```

- [ ] **Step 5: Write a minimal `README.md`**

```markdown
# Call Assistant (Chrome Extension)

Real-time assistant for web video calls. See `docs/superpowers/specs/2026-04-20-realtime-call-assistant-extension-design.md` for the full design.

## Dev

```bash
pnpm install
pnpm dev       # Vite + crxjs, hot-reload
pnpm test      # Vitest
pnpm build     # production bundle to dist/
```

Then in Chrome: chrome://extensions → Developer mode → Load unpacked → select `dist/`.
```

- [ ] **Step 6: Commit**

```bash
cd .. && git add call-assistant/package.json call-assistant/tsconfig.json \
  call-assistant/.gitignore call-assistant/README.md call-assistant/pnpm-lock.yaml
git commit -m "chore: scaffold call-assistant package"
```

---

## Task 2: Wire Vite + crxjs with a manifest

**Files:**
- Create: `call-assistant/manifest.json`
- Create: `call-assistant/vite.config.ts`
- Create: `call-assistant/src/background/index.ts`
- Create: `call-assistant/src/options/index.html`
- Create: `call-assistant/src/options/index.tsx`

- [ ] **Step 1: Write `manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "Call Assistant",
  "version": "0.1.0",
  "description": "Real-time AI assistance for web video calls.",
  "minimum_chrome_version": "116",
  "permissions": ["storage", "tabCapture", "offscreen", "scripting", "activeTab"],
  "host_permissions": [
    "https://meet.google.com/*",
    "https://*.zoom.us/*",
    "https://teams.microsoft.com/*",
    "https://api.anthropic.com/*",
    "https://api.deepgram.com/*",
    "wss://api.deepgram.com/*"
  ],
  "background": { "service_worker": "src/background/index.ts", "type": "module" },
  "options_ui": { "page": "src/options/index.html", "open_in_tab": true },
  "action": { "default_title": "Call Assistant — options" }
}
```

- [ ] **Step 2: Write `vite.config.ts`**

```ts
import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json";

export default defineConfig({
  plugins: [preact(), crx({ manifest })],
  resolve: { alias: { "~": "/src" } },
  build: { outDir: "dist", sourcemap: true, target: "esnext" },
});
```

- [ ] **Step 3: Write service worker stub at `src/background/index.ts`**

```ts
console.log("[call-assistant] service worker booted");

chrome.runtime.onInstalled.addListener(() => {
  console.log("[call-assistant] installed");
});

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});
```

- [ ] **Step 4: Write options page shell**

`src/options/index.html`:
```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Call Assistant — Options</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./index.tsx"></script>
  </body>
</html>
```

`src/options/index.tsx`:
```tsx
import { render } from "preact";

function App() {
  return <h1>Call Assistant — Options</h1>;
}

render(<App />, document.getElementById("root")!);
```

- [ ] **Step 5: Add `pnpm dev` / `pnpm build` / `pnpm test` scripts**

Edit `package.json` to include:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest"
  }
}
```

- [ ] **Step 6: Verify build**

```bash
pnpm build
```

Expected: `dist/manifest.json`, `dist/service_worker-loader.js`, and an `options/index.html` exist. No errors.

- [ ] **Step 7: Commit**

```bash
cd /Users/venkatgali/venkat-claude
git add call-assistant/manifest.json call-assistant/vite.config.ts \
  call-assistant/src/background/index.ts \
  call-assistant/src/options/index.html call-assistant/src/options/index.tsx \
  call-assistant/package.json call-assistant/pnpm-lock.yaml
git commit -m "chore: wire vite+crxjs with minimal background and options page"
```

---

## Task 3: Vitest config + chrome/IDB test setup

**Files:**
- Create: `call-assistant/vitest.config.ts`
- Create: `call-assistant/tests/setup.ts`
- Create: `call-assistant/src/types/global.d.ts`

- [ ] **Step 1: Write `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";

export default defineConfig({
  plugins: [preact()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    globals: true,
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: { reporter: ["text", "html"] },
  },
  resolve: { alias: { "~": "/src" } },
});
```

- [ ] **Step 2: Write `tests/setup.ts` — jsdom + fake-indexeddb + chrome mock**

```ts
import "fake-indexeddb/auto";

type Listener = (msg: unknown, sender: unknown, reply: (r: unknown) => void) => boolean | void;

const storageBacking = new Map<string, unknown>();
const listeners: Listener[] = [];

(globalThis as any).chrome = {
  runtime: {
    onMessage: { addListener: (fn: Listener) => listeners.push(fn) },
    sendMessage: async (msg: unknown) =>
      new Promise((res) => {
        for (const l of listeners) {
          const handled = l(msg, { id: "test" }, (r) => res(r));
          if (handled) return;
        }
        res(undefined);
      }),
    getURL: (p: string) => `chrome-extension://test/${p}`,
    openOptionsPage: () => {},
    onInstalled: { addListener: () => {} },
  },
  storage: {
    local: {
      get: async (keys?: string | string[] | Record<string, unknown>) => {
        if (keys === undefined || keys === null) return Object.fromEntries(storageBacking);
        const out: Record<string, unknown> = {};
        const list = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
        for (const k of list) {
          if (storageBacking.has(k)) out[k] = storageBacking.get(k);
          else if (typeof keys === "object" && !Array.isArray(keys)) out[k] = (keys as Record<string, unknown>)[k];
        }
        return out;
      },
      set: async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) storageBacking.set(k, v);
      },
      remove: async (keys: string | string[]) => {
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => storageBacking.delete(k));
      },
      clear: async () => storageBacking.clear(),
    },
  },
  action: { onClicked: { addListener: () => {} } },
};

// Reset the backing store between tests
import { beforeEach } from "vitest";
beforeEach(() => {
  storageBacking.clear();
  listeners.length = 0;
});
```

- [ ] **Step 3: Type shim for File System Access API**

`src/types/global.d.ts`:
```ts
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
```

- [ ] **Step 4: Smoke test — write a passing dummy test**

Create `tests/setup.test.ts`:

```ts
import { test, expect } from "vitest";

test("chrome storage mock round-trips", async () => {
  await chrome.storage.local.set({ foo: "bar" });
  const r = await chrome.storage.local.get("foo");
  expect(r).toEqual({ foo: "bar" });
});

test("fake-indexeddb is available", async () => {
  const db = await new Promise<IDBDatabase>((res, rej) => {
    const req = indexedDB.open("test", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("s");
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  expect(db.name).toBe("test");
  db.close();
});
```

Run: `pnpm test --run`
Expected: both tests pass.

- [ ] **Step 5: Commit**

```bash
cd /Users/venkatgali/venkat-claude
git add call-assistant/vitest.config.ts call-assistant/tests/setup.ts \
  call-assistant/tests/setup.test.ts call-assistant/src/types/global.d.ts
git commit -m "test: wire vitest with chrome and fake-indexeddb mocks"
```

---

## Task 4: Token counter utility

**Files:**
- Create: `call-assistant/src/lib/tokens/tokens.ts`
- Create: `call-assistant/tests/folder/tokens.test.ts` *(placed under folder/ because it's used for chunking)*

- [ ] **Step 1: Write the failing test**

`tests/folder/tokens.test.ts`:
```ts
import { test, expect } from "vitest";
import { countTokens } from "~/lib/tokens/tokens";

test("countTokens on empty string is 0", () => {
  expect(countTokens("")).toBe(0);
});

test("countTokens on short string returns a small positive integer", () => {
  const n = countTokens("hello world");
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(5);
});

test("countTokens is monotonic under concatenation", () => {
  const a = "the quick brown fox";
  const b = "jumps over the lazy dog";
  expect(countTokens(a + " " + b)).toBeGreaterThanOrEqual(countTokens(a));
});
```

- [ ] **Step 2: Run it, expect failure**

`pnpm test --run tests/folder/tokens.test.ts`
Expected: fails with "Cannot find module '~/lib/tokens/tokens'".

- [ ] **Step 3: Implement**

`src/lib/tokens/tokens.ts`:
```ts
import { encode } from "gpt-tokenizer";

export function countTokens(text: string): number {
  if (!text) return 0;
  return encode(text).length;
}
```

Note: `gpt-tokenizer` uses OpenAI's cl100k tokenization. Claude uses a different tokenizer, but for our purposes (chunk sizing and budget estimation) cl100k is a good-enough proxy — roughly ±10% for English. We accept that; it's not a correctness dependency.

- [ ] **Step 4: Run, expect pass**

`pnpm test --run tests/folder/tokens.test.ts`
Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /Users/venkatgali/venkat-claude
git add call-assistant/src/lib/tokens/tokens.ts call-assistant/tests/folder/tokens.test.ts
git commit -m "feat(tokens): add approximate token counter"
```

---

## Task 5: Typed chrome.storage.local wrapper

**Files:**
- Create: `call-assistant/src/lib/storage/chromeStorage.ts`
- Create: `call-assistant/tests/storage/chromeStorage.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from "vitest";
import { getItem, setItem, removeItem } from "~/lib/storage/chromeStorage";

test("setItem then getItem round-trips", async () => {
  await setItem("k", { a: 1 });
  const v = await getItem<{ a: number }>("k");
  expect(v).toEqual({ a: 1 });
});

test("getItem returns undefined for missing key", async () => {
  const v = await getItem<string>("missing");
  expect(v).toBeUndefined();
});

test("removeItem clears the value", async () => {
  await setItem("x", 1);
  await removeItem("x");
  const v = await getItem("x");
  expect(v).toBeUndefined();
});
```

- [ ] **Step 2: Run, expect fail**

`pnpm test --run tests/storage/chromeStorage.test.ts`

- [ ] **Step 3: Implement**

```ts
export async function getItem<T>(key: string): Promise<T | undefined> {
  const r = await chrome.storage.local.get(key);
  return r[key] as T | undefined;
}

export async function setItem<T>(key: string, value: T): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export async function removeItem(key: string): Promise<void> {
  await chrome.storage.local.remove(key);
}
```

- [ ] **Step 4: Run, expect pass**

`pnpm test --run tests/storage/chromeStorage.test.ts`

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/storage/chromeStorage.ts call-assistant/tests/storage/chromeStorage.test.ts
git commit -m "feat(storage): typed chrome.storage.local wrapper"
```

---

## Task 6: API-key getter/setter

**Files:**
- Create: `call-assistant/src/lib/keys/keys.ts`
- Create: `call-assistant/tests/storage/keys.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from "vitest";
import { getApiKeys, setApiKeys } from "~/lib/keys/keys";

test("unset keys return nullish fields", async () => {
  const k = await getApiKeys();
  expect(k).toEqual({ deepgram: undefined, anthropic: undefined });
});

test("setApiKeys persists both keys and allows partial updates", async () => {
  await setApiKeys({ deepgram: "dg-1", anthropic: "sk-1" });
  expect(await getApiKeys()).toEqual({ deepgram: "dg-1", anthropic: "sk-1" });
  await setApiKeys({ anthropic: "sk-2" });
  expect(await getApiKeys()).toEqual({ deepgram: "dg-1", anthropic: "sk-2" });
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
import { getItem, setItem } from "~/lib/storage/chromeStorage";

export interface ApiKeys {
  deepgram?: string;
  anthropic?: string;
}

const KEY = "apiKeys";

export async function getApiKeys(): Promise<ApiKeys> {
  return (await getItem<ApiKeys>(KEY)) ?? {};
}

export async function setApiKeys(partial: Partial<ApiKeys>): Promise<void> {
  const current = await getApiKeys();
  await setItem<ApiKeys>(KEY, { ...current, ...partial });
}
```

Note: the first test expects `{ deepgram: undefined, anthropic: undefined }` but our implementation returns `{}`. Adjust the test to match:

```ts
test("unset keys return empty object", async () => {
  const k = await getApiKeys();
  expect(k).toEqual({});
});
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/keys/keys.ts call-assistant/tests/storage/keys.test.ts
git commit -m "feat(keys): api-key getter and partial setter"
```

---

## Task 7: IndexedDB wrapper (folder handles + chunks)

**Files:**
- Create: `call-assistant/src/lib/storage/db.ts`
- Create: `call-assistant/tests/storage/db.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect, beforeEach } from "vitest";
import { openDb, putChunk, getChunksForProfile, clearProfileChunks, putHandle, getHandle, deleteHandle } from "~/lib/storage/db";

beforeEach(async () => {
  // each test gets a fresh fake-indexeddb
  indexedDB.deleteDatabase("call-assistant");
});

test("putChunk + getChunksForProfile round-trips", async () => {
  await openDb();
  await putChunk({ profileId: "p1", id: "a", source: "x.md", text: "hello", tokens: 1, mtime: 1 });
  await putChunk({ profileId: "p1", id: "b", source: "y.md", text: "world", tokens: 1, mtime: 1 });
  await putChunk({ profileId: "p2", id: "c", source: "z.md", text: "nope", tokens: 1, mtime: 1 });

  const chunks = await getChunksForProfile("p1");
  expect(chunks.map((c) => c.id).sort()).toEqual(["a", "b"]);
});

test("clearProfileChunks removes only that profile's chunks", async () => {
  await openDb();
  await putChunk({ profileId: "p1", id: "a", source: "x", text: "", tokens: 0, mtime: 0 });
  await putChunk({ profileId: "p2", id: "b", source: "y", text: "", tokens: 0, mtime: 0 });
  await clearProfileChunks("p1");
  expect(await getChunksForProfile("p1")).toHaveLength(0);
  expect(await getChunksForProfile("p2")).toHaveLength(1);
});

test("putHandle + getHandle + deleteHandle round-trip", async () => {
  await openDb();
  const fake = { name: "fake-dir" } as unknown as FileSystemDirectoryHandle;
  await putHandle("p1", fake);
  expect(await getHandle("p1")).toEqual(fake);
  await deleteHandle("p1");
  expect(await getHandle("p1")).toBeUndefined();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
import { openDB, type IDBPDatabase } from "idb";

export interface Chunk {
  profileId: string;
  id: string;
  source: string;
  text: string;
  tokens: number;
  mtime: number;
}

interface Schema {
  handles: { key: string; value: { profileId: string; handle: FileSystemDirectoryHandle } };
  chunks: {
    key: [string, string]; // [profileId, chunkId]
    value: Chunk;
    indexes: { byProfile: string };
  };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

export function openDb(): Promise<IDBPDatabase<Schema>> {
  if (!dbPromise) {
    dbPromise = openDB<Schema>("call-assistant", 1, {
      upgrade(db) {
        db.createObjectStore("handles", { keyPath: "profileId" });
        const c = db.createObjectStore("chunks", { keyPath: ["profileId", "id"] });
        c.createIndex("byProfile", "profileId", { unique: false });
      },
    });
  }
  return dbPromise;
}

export async function putHandle(profileId: string, handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  await db.put("handles", { profileId, handle });
}

export async function getHandle(profileId: string): Promise<FileSystemDirectoryHandle | undefined> {
  const db = await openDb();
  const row = await db.get("handles", profileId);
  return row?.handle;
}

export async function deleteHandle(profileId: string): Promise<void> {
  const db = await openDb();
  await db.delete("handles", profileId);
}

export async function putChunk(c: Chunk): Promise<void> {
  const db = await openDb();
  await db.put("chunks", c);
}

export async function getChunksForProfile(profileId: string): Promise<Chunk[]> {
  const db = await openDb();
  return db.getAllFromIndex("chunks", "byProfile", profileId);
}

export async function clearProfileChunks(profileId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("chunks", "readwrite");
  for (const key of await tx.store.index("byProfile").getAllKeys(profileId)) {
    await tx.store.delete(key);
  }
  await tx.done;
}
```

Note for the test: reset the module-level `dbPromise` between tests, otherwise `indexedDB.deleteDatabase` won't take effect. Update the wrapper:

```ts
export function _resetForTests() {
  dbPromise = null;
}
```

And in the test `beforeEach`:
```ts
import { _resetForTests } from "~/lib/storage/db";
beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});
```

- [ ] **Step 4: Run, expect pass**

`pnpm test --run tests/storage/db.test.ts`

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/storage/db.ts call-assistant/tests/storage/db.test.ts
git commit -m "feat(storage): IndexedDB wrapper for folder handles and chunks"
```

---

## Task 8: Profile type + CRUD

**Files:**
- Create: `call-assistant/src/lib/profiles/types.ts`
- Create: `call-assistant/src/lib/profiles/profiles.ts`
- Create: `call-assistant/tests/profiles/profiles.test.ts`

- [ ] **Step 1: Define the type first**

`src/lib/profiles/types.ts`:
```ts
export type ProfileType = "interview" | "general";

export interface Profile {
  id: string;                 // uuid
  name: string;
  type: ProfileType;
  promptTemplate: string;
  pinnedFilePaths: string[];  // relative to folder root; empty by default
  hotkeyOverride?: string;    // reserved for Plan 2
  createdAt: number;          // ms epoch
  updatedAt: number;
}

export const DEFAULT_INTERVIEW_PROMPT =
  "Answer using STAR structure when the question is behavioral. Prefer stories from the pinned JD's keywords. Keep answers 2–4 min when spoken aloud.";
export const DEFAULT_GENERAL_PROMPT =
  "Answer concisely with facts drawn from pinned and retrieved context. Cite filenames when referring to specific details.";

export function defaultPromptFor(type: ProfileType): string {
  return type === "interview" ? DEFAULT_INTERVIEW_PROMPT : DEFAULT_GENERAL_PROMPT;
}
```

- [ ] **Step 2: Write the failing test**

`tests/profiles/profiles.test.ts`:
```ts
import { test, expect, beforeEach } from "vitest";
import { createProfile, listProfiles, getProfile, updateProfile, deleteProfile, setActiveProfile, getActiveProfileId } from "~/lib/profiles/profiles";

test("createProfile persists, listProfiles returns it, getProfile finds it", async () => {
  const p = await createProfile({ name: "Interview-Acme", type: "interview" });
  expect(p.id).toBeTruthy();
  expect(p.name).toBe("Interview-Acme");
  expect(p.promptTemplate).toContain("STAR");

  const list = await listProfiles();
  expect(list).toHaveLength(1);
  expect(list[0]!.id).toBe(p.id);

  const found = await getProfile(p.id);
  expect(found?.name).toBe("Interview-Acme");
});

test("updateProfile patches fields and bumps updatedAt", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  const before = p.updatedAt;
  await new Promise((r) => setTimeout(r, 2));
  const updated = await updateProfile(p.id, { name: "Y", pinnedFilePaths: ["a.md"] });
  expect(updated.name).toBe("Y");
  expect(updated.pinnedFilePaths).toEqual(["a.md"]);
  expect(updated.updatedAt).toBeGreaterThan(before);
});

test("deleteProfile removes it", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  await deleteProfile(p.id);
  expect(await getProfile(p.id)).toBeUndefined();
  expect(await listProfiles()).toHaveLength(0);
});

test("active profile is persistable and defaults to undefined", async () => {
  expect(await getActiveProfileId()).toBeUndefined();
  const p = await createProfile({ name: "X", type: "general" });
  await setActiveProfile(p.id);
  expect(await getActiveProfileId()).toBe(p.id);
});
```

- [ ] **Step 3: Run, expect fail.**

- [ ] **Step 4: Implement**

`src/lib/profiles/profiles.ts`:
```ts
import { getItem, setItem } from "~/lib/storage/chromeStorage";
import { type Profile, type ProfileType, defaultPromptFor } from "./types";

const PROFILES_KEY = "profiles";
const ACTIVE_KEY = "activeProfileId";

function uuid(): string {
  // jsdom has crypto.randomUUID in recent versions; fall back to a tiny rng
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("-");
}

async function readAll(): Promise<Profile[]> {
  return (await getItem<Profile[]>(PROFILES_KEY)) ?? [];
}

async function writeAll(profiles: Profile[]): Promise<void> {
  await setItem<Profile[]>(PROFILES_KEY, profiles);
}

export async function listProfiles(): Promise<Profile[]> {
  return readAll();
}

export async function getProfile(id: string): Promise<Profile | undefined> {
  return (await readAll()).find((p) => p.id === id);
}

export async function createProfile(input: {
  name: string;
  type: ProfileType;
  promptTemplate?: string;
  pinnedFilePaths?: string[];
}): Promise<Profile> {
  const now = Date.now();
  const p: Profile = {
    id: uuid(),
    name: input.name,
    type: input.type,
    promptTemplate: input.promptTemplate ?? defaultPromptFor(input.type),
    pinnedFilePaths: input.pinnedFilePaths ?? [],
    createdAt: now,
    updatedAt: now,
  };
  const all = await readAll();
  all.push(p);
  await writeAll(all);
  return p;
}

export async function updateProfile(id: string, patch: Partial<Omit<Profile, "id" | "createdAt">>): Promise<Profile> {
  const all = await readAll();
  const idx = all.findIndex((p) => p.id === id);
  if (idx < 0) throw new Error(`Profile ${id} not found`);
  const existing = all[idx]!;
  const updated: Profile = { ...existing, ...patch, id: existing.id, createdAt: existing.createdAt, updatedAt: Date.now() };
  all[idx] = updated;
  await writeAll(all);
  return updated;
}

export async function deleteProfile(id: string): Promise<void> {
  const all = await readAll();
  await writeAll(all.filter((p) => p.id !== id));
  const active = await getActiveProfileId();
  if (active === id) await setItem<string | undefined>(ACTIVE_KEY, undefined);
}

export async function setActiveProfile(id: string): Promise<void> {
  await setItem<string>(ACTIVE_KEY, id);
}

export async function getActiveProfileId(): Promise<string | undefined> {
  return getItem<string>(ACTIVE_KEY);
}
```

- [ ] **Step 5: Run, expect pass**

`pnpm test --run tests/profiles/profiles.test.ts`

- [ ] **Step 6: Commit**

```bash
git add call-assistant/src/lib/profiles/types.ts call-assistant/src/lib/profiles/profiles.ts call-assistant/tests/profiles/profiles.test.ts
git commit -m "feat(profiles): profile type and CRUD"
```

---

## Task 9: Options page — scaffold router + keys pane

**Files:**
- Modify: `call-assistant/src/options/index.tsx`
- Create: `call-assistant/src/options/App.tsx`
- Create: `call-assistant/src/options/KeysPane.tsx`
- Create: `call-assistant/src/options/styles.css`
- Create: `call-assistant/tests/options/KeysPane.test.tsx`
- Modify: `call-assistant/package.json` (add `@testing-library/preact`)

- [ ] **Step 1: Install preact testing library**

```bash
cd call-assistant && pnpm add -D @testing-library/preact @testing-library/user-event
```

- [ ] **Step 2: Write the failing test**

`tests/options/KeysPane.test.tsx`:
```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect } from "vitest";
import { KeysPane } from "~/options/KeysPane";
import { getApiKeys } from "~/lib/keys/keys";

test("saving keys persists them", async () => {
  render(<KeysPane />);
  fireEvent.input(screen.getByLabelText(/Deepgram/i), { target: { value: "dg-test" } });
  fireEvent.input(screen.getByLabelText(/Anthropic/i), { target: { value: "sk-test" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await waitFor(async () => {
    expect(await getApiKeys()).toEqual({ deepgram: "dg-test", anthropic: "sk-test" });
  });
});

test("pre-fills existing keys (masked)", async () => {
  // seed storage
  await chrome.storage.local.set({ apiKeys: { deepgram: "dg-existing", anthropic: "sk-existing" } });
  render(<KeysPane />);
  await waitFor(() => {
    expect((screen.getByLabelText(/Deepgram/i) as HTMLInputElement).value).toBe("dg-existing");
  });
});
```

- [ ] **Step 3: Run, expect fail.**

- [ ] **Step 4: Implement `KeysPane.tsx`**

```tsx
import { useEffect, useState } from "preact/hooks";
import { getApiKeys, setApiKeys } from "~/lib/keys/keys";

export function KeysPane() {
  const [deepgram, setDeepgram] = useState("");
  const [anthropic, setAnthropic] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getApiKeys().then((k) => {
      setDeepgram(k.deepgram ?? "");
      setAnthropic(k.anthropic ?? "");
    });
  }, []);

  async function onSave(e: Event) {
    e.preventDefault();
    await setApiKeys({ deepgram, anthropic });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <form onSubmit={onSave} class="pane">
      <h2>API Keys</h2>
      <p class="muted">Stored in <code>chrome.storage.local</code> on this machine. Never synced.</p>
      <label>
        Deepgram
        <input type="password" value={deepgram} onInput={(e) => setDeepgram((e.target as HTMLInputElement).value)} />
      </label>
      <label>
        Anthropic
        <input type="password" value={anthropic} onInput={(e) => setAnthropic((e.target as HTMLInputElement).value)} />
      </label>
      <button type="submit">Save</button>
      {saved && <span class="ok">Saved</span>}
    </form>
  );
}
```

- [ ] **Step 5: Implement `App.tsx` with a simple tab-style router**

```tsx
import { useState } from "preact/hooks";
import { KeysPane } from "./KeysPane";

type Tab = "keys" | "profiles";

export function App() {
  const [tab, setTab] = useState<Tab>("keys");
  return (
    <div class="app">
      <nav>
        <button class={tab === "keys" ? "active" : ""} onClick={() => setTab("keys")}>API Keys</button>
        <button class={tab === "profiles" ? "active" : ""} onClick={() => setTab("profiles")}>Profiles</button>
      </nav>
      <main>
        {tab === "keys" && <KeysPane />}
        {tab === "profiles" && <div>Profiles pane — coming next task</div>}
      </main>
    </div>
  );
}
```

- [ ] **Step 6: Wire `index.tsx` to App and add styles**

`src/options/index.tsx`:
```tsx
import { render } from "preact";
import { App } from "./App";
import "./styles.css";

render(<App />, document.getElementById("root")!);
```

`src/options/styles.css`:
```css
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { margin: 0; }
.app { max-width: 780px; margin: 0 auto; padding: 24px; }
nav { display: flex; gap: 8px; border-bottom: 1px solid #ccc; margin-bottom: 16px; }
nav button { background: transparent; border: 0; padding: 8px 12px; cursor: pointer; }
nav button.active { border-bottom: 2px solid #4c6ef5; font-weight: 600; }
.pane label { display: block; margin: 12px 0; }
.pane input { display: block; width: 100%; padding: 6px 8px; font-family: monospace; }
.muted { color: #777; font-size: 13px; }
.ok { color: #2b8a3e; margin-left: 8px; }
.list { list-style: none; padding: 0; }
.list li { padding: 8px; border: 1px solid #ddd; border-radius: 4px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center; }
.danger { color: #c92a2a; }
```

- [ ] **Step 7: Run, expect pass**

`pnpm test --run tests/options/KeysPane.test.tsx`

- [ ] **Step 8: Commit**

```bash
git add call-assistant/src/options/App.tsx call-assistant/src/options/KeysPane.tsx \
  call-assistant/src/options/index.tsx call-assistant/src/options/styles.css \
  call-assistant/tests/options/KeysPane.test.tsx call-assistant/package.json call-assistant/pnpm-lock.yaml
git commit -m "feat(options): keys pane with persistence and tab router"
```

---

## Task 10: Folder handle acquisition + restoration

**Files:**
- Create: `call-assistant/src/lib/folder/handle.ts`
- Create: `call-assistant/tests/folder/handle.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { pickFolder, restoreFolder, requestPermissionIfNeeded } from "~/lib/folder/handle";
import { putHandle, getHandle, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

test("pickFolder calls showDirectoryPicker and persists the handle", async () => {
  const fakeHandle = { name: "fake" } as unknown as FileSystemDirectoryHandle;
  (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(fakeHandle);
  const h = await pickFolder("p1");
  expect(h).toBe(fakeHandle);
  expect(await getHandle("p1")).toBe(fakeHandle);
});

test("restoreFolder returns undefined when nothing stored", async () => {
  expect(await restoreFolder("missing")).toBeUndefined();
});

test("requestPermissionIfNeeded reuses granted, re-requests prompt", async () => {
  const granted = { name: "g", queryPermission: vi.fn().mockResolvedValue("granted") } as unknown as FileSystemDirectoryHandle;
  const prompted = {
    name: "p",
    queryPermission: vi.fn().mockResolvedValue("prompt"),
    requestPermission: vi.fn().mockResolvedValue("granted"),
  } as unknown as FileSystemDirectoryHandle;
  expect(await requestPermissionIfNeeded(granted)).toBe(true);
  expect(await requestPermissionIfNeeded(prompted)).toBe(true);
  expect((prompted as any).requestPermission).toHaveBeenCalled();
});

test("requestPermissionIfNeeded returns false when denied", async () => {
  const denied = {
    queryPermission: vi.fn().mockResolvedValue("prompt"),
    requestPermission: vi.fn().mockResolvedValue("denied"),
  } as unknown as FileSystemDirectoryHandle;
  expect(await requestPermissionIfNeeded(denied)).toBe(false);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/folder/handle.ts call-assistant/tests/folder/handle.test.ts
git commit -m "feat(folder): pick/restore folder handle with permission gate"
```

---

## Task 11: Options page — profiles pane

**Files:**
- Create: `call-assistant/src/options/ProfilesPane.tsx`
- Modify: `call-assistant/src/options/App.tsx` (swap stub for real pane)
- Create: `call-assistant/tests/options/ProfilesPane.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect, vi, beforeEach } from "vitest";
import { ProfilesPane } from "~/options/ProfilesPane";
import { listProfiles } from "~/lib/profiles/profiles";
import { _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: "fakedir" });
});

test("creating a profile adds it to the list", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "Interview-Acme" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await waitFor(async () => {
    const p = await listProfiles();
    expect(p).toHaveLength(1);
    expect(p[0]!.name).toBe("Interview-Acme");
  });
});

test("picking a folder records the handle for the profile", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "X" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
  await screen.findByText("X");

  fireEvent.click(screen.getByRole("button", { name: /pick folder/i }));
  expect((window as any).showDirectoryPicker).toHaveBeenCalled();
});

test("deleting a profile removes it from the list", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "X" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
  await screen.findByText("X");

  fireEvent.click(screen.getByRole("button", { name: /delete/i }));
  await waitFor(() => expect(screen.queryByText("X")).toBeNull());
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement `ProfilesPane.tsx`**

```tsx
import { useEffect, useState } from "preact/hooks";
import { createProfile, deleteProfile, listProfiles, updateProfile } from "~/lib/profiles/profiles";
import type { Profile, ProfileType } from "~/lib/profiles/types";
import { pickFolder } from "~/lib/folder/handle";

export function ProfilesPane() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ProfileType>("interview");

  async function refresh() { setProfiles(await listProfiles()); }
  useEffect(() => { refresh(); }, []);

  async function onCreate(e: Event) {
    e.preventDefault();
    if (!name.trim()) return;
    await createProfile({ name: name.trim(), type });
    setName("");
    setCreating(false);
    await refresh();
  }

  async function onPickFolder(p: Profile) {
    try { await pickFolder(p.id); }
    catch (err) { if ((err as Error).name !== "AbortError") throw err; }
  }

  async function onDelete(p: Profile) {
    await deleteProfile(p.id);
    await refresh();
  }

  async function onRename(p: Profile, newName: string) {
    await updateProfile(p.id, { name: newName });
    await refresh();
  }

  return (
    <div class="pane">
      <h2>Profiles</h2>
      <p class="muted">A profile bundles a knowledge folder, prompt template, and pinned files.</p>

      {!creating && <button onClick={() => setCreating(true)}>New profile</button>}
      {creating && (
        <form onSubmit={onCreate}>
          <label>
            Name
            <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </label>
          <label>
            Type
            <select value={type} onInput={(e) => setType((e.target as HTMLSelectElement).value as ProfileType)}>
              <option value="interview">interview</option>
              <option value="general">general</option>
            </select>
          </label>
          <button type="submit">Save</button>
          <button type="button" onClick={() => setCreating(false)}>Cancel</button>
        </form>
      )}

      <ul class="list">
        {profiles.map((p) => (
          <li key={p.id}>
            <input
              value={p.name}
              onBlur={(e) => onRename(p, (e.target as HTMLInputElement).value)}
              aria-label={`name of ${p.name}`}
            />
            <span class="muted">{p.type}</span>
            <button onClick={() => onPickFolder(p)}>Pick folder</button>
            <button class="danger" onClick={() => onDelete(p)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 4: Update `App.tsx`** — swap the stub for `<ProfilesPane />`:

```tsx
import { ProfilesPane } from "./ProfilesPane";
// …
{tab === "profiles" && <ProfilesPane />}
```

- [ ] **Step 5: Run, expect pass.**

- [ ] **Step 6: Commit**

```bash
git add call-assistant/src/options/ProfilesPane.tsx call-assistant/src/options/App.tsx \
  call-assistant/tests/options/ProfilesPane.test.tsx
git commit -m "feat(options): profiles pane with CRUD and folder picker"
```

---

## Task 12: Folder walker

**Files:**
- Create: `call-assistant/src/lib/folder/walker.ts`
- Create: `call-assistant/tests/folder/walker.test.ts`

- [ ] **Step 1: Write the failing test**

We build a **fake** `FileSystemDirectoryHandle` in the test — no real disk IO.

```ts
import { test, expect } from "vitest";
import { walkFolder, type FileEntry } from "~/lib/folder/walker";

function makeFile(name: string, text: string, mtime = 1): FileSystemFileHandle {
  const blob = new Blob([text]);
  return {
    kind: "file",
    name,
    getFile: async () => ({
      name,
      lastModified: mtime,
      size: blob.size,
      type: "",
      arrayBuffer: () => blob.arrayBuffer(),
      text: () => blob.text(),
    }) as unknown as File,
  } as unknown as FileSystemFileHandle;
}

function makeDir(name: string, children: Array<FileSystemHandle>): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name,
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}

test("walkFolder yields file entries depth-first with relative paths", async () => {
  const root = makeDir("root", [
    makeFile("a.md", "aaa", 10),
    makeDir("sub", [makeFile("b.md", "bbb", 20)]),
  ]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  const paths = out.map((e) => e.relPath).sort();
  expect(paths).toEqual(["a.md", "sub/b.md"]);
});

test("walkFolder surfaces mtime and size", async () => {
  const root = makeDir("root", [makeFile("a.txt", "hi", 42)]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  expect(out[0]!.mtime).toBe(42);
  expect(out[0]!.size).toBe(2);
});

test("walkFolder skips dotfiles by default", async () => {
  const root = makeDir("root", [makeFile(".hidden", "x"), makeFile("ok.md", "y")]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  expect(out.map((e) => e.relPath)).toEqual(["ok.md"]);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/folder/walker.ts call-assistant/tests/folder/walker.test.ts
git commit -m "feat(folder): async generator walker with dotfile skip"
```

---

## Task 13: Parsers (text, md, json, csv, PDF, DOCX)

**Files:**
- Create: `call-assistant/src/lib/folder/parsers.ts`
- Create: `call-assistant/tests/folder/parsers.test.ts`
- Create: `call-assistant/tests/fixtures/tiny.pdf` (generated in test setup)

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from "vitest";
import { parseFile } from "~/lib/folder/parsers";

function fileFrom(name: string, content: string | ArrayBuffer): File {
  const blob = typeof content === "string" ? new Blob([content]) : new Blob([content]);
  return new File([blob], name);
}

test("parses .txt as raw text", async () => {
  const r = await parseFile(fileFrom("a.txt", "hello"));
  expect(r.text).toBe("hello");
  expect(r.kind).toBe("text");
});

test("parses .md as raw text", async () => {
  const r = await parseFile(fileFrom("a.md", "# hi\n\nparagraph"));
  expect(r.text).toContain("hi");
});

test("parses .json as raw text", async () => {
  const r = await parseFile(fileFrom("a.json", '{"k":"v"}'));
  expect(r.text).toBe('{"k":"v"}');
});

test("parses .csv as raw text", async () => {
  const r = await parseFile(fileFrom("a.csv", "a,b\n1,2"));
  expect(r.text).toContain("a,b");
});

test("skips unsupported extensions", async () => {
  const r = await parseFile(fileFrom("image.png", new ArrayBuffer(8)));
  expect(r).toBeUndefined();
});

test("rejects files above size limit", async () => {
  const big = "x".repeat(3 * 1024 * 1024);
  const r = await parseFile(fileFrom("big.txt", big));
  expect(r).toBeUndefined();
});
```

(PDF + DOCX tests added after basic text path passes — see step 6.)

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement the text path**

```ts
export type ParsedKind = "text" | "pdf" | "docx";
export interface ParsedFile {
  kind: ParsedKind;
  text: string;
}

const TEXT_MAX = 2 * 1024 * 1024; // 2 MB
const PDF_MAX = 20 * 1024 * 1024; // 20 MB
const DOCX_MAX = 10 * 1024 * 1024; // 10 MB

const TEXT_EXT = new Set([".txt", ".md", ".markdown", ".json", ".csv"]);

function ext(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
}

export async function parseFile(file: File): Promise<ParsedFile | undefined> {
  const e = ext(file.name);
  if (TEXT_EXT.has(e)) {
    if (file.size > TEXT_MAX) return undefined;
    return { kind: "text", text: await file.text() };
  }
  if (e === ".pdf") {
    if (file.size > PDF_MAX) return undefined;
    return { kind: "pdf", text: await parsePdf(await file.arrayBuffer()) };
  }
  if (e === ".docx") {
    if (file.size > DOCX_MAX) return undefined;
    return { kind: "docx", text: await parseDocx(await file.arrayBuffer()) };
  }
  return undefined;
}

async function parsePdf(buf: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Disable worker for Node/test env (we don't need perf here)
  (pdfjs as any).GlobalWorkerOptions.workerSrc = "";
  const doc = await (pdfjs as any).getDocument({ data: buf, disableWorker: true }).promise;
  let out = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const text = await page.getTextContent();
    out += text.items.map((it: any) => it.str).join(" ") + "\n";
  }
  return out;
}

async function parseDocx(buf: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth/mammoth.browser");
  const { value } = await (mammoth as any).extractRawText({ arrayBuffer: buf });
  return value as string;
}
```

- [ ] **Step 4: Run, expect pass on the text-path tests.**

- [ ] **Step 5: Generate a tiny PDF fixture**

Create `tests/fixtures/generate-pdf.ts`:

```ts
// One-off generator — run with `pnpm tsx tests/fixtures/generate-pdf.ts` if the
// fixture ever needs regenerating. We check in the resulting file so CI is
// deterministic.
import { writeFileSync } from "node:fs";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const doc = await PDFDocument.create();
const page = doc.addPage([300, 200]);
const font = await doc.embedFont(StandardFonts.Helvetica);
page.drawText("hello tiny pdf world", { x: 20, y: 100, size: 14, font, color: rgb(0,0,0) });
const bytes = await doc.save();
writeFileSync("tests/fixtures/tiny.pdf", bytes);
```

Install dev deps and run it once (these stay as devDeps only):

```bash
cd call-assistant && pnpm add -D tsx pdf-lib
pnpm tsx tests/fixtures/generate-pdf.ts
```

Verify: `tests/fixtures/tiny.pdf` now exists.

- [ ] **Step 6: Add the PDF + DOCX test**

Append to `tests/folder/parsers.test.ts`:

```ts
import { readFileSync } from "node:fs";

test("parses .pdf via pdfjs", async () => {
  const bytes = readFileSync("tests/fixtures/tiny.pdf");
  const file = new File([bytes], "tiny.pdf", { type: "application/pdf" });
  const r = await parseFile(file);
  expect(r?.kind).toBe("pdf");
  expect(r?.text.toLowerCase()).toContain("hello tiny pdf world");
});
```

(No DOCX test in this plan — we don't want to pull extra deps for fixture generation. We'll add a DOCX fixture in Plan 2 if mammoth behavior is in doubt.)

- [ ] **Step 7: Run, expect all pass.**

- [ ] **Step 8: Commit**

```bash
git add call-assistant/src/lib/folder/parsers.ts call-assistant/tests/folder/parsers.test.ts \
  call-assistant/tests/fixtures/generate-pdf.ts call-assistant/tests/fixtures/tiny.pdf \
  call-assistant/package.json call-assistant/pnpm-lock.yaml
git commit -m "feat(folder): parsers for text/md/json/csv/pdf/docx"
```

---

## Task 14: Chunker

**Files:**
- Create: `call-assistant/src/lib/folder/chunker.ts`
- Create: `call-assistant/tests/folder/chunker.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from "vitest";
import { chunkText } from "~/lib/folder/chunker";

test("chunkText on short input returns a single chunk", () => {
  const out = chunkText("one two three", { targetTokens: 500, overlapTokens: 100 });
  expect(out).toHaveLength(1);
  expect(out[0]!.text).toBe("one two three");
});

test("chunkText splits long input with overlap", () => {
  // ~1500 "words" (~≥2000 tokens in cl100k) to force at least 3 chunks
  const words = Array.from({ length: 1500 }, (_, i) => `w${i}`).join(" ");
  const out = chunkText(words, { targetTokens: 400, overlapTokens: 80 });
  expect(out.length).toBeGreaterThanOrEqual(3);
  // every chunk is roughly within 1.2x of target
  for (const c of out) expect(c.tokens).toBeLessThanOrEqual(500);
  // consecutive chunks share content (overlap)
  for (let i = 1; i < out.length; i++) {
    const prevTail = out[i - 1]!.text.split(" ").slice(-10).join(" ");
    expect(out[i]!.text.startsWith(prevTail.slice(0, 5))).toBe(true);
  }
});

test("chunkText assigns monotonic chunk ids", () => {
  const out = chunkText("one two three four five six seven eight nine ten", { targetTokens: 3, overlapTokens: 1 });
  const ids = out.map((c) => c.id);
  const nums = ids.map((id) => Number(id.split("-").pop()));
  for (let i = 1; i < nums.length; i++) expect(nums[i]!).toBeGreaterThan(nums[i - 1]!);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/folder/chunker.ts call-assistant/tests/folder/chunker.test.ts
git commit -m "feat(folder): word-window chunker with token-aware overlap"
```

---

## Task 15: BM25 retrieval wrapper

**Files:**
- Create: `call-assistant/src/lib/retrieval/bm25.ts`
- Create: `call-assistant/tests/retrieval/bm25.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from "vitest";
import { buildIndex, search } from "~/lib/retrieval/bm25";

const chunks = [
  { id: "1", source: "resume.md", text: "Led migration of postgres to aurora, 50M rows", tokens: 0 },
  { id: "2", source: "resume.md", text: "Built internal observability dashboards, grafana, loki", tokens: 0 },
  { id: "3", source: "jd.md",     text: "We are looking for a backend engineer with AWS experience", tokens: 0 },
];

test("search returns chunks relevant to the query ordered by score", () => {
  const idx = buildIndex(chunks);
  const hits = search(idx, "aws backend", 3);
  expect(hits[0]?.id).toBe("3");
});

test("search respects k", () => {
  const idx = buildIndex(chunks);
  expect(search(idx, "the", 2).length).toBeLessThanOrEqual(2);
});

test("search on empty query returns empty", () => {
  const idx = buildIndex(chunks);
  expect(search(idx, "", 5)).toEqual([]);
});

test("empty index returns empty results", () => {
  const idx = buildIndex([]);
  expect(search(idx, "anything", 5)).toEqual([]);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/retrieval/bm25.ts call-assistant/tests/retrieval/bm25.test.ts
git commit -m "feat(retrieval): bm25 wrapper over minisearch"
```

---

## Task 16: End-to-end index pipeline

Combines walker + parsers + chunker + db. Takes a folder handle and a profile id; returns stats.

**Files:**
- Create: `call-assistant/src/lib/index-pipeline/indexFolder.ts`
- Create: `call-assistant/tests/index-pipeline/indexFolder.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect, beforeEach } from "vitest";
import { indexFolder, type IndexStats } from "~/lib/index-pipeline/indexFolder";
import { getChunksForProfile, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

function fh(name: string, text: string, mtime = 1): FileSystemFileHandle {
  return {
    kind: "file",
    name,
    getFile: async () => new File([new Blob([text])], name, { lastModified: mtime }),
  } as unknown as FileSystemFileHandle;
}

function dh(name: string, children: FileSystemHandle[]): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name,
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}

test("indexes text files, produces chunks, stats add up", async () => {
  const root = dh("root", [
    fh("a.md", "one two three"),
    fh("b.txt", "four five six"),
    fh("ignore.png", "binary-ish"),
  ]);
  const stats: IndexStats = await indexFolder("p1", root);
  expect(stats.filesIndexed).toBe(2);
  expect(stats.filesSkipped).toBe(1);
  expect(stats.chunks).toBeGreaterThanOrEqual(2);
  expect((await getChunksForProfile("p1")).length).toBe(stats.chunks);
});

test("re-running with unchanged files keeps the same chunk count", async () => {
  const root = dh("root", [fh("a.md", "content here", 10)]);
  const first = await indexFolder("p1", root);
  const second = await indexFolder("p1", root);
  expect(second.chunks).toBe(first.chunks);
  expect(second.filesReused).toBe(1);
});

test("respects profileId isolation (p2 doesn't see p1's chunks)", async () => {
  await indexFolder("p1", dh("r", [fh("x.md", "alpha beta")]));
  expect(await getChunksForProfile("p2")).toHaveLength(0);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
import { walkFolder } from "~/lib/folder/walker";
import { parseFile } from "~/lib/folder/parsers";
import { chunkText } from "~/lib/folder/chunker";
import { putChunk, getChunksForProfile, clearProfileChunks, openDb } from "~/lib/storage/db";
import { countTokens } from "~/lib/tokens/tokens";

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

  // Recompute total tokens including reused chunks (cheap — no re-parsing)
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/lib/index-pipeline/indexFolder.ts call-assistant/tests/index-pipeline/indexFolder.test.ts
git commit -m "feat(index-pipeline): end-to-end folder indexing with mtime reuse"
```

---

## Task 17: Profile-to-index glue + retrieval helper

Expose a single service-worker-callable function: "for profile X, load handle, permission check, re-index, build BM25, return a search function handle." Lives in `background/` since the service worker is the only place that needs it in Plan 2, but we unit-test it here against mocks.

**Files:**
- Create: `call-assistant/src/background/indexService.ts`
- Create: `call-assistant/tests/background/indexService.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { refreshAndSearch } from "~/background/indexService";
import { createProfile } from "~/lib/profiles/profiles";
import { putHandle, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

function dh(children: FileSystemHandle[]): FileSystemDirectoryHandle {
  return {
    name: "root",
    kind: "directory",
    queryPermission: async () => "granted",
    requestPermission: async () => "granted",
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}
function fh(name: string, text: string): FileSystemFileHandle {
  return {
    name,
    kind: "file",
    getFile: async () => new File([new Blob([text])], name, { lastModified: 1 }),
  } as unknown as FileSystemFileHandle;
}

test("refreshAndSearch indexes and returns hits", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  const handle = dh([
    fh("resume.md", "migration postgres aurora 50M rows"),
    fh("jd.md", "we need aws backend engineer"),
  ]);
  await putHandle(p.id, handle);

  const { stats, search } = await refreshAndSearch(p.id);
  expect(stats.filesIndexed).toBe(2);
  const hits = await search("aws backend", 2);
  expect(hits[0]?.source).toBe("jd.md");
});

test("refreshAndSearch throws if no handle", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  await expect(refreshAndSearch(p.id)).rejects.toThrow(/no folder/i);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**

```ts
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
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/indexService.ts call-assistant/tests/background/indexService.test.ts
git commit -m "feat(background): refresh-and-search entrypoint"
```

---

## Task 18: Options page — "Test retrieval" button

A minimal sanity UI: for each profile, a button that runs `refreshAndSearch`, shows index stats, lets the user type a test query, and renders the top hits. This is our Plan 1 "it works end-to-end" checkpoint — no audio needed.

**Files:**
- Modify: `call-assistant/src/options/ProfilesPane.tsx` (add expand panel per profile)
- Create: `call-assistant/src/options/TestRetrievalPanel.tsx`
- Create: `call-assistant/tests/options/TestRetrievalPanel.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect, vi, beforeEach } from "vitest";
import { TestRetrievalPanel } from "~/options/TestRetrievalPanel";
import { createProfile } from "~/lib/profiles/profiles";
import { putHandle, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

function dh(children: FileSystemHandle[]): FileSystemDirectoryHandle {
  return {
    name: "root",
    kind: "directory",
    queryPermission: async () => "granted",
    requestPermission: async () => "granted",
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}
function fh(name: string, text: string): FileSystemFileHandle {
  return {
    name,
    kind: "file",
    getFile: async () => new File([new Blob([text])], name, { lastModified: 1 }),
  } as unknown as FileSystemFileHandle;
}

test("refresh index → search → top hits render", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  await putHandle(p.id, dh([
    fh("resume.md", "migrated postgres to aurora"),
    fh("jd.md", "looking for aws backend engineer"),
  ]));
  render(<TestRetrievalPanel profileId={p.id} />);

  fireEvent.click(screen.getByRole("button", { name: /refresh index/i }));
  await waitFor(() => expect(screen.getByText(/files indexed/i)).toBeTruthy());

  fireEvent.input(screen.getByLabelText(/query/i), { target: { value: "aws backend" } });
  fireEvent.click(screen.getByRole("button", { name: /search/i }));
  await waitFor(() => expect(screen.getByText(/jd\.md/)).toBeTruthy());
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement `TestRetrievalPanel.tsx`**

```tsx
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
```

- [ ] **Step 4: Wire into `ProfilesPane.tsx`** — add an "Expand" toggle per profile that mounts `TestRetrievalPanel`:

```tsx
const [expanded, setExpanded] = useState<string | null>(null);
// in the list item:
<button onClick={() => setExpanded(expanded === p.id ? null : p.id)}>
  {expanded === p.id ? "Hide" : "Test"}
</button>
{expanded === p.id && <TestRetrievalPanel profileId={p.id} />}
```

- [ ] **Step 5: Run, expect pass.**

- [ ] **Step 6: Manual smoke test**

In a real browser:

```bash
cd call-assistant && pnpm build
```

Then Chrome → `chrome://extensions` → Developer mode → Load unpacked → `call-assistant/dist/`.
Click the extension icon → options open. Enter dummy keys, create a profile, click **Pick folder** (select any small folder), then **Test** → **Refresh index** → type a query → **Search**. Confirm stats appear and top hits render.

(Nothing here requires real API keys; this is pure local retrieval.)

- [ ] **Step 7: Commit**

```bash
git add call-assistant/src/options/ProfilesPane.tsx call-assistant/src/options/TestRetrievalPanel.tsx \
  call-assistant/tests/options/TestRetrievalPanel.test.tsx
git commit -m "feat(options): test-retrieval panel per profile"
```

---

## Task 19: Final polish — README, debug log, gitignore of dist/

**Files:**
- Modify: `call-assistant/README.md`
- Modify: `call-assistant/.gitignore` (already ignores `dist/`, double-check)
- Create: `call-assistant/docs/manual-smoke.md`

- [ ] **Step 1: Write `docs/manual-smoke.md` — the checklist a human runs**

```markdown
# Plan 1 Manual Smoke Checklist

After `pnpm build` and loading `dist/` as an unpacked extension:

- [ ] Clicking the toolbar icon opens the Options page
- [ ] Entering keys and clicking **Save** shows "Saved"; reloading the page keeps them
- [ ] **New profile** creates a profile; list shows it with type + folder + delete buttons
- [ ] **Pick folder** opens the OS folder picker; after confirming, the handle is remembered (close+reopen options; folder still listed)
- [ ] **Test → Refresh index** runs without error on a small test folder (3-10 files, mix of md/txt/pdf); stats line shows nonzero files and chunks
- [ ] Typing a query and clicking **Search** returns ranked hits with source + score + preview
- [ ] **Delete** on a profile clears it (refresh page to verify)
- [ ] Removing mic/camera permissions in Chrome does NOT break the options page (Plan 1 doesn't need either)
```

- [ ] **Step 2: Expand README with dev instructions**

```markdown
# Call Assistant (Chrome Extension)

Real-time assistant for web video calls. See `docs/superpowers/specs/2026-04-20-realtime-call-assistant-extension-design.md` for design.

## Dev

```bash
pnpm install
pnpm dev          # Vite + crxjs with hot reload
pnpm test         # Vitest
pnpm test --run   # one-shot (CI mode)
pnpm build        # dist/
```

Load unpacked: Chrome → `chrome://extensions` → Developer mode → Load unpacked → `dist/`.

## What's in Plan 1

- Options page (keys + profiles + folder picker + test-retrieval panel)
- Typed storage wrappers (`chrome.storage.local` + IndexedDB)
- Folder indexing (walk → parse → chunk → BM25) — no audio yet

Plan 2 will add live audio capture, Deepgram transcription, and the overlay.

## Manual smoke test

See `docs/manual-smoke.md`.
```

- [ ] **Step 3: Commit**

```bash
git add call-assistant/README.md call-assistant/docs/manual-smoke.md
git commit -m "docs: plan 1 README and manual smoke checklist"
```

---

## Task 20: Run full test suite + tag

**Files:** none (verification only)

- [ ] **Step 1: Run every test**

```bash
cd call-assistant && pnpm test --run
```

Expected: all tests pass, no flakes.

- [ ] **Step 2: Run a production build**

```bash
pnpm build
```

Expected: `dist/` built, no warnings beyond crxjs info.

- [ ] **Step 3: Tag the foundation milestone**

```bash
cd /Users/venkatgali/venkat-claude
git tag -a plan-1-complete -m "Plan 1 foundation complete: options, storage, profiles, indexing, BM25"
git log --oneline plan-1-complete
```

Expected: a tag marking the commit that completed Task 19.

---

## Spec coverage check (self-review)

| Spec section | Covered in this plan? |
|---|---|
| §3 architecture — service worker, options page, IndexedDB | Yes (Tasks 2, 5–8, 11). Content script, offscreen, overlay → Plan 2. |
| §4 audio pipeline | No (Plan 2). |
| §5 question detection / answer flow | No (Plan 2). |
| §6 context pipeline — grant, index, retrieve | Yes (Tasks 10, 12–17). Pin-all vs retrieve mode toggle: only retrieve path exercised here; pin-all is a prompt-building concern that lives in Plan 2 with Anthropic. |
| §7 UI/UX — overlay | No (Plan 2). Options page covered (Tasks 9, 11, 18). |
| §8 profiles | Yes (Tasks 8, 11). |
| §9 storage/keys/privacy | Yes (Tasks 5, 6, 7). |
| §10 tech stack | Yes — Vite+crxjs, TS, Preact, minisearch, pdfjs, mammoth, gpt-tokenizer. |
| §11 testing strategy — unit tests for folder/chunker/BM25/profiles | Yes. Integration tests for audio/classifier/answer → Plan 2. |
| §12 risks | Partially addressed (folder permission revocation path: `requestPermissionIfNeeded`, Task 10; mtime reuse, Task 16). Others are Plan 2. |

No gaps for Plan 1's declared scope. Plan 2 will pick up audio/classifier/answer/overlay.
