import { useRef, useState } from 'react';
import { Plus, Trash2, ArrowRight, Flame, Type, Square, Image as ImageIcon, RotateCcw, Brush, Wand2 } from 'lucide-react';
import type { GuiLayout, MachineData, ModProject } from '../types';
import { uid } from '../lib/defaults';
import { machineLayout } from '../generator/machine';
import { api, isDesktop } from '../api';
import { loadImage, makeCanvas, hexToRgb } from '../lib/textures';
import PixelEditor from './PixelEditor';
import McPicker from './McPicker';
import { Btn, Card, Choice, ColorInput, Field, Grid, Modal, NumberInput, Slider, TextInput, Toggle } from './ui';

export const COMMON_ITEMS = [
  'minecraft:raw_iron', 'minecraft:raw_gold', 'minecraft:raw_copper', 'minecraft:iron_ingot', 'minecraft:gold_ingot', 'minecraft:copper_ingot',
  'minecraft:gold_nugget', 'minecraft:iron_nugget', 'minecraft:diamond', 'minecraft:emerald', 'minecraft:coal', 'minecraft:charcoal',
  'minecraft:cobblestone', 'minecraft:stone', 'minecraft:gravel', 'minecraft:sand', 'minecraft:glass', 'minecraft:clay_ball', 'minecraft:brick',
  'minecraft:oak_log', 'minecraft:oak_planks', 'minecraft:stick', 'minecraft:bone', 'minecraft:bone_meal', 'minecraft:blaze_rod', 'minecraft:blaze_powder',
  'minecraft:gunpowder', 'minecraft:tnt', 'minecraft:apple', 'minecraft:golden_apple', 'minecraft:carrot', 'minecraft:golden_carrot',
  'minecraft:potato', 'minecraft:baked_potato', 'minecraft:beef', 'minecraft:cooked_beef', 'minecraft:wheat', 'minecraft:bread', 'minecraft:sugar',
  'minecraft:redstone', 'minecraft:lapis_lazuli', 'minecraft:quartz', 'minecraft:ender_pearl', 'minecraft:lava_bucket', 'minecraft:water_bucket',
  'minecraft:chest', 'minecraft:furnace', 'minecraft:crafting_table', 'minecraft:iron_block', 'minecraft:diamond_sword', 'minecraft:string', 'minecraft:leather',
];

/** Tags courants (Minecraft + tags communs partagés entre mods) */
export const COMMON_TAGS = [
  '#minecraft:logs', '#minecraft:planks', '#minecraft:wool', '#minecraft:leaves', '#minecraft:saplings', '#minecraft:flowers', '#minecraft:sand',
  '#minecraft:coals', '#minecraft:stone_crafting_materials', '#minecraft:iron_ores', '#minecraft:gold_ores', '#minecraft:diamond_ores', '#minecraft:fishes',
  '#c:ingots', '#c:ingots/iron', '#c:ingots/gold', '#c:gems', '#c:gems/diamond', '#c:ores', '#c:dusts', '#c:nuggets', '#c:rods/wooden', '#c:chests', '#c:storage_blocks',
  '#forge:ingots', '#forge:ingots/iron', '#forge:gems', '#forge:ores', '#forge:rods/wooden', '#forge:chests',
];

/** Champ d'objet : recherche dans tous les objets de Minecraft, ceux du mod et les tags */
export function ItemPicker({ value, onChange, project, placeholder, allowTags = true }: { value: string; onChange: (v: string) => void; project: ModProject; placeholder?: string; allowTags?: boolean }) {
  return <McPicker kind="item" value={value} onChange={onChange} project={project} placeholder={placeholder || 'Choisir un objet…'} allowTags={allowTags} />;
}

const short = (id: string) => (id ? (id.startsWith('#') ? '#' : '') + (id.split(':')[1]?.replace(/_/g, ' ') || id) : '');
const Z = 2;

/** Fond procédural façon Minecraft (biseau clair/sombre) */
function generatePanel(color: string, h: number): string {
  const { c, ctx } = makeCanvas(176, h);
  const [r, g, b] = hexToRgb(color);
  const css = (k: number) => `rgb(${Math.min(255, r * k)},${Math.min(255, g * k)},${Math.min(255, b * k)})`;
  ctx.fillStyle = '#000'; ctx.fillRect(1, 0, 174, h); ctx.fillRect(0, 1, 176, h - 2);
  ctx.fillStyle = css(1); ctx.fillRect(1, 1, 174, h - 2);
  ctx.fillStyle = css(1.25); ctx.fillRect(1, 1, 173, 2); ctx.fillRect(1, 1, 2, h - 3);
  ctx.fillStyle = css(0.6); ctx.fillRect(3, h - 3, 172, 2); ctx.fillRect(173, 3, 2, h - 4);
  return c.toDataURL('image/png');
}

function GuiDesigner({ d, u }: { d: MachineData; u: (p: Partial<MachineData>) => void }) {
  const L = machineLayout(d);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: string; id: string; dx: number; dy: number; resize?: boolean } | null>(null);
  const [sel, setSel] = useState<{ kind: string; id: string } | null>(null);
  const [paint, setPaint] = useState(false);
  const lay: GuiLayout = d.layout || { slots: {}, arrow: L.arrow, flame: L.flame, title: L.title, labels: [], rects: [] };
  const setLay = (patch: Partial<GuiLayout>) => u({ layout: { ...lay, ...patch } });
  const r = d.recipes?.[0];
  const slotLabel = (role: string, i: number) => role === 'input' ? short(i === 0 ? r?.input : r?.input2) : role === 'fuel' ? short(d.fuels?.[0]?.item) : role === 'output' ? short(r?.output) : '';

  const startDrag = (e: React.MouseEvent, kind: string, id: string, x: number, y: number, resize = false) => {
    e.stopPropagation();
    setSel({ kind, id });
    const rect = area.current!.getBoundingClientRect();
    drag.current = { kind, id, dx: (e.clientX - rect.left) / Z - x, dy: (e.clientY - rect.top) / Z - y, resize };
  };
  const onMove = (e: React.MouseEvent) => {
    const g = drag.current;
    if (!g || !area.current) return;
    const rect = area.current.getBoundingClientRect();
    const mx = Math.round((e.clientX - rect.left) / Z - g.dx), my = Math.round((e.clientY - rect.top) / Z - g.dy);
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    if (g.kind === 'slot') setLay({ slots: { ...lay.slots, [g.id]: [clamp(mx, 158), clamp(my, L.height - 18)] } });
    if (g.kind === 'arrow') setLay({ arrow: [clamp(mx, 150), clamp(my, L.height - 16)] });
    if (g.kind === 'flame') setLay({ flame: [clamp(mx, 160), clamp(my, L.height - 14)] });
    if (g.kind === 'title') setLay({ title: [clamp(mx, 160), clamp(my, L.height - 10)] });
    if (g.kind === 'label') setLay({ labels: lay.labels.map((l) => (l.id === g.id ? { ...l, x: clamp(mx, 170), y: clamp(my, L.height - 8) } : l)) });
    if (g.kind === 'rect') {
      setLay({ rects: lay.rects.map((q) => {
        if (q.id !== g.id) return q;
        if (g.resize) return { ...q, w: Math.max(2, Math.round((e.clientX - rect.left) / Z - q.x)), h: Math.max(2, Math.round((e.clientY - rect.top) / Z - q.y)) };
        return { ...q, x: clamp(mx, 174), y: clamp(my, L.height - 2) };
      }) });
    }
  };
  const importBg = async () => {
    const url = isDesktop ? await api.pickImage() : null;
    if (!url) return;
    const img = await loadImage(url);
    const { c, ctx } = makeCanvas(176, L.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, 176, L.height);
    setLay({ background: c.toDataURL('image/png') });
  };
  const selLabel = sel?.kind === 'label' ? lay.labels.find((l) => l.id === sel.id) : undefined;
  const selRect = sel?.kind === 'rect' ? lay.rects.find((q) => q.id === sel.id) : undefined;

  return (
    <Card title="Interface (glissez les éléments)" actions={<>
      <Btn small icon={<Type size={13} />} onClick={() => { const l = { id: uid(), text: 'Texte', x: 8, y: 70, color: '#404040' }; setLay({ labels: [...lay.labels, l] }); setSel({ kind: 'label', id: l.id }); }}>Texte</Btn>
      <Btn small icon={<Square size={13} />} onClick={() => { const q = { id: uid(), x: 100, y: 16, w: 60, h: 20, color: '#8b8b8b' }; setLay({ rects: [...lay.rects, q] }); setSel({ kind: 'rect', id: q.id }); }}>Rectangle</Btn>
      <Btn small icon={<RotateCcw size={13} />} title="Remettre la disposition par défaut" onClick={() => u({ layout: undefined })} />
    </>}>
      <div className="gd-wrap">
        <div ref={area} className="gui-preview" style={{ width: 176 * Z, height: L.height * Z, background: lay.background ? `url(${lay.background}) 0 0 / 100% 100%` : d.guiColor }}
          onMouseMove={onMove} onMouseUp={() => (drag.current = null)} onMouseLeave={() => (drag.current = null)} onMouseDown={() => setSel(null)}>
          {lay.rects.map((q) => (
            <div key={q.id} className={`gd-rect ${sel?.id === q.id ? 'sel' : ''}`} style={{ left: q.x * Z, top: q.y * Z, width: q.w * Z, height: q.h * Z, background: q.color }} onMouseDown={(e) => startDrag(e, 'rect', q.id, q.x, q.y)}>
              {sel?.id === q.id && <span className="md-resize" onMouseDown={(e) => startDrag(e, 'rect', q.id, q.x, q.y, true)} />}
            </div>
          ))}
          <div className={`gp-title gd-drag ${sel?.kind === 'title' ? 'sel' : ''}`} style={{ left: L.title[0] * Z, top: L.title[1] * Z }} onMouseDown={(e) => startDrag(e, 'title', 'title', L.title[0], L.title[1])}>{d.title}</div>
          {lay.labels.map((l) => (
            <div key={l.id} className={`gp-label gd-drag ${sel?.id === l.id ? 'sel' : ''}`} style={{ left: l.x * Z, top: l.y * Z, color: l.color }} onMouseDown={(e) => startDrag(e, 'label', l.id, l.x, l.y)}>{l.text}</div>
          ))}
          {L.slots.map((s) => (
            <div key={s.key} className={`gp-slot gd-drag role-${s.role} ${sel?.id === s.key ? 'sel' : ''}`} style={{ left: s.x * Z - Z, top: s.y * Z - Z, width: 18 * Z, height: 18 * Z }}
              onMouseDown={(e) => startDrag(e, 'slot', s.key, s.x, s.y)} title={{ input: 'Ingrédient', fuel: 'Carburant', output: 'Résultat', storage: 'Rangement' }[s.role]}>
              <span>{slotLabel(s.role, s.index)}</span>
            </div>
          ))}
          {!L.storage && (
            <>
              <div className={`gp-arrow gd-drag ${sel?.kind === 'arrow' ? 'sel' : ''}`} style={{ left: L.arrow[0] * Z, top: (L.arrow[1] + 5) * Z, width: 24 * Z, height: 6 * Z }} onMouseDown={(e) => startDrag(e, 'arrow', 'arrow', L.arrow[0], L.arrow[1])}><div style={{ background: d.accentColor }} /></div>
              {L.fuel && <div className={`gp-flame gd-drag ${sel?.kind === 'flame' ? 'sel' : ''}`} style={{ left: L.flame[0] * Z, top: L.flame[1] * Z }} onMouseDown={(e) => startDrag(e, 'flame', 'flame', L.flame[0], L.flame[1])}><Flame size={24} /></div>}
            </>
          )}
          <div className="gp-inv-label" style={{ top: (L.height - 94) * Z }}>Inventaire</div>
          {Array.from({ length: 36 }).map((_, i) => (
            <div key={'inv' + i} className="gp-slot inv" style={{ left: (8 + (i % 9) * 18) * Z - Z, top: (i < 27 ? L.invY + Math.floor(i / 9) * 18 : L.invY + 58) * Z - Z, width: 18 * Z, height: 18 * Z }} />
          ))}
        </div>
        <div className="gd-props">
          <h4><ImageIcon size={14} /> Fond</h4>
          <div className="row gap-xs wrap">
            {isDesktop && <Btn small icon={<ImageIcon size={13} />} onClick={importBg}>Importer une image</Btn>}
            <Btn small icon={<Wand2 size={13} />} onClick={() => setLay({ background: generatePanel(d.guiColor, L.height) })}>Générer</Btn>
            <Btn small icon={<Brush size={13} />} onClick={() => { if (!lay.background) setLay({ background: generatePanel(d.guiColor, L.height) }); setPaint(true); }}>Dessiner</Btn>
            {lay.background && <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={() => setLay({ background: undefined })} />}
          </div>
          <p className="muted small">Sans image, le fond est uni (couleur de l’interface). Les emplacements, la flèche et la flamme sont dessinés par-dessus.</p>
          {selLabel && (
            <>
              <h4>Texte</h4>
              <Field label="Contenu"><TextInput value={selLabel.text} onChange={(text) => setLay({ labels: lay.labels.map((l) => (l.id === selLabel.id ? { ...l, text } : l)) })} /></Field>
              <Field label="Couleur"><ColorInput value={selLabel.color} onChange={(color) => setLay({ labels: lay.labels.map((l) => (l.id === selLabel.id ? { ...l, color } : l)) })} /></Field>
              <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={() => { setLay({ labels: lay.labels.filter((l) => l.id !== selLabel.id) }); setSel(null); }}>Supprimer</Btn>
            </>
          )}
          {selRect && (
            <>
              <h4>Rectangle</h4>
              <Field label="Couleur"><ColorInput value={selRect.color} onChange={(color) => setLay({ rects: lay.rects.map((q) => (q.id === selRect.id ? { ...q, color } : q)) })} /></Field>
              <p className="muted small">Taille : poignée verte en bas à droite.</p>
              <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={() => { setLay({ rects: lay.rects.filter((q) => q.id !== selRect.id) }); setSel(null); }}>Supprimer</Btn>
            </>
          )}
          {sel?.kind === 'slot' && <p className="muted small">Emplacement « {sel.id} » : glissez-le où vous voulez (position {lay.slots[sel.id]?.join(', ') || 'par défaut'}).</p>}
        </div>
      </div>
      {paint && lay.background && (
        <Modal title="Dessiner le fond de l’interface" wide onClose={() => setPaint(false)}>
          <PixelEditor kind="block" width={176} height={L.height} value={lay.background} onChange={(background) => setLay({ background })} />
        </Modal>
      )}
    </Card>
  );
}

export default function MachineForm({ d, u, project }: { d: MachineData; u: (p: Partial<MachineData>) => void; project: ModProject }) {
  const storage = d.mode === 'storage';
  const setRecipe = (id: string, patch: Partial<MachineData['recipes'][number]>) => u({ recipes: d.recipes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  return (
    <div className="machine-layout">
      <div className="stack" style={{ flex: 1, minWidth: 0 }}>
        <Card title="Type de machine">
          <Choice value={storage ? 'storage' : 'processing'} onChange={(mode) => u({ mode, layout: undefined })} options={[
            { value: 'processing', label: 'Transformation (four, broyeur, fusion…)', emoji: '🔥' },
            { value: 'storage', label: 'Rangement (coffre, armoire, sac…)', emoji: '📦' },
          ]} />
          <Grid>
            <Field label="Titre de l’interface"><TextInput value={d.title} onChange={(title) => u({ title })} /></Field>
            {storage ? (
              <>
                <Field label="Nombre de rangées de 9 cases"><Slider value={d.rows || 3} min={1} max={6} onChange={(rows) => u({ rows, layout: undefined })} format={(v) => `${v} (${v * 9} cases)`} /></Field>
                <Field label="Signal de comparateur" help="Un comparateur posé à côté émet un signal selon le remplissage, comme un coffre"><Toggle value={!!d.comparator} onChange={(comparator) => u({ comparator })} /></Field>
              </>
            ) : (
              <>
                <Field label="Nombre d’ingrédients">
                  <Choice value={String(d.inputs) as '1' | '2'} onChange={(v) => u({ inputs: Number(v) as 1 | 2, layout: undefined })} options={[{ value: '1', label: '1 entrée', emoji: '▢' }, { value: '2', label: '2 entrées (fusion)', emoji: '▢▢' }]} />
                </Field>
                <Field label="Utilise du carburant" help="Comme un four : il faut brûler du charbon (ou autre) pour fonctionner"><Toggle value={d.useFuel} onChange={(useFuel) => u({ useFuel, layout: undefined })} /></Field>
                <Field label="Lumière quand elle fonctionne"><Slider value={d.activeLight} min={0} max={15} onChange={(activeLight) => u({ activeLight })} format={(v) => (v ? `${v} 💡` : 'aucune')} /></Field>
                <Field label="Signal de comparateur"><Toggle value={!!d.comparator} onChange={(comparator) => u({ comparator })} /></Field>
                <Field label="Couleur de la barre de progression"><ColorInput value={d.accentColor} onChange={(accentColor) => u({ accentColor })} /></Field>
              </>
            )}
            <Field label="Couleur de l’interface"><ColorInput value={d.guiColor} onChange={(guiColor) => u({ guiColor })} /></Field>
          </Grid>
        </Card>
        {!storage && (
          <Card title={`Recettes de la machine (${d.recipes.length})`} actions={<Btn small kind="primary" icon={<Plus size={14} />} onClick={() => u({ recipes: [...d.recipes, { id: uid(), input: '', input2: '', output: '', count: 1, seconds: 5 }] })}>Ajouter une recette</Btn>}>
            {d.recipes.length === 0 && <p className="muted">Ajoutez au moins une recette : ce qu’on met dedans → ce qui en sort.</p>}
            {d.recipes.map((r) => (
              <div key={r.id} className="recipe-row">
                <ItemPicker value={r.input} onChange={(input) => setRecipe(r.id, { input })} project={project} placeholder="ingrédient ou #tag" />
                {d.inputs === 2 && <><span className="plus">+</span><ItemPicker value={r.input2} onChange={(input2) => setRecipe(r.id, { input2 })} project={project} placeholder="2e ingrédient (optionnel)" /></>}
                <ArrowRight size={18} className="arrow" />
                <ItemPicker value={r.output} onChange={(output) => setRecipe(r.id, { output })} project={project} placeholder="résultat" allowTags={false} />
                <span className="muted small">×</span>
                <NumberInput value={r.count} min={1} max={64} onChange={(count) => setRecipe(r.id, { count })} />
                <span className="muted small">en</span>
                <NumberInput value={r.seconds} min={0.05} max={600} step={0.5} onChange={(seconds) => setRecipe(r.id, { seconds })} />
                <span className="muted small">s</span>
                <button className="icon-btn" onClick={() => u({ recipes: d.recipes.filter((x) => x.id !== r.id) })}><Trash2 size={15} /></button>
              </div>
            ))}
            <p className="muted small">Un ingrédient peut être un <b>#tag</b> (ex : #minecraft:logs = n’importe quelle bûche, #c:ingots/iron = lingot de fer de n’importe quel mod). Pour fabriquer la machine elle-même à l’établi : ajoutez un élément « 📜 Recette ».</p>
          </Card>
        )}
        {!storage && d.useFuel && (
          <Card title="Carburants" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ fuels: [...d.fuels, { item: '', seconds: 10 }] })}>Ajouter</Btn>}>
            {d.fuels.map((f, i) => (
              <div key={i} className="recipe-row">
                <Flame size={16} className="arrow" />
                <ItemPicker value={f.item} onChange={(item) => u({ fuels: d.fuels.map((x, j) => (j === i ? { ...x, item } : x)) })} project={project} />
                <span className="muted small">brûle</span>
                <NumberInput value={f.seconds} min={0.5} max={3600} onChange={(seconds) => u({ fuels: d.fuels.map((x, j) => (j === i ? { ...x, seconds } : x)) })} />
                <span className="muted small">secondes</span>
                <button className="icon-btn" onClick={() => u({ fuels: d.fuels.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>
            ))}
            <p className="muted small">Référence vanilla : charbon = 80 s, planche = 15 s, seau de lave = 1000 s. #minecraft:logs = toutes les bûches.</p>
          </Card>
        )}
      </div>
      <div className="machine-side">
        <GuiDesigner d={d} u={u} />
      </div>
    </div>
  );
}
