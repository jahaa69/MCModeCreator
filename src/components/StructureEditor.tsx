import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Structure3D from './Structure3D';
import { ChevronDown, ChevronUp, Eraser, Layers, PaintBucket, Copy, Trash2, Ban } from 'lucide-react';
import type { ModProject, StructureData } from '../types';
import { NumberInput, Field } from './ui';

export const STRUCTURE_BLOCKS: { id: string; color: string; name: string }[] = [
  { id: 'minecraft:stone', color: '#7d7d7d', name: 'Pierre' },
  { id: 'minecraft:cobblestone', color: '#6b6b6b', name: 'Pierre taillée' },
  { id: 'minecraft:stone_bricks', color: '#8a8a8a', name: 'Briques de pierre' },
  { id: 'minecraft:bricks', color: '#9a4f3b', name: 'Briques' },
  { id: 'minecraft:oak_planks', color: '#b08a50', name: 'Planches chêne' },
  { id: 'minecraft:spruce_planks', color: '#6e4f2f', name: 'Planches sapin' },
  { id: 'minecraft:oak_log', color: '#6b5232', name: 'Bûche chêne' },
  { id: 'minecraft:oak_slab', color: '#c19a5b', name: 'Dalle chêne' },
  { id: 'minecraft:oak_fence', color: '#a0784a', name: 'Barrière' },
  { id: 'minecraft:glass', color: '#bfe4f0', name: 'Verre' },
  { id: 'minecraft:sandstone', color: '#d9cc8f', name: 'Grès' },
  { id: 'minecraft:quartz_block', color: '#ece6df', name: 'Quartz' },
  { id: 'minecraft:white_wool', color: '#e9ecec', name: 'Laine blanche' },
  { id: 'minecraft:red_wool', color: '#a12722', name: 'Laine rouge' },
  { id: 'minecraft:dirt', color: '#86603f', name: 'Terre' },
  { id: 'minecraft:grass_block', color: '#5f9e3a', name: 'Herbe' },
  { id: 'minecraft:oak_leaves', color: '#3f7a1f', name: 'Feuilles' },
  { id: 'minecraft:obsidian', color: '#1d1430', name: 'Obsidienne' },
  { id: 'minecraft:glowstone', color: '#f6d87a', name: 'Pierre lumineuse' },
  { id: 'minecraft:lantern', color: '#e0a040', name: 'Lanterne' },
  { id: 'minecraft:ladder', color: '#9c7a45', name: 'Échelle' },
  { id: 'minecraft:chest', color: '#a8762c', name: 'Coffre' },
  { id: 'minecraft:iron_block', color: '#dcdcdc', name: 'Bloc de fer' },
  { id: 'minecraft:gold_block', color: '#f5d33b', name: 'Bloc d’or' },
  { id: 'minecraft:diamond_block', color: '#62ede4', name: 'Bloc de diamant' },
  { id: 'minecraft:water', color: '#3f76e4', name: 'Eau' },
  { id: 'minecraft:lava', color: '#e8601c', name: 'Lave' },
];
const AIR = 'minecraft:air';

function colorOf(raw: string, modColors: Record<string, string>) {
  const id = raw.split('|')[0];
  if (modColors[id]) return modColors[id];
  const b = STRUCTURE_BLOCKS.find((x) => x.id === id);
  if (b) return b.color;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(h) % 360},45%,55%)`;
}

/** Couleur moyenne d'une texture (pour afficher les blocs du mod) */
function useModColors(project: ModProject) {
  const [colors, setColors] = useState<Record<string, string>>({});
  useEffect(() => {
    const out: Record<string, string> = {};
    const els = project.elements.filter((e) => (e.type === 'block' || e.type === 'ore') && e.texture);
    let pending = els.length;
    els.forEach((e) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 1; c.height = 1;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        out[`${project.modId}:${e.registryName}`] = `rgb(${r},${g},${b})`;
        if (--pending === 0) setColors({ ...out });
      };
      img.src = e.texture!;
    });
  }, [project]);
  return colors;
}

export default function StructureEditor({ data, onChange, project }: { data: StructureData; onChange: (patch: Partial<StructureData>) => void; project: ModProject }) {
  const [layer, setLayer] = useState(0);
  const [brush, setBrush] = useState('minecraft:oak_planks');
  const [mode, setMode] = useState<'paint' | 'erase' | 'air'>('paint');
  const painting = useRef(false);
  const modColors = useModColors(project);
  const iso = useRef<HTMLCanvasElement>(null);
  const [rot, setRot] = useState(0);
  const [no3d, setNo3d] = useState(false);
  const { sizeX, sizeY, sizeZ, voxels } = data;
  const cell = Math.max(14, Math.min(34, Math.floor(420 / Math.max(sizeX, sizeZ))));
  const lootChests = project.elements.filter((e) => e.type === 'loot').flatMap((e) => [
    { id: `minecraft:chest|loot:${project.modId}:chests/${e.registryName}`, name: '🎁 Coffre : ' + e.name },
    { id: `minecraft:barrel|loot:${project.modId}:chests/${e.registryName}`, name: '🛢️ Tonneau : ' + e.name },
  ]);
  const modBlocks = project.elements.filter((e) => e.type === 'block' || e.type === 'ore' || e.type === 'machine').map((e) => ({ id: `${project.modId}:${e.registryName}`, name: '★ ' + e.name, texture: e.texture }));

  const set = (x: number, z: number) => {
    const k = `${x},${layer},${z}`;
    const next = { ...voxels };
    if (mode === 'erase') delete next[k];
    else next[k] = mode === 'air' ? AIR : brush;
    if (next[k] === voxels[k] && (mode !== 'erase' || !(k in voxels))) return;
    onChange({ voxels: next });
  };
  const layerOp = (op: 'fill' | 'clear' | 'copy') => {
    const next = { ...voxels };
    for (let x = 0; x < sizeX; x++) for (let z = 0; z < sizeZ; z++) {
      const k = `${x},${layer},${z}`;
      if (op === 'fill') next[k] = brush;
      if (op === 'clear') delete next[k];
      if (op === 'copy') { const below = voxels[`${x},${layer - 1},${z}`]; if (below) next[k] = below; else delete next[k]; }
    }
    onChange({ voxels: next });
  };
  const colorFn = useCallback((id: string) => colorOf(id, modColors), [modColors]);
  const texMap = useMemo(() => Object.fromEntries(modBlocks.map((b) => [b.id, b.texture])), [project]);
  const count = useMemo(() => Object.values(voxels).filter((v) => v !== AIR).length, [voxels]);

  // Aperçu isométrique 2D (secours si WebGL indisponible) : l'échelle est calculée pour que toute la
  // zone X×Y×Z tienne dans le canvas, quelle que soit la taille de la structure.
  useEffect(() => {
    const cv = iso.current;
    if (!cv || !no3d) return;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const [rx, rz] = rot % 2 ? [sizeZ, sizeX] : [sizeX, sizeZ];
    const spanW = rx + rz + 2, spanH = (rx + rz) / 2 + sizeY + 1;
    const s = Math.max(1, Math.min((cv.width - 16) / spanW, (cv.height - 16) / spanH));
    const ox = cv.width / 2 + (rz - rx) * s / 2, oy = cv.height / 2 - ((rx + rz) / 2 + 1 - sizeY) * s / 2;
    const list = Object.entries(voxels)
      .filter(([, id]) => id !== AIR)
      .map(([k, id]) => { let [x, y, z] = k.split(',').map(Number); for (let i = 0; i < rot; i++) [x, z] = [sizeZ - 1 - z, x]; return { x, y, z, id }; })
      .filter((v) => v.y < sizeY)
      .sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);
    const shadeColor = (c: string, f: number) => `color-mix(in srgb, ${c} ${Math.round(f * 100)}%, black)`;
    for (const v of list) {
      const px = ox + (v.x - v.z) * s, py = oy + (v.x + v.z) * s / 2 - v.y * s;
      const c = colorOf(v.id, modColors);
      const poly = (pts: number[][], fill: string) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
      poly([[px, py - s], [px + s, py - s / 2], [px, py], [px - s, py - s / 2]], c);
      poly([[px - s, py - s / 2], [px, py], [px, py + s], [px - s, py + s / 2]], shadeColor(c, 0.75));
      poly([[px + s, py - s / 2], [px, py], [px, py + s], [px + s, py + s / 2]], shadeColor(c, 0.55));
    }
  }, [voxels, sizeX, sizeY, sizeZ, modColors, rot, no3d]);

  return (
    <div className="structure-editor">
      <div className="se-left">
        <div className="row gap-s wrap">
          <Field label="Largeur X" inline><NumberInput value={sizeX} min={1} max={48} onChange={(v) => onChange({ sizeX: Math.max(1, Math.min(48, Math.round(v))) })} /></Field>
          <Field label="Hauteur Y" inline><NumberInput value={sizeY} min={1} max={48} onChange={(v) => { onChange({ sizeY: Math.max(1, Math.min(48, Math.round(v))) }); setLayer((l) => Math.min(l, v - 1)); }} /></Field>
          <Field label="Profondeur Z" inline><NumberInput value={sizeZ} min={1} max={48} onChange={(v) => onChange({ sizeZ: Math.max(1, Math.min(48, Math.round(v))) })} /></Field>
        </div>
        <div className="se-layerbar">
          <Layers size={16} />
          <button className="icon-btn" onClick={() => setLayer(Math.max(0, layer - 1))}><ChevronDown size={16} /></button>
          <strong>Couche Y = {layer}</strong> / {sizeY - 1}
          <button className="icon-btn" onClick={() => setLayer(Math.min(sizeY - 1, layer + 1))}><ChevronUp size={16} /></button>
          <input type="range" min={0} max={sizeY - 1} value={layer} onChange={(e) => setLayer(+e.target.value)} />
          <span className="sep" />
          <button className={`icon-btn ${mode === 'paint' ? 'active' : ''}`} onClick={() => setMode('paint')} title="Peindre"><PaintBucket size={16} /></button>
          <button className={`icon-btn ${mode === 'erase' ? 'active' : ''}`} onClick={() => setMode('erase')} title="Effacer (laisse le terrain naturel)"><Eraser size={16} /></button>
          <button className={`icon-btn ${mode === 'air' ? 'active' : ''}`} onClick={() => setMode('air')} title="Vide forcé (creuse le terrain)"><Ban size={16} /></button>
          <button className="icon-btn" onClick={() => layerOp('fill')} title="Remplir la couche avec le bloc choisi">▦</button>
          <button className="icon-btn" onClick={() => layerOp('copy')} title="Copier la couche du dessous" disabled={layer === 0}><Copy size={16} /></button>
          <button className="icon-btn" onClick={() => layerOp('clear')} title="Vider la couche"><Trash2 size={16} /></button>
        </div>
        <div className="se-grid-wrap">
        <div
          className="se-grid"
          style={{ gridTemplateColumns: `repeat(${sizeX}, ${cell}px)`, gridTemplateRows: `repeat(${sizeZ}, ${cell}px)` }}
          onMouseLeave={() => (painting.current = false)}
          onMouseUp={() => (painting.current = false)}
        >
          {Array.from({ length: sizeZ }).flatMap((_, z) =>
            Array.from({ length: sizeX }).map((__, x) => {
              const id = voxels[`${x},${layer},${z}`];
              const below = layer > 0 ? voxels[`${x},${layer - 1},${z}`] : undefined;
              const modTex = id && modBlocks.find((m) => m.id === id)?.texture;
              return (
                <div
                  key={`${x}-${z}`}
                  className={`se-cell ${id === AIR ? 'air' : ''} ${id?.includes('|loot:') ? 'loot' : ''}`}
                  title={`${x}, ${layer}, ${z}${id ? ' — ' + id : ''}`}
                  style={{
                    background: id && id !== AIR ? (modTex ? `url(${modTex}) center/cover` : colorOf(id, modColors)) : below && below !== AIR ? `color-mix(in srgb, ${colorOf(below, modColors)} 25%, transparent)` : undefined,
                  }}
                  onMouseDown={() => { painting.current = true; set(x, z); }}
                  onMouseEnter={() => painting.current && set(x, z)}
                />
              );
            }),
          )}
        </div>
        </div>
        <p className="muted small">Cliquez-glissez pour peindre. Les cases vides gardent le terrain naturel ; « vide forcé » le creuse. {count} blocs.</p>
      </div>
      <div className="se-right">
        <div className="se-palette">
          {lootChests.map((b) => (
            <button key={b.id} className={`se-block loot ${brush === b.id ? 'active' : ''}`} onClick={() => { setBrush(b.id); setMode('paint'); }} title={b.id.split('|')[1]}>
              <span className="sw" style={{ background: '#a8762c' }} />{b.name}
            </button>
          ))}
          {!lootChests.length && <div className="se-hint muted small">🎁 Pour des coffres remplis automatiquement : ajoutez une « Table de butin » au mod.</div>}
          {modBlocks.map((b) => (
            <button key={b.id} className={`se-block ${brush === b.id ? 'active' : ''}`} onClick={() => { setBrush(b.id); setMode('paint'); }} title={b.id}>
              <span className="sw pixelated" style={{ background: b.texture ? `url(${b.texture}) center/cover` : colorOf(b.id, modColors) }} />{b.name}
            </button>
          ))}
          {STRUCTURE_BLOCKS.map((b) => (
            <button key={b.id} className={`se-block ${brush === b.id ? 'active' : ''}`} onClick={() => { setBrush(b.id); setMode('paint'); }} title={b.id}>
              <span className="sw" style={{ background: b.color }} />{b.name}
            </button>
          ))}
        </div>
        {!no3d ? (
          <div className="se-3d">
            <Structure3D voxels={voxels} sizeX={sizeX} sizeY={sizeY} sizeZ={sizeZ} layer={layer} colorOf={colorFn} textures={texMap} onUnavailable={() => setNo3d(true)} />
            <span className="muted small">Aperçu 3D — glisser pour tourner, molette pour zoomer. La couche en cours est surlignée en vert.</span>
          </div>
        ) : (
          <div className="se-iso">
            <canvas ref={iso} width={360} height={300} onClick={() => setRot((rot + 1) % 4)} title="Cliquez pour tourner" />
            <span className="muted small">Aperçu simplifié (3D indisponible sur cet ordinateur) — cliquez pour tourner</span>
          </div>
        )}
      </div>
    </div>
  );
}
