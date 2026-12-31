import { LOADER_INFO, loaderName } from '../lib/versions';
import type { Loader } from '../types';
import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, FileDown, Share2, Trash2, Search, RefreshCw } from 'lucide-react';
import { useStore, presetTexture } from '../store';
import type { ElementType, Preset } from '../types';
import { ELEMENT_INFO } from '../lib/defaults';
import { BUILTIN_PRESETS } from '../lib/presets';
import { api, isDesktop } from '../api';
import { getSupabase, listMods, getModProject, listRemotePresets, sharePreset, type RemoteMod } from '../lib/supabase';
import { Badge, Btn, Empty, Tabs } from '../components/ui';

type Tab = 'mine' | 'presets' | 'community';

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>('mine');
  return (
    <div className="page">
      <h1>Bibliothèque</h1>
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'mine', label: '📦 Mes créations' },
        { id: 'presets', label: '🧩 Préréglages' },
        { id: 'community', label: '🌍 Créations de la communauté' },
      ]} />
      {tab === 'mine' && <MyMods />}
      {tab === 'presets' && <Presets />}
      {tab === 'community' && <Community />}
    </div>
  );
}

function MyMods() {
  const { projects, openProject, deleteProject, importProject, toast } = useStore();
  const [q, setQ] = useState('');
  const list = projects.filter((p) => !q || (p.name + p.description).toLowerCase().includes(q.toLowerCase()));
  if (!projects.length) return <Empty icon="📦" title="Pas encore de mod" text="Vos mods apparaîtront ici." />;
  return (
    <>
      <div className="search wide"><Search size={15} /><input className="input" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="lib-list">
        {list.map((p) => (
          <div className="lib-row" key={p.id}>
            <div className="lib-icons">{p.icon ? <img src={p.icon} className="pixelated" alt="" /> : p.elements.filter((e) => e.texture).slice(0, 3).map((e) => <img key={e.id} src={e.texture} className="pixelated" alt="" />)}</div>
            <div className="lib-info">
              <strong>{p.name}</strong> <Badge>v{p.version}</Badge> <Badge color={LOADER_INFO[p.loader]?.color}>{loaderName(p.loader)} {p.mcVersion}</Badge>
              {p.remoteId && <Badge color="#ab47bc">publié</Badge>}
              {p.github?.url && <Badge color="#9e9e9e">GitHub</Badge>}
              <div className="muted small">{p.description || 'Pas de description'} · {(Object.keys(ELEMENT_INFO) as ElementType[]).map((t) => { const n = p.elements.filter((e) => e.type === t).length; return n ? `${ELEMENT_INFO[t].emoji}${n}` : null; }).filter(Boolean).join(' ')}</div>
              <div className="muted small">Modifié le {new Date(p.updatedAt).toLocaleString('fr-FR')}</div>
            </div>
            <div className="row gap-xs">
              <Btn small kind="primary" onClick={() => openProject(p.id)}>Ouvrir</Btn>
              <Btn small icon={<Copy size={14} />} title="Dupliquer" onClick={async () => { await importProject({ ...p, name: p.name + ' (copie)', remoteId: undefined, github: undefined }); toast('Copie créée', 'success'); }} />
              {isDesktop && <Btn small icon={<FileDown size={14} />} title="Exporter le fichier projet" onClick={async () => { const f = await api.exportProjectFile(p); if (f) toast('Exporté : ' + f, 'success'); }} />}
              <Btn small kind="danger" icon={<Trash2 size={14} />} onClick={() => confirm(`Supprimer « ${p.name} » ? (le dossier généré reste sur le disque)`) && deleteProject(p.id)} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Presets() {
  const { presets, refreshPresets, settings, toast } = useStore();
  const [filter, setFilter] = useState<ElementType | 'all'>('all');
  const [remote, setRemote] = useState<Preset[]>([]);
  const sb = getSupabase(settings?.supabaseUrl, settings?.supabaseAnonKey);
  useEffect(() => { if (sb) listRemotePresets(sb).then(setRemote).catch(() => {}); }, []);
  const all = [...presets, ...BUILTIN_PRESETS, ...remote].filter((p) => filter === 'all' || p.type === filter);
  const thumbs = useMemo(() => Object.fromEntries(all.map((p) => [p.id, p.element.texture || (p.textureGen ? presetTexture(p) : undefined)])), [all.length, filter]);
  return (
    <>
      <p className="muted">Les préréglages évitent de tout recréer : ajoutez-les depuis « Ajouter un élément », ou créez les vôtres avec « Enregistrer comme préréglage » dans l’éditeur.</p>
      <div className="row gap-xs wrap">
        <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>Tous</button>
        {(Object.keys(ELEMENT_INFO) as ElementType[]).map((t) => <button key={t} className={`chip ${filter === t ? 'active' : ''}`} onClick={() => setFilter(t)}>{ELEMENT_INFO[t].emoji} {ELEMENT_INFO[t].plural}</button>)}
      </div>
      <div className="preset-grid">
        {all.map((p) => (
          <div key={p.id} className="preset-card static">
            <span className="preset-thumb">{thumbs[p.id] ? <img src={thumbs[p.id]} className="pixelated" alt="" /> : ELEMENT_INFO[p.type].emoji}</span>
            <strong>{p.name}</strong>
            <span className="muted small">{p.description}</span>
            <div className="row gap-xs">
              <Badge color={ELEMENT_INFO[p.type].color}>{ELEMENT_INFO[p.type].label}</Badge>
              {p.builtin ? <Badge>intégré</Badge> : p.remoteId ? <Badge color="#26c6da">par {p.author || 'anonyme'}</Badge> : <Badge color="#ab47bc">à moi</Badge>}
            </div>
            {!p.builtin && !p.remoteId && (
              <div className="row gap-xs">
                {sb && <Btn small icon={<Share2 size={13} />} onClick={async () => { try { await sharePreset(sb, p); toast('Préréglage partagé', 'success'); } catch (e: any) { toast(e.message, 'error'); } }}>Partager</Btn>}
                <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={async () => { await api.deletePreset(p.id); refreshPresets(); }} />
              </div>
            )}
            {p.remoteId && (
              <Btn small icon={<Download size={13} />} onClick={async () => { await api.savePreset({ ...p, id: 'user-' + p.remoteId, remoteId: undefined }); refreshPresets(); toast('Ajouté à mes préréglages', 'success'); }}>Récupérer</Btn>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function Community({ compact }: { compact?: boolean }) {
  const { settings, importProject, openProject, toast, go } = useStore();
  const sb = getSupabase(settings?.supabaseUrl, settings?.supabaseAnonKey);
  const [mods, setMods] = useState<RemoteMod[] | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'recent' | 'popular'>('popular');
  const load = () => { if (sb) listMods(sb, { search: q, sort }).then(setMods).catch((e) => { toast(e.message, 'error'); setMods([]); }); };
  useEffect(load, [sort]);
  if (!sb) return <Empty icon="☁️" title="Supabase non configuré" text="Ajoutez l’URL et la clé de votre projet Supabase dans les paramètres pour accéder aux créations de la communauté." action={<Btn kind="primary" onClick={() => go('settings')}>Paramètres</Btn>} />;
  const download = async (m: RemoteMod, open: boolean) => {
    try {
      const p = await getModProject(sb, m.id);
      const copy = await importProject({ ...p, remoteId: undefined, github: undefined, name: p.name + (open ? '' : '') });
      toast(`« ${m.name} » ajouté à vos créations`, 'success');
      if (open) openProject(copy.id);
    } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="row gap-s">
        <div className="search wide"><Search size={15} /><input className="input" placeholder="Rechercher un mod…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} /></div>
        <button className={`chip ${sort === 'popular' ? 'active' : ''}`} onClick={() => setSort('popular')}>Populaires</button>
        <button className={`chip ${sort === 'recent' ? 'active' : ''}`} onClick={() => setSort('recent')}>Récents</button>
        <Btn small icon={<RefreshCw size={14} />} onClick={load} />
      </div>
      {mods === null ? <p className="muted">Chargement…</p> : mods.length === 0 ? <Empty icon="🔍" title="Aucun mod trouvé" /> : (
        <div className={`store-grid ${compact ? 'compact' : ''}`}>
          {mods.map((m) => (
            <div key={m.id} className="store-card">
              <div className="sc-head">
                {m.icon ? <img src={m.icon} className="pixelated" alt="" /> : <span className="sc-emoji">📦</span>}
                <div>
                  <strong>{m.name}</strong>
                  <div className="muted small">par {m.owner_name || 'anonyme'} · v{m.version}</div>
                </div>
              </div>
              <p className="small">{m.description || '—'}</p>
              <div className="row gap-xs wrap">
                <Badge color={LOADER_INFO[m.loader as Loader]?.color}>{loaderName(m.loader as Loader)} {m.mc_version}</Badge>
                {Object.entries(m.element_counts || {}).map(([t, n]) => <Badge key={t}>{ELEMENT_INFO[t as ElementType]?.emoji} {n}</Badge>)}
                <Badge color="#9e9e9e">⬇ {m.downloads}</Badge>
              </div>
              <div className="row gap-xs">
                <Btn small kind="primary" icon={<Download size={13} />} onClick={() => download(m, true)}>Ouvrir / retravailler</Btn>
                {m.jar_path && <Btn small onClick={() => api.openExternal(`${settings!.supabaseUrl}/storage/v1/object/public/mod-files/${m.jar_path}`)}>.jar</Btn>}
                {m.github_url && <Btn small onClick={() => api.openExternal(m.github_url!)}>GitHub</Btn>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
