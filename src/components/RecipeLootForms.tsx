import { useState } from 'react';
import { Plus, Trash2, ArrowRight, Dices, Eraser } from 'lucide-react';
import type { LootData, ModProject, RecipeData } from '../types';
import { uid } from '../lib/defaults';
import { ItemPicker } from './MachineForm';
import { Badge, Btn, Card, Choice, Field, Grid, NumberInput, Slider, TextInput, Toggle } from './ui';

/** Petit visuel d'objet : texture si objet du mod, sinon abréviation */
export function ItemIcon({ id, project, size = 36 }: { id: string; project: ModProject; size?: number }) {
  const el = project.elements.find((e) => `${project.modId}:${e.registryName}` === id);
  if (!id) return <span className="item-icon empty" style={{ width: size, height: size }} />;
  if (el?.texture) return <img className="item-icon pixelated" src={el.texture} style={{ width: size, height: size }} alt="" title={id} />;
  const name = id.split(':')[1] || id;
  return <span className={`item-icon ${id.startsWith('#') ? 'tag' : ''}`} style={{ width: size, height: size }} title={id}>{id.startsWith('#') ? '🏷️' : ''}{name.replace(/_/g, ' ').slice(0, 14)}</span>;
}

const KINDS: { value: RecipeData['kind']; label: string; emoji: string }[] = [
  { value: 'shaped', label: 'Établi (avec forme)', emoji: '🛠️' },
  { value: 'shapeless', label: 'Établi (sans forme)', emoji: '🧺' },
  { value: 'smelting', label: 'Four', emoji: '🔥' },
  { value: 'blasting', label: 'Haut fourneau', emoji: '⚒️' },
  { value: 'smoking', label: 'Fumoir', emoji: '🍖' },
  { value: 'campfire', label: 'Feu de camp', emoji: '🏕️' },
  { value: 'stonecutting', label: 'Tailleur de pierre', emoji: '🪚' },
];

export function RecipeForm({ d, u, project }: { d: RecipeData; u: (p: Partial<RecipeData>) => void; project: ModProject }) {
  const [brush, setBrush] = useState('');
  const cooking = ['smelting', 'blasting', 'smoking', 'campfire'].includes(d.kind);
  const modItems = project.elements.filter((e) => ['item', 'block', 'ore', 'machine'].includes(e.type));
  const grid = Array.from({ length: 9 }, (_, i) => d.grid?.[i] || '');
  const setCell = (i: number, v: string) => u({ grid: grid.map((g, j) => (j === i ? v : g)) });
  return (
    <div className="stack">
      <Card title="Où se fabrique la recette">
        <Choice value={d.kind} onChange={(kind) => u({ kind })} options={KINDS} />
      </Card>
      <Card title="Recette">
        <div className="recipe-visual">
          <div>
            {d.kind === 'shaped' && (
              <>
                <div className="craft-grid">
                  {grid.map((cell, i) => (
                    <button key={i} className="craft-cell" onClick={() => setCell(i, brush)} onContextMenu={(e) => { e.preventDefault(); setCell(i, ''); }} title={cell || 'vide — clic : poser le pinceau, clic droit : vider'}>
                      <ItemIcon id={cell} project={project} />
                    </button>
                  ))}
                </div>
                <p className="muted small">Choisissez un objet comme « pinceau » à droite, puis cliquez sur les cases. Clic droit = vider.</p>
              </>
            )}
            {d.kind === 'shapeless' && (
              <div className="stack" style={{ gap: 6 }}>
                {Array.from({ length: Math.min(9, (d.ingredients?.length || 0) + 1) }).map((_, i) => (
                  <div className="row gap-s" key={i}>
                    <ItemPicker value={d.ingredients?.[i] || ''} project={project} placeholder={`ingrédient ${i + 1} (ou #tag)`} onChange={(v) => {
                      const list = [...(d.ingredients || [])];
                      list[i] = v;
                      u({ ingredients: list.filter((x, j) => x || j < list.length - 1).filter(Boolean) });
                    }} />
                  </div>
                ))}
                <p className="muted small">L’ordre et la position n’ont pas d’importance. Jusqu’à 9 ingrédients.</p>
              </div>
            )}
            {(cooking || d.kind === 'stonecutting') && (
              <div className="row gap-s">
                <div className="craft-cell big"><ItemIcon id={d.input} project={project} size={44} /></div>
                <ItemPicker value={d.input} onChange={(input) => u({ input })} project={project} placeholder="ingrédient (ou #tag)" />
              </div>
            )}
          </div>
          <ArrowRight size={32} className="recipe-arrow" />
          <div className="recipe-result">
            <div className="craft-cell big result"><ItemIcon id={d.result} project={project} size={44} />{d.count > 1 && <b className="count">{d.count}</b>}</div>
            <ItemPicker value={d.result} onChange={(result) => u({ result })} project={project} placeholder="résultat" allowTags={false} />
            {!cooking && <Field label="Quantité"><NumberInput value={d.count} min={1} max={64} onChange={(count) => u({ count })} /></Field>}
          </div>
        </div>
        {d.kind === 'shaped' && (
          <div className="brush-bar">
            <span className="muted small">Pinceau :</span>
            <button className={`chip ${brush === '' ? 'active' : ''}`} onClick={() => setBrush('')}><Eraser size={12} /> vide</button>
            {modItems.map((e) => {
              const id = `${project.modId}:${e.registryName}`;
              return <button key={e.id} className={`chip ${brush === id ? 'active' : ''}`} onClick={() => setBrush(id)}>{e.texture && <img src={e.texture} className="pixelated" alt="" />}{e.name}</button>;
            })}
            {['minecraft:iron_ingot', 'minecraft:gold_ingot', 'minecraft:diamond', 'minecraft:stick', 'minecraft:cobblestone', 'minecraft:redstone', '#minecraft:planks', '#minecraft:logs'].map((id) => (
              <button key={id} className={`chip ${brush === id ? 'active' : ''}`} onClick={() => setBrush(id)}>{id.startsWith('#') ? '🏷️ ' : ''}{id.split(':')[1].replace(/_/g, ' ')}</button>
            ))}
            <div style={{ minWidth: 260 }}><ItemPicker value={brush} onChange={setBrush} project={project} placeholder="autre objet ou #tag…" /></div>
          </div>
        )}
        {cooking && (
          <Grid>
            <Field label="Temps de cuisson (secondes)" help="Four : 10 s, haut fourneau / fumoir : 5 s, feu de camp : 30 s"><Slider value={d.seconds} min={1} max={60} onChange={(seconds) => u({ seconds })} format={(v) => `${v} s`} /></Field>
            <Field label="Expérience gagnée"><Slider value={d.xp} min={0} max={5} step={0.05} onChange={(xp) => u({ xp })} /></Field>
          </Grid>
        )}
      </Card>
      <p className="muted small">Astuce : un ingrédient <b>#tag</b> accepte tout un groupe d’objets, y compris ceux d’autres mods (ex : #c:ingots/iron, #minecraft:planks).</p>
    </div>
  );
}

export function LootForm({ d, u, project }: { d: LootData; u: (p: Partial<LootData>) => void; project: ModProject }) {
  const [sample, setSample] = useState<{ item: string; count: number; name: string }[] | null>(null);
  const setPool = (id: string, patch: Partial<LootData['pools'][number]>) => u({ pools: d.pools.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const roll = () => {
    const out: { item: string; count: number; name: string }[] = [];
    for (const p of d.pools) {
      const entries = p.entries.filter((e) => e.item);
      const total = entries.reduce((a, e) => a + e.weight, 0);
      const n = p.rollsMin + Math.floor(Math.random() * (Math.max(p.rollsMin, p.rollsMax) - p.rollsMin + 1));
      for (let i = 0; i < n && total > 0; i++) {
        let r = Math.random() * total;
        const e = entries.find((x) => (r -= x.weight) < 0) || entries[0];
        out.push({ item: e.item, count: e.min + Math.floor(Math.random() * (Math.max(e.min, e.max) - e.min + 1)), name: e.name });
      }
    }
    setSample(out);
  };
  return (
    <div className="stack">
      <Card title="Où l’utiliser">
        <ul className="muted small">
          <li>🏠 Dans une <b>structure</b> : palette « Coffre à butin » de l’éditeur de construction.</li>
          <li>🐷 Sur une <b>créature</b> : « Butin à la mort » dans ses propriétés.</li>
          <li>🧱 Sur un <b>bloc</b> : « Ce que donne le bloc » → Table de butin.</li>
          <li>🧩 En <b>blocs de programmation</b> : « 🎁 donner le butin » / « 💰 faire tomber le butin ».</li>
        </ul>
        <p className="muted small mono">Identifiant : {project.modId}:chests/…</p>
      </Card>
      {d.pools.map((p, pi) => {
        const total = p.entries.reduce((a, e) => a + (e.item ? e.weight : 0), 0);
        return (
          <Card key={p.id} title={`Tirage ${pi + 1}`} actions={<>
            <Btn small icon={<Plus size={13} />} onClick={() => setPool(p.id, { entries: [...p.entries, { id: uid(), item: '', weight: 10, min: 1, max: 1, name: '', enchant: false }] })}>Objet</Btn>
            {d.pools.length > 1 && <Btn small kind="danger" icon={<Trash2 size={13} />} onClick={() => u({ pools: d.pools.filter((x) => x.id !== p.id) })} />}
          </>}>
            <div className="row gap-s">
              <span className="muted small">Nombre d’objets tirés : de</span>
              <NumberInput value={p.rollsMin} min={0} max={64} onChange={(rollsMin) => setPool(p.id, { rollsMin })} />
              <span className="muted small">à</span>
              <NumberInput value={p.rollsMax} min={0} max={64} onChange={(rollsMax) => setPool(p.id, { rollsMax })} />
            </div>
            {p.entries.map((e) => (
              <div key={e.id} className="loot-row">
                <ItemIcon id={e.item} project={project} size={30} />
                <ItemPicker value={e.item} project={project} onChange={(item) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, item } : x)) })} />
                <span className="muted small">poids</span>
                <NumberInput value={e.weight} min={1} max={1000} onChange={(weight) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, weight } : x)) })} />
                <Badge color="#ffd54f">{total ? Math.round((e.weight / total) * 100) : 0} %</Badge>
                {!e.item.startsWith('#') && (
                  <>
                    <span className="muted small">qté</span>
                    <NumberInput value={e.min} min={1} max={64} onChange={(min) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, min } : x)) })} />
                    <NumberInput value={e.max} min={1} max={64} onChange={(max) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, max } : x)) })} />
                    <TextInput value={e.name} placeholder="nom spécial (optionnel)" onChange={(name) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, name } : x)) })} />
                    <Toggle value={e.enchant} label="enchanté" onChange={(enchant) => setPool(p.id, { entries: p.entries.map((x) => (x.id === e.id ? { ...x, enchant } : x)) })} />
                  </>
                )}
                <button className="icon-btn" onClick={() => setPool(p.id, { entries: p.entries.filter((x) => x.id !== e.id) })}><Trash2 size={14} /></button>
              </div>
            ))}
          </Card>
        );
      })}
      <div className="row gap-s">
        <Btn icon={<Plus size={14} />} onClick={() => u({ pools: [...d.pools, { id: uid(), rollsMin: 1, rollsMax: 1, entries: [] }] })}>Ajouter un tirage</Btn>
        <Btn kind="primary" icon={<Dices size={14} />} onClick={roll}>Tirage d’essai</Btn>
      </div>
      {sample && (
        <Card title="Exemple de coffre">
          <div className="chest-sample">
            {sample.map((s, i) => (
              <div key={i} className="craft-cell" title={s.name || s.item}><ItemIcon id={s.item} project={project} />{s.count > 1 && <b className="count">{s.count}</b>}</div>
            ))}
            {!sample.length && <span className="muted">Coffre vide (aucun tirage).</span>}
          </div>
        </Card>
      )}
    </div>
  );
}

/** Éditeur des tags d'un élément */
export function TagsEditor({ tags, onChange, type }: { tags: string[]; onChange: (t: string[]) => void; type: string }) {
  const [v, setV] = useState('');
  const suggestions: Record<string, string[]> = {
    item: ['c:gems', 'c:ingots', 'c:dusts', 'c:nuggets', 'c:raw_materials', 'c:foods', 'minecraft:swords', 'minecraft:fishes', 'minecraft:coals'],
    block: ['minecraft:logs', 'minecraft:planks', 'minecraft:stone_bricks', 'minecraft:beacon_base_blocks', 'minecraft:climbable', 'c:storage_blocks', 'c:glass_blocks'],
    ore: ['c:ores', 'minecraft:iron_ores', 'minecraft:gold_ores', 'minecraft:diamond_ores'],
    machine: ['c:chests', 'minecraft:mineable/pickaxe'],
    mob: ['minecraft:skeletons', 'minecraft:undead', 'minecraft:arthropod', 'minecraft:aquatic'],
  };
  const add = (t: string) => { const clean = t.trim().toLowerCase().replace(/^#/, ''); if (clean && !tags.includes(clean)) onChange([...tags, clean.includes(':') ? clean : 'c:' + clean]); setV(''); };
  return (
    <Card title="🏷️ Tags">
      <p className="muted small">Les tags rangent votre élément dans des groupes partagés : recettes d’autres mods qui acceptent « n’importe quel lingot » (#c:ingots), balises vanilla (escalier grimpable, base de balise…), ou vos propres groupes (ex : monmod:magique) utilisables dans vos recettes, butins et conditions. Note : les tags communs entre mods s’écrivent <b>c:</b> en 1.21 et <b>forge:</b> sur Forge 1.20.1 (ex : forge:gems).</p>
      <div className="row gap-xs wrap">
        {tags.map((t) => <span key={t} className="tag-chip">#{t}<button onClick={() => onChange(tags.filter((x) => x !== t))}>×</button></span>)}
        <input className="input mono" style={{ width: 220 }} value={v} placeholder="ajouter un tag…" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(v)} />
        <Btn small onClick={() => add(v)} disabled={!v}>Ajouter</Btn>
      </div>
      <div className="row gap-xs wrap" style={{ marginTop: 8 }}>
        <span className="muted small">Suggestions :</span>
        {(suggestions[type] || suggestions.item).filter((s) => !tags.includes(s)).map((s) => <button key={s} className="chip" onClick={() => add(s)}>#{s}</button>)}
      </div>
    </Card>
  );
}
