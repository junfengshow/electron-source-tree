import { Fragment } from 'react';
import type { FileDiff } from '@shared/types';

interface Props {
  diff: FileDiff | null;
  emptyText?: string;
}

const PREFIX: Record<string, string> = {
  add: '+ ',
  del: '− ',
  context: '  ',
  meta: '  ',
};

export default function DiffRenderer({ diff, emptyText = '无差异' }: Props) {
  if (!diff) {
    return (
      <div className="empty-state" style={{ flex: 1 }}>
        加载差异中…
      </div>
    );
  }
  if (diff.binary) {
    return (
      <div className="empty-state" style={{ flex: 1 }}>
        二进制文件,无法显示差异
      </div>
    );
  }
  if (diff.hunks.length === 0) {
    return (
      <div className="empty-state" style={{ flex: 1 }}>
        {emptyText}
      </div>
    );
  }

  return (
    <table className="diff-table">
      <colgroup>
        <col style={{ width: 56 }} />
        <col style={{ width: 56 }} />
        <col />
      </colgroup>
      <tbody>
        {diff.hunks.map((hunk, hi) => (
          <Fragment key={hi}>
            <tr className="diff-hunk-row">
              <td colSpan={3} className="diff-hunk-header">
                {hunk.header}
              </td>
            </tr>
            {hunk.lines.map((line, li) => (
              <tr key={li} className={`diff-row ${line.type}`}>
                <td className="line-no">
                  {line.type === 'add' ? '' : line.oldLine ?? ''}
                </td>
                <td className="line-no">
                  {line.type === 'del' ? '' : line.newLine ?? ''}
                </td>
                <td className="line-content">
                  {PREFIX[line.type] ?? '  '}
                  {line.content}
                </td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
