import { useEffect, useState } from "preact/hooks";
import { getApiKeys, setApiKeys } from "~/lib/keys/keys";

type TestResult = { ok: true; projects: number } | { ok: false; status: number; body: string };

export function KeysPane() {
  const [deepgram, setDeepgram] = useState("");
  const [anthropic, setAnthropic] = useState("");
  const [saved, setSaved] = useState(false);
  const [dgResult, setDgResult] = useState<TestResult | "testing" | null>(null);

  useEffect(() => {
    getApiKeys().then((k) => {
      setDeepgram(k.deepgram ?? "");
      setAnthropic(k.anthropic ?? "");
    });
  }, []);

  async function onSave(e: Event) {
    e.preventDefault();
    await setApiKeys({ deepgram, anthropic });
    setSaved(true);
    setDgResult(null);
    setTimeout(() => setSaved(false), 1500);
  }

  async function testDeepgram() {
    if (!deepgram) return;
    setDgResult("testing");
    try {
      const r = await fetch("https://api.deepgram.com/v1/projects", {
        headers: { Authorization: `Token ${deepgram}` },
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) {
        setDgResult({ ok: true, projects: (body.projects ?? []).length });
      } else {
        setDgResult({ ok: false, status: r.status, body: body.message ?? body.err_msg ?? JSON.stringify(body) });
      }
    } catch (err: any) {
      setDgResult({ ok: false, status: 0, body: err.message });
    }
  }

  return (
    <form onSubmit={onSave} class="pane">
      <h2>API Keys</h2>
      <p class="muted">Stored in <code>chrome.storage.local</code> on this machine. Never synced.</p>
      <label>
        Deepgram
        <input type="password" value={deepgram} onInput={(e) => setDeepgram((e.target as HTMLInputElement).value)} />
      </label>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;">
        <button type="button" onClick={testDeepgram} disabled={!deepgram || dgResult === "testing"}>
          {dgResult === "testing" ? "Testing…" : "Test Deepgram Key"}
        </button>
        {dgResult && dgResult !== "testing" && (
          dgResult.ok
            ? <span style="color:#4ade80">✓ Valid — {dgResult.projects} project(s)</span>
            : <span style="color:#ef4444">✗ {dgResult.status ? `HTTP ${dgResult.status}: ` : ""}{dgResult.body}</span>
        )}
      </div>
      <label>
        Anthropic
        <input type="password" value={anthropic} onInput={(e) => setAnthropic((e.target as HTMLInputElement).value)} />
      </label>
      <button type="submit">Save</button>
      {saved && <span class="ok">Saved</span>}
    </form>
  );
}
