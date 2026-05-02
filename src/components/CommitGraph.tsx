import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useRepoStore } from '@/store/repoStore';
import {
  GRAPH_COLUMN_WIDTH,
  GRAPH_NODE_RADIUS,
  GRAPH_ROW_HEIGHT,
  computeGraph,
} from '@/lib/graph';

function GraphCell({
  columnCount,
  column,
  color,
  routes,
  isFirst,
  isLast,
  parentCount,
}: {
  columnCount: number;
  column: number;
  color: string;
  routes: { fromColumn: number; toColumn: number; color: string }[];
  isFirst: boolean;
  isLast: boolean;
  parentCount: number;
}) {
  const width = Math.max(columnCount, 2) * GRAPH_COLUMN_WIDTH + 8;
  const cx = column * GRAPH_COLUMN_WIDTH + GRAPH_COLUMN_WIDTH / 2 + 4;
  const cy = GRAPH_ROW_HEIGHT / 2;

  return (
    <svg
      width={width}
      height={GRAPH_ROW_HEIGHT}
      style={{ display: 'block' }}
      shapeRendering="geometricPrecision"
    >
      {routes.map((r, i) => {
        const fromX = r.fromColumn * GRAPH_COLUMN_WIDTH + GRAPH_COLUMN_WIDTH / 2 + 4;
        const toX = r.toColumn * GRAPH_COLUMN_WIDTH + GRAPH_COLUMN_WIDTH / 2 + 4;
        if (fromX === toX) {
          return (
            <line
              key={i}
              x1={fromX}
              y1={0}
              x2={fromX}
              y2={GRAPH_ROW_HEIGHT}
              stroke={r.color}
              strokeWidth={1.6}
            />
          );
        }
        const path = `M${fromX},0 C${fromX},${GRAPH_ROW_HEIGHT / 2} ${toX},${
          GRAPH_ROW_HEIGHT / 2
        } ${toX},${GRAPH_ROW_HEIGHT}`;
        return <path key={i} d={path} stroke={r.color} strokeWidth={1.6} fill="none" />;
      })}
      <circle
        cx={cx}
        cy={cy}
        r={GRAPH_NODE_RADIUS}
        fill={color}
        stroke="#fff"
        strokeWidth={1.5}
      />
      {parentCount > 1 && (
        <circle
          cx={cx}
          cy={cy}
          r={GRAPH_NODE_RADIUS - 1.5}
          fill="#fff"
          stroke={color}
          strokeWidth={1}
        />
      )}
    </svg>
  );
}

function RefPill({ name }: { name: string }) {
  let cls = 'ref-pill';
  let label = name;
  if (name.startsWith('HEAD ->')) {
    cls += ' head';
    label = name.replace('HEAD -> ', '');
  } else if (name.startsWith('tag: ')) {
    cls += ' tag';
    label = name.replace('tag: ', '');
  } else if (name.includes('/')) {
    cls += ' remote';
  }
  return (
    <span className={cls} title={name}>
      {label}
    </span>
  );
}

export default function CommitGraph() {
  const commits = useRepoStore((s) => s.commits);
  const selected = useRepoStore((s) => s.selectedCommit);
  const selectCommit = useRepoStore((s) => s.selectCommit);

  const graph = useMemo(() => computeGraph(commits), [commits]);
  const maxColumn = useMemo(
    () => graph.reduce((m, c) => Math.max(m, c.column, ...c.routes.map((r) => Math.max(r.fromColumn, r.toColumn))), 0),
    [graph],
  );
  const columnCount = maxColumn + 1;

  return (
    <div className="commit-graph">
      <table className="commit-table">
        <colgroup>
          <col
            style={{
              width: Math.max(columnCount * GRAPH_COLUMN_WIDTH + 16, 56),
            }}
          />
          <col />
          <col style={{ width: 80 }} />
          <col style={{ width: 160 }} />
          <col style={{ width: 160 }} />
        </colgroup>
        <thead>
          <tr>
            <th>图谱</th>
            <th>描述</th>
            <th>提交</th>
            <th>作者</th>
            <th>日期</th>
          </tr>
        </thead>
        <tbody>
          {graph.map((c, i) => (
            <tr
              key={c.hash}
              className={selected === c.hash ? 'selected' : ''}
              onClick={() => selectCommit(c.hash)}
              style={{ height: GRAPH_ROW_HEIGHT }}
            >
              <td className="commit-graph-cell">
                <GraphCell
                  columnCount={columnCount}
                  column={c.column}
                  color={c.color}
                  routes={c.routes}
                  isFirst={i === 0}
                  isLast={i === graph.length - 1}
                  parentCount={c.parents.length}
                />
              </td>
              <td>
                {c.refs.map((r) => (
                  <RefPill key={r} name={r} />
                ))}
                <span title={c.subject}>{c.subject}</span>
              </td>
              <td className="dim">{c.shortHash}</td>
              <td title={c.authorEmail}>{c.authorName}</td>
              <td className="dim">{dayjs(c.timestamp).format('YYYY-MM-DD HH:mm')}</td>
            </tr>
          ))}
          {graph.length === 0 && (
            <tr>
              <td colSpan={5} style={{ textAlign: 'center', padding: 32 }} className="dim">
                暂无提交记录
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
