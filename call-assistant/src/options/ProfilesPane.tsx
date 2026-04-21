import { useEffect, useState } from "preact/hooks";
import { createProfile, deleteProfile, listProfiles, updateProfile } from "~/lib/profiles/profiles";
import type { Profile, ProfileType } from "~/lib/profiles/types";
import { pickFolder } from "~/lib/folder/handle";
import { TestRetrievalPanel } from "./TestRetrievalPanel";

export function ProfilesPane() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ProfileType>("solution_architect");
  const [expanded, setExpanded] = useState<string | null>(null);

  async function refresh() { setProfiles(await listProfiles()); }
  useEffect(() => { refresh(); }, []);

  async function onCreate(e: Event) {
    e.preventDefault();
    if (!name.trim()) return;
    const trimmed = name.trim();
    try {
      await createProfile({ name: trimmed, type });
      setName("");
      setCreating(false);
      await refresh();
    } catch (err) {
      console.error("Failed to create profile:", err);
    }
  }

  async function onPickFolder(p: Profile) {
    try { await pickFolder(p.id); }
    catch (err) { if ((err as Error).name !== "AbortError") throw err; }
  }

  async function onDelete(p: Profile) {
    await deleteProfile(p.id);
    await refresh();
  }

  async function onRename(p: Profile, newName: string) {
    await updateProfile(p.id, { name: newName });
    await refresh();
  }

  return (
    <div class="pane">
      <h2>Profiles</h2>
      <p class="muted">A profile bundles a knowledge folder, prompt template, and pinned files.</p>

      {!creating && <button onClick={() => setCreating(true)}>New profile</button>}
      {creating && (
        <form onSubmit={onCreate}>
          <label>
            Name
            <input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </label>
          <label>
            Type
            <select value={type} onInput={(e) => setType((e.target as HTMLSelectElement).value as ProfileType)}>
              <option value="solution_architect">solution_architect</option>
              <option value="interview">interview</option>
              <option value="general">general</option>
            </select>
          </label>
          <button type="submit">Save</button>
          <button type="button" onClick={() => setCreating(false)}>Cancel</button>
        </form>
      )}

      <ul class="list">
        {profiles.map((p) => (
          <>
            <li key={p.id}>
              <input
                value={p.name}
                onBlur={(e) => onRename(p, (e.target as HTMLInputElement).value)}
                aria-label={`name of ${p.name}`}
              />
              <span class="muted">{p.type}</span>
              <button onClick={() => onPickFolder(p)}>Pick folder</button>
              <button class="danger" onClick={() => onDelete(p)}>Delete</button>
              <button onClick={() => setExpanded(expanded === p.id ? null : p.id)}>
                {expanded === p.id ? "Hide" : "Test"}
              </button>
            </li>
            {expanded === p.id && <TestRetrievalPanel profileId={p.id} />}
          </>
        ))}
      </ul>
    </div>
  );
}
