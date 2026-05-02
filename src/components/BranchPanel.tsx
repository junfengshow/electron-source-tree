import { useMemo, useState } from 'react';
import { Badge, Dropdown, App as AntdApp, Tooltip } from 'antd';
import {
  BranchesOutlined,
  CaretDownOutlined,
  CaretRightOutlined,
  CloudOutlined,
  HistoryOutlined,
  FileTextOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import type { BranchInfo } from '@shared/types';
import { useRepoStore } from '@/store/repoStore';
import { api, unwrap } from '@/lib/api';

export default function BranchPanel() {
  const { modal, message } = AntdApp.useApp();
  const branches = useRepoStore((s) => s.branches);
  const remotes = useRepoStore((s) => s.remotes);
  const activeRepoId = useRepoStore((s) => s.activeRepoId);
  const refresh = useRepoStore((s) => s.refreshActiveRepo);
  const mergeBranchFromSource = useRepoStore((s) => s.mergeBranchFromSource);
  const viewMode = useRepoStore((s) => s.viewMode);
  const setViewMode = useRepoStore((s) => s.setViewMode);
  const workingStatus = useRepoStore((s) => s.workingStatus);
  const totalChanges =
    (workingStatus?.staged.length ?? 0) + (workingStatus?.unstaged.length ?? 0);
  const conflictCount = workingStatus?.conflicted.length ?? 0;
  const mergeInProgress = workingStatus?.mergeInProgress ?? false;

  const [openLocal, setOpenLocal] = useState(true);
  const [openRemote, setOpenRemote] = useState(true);
  const [openRemoteGroups, setOpenRemoteGroups] = useState<Record<string, boolean>>({});

  const local = branches.filter((b) => !b.isRemote);
  const remoteByName = useMemo(() => {
    const map = new Map<string, BranchInfo[]>();
    for (const r of remotes) map.set(r.name, []);
    for (const b of branches) {
      if (!b.isRemote || !b.remoteName) continue;
      if (!map.has(b.remoteName)) map.set(b.remoteName, []);
      map.get(b.remoteName)!.push(b);
    }
    return map;
  }, [branches, remotes]);

  const runWith = async (label: string, fn: () => Promise<unknown>) => {
    const hide = message.loading(`${label}…`, 0);
    try {
      await fn();
      message.success(`${label}完成`);
      await refresh();
    } catch {
      // toasted
    } finally {
      hide();
    }
  };

  const handleCheckoutLocal = (b: BranchInfo) => {
    if (!activeRepoId || b.isCurrent) return;
    runWith(`切换到 ${b.name}`, () => unwrap(api.git.checkout(activeRepoId, b.name)));
  };

  const handleCheckoutRemote = (b: BranchInfo) => {
    if (!activeRepoId) return;
    runWith(`检出远程 ${b.fullName.replace('remotes/', '')}`, () =>
      unwrap(api.git.checkout(activeRepoId, b.fullName.replace('remotes/', ''))),
    );
  };

  const handleDeleteLocal = (b: BranchInfo, force = false) => {
    if (!activeRepoId) return;
    modal.confirm({
      title: `${force ? '强制删除' : '删除'}本地分支「${b.name}」?`,
      okType: 'danger',
      onOk: () =>
        runWith(`删除 ${b.name}`, () =>
          unwrap(api.git.deleteBranch(activeRepoId, b.name, force)),
        ),
    });
  };

  const handleDeleteRemote = (b: BranchInfo) => {
    if (!activeRepoId || !b.remoteName) return;
    modal.confirm({
      title: `删除远程分支「${b.remoteName}/${b.name}」?`,
      content: '将通过 git push --delete 在远程仓库执行删除。',
      okType: 'danger',
      onOk: () =>
        runWith(`删除远程 ${b.remoteName}/${b.name}`, () =>
          unwrap(api.git.deleteRemoteBranch(activeRepoId, b.remoteName!, b.name)),
        ),
    });
  };

  const handleMergeFrom = (b: BranchInfo) => {
    if (!activeRepoId) return;
    const sourceName = b.isRemote ? b.fullName.replace('remotes/', '') : b.name;
    modal.confirm({
      title: `合并「${sourceName}」到当前分支?`,
      onOk: async () => {
        const hide = message.loading(`合并 ${sourceName}…`, 0);
        try {
          const result = await mergeBranchFromSource(sourceName, {});
          if (result.ok) {
            message.success(`合并 ${sourceName} 完成`);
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
      },
    });
  };

  const renderLocalRow = (b: BranchInfo) => (
    <Dropdown
      key={b.fullName}
      trigger={['contextMenu']}
      menu={{
        items: [
          {
            key: 'checkout',
            label: '切换到此分支',
            disabled: b.isCurrent,
            onClick: () => handleCheckoutLocal(b),
          },
          { key: 'merge', label: '合并到当前分支', disabled: b.isCurrent, onClick: () => handleMergeFrom(b) },
          { type: 'divider' },
          { key: 'delete', label: '删除分支', disabled: b.isCurrent, onClick: () => handleDeleteLocal(b, false) },
          {
            key: 'delete-force',
            label: '强制删除',
            danger: true,
            disabled: b.isCurrent,
            onClick: () => handleDeleteLocal(b, true),
          },
        ],
      }}
    >
      <div
        className={`branch-row ${b.isCurrent ? 'current' : ''}`}
        onDoubleClick={() => handleCheckoutLocal(b)}
        title={b.name}
      >
        <BranchesOutlined style={{ fontSize: 11 }} />
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {b.name}
        </span>
        {(b.ahead || b.behind) && (
          <span className="ahead-behind">
            {b.ahead ? `↑${b.ahead}` : ''}
            {b.behind ? ` ↓${b.behind}` : ''}
          </span>
        )}
      </div>
    </Dropdown>
  );

  const renderRemoteRow = (b: BranchInfo) => (
    <Dropdown
      key={b.fullName}
      trigger={['contextMenu']}
      menu={{
        items: [
          { key: 'checkout', label: '检出此远程分支', onClick: () => handleCheckoutRemote(b) },
          { key: 'merge', label: '合并到当前分支', onClick: () => handleMergeFrom(b) },
          { type: 'divider' },
          {
            key: 'delete-remote',
            label: '删除远程分支',
            danger: true,
            onClick: () => handleDeleteRemote(b),
          },
        ],
      }}
    >
      <div className="branch-row" onDoubleClick={() => handleCheckoutRemote(b)} title={b.name}>
        <BranchesOutlined style={{ fontSize: 11 }} />
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {b.name}
        </span>
      </div>
    </Dropdown>
  );

  return (
    <>
      <div className="repo-side-section">
        <div className="repo-side-section-title">
          <span>工作空间</span>
        </div>
        <div className="repo-side-section-body" style={{ maxHeight: 'none' }}>
          <div
            className={`workspace-row ${viewMode === 'workspace' ? 'active' : ''} ${
              conflictCount > 0 ? 'has-conflict' : ''
            }`}
            onClick={() => setViewMode('workspace')}
            title={
              conflictCount > 0
                ? `有 ${conflictCount} 个冲突文件待解决`
                : mergeInProgress
                  ? '合并进行中'
                  : '查看工作区文件状态'
            }
          >
            <FileTextOutlined />
            <span style={{ flex: 1 }}>文件状态</span>
            {conflictCount > 0 ? (
              <Badge
                count={
                  <span className="conflict-count-badge">
                    <WarningOutlined /> {conflictCount}
                  </span>
                }
              />
            ) : mergeInProgress ? (
              <Tooltip title="合并进行中">
                <WarningOutlined style={{ color: '#d97706' }} />
              </Tooltip>
            ) : (
              totalChanges > 0 && (
                <Badge
                  count={totalChanges}
                  size="small"
                  style={{ backgroundColor: '#1f6feb' }}
                />
              )
            )}
          </div>
          <div
            className={`workspace-row ${viewMode === 'history' ? 'active' : ''}`}
            onClick={() => setViewMode('history')}
          >
            <HistoryOutlined />
            <span style={{ flex: 1 }}>历史</span>
          </div>
        </div>
      </div>

      <div className="repo-side-section">
        <div className="repo-side-section-title" onClick={() => setOpenLocal((v) => !v)}>
          <span>
            {openLocal ? <CaretDownOutlined /> : <CaretRightOutlined />} 本地分支 ({local.length})
          </span>
        </div>
        {openLocal && (
          <div className="repo-side-section-body" style={{ maxHeight: 'none' }}>
            {local.map(renderLocalRow)}
            {local.length === 0 && (
              <div className="dim" style={{ padding: '8px 14px', fontSize: 12 }}>
                暂无本地分支
              </div>
            )}
          </div>
        )}
      </div>

      <div className="repo-side-section" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div className="repo-side-section-title" onClick={() => setOpenRemote((v) => !v)}>
          <span>
            {openRemote ? <CaretDownOutlined /> : <CaretRightOutlined />} 远程分支
          </span>
          <Tooltip title="远程数量">
            <span className="dim">{remotes.length}</span>
          </Tooltip>
        </div>
        {openRemote && (
          <div className="repo-side-section-body" style={{ flex: 1, maxHeight: 'none' }}>
            {remotes.length === 0 && (
              <div className="dim" style={{ padding: '8px 14px', fontSize: 12 }}>
                未配置远程仓库
              </div>
            )}
            {remotes.map((r) => {
              const list = remoteByName.get(r.name) ?? [];
              const opened = openRemoteGroups[r.name] ?? true;
              return (
                <div key={r.name}>
                  <div
                    className="branch-row"
                    style={{ paddingLeft: 12, fontWeight: 600, color: '#4e5969' }}
                    onClick={() =>
                      setOpenRemoteGroups((s) => ({ ...s, [r.name]: !opened }))
                    }
                  >
                    {opened ? <CaretDownOutlined /> : <CaretRightOutlined />}
                    <CloudOutlined style={{ fontSize: 11 }} />
                    <span style={{ flex: 1 }}>{r.name}</span>
                    <span className="dim" style={{ fontSize: 11 }}>
                      {list.length}
                    </span>
                  </div>
                  {opened && list.map(renderRemoteRow)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
