# Call Assistant (Chrome Extension)

Real-time assistant for web video calls. See `docs/superpowers/specs/2026-04-20-realtime-call-assistant-extension-design.md` for the full design.

## Dev

```bash
pnpm install
pnpm dev       # Vite + crxjs, hot-reload
pnpm test      # Vitest
pnpm build     # production bundle to dist/
```

Then in Chrome: chrome://extensions → Developer mode → Load unpacked → select `dist/`.
