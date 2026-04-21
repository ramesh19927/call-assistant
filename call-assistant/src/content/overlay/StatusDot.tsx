export function StatusDot({ state }: { state: "idle" | "live" | "answering" | "searching" | "error" }) {
  const color = state === "live" ? "green" : state === "error" ? "red" : state === "idle" ? "muted" : "amber";
  return <span class={`dot ${color}`}></span>;
}
