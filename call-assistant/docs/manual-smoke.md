# Plan 1 Manual Smoke Checklist

After `pnpm build` and loading `dist/` as an unpacked extension:

- [ ] Clicking the toolbar icon opens the Options page
- [ ] Entering keys and clicking **Save** shows "Saved"; reloading the page keeps them
- [ ] **New profile** creates a profile; list shows it with type + folder + delete buttons
- [ ] **Pick folder** opens the OS folder picker; after confirming, the handle is remembered (close+reopen options; folder still listed)
- [ ] **Test → Refresh index** runs without error on a small test folder (3-10 files, mix of md/txt/pdf); stats line shows nonzero files and chunks
- [ ] Typing a query and clicking **Search** returns ranked hits with source + score + preview
- [ ] **Delete** on a profile clears it (refresh page to verify)
- [ ] Removing mic/camera permissions in Chrome does NOT break the options page (Plan 1 doesn't need either)
