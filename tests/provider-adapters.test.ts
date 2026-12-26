import { describe, expect, it } from 'vitest';
import type { TranslationSegment } from '../src/core/markdown.js';
import { AnthropicProvider } from '../src/providers/anthropic.js';
import { GeminiProvider } from '../src/providers/gemini.js';

const segments: TranslationSegment[] = [{
  id: 'README.md:paragraph:2',
  kind: 'paragraph',
  source: 'Run __POLYGLOT_TOKEN_001__.',
  sourceHash: 'source-hash',
  protected: [{ token: '__POLYGLOT_TOKEN_001__', value: 'npm install', kind: 'inline-code' }],
}];

const translated = JSON.stringify({ translations: [{ id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' }] });

describe('direct provider adapters', () => {
  it('parses Anthropic Messages API text blocks', async () => {
    const provider = new AnthropicProvider({
      baseUrl: 'https://example.test',
      apiKey: 'test-key',
      model: 'claude-test',
      fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: 'text', text: translated }] }), { status: 200 }),
      retryBaseDelayMs: 0,
    });

    await expect(provider.translate({ language: 'zh-CN', segments })).resolves.toEqual([
      { id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' },
    ]);
  });

  it('parses Gemini generateContent text parts', async () => {
    const provider = new GeminiProvider({
      baseUrl: 'https://example.test/v1beta',
      apiKey: 'test-key',
      model: 'gemini-test',
      fetchImpl: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: translated }] } }] }), { status: 200 }),
      retryBaseDelayMs: 0,
    });

    await expect(provider.translate({ language: 'zh-CN', segments })).resolves.toEqual([
      { id: segments[0]?.id, text: '运行 __POLYGLOT_TOKEN_001__。' },
    ]);
  });
});
