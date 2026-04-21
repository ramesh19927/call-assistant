import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect } from "vitest";
import { SettingsPane } from "~/options/SettingsPane";
import { getItem } from "~/lib/storage/chromeStorage";

test("toggling web_search persists setting", async () => {
  render(<SettingsPane />);
  const cb = screen.getByRole("checkbox", { name: /web search fallback/i });
  fireEvent.click(cb);
  await waitFor(async () => {
    const s = await getItem<any>("settings");
    expect(s?.enableWebSearch).toBe(false);
  });
});
