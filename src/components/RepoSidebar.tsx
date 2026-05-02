import { useMemo, useState } from 'react';
import {
  Button,
  Dropdown,
  Input,
  Modal,
  Select,
  Tooltip,
  App as AntdApp,
} from 'antd';
import {
  FolderAddOutlined,
  CaretDownOutlined,
  CaretRightOutlined,
  AppstoreAddOutlined,
  CodeOutlined,
  MoreOutlined,
  BranchesOutlined,
} from '@ant-design/icons';
import type { Repository } from '@shared/types';
import { useRepoStore } from '@/store/repoStore';
import { api, unwrap } from '@/lib/api';

const UNGROUPED_KEY = '__ungrouped__';

interface Props {
  /** 'main' = standalone repo-list window (double-click opens detail window). */
  mode?: 'main' | 'embedded';
}

export default function RepoSidebar({ mode = 'embedded' }: Props) {
  const { modal } = AntdApp.useApp();
  const groups = useRepoStore((s) => s.groups);
  const repositories = useRepoStore((s) => s.repositories);
  const activeRepoId = useRepoStore((s) => s.activeRepoId);
  const filter = useRepoStore((s) => s.filter);
  const setFilter = useRepoStore((s) => s.setFilter);
  const selectRepo = useRepoStore((s) => s.selectRepo);
  const setActiveRepo = useRepoStore((s) => s.setActiveRepo);
  const addGroup = useRepoStore((s) => s.addGroup);
  const removeGroup = useRepoStore((s) => s.removeGroup);
  const renameGroup = useRepoStore((s) => s.renameGroup);
  const toggleGroup = useRepoStore((s) => s.toggleGroup);
  const addRepository = useRepoStore((s) => s.addRepository);
  const removeRepository = useRepoStore((s) => s.removeRepository);
  const renameRepository = useRepoStore((s) => s.renameRepository);
  const moveRepoToGroup = useRepoStore((s) => s.moveRepoToGroup);

  const activeBranchName = useRepoStore((s) => s.status?.current ?? null);

  const grouped = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const filtered = f
      ? repositories.filter(
          (r) => r.name.toLowerCase().includes(f) || r.path.toLowerCase().includes(f),
        )
      : repositories;

    const map = new Map<string, Repository[]>();
    for (const g of groups) map.set(g.id, []);
    map.set(UNGROUPED_KEY, []);
    for (const r of filtered) {
      const key = r.groupId && map.has(r.groupId) ? r.groupId : UNGROUPED_KEY;
      map.get(key)!.push(r);
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    return map;
  }, [groups, repositories, filter]);

  const handleAddRepo = async (groupId?: string | null) => {
    const folder = await unwrap(api.dialog.pickFolder()).catch(() => null);
    if (!folder) return;
    await addRepository({ path: folder, groupId: groupId ?? null });
  };

  const handleAddGroup = () => {
    let nameRef = '';
    modal.confirm({
      title: '新建分组',
      content: (
        <Input
          placeholder="分组名称"
          autoFocus
          onChange={(e) => (nameRef = e.target.value)}
        />
      ),
      onOk: async () => {
        if (nameRef.trim()) await addGroup(nameRef.trim());
      },
    });
  };

  const handleRenameRepo = (repo: Repository) => {
    let nameRef = repo.name;
    modal.confirm({
      title: '重命名仓库',
      content: (
        <Input defaultValue={repo.name} onChange={(e) => (nameRef = e.target.value)} />
      ),
      onOk: async () => {
        if (nameRef.trim()) await renameRepository(repo.id, nameRef.trim());
      },
    });
  };

  const handleMoveRepo = (repo: Repository) => {
    let target: string | null = repo.groupId;
    modal.confirm({
      title: '移动到分组',
      content: (
        <Select
          defaultValue={repo.groupId ?? UNGROUPED_KEY}
          style={{ width: '100%' }}
          options={[
            { label: '(未分组)', value: UNGROUPED_KEY },
            ...groups.map((g) => ({ label: g.name, value: g.id })),
          ]}
          onChange={(v) => (target = v === UNGROUPED_KEY ? null : v)}
        />
      ),
      onOk: () => moveRepoToGroup(repo.id, target),
    });
  };

  const handleRemoveRepo = (repo: Repository) => {
    modal.confirm({
      title: `从列表中移除「${repo.name}」?`,
      content: '不会删除磁盘上的仓库。',
      okType: 'danger',
      onOk: () => removeRepository(repo.id),
    });
  };

  const handleRenameGroup = (id: string, currentName: string) => {
    let nameRef = currentName;
    modal.confirm({
      title: '重命名分组',
      content: <Input defaultValue={currentName} onChange={(e) => (nameRef = e.target.value)} />,
      onOk: () => nameRef.trim() && renameGroup(id, nameRef.trim()),
    });
  };

  const handleRemoveGroup = (id: string, name: string) => {
    modal.confirm({
      title: `删除分组「${name}」?`,
      content: '该分组下的仓库会变为未分组,不会被删除。',
      okType: 'danger',
      onOk: () => removeGroup(id),
    });
  };

  const handleOpenRepo = (repoId: string) => {
    if (mode === 'main') {
      selectRepo(repoId);
      void api.window.openRepoDetail(repoId);
    } else {
      void setActiveRepo(repoId);
    }
  };

  const handleSelectRepo = (repoId: string) => {
    if (mode === 'main') {
      selectRepo(repoId);
    } else {
      void setActiveRepo(repoId);
    }
  };

  const renderRepoItem = (repo: Repository) => {
    const branchName =
      mode === 'embedded' && activeRepoId === repo.id ? activeBranchName ?? '-' : null;
    return (
      <Dropdown
        key={repo.id}
        trigger={['contextMenu']}
        menu={{
          items: [
            {
              key: 'open',
              label: mode === 'main' ? '打开窗口' : '打开',
              onClick: () => handleOpenRepo(repo.id),
            },
            { key: 'rename', label: '重命名', onClick: () => handleRenameRepo(repo) },
            { key: 'move', label: '移动到分组…', onClick: () => handleMoveRepo(repo) },
            { type: 'divider' },
            {
              key: 'remove',
              label: '从列表移除',
              danger: true,
              onClick: () => handleRemoveRepo(repo),
            },
          ],
        }}
      >
        <div
          className={`repo-item ${activeRepoId === repo.id ? 'active' : ''}`}
          onClick={() => handleSelectRepo(repo.id)}
          onDoubleClick={() => handleOpenRepo(repo.id)}
          title={mode === 'main' ? `${repo.path}\n双击打开` : repo.path}
        >
          <div className="repo-icon">
            <CodeOutlined />
          </div>
          <div style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {repo.name}
          </div>
          {branchName && (
            <span className="branch-tag" title={branchName}>
              <BranchesOutlined /> {branchName}
            </span>
          )}
        </div>
      </Dropdown>
    );
  };

  return (
    <div className="sidebar">
      <div className="titlebar">仓库</div>
      <div className="sidebar-toolbar">
        <Tooltip title="添加本地仓库">
          <Button
            type="text"
            icon={<FolderAddOutlined />}
            onClick={() => handleAddRepo(null)}
          />
        </Tooltip>
        <Tooltip title="新建分组">
          <Button type="text" icon={<AppstoreAddOutlined />} onClick={handleAddGroup} />
        </Tooltip>
        <div style={{ flex: 1 }} />
      </div>
      <div className="sidebar-search">
        <Input.Search
          placeholder="过滤仓库"
          allowClear
          size="small"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div className="sidebar-list">
        {groups.map((g) => {
          const list = grouped.get(g.id) ?? [];
          const expanded = g.expanded ?? true;
          return (
            <div key={g.id}>
              <Dropdown
                trigger={['contextMenu']}
                menu={{
                  items: [
                    { key: 'add', label: '在此分组添加仓库', onClick: () => handleAddRepo(g.id) },
                    { key: 'rename', label: '重命名分组', onClick: () => handleRenameGroup(g.id, g.name) },
                    { type: 'divider' },
                    {
                      key: 'remove',
                      label: '删除分组',
                      danger: true,
                      onClick: () => handleRemoveGroup(g.id, g.name),
                    },
                  ],
                }}
              >
                <div className="group-header" onClick={() => toggleGroup(g.id, !expanded)}>
                  {expanded ? <CaretDownOutlined /> : <CaretRightOutlined />}
                  <span style={{ flex: 1 }}>{g.name}</span>
                  <span className="dim">{list.length}</span>
                  <Dropdown
                    menu={{
                      items: [
                        { key: 'add', label: '添加仓库', onClick: () => handleAddRepo(g.id) },
                        { key: 'rename', label: '重命名', onClick: () => handleRenameGroup(g.id, g.name) },
                        {
                          key: 'remove',
                          label: '删除',
                          danger: true,
                          onClick: () => handleRemoveGroup(g.id, g.name),
                        },
                      ],
                    }}
                  >
                    <MoreOutlined onClick={(e) => e.stopPropagation()} />
                  </Dropdown>
                </div>
              </Dropdown>
              {expanded && list.map(renderRepoItem)}
            </div>
          );
        })}
        {(grouped.get(UNGROUPED_KEY)?.length ?? 0) > 0 && (
          <div>
            <div className="group-header">
              <CaretDownOutlined />
              <span style={{ flex: 1 }}>未分组</span>
              <span className="dim">{grouped.get(UNGROUPED_KEY)?.length}</span>
            </div>
            {grouped.get(UNGROUPED_KEY)?.map(renderRepoItem)}
          </div>
        )}
        {repositories.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', color: '#86909c', fontSize: 12 }}>
            还没有仓库,点击上方
            <FolderAddOutlined style={{ margin: '0 4px' }} />
            添加本地仓库
          </div>
        )}
      </div>
    </div>
  );
}
