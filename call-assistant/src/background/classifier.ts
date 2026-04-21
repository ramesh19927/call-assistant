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
