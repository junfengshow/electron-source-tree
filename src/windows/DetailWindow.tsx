import { useEffect } from 'react';
import { useRepoStore } from '@/store/repoStore';
import RepoView from '@/components/RepoView';
import EmptyState from '@/components/EmptyState';

interface Props {
  initialRepoId: string | null;
}

export default function DetailWindow({ initialRepoId }: Props) {
  const loadMeta = useRepoStore((s) => s.loadMeta);
  const setActiveRepo = useRepoStore((s) => s.setActiveRepo);
  const activeRepoId = useRepoStore((s) => s.activeRepoId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadMeta();
      if (cancelled) return;
      if (initialRepoId) await setActiveRepo(initialRepoId);
    })();

    const offSetRepo = window.api.events.onSetActiveRepo((repoId) => {
      void setActiveRepo(repoId);
    });
    const offMeta = window.api.events.onMetaChanged(() => {
      void loadMeta();
    });

    return () => {
      cancelled = true;
      offSetRepo();
      offMeta();
    };
  }, [loadMeta, setActiveRepo, initialRepoId]);

  return (
    <div className="app-shell detail-window">
      <div className="main-pane" style={{ flex: 1 }}>
        <div className="titlebar">Electron SourceTree</div>
        {activeRepoId ? <RepoView /> : <EmptyState />}
      </div>
    </div>
  );
}
