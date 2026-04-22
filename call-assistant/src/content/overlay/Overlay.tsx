import { useRef, useEffect } from "preact/hooks";
import { StatusDot } from "./StatusDot";

interface TranscriptLine { speaker: "other" | "me"; text: string }

interface Props {
  status?: "idle" | "live" | "answering" | "searching" | "error";
  interim?: string;
  answer?: string;
  transcriptLog?: TranscriptLine[];
  history?: Array<{ q: string; a: string }>;
  onDismiss?: () => void;
  onAnswer?: () => void;
}

export function Overlay({
  status = "idle",
  interim = "",
  answer = "",
  transcriptLog = [],
  history = [],
  onDismiss = () => {},
  onAnswer = () => {},
}: Props) {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [transcriptLog.length, interim]);

  const copy = () => navigator.clipboard.writeText(answer);

  return (
    <div style="display:flex;flex-direction:column;height:100%;">
      <div class="title">
        <span>
          <StatusDot state={status} /> Call Assistant
          {status === "searching" && <span class="muted"> · searching…</span>}
          {status === "answering" && <span class="muted"> · answering…</span>}
        </span>
        <button class="answer-btn" onClick={onAnswer}>Answer Last Question</button>
      </div>

      {answer && (
        <div class="card">
          {answer}
          <div class="card-actions">
            <button onClick={copy}>Copy</button>
            <button onClick={onDismiss}>Dismiss</button>
          </div>
        </div>
      )}

      <div class="transcript-log" ref={logRef}>
        {[...history.flatMap(h => [
          { speaker: "other" as const, text: h.q },
          { speaker: "me" as const, text: "✓ Answered" },
        ]), ...transcriptLog].map((line, i) => (
          <div key={i} class={`line line-${line.speaker}`}>
            <span class="speaker">{line.speaker === "other" ? "Them" : "You"}</span>
            {line.text}
          </div>
        ))}
        {interim && <div class="line-interim">{interim}</div>}
      </div>
    </div>
  );
}
