import { upsertReleaseSections, type ReleaseSection } from '../release/release-notes.js';

export type GitHubReleaseApi = {
  repos: {
    getRelease(input: { owner: string; repo: string; release_id: number }): Promise<{
      data: { body?: string | null; name?: string | null };
    }>;
    updateRelease(input: { owner: string; repo: string; release_id: number; body: string }): Promise<{
      data: { id: number; html_url: string; body?: string | null };
    }>;
  };
};

export type UpdateReleaseBodyInput = {
  owner: string;
  repo: string;
  releaseId: number;
  sections: ReleaseSection[];
};

export type UpdateReleaseBodyResult = {
  updated: boolean;
  url?: string;
  body: string;
};

export async function updateReleaseBody(
  api: GitHubReleaseApi,
  input: UpdateReleaseBodyInput,
): Promise<UpdateReleaseBodyResult> {
  const release = await api.repos.getRelease({
    owner: input.owner,
    repo: input.repo,
    release_id: input.releaseId,
  });
  const currentBody = release.data.body ?? '';
  const nextBody = upsertReleaseSections(currentBody, input.sections);
  if (nextBody === currentBody) {
    return { updated: false, body: currentBody };
  }

  const updated = await api.repos.updateRelease({
    owner: input.owner,
    repo: input.repo,
    release_id: input.releaseId,
    body: nextBody,
  });
  return {
    updated: true,
    url: updated.data.html_url,
    body: updated.data.body ?? nextBody,
  };
}
