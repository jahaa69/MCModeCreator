import { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, PaintBucket, Pipette, Undo2, Redo2, FlipHorizontal, Upload, Download, Wand2, Grid3x3, Trash2 } from 'lucide-react';
import { boxFaces, generateMobTexture, generateTexture, MOB_UV, TEXTURE_STYLES, hexToRgb, rgbToHex, type TextureStyle } from '../lib/textures';
import { api, isDesktop } from '../api';
import { Btn } from './ui';
import MobSkin3D, { type LiveTexture } from './MobSkin3D';
import type { FaceRect } from '../lib/three/mobModel';

type Tool = 'pen' | 'eraser' | 'fill' | 'pick';
const PALETTE = ['#000000', '#3c3c3c', '#7d7d7d', '#bcbcbc', '#ffffff', '#5d4037', '#8d6e63', '#c8834a', '#e53950', '#ff7043', '#ffca28', '#fff176', '#66bb6a', '#2e7d32', '#26c6da', '#3f76e4', '#7c4dff', '#ab47bc', '#f48fb1', '#ffd5b0'];

interface Props {
  value?: string;
  onChange: (dataUrl: string) => void;
  width?: number;
  height?: number;
  kind: 'block' | 'item' | 'mob';
  mobModel?: string;
  preview?: 'cube' | 'flat';
  /** créature : changer la forme du corps depuis l'aperçu 3D */
  onModelChange?: (model: string) => void;
}

type View = 'flat' | '3d' | 'both';
/** Éditeur qui reçoit les raccourcis clavier : le dernier utilisé (plusieurs éditeurs peuvent être affichés) */
let activeEditor: object | null = null;

export default function PixelEditor({ value, onChange, width = 16, height = 16, kind, mobModel, preview = 'flat', onModelChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const data = useRef<ImageData | null>(null);
  const undo = useRef<ImageData[]>([]);
  const redo = useRef<ImageData[]>([]);
  const drawing = useRef(false);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#e53950');
  const [mirror, setMirror] = useState(false);
  const [grid, setGrid] = useState(true);
  const [showUv, setShowUv] = useState(kind === 'mob');
  const [genStyle, setGenStyle] = useState<string>(kind === 'item' ? 'gem' : kind === 'mob' ? 'mob' : 'stone');
  const [genColor, setGenColor] = useState('#26c6da');
  const [genColor2, setGenColor2] = useState('#1b5e20');
  const [hover, setHover] = useState<string>('');
  const [, force] = useState(0);
  const W = width, H = height;
  const me = useRef({});
  useEffect(() => {
    if (!activeEditor) activeEditor = me.current;
    return () => { if (activeEditor === me.current) activeEditor = null; };
  }, []);
  const [view, setView] = useState<View>('both');
  const show3d = kind === 'mob' && view !== 'flat';
  const showFlat = kind !== 'mob' || view !== '3d';
  const zoom = Math.max(1, Math.floor(Math.min((show3d ? 384 : 448) / W, (show3d ? 384 : 448) / H)));
  // canvas de travail partagé avec l'aperçu 3D (même image, mise à jour à chaque coup de pinceau)
  const live = useRef<LiveTexture | null>(null);
  if (!live.current) { const c = document.createElement('canvas'); c.width = W; c.height = H; live.current = { canvas: c, listeners: new Set() }; }
  const uv = kind === 'mob' ? MOB_UV[mobModel || 'pig'] : null;

  // Chargement de l'image
  useEffect(() => {
    const img = new Image();
    const load = (src?: HTMLImageElement) => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d')!;
      if (src) { ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, W, H); }
      data.current = ctx.getImageData(0, 0, W, H);
      undo.current = []; redo.current = [];
      render();
    };
    if (value) { img.onload = () => load(img); img.onerror = () => load(); img.src = value; } else load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, W, H]);

  function render() {
    const d = data.current;
    if (d && live.current) {
      const lc = live.current.canvas;
      if (lc.width !== W || lc.height !== H) { lc.width = W; lc.height = H; }
      lc.getContext('2d')!.putImageData(d, 0, 0);
      live.current.listeners.forEach((f) => f());
    }
    const cv = canvasRef.current;
    if (!cv || !d) return;
    const ctx = cv.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    // damier de transparence
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#3a3f4b' : '#2d313b';
      ctx.fillRect(x * zoom, y * zoom, zoom, zoom);
    }
    ctx.drawImage(live.current!.canvas, 0, 0, W * zoom, H * zoom);
    if (uv && showUv) {
      ctx.lineWidth = 1;
      uv.boxes.forEach((b, i) => {
        const hue = (i * 57) % 360;
        boxFaces(b).forEach((f) => {
          ctx.strokeStyle = `hsla(${hue},90%,65%,0.9)`;
          ctx.strokeRect(f.x * zoom + 0.5, f.y * zoom + 0.5, f.w * zoom - 1, f.h * zoom - 1);
        });
        ctx.fillStyle = `hsla(${hue},90%,75%,1)`;
        ctx.font = `bold ${Math.max(9, zoom * 1.4)}px sans-serif`;
        ctx.fillText(b.name, (b.u + b.d) * zoom + 2, (b.v + b.d) * zoom + Math.max(10, zoom * 1.6));
      });
    }
    if (grid && zoom >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      for (let x = 0; x <= W; x++) { ctx.beginPath(); ctx.moveTo(x * zoom + 0.5, 0); ctx.lineTo(x * zoom + 0.5, H * zoom); ctx.stroke(); }
      for (let y = 0; y <= H; y++) { ctx.beginPath(); ctx.moveTo(0, y * zoom + 0.5); ctx.lineTo(W * zoom, y * zoom + 0.5); ctx.stroke(); }
    }
  }
  useEffect(render);

  const pos = (e: React.MouseEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / zoom), y: Math.floor((e.clientY - r.top) / zoom) };
  };
  const setPx = (x: number, y: number, rgba: [number, number, number, number]) => {
    const d = data.current!;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    d.data[i] = rgba[0]; d.data[i + 1] = rgba[1]; d.data[i + 2] = rgba[2]; d.data[i + 3] = rgba[3];
  };
  const getPx = (x: number, y: number) => { const i = (y * W + x) * 4; const a = data.current!.data; return [a[i], a[i + 1], a[i + 2], a[i + 3]] as const; };
  const snapshot = () => { undo.current.push(new ImageData(new Uint8ClampedArray(data.current!.data), W, H)); if (undo.current.length > 60) undo.current.shift(); redo.current = []; };
  const commit = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d')!.putImageData(data.current!, 0, 0);
    onChange(c.toDataURL('image/png'));
  };

  /** rect : limite le pot de peinture à une face (peinture 3D) ; from3d : la symétrie est gérée par la 3D */
  const apply = (x: number, y: number, rect?: FaceRect, from3d = false) => {
    const [r, g, b] = hexToRgb(color);
    const paint = (px: number) => {
      if (tool === 'pen') setPx(px, y, [r, g, b, 255]);
      if (tool === 'eraser') setPx(px, y, [0, 0, 0, 0]);
    };
    if (tool === 'pick') { const p = getPx(x, y); setColor(rgbToHex([p[0], p[1], p[2]])); setTool('pen'); return; }
    if (tool === 'fill') {
      const target = getPx(x, y).join(',');
      if (target === `${r},${g},${b},255`) return;
      const stack = [[x, y]];
      const seen = new Set<number>();
      while (stack.length) {
        const [cx, cy] = stack.pop()!;
        if (cx < 0 || cy < 0 || cx >= W || cy >= H || seen.has(cy * W + cx)) continue;
        if (rect && (cx < rect.x || cy < rect.y || cx >= rect.x + rect.w || cy >= rect.y + rect.h)) continue;
        seen.add(cy * W + cx);
        if (getPx(cx, cy).join(',') !== target) continue;
        setPx(cx, cy, [r, g, b, 255]);
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
    } else {
      paint(x);
      if (mirror && !from3d && kind !== 'mob') paint(W - 1 - x);
    }
    render();
  };

  const regenerate = () => {
    snapshot();
    const url = kind === 'mob' ? generateMobTexture(mobModel || 'pig', genColor, genColor2, Math.floor(Math.random() * 999)) : generateTexture(genStyle as TextureStyle, genColor, Math.floor(Math.random() * 999), W);
    onChange(url);
  };

  const doUndo = () => { const s = undo.current.pop(); if (!s) return; redo.current.push(data.current!); data.current = s; render(); commit(); };
  const doRedo = () => { const s = redo.current.pop(); if (!s) return; undo.current.push(data.current!); data.current = s; render(); commit(); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // pas de raccourci pendant la saisie (champs, zones de texte, menus, éditeur de code)
      const el = e.target as HTMLElement | null;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable || el.closest?.('.monaco-editor, .blocklyWidgetDiv'))) return;
      if (e.altKey || e.metaKey || (!e.ctrlKey && e.shiftKey)) return;
      if (activeEditor !== me.current) return;
      if (e.ctrlKey && e.key === 'z') { e.preventDefault(); doUndo(); }
      if (e.ctrlKey && e.key === 'y') { e.preventDefault(); doRedo(); }
      if (e.key === 'b') setTool('pen');
      if (e.key === 'e') setTool('eraser');
      if (e.key === 'g') setTool('fill');
      if (e.key === 'i') setTool('pick');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const importPng = async () => {
    if (isDesktop) { const url = await api.pickImage(); if (url) onChange(url); return; }
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/png';
    input.onchange = () => { const f = input.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => onChange(String(r.result)); r.readAsDataURL(f); };
    input.click();
  };
  const exportPng = () => { const a = document.createElement('a'); a.href = value || ''; a.download = 'texture.png'; a.click(); };
  const clear = () => { snapshot(); data.current = new ImageData(W, H); render(); commit(); };

  const tools: { id: Tool; icon: JSX.Element; label: string }[] = [
    { id: 'pen', icon: <Brush size={17} />, label: 'Crayon (B)' },
    { id: 'eraser', icon: <Eraser size={17} />, label: 'Gomme (E)' },
    { id: 'fill', icon: <PaintBucket size={17} />, label: 'Remplir (G)' },
    { id: 'pick', icon: <Pipette size={17} />, label: 'Pipette (I)' },
  ];
  const styles = TEXTURE_STYLES.filter((s) => kind !== 'mob' && s.for.includes(kind as 'block' | 'item'));

  return (
    <div className="pixel-editor" onPointerDownCapture={() => { activeEditor = me.current; }}>
      <div className="pe-toolbar">
        {tools.map((t) => (
          <button key={t.id} className={`icon-btn ${tool === t.id ? 'active' : ''}`} title={t.label} onClick={() => setTool(t.id)}>{t.icon}</button>
        ))}
        <span className="sep" />
        <button className={`icon-btn ${mirror ? 'active' : ''}`} title={kind === 'mob' ? 'Symétrie gauche / droite (sur le modèle 3D)' : 'Symétrie horizontale'} onClick={() => setMirror(!mirror)}><FlipHorizontal size={17} /></button>
        <button className={`icon-btn ${grid ? 'active' : ''}`} title="Grille" onClick={() => setGrid(!grid)}><Grid3x3 size={17} /></button>
        {uv && <button className={`icon-btn ${showUv ? 'active' : ''}`} title="Afficher le patron (où va chaque partie du corps)" onClick={() => setShowUv(!showUv)}>UV</button>}
        <span className="sep" />
        <button className="icon-btn" title="Annuler (Ctrl+Z)" onClick={doUndo}><Undo2 size={17} /></button>
        <button className="icon-btn" title="Rétablir (Ctrl+Y)" onClick={doRedo}><Redo2 size={17} /></button>
        <button className="icon-btn" title="Tout effacer" onClick={clear}><Trash2 size={17} /></button>
        <span className="sep" />
        <button className="icon-btn" title="Importer un PNG" onClick={importPng}><Upload size={17} /></button>
        <button className="icon-btn" title="Exporter en PNG" onClick={exportPng}><Download size={17} /></button>
        {kind === 'mob' && (
          <>
            <span className="sep" />
            <div className="pe-views" role="group" aria-label="Vue">
              {([['flat', 'À plat'], ['3d', 'Sur le modèle 3D'], ['both', 'Les deux']] as const).map(([v, l]) => (
                <button key={v} className={`chip ${view === v ? 'active' : ''}`} onClick={() => setView(v)}>{l}</button>
              ))}
            </div>
          </>
        )}
        <span className="pe-info">{W}×{H} {hover && `· ${hover}`}</span>
      </div>
      <div className="pe-main">
        {showFlat && <canvas
          ref={canvasRef}
          width={W * zoom}
          height={H * zoom}
          className={`pe-canvas tool-${tool}`}
          onMouseDown={(e) => { drawing.current = true; snapshot(); const p = pos(e); apply(p.x, p.y); }}
          onMouseMove={(e) => {
            const p = pos(e);
            const part = uv?.boxes.find((b) => boxFaces(b).some((f) => p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h));
            const face = part && boxFaces(part).find((f) => p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h);
            setHover(`${p.x},${p.y}${part ? ` — ${part.name} (${face?.face})` : ''}`);
            if (drawing.current && (tool === 'pen' || tool === 'eraser')) apply(p.x, p.y);
          }}
          onMouseUp={() => { if (drawing.current) { drawing.current = false; commit(); force((n) => n + 1); } }}
          onMouseLeave={() => { if (drawing.current) { drawing.current = false; commit(); } setHover(''); }}
        />}
        {show3d && (
          <MobSkin3D key={`${mobModel}-${W}x${H}`}
            model={mobModel || 'pig'} live={live.current!} tool={tool} mirror={mirror} big={view === '3d'}
            onStrokeStart={() => snapshot()}
            onPaint={(x, y, rect) => apply(x, y, rect, true)}
            onStrokeEnd={() => { commit(); force((n) => n + 1); }}
            onHover={setHover}
            onModelChange={onModelChange}
          />
        )}
        <div className="pe-side">
          <div className="pe-current" style={{ background: color }} />
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="pe-colorpick" />
          <div className="palette">
            {PALETTE.map((c) => <button key={c} style={{ background: c }} className={c === color ? 'active' : ''} onClick={() => { setColor(c); if (tool === 'eraser' || tool === 'pick') setTool('pen'); }} />)}
          </div>
          <div className="pe-gen">
            <div className="pe-gen-title"><Wand2 size={14} /> Générer automatiquement</div>
            {kind !== 'mob' && (
              <select className="input" value={genStyle} onChange={(e) => setGenStyle(e.target.value)}>
                {styles.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            )}
            <div className="row gap-s">
              <input type="color" value={genColor} onChange={(e) => setGenColor(e.target.value)} title="Couleur principale" />
              {kind === 'mob' && <input type="color" value={genColor2} onChange={(e) => setGenColor2(e.target.value)} title="Couleur secondaire" />}
              <Btn small kind="primary" onClick={regenerate} icon={<Wand2 size={14} />}>Générer</Btn>
            </div>
          </div>
          {!show3d && <div className="pe-preview">
            <div className="pe-gen-title">Aperçu</div>
            {preview === 'cube' && value ? (
              <div className="cube-wrap">
                <div className="cube">
                  <div className="face top" style={{ backgroundImage: `url(${value})` }} />
                  <div className="face front" style={{ backgroundImage: `url(${value})` }} />
                  <div className="face right" style={{ backgroundImage: `url(${value})` }} />
                </div>
              </div>
            ) : value ? <img src={value} className="pixelated pe-flat" alt="" /> : null}
          </div>}
        </div>
      </div>
    </div>
  );
}
