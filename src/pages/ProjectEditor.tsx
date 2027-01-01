import { useEffect, useMemo, useState } from 'react';
import { Gamepad2, Plus, Play, Hammer, GitFork as Github, UploadCloud, FolderOpen, Settings, Square, Wand2, GitBranch, ArrowUpCircle, Search, Undo2 } from 'lucide-react';
import { useStore, presetTexture } from '../store';
import type { ElementType, ModProject, Preset } from '../types';
import { ELEMENT_INFO } from '../lib/defaults';
import { BUILTIN_PRESETS } from '../lib/presets';
import { FAMILIES, LOADER_INFO, familyOf, loaderName, loaderVersionsFor, bumpVersion, allMcVersions, type RemoteVersions } from '../lib/versions';
import { generateProject, toRegistryName, validateProject } from '../generator';
import { api, isDesktop, type GitStatus } from '../api';
import { getSupabase, publishMod, currentUser } from '../lib/supabase';
import { Badge, Btn, Choice, Empty, Field, Grid, Modal, Select, TextArea, TextInput, Toggle } from '../components/ui';
import ElementEditor from '../components/ElementEditor';
import PlayModal from '../components/PlayModal';
import { projectCode } from '../lib/codeSafety';

const ORDER: ElementType[] = ['block', 'ore', 'machine', 'item', 'recipe', 'mob', 'loot', 'biome', 'structure', 'menu', 'script', 'card'];

export default function ProjectEditor() {
  const { current: p, selectedElementId, selectElement } = useStore();
  const [adding, setAdding] = useState<ElementType | 'any' | null>(null);
  const [modal, setModal] = useState<'settings' | 'git' | 'publish' | 'play' | null>(null);
  if (!p) return <Empty icon="📦" title="Aucun projet ouvert" text="Créez ou ouvrez un mod depuis l’accueil." />;
  const el = p.elements.find((e) => e.id === selectedElementId);

  return (
    <div className="project">
      <ProjectToolbar p={p} onModal={setModal} />
      <div className="project-main">
        <aside className="elements">
          <Btn kind="primary" icon={<Plus size={16} />} onClick={() => setAdding('any')}>Ajouter un élément</Btn>
          {ORDER.map((type) => {
            const list = p.elements.filter((e) => e.type === type);
            const info = ELEMENT_INFO[type];
            return (
              <div className="el-group" key={type}>
                <div className="el-group-head">
                  <span>{info.emoji} {info.plural}</span>
                  <button className="icon-btn small" title={`Ajouter : ${info.label}`} onClick={() => setAdding(type)}><Plus size={14} /></button>
                </div>
                {list.map((e) => (
                  <button key={e.id} className={`el-item ${e.id === selectedElementId ? 'active' : ''}`} onClick={() => selectElement(e.id)}>
                    {e.texture ? <img src={e.texture} className="pixelated" alt="" /> : <span className="el-emoji">{info.emoji}</span>}
                    <span className="el-name">{e.name}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </aside>
        <main className="element-area">
          {el ? <ElementEditor key={el.id} el={el} project={p} /> : (
            <Empty icon="✨" title="Commencez votre mod" text="Ajoutez un bloc, un minerai, une créature, un biome… Chaque élément se configure avec des formulaires, un éditeur de texture et des blocs de programmation."
              action={<Btn kind="primary" icon={<Plus size={16} />} onClick={() => setAdding('any')}>Ajouter un élément</Btn>} />
          )}
        </main>
      </div>
      {adding && <AddElementModal type={adding} onClose={() => setAdding(null)} />}
      {modal === 'settings' && <ModSettingsModal p={p} onClose={() => setModal(null)} />}
      {modal === 'git' && <GitModal p={p} onClose={() => setModal(null)} />}
      {modal === 'publish' && <PublishModal p={p} onClose={() => setModal(null)} />}
      {modal === 'play' && <PlayModal p={p} onClose={() => setModal(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Barre d'outils
export async function exportCurrent(p: ModProject) {
  const { log, toast } = useStore.getState();
  const { files, warnings } = generateProject(p);
  warnings.forEach((w) => log('⚠ ' + w, 'warn'));
  const { elements, ...meta } = p;
  const r = await api.exportMod({ ...meta, elements: undefined }, files);
  toast(`Mod généré (${files.length} fichiers)`, 'success');
  return r.dir;
}

function ProjectToolbar({ p, onModal }: { p: ModProject; onModal: (m: 'settings' | 'git' | 'publish' | 'play') => void }) {
  const { busy, setBusy, toast, setConsole, log, saveCurrent, dirty } = useStore();
  const fam = familyOf(p.loader, p.mcVersion);
  const errors = useMemo(() => validateProject(p), [p]);
  const [running, setRunning] = useState<string | null>(null);

  useEffect(() => api.on('gradle:exit', () => setRunning(null)), []);

  const run = async (label: string, fn: () => Promise<void>) => {
    if (errors.length) { toast(errors[0], 'error'); return; }
    if (!isDesktop) { toast('Disponible dans l’application de bureau', 'error'); return; }
    setBusy(label);
    try { await saveCurrent(); await fn(); } catch (e: any) { toast(e.message, 'error'); log('✖ ' + e.message, 'error'); } finally { setBusy(null); }
  };
  const generate = () => run('Génération…', async () => { setConsole(true); await exportCurrent(p); });
  const gradle = (task: string, label: string) => run(label, async () => {
    setConsole(true);
    await exportCurrent(p);
    setRunning(task);
    log(task === 'runClient'
      ? '🎮 Lancement de Minecraft de test. Le premier lancement télécharge Minecraft et peut prendre plusieurs minutes.'
      : '🔨 Compilation du .jar…', 'info');
    api.runGradle(p.modId, task, fam!.gradleJava || fam!.java).then(async (r) => {
      setRunning(null);
      if (task === 'build' && r.code === 0) {
        const jars = await api.modJars(p.modId);
        if (jars[0]) { toast('Mod compilé : ' + jars[0].split(/[\\/]/).pop(), 'success'); log('📦 ' + jars[0], 'success'); }
      }
    }).catch((e) => { setRunning(null); toast(e.message, 'error'); });
  });

  return (
    <div className="toolbar">
      <div className="tb-title">
        {p.icon ? <img src={p.icon} className="pixelated tb-icon" alt="" /> : <span className="tb-icon">📦</span>}
        <div>
          <h2>{p.name}{dirty && <span className="dirty" title="Enregistrement…">●</span>}</h2>
          <div className="tb-sub">
            <Badge>v{p.version}</Badge>
            <Badge color={LOADER_INFO[p.loader]?.color}>{loaderName(p.loader)} {p.loaderVersion}</Badge>
            <Badge color="#66bb6a">MC {p.mcVersion}</Badge>
            {errors.length > 0 && <span className="tb-error" title={errors.join('\n')}>⚠ {errors.length} problème(s)</span>}
          </div>
        </div>
      </div>
      <div className="tb-actions">
        <Btn icon={<Settings size={16} />} onClick={() => onModal('settings')} title="Nom, version, Minecraft, Forge / NeoForge / Fabric, mises à jour">Mod & versions</Btn>
        <Btn icon={<Wand2 size={16} />} onClick={generate} disabled={!!busy}>Générer</Btn>
        {running ? (
          <Btn kind="danger" icon={<Square size={16} />} onClick={() => api.stopGradle()}>Arrêter {running === 'runClient' ? 'le test' : 'la compilation'}</Btn>
        ) : (
          <>
            <Btn kind="success" icon={<Play size={16} />} onClick={() => gradle('runClient', 'Lancement…')} disabled={!!busy} title="Génère le mod et lance un Minecraft de test">Tester</Btn>
            <Btn icon={<Hammer size={16} />} onClick={() => gradle('build', 'Compilation…')} disabled={!!busy} title="Produit le fichier .jar à installer">Compiler .jar</Btn>
          </>
        )}
        <Btn icon={<Gamepad2 size={16} />} onClick={() => onModal('play')} title="Installer Forge / NeoForge / Fabric et votre mod dans votre vrai Minecraft">Jouer</Btn>
        <Btn icon={<FolderOpen size={16} />} onClick={async () => { try { await api.openPath(await api.modDir(p.modId)); } catch (e: any) { toast(e.message, 'error'); } }} title="Ouvrir le dossier du projet" />
        <Btn icon={<Github size={16} />} onClick={() => onModal('git')}>GitHub</Btn>
        <Btn kind="primary" icon={<UploadCloud size={16} />} onClick={() => onModal('publish')}>Publier</Btn>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Ajout d'élément
function AddElementModal({ type, onClose }: { type: ElementType | 'any'; onClose: () => void }) {
  const { addElement, presets, toast } = useStore();
  const [chosen, setChosen] = useState<ElementType | null>(type === 'any' ? null : type);
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const all: Preset[] = [...BUILTIN_PRESETS, ...presets];
  const list = all.filter((pr) => pr.type === chosen && (!q || (pr.name + pr.description).toLowerCase().includes(q.toLowerCase())));
  const thumbs = useMemo(() => Object.fromEntries(list.map((pr) => [pr.id, pr.element.texture || (pr.textureGen ? presetTexture(pr) : undefined)])), [chosen, presets.length, q]);

  const create = (preset?: Preset) => {
    addElement(chosen!, preset, name.trim() || undefined);
    toast(`${ELEMENT_INFO[chosen!].label} ajouté${preset ? ' depuis « ' + preset.name + ' »' : ''}`, 'success');
    onClose();
  };

  return (
    <Modal title={chosen ? `Nouveau : ${ELEMENT_INFO[chosen].label}` : 'Que voulez-vous créer ?'} onClose={onClose} wide>
      {!chosen ? (
        <div className="type-grid">
          {ORDER.map((t) => (
            <button key={t} className="type-card" style={{ borderColor: ELEMENT_INFO[t].color + '88' }} onClick={() => setChosen(t)}>
              <span className="type-emoji">{ELEMENT_INFO[t].emoji}</span>
              <strong>{ELEMENT_INFO[t].label}</strong>
              <span className="muted small">{ELEMENT_INFO[t].description}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="row gap-s">
            <Field label="Nom (optionnel)"><TextInput value={name} onChange={setName} placeholder={`ex : ${chosen === 'block' ? 'Bloc de rubis' : chosen === 'mob' ? 'Lapin des neiges' : 'Mon élément'}`} /></Field>
            <Field label="Chercher un préréglage"><div className="search"><Search size={14} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} /></div></Field>
          </div>
          <div className="preset-grid">
            <button className="preset-card blank" onClick={() => create()}>
              <span className="preset-thumb">➕</span>
              <strong>Vide</strong>
              <span className="muted small">Partir des réglages par défaut</span>
            </button>
            {list.map((pr) => (
              <button key={pr.id} className="preset-card" onClick={() => create(pr)}>
                <span className="preset-thumb">{thumbs[pr.id] ? <img src={thumbs[pr.id]} className="pixelated" alt="" /> : ELEMENT_INFO[pr.type].emoji}</span>
                <strong>{pr.name}</strong>
                <span className="muted small">{pr.description}</span>
                {!pr.builtin && <Badge color="#ab47bc">{pr.author ? 'communauté' : 'mon préréglage'}</Badge>}
              </button>
            ))}
          </div>
          {type === 'any' && <Btn small kind="ghost" onClick={() => setChosen(null)}>← Autre type</Btn>}
        </>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- Paramètres & versions
function ModSettingsModal({ p, onClose }: { p: ModProject; onClose: () => void }) {
  const { updateProject, toast } = useStore();
  const [remote, setRemote] = useState<RemoteVersions | null>(null);
  const [notes, setNotes] = useState('');
  const fam = familyOf(p.loader, p.mcVersion);
  useEffect(() => { if (isDesktop) api.fetchVersions().then(setRemote).catch(() => {}); }, []);
  const loaderVersions = loaderVersionsFor(remote, p.loader, p.mcVersion);
  const unsupported = allMcVersions(remote).filter((v) => !FAMILIES.some((f) => f.mc === v)).slice(0, 12);

  const switchFamily = (id: string) => {
    const f = FAMILIES.find((x) => x.id === id)!;
    const versions = loaderVersionsFor(remote, f.loader, f.mc);
    updateProject({ loader: f.loader, mcVersion: f.mc, loaderVersion: versions[0] || f.defaultLoaderVersion });
    toast(`Cible changée : ${f.label}. Cliquez sur « Générer » : le projet Gradle sera mis à jour automatiquement.`, 'info');
  };
  const release = (part: 'major' | 'minor' | 'patch') => {
    const version = bumpVersion(p.version, part);
    updateProject({ version, changelog: [{ version, from: p.version, date: new Date().toISOString().slice(0, 10), notes: notes || 'Mise à jour', mcVersion: p.mcVersion, loader: p.loader }, ...p.changelog] });
    setNotes('');
    toast(`Nouvelle version ${version}`, 'success');
  };
  // Annule la dernière montée de version (erreur de clic, mauvais type de version…)
  const last = p.changelog[0]?.version === p.version ? p.changelog[0] : undefined;
  const previous = last ? (last.from ?? p.changelog[1]?.version ?? '1.0.0') : undefined;
  const undoRelease = () => {
    if (!last || !previous) return;
    updateProject({ version: previous, changelog: p.changelog.slice(1) });
    setNotes(last.notes === 'Mise à jour' ? '' : last.notes);
    toast(`Version ${last.version} annulée : retour à ${previous}`, 'info');
  };
  // Correction manuelle (n'importe quelle version, plus haute ou plus basse)
  const [manual, setManual] = useState(p.version);
  useEffect(() => setManual(p.version), [p.version]);
  const manualOk = /^\d+(\.\d+){0,3}([-+][0-9A-Za-z.-]+)?$/.test(manual.trim());
  const applyManual = () => {
    const v = manual.trim();
    if (!manualOk || v === p.version) return;
    // si la version actuelle vient d'une montée, on corrige cette entrée au lieu d'en ajouter une
    updateProject({ version: v, changelog: last ? [{ ...last, version: v }, ...p.changelog.slice(1)] : p.changelog });
    toast(`Version corrigée : ${p.version} → ${v}`, 'success');
  };
  const pickIcon = async () => { const icon = isDesktop ? await api.pickImage() : null; if (icon) updateProject({ icon }); };

  return (
    <Modal title="Mod & versions" onClose={onClose} wide>
      <div className="settings-cols">
        <div>
          <h4>Informations</h4>
          <div className="row gap-s">
            <button className="icon-pick" onClick={pickIcon} title="Choisir une icône (PNG)">{p.icon ? <img src={p.icon} className="pixelated" alt="" /> : '📦'}</button>
            <Field label="Nom du mod"><TextInput value={p.name} onChange={(name) => updateProject({ name })} /></Field>
          </div>
          <Grid>
            <Field label="Identifiant (modid)" help="Minuscules, sans espace. Ne le changez plus après publication."><TextInput mono value={p.modId} onChange={(v) => updateProject({ modId: toRegistryName(v) })} /></Field>
            <Field label="Package Java"><TextInput mono value={p.packageName} onChange={(packageName) => updateProject({ packageName: packageName.toLowerCase() })} /></Field>
            <Field label="Auteur"><TextInput value={p.author} onChange={(author) => updateProject({ author })} /></Field>
            <Field label="Licence"><Select value={p.license} onChange={(license) => updateProject({ license })} options={['MIT', 'All Rights Reserved', 'GPL-3.0', 'LGPL-3.0', 'Apache-2.0', 'CC0-1.0'].map((v) => ({ value: v, label: v }))} /></Field>
          </Grid>
          <Field label="Description"><TextArea value={p.description} onChange={(description) => updateProject({ description })} rows={3} /></Field>
          <Field label="Tags (séparés par des virgules)"><TextInput value={(p.tags || []).join(', ')} onChange={(v) => updateProject({ tags: v.split(',').map((s) => s.trim()).filter(Boolean) })} /></Field>
        </div>
        <div>
          <h4><GitBranch size={15} /> Version de Minecraft & loader</h4>
          <div className="family-list">
            {FAMILIES.map((f) => (
              <button key={f.id} className={`family ${fam?.id === f.id ? 'active' : ''}`} onClick={() => switchFamily(f.id)}>
                <strong>{LOADER_INFO[f.loader].emoji} {loaderName(f.loader)} {f.mc}</strong>
                <span className="muted small">Java {f.java}{f.label.includes('(') ? ' · ' + f.label.split('(')[1].replace(')', '') : ''}</span>
              </button>
            ))}
          </div>
          <Field label={`Version de ${loaderName(p.loader)}`} help="Liste lue en direct depuis les dépôts officiels">
            <Select value={p.loaderVersion} onChange={(loaderVersion) => updateProject({ loaderVersion })}
              options={(loaderVersions.length ? loaderVersions : [p.loaderVersion]).slice(0, 60).map((v, i) => ({ value: v, label: v + (i === 0 ? ' (dernière)' : '') }))} />
          </Field>
          {remote?.offline && <p className="muted small">Hors ligne : liste en cache.</p>}
          {unsupported.length > 0 && (
            <p className="muted small">Pas encore supportées par le générateur : {unsupported.join(', ')}. Les nouvelles versions s’ajoutent dans <code>src/generator/family.ts</code>.</p>
          )}
          <h4><ArrowUpCircle size={15} /> Publier une nouvelle version du mod</h4>
          <p className="muted small">Version actuelle : <strong>{p.version}</strong></p>
          <Field label="Notes de version"><TextArea value={notes} onChange={setNotes} rows={2} placeholder="Nouveau minerai, correction du golem…" /></Field>
          <div className="row gap-s">
            <Btn small onClick={() => release('patch')}>Correctif → {bumpVersion(p.version, 'patch')}</Btn>
            <Btn small onClick={() => release('minor')}>Nouveautés → {bumpVersion(p.version, 'minor')}</Btn>
            <Btn small onClick={() => release('major')}>Majeure → {bumpVersion(p.version, 'major')}</Btn>
          </div>
          <h4><Undo2 size={15} /> Je me suis trompé</h4>
          {last && previous && (
            <p className="row gap-s">
              <Btn small kind="danger" icon={<Undo2 size={13} />} onClick={undoRelease}>Annuler la version {last.version} (revenir à {previous})</Btn>
            </p>
          )}
          <Field label="Corriger la version à la main" help="Vous pouvez mettre une version plus haute ou plus basse, par ex. 1.2.0. Format : chiffres séparés par des points.">
            <div className="row gap-s">
              <TextInput mono value={manual} onChange={setManual} />
              <Btn small onClick={applyManual} disabled={!manualOk || manual.trim() === p.version}>Appliquer</Btn>
            </div>
          </Field>
          {!manualOk && <p className="small" style={{ color: '#ff8a80' }}>Format invalide : utilisez des chiffres séparés par des points (ex. 1.0.3).</p>}
          {p.remoteId && <p className="muted small">Déjà publié dans le store ? Après correction, cliquez sur « Publier » : la fiche du store prendra la nouvelle version.</p>}
          {p.changelog.length > 0 && (
            <ul className="changelog">
              {p.changelog.slice(0, 6).map((c, i) => <li key={i}><Badge>v{c.version}</Badge> <span className="muted small">{c.date} · {c.loader} {c.mcVersion}</span> — {c.notes}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- GitHub
function GitModal({ p, onClose }: { p: ModProject; onClose: () => void }) {
  const { updateProject, toast, setConsole, saveCurrent } = useStore();
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [repo, setRepo] = useState(p.github?.repo || p.modId.replace(/_/g, '-'));
  const [visibility, setVisibility] = useState<'public' | 'private'>(p.github?.visibility || 'private');
  const [msg, setMsg] = useState(`Version ${p.version}`);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isDesktop) api.gitStatus().then(setStatus).catch(() => {}); }, []);

  const push = async () => {
    setBusy(true); setConsole(true);
    try {
      await saveCurrent();
      await exportCurrent(p);
      const r = await api.gitPush({ modId: p.modId, repoName: repo, visibility, message: msg, description: p.description });
      updateProject({ github: { repo, visibility, url: r.url } });
      toast('Envoyé sur GitHub ✔', 'success');
      onClose();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal title="Envoyer sur GitHub" onClose={onClose} footer={<><Btn onClick={onClose}>Annuler</Btn><Btn kind="primary" icon={<Github size={15} />} onClick={push} disabled={busy}>{busy ? 'Envoi…' : 'git push'}</Btn></>}>
      <div className="git-status">
        <span>{status?.git ? '✅' : '❌'} git</span>
        <span>{status?.gh ? `✅ GitHub CLI connecté (${status.ghUser})` : status?.ghInstalled === false ? '❌ GitHub CLI non installé' : '⚠️ GitHub CLI non connecté'}</span>
      </div>
      {status && !status.gh && (
        <p className="muted small">Connectez-vous une fois avec <code>gh auth login</code> dans un terminal, ou ajoutez un token GitHub (droit « repo ») dans les Paramètres.</p>
      )}
      {p.github?.url ? (
        <p>Dépôt lié : <a href="#" onClick={(e) => { e.preventDefault(); api.openExternal(p.github!.url!); }}>{p.github.url}</a> — un nouveau commit sera poussé.</p>
      ) : (
        <>
          <Field label="Nom du dépôt"><TextInput mono value={repo} onChange={(v) => setRepo(v.replace(/[^A-Za-z0-9_.-]/g, '-'))} /></Field>
          <Field label="Visibilité">
            <Choice value={visibility} onChange={setVisibility} options={[{ value: 'private', label: 'Privé', emoji: '🔒' }, { value: 'public', label: 'Public', emoji: '🌍' }]} />
          </Field>
        </>
      )}
      <Field label="Message du commit"><TextInput value={msg} onChange={setMsg} /></Field>
      <p className="muted small">Le dépôt contient le code source Gradle complet et <code>mcmodcreator/project.json</code> pour réimporter le projet dans l’app.</p>
    </Modal>
  );
}

// ---------------------------------------------------------------- Publication (store Supabase)
function PublishModal({ p, onClose }: { p: ModProject; onClose: () => void }) {
  const { settings, updateProject, toast, go, saveCurrent } = useStore();
  const sb = getSupabase();
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [changelog, setChangelog] = useState(p.changelog[0]?.version === p.version ? p.changelog[0].notes : '');
  const [withJar, setWithJar] = useState(true);
  const [jars, setJars] = useState<string[]>([]);
  const [user, setUser] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isDesktop) api.modJars(p.modId).then(setJars).catch(() => {});
    if (sb) currentUser(sb).then((u) => setUser(u?.email ?? null)); else setUser(null);
  }, []);

  const publish = async () => {
    setBusy(true);
    try {
      let jarBase64: string | undefined;
      const jar = jars.find((j) => j.includes(p.version)) || jars[0];
      if (withJar && jar) jarBase64 = await api.readBase64(jar);
      const id = await publishMod(sb, p, { visibility, changelog, jarBase64, jarName: jar?.split(/[\\/]/).pop() });
      updateProject({ remoteId: id });
      await saveCurrent();
      toast(p.remoteId ? `Mise à jour v${p.version} publiée` : 'Mod publié dans le store 🎉', 'success');
      onClose();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal title={p.remoteId ? `Publier la mise à jour v${p.version}` : 'Publier dans le store'} onClose={onClose}
      footer={<><Btn onClick={onClose}>Annuler</Btn><Btn kind="primary" icon={<UploadCloud size={15} />} disabled={busy || !user} onClick={publish}>{busy ? 'Publication…' : 'Publier'}</Btn></>}>
      {user === null && <p className="warn-box">Vous n’êtes pas connecté. <a href="#" onClick={(e) => { e.preventDefault(); onClose(); go('store'); }}>Se connecter dans le Store</a></p>}
      {user && <p className="muted small">Connecté : {user}</p>}
      <Field label="Visibilité">
        <Choice value={visibility} onChange={setVisibility} options={[{ value: 'public', label: 'Public (tout le monde)', emoji: '🌍' }, { value: 'private', label: 'Privé (moi seulement)', emoji: '🔒' }]} />
      </Field>
      <Field label="Quoi de neuf ?"><TextArea value={changelog} onChange={setChangelog} rows={3} /></Field>
      <Field label={jars.length ? `Joindre le .jar compilé (${jars[0].split(/[\\/]/).pop()})` : 'Aucun .jar compilé (utilisez « Compiler .jar » pour en joindre un)'}>
        <Toggle value={withJar && jars.length > 0} onChange={setWithJar} />
      </Field>
      <p className="muted small">Le projet complet est envoyé : les autres pourront le télécharger, le jouer ou le retravailler (copie dans leur bibliothèque).</p>
      {(() => {
        const code = projectCode(p);
        if (!code.java.length) return code.scripts.length ? <p className="muted small">💻 {code.scripts.length} carte(s) en Python / JavaScript : limitées aux fonctions de l’application, elles seront affichées comme « code sûr ».</p> : null;
        return (
          <div className="warn-box">
            <b>☕ Ce mod contient du Java libre</b> ({code.java.map((n) => `« ${n} »`).join(', ')}). Il sera marqué « ☕ Java libre » dans le store et les joueurs verront un avertissement avant de le télécharger.
            {code.system.length > 0 && <> Du code « système » (fichiers, réseau…) a été repéré : {code.system.slice(0, 3).map((s) => `« ${s.card} » ligne ${s.line}`).join(', ')}.</>}
            {' '}Astuce : le Python et le JavaScript ne déclenchent pas cet avertissement.
          </div>
        );
      })()}
    </Modal>
  );
}

