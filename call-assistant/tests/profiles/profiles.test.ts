import { test, expect, beforeEach } from "vitest";
import { createProfile, listProfiles, getProfile, updateProfile, deleteProfile, setActiveProfile, getActiveProfileId } from "~/lib/profiles/profiles";
import { defaultPromptFor } from "~/lib/profiles/types";

test("createProfile persists, listProfiles returns it, getProfile finds it", async () => {
  const p = await createProfile({ name: "Interview-Acme", type: "interview" });
  expect(p.id).toBeTruthy();
  expect(p.name).toBe("Interview-Acme");
  expect(p.promptTemplate).toContain("STAR");

  const list = await listProfiles();
  expect(list).toHaveLength(1);
  expect(list[0]!.id).toBe(p.id);

  const found = await getProfile(p.id);
  expect(found?.name).toBe("Interview-Acme");
});

test("updateProfile patches fields and bumps updatedAt", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  const before = p.updatedAt;
  await new Promise((r) => setTimeout(r, 2));
  const updated = await updateProfile(p.id, { name: "Y", pinnedFilePaths: ["a.md"] });
  expect(updated.name).toBe("Y");
  expect(updated.pinnedFilePaths).toEqual(["a.md"]);
  expect(updated.updatedAt).toBeGreaterThan(before);
});

test("deleteProfile removes it", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  await deleteProfile(p.id);
  expect(await getProfile(p.id)).toBeUndefined();
  expect(await listProfiles()).toHaveLength(0);
});

test("active profile is persistable and defaults to undefined", async () => {
  expect(await getActiveProfileId()).toBeUndefined();
  const p = await createProfile({ name: "X", type: "general" });
  await setActiveProfile(p.id);
  expect(await getActiveProfileId()).toBe(p.id);
});

test("solution_architect is a valid type with its own default prompt", async () => {
  const p = await createProfile({ name: "SA-1", type: "solution_architect" });
  expect(p.type).toBe("solution_architect");
  expect(defaultPromptFor("solution_architect")).toContain("Solution Architect");
  expect(defaultPromptFor("solution_architect")).toContain("Lead with the answer");
});
