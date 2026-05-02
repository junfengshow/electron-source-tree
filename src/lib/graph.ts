import type { CommitInfo } from '@shared/types';

export interface GraphCommit extends CommitInfo {
  column: number;
  color: string;
  routes: GraphRoute[];
}

export interface GraphRoute {
  fromColumn: number;
  toColumn: number;
  color: string;
}

const COLORS = [
  '#1f6feb',
  '#d97706',
  '#16a34a',
  '#dc2626',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#7c3aed',
  '#0d9488',
];

const colorFor = (idx: number) => COLORS[idx % COLORS.length];

/**
 * Compute commit graph layout: assign each commit a column and draw routes
 * between rows. The algorithm walks commits top-down (already in chronological
 * order from `git log`) and tracks the active "lanes" of pending parents.
 */
export function computeGraph(commits: CommitInfo[]): GraphCommit[] {
  const out: GraphCommit[] = [];
  let activeLanes: (string | null)[] = [];
  let nextColor = 0;
  const colorByCommit = new Map<string, string>();

  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];

    let column = activeLanes.indexOf(commit.hash);
    let color: string;

    if (column === -1) {
      column = activeLanes.findIndex((h) => h === null);
      if (column === -1) {
        column = activeLanes.length;
        activeLanes.push(null);
      }
      color = colorByCommit.get(commit.hash) ?? colorFor(nextColor++);
    } else {
      color = colorByCommit.get(commit.hash) ?? colorFor(nextColor++);
    }
    colorByCommit.set(commit.hash, color);

    const newLanes: (string | null)[] = activeLanes.slice();
    newLanes[column] = null;

    const parentColumns: number[] = [];
    commit.parents.forEach((parent, idx) => {
      const existing = newLanes.indexOf(parent);
      if (existing !== -1) {
        parentColumns.push(existing);
        return;
      }
      let target: number;
      if (idx === 0) {
        target = column;
      } else {
        target = newLanes.findIndex((h) => h === null);
        if (target === -1) {
          target = newLanes.length;
          newLanes.push(null);
        }
      }
      newLanes[target] = parent;
      parentColumns.push(target);
      const inherit = idx === 0 ? color : colorFor(nextColor++);
      colorByCommit.set(parent, inherit);
    });

    const routes: GraphRoute[] = [];

    for (let lane = 0; lane < activeLanes.length; lane++) {
      const hash = activeLanes[lane];
      if (!hash || hash === commit.hash) continue;
      const newLane = newLanes.indexOf(hash);
      if (newLane === -1) continue;
      routes.push({
        fromColumn: lane,
        toColumn: newLane,
        color: colorByCommit.get(hash) ?? colorFor(0),
      });
    }

    parentColumns.forEach((toCol) => {
      routes.push({ fromColumn: column, toColumn: toCol, color });
    });

    while (newLanes.length > 0 && newLanes[newLanes.length - 1] === null) {
      newLanes.pop();
    }

    out.push({ ...commit, column, color, routes });
    activeLanes = newLanes;
  }

  return out;
}

export const GRAPH_COLUMN_WIDTH = 14;
export const GRAPH_ROW_HEIGHT = 28;
export const GRAPH_NODE_RADIUS = 4;
