// Aperçu 3D d'une structure : voxels en WebGL (three.js), cadrage automatique sur la taille de la
// structure, rotation libre (glisser), zoom (molette ou boutons), déplacement (clic droit).
// Si WebGL est indisponible, onUnavailable() permet au parent d'afficher l'ancien aperçu 2D.
import { useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type * as V from '../lib/three/viewer';

type ViewerMod = typeof V;
const TRANSPARENT = /glass|water|ice|leaves/;

interface Props {
  voxels: Record<string, string>;
  sizeX: number; sizeY: number; sizeZ: number;
  layer: number;
  colorOf: (id: string) => string;
  /** id de bloc du mod → texture (data URL) */
  textures: Record<string, string | undefined>;
  onUnavailable: () => void;
}

export default function Structure3D({ voxels, sizeX, sizeY, sizeZ, layer, colorOf, textures, onUnavailable }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mod = useRef<ViewerMod | null>(null);
  const viewer = useRef<V.Viewer | null>(null);
  const texCache = useRef(new Map<string, any>());
  const [ready, setReady] = useState(false);
  const lastSize = useRef('');

  // création / destruction de la visionneuse
  useEffect(() => {
    let alive = true;
    import('../lib/three/viewer').then((m) => {
      if (!alive || !host.current) return;
      if (!m.webglAvailable()) { onUnavailable(); return; }
      try {
        mod.current = m;
        viewer.current = new m.Viewer(host.current);
        setReady(true);
      } catch { onUnavailable(); }
    }).catch(() => alive && onUnavailable());
    return () => {
      alive = false;
      viewer.current?.dispose();
      viewer.current = null;
      texCache.current.forEach((t) => t.dispose());
      texCache.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // (re)construction de la scène à chaque modification
  useEffect(() => {
    const m = mod.current, v = viewer.current;
    if (!ready || !m || !v) return;
    let cancelled = false;
    const { THREE } = m;

    const build = async () => {
      // textures des blocs du mod utilisés (chargées une fois, gardées en cache)
      const used = new Set(Object.values(voxels).map((id) => id.split('|')[0]));
      for (const id of used) {
        const src = textures[id];
        if (!src || texCache.current.has(src)) continue;
        const img = await m.loadImage(src);
        if (cancelled) return;
        if (img) { const t = m.pixelTexture(img); t.userData.keep = true; texCache.current.set(src, t); }
      }
      if (cancelled) return;

      const groups = new Map<string, { kind: 'tex' | 'color' | 'glass'; list: { x: number; y: number; z: number; color?: string }[]; src?: string }>();
      for (const [k, raw] of Object.entries(voxels)) {
        const id = raw.split('|')[0];
        if (id === 'minecraft:air') continue;
        const [x, y, z] = k.split(',').map(Number);
        if (x >= sizeX || y >= sizeY || z >= sizeZ) continue;
        const src = textures[id];
        const key = src && texCache.current.has(src) ? 'tex:' + src : TRANSPARENT.test(id) ? 'glass' : 'color';
        if (!groups.has(key)) groups.set(key, { kind: key.startsWith('tex:') ? 'tex' : (key as 'glass' | 'color'), list: [], src });
        groups.get(key)!.list.push({ x, y, z, color: colorOf(raw) });
      }

      const root = new THREE.Group();
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mtx = new THREE.Matrix4();
      const col = new THREE.Color();
      for (const g of groups.values()) {
        const mat = g.kind === 'tex'
          ? new THREE.MeshLambertMaterial({ map: texCache.current.get(g.src!) })
          : new THREE.MeshLambertMaterial({ transparent: g.kind === 'glass', opacity: g.kind === 'glass' ? 0.55 : 1, depthWrite: g.kind !== 'glass' });
        const mesh = new THREE.InstancedMesh(geo.clone(), mat, g.list.length);
        g.list.forEach((p, i) => {
          mtx.makeTranslation(p.x + 0.5, p.y + 0.5, p.z + 0.5);
          mesh.setMatrixAt(i, mtx);
          if (g.kind !== 'tex') { try { col.setStyle(p.color || '#888'); } catch { col.set('#888'); } mesh.setColorAt(i, col); }
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        root.add(mesh);
      }
      geo.dispose();

      // repères : sol quadrillé, contour de la zone, couche en cours
      const pts: number[] = [];
      for (let x = 0; x <= sizeX; x++) pts.push(x, 0, 0, x, 0, sizeZ);
      for (let z = 0; z <= sizeZ; z++) pts.push(0, 0, z, sizeX, 0, z);
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      root.add(new THREE.LineSegments(gGeo, new THREE.LineBasicMaterial({ color: 0x3a4255 })));
      const bounds = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(sizeX, sizeY, sizeZ));
      root.add(new THREE.Box3Helper(bounds, 0x5a6380));
      const plane = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 0.04, sizeZ), new THREE.MeshBasicMaterial({ color: 0x5fbf4a, transparent: true, opacity: 0.18, depthWrite: false }));
      plane.position.set(sizeX / 2, layer + 0.02, sizeZ / 2);
      root.add(plane);

      const sizeKey = `${sizeX}x${sizeY}x${sizeZ}`;
      const refit = lastSize.current !== sizeKey;
      lastSize.current = sizeKey;
      v.setContent(root, { refit, fitBox: bounds });
    };
    const id = requestAnimationFrame(() => { build(); });
    return () => { cancelled = true; cancelAnimationFrame(id); };
  }, [ready, voxels, sizeX, sizeY, sizeZ, layer, colorOf, textures]);

  return (
    <div className="viewer3d">
      <div className="viewer3d-canvas" ref={host} title="Glisser : tourner · Molette : zoom · Clic droit : déplacer" />
      <div className="viewer3d-tools">
        <button className="icon-btn" title="Zoomer" onClick={() => viewer.current?.zoom(0.8)}><ZoomIn size={15} /></button>
        <button className="icon-btn" title="Dézoomer" onClick={() => viewer.current?.zoom(1.25)}><ZoomOut size={15} /></button>
        <button className="icon-btn" title="Recadrer (tout voir)" onClick={() => viewer.current?.fit()}><Maximize2 size={15} /></button>
        <button className="icon-btn" title="Vue de départ" onClick={() => viewer.current?.resetView()}><RotateCcw size={15} /></button>
      </div>
      {!ready && <div className="viewer3d-loading muted small">Chargement de la 3D…</div>}
    </div>
  );
}
