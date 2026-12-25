import { createHash } from 'node:crypto';
import type { TranslationSegment } from './markdown.js';
import type { ManifestSegmentStatus, TranslationManifest } from './planner.js';

export type ManifestRecord = {
  segment: TranslationSegment;
  translation: string;
  status: ManifestSegmentStatus;
};

export function buildManifest(
  sourcePath: string,
  language: string,
  records: ManifestRecord[],
): TranslationManifest {
  const segments: TranslationManifest['segments'] = {};
  for (const record of records) {
    segments[record.segment.id] = {
      sourceHash: record.segment.sourceHash,
      translationHash: hashText(record.translation),
      status: record.status,
    };
  }

  return {
    version: 1,
    sourcePath,
    language,
    segments,
  };
}

export function serializeManifest(manifest: TranslationManifest): string {
  const orderedSegments = Object.fromEntries(
    Object.entries(manifest.segments).sort(([left], [right]) => left.localeCompare(right)),
  );

  return `${JSON.stringify({ ...manifest, segments: orderedSegments }, null, 2)}\n`;
}

export function parseManifest(serialized: string): TranslationManifest {
  const value: unknown = JSON.parse(serialized);
  if (!isRecord(value) || value.version !== 1 || typeof value.sourcePath !== 'string' || typeof value.language !== 'string' || !isRecord(value.segments)) {
    throw new Error('Invalid translation manifest');
  }

  const segments: TranslationManifest['segments'] = {};
  for (const [id, segment] of Object.entries(value.segments)) {
    if (!isRecord(segment) || typeof segment.sourceHash !== 'string' || typeof segment.translationHash !== 'string' || !isStatus(segment.status)) {
      throw new Error(`Invalid translation manifest segment: ${id}`);
    }
    segments[id] = {
      sourceHash: segment.sourceHash,
      translationHash: segment.translationHash,
      status: segment.status,
    };
  }

  return {
    version: 1,
    sourcePath: value.sourcePath,
    language: value.language,
    segments,
  };
}

function hashText(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStatus(value: unknown): value is ManifestSegmentStatus {
  return value === 'machine' || value === 'human' || value === 'locked';
}
