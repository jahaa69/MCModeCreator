// Sélecteur avec recherche pour tout ce qui existe dans Minecraft (objets, blocs, créatures, effets…)
// + les éléments du mod + les tags. Pensé pour être utilisable sans connaître les identifiants.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { ModProject } from '../types';
import { BIOME_TAGS, BLOCK_TAGS, ENTITY_TAGS, ITEM_GROUPS, ITEM_TAGS, catalog, livingEntities, norm, vanillaLabel, type CatalogKind } from '../lib/catalog';

export type PickerKind = CatalogKind | 'mob';
export interface PickerOption { value: string; label: string; group: string; icon?: string }

/** Toutes les options proposées pour un type de choix */
export function pickerOptions(kind: PickerKind, project: ModProject | null, allowTags = false): PickerOption[] {
  const mc = project?.mcVersion || '1.21.1';
  const out: PickerOption[] = [];
  const modOf = (types: string[], group = '★ Mon mod') => {
    if (!project) return;
    for (const e of project.elements.filter((x) => types.includes(x.type))) {
      out.push({ value: `${project.modId}:${e.registryName}`, label: e.name, group, icon: e.texture });
      if (e.type === 'ore' && (e.data as any).deepslateVariant) out.push({ value: `${project.modId}:deepslate_${e.registryName}`, label: `${e.name} (deepslate)`, group, icon: e.texture });
    }
  };
  const tags = (list: string[]) => {
    if (!allowTags) return;
    const modTags = project ? [...new Set(project.elements.flatMap((e) => e.tags || []))].map((t) => '#' + t.replace(/^#/, '')) : [];
    for (const t of [...new Set([...modTags, ...list])]) out.push({ value: t, label: t.slice(1), group: '🏷️ Groupes (tags)' });
  };
  switch (kind) {
    case 'item':
      modOf(['item', 'block', 'ore', 'machine']);
      if (project) for (const m of project.elements.filter((e) => e.type === 'mob')) out.push({ value: `${project.modId}:${m.registryName}_spawn_egg`, label: `Œuf : ${m.name}`, group: '★ Mon mod' });
      for (const e of catalog('item', mc)) out.push({ value: e.id, label: e.label, group: ITEM_GROUPS[e.group || 'misc'] || ITEM_GROUPS.misc });
      tags(ITEM_TAGS);
      break;
    case 'block':
      modOf(['block', 'ore', 'machine']);
      for (const e of catalog('block', mc)) out.push({ value: e.id, label: e.label, group: '🧱 Blocs Minecraft' });
      tags(BLOCK_TAGS);
      break;
    case 'entity':
    case 'mob':
      modOf(['mob'], '★ Mes créatures');
      for (const e of kind === 'mob' ? livingEntities(mc) : catalog('entity', mc)) out.push({ value: e.id, label: e.label, group: e.group === 'mob' ? '🐾 Créatures Minecraft' : '✨ Autres entités' });
      tags(ENTITY_TAGS);
      break;
    case 'biome':
      modOf(['biome'], '★ Mes biomes');
      for (const e of catalog('biome', mc)) out.push({ value: e.id, label: e.label, group: '🌲 Biomes Minecraft' });
      if (allowTags) for (const t of BIOME_TAGS) out.push({ value: t, label: t.slice(1), group: '🏷️ Groupes de biomes' });
      break;
    default:
      for (const e of catalog(kind, mc)) out.push({ value: e.id, label: e.label, group: '' });
  }
  return out;
}

export function optionLabel(value: string, options: PickerOption[]) {
  return options.find((o) => o.value === value)?.label || (value.startsWith('#') ? value : vanillaLabel(value));
}

const MAX_ROWS = 250;

export default function McPicker({ value, onChange, kind, project, allowTags, placeholder, allowFree = true, extra }: {
  value: string; onChange: (v: string) => void; kind: PickerKind; project: ModProject | null; allowTags?: boolean; placeholder?: string; allowFree?: boolean;
  /** options ajoutées en tête (ex : « n’importe lequel ») */ extra?: PickerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const options = useMemo(() => [...(extra || []), ...pickerOptions(kind, project, allowTags)], [kind, project, allowTags, extra]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const nq = norm(q.trim());
  const filtered = nq ? options.filter((o) => norm(o.label + ' ' + o.value).includes(nq)) : options;
  const shown = filtered.slice(0, MAX_ROWS);
  const current = options.find((o) => o.value === value);
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); };
  const freeId = allowFree && nq && /^#?[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(q.trim()) && !options.some((o) => o.value === q.trim()) ? q.trim() : null;
  let lastGroup = '';
  return (
    <div className="mc-picker" ref={box}>
      <button type="button" className="input mc-picker-btn" onClick={() => setOpen(!open)} title={value}>
        {current?.icon ? <img src={current.icon} className="pixelated" alt="" /> : <span className="ip-dot">{value.startsWith('#') ? '🏷️' : value ? '◆' : '∅'}</span>}
        <span className="mc-picker-label">{value ? optionLabel(value, options) : <span className="muted">{placeholder || 'Choisir…'}</span>}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="mc-picker-pop">
          <div className="mc-picker-search">
            <Search size={14} />
            <input autoFocus value={q} placeholder="Rechercher (français ou identifiant)…" onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { if (shown[0]) pick(shown[0].value); else if (freeId) pick(freeId); } if (e.key === 'Escape') setOpen(false); }} />
          </div>
          <div className="mc-picker-list">
            {freeId && <div className="mc-picker-row" onClick={() => pick(freeId)}>➕ Utiliser « {freeId} » (autre mod)</div>}
            {shown.map((o) => {
              const head = o.group && o.group !== lastGroup ? <div className="mc-picker-group" key={'g' + o.group}>{o.group}</div> : null;
              lastGroup = o.group;
              return [head, (
                <div key={o.value} className={`mc-picker-row ${o.value === value ? 'sel' : ''}`} onClick={() => pick(o.value)}>
                  {o.icon && <img src={o.icon} className="pixelated" alt="" />}
                  <span>{o.label}</span>
                  <span className="muted small mono">{o.value.replace(/^minecraft:/, '')}</span>
                </div>
              )];
            })}
            {filtered.length > MAX_ROWS && <div className="mc-picker-more muted small">… {filtered.length - MAX_ROWS} autres : affinez la recherche</div>}
            {!filtered.length && !freeId && <div className="mc-picker-more muted small">Aucun résultat</div>}
          </div>
        </div>
      )}
    </div>
  );
}
