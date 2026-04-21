import { getApiKeys } from "~/lib/keys/keys";

export interface Transcript { speaker: "other" | "me"; text: string; isFinal: boolean }
export interface DeepgramClient { sendPcm(buf: ArrayBuffer): void; close(): void }

const BASE = "wss://api.deepgram.com/v1/listen";
const QUERY = "encoding=linear16&sample_rate=16000&channels=2&multichannel=true&model=nova-3&interim_results=true&endpointing=300";

export async function openDeepgram({ onTranscript, onClose, onError }: {
  onTranscript: (t: Transcript) => void;
  onClose?: () => void;
  onError?: (e: unknown) => void;
}): Promise<DeepgramClient> {
  const keys = await getApiKeys();
  if (!keys.deepgram) throw new Error("No Deepgram API key configured");
  const url = `${BASE}?${QUERY}&token=${encodeURIComponent(keys.deepgram)}`;
  const ws = new WebSocket(url);

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data);
      const channelIdx: number | undefined = data.channel_index?.[0];
      const text: string | undefined = data.channel?.alternatives?.[0]?.transcript;
      if (typeof text !== "string" || !text || channelIdx === undefined) return;
      onTranscript({ speaker: channelIdx === 0 ? "other" : "me", text, isFinal: Boolean(data.is_final) });
    } catch {}
  };
  ws.onclose = () => onClose?.();
  ws.onerror = (e) => onError?.(e);

  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    setTimeout(() => reject(new Error("Deepgram connection timeout")), 5000);
  });

  return {
    sendPcm(buf: ArrayBuffer) { if ((ws as any).readyState === 1) ws.send(buf); },
    close() { ws.close(); },
  };
}
