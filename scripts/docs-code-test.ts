// Vérifie que les exemples de la documentation développeur et du tutoriel « carte en code » sont corrects
// dans les 3 langages (traduits sans erreur en JavaScript / Python, sans erreur Java).
// Usage : npx tsx scripts/docs-code-test.ts
import { readFileSync } from 'fs';
import { SYNTAX } from '../src/components/DevDocs';
import { DEV_FUNCTIONS } from '../src/catalog/devapi';
import { exampleIn } from '../src/catalog/devexamples';
import { translateJs } from '../src/generator/jsToJava';
import { translatePython } from '../src/generator/pyToJava';
import { checkJava } from '../src/catalog/devcheck';
import type { CardParam } from '../src/types';

const params: CardParam[] = [{ name: 'points', type: 'number' }, { name: 'force', type: 'number' }];
let fails = 0;
let count = 0;
function check(what: string, lang: 'java' | 'javascript' | 'python', code: string, ret: 'void' | 'boolean' | 'double' | 'String' = 'void') {
  if (code.includes('…') || code.startsWith('// Java : pas de fonction')) return; // fragments volontaires
  count++;
  const errs = lang === 'java' ? checkJava(code, params).filter((e) => e.severity === 'error').map((e) => `ligne ${e.line} : ${e.message}`)
    : (lang === 'python' ? translatePython : translateJs)(code, params, ret).errors.map((e) => `ligne ${e.line} : ${e.message}`);
  if (errs.length) { fails++; console.log(`✖ ${what} [${lang}]\n${code}\n→ ${errs.join(' | ')}\n`); }
}

for (const s of SYNTAX) {
  const ret = /^return/.test(s.java) ? 'boolean' : 'void';
  check(`syntaxe « ${s.title} »`, 'java', s.java, ret);
  check(`syntaxe « ${s.title} »`, 'javascript', s.js, ret);
  check(`syntaxe « ${s.title} »`, 'python', s.py, ret);
}
for (const f of DEV_FUNCTIONS) {
  for (const lang of ['java', 'javascript', 'python'] as const) check(`fonction ${f.name}`, lang, exampleIn(lang, f.example));
}
// Extraits écrits à la main dans DevDocs (C(lang, java, js, py)) : on les retrouve dans le source
const src = readFileSync('src/components/DevDocs.tsx', 'utf8');
for (const m of src.matchAll(/C\(lang, ('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*')\)/g)) {
  const [java, js, py] = [m[1], m[2], m[3]].map((x) => eval(x) as string);
  const ret = /^return health/.test(java) ? 'boolean' : /^return maxHealth/.test(java) ? 'double' : /^return "/.test(java) ? 'String' : 'void';
  if (/^return false;$/.test(java)) continue; // simple mention dans le texte
  check(`DevDocs « ${java.split('\n')[0]} »`, 'java', java, ret);
  check(`DevDocs « ${js.split('\n')[0]} »`, 'javascript', js, ret);
  check(`DevDocs « ${py.split('\n')[0]} »`, 'python', py, ret);
}
// Tutoriel « Ma première carte en code »
const tuto = readFileSync('src/pages/Tutorials.tsx', 'utf8').match(/const CODE_CARD = (`[^`]*`|"(?:[^"\\]|\\.)*");/);
if (!tuto) { fails++; console.log('✖ CODE_CARD introuvable'); } else check('tutoriel carte en code', 'python', eval(tuto[1]));

console.log(fails ? `✖ ${fails} exemple(s) en erreur sur ${count}` : `✔ ${count} exemples corrects`);
process.exit(fails ? 1 : 0);
