import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Tooltip, App as AntdApp } from 'antd';
import {
  CloudDownloadOutlined,
  CloudUploadOutlined,
  ReloadOutlined,
  PullRequestOutlined,
  BranchesOutlined,
  MergeCellsOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useRepoStore } from '@/store/repoStore';
import { api, unwrap } from '@/lib/api';
import BranchPanel from './BranchPanel';
import CommitGraph from './CommitGraph';
import CommitDetailPanel from './CommitDetailPanel';
import WorkingCopy from './WorkingCopy';
import RepoSettingsModal from './RepoSettingsModal';
import { showCreateBranchModal, showMergeModal, showPushModal } from './modals';

export default function RepoView() {
  const activeRepoId = useRepoStore((s) => s.activeRepoId);
  const repositories = useRepoStore((s) => s.repositories);
  const status = useRepoStore((s) => s.status);
  const branches = useRepoStore((s) => s.branches);
  const remotes = useRepoStore((s) => s.remotes);
  const refresh = useRepoStore((s) => s.refreshActiveRepo);
  const refreshWorking = useRepoStore((s) => s.refreshWorking);
  const mergeBranchFromSource = useRepoStore((s) => s.mergeBranchFromSource);
  const loadMeta = useRepoStore((s) => s.loadMeta);
  const viewMode = useRepoStore((s) => s.viewMode);
  const loadingRepo = useRepoStore((s) => s.loadingRepo);
  const { message, modal } = AntdApp.useApp();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const repo = useMemo(
    () => repositories.find((r) => r.id === activeRepoId) ?? null,
    [activeRepoId, repositories],
  );

  useEffect(() => {
    if (!activeRepoId || !repo) return;
    const auto = repo.advancedSettings?.autoRefresh !== false;
    if (!auto) return;
    const handle = window.setInterval(() => {
      void refresh();
      void refreshWorking();
    }, 60_000);
    return () => window.clearInterval(handle);
  }, [activeRepoId, repo?.id, repo?.advancedSettings?.autoRefresh, refresh, refreshWorking]);

  if (!repo) return null;

  const runWith = async (label: string, fn: () => Promise<unknown>) => {
    const hide = message.loading(`${label}…`, 0);
    try {
      await fn();
      message.success(`${label}完成`);
      await refresh();
    } catch (e) {
      // already toasted
    } finally {
      hide();
    }
  };

  const onFetch = () => runWith('获取', () => unwrap(api.git.fetch(repo.id)));
  const onPull = () => runWith('拉取', () => unwrap(api.git.pull(repo.id)));
  const onPush = () =>
    showPushModal(modal, branches, remotes, status?.current ?? null, async (v) => {
      await runWith(`推送 ${v.localBranch} → ${v.remote}/${v.remoteBranch}`, () =>
        unwrap(
          api.git.push(repo.id, {
            remote: v.remote,
            localBranch: v.localBranch,
            remoteBranch: v.remoteBranch,
            setUpstream: v.setUpstream,
            force: v.force,
          }),
        ),
      );
    });
  const onRefresh = () =>
    runWith('刷新', async () => {
      await refreshWorking();
    });

  const aheadCount = status?.ahead ?? 0;
  const behindCount = status?.behind ?? 0;
  /** Total 「behind」 over local branches (incoming vs upstream). Push badge uses current branch 「ahead」 only. */
  const fetchBehindTotal = useMemo(() => {
    let total = 0;
    for (const b of branches) {
      if (b.isRemote) continue;
      total += b.behind ?? 0;
    }
    return total;
  }, [branches]);

  const onCreateBranch = () =>
    showCreateBranchModal(modal, branches, async ({ name, from, checkout }) => {
      await runWith('创建分支', () =>
        unwrap(api.git.createBranch(repo.id, name, from, checkout)),
      );
    });

  const onMerge = () =>
    showMergeModal(modal, branches, status?.current ?? null, async ({ source, noFF }) => {
      const hide = message.loading(`合并 ${source}…`, 0);
      try {
        const result = await mergeBranchFromSource(source, { noFF });
        if (result.ok) {
          message.success(`合并 ${source} 完成`);
          return;
        }
        if (result.conflict) {
          message.warning(
            result.conflictCount > 0
              ? `合并产生 ${result.conflictCount} 个冲突,已切换到工作区并填入说明`
              : '合并暂停,已切换到工作区',
          );
          return;
        }
        message.error(result.error);
      } finally {
        hide();
      }
    });

  return (
    <>
      <div className="repo-toolbar">
        <div className="repo-title" title={repo.path}>
          {repo.name}
        </div>
        <span className="dim" style={{ marginRight: 12 }}>
          <BranchesOutlined /> {status?.current ?? '-'}
          {status?.ahead || status?.behind ? (
            <span style={{ marginLeft: 6 }}>
              {status.ahead ? `↑${status.ahead}` : ''}
              {status.behind ? ` ↓${status.behind}` : ''}
            </span>
          ) : null}
        </span>
        <div className="spacer" />
        <Tooltip title={`获取 · 所有本地分支合计落后远程 ${fetchBehindTotal} 个提交`}>
          <Badge
            count={fetchBehindTotal}
            size="small"
            offset={[-6, 2]}
            color="#1f6feb"
            overflowCount={999}
          >
            <Button icon={<CloudDownloadOutlined />} onClick={onFetch}>
              获取
            </Button>
          </Badge>
        </Tooltip>
        <Tooltip title={`Pull · 落后远程 ${behindCount} 个 commit`}>
          <Badge
            count={behindCount}
            size="small"
            offset={[-6, 2]}
            color="#16a34a"
            overflowCount={999}
          >
            <Button icon={<PullRequestOutlined />} onClick={onPull}>
              拉取
            </Button>
          </Badge>
        </Tooltip>
        <Tooltip title={`Push · 领先远程 ${aheadCount} 个 commit`}>
          <Badge
            count={aheadCount}
            size="small"
            offset={[-6, 2]}
            color="#d97706"
            overflowCount={999}
          >
            <Button icon={<CloudUploadOutlined />} onClick={onPush}>
              推送
            </Button>
          </Badge>
        </Tooltip>
        <Button icon={<BranchesOutlined />} onClick={onCreateBranch}>
          分支
        </Button>
        <Button icon={<MergeCellsOutlined />} onClick={onMerge}>
          合并
        </Button>
        <Tooltip title="刷新">
          <Button
            icon={<ReloadOutlined spin={loadingRepo} />}
            onClick={onRefresh}
            type="text"
          />
        </Tooltip>
        <Tooltip title="仓库设置">
          <Button
            icon={<SettingOutlined />}
            onClick={() => setSettingsOpen(true)}
            type="text"
          />
        </Tooltip>
      </div>
      <div className="repo-body">
        <div className="repo-side">
          <BranchPanel />
        </div>
        <div className="repo-content">
          {viewMode === 'workspace' ? (
            <WorkingCopy />
          ) : (
            <>
              <CommitGraph />
              <CommitDetailPanel />
            </>
          )}
        </div>
      </div>
      <RepoSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        repo={repo}
        remotes={remotes}
        onSaved={() => void loadMeta()}
      />
    </>
  );
}
