import { getItem, setItem } from "~/lib/storage/chromeStorage";
import { type Profile, type ProfileType, defaultPromptFor } from "./types";

const PROFILES_KEY = "profiles";
const ACTIVE_KEY = "activeProfileId";

function uuid(): string {
  // jsdom has crypto.randomUUID in recent versions; fall back to a tiny rng
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("-");
}

async function readAll(): Promise<Profile[]> {
  return (await getItem<Profile[]>(PROFILES_KEY)) ?? [];
}

async function writeAll(profiles: Profile[]): Promise<void> {
  await setItem<Profile[]>(PROFILES_KEY, profiles);
}

export async function listProfiles(): Promise<Profile[]> {
  return readAll();
}

export async function getProfile(id: string): Promise<Profile | undefined> {
  return (await readAll()).find((p) => p.id === id);
}

export async function createProfile(input: {
  name: string;
  type: ProfileType;
  promptTemplate?: string;
  pinnedFilePaths?: string[];
}): Promise<Profile> {
  const now = Date.now();
  const p: Profile = {
    id: uuid(),
    name: input.name,
    type: input.type,
    promptTemplate: input.promptTemplate ?? defaultPromptFor(input.type),
    pinnedFilePaths: input.pinnedFilePaths ?? [],
    createdAt: now,
    updatedAt: now,
  };
  const all = await readAll();
  all.push(p);
  await writeAll(all);
  return p;
}

export async function updateProfile(id: string, patch: Partial<Omit<Profile, "id" | "createdAt">>): Promise<Profile> {
  const all = await readAll();
  const idx = all.findIndex((p) => p.id === id);
  if (idx < 0) throw new Error(`Profile ${id} not found`);
  const existing = all[idx]!;
  const updated: Profile = { ...existing, ...patch, id: existing.id, createdAt: existing.createdAt, updatedAt: Date.now() };
  all[idx] = updated;
  await writeAll(all);
  return updated;
}

export async function deleteProfile(id: string): Promise<void> {
  const all = await readAll();
  await writeAll(all.filter((p) => p.id !== id));
  const active = await getActiveProfileId();
  if (active === id) await setItem<string | undefined>(ACTIVE_KEY, undefined);
}

export async function setActiveProfile(id: string): Promise<void> {
  await setItem<string>(ACTIVE_KEY, id);
}

export async function getActiveProfileId(): Promise<string | undefined> {
  return getItem<string>(ACTIVE_KEY);
}
