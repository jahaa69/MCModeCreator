import { useEffect, useState } from 'react';
import { FolderOpen, Download, CheckCircle2, XCircle, Database } from 'lucide-react';
import { useStore } from '../store';
import { api, isDesktop, type GitStatus, type JdkInfo } from '../api';
import { getSupabase, cleanSupabaseUrl } from '../lib/supabase';
import { Btn, Card, Field, TextInput } from '../components/ui';
import { UpdateCard } from '../components/UpdatePanel';
import type { Settings } from '../types';

export default function SettingsPage() {
  const { settings, toast } = useStore();
  const [s, setS] = useState<Settings | null>(settings);
  const [jdks, setJdks] = useState<JdkInfo[]>([]);
  const [git, setGit] = useState<GitStatus | null>(null);
  const [sbOk, setSbOk] = useState<boolean | null>(null);
  useEffect(() => setS(settings), [settings]);
  useEffect(() => { if (isDesktop) { api.listJava().then(setJdks); api.gitStatus().then(setGit); } }, []);
  if (!s) return null;

  const save = async (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    if (isDesktop) useStore.setState({ settings: await api.setSettings(patch) });
    else useStore.setState({ settings: next });
  };
  const testSupabase = async () => {
    const sb = getSupabase(s.supabaseUrl, s.supabaseAnonKey);
    if (!sb) { setSbOk(false); return toast('Renseignez l’URL et la clé.', 'error'); }
    const { error } = await sb.from('mods').select('id').limit(1);
    setSbOk(!error);
    toast(error ? 'Supabase : ' + error.message : 'Connexion Supabase OK', error ? 'error' : 'success');
  };

  return (
    <div className="page settings">
      <h1>Paramètres</h1>
      <UpdateCard />
      <Card title="Dossier de travail">
        <p className="muted small">Chaque mod y est généré comme un vrai projet Gradle (ouvrable dans IntelliJ IDEA). Le dossier est créé automatiquement s’il n’existe pas.</p>
        <div className="row gap-s">
          <TextInput mono value={s.workspaceDir} onChange={(workspaceDir) => save({ workspaceDir })} />
          <Btn icon={<FolderOpen size={15} />} onClick={async () => { const d = await api.pickDir(); if (d) save({ workspaceDir: d }); }}>Choisir</Btn>
          <Btn onClick={async () => { try { await api.openPath(await api.ensureWorkspace()); } catch (e: any) { toast(e.message, 'error'); } }}>Ouvrir</Btn>
        </div>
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

      <Card title="Supabase (bibliothèque communautaire & store)" icon={<Database size={16} />}>
        <p className="small">✅ L’app est déjà connectée au store commun : rien à faire ici. Pour utiliser <b>votre propre</b> serveur à la place :</p>
        <ol className="muted small">
          <li>Créez un projet gratuit sur <a href="#" onClick={(e) => { e.preventDefault(); api.openExternal('https://supabase.com/dashboard'); }}>supabase.com</a>.</li>
          <li>Dans <b>SQL Editor</b>, exécutez le fichier <code>supabase/schema.sql</code> fourni avec l’app (tables, sécurité RLS, stockage des .jar).</li>
          <li>Dans <b>Project Settings → API</b>, copiez l’URL et la clé <b>anon public</b> ci-dessous.</li>
        </ol>
        <Field label="URL du projet"><TextInput mono value={s.supabaseUrl} placeholder="https://xxxx.supabase.co" onChange={(supabaseUrl) => { setSbOk(null); save({ supabaseUrl: cleanSupabaseUrl(supabaseUrl) }); }} /></Field>
        <Field label="Clé anon (publique)"><TextInput mono value={s.supabaseAnonKey} onChange={(supabaseAnonKey) => { setSbOk(null); save({ supabaseAnonKey: supabaseAnonKey.trim() }); }} /></Field>
        <div className="row gap-s">
          <Btn onClick={testSupabase}>Tester la connexion</Btn>
          {sbOk === true && <CheckCircle2 className="ok" size={18} />}
          {sbOk === false && <XCircle className="bad" size={18} />}
        </div>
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
