# Plan 2 Addendum — Answer Grounding + Persona

**Date:** 2026-04-20 (late session, applies to tomorrow's Plan 2 work)
**Status:** Requirements — will be folded into the Plan 2 design doc when Plan 2 is written

This addendum extends `docs/superpowers/specs/2026-04-20-realtime-call-assistant-extension-design.md`. It changes two behaviors that were underspecified in the original design.

## 1. Answer-grounding policy: folder-first, web-search fallback

The answer pipeline (§5 of the original design) will gate on whether the retrieved folder snippets are sufficient to answer the question.

**Desired behavior:**

1. Retrieve top-k folder snippets for the incoming question (existing §6 logic — unchanged).
2. Include those snippets in the Claude prompt.
3. Claude is instructed to answer **only from the retrieved snippets and the user's profile context** if they support a confident answer.
4. If the snippets do not support a confident answer, Claude is instructed to invoke the **Anthropic `web_search` tool**, find relevant public information, and answer citing the source URL.
5. Every answer card surfaces its grounding: either a list of folder filenames used, or the web URL(s) cited — visible in the overlay without expanding.

**Implementation approach (to be refined in the Plan 2 design doc):**

- Use the Anthropic Messages API `tools` field to register the built-in `web_search_20250305` tool (or the then-current version) on the answer call.
- In the system prompt, instruct Claude with an explicit decision rule (paraphrased): *"Prefer the user's folder context. If the folder context doesn't contain the information needed to answer confidently, use the web_search tool. If you use web_search, cite the URL in your answer."*
- The overlay renders a small "Source: <filename>" or "Source: <url>" chip beneath each answer card.
- Log the grounding decision to the debug panel so the user can see when it fell back to the web.

**Cost note:** web_search adds per-search cost on top of the Claude request. We'll expose a toggle in Options to disable web-search fallback entirely for cost-sensitive users (default: enabled).

## 2. Persona: Senior Solution Architect, polished and terse

The profile prompt templates (§8) default to two personas: "interview" and "general". This addendum adds a third default and overrides the tone universally.

**New default profile type:** `solution_architect` (user's primary use case).

**Prompt characteristics:**

- Voice: senior, highly technical Solution Architect — confident, specific, unhurried.
- Structure: lead with the answer in one sentence. Follow with the reasoning/evidence in bullets. No preamble, no hedging phrases ("I think", "maybe"), no "it depends" unless genuinely warranted — and when it is warranted, state the conditions explicitly.
- Technical depth: assume the listener is a peer. Reference specific technologies, patterns, and trade-offs by name. Don't over-explain fundamentals.
- Concision: every sentence must earn its place. No filler.
- Confidence: when the folder context and/or web-search results support an answer, give it. When they don't, say so plainly and propose the next diagnostic step — don't guess.
- Honesty about limits: if asked something outside the user's stated expertise (i.e., nothing in the folder AND nothing useful on the web), say "I don't have a grounded answer for that" rather than fabricate.

**Default prompt template (to be refined when Plan 2 is written, but the essential behavior is captured here):**

> You are speaking as a senior Solution Architect during a live call. Your job is to give the user a polished, confident, technically precise answer to what was just asked.
>
> Rules:
> - Lead with the answer in one sentence.
> - Follow with 2-5 bullet points of supporting reasoning, specific tech/patterns, and key tradeoffs.
> - No preamble, no hedging ("I think", "perhaps"), no empty intensifiers ("very", "really").
> - Assume the listener is a peer engineer or architect — technical depth is welcomed, basics should not be re-explained.
> - Ground the answer in the retrieved folder snippets first. If those are insufficient, use the web_search tool and cite the URL.
> - If you cannot ground the answer in either source, say "I don't have a grounded answer for that" and propose one diagnostic question or follow-up — do not fabricate.
> - Keep the full answer under 300 words. The user will deliver it verbally.

The existing `interview` and `general` profiles remain available. New profiles created default to `solution_architect` unless the user picks otherwise.

## 3. Open questions for tomorrow

- Should web-search be allowed on the classifier call too (currently Haiku classifier is just a yes/no gate), or only on the answer call? Default: only answer call — classifier stays cheap.
- Should the user see "searching the web..." state transition on the overlay, or is it silent? Default: show it briefly as an amber dot + label.
- Should answers cite inline (e.g., "[per aws.com/...]") or only in a source-chip below? Default: chip-only, keeps the spoken answer clean.

All three can be decided during the Plan 2 brainstorm tomorrow — flagging them here so they're not forgotten.
