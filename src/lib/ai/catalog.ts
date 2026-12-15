import type { AiProviderSpec } from "./types";

/**
 * 3 provider phổ biến — không phụ thuộc SDK nặng, gọi qua fetch chuẩn.
 * Thêm provider mới: thêm 1 spec ở đây (+ nhánh gọi API nếu khác chuẩn
 * OpenAI-compatible như Gemini bên client.ts).
 */
const SPECS: Record<string, AiProviderSpec> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    envVar: "OPENAI_API_KEY",
    defaultChatModel: "gpt-4o-mini",
    defaultEmbeddingModel: "text-embedding-3-small",
    baseUrl: "https://api.openai.com",
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    envVar: "GOOGLE_GENERATIVE_AI_API_KEY",
    defaultChatModel: "gemini-2.0-flash",
    defaultEmbeddingModel: "text-embedding-004",
    baseUrl: "https://generativelanguage.googleapis.com",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    envVar: "OPENROUTER_API_KEY",
    defaultChatModel: "openai/gpt-4o-mini",
    baseUrl: "https://openrouter.ai/api",
  },
};

export function getAiProviderSpec(id: string): AiProviderSpec {
  const spec = SPECS[id];
  if (!spec) throw new Error(`AI provider chưa hỗ trợ: ${id}`);
  return spec;
}

/** Danh sách provider cho UI — thuần JSON, dùng được ở Client Component. */
export function listAiProviderSpecs(): AiProviderSpec[] {
  return Object.values(SPECS);
}
