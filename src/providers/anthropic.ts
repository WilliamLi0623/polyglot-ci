import type { TranslationSegment } from '../core/markdown.js';
import {
  fetchWithRetry,
  isRecord,
  parseTranslationContent,
  TRANSLATION_SYSTEM_PROMPT,
  validateResults,
  type RetryOptions,
  type TranslationResult,
} from './common.js';

export type AnthropicProviderOptions = RetryOptions & {
  baseUrl: string;
  apiKey: string;
  model: string;
  maxInputCharacters?: number;
  maxOutputCharacters?: number;
  fetchImpl?: typeof fetch;
};

export class AnthropicProvider {
  private readonly options: AnthropicProviderOptions;

  public constructor(options: AnthropicProviderOptions) {
    this.options = options;
  }

  public async translate(batch: { language: string; segments: TranslationSegment[]; glossary?: string }): Promise<TranslationResult[]> {
    const payload = {
      model: this.options.model,
      max_tokens: 4096,
      system: `${TRANSLATION_SYSTEM_PROMPT}${batch.glossary ? `\n\n${batch.glossary}` : ''}`,
      messages: [{
        role: 'user',
        content: JSON.stringify({
          targetLanguage: batch.language,
          segments: batch.segments.map((segment) => ({ id: segment.id, source: segment.source })),
        }),
      }],
    };
    this.checkInputBudget(payload);
    const response = await fetchWithRetry(
      this.options.fetchImpl ?? globalThis.fetch,
      `${this.options.baseUrl.replace(/\/$/, '')}/v1/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
          'x-api-key': this.options.apiKey,
        },
        body: JSON.stringify(payload),
      },
      this.options,
    );
    if (!response.ok) {
      throw new Error(`Anthropic returned HTTP ${response.status}`);
    }
    const data: unknown = await response.json();
    const content = extractAnthropicText(data);
    this.checkOutputBudget(content);
    const results = parseTranslationContent(content);
    validateResults(batch.segments, results);
    return results;
  }

  private checkInputBudget(payload: unknown): void {
    if (this.options.maxInputCharacters !== undefined) {
      const size = JSON.stringify(payload).length;
      if (size > this.options.maxInputCharacters) {
        throw new Error(`Translation input budget exceeded: ${size} > ${this.options.maxInputCharacters} characters`);
      }
    }
  }

  private checkOutputBudget(content: string): void {
    if (this.options.maxOutputCharacters !== undefined && content.length > this.options.maxOutputCharacters) {
      throw new Error(`Translation output budget exceeded: ${content.length} > ${this.options.maxOutputCharacters} characters`);
    }
  }
}

function extractAnthropicText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.content)) {
    throw new Error('Anthropic response has no content blocks');
  }
  const text = payload.content
    .filter(isRecord)
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('');
  if (!text) {
    throw new Error('Anthropic response has no text content');
  }
  return text;
}
