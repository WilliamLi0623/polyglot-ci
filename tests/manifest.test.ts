import { describe, expect, it } from 'vitest';
import { buildManifest, parseManifest, serializeManifest } from '../src/core/manifest.js';
import type { TranslationSegment } from '../src/core/markdown.js';

const sourceSegment: TranslationSegment = {
  id: 'README.md:paragraph:2',
  kind: 'paragraph',
  source: 'Introduction',
  sourceHash: 'source-hash',
  protected: [],
};

describe('translation manifest', () => {
  it('records source and translation hashes with the requested status', () => {
    const manifest = buildManifest('README.md', 'ja', [
      { segment: sourceSegment, translation: '概要', status: 'machine' },
    ]);

    expect(manifest).toEqual({
      version: 1,
      sourcePath: 'README.md',
      language: 'ja',
      segments: {
        'README.md:paragraph:2': {
          sourceHash: 'source-hash',
          translationHash: expect.stringMatching(/^[0-9a-f]{64}$/),
          status: 'machine',
        },
      },
    });
  });

  it('serializes deterministically and parses its own output', () => {
    const manifest = buildManifest('README.md', 'ja', [
      { segment: sourceSegment, translation: '概要', status: 'human' },
    ]);

    const serialized = serializeManifest(manifest);

    expect(serialized.endsWith('\n')).toBe(true);
    expect(parseManifest(serialized)).toEqual(manifest);
  });
});
