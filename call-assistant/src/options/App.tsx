import { useState } from "preact/hooks";
import { KeysPane } from "./KeysPane";
import { ProfilesPane } from "./ProfilesPane";

type Tab = "keys" | "profiles";

export function App() {
  const [tab, setTab] = useState<Tab>("keys");
  return (
    <div class="app">
      <nav>
        <button class={tab === "keys" ? "active" : ""} onClick={() => setTab("keys")}>API Keys</button>
        <button class={tab === "profiles" ? "active" : ""} onClick={() => setTab("profiles")}>Profiles</button>
      </nav>
      <main>
        {tab === "keys" && <KeysPane />}
        {tab === "profiles" && <ProfilesPane />}
      </main>
    </div>
  );
}
