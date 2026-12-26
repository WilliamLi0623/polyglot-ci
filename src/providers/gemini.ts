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

export type GeminiProviderOptions = RetryOptions & {
  baseUrl: string;
  apiKey: string;
  model: string;
  maxInputCharacters?: number;
  maxOutputCharacters?: number;
  fetchImpl?: typeof fetch;
};

export class GeminiProvider {
  private readonly options: GeminiProviderOptions;

  public constructor(options: GeminiProviderOptions) {
    this.options = options;
  }

  public async translate(batch: { language: string; segments: TranslationSegment[]; glossary?: string }): Promise<TranslationResult[]> {
    const payload = {
      systemInstruction: { parts: [{ text: `${TRANSLATION_SYSTEM_PROMPT}${batch.glossary ? `\n\n${batch.glossary}` : ''}` }] },
      contents: [{
        role: 'user',
        parts: [{ text: JSON.stringify({
          targetLanguage: batch.language,
          segments: batch.segments.map((segment) => ({ id: segment.id, source: segment.source })),
        }) }],
      }],
      generationConfig: { responseMimeType: 'application/json' },
    };
    this.checkInputBudget(payload);
    const response = await fetchWithRetry(
      this.options.fetchImpl ?? globalThis.fetch,
      `${this.options.baseUrl.replace(/\/$/, '')}/models/${encodeURIComponent(this.options.model)}:generateContent?key=${encodeURIComponent(this.options.apiKey)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      },
      this.options,
    );
    if (!response.ok) {
      throw new Error(`Gemini returned HTTP ${response.status}`);
    }
    const data: unknown = await response.json();
    const content = extractGeminiText(data);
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

function extractGeminiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.candidates) || !isRecord(payload.candidates[0])) {
    throw new Error('Gemini response has no candidates');
  }
  const content = payload.candidates[0].content;
  if (!isRecord(content) || !Array.isArray(content.parts)) {
    throw new Error('Gemini response has no content parts');
  }
  const text = content.parts.filter(isRecord).filter((part) => typeof part.text === 'string').map((part) => part.text).join('');
  if (!text) {
    throw new Error('Gemini response has no text content');
  }
  return text;
}
