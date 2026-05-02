import dayjs from 'dayjs';
import { Spin } from 'antd';
import { useRepoStore } from '@/store/repoStore';
import DiffView from './DiffView';
import type { FileChange } from '@shared/types';

function statusLabel(status: FileChange['status']): string {
  switch (status) {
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
    default:
      return '·';
  }
}

export default function CommitDetailPanel() {
  const commitDetail = useRepoStore((s) => s.commitDetail);
  const selectedFile = useRepoStore((s) => s.selectedFile);
  const selectFile = useRepoStore((s) => s.selectFile);
  const loading = useRepoStore((s) => s.loadingDetail);

  if (!commitDetail) {
    return (
      <div className="commit-bottom">
        <div className="empty-state" style={{ flex: 1 }}>
          <span>选择左上方的提交查看详情</span>
        </div>
      </div>
    );
  }

  const { commit, files } = commitDetail;

  return (
    <div className="commit-bottom">
      <div className="commit-files">
        <div className="commit-detail-summary">
          <div className="subject">{commit.subject}</div>
          <div className="meta">
            提交: <span style={{ fontFamily: 'monospace' }}>{commit.shortHash}</span>
            {commit.parents.length > 0 && (
              <>
                {' '}
                · 父级:{' '}
                <span style={{ fontFamily: 'monospace' }}>
                  {commit.parents.map((p) => p.slice(0, 7)).join(', ')}
                </span>
              </>
            )}
          </div>
          <div className="meta">
            作者: {commit.authorName} &lt;{commit.authorEmail}&gt;
          </div>
          <div className="meta">日期: {dayjs(commit.timestamp).format('YYYY-MM-DD HH:mm:ss')}</div>
          {commit.body && (
            <div style={{ marginTop: 6, whiteSpace: 'pre-wrap', color: '#4e5969' }}>
              {commit.body}
            </div>
          )}
        </div>
        <div className="commit-files-header">变更文件 ({files.length})</div>
        {loading && (
          <div style={{ padding: 16, textAlign: 'center' }}>
            <Spin size="small" />
          </div>
        )}
        {files.map((f) => {
          const active =
            selectedFile?.path === f.path && (selectedFile.oldPath ?? '') === (f.oldPath ?? '');
          return (
            <div
              key={f.path + (f.oldPath ?? '')}
              className={`file-row ${active ? 'selected' : ''}`}
              onClick={() => selectFile(f.path, f.oldPath)}
              title={f.oldPath && f.oldPath !== f.path ? `${f.oldPath} → ${f.path}` : f.path}
            >
              <span className={`file-status ${f.status}`}>{statusLabel(f.status)}</span>
              <span className="file-name">{f.path}</span>
              <span className="file-stat">
                {typeof f.insertions === 'number' && (
                  <span style={{ color: '#16a34a' }}>+{f.insertions}</span>
                )}
                {typeof f.deletions === 'number' && (
                  <span style={{ color: '#dc2626', marginLeft: 4 }}>−{f.deletions}</span>
                )}
              </span>
            </div>
          );
        })}
        {files.length === 0 && !loading && (
          <div className="dim" style={{ padding: 12, fontSize: 12 }}>
            没有文件变更
          </div>
        )}
      </div>
      <DiffView />
    </div>
  );
}
