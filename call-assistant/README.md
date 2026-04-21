# Call Assistant (Chrome Extension)

Real-time assistant for web video calls. See `docs/superpowers/specs/2026-04-20-realtime-call-assistant-extension-design.md` for design.

## Dev

```bash
pnpm install
pnpm dev          # Vite + crxjs with hot reload
pnpm test         # Vitest
pnpm test --run   # one-shot (CI mode)
pnpm build        # dist/
```

Load unpacked: Chrome → `chrome://extensions` → Developer mode → Load unpacked → `dist/`.

## What's in Plan 1

- Options page (keys + profiles + folder picker + test-retrieval panel)
- Typed storage wrappers (`chrome.storage.local` + IndexedDB)
- Folder indexing (walk → parse → chunk → BM25) — no audio yet

## What's in Plan 2

- Call detection on Meet, Zoom web, Teams web
- Stereo audio capture + Deepgram multichannel STT
- Haiku classifier + Sonnet answer pipeline with web_search fallback (max 2, 8 s cap)
- Floating Shadow-DOM overlay with streaming answer, hotkey, history
- Solution Architect profile as default

## Manual smoke test

See `docs/manual-smoke.md` (Plan 1) and `docs/manual-smoke-plan-2.md` (Plan 2).
