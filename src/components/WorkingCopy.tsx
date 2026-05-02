import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Dropdown,
  Input,
  App as AntdApp,
  Space,
  Tooltip,
} from 'antd';
import {
  CaretDownOutlined,
  CaretRightOutlined,
  PlusOutlined,
  MinusOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useRepoStore, type WorkingFileSelection } from '@/store/repoStore';
import type { WorkingFile } from '@shared/types';
import { api } from '@/lib/api';
import DiffRenderer from './DiffRenderer';

const STATUS_LABEL: Record<WorkingFile['status'], string> = {
  A: 'A',
  M: 'M',
  D: 'D',
  R: 'R',
  C: 'C',
  U: 'U',
  '?': '?',
  ' ': '·',
};

function FileList({
  title,
  files,
  staged,
  selection,
  expanded,
  conflictPaths,
  onToggleExpand,
  onSelect,
  onToggleAll,
  onToggleOne,
  onAction,
  onShowInFolder,
}: {
  title: string;
  files: WorkingFile[];
  staged: boolean;
  selection: WorkingFileSelection | null;
  expanded: boolean;
  conflictPaths: Set<string>;
  onToggleExpand: () => void;
  onSelect: (sel: WorkingFileSelection) => void;
  onToggleAll: () => void;
  onToggleOne: (path: string) => void;
  onAction: (action: 'discard' | 'remove', file: WorkingFile) => void;
  onShowInFolder: (file: WorkingFile) => void;
}) {
  return (
    <div className="working-section">
      <div className="working-section-header">
        <Checkbox
          checked={staged && files.length > 0}
          disabled={files.length === 0}
          onChange={onToggleAll}
          onClick={(e) => e.stopPropagation()}
        />
        <div
          className="working-section-title"
          onClick={onToggleExpand}
          style={{ cursor: 'pointer' }}
        >
          {expanded ? <CaretDownOutlined /> : <CaretRightOutlined />}
          <span style={{ marginLeft: 4 }}>{title}</span>
          <span className="dim" style={{ marginLeft: 6 }}>
            ({files.length})
          </span>
        </div>
      </div>
      {expanded && (
        <div className="working-section-body">
          {files.length === 0 && (
            <div className="dim" style={{ padding: '6px 12px', fontSize: 12 }}>
              {staged ? '没有已暂存的文件' : '没有改动'}
            </div>
          )}
          {files.map((f) => {
            const isActive =
              selection?.path === f.path && selection.staged === staged;
            const isConflict = conflictPaths.has(f.path);
            const canStageInConflict = isConflict && !staged;
            return (
              <Dropdown
                key={`${staged ? 's' : 'u'}:${f.path}`}
                trigger={['contextMenu']}
                menu={{
                  items: isConflict
                    ? [
                        {
                          key: 'stage',
                          label: '标记为已解决(暂存)',
                          onClick: () => onToggleOne(f.path),
                        },
                        {
                          key: 'show',
                          label: '在 Finder 中显示',
                          onClick: () => onShowInFolder(f),
                        },
                      ]
                    : staged
                      ? [
                          {
                            key: 'unstage',
                            label: '取消暂存',
                            onClick: () => onToggleOne(f.path),
                          },
                          {
                            key: 'show',
                            label: '在 Finder 中显示',
                            onClick: () => onShowInFolder(f),
                          },
                        ]
                      : [
                          {
                            key: 'stage',
                            label: '暂存文件',
                            onClick: () => onToggleOne(f.path),
                          },
                          {
                            key: 'discard',
                            label: f.status === '?' ? '删除文件' : '丢弃改动',
                            danger: true,
                            onClick: () =>
                              onAction(f.status === '?' ? 'remove' : 'discard', f),
                          },
                          {
                            key: 'show',
                            label: '在 Finder 中显示',
                            onClick: () => onShowInFolder(f),
                          },
                        ],
                }}
              >
                <div
                  className={`working-file-row ${isActive ? 'selected' : ''} ${
                    isConflict ? 'conflict' : ''
                  }`}
                  onClick={() =>
                    onSelect({ path: f.path, staged, oldPath: f.oldPath })
                  }
                  title={
                    isConflict
                      ? `${f.path} (存在冲突,请手动解决后暂存)`
                      : f.oldPath && f.oldPath !== f.path
                        ? `${f.oldPath} → ${f.path}`
                        : f.path
                  }
                >
                  <Checkbox
                    checked={staged}
                    onChange={() => onToggleOne(f.path)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className={`file-status ${isConflict ? 'U' : f.status}`}>
                    {isConflict ? '!' : STATUS_LABEL[f.status]}
                  </span>
                  <span className="file-name">
                    {f.oldPath && f.oldPath !== f.path
                      ? `${f.oldPath} → ${f.path}`
                      : f.path}
                  </span>
                  {isConflict && (
                    <span className="conflict-tag">
                      <WarningOutlined /> 冲突
                    </span>
                  )}
                  {!isConflict && f.partiallyStaged && (
                    <span className="dim" style={{ fontSize: 10 }}>
                      part
                    </span>
                  )}
                  {canStageInConflict && (
                    <Tooltip title="解决后点击此处标记为已解决">
                      <span className="dim" style={{ fontSize: 10 }}>
                        待解决
                      </span>
                    </Tooltip>
                  )}
                </div>
              </Dropdown>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function WorkingCopy() {
  const { modal, message } = AntdApp.useApp();
  const activeRepoId = useRepoStore((s) => s.activeRepoId);
  const ws = useRepoStore((s) => s.workingStatus);
  const selection = useRepoStore((s) => s.workingSelection);
  const stage = useRepoStore((s) => s.stage);
  const unstage = useRepoStore((s) => s.unstage);
  const discard = useRepoStore((s) => s.discard);
  const commit = useRepoStore((s) => s.commit);
  const selectWorkingFile = useRepoStore((s) => s.selectWorkingFile);
  const refreshWorking = useRepoStore((s) => s.refreshWorking);
  const loadingWorking = useRepoStore((s) => s.loadingWorking);

  const [stagedExpanded, setStagedExpanded] = useState(true);
  const [unstagedExpanded, setUnstagedExpanded] = useState(true);
  const [commitMessage, setCommitMessage] = useState('');
  const [committing, setCommitting] = useState(false);

  const mergeAbort = useRepoStore((s) => s.mergeAbort);
  const mergeContinue = useRepoStore((s) => s.mergeContinue);
  const pendingDraft = useRepoStore((s) => s.pendingWorkspaceCommitMessage);
  const clearPendingWorkspaceCommitMessage = useRepoStore(
    (s) => s.clearPendingWorkspaceCommitMessage,
  );

  useEffect(() => {
    if (!pendingDraft) return;
    setCommitMessage(pendingDraft);
    clearPendingWorkspaceCommitMessage();
  }, [pendingDraft, clearPendingWorkspaceCommitMessage]);

  const stagedFiles = ws?.staged ?? [];
  const unstagedFiles = ws?.unstaged ?? [];
  const hasStaged = stagedFiles.length > 0;
  const totalChanges = stagedFiles.length + unstagedFiles.length;
  const conflictPaths = useMemo(
    () => new Set(ws?.conflicted ?? []),
    [ws?.conflicted],
  );
  const hasConflict = conflictPaths.size > 0;
  const mergeInProgress = ws?.mergeInProgress ?? false;

  const handleStageAll = () => stage('all');
  const handleUnstageAll = () => unstage('all');

  const handleStageOne = (path: string) => stage([path]);
  const handleUnstageOne = (path: string) => unstage([path]);

  const handleDiscard = (files: WorkingFile[], removeUntracked: boolean) => {
    if (files.length === 0) return;
    modal.confirm({
      title: removeUntracked
        ? `删除 ${files.length} 个未跟踪文件?`
        : `丢弃 ${files.length} 个文件的改动?`,
      content: '该操作不可撤销。',
      okType: 'danger',
      onOk: () => discard(files.map((f) => f.path)),
    });
  };

  const handleShowInFolder = (file: WorkingFile) => {
    if (!activeRepoId) return;
    void api.shell.showInFolder(activeRepoId, file.path);
  };

  const handleCommit = async () => {
    if (!commitMessage.trim()) {
      message.warning('请输入提交信息');
      return;
    }
    if (!hasStaged) {
      message.warning('没有已暂存的更改可提交');
      return;
    }
    setCommitting(true);
    try {
      await commit(commitMessage.trim());
      setCommitMessage('');
      message.success('提交成功');
    } catch {
      // already toasted
    } finally {
      setCommitting(false);
    }
  };

  const handleAbortMerge = () => {
    modal.confirm({
      title: '中止合并?',
      content: '所有未提交的合并改动都会被回滚到合并前状态。',
      okType: 'danger',
      onOk: async () => {
        try {
          await mergeAbort();
          message.success('已中止合并');
        } catch {
          // toasted
        }
      },
    });
  };

  const handleContinueMerge = async () => {
    if (hasConflict) {
      message.warning('仍有未解决的冲突,请先解决并暂存');
      return;
    }
    if (!hasStaged) {
      message.warning('请先暂存解决后的文件');
      return;
    }
    setCommitting(true);
    try {
      await mergeContinue(commitMessage.trim() || undefined);
      setCommitMessage('');
      message.success('合并完成');
    } catch {
      // toasted
    } finally {
      setCommitting(false);
    }
  };

  if (!ws) {
    return (
      <div className="working-pane">
        <div className="empty-state">{loadingWorking ? '加载中…' : '暂无数据'}</div>
      </div>
    );
  }

  return (
    <div className="working-pane">
      {(mergeInProgress || hasConflict) && (
        <Alert
          className="merge-banner"
          type={hasConflict ? 'error' : 'warning'}
          showIcon
          icon={<WarningOutlined />}
          message={
            hasConflict
              ? `合并冲突:有 ${conflictPaths.size} 个文件需要解决`
              : '合并进行中:所有冲突已解决,可继续合并'
          }
          description={
            hasConflict
              ? '请编辑下方红色高亮的文件,处理冲突标记后将文件标记为已解决(暂存),最后点击"继续合并"提交。'
              : '点击"继续合并"以创建合并提交,或中止合并回到合并前状态。'
          }
          action={
            <Space>
              <Button danger size="small" onClick={handleAbortMerge}>
                中止合并
              </Button>
              <Button
                type="primary"
                size="small"
                disabled={hasConflict || !hasStaged || committing}
                loading={committing}
                onClick={handleContinueMerge}
              >
                继续合并
              </Button>
            </Space>
          }
        />
      )}
      <div className="working-toolbar">
        <span className="working-summary">
          {totalChanges === 0 ? '工作区干净' : `共 ${totalChanges} 项变更`}
          {hasConflict && (
            <span style={{ color: '#dc2626', marginLeft: 8 }}>
              · {conflictPaths.size} 冲突
            </span>
          )}
        </span>
        <div style={{ flex: 1 }} />
        <Tooltip title="暂存全部改动">
          <Button
            size="small"
            icon={<PlusOutlined />}
            disabled={unstagedFiles.length === 0}
            onClick={handleStageAll}
          >
            暂存全部
          </Button>
        </Tooltip>
        <Tooltip title="取消暂存全部">
          <Button
            size="small"
            icon={<MinusOutlined />}
            disabled={!hasStaged}
            onClick={handleUnstageAll}
          >
            取消暂存
          </Button>
        </Tooltip>
        <Tooltip title="丢弃所有未暂存改动 / 删除所有未跟踪文件">
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            disabled={unstagedFiles.length === 0}
            onClick={() =>
              handleDiscard(
                unstagedFiles,
                unstagedFiles.every((f) => f.status === '?'),
              )
            }
          >
            丢弃全部
          </Button>
        </Tooltip>
        <Dropdown
          menu={{
            items: [
              {
                key: 'refresh',
                label: '刷新',
                onClick: () => refreshWorking(),
              },
            ],
          }}
        >
          <Button size="small" icon={<EllipsisOutlined />} />
        </Dropdown>
      </div>

      <div className="working-body">
        <div className="working-files">
          <FileList
            title="已暂存文件"
            staged
            files={stagedFiles}
            selection={selection}
            expanded={stagedExpanded}
            conflictPaths={conflictPaths}
            onToggleExpand={() => setStagedExpanded((v) => !v)}
            onSelect={selectWorkingFile}
            onToggleAll={handleUnstageAll}
            onToggleOne={handleUnstageOne}
            onAction={() => {}}
            onShowInFolder={handleShowInFolder}
          />
          <FileList
            title="未暂存文件"
            staged={false}
            files={unstagedFiles}
            selection={selection}
            expanded={unstagedExpanded}
            conflictPaths={conflictPaths}
            onToggleExpand={() => setUnstagedExpanded((v) => !v)}
            onSelect={selectWorkingFile}
            onToggleAll={handleStageAll}
            onToggleOne={handleStageOne}
            onAction={(action, file) =>
              handleDiscard([file], action === 'remove')
            }
            onShowInFolder={handleShowInFolder}
          />
        </div>
        <div className="working-diff">
          <WorkingDiffPane />
        </div>
      </div>

      <div className="working-commit">
        <Input.TextArea
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          placeholder={
            hasStaged
              ? '请输入提交信息(Ctrl/⌘ + Enter 提交)'
              : '请先暂存要提交的更改'
          }
          autoSize={{ minRows: 2, maxRows: 5 }}
          disabled={!hasStaged || committing}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleCommit();
            }
          }}
        />
        <div className="working-commit-actions">
          <span className="dim" style={{ fontSize: 12 }}>
            将提交 {stagedFiles.length} 个文件到 {ws.current ?? '当前分支'}
          </span>
          <Button
            type="primary"
            loading={committing}
            disabled={!hasStaged || !commitMessage.trim()}
            onClick={handleCommit}
          >
            提交
          </Button>
        </div>
      </div>
    </div>
  );
}

function WorkingDiffPane() {
  const selection = useRepoStore((s) => s.workingSelection);
  const diff = useRepoStore((s) => s.workingDiff);

  if (!selection) {
    return (
      <div className="diff-pane">
        <div className="empty-state" style={{ flex: 1 }}>
          <span>选择文件查看改动</span>
        </div>
      </div>
    );
  }

  return (
    <div className="diff-pane">
      <div className="diff-header">
        <span style={{ fontWeight: 600 }}>
          {selection.oldPath && selection.oldPath !== selection.path
            ? `${selection.oldPath} → ${selection.path}`
            : selection.path}
        </span>
        <span className="dim">({selection.staged ? '已暂存' : '未暂存'})</span>
      </div>
      <div className="diff-body">
        <DiffRenderer diff={diff} />
      </div>
    </div>
  );
}
