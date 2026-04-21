export type ProfileType = "interview" | "general" | "solution_architect";

export interface Profile {
  id: string;                 // uuid
  name: string;
  type: ProfileType;
  promptTemplate: string;
  pinnedFilePaths: string[];  // relative to folder root; empty by default
  hotkeyOverride?: string;    // reserved for Plan 2
  createdAt: number;          // ms epoch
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
