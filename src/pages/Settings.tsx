import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useStore } from '../store';
import { api, isDesktop, type GitStatus, type JdkInfo } from '../api';
import { Btn, Card, Field, TextInput } from '../components/ui';
import { UpdateCard } from '../components/UpdatePanel';
import { WorkspacePicker } from '../components/WorkspacePicker';
import type { Settings } from '../types';

export default function SettingsPage() {
  const { settings, toast } = useStore();
  const [s, setS] = useState<Settings | null>(settings);
  const [jdks, setJdks] = useState<JdkInfo[]>([]);
  const [git, setGit] = useState<GitStatus | null>(null);
  useEffect(() => setS(settings), [settings]);
  useEffect(() => { if (isDesktop) { api.listJava().then(setJdks); api.gitStatus().then(setGit); } }, []);
  if (!s) return null;

  const save = async (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    if (isDesktop) useStore.setState({ settings: await api.setSettings(patch) });
    else useStore.setState({ settings: next });
  };

  return (
    <div className="page settings">
      <h1>Paramètres</h1>
      <UpdateCard />
      <Card title="Dossier de travail">
        <p className="muted small">C’est le dossier spécial où l’application fabrique vos mods (un vrai projet Gradle par mod, ouvrable dans IntelliJ IDEA). Il est créé automatiquement. Vos projets eux-mêmes restent enregistrés dans l’application : après un changement de dossier, cliquez simplement sur « Générer » dans le mod.</p>
        <WorkspacePicker value={s.workspaceDir} onChange={(workspaceDir) => save({ workspaceDir })} showOpen />
      </Card>

      <Card title="Java (pour compiler et tester)">
        <p className="muted small">Minecraft 1.20.1 utilise Java 17, Minecraft 1.21.x utilise Java 21, les outils Fabric récents utilisent Java 25. S’il manque, il est téléchargé automatiquement (Eclipse Temurin) au premier test.</p>
        <ul className="checklist">
          {jdks.map((j) => <li key={j.home}>☕ Java {j.major} <span className="muted small mono">({j.version}) {j.home}</span></li>)}
          {!jdks.length && <li className="muted">Aucun Java détecté.</li>}
        </ul>
        <div className="row gap-s">
          {[17, 21, 25].filter((v) => !jdks.some((j) => j.major === v)).map((v) => (
            <Btn key={v} icon={<Download size={14} />} onClick={async () => { try { await api.ensureJava(v); setJdks(await api.listJava()); toast(`Java ${v} installé`, 'success'); } catch (e: any) { toast(e.message, 'error'); } }}>Installer Java {v}</Btn>
          ))}
        </div>
        {[17, 21, 25].map((v) => (
          <Field key={v} label={`Chemin forcé pour Java ${v} (optionnel)`}>
            <TextInput mono value={s.javaPaths?.[v] || ''} placeholder="détection automatique" onChange={(p) => save({ javaPaths: { ...s.javaPaths, [v]: p } })} />
          </Field>
        ))}
      </Card>

      <Card title="GitHub">
        <ul className="checklist">
          <li>{git?.git ? '✅' : '❌'} git installé</li>
          <li>{git?.gh ? `✅ GitHub CLI connecté en tant que ${git.ghUser}` : '⚠️ GitHub CLI non connecté — lancez « gh auth login » dans un terminal'}</li>
        </ul>
        <Field label="…ou un token GitHub (fine-grained, droit Contents + Administration en écriture)" help="Utilisé seulement si la GitHub CLI n’est pas connectée. Stocké localement.">
          <input className="input mono" type="password" value={s.githubToken} onChange={(e) => save({ githubToken: e.target.value.trim() })} />
        </Field>
      </Card>
    </div>
  );
}
