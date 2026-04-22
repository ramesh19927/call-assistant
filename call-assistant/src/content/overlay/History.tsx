export function History({ items }: { items: Array<{ q: string; a: string }> }) {
  if (items.length === 0) return null;
  return (
    <div class="history" style="padding:8px 14px;border-top:1px solid #2a3050;">
      <div class="muted" style="text-transform:uppercase;font-size:10px;margin-bottom:6px;">Earlier in this call</div>
      {items.slice().reverse().slice(0, 10).map((p, i) => (
        <div key={i} style="padding:6px 0;border-top:1px solid rgba(42,48,80,0.6);">
          <div style="font-size:11px;color:#f1f3ff;padding-bottom:4px;">Q: {p.q.slice(0, 120)}</div>
          <div style="font-size:11px;color:#9098b8;white-space:pre-wrap;">{p.a}</div>
        </div>
      ))}
    </div>
  );
}
