import { describe, expect, it } from 'vitest';
import { segmentJson, translateJsonDocument } from '../src/parsers/json.js';

describe('JSON localization', () => {
  it('segments only string leaves and protects placeholders', () => {
    const result = segmentJson(JSON.stringify({
      title: 'Hello {{name}}',
      count: 3,
      nested: { label: 'Save' },
    }), 'locales/en.json');

    expect(result.segments.map((segment) => segment.id)).toEqual([
      'locales/en.json:json:/title',
      'locales/en.json:json:/nested/label',
    ]);
    expect(result.segments[0]?.source).toContain('__POLYGLOT_TOKEN_001__');
    expect(result.segments[0]?.protected[0]?.value).toBe('{{name}}');
  });

  it('translates JSON leaves while preserving keys and non-string values', async () => {
    const source = JSON.stringify({ title: 'Hello {{name}}', count: 3, nested: { label: 'Save' } });
    const provider = {
      translate: async ({ segments }: { language: string; segments: ReturnType<typeof segmentJson>['segments'] }) => segments.map((segment) => ({
        id: segment.id,
        text: segment.id.endsWith('/title') ? '你好 __POLYGLOT_TOKEN_001__' : '保存',
      })),
    };

    const result = await translateJsonDocument(source, 'locales/en.json', 'zh-CN', provider);
    const parsed = JSON.parse(result.output) as { title: string; count: number; nested: { label: string } };

    expect(parsed).toEqual({ title: '你好 {{name}}', count: 3, nested: { label: '保存' } });
    expect(result.records).toHaveLength(2);
  });
});
