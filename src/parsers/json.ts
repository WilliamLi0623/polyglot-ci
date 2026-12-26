import { createHash } from 'node:crypto';
import { buildManifest, type ManifestRecord } from '../core/manifest.js';
import { restoreProtectedTokens, type ProtectedToken, type TranslationSegment } from '../core/markdown.js';
import { planTranslation, type TranslationManifest, type TranslationPlanEntry } from '../core/planner.js';
import type { TranslationProviderLike } from '../core/translation.js';

export type JsonSegment = TranslationSegment & {
  kind: 'json-value';
  jsonPath: string;
};

export type JsonSegmentationResult = {
  sourcePath: string;
  sourceHash: string;
  segments: JsonSegment[];
};

export type JsonTranslationResult = {
  output: string;
  plan: JsonSegmentationResult & { actions: TranslationPlanEntry[] };
  records: ManifestRecord[];
  manifest: TranslationManifest;
};

export function segmentJson(source: string, sourcePath: string): JsonSegmentationResult {
  const value: unknown = JSON.parse(source);
  const segments: JsonSegment[] = [];
  walk(value, '');
  return {
    sourcePath,
    sourceHash: hash(source),
    segments,
  };

  function walk(current: unknown, jsonPath: string): void {
    if (typeof current === 'string') {
      const protectedTokens: ProtectedToken[] = [];
      const rendered = protectPlaceholders(current, protectedTokens);
      segments.push({
        id: `${sourcePath}:json:${jsonPath || '/'}`,
        kind: 'json-value',
        jsonPath: jsonPath || '/',
        source: rendered,
        sourceHash: hash(rendered),
        protected: protectedTokens,
      });
      return;
    }
    if (Array.isArray(current)) {
      current.forEach((item, index) => walk(item, `${jsonPath}/${index}`));
      return;
    }
    if (typeof current === 'object' && current !== null) {
      for (const [key, item] of Object.entries(current)) {
        walk(item, `${jsonPath}/${escapePointer(key)}`);
      }
    }
  }
}

export async function translateJsonDocument(
  source: string,
  sourcePath: string,
  language: string,
  provider: TranslationProviderLike,
  previousManifest?: TranslationManifest,
  existingTarget?: string,
): Promise<JsonTranslationResult> {
  const sourceValue: unknown = JSON.parse(source);
  const segmentation = segmentJson(source, sourcePath);
  const actions = planTranslation(segmentation.segments, previousManifest);
  const plan = { ...segmentation, actions };
  const targetSegments = existingTarget ? segmentJson(existingTarget, sourcePath).segments : [];
  const targetById = new Map(targetSegments.map((segment) => [segment.id, segment]));
  const sourceById = new Map(segmentation.segments.map((segment) => [segment.id, segment]));
  const toTranslate = actions
    .filter((action) => action.action === 'translate')
    .map((action) => sourceById.get(action.id))
    .filter((segment): segment is JsonSegment => segment !== undefined);
  const translated = toTranslate.length === 0 ? [] : await provider.translate({ language, segments: toTranslate });
  const translatedById = new Map(translated.map((result) => [result.id, result.text]));
  const outputValue = cloneJson(sourceValue);
  const records: ManifestRecord[] = [];

  for (const action of actions) {
    if (action.action === 'delete') continue;
    const sourceSegment = sourceById.get(action.id);
    if (!sourceSegment) throw new Error(`Plan references missing JSON segment: ${action.id}`);
    if (action.action === 'conflict') throw new Error(`Human-edited JSON segment requires review: ${action.id}`);
    const targetSegment = targetById.get(action.id);
    const rawText = action.action === 'translate' ? translatedById.get(action.id) : targetSegment?.source;
    const protectedTokens = action.action === 'translate' ? sourceSegment.protected : targetSegment?.protected;
    if (rawText === undefined || protectedTokens === undefined) {
      throw new Error(`No JSON translation available for segment: ${action.id}`);
    }
    const translation = restoreProtectedTokens(rawText, protectedTokens);
    setJsonPointer(outputValue, sourceSegment.jsonPath, translation);
    records.push({
      segment: sourceSegment,
      translation,
      status: action.action === 'translate' ? 'machine' : previousManifest?.segments[action.id]?.status ?? 'machine',
    });
  }

  return {
    output: `${JSON.stringify(outputValue, null, 2)}\n`,
    plan,
    records,
    manifest: buildManifest(sourcePath, language, records),
  };
}

function protectPlaceholders(value: string, protectedTokens: ProtectedToken[]): string {
  return value.replace(/\{\{[^{}]+\}\}|\$\{[^{}]+\}|%(?:\d+\$)?[a-zA-Z]|\{[a-zA-Z_][\w.]*\}/g, (match) => {
    const token = `__POLYGLOT_TOKEN_${String(protectedTokens.length + 1).padStart(3, '0')}__`;
    protectedTokens.push({ token, value: match, kind: 'placeholder' });
    return token;
  });
}

function setJsonPointer(root: unknown, pointer: string, value: string): void {
  const parts = pointer.split('/').slice(1).map(unescapePointer);
  if (parts.length === 0) throw new Error('JSON root string translations are not supported');
  let current: any = root;
  for (const part of parts.slice(0, -1)) current = current[part];
  current[parts[parts.length - 1]!] = value;
}

function cloneJson(value: unknown): any {
  return JSON.parse(JSON.stringify(value));
}

function escapePointer(value: string): string {
  return value.replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapePointer(value: string): string {
  return value.replace(/~1/g, '/').replace(/~0/g, '~');
}

function hash(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
