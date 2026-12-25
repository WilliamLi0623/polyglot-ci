import { describe, expect, it } from 'vitest';
import { publishPullRequest, type GitHubGitApi } from '../src/github/pull-request.js';

describe('publishPullRequest', () => {
  it('creates a branch commit and opens a pull request', async () => {
    const calls: string[] = [];
    const api: GitHubGitApi = {
      git: {
        getRef: async ({ ref }) => {
          calls.push(`getRef:${ref}`);
          if (ref === 'heads/bot/i18n') {
            throw Object.assign(new Error('missing'), { status: 404 });
          }
          return { data: { object: { sha: 'base-sha' } } };
        },
        createBlob: async ({ path }) => {
          calls.push(`blob:${path}`);
          return { data: { sha: 'blob-sha' } };
        },
        createTree: async ({ tree }) => {
          calls.push(`tree:${tree.length}`);
          return { data: { sha: 'tree-sha' } };
        },
        createCommit: async ({ message }) => {
          calls.push(`commit:${message}`);
          return { data: { sha: 'commit-sha' } };
        },
        createRef: async ({ ref }) => {
          calls.push(`createRef:${ref}`);
          return { data: { ref } };
        },
        updateRef: async ({ ref }) => {
          calls.push(`updateRef:${ref}`);
          return { data: { ref } };
        },
      },
      repos: {
        getCommit: async () => ({ data: { commit: { tree: { sha: 'base-tree' } } } }),
      },
      pulls: {
        list: async () => ({ data: [] }),
        create: async ({ title }) => ({ data: { number: 7, html_url: 'https://github.com/acme/demo/pull/7', title } }),
        update: async () => ({ data: { number: 7, html_url: 'https://github.com/acme/demo/pull/7', title: 'updated' } }),
      },
    };

    const result = await publishPullRequest(api, {
      owner: 'acme',
      repo: 'demo',
      base: 'main',
      branch: 'bot/i18n',
      title: 'docs: update translations',
      body: 'Generated translation update',
      commitMessage: 'docs: update translations',
      files: [{ path: 'README.ja.md', content: '# Japanese' }],
    });

    expect(result).toEqual({ number: 7, url: 'https://github.com/acme/demo/pull/7', created: true });
    expect(calls).toEqual([
      'getRef:heads/main',
      'getRef:heads/bot/i18n',
      'blob:README.ja.md',
      'tree:1',
      'commit:docs: update translations',
      'createRef:refs/heads/bot/i18n',
    ]);
  });
});
