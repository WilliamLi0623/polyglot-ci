import { describe, expect, it } from 'vitest';
import { planTranslation, type TranslationManifest } from '../src/core/planner.js';
import type { TranslationSegment } from '../src/core/markdown.js';

const segment = (id: string, source: string, sourceHash: string): TranslationSegment => ({
  id,
  kind: 'paragraph',
  source,
  sourceHash,
  protected: [],
});

describe('planTranslation', () => {
  it('reuses unchanged segments and queues new or machine-edited segments', () => {
    const manifest: TranslationManifest = {
      version: 1,
      sourcePath: 'README.md',
      language: 'ja',
      segments: {
        intro: {
          sourceHash: 'intro-v1',
          translationHash: 'intro-ja',
          status: 'machine',
        },
        install: {
          sourceHash: 'install-v1',
          translationHash: 'install-ja',
          status: 'machine',
        },
      },
    };

    const plan = planTranslation([
      segment('intro', 'Introduction', 'intro-v1'),
      segment('install', 'Installation v2', 'install-v2'),
      segment('new', 'New feature', 'new-v1'),
    ], manifest);

    expect(plan).toEqual([
      { id: 'intro', action: 'reuse', reason: 'source-unchanged' },
      { id: 'install', action: 'translate', reason: 'source-changed' },
      { id: 'new', action: 'translate', reason: 'new-segment' },
    ]);
  });

  it('reports a conflict when a human-edited translation meets a changed source', () => {
    const manifest: TranslationManifest = {
      version: 1,
      sourcePath: 'README.md',
      language: 'zh-CN',
      segments: {
        install: {
          sourceHash: 'install-v1',
          translationHash: 'human-translation',
          status: 'human',
        },
      },
    };

    const plan = planTranslation([segment('install', 'Installation v2', 'install-v2')], manifest);

    expect(plan).toEqual([
      { id: 'install', action: 'conflict', reason: 'human-edited-source-changed' },
    ]);
  });

  it('marks manifest segments that no longer exist in the source as deleted', () => {
    const manifest: TranslationManifest = {
      version: 1,
      sourcePath: 'README.md',
      language: 'ja',
      segments: {
        intro: {
          sourceHash: 'intro-v1',
          translationHash: 'intro-ja',
          status: 'machine',
        },
        removed: {
          sourceHash: 'removed-v1',
          translationHash: 'removed-ja',
          status: 'machine',
        },
      },
    };

    expect(planTranslation([segment('intro', 'Introduction', 'intro-v1')], manifest)).toEqual([
      { id: 'intro', action: 'reuse', reason: 'source-unchanged' },
      { id: 'removed', action: 'delete', reason: 'source-removed' },
    ]);
  });
});
