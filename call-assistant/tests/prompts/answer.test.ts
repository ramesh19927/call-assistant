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
