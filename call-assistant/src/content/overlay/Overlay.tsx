import { StatusDot } from "./StatusDot";
import { AnswerCard } from "./AnswerCard";
import { History } from "./History";

interface Props {
  status?: "idle" | "live" | "answering" | "searching" | "error";
  transcript?: string;
  answer?: string;
  history?: Array<{ q: string; a: string }>;
  onDismiss?: () => void;
}

export function Overlay({ status = "idle", transcript = "", answer = "", history = [], onDismiss = () => {} }: Props) {
  const copy = () => navigator.clipboard.writeText(answer);
  return (
    <div>
      <div class="title">
        <span>
          <StatusDot state={status} /> Call Assistant
          {status === "searching" && <span class="muted"> · searching…</span>}
        </span>
      </div>
      {transcript && <div class="transcript">{transcript}</div>}
      {answer && <AnswerCard text={answer} onCopy={copy} onDismiss={onDismiss} />}
      <History items={history} />
    </div>
  );
}
