// Tests du traducteur Python → Java (mode DEVELOPER).
// Usage : npx tsx scripts/py-test.ts
import { readFileSync } from 'fs';
import { translatePython } from '../src/generator/pyToJava';

const params = [{ name: 'points', type: 'number' as const }, { name: 'effet', type: 'effect' as const }];
const r = translatePython(readFileSync('scripts/py-sample.py', 'utf8'), params, 'void');
console.log('--- Java traduit ---\n' + r.java + '\n--- méthodes ---\n' + r.methods);
console.log('erreurs (attendu 0) :', r.errors);
let pass = r.errors.length === 0;

const bad: [string, string][] = [
  ['heal(entity, 4', 'parenthèse non fermée'],
  ['if chance(50)\n    heal(entity, 1)', 'deux-points oublié'],
  ['if chance(50):\nheal(entity, 1)', 'bloc non indenté'],
  ['heal(entity, 1)\n    heal(entity, 2)', 'indentation inattendue'],
  ['sendMesage(player, "x")', 'faute de frappe'],
  ['x = [1, 2]', 'liste'],
  ['import math', 'import'],
  ['n = 2\nn = "texte"', 'type'],
  ['print(inconnu)', 'nom inconnu'],
  ['try:\n    pass\nexcept:\n    pass', 'try'],
  ['points = "beaucoup"', 'paramètre : mauvais type'],
];
for (const [code, what] of bad) {
  const res = translatePython(code, params, 'void');
  console.log(`${res.errors.length ? '✔' : '✖'} ${what} → ${res.errors.map((e) => `ligne ${e.line} : ${e.message}`).join(' | ') || 'AUCUNE ERREUR'}`);
  if (!res.errors.length) pass = false;
}
const cond = translatePython('return health(entity) < 5', [], 'boolean');
console.log('condition :', cond.java.trim(), cond.errors);
const txt = translatePython('s = getNumber("score")\nreturn f"Score {s} !" if s > 0 else "aucun"', [], 'String');
console.log('texte :', txt.java.trim(), txt.errors);
if (cond.errors.length || txt.errors.length) pass = false;
console.log(pass ? '✔ tous les tests passent' : '✖ échec');
process.exit(pass ? 0 : 1);
