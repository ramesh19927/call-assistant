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
