import { useEffect } from 'react';
import { useRepoStore } from '@/store/repoStore';
import RepoSidebar from '@/components/RepoSidebar';

export default function MainWindow() {
  const loadMeta = useRepoStore((s) => s.loadMeta);

  useEffect(() => {
    void loadMeta();
    const off = window.api.events.onMetaChanged(() => {
      void loadMeta();
    });
    return off;
  }, [loadMeta]);

  return (
    <div className="app-shell main-window">
      <RepoSidebar mode="main" />
    </div>
  );
}
