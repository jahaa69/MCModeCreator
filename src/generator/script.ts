// Convertit un espace de travail Blockly (JSON sérialisé) en code Java.
// Le code généré s'appuie sur la variable `ctx` (ModContext) et la classe utilitaire ModActions.
import type { BlockJson, BlocklyJson } from '../types';
import { HAT_TYPES } from '../blockly/spec';
import { getFunction, type JavaHelpers } from '../catalog';
import { PARAM_MARK, paramTypeInfo, paramVar } from '../lib/cards';
import type { CardKind, CardParam, ModVariable } from '../types';
import { initialJava, varKey } from '../lib/variables';
import { javaComment } from './javaText';

export interface HatCode { type: string; fields: Record<string, any>; code: string }

const str = (s: unknown) => JSON.stringify(String(s ?? ''));
const n = (v: unknown, def = 0) => { const x = Number(v); return Number.isFinite(x) ? x : def; };
const dbl = (v: unknown, def = 0) => { const x = n(v, def); return Number.isInteger(x) ? `${x}.0` : String(x); };
const flt = (v: unknown) => dbl(v) + 'F';
const int = (v: unknown) => String(Math.round(n(v)));
const who = (v: unknown): string => markVar(v) ?? (v === 'player' ? 'ctx.player' : v === 'target' ? 'ctx.target' : 'ctx.entity');
const target = (b: BlockJson) => who(b.fields?.TARGET);
const clean = (v: unknown) => String(v ?? '').replace('$MOD', MODID).replace(/[^a-z0-9_:./#-]/g, '');
const ATTR_IDS: Record<string, string> = {
  max_health: 'generic.max_health', movement_speed: 'generic.movement_speed', attack_damage: 'generic.attack_damage', armor: 'generic.armor',
  knockback_resistance: 'generic.knockback_resistance', scale: 'generic.scale', jump_strength: 'generic.jump_strength', gravity: 'generic.gravity',
  step_height: 'generic.step_height', attack_speed: 'generic.attack_speed', luck: 'generic.luck',
};

let loopCounter = 0;

/** Cartes personnalisées connues pendant la génération (définies dans le projet) */
export interface CardInfo { reg: string; kind: CardKind; params: CardParam[]; label?: string }
let cards: CardInfo[] = [];
let currentCard: CardInfo | null = null;
/** Carte dont on compile un bloc « 📣 quand … » (ses paramètres sont utilisables) */
let hatCard: CardInfo | null = null;
let lambdaDepth = 0;
let MODID = 'mod';
/** Noms des variables Blockly (id → nom) de l'espace de travail en cours */
let varNames: Record<string, string> = {};
export function setModId(id: string) { MODID = id; }
/** Cartes du projet + carte en cours de compilation (son registryName), s'il y en a une */
export function setCardContext(list: CardInfo[], currentReg: string | null = null) {
  cards = list;
  currentCard = currentReg ? list.find((c) => c.reg === currentReg) ?? null : null;
}
const currentKind = () => currentCard?.kind ?? null;
/** Paramètres utilisables ici : ceux du bloc « quand … » en cours, sinon ceux de la carte */
const scopeParams = (): CardParam[] => (hatCard ?? currentCard)?.params ?? [];
export const cardMethod = (reg: string) => 'card_' + reg.replace(/[^a-z0-9_]/g, '_');
export { paramVar };
const simpleName = (s: string) => paramVar(s).slice(2);
/** Variable d'un paramètre désigné dans un menu déroulant (valeur « mcmparam:p_x »), sinon null */
const markVar = (v: unknown) => (typeof v === 'string' && v.startsWith(PARAM_MARK) ? v.slice(PARAM_MARK.length).replace(/[^a-z0-9_]/g, '_') : null);
/** Remplace les paramètres choisis dans les menus (ils atterrissent dans des chaînes Java) par leur variable */
const resolveMarks = (code: string) => !code.includes(PARAM_MARK) ? code : code
  .replace(new RegExp(PARAM_MARK + '(p_[a-z0-9_]+)', 'g'), '" + $1 + "')
  .replace(/"" \+ (p_[a-z0-9_]+)/g, '$1')
  .replace(/(p_[a-z0-9_]+) \+ ""/g, '$1');
/** Code Java qui insère {nom} dans un texte : paramètre de la carte ou carte « texte » sans paramètre */
function placeholder(name: string): string | null {
  const key = simpleName(name.trim());
  // Ces mots sont déjà remplacés en jeu par ModActions (joueur, position, valeur de l'événement…)
  if (['player', 'x', 'y', 'z', 'value', 'text', 'entity', 'target'].includes(key)) return null;
  const p = scopeParams().find((x) => simpleName(x.name) === key);
  if (p) {
    const v = paramVar(p.name);
    switch (p.type) {
      case 'number': return `ModActions.fmt(${v})`;
      case 'boolean': return `(${v} ? "oui" : "non")`;
      case 'who': return `(${v} != null ? ${v}.getName().getString() : "")`;
      case 'position': return `${v}.toShortString()`;
      default: return v;
    }
  }
  const c = cards.find((x) => x.kind === 'text' && !x.params.length && (x.reg === key || (x.label && simpleName(x.label) === key)));
  if (c && c.reg !== currentCard?.reg) return `ModCards.${cardMethod(c.reg)}(ctx)`;
  const vr = variables.find((x) => simpleName(x.name) === key);
  if (vr) {
    const get = varGet(vr, 'auto');
    return vr.type === 'number' ? `ModActions.fmt(${get})` : vr.type === 'boolean' ? `(${get} ? "oui" : "non")`
      : vr.type === 'entity' ? `ModVars.nameOf(${get})` : get;
  }
  return null;
}

// ---------------------------------------------------------------- Variables du gestionnaire
let variables: ModVariable[] = [];
export function setVariables(list: ModVariable[] | undefined) { variables = list || []; }
const findVar = (id: unknown) => variables.find((v) => v.id === id);
/** (portée Java, propriétaire) d'une variable : 0 = événement, 1 = entité, 2 = monde */
function varWhere(v: ModVariable, of: unknown): [number, string] {
  if (v.scope === 'local') return [0, 'null'];
  if (v.scope === 'world') return [2, 'null'];
  const owner = of === 'entity' || of === 'player' || of === 'target' ? who(of) : v.scope === 'player' ? 'ctx.player' : 'ctx.entity';
  return [1, owner];
}
const varRaw = (v: ModVariable, of: unknown) => { const [s, o] = varWhere(v, of); return `ModVars.get(ctx, ${s}, ${o}, ${str(varKey(v))}, ${v.saved && v.scope !== 'local'})`; };
function varGet(v: ModVariable, of: unknown): string {
  const raw = varRaw(v, of);
  switch (v.type) {
    case 'number': return `ModVars.num(${raw}, ${initialJava(v)})`;
    case 'boolean': return `ModVars.bool(${raw}, ${initialJava(v)})`;
    case 'text': return `ModVars.text(${raw}, ${initialJava(v)})`;
    default: return `ModVars.entity(ctx, ${raw})`;
  }
}
function varSet(v: ModVariable, of: unknown, value: string): string {
  const [s, o] = varWhere(v, of);
  return `ModVars.set(ctx, ${s}, ${o}, ${str(varKey(v))}, ${v.saved && v.scope !== 'local'}, ${value});`;
}
/** Le bloc renvoie-t-il un nombre ? (pour l'écrire sans « .0 » dans un texte) */
function isNumberBlock(b: BlockJson | undefined): boolean {
  if (!b) return false;
  if (b.type.startsWith('math_') || b.type === 'card_param' && scopeParams().find((x) => x.name === b.fields?.PARAM)?.type === 'number') return true;
  if (b.type === 'var_get_number' || b.type === 'variables_get') return true;
  const card = b.type.startsWith('card_call_') ? cards.find((c) => 'card_call_' + c.reg === b.type) : null;
  if (card) return card.kind === 'value';
  return getFunction(b.type)?.output === 'Number';
}
/** Texte Java d'une valeur branchée (nombre sans « .0 », oui/non, texte) */
function asText(b: BlockJson | undefined): string {
  if (!b) return '""';
  if (b.type === 'mcm_java') {
    const t = b.fields?.JT;
    const e = String(b.fields?.JAVA ?? '""');
    return t === 'double' ? `ModActions.fmt(${e})` : t === 'boolean' ? `(${e} ? "oui" : "non")` : t === 'String' ? e : `String.valueOf(${e})`;
  }
  if (isNumberBlock(b)) return `ModActions.fmt(${expr(b, '0.0')})`;
  const fn = getFunction(b.type);
  if (fn?.output === 'Boolean' || b.type.startsWith('logic_')) return `(${expr(b)} ? "oui" : "non")`;
  return `String.valueOf(${expr(b, '""')})`;
}
/** Chaîne Java d'un texte, avec les {paramètres} remplacés */
const strP = (s: unknown) => {
  let out = str(s).replace(/\{([^{}"\\]{1,40})\}/g, (m, name) => { const e = placeholder(name); return e ? `" + ${e} + "` : m; });
  if (out.startsWith('"" + ')) out = out.slice(5);
  if (out.endsWith(' + ""')) out = out.slice(0, -5);
  return out;
};
/** Position choisie dans le menu d'un paramètre « position » */
const posOf = (v: unknown) => {
  const m = markVar(v);
  if (m) return m;
  return v === 'player' || v === 'entity' || v === 'target' ? `(${who(v)} != null ? ${who(v)}.blockPosition() : ctx.pos)` : 'ctx.pos';
};
const scope = (b: BlockJson) => (b.fields?.SCOPE === 'player' ? 'ctx.player' : b.fields?.SCOPE === 'world' ? 'null' : 'ctx.entity');
const varName = (f: any) => {
  const v = f?.VAR;
  const id = typeof v === 'object' && v ? v.id : v;
  return varNames[id] ?? (typeof v === 'object' && v?.name) ?? String(id ?? 'x');
};
/** Outils passés aux gabarits Java du catalogue */
/**
 * Sécurité : un projet peut venir du store ou d'un fichier importé. Les champs « liste de choix » sont
 * ramenés à une option connue avant d'entrer dans un gabarit Java (sinon un texte piégé dans un champ
 * pourrait injecter du code Java dans le mod généré).
 */
export function safeFields(type: string, fields: Record<string, any> = {}): Record<string, any> {
  const fn = getFunction(type);
  if (!fn) return fields;
  const out = { ...fields };
  for (const p of fn.params) {
    if ((p.type === 'enum' || p.type === 'who' || p.type === 'scope') && p.options?.length && p.field in out) {
      const v = out[p.field];
      if (!p.options.some((o) => o[1] === v) && markVar(v) === null) out[p.field] = p.default ?? p.options[0][1];
    }
  }
  return out;
}

function helpers(b: BlockJson): JavaHelpers {
  const inp = (name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  return {
    f: safeFields(b.type, b.fields), t: target(b), str: strP, n, int, dbl, flt, who, clean, scope: () => scope(b), inp, expr,
    num: (name: string, def = '0.0') => (inp(name) ? expr(inp(name), def) : def), ATTR_IDS, txt: (name: string) => asText(inp(name)),
  };
}
/** Sortie d'un bloc « arrêter » : dans une attente (lambda) on quitte la lambda, sinon le bloc étiqueté de l'événement */
const stopStatement = () => (lambdaDepth > 0 ? 'if (true) return;' : 'if (true) break mcm;');

function cardCall(b: BlockJson): string | null {
  if (!b.type.startsWith('card_call_')) return null;
  const card = cards.find((c) => 'card_call_' + c.reg === b.type);
  if (!card) return null;
  const args = card.params.map((p) => {
    const key = 'P_' + p.name;
    const v = b.inputs?.[key]?.block ?? b.inputs?.[key]?.shadow;
    const field = b.fields?.[key];
    const info = paramTypeInfo(p.type);
    switch (p.type) {
      case 'number': return v ? `(double) ${expr(v)}` : '0.0';
      case 'boolean': return v ? expr(v) : 'false';
      case 'text': return v ? `String.valueOf(${expr(v, '""')})` : '""';
      case 'who': return field === undefined ? 'ctx.entity' : who(field);
      case 'position': return posOf(field);
      default: return field === undefined || field === 'none' || field === '*' ? info.fallback : markVar(field) ?? str(field);
    }
  });
  return `ModCards.${cardMethod(card.reg)}(${['ctx', ...args].join(', ')})`;
}

function expr(b: BlockJson | undefined, def = 'false'): string {
  if (!b) return def;
  const f = b.fields || {};
  const inp = (name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  const num = (name: string) => expr(inp(name), '0.0');
  const fn = getFunction(b.type);
  if (fn?.java && fn.shape === 'output') return resolveMarks(fn.java(helpers(b)));
  switch (b.type) {
    // Java déjà traduit depuis le code d'une carte (appel « mc.xxx(…) » : valeur branchée)
    case 'mcm_java': return String(f.JAVA ?? def);
    // « code non traduit » : n'existe que dans la vue blocs d'une carte en code (le code reste la référence)
    case 'code_raw_expr': return `${def} /* code non traduit */`;
    case 'logic_boolean': return f.BOOL === 'TRUE' ? 'true' : 'false';
    case 'logic_negate': return `!(${expr(inp('BOOL'))})`;
    case 'logic_operation': return `(${expr(inp('A'))} ${f.OP === 'OR' ? '||' : '&&'} ${expr(inp('B'))})`;
    case 'logic_compare': {
      const ops: Record<string, string> = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
      return `(${num('A')} ${ops[f.OP] || '=='} ${num('B')})`;
    }
    case 'math_number': return dbl(f.NUM);
    case 'math_arithmetic': {
      const a = num('A'), c = num('B');
      if (f.OP === 'POWER') return `Math.pow(${a}, ${c})`;
      const ops: Record<string, string> = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' };
      return `(${a} ${ops[f.OP] || '+'} ${c})`;
    }
    case 'math_single': {
      const x = num('NUM');
      const m: Record<string, string> = { ROOT: `Math.sqrt(${x})`, ABS: `Math.abs(${x})`, NEG: `(-(${x}))`, LN: `Math.log(${x})`, LOG10: `Math.log10(${x})`, EXP: `Math.exp(${x})`, POW10: `Math.pow(10.0, ${x})` };
      return m[f.OP] || x;
    }
    case 'math_round': {
      const x = num('NUM');
      return f.OP === 'ROUNDUP' ? `Math.ceil(${x})` : f.OP === 'ROUNDDOWN' ? `Math.floor(${x})` : `(double) Math.round(${x})`;
    }
    case 'math_modulo': return `(${num('DIVIDEND')} % ${num('DIVISOR')})`;
    case 'math_constrain': return `Math.max(${num('LOW')}, Math.min(${num('HIGH')}, ${num('VALUE')}))`;
    case 'math_random_int': return `(double) ModActions.randInt((int) ${num('FROM')}, (int) ${num('TO')})`;
    case 'math_random_float': return 'ModActions.randDouble(0.0, 1.0)';
    case 'variables_get': return `ctx.getVar(${str(varName(f))})`;
    case 'text': return strP(f.TEXT);
    case 'text_join': {
      const parts: string[] = [];
      for (let i = 0; b.inputs?.['ADD' + i] || i < Number((b as any).extraState?.itemCount ?? 0); i++) if (inp('ADD' + i)) parts.push(asText(inp('ADD' + i)));
      return parts.length ? `(${parts.join(' + ')})` : '""';
    }
    case 'var_get_number': case 'var_get_text': case 'var_get_bool': {
      const v = findVar(f.VAR);
      if (!v) return b.type === 'var_get_number' ? '0.0' : b.type === 'var_get_text' ? '""' : 'false';
      if (b.type === 'var_get_number' && v.type !== 'number') return '0.0';
      if (b.type === 'var_get_bool' && v.type !== 'boolean') return 'false';
      if (b.type === 'var_get_text' && v.type !== 'text') return v.type === 'entity' ? `ModVars.nameOf(${varGet(v, f.OF)})` : `String.valueOf(${varGet(v, f.OF)})`;
      return varGet(v, f.OF);
    }
    case 'var_entity_exists': {
      const v = findVar(f.VAR);
      return v?.type === 'entity' ? `(${varGet(v, f.OF)} != null)` : 'false';
    }
    case 'card_param': return f.PARAM && f.PARAM !== 'none' ? paramVar(f.PARAM) : '0.0';
    case 'card_param_is': {
      const p = scopeParams().find((x) => x.name === f.PARAM);
      if (!p) return 'false';
      const v = paramVar(p.name);
      const want = String(f.VALUE ?? '').trim();
      if (p.type === 'number') return `(${v} == ${dbl(want)})`;
      if (p.type === 'boolean') return `(${v} == ${/^(oui|vrai|true|1|yes)$/i.test(want)})`;
      if (p.type === 'who') return `ModActions.isEntity(${v}, ${str(want.includes(':') ? want : 'minecraft:' + want)})`;
      if (p.type === 'position') return 'false';
      if (['entity', 'item', 'block', 'effect'].includes(p.type)) return `${str(want.includes(':') ? want : 'minecraft:' + want)}.equals(${v})`;
      return `${str(want)}.equalsIgnoreCase(String.valueOf(${v}))`;
    }
    default: {
      const call = cardCall(b);
      if (call) return call;
      return `${def} /* bloc inconnu : ${b.type} */`;
    }
  }
}

/** Code d'une boucle qui change d'entité : le corps utilise un nouveau contexte c<N> */
function loopWith(header: string, ctxExpr: string, body: BlockJson | undefined, ind: string, n: number) {
  const inner = chain(body, ind + '    ').replace(/\bctx\b/g, `c${n}`);
  return `${ind}${header} {\n${ind}    ModContext c${n} = ${ctxExpr};\n${inner}${ind}}\n`;
}

function single(b: BlockJson, ind: string): string {
  const f = b.fields || {};
  const t = target(b);
  const inp = (name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  const num = (name: string, def = '0.0') => (inp(name) ? expr(inp(name), def) : def);
  const L = (s: string) => `${ind}${s}\n`;
  const fn = getFunction(b.type);
  if (fn?.java && fn.shape !== 'output') return L(resolveMarks(fn.java(helpers(b))));
  switch (b.type) {
    // Java déjà traduit depuis le code d'une carte (corps « faire… » d'un appel « mc.xxx(…) »)
    case 'mcm_java_stmt': return String(f.JAVA ?? '').replace(/^(?=.)/gm, ind);
    case 'code_raw': {
      let text = String((b as any).data ?? '');
      try { text = String(JSON.parse(text).text ?? ''); } catch { /* ancien format : texte brut */ }
      return text.split('\n').map((l) => L(`// [code non traduit] ${javaComment(l)}`)).join('');
    }
    case 'ctl_stop': return L(stopStatement());
    case 'ctl_wait': {
      lambdaDepth++;
      const body = chain(inp('DO'), ind + '    ');
      lambdaDepth--;
      return `${ind}ModActions.later(ctx, ${int(f.TICKS)}, () -> {\n${body}${ind}});\n`;
    }
    case 'ctl_for_players': {
      const k = loopCounter++;
      return loopWith(`for (net.minecraft.world.entity.player.Player e${k} : ModActions.allPlayers(ctx))`, `ctx.with(e${k}, ctx.entity)`, inp('DO'), ind, k);
    }
    case 'ctl_for_entities': {
      const k = loopCounter++;
      return loopWith(`for (net.minecraft.world.entity.Entity e${k} : ModActions.entitiesNear(ctx, ${str(f.ENTITY || '*')}, ${int(f.RADIUS)}))`, `ctx.with(e${k}, ctx.entity)`, inp('DO'), ind, k);
    }
    case 'ctl_repeat_while': {
      const k = loopCounter++;
      return `${ind}for (int w${k} = 0; w${k} < 1000 && (${expr(inp('COND'))}); w${k}++) {\n${chain(inp('DO'), ind + '    ')}${ind}}\n`;
    }
    case 'variables_set': return L(`ctx.setVar(${str(varName(f))}, ${num('VALUE')});`);
    case 'math_change': return L(`ctx.setVar(${str(varName(f))}, ctx.getVar(${str(varName(f))}) + ${num('DELTA', '1.0')});`);
    case 'card_return': {
      const kind = currentKind();
      // Minuterie : le tour renvoie false, ce qui arrête la minuterie
      if (kind === 'timer' && lambdaDepth === 0) return L('if (true) return false;');
      if (lambdaDepth > 0 || kind === 'action' || kind === 'event' || kind === null) return L(lambdaDepth > 0 ? 'if (true) return;' : stopStatement());
      const v = inp('VALUE');
      if (kind === 'text') return L(`if (true) return ${v ? `String.valueOf(${expr(v, '""')})` : '""'};`);
      return L(`if (true) return ${v ? (kind === 'value' ? `(double) ${expr(v, '0.0')}` : expr(v)) : kind === 'value' ? '0.0' : 'false'};`);
    }
    case 'card_as': {
      const p = scopeParams().find((x) => x.name === f.PARAM && x.type === 'who');
      if (!p) return L('// (choisissez un paramètre « qui » de la carte)');
      const k = loopCounter++;
      return `${ind}if (${paramVar(p.name)} != null) {
${loopWith('', `ctx.with(${paramVar(p.name)}, ctx.entity)`, inp('DO'), ind + '    ', k).replace(/^(\s*) \{/, '$1{')}${ind}}
`;
    }
    case 'card_at': {
      const p = scopeParams().find((x) => x.name === f.PARAM && x.type === 'position');
      if (!p) return L('// (choisissez un paramètre « position » de la carte)');
      const k = loopCounter++;
      return loopWith('', `ctx.at(${paramVar(p.name)})`, inp('DO'), ind, k).replace(/^(\s*) \{/, '$1{');
    }
    case 'var_set': {
      const v = findVar(f.VAR);
      if (!v || v.type === 'entity') return L('// (choisissez une variable nombre, texte ou oui / non)');
      const val = inp('VALUE');
      const value = v.type === 'number' ? (val ? `(double) (${expr(val, '0.0')})` : '0.0') : v.type === 'boolean' ? (val ? expr(val) : 'false') : asText(val);
      return L(varSet(v, f.OF, value));
    }
    case 'var_add': {
      const v = findVar(f.VAR);
      if (!v || v.type !== 'number') return L('// (choisissez une variable nombre)');
      return L(varSet(v, f.OF, `${varGet(v, f.OF)} + ${num('VALUE', '1.0')}`));
    }
    case 'var_set_entity': {
      const v = findVar(f.VAR);
      if (!v || v.type !== 'entity') return L('// (choisissez une variable entité)');
      return L(varSet(v, f.OF, f.WHO === 'none' ? '""' : `ModVars.uuid(${who(f.WHO)})`));
    }
    case 'var_as': {
      const v = findVar(f.VAR);
      if (!v || v.type !== 'entity') return L('// (choisissez une variable entité)');
      const k = loopCounter++;
      return `${ind}for (net.minecraft.world.entity.Entity e${k} : ModVars.list(${varGet(v, f.OF)})) {
${loopWith('', `ctx.with(e${k}, ctx.entity)`, inp('DO'), ind + '    ', k).replace(/^(\s*) \{/, '$1{')}${ind}}
`;
    }
    case 'controls_if': {
      let out = '';
      let i = 0;
      while (b.inputs?.[`IF${i}`] || b.inputs?.[`DO${i}`]) {
        out += `${ind}${i === 0 ? 'if' : '} else if'} (${expr(inp(`IF${i}`))}) {\n${chain(inp(`DO${i}`), ind + '    ')}`;
        i++;
      }
      if (i === 0) out += `${ind}if (false) {\n`;
      if (b.inputs?.ELSE) out += `${ind}} else {\n${chain(inp('ELSE'), ind + '    ')}`;
      return out + `${ind}}\n`;
    }
    case 'controls_repeat_ext':
    case 'controls_repeat': {
      const v = `i${loopCounter++}`;
      const times = b.type === 'controls_repeat' ? int(f.TIMES) : `(int) ${num('TIMES')}`;
      return `${ind}for (int ${v} = 0; ${v} < ${times}; ${v}++) {\n${chain(inp('DO'), ind + '    ')}${ind}}\n`;
    }
    default: {
      const call = cardCall(b);
      if (call) return L(`${call};`);
      return L(`// bloc non supporté : ${b.type}`);
    }
  }
}

/** Java d'un bloc seul (appel « mc.xxx(…) » dans le code d'une carte) : instruction(s) ou expression */
export function blockJava(b: BlockJson): { java: string; isExpr: boolean } {
  const fn = getFunction(b.type);
  if (fn?.shape === 'output') return { java: expr(b, fn.output === 'Number' ? '0.0' : fn.output === 'String' ? '""' : 'false'), isExpr: true };
  return { java: single(b, '').replace(/\n$/, ''), isExpr: false };
}
/** Variable du gestionnaire par son nom (le code désigne les variables par leur nom, les blocs par leur id) */
export const variableByName = (name: string) => variables.find((v) => v.name === name) ?? variables.find((v) => v.name.toLowerCase() === String(name).toLowerCase());
export const variableById = (id: string) => variables.find((v) => v.id === id);

export function chain(b: BlockJson | undefined, ind = '        '): string {
  let out = '';
  let cur = b;
  while (cur) {
    out += single(cur, ind);
    cur = cur.next?.block;
  }
  return out;
}

/** Retourne le code de chaque bloc "événement" présent dans l'espace de travail.
 *  Chaque événement est enveloppé dans un bloc étiqueté « mcm » (utilisé par « arrêter ici »). */
export function compileWorkspace(ws: BlocklyJson | undefined, ind = '            '): HatCode[] {
  const tops = ws?.blocks?.blocks || [];
  varNames = Object.fromEntries(((ws as any)?.variables || []).map((v: any) => [v.id, v.name]));
  return tops
    .filter((b) => HAT_TYPES.has(b.type))
    .map((b) => {
      const body = chain(b.inputs?.DO?.block, ind + '    ');
      return { type: b.type, fields: b.fields || {}, code: body ? `${ind}mcm: {\n${body}${ind}}\n` : '' };
    });
}

/** Code des blocs « 📣 quand <événement personnalisé> » d'un espace de travail (réactions à une carte « événement ») */
export function compileCardHats(ws: BlocklyJson | undefined, reg: string, ind = '            '): string {
  const tops = ws?.blocks?.blocks || [];
  const card = cards.find((c) => c.reg === reg) ?? null;
  const saved = varNames;
  varNames = Object.fromEntries(((ws as any)?.variables || []).map((v: any) => [v.id, v.name]));
  hatCard = card;
  try {
    return tops.filter((b) => b.type === 'card_on_' + reg).map((b) => {
      const body = chain(b.inputs?.DO?.block, ind + '    ');
      return body ? `${ind}mcm: {
${body}${ind}}
` : '';
    }).join('');
  } finally {
    hatCard = null;
    varNames = saved;
  }
}

/** Regroupe le code des événements d'un même type (plusieurs blocs identiques sont cumulés). */
export function codeFor(hats: HatCode[], type: string): string | null {
  const list = hats.filter((h) => h.type === type);
  if (!list.length) return null;
  return list.map((h) => h.code).join('');
}
