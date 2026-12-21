import { createProvider } from '@earendil-works/pi-ai';
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy';
import { setProvider } from '@flue/runtime';

import type { UseModelOptions } from '@flue/runtime';

export const OPENAI_COMPATIBLE_PROVIDER_ID = 'openai-compatible';
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-lite-latest';
const DEFAULT_LOCAL_API_KEY = 'not-needed';

export type LlmProviderKind = 'gemini' | 'openai-compatible';

export interface GeminiLlmConfig {
  provider: 'gemini';
  model: string;
  modelSpec: string;
  useModelOptions: UseModelOptions;
}

export interface OpenAICompatibleLlmConfig {
  provider: 'openai-compatible';
  baseUrl: string;
  model: string;
  apiKey: string;
  modelSpec: string;
  useModelOptions: UseModelOptions;
}

export type LlmConfig = GeminiLlmConfig | OpenAICompatibleLlmConfig;

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('LLM_PROVIDER=openai-compatible 설정 시 LLM_BASE_URL 환경 변수가 필수입니다.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`유효하지 않은 LLM_BASE_URL 형식입니다: "${trimmed}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`LLM_BASE_URL은 http:// 또는 https:// 이어야 합니다: "${trimmed}"`);
  }

  return trimmed.replace(/\/+$/, '');
}

// 환경 변수로부터 활성 LLM 프로바이더와 Flue useModel() 인자를 해석
export function resolveLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const rawProvider = env.LLM_PROVIDER?.trim() || 'gemini';

  if (rawProvider === 'gemini') {
    const model = env.LLM_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    const modelSpec = model.includes('/') ? model : `google/${model}`;
    return {
      provider: 'gemini',
      model,
      modelSpec,
      useModelOptions: { thinkingLevel: 'low' },
    };
  }

  if (rawProvider === OPENAI_COMPATIBLE_PROVIDER_ID) {
    const baseUrl = normalizeBaseUrl(env.LLM_BASE_URL ?? '');
    const model = env.LLM_MODEL?.trim();
    if (!model) {
      throw new Error('LLM_PROVIDER=openai-compatible 설정 시 LLM_MODEL 환경 변수가 필수입니다.');
    }
    const apiKey = env.LLM_API_KEY?.trim() || DEFAULT_LOCAL_API_KEY;

    return {
      provider: OPENAI_COMPATIBLE_PROVIDER_ID,
      baseUrl,
      model,
      apiKey,
      modelSpec: `${OPENAI_COMPATIBLE_PROVIDER_ID}/${model}`,
      useModelOptions: {},
    };
  }

  throw new Error(
    `지원하지 않는 LLM_PROVIDER입니다: "${rawProvider}" (허용값: gemini, openai-compatible)`,
  );
}

// OpenAI 호환 엔드포인트(Ollama / vLLM)가 선택된 경우 Flue 런타임에 커스텀 프로바이더 등록
export function registerConfiguredLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const config = resolveLlmConfig(env);

  if (config.provider === OPENAI_COMPATIBLE_PROVIDER_ID) {
    const provider = createProvider({
      id: OPENAI_COMPATIBLE_PROVIDER_ID,
      name: 'OpenAI-Compatible (Ollama / vLLM)',
      baseUrl: config.baseUrl,
      auth: {
        apiKey: {
          name: 'OpenAI-compatible API key',
          resolve: async () => ({
            auth: {
              apiKey: config.apiKey,
              baseUrl: config.baseUrl,
            },
            source: env.LLM_API_KEY?.trim() ? 'LLM_API_KEY' : 'keyless-local',
          }),
        },
      },
      models: [
        {
          id: config.model,
          name: config.model,
          api: 'openai-completions',
          provider: OPENAI_COMPATIBLE_PROVIDER_ID,
          baseUrl: config.baseUrl,
          reasoning: false,
          input: ['text'],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 32768,
          maxTokens: 4096,
          compat: {
            supportsStore: false,
            supportsDeveloperRole: false,
            supportsReasoningEffort: false,
            maxTokensField: 'max_tokens',
          },
        },
      ],
      api: openAICompletionsApi(),
    });

    setProvider(provider);
  }

  return config;
}
