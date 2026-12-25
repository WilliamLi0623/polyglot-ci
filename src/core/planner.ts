import type { TranslationSegment } from './markdown.js';

export type ManifestSegmentStatus = 'machine' | 'human' | 'locked';

export type ManifestSegment = {
  sourceHash: string;
  translationHash: string;
  status: ManifestSegmentStatus;
};

export type TranslationManifest = {
  version: 1;
  sourcePath: string;
  language: string;
  segments: Record<string, ManifestSegment>;
};

export type PlanAction = 'reuse' | 'translate' | 'conflict' | 'delete';

export type TranslationPlanEntry = {
  id: string;
  action: PlanAction;
  reason: 'source-unchanged' | 'source-changed' | 'new-segment' | 'human-edited-source-changed' | 'source-removed';
};

export function planTranslation(
  segments: TranslationSegment[],
  previousManifest?: TranslationManifest,
): TranslationPlanEntry[] {
  const previousSegments = previousManifest?.segments ?? {};

  const currentIds = new Set(segments.map((segment) => segment.id));
  const plan: TranslationPlanEntry[] = segments.map((segment) => {
    const previous = previousSegments[segment.id];
    if (!previous) {
      return { id: segment.id, action: 'translate', reason: 'new-segment' };
    }

    if (previous.sourceHash === segment.sourceHash) {
      return { id: segment.id, action: 'reuse', reason: 'source-unchanged' };
    }

    if (previous.status === 'human' || previous.status === 'locked') {
      return { id: segment.id, action: 'conflict', reason: 'human-edited-source-changed' };
    }

    return { id: segment.id, action: 'translate', reason: 'source-changed' };
  });

  for (const id of Object.keys(previousSegments)) {
    if (!currentIds.has(id)) {
      plan.push({ id, action: 'delete', reason: 'source-removed' });
    }
  }

  return plan;
}
