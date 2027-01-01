// Modèles 3D des mobs, reproduits d'après les modèles vanilla utilisés par le mod généré
// (HumanoidModel couche ZOMBIE, PigModel, CowModel) : mêmes boîtes, mêmes pivots, même
// dépliage UV que Minecraft → l'aperçu montre exactement ce que donnera la texture en jeu.
// Les coordonnées sont celles de Minecraft (y vers le bas, avant = -z, sol à y = 24) ; la racine
// est tournée de 180° autour de X pour revenir en repère three.js (y vers le haut, avant = +z).
import { THREE } from './viewer';

export interface MobCube {
  /** Nom de la partie (même nom que dans le patron MOB_UV quand c'est la même zone) */
  part: string;
  u: number; v: number;
  /** coin de la boîte dans le repère de la partie + taille (pixels) */
  x: number; y: number; z: number; w: number; h: number; d: number;
  inflate?: number;
  mirror?: boolean;
  /** couche extérieure (chapeau) : transparente, peinte séparément */
  outer?: boolean;
}
export interface MobPart { pivot: [number, number, number]; rotX?: number; cubes: MobCube[] }
export interface MobModelDef { width: number; height: number; parts: MobPart[]; note?: string }

const leg = (part: string, px: number, pz: number, h: number, py: number, mirror = false): MobPart => ({
  pivot: [px, py, pz], cubes: [{ part, u: 0, v: 16, x: -2, y: 0, z: -2, w: 4, h, d: 4, mirror }],
});

export const MOB_MODELS: Record<string, MobModelDef> = {
  humanoid: {
    width: 64, height: 64,
    note: 'Comme dans Minecraft (modèle du zombie), le bras et la jambe gauches reprennent en miroir la texture du bras et de la jambe droits.',
    parts: [
      { pivot: [0, 0, 0], cubes: [
        { part: 'Tête', u: 0, v: 0, x: -4, y: -8, z: -4, w: 8, h: 8, d: 8 },
        { part: 'Chapeau', u: 32, v: 0, x: -4, y: -8, z: -4, w: 8, h: 8, d: 8, inflate: 0.5, outer: true },
      ] },
      { pivot: [0, 0, 0], cubes: [{ part: 'Corps', u: 16, v: 16, x: -4, y: 0, z: -2, w: 8, h: 12, d: 4 }] },
      { pivot: [-5, 2, 0], cubes: [{ part: 'Bras D', u: 40, v: 16, x: -3, y: -2, z: -2, w: 4, h: 12, d: 4 }] },
      { pivot: [5, 2, 0], cubes: [{ part: 'Bras G', u: 40, v: 16, x: -1, y: -2, z: -2, w: 4, h: 12, d: 4, mirror: true }] },
      { pivot: [-1.9, 12, 0], cubes: [{ part: 'Jambe D', u: 0, v: 16, x: -2, y: 0, z: -2, w: 4, h: 12, d: 4 }] },
      { pivot: [1.9, 12, 0], cubes: [{ part: 'Jambe G', u: 0, v: 16, x: -2, y: 0, z: -2, w: 4, h: 12, d: 4, mirror: true }] },
    ],
  },
  pig: {
    width: 64, height: 64,
    parts: [
      { pivot: [0, 12, -6], cubes: [
        { part: 'Tête', u: 0, v: 0, x: -4, y: -4, z: -8, w: 8, h: 8, d: 8 },
        { part: 'Groin', u: 16, v: 16, x: -2, y: 0, z: -9, w: 4, h: 3, d: 1 },
      ] },
      { pivot: [0, 11, 2], rotX: Math.PI / 2, cubes: [{ part: 'Corps', u: 28, v: 8, x: -5, y: -10, z: -7, w: 10, h: 16, d: 8 }] },
      leg('Pattes', -3, 7, 6, 18), leg('Pattes', 3, 7, 6, 18), leg('Pattes', -3, -5, 6, 18), leg('Pattes', 3, -5, 6, 18),
    ],
  },
  cow: {
    width: 64, height: 32,
    parts: [
      { pivot: [0, 4, -8], cubes: [
        { part: 'Tête', u: 0, v: 0, x: -4, y: -4, z: -6, w: 8, h: 8, d: 6 },
        { part: 'Cornes', u: 22, v: 0, x: -5, y: -5, z: -4, w: 1, h: 3, d: 1 },
        { part: 'Cornes', u: 22, v: 0, x: 4, y: -5, z: -4, w: 1, h: 3, d: 1 },
      ] },
      { pivot: [0, 5, 2], rotX: Math.PI / 2, cubes: [
        { part: 'Corps', u: 18, v: 4, x: -6, y: -10, z: -7, w: 12, h: 18, d: 10 },
        { part: 'Pis', u: 52, v: 0, x: -2, y: 2, z: -8, w: 4, h: 6, d: 1 },
      ] },
      leg('Pattes', -4, 7, 12, 12), leg('Pattes', 4, 7, 12, 12), leg('Pattes', -4, -6, 12, 12), leg('Pattes', 4, -6, 12, 12),
    ],
  },
};

/** Zone de texture d'une face (pixels) : utilisée pour limiter le pot de peinture à la face touchée */
export interface FaceRect { x: number; y: number; w: number; h: number; part: string; face: string }

/**
 * Géométrie d'une boîte avec le dépliage UV de Minecraft.
 * Chaque face = 2 triangles ; userData.faces[i] = zone de texture de la face i (triangles 2i, 2i+1).
 */
function cubeGeometry(c: MobCube, tw: number, th: number) {
  const g = c.inflate || 0;
  const x0 = c.x - g, x1 = c.x + c.w + g;
  const y0 = c.y - g, y1 = c.y + c.h + g, z0 = c.z - g, z1 = c.z + c.d + g;
  const { u, v, w, h, d } = c;
  // [rectangle UV, coins dans l'ordre haut-gauche, haut-droite, bas-droite, bas-gauche de la texture]
  // repère Minecraft : y0 = haut, z0 = avant, x0 = côté droit de l'entité (à gauche vu de face)
  type P = [number, number, number];
  const faces: { face: string; r: [number, number, number, number]; c: (x0: number, x1: number) => P[]; flip?: boolean }[] = [
    { face: 'devant', r: [u + d, v + d, w, h], c: (a, b) => [[a, y0, z0], [b, y0, z0], [b, y1, z0], [a, y1, z0]] },
    { face: 'dos', r: [u + 2 * d + w, v + d, w, h], c: (a, b) => [[b, y0, z1], [a, y0, z1], [a, y1, z1], [b, y1, z1]] },
    { face: 'droite', r: [u, v + d, d, h], c: (a) => [[a, y0, z1], [a, y0, z0], [a, y1, z0], [a, y1, z1]] },
    { face: 'gauche', r: [u + d + w, v + d, d, h], c: (_a, b) => [[b, y0, z0], [b, y0, z1], [b, y1, z1], [b, y1, z0]] },
    { face: 'dessus', r: [u + d, v, w, d], c: (a, b) => [[a, y0, z1], [b, y0, z1], [b, y0, z0], [a, y0, z0]] },
    { face: 'dessous', r: [u + d + w, v, w, d], c: (a, b) => [[a, y1, z1], [b, y1, z1], [b, y1, z0], [a, y1, z0]], flip: true },
  ];
  const pos: number[] = [], uvs: number[] = [];
  const rects: FaceRect[] = [];
  for (const f of faces) {
    let corners = f.c(x0, x1);
    const [rx, ry, rw, rh] = f.r;
    const uvc: [number, number][] = [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]];
    // Coins listés haut-gauche, haut-droite, bas-droite, bas-gauche de la texture, vus de l'extérieur
    // (sauf le dessous, que Minecraft affiche inversé). Triangles dans le sens antihoraire vu de dehors.
    let ccw = !f.flip;
    if (c.mirror) {
      // miroir Minecraft : la boîte est reflétée en x, les UV restent → texture lue à l'envers
      corners = corners.map(([px, py, pz]) => [x0 + x1 - px, py, pz] as P);
      ccw = !ccw;
    }
    const idx = ccw ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3];
    for (const i of idx) {
      pos.push(...corners[i]);
      uvs.push(uvc[i][0] / tw, 1 - uvc[i][1] / th);
    }
    rects.push({ x: rx, y: ry, w: rw, h: rh, part: c.part, face: f.face });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.userData.faces = rects;
  return geo;
}

export interface BuiltMob { root: THREE.Group; meshes: THREE.Mesh[]; parts: string[] }

/** Construit le mob ; material(cube) fournit le matériau (texture partagée) */
export function buildMob(model: string, texture: THREE.Texture): BuiltMob {
  const def = MOB_MODELS[model] || MOB_MODELS.pig;
  const root = new THREE.Group();
  const mc = new THREE.Group();
  mc.rotation.x = Math.PI; // repère Minecraft → three.js
  mc.position.y = 24;
  root.add(mc);
  // polygonOffset : la texture passe devant la silhouette grise, visible là où les pixels sont transparents
  const inner = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.1, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const ghost = new THREE.MeshLambertMaterial({ color: 0x4a5266, transparent: true, opacity: 0.55 });
  const edges = new THREE.LineBasicMaterial({ color: 0x7c86a0, transparent: true, opacity: 0.5 });
  const outer = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.1, transparent: true, side: THREE.DoubleSide });
  const meshes: THREE.Mesh[] = [];
  const parts: string[] = [];
  for (const p of def.parts) {
    const pg = new THREE.Group();
    pg.position.set(...p.pivot);
    if (p.rotX) pg.rotation.x = p.rotX;
    mc.add(pg);
    for (const c of p.cubes) {
      const mesh = new THREE.Mesh(cubeGeometry(c, def.width, def.height), c.outer ? outer : inner);
      mesh.userData = { part: c.part, outer: !!c.outer };
      if (c.outer) mesh.renderOrder = 1;
      else {
        // silhouette (non peignable) : montre la forme même quand la texture est vide
        const sil = new THREE.Mesh(mesh.geometry, ghost);
        sil.renderOrder = -1;
        sil.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edges));
        mesh.add(sil);
      }
      pg.add(mesh);
      meshes.push(mesh);
      if (!parts.includes(c.part)) parts.push(c.part);
    }
  }
  return { root, meshes, parts };
}
