import { describe, expect, it } from 'vitest';
import { updateReleaseBody, type GitHubReleaseApi } from '../src/github/release.js';

describe('updateReleaseBody', () => {
  it('updates a release only when the assembled body changes', async () => {
    const calls: string[] = [];
    let body = 'Release body';
    const api: GitHubReleaseApi = {
      repos: {
        getRelease: async () => ({ data: { body, name: 'v1.0.0' } }),
        updateRelease: async ({ body: nextBody }) => {
          body = nextBody;
          calls.push(nextBody);
          return { data: { id: 9, html_url: 'https://github.com/acme/demo/releases/tag/v1.0.0', body: nextBody } };
        },
      },
    };

    const first = await updateReleaseBody(api, {
      owner: 'acme',
      repo: 'demo',
      releaseId: 9,
      sections: [{ language: 'ja', heading: '日本語', content: '更新内容。' }],
    });
    const second = await updateReleaseBody(api, {
      owner: 'acme',
      repo: 'demo',
      releaseId: 9,
      sections: [{ language: 'ja', heading: '日本語', content: '更新内容。' }],
    });

    expect(first.updated).toBe(true);
    expect(second.updated).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('更新内容。');
  });
});
