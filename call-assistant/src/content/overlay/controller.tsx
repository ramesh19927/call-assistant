import { render } from "preact";
import { Overlay } from "./Overlay";
import { mountOverlay, getOverlayRoot, unmountOverlay } from "./mount";

interface TranscriptLine { speaker: "other" | "me"; text: string }

interface State {
  status: "idle" | "live" | "answering" | "searching" | "error";
  interim: string;
  answer: string;
  history: Array<{ q: string; a: string }>;
  transcriptLog: TranscriptLine[];
  answerFinalized: boolean;
}

let state: State = {
  status: "idle",
  interim: "",
  answer: "",
  history: [],
  transcriptLog: [],
  answerFinalized: false,
};
let onAnswerCb: (() => void) | null = null;

function draw() {
  if (!shouldRenderOverlay()) {
    unmountOverlay();
    return;
  }
  mountOverlay();
  const root = getOverlayRoot();
  if (!root) return;
  const { answerFinalized: _answerFinalized, ...viewState } = state;
  render(
    <Overlay
      {...viewState}
      onDismiss={() => dismissAnswer()}
      onAnswer={() => onAnswerCb?.()}
    />,
    root
  );
}

function shouldRenderOverlay(): boolean {
  return state.status !== "idle"
    || Boolean(state.interim)
    || Boolean(state.answer)
    || state.history.length > 0
    || state.transcriptLog.length > 0;
}

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  draw();
}

function dismissAnswer() {
  update({ answer: "", answerFinalized: true });
}

export function setStatus(s: State["status"]) { update({ status: s }); }

export function setInterimTranscript(text: string) { update({ interim: text }); }

export function appendTranscriptLog(speaker: "other" | "me", text: string) {
  update({ transcriptLog: [...state.transcriptLog, { speaker, text }], interim: "" });
}

export function appendAnswerDelta(delta: string) {
  const nextAnswer = state.answerFinalized ? delta : `${state.answer}${delta}`;
  update({ answer: nextAnswer, status: "answering", answerFinalized: false });
}

export function archiveAnswer(question: string) {
  const answer = state.answer.trim();
  state = {
    ...state,
    history: answer ? [...state.history, { q: question, a: answer }] : state.history,
    status: "live",
    answerFinalized: true,
  };
  draw();
}

export function registerAnswerCallback(cb: () => void) {
  onAnswerCb = cb;
}

export function resetOverlayState(status: State["status"] = "idle") {
  state = {
    status,
    interim: "",
    answer: "",
    history: [],
    transcriptLog: [],
    answerFinalized: false,
  };
  draw();
}
