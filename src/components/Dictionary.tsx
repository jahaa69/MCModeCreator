// Dictionnaire Minecraft : recherche dans tout ce qu'on peut utiliser (fonctions, variables, blocs, objets,
// entités, dégâts…), avec une fiche détaillée et un bouton pour ajouter le bloc à l'éditeur.
import { useMemo, useState } from 'react';
import { ArrowLeft, Copy, Plus, Search, X } from 'lucide-react';
import type { ModProject } from '../types';
import { SECTIONS, buildDictionary, paramTypeLabel, realParams, searchDictionary, type DictEntry, type DictSection } from '../catalog/dictionary';
import { useStore } from '../store';

interface Props {
  project: ModProject | null;
  /** Catégorie du menu de blocs d'un type (pour regrouper les fonctions) */
  categoryOf?: (type: string) => string | undefined;
  /** Ajoute un bloc à l'éditeur ; renvoie un message d'erreur si impossible ici */
  onInsertBlock?: (entry: DictEntry) => string | void;
  /** Mode code : insère l'exemple ou l'identifiant dans l'éditeur */
  onInsertCode?: (entry: DictEntry) => string | void;
  onClose?: () => void;
  /** Mode code : fonctions de l'API Java au lieu des blocs */
  code?: boolean;
}

const MAX_ROWS = 300;

export default function Dictionary({ project, categoryOf, onInsertBlock, onInsertCode, onClose, code }: Props) {
  const { toast } = useStore();
  const all = useMemo(() => buildDictionary(project, categoryOf, { code }), [project, categoryOf, code]);
  const [q, setQ] = useState('');
  const [section, setSection] = useState<DictSection | 'all'>('all');
  const [open, setOpen] = useState<DictEntry | null>(null);
  const results = useMemo(() => searchDictionary(all, q, section), [all, q, section]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of searchDictionary(all, q, 'all')) c[e.section] = (c[e.section] || 0) + 1;
    return c;
  }, [all, q]);

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => toast(`Copié : ${text}`, 'success')).catch(() => toast('Copie impossible', 'error'));
  };

  if (open) return <Detail e={open} back={() => setOpen(null)} copy={copy} onInsertBlock={onInsertBlock} onInsertCode={onInsertCode} onClose={onClose} toast={toast} />;

  return (
    <div className="dict">
      <div className="dict-head">
        <strong>📖 Dictionnaire</strong>
        {onClose && <button className="icon-btn" onClick={onClose} title="Fermer"><X size={16} /></button>}
      </div>
      <label className="dict-search">
        <Search size={15} />
        <input autoFocus placeholder="Chercher : zombie, épée, soigner, nuit…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button className="icon-btn" onClick={() => setQ('')}><X size={14} /></button>}
      </label>
      <div className="dict-chips">
        <button className={`chip ${section === 'all' ? 'active' : ''}`} onClick={() => setSection('all')}>Tout</button>
        {SECTIONS.filter((s) => counts[s.id]).map((s) => (
          <button key={s.id} title={s.hint} className={`chip ${section === s.id ? 'active' : ''}`} onClick={() => setSection(s.id)}>
            {s.label} <span className="muted">{counts[s.id]}</span>
          </button>
        ))}
      </div>
      {section !== 'all' && <p className="muted small dict-hint">{SECTIONS.find((s) => s.id === section)?.hint}</p>}
      <div className="dict-list">
        {results.slice(0, MAX_ROWS).map((e) => (
          <button key={e.key} className="dict-row" onClick={() => setOpen(e)}>
            {e.icon ? <img src={e.icon} className="pixelated" alt="" /> : null}
            <span className="dict-row-main">
              <span>{e.label}{e.fromMod && <span className="badge-mini mod">mon mod</span>}{e.only === '21' && <span className="badge-mini">1.21</span>}</span>
              <span className="muted small mono">{e.id}</span>
            </span>
            {e.group && section !== 'all' && <span className="muted small dict-group">{e.group}</span>}
            {section === 'all' && <span className="muted small dict-group">{SECTIONS.find((s) => s.id === e.section)?.label}</span>}
          </button>
        ))}
        {!results.length && <p className="muted small" style={{ padding: 12 }}>Rien trouvé. Essayez un autre mot (en français ou l’identifiant anglais).</p>}
        {results.length > MAX_ROWS && <p className="muted small" style={{ padding: 12 }}>{results.length - MAX_ROWS} autres résultats : précisez la recherche.</p>}
      </div>
    </div>
  );
}

function Detail({ e, back, copy, onInsertBlock, onInsertCode, onClose, toast }: {
  e: DictEntry; back: () => void; copy: (t: string) => void; onInsertBlock?: Props['onInsertBlock']; onInsertCode?: Props['onInsertCode']; onClose?: () => void;
  toast: (text: string, kind?: any) => void;
}) {
  const params = e.fn ? realParams(e.fn) : [];
  const section = SECTIONS.find((s) => s.id === e.section);
  const insert = () => {
    const err = onInsertBlock?.(e);
    if (err) toast(err, 'error');
    else toast('Bloc ajouté à l’éditeur', 'success');
  };
  return (
    <div className="dict">
      <div className="dict-head">
        <button className="icon-btn" onClick={back} title="Retour"><ArrowLeft size={16} /></button>
        <span className="muted small">{section?.label}{e.group ? ` · ${e.group}` : ''}</span>
        {onClose && <button className="icon-btn" onClick={onClose} title="Fermer"><X size={16} /></button>}
      </div>
      <div className="dict-detail">
        <h3>{e.icon && <img src={e.icon} className="pixelated" alt="" />}{e.label}</h3>
        <div className="row gap-s wrap">
          <code className="dict-id">{e.id}</code>
          <button className="icon-btn" onClick={() => copy(e.id)} title="Copier l’identifiant"><Copy size={14} /></button>
          {e.fromMod && <span className="badge-mini mod">créé dans ce mod</span>}
          {e.only === '21' && <span className="badge-mini">Minecraft 1.21 seulement</span>}
          {e.notFabric && <span className="badge-mini warn">pas avec Fabric</span>}
        </div>
        {e.description && e.description.split('\n').map((l, i) => <p key={i} className={i ? 'muted small' : ''}>{l}</p>)}
        {params.length > 0 && (
          <>
            <h4>Réglages</h4>
            <table className="dict-params">
              <tbody>
                {params.map((p) => (
                  <tr key={p.field}>
                    <td className="mono">{p.name}</td>
                    <td>{paramTypeLabel(p)}{p.input ? ' (on peut brancher un calcul)' : ''}</td>
                    <td className="muted small">
                      {p.options ? p.options.map((o) => o[0]).join(' · ') : p.default !== undefined ? `par défaut : ${p.default}` : ''}
                      {p.min !== undefined || p.max !== undefined ? ` (${p.min ?? '…'} à ${p.max ?? '…'})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {e.example && (
          <>
            <h4>Dans le code (mode DEVELOPER)</h4>
            <div className="row gap-s">
              <pre className="dict-code">{e.example}</pre>
              <button className="icon-btn" onClick={() => copy(e.example!)} title="Copier"><Copy size={14} /></button>
            </div>
          </>
        )}
        {e.blockType && onInsertBlock && (
          <button className="btn btn-primary" onClick={insert}><Plus size={15} /> Ajouter ce bloc à l’éditeur</button>
        )}
        {onInsertCode && (
          <button className="btn btn-primary" onClick={() => { const err = onInsertCode(e); if (err) toast(err, 'error'); }}><Plus size={15} /> Insérer dans le code</button>
        )}
        {!onInsertCode && !e.blockType && e.section !== 'variable' && (
          <p className="muted small">Pour l’utiliser : choisissez « {e.label} » dans les menus déroulants des blocs, ou collez l’identifiant dans une commande.</p>
        )}
      </div>
    </div>
  );
}
