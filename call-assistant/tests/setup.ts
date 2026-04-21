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
