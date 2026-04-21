import { test, expect, vi, beforeEach } from "vitest";
import { openDeepgram, type Transcript } from "~/background/deepgramClient";

class MockWS {
  static last: MockWS;
  url: string;
  protocols: string | string[] | undefined;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  sent: any[] = [];
  readyState = 0;
  constructor(url: string, protocols?: string | string[]) { this.url = url; this.protocols = protocols; MockWS.last = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0); }
  send(x: any) { this.sent.push(x); }
  close() { this.readyState = 3; this.onclose?.(); }
}

beforeEach(() => {
  (globalThis as any).WebSocket = MockWS;
  (globalThis as any).chrome = { storage: { local: { get: async () => ({ apiKeys: { deepgram: "dg-test" } }) } } };
});

test("opens a WS with multichannel url and passes the api key via subprotocol", async () => {
  const client = await openDeepgram({ onTranscript: () => {} });
  expect(MockWS.last.url).toMatch(/multichannel=true/);
  expect(MockWS.last.url).not.toMatch(/token=/);
  expect(MockWS.last.protocols).toEqual(["token", "dg-test"]);
  client.close();
});

test("emits transcripts for channel 0 and 1 as 'other'/'me'", async () => {
  const transcripts: Transcript[] = [];
  const client = await openDeepgram({ onTranscript: (t) => transcripts.push(t) });
  await new Promise((r) => setTimeout(r, 5));
  MockWS.last.onmessage!({ data: JSON.stringify({ channel_index: [0, 2], is_final: true, channel: { alternatives: [{ transcript: "hello" }] } }) });
  MockWS.last.onmessage!({ data: JSON.stringify({ channel_index: [1, 2], is_final: true, channel: { alternatives: [{ transcript: "hi" }] } }) });
  expect(transcripts.map((t) => ({ s: t.speaker, t: t.text }))).toEqual([{ s: "other", t: "hello" }, { s: "me", t: "hi" }]);
  client.close();
});

test("sendPcm forwards binary to WS", async () => {
  const client = await openDeepgram({ onTranscript: () => {} });
  await new Promise((r) => setTimeout(r, 5));
  const buf = new ArrayBuffer(32);
  client.sendPcm(buf);
  expect(MockWS.last.sent.at(-1)).toBe(buf);
  client.close();
});
