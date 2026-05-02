export type WindowMode = 'main' | 'detail';

interface RouteInfo {
  mode: WindowMode;
  repoId: string | null;
}

export function getRouteInfo(): RouteInfo {
  const hash = window.location.hash || '';
  const path = hash.replace(/^#/, '');
  const [route, queryString] = path.split('?');
  const params = new URLSearchParams(queryString || '');
  const mode: WindowMode = route === '/detail' ? 'detail' : 'main';
  return { mode, repoId: params.get('repoId') };
}
