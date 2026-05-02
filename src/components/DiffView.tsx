import { useRepoStore } from '@/store/repoStore';
import DiffRenderer from './DiffRenderer';

export default function DiffView() {
  const fileDiff = useRepoStore((s) => s.fileDiff);
  const selectedFile = useRepoStore((s) => s.selectedFile);

  if (!selectedFile) {
    return (
      <div className="diff-pane">
        <div className="empty-state" style={{ flex: 1 }}>
          <span>选择文件查看差异</span>
        </div>
      </div>
    );
  }

  return (
    <div className="diff-pane">
      <div className="diff-header">
        <span style={{ fontWeight: 600 }}>
          {selectedFile.oldPath && selectedFile.oldPath !== selectedFile.path
            ? `${selectedFile.oldPath} → ${selectedFile.path}`
            : selectedFile.path}
        </span>
        {fileDiff?.binary && <span className="dim">(二进制文件)</span>}
      </div>
      <div className="diff-body">
        <DiffRenderer diff={fileDiff} />
      </div>
    </div>
  );
}
