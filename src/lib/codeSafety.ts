// Sécurité du code dans les projets partagés (store, fichiers importés, préréglages).
// - JavaScript / Python : traduits par l'application, limités aux fonctions de l'API → sûrs.
// - Java : « Java libre » : tout le langage est accepté, il peut donc faire n'importe quoi sur
//   l'ordinateur de celui qui lance le mod → badge dans le store + avertissement avant téléchargement.
import type { ModElement, ModProject } from '../types';
import { DANGER_RE } from '../catalog/devcheck';

export interface CodeInfo {
  /** Cartes écrites en Java libre */
  java: string[];
  /** Cartes écrites en JavaScript / Python (traduites, sûres) */
  scripts: string[];
  /** Lignes de Java « système » repérées (fichiers, réseau, processus…) */
  system: { card: string; line: number; text: string }[];
}

const cardName = (e: ModElement) => e.data?.label || e.name;

export function elementsCode(elements: ModElement[]): CodeInfo {
  const info: CodeInfo = { java: [], scripts: [], system: [] };
  for (const e of elements) {
    if (e.type !== 'card' || e.data?.mode !== 'code' || !String(e.data.code || '').trim()) continue;
    if (e.data.language === 'javascript' || e.data.language === 'python') { info.scripts.push(cardName(e)); continue; }
    info.java.push(cardName(e));
    String(e.data.code).split('\n').forEach((raw, i) => {
      const l = raw.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, '');
      if (DANGER_RE.test(l)) info.system.push({ card: cardName(e), line: i + 1, text: raw.trim().slice(0, 120) });
    });
  }
  return info;
}

export const projectCode = (p: ModProject | null | undefined): CodeInfo => elementsCode(p?.elements || []);

/** Compteurs ajoutés à element_counts lors de la publication (lus par le store pour le badge) */
export const CODE_KEYS = { java: 'code_java', scripts: 'code_script', system: 'code_system' } as const;
export function codeCounts(info: CodeInfo): Record<string, number> {
  return {
    ...(info.java.length ? { [CODE_KEYS.java]: info.java.length } : {}),
    ...(info.scripts.length ? { [CODE_KEYS.scripts]: info.scripts.length } : {}),
    ...(info.system.length ? { [CODE_KEYS.system]: info.system.length } : {}),
  };
}
export const isCodeKey = (k: string) => (Object.values(CODE_KEYS) as string[]).includes(k);
