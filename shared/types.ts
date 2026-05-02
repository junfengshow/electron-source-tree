export interface CommitTextReplacementRule {
  id: string;
  from: string;
  to: string;
}

/** Per-repository UI / behavior preferences (persisted in app store, not `.git`). */
export interface RepoAdvancedSettings {
  useGlobalGitUser?: boolean;
  autoRefresh?: boolean;
  refreshRemoteInBackground?: boolean;
  disableSubmoduleRecursive?: boolean;
  commitTextReplacements?: CommitTextReplacementRule[];
}

export interface Repository {
  id: string;
  name: string;
  path: string;
  groupId: string | null;
  addedAt: number;
  advancedSettings?: RepoAdvancedSettings;
}

export interface RepoGroup {
  id: string;
  name: string;
  expanded?: boolean;
}

export interface BranchInfo {
  name: string;
  fullName: string;
  isCurrent: boolean;
  isRemote: boolean;
  remoteName?: string;
  upstream?: string;
  ahead?: number;
  behind?: number;
  commit: string;
  label?: string;
}

export interface CommitInfo {
  hash: string;
  shortHash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  date: string;
  timestamp: number;
  subject: string;
  body: string;
  refs: string[];
}

export interface CommitGraphNode extends CommitInfo {
  column: number;
  color: string;
  routes: GraphRoute[];
}

export interface GraphRoute {
  fromColumn: number;
  toColumn: number;
  color: string;
}

export interface FileChange {
  path: string;
  oldPath?: string;
  status: 'A' | 'M' | 'D' | 'R' | 'C' | 'U' | '?' | ' ';
  insertions?: number;
  deletions?: number;
}

export interface WorkingFile {
  path: string;
  oldPath?: string;
  status: FileChange['status'];
  staged: boolean;
  /** when both staged and unstaged changes exist for the same path. */
  partiallyStaged?: boolean;
}

export interface WorkingStatus {
  current: string | null;
  tracking: string | null;
  ahead: number;
  behind: number;
  staged: WorkingFile[];
  unstaged: WorkingFile[];
  conflicted: string[];
  mergeInProgress: boolean;
  rebaseInProgress: boolean;
}

export interface CommitDetail {
  commit: CommitInfo;
  files: FileChange[];
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface DiffLine {
  type: 'context' | 'add' | 'del' | 'meta';
  content: string;
  oldLine?: number;
  newLine?: number;
}

export interface FileDiff {
  filePath: string;
  oldPath?: string;
  binary: boolean;
  hunks: DiffHunk[];
}

export interface RemoteInfo {
  name: string;
  fetch: string;
  push: string;
}

export interface RepoStatus {
  current: string | null;
  tracking: string | null;
  ahead: number;
  behind: number;
  staged: FileChange[];
  unstaged: FileChange[];
  untracked: string[];
  conflicted: string[];
}

export interface IpcResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export type Channel =
  | 'repo:list'
  | 'repo:add'
  | 'repo:remove'
  | 'repo:rename'
  | 'repo:moveToGroup'
  | 'repo:updateAdvancedSettings'
  | 'repo:pickFolder'
  | 'group:list'
  | 'group:add'
  | 'group:remove'
  | 'group:rename'
  | 'group:toggle'
  | 'git:status'
  | 'git:branches'
  | 'git:remotes'
  | 'git:commits'
  | 'git:commitDetail'
  | 'git:fileDiff'
  | 'git:checkout'
  | 'git:createBranch'
  | 'git:deleteBranch'
  | 'git:deleteRemoteBranch'
  | 'git:mergeBranch'
  | 'git:mergeMessage'
  | 'git:fetch'
  | 'git:pull'
  | 'git:push'
  | 'git:workingStatus'
  | 'git:workingDiff'
  | 'git:stage'
  | 'git:unstage'
  | 'git:discard'
  | 'git:commit'
  | 'git:mergeAbort'
  | 'git:mergeContinue'
  | 'git:configGet'
  | 'git:configSetLocal'
  | 'git:configUnsetLocal'
  | 'shell:showInFolder'
  | 'shell:openPathInRepo';
