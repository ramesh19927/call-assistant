# Plan 2 Design — Live Call Assistance

**Date:** 2026-04-21
**Status:** Design approved, ready for implementation planning
**Supersedes:** `2026-04-21-plan-2-addendum.md` (folded in)
**Builds on:** `2026-04-20-realtime-call-assistant-extension-design.md` (original full spec) and `2026-04-20-call-assistant-plan-1-foundation.md` (completed Plan 1).

---

## 1. Goal

When the user is on Google Meet, Zoom web, or Microsoft Teams web:

1. Detect the call automatically.
2. Capture both audio sides (tab = other party, mic = user) and stream to Deepgram for speaker-channel-labeled transcripts.
3. Classify each final utterance from the other party as "question aimed at the user or not" via Claude Haiku 4.5.
4. When the classifier fires (or the user presses the hotkey), compose an answer using Claude Sonnet 4.6, grounding it first in the user's local folder snippets (Plan 1's BM25 index) and, if those are insufficient, in results from Claude's `web_search` tool.
5. Render the streamed answer in a floating overlay on the call tab.

The persona is a senior Solution Architect — polished, terse, technically precise, no fluff.

## 2. What's different from the original spec

| Concern | Original spec | Plan 2 final |
|---|---|---|
| Default profile type | interview / general | **+ solution_architect (new default)** |
| Answer grounding | Folder snippets only | **Folder first, web_search fallback (max_uses: 2, ~8 s latency cap)** |
| Classifier | Haiku yes/no | Same. **No tools, no web search.** |
| "Searching the web" UI | Unspecified | **Amber dot + "searching…" label, only if web_search exceeds 1 s** |
| Answer card citations | Source chip with filename/URL | **None — no citations shown** |
| Hotkey bypass | Yes | Same. Always wins over classifier. |

## 3. Architecture (unchanged from original, with new components)

```
┌────────────────────────────────────────────────────────────────┐
│                         BROWSER TAB                             │
│ ┌─────────────────────┐  ┌────────────────────────────────────┐│
│ │ Call site           │  │ Content script (injected)           ││
│ │ (Meet/Zoom/Teams)   │◄─┤  - detects call start/end           ││
│ │                     │  │  - mounts overlay (Shadow DOM)      ││
│ │                     │  │  - hotkey listener                  ││
│ └─────────────────────┘  └──────────────┬─────────────────────┘│
│                                         │ chrome.runtime.*     │
└─────────────────────────────────────────┼──────────────────────┘
                                          │
                           ┌──────────────▼──────────────┐
                           │ Service worker (background) │
                           │  - call lifecycle state     │
                           │  - Deepgram WebSocket       │
                           │  - Classifier (Haiku)       │
                           │  - Answer pipeline (Sonnet) │
                           │  - Uses Plan 1 indexService │
                           └───┬───────────────────┬─────┘
                               │                   │
                 ┌─────────────▼──┐   ┌────────────▼───────────┐
                 │ Offscreen doc  │   │ IndexedDB + storage     │
                 │ - tabCapture    │   │ (Plan 1 — unchanged)    │
                 │ - getUserMedia  │   │                         │
                 │ - PCM encoder   │   └─────────────────────────┘
                 └────────────────┘
```

Plan 1's storage, folder handle, indexing pipeline, profile CRUD, BM25 retrieval, and options UI are used as-is.

## 4. Audio capture pipeline

(Lifted from the original spec §4 — no changes.)

Tab audio (other speaker) and mic (user) feed a Web Audio graph in an offscreen document. Output is 16 kHz stereo Linear16 PCM, sent via WebSocket to Deepgram Nova-3 with `multichannel=true`. Left channel → other; right channel → user. Tab audio is re-routed to speakers so the user still hears the call. Deepgram's speaker-channel attribution replaces diarization.

**Reconnect:** 10 s rolling buffer, exponential backoff 1–16 s, max 5 retries. **Teardown:** on call-end DOM signal, mic/tab track .stop(), WS close, offscreen doc destroy.

## 5. Call detection

Content script owns platform-specific detection selectors in one module:

| Platform | Start | End |
|---|---|---|
| Google Meet | `[data-meeting-code]` + video element playing | Any `[data-meeting-code]` disappears or "You've left" banner |
| Zoom web | `#voip-footer-btn` visible | Leave button clicked or page unloads from `/wc/*` route |
| Teams web | `[data-tid="calling-screen"]` present | Element disappears |

On detect → content script posts `call-started` → service worker spins up offscreen doc + Deepgram WS. On reverse → teardown.

## 6. Question classifier

Called on every **final** transcript chunk from channel 0 (the other party). Skipped for:
- Channel 1 (user speaking)
- <5 word utterances
- Utterances within 8 seconds of the last auto-answer (rate limit)

**Prompt to Haiku 4.5:** system + one-shot user, ~50 input tokens:

> System: You decide whether a transcript utterance from a call participant is a question directed at the user (who needs to answer). Respond with JSON only: `{"yes": true|false, "confidence": 0.0-1.0}`. No prose.
>
> User: `"<utterance>"`

If `yes && confidence >= 0.7` → fire the answer pipeline.

**No tools. No web search.** Haiku latency ~200 ms.

## 7. Answer pipeline (the core of Plan 2)

Triggered by classifier-positive OR hotkey press (Cmd/Ctrl+Shift+A).

### 7.1 Inputs assembled by the service worker

1. Last 60 s of channel-labeled transcript.
2. Retrieved folder chunks via Plan 1's `refreshAndSearch(profileId).search(query, 8)`. Query = last 30 s of transcript + the just-asked question. In `pin-all` mode (≤ 250 k tokens), all chunks are in the cached system block instead.
3. Active profile: name, type, prompt_template, pinned file contents.

### 7.2 Claude Sonnet 4.6 request

```json
{
  "model": "claude-sonnet-4-6",
  "max_tokens": 1000,
  "system": [
    {
      "type": "text",
      "text": "<profile prompt template + pinned file contents>",
      "cache_control": { "type": "ephemeral" }
    }
  ],
  "messages": [
    {
      "role": "user",
      "content": "Recent transcript:\n[other] …\n[me] …\n\nRetrieved folder context:\n<chunks>\n\nQuestion: <question>\n\nAnswer as specified in the system prompt."
    }
  ],
  "tools": [
    {
      "type": "web_search_20250305",
      "name": "web_search",
      "max_uses": 2
    }
  ],
  "stream": true
}
```

### 7.3 Grounding and streaming

- Claude is instructed (in the system prompt) to first answer from the folder context if confident, and to call `web_search` only if confident folder grounding is impossible.
- The stream is rendered to the overlay as tokens arrive.
- If Claude emits `tool_use` for `web_search`, the overlay flips to **amber status + "searching…"** label — only shown if the tool call exceeds 1 s (debounce). On `tool_result`, the amber label clears and answer text resumes streaming.
- Overall timeout: **8 seconds** from request start to final token. If not complete, cancel via `AbortController`, show error in card ("Answer timed out — press ⌘⇧A to retry").

### 7.4 System prompt (Solution Architect persona)

> You are speaking as a senior Solution Architect during a live call. Deliver the user a polished, confident, technically precise answer to what was just asked.
>
> Rules:
> - Lead with the answer in one sentence.
> - Follow with 2–5 bullets: specific technologies, patterns, tradeoffs, numbers.
> - No preamble. No hedging ("I think", "perhaps"). No empty intensifiers.
> - Assume the listener is a peer engineer or architect. Don't re-explain fundamentals.
> - Ground the answer in the retrieved folder snippets first. If they're insufficient, use `web_search` (cap: 2 searches). If even after that you lack grounding, say "I don't have a grounded answer for that" and propose one diagnostic question — do not fabricate.
> - Under 300 words. The user will say this aloud.

### 7.5 Answer card UI

- Status dot at top: green (live), amber ("searching…" — only visible if >1 s), red (error).
- Answer text streams in below the dot.
- No source chips, no URLs, no inline citations — just the answer.
- Actions: **Copy** (copies answer text), **Dismiss** (hides card), **⟳** (retry).

## 8. Profiles (addendum for `solution_architect`)

New profile type: `solution_architect`, becomes the default for new profiles. Prompt template = §7.4 verbatim. Existing Plan 1 `interview` and `general` types continue to work with their own templates.

Profile type is exposed in the Options → Profiles pane via the existing dropdown.

## 9. Overlay

Floating, draggable (Plan 1's existing overlay component is extended).

**States:**

| State | Trigger | Visual |
|---|---|---|
| Hidden | No call | — |
| Ready | Call detected | Toast: "Start assistance? [Profile ▾] [Start]" |
| Live | Capturing + transcribing | Green dot, live transcript strip |
| Answering | Claude request in flight | Amber dot (solid); answer card streaming |
| Searching | `web_search` tool active >1 s | Amber dot + "searching…" label |
| Error | STT or LLM error | Red dot + message + retry |

**Components added in Plan 2 beyond Plan 1's options-page overlay concept:**
- Call-tab overlay (Shadow DOM, mounted by content script)
- Live transcript strip (last utterance)
- Streaming answer card
- History list (last 10 Q+A this call)
- Mini-mode pill (120 px, latest headline only)

**Hotkey:** `Cmd/Ctrl+Shift+A`. Content script owns the listener.

## 10. Data flow (network calls)

1. Tab PCM + mic PCM → `wss://api.deepgram.com/v1/listen` (multichannel=true, interim + final, endpointing=300ms)
2. Other-speaker final → `https://api.anthropic.com/v1/messages` (Haiku classifier, no tools)
3. Classifier positive OR hotkey → `https://api.anthropic.com/v1/messages` (Sonnet answer, web_search tool, streaming)

No other outbound traffic. Everything else stays local (folder, chunks, profile, transcript history).

## 11. Scope — what's in vs. out

### In v1 of Plan 2 (this plan)

- Call detection on Meet/Zoom/Teams web
- Stereo audio capture + Deepgram streaming
- Haiku classifier + Sonnet answer (with web_search tool, bounded)
- Solution Architect profile type
- Overlay with streaming answer, hotkey, history, mini-mode
- Options UI: toggle for web_search fallback (default on), default profile type

### Out of scope (deferred)

- Post-call summary modal (defer unless trivial)
- Multi-language
- Desktop Zoom/Teams apps
- Ambient coaching (rambling detection, STAR reminders)
- Citation/source chips (user explicitly asked not to)
- Cost/usage dashboard
- Calendar integration

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Classifier false positives → firehose of answer cards | Rate limit (≤1 auto answer per 8 s); debounce; cancel-in-flight on new trigger |
| web_search hangs → user waits forever | Hard 8 s overall timeout via AbortController; max_uses: 2 |
| Meet/Zoom/Teams DOM changes break call detection | All selectors in one module with a version string; manual-start override on overlay toast |
| MV3 service worker evicted mid-call | Offscreen doc pings service worker every 10 s; SW re-hydrates state from IndexedDB on wake |
| Mic picks up other speakers via speakers bleed | Tab audio is digital, not re-captured via mic; real bleed would be rare. If it happens, Deepgram's channel attribution degrades gracefully |
| Streaming token latency | Prompt caching on system block (profile + pinned); measurement target: <1 s first token after cache warm |
| User on sensitive call doesn't want web_search | Options toggle: "Enable web search fallback" (default on). Per-call toggle in overlay (defer unless trivial). |

## 13. Testing strategy

**Unit (Vitest + mocks):**
- Call detection selectors match fixture HTML snippets for each platform
- Deepgram WS mock: frame in → transcript event out
- Classifier prompt: mocked Haiku responses route correctly
- Answer prompt builder: correct system/user split, cache_control placement, web_search tool registered, max_uses=2
- Stream-to-overlay: token events render incrementally
- Rate limiter: ≤1 auto-answer per 8 s
- Abort/timeout: 8 s cap cancels in-flight stream

**Integration (Vitest, mocked network):**
- Full pipeline: fake audio frame → fake Deepgram → classifier fires → answer streams → overlay updates
- Reconnect: Deepgram drop → buffer replay → resume
- web_search state: `tool_use` event → amber "searching…" shows after 1 s debounce

**Manual QA (for real Chrome, on real calls):**
- One 5-min call per platform (Meet, Zoom, Teams), checklist in `docs/manual-smoke-plan-2.md`:
  - Call detection triggers overlay
  - Speaking into mic produces [me] transcript
  - Other speaker audio produces [other] transcript
  - A direct question from a second person triggers an answer card within ~1.5 s
  - Hotkey manual trigger always works
  - Answer quality: terse, leads with answer, no preamble
  - web_search fires for questions clearly not in the folder (e.g., "what's Kubernetes 1.34's new feature?")
  - Folder-only answers for questions that ARE in the folder (e.g., content from user's notes)
  - Overlay draggable, dismissible, mini-mode works
  - Call end tears everything down cleanly

## 14. Tech stack additions over Plan 1

| Concern | Choice |
|---|---|
| STT | Deepgram Nova-3 over WebSocket, `multichannel=true` |
| Classifier LLM | Claude Haiku 4.5 (via Anthropic Messages API) |
| Answer LLM | Claude Sonnet 4.6 with `web_search_20250305` tool, prompt caching, streaming |
| Audio | Web Audio API, AudioWorklet for Linear16 encoding |
| Offscreen doc | Manifest V3 `chrome.offscreen` API |
| Overlay | Shadow DOM + Preact (small island) to keep markup isolated |

---

## Appendix A — Directory layout (additions to Plan 1)

```
call-assistant/
├── src/
│   ├── content/                      # NEW — content script & overlay
│   │   ├── index.ts
│   │   ├── call-detection/
│   │   │   ├── index.ts
│   │   │   ├── meet.ts
│   │   │   ├── zoom.ts
│   │   │   └── teams.ts
│   │   ├── overlay/                  # Shadow-DOM mounted UI
│   │   │   ├── mount.ts
│   │   │   ├── Overlay.tsx           # Preact component tree
│   │   │   ├── styles.css
│   │   │   └── hotkey.ts
│   │   └── messaging.ts              # content <-> SW contracts
│   ├── background/                   # EXTENDED
│   │   ├── index.ts                  # (existing)
│   │   ├── indexService.ts           # (existing — Plan 1)
│   │   ├── orchestrator.ts           # NEW — call lifecycle state machine
│   │   ├── deepgramClient.ts         # NEW
│   │   ├── classifier.ts             # NEW — Haiku wrapper
│   │   ├── answerPipeline.ts         # NEW — Sonnet + web_search + stream
│   │   └── anthropicClient.ts        # NEW — shared HTTP client w/ cache headers
│   ├── offscreen/                    # NEW
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── pcm-worklet.ts
│   ├── lib/                          # additions
│   │   ├── prompts/
│   │   │   ├── solutionArchitect.ts  # §7.4 verbatim
│   │   │   ├── classifier.ts
│   │   │   └── answer.ts             # prompt builder
│   │   └── audio/
│   │       └── pcm.ts                # Linear16 encoding helpers
│   └── options/                      # EXTENDED
│       └── SettingsPane.tsx          # NEW — web_search toggle, default profile type
└── tests/
    ├── content/
    ├── background/
    └── integration/
```
