// Nettoyage d'un projet venu de l'extérieur (fichier importé, store) avant de l'enregistrer.
// Le générateur valide déjà les identifiants et neutralise les champs des blocs ; ici on vérifie la
// forme générale et les images : une « texture » doit être une vraie image intégrée (data:image/…),
// jamais une adresse (elle serait chargée depuis Internet) ni du CSS (elle est utilisée dans url(…)).
import type { ModProject } from '../types';

const IMAGE_RE = /^data:image\/(png|gif|jpeg|webp);base64,[A-Za-z0-9+/=\s]*$/;
const isTextureKey = (k: string) => k === 'texture' || /Texture$/.test(k);

export function cleanImages(o: any, depth = 0): void {
  if (!o || typeof o !== 'object' || depth > 6) return;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === 'string' && isTextureKey(k) && v && !IMAGE_RE.test(v)) delete o[k];
    else if (v && typeof v === 'object') cleanImages(v, depth + 1);
  }
}

/** Projet importé : forme vérifiée, images nettoyées. Lève une erreur si ce n'est pas un projet. */
export function sanitizeProject(input: unknown): ModProject {
  const p = input as ModProject;
  if (!p || typeof p !== 'object' || !Array.isArray((p as any).elements) || typeof p.modId !== 'string' || typeof p.name !== 'string')
    throw new Error('Ce fichier n’est pas un projet MC Mod Creator valide.');
  const copy: ModProject = structuredClone(p);
  copy.elements = copy.elements.filter((e: any) => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.type === 'string' && typeof e.name === 'string' && typeof e.registryName === 'string');
  for (const e of copy.elements as any[]) {
    if (!e.data || typeof e.data !== 'object') e.data = {};
    cleanImages(e);
    // animations : seulement des nombres et des noms simples
    if (e.anim && typeof e.anim !== 'object') delete e.anim;
  }
  // icône du projet : image intégrée ou emoji, jamais une adresse
  if (typeof copy.icon === 'string' && copy.icon && !IMAGE_RE.test(copy.icon) && (copy.icon.length > 16 || /[:()]/.test(copy.icon))) delete copy.icon;
  if (copy.variables && !Array.isArray(copy.variables)) copy.variables = [];
  return copy;
}
