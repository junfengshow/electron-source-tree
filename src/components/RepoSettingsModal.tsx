import { useEffect, useState } from 'react';
import {
  Modal,
  Tabs,
  Button,
  Checkbox,
  Input,
  Space,
  Table,
  Typography,
  App as AntdApp,
} from 'antd';
import {
  FileTextOutlined,
  CloudOutlined,
  LockOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { v4 as uuid } from 'uuid';
import type {
  Repository,
  RemoteInfo,
  CommitTextReplacementRule,
  RepoAdvancedSettings,
} from '@shared/types';
import { api, unwrap } from '@/lib/api';

function mergeAdvancedDefaults(s?: RepoAdvancedSettings) {
  return {
    useGlobalGitUser: s?.useGlobalGitUser ?? true,
    autoRefresh: s?.autoRefresh ?? true,
    refreshRemoteInBackground: s?.refreshRemoteInBackground ?? true,
    disableSubmoduleRecursive: s?.disableSubmoduleRecursive ?? false,
    commitTextReplacements: s?.commitTextReplacements ?? [],
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
  repo: Repository;
  remotes: RemoteInfo[];
  onSaved: () => void;
}

export default function RepoSettingsModal({ open, onClose, repo, remotes, onSaved }: Props) {
  const { message, modal } = AntdApp.useApp();
  const [tab, setTab] = useState('advanced');

  const [useGlobal, setUseGlobal] = useState(true);
  const [globalName, setGlobalName] = useState('');
  const [globalEmail, setGlobalEmail] = useState('');
  const [localName, setLocalName] = useState('');
  const [localEmail, setLocalEmail] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [bgRemote, setBgRemote] = useState(true);
  const [noSubmoduleRecursive, setNoSubmoduleRecursive] = useState(false);
  const [replacements, setReplacements] = useState<CommitTextReplacementRule[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = mergeAdvancedDefaults(repo.advancedSettings);
    setUseGlobal(d.useGlobalGitUser);
    setAutoRefresh(d.autoRefresh);
    setBgRemote(d.refreshRemoteInBackground);
    setNoSubmoduleRecursive(d.disableSubmoduleRecursive);
    setReplacements([...d.commitTextReplacements]);
    setSelectedRepId(null);
    setTab('advanced');

    void (async () => {
      const [gn, ge, ln, le] = await Promise.all([
        api.git.configGet(repo.id, 'global', 'user.name'),
        api.git.configGet(repo.id, 'global', 'user.email'),
        api.git.configGet(repo.id, 'local', 'user.name'),
        api.git.configGet(repo.id, 'local', 'user.email'),
      ]);
      setGlobalName(gn.ok && gn.data ? gn.data : '');
      setGlobalEmail(ge.ok && ge.data ? ge.data : '');
      setLocalName(ln.ok && ln.data ? ln.data : '');
      setLocalEmail(le.ok && le.data ? le.data : '');
    })();
  }, [open, repo.id, repo.advancedSettings]);

  const openRel = async (relativePath: string) => {
    const r = await api.shell.openPathInRepo(repo.id, relativePath);
    if (!r.ok) message.error(r.error ?? '无法打开文件');
  };

  const handleOk = async () => {
    setSaving(true);
    try {
      const patch: RepoAdvancedSettings = {
        useGlobalGitUser: useGlobal,
        autoRefresh,
        refreshRemoteInBackground: bgRemote,
        disableSubmoduleRecursive: noSubmoduleRecursive,
        commitTextReplacements: replacements,
      };
      await unwrap(api.repo.updateAdvancedSettings(repo.id, patch));
      if (useGlobal) {
        await unwrap(api.git.configUnsetLocal(repo.id, 'user.name'));
        await unwrap(api.git.configUnsetLocal(repo.id, 'user.email'));
      } else {
        if (localName.trim()) {
          await unwrap(api.git.configSetLocal(repo.id, 'user.name', localName.trim()));
        } else {
          await unwrap(api.git.configUnsetLocal(repo.id, 'user.name'));
        }
        if (localEmail.trim()) {
          await unwrap(api.git.configSetLocal(repo.id, 'user.email', localEmail.trim()));
        } else {
          await unwrap(api.git.configUnsetLocal(repo.id, 'user.email'));
        }
      }
      message.success('已保存');
      onSaved();
      onClose();
    } catch {
      /* unwrap 已 toast */
    } finally {
      setSaving(false);
    }
  };

  const addReplacement = () => {
    const sid = uuid();
    const idFrom = `rep-from-${sid}`;
    const idTo = `rep-to-${sid}`;
    modal.confirm({
      title: '添加替换规则',
      width: 520,
      content: (
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <div>
            <div className="dim" style={{ marginBottom: 4, fontSize: 12 }}>
              查找
            </div>
            <Input id={idFrom} placeholder="原文字" />
          </div>
          <div>
            <div className="dim" style={{ marginBottom: 4, fontSize: 12 }}>
              替换为
            </div>
            <Input id={idTo} placeholder="替换为" />
          </div>
        </Space>
      ),
      onOk: () => {
        const fromEl = document.getElementById(idFrom) as HTMLInputElement | null;
        const toEl = document.getElementById(idTo) as HTMLInputElement | null;
        const from = fromEl?.value?.trim() ?? '';
        const to = toEl?.value?.trim() ?? '';
        if (!from) {
          message.warning('请填写查找内容');
          return Promise.reject();
        }
        setReplacements((p) => [...p, { id: uuid(), from, to }]);
      },
    });
  };

  const editReplacement = () => {
    if (!selectedRepId) {
      message.info('请先选择一条规则');
      return;
    }
    const rule = replacements.find((r) => r.id === selectedRepId);
    if (!rule) return;
    const sid = uuid();
    const idFrom = `rep-edit-from-${sid}`;
    const idTo = `rep-edit-to-${sid}`;
    modal.confirm({
      title: '编辑替换规则',
      width: 520,
      content: (
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <div>
            <div className="dim" style={{ marginBottom: 4, fontSize: 12 }}>
              查找
            </div>
            <Input id={idFrom} defaultValue={rule.from} />
          </div>
          <div>
            <div className="dim" style={{ marginBottom: 4, fontSize: 12 }}>
              替换为
            </div>
            <Input id={idTo} defaultValue={rule.to} />
          </div>
        </Space>
      ),
      onOk: () => {
        const fromEl = document.getElementById(idFrom) as HTMLInputElement | null;
        const toEl = document.getElementById(idTo) as HTMLInputElement | null;
        const from = fromEl?.value?.trim() ?? '';
        if (!from) {
          message.warning('请填写查找内容');
          return Promise.reject();
        }
        const to = toEl?.value?.trim() ?? '';
        setReplacements((prev) =>
          prev.map((x) => (x.id === rule.id ? { ...x, from, to } : x)),
        );
      },
    });
  };

  const removeReplacement = () => {
    if (!selectedRepId) {
      message.info('请先选择一条规则');
      return;
    }
    setReplacements((p) => p.filter((r) => r.id !== selectedRepId));
    setSelectedRepId(null);
  };

  const gitignorePath = `${repo.path}/.gitignore`;

  const advancedPane = (
    <div className="repo-settings-body">
      <div className="repo-settings-section">
        <div className="repo-settings-section-title">仓库指定忽略列表</div>
        <Space.Compact style={{ width: '100%' }}>
          <Input readOnly value={gitignorePath} />
          <Button onClick={() => void openRel('.gitignore')}>编辑</Button>
        </Space.Compact>
      </div>

      <div className="repo-settings-section">
        <div className="repo-settings-section-title">用户信息</div>
        <Checkbox checked={useGlobal} onChange={(e) => setUseGlobal(e.target.checked)}>
          使用全局用户设置
        </Checkbox>
        <div className="repo-settings-field-row">
          <label htmlFor="set-fullname">全名:</label>
          <Input
            id="set-fullname"
            disabled={useGlobal}
            value={useGlobal ? globalName : localName}
            onChange={useGlobal ? undefined : (e) => setLocalName(e.target.value)}
            placeholder={useGlobal ? '' : '本仓库用户名'}
          />
        </div>
        <div className="repo-settings-field-row">
          <label htmlFor="set-email">电子邮件地址:</label>
          <Input
            id="set-email"
            disabled={useGlobal}
            value={useGlobal ? globalEmail : localEmail}
            onChange={useGlobal ? undefined : (e) => setLocalEmail(e.target.value)}
            placeholder={useGlobal ? '' : '本仓库邮箱'}
          />
        </div>
      </div>

      <div className="repo-settings-section">
        <div className="repo-settings-section-title">提交文本更换</div>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8, fontSize: 12 }}>
          规则将保存在本应用的仓库配置中;提交时可按需手动应用。
        </Typography.Paragraph>
        <Table
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={replacements}
          rowClassName={(r) => (r.id === selectedRepId ? 'replacement-row-selected' : '')}
          onRow={(record) => ({
            onClick: () => setSelectedRepId(record.id),
          })}
          columns={[
            { title: '查找', dataIndex: 'from', ellipsis: true },
            { title: '替换为', dataIndex: 'to', ellipsis: true },
          ]}
        />
        <Space style={{ marginTop: 8 }}>
          <Button size="small" onClick={addReplacement}>
            添加
          </Button>
          <Button size="small" onClick={editReplacement}>
            编辑
          </Button>
          <Button size="small" danger onClick={removeReplacement}>
            移除
          </Button>
        </Space>
      </div>

      <div className="repo-settings-section">
        <div className="repo-settings-section-title">杂项</div>
        <Space direction="vertical">
          <Checkbox checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)}>
            自动刷新 (关闭后只能手动刷新仓库)
          </Checkbox>
          <Checkbox checked={bgRemote} onChange={(e) => setBgRemote(e.target.checked)}>
            在后台刷新远端状态 (在全局设置里被开启时)
          </Checkbox>
          <Checkbox
            checked={noSubmoduleRecursive}
            onChange={(e) => setNoSubmoduleRecursive(e.target.checked)}
          >
            禁止子模块上的递归操作
          </Checkbox>
        </Space>
      </div>
    </div>
  );

  return (
    <Modal
      title="仓库设置"
      open={open}
      onCancel={onClose}
      width={720}
      className="repo-settings-modal"
      styles={{ body: { paddingTop: 8 } }}
      footer={
        <div className="repo-settings-footer">
          <Button
            type="link"
            onClick={() => void openRel('.git/config')}
            style={{ paddingLeft: 0 }}
          >
            编辑配置文件...
          </Button>
            <Space>
              <Button onClick={onClose}>取消</Button>
              <Button type="primary" loading={saving} onClick={() => void handleOk()}>
                确定
              </Button>
            </Space>
          </div>
        }
      >
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: 'template',
              label: (
                <span>
                  <FileTextOutlined /> 提交模板
                </span>
              ),
              children: (
                <Typography.Paragraph type="secondary" style={{ padding: '12px 0' }}>
                  提交说明模板功能可在后续版本与本应用模板目录联动;当前请直接在提交区输入说明。
                </Typography.Paragraph>
              ),
            },
            {
              key: 'remotes',
              label: (
                <span>
                  <CloudOutlined /> 远程仓库
                </span>
              ),
              children: (
                <Table
                  size="small"
                  pagination={false}
                  rowKey="name"
                  dataSource={remotes}
                  columns={[
                    { title: '名称', dataIndex: 'name', width: 120 },
                    { title: 'Fetch URL', dataIndex: 'fetch', ellipsis: true },
                    { title: 'Push URL', dataIndex: 'push', ellipsis: true },
                  ]}
                />
              ),
            },
            {
              key: 'security',
              label: (
                <span>
                  <LockOutlined /> 安全
                </span>
              ),
              children: (
                <Typography.Paragraph type="secondary" style={{ padding: '12px 0' }}>
                  Git 凭证、SSH 密钥与系统钥匙串/代理遵循本机 Git 与操作系统配置;此处不单独保存口令。
                </Typography.Paragraph>
              ),
            },
            {
              key: 'advanced',
              label: (
                <span>
                  <SettingOutlined /> 高级
                </span>
              ),
              children: advancedPane,
            },
          ]}
        />
      </Modal>
  );
}
