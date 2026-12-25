export type GitHubGitApi = {
  git: {
    getRef(input: { owner: string; repo: string; ref: string }): Promise<{ data: { object: { sha: string } } }>;
    createBlob(input: { owner: string; repo: string; content: string; encoding: 'utf-8'; path?: string }): Promise<{ data: { sha: string } }>;
    createTree(input: {
      owner: string;
      repo: string;
      base_tree: string;
      tree: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }>;
    }): Promise<{ data: { sha: string } }>;
    createCommit(input: {
      owner: string;
      repo: string;
      message: string;
      tree: string;
      parents: string[];
    }): Promise<{ data: { sha: string } }>;
    createRef(input: { owner: string; repo: string; ref: string; sha: string }): Promise<unknown>;
    updateRef(input: { owner: string; repo: string; ref: string; sha: string; force: boolean }): Promise<unknown>;
  };
  repos: {
    getCommit(input: { owner: string; repo: string; commit_sha: string }): Promise<{ data: { commit: { tree: { sha: string } } } }>;
  };
  pulls: {
    list(input: { owner: string; repo: string; head: string; base: string; state: 'open' }): Promise<{
      data: Array<{ number: number; html_url: string; title: string }>;
    }>;
    create(input: { owner: string; repo: string; title: string; head: string; base: string; body: string }): Promise<{
      data: { number: number; html_url: string; title: string };
    }>;
    update(input: { owner: string; repo: string; pull_number: number; title: string; body: string }): Promise<{
      data: { number: number; html_url: string; title: string };
    }>;
  };
};

export type PullRequestFile = {
  path: string;
  content: string;
};

export type PublishPullRequestInput = {
  owner: string;
  repo: string;
  base: string;
  branch: string;
  title: string;
  body: string;
  commitMessage: string;
  files: PullRequestFile[];
};

export type PublishPullRequestResult = {
  number: number;
  url: string;
  created: boolean;
};

export async function publishPullRequest(
  api: GitHubGitApi,
  input: PublishPullRequestInput,
): Promise<PublishPullRequestResult> {
  if (input.branch === input.base) {
    throw new Error('Pull Request branch must differ from the base branch');
  }
  if (input.files.length === 0) {
    throw new Error('At least one file is required for a translation Pull Request');
  }

  const baseRef = await api.git.getRef({ owner: input.owner, repo: input.repo, ref: `heads/${input.base}` });
  let parentSha = baseRef.data.object.sha;
  let branchExists = false;
  try {
    const branchRef = await api.git.getRef({ owner: input.owner, repo: input.repo, ref: `heads/${input.branch}` });
    parentSha = branchRef.data.object.sha;
    branchExists = true;
  } catch (error: unknown) {
    if (!isNotFound(error)) {
      throw error;
    }
  }

  const parentCommit = await api.repos.getCommit({ owner: input.owner, repo: input.repo, commit_sha: parentSha });
  const blobs = await Promise.all(input.files.map(async (file) => {
    const blob = await api.git.createBlob({
      owner: input.owner,
      repo: input.repo,
      path: file.path,
      content: file.content,
      encoding: 'utf-8',
    });
    return {
      path: file.path,
      mode: '100644' as const,
      type: 'blob' as const,
      sha: blob.data.sha,
    };
  }));
  const tree = await api.git.createTree({
    owner: input.owner,
    repo: input.repo,
    base_tree: parentCommit.data.commit.tree.sha,
    tree: blobs,
  });
  const commit = await api.git.createCommit({
    owner: input.owner,
    repo: input.repo,
    message: input.commitMessage,
    tree: tree.data.sha,
    parents: [parentSha],
  });

  const ref = `heads/${input.branch}`;
  if (branchExists) {
    await api.git.updateRef({ owner: input.owner, repo: input.repo, ref, sha: commit.data.sha, force: false });
  } else {
    await api.git.createRef({ owner: input.owner, repo: input.repo, ref: `refs/${ref}`, sha: commit.data.sha });
  }

  const openPullRequests = await api.pulls.list({
    owner: input.owner,
    repo: input.repo,
    head: `${input.owner}:${input.branch}`,
    base: input.base,
    state: 'open',
  });
  const existing = openPullRequests.data[0];
  if (existing) {
    const updated = await api.pulls.update({
      owner: input.owner,
      repo: input.repo,
      pull_number: existing.number,
      title: input.title,
      body: input.body,
    });
    return { number: updated.data.number, url: updated.data.html_url, created: false };
  }

  const created = await api.pulls.create({
    owner: input.owner,
    repo: input.repo,
    title: input.title,
    head: input.branch,
    base: input.base,
    body: input.body,
  });
  return { number: created.data.number, url: created.data.html_url, created: true };
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}
