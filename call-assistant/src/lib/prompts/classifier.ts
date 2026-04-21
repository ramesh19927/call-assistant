export const CLASSIFIER_SYSTEM = `You decide whether a transcript utterance from a call participant is a question directed at the user (who needs to answer). Respond with JSON only: {"yes": true|false, "confidence": 0.0-1.0}. No prose.`;

export function classifierUser(utterance: string): string {
  return `"${utterance.replaceAll('"', '\\"')}"`;
}
