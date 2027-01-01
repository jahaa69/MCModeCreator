// Visionneuse 3D partagée (structures, skins de mobs) : three.js + caméra orbitale.
// - Cadrage automatique : la boîte englobante du contenu tient toujours dans la zone (marge incluse),
//   quelle que soit la forme de la fenêtre (FOV horizontal ET vertical pris en compte).
// - Suit la taille de son conteneur (ResizeObserver) : rien ne déborde, pas de déformation.
// - Rendu à la demande (pas de boucle permanente) et libération complète du GPU dans dispose().
// Chargé à la demande (import dynamique) pour ne pas alourdir le démarrage de l'application.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export { THREE };

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
  readonly controls: OrbitControls;
  /** Contenu affiché (remplacé par setContent) */
  content: THREE.Object3D | null = null;
  /** Boîte utilisée pour le cadrage (par défaut : celle du contenu) */
  private fitBox: THREE.Box3 | null = null;
  private ro: ResizeObserver;
  private frame = 0;
  private disposed = false;

  constructor(private container: HTMLElement, opts: { background?: number | null } = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: opts.background == null, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (opts.background != null) this.scene.background = new THREE.Color(opts.background);
    const el = this.renderer.domElement;
    el.style.display = 'block'; el.style.width = '100%'; el.style.height = '100%'; el.style.touchAction = 'none';
    container.appendChild(el);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(0.6, 1, 0.4);
    this.scene.add(sun);

    this.camera.position.set(1, 0.8, 1.2);
    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => this.render());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
  }

  /** Remplace le contenu ; refit=true recadre la caméra dessus */
  setContent(obj: THREE.Object3D | null, opts: { refit?: boolean; fitBox?: THREE.Box3 } = {}) {
    if (this.content) { this.scene.remove(this.content); disposeTree(this.content); }
    this.content = obj;
    if (obj) this.scene.add(obj);
    if (opts.fitBox) this.fitBox = opts.fitBox.clone();
    if (opts.refit) this.fit();
    else this.render();
  }

  /** Centre la caméra et choisit la distance pour que tout le contenu soit visible, proportions gardées */
  fit(margin = 1.15) {
    const box = this.fitBox && !this.fitBox.isEmpty() ? this.fitBox : this.content ? new THREE.Box3().setFromObject(this.content) : null;
    if (!box || box.isEmpty()) { this.render(); return; }
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(sphere.radius, 0.01);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const tanH = tanV * this.camera.aspect;
    // garde l'angle de vue actuel (ou une vue 3/4 par défaut)
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.8, 1.2);
    dir.normalize();
    // distance minimale pour que les 8 coins de la boîte soient dans le champ (cadrage serré et exact)
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();
    let dist = 0;
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(sphere.center);
      const z = c.dot(dir), x = Math.abs(c.dot(right)) * margin, y = Math.abs(c.dot(camUp)) * margin;
      dist = Math.max(dist, z + x / tanH, z + y / tanV);
    }
    dist = Math.max(dist, r * 1.05);
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).addScaledVector(dir, dist);
    this.camera.near = Math.max(dist / 500, 0.01);
    this.camera.far = dist * 20 + r * 4;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = r * 0.15;
    this.controls.maxDistance = dist * 6;
    this.controls.update();
    this.render();
  }

  /** Remet une vue 3/4 puis recadre */
  resetView() {
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(1, 0.8, 1.2));
    this.fit();
  }

  /** Zoom par bouton : factor < 1 rapproche */
  zoom(factor: number) {
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const len = THREE.MathUtils.clamp(off.length() * factor, this.controls.minDistance || 0.01, this.controls.maxDistance || Infinity);
    this.camera.position.copy(t).addScaledVector(off.normalize(), len);
    this.controls.update();
    this.render();
  }

  resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const before = this.camera.aspect;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // si la forme change beaucoup, on recadre pour ne rien couper
    if (Math.abs(before - this.camera.aspect) > 0.01 && this.content) this.fit();
    else this.render();
  }

  render() {
    if (this.disposed || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.disposed) this.renderer.render(this.scene, this.camera);
    });
  }

  /** Coordonnées normalisées (-1..1) d'un événement souris dans la zone */
  ndc(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.ro.disconnect();
    this.controls.dispose();
    if (this.content) disposeTree(this.content);
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Libère géométries, matériaux et textures d'un sous-arbre */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o: any) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of Object.keys(m)) { const v = (m as any)[k]; if (v && v.isTexture && !v.userData?.keep) v.dispose(); }
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose?.();
  });
}

/** Texture pixel-art (pas de lissage) depuis une image ou un canvas */
export function pixelTexture(src: HTMLImageElement | HTMLCanvasElement): THREE.Texture {
  const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}
