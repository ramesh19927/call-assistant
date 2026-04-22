export function History({ items }: { items: Array<{ q: string; a: string }> }) {
  if (items.length === 0) return null;
  return (
    <div class="history" style="padding:8px 14px;border-top:1px solid #2a3050;">
      <div class="muted" style="text-transform:uppercase;font-size:10px;margin-bottom:6px;">Earlier in this call</div>
      {items.slice().reverse().slice(0, 10).map((p, i) => (
        <div key={i} style="font-size:11px;color:#9098b8;padding:4px 0;">↳ {p.q.slice(0, 80)}</div>
      ))}
    </div>
  );
}
