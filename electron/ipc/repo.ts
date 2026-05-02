import { ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuid } from 'uuid';
import store from '../store';
import { broadcast } from './broadcast';
import type { Repository, RepoGroup, RepoAdvancedSettings } from '@shared/types';

const respond = async <T>(fn: () => Promise<T> | T) => {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
};

const respondAndBroadcast = async <T>(fn: () => Promise<T> | T) => {
  const res = await respond(fn);
  if (res.ok) broadcast('meta:changed');
  return res;
};

function isGitRepository(folder: string): boolean {
  try {
    const gitPath = path.join(folder, '.git');
    if (!fs.existsSync(gitPath)) return false;
    const stat = fs.statSync(gitPath);
    return stat.isDirectory() || stat.isFile();
  } catch {
    return false;
  }
}

export function registerRepoHandlers() {
  ipcMain.handle('group:list', () => respond(() => store.get('groups')));

  ipcMain.handle('group:add', (_e, name: string) =>
    respondAndBroadcast(() => {
      const groups = store.get('groups');
      const group: RepoGroup = { id: uuid(), name: name.trim() || '未命名分组', expanded: true };
      store.set('groups', [...groups, group]);
      return group;
    }),
  );

  ipcMain.handle('group:remove', (_e, id: string) =>
    respondAndBroadcast(() => {
      const groups = store.get('groups').filter((g) => g.id !== id);
      const repos = store.get('repositories').map((r) =>
        r.groupId === id ? { ...r, groupId: null } : r,
      );
      store.set('groups', groups);
      store.set('repositories', repos);
      return true;
    }),
  );

  ipcMain.handle('group:rename', (_e, id: string, name: string) =>
    respondAndBroadcast(() => {
      const groups = store.get('groups').map((g) =>
        g.id === id ? { ...g, name: name.trim() || g.name } : g,
      );
      store.set('groups', groups);
      return true;
    }),
  );

  ipcMain.handle('group:toggle', (_e, id: string, expanded: boolean) =>
    respondAndBroadcast(() => {
      const groups = store.get('groups').map((g) => (g.id === id ? { ...g, expanded } : g));
      store.set('groups', groups);
      return true;
    }),
  );

  ipcMain.handle('repo:list', () => respond(() => store.get('repositories')));

  ipcMain.handle(
    'repo:add',
    (_e, input: { path: string; name?: string; groupId?: string | null }) =>
      respondAndBroadcast(() => {
        const folder = input.path;
        if (!fs.existsSync(folder)) throw new Error('目录不存在');
        if (!isGitRepository(folder)) throw new Error('该目录不是有效的 Git 仓库');
        const existing = store.get('repositories').find((r) => r.path === folder);
        if (existing) throw new Error('该仓库已添加');
        const repo: Repository = {
          id: uuid(),
          path: folder,
          name: input.name?.trim() || path.basename(folder),
          groupId: input.groupId ?? null,
          addedAt: Date.now(),
        };
        store.set('repositories', [...store.get('repositories'), repo]);
        return repo;
      }),
  );

  ipcMain.handle('repo:remove', (_e, id: string) =>
    respondAndBroadcast(() => {
      store.set(
        'repositories',
        store.get('repositories').filter((r) => r.id !== id),
      );
      return true;
    }),
  );

  ipcMain.handle('repo:rename', (_e, id: string, name: string) =>
    respondAndBroadcast(() => {
      const repos = store.get('repositories').map((r) =>
        r.id === id ? { ...r, name: name.trim() || r.name } : r,
      );
      store.set('repositories', repos);
      return true;
    }),
  );

  ipcMain.handle('repo:moveToGroup', (_e, id: string, groupId: string | null) =>
    respondAndBroadcast(() => {
      const repos = store.get('repositories').map((r) =>
        r.id === id ? { ...r, groupId } : r,
      );
      store.set('repositories', repos);
      return true;
    }),
  );

  ipcMain.handle(
    'repo:updateAdvancedSettings',
    (_e, id: string, patch: RepoAdvancedSettings) =>
      respondAndBroadcast(() => {
        const repos = store.get('repositories').map((r) =>
          r.id === id
            ? {
                ...r,
                advancedSettings: { ...(r.advancedSettings ?? {}), ...patch },
              }
            : r,
        );
        store.set('repositories', repos);
        return true;
      }),
  );
}
