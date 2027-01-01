// Mode DEVELOPER : traduction d'un sous-ensemble de JavaScript en Java (corps de ModScript.run()).
// Pris en charge : let / const / var, if / else, for, for…of, while, break / continue, return,
// fonctions (déclarées dans la carte), fonctions fléchées dans later(), opérateurs, chaînes et
// gabarits `…${x}…`, Math.*, méthodes de texte courantes, console.log, appels de l'API (devapi.ts).
// Chaque instruction Java commence par /*@N*/ (N = ligne JavaScript) pour ramener les erreurs de
// compilation à la bonne ligne.
import { parse, type Node } from 'acorn';
import { DEV_FUNCTIONS, DEV_VARIABLES, type DevFunction, type DevType } from '../catalog/devapi';
import type { CardParam } from '../types';
import { paramTypeInfo } from '../lib/cards';
import { devParamName } from './devcode';
import { blockJava, variableByName } from './script';
import { BLOCK_BY_CODE, mcHasBody, mcParams, WHO_NAMES } from '../lib/codeblocks/mapping';
import type { BlockJson } from '../types';

export interface JsIssue { line: number; col: number; message: string }
export interface JsResult { java: string; methods: string; errors: JsIssue[] }

type T = 'double' | 'boolean' | 'String' | 'Entity' | 'Player' | 'BlockPos' | 'Level' | 'List<Entity>' | 'List<Player>' | 'void' | 'null' | 'Object';
const API = new Map(DEV_FUNCTIONS.map((f) => [f.name, f]));
const devT = (t: DevType): T => (t === 'int' ? 'double' : t === 'Runnable' ? 'Object' : (t as T));
const javaT = (t: T) => (t === 'null' || t === 'void' ? 'Object' : t.replace('List<', 'java.util.List<'));
const isNum = (t: T) => t === 'double';
const isEntity = (t: T) => t === 'Entity' || t === 'Player';

/** Préfixe interne : le résultat d'un appel « mc.xxx » est déjà une instruction Java complète */
const STMT = '\u0000stmt:';

class Fail extends Error { constructor(public node: any, msg: string) { super(msg); } }

interface Fn { name: string; params: string[]; types: (T | null)[]; ret: T | null; node: any }

export function translateJs(code: string, cardParams: CardParam[], cardReturn: 'void' | 'boolean' | 'double' | 'String'): JsResult {
  let ast: any;
  try {
    ast = parse(code, { ecmaVersion: 2022, sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  } catch (e: any) {
    const loc = e.loc || { line: 1, column: 0 };
    return { java: '', methods: '', errors: [{ line: loc.line, col: loc.column + 1, message: syntaxFr(String(e.message)) }] };
  }
  return translateAst(ast, cardParams, cardReturn, 'javascript');
}

/** Traduit un arbre de syntaxe au format ESTree (produit par acorn, ou par l'analyseur Python) */
export function translateAst(ast: any, cardParams: CardParam[], cardReturn: 'void' | 'boolean' | 'double' | 'String', lang: 'javascript' | 'python' = 'javascript'): JsResult {
  const errors: JsIssue[] = [];
  const fail = (node: any, msg: string): never => { throw new Fail(node, msg); };
  const report = (e: unknown) => {
    if (e instanceof Fail) errors.push({ line: e.node?.loc?.start.line ?? 1, col: (e.node?.loc?.start.column ?? 0) + 1, message: e.message });
    else throw e;
  };

  // Portées : nom → type
  const scopes: Map<string, T>[] = [];
  const push = () => scopes.push(new Map());
  const pop = () => scopes.pop();
  const lookup = (n: string): T | undefined => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(n)) return scopes[i].get(n); return undefined; };
  const declare = (node: any, n: string, t: T) => {
    if (scopes[scopes.length - 1].has(n)) fail(node, `« ${n} » est déjà déclaré ici`);
    if (API.has(n) || DEV_VARIABLES.some((v) => v.name === n) || JAVA_WORDS.has(n)) fail(node, `« ${n} » est un nom réservé : choisissez un autre nom`);
    scopes[scopes.length - 1].set(n, t);
  };

  // Fonctions déclarées dans la carte (deviennent des méthodes de la classe)
  const fns = new Map<string, Fn>();
  for (const s of ast.body) if (s.type === 'FunctionDeclaration') {
    if (s.async || s.generator) fail(s, 'Les fonctions async / générateurs ne sont pas pris en charge');
    fns.set(s.id.name, { name: s.id.name, params: s.params.map((p: any) => (p.type === 'Identifier' ? p.name : fail(p, 'Paramètre trop complexe : utilisez un simple nom'))), types: s.params.map(() => null), ret: null, node: s });
  }
  let currentFn: Fn | null = null;
  let retType: T | null = null;
  let lambda = 0;
  let mcBody = 0;
  let whileCount = 0;
  let mode: 'infer' | 'emit' = 'emit';

  const L = (node: any) => `/*@${node?.loc?.start.line ?? 0}*/ `;
  const num = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
  const asText = (e: string, t: T) => (isNum(t) ? `ModActions.fmt(${e})` : t === 'String' ? e : t === 'boolean' ? `(${e} ? "true" : "false")` : isEntity(t) ? `ModVars.nameOf(${e})` : `String.valueOf(${e})`);

  // Convertit une expression vers le type attendu par un paramètre de l'API
  function coerce(node: any, [e, t]: [string, T], want: DevType | T): string {
    if (want === 'int') {
      if (!isNum(t)) fail(node, `Un nombre est attendu ici (reçu : ${frType(t)})`);
      return node.type === 'Literal' && Number.isInteger(node.value) ? String(node.value) : `(int) (${e})`;
    }
    if (want === 'double') { if (!isNum(t)) fail(node, `Un nombre est attendu ici (reçu : ${frType(t)})`); return e; }
    if (want === 'String') return t === 'String' ? e : asText(e, t);
    if (want === 'boolean') { if (t !== 'boolean') fail(node, `Vrai / faux attendu ici (reçu : ${frType(t)})`); return e; }
    if (want === 'Entity' || want === 'Player') {
      if (t === 'null') return 'null';
      if (!isEntity(t) && t !== 'Object') fail(node, `Une entité est attendue ici (entity, player, target…), reçu : ${frType(t)}`);
      return want === 'Player' && t !== 'Player' ? `(${e} instanceof net.minecraft.world.entity.player.Player pl_ ? pl_ : null)` : e;
    }
    return e;
  }

  /** Valeur fixe (champ du bloc) attendue pour un paramètre d'un appel « mc.xxx(…) » */
  function fieldValue(a: any, p: any, fnName: string): any {
    const opts: [string, string][] | undefined = p.options;
    const lit = a.type === 'Literal' ? a.value : a.type === 'UnaryExpression' && a.operator === '-' && a.argument.type === 'Literal' && typeof a.argument.value === 'number' ? -a.argument.value : undefined;
    const label = `« ${p.name || p.field} » de mc.${fnName}`;
    if (p.type === 'who' || p.type === 'scope') {
      const v = a.type === 'Identifier' && !lookup(a.name) ? a.name : lit;
      const allowed = (opts || (p.type === 'who' ? WHO_NAMES.map((w) => [w, w]) : [['', 'entity'], ['', 'player'], ['', 'world']])).map((o: any) => o[1]);
      if (typeof v !== 'string' || !allowed.includes(v)) fail(a, `${label} : écrivez ${allowed.join(', ')}`);
      return v;
    }
    if (p.type === 'enum') {
      const allowed = (opts || []).map((o) => o[1]);
      if (typeof lit !== 'string' || !allowed.includes(lit)) fail(a, `${label} : valeurs possibles ${allowed.map((x) => `"${x}"`).join(', ')}`);
      return lit;
    }
    if (p.type === 'number') { if (typeof lit !== 'number') fail(a, `${label} : un nombre fixe est attendu (ex. 5), pas un calcul`); return lit; }
    if (p.type === 'boolean') { if (typeof lit !== 'boolean') fail(a, `${label} : true ou false`); return lit; }
    if (typeof lit !== 'string') fail(a, `${label} : un texte fixe entre guillemets est attendu`);
    if (p.type === 'mc' && String(p.mcKind || '').startsWith('var_')) {
      const v = variableByName(lit);
      if (!v) fail(a, `Variable « ${lit} » introuvable : créez-la dans le gestionnaire de variables`);
      return v!.id;
    }
    return lit;
  }

  /** mc.xxx(…) : n'importe quel bloc du catalogue ; le Java est celui que produirait le bloc */
  function blockCall(node: any, name: string): [string, T] {
    const fn = BLOCK_BY_CODE.get(name);
    if (!fn) {
      const close = [...BLOCK_BY_CODE.keys()].find((k) => k.toLowerCase() === name.toLowerCase());
      return fail(node.callee.property, close ? `Bloc inconnu « mc.${name} » : vouliez-vous « mc.${close} » ?` : `Bloc inconnu « mc.${name} » (Ctrl+Espace pour la liste)`);
    }
    const ps = mcParams(fn);
    const body = mcHasBody(fn);
    const want = ps.length + (body ? 1 : 0);
    if (node.arguments.length !== want) fail(node, `mc.${name} attend ${want} valeur(s) : mc.${name}(${[...ps.map((p) => p.name || p.field), ...(body ? ['() => { … }'] : [])].join(', ')})`);
    const b: BlockJson = { type: fn.id, fields: {}, inputs: {} };
    ps.forEach((p, i) => {
      const a = node.arguments[i];
      if (p.input) {
        const [e, t] = expr(a);
        const java = p.check === 'Number' ? coerce(a, [e, t], 'double') : p.check === 'Boolean' ? coerce(a, [e, t], 'boolean') : e;
        b.inputs![p.field] = { block: { type: 'mcm_java', fields: { JAVA: java, JT: p.check === 'Number' ? 'double' : p.check === 'Boolean' ? 'boolean' : t } } };
      } else b.fields![p.field] = fieldValue(a, p, name);
    });
    if (body) {
      const a = node.arguments[ps.length];
      if (a.type !== 'ArrowFunctionExpression' && a.type !== 'FunctionExpression') fail(a, `Le dernier paramètre de mc.${name} est ce qu'il faut faire : () => { … }`);
      if (a.params.length) fail(a, `La fonction donnée à mc.${name} ne prend pas de paramètre : () => { … }`);
      const isLambda = fn.id === 'ctl_wait';
      if (isLambda) lambda++;
      mcBody++;
      push();
      const inner = a.body.type === 'BlockStatement' ? block(a.body.body, '') : `${L(a.body)}${exprStatement(a.body)}\n`;
      pop();
      mcBody--;
      if (isLambda) lambda--;
      b.inputs!.DO = { block: { type: 'mcm_java_stmt', fields: { JAVA: inner } } };
    }
    const r = blockJava(b);
    if (r.isExpr) return [r.java, fn.output === 'Number' ? 'double' : fn.output === 'Boolean' ? 'boolean' : fn.output === 'String' ? 'String' : 'Object'];
    return [STMT + r.java, 'void'];
  }

  function call(node: any): [string, T] {
    const c = node.callee;
    if (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && c.object.name === 'mc' && !lookup('mc')) return blockCall(node, c.property.name);
    // console.log(x)
    if (c.type === 'MemberExpression' && c.object.type === 'Identifier' && c.object.name === 'console') {
      const args = node.arguments.map((a: any) => { const [e, t] = expr(a); return asText(e, t); });
      return [`log(${args.join(' + " " + ') || '""'})`, 'void'];
    }
    // Math.*
    if (c.type === 'MemberExpression' && c.object.type === 'Identifier' && c.object.name === 'Math') {
      const m = c.property.name;
      const args = node.arguments.map((a: any) => coerce(a, expr(a), 'double'));
      const simple = ['floor', 'ceil', 'abs', 'sqrt', 'pow', 'min', 'max', 'sin', 'cos', 'tan', 'log', 'exp', 'random', 'sign', 'atan2', 'hypot', 'cbrt'];
      if (m === 'round') return [`(double) Math.round(${args[0]})`, 'double'];
      if (m === 'trunc') return [`(double) (long) (${args[0]})`, 'double'];
      if (m === 'sign') return [`Math.signum(${args[0]})`, 'double'];
      if (!simple.includes(m)) fail(c.property, `Math.${m} n’est pas pris en charge`);
      return [`Math.${m}(${args.join(', ')})`, 'double'];
    }
    // Méthodes de texte
    if (c.type === 'MemberExpression' && !c.computed) {
      const [oe, ot] = expr(c.object);
      const m = c.property.name;
      const args = node.arguments.map((a: any) => expr(a));
      if (ot === 'String') {
        const s = (i: number) => coerce(node.arguments[i], args[i], 'String');
        switch (m) {
          case 'toUpperCase': case 'toLowerCase': case 'trim': return [`${oe}.${m}()`, 'String'];
          case 'includes': return [`${oe}.contains(${s(0)})`, 'boolean'];
          case 'startsWith': case 'endsWith': return [`${oe}.${m}(${s(0)})`, 'boolean'];
          case 'replace': case 'replaceAll': return [`${oe}.replace(${s(0)}, ${s(1)})`, 'String'];
          case 'indexOf': return [`(double) ${oe}.indexOf(${s(0)})`, 'double'];
          case 'charAt': return [`String.valueOf(${oe}.charAt(${coerce(node.arguments[0], args[0], 'int')}))`, 'String'];
          case 'substring': case 'slice': return [`${oe}.substring(${args.map((a: any, i: number) => coerce(node.arguments[i], a, 'int')).join(', ')})`, 'String'];
          case 'repeat': return [`${oe}.repeat(${coerce(node.arguments[0], args[0], 'int')})`, 'String'];
        }
      }
      fail(c.property, `Méthode « .${m}() » non prise en charge${ot === 'String' ? ' sur un texte' : ''} : utilisez les fonctions de l’API (Ctrl+Espace)`);
    }
    if (c.type !== 'Identifier') fail(c, 'Appel trop complexe : appelez une fonction par son nom, ex. heal(entity, 4)');
    const name = c.name;
    const api: DevFunction | undefined = API.get(name);
    if (api) {
      if (node.arguments.length !== api.params.length) fail(node, `${name} attend ${api.params.length} valeur(s) : ${name}(${api.params.map((p) => p.name).join(', ')})`);
      const args = api.params.map((p, i) => {
        const a = node.arguments[i];
        if (p.type === 'Runnable') {
          if (a.type !== 'ArrowFunctionExpression' && a.type !== 'FunctionExpression') fail(a, 'Ici il faut une fonction fléchée, ex. () => { … }');
          if (a.params.length) fail(a, 'La fonction donnée à later() ne prend pas de paramètre : () => { … }');
          lambda++;
          push();
          const body = a.body.type === 'BlockStatement' ? block(a.body.body, '        ') : `        ${L(a.body)}${exprStatement(a.body)}\n`;
          pop();
          lambda--;
          return `() -> {\n${body}    }`;
        }
        return coerce(a, expr(a), p.type);
      });
      const out = `${name}(${args.join(', ')})`;
      return api.returns === 'int' ? [`((double) ${out})`, 'double'] : [out, devT(api.returns)];
    }
    const fn = fns.get(name);
    if (fn) {
      if (node.arguments.length !== fn.params.length) fail(node, `${name} attend ${fn.params.length} valeur(s)`);
      const args = node.arguments.map((a: any, i: number) => {
        const [e, t] = expr(a);
        if (fn.types[i] === null && t !== 'null') fn.types[i] = t;
        return fn.types[i] && fn.types[i] !== t && !(isEntity(fn.types[i]!) && isEntity(t)) ? coerce(a, [e, t], fn.types[i] as T) : e;
      });
      return [`${name}(${args.join(', ')})`, fn.ret ?? 'void'];
    }
    const close = DEV_FUNCTIONS.find((f) => f.name.toLowerCase() === name.toLowerCase());
    return fail(c, close ? `Fonction inconnue « ${name} » : vouliez-vous « ${close.name} » ?` : `Fonction inconnue « ${name} » (Ctrl+Espace pour la liste)`);
  }

  function expr(n: any): [string, T] {
    switch (n.type) {
      case 'Literal':
        if (n.value === null) return ['null', 'null'];
        if (typeof n.value === 'number') return [num(n.value), 'double'];
        if (typeof n.value === 'boolean') return [String(n.value), 'boolean'];
        if (typeof n.value === 'string') return [JSON.stringify(n.value), 'String'];
        return fail(n, 'Ce type de valeur n’est pas pris en charge (expressions régulières…)');
      case 'TemplateLiteral': {
        const parts: string[] = [];
        n.quasis.forEach((q: any, i: number) => {
          if (q.value.cooked) parts.push(JSON.stringify(q.value.cooked));
          if (n.expressions[i]) { const [e, t] = expr(n.expressions[i]); parts.push(asText(e, t)); }
        });
        return [parts.length ? `(${parts.join(' + ')})` : '""', 'String'];
      }
      case 'Identifier': {
        if (n.name === 'undefined') return ['null', 'null'];
        const local = lookup(n.name);
        if (local) return [n.name, local];
        const dv = DEV_VARIABLES.find((v) => v.name === n.name);
        // dans le corps d'un bloc « pour chaque… » l'entité change : on passe par ctx (remplacé par le générateur)
        if (dv) return [mcBody ? dv.java : n.name, dv.type as T];
        if (API.has(n.name) || fns.has(n.name)) fail(n, `« ${n.name} » est une fonction : ajoutez des parenthèses, ex. ${n.name}(…)`);
        return fail(n, `Nom inconnu « ${n.name} » (variable non déclarée ? utilisez let ${n.name} = …)`);
      }
      case 'ThisExpression': return fail(n, '« this » n’existe pas dans une carte');
      case 'ArrayExpression': return fail(n, 'Les listes [ … ] ne sont pas encore prises en charge : utilisez plusieurs variables, ou entitiesNear() / allPlayers()');
      case 'ObjectExpression': return fail(n, 'Les objets { … } ne sont pas pris en charge : utilisez des variables séparées');
      case 'ArrowFunctionExpression': case 'FunctionExpression': return fail(n, 'Une fonction ne peut être donnée qu’à later(ticks, () => { … })');
      case 'UnaryExpression': {
        const [e, t] = expr(n.argument);
        if (n.operator === '!') { if (t !== 'boolean') fail(n, '« ! » s’utilise sur vrai / faux'); return [`!(${e})`, 'boolean']; }
        if (n.operator === '-' || n.operator === '+') { if (!isNum(t)) fail(n, `« ${n.operator} » s’utilise sur un nombre`); return [n.operator === '-' ? `(-(${e}))` : e, 'double']; }
        return fail(n, `Opérateur « ${n.operator} » non pris en charge`);
      }
      case 'BinaryExpression': {
        const [a, ta] = expr(n.left), [b, tb] = expr(n.right);
        const op = n.operator;
        if (op === '+') {
          if (ta === 'String' || tb === 'String') return [`(${asText(a, ta)} + ${asText(b, tb)})`, 'String'];
          if (isNum(ta) && isNum(tb)) return [`(${a} + ${b})`, 'double'];
          return fail(n, `Impossible d’additionner ${frType(ta)} et ${frType(tb)}`);
        }
        if (['-', '*', '/', '%'].includes(op)) { if (!isNum(ta) || !isNum(tb)) fail(n, `« ${op} » s’utilise entre deux nombres`); return [`(${a} ${op} ${b})`, 'double']; }
        if (op === '**') return [`Math.pow(${a}, ${b})`, 'double'];
        if (['<', '<=', '>', '>='].includes(op)) { if (!isNum(ta) || !isNum(tb)) fail(n, `« ${op} » compare deux nombres`); return [`(${a} ${op} ${b})`, 'boolean']; }
        if (['===', '==', '!==', '!='].includes(op)) {
          const neg = op.startsWith('!');
          if (ta === 'String' || tb === 'String') return [`${neg ? '!' : ''}java.util.Objects.equals(${a}, ${b})`, 'boolean'];
          return [`(${a} ${neg ? '!=' : '=='} ${b})`, 'boolean'];
        }
        return fail(n, `Opérateur « ${op} » non pris en charge`);
      }
      case 'LogicalExpression': {
        const [a, ta] = expr(n.left), [b, tb] = expr(n.right);
        if (n.operator === '??') return fail(n, '« ?? » n’est pas pris en charge : utilisez if (exists(…))');
        if (ta !== 'boolean' || tb !== 'boolean') fail(n, `« ${n.operator} » s’utilise entre deux conditions (vrai / faux)`);
        return [`(${a} ${n.operator} ${b})`, 'boolean'];
      }
      case 'ConditionalExpression': {
        const [c, tc] = expr(n.test), [a, ta] = expr(n.consequent), [b, tb] = expr(n.alternate);
        if (tc !== 'boolean') fail(n.test, 'La condition de « ? : » doit être vrai / faux');
        const t = ta === tb ? ta : (ta === 'String' || tb === 'String') ? 'String' : ta === 'null' ? tb : tb === 'null' ? ta : fail(n, 'Les deux valeurs de « ? : » doivent être du même type');
        return t === 'String' && (ta !== tb) ? [`(${c} ? ${asText(a, ta)} : ${asText(b, tb)})`, 'String'] : [`(${c} ? ${a} : ${b})`, t as T];
      }
      case 'CallExpression': return call(n);
      case 'MemberExpression': {
        if (!n.computed && n.property.name === 'length') {
          const [e, t] = expr(n.object);
          if (t === 'String') return [`(double) ${e}.length()`, 'double'];
          if (t.startsWith('List')) return [`(double) ${e}.size()`, 'double'];
        }
        return fail(n, 'Accès « objet.propriété » non pris en charge (sauf texte.length / liste.length)');
      }
      case 'AssignmentExpression': case 'UpdateExpression': return fail(n, 'Une affectation ne peut pas servir de valeur : mettez-la sur sa propre ligne');
      default: return fail(n, `Élément JavaScript non pris en charge : ${n.type}`);
    }
  }

  function assign(n: any): string {
    if (n.type === 'UpdateExpression') {
      if (n.argument.type !== 'Identifier') fail(n, '++ / -- s’utilisent sur une variable');
      const t = lookup(n.argument.name);
      if (!t) fail(n.argument, `Variable inconnue « ${n.argument.name} »`);
      if (!isNum(t!)) fail(n, '++ / -- s’utilisent sur un nombre');
      return `${n.argument.name}${n.operator};`;
    }
    if (n.left.type !== 'Identifier') fail(n.left, 'On ne peut changer que des variables (let x = …)');
    const name = n.left.name;
    const t = lookup(name);
    if (!t) fail(n.left, DEV_VARIABLES.some((v) => v.name === name) ? `« ${name} » ne peut pas être changé` : `Variable inconnue « ${name} » : déclarez-la d’abord avec let ${name} = …`);
    const [e, te] = expr(n.right);
    if (n.operator === '=') return `${name} = ${coerceAssign(n.right, e, te, t!)};`;
    if (n.operator === '+=' && t === 'String') return `${name} += ${asText(e, te)};`;
    if (['+=', '-=', '*=', '/=', '%='].includes(n.operator)) { if (!isNum(t!) || !isNum(te)) fail(n, `« ${n.operator} » s’utilise avec des nombres`); return `${name} ${n.operator} ${e};`; }
    return fail(n, `Opérateur « ${n.operator} » non pris en charge`);
  }
  function coerceAssign(node: any, e: string, te: T, t: T): string {
    if (te === t || te === 'null' || (isEntity(t) && isEntity(te)) || t === 'Object') return e;
    if (t === 'String') return asText(e, te);
    return fail(node, `Cette variable contient ${frType(t)} : impossible d’y mettre ${frType(te)}`);
  }

  function exprStatement(n: any): string {
    if (n.type === 'AssignmentExpression' || n.type === 'UpdateExpression') return assign(n);
    if (n.type !== 'CallExpression') fail(n, 'Cette ligne ne fait rien : appelez une fonction ou changez une variable');
    const e = expr(n)[0];
    // bloc « mc.xxx » : instruction(s) Java complète(s), déjà terminée(s)
    return e.startsWith(STMT) ? e.slice(STMT.length) : `${e};`;
  }

  function stmt(s: any, ind: string): string {
    try {
      switch (s.type) {
        case 'EmptyStatement': return '';
        case 'ExpressionStatement': return `${ind}${L(s)}${exprStatement(s.expression)}\n`;
        case 'VariableDeclaration': return s.declarations.map((d: any) => {
          if (d.id.type !== 'Identifier') fail(d.id, 'Déclaration trop complexe : une variable à la fois');
          if (!d.init) fail(d, `Donnez une valeur de départ : let ${d.id.name} = …`);
          const [e, t] = expr(d.init);
          if (t === 'void') fail(d.init, 'Cette fonction ne renvoie rien');
          const tt: T = t === 'null' ? 'Entity' : t;
          declare(d.id, d.id.name, tt);
          return `${ind}${L(s)}${javaT(tt)} ${d.id.name} = ${e};\n`;
        }).join('');
        case 'BlockStatement': { push(); const out = `${ind}{\n${block(s.body, ind + '    ')}${ind}}\n`; pop(); return out; }
        case 'IfStatement': {
          const [c, t] = expr(s.test);
          if (t !== 'boolean') fail(s.test, `La condition d’un if doit être vrai / faux (reçu : ${frType(t)})`);
          let out = `${ind}${L(s)}if (${c}) {\n${inner(s.consequent, ind)}${ind}}`;
          if (s.alternate) out += s.alternate.type === 'IfStatement' ? ` else ${stmt(s.alternate, ind).trimStart()}` : ` else {\n${inner(s.alternate, ind)}${ind}}\n`;
          else out += '\n';
          return out;
        }
        case 'WhileStatement': {
          const [c, t] = expr(s.test);
          if (t !== 'boolean') fail(s.test, 'La condition d’un while doit être vrai / faux');
          // Protection (comme le bloc « répéter tant que ») : 1000 tours au plus, le serveur ne peut pas se bloquer
          const w = `mcmW${whileCount++}`;
          return `${ind}${L(s)}for (int ${w} = 0; ${w} < 1000 && (${c}); ${w}++) {\n${inner(s.body, ind)}${ind}}\n`;
        }
        case 'ForStatement': {
          push();
          const init = s.init ? (s.init.type === 'VariableDeclaration' ? stmt(s.init, '').replace(/^\/\*@\d+\*\/ /, '').trim().replace(/;$/, '') : exprStatement(s.init).replace(/;$/, '')) : '';
          const [c, t] = s.test ? expr(s.test) : ['true', 'boolean' as T];
          if (t !== 'boolean') fail(s.test, 'La condition d’une boucle for doit être vrai / faux');
          const upd = s.update ? exprStatement(s.update).replace(/;$/, '') : '';
          const out = `${ind}${L(s)}for (${init}; ${c}; ${upd}) {\n${inner(s.body, ind)}${ind}}\n`;
          pop();
          return out;
        }
        case 'ForOfStatement': {
          if (s.left.type !== 'VariableDeclaration' || s.left.declarations[0].id.type !== 'Identifier') fail(s.left, 'Écrivez : for (const e of entitiesNear("*", 8)) { … }');
          const [e, t] = expr(s.right);
          if (!t.startsWith('List<')) fail(s.right, 'for … of parcourt une liste : entitiesNear(…), allPlayers() ou summon(…)');
          const el: T = t === 'List<Player>' ? 'Player' : 'Entity';
          push();
          declare(s.left, s.left.declarations[0].id.name, el);
          const out = `${ind}${L(s)}for (${el} ${s.left.declarations[0].id.name} : ${e}) {\n${inner(s.body, ind)}${ind}}\n`;
          pop();
          return out;
        }
        case 'BreakStatement': case 'ContinueStatement':
          if (s.label) fail(s, 'Les étiquettes ne sont pas prises en charge');
          return `${ind}${L(s)}${s.type === 'BreakStatement' ? 'break' : 'continue'};\n`;
        case 'ReturnStatement': {
          if (lambda) { if (s.argument) fail(s, 'Dans later(), « return » ne renvoie rien'); return `${ind}${L(s)}return;\n`; }
          const want: T | null = currentFn ? null : (cardReturn as T);
          if (!s.argument) {
            if (want && want !== 'void') fail(s, `La carte doit renvoyer ${frType(want)} : return …;`);
            if (currentFn && currentFn.ret && currentFn.ret !== 'void') fail(s, 'Cette fonction renvoie une valeur ailleurs');
            if (currentFn) currentFn.ret = 'void';
            return `${ind}${L(s)}return;\n`;
          }
          const [e, t] = expr(s.argument);
          if (currentFn) {
            if (mode === 'infer' && !currentFn.ret) currentFn.ret = t === 'null' ? 'Entity' : t;
            return `${ind}${L(s)}return ${currentFn.ret && currentFn.ret !== t ? coerceAssign(s.argument, e, t, currentFn.ret) : e};\n`;
          }
          if (want === 'void') fail(s, 'Cette carte ne renvoie rien : écrivez simplement « return; »');
          return `${ind}${L(s)}return ${coerceAssign(s.argument, e, t, want!)};\n`;
        }
        case 'FunctionDeclaration': return currentFn ? fail(s, 'Pas de fonction dans une fonction') : '';
        case 'SwitchStatement': return fail(s, 'switch n’est pas pris en charge : utilisez if / else if');
        case 'TryStatement': return fail(s, 'try / catch n’est pas pris en charge (les erreurs sont déjà attrapées par la carte)');
        case 'DoWhileStatement': return fail(s, 'do … while n’est pas pris en charge : utilisez while');
        case 'ForInStatement': return fail(s, 'for … in n’est pas pris en charge : utilisez for … of');
        case 'ClassDeclaration': return fail(s, 'Les classes ne sont pas prises en charge dans une carte');
        default: return fail(s, `Instruction non prise en charge : ${s.type}`);
      }
    } catch (e) { report(e); return ''; }
  }
  const inner = (s: any, ind: string) => { push(); const out = s.type === 'BlockStatement' ? block(s.body, ind + '    ') : stmt(s, ind + '    '); pop(); return out; };
  function block(list: any[], ind: string): string { return list.map((s) => stmt(s, ind)).join(''); }

  // Paramètres de la carte : mêmes noms que dans le mode Java
  const paramScope = new Map<string, T>();
  for (const p of cardParams) {
    const jt = paramTypeInfo(p.type).java;
    paramScope.set(devParamName(p.name), jt === 'double' ? 'double' : jt === 'boolean' ? 'boolean' : jt === 'String' ? 'String' : jt.endsWith('Entity') ? 'Entity' : 'BlockPos');
  }

  // 1) Corps de la carte (déduit aussi les types des paramètres de fonctions d'après les appels)
  const bodyStmts = ast.body.filter((s: any) => s.type !== 'FunctionDeclaration');
  scopes.length = 0; scopes.push(paramScope); push();
  const errCount = errors.length;
  let java = block(bodyStmts, '');
  // 2) Fonctions : déduire le type renvoyé, puis produire les méthodes
  const methods: string[] = [];
  for (const fn of fns.values()) {
    const sig = () => fn.params.map((p, i) => `${javaT(fn.types[i] ?? 'double')} ${p}`).join(', ');
    const run = () => {
      currentFn = fn;
      scopes.length = 0; push();
      fn.params.forEach((p, i) => scopes[0].set(p, fn.types[i] ?? 'double'));
      const out = block(fn.node.body.body, '            ');
      currentFn = null;
      return out;
    };
    mode = 'infer';
    const saved = errors.length;
    run();
    errors.length = saved;
    mode = 'emit';
    const body = run();
    const ret = fn.ret ?? 'void';
    // « if (true) { … } » : le return par défaut reste atteignable pour Java même si le corps renvoie toujours
    methods.push(`        private ${ret === 'void' ? 'void' : javaT(ret)} ${fn.name}(${sig()}) {\n            if (true) {\n${body.replace(/^/gm, '    ').replace(/^ {4}$/gm, '')}            }\n${ret !== 'void' ? `            ${fallbackOf(ret)}\n` : ''}        }`);
  }
  // Les fonctions connaissent maintenant leur type renvoyé : on retraduit le corps
  if (fns.size) { errors.length = errCount; scopes.length = 0; scopes.push(paramScope); push(); java = block(bodyStmts, ''); }
  retType = null;
  void retType;
  return { java, methods: methods.join('\n\n'), errors: dedupe(lang === 'python' ? errors.map((e) => ({ ...e, message: pyWords(e.message) })) : errors) };
}

const fallbackOf = (t: T) => `return ${t === 'double' ? '0.0' : t === 'boolean' ? 'false' : t === 'String' ? '""' : 'null'};`;
const dedupe = (list: JsIssue[]) => list.filter((e, i) => list.findIndex((x) => x.line === e.line && x.message === e.message) === i);

function frType(t: T): string {
  return ({ double: 'un nombre', boolean: 'vrai / faux', String: 'un texte', Entity: 'une entité', Player: 'un joueur', BlockPos: 'une position', Level: 'le monde', 'List<Entity>': 'une liste d’entités', 'List<Player>': 'une liste de joueurs', void: 'rien', null: 'null', Object: 'une valeur' } as Record<T, string>)[t];
}

function syntaxFr(msg: string): string {
  const m = msg.replace(/\s*\(\d+:\d+\)$/, '');
  if (/Unexpected token/.test(m)) return 'Symbole inattendu (parenthèse, accolade ou virgule en trop / manquante ?)';
  if (/Unterminated string/.test(m)) return 'Texte non fermé : il manque un guillemet';
  if (/Unexpected character/.test(m)) return 'Caractère inattendu';
  if (/Unterminated template/.test(m)) return 'Gabarit `…` non fermé';
  if (/Identifier directly after number/.test(m)) return 'Nom collé à un nombre';
  return `Erreur de syntaxe : ${m}`;
}

export type { Node };

/** Mots que Java interdit comme noms de variables (en plus de ceux de JavaScript) */
const JAVA_WORDS = new Set('abstract assert boolean byte char double float int long short final native private protected public static strictfp synchronized throws transient volatile goto package import extends implements instanceof interface enum ctx'.split(' '));

/** Messages écrits pour JavaScript, adaptés à la syntaxe Python */
function pyWords(m: string): string {
  return m
    .replace(/for … of parcourt/g, 'for … in parcourt').replace(/for \(const e of ([^)]*)\) \{ … \}/g, 'for e in $1:')
    .replace(/\(\) => \{ … \}/g, 'lambda: …').replace(/une fonction fléchée/g, 'un lambda')
    .replace(/utilisez let /g, 'écrivez ').replace(/let (\w+) = …/g, '$1 = …')
    .replace(/« ! »/g, '« not »').replace(/« && »/g, '« and »').replace(/« \|\| »/g, '« or »')
    .replace(/Les listes \[ … \] ne sont pas encore prises en charge/g, 'Les listes [ … ] ne sont pas encore prises en charge')
    .replace(/« return; »/g, '« return »').replace(/return …;/g, 'return …');
}
