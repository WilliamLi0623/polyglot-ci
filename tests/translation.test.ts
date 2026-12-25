import { describe, expect, it } from 'vitest';
import { translateDocument } from '../src/core/translation.js';
import { segmentMarkdown } from '../src/core/markdown.js';

const source = [
  '# Install',
  '',
  'Run `npm install` and read [the guide](docs/install.md).',
  '',
  '```bash',
  'npm run build',
  '```',
].join('\n');

type FakeProvider = {
  translate(batch: { language: string; segments: ReturnType<typeof segmentMarkdown>['segments'] }): Promise<Array<{ id: string; text: string }>>;
};

const translatingProvider: FakeProvider = {
  translate: async ({ segments }) => segments.map((segment) => ({
    id: segment.id,
    text: segment.kind === 'heading'
      ? '安装'
      : '运行 __POLYGLOT_TOKEN_001__ 并阅读 [指南](__POLYGLOT_TOKEN_002__)。',
  })),
};

describe('translateDocument', () => {
  it('rebuilds Markdown while preserving protected syntax and code blocks', async () => {
    const result = await translateDocument(source, 'README.md', 'zh-CN', translatingProvider);

    expect(result.output).toContain('# 安装');
    expect(result.output).toContain('运行 `npm install` 并阅读 [指南](docs/install.md)。');
    expect(result.output).toContain('npm run build');
    expect(result.records).toHaveLength(2);
  });

  it('rebuilds list items and table cells without changing their delimiters', async () => {
    const markdown = '- First item\n- Second item\n\n| Name | Value |\n| --- | --- |\n| Foo | Bar |\n';
    const replacements = new Map([
      ['First item', '第一项'],
      ['Second item', '第二项'],
      ['Name', '名称'],
      ['Value', '值'],
      ['Foo', '富'],
      ['Bar', '酒'],
    ]);
    const provider: FakeProvider = {
      translate: async ({ segments }) => segments.map((segment) => ({
        id: segment.id,
        text: replacements.get(segment.source) ?? segment.source,
      })),
    };

    const result = await translateDocument(markdown, 'README.md', 'zh-CN', provider);

    expect(result.output).toContain('- 第一项');
    expect(result.output).toContain('- 第二项');
    expect(result.output).toContain('| 名称 | 值 |');
    expect(result.output).toContain('| --- | --- |');
    expect(result.output).toContain('| 富 | 酒 |');
  });
  it('does not call the provider when every segment can be reused', async () => {
    const first = await translateDocument(source, 'README.md', 'zh-CN', translatingProvider);
    const provider: FakeProvider = {
      translate: async () => {
        throw new Error('provider should not be called for a reuse-only plan');
      },
    };

    const second = await translateDocument(source, 'README.md', 'zh-CN', provider, first.manifest, first.output);

    expect(second.output).toBe(first.output);
    expect(second.records).toHaveLength(2);
  });
});

