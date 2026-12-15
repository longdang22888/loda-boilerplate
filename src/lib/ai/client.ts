import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import { spendCredits } from "@/lib/billing/entitlements";
import { resolveAiKey } from "./resolve";
import type { ChatMessage, ResolvedAiKey } from "./types";

/**
 * Gọi LLM/Embedding qua fetch chuẩn (0 dependency) — SERVER ONLY.
 * BYOK: 0 credit. System key: trừ trước `creditCost` (mặc định 1), lỗi
 * mạng/5xx tự hoàn lại qua `grant_credits` để không trừ oan.
 */

export type GenerateTextArgs = {
  userId: string;
  provider: string;
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  creditCost?: number;
  reason?: string;
};

export type GenerateEmbeddingsArgs = {
  userId: string;
  provider: string;
  model?: string;
  inputs: string[];
  creditCost?: number;
  reason?: string;
};

type Usage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

function isGemini(resolved: ResolvedAiKey): boolean {
  return resolved.provider === "gemini";
}

/** Lỗi HTTP từ AI provider — phân biệt 4xx (không hoàn) và 5xx (hoàn). */
export class ProviderHttpError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = "ProviderHttpError";
  }
}

async function chargeBefore(
  userId: string,
  resolved: ResolvedAiKey,
  creditCost: number,
  reason: string
): Promise<void> {
  if (resolved.source !== "system" || creditCost <= 0) return;
  await spendCredits(createAdminClient(), userId, creditCost, reason);
}

/**
 * Hoàn credit khi lỗi hạ tầng (mạng throw / HTTP 5xx). Lỗi 4xx không hoàn
 * (request sai từ phía gọi). Không bao giờ throw — lỗi gốc luôn được giữ.
 */
async function maybeRefund(
  userId: string,
  resolved: ResolvedAiKey,
  creditCost: number,
  reason: string,
  isInfraError: boolean
): Promise<void> {
  if (!isInfraError) return;
  if (resolved.source !== "system" || creditCost <= 0) return;
  try {
    await createAdminClient().rpc("grant_credits", {
      p_user_id: userId,
      p_amount: creditCost,
      p_reason: `refund:${reason}`,
    });
  } catch {
    // Hoàn tiền thất bại → lỗi gốc vẫn được throw ra ngoài.
  }
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown
): Promise<{ status: number; json: unknown }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as unknown;
  return { status: res.status, json };
}

function openAiHeaders(resolved: ResolvedAiKey): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${resolved.apiKey}`,
  };
  if (resolved.provider === "openrouter") {
    headers["HTTP-Referer"] =
      process.env.NEXT_PUBLIC_APP_URL ?? "https://app.yourdomain.com";
    headers["X-Title"] = appConfig.name;
  }
  return headers;
}

/** Chat 1 lượt cho mọi provider trong catalog. */
export async function generateText(args: GenerateTextArgs): Promise<{
  text: string;
  source: ResolvedAiKey["source"];
  usage: Usage;
}> {
  const resolved = await resolveAiKey(args.userId, args.provider);
  const model = args.model ?? resolved.model;
  const creditCost = args.creditCost ?? 1;
  const reason = args.reason ?? `ai:${args.provider}`;
  await chargeBefore(args.userId, resolved, creditCost, reason);

  try {
    if (isGemini(resolved)) {
      const system = args.messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n");
      const contents = args.messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));
      const { status, json } = await postJson(
        `${resolved.baseUrl}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`,
        {},
        {
          ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}),
          contents,
          generationConfig: {
            ...(args.temperature !== undefined ? { temperature: args.temperature } : {}),
            ...(args.maxTokens !== undefined ? { maxOutputTokens: args.maxTokens } : {}),
          },
        }
      );
      if (status !== 200) {
        const msg =
          ((json as { error?: { message?: string } } | null)?.error?.message) ??
          `Gemini HTTP ${status}`;
        throw new ProviderHttpError(msg, status);
      }
      const j = json as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
      };
      const text =
        j.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("") ?? "";
      return {
        text,
        source: resolved.source,
        usage: {
          promptTokens: j.usageMetadata?.promptTokenCount,
          completionTokens: j.usageMetadata?.candidatesTokenCount,
          totalTokens: j.usageMetadata?.totalTokenCount,
        },
      };
    }

    const { status, json } = await postJson(
      `${resolved.baseUrl}/v1/chat/completions`,
      openAiHeaders(resolved),
      {
        model,
        messages: args.messages,
        ...(args.temperature !== undefined ? { temperature: args.temperature } : {}),
        ...(args.maxTokens !== undefined ? { max_tokens: args.maxTokens } : {}),
      }
    );
    if (status !== 200) {
      const msg =
        ((json as { error?: { message?: string } } | null)?.error?.message) ??
        `HTTP ${status}`;
      throw new ProviderHttpError(msg, status);
    }
    const j = json as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    };
    return {
      text: j.choices?.[0]?.message?.content ?? "",
      source: resolved.source,
      usage: {
        promptTokens: j.usage?.prompt_tokens,
        completionTokens: j.usage?.completion_tokens,
        totalTokens: j.usage?.total_tokens,
      },
    };
  } catch (err) {
    // Một điểm hoàn duy nhất: fetch throw (mạng) hoặc HTTP 5xx;
    // HTTP 4xx không hoàn vì request sai từ phía gọi.
    const isInfraError =
      !(err instanceof ProviderHttpError) || err.status >= 500;
    await maybeRefund(args.userId, resolved, creditCost, reason, isInfraError);
    throw err;
  }
}

/** Embedding hàng loạt cho mọi provider trong catalog. */
export async function generateEmbeddings(
  args: GenerateEmbeddingsArgs
): Promise<{
  vectors: number[][];
  source: ResolvedAiKey["source"];
  usage: Usage;
}> {
  const resolved = await resolveAiKey(args.userId, args.provider);
  const { getAiProviderSpec } = await import("./catalog");
  const spec = getAiProviderSpec(args.provider);
  const model = args.model ?? spec.defaultEmbeddingModel ?? resolved.model;
  const creditCost = args.creditCost ?? 1;
  const reason = args.reason ?? `ai:${args.provider}:embed`;
  await chargeBefore(args.userId, resolved, creditCost, reason);

  try {
    if (isGemini(resolved)) {
      const { status, json } = await postJson(
        `${resolved.baseUrl}/v1beta/models/${model}:batchEmbedContent?key=${encodeURIComponent(resolved.apiKey)}`,
        {},
        {
          requests: args.inputs.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] },
          })),
        }
      );
      if (status !== 200) {
        const msg =
          ((json as { error?: { message?: string } } | null)?.error?.message) ??
          `Gemini HTTP ${status}`;
        throw new ProviderHttpError(msg, status);
      }
      const j = json as { embeddings?: Array<{ values?: number[] }> };
      return {
        vectors: (j.embeddings ?? []).map((e) => e.values ?? []),
        source: resolved.source,
        usage: {},
      };
    }

    const { status, json } = await postJson(
      `${resolved.baseUrl}/v1/embeddings`,
      openAiHeaders(resolved),
      { model, input: args.inputs }
    );
    if (status !== 200) {
      const msg =
        ((json as { error?: { message?: string } } | null)?.error?.message) ??
        `HTTP ${status}`;
      throw new ProviderHttpError(msg, status);
    }
    const j = json as {
      data?: Array<{ embedding?: number[] }>;
      usage?: { prompt_tokens?: number; total_tokens?: number };
    };
    return {
      vectors: (j.data ?? []).map((d) => d.embedding ?? []),
      source: resolved.source,
      usage: {
        promptTokens: j.usage?.prompt_tokens,
        totalTokens: j.usage?.total_tokens,
      },
    };
  } catch (err) {
    // Một điểm hoàn duy nhất: fetch throw (mạng) hoặc HTTP 5xx;
    // HTTP 4xx không hoàn vì request sai từ phía gọi.
    const isInfraError =
      !(err instanceof ProviderHttpError) || err.status >= 500;
    await maybeRefund(args.userId, resolved, creditCost, reason, isInfraError);
    throw err;
  }
}
