import { useEffect, useState } from "preact/hooks";
import { getApiKeys, setApiKeys } from "~/lib/keys/keys";

export function KeysPane() {
  const [deepgram, setDeepgram] = useState("");
  const [anthropic, setAnthropic] = useState("");
  const [saved, setSaved] = useState(false);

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
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <form onSubmit={onSave} class="pane">
      <h2>API Keys</h2>
      <p class="muted">Stored in <code>chrome.storage.local</code> on this machine. Never synced.</p>
      <label>
        Deepgram
        <input type="password" value={deepgram} onInput={(e) => setDeepgram((e.target as HTMLInputElement).value)} />
      </label>
      <label>
        Anthropic
        <input type="password" value={anthropic} onInput={(e) => setAnthropic((e.target as HTMLInputElement).value)} />
      </label>
      <button type="submit">Save</button>
      {saved && <span class="ok">Saved</span>}
    </form>
  );
}
