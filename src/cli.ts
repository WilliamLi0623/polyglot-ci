import { readFile, writeFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPlan } from './core/engine.js';
import { parseConfig } from './core/config.js';
import { parseGlossary, renderGlossaryInstruction } from './core/glossary.js';
import { estimateTranslationCost } from './core/cost.js';
import { segmentJson, translateJsonDocument } from './parsers/json.js';
import { parseManifest, serializeManifest } from './core/manifest.js';
import { translateDocument } from './core/translation.js';
import { planTranslation } from './core/planner.js';
import type { TranslationManifest } from './core/planner.js';
import type { TranslationPlan } from './core/engine.js';
import { createProvider, type ProviderFactoryConfig } from './providers/factory.js';

export function formatPlanResult(plan: TranslationPlan, language: string): string {
  return `${JSON.stringify({
    language,
    sourcePath: plan.sourcePath,
    sourceHash: plan.sourceHash,
    actions: plan.actions,
    segments: plan.segments,
  }, null, 2)}\n`;
}

export function parsePlanArguments(argv: string[]): {
  command: string | undefined;
  sourcePath: string | undefined;
  options: string[];
} {
  const [command, ...rest] = argv;
  const hasSourcePath = rest[0] !== undefined && !rest[0].startsWith('--');
  return {
    command,
    sourcePath: hasSourcePath ? rest[0] : undefined,
    options: hasSourcePath ? rest.slice(1) : rest,
  };
}

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<number> {
  const { command, sourcePath: explicitSourcePath, options } = parsePlanArguments(argv);
  if (command === 'translate') {
    return runTranslate(explicitSourcePath, options);
  }
  if (command === 'estimate') {
    return runEstimate(options);
  }
  if (command !== 'plan') {
    console.error('Usage: polyglot-ci plan [markdown-file] [--config <path>] [--language <code>] [--manifest <path>]');
    return 2;
  }

  const configPath = readOption(options, '--config');
  const config = configPath ? parseConfig(await readFile(configPath, 'utf8')) : undefined;
  const sourcePath = explicitSourcePath ?? config?.files[0]?.source;
  if (!sourcePath) {
    console.error('A Markdown source file or a config with at least one file mapping is required');
    return 2;
  }
  const language = readOption(options, '--language') ?? config?.targetLanguages[0] ?? 'und';
  const manifestPath = readOption(options, '--manifest');
  const source = await readFile(sourcePath, 'utf8');
  const canonicalSourcePath = relative(process.cwd(), resolve(sourcePath)).split(sep).join('/');
  const previousManifest = manifestPath ? parseManifest(await readFile(manifestPath, 'utf8')) : undefined;
  const format = readOption(options, '--format') ?? (sourcePath.toLowerCase().endsWith('.json') ? 'json' : 'markdown');
  const plan = format === 'json'
    ? (() => {
      const segmentation = segmentJson(source, canonicalSourcePath);
      return { ...segmentation, actions: planTranslation(segmentation.segments, previousManifest) };
    })()
    : createPlan(source, canonicalSourcePath, previousManifest);
  process.stdout.write(formatPlanResult(plan, language));
  return 0;
}

function runEstimate(options: string[]): number {
  const inputCharacters = readNumberOption(options, '--input-characters');
  const outputCharacters = readNumberOption(options, '--output-characters');
  const targetLanguages = readNumberOption(options, '--target-languages') ?? 1;
  const inputRate = readNumberOption(options, '--input-rate');
  const outputRate = readNumberOption(options, '--output-rate');
  if (inputCharacters === undefined || outputCharacters === undefined || inputRate === undefined || outputRate === undefined) {
    console.error('estimate requires --input-characters, --output-characters, --input-rate, and --output-rate');
    return 2;
  }
  process.stdout.write(`${JSON.stringify(estimateTranslationCost({
    inputCharacters,
    outputCharacters,
    targetLanguages,
    inputUsdPerMillionTokens: inputRate,
    outputUsdPerMillionTokens: outputRate,
  }), null, 2)}\n`);
  return 0;
}

async function runTranslate(explicitSourcePath: string | undefined, options: string[]): Promise<number> {
  const configPath = readOption(options, '--config');
  const config = configPath ? parseConfig(await readFile(configPath, 'utf8')) : undefined;
  const sourcePath = explicitSourcePath ?? config?.files[0]?.source;
  const targetPath = readOption(options, '--target');
  if (!sourcePath || !targetPath) {
    console.error('translate requires a source file and --target <path>');
    return 2;
  }

  const language = readOption(options, '--language') ?? config?.targetLanguages[0] ?? 'und';
  const model = readOption(options, '--model') ?? config?.provider.model;
  if (!model) {
    console.error('translate requires --model or provider.model in the config');
    return 2;
  }
  const providerType = (readOption(options, '--provider') ?? config?.provider.type ?? 'openai-compatible') as ProviderFactoryConfig['type'];

  const source = await readFile(sourcePath, 'utf8');
  const canonicalSourcePath = relative(process.cwd(), resolve(sourcePath)).split(sep).join('/');
  const manifestPath = readOption(options, '--manifest');
  const previousManifest = manifestPath ? parseManifest(await readFile(manifestPath, 'utf8')) : undefined;
  const existingTarget = await readOptionalFile(targetPath);
  const glossary = config?.translation.glossary
    ? renderGlossaryInstruction(parseGlossary(await readFile(config.translation.glossary, 'utf8')), language)
    : undefined;
  const apiKeyEnv = readOption(options, '--api-key-env') ?? config?.provider.apiKeyEnv;
  const baseUrl = readOption(options, '--base-url') ?? config?.provider.baseUrl ?? 'https://api.openai.com/v1';
  const provider = createProvider({
    type: providerType,
    baseUrl,
    model,
    ...(apiKeyEnv ? { apiKeyEnv } : {}),
    ...(config?.provider.maxAttempts ? { maxAttempts: config.provider.maxAttempts } : {}),
    ...(config?.provider.retryBaseDelayMs !== undefined ? { retryBaseDelayMs: config.provider.retryBaseDelayMs } : {}),
    ...(config?.provider.maxInputCharacters ? { maxInputCharacters: config.provider.maxInputCharacters } : {}),
    ...(config?.provider.maxOutputCharacters ? { maxOutputCharacters: config.provider.maxOutputCharacters } : {}),
  });
  const format = readOption(options, '--format') ?? (sourcePath.toLowerCase().endsWith('.json') ? 'json' : 'markdown');
  const result = format === 'json'
    ? await translateJsonDocument(source, canonicalSourcePath, language, provider, previousManifest, existingTarget)
    : await translateDocument(source, canonicalSourcePath, language, provider, previousManifest, existingTarget, glossary ? { glossary } : undefined);

  await writeFile(targetPath, result.output, 'utf8');
  if (manifestPath) {
    await writeFile(manifestPath, serializeManifest(result.manifest), 'utf8');
  }
  process.stdout.write(`${JSON.stringify({
    targetPath,
    manifestPath,
    actions: result.plan.actions,
  }, null, 2)}\n`);
  return 0;
}

async function readOptionalFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error: unknown) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

function readOption(options: string[], name: string): string | undefined {
  const index = options.indexOf(name);
  return index >= 0 ? options[index + 1] : undefined;
}

function readNumberOption(options: string[], name: string): number | undefined {
  const value = readOption(options, name);
  if (value === undefined) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli().then((code) => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

export type { TranslationManifest };
