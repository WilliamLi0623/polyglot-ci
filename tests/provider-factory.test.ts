import { describe, expect, it } from 'vitest';
import { createProvider } from '../src/providers/factory.js';
import type { TranslationSegment } from '../src/core/markdown.js';

const segments: TranslationSegment[] = [{
  id: 'x', kind: 'paragraph', source: 'Hello', sourceHash: 'h', protected: [],
}];

describe('createProvider', () => {
  it('selects Anthropic from config and environment', async () => {
    const provider = createProvider({
      type: 'anthropic',
      model: 'claude-test',
      baseUrl: 'https://example.test',
      fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '{"translations":[{"id":"x","text":"你好"}]}' }] }), { status: 200 }),
      retryBaseDelayMs: 0,
    }, { ANTHROPIC_API_KEY: 'test-key' });

    await expect(provider.translate({ language: 'zh-CN', segments })).resolves.toEqual([{ id: 'x', text: '你好' }]);
  });
});
