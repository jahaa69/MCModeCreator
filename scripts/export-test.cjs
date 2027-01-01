// Écrit un projet généré (files.json) sur disque avec le vrai code d'export de l'app, puis peut lancer Gradle.
// Usage : node scripts/export-test.cjs <files.json> <workspaceDir> [gradleTask]
const Module = require('module');
const path = require('path');
const fs = require('fs');
const [filesJson, workspace, task] = process.argv.slice(2);
const userData = path.join(workspace, '..', 'userdata');
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ workspaceDir: workspace }));
const fake = {
  app: { getVersion: () => '0.0.0-test', isPackaged: false, getPath: (n) => (n === 'userData' ? userData : workspace), whenReady: () => new Promise(() => {}), on() {} },
  BrowserWindow: class {}, ipcMain: { handle() {} }, dialog: {}, shell: {},
};
const orig = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? fake : orig.call(this, req, ...rest); };
const core = require('../electron/main.cjs');
(async () => {
  const { meta, files } = JSON.parse(fs.readFileSync(filesJson, 'utf8'));
  const r = await core.exportProject({ meta, files });
  console.log('exporté dans', r.dir);
  if (task) {
    const fam = meta.loader === 'fabric' ? 25 : meta.mcVersion === '1.20.1' ? 17 : 21;
    const res = await core.runGradle({ modId: meta.modId, task, javaMajor: fam });
    process.exit(res.code);
  }
})().catch((e) => { console.error(e); process.exit(1); });
