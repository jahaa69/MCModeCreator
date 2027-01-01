// Conversion code (JavaScript / Python) <-> blocs d'une carte, par la représentation intermédiaire
// commune ESTree (voir mapping.ts).
//
//   toBlocks : texte → ESTree (acorn / parsePython) → blocs. Toute instruction sans équivalent en
//              blocs devient un bloc « 📝 code non traduit » qui garde son texte À L'IDENTIQUE
//              (commentaires compris) : rien n'est supprimé ni modifié.
//   toCode   : blocs → ESTree → texte (imprimé en JavaScript ou en Python). Les blocs « code non
//              traduit » sont réimprimés tels quels.
//
// Les deux sens utilisent les mêmes tables (mapping.ts), donc code → blocs → code redonne le même
// programme (la mise en forme peut changer : espaces, parenthèses).
import { parse } from 'acorn';
import type { BlockJson, BlocklyJson, CardParam, ModVariable } from '../../types';
import { getFunction, type ApiFunction } from '../../catalog';
import { DEV_VARIABLES } from '../../catalog/devapi';
import { parsePython } from '../../generator/pyToJava';
import { devParamName } from '../../generator/devcode';
import {
  ARITH_OPS, BLOCK_BY_CODE, COMPARE_OPS, DEV_EQUIV, ROUND_OPS, SINGLE_OPS, WHO_NAMES,
  equivForBlock, mcHasBody, mcParams, NOT_IN_CODE,
} from './mapping';

export type CodeLang = 'javascript' | 'python';
export interface BridgeContext {
  variables?: ModVariable[];
  params?: CardParam[];
}

/** Bloc « code non traduit » : texte d'origine + langage */
export const RAW_TYPE = 'code_raw';
export interface RawData { lang: CodeLang; text: string }
export const rawData = (b: BlockJson): RawData => {
  try { const d = JSON.parse(String((b as any).data || '{}')); return { lang: d.lang === 'python' ? 'python' : 'javascript', text: String(d.text ?? '') }; } catch { return { lang: 'javascript', text: String((b as any).data || '') }; }
};
const rawBlock = (lang: CodeLang, text: string): BlockJson => ({ type: RAW_TYPE, data: JSON.stringify({ lang, text }), fields: { PREVIEW: preview(text) } } as any);
const preview = (t: string) => { const l = t.split('\n').map((x) => x.trim()).filter(Boolean); const s = l[0] || ''; return (s.length > 46 ? s.slice(0, 45) + '…' : s) + (l.length > 1 ? ` (+${l.length - 1} ligne${l.length > 2 ? 's' : ''})` : ''); };

// =============================================================================================
//  CODE → BLOCS
// =============================================================================================
export interface ToBlocksResult {
  /** première instruction du corps de la carte (chaîne next) */
  first?: BlockJson;
  /** variables locales Blockly créées (variables_set / variables_get) */
  locals: { id: string; name: string }[];
  /** nombre de blocs « code non traduit » */
  raw: number;
  /** erreur de syntaxe (rien n'est converti) */
  error?: { line: number; message: string };
}

export function codeToBlocks(code: string, lang: CodeLang, ctx: BridgeContext = {}): ToBlocksResult {
  const src = String(code || '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');
  let ast: any;
  let comments: { start: number; end: number; line: number; endLine: number }[] = [];
  const paramNames = (ctx.params || []).map((p) => devParamName(p.name));
  try {
    if (lang === 'python') {
      ast = parsePython(src, [...paramNames, ...DEV_VARIABLES.map((v) => v.name)]);
      // commentaires Python : lignes « # … » (l'analyseur les ignore)
      lines.forEach((l, i) => { if (/^\s*#/.test(l)) comments.push({ start: -1, end: -1, line: i + 1, endLine: i + 1 }); });
    } else {
      const cs: any[] = [];
      ast = parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true, allowReturnOutsideFunction: true, onComment: cs });
      comments = cs.map((c) => ({ start: c.start, end: c.end, line: c.loc.start.line, endLine: c.loc.end.line }));
    }
  } catch (e: any) {
    return { locals: [], raw: 0, error: { line: e.line ?? e.loc?.line ?? 1, message: String(e.message || e) } };
  }

  const locals = new Map<string, string>();
  const localId = (name: string) => { if (!locals.has(name)) locals.set(name, 'mcmv_' + name.replace(/[^A-Za-z0-9_]/g, '_')); return locals.get(name)!; };
  let raw = 0;
  const vars = ctx.variables || [];
  const varByName = (n: unknown) => vars.find((v) => v.name === n);
  const shadow = new Set<string>(); // noms déclarés par le code (ne sont plus entity / player…)

  // ---- texte d'origine d'une instruction
  const startLine = (s: any) => s.loc?.start?.line ?? 1;
  const endLine = (s: any) => s.loc?.end?.line ?? s.endLine ?? startLine(s);
  /** JS : fin d'une instruction, commentaire de fin de ligne compris (« x = 1; // … ») */
  function endOf(s: any): number {
    const c = comments.find((k) => k.start >= s.end && !src.slice(s.end, k.start).includes('\n'));
    return c ? c.end : s.end;
  }
  function sourceOf(s: any): string {
    if (lang === 'javascript' && typeof s.start === 'number') {
      // début de ligne → garde l'indentation relative des lignes suivantes
      const lineStart = src.lastIndexOf('\n', s.start - 1) + 1;
      return dedent(src.slice(lineStart, endOf(s)));
    }
    return dedent(lines.slice(startLine(s) - 1, endLine(s)).join('\n'));
  }
  /** Une instruction contient-elle un commentaire ? (alors on la garde telle quelle, commentaire compris) */
  function hasInnerComment(s: any): boolean {
    if (lang === 'javascript') return comments.some((c) => c.start > s.start && c.end <= endOf(s));
    const a = startLine(s), b = endLine(s);
    for (let i = a; i <= b; i++) if (hasTrailingHash(lines[i - 1] || '')) return true;
    return comments.some((c) => c.line > a && c.line <= b);
  }
  const makeRaw = (text: string): BlockJson => { raw++; return rawBlock(lang, text); };

  // ---- valeurs fixes (champs des blocs)
  const lit = (a: any): any => (a?.type === 'Literal' ? a.value : a?.type === 'UnaryExpression' && a.operator === '-' && a.argument?.type === 'Literal' && typeof a.argument.value === 'number' ? -a.argument.value : undefined);
  const whoOf = (a: any): string | undefined => (a?.type === 'Identifier' && WHO_NAMES.includes(a.name) && !shadow.has(a.name) ? a.name : undefined);
  function fieldOf(fn: ApiFunction, p: any, a: any): { ok: boolean; v?: any } {
    if (p.type === 'who' || p.type === 'scope') {
      const v = whoOf(a) ?? (a?.type === 'Identifier' && a.name === 'world' && p.type === 'scope' ? 'world' : lit(a));
      const allowed = (p.options || (p.type === 'who' ? WHO_NAMES.map((w: string) => [w, w]) : [['', 'entity'], ['', 'player'], ['', 'world']])).map((o: any) => o[1]);
      return typeof v === 'string' && allowed.includes(v) ? { ok: true, v } : { ok: false };
    }
    const v = lit(a);
    if (p.type === 'enum') return typeof v === 'string' && (p.options || []).some((o: any) => o[1] === v) ? { ok: true, v } : { ok: false };
    if (p.type === 'number') return typeof v === 'number' ? { ok: true, v } : { ok: false };
    if (p.type === 'boolean') return typeof v === 'boolean' ? { ok: true, v } : { ok: false };
    if (typeof v !== 'string') return { ok: false };
    if (p.type === 'mc' && String(p.mcKind || '').startsWith('var_')) { const x = varByName(v); return x ? { ok: true, v: x.id } : { ok: false }; }
    void fn;
    return { ok: true, v };
  }

  // ---- expressions → blocs (null : pas d'équivalent → l'instruction entière reste en code)
  const num = (v: number): BlockJson => ({ type: 'math_number', fields: { NUM: v } });
  const val = (b: BlockJson | null) => (b ? { block: b } : undefined);
  function exprB(n: any): BlockJson | null {
    if (!n) return null;
    switch (n.type) {
      case 'Literal':
        if (typeof n.value === 'number') return num(n.value);
        if (typeof n.value === 'string') return { type: 'text', fields: { TEXT: n.value } };
        if (typeof n.value === 'boolean') return { type: 'logic_boolean', fields: { BOOL: n.value ? 'TRUE' : 'FALSE' } };
        return null;
      case 'Identifier': {
        if (shadow.has(n.name) || locals.has(n.name)) return locals.has(n.name) ? { type: 'variables_get', fields: { VAR: { id: localId(n.name) } } } : null;
        if (n.name === 'eventValue') return { type: 'val_value' };
        if (n.name === 'message') return { type: 'val_event_text' };
        const prm = (ctx.params || []).find((p) => devParamName(p.name) === n.name && ['number', 'boolean', 'text'].includes(p.type));
        if (prm) return { type: 'card_param', fields: { PARAM: prm.name } };
        return null;
      }
      case 'UnaryExpression': {
        if (n.operator === '-' && n.argument.type === 'Literal' && typeof n.argument.value === 'number') return num(-n.argument.value);
        const a = exprB(n.argument);
        if (!a) return null;
        if (n.operator === '!') return { type: 'logic_negate', inputs: { BOOL: { block: a } } };
        if (n.operator === '-') return { type: 'math_single', fields: { OP: 'NEG' }, inputs: { NUM: { block: a } } };
        return null;
      }
      case 'LogicalExpression': {
        if (n.operator !== '&&' && n.operator !== '||') return null;
        const a = exprB(n.left), b = exprB(n.right);
        return a && b ? { type: 'logic_operation', fields: { OP: n.operator === '&&' ? 'AND' : 'OR' }, inputs: { A: { block: a }, B: { block: b } } } : null;
      }
      case 'BinaryExpression': {
        const op = n.operator === '===' ? '==' : n.operator === '!==' ? '!=' : n.operator;
        const cmp = Object.entries(COMPARE_OPS).find(([, o]) => o === op)?.[0];
        const a = exprB(n.left), b = exprB(n.right);
        if (!a || !b) return null;
        if (cmp) return { type: 'logic_compare', fields: { OP: cmp }, inputs: { A: { block: a }, B: { block: b } } };
        if (op === '%') return { type: 'math_modulo', inputs: { DIVIDEND: { block: a }, DIVISOR: { block: b } } };
        if (op === '+' && (isTextBlock(a) || isTextBlock(b))) {
          const items = [...joinItems(a), ...joinItems(b)];
          return { type: 'text_join', extraState: { itemCount: items.length }, inputs: Object.fromEntries(items.map((it, i) => ['ADD' + i, { block: it }])) } as any;
        }
        const ar = Object.entries(ARITH_OPS).find(([, o]) => o === op)?.[0];
        return ar ? { type: 'math_arithmetic', fields: { OP: ar }, inputs: { A: { block: a }, B: { block: b } } } : null;
      }
      case 'TemplateLiteral': {
        const items: BlockJson[] = [];
        for (let i = 0; i < n.quasis.length; i++) {
          if (n.quasis[i].value.cooked) items.push({ type: 'text', fields: { TEXT: n.quasis[i].value.cooked } });
          if (n.expressions[i]) { const e = exprB(n.expressions[i]); if (!e) return null; items.push(e); }
        }
        return { type: 'text_join', extraState: { itemCount: items.length }, inputs: Object.fromEntries(items.map((it, i) => ['ADD' + i, { block: it }])) } as any;
      }
      case 'CallExpression': return callB(n, true);
      default: return null;
    }
  }
  const isTextBlock = (b: BlockJson) => b.type === 'text' || b.type === 'text_join' || getFunction(b.type)?.output === 'String';
  const joinItems = (b: BlockJson): BlockJson[] => (b.type === 'text_join' ? Object.keys(b.inputs || {}).sort((x, y) => +x.slice(3) - +y.slice(3)).map((k) => b.inputs![k].block!).filter(Boolean) : [b]);

  /** Appel de fonction → bloc (valeur si asValue, sinon instruction) */
  function callB(n: any, asValue: boolean): BlockJson | null {
    const c = n.callee;
    const args = n.arguments;
    // Math.*
    if (c.type === 'MemberExpression' && c.object?.name === 'Math' && !c.computed) {
      const m = c.property.name;
      const single = Object.entries(SINGLE_OPS).find(([, f]) => f === m)?.[0];
      const round = Object.entries(ROUND_OPS).find(([, f]) => f === m)?.[0];
      if (m === 'random' && !args.length) return { type: 'math_random_float' };
      if ((single || round) && args.length === 1) { const a = exprB(args[0]); return a ? { type: single ? 'math_single' : 'math_round', fields: { OP: single || round }, inputs: { NUM: { block: a } } } : null; }
      if (m === 'max' && args.length === 2 && args[1]?.type === 'CallExpression' && args[1].callee?.property?.name === 'min' && args[1].arguments.length === 2) {
        const low = exprB(args[0]), high = exprB(args[1].arguments[0]), v = exprB(args[1].arguments[1]);
        return low && high && v ? { type: 'math_constrain', inputs: { VALUE: { block: v }, LOW: { block: low }, HIGH: { block: high } } } : null;
      }
      return null;
    }
    // console.log("texte") → écrire dans la console (texte fixe seulement)
    if (!asValue && c.type === 'MemberExpression' && c.object?.name === 'console' && c.property?.name === 'log' && args.length === 1 && typeof lit(args[0]) === 'string')
      return { type: 'act_log', fields: { TEXT: lit(args[0]) } };
    // mc.xxx(…) : n'importe quel bloc
    if (c.type === 'MemberExpression' && c.object?.name === 'mc' && !c.computed && !shadow.has('mc')) {
      const fn = BLOCK_BY_CODE.get(c.property.name);
      if (!fn || (fn.shape === 'output') !== asValue) return null;
      const ps = mcParams(fn);
      const body = mcHasBody(fn);
      if (args.length !== ps.length + (body ? 1 : 0)) return null;
      const b: BlockJson = { type: fn.id, fields: {}, inputs: {} };
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        if (p.input) { const e = exprB(args[i]); if (!e) return null; b.inputs![p.field] = { block: e }; continue; }
        const f = fieldOf(fn, p, args[i]);
        if (!f.ok) return null;
        b.fields![p.field] = f.v;
      }
      if (body) {
        const a = args[ps.length];
        if (a.type !== 'ArrowFunctionExpression' && a.type !== 'FunctionExpression' || a.params.length) return null;
        const inner = a.body.type === 'BlockStatement' ? listB(a.body.body, a.body) : stmtB({ type: 'ExpressionStatement', expression: a.body, loc: a.body.loc, start: a.body.start, end: a.body.end });
        if (inner) b.inputs!.DO = { block: inner };
      }
      return cleanup(b);
    }
    if (c.type !== 'Identifier' || shadow.has(c.name)) return null;
    const name = c.name;
    // attendre : later(ticks, () => { … })
    if (name === 'later' && !asValue && args.length === 2 && typeof lit(args[0]) === 'number' && (args[1].type === 'ArrowFunctionExpression' || args[1].type === 'FunctionExpression') && !args[1].params.length) {
      const a = args[1];
      const inner = a.body.type === 'BlockStatement' ? listB(a.body.body, a.body) : stmtB({ type: 'ExpressionStatement', expression: a.body, loc: a.body.loc, start: a.body.start, end: a.body.end });
      return { type: 'ctl_wait', fields: { TICKS: lit(args[0]) }, inputs: inner ? { DO: { block: inner } } : {} };
    }
    if (name === 'random' && asValue && args.length === 2) { const a = exprB(args[0]), b = exprB(args[1]); return a && b ? { type: 'math_random_int', inputs: { FROM: { block: a }, TO: { block: b } } } : null; }
    // variables du gestionnaire (par leur nom)
    const V = varByName(lit(args[0]));
    if (V) {
      const getT: Record<string, string> = { getNumber: 'var_get_number', getText: 'var_get_text', getFlag: 'var_get_bool' };
      const want: Record<string, string> = { getNumber: 'number', getText: 'text', getFlag: 'boolean', setNumber: 'number', setText: 'text', setFlag: 'boolean', getNumberOf: 'number', setNumberOf: 'number' };
      if (want[name] && V.type !== want[name]) return null;
      if (asValue && getT[name] && args.length === 1) return { type: getT[name], fields: { VAR: V.id, OF: 'auto' } };
      if (asValue && name === 'getNumberOf' && args.length === 2 && whoOf(args[1])) return { type: 'var_get_number', fields: { VAR: V.id, OF: whoOf(args[1]) } };
      if (!asValue && ['setNumber', 'setText', 'setFlag'].includes(name) && args.length === 2) { const e = exprB(args[1]); return e ? { type: 'var_set', fields: { VAR: V.id, OF: 'auto' }, inputs: { VALUE: { block: e } } } : null; }
      if (!asValue && name === 'setNumberOf' && args.length === 3 && whoOf(args[1])) { const e = exprB(args[2]); return e ? { type: 'var_set', fields: { VAR: V.id, OF: whoOf(args[1]) }, inputs: { VALUE: { block: e } } } : null; }
    }
    // fonctions DEVELOPER qui font exactement la même chose qu'un bloc
    for (const eq of DEV_EQUIV.filter((e) => e.dev === name)) {
      const fn = getFunction(eq.block);
      if (!fn || (fn.shape === 'output') !== asValue || args.length !== eq.args.length) continue;
      const b: BlockJson = { type: eq.block, fields: { ...(eq.fixed || {}) }, inputs: {} };
      let ok = true;
      eq.args.forEach((m, i) => {
        if (!ok) return;
        const p = fn.params.find((x) => x.field === m.field)!;
        if (m.kind === 'input') { const e = exprB(args[i]); if (e) b.inputs![m.field] = { block: e }; else ok = false; return; }
        const f = fieldOf(fn, p, args[i]);
        if (f.ok) b.fields![m.field] = f.v; else ok = false;
      });
      if (ok) return cleanup(b);
    }
    return null;
  }
  const cleanup = (b: BlockJson): BlockJson => { if (b.inputs && !Object.keys(b.inputs).length) delete b.inputs; if (b.fields && !Object.keys(b.fields).length) delete b.fields; return b; };

  // ---- instructions → blocs
  function stmtB(s: any): BlockJson | null {
    if (hasInnerComment(s)) return makeRaw(sourceOf(s));
    const b = convertStmt(s);
    return b ?? makeRaw(sourceOf(s));
  }
  function convertStmt(s: any): BlockJson | null {
    switch (s.type) {
      case 'ExpressionStatement': {
        const e = s.expression;
        if (e.type === 'CallExpression') return callB(e, false);
        if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && locals.has(e.left.name)) {
          const v = exprB(e.right);
          if (!v || !isNumeric(v)) return null;
          if (e.operator === '=') return { type: 'variables_set', fields: { VAR: { id: localId(e.left.name) } }, inputs: { VALUE: { block: v } } };
          if (e.operator === '+=') return { type: 'math_change', fields: { VAR: { id: localId(e.left.name) } }, inputs: { DELTA: { block: v } } };
          if (e.operator === '-=') return { type: 'math_change', fields: { VAR: { id: localId(e.left.name) } }, inputs: { DELTA: { block: { type: 'math_single', fields: { OP: 'NEG' }, inputs: { NUM: { block: v } } } } } };
          return null;
        }
        return null;
      }
      case 'VariableDeclaration': {
        if (s.declarations.length !== 1) { s.declarations.forEach((d: any) => d.id?.name && shadow.add(d.id.name)); return null; }
        const d = s.declarations[0];
        const name = d.id?.name;
        const v = d.init ? exprB(d.init) : null;
        if (!name || !v || !isNumeric(v) || WHO_NAMES.includes(name)) { if (name) shadow.add(name); return null; }
        return { type: 'variables_set', fields: { VAR: { id: localId(name) } }, inputs: { VALUE: { block: v } } };
      }
      case 'IfStatement': {
        const conds: any[] = [];
        const bodies: any[] = [];
        let cur = s;
        while (cur && cur.type === 'IfStatement') { conds.push(cur.test); bodies.push(cur.consequent); cur = cur.alternate; }
        const b: BlockJson = { type: 'controls_if', inputs: {} };
        for (let i = 0; i < conds.length; i++) {
          const c = exprB(conds[i]);
          if (!c) return null;
          b.inputs!['IF' + i] = { block: c };
          const d = bodyB(bodies[i]);
          if (d) b.inputs!['DO' + i] = { block: d };
        }
        if (cur) { const e = bodyB(cur); if (e) b.inputs!.ELSE = { block: e }; }
        if (conds.length > 1 || cur) (b as any).extraState = { ...(conds.length > 1 ? { elseIfCount: conds.length - 1 } : {}), ...(cur ? { hasElse: true } : {}) };
        return b;
      }
      case 'WhileStatement': {
        const c = exprB(s.test);
        if (!c) return null;
        const d = bodyB(s.body);
        return { type: 'ctl_repeat_while', inputs: { COND: { block: c }, ...(d ? { DO: { block: d } } : {}) } };
      }
      case 'ForStatement': {
        // for (let i = 0; i < N; i++) { … }  /  for i in range(N):  → « répéter N fois » (si i n'est pas utilisé)
        const d = s.init?.type === 'VariableDeclaration' && s.init.declarations.length === 1 ? s.init.declarations[0] : null;
        const name = d?.id?.name;
        const okInit = d && lit(d.init) === 0;
        const okTest = s.test?.type === 'BinaryExpression' && s.test.operator === '<' && s.test.left?.name === name;
        const okUpd = (s.update?.type === 'UpdateExpression' && s.update.operator === '++' && s.update.argument?.name === name)
          || (s.update?.type === 'AssignmentExpression' && s.update.operator === '+=' && s.update.left?.name === name && lit(s.update.right) === 1);
        if (!name || !okInit || !okTest || !okUpd || usesName(s.body, name)) return null;
        const times = exprB(s.test.right);
        if (!times) return null;
        const body = bodyB(s.body);
        return { type: 'controls_repeat_ext', inputs: { TIMES: { block: times }, ...(body ? { DO: { block: body } } : {}) } };
      }
      case 'ReturnStatement': {
        if (!s.argument) return { type: 'card_return' };
        const v = exprB(s.argument);
        return v ? { type: 'card_return', inputs: { VALUE: { block: v } } } : null;
      }
      case 'EmptyStatement': return null;
      case 'FunctionDeclaration': if (s.id?.name) shadow.add(s.id.name); return null;
      default: return null;
    }
  }
  const isNumeric = (b: BlockJson) => b.type.startsWith('math_') || b.type === 'variables_get' || getFunction(b.type)?.output === 'Number'
    || (b.type === 'card_param' && (ctx.params || []).some((p) => p.name === b.fields?.PARAM && p.type === 'number'));
  const bodyB = (s: any) => (s.type === 'BlockStatement' ? listB(s.body, s) : stmtB(s));

  /** Liste d'instructions (+ commentaires qui tombent entre elles) → chaîne de blocs */
  function listB(list: any[], parent: any): BlockJson | undefined {
    const items: { pos: number; make: () => BlockJson | null }[] = [];
    for (const s of list) items.push({ pos: lang === 'javascript' ? s.start : startLine(s), make: () => stmtB(s) });
    // commentaires seuls sur leurs lignes, directement dans ce bloc (pas dans une instruction)
    for (const c of comments) {
      const inParent = lang === 'javascript' ? (parent.start == null || (c.start >= parent.start && c.end <= parent.end)) : (parent.loc == null || (c.line >= startLine(parent) && (parent === ast || c.line <= endLine(parent) || true)));
      if (!inParent) continue;
      const inside = list.some((s) => (lang === 'javascript' ? c.start >= s.start && c.end <= endOf(s) : c.line >= startLine(s) && c.line <= endLine(s)));
      if (inside) continue;
      if (lang === 'python' && !belongsPy(c.line, list, parent)) continue;
      items.push({ pos: lang === 'javascript' ? c.start : c.line, make: () => makeRaw(lang === 'javascript' ? dedent(src.slice(src.lastIndexOf('\n', c.start - 1) + 1, c.end)) : lines[c.line - 1].trim()) });
    }
    items.sort((a, b) => a.pos - b.pos);
    let first: BlockJson | undefined;
    let last: BlockJson | undefined;
    for (const it of items) {
      const b = it.make();
      if (!b) continue;
      if (!first) first = b; else { let t = last!; while (t.next?.block) t = t.next.block; t.next = { block: b }; }
      last = b;
    }
    return first;
  }
  /** Python : un commentaire appartient à la liste dont l'indentation lui correspond */
  function belongsPy(line: number, list: any[], parent: any): boolean {
    if (parent === ast) {
      const ind = (lines[line - 1].match(/^\s*/)?.[0].length) ?? 0;
      return ind === 0 || !list.length;
    }
    if (!list.length) return false;
    const a = startLine(list[0]), b = endLine(list[list.length - 1]);
    const ind = (lines[line - 1].match(/^\s*/)?.[0].length) ?? 0;
    const want = (lines[a - 1].match(/^\s*/)?.[0].length) ?? 0;
    return ind === want && line > startLine(parent) && line <= b + 1 && line >= a - 1;
  }
  function usesName(node: any, name: string): boolean {
    let found = false;
    const walk = (n: any) => { if (!n || found || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(walk); if (n.type === 'Identifier' && n.name === name) { found = true; return; } for (const k in n) if (k !== 'loc') walk(n[k]); };
    walk(node);
    return found;
  }

  // déclarations de variables : on repère d'abord les noms déclarés au niveau de la carte
  const first = listB(ast.body, ast);
  return { first, locals: [...locals].map(([name, id]) => ({ name, id })), raw };
}

const hasTrailingHash = (l: string) => {
  let q: string | null = null;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (q) { if (ch === '\\') i++; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === '#') return l.slice(0, i).trim() !== '';
  }
  return false;
};
export function dedent(t: string): string {
  const ls = t.split('\n');
  const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^\s*/)![0].length));
  return ls.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join('\n').replace(/\s+$/, '');
}

// =============================================================================================
//  BLOCS → CODE
// =============================================================================================
export interface ToCodeResult {
  code: string;
  /** blocs sans équivalent en code (ils apparaissent en commentaire « ⚠ ») */
  unsupported: string[];
  /** blocs « code non traduit » d'un autre langage (réimprimés en commentaire) */
  foreignRaw: number;
}

/** Nœuds de l'IR (ESTree) + nœuds propres : McmRaw (code gardé tel quel), McmRepeat (répéter N fois) */
type N = any;
const id = (name: string): N => ({ type: 'Identifier', name });
const L = (value: any): N => ({ type: 'Literal', value });
const call = (callee: N, args: N[]): N => ({ type: 'CallExpression', callee, arguments: args });
const member = (o: string, p: string): N => ({ type: 'MemberExpression', object: id(o), property: id(p), computed: false });
const arrow = (body: N[]): N => ({ type: 'ArrowFunctionExpression', params: [], body: { type: 'BlockStatement', body } });

export function blocksToCode(first: BlockJson | undefined, lang: CodeLang, ctx: BridgeContext & { locals?: Record<string, string> } = {}): ToCodeResult {
  const unsupported: string[] = [];
  let foreignRaw = 0;
  const vars = ctx.variables || [];
  const varName = (vid: unknown) => vars.find((v) => v.id === vid)?.name ?? String(vid ?? '');
  const localName = (f: any) => { const vid = typeof f === 'object' ? f?.id : f; return ctx.locals?.[vid] ?? String(vid || 'x').replace(/^mcmv_/, ''); };
  const inp = (b: BlockJson, k: string) => b.inputs?.[k]?.block ?? b.inputs?.[k]?.shadow;

  function whoN(v: unknown): N { return typeof v === 'string' && WHO_NAMES.includes(v) ? id(v) : L(v ?? 'entity'); }
  function fieldN(fn: ApiFunction, field: string, v: unknown): N {
    const p = fn.params.find((x) => x.field === field);
    if (p?.type === 'who') return whoN(v);
    if (p?.type === 'mc' && String(p.mcKind || '').startsWith('var_')) return L(varName(v));
    if (p?.type === 'number') return L(Number(v ?? p.default ?? 0));
    if (p?.type === 'boolean') return L(v === true || v === 'TRUE');
    return L(v ?? p?.default ?? '');
  }
  const bad = (b: BlockJson, why?: string): N => { const fn = getFunction(b.type); unsupported.push(fn?.label?.replace(/%\d+/g, '…') || b.type); return { type: 'McmRaw', text: `⚠ bloc « ${(fn?.label || b.type).replace(/%\d+/g, '…').trim()} » sans équivalent en code${why ? ' : ' + why : ''}`, comment: true }; };

  function exprN(b: BlockJson | undefined): N {
    if (!b) return L(0);
    const f = b.fields || {};
    switch (b.type) {
      case 'math_number': return L(Number(f.NUM ?? 0));
      case 'text': return L(String(f.TEXT ?? ''));
      case 'logic_boolean': return L(f.BOOL === 'TRUE');
      case 'logic_negate': return { type: 'UnaryExpression', operator: '!', argument: exprN(inp(b, 'BOOL')) };
      case 'logic_operation': return { type: 'LogicalExpression', operator: f.OP === 'OR' ? '||' : '&&', left: exprN(inp(b, 'A')), right: exprN(inp(b, 'B')) };
      case 'logic_compare': return { type: 'BinaryExpression', operator: COMPARE_OPS[f.OP] || '==', left: exprN(inp(b, 'A')), right: exprN(inp(b, 'B')) };
      case 'math_arithmetic': return { type: 'BinaryExpression', operator: ARITH_OPS[f.OP] || '+', left: exprN(inp(b, 'A')), right: exprN(inp(b, 'B')) };
      case 'math_modulo': return { type: 'BinaryExpression', operator: '%', left: exprN(inp(b, 'DIVIDEND')), right: exprN(inp(b, 'DIVISOR')) };
      case 'math_single': {
        const a = exprN(inp(b, 'NUM'));
        if (f.OP === 'NEG') return { type: 'UnaryExpression', operator: '-', argument: a };
        if (f.OP === 'POW10') return { type: 'BinaryExpression', operator: '**', left: L(10), right: a };
        if (f.OP === 'LOG10') return { type: 'BinaryExpression', operator: '/', left: call(member('Math', 'log'), [a]), right: call(member('Math', 'log'), [L(10)]) };
        return call(member('Math', SINGLE_OPS[f.OP] || 'abs'), [a]);
      }
      case 'math_round': return call(member('Math', ROUND_OPS[f.OP] || 'round'), [exprN(inp(b, 'NUM'))]);
      case 'math_constrain': return call(member('Math', 'max'), [exprN(inp(b, 'LOW')), call(member('Math', 'min'), [exprN(inp(b, 'HIGH')), exprN(inp(b, 'VALUE'))])]);
      case 'math_random_int': return call(id('random'), [exprN(inp(b, 'FROM')), exprN(inp(b, 'TO'))]);
      case 'math_random_float': return call(member('Math', 'random'), []);
      case 'text_join': {
        const n = Number((b as any).extraState?.itemCount ?? Object.keys(b.inputs || {}).length);
        const items: N[] = [];
        for (let i = 0; i < n; i++) if (inp(b, 'ADD' + i)) items.push(exprN(inp(b, 'ADD' + i)));
        if (!items.length) return L('');
        // commence par un texte pour que « + » colle (et n'additionne pas)
        let e: N = items[0].type === 'Literal' && typeof items[0].value === 'string' ? items[0] : { type: 'BinaryExpression', operator: '+', left: L(''), right: items[0] };
        for (const it of items.slice(1)) e = { type: 'BinaryExpression', operator: '+', left: e, right: it };
        return e;
      }
      case 'variables_get': return id(localName(f.VAR));
      case 'card_param': return id(devParamName(String(f.PARAM ?? '')));
      case 'val_value': return id('eventValue');
      case 'val_event_text': return id('message');
      case 'var_get_number': case 'var_get_text': case 'var_get_bool': {
        const fnName = b.type === 'var_get_number' ? 'getNumber' : b.type === 'var_get_text' ? 'getText' : 'getFlag';
        if (!f.OF || f.OF === 'auto') return call(id(fnName), [L(varName(f.VAR))]);
        if (b.type === 'var_get_number') return call(id('getNumberOf'), [L(varName(f.VAR)), whoN(f.OF)]);
        return catalogCall(b);
      }
      default: return catalogCall(b);
    }
  }

  /** Bloc du catalogue → fonction DEVELOPER équivalente, sinon mc.xxx(…) */
  function catalogCall(b: BlockJson): N {
    const fn = getFunction(b.type);
    if (!fn || NOT_IN_CODE.has(fn.id) || fn.kind === 'event') return bad(b);
    const f = b.fields || {};
    const eq = equivForBlock(b.type, f);
    if (eq) {
      const args = eq.args.map((m) => (m.kind === 'input' ? exprN(inp(b, m.field)) : m.kind === 'who' ? whoN(f[m.field]) : fieldN(fn, m.field, f[m.field])));
      // sendMessage : texte fixe → act_message, calcul → act_message_text (même fonction dans le code)
      return call(id(eq.dev), args);
    }
    const args: N[] = mcParams(fn).map((p) => (p.input ? exprN(inp(b, p.field)) : fieldN(fn, p.field, f[p.field] ?? p.default)));
    if (mcHasBody(fn)) args.push(arrow(chainN(inp(b, 'DO'))));
    return { type: 'CallExpression', callee: { type: 'MemberExpression', object: id('mc'), property: id(fn.code), computed: false }, arguments: args };
  }

  function stmtN(b: BlockJson): N[] {
    const f = b.fields || {};
    switch (b.type) {
      case RAW_TYPE: {
        const r = rawData(b);
        if (r.lang !== lang) { foreignRaw++; return [{ type: 'McmRaw', text: `[${r.lang === 'python' ? 'Python' : 'JavaScript'} non traduit] ` + r.text.replace(/\n/g, '\n'), comment: true }]; }
        return [{ type: 'McmRaw', text: r.text }];
      }
      case 'controls_if': {
        let i = 0;
        const tests: N[] = [];
        while (b.inputs?.['IF' + i] || b.inputs?.['DO' + i] || i <= Number((b as any).extraState?.elseIfCount ?? 0)) {
          tests.push({ test: exprN(inp(b, 'IF' + i) ?? { type: 'logic_boolean', fields: { BOOL: 'FALSE' } }), body: chainN(inp(b, 'DO' + i)) });
          i++;
          if (i > 50) break;
        }
        const hasElse = !!b.inputs?.ELSE || (b as any).extraState?.hasElse;
        let node: N = hasElse ? { type: 'BlockStatement', body: chainN(inp(b, 'ELSE')) } : null;
        for (let k = tests.length - 1; k >= 0; k--) node = { type: 'IfStatement', test: tests[k].test, consequent: { type: 'BlockStatement', body: tests[k].body }, alternate: node };
        return [node];
      }
      case 'controls_repeat_ext': case 'controls_repeat':
        return [{ type: 'McmRepeat', times: b.type === 'controls_repeat' ? L(Number(f.TIMES ?? 10)) : exprN(inp(b, 'TIMES')), body: chainN(inp(b, 'DO')) }];
      case 'ctl_repeat_while': return [{ type: 'WhileStatement', test: exprN(inp(b, 'COND')), body: { type: 'BlockStatement', body: chainN(inp(b, 'DO')) } }];
      case 'ctl_wait': return [{ type: 'ExpressionStatement', expression: call(id('later'), [L(Number(f.TICKS ?? 20)), arrow(chainN(inp(b, 'DO')))]) }];
      case 'card_return': return [{ type: 'ReturnStatement', argument: inp(b, 'VALUE') ? exprN(inp(b, 'VALUE')) : null }];
      case 'variables_set': return [{ type: 'McmSet', name: localName(f.VAR), value: exprN(inp(b, 'VALUE')) }];
      case 'math_change': {
        // « ajouter -x » s'écrit x -= …
        const d = inp(b, 'DELTA');
        const neg = d?.type === 'math_single' && d.fields?.OP === 'NEG' ? inp(d, 'NUM') : d?.type === 'math_number' && Number(d.fields?.NUM) < 0 ? { type: 'math_number', fields: { NUM: -Number(d.fields!.NUM) } } : null;
        return [{ type: 'ExpressionStatement', expression: { type: 'AssignmentExpression', operator: neg ? '-=' : '+=', left: id(localName(f.VAR)), right: exprN(neg ?? d) } }];
      }
      case 'var_set': {
        const V = vars.find((v) => v.id === f.VAR);
        const fnName = V?.type === 'number' ? 'setNumber' : V?.type === 'text' ? 'setText' : V?.type === 'boolean' ? 'setFlag' : null;
        if (fnName && (!f.OF || f.OF === 'auto')) return [{ type: 'ExpressionStatement', expression: call(id(fnName), [L(V!.name), exprN(inp(b, 'VALUE'))]) }];
        if (V?.type === 'number' && WHO_NAMES.includes(f.OF)) return [{ type: 'ExpressionStatement', expression: call(id('setNumberOf'), [L(V.name), id(f.OF), exprN(inp(b, 'VALUE'))]) }];
        break;
      }
    }
    const e = catalogCall(b);
    return [e.type === 'McmRaw' ? e : { type: 'ExpressionStatement', expression: e }];
  }
  function chainN(b: BlockJson | undefined): N[] {
    const out: N[] = [];
    for (let cur = b; cur; cur = cur.next?.block) out.push(...stmtN(cur));
    return out;
  }

  const prog = chainN(first);
  const code = lang === 'python' ? printPy(prog) : printJs(prog);
  return { code, unsupported, foreignRaw };
}

// ---------------------------------------------------------------- impression JavaScript
const PREC: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '===': 3, '!==': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, '**': 7 };
function precOf(n: N): number {
  if (n.type === 'BinaryExpression' || n.type === 'LogicalExpression') return PREC[n.operator] ?? 0;
  if (n.type === 'UnaryExpression') return 8;
  return 10;
}
function jsExpr(n: N, py = false): string {
  const sub = (c: N, p: number, right = false) => { const s = jsExpr(c, py); const cp = precOf(c); return cp < p || (right && cp === p && p !== 7) || (!right && p === 7 && cp === 7) ? `(${s})` : s; };
  switch (n.type) {
    case 'Literal':
      if (typeof n.value === 'string') return JSON.stringify(n.value);
      if (typeof n.value === 'boolean') return py ? (n.value ? 'True' : 'False') : String(n.value);
      if (n.value === null) return py ? 'None' : 'null';
      return Number.isFinite(n.value) ? String(n.value) : '0';
    case 'Identifier': return n.name;
    case 'MemberExpression': return `${py && n.object.name === 'Math' ? 'math' : jsExpr(n.object, py)}.${n.property.name}`;
    case 'CallExpression': {
      // Python : round / abs / min / max sont des fonctions de base
      if (py && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math' && ['round', 'abs', 'min', 'max'].includes(n.callee.property.name))
        return `${n.callee.property.name}(${n.arguments.map((a: N) => jsExpr(a, py)).join(', ')})`;
      return `${jsExpr(n.callee, py)}(${n.arguments.map((a: N) => jsExpr(a, py)).join(', ')})`;
    }
    case 'UnaryExpression': {
      const op = py && n.operator === '!' ? 'not ' : n.operator;
      return `${op}${sub(n.argument, 8)}`;
    }
    case 'BinaryExpression': case 'LogicalExpression': {
      const p = PREC[n.operator] ?? 0;
      let op = n.operator;
      if (py) op = op === '&&' ? 'and' : op === '||' ? 'or' : op === '===' ? '==' : op === '!==' ? '!=' : op;
      else op = op === '==' ? '===' : op === '!=' ? '!==' : op;
      return `${sub(n.left, p)} ${op} ${sub(n.right, p, true)}`;
    }
    case 'ArrowFunctionExpression': return '() => { … }';
    case 'McmRaw': return n.text;
    default: return '';
  }
}

function printJs(prog: N[]): string {
  const out: string[] = [];
  const declared: Set<string>[] = [new Set()];
  const isDeclared = (n: string) => declared.some((s) => s.has(n));
  const body = (list: N[], ind: string) => { declared.push(new Set()); list.forEach((s) => stmt(s, ind)); declared.pop(); };
  function callWithBody(e: N, ind: string, suffix = ';') {
    const last = e.arguments[e.arguments.length - 1];
    const head = `${jsExpr(e.callee)}(${[...e.arguments.slice(0, -1).map((a: N) => jsExpr(a)), '() => {'].join(', ')}`;
    out.push(ind + head);
    body(last.body.body, ind + '  ');
    out.push(`${ind}})${suffix}`);
  }
  function stmt(s: N, ind: string) {
    switch (s.type) {
      case 'McmRaw': out.push(...(s.comment ? s.text.split('\n').map((l: string) => `// ${l}`) : s.text.split('\n')).map((l: string) => ind + l)); return;
      case 'ExpressionStatement': {
        const e = s.expression;
        if (e.type === 'CallExpression' && e.arguments.at(-1)?.type === 'ArrowFunctionExpression') return callWithBody(e, ind);
        if (e.type === 'AssignmentExpression') { out.push(`${ind}${e.left.name} ${e.operator} ${jsExpr(e.right)};`); return; }
        out.push(`${ind}${jsExpr(e)};`); return;
      }
      case 'McmSet':
        if (isDeclared(s.name)) out.push(`${ind}${s.name} = ${jsExpr(s.value)};`);
        else { declared[declared.length - 1].add(s.name); out.push(`${ind}let ${s.name} = ${jsExpr(s.value)};`); }
        return;
      case 'IfStatement': {
        let cur: N = s;
        let first = true;
        while (cur) {
          if (cur.type === 'IfStatement') {
            out.push(`${first ? ind : ind + '} else '}if (${jsExpr(cur.test)}) {`.replace(`${ind}} else if`, `${ind}} else if`));
            body(cur.consequent.body, ind + '  ');
            cur = cur.alternate;
          } else { out.push(`${ind}} else {`); body(cur.body, ind + '  '); cur = null; }
          first = false;
        }
        out.push(`${ind}}`);
        return;
      }
      case 'McmRepeat': {
        const v = ['i', 'j', 'k', 'n', 'm'].find((x) => !isDeclared(x)) || 'i';
        out.push(`${ind}for (let ${v} = 0; ${v} < ${jsExpr(s.times)}; ${v}++) {`);
        declared.push(new Set([v])); s.body.forEach((x: N) => stmt(x, ind + '  ')); declared.pop();
        out.push(`${ind}}`);
        return;
      }
      case 'WhileStatement': out.push(`${ind}while (${jsExpr(s.test)}) {`); body(s.body.body, ind + '  '); out.push(`${ind}}`); return;
      case 'ReturnStatement': out.push(`${ind}return${s.argument ? ' ' + jsExpr(s.argument) : ''};`); return;
    }
  }
  prog.forEach((s) => stmt(s, ''));
  return out.join('\n') + (out.length ? '\n' : '');
}

// ---------------------------------------------------------------- impression Python
function printPy(prog: N[]): string {
  const out: string[] = [];
  const body = (list: N[], ind: string) => { if (!list.length) out.push(ind + 'pass'); list.forEach((s) => stmt(s, ind)); };
  const loopVars: string[] = [];
  function stmt(s: N, ind: string) {
    switch (s.type) {
      case 'McmRaw': out.push(...(s.comment ? s.text.split('\n').map((l: string) => `# ${l}`) : s.text.split('\n')).map((l: string) => ind + l)); return;
      case 'ExpressionStatement': {
        const e = s.expression;
        if (e.type === 'CallExpression' && e.arguments.at(-1)?.type === 'ArrowFunctionExpression') {
          const last = e.arguments[e.arguments.length - 1];
          // later(t, lambda: action) si une seule action ; sinon with mc.wait(t):
          const one = last.body.body.length === 1 && last.body.body[0].type === 'ExpressionStatement' ? last.body.body[0].expression : null;
          if (e.callee.type === 'Identifier' && e.callee.name === 'later' && one?.type === 'CallExpression' && one.arguments.at(-1)?.type !== 'ArrowFunctionExpression') {
            out.push(`${ind}later(${jsExpr(e.arguments[0], true)}, lambda: ${jsExpr(one, true)})`);
            return;
          }
          // mc.forEachPlayer(…) → with mc.forEachPlayer():
          const callee = e.callee.type === 'Identifier' && e.callee.name === 'later' ? 'mc.wait' : jsExpr(e.callee, true);
          out.push(`${ind}with ${callee}(${e.arguments.slice(0, -1).map((a: N) => jsExpr(a, true)).join(', ')}):`);
          body(last.body.body, ind + '    ');
          return;
        }
        if (e.type === 'AssignmentExpression') { out.push(`${ind}${e.left.name} ${e.operator} ${jsExpr(e.right, true)}`); return; }
        out.push(`${ind}${jsExpr(e, true)}`); return;
      }
      case 'McmSet': out.push(`${ind}${s.name} = ${jsExpr(s.value, true)}`); return;
      case 'IfStatement': {
        let cur: N = s;
        let first = true;
        while (cur) {
          if (cur.type === 'IfStatement') { out.push(`${ind}${first ? 'if' : 'elif'} ${jsExpr(cur.test, true)}:`); body(cur.consequent.body, ind + '    '); cur = cur.alternate; }
          else { out.push(`${ind}else:`); body(cur.body, ind + '    '); cur = null; }
          first = false;
        }
        return;
      }
      case 'McmRepeat': {
        const v = ['i', 'j', 'k', 'n', 'm'].find((x) => !loopVars.includes(x)) || 'i';
        out.push(`${ind}for ${v} in range(${jsExpr(s.times, true)}):`);
        loopVars.push(v); body(s.body, ind + '    '); loopVars.pop();
        return;
      }
      case 'WhileStatement': out.push(`${ind}while ${jsExpr(s.test, true)}:`); body(s.body.body, ind + '    '); return;
      case 'ReturnStatement': out.push(`${ind}return${s.argument ? ' ' + jsExpr(s.argument, true) : ''}`); return;
    }
  }
  prog.forEach((s) => stmt(s, ''));
  return out.join('\n') + (out.length ? '\n' : '');
}

// =============================================================================================
//  Espace de travail d'une carte
// =============================================================================================
/** Corps de la carte : première instruction sous « 🃏 ce que fait ma carte » */
export function cardBodyOf(ws: BlocklyJson | undefined): BlockJson | undefined {
  const top = ws?.blocks?.blocks?.find((b) => b.type === 'card_def');
  return top?.inputs?.DO?.block;
}
/** Noms des variables locales Blockly (id → nom) */
export function localNames(ws: BlocklyJson | undefined): Record<string, string> {
  return Object.fromEntries((((ws as any)?.variables) || []).map((v: any) => [v.id, v.name]));
}
/** Espace de travail d'une carte construit à partir du code */
export function workspaceFromCode(r: ToBlocksResult, base?: BlocklyJson): BlocklyJson {
  const others = (base?.blocks?.blocks || []).filter((b) => b.type !== 'card_def');
  const top: BlockJson = { type: 'card_def', x: 30, y: 30, ...(r.first ? { inputs: { DO: { block: r.first } } } : {}) };
  return { blocks: { languageVersion: 0, blocks: [top, ...others] }, variables: r.locals.map((v) => ({ name: v.name, id: v.id })) } as BlocklyJson;
}
