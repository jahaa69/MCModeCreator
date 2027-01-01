// Vérifie que les préréglages de cartes DEVELOPER (code) n'ont aucune erreur.
// Usage : npx tsx scripts/preset-code-test.ts
import { BUILTIN_PRESETS } from '../src/lib/presets';
import { translateJs } from '../src/generator/jsToJava';
import { translatePython } from '../src/generator/pyToJava';
import { checkJava } from '../src/catalog/devcheck';
import { cardKindInfo } from '../src/lib/cards';

let ok = true;
for (const p of BUILTIN_PRESETS.filter((x) => x.type === 'card' && (x.element.data as any).mode === 'code')) {
  const d = p.element.data as any;
  const ret = d.kind === 'timer' ? 'boolean' : cardKindInfo(d.kind).java;
  const errs = d.language === 'java' ? checkJava(d.code, d.params).filter((e) => e.severity === 'error')
    : (d.language === 'python' ? translatePython : translateJs)(d.code, d.params, ret).errors;
  console.log(`${errs.length ? '✖' : '✔'} ${p.name} (${d.language})`, errs.length ? JSON.stringify(errs) : '');
  if (errs.length) ok = false;
}
process.exit(ok ? 0 : 1);
