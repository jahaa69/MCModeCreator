// Processus principal Electron : fichiers, MDK Forge/NeoForge, Gradle, Java, Git/GitHub
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const { spawn, execFile } = require('child_process');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const AdmZip = require('adm-zip');
const { buildStructureNbt } = require('./nbt.cjs');

let win;
// Dossier de données isolé (tests / captures)
if (process.env.MCM_USER_DATA) app.setPath('userData', process.env.MCM_USER_DATA);
const DATA = () => app.getPath('userData');
const DIRS = {
  projects: () => path.join(DATA(), 'projects'),
  presets: () => path.join(DATA(), 'presets'),
  cache: () => path.join(DATA(), 'cache'),
  jdks: () => path.join(DATA(), 'jdks'),
};
const SETTINGS_FILE = () => path.join(DATA(), 'settings.json');
/** Mods installés dans .minecraft/mods par l'application (modId → fichiers) */
const INSTALLED_FILE = () => path.join(DATA(), 'installed-mods.json');

// Dossier de travail : un dossier dédié dans le profil, hors de « Documents »
// (les antivirus y bloquent souvent Java, ce qui empêche Gradle de compiler).
const DEFAULT_WORKSPACE = () => path.join(os.homedir(), 'MCModCreator-Workspace');
const OLD_DEFAULT_WORKSPACE = () => path.join(app.getPath('documents'), 'MCModCreator');

const defaultSettings = () => ({
  workspaceDir: DEFAULT_WORKSPACE(),
  githubToken: '',
  javaPaths: {},
  theme: 'dark',
  ramMb: 4096,
});

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}
function log(line, level = 'info') {
  if (!win) console.log(line);
  send('log', { line, level, at: Date.now() });
}

async function ensureDir(d) { await fsp.mkdir(d, { recursive: true }); return d; }
async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}
async function writeJson(file, data) {
  await ensureDir(path.dirname(file));
  await fsp.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}
const safeName = (s) => String(s).replace(/[^a-zA-Z0-9_\-.]/g, '_');

// Réglages que l'utilisateur ne peut pas modifier (la base du store est fixée dans l'application)
const LOCKED_KEYS = ['supabaseUrl', 'supabaseAnonKey'];
const stripLocked = (o) => { const c = { ...o }; for (const k of LOCKED_KEYS) delete c[k]; return c; };

const isEmptyDir = (d) => { try { return fs.readdirSync(d).length === 0; } catch { return true; } };

async function getSettings() {
  const saved = await readJson(SETTINGS_FILE(), {});
  const s = stripLocked({ ...defaultSettings(), ...saved });
  if (!String(s.workspaceDir || '').trim()) s.workspaceDir = DEFAULT_WORKSPACE();
  // Ancien dossier par défaut (Documents) jamais utilisé : on passe au nouveau dossier dédié
  if (!saved.workspaceChosen && path.resolve(s.workspaceDir) === path.resolve(OLD_DEFAULT_WORKSPACE()) && isEmptyDir(s.workspaceDir)) {
    s.workspaceDir = DEFAULT_WORKSPACE();
  }
  return s;
}

// ---------------------------------------------------------------- Téléchargements
async function download(url, dest, label) {
  await ensureDir(path.dirname(dest));
  const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'MCModCreator' } });
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${url}`);
  const total = Number(res.headers.get('content-length')) || 0;
  let done = 0, lastPct = -1;
  const body = Readable.fromWeb(res.body);
  body.on('data', (c) => {
    done += c.length;
    const pct = total ? Math.floor((done / total) * 100) : -1;
    if (pct !== lastPct) { lastPct = pct; send('progress', { label, pct, done, total }); }
  });
  const tmp = dest + '.part';
  await pipeline(body, fs.createWriteStream(tmp));
  await fsp.rename(tmp, dest);
  send('progress', { label, pct: 100, done, total, finished: true });
  return dest;
}

function extractZip(zipFile, outDir, stripTopLevel) {
  const zip = new AdmZip(zipFile);
  const entries = zip.getEntries();
  let prefix = '';
  if (stripTopLevel) {
    const first = entries[0]?.entryName.split('/')[0];
    if (first && entries.every((e) => e.entryName.startsWith(first + '/'))) prefix = first + '/';
  }
  for (const e of entries) {
    const rel = e.entryName.slice(prefix.length);
    if (!rel) continue;
    const target = path.join(outDir, rel);
    if (!target.startsWith(path.resolve(outDir))) continue; // protection zip-slip
    if (e.isDirectory) { fs.mkdirSync(target, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, e.getData());
  }
}

// ---------------------------------------------------------------- Versions (Maven)
async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'MCModCreator' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}
async function fetchVersions() {
  const cacheFile = path.join(DIRS.cache(), 'versions.json');
  try {
    const [neo, forge] = await Promise.all([
      fetchText('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml'),
      fetchText('https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml'),
    ]);
    const list = (xml) => [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]);
    let fabric = [];
    try { fabric = JSON.parse(await fetchText('https://meta.fabricmc.net/v2/versions/loader')).filter((v) => v.stable).map((v) => v.version); } catch { /* hors ligne */ }
    const data = { neoforge: list(neo), forge: list(forge), fabric, fetchedAt: Date.now() };
    await writeJson(cacheFile, data);
    return data;
  } catch (e) {
    const cached = await readJson(cacheFile, null);
    if (cached) return { ...cached, offline: true };
    throw e;
  }
}

// ---------------------------------------------------------------- MDK
function mdkSource(loader, mc, loaderVersion) {
  if (loader === 'fabric') {
    return { key: `fabric-${mc}`, url: `https://github.com/FabricMC/fabric-example-mod/archive/refs/heads/${mc}.zip`, strip: true };
  }
  if (loader === 'neoforge') {
    return { key: `neoforge-${mc}`, url: `https://github.com/NeoForgeMDKs/MDK-${mc}-ModDevGradle/archive/refs/heads/main.zip`, strip: true };
  }
  const full = `${mc}-${loaderVersion}`;
  return { key: `forge-${full}`, url: `https://maven.minecraftforge.net/net/minecraftforge/forge/${full}/forge-${full}-mdk.zip`, strip: false };
}

async function prepareMdk(loader, mc, loaderVersion) {
  const src = mdkSource(loader, mc, loaderVersion);
  const dir = path.join(DIRS.cache(), 'mdk', src.key);
  if (fs.existsSync(path.join(dir, 'build.gradle'))) return dir;
  log(`Téléchargement du MDK ${loader} ${mc}…`);
  const zipFile = path.join(DIRS.cache(), 'mdk', src.key + '.zip');
  await download(src.url, zipFile, `MDK ${loader} ${mc}`);
  await fsp.rm(dir, { recursive: true, force: true });
  extractZip(zipFile, dir, src.strip);
  log(`MDK prêt : ${dir}`);
  return dir;
}

/** Dernière version de Fabric API pour une version de Minecraft (Maven officiel, avec cache) */
async function fabricApiVersion(mc, fallback) {
  const cacheFile = path.join(DIRS.cache(), `fabric-api-${mc}.txt`);
  try {
    const xml = await fetchText('https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/maven-metadata.xml');
    const all = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]).filter((v) => v.endsWith('+' + mc));
    if (all.length) { await ensureDir(DIRS.cache()); await fsp.writeFile(cacheFile, all[all.length - 1]); return all[all.length - 1]; }
  } catch { /* hors ligne */ }
  try { return (await fsp.readFile(cacheFile, 'utf8')).trim(); } catch { return fallback; }
}

const FABRIC_BUILD_GRADLE = `plugins {
	id 'net.fabricmc.fabric-loom-remap' version "\${loom_version}"
}

version = project.mod_version
group = project.maven_group

base {
	archivesName = project.archives_base_name
}

dependencies {
	minecraft "com.mojang:minecraft:\${project.minecraft_version}"
	mappings loom.officialMojangMappings()
	modImplementation "net.fabricmc:fabric-loader:\${project.loader_version}"
	modImplementation "net.fabricmc.fabric-api:fabric-api:\${project.fabric_api_version}"
}

tasks.withType(JavaCompile).configureEach {
	it.options.release = 21
	it.options.encoding = 'UTF-8'
}

java {
	sourceCompatibility = JavaVersion.VERSION_21
	targetCompatibility = JavaVersion.VERSION_21
}
`;

async function copyDir(from, to, skip = () => false) {
  await ensureDir(to);
  for (const ent of await fsp.readdir(from, { withFileTypes: true })) {
    const a = path.join(from, ent.name), b = path.join(to, ent.name);
    if (skip(a, ent)) continue;
    if (ent.isDirectory()) await copyDir(a, b, skip);
    else await fsp.copyFile(a, b);
  }
}

const { setProps, MOD_ID_RE, inside } = require('./safety.cjs');

async function projectDirFor(modId) {
  const s = await getSettings();
  await ensureDir(s.workspaceDir);
  return path.join(s.workspaceDir, safeName(modId));
}

/** Crée le dossier de travail (Documents/MCModCreator par défaut) s'il n'existe pas */
async function ensureWorkspace() {
  const s = await getSettings();
  try { await ensureDir(s.workspaceDir); } catch (e) { log(`Impossible de créer le dossier ${s.workspaceDir} : ${e.message}`, 'error'); }
  return s.workspaceDir;
}

// ---------------------------------------------------------------- Jouer : installeurs des loaders, dossier .minecraft
function minecraftDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), '.minecraft');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'minecraft');
  return path.join(os.homedir(), '.minecraft');
}

async function launcherStatus() {
  const dir = minecraftDir();
  const versionsDir = path.join(dir, 'versions');
  let installed = [];
  try { installed = await fsp.readdir(versionsDir); } catch { /* aucun */ }
  let mods = [];
  try { mods = (await fsp.readdir(path.join(dir, 'mods'))).filter((f) => f.endsWith('.jar')); } catch { /* aucun */ }
  return { dir, hasLauncher: fs.existsSync(path.join(dir, 'launcher_profiles.json')) || fs.existsSync(path.join(dir, 'launcher_profiles_microsoft_store.json')), installed, mods };
}

/** Télécharge l'installeur officiel du loader (Forge / NeoForge / Fabric) */
async function loaderInstaller(loader, mc, loaderVersion) {
  const dir = path.join(DIRS.cache(), 'installers');
  if (loader === 'fabric') {
    const list = JSON.parse(await fetchText('https://meta.fabricmc.net/v2/versions/installer'));
    const v = (list.find((x) => x.stable) || list[0]).version;
    const file = path.join(dir, `fabric-installer-${v}.jar`);
    if (!fs.existsSync(file)) await download(`https://maven.fabricmc.net/net/fabricmc/fabric-installer/${v}/fabric-installer-${v}.jar`, file, 'Installeur Fabric');
    return file;
  }
  if (loader === 'neoforge') {
    const file = path.join(dir, `neoforge-${loaderVersion}-installer.jar`);
    if (!fs.existsSync(file)) await download(`https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`, file, 'Installeur NeoForge');
    return file;
  }
  const full = `${mc}-${loaderVersion}`;
  const file = path.join(dir, `forge-${full}-installer.jar`);
  if (!fs.existsSync(file)) await download(`https://maven.minecraftforge.net/net/minecraftforge/forge/${full}/forge-${full}-installer.jar`, file, 'Installeur Forge');
  return file;
}

/**
 * Installe le loader dans le Minecraft officiel.
 * mode 'auto' : installation silencieuse (profil ajouté au launcher) ; 'gui' : ouvre l'installeur officiel.
 */
async function installLoader({ loader, mc, loaderVersion, mode }) {
  const jar = await loaderInstaller(loader, mc, loaderVersion);
  const javaHome = await ensureJava(21);
  const java = path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
  const mcDir = minecraftDir();
  if (mode === 'gui') {
    log(`▶ Ouverture de l'installeur ${loader}…`, 'cmd');
    spawn(java, ['-jar', jar], { cwd: path.dirname(jar), detached: true, stdio: 'ignore', windowsHide: false }).unref();
    return { opened: true, jar };
  }
  if (!fs.existsSync(mcDir)) throw new Error("Minecraft n'est pas installé : installez le launcher officiel et lancez-le une fois, puis réessayez.");
  const args = loader === 'fabric'
    ? ['-jar', jar, 'client', '-dir', mcDir, '-mcversion', mc, '-loader', loaderVersion]
    : ['-jar', jar, '--installClient', mcDir];
  log(`▶ Installation de ${loader} ${loaderVersion} pour Minecraft ${mc}…`, 'cmd');
  const code = await new Promise((resolve) => {
    const proc = spawn(java, args, { cwd: path.dirname(jar), windowsHide: true });
    const pump = (buf) => buf.toString().split(/\r?\n/).filter(Boolean).forEach((l) => log(l));
    proc.stdout.on('data', pump);
    proc.stderr.on('data', pump);
    proc.on('error', () => resolve(-1));
    proc.on('close', resolve);
  });
  if (code !== 0) throw new Error(`L'installation automatique a échoué (code ${code}). Utilisez « Ouvrir l'installeur » et suivez les étapes.`);
  log(`✔ ${loader} installé : choisissez le profil « ${loader} ${mc} » dans le launcher Minecraft.`, 'success');
  return { installed: true };
}

/** Copie le .jar du mod (et Fabric API si besoin) dans .minecraft/mods */
async function installModJar({ modId, loader, mcVersion, fabricApiVersion: apiFallback }) {
  const libs = path.join(await projectDirFor(modId), 'build', 'libs');
  let jars = [];
  try { jars = (await fsp.readdir(libs)).filter((f) => f.endsWith('.jar') && !/-(sources|javadoc|dev)\.jar$/.test(f)); } catch { /* aucun */ }
  if (!jars.length) throw new Error("Aucun .jar : cliquez d'abord sur « Compiler .jar ».");
  if (!MOD_ID_RE.test(String(modId || ''))) throw new Error('Identifiant du mod invalide.');
  const mods = await ensureDir(path.join(minecraftDir(), 'mods'));
  const newest = (await Promise.all(jars.map(async (f) => ({ f, t: (await fsp.stat(path.join(libs, f))).mtimeMs })))).sort((a, b) => b.t - a.t)[0].f;
  // retire les anciennes versions de CE mod : uniquement les fichiers installés par l'application
  // (avant : tout « <modid>-*.jar » était supprimé → un mod « create » effaçait le vrai mod Create du joueur)
  const registry = await readJson(INSTALLED_FILE(), {});
  for (const old of registry[modId] || []) {
    const f = inside(mods, old);
    if (f && old !== newest && old.endsWith('.jar')) await fsp.rm(f, { force: true });
  }
  await fsp.copyFile(path.join(libs, newest), path.join(mods, newest));
  registry[modId] = [newest];
  await writeJson(INSTALLED_FILE(), registry);
  const copied = [newest];
  if (loader === 'fabric' && !(await fsp.readdir(mods)).some((f) => f.startsWith('fabric-api-'))) {
    const v = await fabricApiVersion(mcVersion, apiFallback || '0.116.19+1.21.1');
    await download(`https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/${v}/fabric-api-${v}.jar`, path.join(mods, `fabric-api-${v}.jar`), 'Fabric API');
    copied.push(`fabric-api-${v}.jar`);
  }
  log(`✔ Copié dans ${mods} : ${copied.join(', ')}`, 'success');
  return { mods, copied };
}

/**
 * Exporte un projet : prépare le MDK de la bonne version puis écrit les fichiers générés.
 * files: [{ path, content, encoding: 'utf8'|'base64'|'nbt' }]
 */
async function exportProject({ meta, files }) {
  if (!MOD_ID_RE.test(String(meta?.modId || ''))) throw new Error('Identifiant du mod invalide.');
  const dir = await projectDirFor(meta.modId);
  const markerFile = path.join(dir, '.mcmodcreator.json');
  const marker = await readJson(markerFile, null);
  const sig = `${meta.loader}|${meta.mcVersion}|${meta.loaderVersion}`;
  if (!marker || marker.sig !== sig) {
    const mdk = await prepareMdk(meta.loader, meta.mcVersion, meta.loaderVersion);
    log(marker ? `Changement de version détecté (${marker.sig} → ${sig}) : mise à jour des fichiers de build…` : 'Création du projet Gradle…');
    // On copie tout sauf les sources d'exemple ; on conserve .git, run/ et les mondes de test
    await copyDir(mdk, dir, (p) => {
      const rel = path.relative(mdk, p).replace(/\\/g, '/');
      if (meta.loader === 'fabric' && (rel === 'src' || rel.startsWith('src/'))) return true;
      return rel === 'src/main/java' || rel.startsWith('src/main/java/') || rel === '.git' || rel.startsWith('.github');
    });
  }
  // Fabric : build.gradle simplifié (une seule source), nom du projet, versions
  if (meta.loader === 'fabric') {
    await fsp.writeFile(path.join(dir, 'build.gradle'), FABRIC_BUILD_GRADLE, 'utf8');
    const settingsFile = path.join(dir, 'settings.gradle');
    if (fs.existsSync(settingsFile)) {
      const txt = await fsp.readFile(settingsFile, 'utf8');
      await fsp.writeFile(settingsFile, txt.replace(/rootProject\.name\s*=.*$/m, `rootProject.name = '${meta.modId}'`), 'utf8');
    }
    const api = await fabricApiVersion(meta.mcVersion, meta.fabricApiVersion || '0.116.19+1.21.1');
    const propsFile = path.join(dir, 'gradle.properties');
    let props = fs.existsSync(propsFile) ? await fsp.readFile(propsFile, 'utf8') : '';
    const values = { minecraft_version: meta.mcVersion, loader_version: meta.loaderVersion, fabric_api_version: api, mod_version: meta.version, maven_group: meta.packageName, archives_base_name: meta.modId };
    for (const [k, v] of Object.entries(values)) {
      const re = new RegExp(`^${k}=.*$`, 'm');
      props = re.test(props) ? props.replace(re, `${k}=${v}`) : props + `\n${k}=${v}`;
    }
    await fsp.writeFile(propsFile, props.replace(/^org\.gradle\.configuration-cache=.*$/m, 'org.gradle.configuration-cache=false'), 'utf8');
  }
  // Les MDK Forge écrivent « examplemod » en dur dans build.gradle : on le réécrit depuis le MDK à chaque export
  if (meta.loader === 'forge') {
    const mdk = await prepareMdk(meta.loader, meta.mcVersion, meta.loaderVersion);
    for (const name of ['build.gradle', 'settings.gradle']) {
      if (!fs.existsSync(path.join(mdk, name))) continue;
      let text = await fsp.readFile(path.join(mdk, name), 'utf8');
      text = text.replaceAll('com.example.examplemod', meta.packageName).replaceAll('examplemod', meta.modId);
      if (name === 'build.gradle') text = text.replace(/^version = .*$/m, `version = '${meta.version}'`);
      await fsp.writeFile(path.join(dir, name), text, 'utf8');
    }
  }
  // gradle.properties
  const propsFile = path.join(dir, 'gradle.properties');
  if (fs.existsSync(propsFile)) {
    const values = {
      mod_id: meta.modId, mod_name: meta.name, mod_version: meta.version, mod_group_id: meta.packageName,
      mod_authors: meta.author || 'Unknown', mod_description: (meta.description || '').replace(/\n/g, ' '), mod_license: meta.license || 'All Rights Reserved',
    };
    if (meta.loader === 'neoforge') values.neo_version = meta.loaderVersion; else values.forge_version = meta.loaderVersion;
    await fsp.writeFile(propsFile, setProps(await fsp.readFile(propsFile, 'utf8'), values), 'utf8');
  }
  // Nettoyage des dossiers générés
  for (const sub of ['src/main/java', 'src/main/resources/assets', 'src/main/resources/data']) {
    await fsp.rm(path.join(dir, sub), { recursive: true, force: true });
  }
  for (const f of files) {
    // un fichier ne peut pas sortir du dossier du projet (« ../ »)
    const target = inside(dir, String(f.path || ''));
    if (!target || target === path.resolve(dir)) throw new Error(`Chemin de fichier refusé : ${f.path}`);
    await ensureDir(path.dirname(target));
    if (f.encoding === 'base64') await fsp.writeFile(target, Buffer.from(f.content, 'base64'));
    else if (f.encoding === 'nbt') await fsp.writeFile(target, buildStructureNbt(f.content));
    else await fsp.writeFile(target, f.content, 'utf8');
  }
  await writeJson(markerFile, { sig, exportedAt: new Date().toISOString(), project: meta.id });
  log(`✔ ${files.length} fichiers générés dans ${dir}`, 'success');
  return { dir };
}

// ---------------------------------------------------------------- Java
function readJavaRelease(home) {
  try {
    const txt = fs.readFileSync(path.join(home, 'release'), 'utf8');
    const m = txt.match(/JAVA_VERSION="([^"]+)"/);
    if (!m) return null;
    const v = m[1];
    const major = v.startsWith('1.') ? Number(v.split('.')[1]) : Number(v.split(/[.+]/)[0]);
    return { home, version: v, major };
  } catch { return null; }
}
function detectJdks() {
  const roots = [
    'C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Java', 'C:/Program Files/Microsoft', 'C:/Program Files/Zulu',
    'C:/Program Files/Amazon Corretto', 'C:/Program Files/BellSoft', DIRS.jdks(),
    path.join(os.homedir(), '.jdks'), '/usr/lib/jvm', '/Library/Java/JavaVirtualMachines',
  ];
  const found = new Map();
  const tryHome = (h) => { const r = readJavaRelease(h); if (r && !found.has(r.home)) found.set(r.home, r); };
  if (process.env.JAVA_HOME) tryHome(process.env.JAVA_HOME);
  for (const root of roots) {
    try {
      for (const d of fs.readdirSync(root)) {
        tryHome(path.join(root, d));
        tryHome(path.join(root, d, 'Contents', 'Home'));
      }
    } catch { /* absent */ }
  }
  return [...found.values()].sort((a, b) => b.major - a.major);
}
async function ensureJava(major) {
  const s = await getSettings();
  if (s.javaPaths?.[major] && readJavaRelease(s.javaPaths[major])) return s.javaPaths[major];
  const jdk = detectJdks().find((j) => j.major === major);
  if (jdk) return jdk.home;
  log(`Java ${major} introuvable : téléchargement automatique (Eclipse Temurin)…`);
  const plat = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  if (plat !== 'windows') throw new Error(`Installez Java ${major} puis indiquez son chemin dans les paramètres.`);
  const url = `https://api.adoptium.net/v3/binary/latest/${major}/ga/${plat}/${arch}/jdk/hotspot/normal/eclipse`;
  const zip = path.join(DIRS.cache(), `jdk-${major}.zip`);
  await download(url, zip, `Java ${major}`);
  const out = path.join(DIRS.jdks(), `temurin-${major}`);
  await fsp.rm(out, { recursive: true, force: true });
  extractZip(zip, out, true);
  await fsp.rm(zip, { force: true });
  log(`✔ Java ${major} installé dans ${out}`, 'success');
  return out;
}

// ---------------------------------------------------------------- Gradle
function withJava(javaHome) {
  const env = { ...process.env, JAVA_HOME: javaHome };
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
  env[key] = path.join(javaHome, 'bin') + path.delimiter + (env[key] || '');
  return env;
}
let gradleProc = null;
// Mode DEVELOPER : une erreur de compilation dans le code d'une carte est ramenée à sa ligne
// (le générateur place « // >>> mcm-code card=… name="…" » juste avant le code de l'utilisateur)
const JAVAC_FR = [
  [/cannot find symbol/i, 'nom inconnu (faute de frappe ? fonction ou variable qui n’existe pas ?)'],
  [/';' expected/i, 'il manque un point-virgule « ; » en fin de ligne'],
  [/'\)' expected/i, 'il manque une parenthèse fermante « ) »'],
  [/reached end of file while parsing|'}' expected/i, 'il manque une accolade fermante « } »'],
  [/incompatible types/i, 'types incompatibles (ex. un texte là où il faut un nombre)'],
  [/missing return statement/i, 'il manque un « return » (la carte doit renvoyer une valeur)'],
  [/unreachable statement/i, 'ligne jamais exécutée (elle est après un return)'],
  [/might not have been initialized/i, 'variable utilisée avant de lui donner une valeur'],
  [/already defined/i, 'nom déjà utilisé'],
  [/effectively final/i, 'une variable modifiée ailleurs ne peut pas servir dans later(…) : copiez-la d’abord (let copie = x;) et utilisez la copie'],
  [/not a statement/i, 'cette ligne ne fait rien (instruction invalide)'],
];
function cardCodeError(line) {
  const m = /^(.*ModCards\.java):(\d+): (?:error|erreur) ?: (.*)$/.exec(line);
  if (!m) return null;
  try {
    const lines = fs.readFileSync(m[1], 'utf8').split(/\r?\n/);
    const at = Number(m[2]) - 1;
    // JavaScript traduit : chaque instruction Java commence par /*@ligne JS*/
    let jsLine = null;
    for (let i = at; i >= 0 && i >= at - 5000; i--) {
      const js = /\/\*@(\d+)\*\//.exec(lines[i] || '');
      if (js && jsLine === null) jsLine = Number(js[1]);
      if (i === at) continue;
      const mk = /\/\/ >>> mcm-code card=\S+ name=(".*")$/.exec(lines[i].trim());
      if (mk) {
        const fr = JAVAC_FR.find(([re]) => re.test(m[3]));
        return `⚠ Carte « ${JSON.parse(mk[1])} », ligne ${jsLine ?? at - i} de votre code : ${fr ? fr[1] : m[3]}`;
      }
      if (/^\s*static final class Script_|^\s*public static /.test(lines[i])) break;
    }
  } catch { /* fichier illisible : on garde le message d'origine */ }
  return null;
}
const GRADLE_TASKS = new Set(['build', 'runClient', 'compileJava']);
async function runGradle({ modId, task, javaMajor }) {
  if (!GRADLE_TASKS.has(task)) throw new Error(`Tâche Gradle refusée : ${task}`);
  if (!MOD_ID_RE.test(String(modId || ''))) throw new Error('Identifiant du mod invalide.');
  if (gradleProc) throw new Error('Une tâche Gradle est déjà en cours.');
  const dir = await projectDirFor(modId);
  if (!fs.existsSync(path.join(dir, 'build.gradle'))) throw new Error("Projet non généré : cliquez d'abord sur « Générer ».");
  const javaHome = await ensureJava(javaMajor);
  const isWin = process.platform === 'win32';
  // chemin complet : certains environnements désactivent la recherche dans le dossier courant
  const script = path.join(dir, isWin ? 'gradlew.bat' : 'gradlew');
  if (!isWin) await fsp.chmod(script, 0o755).catch(() => {});
  const extra = ['--console=plain'];
  log(`▶ gradlew ${task}  (Java ${javaMajor} : ${javaHome})`, 'cmd');
  return new Promise((resolve) => {
    gradleProc = spawn(isWin ? `"${script}" ${task} ${extra.join(' ')}` : script, isWin ? [] : [task, ...extra], {
      cwd: dir,
      shell: isWin,
      env: withJava(javaHome),
      windowsHide: true,
    });
    // Java n'a pas le droit d'écrire dans le dossier (souvent l'antivirus qui protège « Documents »)
    let writeBlocked = false;
    const pump = (level) => (buf) => buf.toString().split(/\r?\n/).filter(Boolean).forEach((l) => {
      if (/Cannot create directory|AccessDeniedException|Access is denied|Accès refusé/i.test(l)) writeBlocked = true;
      log(l, level);
      const card = cardCodeError(l);
      if (card) log(card, 'error');
    });
    gradleProc.stdout.on('data', pump('info'));
    gradleProc.stderr.on('data', pump('error'));
    gradleProc.on('close', (code) => {
      gradleProc = null;
      log(code === 0 ? `✔ Tâche ${task} terminée` : `✖ Tâche ${task} terminée avec le code ${code}`, code === 0 ? 'success' : 'error');
      if (code !== 0 && writeBlocked) {
        log(`⚠ Java n'a pas le droit d'écrire dans ${dir}. C'est presque toujours l'antivirus qui protège le dossier « Documents » ` +
          `(Windows : « Accès contrôlé aux dossiers » ; Avast/AVG : « Bouclier anti-ransomware »).`, 'error');
        log(`→ Solution simple : Paramètres → Dossier de travail → choisissez un dossier hors de « Documents » (par ex. C:\\MCModCreator), puis cliquez sur Générer et relancez.`, 'error');
      }
      send('gradle:exit', { task, code });
      resolve({ code });
    });
  });
}
function stopGradle() {
  if (!gradleProc) return false;
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(gradleProc.pid), '/T', '/F']);
  else gradleProc.kill('SIGTERM');
  return true;
}

// ---------------------------------------------------------------- Git / GitHub
function run(cmd, args, cwd) {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, windowsHide: true, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err?.code ?? 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}
async function gitStatus() {
  const git = await run('git', ['--version']);
  const gh = await run('gh', ['auth', 'status']);
  const user = gh.ok ? (await run('gh', ['api', 'user', '--jq', '.login'])).stdout.trim() : '';
  return { git: git.ok, gh: gh.ok, ghUser: user, ghInstalled: !(gh.stderr.includes('not recognized') || gh.code === 'ENOENT') };
}
async function gitPush({ modId, repoName, visibility, message, description }) {
  const dir = await projectDirFor(modId);
  if (!fs.existsSync(dir)) throw new Error("Projet non généré : cliquez d'abord sur « Générer ».");
  const step = async (cmd, args, allowFail = false) => {
    log(`$ ${cmd} ${args.join(' ')}`, 'cmd');
    const r = await run(cmd, args, dir);
    (r.stdout + r.stderr).split(/\r?\n/).filter(Boolean).forEach((l) => log(l));
    if (!r.ok && !allowFail) throw new Error(r.stderr || `Échec : ${cmd} ${args.join(' ')}`);
    return r;
  };
  if (!fs.existsSync(path.join(dir, '.git'))) {
    await step('git', ['init', '-b', 'main']);
  }
  const gi = path.join(dir, '.gitignore');
  if (!fs.existsSync(gi)) await fsp.writeFile(gi, 'build/\n.gradle/\nrun/\nruns/\nrun-data/\n.idea/\nout/\n*.iml\n');
  await step('git', ['add', '-A']);
  const hasUser = (await run('git', ['config', 'user.email'], dir)).stdout.trim();
  if (!hasUser) { await step('git', ['config', 'user.email', 'mcmodcreator@users.noreply.github.com']); await step('git', ['config', 'user.name', 'MC Mod Creator']); }
  await step('git', ['commit', '-m', message || 'Mise à jour du mod'], true);
  const remote = await run('git', ['remote', 'get-url', 'origin'], dir);
  const s = await getSettings();
  if (remote.ok) {
    await step('git', ['push', '-u', 'origin', 'HEAD']);
    return { url: remote.stdout.trim().replace(/\.git$/, '') };
  }
  const gh = await run('gh', ['auth', 'status']);
  if (gh.ok) {
    await step('gh', ['repo', 'create', repoName, visibility === 'public' ? '--public' : '--private', '--source', '.', '--remote', 'origin', '--push', '--description', description || 'Mod Minecraft créé avec MC Mod Creator']);
    const url = (await run('gh', ['repo', 'view', '--json', 'url', '--jq', '.url'], dir)).stdout.trim();
    return { url };
  }
  if (s.githubToken) {
    const headers = { Authorization: `Bearer ${s.githubToken}`, 'User-Agent': 'MCModCreator', Accept: 'application/vnd.github+json' };
    const me = await (await fetch('https://api.github.com/user', { headers })).json();
    const res = await fetch('https://api.github.com/user/repos', { method: 'POST', headers, body: JSON.stringify({ name: repoName, private: visibility !== 'public', description }) });
    const repo = await res.json();
    if (!res.ok && !String(repo.errors?.[0]?.message || '').includes('already exists')) throw new Error(repo.message || 'Création du dépôt impossible');
    await step('git', ['remote', 'add', 'origin', `https://github.com/${me.login}/${repoName}.git`]);
    const authed = `https://x-access-token:${s.githubToken}@github.com/${me.login}/${repoName}.git`;
    log(`$ git push ${me.login}/${repoName}`, 'cmd');
    const r = await run('git', ['push', '-u', authed, 'HEAD:main'], dir);
    if (!r.ok) throw new Error(r.stderr.replaceAll(s.githubToken, '***'));
    return { url: `https://github.com/${me.login}/${repoName}` };
  }
  throw new Error('Aucune authentification GitHub : lancez « gh auth login » ou ajoutez un token dans les paramètres.');
}

// ---------------------------------------------------------------- IPC
function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (err) { log(String(err.message || err), 'error'); return { ok: false, error: String(err.message || err) }; }
  });
}

function registerIpc() {
  handle('settings:get', getSettings);
  handle('settings:set', async (patch) => {
    patch = stripLocked(patch || {});
    if (patch.workspaceDir !== undefined) {
      patch.workspaceDir = String(patch.workspaceDir).trim();
      patch.workspaceChosen = true;
    }
    const s = { ...(await getSettings()), ...patch };
    await writeJson(SETTINGS_FILE(), s);
    if (patch.workspaceDir) await ensureDir(s.workspaceDir).catch(() => {});
    return s;
  });
  handle('workspace:ensure', ensureWorkspace);
  handle('workspace:default', async () => DEFAULT_WORKSPACE());
  handle('play:status', launcherStatus);
  handle('play:installLoader', installLoader);
  handle('play:installMod', installModJar);
  handle('play:openMinecraftDir', async (sub) => { const d = path.join(minecraftDir(), sub || ''); await ensureDir(d); return shell.openPath(d); });

  handle('projects:list', async () => {
    await ensureDir(DIRS.projects());
    const files = (await fsp.readdir(DIRS.projects())).filter((f) => f.endsWith('.json'));
    const out = [];
    for (const f of files) { const p = await readJson(path.join(DIRS.projects(), f), null); if (p) out.push(p); }
    return out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  });
  handle('projects:save', async (p) => { await writeJson(path.join(DIRS.projects(), safeName(p.id) + '.json'), p); return true; });
  handle('projects:delete', async (id) => { await fsp.rm(path.join(DIRS.projects(), safeName(id) + '.json'), { force: true }); return true; });
  handle('projects:exportFile', async (p) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: `${p.modId}.mcmod.json`, filters: [{ name: 'Projet MC Mod Creator', extensions: ['json'] }] });
    if (r.canceled) return null;
    await writeJson(r.filePath, p); return r.filePath;
  });
  handle('projects:importFile', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Projet MC Mod Creator', extensions: ['json'] }] });
    if (r.canceled) return null;
    return readJson(r.filePaths[0], null);
  });

  handle('presets:list', async () => {
    await ensureDir(DIRS.presets());
    const out = [];
    for (const f of (await fsp.readdir(DIRS.presets())).filter((x) => x.endsWith('.json'))) {
      const p = await readJson(path.join(DIRS.presets(), f), null); if (p) out.push(p);
    }
    return out;
  });
  handle('presets:save', async (p) => { await writeJson(path.join(DIRS.presets(), safeName(p.id) + '.json'), p); return true; });
  handle('presets:delete', async (id) => { await fsp.rm(path.join(DIRS.presets(), safeName(id) + '.json'), { force: true }); return true; });

  handle('versions:fetch', fetchVersions);
  handle('mod:export', exportProject);
  handle('mod:dir', projectDirFor);
  handle('mod:jars', async (modId) => {
    const libs = path.join(await projectDirFor(modId), 'build', 'libs');
    try {
      return (await fsp.readdir(libs)).filter((f) => f.endsWith('.jar') && !/-(sources|javadoc)\.jar$/.test(f)).map((f) => path.join(libs, f));
    } catch { return []; }
  });
  // seulement un .jar du dossier de travail (publication d'un mod)
  handle('file:readBase64', async (p) => {
    const ws = (await getSettings()).workspaceDir;
    const f = inside(ws, String(p || ''));
    if (!f || !f.toLowerCase().endsWith('.jar')) throw new Error('Lecture de fichier refusée.');
    return (await fsp.readFile(f)).toString('base64');
  });
  handle('gradle:run', runGradle);
  handle('gradle:stop', stopGradle);
  handle('java:list', async () => detectJdks());
  handle('java:ensure', ensureJava);
  handle('git:status', gitStatus);
  handle('git:push', gitPush);
  // seulement un dossier (jamais un programme)
  handle('shell:open', async (p) => {
    const st = await fsp.stat(String(p || '')).catch(() => null);
    if (!st?.isDirectory()) throw new Error('Ouverture refusée : ce n’est pas un dossier.');
    return shell.openPath(String(p));
  });
  handle('shell:external', async (url) => { if (/^https?:\/\//.test(url)) await shell.openExternal(url); return true; });
  handle('dialog:dir', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  handle('dialog:image', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png'] }] });
    if (r.canceled) return null;
    return 'data:image/png;base64,' + (await fsp.readFile(r.filePaths[0])).toString('base64');
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1100, minHeight: 700,
    backgroundColor: '#14161c',
    title: 'MC Mod Creator',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    const dev = process.env.VITE_DEV_SERVER_URL;
    if ((dev && url.startsWith(dev)) || (!dev && url.startsWith('file:'))) return;
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  // Mode capture (développement) : MCM_SHOTS=dossier, MCM_SHOT_SCRIPT=fichier JSON [{name, js, wait}]
  if (process.env.MCM_SHOTS) {
    win.webContents.once('did-finish-load', async () => {
      const steps = JSON.parse(fs.readFileSync(process.env.MCM_SHOT_SCRIPT, 'utf8'));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(1500);
      for (const st of steps) {
        try { if (st.js) await win.webContents.executeJavaScript(st.js); } catch (e) { console.log('JS error', st.name, e.message); }
        // vraies touches clavier : [{keyCode:'Space', modifiers:['control']}, {text:'hea'}]
        if (st.click) { // vrai clic souris au centre d'un élément (sélecteur CSS)
          const r = await win.webContents.executeJavaScript(`(()=>{const b=document.querySelector(${JSON.stringify(st.click)})?.getBoundingClientRect(); return b && {x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2)}})()`);
          if (r) { win.focus(); win.webContents.focus(); for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: r.x, y: r.y, button: 'left', clickCount: 1 }); }
        }
        for (const k of st.keys || []) {
          await wait(150);
          if (k.text) for (const ch of k.text) win.webContents.sendInputEvent({ type: 'char', keyCode: ch });
          else for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: k.keyCode, modifiers: k.modifiers || [] });
        }
        await wait(st.wait || 700);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(process.env.MCM_SHOTS, st.name + '.png'), img.toPNG());
      }
      app.quit();
    });
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) console.log('[renderer]', message); });
  }
}

// ---------------------------------------------------------------- Mises à jour de l'application (releases GitHub)
// La version portable ne peut pas se remplacer elle-même : on lui indique seulement qu'une version existe.
const isPortable = !!process.env.PORTABLE_EXECUTABLE_DIR;
let updater = null;
let updateState = { status: 'idle', current: app.getVersion(), portable: isPortable };
function setUpdate(patch) {
  updateState = { ...updateState, ...patch };
  send('update:state', updateState);
}
function initUpdater() {
  if (!app.isPackaged) { setUpdate({ status: 'dev' }); return; }
  try { updater = require('electron-updater').autoUpdater; } catch (e) { setUpdate({ status: 'error', error: e.message }); return; }
  updater.autoDownload = !isPortable;
  updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => setUpdate({ status: 'checking', error: undefined }));
  updater.on('update-not-available', () => setUpdate({ status: 'latest' }));
  updater.on('update-available', (i) => setUpdate({ status: isPortable ? 'available' : 'downloading', version: i.version, percent: 0 }));
  updater.on('download-progress', (p) => setUpdate({ status: 'downloading', percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => { setUpdate({ status: 'ready', version: i.version }); log(`✔ Mise à jour ${i.version} prête : elle s'installera à la fermeture de l'application.`, 'success'); });
  updater.on('error', (e) => setUpdate({ status: 'error', error: String(e?.message || e).split('\n')[0] }));
  checkUpdate();
  setInterval(checkUpdate, 4 * 60 * 60 * 1000);
}
async function checkUpdate() {
  if (!updater) return updateState;
  try { await updater.checkForUpdates(); } catch (e) { setUpdate({ status: 'error', error: String(e?.message || e).split('\n')[0] }); }
  return updateState;
}

app.whenReady().then(() => {
  registerIpc();
  handle('update:state', async () => updateState);
  handle('update:check', checkUpdate);
  handle('update:install', async () => { if (updater && updateState.status === 'ready') setImmediate(() => updater.quitAndInstall(false, true)); return true; });
  handle('update:openPage', async () => shell.openExternal('https://github.com/jahaa69/MCModeCreator/releases/latest'));
  setTimeout(initUpdater, 3000);
  ensureWorkspace();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { stopGradle(); if (process.platform !== 'darwin') app.quit(); });

// Exporté pour les scripts de test (scripts/export-test.cjs)
module.exports = { exportProject, prepareMdk, ensureJava, detectJdks, runGradle, fetchVersions };
