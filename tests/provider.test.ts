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

describe('OpenAICompatibleProvider', () => {
  it('sends a segment batch and parses an ID-keyed JSON response', async () => {
    let requestBody: unknown;
    const fetchImpl: typeof fetch = async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({ translations: [{ id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' }] }),
          },
        }],
      }), { status: 200 });
    };

    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://example.test/v1',
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl,
    });

    const result = await provider.translate({ language: 'zh-CN', segments });

    expect(result).toEqual([{ id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' }]);
    expect(requestBody).toMatchObject({ model: 'test-model' });
  });

  it('rejects a response that drops a protected token', async () => {
    const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({ translations: [{ id: segments[0]?.id, text: '运行。' }] }),
        },
      }],
    }), { status: 200 });

    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://example.test/v1',
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl,
    });

    await expect(provider.translate({ language: 'zh-CN', segments })).rejects.toThrow(/protected token/i);
  });
});
