import { useRef, useState } from 'react';
import { MousePointerClick, Type, Trash2 } from 'lucide-react';
import type { MenuData, MenuWidget, ModProject } from '../types';
import { uid } from '../lib/defaults';
import { Btn, ColorInput, Field, NumberInput, Select, TextInput } from './ui';

const SCALE = 2.5;

/** Designer visuel de menu (glisser-déposer) au format Minecraft (pixels GUI) */
export default function MenuDesigner({ data, onChange, project }: { data: MenuData; onChange: (patch: Partial<MenuData>) => void; project: ModProject }) {
  const [sel, setSel] = useState<string | null>(data.widgets[0]?.id ?? null);
  const drag = useRef<{ id: string; dx: number; dy: number; resize?: boolean } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const selected = data.widgets.find((w) => w.id === sel);
  const otherMenus = project.elements.filter((e) => e.type === 'menu');

  const update = (id: string, patch: Partial<MenuWidget>) => onChange({ widgets: data.widgets.map((w) => (w.id === id ? ({ ...w, ...patch } as MenuWidget) : w)) });
  const add = (kind: 'button' | 'label') => {
    const w: MenuWidget = kind === 'button'
      ? { id: uid(), kind, x: 38, y: 40 + data.widgets.length * 6, w: 100, h: 20, text: 'Bouton', action: 'command', value: 'say Bonjour' }
      : { id: uid(), kind, x: 8, y: 30 + data.widgets.length * 6, w: 120, h: 10, text: 'Texte', color: '#404040' };
    onChange({ widgets: [...data.widgets, w] });
    setSel(w.id);
  };
  const remove = (id: string) => { onChange({ widgets: data.widgets.filter((w) => w.id !== id) }); setSel(null); };

  const onMove = (e: React.MouseEvent) => {
    const d = drag.current;
    if (!d || !area.current) return;
    const r = area.current.getBoundingClientRect();
    const mx = (e.clientX - r.left) / SCALE, my = (e.clientY - r.top) / SCALE;
    const w = data.widgets.find((x) => x.id === d.id)!;
    if (d.resize) update(d.id, { w: Math.max(10, Math.round(mx - w.x)), h: Math.max(8, Math.round(my - w.y)) });
    else update(d.id, { x: Math.max(0, Math.min(data.width - w.w, Math.round(mx - d.dx))), y: Math.max(0, Math.min(data.height - w.h, Math.round(my - d.dy))) });
  };

  return (
    <div className="menu-designer">
      <div className="md-canvas-wrap" onMouseMove={onMove} onMouseUp={() => (drag.current = null)} onMouseLeave={() => (drag.current = null)}>
        <div className="md-toolbar">
          <Btn small onClick={() => add('button')} icon={<MousePointerClick size={14} />}>Ajouter un bouton</Btn>
          <Btn small onClick={() => add('label')} icon={<Type size={14} />}>Ajouter un texte</Btn>
        </div>
        <div className="md-screen">
          <div ref={area} className="md-panel" style={{ width: data.width * SCALE, height: data.height * SCALE, background: data.background }} onMouseDown={(e) => e.target === e.currentTarget && setSel(null)}>
            <div className="md-title" style={{ left: 8 * SCALE, top: 6 * SCALE }}>{data.title}</div>
            {data.widgets.map((w) => (
              <div
                key={w.id}
                className={`md-widget md-${w.kind} ${sel === w.id ? 'selected' : ''}`}
                style={{ left: w.x * SCALE, top: w.y * SCALE, width: w.w * SCALE, height: w.h * SCALE, color: w.kind === 'label' ? w.color : undefined }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSel(w.id);
                  const r = area.current!.getBoundingClientRect();
                  drag.current = { id: w.id, dx: (e.clientX - r.left) / SCALE - w.x, dy: (e.clientY - r.top) / SCALE - w.y };
                }}
              >
                {w.text}
                {sel === w.id && <span className="md-resize" onMouseDown={(e) => { e.stopPropagation(); drag.current = { id: w.id, dx: 0, dy: 0, resize: true }; }} />}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="md-props">
        <h4>Menu</h4>
        <Field label="Titre"><TextInput value={data.title} onChange={(title) => onChange({ title })} /></Field>
        <div className="row gap-s">
          <Field label="Largeur"><NumberInput value={data.width} min={60} max={400} onChange={(width) => onChange({ width })} /></Field>
          <Field label="Hauteur"><NumberInput value={data.height} min={40} max={300} onChange={(height) => onChange({ height })} /></Field>
        </div>
        <Field label="Couleur de fond"><ColorInput value={data.background} onChange={(background) => onChange({ background })} /></Field>
        <Field label="Ouvrir avec une touche" help="Le joueur appuie sur cette touche pour ouvrir le menu. Il peut aussi être ouvert par un bloc ou un objet (bloc de programmation « ouvrir le menu »).">
          <div className="row gap-s">
            <input type="checkbox" checked={data.openWithKey} onChange={(e) => onChange({ openWithKey: e.target.checked })} />
            <input className="input" style={{ width: 60, textAlign: 'center' }} maxLength={1} value={data.key} onChange={(e) => onChange({ key: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
          </div>
        </Field>
        {selected && (
          <>
            <h4>{selected.kind === 'button' ? 'Bouton' : 'Texte'} sélectionné</h4>
            <Field label="Texte"><TextInput value={selected.text} onChange={(text) => update(selected.id, { text })} /></Field>
            <div className="row gap-s">
              <Field label="X"><NumberInput value={selected.x} onChange={(x) => update(selected.id, { x })} /></Field>
              <Field label="Y"><NumberInput value={selected.y} onChange={(y) => update(selected.id, { y })} /></Field>
              <Field label="L"><NumberInput value={selected.w} onChange={(w) => update(selected.id, { w })} /></Field>
              <Field label="H"><NumberInput value={selected.h} onChange={(h) => update(selected.id, { h })} /></Field>
            </div>
            {selected.kind === 'label' && <Field label="Couleur"><ColorInput value={selected.color} onChange={(color) => update(selected.id, { color })} /></Field>}
            {selected.kind === 'button' && (
              <>
                <Field label="Quand on clique">
                  <Select value={selected.action} onChange={(action) => update(selected.id, { action })} options={[
                    { value: 'command', label: '⌨️ Exécuter une commande' },
                    { value: 'chat', label: '💬 Écrire dans le chat' },
                    { value: 'open_menu', label: '🖼️ Ouvrir un autre menu' },
                    { value: 'close', label: '✖ Fermer le menu' },
                  ]} />
                </Field>
                {selected.action === 'command' && <Field label="Commande (sans /)" help="Le joueur doit avoir le droit d’exécuter la commande (activez les commandes / cheats dans le monde de test)."><TextInput mono value={selected.value} onChange={(value) => update(selected.id, { value })} /></Field>}
                {selected.action === 'chat' && <Field label="Message"><TextInput value={selected.value} onChange={(value) => update(selected.id, { value })} /></Field>}
                {selected.action === 'open_menu' && (
                  <Field label="Menu à ouvrir">
                    <Select value={selected.value} onChange={(value) => update(selected.id, { value })} options={[{ value: '', label: '—' }, ...otherMenus.map((m) => ({ value: m.registryName, label: m.name }))]} />
                  </Field>
                )}
              </>
            )}
            <Btn kind="danger" small onClick={() => remove(selected.id)} icon={<Trash2 size={14} />}>Supprimer</Btn>
          </>
        )}
      </div>
    </div>
  );
}
