// Point d'entrée du catalogue de fonctions
import type { ApiFunction } from './types';
import { ACTIONS, CONDITIONS, EVENTS } from './functions';
import { toBlockly } from './blockly';

export type { ApiFunction, ApiParam, ApiKind, ParamType, JavaHelpers, Loader } from './types';
export { EVENTS, ACTIONS, CONDITIONS } from './functions';
export { COLORS } from './colors';
export { toBlockly, TARGET_OPTIONS, SCOPE_OPTIONS } from './blockly';

/** Toutes les fonctions du catalogue */
export const ALL_FUNCTIONS: ApiFunction[] = [...Object.values(EVENTS).flat(), ...ACTIONS, ...CONDITIONS];

const BY_ID = new Map(ALL_FUNCTIONS.map((f) => [f.id, f]));
export const getFunction = (id: string) => BY_ID.get(id);

/** Paramètres « réels » (sans les séparateurs visuels ni les sous-blocs) */
export const realParams = (fn: ApiFunction) => fn.params.filter((p) => p.type !== 'dummy' && p.type !== 'statements');

/** Événements non disponibles avec Fabric */
export const FABRIC_UNSUPPORTED = new Set(ALL_FUNCTIONS.filter((f) => f.unsupported?.includes('fabric')).map((f) => f.id));

/** Exemple d'appel dans le code (généré si la fiche n'en fournit pas) */
export function exampleOf(fn: ApiFunction): string {
  if (fn.example) return fn.example;
  const args = realParams(fn).map((p) => {
    if (p.type === 'who') return '"player"';
    if (p.type === 'scope') return '"player"';
    if (p.type === 'enum') return JSON.stringify(p.options?.[0]?.[1] ?? '');
    if (p.type === 'mc') return JSON.stringify(`minecraft:${p.mcKind?.startsWith('entity') ? 'zombie' : p.mcKind?.startsWith('block') ? 'stone' : p.mcKind === 'effect' ? 'speed' : p.mcKind?.startsWith('item') ? 'diamond' : '…'}`);
    if (p.type === 'text') return JSON.stringify(p.default ?? '');
    if (p.type === 'boolean') return String(p.default ?? true);
    if (p.type === 'number') return String(p.default ?? 1);
    return '…';
  });
  return `${fn.code}(${args.join(', ')})`;
}
