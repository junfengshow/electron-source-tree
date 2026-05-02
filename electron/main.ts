import { app, BrowserWindow, ipcMain, dialog, Menu, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { registerGitHandlers } from './ipc/git';
import { registerRepoHandlers } from './ipc/repo';
import { getRepoPath } from './git/service';

const isDev = !!process.env.VITE_DEV_SERVER_URL;

let mainWindow: BrowserWindow | null = null;
let detailWindow: BrowserWindow | null = null;

function getRendererBaseUrl(hash: string): { url?: string; file?: { path: string; hash: string } } {
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    return { url: `${process.env.VITE_DEV_SERVER_URL}#${hash}` };
  }
  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  return { file: { path: indexPath, hash } };
}

async function loadRoute(win: BrowserWindow, hash: string) {
  const target = getRendererBaseUrl(hash);
  if (target.url) {
    await win.loadURL(target.url);
  } else if (target.file && fs.existsSync(target.file.path)) {
    await win.loadFile(target.file.path, { hash: target.file.hash });
  } else {
    await win.loadURL('data:text/html;charset=utf-8,<h1>Index not found</h1>');
  }
}

async function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 740,
    minWidth: 320,
    minHeight: 420,
    title: '仓库',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#f4f5f7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  await loadRoute(mainWindow, '/main');

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (detailWindow && !detailWindow.isDestroyed()) {
      detailWindow.close();
    }
  });
}

async function openOrFocusDetailWindow(repoId: string) {
  if (detailWindow && !detailWindow.isDestroyed()) {
    detailWindow.webContents.send('detail:setActiveRepo', repoId);
    if (detailWindow.isMinimized()) detailWindow.restore();
    detailWindow.show();
    detailWindow.focus();
    return;
  }
  detailWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 600,
    title: 'Electron SourceTree',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const hash = `/detail?repoId=${encodeURIComponent(repoId)}`;
  await loadRoute(detailWindow, hash);

  if (isDev) {
    detailWindow.webContents.openDevTools({ mode: 'detach' });
  }

  detailWindow.on('closed', () => {
    detailWindow = null;
  });
}

function buildMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: '窗口',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('dialog:pickFolder', async () => {
  const target = mainWindow ?? detailWindow;
  if (!target) return { ok: false, error: 'No window' };
  const result = await dialog.showOpenDialog(target, {
    properties: ['openDirectory'],
    title: '选择 Git 仓库目录',
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, error: 'cancelled' };
  }
  return { ok: true, data: result.filePaths[0] };
});

ipcMain.handle('shell:showInFolder', (_e, repoId: string, filePath: string) => {
  try {
    const repoPath = getRepoPath(repoId);
    const full = path.join(repoPath, filePath);
    if (fs.existsSync(full)) {
      shell.showItemInFolder(full);
    } else {
      shell.openPath(repoPath);
    }
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
});

ipcMain.handle('shell:openPathInRepo', async (_e, repoId: string, relativePath: string) => {
  try {
    const repoPath = path.resolve(getRepoPath(repoId));
    const full = path.resolve(repoPath, relativePath);
    const rel = path.relative(repoPath, full);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return { ok: false, error: '路径无效' };
    }
    const errMsg = await shell.openPath(full);
    if (errMsg) return { ok: false, error: errMsg };
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
});

ipcMain.handle('window:openRepoDetail', async (_e, repoId: string) => {
  try {
    await openOrFocusDetailWindow(repoId);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
});

ipcMain.handle('window:detailExists', () => {
  return {
    ok: true,
    data: !!(detailWindow && !detailWindow.isDestroyed()),
  };
});

ipcMain.handle('window:closeDetail', () => {
  if (detailWindow && !detailWindow.isDestroyed()) {
    detailWindow.close();
  }
  return { ok: true };
});

app.whenReady().then(async () => {
  buildMenu();
  registerRepoHandlers();
  registerGitHandlers();
  await createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
