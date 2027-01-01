// Correspondances entre les blocs du catalogue et le code (JavaScript / Python) des cartes.
//
// Représentation intermédiaire commune : l'arbre de syntaxe ESTree. Le JavaScript (acorn) et le
// Python (parsePython) produisent déjà cet arbre pour la traduction en Java ; la conversion
// code <-> blocs passe par lui dans les deux sens :
//     JS / Python ──analyse──▶ ESTree ──toBlocks──▶ blocs Blockly
//     blocs ──toCode──▶ texte JS / Python (imprimé d'après les mêmes règles)
//
// Deux familles d'appels dans le code :
//  1. l'API du mode DEVELOPER (heal(entity, 4), give(player, "minecraft:diamond", 1)…) : quand une
//     fonction fait exactement la même chose qu'un bloc, elle est listée dans DEV_EQUIV ;
//  2. « mc.<nom>(…) » : N'IMPORTE QUEL bloc du catalogue, avec ses paramètres dans l'ordre du bloc
//     (mc.giveXp(5, player), mc.setWeather("rain")…). Le traducteur Java produit pour ces appels
//     exactement le même Java que le bloc (src/generator/script.ts) → aucun écart de comportement.
import { ACTIONS, CONDITIONS, realParams, type ApiFunction, type ApiParam } from '../../catalog';

/** Blocs qui ne peuvent pas s'écrire « mc.xxx() » : ils ont un équivalent direct dans le langage,
 *  ou dépendent de la carte qui les contient */
export const NOT_IN_CODE = new Set(['ctl_stop', 'card_return', 'card_param', 'card_param_is', 'card_as', 'card_at']);

const ALL = [...ACTIONS, ...CONDITIONS];
/** Fonctions des blocs utilisables avec « mc. », par nom de code */
export const BLOCK_BY_CODE = new Map<string, ApiFunction>(ALL.filter((f) => !NOT_IN_CODE.has(f.id)).map((f) => [f.code, f]));
export const BLOCK_BY_ID = new Map<string, ApiFunction>(ALL.map((f) => [f.id, f]));

/** Paramètres d'un appel « mc. » : paramètres réels du bloc (+ corps « faire… » en dernier) */
export const mcParams = (fn: ApiFunction): ApiParam[] => realParams(fn);
export const mcHasBody = (fn: ApiFunction) => fn.params.some((p) => p.type === 'statements');

/** Les entités que le code désigne par un nom (mêmes noms que DEV_VARIABLES) */
export const WHO_NAMES = ['entity', 'player', 'target'];

// ---------------------------------------------------------------- API DEVELOPER ⇄ blocs (comportement identique)
/**
 * Un argument de la fonction DEVELOPER = un champ (valeur fixe) ou une entrée (calcul branché) du bloc.
 * fixed : champs du bloc imposés par cette forme (ex. titre : MODE = title).
 */
export interface DevEquiv {
  dev: string;
  block: string;
  args: { field: string; kind: 'who' | 'field' | 'input' }[];
  fixed?: Record<string, any>;
}

export const DEV_EQUIV: DevEquiv[] = [
  { dev: 'sendMessage', block: 'act_message', args: [{ field: 'TARGET', kind: 'who' }, { field: 'TEXT', kind: 'field' }] },
  { dev: 'sendMessage', block: 'act_message_text', args: [{ field: 'TARGET', kind: 'who' }, { field: 'TEXT', kind: 'input' }] },
  { dev: 'broadcast', block: 'act_broadcast', args: [{ field: 'TEXT', kind: 'field' }] },
  { dev: 'log', block: 'act_log', args: [{ field: 'TEXT', kind: 'field' }] },
  { dev: 'give', block: 'act_give', args: [{ field: 'TARGET', kind: 'who' }, { field: 'ITEM', kind: 'field' }, { field: 'COUNT', kind: 'field' }] },
  { dev: 'dropItem', block: 'act_drop_item', args: [{ field: 'TARGET', kind: 'who' }, { field: 'ITEM', kind: 'field' }, { field: 'COUNT', kind: 'field' }] },
  { dev: 'addEffect', block: 'act_effect', args: [{ field: 'TARGET', kind: 'who' }, { field: 'EFFECT', kind: 'field' }, { field: 'SECONDS', kind: 'field' }, { field: 'LEVEL', kind: 'field' }] },
  { dev: 'heal', block: 'act_heal', args: [{ field: 'TARGET', kind: 'who' }, { field: 'AMOUNT', kind: 'input' }] },
  { dev: 'damage', block: 'act_damage', args: [{ field: 'TARGET', kind: 'who' }, { field: 'AMOUNT', kind: 'input' }] },
  { dev: 'setHealth', block: 'act_set_health', args: [{ field: 'TARGET', kind: 'who' }, { field: 'VALUE', kind: 'input' }] },
  { dev: 'setOnFire', block: 'act_fire', args: [{ field: 'TARGET', kind: 'who' }, { field: 'SECONDS', kind: 'field' }] },
  { dev: 'push', block: 'act_velocity', args: [{ field: 'TARGET', kind: 'who' }, { field: 'X', kind: 'field' }, { field: 'Y', kind: 'field' }, { field: 'Z', kind: 'field' }] },
  { dev: 'launch', block: 'act_launch', args: [{ field: 'TARGET', kind: 'who' }, { field: 'POWER', kind: 'field' }] },
  { dev: 'teleport', block: 'act_tp_abs', args: [{ field: 'TARGET', kind: 'who' }, { field: 'X', kind: 'input' }, { field: 'Y', kind: 'input' }, { field: 'Z', kind: 'input' }] },
  { dev: 'teleportTo', block: 'act_tp_to', args: [{ field: 'A', kind: 'who' }, { field: 'B', kind: 'who' }] },
  { dev: 'explode', block: 'act_explode', args: [{ field: 'POWER', kind: 'field' }, { field: 'FIRE', kind: 'field' }] },
  { dev: 'setBlock', block: 'act_setblock', args: [{ field: 'BLOCK', kind: 'field' }, { field: 'X', kind: 'field' }, { field: 'Y', kind: 'field' }, { field: 'Z', kind: 'field' }] },
  { dev: 'breakBlock', block: 'act_break_block', args: [{ field: 'X', kind: 'field' }, { field: 'Y', kind: 'field' }, { field: 'Z', kind: 'field' }, { field: 'DROP', kind: 'field' }] },
  { dev: 'showTitle', block: 'act_title', args: [{ field: 'TARGET', kind: 'who' }, { field: 'TEXT', kind: 'field' }], fixed: { MODE: 'title' } },
  { dev: 'kill', block: 'act_kill', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'lightning', block: 'act_lightning', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'rename', block: 'act_name', args: [{ field: 'TARGET', kind: 'who' }, { field: 'TEXT', kind: 'field' }] },
  { dev: 'chance', block: 'cond_chance', args: [{ field: 'PERCENT', kind: 'field' }] },
  { dev: 'isSneaking', block: 'cond_sneaking', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'isHolding', block: 'cond_holding', args: [{ field: 'TARGET', kind: 'who' }, { field: 'ITEM', kind: 'field' }] },
  { dev: 'hasEffect', block: 'cond_has_effect', args: [{ field: 'TARGET', kind: 'who' }, { field: 'EFFECT', kind: 'field' }] },
  { dev: 'isType', block: 'cond_target_is', args: [{ field: 'TARGET', kind: 'who' }, { field: 'ENTITY', kind: 'field' }] },
  { dev: 'health', block: 'val_health', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'maxHealth', block: 'val_max_health', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'countItem', block: 'val_count', args: [{ field: 'TARGET', kind: 'who' }, { field: 'ITEM', kind: 'field' }] },
  { dev: 'nameOf', block: 'val_name_of', args: [{ field: 'TARGET', kind: 'who' }] },
  { dev: 'x', block: 'val_coord', args: [{ field: 'TARGET', kind: 'who' }], fixed: { AXIS: 'x' } },
  { dev: 'y', block: 'val_coord', args: [{ field: 'TARGET', kind: 'who' }], fixed: { AXIS: 'y' } },
  { dev: 'z', block: 'val_coord', args: [{ field: 'TARGET', kind: 'who' }], fixed: { AXIS: 'z' } },
];

/** Équivalences trouvées pour un nom de fonction DEVELOPER (la première qui convient est utilisée) */
export const equivForDev = (name: string) => DEV_EQUIV.filter((e) => e.dev === name);
/** Équivalence d'un bloc (si ses champs imposés correspondent) */
export function equivForBlock(type: string, fields: Record<string, any> = {}): DevEquiv | undefined {
  return DEV_EQUIV.find((e) => e.block === type && Object.entries(e.fixed || {}).every(([k, v]) => fields[k] === v));
}

// ---------------------------------------------------------------- Opérateurs (blocs Blockly standard)
export const COMPARE_OPS: Record<string, string> = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
export const ARITH_OPS: Record<string, string> = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**' };
/** math_single : opération → fonction Math.* (JS) */
export const SINGLE_OPS: Record<string, string> = { ROOT: 'sqrt', ABS: 'abs', LN: 'log', EXP: 'exp' };
export const ROUND_OPS: Record<string, string> = { ROUND: 'round', ROUNDUP: 'ceil', ROUNDDOWN: 'floor' };
