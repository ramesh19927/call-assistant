import { getActiveProfileId, getProfile } from "~/lib/profiles/profiles";
import { refreshAndSearch } from "./indexService";
import { runAnswer, type AnswerEvent } from "./answerPipeline";
import { getItem } from "~/lib/storage/chromeStorage";
import { getHandle } from "~/lib/storage/db";
import { buildPinnedContext } from "~/lib/folder/pinned";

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
  const handle = profile.pinnedFilePaths.length > 0 ? await getHandle(profile.id) : undefined;
  const pinnedContent = handle ? await buildPinnedContext(handle, profile.pinnedFilePaths) : "";

  yield* runAnswer({
    profile,
    pinnedContent,
    recentTranscript: input.recentTranscript,
    retrievedChunks: chunks.map((c) => ({ source: c.source, text: c.text, score: c.score })),
    question: input.question,
    enableWebSearch,
  }, input.signal);
}
