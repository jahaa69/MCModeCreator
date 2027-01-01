// Construit les définitions de blocs Blockly (format JSON) à partir des fiches du catalogue.
import type { ApiFunction, ApiParam } from './types';

export const TARGET_OPTIONS: [string, string][] = [['l’entité', 'entity'], ['le joueur', 'player'], ['l’autre entité (cible / attaquant)', 'target']];
export const SCOPE_OPTIONS: [string, string][] = [['l’entité', 'entity'], ['le joueur', 'player'], ['le monde', 'world']];

function arg(p: ApiParam): any {
  if (p.type === 'dummy') return { type: 'input_dummy' };
  if (p.type === 'statements') return { type: 'input_statement', name: p.field };
  if (p.input) return { type: 'input_value', name: p.field, check: p.check };
  switch (p.type) {
    case 'number': return { type: 'field_number', name: p.field, value: p.default, min: p.min, max: p.max, precision: p.precision };
    case 'text': return { type: 'field_input', name: p.field, text: p.default };
    case 'boolean': return { type: 'field_checkbox', name: p.field, checked: p.default };
    case 'who': return { type: 'field_dropdown', name: p.field, options: p.options || TARGET_OPTIONS };
    case 'scope': return { type: 'field_dropdown', name: p.field, options: p.options || SCOPE_OPTIONS };
    case 'enum': return { type: 'field_dropdown', name: p.field, options: p.options };
    case 'mc': return { type: 'field_mc', name: p.field, kind: p.mcKind };
    default: return { type: 'input_value', name: p.field };
  }
}

/** Définition Blockly d'une fiche (mêmes types, champs et formes que les blocs historiques) */
export function toBlockly(fn: ApiFunction): any {
  const args = fn.params.map(arg);
  if (fn.shape === 'hat') {
    return {
      type: fn.id,
      message0: `${fn.label} %${args.length + 1} %${args.length + 2}`,
      args0: [...args, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
      colour: fn.colour,
      tooltip: fn.tooltip ?? '',
      extensions: ['mc_hat'],
    };
  }
  const def: any = { type: fn.id, message0: fn.label, colour: fn.colour };
  if (args.length) def.args0 = args;
  if (fn.shape === 'statement') { def.previousStatement = null; def.nextStatement = null; }
  if (fn.shape === 'terminal') def.previousStatement = null;
  if (fn.shape === 'output') def.output = fn.output ?? null;
  if (fn.tooltip !== undefined) def.tooltip = fn.tooltip;
  if (fn.inputsInline !== undefined) def.inputsInline = fn.inputsInline;
  return def;
}
