import type {
  BranchInfo,
  CommitDetail,
  CommitInfo,
  FileDiff,
  IpcResponse,
  RemoteInfo,
  RepoAdvancedSettings,
  RepoGroup,
  RepoStatus,
  Repository,
  WorkingStatus,
} from '@shared/types';

export interface RendererApi {
  invoke: <T = unknown>(channel: string, ...args: unknown[]) => Promise<IpcResponse<T>>;
  dialog: {
    pickFolder: () => Promise<IpcResponse<string>>;
  };
  shell: {
    showInFolder: (repoId: string, filePath: string) => Promise<IpcResponse<boolean>>;
    openPathInRepo: (repoId: string, relativePath: string) => Promise<IpcResponse<void>>;
  };
  window: {
    openRepoDetail: (repoId: string) => Promise<IpcResponse<void>>;
    closeDetail: () => Promise<IpcResponse<void>>;
    detailExists: () => Promise<IpcResponse<boolean>>;
  };
  events: {
    onMetaChanged: (cb: () => void) => () => void;
    onSetActiveRepo: (cb: (repoId: string) => void) => () => void;
  };
  group: {
    list: () => Promise<IpcResponse<RepoGroup[]>>;
    add: (name: string) => Promise<IpcResponse<RepoGroup>>;
    remove: (id: string) => Promise<IpcResponse<boolean>>;
    rename: (id: string, name: string) => Promise<IpcResponse<boolean>>;
    toggle: (id: string, expanded: boolean) => Promise<IpcResponse<boolean>>;
  };
  repo: {
    list: () => Promise<IpcResponse<Repository[]>>;
    add: (input: {
      path: string;
      name?: string;
      groupId?: string | null;
    }) => Promise<IpcResponse<Repository>>;
    remove: (id: string) => Promise<IpcResponse<boolean>>;
    rename: (id: string, name: string) => Promise<IpcResponse<boolean>>;
    moveToGroup: (id: string, groupId: string | null) => Promise<IpcResponse<boolean>>;
    updateAdvancedSettings: (
      id: string,
      patch: RepoAdvancedSettings,
    ) => Promise<IpcResponse<boolean>>;
  };
  git: {
    status: (repoId: string) => Promise<IpcResponse<RepoStatus>>;
    branches: (repoId: string) => Promise<IpcResponse<BranchInfo[]>>;
    remotes: (repoId: string) => Promise<IpcResponse<RemoteInfo[]>>;
    commits: (
      repoId: string,
      opts?: { limit?: number; branch?: string; all?: boolean },
    ) => Promise<IpcResponse<CommitInfo[]>>;
    commitDetail: (repoId: string, hash: string) => Promise<IpcResponse<CommitDetail>>;
    fileDiff: (
      repoId: string,
      hash: string,
      filePath: string,
      oldPath?: string,
    ) => Promise<IpcResponse<FileDiff | null>>;
    checkout: (repoId: string, target: string) => Promise<IpcResponse<void>>;
    createBranch: (
      repoId: string,
      name: string,
      from?: string,
      checkout?: boolean,
    ) => Promise<IpcResponse<void>>;
    deleteBranch: (
      repoId: string,
      name: string,
      force?: boolean,
    ) => Promise<IpcResponse<void>>;
    deleteRemoteBranch: (
      repoId: string,
      remote: string,
      branch: string,
    ) => Promise<IpcResponse<void>>;
    mergeBranch: (
      repoId: string,
      source: string,
      opts?: { noFF?: boolean; message?: string },
    ) => Promise<IpcResponse<void>>;
    mergeMessage: (repoId: string) => Promise<IpcResponse<string | null>>;
    fetch: (repoId: string, remote?: string) => Promise<IpcResponse<void>>;
    pull: (repoId: string) => Promise<IpcResponse<void>>;
    push: (
      repoId: string,
      options?: {
        remote?: string;
        localBranch?: string;
        remoteBranch?: string;
        setUpstream?: boolean;
        force?: boolean;
      },
    ) => Promise<IpcResponse<void>>;

    workingStatus: (repoId: string) => Promise<IpcResponse<WorkingStatus>>;
    workingDiff: (
      repoId: string,
      filePath: string,
      staged: boolean,
      oldPath?: string,
    ) => Promise<IpcResponse<FileDiff | null>>;
    stage: (
      repoId: string,
      files: string[] | 'all',
    ) => Promise<IpcResponse<void>>;
    unstage: (
      repoId: string,
      files: string[] | 'all',
    ) => Promise<IpcResponse<void>>;
    discard: (repoId: string, files: string[]) => Promise<IpcResponse<void>>;
    commit: (
      repoId: string,
      message: string,
      options?: { amend?: boolean; allowEmpty?: boolean },
    ) => Promise<IpcResponse<void>>;
    mergeAbort: (repoId: string) => Promise<IpcResponse<void>>;
    mergeContinue: (repoId: string, message?: string) => Promise<IpcResponse<void>>;
    configGet: (
      repoId: string,
      scope: 'local' | 'global',
      key: string,
    ) => Promise<IpcResponse<string | undefined>>;
    configSetLocal: (repoId: string, key: string, value: string) => Promise<IpcResponse<void>>;
    configUnsetLocal: (repoId: string, key: string) => Promise<IpcResponse<void>>;
  };
}

declare global {
  interface Window {
    api: RendererApi;
  }
}

export {};
