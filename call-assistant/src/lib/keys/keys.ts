import { getItem, setItem } from "~/lib/storage/chromeStorage";

export interface ApiKeys {
  deepgram?: string;
  anthropic?: string;
}

const KEY = "apiKeys";

export async function getApiKeys(): Promise<ApiKeys> {
  return (await getItem<ApiKeys>(KEY)) ?? {};
}

export async function setApiKeys(partial: Partial<ApiKeys>): Promise<void> {
  const current = await getApiKeys();
  await setItem<ApiKeys>(KEY, { ...current, ...partial });
}
