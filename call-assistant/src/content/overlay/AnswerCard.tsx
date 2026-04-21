export function AnswerCard({ text, onCopy, onDismiss }: { text: string; onCopy: () => void; onDismiss: () => void }) {
  return (
    <div class="card">
      <div>{text || "..."}</div>
      <div style="margin-top:10px;">
        <button onClick={onCopy}>Copy</button>
        <button onClick={onDismiss}>Dismiss</button>
      </div>
    </div>
  );
}
