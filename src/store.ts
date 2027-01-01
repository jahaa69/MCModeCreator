import { create } from 'zustand';
import { api, isDesktop } from './api';
import type { ElementType, ModElement, ModProject, Preset, Settings } from './types';
import { defaultData, uid } from './lib/defaults';
import { FAMILIES } from './lib/versions';
import { toRegistryName } from './generator';
import { animateFromCanvas, generateAnimatedTexture, generateMachineFront, generateMobTexture, generateTexture, type AnimKind, type TextureStyle } from './lib/textures';
import { sanitizeProject } from './lib/projectSafety';

export type Page = 'home' | 'editor' | 'library' | 'store' | 'tutorials' | 'settings';
export interface LogLine { line: string; level: string; at: number }
export interface Toast { id: string; text: string; kind: 'info' | 'success' | 'error' }

interface State {
  page: Page;
  settings: Settings | null;
  projects: ModProject[];
  current: ModProject | null;
  selectedElementId: string | null;
  presets: Preset[];
  logs: LogLine[];
  consoleOpen: boolean;
  busy: string | null;
  progress: { label: string; pct: number } | null;
  toasts: Toast[];
  dirty: boolean;
  tutorial: { id: string; step: number } | null;
  setTutorial: (t: { id: string; step: number } | null) => void;

  go: (p: Page) => void;
  init: () => Promise<void>;
  toast: (text: string, kind?: Toast['kind']) => void;
  setBusy: (b: string | null) => void;
  log: (line: string, level?: string) => void;
  clearLogs: () => void;
  setConsole: (open: boolean) => void;

  createProject: (p: Partial<ModProject>) => ModProject;
  openProject: (id: string) => void;
  updateProject: (patch: Partial<ModProject>) => void;
  saveCurrent: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  importProject: (p: ModProject, asCopy?: boolean) => Promise<ModProject>;

  addElement: (type: ElementType, preset?: Preset, name?: string) => ModElement;
  updateElement: (id: string, patch: Partial<ModElement>) => void;
  updateElementData: (id: string, patch: Record<string, any>) => void;
  removeElement: (id: string) => void;
  duplicateElement: (id: string) => void;
  selectElement: (id: string | null) => void;

  refreshPresets: () => Promise<void>;
  saveAsPreset: (el: ModElement, name: string, description: string) => Promise<Preset>;
}

const memoryStore = new Map<string, ModProject>();

function uniqueRegistryName(p: ModProject, base: string) {
  const used = new Set(p.elements.flatMap((e) => [e.registryName, 'deepslate_' + e.registryName, e.registryName + '_spawn_egg']));
  let name = base, i = 2;
  while (used.has(name)) name = `${base}_${i++}`;
  return name;
}

export function presetTexture(preset: Preset): string | undefined {
  const g = preset.textureGen;
  if (!g) return preset.element.texture;
  if (g.style === 'mob') return generateMobTexture((preset.element.data as any).baseModel, g.color, g.secondary || '#333333');
  if (g.animate) return generateAnimatedTexture(g.style as TextureStyle, g.color, g.animate as AnimKind, 8);
  return generateTexture(g.style as TextureStyle, g.color, Math.floor(Math.random() * 1000));
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** Enregistre tout de suite le projet ouvert s'il a des modifications pas encore enregistrées */
function flushPending(get: () => { current: ModProject | null; dirty: boolean; saveCurrent: () => Promise<void> }): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const { current, dirty } = get();
  if (!current || !dirty) return Promise.resolve();
  const snapshot = current;
  useStore.setState({ projects: [snapshot, ...useStore.getState().projects.filter((x) => x.id !== snapshot.id)], dirty: false });
  return (isDesktop ? api.saveProject(snapshot) : Promise.resolve(void memoryStore.set(snapshot.id, snapshot))).then(() => undefined);
}
/** Avant de fermer l'application : enregistrer ce qui ne l'est pas encore */
export const flushBeforeClose = () => flushPending(useStore.getState);

export const useStore = create<State>((set, get) => ({
  page: 'home',
  settings: null,
  projects: [],
  current: null,
  selectedElementId: null,
  presets: [],
  logs: [],
  consoleOpen: false,
  busy: null,
  progress: null,
  toasts: [],
  dirty: false,
  tutorial: null,
  setTutorial: (tutorial) => set({ tutorial }),

  go: (page) => set({ page }),
  toast: (text, kind = 'info') => {
    const t = { id: uid(), text, kind };
    set({ toasts: [...get().toasts, t] });
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), kind === 'error' ? 7000 : 3500);
  },
  setBusy: (busy) => set({ busy }),
  log: (line, level = 'info') => set({ logs: [...get().logs.slice(-4000), { line, level, at: Date.now() }] }),
  clearLogs: () => set({ logs: [] }),
  setConsole: (consoleOpen) => set({ consoleOpen }),

  init: async () => {
    if (!isDesktop) {
      set({ settings: { workspaceDir: '', githubToken: '', javaPaths: {}, theme: 'dark', ramMb: 4096 } });
      return;
    }
    api.on('log', (l: LogLine) => set({ logs: [...get().logs.slice(-4000), l] }));
    api.on('progress', (p: any) => set({ progress: p.finished ? null : { label: p.label, pct: p.pct } }));
    const [settings, projects] = await Promise.all([api.getSettings(), api.listProjects()]);
    set({ settings, projects });
    await get().refreshPresets();
  },

  createProject: (partial) => {
    flushPending(get);
    const fam = FAMILIES[0];
    const modId = partial.modId || toRegistryName(partial.name || 'mon_mod');
    const p: ModProject = {
      id: uid(), name: 'Mon mod', modId, description: '', author: 'Moi', license: 'MIT', version: '1.0.0',
      mcVersion: fam.mc, loader: fam.loader, loaderVersion: fam.defaultLoaderVersion, packageName: `com.${toRegistryName(partial.author || 'moi')}.${modId}`,
      elements: [], changelog: [], createdAt: Date.now(), updatedAt: Date.now(), ...partial,
    };
    set({ current: p, projects: [p, ...get().projects], selectedElementId: null, page: 'editor', dirty: true });
    get().saveCurrent();
    return p;
  },
  openProject: (id) => {
    // modification en attente d'enregistrement sur le projet quitté : on l'enregistre maintenant
    // (avant : l'enregistrement différé enregistrait le NOUVEAU projet et la modification était perdue)
    flushPending(get);
    const p = get().projects.find((x) => x.id === id);
    if (p) set({ current: structuredClone(p), selectedElementId: p.elements[0]?.id ?? null, page: 'editor', dirty: false });
  },
  updateProject: (patch) => {
    const cur = get().current;
    if (!cur) return;
    set({ current: { ...cur, ...patch, updatedAt: Date.now() }, dirty: true });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => get().saveCurrent(), 800);
  },
  saveCurrent: async () => {
    const cur = get().current;
    if (!cur) return;
    if (isDesktop) await api.saveProject(cur); else memoryStore.set(cur.id, cur);
    const projects = get().projects.filter((p) => p.id !== cur.id);
    set({ projects: [cur, ...projects], dirty: false });
  },
  deleteProject: async (id) => {
    if (isDesktop) await api.deleteProject(id);
    set({ projects: get().projects.filter((p) => p.id !== id), current: get().current?.id === id ? null : get().current });
  },
  importProject: async (p, asCopy = true) => {
    // projet venu de l'extérieur : forme et images vérifiées ; un identifiant déjà utilisé n'écrase jamais un projet existant
    const clean = sanitizeProject(p);
    const taken = get().projects.some((x) => x.id === clean.id);
    const copy: ModProject = { ...clean, id: asCopy || taken || !clean.id ? uid() : clean.id, updatedAt: Date.now() };
    if (isDesktop) await api.saveProject(copy);
    set({ projects: [copy, ...get().projects.filter((x) => x.id !== copy.id)] });
    return copy;
  },

  addElement: (type, preset, name) => {
    const cur = get().current!;
    const displayName = name || preset?.name || `Nouveau ${type}`;
    const el: ModElement = {
      id: uid(),
      type,
      name: displayName,
      registryName: uniqueRegistryName(cur, toRegistryName(displayName)),
      data: preset ? structuredClone(preset.element.data) : defaultData(type),
      workspace: preset?.element.workspace ? structuredClone(preset.element.workspace) : undefined,
      texture: preset ? presetTexture(preset) : undefined,
      effects: preset?.element.effects ? structuredClone(preset.element.effects) : undefined,
      anim: preset?.element.anim ? structuredClone(preset.element.anim) : undefined,
    };
    if (!el.texture) {
      if (type === 'block') el.texture = generateTexture('stone', '#8d6e63', Math.floor(Math.random() * 999));
      if (type === 'ore') el.texture = generateTexture('ore', '#26c6da', Math.floor(Math.random() * 999));
      if (type === 'item') el.texture = generateTexture('gem', '#26c6da');
      if (type === 'mob') el.texture = generateMobTexture((el.data as any).baseModel, '#f48fb1', '#ad1457');
      if (type === 'machine') el.texture = generateTexture('stone', '#8a8a8a', 11);
    }
    if (type === 'machine') {
      const d = el.data as any;
      const front = preset?.textureGen?.front || '#6d6d6d';
      d.topTexture ??= generateTexture('stone', front, 12);
      d.frontTexture ??= generateMachineFront(front, false);
      if (!d.frontActiveTexture) {
        const lit = new Image();
        lit.src = generateMachineFront(front, true);
        // face allumée animée (flamme vacillante) dès qu'elle est chargée
        lit.onload = () => {
          const cur = get().current?.elements.find((x) => x.id === el.id);
          if (!cur) return;
          get().updateElement(el.id, { data: { ...cur.data, frontActiveTexture: animateFromCanvas(lit, 'flicker', 6) }, anim: { ...(cur.anim || {}), frontActiveTexture: { frametime: 3, interpolate: false } } });
        };
        d.frontActiveTexture = generateMachineFront(front, true);
      }
    }
    if (type === 'ore' && (el.data as any).deepslateVariant && !(el.data as any).deepslateTexture) {
      const color = preset?.textureGen?.color || '#26c6da';
      (el.data as any).deepslateTexture = generateTexture('deepslate_ore', color, 42);
    }
    get().updateProject({ elements: [...cur.elements, el] });
    set({ selectedElementId: el.id });
    return el;
  },
  updateElement: (id, patch) => {
    const cur = get().current!;
    get().updateProject({ elements: cur.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  },
  updateElementData: (id, patch) => {
    const cur = get().current!;
    get().updateProject({ elements: cur.elements.map((e) => (e.id === id ? { ...e, data: { ...e.data, ...patch } } : e)) });
  },
  removeElement: (id) => {
    const cur = get().current!;
    const elements = cur.elements.filter((e) => e.id !== id);
    get().updateProject({ elements });
    if (get().selectedElementId === id) set({ selectedElementId: elements[0]?.id ?? null });
  },
  duplicateElement: (id) => {
    const cur = get().current!;
    const src = cur.elements.find((e) => e.id === id);
    if (!src) return;
    const copy = { ...structuredClone(src), id: uid(), name: src.name + ' (copie)', registryName: uniqueRegistryName(cur, src.registryName + '_copie') };
    get().updateProject({ elements: [...cur.elements, copy] });
    set({ selectedElementId: copy.id });
  },
  selectElement: (selectedElementId) => set({ selectedElementId }),

  refreshPresets: async () => {
    if (!isDesktop) return;
    set({ presets: await api.listPresets() });
  },
  saveAsPreset: async (el, name, description) => {
    const preset: Preset = {
      id: 'user-' + uid(), name, description, type: el.type,
      element: { type: el.type, name, data: structuredClone(el.data), workspace: el.workspace && structuredClone(el.workspace), texture: el.texture },
    };
    if (isDesktop) await api.savePreset(preset);
    set({ presets: [...get().presets, preset] });
    return preset;
  },
}));
