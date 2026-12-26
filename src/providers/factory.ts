import type { TranslationProviderLike } from '../core/translation.js';
import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';
import { OpenAICompatibleProvider } from './openai-compatible.js';

export type ProviderFactoryConfig = {
  type: 'openai-compatible' | 'openai' | 'anthropic' | 'gemini' | 'ollama';
  model: string;
  baseUrl?: string;
  apiKey?: string;
  apiKeyEnv?: string;
  maxAttempts?: number;
  retryBaseDelayMs?: number;
  maxInputCharacters?: number;
  maxOutputCharacters?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (milliseconds: number) => Promise<void>;
};

export function createProvider(config: ProviderFactoryConfig, environment: NodeJS.ProcessEnv = process.env): TranslationProviderLike {
  const keyEnv = config.apiKeyEnv ?? defaultApiKeyEnv(config.type);
  const apiKey = config.apiKey ?? environment[keyEnv];
  const common = {
    model: config.model,
    ...(config.maxAttempts !== undefined ? { maxAttempts: config.maxAttempts } : {}),
    ...(config.retryBaseDelayMs !== undefined ? { retryBaseDelayMs: config.retryBaseDelayMs } : {}),
    ...(config.maxInputCharacters !== undefined ? { maxInputCharacters: config.maxInputCharacters } : {}),
    ...(config.maxOutputCharacters !== undefined ? { maxOutputCharacters: config.maxOutputCharacters } : {}),
    ...(config.fetchImpl ? { fetchImpl: config.fetchImpl } : {}),
    ...(config.sleepImpl ? { sleepImpl: config.sleepImpl } : {}),
  };

  if (config.type === 'anthropic') {
    if (!apiKey) {
      throw new Error('Anthropic provider requires an API key');
    }
    return new AnthropicProvider({
      ...common,
      apiKey,
      baseUrl: config.baseUrl ?? 'https://api.anthropic.com',
    });
  }
  if (config.type === 'gemini') {
    if (!apiKey) {
      throw new Error('Gemini provider requires an API key');
    }
    return new GeminiProvider({
      ...common,
      apiKey,
      baseUrl: config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta',
    });
  }

  return new OpenAICompatibleProvider({
    ...common,
    ...(apiKey ? { apiKey } : {}),
    baseUrl: config.baseUrl ?? (config.type === 'ollama' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1'),
  });
}

function defaultApiKeyEnv(type: ProviderFactoryConfig['type']): string {
  if (type === 'anthropic') return 'ANTHROPIC_API_KEY';
  if (type === 'gemini') return 'GEMINI_API_KEY';
  if (type === 'ollama') return 'OLLAMA_API_KEY';
  return 'OPENAI_API_KEY';
}
