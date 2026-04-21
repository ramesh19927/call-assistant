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
