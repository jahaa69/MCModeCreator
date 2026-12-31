import { useEffect, useRef } from 'react';
import { Plus, Trash2, Sparkles } from 'lucide-react';
import type { ElementType, VisualEffect } from '../types';
import { defaultEffect, uid } from '../lib/defaults';
import { VANILLA } from '../blockly/spec';
import McPicker from './McPicker';
import { Btn, Card, Choice, Field, Grid, Select, Slider, Toggle } from './ui';

export const PARTICLE_COLORS: Record<string, string> = {
  heart: '#ff4d6d', flame: '#ff9a3c', soul_fire_flame: '#4fe3ff', smoke: '#9e9e9e', happy_villager: '#6cff6c', enchant: '#c7a6ff',
  portal: '#b04dff', end_rod: '#fffbe0', totem_of_undying: '#ffe14d', cloud: '#ffffff', note: '#4dd2ff', electric_spark: '#d9fbff',
  glow: '#7dffd9', snowflake: '#e6f7ff', witch: '#c04dff', crit: '#ffe8a0', dragon_breath: '#ff4dff', cherry_leaves: '#ffb7d5',
  spore_blossom_air: '#7fd27f', dripping_water: '#4d8bff', dripping_lava: '#ff6a00', explosion: '#dddddd',
};
const pColor = (id: string) => PARTICLE_COLORS[id.replace('minecraft:', '')] || '#ffffff';

const SHAPES: { value: VisualEffect['shape']; label: string; emoji: string }[] = [
  { value: 'ring', label: 'Anneau', emoji: '⭕' }, { value: 'spiral', label: 'Spirale', emoji: '🌀' }, { value: 'aura', label: 'Aura', emoji: '🔆' },
  { value: 'orbit', label: 'Orbite', emoji: '🪐' }, { value: 'rise', label: 'Montée', emoji: '⬆️' }, { value: 'column', label: 'Colonne', emoji: '🏛️' },
  { value: 'sparkle', label: 'Étincelles', emoji: '✨' },
];

const QUICK: { label: string; make: () => Partial<VisualEffect> }[] = [
  { label: '🔥 Aura de feu', make: () => ({ particle: 'minecraft:flame', shape: 'aura', density: 6, radius: 0.8 }) },
  { label: '💙 Spirale d’âmes', make: () => ({ particle: 'minecraft:soul_fire_flame', shape: 'spiral', density: 4, radius: 0.7, height: 2 }) },
  { label: '❤️ Anneau de cœurs', make: () => ({ particle: 'minecraft:heart', shape: 'ring', density: 5, radius: 1, speed: 0.5 }) },
  { label: '✨ Magie', make: () => ({ particle: 'minecraft:enchant', shape: 'sparkle', density: 8, radius: 1 }) },
  { label: '⚡ Électrique', make: () => ({ particle: 'minecraft:electric_spark', shape: 'orbit', density: 9, radius: 0.7, speed: 2 }) },
  { label: '❄️ Givre', make: () => ({ particle: 'minecraft:snowflake', shape: 'rise', density: 5, radius: 0.6 }) },
];

const WHEN: Record<string, { value: VisualEffect['when']; label: string }[]> = {
  block: [{ value: 'always', label: 'Toujours' }],
  ore: [{ value: 'always', label: 'Toujours' }],
  machine: [{ value: 'always', label: 'Toujours' }, { value: 'active', label: 'Quand la machine fonctionne' }],
  mob: [{ value: 'always', label: 'Toujours' }, { value: 'moving', label: 'Quand elle se déplace' }],
  item: [{ value: 'held', label: 'Quand l’objet est en main' }, { value: 'always', label: 'Dans l’inventaire' }],
};

/** Aperçu animé (projection isométrique simple des formes calculées comme dans le jeu) */
function Preview({ effects, type }: { effects: VisualEffect[]; type: ElementType }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0, time = 0;
    type P = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; color: string };
    let parts: P[] = [];
    const S = 60; // pixels par bloc
    const proj = (x: number, y: number, z: number) => [cv.width / 2 + (x - z) * S * 0.87, cv.height * 0.62 - y * S + (x + z) * S * 0.35];
    const loop = () => {
      time++;
      ctx.clearRect(0, 0, cv.width, cv.height);
      // silhouette
      ctx.save();
      if (type === 'mob') {
        ctx.fillStyle = '#3a4252';
        const [bx, by] = proj(0, 0, 0);
        ctx.fillRect(bx - 18, by - 110, 36, 110);
        ctx.fillRect(bx - 22, by - 140, 44, 34);
      } else if (type === 'item') {
        const [bx, by] = proj(0, 0, 0);
        ctx.fillStyle = '#3a4252';
        ctx.fillRect(bx - 12, by - 120, 24, 120);
        ctx.fillStyle = '#566078';
        ctx.fillRect(bx + 14, by - 70, 40, 8);
      } else {
        const c = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]];
        const face = (pts: number[][], fill: string) => { ctx.beginPath(); pts.forEach(([x, y, z], i) => { const [px, py] = proj(x, y, z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
        face(c.map(([x, , z]) => [x, 1, z]), '#566078');
        face([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]], '#3f4759');
        face([[0.5, 0, -0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5]], '#4a5368');
      }
      ctx.restore();
      // émission (même logique que ModEffects.client)
      const cy = type === 'mob' ? 1.1 : type === 'item' ? 1 : 0.5;
      if (time % 3 === 0) for (const e of effects) {
        const t = time / 3 * 0.1 * e.speed;
        const n = Math.max(1, Math.round(e.density));
        const add = (x: number, y: number, z: number, vx = 0, vy = 0, vz = 0) => parts.push({ x, y, z, vx, vy, vz, life: 30, color: pColor(e.particle) });
        const r = e.radius, h = e.height, rnd = () => Math.random() - 0.5;
        for (let i = 0; i < n; i++) {
          if (e.shape === 'ring') { const a = t + i * Math.PI * 2 / n; add(Math.cos(a) * r, cy, Math.sin(a) * r); }
          else if (e.shape === 'spiral') { const k = (t * 0.25 + i / n) % 1; const a = k * Math.PI * 4 + t; add(Math.cos(a) * r, cy - h / 2 + k * h, Math.sin(a) * r); }
          else if (e.shape === 'orbit') { if (i >= Math.max(1, Math.floor(n / 3))) break; const m = Math.max(1, Math.floor(n / 3)); const a = t * 2 + i * Math.PI * 2 / m; add(Math.cos(a) * r, cy + Math.sin(t * 1.3 + i) * 0.3, Math.sin(a) * r); }
          else if (e.shape === 'rise') { if (Math.random() > 0.4) continue; add(rnd() * 2 * r, cy - h / 2, rnd() * 2 * r, 0, 0.04 * e.speed, 0); }
          else if (e.shape === 'column') add(rnd() * 0.3 * r, cy - h / 2 + Math.random() * h, rnd() * 0.3 * r, 0, 0.01, 0);
          else if (e.shape === 'sparkle') { if (Math.random() > 0.25) continue; add(rnd() * 2 * r, cy + rnd() * 2 * r, rnd() * 2 * r); }
          else { if (Math.random() > 0.5) continue; const dx = rnd() * 2 * r, dy = rnd() * 2 * r, dz = rnd() * 2 * r; add(dx, cy + dy, dz, -dx * 0.02, 0.01, -dz * 0.02); }
        }
      }
      parts = parts.filter((p) => --p.life > 0);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.z += p.vz;
        const [px, py] = proj(p.x, p.y, p.z);
        ctx.globalAlpha = Math.min(1, p.life / 15);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color; ctx.shadowBlur = 6;
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [effects, type]);
  return <canvas ref={ref} width={320} height={260} className="fx-preview" />;
}

export default function EffectsEditor({ type, effects, onChange, glowing, onGlowing }: {
  type: ElementType; effects: VisualEffect[]; onChange: (e: VisualEffect[]) => void; glowing?: boolean; onGlowing?: (v: boolean) => void;
}) {
  const whenOpts = WHEN[type] || WHEN.block;
  const upd = (id: string, patch: Partial<VisualEffect>) => onChange(effects.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const addFx = (patch: Partial<VisualEffect> = {}) => onChange([...effects, { ...defaultEffect(), when: whenOpts[0].value, ...patch, id: uid() }]);
  return (
    <div className="fx-layout">
      <div className="stack" style={{ flex: 1, minWidth: 0 }}>
        <Card title="Effets de particules" icon={<Sparkles size={16} />} actions={<Btn small kind="primary" icon={<Plus size={14} />} onClick={() => addFx()}>Ajouter un effet</Btn>}>
          <div className="row gap-xs wrap" style={{ marginBottom: 10 }}>
            <span className="muted small">Modèles :</span>
            {QUICK.map((q) => <button key={q.label} className="chip" onClick={() => addFx(q.make())}>{q.label}</button>)}
          </div>
          {!effects.length && <p className="muted">Aucun effet. Ajoutez une aura, un anneau, une spirale… L’aperçu à droite montre le rendu.</p>}
          {effects.map((e, i) => (
            <div key={e.id} className="fx-item">
              <div className="row between">
                <strong>Effet {i + 1}</strong>
                <button className="icon-btn" onClick={() => onChange(effects.filter((x) => x.id !== e.id))}><Trash2 size={15} /></button>
              </div>
              <Field label="Particule">
                <div className="particle-grid">
                  {VANILLA.particle.map((p) => (
                    <button key={p} className={`particle ${e.particle === p ? 'active' : ''}`} onClick={() => upd(e.id, { particle: p })} title={p}>
                      <span className="dot" style={{ background: pColor(p), boxShadow: `0 0 6px ${pColor(p)}` }} />
                      {p.replace('minecraft:', '').replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                <div className="row gap-s" style={{ marginTop: 6 }}>
                  <span className="muted small">Toutes les particules :</span>
                  <McPicker kind="particle" value={e.particle} onChange={(particle) => upd(e.id, { particle })} project={null} />
                </div>
              </Field>
              <Field label="Forme"><Choice value={e.shape} onChange={(shape) => upd(e.id, { shape })} options={SHAPES} /></Field>
              <Grid>
                <Field label="Densité"><Slider value={e.density} min={1} max={12} onChange={(density) => upd(e.id, { density })} /></Field>
                <Field label="Rayon (blocs)"><Slider value={e.radius} min={0.1} max={3} step={0.1} onChange={(radius) => upd(e.id, { radius })} /></Field>
                <Field label="Vitesse d’animation"><Slider value={e.speed} min={0.1} max={4} step={0.1} onChange={(speed) => upd(e.id, { speed })} format={(v) => `×${v}`} /></Field>
                {(e.shape === 'spiral' || e.shape === 'column' || e.shape === 'rise') && <Field label="Hauteur"><Slider value={e.height} min={0.2} max={4} step={0.1} onChange={(height) => upd(e.id, { height })} /></Field>}
                {whenOpts.length > 1 && <Field label="Quand"><Select value={e.when} onChange={(when) => upd(e.id, { when })} options={whenOpts} /></Field>}
              </Grid>
            </div>
          ))}
        </Card>
        {onGlowing && (
          <Card title="Contour lumineux">
            <Toggle value={!!glowing} onChange={onGlowing} label="La créature est entourée d’un contour visible à travers les murs (comme l’effet Surbrillance)" />
          </Card>
        )}
      </div>
      <div className="fx-side">
        <Preview effects={effects} type={type} />
        <p className="muted small">Aperçu approximatif. Dans le jeu, les effets des blocs apparaissent quand un joueur est à proximité ; ceux des créatures et des objets en continu.</p>
      </div>
    </div>
  );
}
