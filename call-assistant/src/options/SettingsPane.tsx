import { useEffect, useState } from "preact/hooks";
import { getItem, setItem } from "~/lib/storage/chromeStorage";

export function SettingsPane() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    getItem<any>("settings").then((s) => setEnabled(s?.enableWebSearch !== false));
  }, []);
  async function onToggle(next: boolean) {
    setEnabled(next);
    const cur = (await getItem<any>("settings")) ?? {};
    await setItem("settings", { ...cur, enableWebSearch: next });
  }
  return (
    <div class="pane">
      <h2>Settings</h2>
      <label>
        <input type="checkbox" checked={enabled} onInput={(e) => onToggle((e.target as HTMLInputElement).checked)} />
        {" "}Enable web search fallback
      </label>
      <p class="muted">When the folder doesn't cover the question, Claude will search the web (max 2 searches, 8-second cap).</p>
    </div>
  );
}
