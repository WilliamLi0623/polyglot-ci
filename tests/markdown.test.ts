import { describe, expect, it } from 'vitest';
import { restoreProtectedTokens, segmentMarkdown } from '../src/core/markdown.js';

describe('segmentMarkdown', () => {
  it('segments translatable blocks while protecting code and link destinations', () => {
    const source = [
      '# Install',
      '',
      'Run `npm install` and read [the guide](docs/install.md).',
      '',
      '```bash',
      'npm run build',
      '```',
    ].join('\n');

    const result = segmentMarkdown(source, 'README.md');

    expect(result.segments.map((segment) => segment.kind)).toEqual(['heading', 'paragraph']);
    expect(result.segments[1]?.source).toContain('__POLYGLOT_TOKEN_');
    expect(result.segments[1]?.protected).toEqual([
      { token: '__POLYGLOT_TOKEN_001__', value: 'npm install', kind: 'inline-code' },
      { token: '__POLYGLOT_TOKEN_002__', value: 'docs/install.md', kind: 'link-destination' },
    ]);
    expect(result.segments.some((segment) => segment.source.includes('npm run build'))).toBe(false);
  });

  it('restores protected values after a translated segment is returned', () => {
    const result = segmentMarkdown('Run `npm install` and read [the guide](docs/install.md).', 'README.md');
    const segment = result.segments[0];

    expect(segment).toBeDefined();
    expect(restoreProtectedTokens('执行 __POLYGLOT_TOKEN_001__ 并阅读 [指南](__POLYGLOT_TOKEN_002__)。', segment?.protected ?? [])).toBe(
      '执行 `npm install` 并阅读 [指南](docs/install.md)。',
    );
  });

  it('keeps an existing paragraph ID when a sibling paragraph is inserted', () => {
    const before = segmentMarkdown('# Install\n\nRun the installer.\n', 'README.md');
    const after = segmentMarkdown('# Install\n\nRead the warning.\n\nRun the installer.\n', 'README.md');

    const beforeRun = before.segments.find((segment) => segment.source === 'Run the installer.');
    const afterRun = after.segments.find((segment) => segment.source === 'Run the installer.');

    expect(beforeRun?.id).toBe(afterRun?.id);
  });

  it('segments list paragraphs and table cells', () => {
    const result = segmentMarkdown('- First item\n- Second item\n\n| Name | Value |\n| --- | --- |\n| Foo | Bar |\n', 'README.md');

    expect(result.segments.map((segment) => segment.kind)).toEqual([
      'paragraph',
      'paragraph',
      'table-cell',
      'table-cell',
      'table-cell',
      'table-cell',
    ]);
  });

  it('protects MDX expressions and JSX nodes as opaque tokens', () => {
    const result = segmentMarkdown('Use {userName} with <Badge />.', 'docs/page.mdx');
    const segment = result.segments[0];

    expect(segment?.source).toContain('__POLYGLOT_TOKEN_001__');
    expect(segment?.source).toContain('__POLYGLOT_TOKEN_002__');
    expect(segment?.protected).toEqual([
      { token: '__POLYGLOT_TOKEN_001__', value: '{userName}', kind: 'mdx-expression' },
      { token: '__POLYGLOT_TOKEN_002__', value: '<Badge />', kind: 'mdx-jsx' },
    ]);
  });
});
