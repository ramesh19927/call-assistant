# Call Assistant — Plan 2: Live Call Assistance

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the Plan 1 Chrome extension to detect live web calls on Meet/Zoom/Teams, capture both audio sides via Deepgram streaming STT, classify incoming questions with Claude Haiku, generate streamed answers with Claude Sonnet (folder-first + web-search fallback, max_uses=2, 8-second overall cap, Solution Architect persona), and render everything in a floating Shadow-DOM overlay on the call tab.

**Architecture:** A new offscreen document owns `chrome.tabCapture` + `getUserMedia` and pipes 16 kHz stereo Linear16 PCM to Deepgram's multichannel WebSocket. The service worker receives channel-labeled transcripts, runs a Haiku classifier on `other`-channel finals, and fires the answer pipeline (Sonnet + web_search tool, streaming) which renders to an overlay mounted by the content script. Plan 1's storage, folder indexing, profile CRUD, BM25 retrieval are reused unchanged.

**Tech Stack:** Plan 1 stack + Deepgram Nova-3 streaming, Anthropic Messages API (Haiku 4.5 + Sonnet 4.6 + `web_search_20250305` tool + prompt caching), AudioWorklet, Chrome `offscreen` API, MV3 content scripts, Shadow DOM, Preact for overlay.

**Note on test idioms used in this plan:** tests that seed the DOM use a small helper `setBody(...elements)` (shown in Task 7) rather than `innerHTML`, because `.innerHTML =` can trip security scanners on test fixtures and teaches the wrong pattern for production code.

---

## File Structure

### Created in this plan

```
call-assistant/
├── src/
│   ├── content/
│   │   ├── index.ts
│   │   ├── call-detection/
│   │   │   ├── index.ts
│   │   │   ├── meet.ts
│   │   │   ├── zoom.ts
│   │   │   ├── teams.ts
│   │   │   └── types.ts
│   │   ├── overlay/
│   │   │   ├── mount.ts
│   │   │   ├── Overlay.tsx
│   │   │   ├── AnswerCard.tsx
│   │   │   ├── History.tsx
│   │   │   ├── StatusDot.tsx
│   │   │   ├── controller.tsx
│   │   │   └── styles.css
│   │   ├── hotkey.ts
│   │   └── messaging.ts
│   ├── background/
│   │   ├── orchestrator.ts
│   │   ├── deepgramClient.ts
│   │   ├── anthropicClient.ts
│   │   ├── classifier.ts
│   │   ├── answerPipeline.ts
│   │   ├── answerOrchestrator.ts
│   │   └── messaging.ts
│   ├── offscreen/
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── pcm-worklet.ts
│   └── lib/
│       ├── prompts/
│       │   ├── solutionArchitect.ts
│       │   ├── classifier.ts
│       │   └── answer.ts
│       └── audio/
│           └── pcm.ts
└── tests/
    ├── content/
    │   ├── _dom.ts                          # setBody helper
    │   ├── detection-meet.test.ts
    │   ├── detection-zoom.test.ts
    │   ├── detection-teams.test.ts
    │   ├── detection-aggregator.test.ts
    │   ├── hotkey.test.ts
    │   ├── overlay-mount.test.ts
    │   └── overlay.test.tsx
    ├── background/
    │   ├── anthropicClient.test.ts
    │   ├── classifier.test.ts
    │   ├── answerPipeline.test.ts
    │   ├── answerOrchestrator.test.ts
    │   ├── deepgramClient.test.ts
    │   └── orchestrator.test.ts
    ├── offscreen/
    │   └── pcm.test.ts
    └── prompts/
        └── answer.test.ts
```

### Modified

- `call-assistant/manifest.json` — add `content_scripts`, `tabs` permission, web-accessible resource for the worklet.
- `call-assistant/src/lib/profiles/types.ts` — add `solution_architect` type and prompt.
- `call-assistant/src/options/ProfilesPane.tsx` — default to `solution_architect`, expose in dropdown.
- `call-assistant/src/options/App.tsx` — add Settings tab.
- `call-assistant/src/background/index.ts` — install messaging bridge.

---

## Milestones

1. **M1 — Solution Architect profile type** (Task 1)
2. **M2 — Anthropic client + classifier** (Tasks 2–3)
3. **M3 — Answer pipeline with web_search and streaming** (Tasks 4–6)
4. **M4 — Content script + call detection** (Tasks 7–9)
5. **M5 — Offscreen audio + Deepgram** (Tasks 10–12)
6. **M6 — Orchestrator state machine** (Task 13)
7. **M7 — Overlay UI** (Tasks 14–17)
8. **M8 — Settings toggle** (Task 18)
9. **M9 — Manual smoke + final tag** (Tasks 19–20)

Commit after each task. TDD for all logic modules; UI tests via `@testing-library/preact` (wired from Plan 1).

---

## Task 1: Add `solution_architect` profile type

**Files:**
- Modify: `call-assistant/src/lib/profiles/types.ts`
- Modify: `call-assistant/src/options/ProfilesPane.tsx`
- Modify: `call-assistant/tests/profiles/profiles.test.ts`

- [ ] **Step 1: Append the failing test** to `tests/profiles/profiles.test.ts`:

```ts
import { defaultPromptFor } from "~/lib/profiles/types";

test("solution_architect is a valid type with its own default prompt", async () => {
  const p = await createProfile({ name: "SA-1", type: "solution_architect" });
  expect(p.type).toBe("solution_architect");
  expect(defaultPromptFor("solution_architect")).toContain("Solution Architect");
  expect(defaultPromptFor("solution_architect")).toContain("Lead with the answer");
});
```

- [ ] **Step 2: Run, expect type error** (`"solution_architect"` not assignable to `ProfileType`).

`pnpm test --run tests/profiles/profiles.test.ts`

- [ ] **Step 3: Update `types.ts`**:

```ts
export type ProfileType = "interview" | "general" | "solution_architect";

export interface Profile {
  id: string;
  name: string;
  type: ProfileType;
  promptTemplate: string;
  pinnedFilePaths: string[];
  hotkeyOverride?: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_INTERVIEW_PROMPT =
  "Answer using STAR structure when the question is behavioral. Prefer stories from the pinned JD's keywords. Keep answers 2–4 min when spoken aloud.";
export const DEFAULT_GENERAL_PROMPT =
  "Answer concisely with facts drawn from pinned and retrieved context. Cite filenames when referring to specific details.";
export const DEFAULT_SOLUTION_ARCHITECT_PROMPT = `You are speaking as a senior Solution Architect during a live call. Deliver the user a polished, confident, technically precise answer to what was just asked.

Rules:
- Lead with the answer in one sentence.
- Follow with 2-5 bullets: specific technologies, patterns, tradeoffs, numbers.
- No preamble. No hedging ("I think", "perhaps"). No empty intensifiers.
- Assume the listener is a peer engineer or architect. Don't re-explain fundamentals.
- Ground the answer in the retrieved folder snippets first. If they're insufficient, use web_search (cap: 2 searches). If even after that you lack grounding, say "I don't have a grounded answer for that" and propose one diagnostic question — do not fabricate.
- Under 300 words. The user will say this aloud.`;

export function defaultPromptFor(type: ProfileType): string {
  if (type === "interview") return DEFAULT_INTERVIEW_PROMPT;
  if (type === "solution_architect") return DEFAULT_SOLUTION_ARCHITECT_PROMPT;
  return DEFAULT_GENERAL_PROMPT;
}
```

- [ ] **Step 4: Update `ProfilesPane.tsx`** — change initial state and dropdown:

```tsx
const [type, setType] = useState<ProfileType>("solution_architect");
```

```tsx
<select value={type} onInput={(e) => setType((e.target as HTMLSelectElement).value as ProfileType)}>
  <option value="solution_architect">solution_architect</option>
  <option value="interview">interview</option>
  <option value="general">general</option>
</select>
```

- [ ] **Step 5: Run, expect pass** (50 tests: 49 existing + 1 new).

- [ ] **Step 6: Commit**

```bash
cd /Users/venkatgali/venkat-claude/.worktrees/plan-1-foundation
git add call-assistant/src/lib/profiles/types.ts call-assistant/src/options/ProfilesPane.tsx call-assistant/tests/profiles/profiles.test.ts
git commit -m "feat(profiles): add solution_architect profile type with terse SA prompt"
```

---

## Task 2: Anthropic HTTP client (caching + SSE)

**Files:**
- Create: `call-assistant/src/background/anthropicClient.ts`
- Create: `call-assistant/tests/background/anthropicClient.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { createMessage, streamMessage } from "~/background/anthropicClient";

const mockFetch = vi.fn();
beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch as any;
  (globalThis as any).chrome ??= {};
  (globalThis as any).chrome.storage = {
    local: { get: async () => ({ apiKeys: { anthropic: "sk-test" } }), set: async () => {} },
  };
});

test("createMessage posts to /v1/messages with api-key header and returns json", async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ content: [{ type: "text", text: "hi" }], usage: { input_tokens: 10, output_tokens: 1 } }),
  });
  const res = await createMessage({ model: "claude-haiku-4-5", max_tokens: 10, messages: [{ role: "user", content: "q" }] });
  expect(res.content[0].text).toBe("hi");
  const [url, init] = mockFetch.mock.calls[0]!;
  expect(url).toBe("https://api.anthropic.com/v1/messages");
  expect((init.headers as any)["x-api-key"]).toBe("sk-test");
  expect((init.headers as any)["anthropic-version"]).toBe("2023-06-01");
});

test("createMessage throws with status and error message on non-ok", async () => {
  mockFetch.mockResolvedValueOnce({
    ok: false, status: 401,
    json: async () => ({ error: { message: "invalid key" } }),
  });
  await expect(createMessage({ model: "m", max_tokens: 1, messages: [] })).rejects.toThrow(/401.*invalid key/i);
});

test("streamMessage emits text deltas from SSE", async () => {
  const encoder = new TextEncoder();
  const chunks = [
    `event: message_start\ndata: {"type":"message_start"}\n\n`,
    `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}\n\n`,
    `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" world"}}\n\n`,
    `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
  ];
  const body = new ReadableStream<Uint8Array>({ start(c) { for (const ch of chunks) c.enqueue(encoder.encode(ch)); c.close(); } });
  mockFetch.mockResolvedValueOnce({ ok: true, body });

  const out: string[] = [];
  for await (const ev of streamMessage({ model: "m", max_tokens: 10, messages: [{ role: "user", content: "hi" }] })) {
    if (ev.type === "text_delta") out.push(ev.text);
  }
  expect(out.join("")).toBe("Hello world");
});

test("streamMessage surfaces tool_use events", async () => {
  const encoder = new TextEncoder();
  const chunks = [
    `event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"t1","name":"web_search","input":{}}}\n\n`,
    `event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n`,
    `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
  ];
  const body = new ReadableStream<Uint8Array>({ start(c) { for (const ch of chunks) c.enqueue(encoder.encode(ch)); c.close(); } });
  mockFetch.mockResolvedValueOnce({ ok: true, body });

  const out: string[] = [];
  for await (const ev of streamMessage({ model: "m", max_tokens: 10, messages: [] })) out.push(ev.type);
  expect(out).toContain("tool_use_start");
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/background/anthropicClient.ts`:

```ts
import { getApiKeys } from "~/lib/keys/keys";

export interface MessageRequest {
  model: string;
  max_tokens: number;
  system?: string | Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }>;
  messages: Array<{ role: "user" | "assistant"; content: any }>;
  tools?: any[];
  temperature?: number;
}

export interface MessageResponse {
  id?: string;
  content: Array<{ type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: any }>;
  stop_reason?: string;
  usage?: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
}

export type StreamEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_use_start"; toolName: string; id: string }
  | { type: "tool_use_delta"; partial: string }
  | { type: "tool_use_stop" }
  | { type: "message_stop" }
  | { type: "error"; message: string };

const API = "https://api.anthropic.com/v1/messages";
const VERSION = "2023-06-01";
const BETA = "prompt-caching-2024-07-31,web-search-2025-03-05";

async function headers(): Promise<Record<string, string>> {
  const keys = await getApiKeys();
  if (!keys.anthropic) throw new Error("No Anthropic API key configured");
  return {
    "content-type": "application/json",
    "x-api-key": keys.anthropic,
    "anthropic-version": VERSION,
    "anthropic-beta": BETA,
    "anthropic-dangerous-direct-browser-access": "true",
  };
}

export async function createMessage(req: MessageRequest, signal?: AbortSignal): Promise<MessageResponse> {
  const res = await fetch(API, { method: "POST", headers: await headers(), body: JSON.stringify(req), signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(`Anthropic ${res.status}: ${body?.error?.message ?? "unknown"}`);
  }
  return res.json();
}

export async function* streamMessage(req: MessageRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent, void, unknown> {
  const res = await fetch(API, { method: "POST", headers: await headers(), body: JSON.stringify({ ...req, stream: true }), signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(`Anthropic ${res.status}: ${body?.error?.message ?? "unknown"}`);
  }
  if (!res.body) throw new Error("No response body");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const dataLine = block.split("\n").find((l) => l.startsWith("data: "));
      if (!dataLine) continue;
      const data = JSON.parse(dataLine.slice(6));
      if (data.type === "content_block_delta" && data.delta?.type === "text_delta") {
        yield { type: "text_delta", text: data.delta.text };
      } else if (data.type === "content_block_start" && data.content_block?.type === "tool_use") {
        yield { type: "tool_use_start", toolName: data.content_block.name, id: data.content_block.id };
      } else if (data.type === "content_block_delta" && data.delta?.type === "input_json_delta") {
        yield { type: "tool_use_delta", partial: data.delta.partial_json ?? "" };
      } else if (data.type === "content_block_stop") {
        yield { type: "tool_use_stop" };
      } else if (data.type === "message_stop") {
        yield { type: "message_stop" };
      } else if (data.type === "error") {
        yield { type: "error", message: data.error?.message ?? "unknown" };
      }
    }
  }
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/anthropicClient.ts call-assistant/tests/background/anthropicClient.test.ts
git commit -m "feat(background): anthropic client with prompt-caching and SSE streaming"
```

---

## Task 3: Classifier (Haiku yes/no)

**Files:**
- Create: `call-assistant/src/lib/prompts/classifier.ts`
- Create: `call-assistant/src/background/classifier.ts`
- Create: `call-assistant/tests/background/classifier.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { isQuestionForUser } from "~/background/classifier";
import * as anthropic from "~/background/anthropicClient";

beforeEach(() => { vi.resetAllMocks(); });

test("returns true for clear questions above threshold", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":true,"confidence":0.9}' }] } as any);
  expect(await isQuestionForUser("Can you explain how the auth flow works?")).toBe(true);
});

test("returns false for low-confidence yes", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":true,"confidence":0.5}' }] } as any);
  expect(await isQuestionForUser("... and then yeah")).toBe(false);
});

test("returns false for explicit no", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":false,"confidence":0.9}' }] } as any);
  expect(await isQuestionForUser("Let me just share my screen.")).toBe(false);
});

test("skips utterances under 5 words without an API call", async () => {
  const spy = vi.spyOn(anthropic, "createMessage");
  expect(await isQuestionForUser("ok sure")).toBe(false);
  expect(spy).not.toHaveBeenCalled();
});

test("returns false if the LLM returns malformed JSON", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: "maybe" }] } as any);
  expect(await isQuestionForUser("some five word or more utterance")).toBe(false);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** `src/lib/prompts/classifier.ts`:

```ts
export const CLASSIFIER_SYSTEM = `You decide whether a transcript utterance from a call participant is a question directed at the user (who needs to answer). Respond with JSON only: {"yes": true|false, "confidence": 0.0-1.0}. No prose.`;

export function classifierUser(utterance: string): string {
  return `"${utterance.replaceAll('"', '\\"')}"`;
}
```

And `src/background/classifier.ts`:

```ts
import { createMessage } from "./anthropicClient";
import { CLASSIFIER_SYSTEM, classifierUser } from "~/lib/prompts/classifier";

const THRESHOLD = 0.7;
const MIN_WORDS = 5;

export async function isQuestionForUser(utterance: string): Promise<boolean> {
  const words = utterance.trim().split(/\s+/).filter(Boolean);
  if (words.length < MIN_WORDS) return false;
  try {
    const res = await createMessage({
      model: "claude-haiku-4-5",
      max_tokens: 30,
      system: CLASSIFIER_SYSTEM,
      messages: [{ role: "user", content: classifierUser(utterance) }],
    });
    const textBlock = res.content.find((b) => (b as any).type === "text") as { type: "text"; text: string } | undefined;
    if (!textBlock) return false;
    const parsed = JSON.parse(textBlock.text);
    return parsed.yes === true && typeof parsed.confidence === "number" && parsed.confidence >= THRESHOLD;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/classifier.ts call-assistant/src/lib/prompts/classifier.ts call-assistant/tests/background/classifier.test.ts
git commit -m "feat(background): haiku classifier for 'question aimed at user'"
```

---

## Task 4: Answer prompt builder

**Files:**
- Create: `call-assistant/src/lib/prompts/answer.ts`
- Create: `call-assistant/tests/prompts/answer.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect } from "vitest";
import { buildAnswerRequest } from "~/lib/prompts/answer";
import type { Profile } from "~/lib/profiles/types";

const profile: Profile = {
  id: "p1", name: "SA", type: "solution_architect",
  promptTemplate: "You are a senior SA.", pinnedFilePaths: [], createdAt: 0, updatedAt: 0,
};

test("builds system block with profile prompt + pinned content + cache_control", () => {
  const req = buildAnswerRequest({
    profile, pinnedContent: "PINNED FILE A: hello",
    recentTranscript: "[other] do we need a queue?\n[me] maybe",
    retrievedChunks: [{ source: "resume.md", text: "used kafka at acme", score: 1 }],
    question: "Which queue would you use?",
    enableWebSearch: true,
  });
  expect(req.model).toBe("claude-sonnet-4-6");
  expect(req.max_tokens).toBe(1000);
  const sys = (req.system as any[])[0];
  expect(sys.text).toContain("senior SA");
  expect(sys.text).toContain("PINNED FILE A");
  expect(sys.cache_control).toEqual({ type: "ephemeral" });
  const userContent = req.messages[0]!.content as string;
  expect(userContent).toContain("[other] do we need a queue?");
  expect(userContent).toContain("resume.md");
  expect(userContent).toContain("Which queue would you use?");
  expect((req.tools as any)[0].name).toBe("web_search");
  expect((req.tools as any)[0].max_uses).toBe(2);
});

test("omits tools when web search disabled", () => {
  const req = buildAnswerRequest({
    profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [],
    question: "hi", enableWebSearch: false,
  });
  expect(req.tools).toBeUndefined();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/lib/prompts/answer.ts`:

```ts
import type { MessageRequest } from "~/background/anthropicClient";
import type { Profile } from "~/lib/profiles/types";

export interface BuildArgs {
  profile: Profile;
  pinnedContent: string;
  recentTranscript: string;
  retrievedChunks: Array<{ source: string; text: string; score: number }>;
  question: string;
  enableWebSearch: boolean;
}

export function buildAnswerRequest(args: BuildArgs): MessageRequest {
  const systemText = [
    args.profile.promptTemplate,
    args.pinnedContent ? `\n\nPinned context:\n${args.pinnedContent}` : "",
  ].join("").trim();
  const userText = [
    "Recent transcript:",
    args.recentTranscript || "(no transcript)",
    "",
    "Retrieved folder context:",
    args.retrievedChunks.length > 0
      ? args.retrievedChunks.map((c) => `[${c.source}] ${c.text}`).join("\n\n")
      : "(no chunks retrieved)",
    "",
    `Question: ${args.question}`,
    "",
    "Answer as specified in the system prompt.",
  ].join("\n");

  const req: MessageRequest = {
    model: "claude-sonnet-4-6",
    max_tokens: 1000,
    system: [{ type: "text", text: systemText, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: userText }],
  };
  if (args.enableWebSearch) {
    req.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 2 } as any];
  }
  return req;
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
mkdir -p call-assistant/tests/prompts
git add call-assistant/src/lib/prompts/answer.ts call-assistant/tests/prompts/answer.test.ts
git commit -m "feat(prompts): answer prompt builder with web_search tool registration"
```

---

## Task 5: Answer pipeline (stream + 8s cap + searching state)

**Files:**
- Create: `call-assistant/src/background/answerPipeline.ts`
- Create: `call-assistant/tests/background/answerPipeline.test.ts`

**Note:** The plan flattens the debounce design — always emit `web_search_started` at `tool_use_start`, and let the overlay apply the 1-second visual debounce. Simpler and testable.

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { runAnswer, type AnswerEvent } from "~/background/answerPipeline";
import * as anthropic from "~/background/anthropicClient";
import type { Profile } from "~/lib/profiles/types";

const profile: Profile = { id: "p", name: "SA", type: "solution_architect", promptTemplate: "sys", pinnedFilePaths: [], createdAt: 0, updatedAt: 0 };

async function* gen(...events: anthropic.StreamEvent[]) { for (const e of events) yield e; }

beforeEach(() => { vi.resetAllMocks(); });

test("text deltas produce answer_delta events ending with complete", async () => {
  vi.spyOn(anthropic, "streamMessage").mockReturnValue(gen(
    { type: "text_delta", text: "Hello" }, { type: "text_delta", text: " world" }, { type: "message_stop" },
  ) as any);
  const events: AnswerEvent[] = [];
  for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) events.push(e);
  expect(events.map((e) => e.type)).toEqual(["answer_delta", "answer_delta", "complete"]);
});

test("tool_use emits web_search_started and web_search_ended", async () => {
  vi.spyOn(anthropic, "streamMessage").mockReturnValue(gen(
    { type: "tool_use_start", toolName: "web_search", id: "t1" },
    { type: "tool_use_stop" },
    { type: "text_delta", text: "answer" },
    { type: "message_stop" },
  ) as any);
  const types: string[] = [];
  for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) types.push(e.type);
  expect(types).toContain("web_search_started");
  expect(types).toContain("web_search_ended");
});

test("8-second cap produces a timeout event", async () => {
  vi.useFakeTimers();
  async function* slow() {
    yield { type: "text_delta", text: "beginning" } as anthropic.StreamEvent;
    await new Promise((r) => setTimeout(r, 20_000));
  }
  vi.spyOn(anthropic, "streamMessage").mockReturnValue(slow() as any);

  const events: AnswerEvent[] = [];
  const run = (async () => { for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) events.push(e); })();
  await vi.advanceTimersByTimeAsync(8_500);
  await run;
  expect(events.map((e) => e.type)).toContain("timeout");
  vi.useRealTimers();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/background/answerPipeline.ts`:

```ts
import { streamMessage } from "./anthropicClient";
import { buildAnswerRequest, type BuildArgs } from "~/lib/prompts/answer";

export type AnswerEvent =
  | { type: "answer_delta"; text: string }
  | { type: "web_search_started" }
  | { type: "web_search_ended" }
  | { type: "complete" }
  | { type: "timeout" }
  | { type: "error"; message: string };

const TIMEOUT_MS = 8_000;

export async function* runAnswer(args: BuildArgs, signal?: AbortSignal): AsyncGenerator<AnswerEvent, void, unknown> {
  const req = buildAnswerRequest(args);
  const ctrl = new AbortController();
  if (signal) signal.addEventListener("abort", () => ctrl.abort());
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  let searching = false;

  try {
    for await (const ev of streamMessage(req, ctrl.signal)) {
      if (ev.type === "text_delta") {
        yield { type: "answer_delta", text: ev.text };
      } else if (ev.type === "tool_use_start" && ev.toolName === "web_search") {
        searching = true;
        yield { type: "web_search_started" };
      } else if (ev.type === "tool_use_stop" && searching) {
        searching = false;
        yield { type: "web_search_ended" };
      } else if (ev.type === "message_stop") {
        yield { type: "complete" };
        break;
      } else if (ev.type === "error") {
        yield { type: "error", message: ev.message };
        break;
      }
    }
  } catch (e) {
    if ((e as any)?.name === "AbortError") yield { type: "timeout" };
    else yield { type: "error", message: (e as Error).message };
  } finally {
    clearTimeout(timer);
  }
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/answerPipeline.ts call-assistant/tests/background/answerPipeline.test.ts
git commit -m "feat(background): answer pipeline with web_search events + 8s cap"
```

---

## Task 6: Answer orchestrator (profile + retrieval + runAnswer)

**Files:**
- Create: `call-assistant/src/background/answerOrchestrator.ts`
- Create: `call-assistant/tests/background/answerOrchestrator.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { answerForActiveProfile } from "~/background/answerOrchestrator";
import * as indexSvc from "~/background/indexService";
import * as answerPipe from "~/background/answerPipeline";
import { createProfile, setActiveProfile } from "~/lib/profiles/profiles";
import { _resetForTests } from "~/lib/storage/db";

async function* gen(...events: answerPipe.AnswerEvent[]) { for (const e of events) yield e; }

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
  vi.resetAllMocks();
});

test("retrieves chunks and calls runAnswer for the active profile", async () => {
  const p = await createProfile({ name: "SA", type: "solution_architect" });
  await setActiveProfile(p.id);

  vi.spyOn(indexSvc, "refreshAndSearch").mockResolvedValue({
    stats: { filesIndexed: 1, filesSkipped: 0, filesReused: 0, chunks: 1, totalTokens: 10 },
    search: async () => [{ id: "c1", source: "notes.md", text: "kafka", tokens: 0, score: 1 }],
  } as any);
  const spy = vi.spyOn(answerPipe, "runAnswer").mockReturnValue(gen({ type: "complete" }));

  for await (const _ of answerForActiveProfile({ recentTranscript: "", question: "Which queue?" })) { /* drain */ }

  const arg = spy.mock.calls[0]![0];
  expect(arg.question).toBe("Which queue?");
  expect(arg.retrievedChunks[0]?.source).toBe("notes.md");
  expect(arg.profile.id).toBe(p.id);
});

test("throws if no active profile", async () => {
  const run = async () => { for await (const _ of answerForActiveProfile({ recentTranscript: "", question: "q" })) {} };
  await expect(run()).rejects.toThrow(/no active profile/i);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**:

```ts
import { getActiveProfileId, getProfile } from "~/lib/profiles/profiles";
import { refreshAndSearch } from "./indexService";
import { runAnswer, type AnswerEvent } from "./answerPipeline";
import { getItem } from "~/lib/storage/chromeStorage";

export async function* answerForActiveProfile(input: { recentTranscript: string; question: string; signal?: AbortSignal }): AsyncGenerator<AnswerEvent, void, unknown> {
  const id = await getActiveProfileId();
  if (!id) throw new Error("No active profile selected");
  const profile = await getProfile(id);
  if (!profile) throw new Error("Active profile not found");

  const settings = (await getItem<{ enableWebSearch?: boolean }>("settings")) ?? {};
  const enableWebSearch = settings.enableWebSearch !== false;

  const { search } = await refreshAndSearch(profile.id);
  const query = `${input.recentTranscript}\n${input.question}`.slice(-1000);
  const chunks = await search(query, 8);

  yield* runAnswer({
    profile,
    pinnedContent: "",
    recentTranscript: input.recentTranscript,
    retrievedChunks: chunks.map((c) => ({ source: c.source, text: c.text, score: c.score })),
    question: input.question,
    enableWebSearch,
  }, input.signal);
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/answerOrchestrator.ts call-assistant/tests/background/answerOrchestrator.test.ts
git commit -m "feat(background): answerOrchestrator glues active profile + retrieval + runAnswer"
```

---

## Task 7: Call detection — shared types, Meet, and DOM test helper

**Files:**
- Create: `call-assistant/tests/content/_dom.ts`
- Create: `call-assistant/src/content/call-detection/types.ts`
- Create: `call-assistant/src/content/call-detection/meet.ts`
- Create: `call-assistant/tests/content/detection-meet.test.ts`

- [ ] **Step 1: Create a DOM test helper** at `tests/content/_dom.ts`:

```ts
/**
 * setBody — clear document.body and append a list of elements.
 * Avoids innerHTML in tests (security scanners flag it) and encourages
 * us to use DOM APIs everywhere.
 */
export function setBody(...els: Element[]): void {
  while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
  for (const el of els) document.body.appendChild(el);
}

export function div(attrs: Record<string, string> = {}): HTMLDivElement {
  const d = document.createElement("div");
  for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
  return d;
}

export function el(tag: string, attrs: Record<string, string> = {}): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
```

- [ ] **Step 2: Write the failing test**:

```ts
import { test, expect, beforeEach } from "vitest";
import { detectMeet } from "~/content/call-detection/meet";
import { setBody, div, el } from "./_dom";

beforeEach(() => setBody());

test("detects in-call when [data-meeting-code] and video are present", () => {
  setBody(div({ "data-meeting-code": "abc-defg-hij" }), el("video"));
  expect(detectMeet()).toBe("in-call");
});

test("returns 'none' when neither signal is present", () => {
  setBody(div());
  expect(detectMeet()).toBe("none");
});

test("returns 'lobby' when meeting-code present but no video yet", () => {
  setBody(div({ "data-meeting-code": "abc-defg-hij" }));
  expect(detectMeet()).toBe("lobby");
});
```

- [ ] **Step 3: Run, expect fail.**

- [ ] **Step 4: Implement**:

`src/content/call-detection/types.ts`:
```ts
export type Platform = "meet" | "zoom" | "teams" | null;
export type CallState = "in-call" | "lobby" | "none";
```

`src/content/call-detection/meet.ts`:
```ts
import type { CallState } from "./types";

export function detectMeet(): CallState {
  const code = document.querySelector("[data-meeting-code]");
  const video = document.querySelector("video");
  if (code && video) return "in-call";
  if (code) return "lobby";
  return "none";
}
```

- [ ] **Step 5: Run, expect pass.**

- [ ] **Step 6: Commit**

```bash
mkdir -p call-assistant/src/content/call-detection call-assistant/tests/content
git add call-assistant/tests/content/_dom.ts call-assistant/src/content/call-detection/types.ts call-assistant/src/content/call-detection/meet.ts call-assistant/tests/content/detection-meet.test.ts
git commit -m "feat(content): meet call detection + dom test helper"
```

---

## Task 8: Call detection — Zoom, Teams, aggregator

**Files:**
- Create: `call-assistant/src/content/call-detection/zoom.ts`
- Create: `call-assistant/src/content/call-detection/teams.ts`
- Create: `call-assistant/src/content/call-detection/index.ts`
- Create: `call-assistant/tests/content/detection-zoom.test.ts`
- Create: `call-assistant/tests/content/detection-teams.test.ts`
- Create: `call-assistant/tests/content/detection-aggregator.test.ts`

- [ ] **Step 1: Write the failing tests**:

`detection-zoom.test.ts`:
```ts
import { test, expect, beforeEach } from "vitest";
import { detectZoom } from "~/content/call-detection/zoom";
import { setBody, el } from "./_dom";

beforeEach(() => setBody());

test("detects in-call on zoom.us when voip footer button is present", () => {
  Object.defineProperty(window, "location", { value: { host: "us02web.zoom.us", pathname: "/wc/1234/join" }, writable: true });
  setBody(el("button", { id: "voip-footer-btn" }));
  expect(detectZoom()).toBe("in-call");
});

test("returns 'none' on non-zoom host", () => {
  Object.defineProperty(window, "location", { value: { host: "example.com", pathname: "/" }, writable: true });
  setBody(el("button", { id: "voip-footer-btn" }));
  expect(detectZoom()).toBe("none");
});
```

`detection-teams.test.ts`:
```ts
import { test, expect, beforeEach } from "vitest";
import { detectTeams } from "~/content/call-detection/teams";
import { setBody, div } from "./_dom";

beforeEach(() => setBody());

test("detects in-call when calling-screen tid is present", () => {
  Object.defineProperty(window, "location", { value: { host: "teams.microsoft.com", pathname: "/" }, writable: true });
  setBody(div({ "data-tid": "calling-screen" }));
  expect(detectTeams()).toBe("in-call");
});
```

`detection-aggregator.test.ts`:
```ts
import { test, expect, beforeEach } from "vitest";
import { detectPlatformAndState } from "~/content/call-detection";
import { setBody, div, el } from "./_dom";

beforeEach(() => setBody());

test("returns matching platform when a detector reports in-call", () => {
  setBody(div({ "data-meeting-code": "abc" }), el("video"));
  const r = detectPlatformAndState();
  expect(r.platform).toBe("meet");
  expect(r.state).toBe("in-call");
});

test("returns null platform when nothing matches", () => {
  setBody();
  const r = detectPlatformAndState();
  expect(r.platform).toBeNull();
  expect(r.state).toBe("none");
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement**:

`src/content/call-detection/zoom.ts`:
```ts
import type { CallState } from "./types";

export function detectZoom(): CallState {
  if (!/zoom\.us$/.test(location.host)) return "none";
  if (document.querySelector("#voip-footer-btn")) return "in-call";
  if (/\/wc\//.test(location.pathname)) return "lobby";
  return "none";
}
```

`src/content/call-detection/teams.ts`:
```ts
import type { CallState } from "./types";

export function detectTeams(): CallState {
  if (location.host !== "teams.microsoft.com") return "none";
  if (document.querySelector('[data-tid="calling-screen"]')) return "in-call";
  return "none";
}
```

`src/content/call-detection/index.ts`:
```ts
import { detectMeet } from "./meet";
import { detectZoom } from "./zoom";
import { detectTeams } from "./teams";
import type { Platform, CallState } from "./types";

export function detectPlatformAndState(): { platform: Platform; state: CallState } {
  const m = detectMeet();
  if (m !== "none") return { platform: "meet", state: m };
  const z = detectZoom();
  if (z !== "none") return { platform: "zoom", state: z };
  const t = detectTeams();
  if (t !== "none") return { platform: "teams", state: t };
  return { platform: null, state: "none" };
}

export function observeCallState(cb: (r: { platform: Platform; state: CallState }) => void): () => void {
  let last = detectPlatformAndState();
  cb(last);
  const observer = new MutationObserver(() => {
    const cur = detectPlatformAndState();
    if (cur.platform !== last.platform || cur.state !== last.state) {
      last = cur;
      cb(cur);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-meeting-code", "data-tid"] });
  return () => observer.disconnect();
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/content/call-detection/zoom.ts call-assistant/src/content/call-detection/teams.ts call-assistant/src/content/call-detection/index.ts call-assistant/tests/content/detection-zoom.test.ts call-assistant/tests/content/detection-teams.test.ts call-assistant/tests/content/detection-aggregator.test.ts
git commit -m "feat(content): zoom + teams detectors + aggregator"
```

---

## Task 9: Content script entry, hotkey, messaging contract

**Files:**
- Create: `call-assistant/src/content/messaging.ts`
- Create: `call-assistant/src/content/hotkey.ts`
- Create: `call-assistant/src/content/index.ts`
- Modify: `call-assistant/manifest.json`
- Create: `call-assistant/tests/content/hotkey.test.ts`

- [ ] **Step 1: Write the failing hotkey test**:

```ts
import { test, expect, vi } from "vitest";
import { installHotkey } from "~/content/hotkey";

test("fires callback on Cmd+Shift+A", () => {
  const cb = vi.fn();
  installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A", metaKey: true, shiftKey: true }));
  expect(cb).toHaveBeenCalledOnce();
});

test("fires callback on Ctrl+Shift+A", () => {
  const cb = vi.fn();
  installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A", ctrlKey: true, shiftKey: true }));
  expect(cb).toHaveBeenCalledOnce();
});

test("ignores plain A", () => {
  const cb = vi.fn();
  installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A" }));
  expect(cb).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** the three files:

`src/content/messaging.ts`:
```ts
import type { Platform } from "./call-detection/types";
import type { AnswerEvent } from "~/background/answerPipeline";

export type FromContent =
  | { type: "call-started"; platform: Platform }
  | { type: "call-ended" }
  | { type: "hotkey-pressed" };

export type FromBackground =
  | { type: "transcript"; speaker: "other" | "me"; text: string; isFinal: boolean }
  | { type: "answer-event"; event: AnswerEvent }
  | { type: "status"; state: "idle" | "ready" | "live" | "answering" | "searching" | "error"; message?: string };

export function sendToBackground(msg: FromContent): Promise<FromBackground | undefined> {
  return chrome.runtime.sendMessage(msg);
}

export function onMessageFromBackground(cb: (msg: FromBackground) => void): void {
  chrome.runtime.onMessage.addListener((m) => { cb(m); return false; });
}
```

`src/content/hotkey.ts`:
```ts
export function installHotkey(cb: () => void): () => void {
  const handler = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "A" || e.key === "a")) {
      e.preventDefault();
      cb();
    }
  };
  document.addEventListener("keydown", handler);
  return () => document.removeEventListener("keydown", handler);
}
```

`src/content/index.ts`:
```ts
import { observeCallState } from "./call-detection";
import { installHotkey } from "./hotkey";
import { sendToBackground } from "./messaging";

console.log("[call-assistant] content script mounted on", location.host);

let activePlatform: string | null = null;

observeCallState(({ platform, state }) => {
  if (state === "in-call" && platform && platform !== activePlatform) {
    activePlatform = platform;
    sendToBackground({ type: "call-started", platform });
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    sendToBackground({ type: "call-ended" });
  }
});

installHotkey(() => sendToBackground({ type: "hotkey-pressed" }));
```

- [ ] **Step 4: Update `manifest.json`** — add `content_scripts`:

```json
"content_scripts": [
  {
    "matches": [
      "https://meet.google.com/*",
      "https://*.zoom.us/wc/*",
      "https://teams.microsoft.com/*"
    ],
    "js": ["src/content/index.ts"],
    "run_at": "document_idle"
  }
]
```

- [ ] **Step 5: Run, expect pass.**

- [ ] **Step 6: Commit**

```bash
git add call-assistant/src/content/messaging.ts call-assistant/src/content/hotkey.ts call-assistant/src/content/index.ts call-assistant/manifest.json call-assistant/tests/content/hotkey.test.ts
git commit -m "feat(content): entry, hotkey, typed messaging contract"
```

---

## Task 10: AudioWorklet PCM encoder

**Files:**
- Create: `call-assistant/src/lib/audio/pcm.ts`
- Create: `call-assistant/src/offscreen/pcm-worklet.ts`
- Create: `call-assistant/tests/offscreen/pcm.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect } from "vitest";
import { floatToLinear16, interleaveStereo, downsample48to16 } from "~/lib/audio/pcm";

test("floatToLinear16 clips and scales", () => {
  const i = new Float32Array([0, 0.5, 1, -1, 1.2, -1.2]);
  const out = floatToLinear16(i);
  expect(out[0]).toBe(0);
  expect(out[1]).toBe(16383);
  expect(out[2]).toBe(32767);
  expect(out[3]).toBe(-32768);
  expect(out[4]).toBe(32767);
  expect(out[5]).toBe(-32768);
});

test("interleaveStereo produces LRLRLR ordering", () => {
  const l = new Int16Array([1, 3, 5]);
  const r = new Int16Array([2, 4, 6]);
  expect(Array.from(interleaveStereo(l, r))).toEqual([1, 2, 3, 4, 5, 6]);
});

test("downsample48to16 picks every 3rd sample", () => {
  const i = new Float32Array([1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0]);
  const out = downsample48to16(i);
  expect(Array.from(out)).toEqual([1, 2, 3, 4]);
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/lib/audio/pcm.ts`:

```ts
export function floatToLinear16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    let v = input[i]!;
    if (v > 1) v = 1;
    if (v < -1) v = -1;
    out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
  return out;
}

export function interleaveStereo(left: Int16Array, right: Int16Array): Int16Array {
  const n = Math.min(left.length, right.length);
  const out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[2 * i] = left[i]!;
    out[2 * i + 1] = right[i]!;
  }
  return out;
}

export function downsample48to16(input: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(input.length / 3));
  for (let i = 0, j = 0; j < out.length; i += 3, j++) out[j] = input[i]!;
  return out;
}
```

And `src/offscreen/pcm-worklet.ts`:

```ts
// AudioWorklet — runs in a dedicated audio thread; no module imports allowed.
// Two mono 48kHz Float32 inputs -> interleaved 16kHz Int16 PCM posted via port.

class PcmEncoder extends AudioWorkletProcessor {
  process(inputs: Float32Array[][]): boolean {
    const tab = inputs[0]?.[0];
    const mic = inputs[1]?.[0];
    if (!tab || !mic) return true;
    const downTab = this._down(tab);
    const downMic = this._down(mic);
    const n = Math.min(downTab.length, downMic.length);
    const out = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      out[2 * i] = this._f2i(downTab[i]!);
      out[2 * i + 1] = this._f2i(downMic[i]!);
    }
    this.port.postMessage(out.buffer, [out.buffer]);
    return true;
  }
  _down(x: Float32Array): Float32Array {
    const out = new Float32Array(Math.floor(x.length / 3));
    for (let i = 0, j = 0; j < out.length; i += 3, j++) out[j] = x[i]!;
    return out;
  }
  _f2i(v: number): number {
    if (v > 1) v = 1;
    if (v < -1) v = -1;
    return v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
}

registerProcessor("pcm-encoder", PcmEncoder);
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
mkdir -p call-assistant/src/offscreen call-assistant/src/lib/audio call-assistant/tests/offscreen
git add call-assistant/src/offscreen/pcm-worklet.ts call-assistant/src/lib/audio/pcm.ts call-assistant/tests/offscreen/pcm.test.ts
git commit -m "feat(audio): pcm helpers + audio worklet for 48k->16k stereo encode"
```

---

## Task 11: Deepgram WebSocket client

**Files:**
- Create: `call-assistant/src/background/deepgramClient.ts`
- Create: `call-assistant/tests/background/deepgramClient.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { openDeepgram, type Transcript } from "~/background/deepgramClient";

class MockWS {
  static last: MockWS;
  url: string;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  sent: any[] = [];
  readyState = 0;
  constructor(url: string) { this.url = url; MockWS.last = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0); }
  send(x: any) { this.sent.push(x); }
  close() { this.readyState = 3; this.onclose?.(); }
}

beforeEach(() => {
  (globalThis as any).WebSocket = MockWS;
  (globalThis as any).chrome = { storage: { local: { get: async () => ({ apiKeys: { deepgram: "dg-test" } }) } } };
});

test("opens a WS with multichannel url and api key", async () => {
  const client = await openDeepgram({ onTranscript: () => {} });
  expect(MockWS.last.url).toMatch(/multichannel=true/);
  expect(MockWS.last.url).toMatch(/token=dg-test/);
  client.close();
});

test("emits transcripts for channel 0 and 1 as 'other'/'me'", async () => {
  const transcripts: Transcript[] = [];
  const client = await openDeepgram({ onTranscript: (t) => transcripts.push(t) });
  await new Promise((r) => setTimeout(r, 5));
  MockWS.last.onmessage!({ data: JSON.stringify({ channel_index: [0, 2], is_final: true, channel: { alternatives: [{ transcript: "hello" }] } }) });
  MockWS.last.onmessage!({ data: JSON.stringify({ channel_index: [1, 2], is_final: true, channel: { alternatives: [{ transcript: "hi" }] } }) });
  expect(transcripts.map((t) => ({ s: t.speaker, t: t.text }))).toEqual([{ s: "other", t: "hello" }, { s: "me", t: "hi" }]);
  client.close();
});

test("sendPcm forwards binary to WS", async () => {
  const client = await openDeepgram({ onTranscript: () => {} });
  await new Promise((r) => setTimeout(r, 5));
  const buf = new ArrayBuffer(32);
  client.sendPcm(buf);
  expect(MockWS.last.sent.at(-1)).toBe(buf);
  client.close();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/background/deepgramClient.ts`:

```ts
import { getApiKeys } from "~/lib/keys/keys";

export interface Transcript { speaker: "other" | "me"; text: string; isFinal: boolean }
export interface DeepgramClient { sendPcm(buf: ArrayBuffer): void; close(): void }

const BASE = "wss://api.deepgram.com/v1/listen";
const QUERY = "encoding=linear16&sample_rate=16000&channels=2&multichannel=true&model=nova-3&interim_results=true&endpointing=300";

export async function openDeepgram({ onTranscript, onClose, onError }: {
  onTranscript: (t: Transcript) => void;
  onClose?: () => void;
  onError?: (e: unknown) => void;
}): Promise<DeepgramClient> {
  const keys = await getApiKeys();
  if (!keys.deepgram) throw new Error("No Deepgram API key configured");
  const url = `${BASE}?${QUERY}&token=${encodeURIComponent(keys.deepgram)}`;
  const ws = new WebSocket(url);

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data);
      const channelIdx: number | undefined = data.channel_index?.[0];
      const text: string | undefined = data.channel?.alternatives?.[0]?.transcript;
      if (typeof text !== "string" || !text || channelIdx === undefined) return;
      onTranscript({ speaker: channelIdx === 0 ? "other" : "me", text, isFinal: Boolean(data.is_final) });
    } catch {}
  };
  ws.onclose = () => onClose?.();
  ws.onerror = (e) => onError?.(e);

  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    setTimeout(() => reject(new Error("Deepgram connection timeout")), 5000);
  });

  return {
    sendPcm(buf: ArrayBuffer) { if ((ws as any).readyState === 1) ws.send(buf); },
    close() { ws.close(); },
  };
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/deepgramClient.ts call-assistant/tests/background/deepgramClient.test.ts
git commit -m "feat(background): deepgram multichannel WS client"
```

---

## Task 12: Offscreen document (audio capture glue)

**Files:**
- Create: `call-assistant/src/offscreen/index.html`
- Create: `call-assistant/src/offscreen/index.ts`
- Modify: `call-assistant/manifest.json`

This is browser-runtime-only code; no unit tests (manual smoke at Task 19 verifies it).

- [ ] **Step 1: Create `src/offscreen/index.html`**:

```html
<!doctype html>
<html><head><title>offscreen</title></head><body><script type="module" src="./index.ts"></script></body></html>
```

- [ ] **Step 2: Create `src/offscreen/index.ts`**:

```ts
let ctx: AudioContext | null = null;
let tabStream: MediaStream | null = null;
let micStream: MediaStream | null = null;
let sinkAudio: HTMLAudioElement | null = null;

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    if (msg?.type !== "offscreen-cmd") return;
    try {
      if (msg.cmd === "start") { await start(msg.streamId); reply({ ok: true }); }
      else if (msg.cmd === "stop") { stop(); reply({ ok: true }); }
    } catch (e) { reply({ ok: false, error: (e as Error).message }); }
  })();
  return true;
});

async function start(streamId: string) {
  tabStream = await (navigator.mediaDevices as any).getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
  });
  micStream = await navigator.mediaDevices.getUserMedia({ audio: true });

  // Re-route tab audio to speakers so the user still hears the call.
  sinkAudio = new Audio();
  sinkAudio.srcObject = tabStream;
  void sinkAudio.play();

  ctx = new AudioContext({ sampleRate: 48000 });
  await ctx.audioWorklet.addModule(chrome.runtime.getURL("src/offscreen/pcm-worklet.ts"));

  const tabSrc = ctx.createMediaStreamSource(tabStream);
  const micSrc = ctx.createMediaStreamSource(micStream);
  const node = new AudioWorkletNode(ctx, "pcm-encoder", { numberOfInputs: 2 });
  tabSrc.connect(node, 0, 0);
  micSrc.connect(node, 0, 1);

  node.port.onmessage = (ev) => {
    chrome.runtime.sendMessage({ type: "offscreen-pcm", buffer: ev.data });
  };
}

function stop() {
  tabStream?.getTracks().forEach((t) => t.stop());
  micStream?.getTracks().forEach((t) => t.stop());
  if (sinkAudio) { sinkAudio.pause(); sinkAudio.srcObject = null; sinkAudio = null; }
  ctx?.close();
  tabStream = micStream = ctx = null;
}
```

- [ ] **Step 3: Update `manifest.json`** — add `web_accessible_resources` so the worklet file can be loaded via `chrome.runtime.getURL`:

```json
"web_accessible_resources": [
  {
    "resources": ["src/offscreen/pcm-worklet.ts"],
    "matches": ["<all_urls>"]
  }
]
```

- [ ] **Step 4: Verify build.** `cd call-assistant && pnpm build`. Expected: `dist/src/offscreen/index.html` exists.

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/offscreen/index.html call-assistant/src/offscreen/index.ts call-assistant/manifest.json
git commit -m "feat(offscreen): tab+mic capture and worklet wiring"
```

---

## Task 13: Orchestrator (state machine)

**Files:**
- Create: `call-assistant/src/background/orchestrator.ts`
- Create: `call-assistant/tests/background/orchestrator.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, vi, beforeEach } from "vitest";
import { Orchestrator } from "~/background/orchestrator";
import * as dg from "~/background/deepgramClient";
import * as cls from "~/background/classifier";
import * as ao from "~/background/answerOrchestrator";
import type { AnswerEvent } from "~/background/answerPipeline";

async function* gen(...events: AnswerEvent[]) { for (const e of events) yield e; }

beforeEach(() => { vi.resetAllMocks(); });

test("startCall opens deepgram", async () => {
  const dgSpy = vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const orch = new Orchestrator();
  await orch.startCall("meet");
  expect(dgSpy).toHaveBeenCalled();
});

test("final other-speaker transcript >=5 words triggers classifier", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const clsSpy = vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(false);
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "one two three four five six", isFinal: true });
  await orch.flush();
  expect(clsSpy).toHaveBeenCalled();
});

test("classifier-positive triggers answer pipeline", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(true);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  const events: AnswerEvent[] = [];
  orch.on("answer", (e) => events.push(e));
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "tell me about your migration experience please", isFinal: true });
  await orch.flush();
  expect(answerSpy).toHaveBeenCalled();
  expect(events.some((e) => e.type === "complete")).toBe(true);
});

test("rate limit: two questions within 8s fire answer only once", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(true);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "tell me about your migration experience please", isFinal: true });
  await orch.flush();
  orch.handleTranscript({ speaker: "other", text: "and another detailed follow-up question right now", isFinal: true });
  await orch.flush();
  expect(answerSpy).toHaveBeenCalledTimes(1);
});

test("hotkey bypasses classifier and rate limit", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "irrelevant short", isFinal: true });
  orch.handleHotkey();
  await orch.flush();
  expect(answerSpy).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/background/orchestrator.ts`:

```ts
import { openDeepgram, type Transcript, type DeepgramClient } from "./deepgramClient";
import { isQuestionForUser } from "./classifier";
import { answerForActiveProfile } from "./answerOrchestrator";
import type { AnswerEvent } from "./answerPipeline";

type Listener<T> = (payload: T) => void;

export class Orchestrator {
  private dg: DeepgramClient | null = null;
  private lastAutoAnswerAt = 0;
  private readonly transcriptLog: Array<{ speaker: "other" | "me"; text: string }> = [];
  private readonly answerListeners: Listener<AnswerEvent>[] = [];
  private readonly transcriptListeners: Listener<Transcript>[] = [];
  private readonly pending: Promise<unknown>[] = [];
  private readonly RATE_LIMIT_MS = 8_000;

  async startCall(_platform: string): Promise<void> {
    this.transcriptLog.length = 0;
    this.lastAutoAnswerAt = 0;
    this.dg = await openDeepgram({ onTranscript: (t) => this.handleTranscript(t) });
  }

  endCall(): void {
    this.dg?.close();
    this.dg = null;
  }

  handleTranscript(t: Transcript): void {
    this.transcriptListeners.forEach((l) => l(t));
    if (t.isFinal) this.transcriptLog.push({ speaker: t.speaker, text: t.text });
    if (!t.isFinal || t.speaker !== "other") return;

    const words = t.text.trim().split(/\s+/).filter(Boolean);
    if (words.length < 5) return;
    if (Date.now() - this.lastAutoAnswerAt < this.RATE_LIMIT_MS) return;

    const job = (async () => {
      const yes = await isQuestionForUser(t.text);
      if (!yes) return;
      if (Date.now() - this.lastAutoAnswerAt < this.RATE_LIMIT_MS) return;
      this.lastAutoAnswerAt = Date.now();
      await this.runAnswer(t.text);
    })();
    this.pending.push(job);
  }

  handleHotkey(): void {
    const lastOther = [...this.transcriptLog].reverse().find((l) => l.speaker === "other");
    const question = lastOther?.text ?? "(no recent audio)";
    this.lastAutoAnswerAt = Date.now();
    this.pending.push(this.runAnswer(question));
  }

  on(event: "answer", cb: Listener<AnswerEvent>): void;
  on(event: "transcript", cb: Listener<Transcript>): void;
  on(event: "answer" | "transcript", cb: any): void {
    if (event === "answer") this.answerListeners.push(cb);
    else this.transcriptListeners.push(cb);
  }

  async flush(): Promise<void> {
    const copy = [...this.pending];
    this.pending.length = 0;
    await Promise.allSettled(copy);
  }

  private async runAnswer(question: string): Promise<void> {
    const recent = this.transcriptLog.slice(-20).map((l) => `[${l.speaker}] ${l.text}`).join("\n");
    try {
      for await (const ev of answerForActiveProfile({ recentTranscript: recent, question })) {
        this.answerListeners.forEach((l) => l(ev));
      }
    } catch (e) {
      this.answerListeners.forEach((l) => l({ type: "error", message: (e as Error).message }));
    }
  }

  pushPcm(buf: ArrayBuffer): void { this.dg?.sendPcm(buf); }
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/orchestrator.ts call-assistant/tests/background/orchestrator.test.ts
git commit -m "feat(background): orchestrator state machine + rate limiting + flush()"
```

---

## Task 14: Overlay mount (Shadow DOM)

**Files:**
- Create: `call-assistant/src/content/overlay/mount.ts`
- Create: `call-assistant/src/content/overlay/styles.css`
- Create: `call-assistant/tests/content/overlay-mount.test.ts`

- [ ] **Step 1: Write the failing test**:

```ts
import { test, expect, beforeEach } from "vitest";
import { mountOverlay, unmountOverlay } from "~/content/overlay/mount";

beforeEach(() => {
  while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
});

test("mountOverlay creates a shadow-root host and root element", () => {
  const host = mountOverlay();
  expect(host.shadowRoot).toBeTruthy();
  expect(document.body.contains(host)).toBe(true);
  expect(host.shadowRoot!.getElementById("root")).toBeTruthy();
});

test("unmountOverlay removes the host", () => {
  mountOverlay();
  unmountOverlay();
  expect(document.querySelector("call-assistant-overlay")).toBeNull();
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** at `src/content/overlay/mount.ts`:

```ts
import styles from "./styles.css?raw";

const TAG = "call-assistant-overlay";

export function mountOverlay(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(TAG);
  if (existing) return existing;
  const host = document.createElement(TAG);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  shadow.appendChild(style);
  const root = document.createElement("div");
  root.id = "root";
  shadow.appendChild(root);
  document.body.appendChild(host);
  return host;
}

export function unmountOverlay(): void {
  document.querySelector(TAG)?.remove();
}

export function getOverlayRoot(): HTMLElement | null {
  const host = document.querySelector<HTMLElement>(TAG);
  return (host?.shadowRoot?.getElementById("root") as HTMLElement) ?? null;
}
```

And `src/content/overlay/styles.css`:

```css
:host { all: initial; }
#root {
  position: fixed; bottom: 16px; right: 16px;
  width: 380px; max-height: 520px;
  background: #0f1220; color: #e8e8f0;
  border: 1px solid #2a3050; border-radius: 12px;
  box-shadow: 0 20px 40px rgba(0,0,0,0.5);
  font-family: system-ui, sans-serif; font-size: 13px;
  z-index: 2147483647; overflow: hidden;
}
.title { padding: 10px 14px; border-bottom: 1px solid #2a3050; display: flex; justify-content: space-between; cursor: move; background: #141830; }
.dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; }
.dot.green { background: #4ade80; box-shadow: 0 0 6px #4ade80; }
.dot.amber { background: #ff9800; }
.dot.red { background: #ef4444; }
.dot.muted { background: #666; }
.card { padding: 12px 14px; background: #13182b; border-left: 3px solid #ff9800; margin: 10px; border-radius: 6px; white-space: pre-wrap; }
.transcript { padding: 8px 14px; font-size: 11px; color: #b8c0d8; border-bottom: 1px solid #2a3050; }
.muted { color: #888; }
button { background: #2a3050; color: #e8e8f0; border: 0; border-radius: 4px; padding: 4px 10px; font-size: 11px; cursor: pointer; margin-right: 6px; }
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
mkdir -p call-assistant/src/content/overlay
git add call-assistant/src/content/overlay/mount.ts call-assistant/src/content/overlay/styles.css call-assistant/tests/content/overlay-mount.test.ts
git commit -m "feat(overlay): shadow-dom mount with isolated styles"
```

---

## Task 15: Overlay Preact components

**Files:**
- Create: `call-assistant/src/content/overlay/StatusDot.tsx`
- Create: `call-assistant/src/content/overlay/AnswerCard.tsx`
- Create: `call-assistant/src/content/overlay/History.tsx`
- Create: `call-assistant/src/content/overlay/Overlay.tsx`
- Create: `call-assistant/tests/content/overlay.test.tsx`

- [ ] **Step 1: Write the failing tests** (behavior only):

```tsx
import { render, screen, fireEvent } from "@testing-library/preact";
import { test, expect, vi } from "vitest";
import { Overlay } from "~/content/overlay/Overlay";

test("renders default 'Call Assistant' title in idle", () => {
  render(<Overlay />);
  expect(screen.getByText(/call assistant/i)).toBeTruthy();
});

test("shows 'searching…' label when status is searching", () => {
  render(<Overlay status="searching" />);
  expect(screen.getByText(/searching/i)).toBeTruthy();
});

test("renders answer text and updates on rerender", () => {
  const { rerender } = render(<Overlay answer="Hello" />);
  rerender(<Overlay answer="Hello world" />);
  expect(screen.getByText(/hello world/i)).toBeTruthy();
});

test("copy button writes the answer to clipboard", () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(<Overlay answer="the answer" />);
  fireEvent.click(screen.getByRole("button", { name: /copy/i }));
  expect(writeText).toHaveBeenCalledWith("the answer");
});
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** the four files:

`StatusDot.tsx`:
```tsx
export function StatusDot({ state }: { state: "idle" | "live" | "answering" | "searching" | "error" }) {
  const color = state === "live" ? "green" : state === "error" ? "red" : state === "idle" ? "muted" : "amber";
  return <span class={`dot ${color}`}></span>;
}
```

`AnswerCard.tsx`:
```tsx
export function AnswerCard({ text, onCopy, onDismiss }: { text: string; onCopy: () => void; onDismiss: () => void }) {
  return (
    <div class="card">
      <div>{text || "..."}</div>
      <div style="margin-top:10px;">
        <button onClick={onCopy}>Copy</button>
        <button onClick={onDismiss}>Dismiss</button>
      </div>
    </div>
  );
}
```

`History.tsx`:
```tsx
export function History({ items }: { items: Array<{ q: string; a: string }> }) {
  if (items.length === 0) return null;
  return (
    <div style="padding:8px 14px;border-top:1px solid #2a3050;">
      <div class="muted" style="text-transform:uppercase;font-size:10px;margin-bottom:6px;">Earlier in this call</div>
      {items.slice().reverse().slice(0, 10).map((p, i) => (
        <div key={i} style="font-size:11px;color:#9098b8;padding:4px 0;">↳ {p.q.slice(0, 80)}</div>
      ))}
    </div>
  );
}
```

`Overlay.tsx`:
```tsx
import { StatusDot } from "./StatusDot";
import { AnswerCard } from "./AnswerCard";
import { History } from "./History";

interface Props {
  status?: "idle" | "live" | "answering" | "searching" | "error";
  transcript?: string;
  answer?: string;
  history?: Array<{ q: string; a: string }>;
  onDismiss?: () => void;
}

export function Overlay({ status = "idle", transcript = "", answer = "", history = [], onDismiss = () => {} }: Props) {
  const copy = () => navigator.clipboard.writeText(answer);
  return (
    <div>
      <div class="title">
        <span>
          <StatusDot state={status} /> Call Assistant
          {status === "searching" && <span class="muted"> · searching…</span>}
        </span>
      </div>
      {transcript && <div class="transcript">{transcript}</div>}
      {answer && <AnswerCard text={answer} onCopy={copy} onDismiss={onDismiss} />}
      <History items={history} />
    </div>
  );
}
```

- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/content/overlay/Overlay.tsx call-assistant/src/content/overlay/StatusDot.tsx call-assistant/src/content/overlay/AnswerCard.tsx call-assistant/src/content/overlay/History.tsx call-assistant/tests/content/overlay.test.tsx
git commit -m "feat(overlay): preact components for status, answer card, history"
```

---

## Task 16: Overlay controller (state container + render-on-update)

**Files:**
- Create: `call-assistant/src/content/overlay/controller.tsx`
- Modify: `call-assistant/src/content/index.ts`

- [ ] **Step 1: Create `src/content/overlay/controller.tsx`**:

```tsx
import { render } from "preact";
import { Overlay } from "./Overlay";
import { mountOverlay, getOverlayRoot } from "./mount";

interface State {
  status: "idle" | "live" | "answering" | "searching" | "error";
  transcript: string;
  answer: string;
  history: Array<{ q: string; a: string }>;
}

let state: State = { status: "idle", transcript: "", answer: "", history: [] };

function draw() {
  mountOverlay();
  const root = getOverlayRoot();
  if (!root) return;
  render(<Overlay {...state} onDismiss={() => update({ answer: "" })} />, root);
}

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  draw();
}

export function appendAnswerDelta(delta: string) {
  update({ answer: state.answer + delta, status: "answering" });
}

export function setStatus(s: State["status"]) { update({ status: s }); }
export function setTranscript(t: string) { update({ transcript: t }); }

export function archiveAnswer(question: string) {
  state = { ...state, history: [...state.history, { q: question, a: state.answer }], answer: "", status: "live" };
  draw();
}
```

- [ ] **Step 2: Extend `src/content/index.ts`**:

```ts
import { observeCallState } from "./call-detection";
import { installHotkey } from "./hotkey";
import { sendToBackground, onMessageFromBackground } from "./messaging";
import { setStatus, appendAnswerDelta, setTranscript, archiveAnswer, update } from "./overlay/controller";

console.log("[call-assistant] content script mounted on", location.host);

let activePlatform: string | null = null;
let pendingQuestion = "";

observeCallState(({ platform, state }) => {
  if (state === "in-call" && platform && platform !== activePlatform) {
    activePlatform = platform;
    setStatus("live");
    sendToBackground({ type: "call-started", platform });
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    setStatus("idle");
    sendToBackground({ type: "call-ended" });
  }
});

installHotkey(() => sendToBackground({ type: "hotkey-pressed" }));

onMessageFromBackground((msg) => {
  if (msg.type === "transcript") {
    setTranscript(msg.text);
    if (msg.isFinal && msg.speaker === "other") pendingQuestion = msg.text;
  } else if (msg.type === "status") {
    setStatus(msg.state);
  } else if (msg.type === "answer-event") {
    const e = msg.event;
    if (e.type === "answer_delta") appendAnswerDelta(e.text);
    else if (e.type === "web_search_started") setStatus("searching");
    else if (e.type === "web_search_ended") setStatus("answering");
    else if (e.type === "complete") { archiveAnswer(pendingQuestion || "(no question)"); pendingQuestion = ""; }
    else if (e.type === "timeout" || e.type === "error") { update({ status: "error", answer: "" }); }
  }
});
```

- [ ] **Step 3: Verify build**: `pnpm build`. No errors.

- [ ] **Step 4: Commit**

```bash
git add call-assistant/src/content/overlay/controller.tsx call-assistant/src/content/index.ts
git commit -m "feat(content): overlay controller wires SW events to preact state"
```

---

## Task 17: Service-worker messaging bridge → orchestrator

**Files:**
- Create: `call-assistant/src/background/messaging.ts`
- Modify: `call-assistant/src/background/index.ts`
- Modify: `call-assistant/manifest.json` (add `tabs` permission)

- [ ] **Step 1: Implement `src/background/messaging.ts`**:

```ts
import { Orchestrator } from "./orchestrator";

let current: Orchestrator | null = null;

export function installMessagingBridge() {
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    handle(msg, sender, reply).catch(console.error);
    return true;
  });
}

async function handle(msg: any, sender: chrome.runtime.MessageSender, reply: (r: any) => void) {
  const tabId = sender.tab?.id;
  if (msg?.type === "call-started") {
    current = new Orchestrator();
    current.on("answer", (e) => broadcast(tabId, { type: "answer-event", event: e }));
    current.on("transcript", (t) => broadcast(tabId, { type: "transcript", speaker: t.speaker, text: t.text, isFinal: t.isFinal }));
    await current.startCall(msg.platform ?? "");
    reply({ ok: true });
    return;
  }
  if (msg?.type === "call-ended") {
    current?.endCall();
    current = null;
    reply({ ok: true });
    return;
  }
  if (msg?.type === "hotkey-pressed") {
    current?.handleHotkey();
    reply({ ok: true });
    return;
  }
  if (msg?.type === "offscreen-pcm" && current) {
    current.pushPcm(msg.buffer);
    reply({ ok: true });
    return;
  }
}

function broadcast(tabId: number | undefined, msg: any) {
  if (tabId !== undefined) chrome.tabs.sendMessage(tabId, msg).catch(() => {});
}
```

- [ ] **Step 2: Update `src/background/index.ts`**:

```ts
import { installMessagingBridge } from "./messaging";

console.log("[call-assistant] service worker booted");
chrome.runtime.onInstalled.addListener(() => console.log("[call-assistant] installed"));
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
installMessagingBridge();
```

- [ ] **Step 3: Update `manifest.json`** permissions:

```json
"permissions": ["storage", "tabCapture", "offscreen", "scripting", "activeTab", "tabs"]
```

- [ ] **Step 4: Verify build**: `pnpm build`.

- [ ] **Step 5: Commit**

```bash
git add call-assistant/src/background/index.ts call-assistant/src/background/messaging.ts call-assistant/manifest.json
git commit -m "feat(background): messaging bridge wires content events to orchestrator"
```

---

## Task 18: Settings tab — web_search toggle

**Files:**
- Create: `call-assistant/src/options/SettingsPane.tsx`
- Modify: `call-assistant/src/options/App.tsx`
- Create: `call-assistant/tests/options/SettingsPane.test.tsx`

- [ ] **Step 1: Write the failing test**:

```tsx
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
```

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Implement** `src/options/SettingsPane.tsx`:

```tsx
import { useEffect, useState } from "preact/hooks";
import { getItem, setItem } from "~/lib/storage/chromeStorage";

export function SettingsPane() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    getItem<any>("settings").then((s) => setEnabled(s?.enableWebSearch !== false));
  }, []);
  async function onToggle(next: boolean) {
    setEnabled(next);
    const cur = (await getItem<any>("settings")) ?? {};
    await setItem("settings", { ...cur, enableWebSearch: next });
  }
  return (
    <div class="pane">
      <h2>Settings</h2>
      <label>
        <input type="checkbox" checked={enabled} onInput={(e) => onToggle((e.target as HTMLInputElement).checked)} />
        {" "}Enable web search fallback
      </label>
      <p class="muted">When the folder doesn't cover the question, Claude will search the web (max 2 searches, 8-second cap).</p>
    </div>
  );
}
```

- [ ] **Step 4: Wire into `App.tsx`**:

1. Add import:
   ```tsx
   import { SettingsPane } from "./SettingsPane";
   ```
2. Extend Tab type:
   ```tsx
   type Tab = "keys" | "profiles" | "settings";
   ```
3. Add button to `<nav>`:
   ```tsx
   <button class={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}>Settings</button>
   ```
4. Add switch branch in `<main>`:
   ```tsx
   {tab === "settings" && <SettingsPane />}
   ```

- [ ] **Step 5: Run, expect pass.**

- [ ] **Step 6: Commit**

```bash
git add call-assistant/src/options/SettingsPane.tsx call-assistant/src/options/App.tsx call-assistant/tests/options/SettingsPane.test.tsx
git commit -m "feat(options): settings pane with web_search toggle"
```

---

## Task 19: Manual smoke checklist + README

**Files:**
- Create: `call-assistant/docs/manual-smoke-plan-2.md`
- Modify: `call-assistant/README.md`

- [ ] **Step 1: Write `call-assistant/docs/manual-smoke-plan-2.md`**:

```markdown
# Plan 2 Manual Smoke Checklist

Run after `pnpm build`, loading `dist/` unpacked, with both API keys set in Options.

## Per platform — repeat for Meet, Zoom web, Teams web

- [ ] Joining a call switches overlay from idle to Live (green dot)
- [ ] Speaking aloud shows `[me] …` in the transcript strip
- [ ] Other party speaking shows `[other] …`
- [ ] A direct question (e.g., "Can you walk me through X?") fires an answer card within ~2 s
- [ ] Cmd/Ctrl+Shift+A always fires an answer (bypasses classifier)
- [ ] Answer quality: one-sentence lead, 2-5 bullets, SA tone, ≤300 words
- [ ] Question not in folder (e.g., "latest Kubernetes minor version?") triggers web_search; "searching…" label appears briefly
- [ ] Question that IS in folder is answered without web_search
- [ ] Copy copies the answer to clipboard
- [ ] Dismiss clears the card
- [ ] Leaving the call stops audio capture (mic indicator off) and hides overlay

## Failure modes

- [ ] Denying mic → red dot + "Grant mic access"
- [ ] Deepgram reconnect after network blip (<16 s)
- [ ] New question mid-answer cancels the previous stream

## Settings

- [ ] "Enable web search fallback" disabled → uncovered questions get "I don't have a grounded answer"
```

- [ ] **Step 2: Update `call-assistant/README.md`** — append a Plan 2 section (use the Edit tool; don't overwrite Plan 1 content):

```markdown

## What's in Plan 2

- Call detection on Meet, Zoom web, Teams web
- Stereo audio capture + Deepgram multichannel STT
- Haiku classifier + Sonnet answer pipeline with web_search fallback (max 2, 8 s cap)
- Floating Shadow-DOM overlay with streaming answer, hotkey, history
- Solution Architect profile as default

See `docs/manual-smoke-plan-2.md` for the live-call smoke checklist.
```

- [ ] **Step 3: Commit**

```bash
git add call-assistant/docs/manual-smoke-plan-2.md call-assistant/README.md
git commit -m "docs: plan 2 manual smoke checklist and readme"
```

---

## Task 20: Full verify + tag

- [ ] **Step 1: Run full test suite**

```bash
cd /Users/venkatgali/venkat-claude/.worktrees/plan-1-foundation/call-assistant
pnpm test --run
```

Expected: all tests pass. Count target: ≥80 (49 from Plan 1 + ≥31 new).

- [ ] **Step 2: Build**

```bash
pnpm build
```

Expected: `dist/` produced; warnings about chunk sizes are OK.

- [ ] **Step 3: Tag**

```bash
cd /Users/venkatgali/venkat-claude/.worktrees/plan-1-foundation
git tag -a plan-2-complete -m "Plan 2 complete: live call assistance with folder-first + web_search, SA persona"
git log --oneline plan-2-complete | head -30
```

---

## Spec coverage self-review

| Spec section | Covered? |
|---|---|
| §1 Goal (live call detect, classify, answer, web_search, render) | Yes (Tasks 7-9, 10-13, 2-6, 14-17) |
| §2 Deltas (SA profile, folder-first+web_search, no citations, 8s cap, searching event) | Yes (Tasks 1, 4-5, 15, 5) |
| §3 Architecture | Yes |
| §4 Audio | Yes (Tasks 10-12) |
| §5 Call detection | Yes (Tasks 7-9) |
| §6 Classifier | Yes (Task 3) |
| §7 Answer pipeline | Yes (Tasks 4-6) |
| §8 SA profile | Yes (Task 1) |
| §9 Overlay | Yes (Tasks 14-16) |
| §10 Data flow | Matches: only Deepgram + Anthropic outbound |
| §11 Scope | Matches: no citations, no post-call summary, no ambient coaching |
| §12 Risks | Addressed: rate limit (13), timeout (5), DOM fragility (7-8), offscreen lifecycle (12) |
| §13 Testing | Unit + mocked integration + manual checklist (19) |
| §14 Tech stack | Matches |
