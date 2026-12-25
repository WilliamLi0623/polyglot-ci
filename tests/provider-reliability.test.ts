import { describe, expect, it } from 'vitest';
import type { TranslationSegment } from '../src/core/markdown.js';
import { OpenAICompatibleProvider } from '../src/providers/openai-compatible.js';

const segments: TranslationSegment[] = [{
  id: 'README.md:paragraph:2',
  kind: 'paragraph',
  source: 'Run __POLYGLOT_TOKEN_001__.',
  sourceHash: 'source-hash',
  protected: [{ token: '__POLYGLOT_TOKEN_001__', value: 'npm install', kind: 'inline-code' }],
}];

function successResponse(): Response {
  return new Response(JSON.stringify({
    choices: [{
      message: {
        content: JSON.stringify({ translations: [{ id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' }] }),
      },
    }],
  }), { status: 200 });
}

describe('OpenAICompatibleProvider reliability', () => {
  it('retries a transient 429 response before succeeding', async () => {
    let attempts = 0;
    const fetchImpl: typeof fetch = async () => {
      attempts += 1;
      return attempts === 1 ? new Response('busy', { status: 429 }) : successResponse();
    };

    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://example.test/v1',
      apiKey: 'test-key',
      model: 'test-model',
      maxAttempts: 2,
      retryBaseDelayMs: 0,
      fetchImpl,
      sleepImpl: async () => undefined,
    });

    await expect(provider.translate({ language: 'zh-CN', segments })).resolves.toHaveLength(1);
    expect(attempts).toBe(2);
  });

  it('rejects a request that exceeds the configured input budget before network access', async () => {
    let called = false;
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://example.test/v1',
      model: 'test-model',
      maxInputCharacters: 1,
      fetchImpl: async () => {
        called = true;
        return successResponse();
      },
    });

    await expect(provider.translate({ language: 'zh-CN', segments })).rejects.toThrow(/input budget/i);
    expect(called).toBe(false);
  });
});
