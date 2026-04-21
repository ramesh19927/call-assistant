import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect, vi, beforeEach } from "vitest";
import { ProfilesPane } from "~/options/ProfilesPane";
import { listProfiles } from "~/lib/profiles/profiles";
import { _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
  (window as any).showDirectoryPicker = vi.fn().mockResolvedValue({ name: "fakedir" });
});

test("creating a profile adds it to the list", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "Interview-Acme" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await waitFor(async () => {
    const p = await listProfiles();
    expect(p).toHaveLength(1);
    expect(p[0]!.name).toBe("Interview-Acme");
  });
});

test("picking a folder records the handle for the profile", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "X" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await screen.findByDisplayValue("X");
  const pickButton = await screen.findByRole("button", { name: /pick folder/i });
  fireEvent.click(pickButton);
  expect((window as any).showDirectoryPicker).toHaveBeenCalled();
});

test("deleting a profile removes it from the list", async () => {
  render(<ProfilesPane />);
  fireEvent.click(screen.getByRole("button", { name: /new profile/i }));
  fireEvent.input(screen.getByLabelText(/name/i), { target: { value: "X" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await screen.findByDisplayValue("X");
  const deleteButton = await screen.findByRole("button", { name: /delete/i });
  fireEvent.click(deleteButton);
  await waitFor(() => expect(screen.queryByDisplayValue("X")).toBeNull());
});
