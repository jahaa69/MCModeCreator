import { useEffect, useState } from 'react';
import { LogIn, LogOut, UploadCloud, Trash2, History } from 'lucide-react';
import { useStore } from '../store';
import { getSupabase, listMods, listVersions, deleteRemoteMod, type RemoteMod, type RemoteVersion } from '../lib/supabase';
import { Badge, Btn, Card, Empty, Field, Modal, Tabs, TextInput } from '../components/ui';
import { Community } from './Library';
import { cmpVersion } from '../lib/versions';
import { api, isDesktop } from '../api';
import { WorkspacePicker } from '../components/WorkspacePicker';

export default function StorePage() {
  const { settings, go } = useStore();
  const sb = getSupabase();
  const [tab, setTab] = useState<'browse' | 'mine'>('browse');
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setEmail(s?.user?.email ?? null));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  return (
    <div className="page">
      <div className="row between">
        <h1>Store</h1>
        <Account email={email} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'browse', label: '🛒 Parcourir' }, { id: 'mine', label: '📤 Mes publications' }]} />
      {tab === 'browse' && <Community />}
      {tab === 'mine' && (email ? <MyPublications /> : <Empty icon="🔐" title="Connectez-vous" text="pour publier et gérer vos mods" />)}
    </div>
  );
}

function Account({ email }: { email: string | null }) {
  const { settings, toast } = useStore();
  const sb = getSupabase()!;
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState('');
  const [pass, setPass] = useState('');
  const [username, setUsername] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [workspace, setWorkspace] = useState(settings?.workspaceDir || '');
  useEffect(() => { if (settings?.workspaceDir && !workspace) setWorkspace(settings.workspaceDir); }, [settings?.workspaceDir]);
  if (email) return <div className="row gap-s"><span className="muted small">Connecté</span><Btn small icon={<LogOut size={14} />} onClick={() => sb.auth.signOut()}>Déconnexion</Btn></div>;
  const submit = async () => {
    const r = mode === 'in' ? await sb.auth.signInWithPassword({ email: mail, password: pass }) : await sb.auth.signUp({ email: mail, password: pass, options: { data: { username: username.trim() || 'anonyme' } } });
    if (r.error) return toast(r.error.message, 'error');
    if (mode === 'up' && isDesktop && workspace.trim() && workspace.trim() !== settings?.workspaceDir) {
      useStore.setState({ settings: await api.setSettings({ workspaceDir: workspace.trim() }) });
    }
    toast(mode === 'in' ? 'Connecté' : 'Compte créé — vérifiez vos e-mails si la confirmation est activée', 'success');
    setOpen(false);
  };
  return (
    <>
      <Btn kind="primary" icon={<LogIn size={15} />} onClick={() => setOpen(true)}>Se connecter</Btn>
      {open && (
        <Modal title={mode === 'in' ? 'Connexion' : 'Créer un compte'} onClose={() => setOpen(false)} footer={<><Btn kind="ghost" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Créer un compte' : 'J’ai déjà un compte'}</Btn><Btn kind="primary" onClick={submit}>Valider</Btn></>}>
          <Field label="E-mail"><TextInput value={mail} onChange={setMail} /></Field>
          {mode === 'up' && <Field label="Pseudo public" help="Affiché comme auteur de vos mods (votre e-mail reste privé)"><TextInput value={username} onChange={setUsername} /></Field>}
          {mode === 'up' && isDesktop && (
            <Field label="Dossier de travail" help="Le dossier spécial où l’application fabrique vos mods. Gardez celui proposé si vous ne savez pas. Modifiable plus tard dans les Paramètres.">
              <WorkspacePicker value={workspace} onChange={setWorkspace} />
            </Field>
          )}
          <Field label="Mot de passe"><input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>
        </Modal>
      )}
    </>
  );
}

function MyPublications() {
  const { settings, projects, openProject, toast } = useStore();
  const sb = getSupabase()!;
  const [mods, setMods] = useState<RemoteMod[] | null>(null);
  const [history, setHistory] = useState<{ mod: RemoteMod; versions: RemoteVersion[] } | null>(null);
  const load = () => listMods(sb, { mine: true }).then(setMods).catch((e) => toast(e.message, 'error'));
  useEffect(() => { load(); }, []);
  if (!mods) return <p className="muted">Chargement…</p>;
  if (!mods.length) return <Empty icon="📤" title="Rien de publié" text="Ouvrez un mod puis cliquez sur « Publier »." />;
  return (
    <div className="lib-list">
      {mods.map((m) => {
        const local = projects.find((p) => p.remoteId === m.id);
        const needsUpdate = local && cmpVersion(local.version, m.version) > 0;
        return (
          <Card key={m.id} title={<>{m.name} <Badge>v{m.version}</Badge> <Badge color={m.visibility === 'public' ? '#66bb6a' : '#9e9e9e'}>{m.visibility === 'public' ? 'public' : 'privé'}</Badge></>}
            actions={<>
              <Btn small icon={<History size={13} />} onClick={async () => setHistory({ mod: m, versions: await listVersions(sb, m.id) })}>Historique</Btn>
              {local && <Btn small kind={needsUpdate ? 'primary' : 'default'} icon={<UploadCloud size={13} />} onClick={() => openProject(local.id)}>{needsUpdate ? `Mettre à jour → v${local.version}` : 'Ouvrir'}</Btn>}
              <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={async () => { if (confirm('Retirer ce mod du store ?')) { await deleteRemoteMod(sb, m.id); load(); } }} />
            </>}>
            <p className="muted small">{m.description} · ⬇ {m.downloads} téléchargements · {m.loader} {m.mc_version}</p>
          </Card>
        );
      })}
      {history && (
        <Modal title={`Versions de ${history.mod.name}`} onClose={() => setHistory(null)}>
          <ul className="changelog">
            {history.versions.map((v) => <li key={v.id}><Badge>v{v.version}</Badge> <span className="muted small">{new Date(v.created_at).toLocaleDateString('fr-FR')} · {v.loader} {v.mc_version}</span> — {v.changelog || '—'}</li>)}
          </ul>
        </Modal>
      )}
    </div>
  );
}
