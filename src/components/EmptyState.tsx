import { Button } from 'antd';
import { FolderAddOutlined } from '@ant-design/icons';
import { api, unwrap } from '@/lib/api';
import { useRepoStore } from '@/store/repoStore';

export default function EmptyState() {
  const addRepository = useRepoStore((s) => s.addRepository);

  const handlePick = async () => {
    const folder = await unwrap(api.dialog.pickFolder()).catch(() => null);
    if (!folder) return;
    await addRepository({ path: folder });
  };

  return (
    <div className="empty-state">
      <div style={{ fontSize: 48, opacity: 0.4 }}>
        <FolderAddOutlined />
      </div>
      <h3 style={{ margin: 0 }}>未选择仓库</h3>
      <p style={{ margin: 0 }}>从左侧选择一个仓库,或点击下方按钮添加新的本地 Git 仓库。</p>
      <Button type="primary" icon={<FolderAddOutlined />} onClick={handlePick}>
        添加本地仓库
      </Button>
    </div>
  );
}
