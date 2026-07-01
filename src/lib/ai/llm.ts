import ZAI from "z-ai-web-dev-sdk";
import { db } from "@/lib/db";
import type { AiProvider } from "@prisma/client";

let _zai: Awaited<ReturnType<typeof ZAI.create>> | null = null;

export async function getZai() {
  if (!_zai) {
    _zai = await ZAI.create();
  }
  return _zai;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// ===== Active provider caching =====
// Avoids hitting the DB on every chat() call. TTL: 15s.
let _activeCache: { provider: AiProvider | null; expiresAt: number } | null =
  null;
const ACTIVE_CACHE_TTL_MS = 15_000;

/**
 * Reads the currently active AiProvider from the DB.
 * Cached for ACTIVE_CACHE_TTL_MS to avoid hammering the DB on every LLM call.
 * Returns null if no provider is active (the system falls back to ZAI default).
 */
export async function getActiveProvider(): Promise<AiProvider | null> {
  const now = Date.now();
  if (_activeCache && _activeCache.expiresAt > now) {
    return _activeCache.provider;
  }
  try {
    const provider = await db.aiProvider.findFirst({
      where: { active: true },
      orderBy: { updatedAt: "desc" },
    });
    _activeCache = { provider, expiresAt: now + ACTIVE_CACHE_TTL_MS };
    return provider;
  } catch (e) {
    // DB might not be reachable in some environments — fall back silently
    console.warn("[llm] getActiveProvider: DB read failed, defaulting to ZAI", e);
    _activeCache = { provider: null, expiresAt: now + ACTIVE_CACHE_TTL_MS };
    return null;
  }
}

/**
 * Clears the cached active provider. Call this after creating/updating/deleting
 * an AiProvider so the next chat() picks up the change immediately.
 */
export function invalidateActiveProviderCache(): void {
  _activeCache = null;
}

// ===== Provider-specific chat implementations =====

interface OpenAiChatParams {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  json?: boolean;
}

/**
 * Calls an OpenAI-compatible /chat/completions endpoint via fetch.
 * Uses standard OpenAI request shape: { model, messages, temperature }.
 * Parses data.choices[0].message.content.
 */
async function chatOpenAiCompatible({
  baseUrl,
  apiKey,
  model,
  messages,
  temperature = 0.7,
  json = false,
}: OpenAiChatParams): Promise<string> {
  const sysPrefix = json
    ? "Você é um assistente que responde APENAS com JSON válido, sem texto adicional, sem markdown fences."
    : "";
  const finalMessages: ChatMessage[] = sysPrefix
    ? [{ role: "system", content: sysPrefix }, ...messages]
    : messages;

  // Normalize baseUrl: strip trailing slash, ensure protocol
  const root = baseUrl.replace(/\/+$/, "");
  const url = `${root}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: finalMessages,
      temperature,
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(
      `OpenAI-compatible request failed (${res.status}): ${txt.slice(0, 200)}`
    );
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) throw new Error("Resposta vazia da IA (OpenAI-compatible)");
  return content;
}

interface AnthropicChatParams {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  json?: boolean;
}

/**
 * Calls the Anthropic /v1/messages endpoint.
 * Strips the system role out of the messages array and passes it as a top-level
 * `system` field. Parses data.content[0].text.
 */
async function chatAnthropic({
  apiKey,
  model,
  messages,
  maxTokens = 2048,
  json = false,
}: AnthropicChatParams): Promise<string> {
  const jsonSysPrefix = json
    ? "Você é um assistente que responde APENAS com JSON válido, sem texto adicional, sem markdown fences."
    : "";

  const systemParts: string[] = [];
  if (jsonSysPrefix) systemParts.push(jsonSysPrefix);
  const convMessages: Array<{ role: "user" | "assistant"; content: string }> =
    [];
  for (const m of messages) {
    if (m.role === "system") {
      systemParts.push(m.content);
    } else {
      convMessages.push({ role: m.role, content: m.content });
    }
  }
  const system = systemParts.join("\n\n").trim();

  const body: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    messages: convMessages,
  };
  if (system) body.system = system;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(
      `Anthropic request failed (${res.status}): ${txt.slice(0, 200)}`
    );
  }
  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const firstText = data.content?.find((c) => c.type === "text");
  const content = firstText?.text ?? "";
  if (!content.trim()) throw new Error("Resposta vazia da IA (Anthropic)");
  return content;
}

/**
 * Calls the default ZAI SDK. The `thinking: { type: "disabled" }` option is
 * ZAI-specific and MUST NOT be passed to OpenAI/Anthropic.
 */
async function chatZai(
  messages: ChatMessage[],
  json: boolean
): Promise<string> {
  const zai = await getZai();
  const sysPrefix = json
    ? "Você é um assistente que responde APENAS com JSON válido, sem texto adicional, sem markdown fences."
    : "";
  const finalMessages: ChatMessage[] = sysPrefix
    ? [{ role: "system", content: sysPrefix }, ...messages]
    : messages;

  const completion = await zai.chat.completions.create({
    messages: finalMessages as never,
    thinking: { type: "disabled" },
  });
  const content = completion.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) throw new Error("Resposta vazia da IA (ZAI)");
  return content;
}

// ===== Provider routing =====

const OPENAI_COMPATIBLE_NAMES = new Set([
  "openai",
  "openai-compatible",
  "groq",
  "together",
  "togetherai",
  "openrouter",
  "deepseek",
  "mistral",
  "local",
  "ollama",
]);

/**
 * Routes the chat to the active provider. Returns the raw text response, or
 * null if the call should be retried via the ZAI default fallback.
 */
async function chatWithProvider(
  provider: AiProvider,
  messages: ChatMessage[],
  opts: { json?: boolean }
): Promise<string> {
  const { json = false } = opts;
  const name = provider.name.toLowerCase().trim();

  // ZAI — use the built-in SDK directly (so the default code path stays identical)
  if (name === "zai") {
    return chatZai(messages, json);
  }

  // Anthropic
  if (name === "anthropic") {
    if (!provider.apiKey) throw new Error("Anthropic provider sem apiKey");
    if (!provider.model) throw new Error("Anthropic provider sem model");
    return chatAnthropic({
      apiKey: provider.apiKey,
      model: provider.model,
      messages,
      json,
    });
  }

  // OpenAI-compatible
  if (OPENAI_COMPATIBLE_NAMES.has(name)) {
    if (!provider.apiKey) throw new Error(`${provider.name} provider sem apiKey`);
    if (!provider.model) throw new Error(`${provider.name} provider sem model`);
    const baseUrl =
      provider.baseUrl ||
      (name === "groq"
        ? "https://api.groq.com/openai/v1"
        : name === "together" || name === "togetherai"
          ? "https://api.together.xyz/v1"
          : name === "openrouter"
            ? "https://openrouter.ai/api/v1"
            : name === "deepseek"
              ? "https://api.deepseek.com/v1"
              : name === "mistral"
                ? "https://api.mistral.ai/v1"
                : "https://api.openai.com/v1");
    return chatOpenAiCompatible({
      baseUrl,
      apiKey: provider.apiKey,
      model: provider.model,
      messages,
      json,
    });
  }

  // Unknown provider — throw so the caller can fall back to ZAI
  throw new Error(`Provider desconhecido: ${provider.name}`);
}

/**
 * Low-level chat completion wrapper.
 *
 * Routing logic:
 * 1. If there's an active AiProvider configured (and it's NOT the built-in ZAI),
 *    try calling it.
 * 2. If the active provider call fails, log a warning and retry with the
 *    default ZAI as fallback.
 * 3. If the active provider is the built-in ZAI (or no provider is active),
 *    use the default ZAI path — identical to the original behavior.
 *
 * The `retries` option applies to the fallback ZAI path (default = 2).
 */
export async function chat(
  messages: ChatMessage[],
  opts: { json?: boolean; retries?: number } = {}
): Promise<string> {
  const { json = false, retries = 2 } = opts;

  const active = await getActiveProvider();

  // Default path: no active provider, OR active provider IS the built-in ZAI.
  // Behavior MUST stay exactly as today (ZAI SDK + thinking disabled + retries).
  if (!active || active.name.toLowerCase().trim() === "zai") {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await chatZai(messages, json);
      } catch (e) {
        lastErr = e;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("Falha na IA");
  }

  // Custom provider path: try once, fall back to ZAI on failure.
  try {
    return await chatWithProvider(active, messages, { json });
  } catch (e) {
    console.warn(
      `[llm] Active provider "${active.name}" failed, falling back to ZAI:`,
      e instanceof Error ? e.message : e
    );
    // Fallback: ZAI default path with retries
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await chatZai(messages, json);
      } catch (e2) {
        lastErr = e2;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("Falha na IA");
  }
}

/**
 * Robust JSON extraction from an LLM response (handles fences, trailing text).
 */
export function extractJson<T = unknown>(raw: string): T {
  let txt = raw.trim();
  // strip markdown code fences
  const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) txt = fence[1].trim();
  // find first { or [ and last } or ]
  const firstObj = txt.indexOf("{");
  const firstArr = txt.indexOf("[");
  let start = -1;
  if (firstObj === -1) start = firstArr;
  else if (firstArr === -1) start = firstObj;
  else start = Math.min(firstObj, firstArr);
  if (start === -1) throw new Error("JSON não encontrado na resposta");
  const openCh = txt[start];
  const closeCh = openCh === "{" ? "}" : "]";
  let depth = 0;
  let end = -1;
  let inStr = false;
  let esc = false;
  for (let i = start; i < txt.length; i++) {
    const c = txt[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else {
      if (c === '"') inStr = true;
      else if (c === openCh) depth++;
      else if (c === closeCh) {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
  }
  if (end === -1) throw new Error("JSON incompleto na resposta");
  const slice = txt.slice(start, end + 1);
  return JSON.parse(slice) as T;
}
