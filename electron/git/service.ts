import { simpleGit, SimpleGit } from 'simple-git';
import path from 'node:path';
import fs from 'node:fs';
import store from '../store';
import type {
  BranchInfo,
  CommitDetail,
  CommitInfo,
  FileChange,
  FileDiff,
  RemoteInfo,
  RepoStatus,
  DiffHunk,
  DiffLine,
  WorkingFile,
  WorkingStatus,
} from '@shared/types';

const gitCache = new Map<string, SimpleGit>();

export function getRepoPath(repoId: string): string {
  const repo = store.get('repositories').find((r) => r.id === repoId);
  if (!repo) throw new Error(`仓库不存在: ${repoId}`);
  return repo.path;
}

function getGit(repoId: string): SimpleGit {
  let git = gitCache.get(repoId);
  if (!git) {
    git = simpleGit({
      baseDir: getRepoPath(repoId),
      binary: 'git',
      maxConcurrentProcesses: 4,
    });
    gitCache.set(repoId, git);
  }
  return git;
}

export function clearCache(repoId?: string) {
  if (repoId) gitCache.delete(repoId);
  else gitCache.clear();
}

const STATUS_MAP: Record<string, FileChange['status']> = {
  A: 'A',
  M: 'M',
  D: 'D',
  R: 'R',
  C: 'C',
  U: 'U',
  '?': '?',
};

function mapStatusChar(c: string): FileChange['status'] {
  return STATUS_MAP[c] ?? ' ';
}

export async function getStatus(repoId: string): Promise<RepoStatus> {
  const git = getGit(repoId);
  const status = await git.status();
  const staged: FileChange[] = status.staged.map((p) => ({ path: p, status: 'M' }));
  const unstaged: FileChange[] = status.modified
    .filter((p) => !status.staged.includes(p))
    .map((p) => ({ path: p, status: 'M' }));
  for (const file of status.deleted) {
    unstaged.push({ path: file, status: 'D' });
  }
  for (const file of status.created) {
    if (!status.staged.includes(file)) unstaged.push({ path: file, status: 'A' });
  }
  return {
    current: status.current,
    tracking: status.tracking ?? null,
    ahead: status.ahead,
    behind: status.behind,
    staged,
    unstaged,
    untracked: status.not_added,
    conflicted: status.conflicted,
  };
}

function parseAheadBehind(track: string): { ahead: number; behind: number } {
  let ahead = 0;
  let behind = 0;
  const m1 = track.match(/ahead (\d+)/);
  const m2 = track.match(/behind (\d+)/);
  if (m1) ahead = parseInt(m1[1], 10);
  if (m2) behind = parseInt(m2[1], 10);
  return { ahead, behind };
}

export async function getBranches(repoId: string): Promise<BranchInfo[]> {
  const git = getGit(repoId);
  const result = await git.branch(['-a', '-vv']);

  const trackInfo = new Map<string, { upstream: string; ahead: number; behind: number }>();
  try {
    const raw = await git.raw([
      'for-each-ref',
      '--format=%(refname:short)\u001f%(upstream:short)\u001f%(upstream:track)',
      'refs/heads/',
    ]);
    for (const line of raw.split('\n')) {
      if (!line) continue;
      const [shortName, upstream, track] = line.split('\u001f');
      if (!shortName) continue;
      const { ahead, behind } = parseAheadBehind(track ?? '');
      trackInfo.set(shortName, {
        upstream: upstream ?? '',
        ahead,
        behind,
      });
    }
  } catch {
    // ignore
  }

  const branches: BranchInfo[] = [];
  for (const [name, info] of Object.entries(result.branches)) {
    const isRemote = name.startsWith('remotes/');
    let remoteName: string | undefined;
    let displayName = name;
    if (isRemote) {
      const stripped = name.replace(/^remotes\//, '');
      const parts = stripped.split('/');
      remoteName = parts.shift();
      displayName = parts.join('/');
    }
    if (isRemote && displayName === 'HEAD') continue;

    const tracking = !isRemote ? trackInfo.get(displayName) : undefined;
    branches.push({
      name: displayName,
      fullName: name,
      isCurrent: !!info.current,
      isRemote,
      remoteName,
      commit: info.commit,
      label: info.label,
      upstream: tracking?.upstream || undefined,
      ahead: tracking?.ahead ?? 0,
      behind: tracking?.behind ?? 0,
    });
  }
  return branches.sort((a, b) => {
    if (a.isRemote !== b.isRemote) return a.isRemote ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
}

export async function getRemotes(repoId: string): Promise<RemoteInfo[]> {
  const git = getGit(repoId);
  const result = await git.getRemotes(true);
  return result.map((r) => ({
    name: r.name,
    fetch: r.refs.fetch,
    push: r.refs.push,
  }));
}

const COMMIT_FORMAT = [
  '%H',
  '%h',
  '%P',
  '%an',
  '%ae',
  '%aI',
  '%at',
  '%s',
  '%b',
  '%D',
].join('%x1f');

export async function getCommits(
  repoId: string,
  opts: { limit?: number; branch?: string; all?: boolean } = {},
): Promise<CommitInfo[]> {
  const git = getGit(repoId);
  const limit = opts.limit ?? 500;
  const args = ['log', `-n`, String(limit), `--pretty=format:${COMMIT_FORMAT}%x1e`];
  if (opts.all) args.push('--all');
  if (opts.branch) args.push(opts.branch);
  const raw = await git.raw(args);
  if (!raw.trim()) return [];
  return raw
    .split('\x1e')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash, shortHash, parents, authorName, authorEmail, date, ts, subject, body, refs] =
        line.split('\x1f');
      return {
        hash,
        shortHash,
        parents: parents ? parents.split(' ').filter(Boolean) : [],
        authorName,
        authorEmail,
        date,
        timestamp: Number(ts) * 1000,
        subject,
        body: body ?? '',
        refs: refs
          ? refs
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      };
    });
}

export async function getCommitDetail(repoId: string, hash: string): Promise<CommitDetail> {
  const git = getGit(repoId);
  const log = await git.raw([
    'log',
    '-1',
    `--pretty=format:${COMMIT_FORMAT}`,
    hash,
  ]);
  const [
    fullHash,
    shortHash,
    parents,
    authorName,
    authorEmail,
    date,
    ts,
    subject,
    body,
    refs,
  ] = log.split('\x1f');
  const commit: CommitInfo = {
    hash: fullHash,
    shortHash,
    parents: parents ? parents.split(' ').filter(Boolean) : [],
    authorName,
    authorEmail,
    date,
    timestamp: Number(ts) * 1000,
    subject,
    body: body ?? '',
    refs: refs
      ? refs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  };

  const files: FileChange[] = [];
  const numstat = await git.raw(['show', '--numstat', '--format=', hash]);
  const statusOut = await git.raw(['show', '--name-status', '--format=', hash]);
  const statusMap = new Map<string, FileChange['status']>();
  const renameMap = new Map<string, string>();
  statusOut
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line) => {
      const parts = line.split('\t');
      const code = parts[0]?.[0] ?? ' ';
      const status = mapStatusChar(code);
      if (code === 'R' || code === 'C') {
        const oldPath = parts[1];
        const newPath = parts[2];
        if (newPath) {
          statusMap.set(newPath, status);
          renameMap.set(newPath, oldPath);
        }
      } else {
        const filePath = parts[1];
        if (filePath) statusMap.set(filePath, status);
      }
    });
  numstat
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line) => {
      const parts = line.split('\t');
      if (parts.length < 3) return;
      const ins = parts[0] === '-' ? undefined : Number(parts[0]);
      const del = parts[1] === '-' ? undefined : Number(parts[1]);
      let filePath = parts[2];
      let oldPath: string | undefined;
      if (filePath.includes(' => ')) {
        const m = filePath.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
        if (m) {
          oldPath = `${m[1]}${m[2]}${m[4]}`.replace(/\/+/g, '/');
          filePath = `${m[1]}${m[3]}${m[4]}`.replace(/\/+/g, '/');
        } else {
          const split = filePath.split(' => ');
          oldPath = split[0];
          filePath = split[1];
        }
      }
      files.push({
        path: filePath,
        oldPath: oldPath ?? renameMap.get(filePath),
        status: statusMap.get(filePath) ?? 'M',
        insertions: ins,
        deletions: del,
      });
    });

  return { commit, files };
}

function parseUnifiedDiff(raw: string): FileDiff[] {
  const files: FileDiff[] = [];
  const lines = raw.split('\n');
  let i = 0;
  let current: FileDiff | null = null;
  let currentHunk: DiffHunk | null = null;
  let oldLineNo = 0;
  let newLineNo = 0;

  const pushCurrent = () => {
    if (current) files.push(current);
    current = null;
    currentHunk = null;
  };

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('diff --git')) {
      pushCurrent();
      const m = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
      current = {
        filePath: m?.[2] ?? '',
        oldPath: m?.[1] ?? '',
        binary: false,
        hunks: [],
      };
      i++;
      continue;
    }
    if (!current) {
      i++;
      continue;
    }
    if (line.startsWith('Binary files') || line.startsWith('GIT binary patch')) {
      current.binary = true;
      i++;
      continue;
    }
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      i++;
      continue;
    }
    if (line.startsWith('@@')) {
      const m = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
      if (m) {
        oldLineNo = Number(m[1]);
        newLineNo = Number(m[3]);
        currentHunk = {
          header: line,
          oldStart: Number(m[1]),
          oldLines: Number(m[2] ?? 1),
          newStart: Number(m[3]),
          newLines: Number(m[4] ?? 1),
          lines: [],
        };
        current.hunks.push(currentHunk);
      }
      i++;
      continue;
    }
    if (currentHunk) {
      const ch = line[0];
      const content = line.slice(1);
      if (ch === '+') {
        currentHunk.lines.push({ type: 'add', content, newLine: newLineNo });
        newLineNo++;
      } else if (ch === '-') {
        currentHunk.lines.push({ type: 'del', content, oldLine: oldLineNo });
        oldLineNo++;
      } else if (ch === '\\') {
        currentHunk.lines.push({ type: 'meta', content: line });
      } else {
        currentHunk.lines.push({
          type: 'context',
          content,
          oldLine: oldLineNo,
          newLine: newLineNo,
        });
        oldLineNo++;
        newLineNo++;
      }
    }
    i++;
  }
  pushCurrent();
  return files;
}

export async function getFileDiff(
  repoId: string,
  hash: string,
  filePath: string,
  oldPath?: string,
): Promise<FileDiff | null> {
  const git = getGit(repoId);
  const args = ['show', `--format=`, '-M', '-C', '--unified=3', hash, '--'];
  if (oldPath && oldPath !== filePath) {
    args.push(oldPath, filePath);
  } else {
    args.push(filePath);
  }
  const raw = await git.raw(args);
  const parsed = parseUnifiedDiff(raw);
  if (parsed.length === 0) {
    return {
      filePath,
      oldPath,
      binary: false,
      hunks: [],
    };
  }
  return parsed[0];
}

export async function checkout(repoId: string, target: string) {
  const git = getGit(repoId);
  const branches = await git.branch();
  if (target.includes('/') && !branches.all.includes(target)) {
    const parts = target.split('/');
    const localName = parts.slice(1).join('/');
    if (!branches.all.includes(localName)) {
      await git.checkout(['-b', localName, '--track', target]);
      return;
    }
    await git.checkout(localName);
    return;
  }
  await git.checkout(target);
}

export async function createBranch(
  repoId: string,
  name: string,
  from?: string,
  doCheckout?: boolean,
) {
  const git = getGit(repoId);
  const args = ['branch', name];
  if (from) args.push(from);
  await git.raw(args);
  if (doCheckout) await git.checkout(name);
}

export async function deleteBranch(repoId: string, name: string, force?: boolean) {
  const git = getGit(repoId);
  await git.raw(['branch', force ? '-D' : '-d', name]);
}

export async function deleteRemoteBranch(repoId: string, remote: string, branch: string) {
  const git = getGit(repoId);
  await git.push([remote, '--delete', branch]);
}

export async function mergeBranch(
  repoId: string,
  source: string,
  opts: { noFF?: boolean; message?: string } = {},
) {
  const git = getGit(repoId);
  const args = ['merge'];
  if (opts.noFF) args.push('--no-ff');
  if (opts.message) args.push('-m', opts.message);
  args.push(source);
  await git.raw(args);
}

export async function fetchAll(repoId: string, remote?: string) {
  const git = getGit(repoId);
  if (remote) await git.fetch(remote, ['--prune']);
  else await git.fetch(['--all', '--prune']);
}

export async function pull(repoId: string) {
  const git = getGit(repoId);
  await git.pull();
}

export interface PushOptions {
  remote?: string;
  localBranch?: string;
  remoteBranch?: string;
  setUpstream?: boolean;
  force?: boolean;
}

export async function push(repoId: string, options: PushOptions = {}) {
  const git = getGit(repoId);
  const args: string[] = ['push'];
  if (options.setUpstream) args.push('--set-upstream');
  if (options.force) args.push('--force-with-lease');
  args.push(options.remote ?? 'origin');
  if (options.localBranch || options.remoteBranch) {
    const local = options.localBranch ?? '';
    const remote = options.remoteBranch ?? options.localBranch ?? '';
    if (local || remote) {
      args.push(`${local}:${remote}`);
    }
  }
  await git.raw(args);
}

function mapPorcelainStatus(c: string): FileChange['status'] {
  switch (c) {
    case 'A':
      return 'A';
    case 'M':
      return 'M';
    case 'D':
      return 'D';
    case 'R':
      return 'R';
    case 'C':
      return 'C';
    case 'U':
      return 'U';
    case '?':
      return '?';
    default:
      return ' ';
  }
}

function isConflictPair(X: string, Y: string): boolean {
  return (
    X === 'U' ||
    Y === 'U' ||
    (X === 'A' && Y === 'A') ||
    (X === 'D' && Y === 'D')
  );
}

async function detectMergeState(
  repoId: string,
  git: SimpleGit,
): Promise<{ mergeInProgress: boolean; rebaseInProgress: boolean }> {
  const repoPath = getRepoPath(repoId);
  let gitDir = path.join(repoPath, '.git');
  try {
    const out = await git.raw(['rev-parse', '--git-dir']);
    const trimmed = out.trim();
    if (trimmed) {
      gitDir = path.isAbsolute(trimmed) ? trimmed : path.join(repoPath, trimmed);
    }
  } catch {
    // ignore
  }
  const resolveGitPath = (sub: string) => path.join(gitDir, sub);
  const mergeInProgress = fs.existsSync(resolveGitPath('MERGE_HEAD'));
  const rebaseInProgress =
    fs.existsSync(resolveGitPath('rebase-merge')) ||
    fs.existsSync(resolveGitPath('rebase-apply'));
  return { mergeInProgress, rebaseInProgress };
}

export async function getWorkingStatus(repoId: string): Promise<WorkingStatus> {
  const git = getGit(repoId);
  const summary = await git.status();
  const raw = await git.raw(['status', '--porcelain=v1']);

  const staged: WorkingFile[] = [];
  const unstaged: WorkingFile[] = [];
  const conflicted: string[] = [];
  const seen = new Set<string>();

  for (const line of raw.split('\n')) {
    if (!line) continue;
    const X = line[0];
    const Y = line[1];
    let pathPart = line.slice(3);
    let oldPath: string | undefined;
    if ((X === 'R' || X === 'C' || Y === 'R' || Y === 'C') && pathPart.includes(' -> ')) {
      const idx = pathPart.indexOf(' -> ');
      oldPath = pathPart.slice(0, idx);
      pathPart = pathPart.slice(idx + 4);
    }
    const filePath = pathPart;
    if (seen.has(`s:${filePath}`)) continue;

    const conflictHere = isConflictPair(X, Y);
    if (conflictHere) {
      conflicted.push(filePath);
      unstaged.push({
        path: filePath,
        oldPath,
        status: 'U',
        staged: false,
      });
      seen.add(`s:${filePath}`);
      continue;
    }

    const isUntracked = X === '?' && Y === '?';
    const stagedHas = !isUntracked && X !== ' ' && X !== '?';
    const unstagedHas = isUntracked || (Y !== ' ' && Y !== '?');
    const partiallyStaged = stagedHas && Y !== ' ' && Y !== '?';

    if (stagedHas) {
      staged.push({
        path: filePath,
        oldPath,
        status: mapPorcelainStatus(X),
        staged: true,
        partiallyStaged,
      });
    }
    if (unstagedHas) {
      unstaged.push({
        path: filePath,
        oldPath,
        status: isUntracked ? '?' : mapPorcelainStatus(Y),
        staged: false,
        partiallyStaged,
      });
    }
    seen.add(`s:${filePath}`);
  }

  const { mergeInProgress, rebaseInProgress } = await detectMergeState(repoId, git);

  return {
    current: summary.current,
    tracking: summary.tracking ?? null,
    ahead: summary.ahead,
    behind: summary.behind,
    staged,
    unstaged,
    conflicted: conflicted.length > 0 ? conflicted : summary.conflicted,
    mergeInProgress,
    rebaseInProgress,
  };
}

function fileLooksBinary(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(8000);
    const read = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    for (let i = 0; i < read; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function buildUntrackedDiff(absPath: string, displayPath: string): FileDiff {
  if (!fs.existsSync(absPath)) {
    return { filePath: displayPath, binary: false, hunks: [] };
  }
  const stat = fs.statSync(absPath);
  if (stat.isDirectory()) {
    return { filePath: displayPath, binary: false, hunks: [] };
  }
  if (fileLooksBinary(absPath)) {
    return { filePath: displayPath, binary: true, hunks: [] };
  }
  const content = fs.readFileSync(absPath, 'utf8');
  const lines = content.length === 0 ? [] : content.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const hunkLines: DiffLine[] = lines.map((l, i) => ({
    type: 'add',
    content: l,
    newLine: i + 1,
  }));
  return {
    filePath: displayPath,
    binary: false,
    hunks: [
      {
        header: `@@ -0,0 +1,${lines.length} @@`,
        oldStart: 0,
        oldLines: 0,
        newStart: 1,
        newLines: lines.length,
        lines: hunkLines,
      },
    ],
  };
}

export async function getWorkingDiff(
  repoId: string,
  filePath: string,
  staged: boolean,
  oldPath?: string,
): Promise<FileDiff | null> {
  const git = getGit(repoId);
  const repoPath = getRepoPath(repoId);

  if (!staged) {
    const fullPath = path.join(repoPath, filePath);
    let untracked = false;
    try {
      await git.raw(['ls-files', '--error-unmatch', '--', filePath]);
    } catch {
      untracked = true;
    }
    if (untracked) {
      return buildUntrackedDiff(fullPath, filePath);
    }
  }

  const args = ['diff', '-M', '-C', '--unified=3'];
  if (staged) args.push('--cached');
  args.push('--');
  if (oldPath && oldPath !== filePath) args.push(oldPath, filePath);
  else args.push(filePath);

  const raw = await git.raw(args);
  const parsed = parseUnifiedDiff(raw);
  if (parsed.length === 0) {
    return { filePath, oldPath, binary: false, hunks: [] };
  }
  return parsed[0];
}

export async function stageFiles(repoId: string, files: string[] | 'all') {
  const git = getGit(repoId);
  if (files === 'all') {
    await git.raw(['add', '-A']);
    return;
  }
  if (files.length === 0) return;
  await git.raw(['add', '-A', '--', ...files]);
}

export async function unstageFiles(repoId: string, files: string[] | 'all') {
  const git = getGit(repoId);
  if (files === 'all') {
    await git.raw(['reset']);
    return;
  }
  if (files.length === 0) return;
  await git.raw(['reset', 'HEAD', '--', ...files]);
}

export async function discardFiles(repoId: string, files: string[]) {
  if (files.length === 0) return;
  const git = getGit(repoId);
  const repoPath = getRepoPath(repoId);
  const status = await getWorkingStatus(repoId);
  const untracked = new Set(
    status.unstaged.filter((f) => f.status === '?').map((f) => f.path),
  );

  const toCheckout: string[] = [];
  const toDelete: string[] = [];
  for (const f of files) {
    if (untracked.has(f)) toDelete.push(f);
    else toCheckout.push(f);
  }

  if (toCheckout.length > 0) {
    await git.raw(['checkout', 'HEAD', '--', ...toCheckout]);
  }
  for (const f of toDelete) {
    const full = path.join(repoPath, f);
    try {
      const stat = fs.statSync(full);
      if (stat.isDirectory()) fs.rmSync(full, { recursive: true, force: true });
      else fs.unlinkSync(full);
    } catch {
      // ignore
    }
  }
}

export async function commitChanges(
  repoId: string,
  message: string,
  options: { amend?: boolean; allowEmpty?: boolean } = {},
) {
  const git = getGit(repoId);
  const args = ['commit'];
  if (options.amend) args.push('--amend');
  if (options.allowEmpty) args.push('--allow-empty');
  args.push('-m', message);
  await git.raw(args);
}

/** Default merge commit message from `.git/MERGE_MSG` while a merge is in progress. */
export async function getMergeMessage(repoId: string): Promise<string | null> {
  const git = getGit(repoId);
  const repoPath = getRepoPath(repoId);
  try {
    const rel = (await git.raw(['rev-parse', '--git-path', 'MERGE_MSG'])).trim();
    if (!rel) return null;
    const full = path.isAbsolute(rel) ? rel : path.join(repoPath, rel);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf8').replace(/\s+$/, '');
  } catch {
    return null;
  }
}

export async function getGitConfigValue(
  repoId: string,
  scope: 'local' | 'global',
  key: string,
): Promise<string | undefined> {
  const flag = scope === 'global' ? '--global' : '--local';
  const git = scope === 'local' ? getGit(repoId) : simpleGit();
  try {
    const out = await git.raw(['config', flag, '--get', key]);
    const v = out.trim();
    return v || undefined;
  } catch {
    return undefined;
  }
}

export async function setLocalGitConfig(repoId: string, key: string, value: string) {
  const git = getGit(repoId);
  await git.addConfig(key, value, false, 'local');
}

export async function unsetLocalGitConfig(repoId: string, key: string) {
  const git = getGit(repoId);
  try {
    await git.raw(['config', '--local', '--unset-all', key]);
  } catch {
    /* missing key is fine */
  }
}

export async function mergeAbort(repoId: string) {
  const git = getGit(repoId);
  await git.raw(['merge', '--abort']);
}

export async function mergeContinue(repoId: string, message?: string) {
  const git = getGit(repoId);
  if (message && message.trim()) {
    await git.raw(['commit', '-m', message]);
  } else {
    await git.raw(['commit', '--no-edit']);
  }
}
