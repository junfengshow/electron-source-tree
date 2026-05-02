import { useState } from 'react';
import { Alert, Checkbox, Form, Input, Select } from 'antd';
import type { HookAPI } from 'antd/es/modal/useModal';
import type { BranchInfo, RemoteInfo } from '@shared/types';

interface CreateBranchValues {
  name: string;
  from?: string;
  checkout: boolean;
}

function CreateBranchForm({
  branches,
  onChange,
}: {
  branches: BranchInfo[];
  onChange: (v: CreateBranchValues) => void;
}) {
  const current = branches.find((b) => b.isCurrent);
  const [name, setName] = useState('');
  const [from, setFrom] = useState<string | undefined>(current?.name);
  const [checkout, setCheckout] = useState(true);

  const update = (patch: Partial<CreateBranchValues>) => {
    const v: CreateBranchValues = {
      name: patch.name ?? name,
      from: patch.from ?? from,
      checkout: patch.checkout ?? checkout,
    };
    onChange(v);
  };

  return (
    <Form layout="vertical">
      <Form.Item label="分支名称" required>
        <Input
          autoFocus
          placeholder="feature/my-branch"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            update({ name: e.target.value });
          }}
        />
      </Form.Item>
      <Form.Item label="基于">
        <Select
          showSearch
          value={from}
          onChange={(v) => {
            setFrom(v);
            update({ from: v });
          }}
          options={branches.map((b) => ({
            label: b.isRemote ? b.fullName.replace('remotes/', '') : b.name,
            value: b.isRemote ? b.fullName.replace('remotes/', '') : b.name,
          }))}
        />
      </Form.Item>
      <Form.Item>
        <Checkbox
          checked={checkout}
          onChange={(e) => {
            setCheckout(e.target.checked);
            update({ checkout: e.target.checked });
          }}
        >
          创建后切换到此分支
        </Checkbox>
      </Form.Item>
    </Form>
  );
}

export function showCreateBranchModal(
  modal: HookAPI,
  branches: BranchInfo[],
  onConfirm: (v: CreateBranchValues) => Promise<void>,
) {
  const current = branches.find((b) => b.isCurrent);
  const result: CreateBranchValues = {
    name: '',
    from: current?.name,
    checkout: true,
  };
  modal.confirm({
    title: '新建分支',
    width: 460,
    icon: null,
    content: (
      <CreateBranchForm
        branches={branches}
        onChange={(v) => Object.assign(result, v)}
      />
    ),
    okText: '创建',
    onOk: async () => {
      if (!result.name.trim()) throw new Error('请输入分支名');
      await onConfirm({
        name: result.name.trim(),
        from: result.from,
        checkout: result.checkout,
      });
    },
  });
}

interface MergeValues {
  source: string;
  noFF: boolean;
}

function MergeForm({
  branches,
  current,
  onChange,
}: {
  branches: BranchInfo[];
  current: string | null;
  onChange: (v: MergeValues) => void;
}) {
  const candidates = branches.filter((b) => {
    const display = b.isRemote ? b.fullName.replace('remotes/', '') : b.name;
    return display !== current;
  });
  const initial =
    candidates.find((b) => !b.isRemote)?.name ??
    candidates[0]?.fullName.replace('remotes/', '') ??
    '';
  const [source, setSource] = useState(initial);
  const [noFF, setNoFF] = useState(true);

  const update = (patch: Partial<MergeValues>) => {
    onChange({
      source: patch.source ?? source,
      noFF: patch.noFF ?? noFF,
    });
  };

  return (
    <Form layout="vertical">
      <Form.Item label="将要合并的源分支" required>
        <Select
          showSearch
          value={source}
          onChange={(v) => {
            setSource(v);
            update({ source: v });
          }}
          options={candidates.map((b) => {
            const display = b.isRemote ? b.fullName.replace('remotes/', '') : b.name;
            return {
              label: display + (b.isRemote ? '  (remote)' : ''),
              value: display,
            };
          })}
        />
      </Form.Item>
      <Form.Item label={`目标分支 (当前: ${current ?? '-'})`}>
        <Input value={current ?? ''} disabled />
      </Form.Item>
      <Form.Item>
        <Checkbox
          checked={noFF}
          onChange={(e) => {
            setNoFF(e.target.checked);
            update({ noFF: e.target.checked });
          }}
        >
          总是创建合并提交 (--no-ff)
        </Checkbox>
      </Form.Item>
    </Form>
  );
}

export function showMergeModal(
  modal: HookAPI,
  branches: BranchInfo[],
  current: string | null,
  onConfirm: (v: MergeValues) => Promise<void>,
) {
  const candidates = branches.filter((b) => {
    const display = b.isRemote ? b.fullName.replace('remotes/', '') : b.name;
    return display !== current;
  });
  const initial =
    candidates.find((b) => !b.isRemote)?.name ??
    candidates[0]?.fullName.replace('remotes/', '') ??
    '';
  const result: MergeValues = { source: initial, noFF: true };
  modal.confirm({
    title: '合并分支',
    width: 460,
    icon: null,
    content: (
      <MergeForm
        branches={branches}
        current={current}
        onChange={(v) => Object.assign(result, v)}
      />
    ),
    okText: '合并',
    onOk: async () => {
      if (!result.source) throw new Error('请选择源分支');
      await onConfirm(result);
    },
  });
}

export interface PushValues {
  localBranch: string;
  remote: string;
  remoteBranch: string;
  setUpstream: boolean;
  force: boolean;
}

function deriveDefaults(
  branchInfo: BranchInfo | undefined,
  remotes: RemoteInfo[],
  fallbackLocal: string,
): PushValues {
  const upstream = branchInfo?.upstream ?? '';
  let remote = '';
  let remoteBranch = '';
  if (upstream && upstream.includes('/')) {
    const idx = upstream.indexOf('/');
    remote = upstream.slice(0, idx);
    remoteBranch = upstream.slice(idx + 1);
  }
  if (!remote) remote = remotes[0]?.name ?? 'origin';
  if (!remoteBranch) remoteBranch = branchInfo?.name ?? fallbackLocal;
  return {
    localBranch: branchInfo?.name ?? fallbackLocal,
    remote,
    remoteBranch,
    setUpstream: !branchInfo?.upstream,
    force: false,
  };
}

function PushForm({
  branches,
  remotes,
  initial,
  onChange,
}: {
  branches: BranchInfo[];
  remotes: RemoteInfo[];
  initial: PushValues;
  onChange: (v: PushValues) => void;
}) {
  const localBranches = branches.filter((b) => !b.isRemote);
  const [values, setValues] = useState<PushValues>(initial);
  const [remoteBranchTouched, setRemoteBranchTouched] = useState(false);

  const update = (patch: Partial<PushValues>) => {
    const v = { ...values, ...patch };
    setValues(v);
    onChange(v);
  };

  const handleLocalChange = (name: string) => {
    const branch = localBranches.find((b) => b.name === name);
    const defaults = deriveDefaults(branch, remotes, name);
    setRemoteBranchTouched(false);
    update({
      localBranch: defaults.localBranch,
      remote: defaults.remote,
      remoteBranch: defaults.remoteBranch,
      setUpstream: defaults.setUpstream,
    });
  };

  const currentBranchInfo = localBranches.find((b) => b.name === values.localBranch);
  const isNewRemoteBranch =
    !!values.remoteBranch &&
    !branches.some(
      (b) =>
        b.isRemote &&
        b.remoteName === values.remote &&
        b.name === values.remoteBranch,
    );

  return (
    <Form layout="vertical">
      <Form.Item label="本地分支" required>
        <Select
          showSearch
          value={values.localBranch}
          onChange={handleLocalChange}
          options={localBranches.map((b) => ({
            label:
              b.name +
              (b.isCurrent ? ' (当前)' : '') +
              (b.upstream ? `  →  ${b.upstream}` : ''),
            value: b.name,
          }))}
        />
      </Form.Item>
      <Form.Item label="远程仓库" required>
        <Select
          value={values.remote}
          onChange={(v) => update({ remote: v })}
          options={remotes.map((r) => ({ label: r.name, value: r.name }))}
        />
      </Form.Item>
      <Form.Item
        label="推送到远程分支"
        extra={
          isNewRemoteBranch ? (
            <span style={{ color: '#d97706' }}>
              远程不存在该分支,将作为新分支创建
            </span>
          ) : undefined
        }
      >
        <Input
          value={values.remoteBranch}
          placeholder={values.localBranch}
          onChange={(e) => {
            setRemoteBranchTouched(true);
            update({ remoteBranch: e.target.value });
          }}
        />
      </Form.Item>
      <Form.Item style={{ marginBottom: 4 }}>
        <Checkbox
          checked={values.setUpstream}
          onChange={(e) => update({ setUpstream: e.target.checked })}
        >
          跟踪此远程分支(--set-upstream)
        </Checkbox>
      </Form.Item>
      <Form.Item style={{ marginBottom: 4 }}>
        <Checkbox
          checked={values.force}
          onChange={(e) => update({ force: e.target.checked })}
        >
          强制推送(--force-with-lease)
        </Checkbox>
      </Form.Item>
      {currentBranchInfo &&
        (currentBranchInfo.ahead || currentBranchInfo.behind) && (
          <Alert
            type={currentBranchInfo.behind ? 'warning' : 'info'}
            showIcon
            style={{ marginTop: 8 }}
            message={
              <span>
                {currentBranchInfo.ahead
                  ? `领先上游 ${currentBranchInfo.ahead} 个 commit`
                  : ''}
                {currentBranchInfo.ahead && currentBranchInfo.behind ? ' · ' : ''}
                {currentBranchInfo.behind
                  ? `落后上游 ${currentBranchInfo.behind} 个 commit(可能需要 --force 或先 pull)`
                  : ''}
              </span>
            }
          />
        )}
    </Form>
  );
}

export function showPushModal(
  modal: HookAPI,
  branches: BranchInfo[],
  remotes: RemoteInfo[],
  current: string | null,
  onConfirm: (v: PushValues) => Promise<void>,
) {
  const localBranches = branches.filter((b) => !b.isRemote);
  const initialBranchInfo =
    (current ? localBranches.find((b) => b.name === current) : undefined) ??
    localBranches.find((b) => b.isCurrent) ??
    localBranches[0];
  const initial = deriveDefaults(
    initialBranchInfo,
    remotes,
    initialBranchInfo?.name ?? '',
  );
  const result: PushValues = { ...initial };

  modal.confirm({
    title: '推送到远端',
    width: 520,
    icon: null,
    content: (
      <PushForm
        branches={branches}
        remotes={remotes}
        initial={initial}
        onChange={(v) => Object.assign(result, v)}
      />
    ),
    okText: '推送',
    onOk: async () => {
      if (!result.localBranch) throw new Error('请选择本地分支');
      if (!result.remote) throw new Error('请选择远程仓库');
      if (!result.remoteBranch.trim()) throw new Error('请输入远程分支名');
      await onConfirm(result);
    },
  });
}
