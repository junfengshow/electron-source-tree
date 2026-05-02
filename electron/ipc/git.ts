import { ipcMain } from 'electron';
import * as svc from '../git/service';

const respond = async <T>(fn: () => Promise<T> | T) => {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
};

export function registerGitHandlers() {
  ipcMain.handle('git:status', (_e, repoId: string) =>
    respond(() => svc.getStatus(repoId)),
  );
  ipcMain.handle('git:branches', (_e, repoId: string) =>
    respond(() => svc.getBranches(repoId)),
  );
  ipcMain.handle('git:remotes', (_e, repoId: string) =>
    respond(() => svc.getRemotes(repoId)),
  );
  ipcMain.handle(
    'git:commits',
    (_e, repoId: string, opts: { limit?: number; branch?: string; all?: boolean }) =>
      respond(() => svc.getCommits(repoId, opts)),
  );
  ipcMain.handle('git:commitDetail', (_e, repoId: string, hash: string) =>
    respond(() => svc.getCommitDetail(repoId, hash)),
  );
  ipcMain.handle(
    'git:fileDiff',
    (_e, repoId: string, hash: string, filePath: string, oldPath?: string) =>
      respond(() => svc.getFileDiff(repoId, hash, filePath, oldPath)),
  );
  ipcMain.handle('git:checkout', (_e, repoId: string, target: string) =>
    respond(() => svc.checkout(repoId, target)),
  );
  ipcMain.handle(
    'git:createBranch',
    (_e, repoId: string, name: string, from?: string, doCheckout?: boolean) =>
      respond(() => svc.createBranch(repoId, name, from, doCheckout)),
  );
  ipcMain.handle('git:deleteBranch', (_e, repoId: string, name: string, force?: boolean) =>
    respond(() => svc.deleteBranch(repoId, name, force)),
  );
  ipcMain.handle(
    'git:deleteRemoteBranch',
    (_e, repoId: string, remote: string, branch: string) =>
      respond(() => svc.deleteRemoteBranch(repoId, remote, branch)),
  );
  ipcMain.handle(
    'git:mergeBranch',
    (_e, repoId: string, source: string, opts: { noFF?: boolean; message?: string }) =>
      respond(() => svc.mergeBranch(repoId, source, opts)),
  );
  ipcMain.handle('git:mergeMessage', (_e, repoId: string) =>
    respond(() => svc.getMergeMessage(repoId)),
  );
  ipcMain.handle('git:fetch', (_e, repoId: string, remote?: string) =>
    respond(() => svc.fetchAll(repoId, remote)),
  );
  ipcMain.handle('git:pull', (_e, repoId: string) => respond(() => svc.pull(repoId)));
  ipcMain.handle('git:push', (_e, repoId: string, options?: svc.PushOptions) =>
    respond(() => svc.push(repoId, options)),
  );

  ipcMain.handle('git:workingStatus', (_e, repoId: string) =>
    respond(() => svc.getWorkingStatus(repoId)),
  );
  ipcMain.handle(
    'git:workingDiff',
    (_e, repoId: string, filePath: string, staged: boolean, oldPath?: string) =>
      respond(() => svc.getWorkingDiff(repoId, filePath, staged, oldPath)),
  );
  ipcMain.handle('git:stage', (_e, repoId: string, files: string[] | 'all') =>
    respond(() => svc.stageFiles(repoId, files)),
  );
  ipcMain.handle('git:unstage', (_e, repoId: string, files: string[] | 'all') =>
    respond(() => svc.unstageFiles(repoId, files)),
  );
  ipcMain.handle('git:discard', (_e, repoId: string, files: string[]) =>
    respond(() => svc.discardFiles(repoId, files)),
  );
  ipcMain.handle(
    'git:commit',
    (_e, repoId: string, message: string, options?: { amend?: boolean; allowEmpty?: boolean }) =>
      respond(() => svc.commitChanges(repoId, message, options ?? {})),
  );
  ipcMain.handle('git:mergeAbort', (_e, repoId: string) =>
    respond(() => svc.mergeAbort(repoId)),
  );
  ipcMain.handle('git:mergeContinue', (_e, repoId: string, message?: string) =>
    respond(() => svc.mergeContinue(repoId, message)),
  );
  ipcMain.handle(
    'git:configGet',
    (_e, repoId: string, scope: 'local' | 'global', key: string) =>
      respond(() => svc.getGitConfigValue(repoId, scope, key)),
  );
  ipcMain.handle('git:configSetLocal', (_e, repoId: string, key: string, value: string) =>
    respond(() => svc.setLocalGitConfig(repoId, key, value)),
  );
  ipcMain.handle('git:configUnsetLocal', (_e, repoId: string, key: string) =>
    respond(() => svc.unsetLocalGitConfig(repoId, key)),
  );
}
