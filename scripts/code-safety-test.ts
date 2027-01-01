// Détection du « Java libre » (badge du store, avertissements). Usage : npx tsx scripts/code-safety-test.ts
import { elementsCode, codeCounts } from '../src/lib/codeSafety';
const card = (name: string, language: string, code: string, mode = 'code') => ({ id: name, type: 'card', name, registryName: name, data: { mode, language, code, label: name } }) as any;
const info = elementsCode([
  card('blocs', 'java', 'heal(entity, 1);', 'blocks'),
  card('vide', 'java', '   '),
  card('py', 'python', 'heal(player, 2)'),
  card('js', 'javascript', 'heal(player, 2);'),
  card('java simple', 'java', 'heal(entity, 4);'),
  card('java système', 'java', 'log("Runtime dans un texte");\nRuntime.getRuntime().exec("calc");\nnew java.io.File("x").delete();'),
  { id: 'b', type: 'block', name: 'bloc', data: {} } as any,
]);
const counts = codeCounts(info);
console.log(JSON.stringify(info, null, 1), counts);
const ok = info.java.join() === 'java simple,java système' && info.scripts.join() === 'py,js'
  && info.system.map((s) => s.line).join() === '2,3' && counts.code_java === 2 && counts.code_script === 2 && counts.code_system === 2;
console.log(ok ? '✔ détection correcte' : '✖ échec');
process.exit(ok ? 0 : 1);
