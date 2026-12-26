import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

const providerSchema = z.object({
  type: z.enum(['openai-compatible', 'openai', 'anthropic', 'gemini', 'ollama']),
  model: z.string().min(1),
  base_url: z.string().url().optional(),
  api_key_env: z.string().min(1).optional(),
  max_attempts: z.number().int().min(1).max(10).default(3),
  retry_base_delay_ms: z.number().int().min(0).max(60000).default(500),
  max_input_characters: z.number().int().positive().optional(),
  max_output_characters: z.number().int().positive().optional(),
}).strict();

const fileSchema = z.object({
  source: z.string().min(1),
  target: z.string().min(1),
}).strict();

const translationSchema = z.object({
  incremental: z.boolean().default(true),
  preserve_code_blocks: z.boolean().default(true),
  preserve_links: z.boolean().default(true),
  preserve_html: z.boolean().default(true),
  glossary: z.string().optional(),
}).strict().default({
  incremental: true,
  preserve_code_blocks: true,
  preserve_links: true,
  preserve_html: true,
});

const outputSchema = z.object({
  mode: z.enum(['working-tree', 'commit', 'pull-request']).default('working-tree'),
  branch: z.string().min(1).optional(),
}).strict().default({ mode: 'working-tree' });

const releaseSchema = z.object({
  translate: z.boolean().default(false),
  mode: z.enum(['append', 'sections', 'files']).default('sections'),
  require_all: z.boolean().default(true),
}).strict().optional();

const configSchema = z.object({
  source_language: z.string().min(1),
  target_languages: z.array(z.string().min(1)).min(1),
  provider: providerSchema,
  files: z.array(fileSchema).min(1),
  translation: translationSchema,
  release: releaseSchema,
  output: outputSchema,
}).strict();

export type I18nConfig = {
  sourceLanguage: string;
  targetLanguages: string[];
  provider: {
    type: z.infer<typeof providerSchema>['type'];
    model: string;
    baseUrl?: string;
    apiKeyEnv?: string;
    maxAttempts: number;
    retryBaseDelayMs: number;
    maxInputCharacters?: number;
    maxOutputCharacters?: number;
  };
  files: Array<{ source: string; target: string }>;
  translation: {
    incremental: boolean;
    preserveCodeBlocks: boolean;
    preserveLinks: boolean;
    preserveHtml: boolean;
    glossary?: string;
  };
  release?: {
    translate: boolean;
    mode: 'append' | 'sections' | 'files';
    requireAll: boolean;
  };
  output: {
    mode: 'working-tree' | 'commit' | 'pull-request';
    branch?: string;
  };
};

export function parseConfig(serialized: string): I18nConfig {
  let raw: unknown;
  try {
    raw = parseYaml(serialized);
  } catch (error: unknown) {
    throw new Error(`Invalid .i18n.yml YAML: ${error instanceof Error ? error.message : String(error)}`);
  }

  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid .i18n.yml: ${details}`);
  }

  const value = result.data;
  return {
    sourceLanguage: value.source_language,
    targetLanguages: value.target_languages,
    provider: {
      type: value.provider.type,
      model: value.provider.model,
      ...(value.provider.base_url ? { baseUrl: value.provider.base_url } : {}),
      ...(value.provider.api_key_env ? { apiKeyEnv: value.provider.api_key_env } : {}),
      maxAttempts: value.provider.max_attempts,
      retryBaseDelayMs: value.provider.retry_base_delay_ms,
      ...(value.provider.max_input_characters ? { maxInputCharacters: value.provider.max_input_characters } : {}),
      ...(value.provider.max_output_characters ? { maxOutputCharacters: value.provider.max_output_characters } : {}),
    },
    files: value.files,
    translation: {
      incremental: value.translation.incremental,
      preserveCodeBlocks: value.translation.preserve_code_blocks,
      preserveLinks: value.translation.preserve_links,
      preserveHtml: value.translation.preserve_html,
      ...(value.translation.glossary ? { glossary: value.translation.glossary } : {}),
    },
    ...(value.release ? {
      release: {
        translate: value.release.translate,
        mode: value.release.mode,
        requireAll: value.release.require_all,
      },
    } : {}),
    output: {
      mode: value.output.mode,
      ...(value.output.branch ? { branch: value.output.branch } : {}),
    },
  };
}
