import * as core from '@actions/core';
import * as github from '@actions/github';
import { readFile, writeFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { createPlan } from './core/engine.js';
import { parseConfig } from './core/config.js';
import { parseGlossary, renderGlossaryInstruction } from './core/glossary.js';
import { parseManifest, serializeManifest } from './core/manifest.js';
import { planTranslation } from './core/planner.js';
import { translateDocument } from './core/translation.js';
import { createProvider, type ProviderFactoryConfig } from './providers/factory.js';
import { publishPullRequest, type GitHubGitApi } from './github/pull-request.js';
import { updateReleaseBody, type GitHubReleaseApi } from './github/release.js';
import type { ReleaseSection } from './release/release-notes.js';
import { segmentJson, translateJsonDocument } from './parsers/json.js';

async function run(): Promise<void> {
  const mode = core.getInput('mode') || 'plan';
  if (mode === 'release') {
    await runReleaseMode();
    return;
  }
  if (mode !== 'plan' && mode !== 'translate') {
    throw new Error(`Unsupported mode: ${mode}. Supported modes are plan, translate, and release.`);
  }

  const sourcePath = core.getInput('source', { required: true });
  const configPath = core.getInput('config');
  const config = configPath ? parseConfig(await readFile(configPath, 'utf8')) : undefined;
  const language = core.getInput('language') || config?.targetLanguages[0] || 'und';
  const manifestPath = core.getInput('manifest');
  const source = await readFile(sourcePath, 'utf8');
  const canonicalSourcePath = relative(process.cwd(), resolve(sourcePath)).split(sep).join('/');
  const serializedManifest = manifestPath ? await readOptionalFile(manifestPath) : undefined;
  const previousManifest = serializedManifest ? parseManifest(serializedManifest) : undefined;
  const format = core.getInput('format') || (sourcePath.toLowerCase().endsWith('.json') ? 'json' : 'markdown');
  const plan = format === 'json'
    ? (() => {
      const segmentation = segmentJson(source, canonicalSourcePath);
      return { ...segmentation, actions: planTranslation(segmentation.segments, previousManifest) };
    })()
    : createPlan(source, canonicalSourcePath, previousManifest);
  let outputTarget: string | undefined;
  let manifestOutput: string | undefined;
  let pullRequest: { number: number; url: string; created: boolean } | undefined;

  if (mode === 'translate') {
    const targetPath = core.getInput('target', { required: true });
    const model = core.getInput('model') || config?.provider.model;
    if (!model) {
      throw new Error('translate mode requires model input or provider.model in config');
    }
    const providerType = (config?.provider.type || 'openai-compatible') as ProviderFactoryConfig['type'];
    const existingTarget = await readOptionalFile(targetPath);
    const glossary = config?.translation.glossary
      ? renderGlossaryInstruction(parseGlossary(await readFile(config.translation.glossary, 'utf8')), language)
      : undefined;
    const baseUrl = core.getInput('base-url') || config?.provider.baseUrl || 'https://api.openai.com/v1';
    const apiKeyEnv = core.getInput('api-key-env') || config?.provider.apiKeyEnv;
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
    const result = format === 'json'
      ? await translateJsonDocument(source, canonicalSourcePath, language, provider, previousManifest, existingTarget)
      : await translateDocument(source, canonicalSourcePath, language, provider, previousManifest, existingTarget, glossary ? { glossary } : undefined);
    await writeFile(targetPath, result.output, 'utf8');
    if (manifestPath) {
      manifestOutput = serializeManifest(result.manifest);
      await writeFile(manifestPath, manifestOutput, 'utf8');
    }
    outputTarget = targetPath;

    const outputMode = core.getInput('output-mode') || config?.output.mode || 'working-tree';
    if (outputMode === 'pull-request') {
      const token = core.getInput('github-token', { required: true });
      const branch = core.getInput('branch') || config?.output.branch || 'bot/i18n';
      const base = core.getInput('base-branch') || getDefaultBranch();
      const octokit = github.getOctokit(token).rest;
      const api: GitHubGitApi = {
        git: {
          getRef: (input) => octokit.git.getRef(input),
          createBlob: ({ path: _path, ...input }) => octokit.git.createBlob(input),
          createTree: (input) => octokit.git.createTree(input),
          createCommit: (input) => octokit.git.createCommit(input),
          createRef: (input) => octokit.git.createRef(input),
          updateRef: (input) => octokit.git.updateRef(input),
        },
        repos: {
          getCommit: (input) => octokit.repos.getCommit({ owner: input.owner, repo: input.repo, ref: input.commit_sha }),
        },
        pulls: {
          list: (input) => octokit.pulls.list(input),
          create: (input) => octokit.pulls.create(input),
          update: (input) => octokit.pulls.update(input),
        },
      };
      const files = [{ path: targetPath, content: result.output }];
      if (manifestPath && manifestOutput) {
        files.push({ path: manifestPath, content: manifestOutput });
      }
      pullRequest = await publishPullRequest(api, {
        owner: github.context.repo.owner,
        repo: github.context.repo.repo,
        base,
        branch,
        title: core.getInput('pr-title') || `docs: update ${language} translations`,
        body: core.getInput('pr-body') || 'Generated by Polyglot CI.',
        commitMessage: `docs: update ${language} translations`,
        files,
      });
    } else if (outputMode !== 'working-tree') {
      throw new Error(`Output mode ${outputMode} is not wired into the Action yet`);
    }
  }

  const planJson = JSON.stringify({
    language,
    sourcePath: plan.sourcePath,
    sourceHash: plan.sourceHash,
    actions: plan.actions,
    segments: plan.segments,
  });
  const translateCount = plan.actions.filter((action) => action.action === 'translate').length;
  const conflictCount = plan.actions.filter((action) => action.action === 'conflict').length;

  core.setOutput('plan', planJson);
  core.setOutput('translate-count', String(translateCount));
  core.setOutput('conflict-count', String(conflictCount));
  if (outputTarget) {
    core.setOutput('target', outputTarget);
  }
  if (manifestOutput) {
    core.setOutput('manifest', manifestOutput);
  }
  if (pullRequest) {
    core.setOutput('pull-request-number', String(pullRequest.number));
    core.setOutput('pull-request-url', pullRequest.url);
  }
  await core.summary
    .addHeading(`Polyglot CI ${mode}`)
    .addTable([
      [{ data: 'Source', header: true }, { data: plan.sourcePath }],
      [{ data: 'Language', header: true }, { data: language }],
      [{ data: 'Segments', header: true }, { data: String(plan.segments.length) }],
      [{ data: 'To translate', header: true }, { data: String(translateCount) }],
      [{ data: 'Conflicts', header: true }, { data: String(conflictCount) }],
      ...(pullRequest ? [[{ data: 'Pull Request', header: true }, { data: pullRequest.url }]] : []),
    ])
    .write();
}

async function runReleaseMode(): Promise<void> {
  const token = core.getInput('github-token', { required: true });
  const sectionsPath = core.getInput('release-sections', { required: true });
  const releaseIdInput = core.getInput('release-id');
  const releaseId = releaseIdInput ? Number(releaseIdInput) : getReleaseIdFromContext();
  if (releaseId === undefined || !Number.isInteger(releaseId) || releaseId <= 0) {
    throw new Error('release mode requires a positive release-id or a release event payload');
  }
  const validReleaseId = releaseId as number;
  const parsed: unknown = JSON.parse(await readFile(sectionsPath, 'utf8'));
  if (!Array.isArray(parsed) || parsed.some((section) => !isReleaseSection(section))) {
    throw new Error('release-sections must be a JSON array of language, heading, and content objects');
  }
  const octokit = github.getOctokit(token).rest;
  const api: GitHubReleaseApi = {
    repos: {
      getRelease: (input) => octokit.repos.getRelease(input),
      updateRelease: (input) => octokit.repos.updateRelease(input),
    },
  };
  const result = await updateReleaseBody(api, {
    owner: github.context.repo.owner,
    repo: github.context.repo.repo,
    releaseId: validReleaseId,
    sections: parsed,
  });
  core.setOutput('release-updated', String(result.updated));
  if (result.url) {
    core.setOutput('release-url', result.url);
  }
  await core.summary
    .addHeading('Polyglot CI release')
    .addTable([
      [{ data: 'Updated', header: true }, { data: String(result.updated) }],
      [{ data: 'Release URL', header: true }, { data: result.url ?? 'unchanged' }],
    ])
    .write();
}

function getDefaultBranch(): string {
  const repository = github.context.payload.repository;
  return typeof repository === 'object' && repository !== null && 'default_branch' in repository && typeof repository.default_branch === 'string'
    ? repository.default_branch
    : 'main';
}

function getReleaseIdFromContext(): number | undefined {
  const release = github.context.payload.release;
  if (typeof release === 'object' && release !== null && 'id' in release && typeof release.id === 'number') {
    return release.id;
  }
  return undefined;
}

function isReleaseSection(value: unknown): value is ReleaseSection {
  return typeof value === 'object'
    && value !== null
    && 'language' in value
    && 'heading' in value
    && 'content' in value
    && typeof value.language === 'string'
    && typeof value.heading === 'string'
    && typeof value.content === 'string';
}

async function readOptionalFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error: unknown) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
