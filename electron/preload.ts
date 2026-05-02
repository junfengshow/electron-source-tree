import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { RepoAdvancedSettings } from '../shared/types';

const invoke = <T = unknown>(channel: string, ...args: unknown[]) =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>;

const subscribe = <Args extends unknown[]>(
  channel: string,
  cb: (...args: Args) => void,
): (() => void) => {
  const handler = (_event: IpcRendererEvent, ...args: Args) => cb(...args);
  ipcRenderer.on(channel, handler as (...a: unknown[]) => void);
  return () => {
    ipcRenderer.off(channel, handler as (...a: unknown[]) => void);
  };
};

contextBridge.exposeInMainWorld('api', {
  invoke,

  dialog: {
    pickFolder: () => invoke('dialog:pickFolder'),
  },

  shell: {
    showInFolder: (repoId: string, filePath: string) =>
      invoke('shell:showInFolder', repoId, filePath),
    openPathInRepo: (repoId: string, relativePath: string) =>
      invoke('shell:openPathInRepo', repoId, relativePath),
  },

  window: {
    openRepoDetail: (repoId: string) => invoke('window:openRepoDetail', repoId),
    closeDetail: () => invoke('window:closeDetail'),
    detailExists: () => invoke('window:detailExists'),
  },

  events: {
    onMetaChanged: (cb: () => void) => subscribe('meta:changed', cb),
    onSetActiveRepo: (cb: (repoId: string) => void) =>
      subscribe<[string]>('detail:setActiveRepo', cb),
  },

  group: {
    list: () => invoke('group:list'),
    add: (name: string) => invoke('group:add', name),
    remove: (id: string) => invoke('group:remove', id),
    rename: (id: string, name: string) => invoke('group:rename', id, name),
    toggle: (id: string, expanded: boolean) => invoke('group:toggle', id, expanded),
  },

  repo: {
    list: () => invoke('repo:list'),
    add: (input: { path: string; name?: string; groupId?: string | null }) =>
      invoke('repo:add', input),
    remove: (id: string) => invoke('repo:remove', id),
    rename: (id: string, name: string) => invoke('repo:rename', id, name),
    moveToGroup: (id: string, groupId: string | null) =>
      invoke('repo:moveToGroup', id, groupId),
    updateAdvancedSettings: (id: string, patch: RepoAdvancedSettings) =>
      invoke('repo:updateAdvancedSettings', id, patch),
  },

  git: {
    status: (repoId: string) => invoke('git:status', repoId),
    branches: (repoId: string) => invoke('git:branches', repoId),
    remotes: (repoId: string) => invoke('git:remotes', repoId),
    commits: (repoId: string, opts?: { limit?: number; branch?: string; all?: boolean }) =>
      invoke('git:commits', repoId, opts ?? {}),
    commitDetail: (repoId: string, hash: string) =>
      invoke('git:commitDetail', repoId, hash),
    fileDiff: (repoId: string, hash: string, filePath: string, oldPath?: string) =>
      invoke('git:fileDiff', repoId, hash, filePath, oldPath),
    checkout: (repoId: string, target: string) => invoke('git:checkout', repoId, target),
    createBranch: (repoId: string, name: string, from?: string, checkout?: boolean) =>
      invoke('git:createBranch', repoId, name, from, checkout),
    deleteBranch: (repoId: string, name: string, force?: boolean) =>
      invoke('git:deleteBranch', repoId, name, force),
    deleteRemoteBranch: (repoId: string, remote: string, branch: string) =>
      invoke('git:deleteRemoteBranch', repoId, remote, branch),
    mergeBranch: (repoId: string, source: string, opts?: { noFF?: boolean; message?: string }) =>
      invoke('git:mergeBranch', repoId, source, opts ?? {}),
    mergeMessage: (repoId: string) => invoke('git:mergeMessage', repoId),
    fetch: (repoId: string, remote?: string) => invoke('git:fetch', repoId, remote),
    pull: (repoId: string) => invoke('git:pull', repoId),
    push: (
      repoId: string,
      options?: {
        remote?: string;
        localBranch?: string;
        remoteBranch?: string;
        setUpstream?: boolean;
        force?: boolean;
      },
    ) => invoke('git:push', repoId, options),

    workingStatus: (repoId: string) => invoke('git:workingStatus', repoId),
    workingDiff: (repoId: string, filePath: string, staged: boolean, oldPath?: string) =>
      invoke('git:workingDiff', repoId, filePath, staged, oldPath),
    stage: (repoId: string, files: string[] | 'all') =>
      invoke('git:stage', repoId, files),
    unstage: (repoId: string, files: string[] | 'all') =>
      invoke('git:unstage', repoId, files),
    discard: (repoId: string, files: string[]) =>
      invoke('git:discard', repoId, files),
    commit: (
      repoId: string,
      message: string,
      options?: { amend?: boolean; allowEmpty?: boolean },
    ) => invoke('git:commit', repoId, message, options),
    mergeAbort: (repoId: string) => invoke('git:mergeAbort', repoId),
    mergeContinue: (repoId: string, message?: string) =>
      invoke('git:mergeContinue', repoId, message),
    configGet: (repoId: string, scope: 'local' | 'global', key: string) =>
      invoke('git:configGet', repoId, scope, key),
    configSetLocal: (repoId: string, key: string, value: string) =>
      invoke('git:configSetLocal', repoId, key, value),
    configUnsetLocal: (repoId: string, key: string) =>
      invoke('git:configUnsetLocal', repoId, key),
  },
});
