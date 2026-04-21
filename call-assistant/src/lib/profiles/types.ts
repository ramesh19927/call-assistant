export type ProfileType = "interview" | "general";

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

export function defaultPromptFor(type: ProfileType): string {
  return type === "interview" ? DEFAULT_INTERVIEW_PROMPT : DEFAULT_GENERAL_PROMPT;
}
