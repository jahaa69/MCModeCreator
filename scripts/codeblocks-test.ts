// Vérifie la conversion code <-> blocs (src/lib/codeblocks) :
//  1. chaque bloc du catalogue : blocs → code → blocs redonne les mêmes blocs, et le code se traduit
//     en Java sans erreur, en JavaScript ET en Python ;
//  2. les exemples existants (syntaxe de la doc, exemples de fonctions, préréglages, tutoriel) :
//     code → blocs → code produit EXACTEMENT le même Java que le code d'origine ;
//  3. le code sans équivalent en blocs est gardé mot pour mot (commentaires compris).
// Usage : npx tsx scripts/codeblocks-test.ts
import { ACTIONS, CONDITIONS, realParams } from '../src/catalog';
import { DEV_FUNCTIONS } from '../src/catalog/devapi';
import { exampleIn } from '../src/catalog/devexamples';
import { SYNTAX } from '../src/components/DevDocs';
import { BUILTIN_PRESETS } from '../src/lib/presets';
import { translateJs } from '../src/generator/jsToJava';
import { translatePython } from '../src/generator/pyToJava';
import { setCardContext, setModId, setVariables } from '../src/generator/script';
import { blocksToCode, codeToBlocks, type CodeLang } from '../src/lib/codeblocks/convert';
import { NOT_IN_CODE } from '../src/lib/codeblocks/mapping';
import { sampleBlock } from './codeblocks-samples';
import type { BlockJson, CardParam, ModVariable } from '../src/types';

const VARS: ModVariable[] = [
  { id: 'v_score', name: 'score', type: 'number', scope: 'player', initial: 0 } as any,
  { id: 'v_team', name: 'équipe', type: 'text', scope: 'world', initial: '' } as any,
  { id: 'v_flag', name: 'cadeau', type: 'boolean', scope: 'player', initial: false } as any,
  { id: 'v_boss', name: 'boss', type: 'entity', scope: 'world' } as any,
];
setModId('testmod'); setVariables(VARS); setCardContext([]);
const ctx = { variables: VARS, params: [] as CardParam[] };
let fails = 0, count = 0;
const fail = (msg: string) => { fails++; console.log('✖ ' + msg); };

/** Forme comparable d'un arbre de blocs (« message » avec un texte fixe = bloc « message » simple : même Java) */
function norm(b: any): any {
  if (!b || typeof b !== 'object') return b;
  if (Array.isArray(b)) return b.map(norm);
  if (b.type === 'act_message_text' && b.inputs?.TEXT?.block?.type === 'text') b = { ...b, type: 'act_message', fields: { ...b.fields, TEXT: b.inputs.TEXT.block.fields.TEXT }, inputs: undefined };
  const o: any = {};
  for (const k of Object.keys(b).sort()) {
    if (k === 'id' || k === 'x' || k === 'y') continue;
    const v = b[k];
    if ((k === 'inputs' || k === 'fields') && (!v || !Object.keys(v).length)) continue;
    o[k] = k === 'inputs' ? Object.fromEntries(Object.entries(v).sort().map(([kk, vv]: any) => [kk, norm({ block: vv.block ?? vv.shadow })])) : norm(v);
  }
  return o;
}
const translate = (lang: CodeLang, code: string, params: CardParam[] = [], ret: any = 'void') => (lang === 'python' ? translatePython : translateJs)(code, params, ret);
const javaOf = (lang: CodeLang, code: string, params: CardParam[] = [], ret: any = 'void') => { const r = translate(lang, code, params, ret); return r.errors.length ? 'ERREUR ' + JSON.stringify(r.errors) : (r.java + r.methods).replace(/\/\*@\d+\*\/ ?/g, '').replace(/\b([ecwi])\d+\b/g, '$1N').replace(/\s+/g, ' ').trim(); };

// 1) chaque bloc
let blocks = 0;
for (const fn of [...ACTIONS, ...CONDITIONS]) {
  if (NOT_IN_CODE.has(fn.id)) continue;
  const b = sampleBlock(fn.id, { number: 'v_score', text: 'v_team', boolean: 'v_flag', entity: 'v_boss' });
  if (!b) continue;
  blocks++;
  for (const lang of ['javascript', 'python'] as CodeLang[]) {
    count++;
    const c1 = blocksToCode(b, lang, ctx);
    if (c1.unsupported.length) { fail(`${fn.id} [${lang}] sans équivalent : ${c1.unsupported}`); continue; }
    const back = codeToBlocks(c1.code, lang, ctx);
    if (back.error || back.raw) { fail(`${fn.id} [${lang}] relu avec ${back.error ? 'erreur ' + back.error.message : back.raw + ' bloc(s) non traduit(s)'}\n${c1.code}`); continue; }
    if (JSON.stringify(norm(back.first)) !== JSON.stringify(norm(b))) { fail(`${fn.id} [${lang}] blocs différents après aller-retour\n${c1.code}\n${JSON.stringify(norm(b))}\n${JSON.stringify(norm(back.first))}`); continue; }
    const c2 = blocksToCode(back.first, lang, ctx).code;
    if (c2 !== c1.code) fail(`${fn.id} [${lang}] code différent au 2e passage\n${c1.code}\n---\n${c2}`);
    const t = translate(lang, c1.code);
    if (t.errors.length) fail(`${fn.id} [${lang}] erreur de traduction Java : ${JSON.stringify(t.errors)}\n${c1.code}`);
  }
}

// 2) exemples existants : code → blocs → code = même Java
const samples: { what: string; lang: CodeLang; code: string; params?: CardParam[]; ret?: any }[] = [];
for (const s of SYNTAX) { const ret = /^return/.test(s.java) ? 'boolean' : 'void'; samples.push({ what: `syntaxe « ${s.title} »`, lang: 'javascript', code: s.js, ret }, { what: `syntaxe « ${s.title} »`, lang: 'python', code: s.py, ret }); }
for (const f of DEV_FUNCTIONS) for (const lang of ['javascript', 'python'] as CodeLang[]) samples.push({ what: `exemple ${f.name}`, lang, code: exampleIn(lang, f.example) });
for (const p of BUILTIN_PRESETS.filter((x) => x.type === 'card' && (x.element.data as any).mode === 'code' && (x.element.data as any).language !== 'java')) {
  const d: any = p.element.data;
  samples.push({ what: `préréglage ${p.name}`, lang: d.language, code: d.code, params: d.params, ret: d.kind === 'condition' ? 'boolean' : d.kind === 'value' ? 'double' : d.kind === 'text' ? 'String' : 'void' });
}
samples.push({ what: 'exemple de la demande', lang: 'javascript', code: 'if (health(entity) <= 0) {\n  dropItem(entity, "minecraft:diamond", 1);\n}\n' });
let sameJava = 0, fullBlocks = 0;
for (const s of samples) {
  if (s.code.includes('…')) continue;
  const before = javaOf(s.lang, s.code, s.params, s.ret);
  if (before.startsWith('ERREUR')) continue; // fragment qui ne se traduit pas seul
  count++;
  const c = { ...ctx, params: s.params || [] };
  const r = codeToBlocks(s.code, s.lang, c);
  if (r.error) { fail(`${s.what} [${s.lang}] : ${r.error.message}`); continue; }
  if (!r.raw) fullBlocks++;
  const out = blocksToCode(r.first, s.lang, { ...c, locals: Object.fromEntries(r.locals.map((v) => [v.id, v.name])) });
  const after = javaOf(s.lang, out.code, s.params, s.ret);
  if (after !== before) fail(`${s.what} [${s.lang}] Java différent après code → blocs → code\n--- code d'origine\n${s.code}\n--- code régénéré\n${out.code}\n--- Java avant\n${before}\n--- Java après\n${after}\n`);
  else sameJava++;
}

// 3) code sans équivalent gardé mot pour mot
const keepJs = `// Mon commentaire
function double(n) { return n * 2; }
let nom = nameOf(player) + " !"; // fin de ligne
for (const e of entitiesNear("minecraft:zombie", 8)) {
  damage(e, double(3));
}
heal(player, 4);
`;
const keepPy = `# Mon commentaire
def double(n):
    return n * 2
nom = nameOf(player) + " !"  # fin de ligne
for e in entitiesNear("minecraft:zombie", 8):
    damage(e, double(3))
heal(player, 4)
`;
for (const [lang, code] of [['javascript', keepJs], ['python', keepPy]] as [CodeLang, string][]) {
  count++;
  const r = codeToBlocks(code, lang, ctx);
  const out = blocksToCode(r.first, lang, ctx).code;
  const pieces = lang === 'javascript'
    ? ['// Mon commentaire', 'function double(n) { return n * 2; }', 'let nom = nameOf(player) + " !"; // fin de ligne', 'for (const e of entitiesNear("minecraft:zombie", 8)) {\n  damage(e, double(3));\n}', 'heal(player, 4);']
    : ['# Mon commentaire', 'def double(n):\n    return n * 2', 'nom = nameOf(player) + " !"  # fin de ligne', 'for e in entitiesNear("minecraft:zombie", 8):\n    damage(e, double(3))', 'heal(player, 4)'];
  const missing = pieces.filter((p) => !out.includes(p));
  if (missing.length) fail(`conservation [${lang}] : manquant ${JSON.stringify(missing)}\n${out}`);
  if (r.raw !== 4) fail(`conservation [${lang}] : ${r.raw} bloc(s) « code non traduit » (4 attendus)`);
  if (javaOf(lang, out) !== javaOf(lang, code)) fail(`conservation [${lang}] : Java différent\n${out}`);
}

console.log(`\n${blocks} blocs testés en aller-retour (JS + Python) ; ${sameJava} exemples redonnent le même Java (${fullBlocks} entièrement en blocs).`);
console.log(fails ? `✖ ${fails} échec(s) sur ${count} vérifications` : `✔ ${count} vérifications réussies`);
process.exit(fails ? 1 : 0);
