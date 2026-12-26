import { describe, expect, it } from 'vitest';
import { parseGlossary, renderGlossaryInstruction } from '../src/core/glossary.js';
import { estimateTranslationCost } from '../src/core/cost.js';

describe('glossary', () => {
  it('parses do-not-translate terms and target-language mappings', () => {
    const glossary = parseGlossary(`
do_not_translate:
  - Polyglot CI
terms:
  zh-CN:
    localization: 本地化
    release: 发布
`);

    expect(renderGlossaryInstruction(glossary, 'zh-CN')).toContain('Polyglot CI');
    expect(renderGlossaryInstruction(glossary, 'zh-CN')).toContain('localization => 本地化');
    expect(renderGlossaryInstruction(glossary, 'ja')).not.toContain('localization =>');
  });
});

describe('estimateTranslationCost', () => {
  it('estimates input and output token cost from characters', () => {
    const result = estimateTranslationCost({
      inputCharacters: 4000,
      outputCharacters: 2000,
      targetLanguages: 2,
      charactersPerToken: 4,
      inputUsdPerMillionTokens: 1,
      outputUsdPerMillionTokens: 2,
    });

    expect(result.inputTokens).toBe(2000);
    expect(result.outputTokens).toBe(1000);
    expect(result.totalUsd).toBeCloseTo(0.004);
  });
});
