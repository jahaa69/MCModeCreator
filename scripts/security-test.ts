// Tests de sécurité (audit U8) : un projet venu du store ou d'un fichier ne doit jamais pouvoir
// injecter du code (Java du mod, réglages Gradle) ni faire écrire / lire hors des dossiers prévus.
// Usage : npx tsx scripts/security-test.ts
import { createRequire } from 'module';
import { compileWorkspace, setCardContext, setModId, setVariables } from '../src/generator/script';
import { generateProject } from '../src/generator';
import { javaComment } from '../src/generator/javaText';
import { sanitizeProject } from '../src/lib/projectSafety';
import { translateJs } from '../src/generator/jsToJava';
import { BUILTIN_PRESETS } from '../src/lib/presets';

const require = createRequire(import.meta.url);
const { setProps, inside, MOD_ID_RE } = require('../electron/safety.cjs');
let fails = 0, count = 0;
const ok = (cond: boolean, what: string) => { count++; if (!cond) { fails++; console.log('✖ ' + what); } };
const EVIL = 'Runtime.getRuntime().exec("calc")';

// 1) champs « liste de choix » piégés dans des blocs
setModId('m'); setVariables([]); setCardContext([]);
const trap = `"); ${EVIL}; ("`;
const ws: any = { blocks: { blocks: [{ type: 'ev_player_jump', inputs: { DO: { block: { type: 'act_weather', fields: { WEATHER: trap }, next: { block: { type: 'act_time', fields: { TIME: trap }, next: { block: { type: 'act_message_text', fields: { TARGET: trap }, inputs: { TEXT: { block: { type: 'val_coord', fields: { AXIS: `X(); ${EVIL}; //`, TARGET: 'player' } } } }, next: { block: { type: 'code_raw', data: JSON.stringify({ lang: 'javascript', text: `x \\u000a ${EVIL}; \\u002a/` }) } } } } } } } } } }] } };
const java = compileWorkspace(ws).map((h) => h.code).join('');
// « Runtime » ne peut apparaître que dans un commentaire // neutralisé (aucune séquence \uXXXX active)
const live = (s: string) => /(^|[^\\])(\\\\)*\\u[0-9a-fA-F]{4}/.test(s);
ok(java.split('\n').every((l) => !l.includes('Runtime') || (l.trim().startsWith('//') && !live(l))), 'champ de bloc piégé : du Java a été injecté\n' + java);

// 2) commentaires Java
for (const s of ['a */ b', 'a \\u002a/ b', 'a \\u000a b', 'a\nb', 'a\u2028b']) {
  const c = javaComment(s);
  ok(!c.includes('*/') && !/[\r\n\u2028]/.test(c) && !/(^|[^\\])(\\\\)*\\u/.test(c), `javaComment(${JSON.stringify(s)}) = ${JSON.stringify(c)}`);
}

// 3) projet complet avec des noms piégés
const base = structuredClone((BUILTIN_PRESETS.find((p) => p.type === 'block')!.element)) as any;
const project: any = {
  id: 'x', name: `Mod */ static { ${EVIL}; } /*`, modId: 'testmod', packageName: 'com.test.testmod', version: '1.0 \\u002a/', description: 'd', author: 'a', license: 'MIT',
  mcVersion: '1.21.1', loader: 'neoforge', loaderVersion: '21.1.268', changelog: [], variables: [],
  elements: [{ ...base, id: 'e1', name: `Bloc */ static { ${EVIL}; } /* \\u002a/`, registryName: 'bloc_piege' }],
};
const gen = generateProject(project);
const javaFiles = gen.files.filter((f) => f.path.endsWith('.java')).map((f) => f.content).join('\n');
ok(!/\*\/ static \{ Runtime/.test(javaFiles) && !javaFiles.split('\n').some((l) => l.includes('u002a') && live(l)),'nom d’élément / de mod piégé : commentaire Java cassé');

// 4) identifiants invalides refusés par le générateur
let refused = false;
try { generateProject({ ...project, modId: 'a"; x' }); } catch { refused = true; }
ok(refused, 'identifiant de mod invalide accepté');
refused = false;
try { generateProject({ ...project, elements: [{ ...project.elements[0], registryName: 'Bloc"+x' }] }); } catch { refused = true; }
ok(refused, 'nom de registre invalide accepté');

// 5) projet importé : textures
const img = 'data:image/png;base64,iVBORw0KGgo=';
const clean = sanitizeProject({ ...project, elements: [{ ...project.elements[0], texture: 'https://evil.example/x.png', data: { topTexture: 'x) ; background:url(https://evil)', frontTexture: img } }] });
ok(!clean.elements[0].texture && !(clean.elements[0].data as any).topTexture && (clean.elements[0].data as any).frontTexture === img, 'textures extérieures non retirées');
refused = false;
try { sanitizeProject({ hello: 1 }); } catch { refused = true; }
ok(refused, 'fichier qui n’est pas un projet accepté');

// 6) gradle.properties : pas de nouvelle ligne
const props = setProps('mod_name=x\nmod_version=1\n', { mod_name: 'Mon mod\norg.gradle.jvmargs=-XX:OnOutOfMemoryError=calc', mod_version: '$& 2' });
ok(!/^org\.gradle\.jvmargs/m.test(props) && props.includes('mod_version=$& 2'), 'gradle.properties : ligne ajoutée\n' + props);

// 7) chemins
ok(inside('C:/ws/mod', 'src/a.java') !== null && inside('C:/ws/mod', '../../evil.txt') === null && inside('C:/ws/mod', 'C:/Windows/x') === null, 'chemin hors du dossier accepté');
ok(MOD_ID_RE.test('mon_mod') && !MOD_ID_RE.test('../x') && !MOD_ID_RE.test('a b'), 'identifiant de mod : contrôle incorrect');

// 8) code JS : boucle sans fin bornée, pas d'accès à Java
const loop = translateJs('while (true) { heal(entity, 1); }', [], 'void');
ok(!loop.errors.length && /< 1000/.test(loop.java), 'while(true) non borné');
for (const bad of ['java.lang.Runtime.getRuntime()', 'Packages.java.io.File', 'eval("x")', 'require("fs")', 'new Function("x")', 'mc.constructor.constructor("x")']) {
  const r = translateJs(`${bad};`, [], 'void');
  ok(r.errors.length > 0, `code JS accepté alors qu'il ne le devrait pas : ${bad}`);
}

console.log(fails ? `✖ ${fails} échec(s) sur ${count}` : `✔ ${count} vérifications de sécurité réussies`);
process.exit(fails ? 1 : 0);
