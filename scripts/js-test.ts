// Tests du traducteur JavaScript → Java (mode DEVELOPER).
// Usage : npx tsx scripts/js-test.ts
import { readFileSync } from 'fs';
import { translateJs } from '../src/generator/jsToJava';

const ok = readFileSync('scripts/js-sample.js', 'utf8');
const params = [{ name: 'points', type: 'number' as const }, { name: 'effet', type: 'effect' as const }];
const r = translateJs(ok, params, 'void');
console.log('--- Java traduit ---\n' + r.java + '\n--- méthodes ---\n' + r.methods);
console.log('erreurs (attendu 0) :', r.errors);

const bad: [string, string][] = [
  ['heal(entity, 4', 'syntaxe'],
  ['sendMesage(player, "x");', 'faute de frappe'],
  ['let x = [1, 2];', 'liste'],
  ['x = 3;', 'non déclarée'],
  ['let n = 2; n = "texte";', 'type'],
  ['heal(entity);', 'nombre d’arguments'],
  ['if (3) heal(entity, 1);', 'condition non booléenne'],
  ['let e = entity; heal(e, "beaucoup");', 'texte au lieu de nombre'],
  ['return 5;', 'retour dans action'],
];
let pass = r.errors.length === 0;
for (const [code, what] of bad) {
  const res = translateJs(code, [], 'void');
  console.log(`${res.errors.length ? '✔' : '✖'} ${what} → ${res.errors.map((e) => `ligne ${e.line} : ${e.message}`).join(' | ') || 'AUCUNE ERREUR'}`);
  if (!res.errors.length) pass = false;
}
const cond = translateJs('return health(entity) < 5;', [], 'boolean');
console.log('condition :', cond.java.trim(), cond.errors);
const txt = translateJs('return "Score " + getNumber("score");', [], 'String');
console.log('texte :', txt.java.trim(), txt.errors);
if (cond.errors.length || txt.errors.length) pass = false;
console.log(pass ? '✔ tous les tests passent' : '✖ échec');
process.exit(pass ? 0 : 1);
