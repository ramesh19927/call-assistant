import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect } from "vitest";
import { KeysPane } from "~/options/KeysPane";
import { getApiKeys } from "~/lib/keys/keys";

test("saving keys persists them", async () => {
  render(<KeysPane />);
  fireEvent.input(screen.getByLabelText(/Deepgram/i), { target: { value: "dg-test" } });
  fireEvent.input(screen.getByLabelText(/Anthropic/i), { target: { value: "sk-test" } });
  fireEvent.click(screen.getByRole("button", { name: /save/i }));

  await waitFor(async () => {
    expect(await getApiKeys()).toEqual({ deepgram: "dg-test", anthropic: "sk-test" });
  });
});

test("pre-fills existing keys (masked)", async () => {
  // seed storage
  await chrome.storage.local.set({ apiKeys: { deepgram: "dg-existing", anthropic: "sk-existing" } });
  render(<KeysPane />);
  await waitFor(() => {
    expect((screen.getByLabelText(/Deepgram/i) as HTMLInputElement).value).toBe("dg-existing");
  });
});
