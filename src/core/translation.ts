import { buildManifest, type ManifestRecord } from './manifest.js';
import {
  restoreProtectedTokens,
  type ProtectedToken,
  type TranslationSegment,
} from './markdown.js';
import { createPlan, type TranslationPlan } from './engine.js';
import type { TranslationManifest } from './planner.js';

export type TranslationProviderLike = {
  translate(batch: {
    language: string;
    segments: TranslationSegment[];
    glossary?: string;
  }): Promise<Array<{ id: string; text: string }>>;
};

export type TranslationDocumentResult = {
  output: string;
  plan: TranslationPlan;
  records: ManifestRecord[];
  manifest: TranslationManifest;
};

export async function translateDocument(
  source: string,
  sourcePath: string,
  language: string,
  provider: TranslationProviderLike,
  previousManifest?: TranslationManifest,
  existingTarget?: string,
  options?: { glossary?: string },
): Promise<TranslationDocumentResult> {
  const plan = createPlan(source, sourcePath, previousManifest);
  const sourceById = new Map(plan.segments.map((segment) => [segment.id, segment]));
  const targetSegments = alignTargetSegments(existingTarget, sourcePath, plan.segments, previousManifest);
  const toTranslate = plan.actions
    .filter((action) => action.action === 'translate')
    .map((action) => sourceById.get(action.id))
    .filter((segment): segment is TranslationSegment => segment !== undefined);
  const translated = toTranslate.length === 0
    ? []
    : await provider.translate({
      language,
      segments: toTranslate,
      ...(options?.glossary ? { glossary: options.glossary } : {}),
    });
  const translatedById = new Map(translated.map((result) => [result.id, result.text]));
  const replacements = new Map<string, { text: string; protected: ProtectedToken[] }>();
  const records: ManifestRecord[] = [];

  for (const action of plan.actions) {
    if (action.action === 'delete') {
      continue;
    }
    const sourceSegment = sourceById.get(action.id);
    if (!sourceSegment) {
      throw new Error(`Plan references missing source segment: ${action.id}`);
    }

    if (action.action === 'conflict') {
      throw new Error(`Human-edited segment requires review before source update: ${action.id}`);
    }

    const targetSegment = targetSegments.get(action.id);
    const rawText = action.action === 'translate'
      ? translatedById.get(action.id)
      : targetSegment?.source;
    const protectedTokens = action.action === 'translate'
      ? sourceSegment.protected
      : targetSegment?.protected;
    if (rawText === undefined || protectedTokens === undefined) {
      throw new Error(`No translation available for segment: ${action.id}`);
    }

    replacements.set(action.id, { text: rawText, protected: protectedTokens });
    records.push({
      segment: sourceSegment,
      translation: restoreProtectedTokens(rawText, protectedTokens),
      status: action.action === 'translate'
        ? 'machine'
        : previousManifest?.segments[action.id]?.status ?? 'machine',
    });
  }

  const output = renderTranslatedMarkdown(source, plan.segments, replacements);
  return {
    output,
    plan,
    records,
    manifest: buildManifest(sourcePath, language, records),
  };
}

function segmentTarget(target: string, sourcePath: string): TranslationSegment[] {
  return createPlan(target, sourcePath).segments;
}

function alignTargetSegments(
  existingTarget: string | undefined,
  sourcePath: string,
  sourceSegments: TranslationSegment[],
  previousManifest: TranslationManifest | undefined,
): Map<string, TranslationSegment> {
  if (existingTarget === undefined) {
    return new Map();
  }

  const targetSegments = segmentTarget(existingTarget, sourcePath);
  const expectedIds = previousManifest
    ? Object.keys(previousManifest.segments)
    : sourceSegments.map((segment) => segment.id);
  return new Map(targetSegments.map((segment, index) => [expectedIds[index] ?? segment.id, segment]));
}

function renderTranslatedMarkdown(
  source: string,
  segments: TranslationSegment[],
  replacements: Map<string, { text: string; protected: ProtectedToken[] }>,
): string {
  const edits = segments
    .map((segment) => {
      const replacement = replacements.get(segment.id);
      if (!replacement || segment.startOffset === undefined || segment.endOffset === undefined) {
        return undefined;
      }
      return {
        start: segment.startOffset,
        end: segment.endOffset,
        value: `${segment.prefix ?? ''}${restoreProtectedTokens(replacement.text, replacement.protected)}${segment.suffix ?? ''}`,
      };
    })
    .filter((edit): edit is { start: number; end: number; value: string } => edit !== undefined)
    .sort((left, right) => right.start - left.start);

  let output = source;
  for (const edit of edits) {
    output = `${output.slice(0, edit.start)}${edit.value}${output.slice(edit.end)}`;
  }
  return output;
}
