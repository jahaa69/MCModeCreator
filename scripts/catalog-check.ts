// Vérifie le catalogue de fonctions et la non-régression du Java généré.
// Usage : npx tsx scripts/catalog-check.ts           → vérifie (code de sortie 1 si problème)
//         npx tsx scripts/catalog-check.ts --update  → réenregistre la référence (après un changement VOULU)
// La référence (scripts/golden/catalog-java.json) contient le Java produit par chaque fonction
// pour de nombreuses combinaisons de réglages.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { ALL_FUNCTIONS, realParams, toBlockly } from '../src/catalog';
import { compileWorkspace, setModId } from '../src/generator/script';

const GOLDEN = 'scripts/golden/catalog-java.json';
const GOLDEN_BLOCKLY = 'scripts/golden/catalog-blockly.json';
const canon = (v: any): any => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => [k, canon(v[k])])) : v;
/** Forme des blocs visuels (types, champs, textes) : ne doit pas changer sans le vouloir */
const blockly = JSON.stringify(canon(ALL_FUNCTIONS.map(toBlockly)), null, 1) + '\n';
const problems: string[] = [];

// 1) Cohérence du catalogue
const ids = new Set<string>();
const codes = new Map<string, string>();
for (const fn of ALL_FUNCTIONS) {
  if (ids.has(fn.id)) problems.push(`id en double : ${fn.id}`);
  ids.add(fn.id);
  if (codes.has(fn.code) && fn.id !== 'card_def') problems.push(`nom de code en double : ${fn.code} (${codes.get(fn.code)} et ${fn.id})`);
  codes.set(fn.code, fn.id);
  if (!/^[a-z][a-zA-Z0-9]*$/.test(fn.code)) problems.push(`nom de code invalide : ${fn.id} → ${fn.code}`);
  if (!fn.description.trim()) problems.push(`description vide : ${fn.id}`);
  const slots = (fn.label.match(/%\d+/g) || []).length;
  if (slots !== fn.params.length) problems.push(`${fn.id} : ${slots} emplacements %N pour ${fn.params.length} paramètres`);
  const names = new Set<string>();
  for (const p of realParams(fn)) {
    if (!p.field || !p.name) problems.push(`${fn.id} : paramètre sans nom`);
    if (names.has(p.name)) problems.push(`${fn.id} : paramètre en double ${p.name}`);
    names.add(p.name);
    if (p.type === 'enum' && !p.options?.length) problems.push(`${fn.id}.${p.name} : liste de choix vide`);
    if (p.type === 'mc' && !p.mcKind) problems.push(`${fn.id}.${p.name} : catégorie Minecraft manquante`);
  }
  if ((fn.kind === 'action' || fn.kind === 'condition' || fn.kind === 'value') && !fn.java && !['card_param', 'card_param_is'].includes(fn.id) && !fn.id.startsWith('var_')) problems.push(`${fn.id} : pas de gabarit Java`);
}

// 2) Java produit pour de nombreuses combinaisons
function variants(def: any): Record<string, any>[] {
  const base: Record<string, any> = {};
  const alts: [string, any[]][] = [];
  for (const a of def.args0 || []) {
    if (a.type === 'field_number') { base[a.name] = a.value; alts.push([a.name, [2.5, -3, 0]]); }
    if (a.type === 'field_input') { base[a.name] = a.text; alts.push([a.name, ['/say "hi" {player}', '']]); }
    if (a.type === 'field_checkbox') { base[a.name] = a.checked; alts.push([a.name, [true, false, 'FALSE']]); }
    if (a.type === 'field_dropdown') { base[a.name] = a.options[0][1]; alts.push([a.name, a.options.slice(1).map((o: any) => o[1])]); }
    if (a.type === 'field_mc') { base[a.name] = 'minecraft:stone'; alts.push([a.name, ['none', '$MOD:truc', '#minecraft:logs', undefined]]); }
  }
  const out = [base];
  for (const [k, vals] of alts) for (const v of vals) out.push({ ...base, [k]: v });
  return out;
}
const result: Record<string, string[]> = {};
setModId('testmod');
for (const fn of ALL_FUNCTIONS.filter((f) => f.java)) {
  const def = toBlockly(fn);
  const inputNames = (def.args0 || []).filter((a: any) => a.type === 'input_value').map((a: any) => a.name);
  const inputSets = [{}, Object.fromEntries(inputNames.map((n: string) => [n, { block: { type: 'math_number', fields: { NUM: 7 } } }]))];
  result[fn.id] = [];
  for (const fields of variants(def)) for (const inputs of inputNames.length ? inputSets : [{}]) {
    const block = { type: fn.id, fields, inputs };
    const ws = fn.shape === 'output'
      ? { blocks: { blocks: [{ type: 'ev_player_join', inputs: { DO: { block: { type: 'controls_if', inputs: { IF0: { block } } } } } }] } }
      : { blocks: { blocks: [{ type: 'ev_player_join', inputs: { DO: { block } } }] } };
    try {
      const code = compileWorkspace(ws as any)[0].code;
      if (/bloc (inconnu|non supporté)/.test(code)) problems.push(`${fn.id} : bloc non reconnu par le générateur`);
      result[fn.id].push(code.trim());
    } catch (e: any) {
      problems.push(`${fn.id} : erreur ${e.message} avec ${JSON.stringify(fields)}`);
    }
  }
}

if (process.argv.includes('--update')) {
  mkdirSync('scripts/golden', { recursive: true });
  writeFileSync(GOLDEN, JSON.stringify(result, null, 1) + '\n');
  writeFileSync(GOLDEN_BLOCKLY, blockly);
  console.log(`Référence enregistrée : ${Object.keys(result).length} fonctions.`);
} else if (!existsSync(GOLDEN)) {
  problems.push('Pas de référence : lancez avec --update');
} else {
  if (!existsSync(GOLDEN_BLOCKLY) || readFileSync(GOLDEN_BLOCKLY, 'utf8') !== blockly) {
    problems.push('Blocs visuels différents de la référence (forme, champs ou textes) : si c’est voulu, lancez avec --update');
  }
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, string[]>;
  for (const id of new Set([...Object.keys(golden), ...Object.keys(result)])) {
    if (!golden[id]) { console.log(`+ nouvelle fonction (pas dans la référence) : ${id}`); continue; }
    if (!result[id]) { problems.push(`fonction disparue : ${id}`); continue; }
    if (JSON.stringify(golden[id]) !== JSON.stringify(result[id])) {
      const i = result[id].findIndex((c, k) => c !== golden[id][k]);
      problems.push(`Java différent pour ${id} (cas ${i}) :\n  avant : ${golden[id][i]}\n  après : ${result[id][i]}`);
    }
  }
}

const total = Object.values(result).reduce((s, l) => s + l.length, 0);
if (problems.length) {
  console.error(`✖ ${problems.length} problème(s) :\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`✔ Catalogue OK : ${ALL_FUNCTIONS.length} fonctions, ${total} cas de Java vérifiés.`);
