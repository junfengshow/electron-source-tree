import { create } from 'zustand';
import type {
  BranchInfo,
  CommitInfo,
  CommitDetail,
  FileDiff,
  RemoteInfo,
  RepoGroup,
  RepoStatus,
  Repository,
  WorkingStatus,
} from '@shared/types';
import { api, unwrap } from '@/lib/api';

export type RepoViewMode = 'history' | 'workspace';

export type MergeBranchResult =
  | { ok: true }
  | { ok: false; conflict: true; conflictCount: number }
  | { ok: false; conflict: false; error: string };

export interface WorkingFileSelection {
  path: string;
  staged: boolean;
  oldPath?: string;
}

interface RepoStoreState {
  groups: RepoGroup[];
  repositories: Repository[];
  activeRepoId: string | null;
  filter: string;
  loadingMeta: boolean;

  viewMode: RepoViewMode;

  branches: BranchInfo[];
  remotes: RemoteInfo[];
  commits: CommitInfo[];
  status: RepoStatus | null;
  selectedCommit: string | null;
  commitDetail: CommitDetail | null;
  selectedFile: { path: string; oldPath?: string } | null;
  fileDiff: FileDiff | null;
  loadingRepo: boolean;
  loadingDetail: boolean;

  workingStatus: WorkingStatus | null;
  workingSelection: WorkingFileSelection | null;
  workingDiff: FileDiff | null;
  loadingWorking: boolean;
  /** One-shot draft for the workspace commit textarea (e.g. after merge conflicts). */
  pendingWorkspaceCommitMessage: string | null;

  loadMeta: () => Promise<void>;
  /** Set the active repo without loading any git data (used by main window for highlight only). */
  selectRepo: (id: string | null) => void;
  setActiveRepo: (id: string | null) => Promise<void>;
  refreshActiveRepo: () => Promise<void>;
  selectCommit: (hash: string | null) => Promise<void>;
  selectFile: (path: string | null, oldPath?: string) => Promise<void>;
  setFilter: (filter: string) => void;
  setViewMode: (mode: RepoViewMode) => Promise<void>;

  refreshWorking: () => Promise<void>;
  selectWorkingFile: (selection: WorkingFileSelection | null) => Promise<void>;
  stage: (files: string[] | 'all') => Promise<void>;
  unstage: (files: string[] | 'all') => Promise<void>;
  discard: (files: string[]) => Promise<void>;
  commit: (message: string, options?: { amend?: boolean; allowEmpty?: boolean }) => Promise<void>;
  mergeAbort: () => Promise<void>;
  mergeContinue: (message?: string) => Promise<void>;

  clearPendingWorkspaceCommitMessage: () => void;
  buildMergeConflictCommitDraft: (sourceBranch: string) => Promise<void>;
  mergeBranchFromSource: (
    source: string,
    opts?: { noFF?: boolean },
  ) => Promise<MergeBranchResult>;

  addGroup: (name: string) => Promise<void>;
  removeGroup: (id: string) => Promise<void>;
  renameGroup: (id: string, name: string) => Promise<void>;
  toggleGroup: (id: string, expanded: boolean) => Promise<void>;

  addRepository: (input: { path: string; name?: string; groupId?: string | null }) => Promise<void>;
  removeRepository: (id: string) => Promise<void>;
  renameRepository: (id: string, name: string) => Promise<void>;
  moveRepoToGroup: (id: string, groupId: string | null) => Promise<void>;
}

export const useRepoStore = create<RepoStoreState>((set, get) => ({
  groups: [],
  repositories: [],
  activeRepoId: null,
  filter: '',
  loadingMeta: false,

  viewMode: 'history',

  branches: [],
  remotes: [],
  commits: [],
  status: null,
  selectedCommit: null,
  commitDetail: null,
  selectedFile: null,
  fileDiff: null,
  loadingRepo: false,
  loadingDetail: false,

  workingStatus: null,
  workingSelection: null,
  workingDiff: null,
  loadingWorking: false,
  pendingWorkspaceCommitMessage: null,

  setFilter: (filter) => set({ filter }),

  async loadMeta() {
    set({ loadingMeta: true });
    try {
      const [groups, repositories] = await Promise.all([
        unwrap(api.group.list()),
        unwrap(api.repo.list()),
      ]);
      set({ groups, repositories });
      const activeId = get().activeRepoId;
      if (activeId && !repositories.find((r) => r.id === activeId)) {
        set({ activeRepoId: null });
      }
    } finally {
      set({ loadingMeta: false });
    }
  },

  selectRepo(id) {
    set({ activeRepoId: id });
  },

  async setActiveRepo(id) {
    set({
      activeRepoId: id,
      branches: [],
      remotes: [],
      commits: [],
      status: null,
      selectedCommit: null,
      commitDetail: null,
      selectedFile: null,
      fileDiff: null,
      workingStatus: null,
      workingSelection: null,
      workingDiff: null,
      viewMode: 'history',
      pendingWorkspaceCommitMessage: null,
    });
    if (id) {
      await get().refreshActiveRepo();
      await get().refreshWorking();
    }
  },

  async setViewMode(mode) {
    set({ viewMode: mode });
    if (mode === 'workspace') await get().refreshWorking();
    else await get().refreshActiveRepo();
  },

  async refreshActiveRepo() {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    set({ loadingRepo: true });
    try {
      const [branches, remotes, commits, status] = await Promise.all([
        unwrap(api.git.branches(activeRepoId)),
        unwrap(api.git.remotes(activeRepoId)),
        unwrap(api.git.commits(activeRepoId, { limit: 500, all: true })),
        unwrap(api.git.status(activeRepoId)),
      ]);
      set({ branches, remotes, commits, status });
      const firstHash = commits[0]?.hash ?? null;
      const currentSelected = get().selectedCommit;
      if (firstHash && (!currentSelected || !commits.find((c) => c.hash === currentSelected))) {
        await get().selectCommit(firstHash);
      } else if (currentSelected) {
        await get().selectCommit(currentSelected);
      }
    } finally {
      set({ loadingRepo: false });
    }
  },

  async selectCommit(hash) {
    const { activeRepoId } = get();
    set({ selectedCommit: hash, commitDetail: null, selectedFile: null, fileDiff: null });
    if (!activeRepoId || !hash) return;
    set({ loadingDetail: true });
    try {
      const detail = await unwrap(api.git.commitDetail(activeRepoId, hash));
      set({ commitDetail: detail });
      const firstFile = detail.files[0];
      if (firstFile) {
        await get().selectFile(firstFile.path, firstFile.oldPath);
      }
    } finally {
      set({ loadingDetail: false });
    }
  },

  async selectFile(path, oldPath) {
    const { activeRepoId, selectedCommit } = get();
    if (!path) {
      set({ selectedFile: null, fileDiff: null });
      return;
    }
    set({ selectedFile: { path, oldPath }, fileDiff: null });
    if (!activeRepoId || !selectedCommit) return;
    const diff = await unwrap(api.git.fileDiff(activeRepoId, selectedCommit, path, oldPath));
    set({ fileDiff: diff });
  },

  async refreshWorking() {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    set({ loadingWorking: true });
    try {
      const ws = await unwrap(api.git.workingStatus(activeRepoId));
      const status = await unwrap(api.git.status(activeRepoId));
      set({ workingStatus: ws, status });

      const sel = get().workingSelection;
      const exists = sel
        ? (sel.staged ? ws.staged : ws.unstaged).some((f) => f.path === sel.path)
        : false;
      if (!exists) {
        const first =
          ws.unstaged[0] ?? ws.staged[0] ?? null;
        if (first) {
          await get().selectWorkingFile({
            path: first.path,
            staged: first.staged,
            oldPath: first.oldPath,
          });
        } else {
          set({ workingSelection: null, workingDiff: null });
        }
      } else if (sel) {
        await get().selectWorkingFile(sel);
      }
    } finally {
      set({ loadingWorking: false });
    }
  },

  async selectWorkingFile(selection) {
    const { activeRepoId } = get();
    set({ workingSelection: selection, workingDiff: null });
    if (!activeRepoId || !selection) return;
    const diff = await unwrap(
      api.git.workingDiff(activeRepoId, selection.path, selection.staged, selection.oldPath),
    );
    set({ workingDiff: diff });
  },

  async stage(files) {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.stage(activeRepoId, files));
    await get().refreshWorking();
  },

  async unstage(files) {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.unstage(activeRepoId, files));
    await get().refreshWorking();
  },

  async discard(files) {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.discard(activeRepoId, files));
    await get().refreshWorking();
  },

  async commit(message, options) {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.commit(activeRepoId, message, options));
    await get().refreshWorking();
    await get().refreshActiveRepo();
  },

  async mergeAbort() {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.mergeAbort(activeRepoId));
    await get().refreshWorking();
    await get().refreshActiveRepo();
  },

  async mergeContinue(message) {
    const { activeRepoId } = get();
    if (!activeRepoId) return;
    await unwrap(api.git.mergeContinue(activeRepoId, message));
    await get().refreshWorking();
    await get().refreshActiveRepo();
  },

  clearPendingWorkspaceCommitMessage() {
    set({ pendingWorkspaceCommitMessage: null });
  },

  async buildMergeConflictCommitDraft(sourceBranch: string) {
    const { activeRepoId, workingStatus } = get();
    if (!activeRepoId) return;
    const conflicted = workingStatus?.conflicted ?? [];
    const msgRes = await api.git.mergeMessage(activeRepoId);
    const raw = msgRes.ok ? msgRes.data : null;
    const fallback = `合并 ${sourceBranch}`;
    const header = (() => {
      if (!raw) return fallback;
      const lines = raw.split(/\r?\n/);
      const kept = lines.filter((l) => {
        const t = l.trim();
        return t.length > 0 && !t.startsWith('#');
      });
      const text = kept.join('\n').trim();
      return text || fallback;
    })();
    const tail =
      conflicted.length > 0
        ? [
            '',
            '【合并冲突 — 请逐个解决冲突并暂存;完成后可使用「继续合并」或下方「提交」】',
            '',
            '冲突文件:',
            ...conflicted.map((p) => `- ${p}`),
          ]
        : ['', '【合并进行中 — 请检查工作区并完成合并】'];
    set({ pendingWorkspaceCommitMessage: [header, ...tail].join('\n') });
  },

  async mergeBranchFromSource(source, opts): Promise<MergeBranchResult> {
    const repoId = get().activeRepoId;
    if (!repoId) {
      return { ok: false, conflict: false, error: '未选择仓库' };
    }
    const res = await api.git.mergeBranch(repoId, source, opts ?? {});
    if (res.ok) {
      await get().refreshActiveRepo();
      await get().refreshWorking();
      return { ok: true };
    }
    await get().refreshWorking();
    const ws = get().workingStatus;
    const conflictCount = ws?.conflicted.length ?? 0;
    const inMerge = ws?.mergeInProgress ?? false;
    if (conflictCount > 0 || inMerge) {
      await get().buildMergeConflictCommitDraft(source);
      await get().setViewMode('workspace');
      return { ok: false, conflict: true, conflictCount };
    }
    await get().refreshActiveRepo();
    return { ok: false, conflict: false, error: res.error ?? '合并失败' };
  },

  async addGroup(name) {
    await unwrap(api.group.add(name));
    await get().loadMeta();
  },
  async removeGroup(id) {
    await unwrap(api.group.remove(id));
    await get().loadMeta();
  },
  async renameGroup(id, name) {
    await unwrap(api.group.rename(id, name));
    await get().loadMeta();
  },
  async toggleGroup(id, expanded) {
    await unwrap(api.group.toggle(id, expanded));
    set((s) => ({
      groups: s.groups.map((g) => (g.id === id ? { ...g, expanded } : g)),
    }));
  },

  async addRepository(input) {
    await unwrap(api.repo.add(input));
    await get().loadMeta();
  },
  async removeRepository(id) {
    await unwrap(api.repo.remove(id));
    if (get().activeRepoId === id) await get().setActiveRepo(null);
    await get().loadMeta();
  },
  async renameRepository(id, name) {
    await unwrap(api.repo.rename(id, name));
    await get().loadMeta();
  },
  async moveRepoToGroup(id, groupId) {
    await unwrap(api.repo.moveToGroup(id, groupId));
    await get().loadMeta();
  },
}));
