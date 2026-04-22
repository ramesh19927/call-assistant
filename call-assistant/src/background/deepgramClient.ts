import { getApiKeys } from "~/lib/keys/keys";

export interface Transcript { speaker: "other" | "me"; text: string; isFinal: boolean }
export interface DeepgramClient { sendPcm(buf: ArrayBuffer): void; close(): void }

const BASE = "wss://api.deepgram.com/v1/listen";
const PARAMS = "encoding=linear16&sample_rate=16000&channels=1&diarize=true&model=nova-2-meeting&interim_results=true&endpointing=300";

export async function openDeepgram({ onTranscript, onClose, onError }: {
  onTranscript: (t: Transcript) => void;
  onClose?: () => void;
  onError?: (e: unknown) => void;
}): Promise<DeepgramClient> {
  const keys = await getApiKeys();
  if (!keys.deepgram) throw new Error("No Deepgram API key configured");

  const url = `${BASE}?${PARAMS}`;
  const ws = new WebSocket(url, ["token", keys.deepgram]);

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data);
      const alt = data.channel?.alternatives?.[0];
      const text: string = alt?.transcript ?? "";
      if (!text) return;

      if (data.is_final) {
        const words: Array<{ word: string; speaker?: number }> = alt?.words ?? [];
        const hasDiarization = words.length > 0 && words[0].speaker !== undefined;

        if (hasDiarization) {
          // Emit one event per speaker segment
          let curSpeaker = words[0]!.speaker ?? 0;
          let buf: string[] = [];
          const flush = () => {
            if (buf.length > 0) {
              onTranscript({ speaker: curSpeaker === 0 ? "other" : "me", text: buf.join(" "), isFinal: true });
              buf = [];
            }
          };
          for (const w of words) {
            const sp = w.speaker ?? 0;
            if (sp !== curSpeaker) { flush(); curSpeaker = sp; }
            buf.push(w.word);
          }
          flush();
        } else {
          onTranscript({ speaker: "other", text, isFinal: true });
        }
      } else {
        onTranscript({ speaker: "other", text, isFinal: false });
      }
    } catch {}
  };

  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => {
      ws.onclose = () => onClose?.();
      ws.onerror = (ev) => onError?.(ev);
      resolve();
    };
    ws.onerror = (ev) => { onError?.(ev); reject(new Error("Deepgram WebSocket error")); };
    ws.onclose = (ev) => { onClose?.(); reject(new Error(`Deepgram closed before open (code ${(ev as CloseEvent).code})`)); };
    setTimeout(() => reject(new Error("Deepgram connection timeout")), 5000);
  });

  return {
    sendPcm(buf: ArrayBuffer) { if ((ws as any).readyState === 1) ws.send(buf); },
    close() { ws.close(); },
  };
}
