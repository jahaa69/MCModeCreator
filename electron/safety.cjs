// Petites protections du processus principal (sans dépendance à Electron : testées par scripts/security-test.ts).
const path = require('path');

/** Valeur sûre pour gradle.properties : sur une seule ligne (un retour à la ligne permettrait d'ajouter
 *  un réglage Gradle, ex. org.gradle.jvmargs=-XX:OnOutOfMemoryError=… qui lancerait un programme) */
const propValue = (v) => String(v ?? '').replace(/[\r\n\u2028\u2029\f\v]+/g, ' ').replace(/\\+$/, '').trim();

/** Remplace les valeurs de gradle.properties (clé=valeur) sans jamais ajouter de ligne */
function setProps(text, values) {
  let out = text;
  for (const [k, v] of Object.entries(values)) {
    const re = new RegExp(`^${k}=.*$`, 'm');
    if (re.test(out)) out = out.replace(re, () => `${k}=${propValue(v)}`);
  }
  return out;
}

const MOD_ID_RE = /^[a-z][a-z0-9_]{1,63}$/;

/** Chemin `child` situé à l'intérieur du dossier `dir` (sinon : null) */
function inside(dir, child) {
  const d = path.resolve(dir), c = path.resolve(dir, String(child ?? ''));
  return c === d || c.startsWith(d + path.sep) ? c : null;
}

module.exports = { propValue, setProps, MOD_ID_RE, inside };
