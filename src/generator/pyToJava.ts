// Mode DEVELOPER : sous-ensemble de Python traduit en Java.
// L'analyseur ci-dessous produit un arbre ESTree (le même format que JavaScript), puis le traducteur
// JavaScript → Java (jsToJava.ts) fait le reste : mêmes règles, mêmes vérifications, même API.
// Pris en charge : indentation, affectations (= += -= *= /= %=), if / elif / else, while,
// for x in range(…), for e in entitiesNear(…), break / continue / pass, return, def, lambda (dans
// later), and / or / not, comparaisons enchaînées, in / not in sur les textes, f-strings, //, **,
// True / False / None, print, len, str, int, round, abs, min, max, méthodes de texte.
import { translateAst, type JsIssue, type JsResult } from './jsToJava';
import type { CardParam } from '../types';
import { DEV_FUNCTIONS, DEV_VARIABLES } from '../catalog/devapi';
import { devParamName } from './devcode';

type Tok = { t: 'name' | 'num' | 'str' | 'fstr' | 'op' | 'nl' | 'indent' | 'dedent' | 'eof'; v: string; line: number; col: number };

class PyError extends Error { constructor(public line: number, public col: number, msg: string) { super(msg); } }

const KEYWORDS = new Set(['if', 'elif', 'else', 'while', 'for', 'in', 'not', 'and', 'or', 'def', 'return', 'break', 'continue', 'pass', 'True', 'False', 'None', 'lambda', 'is', 'with']);
const UNSUPPORTED: Record<string, string> = {
  class: 'Les classes ne sont pas prises en charge dans une carte',
  import: '« import » n’est pas nécessaire : toutes les fonctions de l’API sont déjà disponibles',
  from: '« from … import » n’est pas nécessaire : toutes les fonctions de l’API sont déjà disponibles',
  try: 'try / except n’est pas pris en charge (les erreurs sont déjà attrapées par la carte)',
  global: '« global » n’est pas pris en charge : utilisez les variables du gestionnaire (setNumber…)',
  nonlocal: '« nonlocal » n’est pas pris en charge', yield: '« yield » n’est pas pris en charge', async: '« async » n’est pas pris en charge',
  await: '« await » n’est pas pris en charge', del: '« del » n’est pas pris en charge', assert: '« assert » n’est pas pris en charge',
  raise: '« raise » n’est pas pris en charge', match: 'match / case n’est pas pris en charge : utilisez if / elif',
};

// ---------------------------------------------------------------- Découpage en mots (avec indentation)
function tokenize(code: string): Tok[] {
  const out: Tok[] = [];
  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  const indents = [0];
  let depth = 0; // parenthèses ouvertes : les retours à la ligne ne comptent pas
  const opened: { line: number; col: number; v: string }[] = [];
  lines.forEach((text, li) => {
    const line = li + 1;
    if (depth === 0) {
      if (/^\s*(#.*)?$/.test(text)) return;
      const ind = /^[ \t]*/.exec(text)![0].replace(/\t/g, '    ').length;
      if (ind > indents[indents.length - 1]) { indents.push(ind); out.push({ t: 'indent', v: '', line, col: 1 }); }
      while (ind < indents[indents.length - 1]) {
        indents.pop();
        out.push({ t: 'dedent', v: '', line, col: 1 });
        if (ind > indents[indents.length - 1]) throw new PyError(line, 1, 'Indentation incohérente : alignez cette ligne avec le bloc au-dessus');
      }
    }
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      const col = i + 1;
      const rest = text.slice(i);
      let m: RegExpExecArray | null;
      if ((m = /^([fF]?)("|')/.exec(rest))) {
        const q = m[2];
        let j = i + m[0].length, s = '';
        while (j < text.length && text[j] !== q) {
          if (text[j] === '\\' && j + 1 < text.length) { const e = text[j + 1]; s += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; } else s += text[j++];
        }
        if (j >= text.length) throw new PyError(line, col, 'Texte non fermé : il manque un guillemet');
        out.push({ t: m[1] ? 'fstr' : 'str', v: s, line, col: col + m[0].length });
        i = j + 1;
        continue;
      }
      if ((m = /^\d+(\.\d+)?|^\.\d+/.exec(rest))) { out.push({ t: 'num', v: m[0], line, col }); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_À-ÿ][\wÀ-ÿ]*/.exec(rest))) { out.push({ t: 'name', v: m[0], line, col }); i += m[0].length; continue; }
      if ((m = /^(\*\*=|\/\/=|\*\*|\/\/|==|!=|<=|>=|\+=|-=|\*=|\/=|%=|->|[-+*/%<>=()[\]{},:.;])/.exec(rest))) {
        const v = m[0];
        if ('([{'.includes(v)) { depth++; opened.push({ line, col, v }); }
        if (')]}'.includes(v)) { depth = Math.max(0, depth - 1); opened.pop(); }
        out.push({ t: 'op', v, line, col });
        i += v.length;
        continue;
      }
      throw new PyError(line, col, `Caractère inattendu « ${c} »`);
    }
    if (depth === 0 && out.length && out[out.length - 1].t !== 'nl' && out[out.length - 1].t !== 'indent' && out[out.length - 1].t !== 'dedent') {
      out.push({ t: 'nl', v: '', line, col: text.length + 1 });
    }
  });
  const last = lines.length;
  if (depth > 0) { const o = opened[0]; throw new PyError(o.line, o.col, `« ${o.v} » ouvert ici mais jamais fermé`); }
  while (indents.length > 1) { indents.pop(); out.push({ t: 'dedent', v: '', line: last, col: 1 }); }
  out.push({ t: 'eof', v: '', line: last + 1, col: 1 });
  return out;
}

// ---------------------------------------------------------------- Analyse → arbre ESTree
export function parsePython(code: string, known: string[] = []): any {
  const toks = tokenize(code);
  let p = 0;
  const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
  const next = () => toks[p++];
  const at = (t: Tok) => ({ start: { line: t.line, column: t.col - 1 } });
  const is = (v: string, o = 0) => { const k = peek(o); return (k.t === 'op' || k.t === 'name') && k.v === v; };
  const err = (t: Tok, msg: string): never => { throw new PyError(t.line, t.col, msg); };
  const expect = (v: string, msg?: string) => { const k = next(); if ((k.t !== 'op' && k.t !== 'name') || k.v !== v) err(k, msg || `« ${v} » attendu`); return k; };
  const node = (type: string, t: Tok, props: Record<string, any>) => ({ type, loc: at(t), ...props });
  const id = (name: string, t: Tok) => node('Identifier', t, { name });
  const lit = (value: any, t: Tok) => node('Literal', t, { value });
  const member = (obj: any, prop: string, t: Tok) => node('MemberExpression', t, { object: obj, property: id(prop, t), computed: false });
  const callOf = (callee: any, args: any[], t: Tok) => node('CallExpression', t, { callee, arguments: args });

  // Noms déjà affectés dans la fonction en cours (Python : la première affectation déclare la variable)
  let assigned = new Set<string>(known);

  function block(): any[] {
    const colon = peek();
    expect(':', 'Il manque « : » en fin de ligne');
    if (peek().t !== 'nl') return [simple()]; // if x: action (sur une ligne)
    next();
    if (peek().t !== 'indent') err(peek(), `Bloc vide : indentez la ligne qui suit « : » (ligne ${colon.line}), ou écrivez « pass »`);
    next();
    const body: any[] = [];
    while (peek().t !== 'dedent' && peek().t !== 'eof') body.push(statement());
    if (peek().t === 'dedent') next();
    return body;
  }
  const blockNode = (t: Tok, body: any[]) => node('BlockStatement', t, { body });

  function statement(): any {
    const s = statementInner();
    // dernière ligne de l'instruction (conversion code -> blocs : le code non traduit est gardé tel quel)
    if (s && typeof s === 'object') {
      let k = p - 1;
      while (k > 0 && ['nl', 'indent', 'dedent', 'eof'].includes(toks[k].t)) k--;
      s.endLine = toks[Math.max(0, k)].line;
    }
    return s;
  }

  // with mc.forEachPlayer(): … → appel d'un bloc « faire… » (le corps devient son dernier paramètre)
  function withStmt(): any {
    const t = next();
    const call = expr();
    if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression' || call.callee.object.name !== 'mc') err(t, '« with » s’utilise seulement avec les blocs « faire… » : with mc.forEachPlayer():');
    const body = blockNode(t, block());
    call.arguments.push(node('ArrowFunctionExpression', t, { params: [], body, expression: false }));
    return node('ExpressionStatement', t, { expression: call });
  }

  function statementInner(): any {
    const t = peek();
    if (t.t === 'indent') err(t, 'Indentation inattendue : cette ligne est trop décalée vers la droite');
    if (t.t === 'name' && UNSUPPORTED[t.v]) err(t, UNSUPPORTED[t.v]);
    if (is('if')) return ifStmt();
    if (is('while')) { next(); const test = expr(); return node('WhileStatement', t, { test, body: blockNode(t, block()) }); }
    if (is('for')) return forStmt();
    if (is('def')) return defStmt();
    if (is('with')) return withStmt();
    const s = simple();
    return s;
  }

  function endSimple() {
    if (is(';')) next();
    const k = peek();
    if (k.t === 'nl') next();
    else if (k.t !== 'eof' && k.t !== 'dedent') err(k, `« ${k.v} » inattendu : une seule instruction par ligne`);
  }

  function simple(): any {
    const t = peek();
    if (is('pass')) { next(); endSimple(); return node('EmptyStatement', t, {}); }
    if (is('break')) { next(); endSimple(); return node('BreakStatement', t, { label: null }); }
    if (is('continue')) { next(); endSimple(); return node('ContinueStatement', t, { label: null }); }
    if (is('return')) {
      next();
      const argument = peek().t === 'nl' || peek().t === 'eof' || peek().t === 'dedent' ? null : expr();
      endSimple();
      return node('ReturnStatement', t, { argument });
    }
    if (t.t === 'name' && UNSUPPORTED[t.v]) err(t, UNSUPPORTED[t.v]);
    // Affectation : nom = valeur / nom += valeur
    if (t.t === 'name' && peek(1).t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '//=', '**='].includes(peek(1).v)) {
      next();
      const op = next();
      const value = expr();
      endSimple();
      if (op.v === '//=' || op.v === '**=') {
        const bin = op.v === '**=' ? node('BinaryExpression', op, { operator: '**', left: id(t.v, t), right: value }) : callOf(member(id('Math', op), 'floor', op), [node('BinaryExpression', op, { operator: '/', left: id(t.v, t), right: value })], op);
        return node('ExpressionStatement', t, { expression: node('AssignmentExpression', t, { operator: '=', left: id(t.v, t), right: bin }) });
      }
      if (op.v === '=' && !assigned.has(t.v)) {
        assigned.add(t.v);
        return node('VariableDeclaration', t, { kind: 'let', declarations: [node('VariableDeclarator', t, { id: id(t.v, t), init: value })] });
      }
      return node('ExpressionStatement', t, { expression: node('AssignmentExpression', t, { operator: op.v, left: id(t.v, t), right: value }) });
    }
    if (is('=', 1)) err(peek(1), 'On ne peut affecter qu’à un simple nom de variable');
    const e = expr();
    endSimple();
    return node('ExpressionStatement', t, { expression: e });
  }

  function ifStmt(): any {
    const t = next(); // if / elif
    const test = expr();
    const consequent = blockNode(t, block());
    let alternate: any = null;
    if (is('elif')) alternate = ifStmt();
    else if (is('else')) { const e = next(); alternate = blockNode(e, block()); }
    return node('IfStatement', t, { test, consequent, alternate });
  }

  function forStmt(): any {
    const t = next();
    const v = next();
    if (v.t !== 'name') err(v, 'Après « for », écrivez un nom de variable : for i in range(10):');
    expect('in', 'Écrivez : for x in range(10):  ou  for e in entitiesNear("*", 8):');
    const it = expr();
    const body = blockNode(t, block());
    if (it.type === 'CallExpression' && it.callee.type === 'Identifier' && it.callee.name === 'range') {
      const a = it.arguments;
      if (!a.length || a.length > 3) err(t, 'range attend 1 à 3 valeurs : range(fin), range(début, fin) ou range(début, fin, pas)');
      const [start, end, step] = a.length === 1 ? [lit(0, t), a[0], null] : [a[0], a[1], a[2] ?? null];
      const down = step && ((step.type === 'Literal' && step.value < 0) || (step.type === 'UnaryExpression' && step.operator === '-'));
      assigned.add(v.v);
      return node('ForStatement', t, {
        init: node('VariableDeclaration', t, { kind: 'let', declarations: [node('VariableDeclarator', v, { id: id(v.v, v), init: start })] }),
        test: node('BinaryExpression', t, { operator: down ? '>' : '<', left: id(v.v, v), right: end }),
        update: step ? node('AssignmentExpression', t, { operator: '+=', left: id(v.v, v), right: step }) : node('UpdateExpression', t, { operator: '++', argument: id(v.v, v), prefix: false }),
        body,
      });
    }
    return node('ForOfStatement', t, { left: node('VariableDeclaration', v, { kind: 'const', declarations: [node('VariableDeclarator', v, { id: id(v.v, v), init: null })] }), right: it, body });
  }

  function defStmt(): any {
    const t = next();
    const name = next();
    if (name.t !== 'name') err(name, 'Après « def », écrivez le nom de la fonction');
    expect('(');
    const params: any[] = [];
    while (!is(')')) {
      const a = next();
      if (a.t !== 'name') err(a, 'Paramètre attendu (un simple nom)');
      if (is('=') || is(':')) err(peek(), 'Les valeurs par défaut et les annotations de type ne sont pas prises en charge');
      params.push(id(a.v, a));
      if (is(',')) next(); else break;
    }
    expect(')');
    if (is('->')) err(peek(), 'Les annotations de type ne sont pas prises en charge');
    const saved = assigned;
    assigned = new Set(params.map((x) => x.name));
    const body = block();
    assigned = saved;
    return node('FunctionDeclaration', t, { id: id(name.v, name), params, body: blockNode(t, body), async: false, generator: false });
  }

  // ---- Expressions
  function expr(): any {
    const t = peek();
    if (is('lambda')) {
      next();
      if (!is(':')) err(peek(), 'later() attend « lambda: … » sans paramètre');
      next();
      const body = expr();
      return node('ArrowFunctionExpression', t, { params: [], body, expression: true });
    }
    const e = orTest();
    if (is('if')) {
      const k = next();
      const test = orTest();
      expect('else', 'Il manque « else » : valeur_si_vrai if condition else valeur_si_faux');
      const alt = expr();
      return node('ConditionalExpression', k, { test, consequent: e, alternate: alt });
    }
    return e;
  }
  function orTest(): any { let l = andTest(); while (is('or')) { const t = next(); l = node('LogicalExpression', t, { operator: '||', left: l, right: andTest() }); } return l; }
  function andTest(): any { let l = notTest(); while (is('and')) { const t = next(); l = node('LogicalExpression', t, { operator: '&&', left: l, right: notTest() }); } return l; }
  function notTest(): any { if (is('not')) { const t = next(); return node('UnaryExpression', t, { operator: '!', argument: notTest(), prefix: true }); } return comparison(); }
  function comparison(): any {
    const first = arith();
    const parts: any[] = [];
    let left = first;
    for (;;) {
      const t = peek();
      let op: string | null = null;
      if (t.t === 'op' && ['<', '>', '==', '!=', '<=', '>='].includes(t.v)) { next(); op = t.v; }
      else if (is('in')) { next(); op = 'in'; }
      else if (is('not') && is('in', 1)) { next(); next(); op = 'not in'; }
      else if (is('is')) { next(); op = is('not') ? (next(), '!=') : '=='; }
      if (!op) break;
      const right = arith();
      let c: any;
      if (op === 'in' || op === 'not in') {
        c = callOf(member(right, 'includes', t), [left], t);
        if (op === 'not in') c = node('UnaryExpression', t, { operator: '!', argument: c, prefix: true });
      } else c = node('BinaryExpression', t, { operator: op === '==' ? '===' : op === '!=' ? '!==' : op, left, right });
      parts.push(c);
      left = right;
    }
    if (!parts.length) return first;
    return parts.reduce((a, c) => node('LogicalExpression', c, { operator: '&&', left: a, right: c }));
  }
  function arith(): any {
    let l = term();
    while (peek().t === 'op' && (peek().v === '+' || peek().v === '-')) { const t = next(); l = node('BinaryExpression', t, { operator: t.v, left: l, right: term() }); }
    return l;
  }
  function term(): any {
    let l = factor();
    while (peek().t === 'op' && ['*', '/', '%', '//'].includes(peek().v)) {
      const t = next();
      const r = factor();
      l = t.v === '//' ? callOf(member(id('Math', t), 'floor', t), [node('BinaryExpression', t, { operator: '/', left: l, right: r })], t) : node('BinaryExpression', t, { operator: t.v, left: l, right: r });
    }
    return l;
  }
  function factor(): any {
    const t = peek();
    if (t.t === 'op' && (t.v === '-' || t.v === '+')) { next(); return node('UnaryExpression', t, { operator: t.v, argument: factor(), prefix: true }); }
    const base = primary();
    if (is('**')) { const k = next(); return node('BinaryExpression', k, { operator: '**', left: base, right: factor() }); }
    return base;
  }
  function primary(): any {
    let e = atom();
    for (;;) {
      if (is('(')) {
        const t = next();
        const args: any[] = [];
        while (!is(')')) {
          if (peek().t === 'name' && is('=', 1)) err(peek(), 'Les arguments nommés (nom=valeur) ne sont pas pris en charge : donnez les valeurs dans l’ordre');
          args.push(expr());
          if (is(',')) next(); else break;
        }
        expect(')', 'Il manque une parenthèse fermante « ) »');
        e = pyCall(e, args, t);
      } else if (is('.')) {
        const t = next();
        const name = next();
        if (name.t !== 'name') err(name, 'Nom de méthode attendu après « . »');
        // module math (math.sqrt, math.floor…) = Math de JavaScript
        if (e.type === 'Identifier' && e.name === 'math' && !assigned.has('math')) e = id('Math', t);
        e = member(e, e.type === 'Identifier' && e.name === 'Math' ? name.v : PY_METHODS[name.v] ?? name.v, name);
      } else if (is('[')) {
        err(peek(), 'Les crochets [ … ] (listes, index) ne sont pas encore pris en charge');
      } else return e;
    }
  }
  function pyCall(callee: any, args: any[], t: Tok): any {
    if (callee.type === 'Identifier') {
      const f = callee.name;
      const M = (m: string, a = args) => callOf(member(id('Math', t), m, t), a, t);
      switch (f) {
        case 'print': return callOf(member(id('console', t), 'log', t), args, t);
        case 'len': if (args.length !== 1) err(t, 'len attend une valeur'); return member(args[0], 'length', t);
        case 'str': if (args.length !== 1) err(t, 'str attend une valeur'); return node('BinaryExpression', t, { operator: '+', left: lit('', t), right: args[0] });
        case 'int': if (args.length !== 1) err(t, 'int attend une valeur'); return M('trunc');
        case 'float': if (args.length !== 1) err(t, 'float attend une valeur'); return args[0];
        case 'round': if (args.length !== 1) err(t, 'round attend une valeur (les décimales ne sont pas prises en charge)'); return M('round');
        case 'abs': return M('abs');
        case 'min': return M('min');
        case 'max': return M('max');
        case 'range': return callOf(callee, args, t); // traité par for
        case 'list': case 'dict': case 'set': case 'tuple': return err(t, `${f}() n’est pas pris en charge : utilisez des variables séparées`);
        case 'input': return err(t, 'input() n’existe pas dans un mod');
      }
    }
    return callOf(callee, args, t);
  }
  function atom(): any {
    const t = next();
    switch (t.t) {
      case 'num': return lit(Number(t.v), t);
      case 'str': return lit(t.v, t);
      case 'fstr': return fstring(t);
      case 'name':
        if (t.v === 'True') return lit(true, t);
        if (t.v === 'False') return lit(false, t);
        if (t.v === 'None') return lit(null, t);
        if (UNSUPPORTED[t.v]) return err(t, UNSUPPORTED[t.v]);
        if (KEYWORDS.has(t.v)) return err(t, `« ${t.v} » inattendu ici`);
        return id(t.v, t);
      case 'op':
        if (t.v === '(') { const e = expr(); if (is(',')) err(peek(), 'Les tuples (a, b) ne sont pas pris en charge'); expect(')', 'Il manque une parenthèse fermante « ) »'); return e; }
        if (t.v === '[') return err(t, 'Les listes [ … ] ne sont pas encore prises en charge : utilisez plusieurs variables, ou entitiesNear() / allPlayers()');
        if (t.v === '{') return err(t, 'Les dictionnaires { … } ne sont pas pris en charge : utilisez des variables séparées');
        return err(t, `« ${t.v} » inattendu`);
      case 'nl': case 'eof': case 'dedent': return err(t, 'La ligne s’arrête trop tôt : une valeur est attendue');
      default: return err(t, 'Valeur attendue');
    }
  }
  function fstring(t: Tok): any {
    const quasis: any[] = [], expressions: any[] = [];
    let buf = '', i = 0;
    const s = t.v;
    while (i < s.length) {
      if (s[i] === '{' && s[i + 1] === '{') { buf += '{'; i += 2; continue; }
      if (s[i] === '}' && s[i + 1] === '}') { buf += '}'; i += 2; continue; }
      if (s[i] === '{') {
        const end = s.indexOf('}', i);
        if (end < 0) err(t, 'f-string : accolade « { » jamais fermée');
        const inner = s.slice(i + 1, end).replace(/[:!][^:!]*$/, (m) => (/^:/.test(m) ? err(t, 'Les formats {x:…} ne sont pas pris en charge dans les f-strings') : ''));
        quasis.push({ type: 'TemplateElement', value: { cooked: buf, raw: buf } });
        buf = '';
        const sub = parsePython(inner);
        const st = sub.body[0];
        if (!st || st.type !== 'ExpressionStatement' || sub.body.length > 1) err(t, 'f-string : une seule valeur entre { }');
        expressions.push(st.expression);
        i = end + 1;
        continue;
      }
      buf += s[i++];
    }
    quasis.push({ type: 'TemplateElement', value: { cooked: buf, raw: buf } });
    return node('TemplateLiteral', t, { quasis, expressions });
  }

  const body: any[] = [];
  while (peek().t !== 'eof') {
    if (peek().t === 'nl' || peek().t === 'dedent') { next(); continue; }
    body.push(statement());
  }
  return { type: 'Program', body, loc: { start: { line: 1, column: 0 } } };
}

/** Méthodes de texte Python → équivalents compris par le traducteur */
const PY_METHODS: Record<string, string> = { upper: 'toUpperCase', lower: 'toLowerCase', strip: 'trim', startswith: 'startsWith', endswith: 'endsWith', find: 'indexOf' };

export function translatePython(code: string, cardParams: CardParam[], cardReturn: 'void' | 'boolean' | 'double' | 'String'): JsResult {
  let ast: any;
  try {
    // Paramètres et variables de l'API : les affecter ne les redéclare pas (le traducteur expliquera l'erreur)
    ast = parsePython(code, [...cardParams.map((p) => devParamName(p.name)), ...DEV_VARIABLES.map((v) => v.name), ...DEV_FUNCTIONS.map((f) => f.name)]);
  } catch (e) {
    if (e instanceof PyError) return { java: '', methods: '', errors: [{ line: e.line, col: e.col, message: e.message } as JsIssue] };
    throw e;
  }
  return translateAst(ast, cardParams, cardReturn, 'python');
}
