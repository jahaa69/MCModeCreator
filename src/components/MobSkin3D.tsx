// Aperçu 3D d'un skin de mob + peinture directement sur le modèle.
// La texture affichée est le canvas de travail de l'éditeur de pixels (même image, mêmes outils,
// même annuler/refaire) : chaque coup de pinceau, à plat ou en 3D, se voit immédiatement des deux côtés.
// Souris : clic gauche sur le mob = peindre ; clic gauche à côté ou clic droit = tourner ; molette = zoom.
import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type * as V from '../lib/three/viewer';
import type * as M from '../lib/three/mobModel';
import type { Mesh, Vector3 } from 'three';

export interface LiveTexture {
  canvas: HTMLCanvasElement;
  listeners: Set<() => void>;
}

interface Props {
  model: string;
  live: LiveTexture;
  /** outil actif : 'pick' et 'fill' agissent au clic, 'pen' / 'eraser' au glisser */
  tool: string;
  mirror: boolean;
  onStrokeStart: () => void;
  /** pixel touché + zone de la face (pour limiter le pot de peinture) */
  onPaint: (x: number, y: number, rect: M.FaceRect) => void;
  onStrokeEnd: () => void;
  onHover?: (text: string) => void;
  onModelChange?: (model: string) => void;
  big?: boolean;
}

const MODEL_LABELS: Record<string, string> = { pig: '🐷 Quadrupède (cochon)', cow: '🐄 Grand quadrupède (vache)', humanoid: '🧍 Humanoïde' };

export default function MobSkin3D({ model, live, tool, mirror, onStrokeStart, onPaint, onStrokeEnd, onHover, onModelChange, big }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<V.Viewer | null>(null);
  const libs = useRef<{ v: typeof V; m: typeof M } | null>(null);
  const built = useRef<M.BuiltMob | null>(null);
  const tex = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [parts, setParts] = useState<string[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [paintOuter, setPaintOuter] = useState(false);
  const [note, setNote] = useState('');
  // les gestionnaires de souris lisent toujours les dernières valeurs
  const st = useRef({ tool, mirror, onStrokeStart, onPaint, onStrokeEnd, onHover, paintOuter, hidden });
  st.current = { tool, mirror, onStrokeStart, onPaint, onStrokeEnd, onHover, paintOuter, hidden };

  useEffect(() => {
    let alive = true;
    Promise.all([import('../lib/three/viewer'), import('../lib/three/mobModel')]).then(([v, m]) => {
      if (!alive || !host.current) return;
      if (!v.webglAvailable()) { setFailed(true); return; }
      try {
        libs.current = { v, m };
        const vw = new v.Viewer(host.current);
        vw.controls.mouseButtons = { LEFT: v.THREE.MOUSE.ROTATE, MIDDLE: v.THREE.MOUSE.DOLLY, RIGHT: v.THREE.MOUSE.ROTATE };
        vw.controls.enablePan = false;
        viewer.current = vw;
        const t = v.pixelTexture(live.canvas);
        t.userData.keep = true;
        tex.current = t;
        setReady(true);
      } catch { setFailed(true); }
    }).catch(() => alive && setFailed(true));
    const onLive = () => { if (tex.current) { tex.current.needsUpdate = true; viewer.current?.render(); } };
    live.listeners.add(onLive);
    return () => {
      alive = false;
      live.listeners.delete(onLive);
      viewer.current?.dispose();
      viewer.current = null;
      tex.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // (re)construction du modèle
  useEffect(() => {
    const L = libs.current, vw = viewer.current;
    if (!ready || !L || !vw) return;
    const b = L.m.buildMob(model, tex.current);
    built.current = b;
    setParts(b.parts);
    setHidden(new Set());
    setNote(L.m.MOB_MODELS[model]?.note || '');
    vw.camera.position.set(18, 14, 40);
    vw.controls.target.set(0, 0, 0);
    vw.setContent(b.root, { refit: true, fitBox: new L.v.THREE.Box3().setFromObject(b.root) });
  }, [ready, model]);

  // visibilité des parties
  useEffect(() => {
    built.current?.meshes.forEach((m) => { m.visible = !hidden.has(m.userData.part); });
    viewer.current?.render();
  }, [hidden, parts]);

  // peinture : lancer de rayon → coordonnée UV → pixel de la texture
  useEffect(() => {
    const el = host.current, L = libs.current, vw = viewer.current;
    if (!ready || !el || !L || !vw) return;
    const { THREE } = L.v;
    const ray = new THREE.Raycaster();
    let painting = false;
    let last = '';

    const targets = () => (built.current?.meshes || []).filter((m) => m.visible && (st.current.paintOuter ? true : !m.userData.outer));
    const hitAt = (origin: Vector3, dir: Vector3) => {
      ray.set(origin, dir);
      const hits = ray.intersectObjects(targets(), false);
      for (const h of hits) {
        if (!h.uv || h.faceIndex == null) continue;
        const mesh = h.object as Mesh;
        const rect: M.FaceRect = (mesh.geometry.userData.faces as M.FaceRect[])[Math.floor(h.faceIndex / 2)];
        const W = live.canvas.width, H = live.canvas.height;
        const x = Math.min(rect.x + rect.w - 1, Math.max(rect.x, Math.floor(h.uv.x * W)));
        const y = Math.min(rect.y + rect.h - 1, Math.max(rect.y, Math.floor((1 - h.uv.y) * H)));
        return { x, y, rect };
      }
      return null;
    };
    const hitsFor = (e: PointerEvent) => {
      ray.setFromCamera(vw.ndc(e), vw.camera);
      const o = ray.ray.origin.clone(), d = ray.ray.direction.clone();
      const main = hitAt(o, d);
      const out = main ? [main] : [];
      if (main && st.current.mirror) {
        // symétrie gauche/droite : même rayon reflété par rapport au plan x = 0 du mob
        const m2 = hitAt(new THREE.Vector3(-o.x, o.y, o.z), new THREE.Vector3(-d.x, d.y, d.z));
        if (m2 && (m2.x !== main.x || m2.y !== main.y)) out.push(m2);
      }
      return out;
    };
    const paint = (e: PointerEvent) => {
      const hs = hitsFor(e);
      const key = hs.map((h) => `${h.x},${h.y}`).join('|');
      if (key === last) return;
      last = key;
      for (const h of hs) st.current.onPaint(h.x, h.y, h.rect);
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const hs = hitsFor(e);
      if (!hs.length) return; // à côté du mob : la caméra tourne
      e.stopPropagation(); e.preventDefault();
      vw.controls.enabled = false;
      painting = true; last = '';
      el.setPointerCapture?.(e.pointerId);
      st.current.onStrokeStart();
      paint(e);
      if (st.current.tool === 'fill' || st.current.tool === 'pick') painting = false;
    };
    const move = (e: PointerEvent) => {
      if (painting) { paint(e); return; }
      const h = hitsFor(e)[0];
      st.current.onHover?.(h ? `${h.x},${h.y} — ${h.rect.part} (${h.rect.face})` : '');
      el.style.cursor = h ? 'crosshair' : 'grab';
    };
    const up = () => {
      if (!vw.controls.enabled) { vw.controls.enabled = true; st.current.onStrokeEnd(); }
      painting = false;
    };
    el.addEventListener('pointerdown', down, true); // capture : passe avant la caméra
    el.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', () => st.current.onHover?.(''));
    return () => {
      el.removeEventListener('pointerdown', down, true);
      el.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [ready, live]);

  const toggle = (p: string) => setHidden((h) => { const n = new Set(h); n.has(p) ? n.delete(p) : n.add(p); return n; });
  const isolate = (p: string) => setHidden((h) => (h.size === parts.length - 1 && !h.has(p) ? new Set() : new Set(parts.filter((x) => x !== p))));
  const hasOuter = parts.includes('Chapeau');

  if (failed) return <div className="skin3d-fail muted small">L’aperçu 3D n’est pas disponible sur cet ordinateur (WebGL désactivé). L’édition à plat reste possible.</div>;
  return (
    <div className={`skin3d ${big ? 'big' : ''}`}>
      <div className="viewer3d">
        <div className="viewer3d-canvas" ref={host} title="Clic sur le mob : peindre · Glisser à côté ou clic droit : tourner · Molette : zoom" />
        <div className="viewer3d-tools">
          <button className="icon-btn" title="Zoomer" onClick={() => viewer.current?.zoom(0.8)}><ZoomIn size={15} /></button>
          <button className="icon-btn" title="Dézoomer" onClick={() => viewer.current?.zoom(1.25)}><ZoomOut size={15} /></button>
          <button className="icon-btn" title="Recadrer" onClick={() => viewer.current?.fit()}><Maximize2 size={15} /></button>
          <button className="icon-btn" title="Vue de face" onClick={() => { const v = viewer.current; if (!v) return; v.camera.position.set(v.controls.target.x, v.controls.target.y, v.controls.target.z + 1); v.fit(); }}><RotateCcw size={15} /></button>
        </div>
        {!ready && <div className="viewer3d-loading muted small">Chargement de la 3D…</div>}
      </div>
      <div className="skin3d-side">
        {onModelChange && (
          <select className="input" value={model} onChange={(e) => onModelChange(e.target.value)} title="Forme du corps (même réglage que dans Propriétés)">
            {Object.entries(MODEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        )}
        <div className="skin3d-parts">
          {parts.filter((p) => p !== 'Chapeau').map((p) => (
            <div key={p} className={`skin3d-part ${hidden.has(p) ? 'off' : ''}`}>
              <button className="icon-btn" title={hidden.has(p) ? 'Afficher' : 'Masquer'} onClick={() => toggle(p)}>{hidden.has(p) ? <EyeOff size={13} /> : <Eye size={13} />}</button>
              <button className="skin3d-name" title="Isoler cette partie (recliquer pour tout réafficher)" onClick={() => isolate(p)}>{p}</button>
            </div>
          ))}
        </div>
        {hasOuter && (
          <div className="skin3d-layer">
            <label className="row gap-s small"><input type="checkbox" checked={!hidden.has('Chapeau')} onChange={() => toggle('Chapeau')} /> Couche extérieure visible</label>
            <label className="row gap-s small"><input type="checkbox" checked={paintOuter} disabled={hidden.has('Chapeau')} onChange={(e) => setPaintOuter(e.target.checked)} /> Peindre sur la couche extérieure (chapeau, casque…)</label>
          </div>
        )}
        {note && <p className="muted small">{note}</p>}
      </div>
    </div>
  );
}
