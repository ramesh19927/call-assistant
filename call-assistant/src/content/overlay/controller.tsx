import { render } from "preact";
import { Overlay } from "./Overlay";
import { mountOverlay, getOverlayRoot } from "./mount";

interface TranscriptLine { speaker: "other" | "me"; text: string }

interface State {
  status: "idle" | "live" | "answering" | "searching" | "error";
  interim: string;
  answer: string;
  history: Array<{ q: string; a: string }>;
  transcriptLog: TranscriptLine[];
}

let state: State = { status: "idle", interim: "", answer: "", history: [], transcriptLog: [] };
let onAnswerCb: (() => void) | null = null;

function draw() {
  mountOverlay();
  const root = getOverlayRoot();
  if (!root) return;
  render(
    <Overlay
      {...state}
      onDismiss={() => update({ answer: "" })}
      onAnswer={() => onAnswerCb?.()}
    />,
    root
  );
}

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  draw();
}

export function setStatus(s: State["status"]) { update({ status: s }); }

export function setInterimTranscript(text: string) { update({ interim: text }); }

export function appendTranscriptLog(speaker: "other" | "me", text: string) {
  update({ transcriptLog: [...state.transcriptLog, { speaker, text }], interim: "" });
}

export function appendAnswerDelta(delta: string) {
  update({ answer: state.answer + delta, status: "answering" });
}

export function archiveAnswer(question: string) {
  state = {
    ...state,
    history: [...state.history, { q: question, a: state.answer }],
    answer: "",
    status: "live",
  };
  draw();
}

export function registerAnswerCallback(cb: () => void) {
  onAnswerCb = cb;
}
