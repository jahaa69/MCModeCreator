// Accès typé aux fonctions du processus principal Electron (exposées par preload.cjs)
import type { GeneratedFile, ModProject, Preset, Settings } from './types';

type Res<T> = Promise<{ ok: true; data: T } | { ok: false; error: string }>;
interface Bridge {
  [channel: string]: any;
  on(channel: string, cb: (payload: any) => void): () => void;
}

const bridge: Bridge | undefined = (window as any).mcm;
export const isDesktop = !!bridge;

async function call<T>(channel: string, ...args: any[]): Promise<T> {
  if (!bridge) throw new Error('Fonction disponible uniquement dans l’application de bureau.');
  const r = (await bridge[channel](...args)) as Awaited<Res<T>>;
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

export interface JdkInfo { home: string; version: string; major: number }
export interface GitStatus { git: boolean; gh: boolean; ghUser: string; ghInstalled: boolean }
export interface PlayStatus { dir: string; hasLauncher: boolean; installed: string[]; mods: string[] }

export const api = {
  getSettings: () => call<Settings>('settings:get'),
  setSettings: (patch: Partial<Settings>) => call<Settings>('settings:set', patch),
  listProjects: () => call<ModProject[]>('projects:list'),
  saveProject: (p: ModProject) => call<boolean>('projects:save', p),
  deleteProject: (id: string) => call<boolean>('projects:delete', id),
  exportProjectFile: (p: ModProject) => call<string | null>('projects:exportFile', p),
  importProjectFile: () => call<ModProject | null>('projects:importFile'),
  listPresets: () => call<Preset[]>('presets:list'),
  savePreset: (p: Preset) => call<boolean>('presets:save', p),
  deletePreset: (id: string) => call<boolean>('presets:delete', id),
  fetchVersions: () => call<{ neoforge: string[]; forge: string[]; fabric?: string[]; offline?: boolean }>('versions:fetch'),
  ensureWorkspace: () => call<string>('workspace:ensure'),
  defaultWorkspace: () => call<string>('workspace:default'),
  playStatus: () => call<PlayStatus>('play:status'),
  installLoader: (o: { loader: string; mc: string; loaderVersion: string; mode: 'auto' | 'gui' }) => call<{ installed?: boolean; opened?: boolean }>('play:installLoader', o),
  installMod: (o: { modId: string; loader: string; mcVersion: string; fabricApiVersion?: string }) => call<{ mods: string; copied: string[] }>('play:installMod', o),
  openMinecraftDir: (sub?: string) => call<string>('play:openMinecraftDir', sub),
  exportMod: (meta: Omit<ModProject, 'elements'> & { elements?: unknown }, files: GeneratedFile[]) => call<{ dir: string }>('mod:export', { meta, files }),
  modDir: (modId: string) => call<string>('mod:dir', modId),
  modJars: (modId: string) => call<string[]>('mod:jars', modId),
  readBase64: (path: string) => call<string>('file:readBase64', path),
  runGradle: (modId: string, task: string, javaMajor: number) => call<{ code: number }>('gradle:run', { modId, task, javaMajor }),
  stopGradle: () => call<boolean>('gradle:stop'),
  listJava: () => call<JdkInfo[]>('java:list'),
  ensureJava: (major: number) => call<string>('java:ensure', major),
  gitStatus: () => call<GitStatus>('git:status'),
  gitPush: (o: { modId: string; repoName: string; visibility: 'public' | 'private'; message: string; description?: string }) => call<{ url: string }>('git:push', o),
  openPath: (p: string) => call<string>('shell:open', p),
  openExternal: (url: string) => call<boolean>('shell:external', url),
  pickDir: () => call<string | null>('dialog:dir'),
  pickImage: () => call<string | null>('dialog:image'),
  updateState: () => call<UpdateState>('update:state'),
  checkUpdate: () => call<UpdateState>('update:check'),
  installUpdate: () => call<boolean>('update:install'),
  openUpdatePage: () => call<void>('update:openPage'),
  on: (channel: string, cb: (payload: any) => void) => (bridge ? bridge.on(channel, cb) : () => {}),
};

export interface UpdateState {
  status: 'idle' | 'dev' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
  current: string;
  portable: boolean;
  version?: string;
  percent?: number;
  error?: string;
}
