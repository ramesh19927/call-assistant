import { test, expect, vi, beforeEach } from "vitest";
import { openDeepgram, type Transcript } from "~/background/deepgramClient";

class MockWS {
  static last: MockWS;
  url: string;
  protocols: string | string[] | undefined;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: ((ev: CloseEvent) => void) | (() => void);
  onerror?: (e: unknown) => void;
  sent: any[] = [];
  readyState = 0;
  constructor(url: string, protocols?: string | string[]) {
    this.url = url; this.protocols = protocols; MockWS.last = this;
    setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0);
  }
  send(x: any) { this.sent.push(x); }
  close() { this.readyState = 3; (this.onclose as any)?.({ code: 1000 }); }
}

beforeEach(() => {
  (globalThis as any).WebSocket = MockWS;
  (globalThis as any).chrome = { storage: { local: { get: async () => ({ apiKeys: { deepgram: "dg-test" } }) } } };
  vi.stubGlobal("fetch", async () => ({ ok: true, status: 200 }));
});

test("opens WS with multichannel config and subprotocol auth for stereo capture", async () => {
  const client = await openDeepgram({ channelCount: 2, onTranscript: () => {} });
  expect(MockWS.last.url).toMatch(/multichannel=true/);
  expect(MockWS.last.url).toMatch(/channels=2/);
  expect(MockWS.last.url).toMatch(/nova-3/);
  expect(MockWS.last.protocols).toEqual(["token", "dg-test"]);
  client.close();
});

test("maps multichannel transcripts by channel_index", async () => {
  const transcripts: Transcript[] = [];
  const client = await openDeepgram({ channelCount: 2, onTranscript: (t) => transcripts.push(t) });
  await new Promise((r) => setTimeout(r, 5));
  MockWS.last.onmessage!({
    data: JSON.stringify({
      is_final: true,
      channel_index: [0, 2],
      channel: { alternatives: [{ transcript: "hello there", words: [] }] },
    }),
  });
  expect(transcripts[0]).toMatchObject({ speaker: "other", text: "hello there", isFinal: true });
  MockWS.last.onmessage!({
    data: JSON.stringify({
      is_final: false,
      channel_index: [1, 2],
      channel: { alternatives: [{ transcript: "replying now", words: [] }] },
    }),
  });
  expect(transcripts[1]).toMatchObject({ speaker: "me", text: "replying now", isFinal: false });
  client.close();
});

test("falls back to diarization for mono capture", async () => {
  const transcripts: Transcript[] = [];
  const client = await openDeepgram({ channelCount: 1, onTranscript: (t) => transcripts.push(t) });
  await new Promise((r) => setTimeout(r, 5));
  MockWS.last.onmessage!({ data: JSON.stringify({
    is_final: true,
    channel: { alternatives: [{
      transcript: "hi how are you",
      words: [
        { word: "hi", speaker: 0 },
        { word: "how", speaker: 1 },
        { word: "are", speaker: 1 },
        { word: "you", speaker: 1 },
      ],
    }] },
  }) });
  expect(transcripts).toHaveLength(2);
  expect(transcripts[0]).toMatchObject({ speaker: "other", text: "hi" });
  expect(transcripts[1]).toMatchObject({ speaker: "me", text: "how are you" });
  client.close();
});

test("emits interim as 'other' without speaker split for mono capture", async () => {
  const transcripts: Transcript[] = [];
  const client = await openDeepgram({ channelCount: 1, onTranscript: (t) => transcripts.push(t) });
  await new Promise((r) => setTimeout(r, 5));
  MockWS.last.onmessage!({ data: JSON.stringify({ is_final: false, channel: { alternatives: [{ transcript: "typing..." }] } }) });
  expect(transcripts[0]).toMatchObject({ speaker: "other", isFinal: false });
  client.close();
});

test("sendPcm forwards binary to WS", async () => {
  const client = await openDeepgram({ channelCount: 2, onTranscript: () => {} });
  await new Promise((r) => setTimeout(r, 5));
  const buf = new ArrayBuffer(32);
  client.sendPcm(buf);
  expect(MockWS.last.sent.at(-1)).toBe(buf);
  client.close();
});
