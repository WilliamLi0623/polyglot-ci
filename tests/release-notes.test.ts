import { describe, expect, it } from 'vitest';
import { upsertReleaseSections } from '../src/release/release-notes.js';

describe('upsertReleaseSections', () => {
  it('appends managed locale sections while preserving the source body', () => {
    const body = upsertReleaseSections('## Changes\n\n- Added feature', [
      { language: 'ja', heading: '日本語', content: '機能を追加しました。' },
      { language: 'zh-CN', heading: '简体中文', content: '新增功能。' },
    ]);

    expect(body).toContain('## Changes\n\n- Added feature');
    expect(body).toContain('<!-- polyglot-ci:ja:start -->');
    expect(body).toContain('# 日本語\n\n機能を追加しました。');
    expect(body).toContain('<!-- polyglot-ci:zh-CN:end -->');
  });

  it('replaces an existing managed section without duplicating it', () => {
    const first = upsertReleaseSections('Release body', [
      { language: 'ja', heading: '日本語', content: '初回翻訳。' },
    ]);
    const second = upsertReleaseSections(first, [
      { language: 'ja', heading: '日本語', content: '更新后的翻译。' },
    ]);

    expect(second).toContain('更新后的翻译。');
    expect(second).not.toContain('初回翻译。');
    expect(second.match(/polyglot-ci:ja:start/g)?.length).toBe(1);
  });
});
