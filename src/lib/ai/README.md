# ai-providers (optional)

LLM/Embedding phi lĩnh vực, 0 SDK: BYOK (key user mã hóa AES-256-GCM)
ưu tiên trước, thiếu thì fallback system key env và trừ credit nguyên tử.

- Migration: `supabase/migrations/0010_ai_providers.sql`
- Flag: `appConfig.features.aiProviders`
- Env: `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`,
  `OPENROUTER_API_KEY` (tùy chọn từng key)
- Gọi: `generateText({ userId, provider, messages, ... })`,
  `generateEmbeddings({ userId, provider, inputs, ... })`
  (`creditCost` mặc định 1 cho system key, BYOK luôn 0 credit;
  lỗi mạng/5xx tự hoàn qua `grant_credits`)
- Không dùng: xóa `src/lib/ai/`, `src/app/actions/ai-keys.ts`,
  `src/app/(dashboard)/settings/ai/`, `src/components/ai/`
