import { segmentMarkdown, type SegmentationResult } from './markdown.js';
import { planTranslation, type TranslationManifest, type TranslationPlanEntry } from './planner.js';

export type TranslationPlan = SegmentationResult & {
  actions: TranslationPlanEntry[];
};

export function createPlan(
  source: string,
  sourcePath: string,
  previousManifest?: TranslationManifest,
): TranslationPlan {
  const segmentation = segmentMarkdown(source, sourcePath);
  return {
    ...segmentation,
    actions: planTranslation(segmentation.segments, previousManifest),
  };
}
