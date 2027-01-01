import { useEffect, useState } from 'react';
import { Plus, FileUp, Sparkles, GraduationCap, Library, Store } from 'lucide-react';
import { useStore } from '../store';
import { FAMILIES, LOADER_INFO, loaderName } from '../lib/versions';
import { ELEMENT_INFO } from '../lib/defaults';
import { BUILTIN_PRESETS } from '../lib/presets';
import { api, isDesktop, type JdkInfo } from '../api';
import { toRegistryName } from '../generator';
import { Badge, Btn, Card, Choice, Field, Modal, TextInput } from '../components/ui';
import type { ElementType, Loader, ModProject } from '../types';
import { JavaWarning } from '../components/JavaWarning';
import { projectCode, type CodeInfo } from '../lib/codeSafety';

export function NewProjectModal({ onClose, template }: { onClose: () => void; template?: 'empty' | 'demo' }) {
  const { createProject, addElement } = useStore();
  const [name, setName] = useState('Mon super mod');
  const [author, setAuthor] = useState('moi');
  const [loader, setLoader] = useState<Loader>('neoforge');
  const [fam, setFam] = useState(FAMILIES[0].id);
  const chooseLoader = (l: Loader) => { setLoader(l); setFam(FAMILIES.find((f) => f.loader === l)!.id); };
  const [tpl, setTpl] = useState<'empty' | 'demo'>(template || 'empty');
  const create = () => {
    const f = FAMILIES.find((x) => x.id === fam)!;
    const modId = toRegistryName(name);
    createProject({ name, author, modId, loader: f.loader, mcVersion: f.mc, loaderVersion: f.defaultLoaderVersion, packageName: `com.${toRegistryName(author) || 'moi'}.${modId}` });
    if (tpl === 'demo') {
      const pick = (type: ElementType, n: string) => BUILTIN_PRESETS.find((p) => p.type === type && p.name === n);
      const demo: [ElementType, string][] = [['block', 'Trampoline'], ['ore', 'Minerai précieux'], ['item', 'Gemme'], ['item', 'Épée de feu'], ['mob', 'Animal passif'], ['biome', 'Forêt enchantée'], ['structure', 'Petite maison'], ['menu', 'Panneau de contrôle'], ['script', 'Message de bienvenue']];
      demo.forEach(([t, n]) => { const p = pick(t, n); if (p) addElement(t, p); });
    }
    onClose();
  };
  return (
    <Modal title="Nouveau mod" onClose={onClose} footer={<><Btn onClick={onClose}>Annuler</Btn><Btn kind="primary" onClick={create} icon={<Sparkles size={15} />}>Créer</Btn></>}>
      <Field label="Nom du mod"><TextInput value={name} onChange={setName} /></Field>
      <p className="muted small mono">identifiant : {toRegistryName(name)}</p>
      <Field label="Votre pseudo"><TextInput value={author} onChange={setAuthor} /></Field>
      <Field label="Type de mod (chargeur) — modifiable plus tard" help="Le chargeur est le programme qui fait tourner les mods dans Minecraft. Vos joueurs devront installer le même (onglet « Jouer »).">
        <div className="family-list">
          {(Object.keys(LOADER_INFO) as Loader[]).map((l) => (
            <button key={l} className={`family ${loader === l ? 'active' : ''}`} onClick={() => chooseLoader(l)} title={LOADER_INFO[l].desc}>
              <strong>{LOADER_INFO[l].emoji} {LOADER_INFO[l].name}</strong>
              <span className="muted small">{LOADER_INFO[l].desc}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Version de Minecraft">
        <div className="family-list">
          {FAMILIES.filter((f) => f.loader === loader).map((f) => (
            <button key={f.id} className={`family ${fam === f.id ? 'active' : ''}`} onClick={() => setFam(f.id)}>
              <strong>{loaderName(f.loader)} {f.mc}</strong>
              <span className="muted small">{f.label.includes('(') ? f.label.split('(')[1].replace(')', '') : `Java ${f.java}`}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Point de départ">
        <Choice value={tpl} onChange={setTpl} options={[
          { value: 'empty', label: 'Mod vide', emoji: '📄' },
          { value: 'demo', label: 'Mod de démonstration (un exemple de chaque type)', emoji: '🎁' },
        ]} />
      </Field>
    </Modal>
  );
}

export default function Home() {
  const { projects, openProject, go, importProject, toast } = useStore();
  const [modal, setModal] = useState<'empty' | 'demo' | null>(null);
  const [jdks, setJdks] = useState<JdkInfo[] | null>(null);
  useEffect(() => { if (isDesktop) api.listJava().then(setJdks).catch(() => {}); }, []);

  const [javaWarn, setJavaWarn] = useState<{ p: ModProject; info: CodeInfo } | null>(null);
  const importFile = async () => {
    try {
      const p = await api.importProjectFile();
      if (!p) return;
      const info = projectCode(p);
      if (info.java.length) return setJavaWarn({ p, info });
      await doImport(p);
    } catch (e: any) { toast(e.message, 'error'); }
  };
  const doImport = async (p: ModProject) => {
    try {
      const copy = await importProject(p, false);
      openProject(copy.id);
      toast('Projet importé', 'success');
    } catch (e: any) { toast(e.message, 'error'); }
  };

  return (
    <div className="page home">
      <section className="hero">
        <div>
          <h1>Créez vos mods Minecraft <span className="grad">sans écrire de code</span></h1>
          <p>Blocs, minerais, créatures, biomes, structures, menus et fonctionnalités : tout se fait en cliquant, en dessinant et en assemblant des blocs de programmation. L’app génère un vrai mod NeoForge, Forge ou Fabric, le teste dans Minecraft et le publie. Envie d’aller plus loin ? Écrivez vos propres cartes en Python, JavaScript ou Java (mode DEVELOPER).</p>
          <div className="row gap-s wrap">
            <Btn kind="primary" icon={<Plus size={18} />} onClick={() => setModal('empty')}>Nouveau mod</Btn>
            <Btn icon={<Sparkles size={18} />} onClick={() => setModal('demo')}>Mod de démonstration</Btn>
            <Btn icon={<GraduationCap size={18} />} onClick={() => go('tutorials')}>Tutoriels pas à pas</Btn>
            {isDesktop && <Btn kind="ghost" icon={<FileUp size={18} />} onClick={importFile}>Importer un projet</Btn>}
          </div>
        </div>
        <div className="hero-art">
          {(Object.keys(ELEMENT_INFO) as ElementType[]).map((t, i) => (
            <span key={t} className="hero-tile" style={{ background: ELEMENT_INFO[t].color + '2a', borderColor: ELEMENT_INFO[t].color + '77', animationDelay: `${i * 0.15}s` }}>{ELEMENT_INFO[t].emoji}</span>
          ))}
        </div>
      </section>

      <div className="home-cols">
        <Card title="Mes mods" actions={<Btn small kind="ghost" icon={<Library size={14} />} onClick={() => go('library')}>Bibliothèque</Btn>}>
          {projects.length === 0 ? <p className="muted">Aucun mod pour l’instant. Créez le premier !</p> : (
            <div className="project-grid">
              {projects.slice(0, 8).map((p) => (
                <button key={p.id} className="project-card" onClick={() => openProject(p.id)}>
                  <div className="pc-icons">
                    {p.icon ? <img src={p.icon} className="pixelated" alt="" /> : p.elements.filter((e) => e.texture).slice(0, 4).map((e) => <img key={e.id} src={e.texture} className="pixelated" alt="" />)}
                    {!p.icon && !p.elements.some((e) => e.texture) && <span>📦</span>}
                  </div>
                  <strong>{p.name}</strong>
                  <span className="muted small">{p.elements.length} éléments · v{p.version}</span>
                  <div className="row gap-xs"><Badge color={LOADER_INFO[p.loader]?.color}>{loaderName(p.loader)}</Badge><Badge color="#66bb6a">{p.mcVersion}</Badge></div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <div className="stack">
          <Card title="Prêt à tester ?">
            <ul className="checklist">
              <li>{isDesktop ? '✅' : '❌'} Application de bureau</li>
              {jdks && FAMILIES.map((f) => f.java).filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                <li key={v}>{jdks.some((j) => j.major === v) ? '✅' : '⬇️'} Java {v} {jdks.some((j) => j.major === v) ? 'installé' : '(téléchargé automatiquement au premier test)'}</li>
              ))}
            </ul>
          </Card>
          <Card title="Communauté" actions={<Btn small kind="ghost" icon={<Store size={14} />} onClick={() => go('store')}>Store</Btn>}>
            <p className="muted small">Publiez vos mods, téléchargez ceux des autres, partagez vos préréglages.</p>
          </Card>
        </div>
      </div>
      {modal && <NewProjectModal template={modal} onClose={() => setModal(null)} />}
      {javaWarn && <JavaWarning what={`Le projet « ${javaWarn.p.name} »`} info={javaWarn.info} confirmLabel="Importer quand même" onCancel={() => setJavaWarn(null)} onConfirm={() => { doImport(javaWarn.p); setJavaWarn(null); }} />}
    </div>
  );
}
