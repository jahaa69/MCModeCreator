// Blocs d'exemple (un par fonction du catalogue) pour les tests de conversion code <-> blocs
import { ACTIONS, CONDITIONS, realParams } from '../src/catalog';
import type { BlockJson } from '../src/types';

// ---- blocs : valeurs par défaut réalistes
export const SAMPLE: Record<string, string> = { item: 'minecraft:diamond', block: 'minecraft:stone', entity: 'minecraft:zombie', effect: 'minecraft:speed', particle: 'minecraft:heart', sound: 'minecraft:entity.player.levelup', dimension: 'minecraft:the_nether', biome: 'minecraft:plains', enchantment: 'minecraft:sharpness', loot: 'testmod:chests/tresor', menu: 'mon_menu', structure: 'testmod:maison' };
export function sampleBlock(fnId: string, varIds: { number: string; text: string; boolean: string; entity: string }, menu = 'mon_menu'): BlockJson | null {
  const fn = [...ACTIONS, ...CONDITIONS].find((f) => f.id === fnId)!;
  const b: BlockJson = { type: fn.id, fields: {}, inputs: {} };
  for (const p of realParams(fn)) {
    if (p.input) {
      if (fn.id === 'var_set') { b.inputs![p.field] = { block: { type: 'math_number', fields: { NUM: 3 } } }; continue; }
      b.inputs![p.field] = { block: p.check === 'Boolean' ? { type: 'logic_boolean', fields: { BOOL: 'TRUE' } } : p.check === 'Number' ? { type: 'math_number', fields: { NUM: 3 } } : { type: 'text', fields: { TEXT: 'ok' } } };
      continue;
    }
    const k = String(p.mcKind || '');
    let v: any;
    if (p.type === 'who') v = p.options ? p.options[1]?.[1] ?? p.options[0][1] : 'player';
    else if (p.type === 'scope') v = 'player';
    else if (p.type === 'enum') v = p.options![p.options!.length - 1][1];
    else if (p.type === 'number') v = typeof p.default === 'number' ? p.default : 2;
    else if (p.type === 'boolean') v = false;
    else if (p.type === 'text') v = 'Bonjour';
    else if (k.startsWith('var_')) v = k === 'var_entity' ? varIds.entity : k === 'var_text' ? varIds.text : k === 'var_boolean' ? varIds.boolean : varIds.number;
    else if (k === 'menu') v = menu;
    else if (k.startsWith('param')) return null;
    else v = SAMPLE[k.replace(/_(any|only)$/, '')] ?? 'minecraft:stone';
    b.fields![p.field] = v;
  }
  if (fn.params.some((p) => p.type === 'statements')) b.inputs!.DO = { block: { type: 'act_broadcast', fields: { TEXT: 'dedans' } } };
  if (!Object.keys(b.inputs!).length) delete b.inputs;
  if (!Object.keys(b.fields!).length) delete b.fields;
  // une valeur est testée dans une instruction
  if (fn.shape === 'output') {
    if (fn.output === 'Boolean') return { type: 'controls_if', inputs: { IF0: { block: b }, DO0: { block: { type: 'act_broadcast', fields: { TEXT: 'oui' } } } } };
    return { type: 'act_message_text', fields: { TARGET: 'player' }, inputs: { TEXT: { block: b } } };
  }
  return b;
}
