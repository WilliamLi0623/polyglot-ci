import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/core/config.js';

describe('parseConfig', () => {
  it('normalizes the repository i18n configuration', () => {
    const config = parseConfig(`
source_language: en
target_languages:
  - ja
  - zh-CN
provider:
  type: openai-compatible
  model: test-model
  base_url: https://example.test/v1
files:
  - source: README.md
    target: README.{lang}.md
translation:
  incremental: true
  preserve_code_blocks: true
output:
  mode: pull-request
  branch: bot/i18n
`);

    expect(config).toMatchObject({
      sourceLanguage: 'en',
      targetLanguages: ['ja', 'zh-CN'],
      provider: {
        type: 'openai-compatible',
        model: 'test-model',
        baseUrl: 'https://example.test/v1',
      },
      files: [{ source: 'README.md', target: 'README.{lang}.md' }],
      translation: {
        incremental: true,
        preserveCodeBlocks: true,
      },
      output: {
        mode: 'pull-request',
        branch: 'bot/i18n',
      },
    });
  });

  it('rejects a configuration without target languages', () => {
    expect(() => parseConfig(`
source_language: en
provider:
  type: openai-compatible
  model: test-model
files:
  - source: README.md
    target: README.{lang}.md
`)).toThrow(/target_languages/);
  });
});
