import { getApiKeys } from "~/lib/keys/keys";

export interface Transcript { speaker: "other" | "me"; text: string; isFinal: boolean }
export interface DeepgramClient { sendPcm(buf: ArrayBuffer): void; close(): void }

const BASE = "wss://api.deepgram.com/v1/listen";

function buildParams(channelCount: 1 | 2): string {
  const params = new URLSearchParams({
    encoding: "linear16",
    sample_rate: "16000",
    channels: String(channelCount),
    interim_results: "true",
    endpointing: "300",
  });

  if (channelCount === 2) {
    params.set("multichannel", "true");
    params.set("model", "nova-3");
  } else {
    params.set("diarize", "true");
    params.set("model", "nova-2-meeting");
  }

  return params.toString();
}

export async function openDeepgram({ channelCount = 1, onTranscript, onClose, onError }: {
  channelCount?: 1 | 2;
  onTranscript: (t: Transcript) => void;
  onClose?: () => void;
  onError?: (e: unknown) => void;
}): Promise<DeepgramClient> {
  const keys = await getApiKeys();
  if (!keys.deepgram) throw new Error("No Deepgram API key configured");

  const url = `${BASE}?${buildParams(channelCount)}`;
  const ws = new WebSocket(url, ["token", keys.deepgram]);

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data);
      const alt = data.channel?.alternatives?.[0];
      const text: string = alt?.transcript?.trim() ?? "";
      if (!text) return;

      const channelIndex = Array.isArray(data.channel_index) ? data.channel_index[0] : undefined;
      const totalChannels = Array.isArray(data.channel_index) ? data.channel_index[1] : undefined;

      if (typeof channelIndex === "number" && typeof totalChannels === "number" && totalChannels > 1) {
        onTranscript({
          speaker: channelIndex === 0 ? "other" : "me",
          text,
          isFinal: Boolean(data.is_final),
        });
        return;
      }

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
    const timer = setTimeout(() => reject(new Error("Deepgram connection timeout")), 5000);
    ws.onopen = () => {
      clearTimeout(timer);
      ws.onclose = () => onClose?.();
      ws.onerror = (ev) => onError?.(ev);
      resolve();
    };
    ws.onerror = (ev) => {
      clearTimeout(timer);
      onError?.(ev);
      reject(new Error("Deepgram WebSocket error"));
    };
    ws.onclose = (ev) => {
      clearTimeout(timer);
      onClose?.();
      reject(new Error(`Deepgram closed before open (code ${(ev as CloseEvent).code})`));
    };
  });

  return {
    sendPcm(buf: ArrayBuffer) { if ((ws as any).readyState === 1) ws.send(buf); },
    close() { ws.close(); },
  };
}
