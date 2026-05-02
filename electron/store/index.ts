import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import type { Repository, RepoGroup } from '@shared/types';

export interface AppStoreSchema {
  groups: RepoGroup[];
  repositories: Repository[];
}

const DEFAULTS: AppStoreSchema = {
  groups: [],
  repositories: [],
};

let cachedPath: string | null = null;
let cache: AppStoreSchema | null = null;

function getStorePath(): string {
  if (cachedPath) return cachedPath;
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  cachedPath = path.join(dir, 'electron-source-tree.json');
  return cachedPath;
}

function read(): AppStoreSchema {
  if (cache) return cache;
  const file = getStorePath();
  if (!fs.existsSync(file)) {
    cache = { ...DEFAULTS };
    return cache;
  }
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppStoreSchema>;
    cache = {
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      repositories: Array.isArray(parsed.repositories) ? parsed.repositories : [],
    };
    return cache;
  } catch (err) {
    console.error('[store] failed to parse, using defaults', err);
    cache = { ...DEFAULTS };
    return cache;
  }
}

function write(data: AppStoreSchema) {
  const file = getStorePath();
  cache = data;
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

const store = {
  get<K extends keyof AppStoreSchema>(key: K): AppStoreSchema[K] {
    return read()[key];
  },
  set<K extends keyof AppStoreSchema>(key: K, value: AppStoreSchema[K]): void {
    const next: AppStoreSchema = { ...read(), [key]: value };
    write(next);
  },
};

export default store;
