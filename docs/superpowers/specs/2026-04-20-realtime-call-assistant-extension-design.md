# Real-Time Call Assistant — Chrome Extension

**Status:** Design approved, ready for implementation planning
**Date:** 2026-04-20
**Owner:** User
**Scope:** v1 — a Chrome/Chromium extension that, during a web video call, transcribes both sides of the conversation, detects when a question is aimed at the user, and shows a streaming answer suggestion pulled from the user's own local knowledge folder.

---

## 1. Goal

During a live video call on Google Meet, Zoom web, or Microsoft Teams web, the user should be able to see, in a small overlay on the call tab, an AI-generated suggested answer the moment the other party finishes asking them a question. The suggestions must be grounded in content the user has placed in a local folder on their machine (resume, job descriptions, STAR stories, meeting notes, product docs). The extension must also let the user force a suggestion at any time via a hotkey.

Primary use cases: **job interviews** (resume + JD + STAR stories as context) and **general meetings** (uploaded notes and docs as context). Both share the same engine; they differ only in profile prompt and pinned context.

## 2. Non-goals (v1)

- Desktop Zoom/Teams apps
- Firefox / Safari / mobile
- Calendar integration (OAuth)
- Ambient coaching (monitoring user's own speaking patterns)
- Embedding-based retrieval (BM25 first, embeddings are a v2 consideration)
- Post-call analytics, multi-user sync, team sharing
- Audio recording to disk
- Chrome Web Store submission (install unpacked first)
- Live translation / non-English transcription

## 3. High-level architecture

Five components, all running on the user's machine except the two outbound API calls.

```
┌───────────────────────────────────────────────────────────────┐
│                         BROWSER TAB                            │
│ ┌─────────────────────┐  ┌───────────────────────────────────┐│
│ │ Call site           │  │ Content script (injected)         ││
│ │ (Meet/Zoom/Teams)   │◄─┤  - detects call start/end          ││
│ │                     │  │  - mounts overlay in Shadow DOM    ││
│ │                     │  │  - listens for hotkey              ││
│ └─────────────────────┘  └──────────────┬────────────────────┘│
│                                         │ chrome.runtime.*    │
└─────────────────────────────────────────┼─────────────────────┘
                                          │
                           ┌──────────────▼──────────────┐
                           │ Service worker (background) │
                           │  - orchestrator              │
                           │  - holds Deepgram WS         │
                           │  - calls Anthropic API       │
                           │  - owns API keys             │
                           └───┬───────────────────┬─────┘
                               │                   │
                 ┌─────────────▼──┐   ┌────────────▼───────────┐
                 │ Offscreen doc  │   │ IndexedDB               │
                 │ - tabCapture    │   │ - folder handles         │
                 │ - getUserMedia  │   │ - chunk text + BM25 idx  │
                 │ - PCM encoder   │   │ - profile config         │
                 └────────────────┘   └─────────────────────────┘
```

**Why this split:**

- **Content script** is the only component allowed to touch the call DOM and render the overlay. Uses Shadow DOM so our styles never clash with Meet/Zoom/Teams.
- **Service worker** is the brain. Holds state (active call, active profile), opens the Deepgram WebSocket, builds Anthropic requests, owns API keys. Kept alive during a call by the active Offscreen document.
- **Offscreen document** is required by MV3 for `chrome.tabCapture` and `getUserMedia`. It mixes the two streams into stereo PCM and ships to Deepgram.
- **IndexedDB** holds persistent state: the `FileSystemDirectoryHandle` for each profile, the indexed text chunks and BM25 index, and the profile config.

**Outbound network calls — the only data that leaves the user's machine:**

1. 16-kHz stereo Linear16 PCM → `wss://api.deepgram.com/v1/listen` (multichannel=true)
2. Profile prompt + folder chunks + transcript → `https://api.anthropic.com/v1/messages`

Everything else stays local. No backend, no sign-up, BYO API keys.

## 4. Audio capture pipeline

The offscreen document runs both captures in parallel and produces a stereo PCM stream where the two channels carry the two speakers. Deepgram's `multichannel=true` mode returns per-channel transcripts, eliminating the need for speaker diarization.

```
chrome.tabCapture ──► tab-audio MediaStream  ──►  L channel ──┐
                                                                │
                     (also routed to speakers via Web Audio     │── Stereo 16kHz
                      so the user still hears the call)         │   Linear16 PCM
                                                                │── 20-ms frames
getUserMedia({audio}) ──► mic MediaStream ──► R channel ──────┘    ▲
                                                                    │
                                                   AudioWorklet encoder
                                                                    │
                                                                    ▼
                                         WebSocket → Deepgram
                                         ?multichannel=true
                                         &model=nova-3
                                         &interim_results=true
                                         &endpointing=300
```

**Key details:**

- **Tab audio must stay audible.** `chrome.tabCapture` mutes the tab when captured; we re-route the captured stream to the output via a Web Audio destination so the user still hears the call.
- **Echo is not a concern.** Tab audio is a clean digital stream, not a mic recording of speakers; the mic only picks up the user.
- **Sample rate 16 kHz.** Deepgram Nova-3's native rate; the AudioWorklet downsamples from 48 kHz.
- **Interim results on, final endpointing at 300 ms.** The question-classifier only runs on finals.
- **Channel mapping.** L (channel 0) = other party. R (channel 1) = user. These labels flow through the rest of the system verbatim.

**Call detection (content script):**

| Platform | Signal |
|---|---|
| Google Meet | `[data-meeting-code]` present + video element playing |
| Zoom web | `.join-audio-by-voip` disappears after join, `#voip-footer-btn` is visible |
| Teams web | `[data-tid="calling-screen"]` present |

On detection → content script messages service worker → service worker wakes offscreen doc → capture begins. On reverse signal (or tab close) → teardown.

**Failure handling:**

- Deepgram WS drops → auto-reconnect with exponential backoff (max 5 retries, 1s → 16s). Last 10 seconds of PCM buffered in memory; replayed on reconnect so nothing is lost for short blips.
- Tab muted → pause classifier until un-muted (transcripts keep flowing for logs).
- Permission denied on mic → overlay shows an error state with a "Grant mic access" button.

## 5. Question detection and answer flow

Two triggers — auto (classifier fires on the other speaker's finals) and manual (hotkey). Both converge on the same Claude call.

```
Final transcript from Deepgram
  │
  ├─ channel 1 (me) ─────► ignore
  │
  └─ channel 0 (other) ──► <5 words? ──yes──► ignore
                              │
                              no
                              ▼
                ┌────────────────────────────┐
                │ Classifier (Haiku 4.5)     │
                │ "Is this a question aimed  │
                │  at the user? yes/no+conf" │
                └────────────┬───────────────┘
                             │ yes ∧ conf ≥ 0.7
                             ▼
                ┌────────────────────────────┐
                │   Answer pipeline          │◄── Hotkey (Cmd/Ctrl+Shift+A)
                └────────────┬───────────────┘
                             ▼
          1. Retrieve context (see §6)
          2. Build messages:
             system (cached) = profile + pinned context
             user (fresh)   = last 60s transcript
                              + retrieved chunks
                              + "Suggest an answer"
          3. Anthropic /v1/messages, streaming,
             prompt caching on system block,
             model=claude-sonnet-4-6, max_tokens=1000
                             │
                             ▼
                      Overlay answer card
                      (renders as tokens arrive)
```

**Answer card contents.** A single Claude response produces three parts in order; the overlay collapses/expands between them:
- **Headline** (~1 sentence) — always visible
- **3–5 bullet points** (STAR structure for interview profile) — always visible
- **Full spoken-length draft** (~300–500 words) — hidden until the user clicks "Expand"
- Actions: Expand / Collapse, Copy, Dismiss

**Claude prompt structure:**

```
system: [cached]
  You are an assistant suggesting answers for a live <profile.type> call.
  User profile: <profile.prompt_template>
  Pinned context:
    <file1 contents>
    <file2 contents>
    …
  Respond with: headline, bullets, then a longer draft. Keep it tight.

user: [fresh]
  Recent transcript (last 60s, channel-labeled):
    [other] "…"
    [me] "…"
    [other] "…"
  Retrieved context from knowledge folder:
    <chunk1> (source: path/to/file.md)
    <chunk2>
    …
  The user has just been asked: "<question>"
  Suggest an answer.
```

**Prompt caching is load-bearing.** The system block (profile prompt + pinned files, typically 5–30 k tokens) is tagged with `cache_control: { type: "ephemeral" }`. Every question in a single call re-uses the cache — large reduction in latency and cost on the static part.

**Debounce and cancellation:**
- Auto-answers rate-limited to one per 8 seconds to avoid firehose during rambling questions.
- A new question cancels the prior Claude stream (AbortController). The old card fades; the new one starts rendering.
- Hotkey always wins — bypasses classifier, bypasses rate limit.

**Cost shape (rough sanity):**
- Classifier: ~50 in / 10 out tokens per other-speaker final → Haiku 4.5 pricing → fractions of a cent per minute.
- Answer: with prompt caching, only the fresh user block (~1–3 k tokens) costs full rate; system block is cached-read rate. 5–10 questions in a 30-minute call → low single-digit cents per call.

## 6. Context pipeline (local folder as knowledge source)

Three phases: **grant** (once per profile), **index** (on call start or folder change), **retrieve** (per question).

**Grant.** Options page → "Select folder for profile X" → `window.showDirectoryPicker({ mode: 'read' })` → `FileSystemDirectoryHandle` stored in IndexedDB with the profile. On future sessions, `requestPermission({ mode: 'read' })` re-confirms (Chrome remembers unless revoked).

**Index.** Walk folder recursively; for each supported file, parse to text, chunk, and store in the BM25 index.

| Extension | Parser |
|---|---|
| `.txt`, `.md`, `.json`, `.csv` | raw text |
| `.pdf` | `pdfjs-dist` |
| `.docx` | `mammoth` |
| others | skipped |

Per-file `mtime + size` cache: unchanged files skip re-parsing. Chunking: ~500 tokens with 100-token overlap. Store `{ source, chunk_id, mtime, text, tokens }` in IndexedDB's `chunks` store.

Size caps:
- Max indexed text per folder: **5 M tokens** (hard cap; beyond this, user must use pinning)
- Max file size: 2 MB text, 20 MB PDF, 10 MB DOCX
- Skipped files surfaced in overlay: "Indexed 47 of 52 files"

**Retrieve.** Two modes, chosen per profile based on total indexed token count:

- **Pin-all** (total ≤ 250 k tokens): concatenate all chunks into the cached system block. No per-question retrieval step.
- **Retrieve** (total > 250 k tokens): BM25 over chunks using `minisearch`. Query = last 30 s transcript + the just-asked question. Top 8 chunks → user (fresh) block. User-pinned files ("always include for this call") are added to the cached system block regardless of mode.

**Why BM25 over embeddings in v1:**
- Meeting-context docs (resumes, JDs, notes) are short and lexically structured; keyword match recalls well.
- No 20 MB embedding-model download in the browser; no cold-start cost.
- `minisearch` is ~30 KB.
- If real-world recall proves weak, v2 swaps in `transformers.js` + `all-MiniLM-L6-v2`; the retrieval interface is kept stable.

**Folder changes:** re-scan on every call start (~1–3 s typical) and on user-triggered "Re-scan now." No mid-call auto-refresh, by design — avoids surprise context shifts during a live call.

## 7. UI / UX

A draggable floating overlay mounted by the content script in a Shadow DOM on the call tab.

**Overlay anatomy (~380 × 520 px):**
- Title bar (drag handle): status dot (green=live, amber=thinking, red=error), profile name, minimize/mini-mode buttons
- Live transcript strip: shows the other party's current utterance
- Answer card area: streams in from Claude. Headline and bullets always visible; full draft (a spoken-length paragraph) revealed on Expand. Copy / Dismiss buttons.
- History: last 10 Q+A pairs this call, clickable to re-open
- Footer: hotkey reminder, profile name, settings (⚙) icon

**States:**

| State | Trigger | Visual |
|---|---|---|
| Idle | No call detected | Overlay hidden; toolbar icon neutral |
| Ready | Call detected, user hasn't activated | Toast: "Start assistance? [Profile ▾] [Start]" |
| Live | Active transcription | Overlay visible, green dot |
| Thinking | Claude call in flight | Amber dot, streaming-tokens indicator in card |
| Error | API failure | Red dot + specific error + retry button |
| Mini | User collapsed | 120-px pill with latest headline |

**Hotkey.** `Cmd/Ctrl+Shift+A` default, reconfigurable in Options. Content script owns the listener; forwards to service worker.

**Options page.** BYO API keys (Deepgram, Anthropic), default hotkey, profile manager (name, folder handle, pinned file list, prompt template), debug log viewer with exportable JSON.

**Post-call summary.** When the call ends, a modal shows the full transcript plus all Q+A cards. Buttons: "Save session" (writes a markdown file back to the folder — requires one-time `readwrite` permission prompt), "Copy transcript," "Copy all Q+A," "Dismiss."

**Defaults per platform:** overlay starts in the bottom-right of each tab; position remembered per-platform (Meet/Zoom/Teams each have their own saved position).

## 8. Profiles

A profile is a named configuration: `{ name, type, folder_handle_id, prompt_template, pinned_file_paths, hotkey_override? }`.

- `type` ∈ `{ "interview", "general" }` — controls the prompt template's defaults.
- Interview-profile default template: "Answer using STAR structure when the question is behavioral. Prefer stories from the pinned JD's keywords. Keep answers 2–4 min when spoken aloud."
- General-profile default template: "Answer concisely with facts drawn from pinned and retrieved context. Cite filenames when referring to specific details."
- User can edit the template freely per profile.
- One profile is active at any time; selected from the overlay's dropdown or per-call toast.

## 9. Storage, keys, privacy

**What's stored:**

| Data | Location | Notes |
|---|---|---|
| Deepgram + Anthropic keys | `chrome.storage.local` | Never synced; scoped to browser profile |
| Folder handles | IndexedDB | Structured-cloneable |
| Chunks + BM25 index | IndexedDB | ~5–20 MB typical |
| Profiles | `chrome.storage.local` | |
| In-call transcripts + Q+A | Memory only | Dropped on call end unless saved |
| Saved session markdown | User's folder | User action only; extra `readwrite` prompt |
| Logs | In-memory ring buffer | Exportable from Options |

**Outbound calls (only these two):**
1. Deepgram WSS (audio PCM in, transcripts out)
2. Anthropic HTTPS (prompt in, tokens out)

**What is NOT stored / sent:**
- No cloud sync of any kind
- No analytics SDKs
- No `metadata.user_id` on Anthropic calls
- No `record=true` on Deepgram streaming
- No audio saved to disk at any point

**Privacy disclosures in Options page.** Brief text explaining exactly which data leaves the machine and to whom, with links to Deepgram's and Anthropic's API privacy docs.

## 10. Tech stack

| Concern | Choice |
|---|---|
| Extension platform | Chrome Manifest V3 |
| Language | TypeScript |
| Bundler | Vite with a Chrome-extension plugin |
| Overlay UI | Vanilla TS + Shadow DOM (no framework) |
| Options page | Preact island (tiny bundle) |
| PDF parse | `pdfjs-dist` |
| DOCX parse | `mammoth` |
| Text search | `minisearch` (BM25) |
| Audio encoding | Hand-written AudioWorklet, Linear16 |
| STT | Deepgram Nova-3, streaming WebSocket |
| LLM (classifier) | Claude Haiku 4.5 |
| LLM (answer) | Claude Sonnet 4.6 with prompt caching |
| Testing | Vitest + mocked fetch/WebSocket |

## 11. Testing strategy

**Unit (Vitest):**
- Folder walker: traversal, file-type filtering, mtime cache
- Chunker: token counts, overlap, file boundaries
- BM25: indexing, retrieval ordering
- Classifier prompt: mocked Claude returns → correct routing
- Answer prompt builder: correct `cache_control` placement, correct system/user split
- Profile storage round-trips

**Integration (Vitest + fake timers + mocked network):**
- Audio frame → Deepgram message → transcript → classifier → answer stream → overlay update, end-to-end
- Reconnect: Deepgram drop → buffer replay → resume
- Cancel-in-flight: new question aborts prior stream
- Rate limit: ≤1 auto-answer per 8 s

**Manual QA checklist (`docs/qa.md`):**
- For each platform (Meet, Zoom, Teams): call join → question detected → hotkey force → call end → error recovery
- "Mock interview" script: one tab plays a canned interview audio into a Meet room; another tab runs the extension; verify cards appear

**Cost smoke test.** Run a 30-minute mock interview. Measure Deepgram minutes, Anthropic input/output/cache tokens, cache-hit rate. Sanity-check against budget before any real use.

**Not tested in v1:**
- Live E2E against real Meet/Zoom/Teams accounts (too flaky for CI)
- Visual regression on overlay (manual at this scale)

## 12. Risks and open questions

| Risk | Mitigation |
|---|---|
| Deepgram Nova-3 speaker-channel attribution confuses for cross-talk (both speakers overlap) | Measured during cost smoke test; if bad, fall back to Deepgram's diarization or add a 100-ms mic VAD to suppress channel bleed |
| File System Access API permission gets revoked mid-call | Caught in service worker; overlay shows "Re-grant folder access" button; existing in-memory cache still available |
| MV3 service worker eviction despite Offscreen document | Offscreen doc pings service worker every 10 s during calls; any gap triggers state re-hydration from IndexedDB |
| Meet/Zoom/Teams DOM changes break call detection | Detection selectors in a single module with a version string; user-facing "Call not detected" override button to start manually |
| User folder > 5 M tokens | Hard cap with clear error in overlay; suggest using pinning or a smaller sub-folder |
| Latency > 2 s end-to-end on first question (cache miss) | First-call warning in overlay: "First answer may take a moment; subsequent ones will be faster." After cache warm, target < 1 s from "?" to first token. |

---

## Appendix A — Directory layout (proposed)

```
.
├── manifest.json
├── src/
│   ├── content/              # content script
│   │   ├── index.ts
│   │   ├── call-detection/
│   │   └── overlay/          # Shadow DOM UI
│   ├── background/           # service worker
│   │   ├── index.ts
│   │   ├── orchestrator.ts
│   │   ├── deepgram.ts
│   │   └── anthropic.ts
│   ├── offscreen/
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── pcm-worklet.ts
│   ├── options/              # options page (Preact)
│   ├── lib/
│   │   ├── folder/           # handle, walker, parsers, chunker
│   │   ├── retrieval/        # BM25 wrapper
│   │   ├── storage/          # IndexedDB + chrome.storage wrappers
│   │   ├── profiles/
│   │   └── prompts/          # template builders
│   └── types/
├── docs/
│   ├── qa.md                 # manual test checklists
│   └── privacy.md            # plain-English data flow
├── tests/
└── vite.config.ts
```
