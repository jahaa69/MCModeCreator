import type { Loader } from '../types';

/** Une "famille" = combinaison loader + version MC pour laquelle le générateur de code est validé. */
export interface Family {
  id: string;
  loader: Loader;
  mc: string;
  java: number;
  dataVersion: number;
  /** 1.21+ : dossiers de données au singulier (loot_table, tags/block, structure) */
  singularData: boolean;
  defaultLoaderVersion: string;
  /** Java utilisé pour lancer Gradle s'il diffère (Fabric Loom récent : Java 25) */
  gradleJava?: number;
  /** Fabric : version de Fabric API par défaut */
  defaultApiVersion?: string;
  label: string;
}

export const FAMILIES: Family[] = [
  { id: 'neoforge-1.21.1', loader: 'neoforge', mc: '1.21.1', java: 21, dataVersion: 3955, singularData: true, defaultLoaderVersion: '21.1.268', label: 'NeoForge 1.21.1 (recommandé)' },
  { id: 'forge-1.21.1', loader: 'forge', mc: '1.21.1', java: 21, dataVersion: 3955, singularData: true, defaultLoaderVersion: '52.1.21', label: 'Forge 1.21.1' },
  { id: 'forge-1.20.1', loader: 'forge', mc: '1.20.1', java: 17, dataVersion: 3465, singularData: false, defaultLoaderVersion: '47.4.29', label: 'Forge 1.20.1 (le plus de mods)' },
  { id: 'fabric-1.21.1', loader: 'fabric', mc: '1.21.1', java: 21, dataVersion: 3955, singularData: true, defaultLoaderVersion: '0.20.1', gradleJava: 25, defaultApiVersion: '0.116.19+1.21.1', label: 'Fabric 1.21.1 (léger, compatible Quilt)' },
];

export const LOADER_INFO: Record<Loader, { name: string; color: string; emoji: string; desc: string }> = {
  neoforge: { name: 'NeoForge', color: '#f08a24', emoji: '🦊', desc: 'Le successeur moderne de Forge. Recommandé pour la 1.21.' },
  forge: { name: 'Forge', color: '#5d8bd6', emoji: '⚒️', desc: 'Le plus ancien et le plus répandu, surtout en 1.20.1.' },
  fabric: { name: 'Fabric', color: '#c8b48c', emoji: '🧵', desc: 'Léger et rapide, très utilisé pour les mods « techniques » et les packs d’optimisation. Fonctionne aussi avec Quilt.' },
};
export const loaderName = (l: Loader) => LOADER_INFO[l]?.name || l;

export function familyOf(loader: Loader, mc: string): Family | undefined {
  return FAMILIES.find((f) => f.loader === loader && f.mc === mc);
}

export interface RemoteVersions { neoforge: string[]; forge: string[]; fabric?: string[]; offline?: boolean }

/** Versions de loader disponibles pour un MC donné, les plus récentes d'abord. */
export function loaderVersionsFor(remote: RemoteVersions | null, loader: Loader, mc: string): string[] {
  if (!remote) return [];
  if (loader === 'fabric') return remote.fabric || [];
  if (loader === 'forge') {
    return remote.forge.filter((v) => v.startsWith(mc + '-')).map((v) => v.slice(mc.length + 1)).reverse();
  }
  // NeoForge : 21.1.x <-> MC 1.21.1, 20.4.x <-> 1.20.4 ...
  const [, minor, patch = '0'] = mc.split('.');
  const prefix = `${minor}.${patch}.`;
  return remote.neoforge.filter((v) => v.startsWith(prefix) && !v.includes('beta')).reverse();
}

/** Toutes les versions MC connues (pour afficher celles qui ne sont pas encore supportées). */
export function allMcVersions(remote: RemoteVersions | null): string[] {
  if (!remote) return FAMILIES.map((f) => f.mc);
  const set = new Set<string>();
  for (const v of remote.forge) set.add(v.split('-')[0]);
  return [...set].filter((v) => /^1\.(1[6-9]|2\d)(\.\d+)?$/.test(v) || /^2\d\./.test(v)).sort(cmpVersion).reverse();
}

export function cmpVersion(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => parseInt(x) || 0);
  const pb = b.split(/[.-]/).map((x) => parseInt(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

export function bumpVersion(v: string, part: 'major' | 'minor' | 'patch'): string {
  const [a = 0, b = 0, c = 0] = v.split('.').map((x) => parseInt(x) || 0);
  if (part === 'major') return `${a + 1}.0.0`;
  if (part === 'minor') return `${a}.${b + 1}.0`;
  return `${a}.${b}.${c + 1}`;
}
