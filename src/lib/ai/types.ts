/** Kiểu dùng chung cho module ai-providers (phi lĩnh vực). */

export type AiKeySource = "byok" | "system";

export type AiProviderSpec = {
  id: string;
  name: string;
  /** Biến env chứa system key fallback. */
  envVar: string;
  defaultChatModel: string;
  defaultEmbeddingModel?: string;
  baseUrl: string;
};

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ResolvedAiKey = {
  provider: string;
  apiKey: string;
  baseUrl: string;
  source: AiKeySource;
  model: string;
};
