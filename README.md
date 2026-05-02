# Electron SourceTree

一个使用 Electron + React + TypeScript 构建的、类似 SourceTree 的桌面端 Git 仓库管理工具。

![preview](docs/preview.png)

## 功能

### 仓库管理
- 添加任意本地 Git 仓库到列表
- 通过分组(Group)组织仓库,可在分组之间移动
- 仓库与分组持久化保存(`userData/electron-source-tree.json`)
- 仓库列表支持按名称/路径搜索
- 右键菜单:打开 / 重命名 / 移动到分组 / 从列表移除

### 分支管理
- 同时展示**本地分支**与**远程分支**(按 remote 分组)
- 双击分支即可 checkout
- 工具栏一键 **Fetch / Pull / Push**(没有 upstream 自动 `--set-upstream`)
- 新建分支 (基于任意已有分支) ,可选立即切换
- 删除本地分支 / 强制删除
- 删除远程分支 (`git push --delete`)
- 合并任意分支到当前分支(可选 `--no-ff`)
- 检出远程分支时若本地不存在,自动创建跟踪分支

### 提交历史与可视化
- `git log --all` 高效解析
- 自绘 SVG **分支图谱**:支持多 lane、合并节点(双圈)、彩色 lane 路径
- 提交列表显示 ref 标签:HEAD(橙)/ Tag(绿)/ 本地分支(蓝)/ 远程分支(紫)
- 单击提交即可查看详情

### 提交详情与 Diff
- 显示提交 hash / 父提交 / 作者 / 日期 / 完整说明
- 文件变更列表:A / M / D / R / C 标识 + 增/减行数统计
- Unified diff 解析,带行号 gutter,左右对齐
- 自动识别二进制文件
- 处理重命名/复制(自动展示 `old → new`)

## 技术栈

| 类型 | 选型 |
| --- | --- |
| 应用容器 | Electron 33 |
| 构建 | Vite 5 + vite-plugin-electron |
| 渲染层 | React 18 + TypeScript |
| UI 库 | Ant Design 5 |
| 状态 | Zustand |
| Git | simple-git |
| 持久化 | 普通 JSON 文件(`app.getPath('userData')`) |

## 目录结构

```
electron-source-tree/
├── electron/                 # Electron 主进程 + IPC
│   ├── main.ts               # 入口、窗口、菜单
│   ├── preload.ts            # contextBridge,暴露 window.api
│   ├── git/service.ts        # 所有 Git 操作 (simple-git)
│   ├── ipc/git.ts            # git:* IPC 通道
│   ├── ipc/repo.ts           # repo:* / group:* IPC 通道
│   └── store/index.ts        # JSON 文件持久化
├── shared/types.ts           # 主进程/渲染进程共享类型
├── src/                      # 渲染进程 (React)
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/
│   │   ├── RepoSidebar.tsx       # 左侧仓库 + 分组
│   │   ├── RepoView.tsx          # 仓库主视图(工具栏 + 三栏布局)
│   │   ├── BranchPanel.tsx       # 本地/远程分支面板
│   │   ├── CommitGraph.tsx       # 提交图(SVG 绘制)
│   │   ├── CommitDetailPanel.tsx # 提交详情 + 文件列表
│   │   ├── DiffView.tsx          # 单文件 diff
│   │   ├── EmptyState.tsx
│   │   └── modals.tsx            # 创建分支 / 合并 弹窗
│   ├── lib/
│   │   ├── api.ts                # IPC 包装,统一错误提示
│   │   └── graph.ts              # 提交图布局算法
│   ├── store/repoStore.ts        # Zustand store
│   └── styles/global.css
├── index.html
├── package.json
├── tsconfig.json
├── electron/tsconfig.json
└── vite.config.ts
```

## 快速开始

> 在中国大陆首次安装时建议使用镜像:
> ```bash
> export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
> npm install --registry=https://registry.npmmirror.com
> ```

### 安装依赖
```bash
npm install
```

### 开发模式 (热更新)
```bash
npm run dev
```
将自动启动 Vite 开发服务器,然后由 vite-plugin-electron 启动 Electron。

### 仅类型检查
```bash
npm run typecheck
```

### 构建并启动生产版本
```bash
npm run start
```

### 打包为可分发的桌面应用
```bash
npm run package
```
产物位于 `dist_electron/` 下(可在 `package.json` 的 `build` 段调整)。

## IPC 通道一览

所有 IPC 调用统一通过 `window.api`(在 preload 中暴露),返回 `{ ok, data?, error? }`,渲染端用 `unwrap()` 转换为 Promise。

| 通道 | 说明 |
| --- | --- |
| `dialog:pickFolder` | 弹出选择目录对话框 |
| `group:list / add / remove / rename / toggle` | 分组 CRUD |
| `repo:list / add / remove / rename / moveToGroup` | 仓库 CRUD |
| `git:status` | 工作区状态 |
| `git:branches` | 本地+远程分支(含 ahead/behind) |
| `git:remotes` | 远程仓库列表 |
| `git:commits` | 提交日志(支持 `all/limit/branch`) |
| `git:commitDetail` | 单提交详情 + 文件变更 |
| `git:fileDiff` | 单文件 unified diff |
| `git:checkout` | 切换/检出分支 |
| `git:createBranch` / `git:deleteBranch` | 本地分支增删 |
| `git:deleteRemoteBranch` | 删除远程分支 |
| `git:mergeBranch` | 合并 |
| `git:fetch / pull / push` | 与远端同步 |

## 设计要点

- **安全**: 启用 `contextIsolation`,禁用 `nodeIntegration`,所有 Node/Git 调用通过白名单 IPC。
- **错误处理**: 所有 IPC handler 用统一 `respond()` 包装,异常以 `{ ok:false, error }` 返回,前端用 antd `message` 直接弹错。
- **分支图算法**: 在 `src/lib/graph.ts` 中按时间序列单遍扫描,维护 `activeLanes` 数组,通过 `parents` 字段连接子→父形成路径,并复用 lane 槽位避免横向蔓延。
- **Diff 解析**: 主进程内置 unified diff parser,支持多 hunk、重命名、二进制识别。

## License

MIT
