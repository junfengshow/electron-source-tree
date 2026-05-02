import { getRouteInfo } from './lib/route';
import MainWindow from './windows/MainWindow';
import DetailWindow from './windows/DetailWindow';

export default function App() {
  const route = getRouteInfo();
  if (route.mode === 'detail') {
    return <DetailWindow initialRepoId={route.repoId} />;
  }
  return <MainWindow />;
}
