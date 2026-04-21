import { render } from "preact";
import { Overlay } from "./Overlay";
import { mountOverlay, getOverlayRoot } from "./mount";

interface State {
  status: "idle" | "live" | "answering" | "searching" | "error";
  transcript: string;
  answer: string;
  history: Array<{ q: string; a: string }>;
}

let state: State = { status: "idle", transcript: "", answer: "", history: [] };

function draw() {
  mountOverlay();
  const root = getOverlayRoot();
  if (!root) return;
  render(<Overlay {...state} onDismiss={() => update({ answer: "" })} />, root);
}

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  draw();
}

export function appendAnswerDelta(delta: string) {
  update({ answer: state.answer + delta, status: "answering" });
}

export function setStatus(s: State["status"]) { update({ status: s }); }
export function setTranscript(t: string) { update({ transcript: t }); }

export function archiveAnswer(question: string) {
  state = { ...state, history: [...state.history, { q: question, a: state.answer }], answer: "", status: "live" };
  draw();
}
