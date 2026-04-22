import { test, expect, vi, beforeEach } from "vitest";
import { startCapture, stopCapture, _resetForTests } from "~/background/offscreenManager";
import { armCaptureForTab, _resetCaptureArmForTests } from "~/background/capturePermission";

type Cmd = { type: string; cmd?: string; streamId?: string };

let sent: Cmd[];
let hasDoc: boolean;
let created: Array<{ url: string; reasons: string[]; justification: string }>;
let closeCalls: number;

beforeEach(() => {
  _resetForTests();
  _resetCaptureArmForTests();
  sent = [];
  hasDoc = false;
  created = [];
  closeCalls = 0;
  (globalThis as any).chrome = {
    runtime: {
      sendMessage: async (msg: Cmd) => { sent.push(msg); return { ok: true }; },
      lastError: undefined,
    },
    offscreen: {
      Reason: { USER_MEDIA: "USER_MEDIA" },
      hasDocument: async () => hasDoc,
      createDocument: async (opts: any) => { created.push(opts); hasDoc = true; },
      closeDocument: async () => { closeCalls++; hasDoc = false; },
    },
    tabCapture: {
      getMediaStreamId: (
        _opts: { targetTabId: number },
        cb: (id: string) => void,
      ) => cb("stream-123"),
    },
  };
});

test("startCapture creates offscreen doc, gets stream id, and sends start cmd", async () => {
  armCaptureForTab(42);
  await startCapture(42);
  expect(created).toHaveLength(1);
  expect(created[0]!.reasons).toEqual(["USER_MEDIA"]);
  expect(sent).toEqual([{ type: "offscreen-cmd", cmd: "start", streamId: "stream-123" }]);
});

test("startCapture reuses existing offscreen doc when already present", async () => {
  hasDoc = true;
  armCaptureForTab(42);
  await startCapture(42);
  expect(created).toHaveLength(0);
  expect(sent[0]?.cmd).toBe("start");
});

test("stopCapture sends stop cmd and closes doc when started", async () => {
  armCaptureForTab(42);
  await startCapture(42);
  sent.length = 0;
  await stopCapture();
  expect(sent).toEqual([{ type: "offscreen-cmd", cmd: "stop", streamId: undefined }]);
  expect(closeCalls).toBe(1);
});

test("stopCapture is a no-op when never started", async () => {
  await stopCapture();
  expect(sent).toEqual([]);
  expect(closeCalls).toBe(0);
});

test("startCapture rejects when tabCapture returns no stream id", async () => {
  armCaptureForTab(42);
  (globalThis as any).chrome.tabCapture.getMediaStreamId = (
    _opts: any,
    cb: (id?: string) => void,
  ) => {
    (globalThis as any).chrome.runtime.lastError = { message: "Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured." };
    cb(undefined);
  };
  await expect(startCapture(42)).rejects.toThrow(/click the call assistant extension icon/i);
});

test("startCapture rejects with guidance when the tab has not been armed", async () => {
  await expect(startCapture(42)).rejects.toThrow(/click the call assistant extension icon/i);
});
