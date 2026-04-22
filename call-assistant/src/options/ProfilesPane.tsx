import { useEffect, useState } from "preact/hooks";
import {
  createProfile,
  deleteProfile,
  getActiveProfileId,
  listProfiles,
  setActiveProfile,
  updateProfile,
} from "~/lib/profiles/profiles";
import type { Profile, ProfileType } from "~/lib/profiles/types";
import { pickFolder } from "~/lib/folder/handle";
import { TestRetrievalPanel } from "./TestRetrievalPanel";

export function ProfilesPane() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ProfileType>("solution_architect");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  async function refresh() {
    const nextProfiles = await listProfiles();
    let nextActiveId = await getActiveProfileId();
    if (nextActiveId && !nextProfiles.some((profile) => profile.id === nextActiveId)) nextActiveId = undefined;
    if (!nextActiveId && nextProfiles[0]) {
      nextActiveId = nextProfiles[0].id;
      await setActiveProfile(nextActiveId);
    }
    setProfiles(nextProfiles);
    setActiveId(nextActiveId ?? null);
  }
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
    if (expanded === p.id) setExpanded(null);
    await refresh();
  }

  async function onRename(p: Profile, newName: string) {
    await updateProfile(p.id, { name: newName });
    await refresh();
  }

  async function onSetActive(id: string) {
    await setActiveProfile(id);
    setActiveId(id);
  }

  async function onUpdatePinnedFiles(p: Profile, text: string) {
    const pinnedFilePaths = Array.from(new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ));
    await updateProfile(p.id, { pinnedFilePaths });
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
          <li key={p.id} class="profile-item">
            <div class="profile-row">
              <div class="profile-main">
                <label class="active-toggle">
                  <input
                    type="radio"
                    name="active-profile"
                    checked={activeId === p.id}
                    onChange={() => onSetActive(p.id)}
                    aria-label={`Set ${p.name} as active profile`}
                  />
                  Active
                </label>
                <input
                  value={p.name}
                  onBlur={(e) => onRename(p, (e.target as HTMLInputElement).value)}
                  aria-label={`name of ${p.name}`}
                />
                <span class="muted">{p.type}</span>
              </div>
              <div class="profile-actions">
                <button onClick={() => onPickFolder(p)}>Pick folder</button>
                <button onClick={() => setExpanded(expanded === p.id ? null : p.id)}>
                  {expanded === p.id ? "Hide details" : "Details"}
                </button>
                <button class="danger" onClick={() => onDelete(p)}>Delete</button>
              </div>
            </div>
            {expanded === p.id && (
              <div class="profile-details">
                <label>
                  Pinned files
                  <textarea
                    aria-label={`Pinned files for ${p.name}`}
                    defaultValue={p.pinnedFilePaths.join("\n")}
                    onBlur={(e) => onUpdatePinnedFiles(p, (e.target as HTMLTextAreaElement).value)}
                    placeholder={"resume.md\njob-description.md\nnotes/architecture.pdf"}
                  />
                </label>
                <p class="muted">One relative path per line. Example: <code>resume.md</code> or <code>docs/jd.pdf</code>.</p>
                <TestRetrievalPanel profileId={p.id} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
