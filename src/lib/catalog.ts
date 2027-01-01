// Catalogue complet des registres de Minecraft (objets, blocs, entités, effets…) avec les noms français officiels.
// Données : registres de Minecraft 1.20.1 et 1.21.1 (src/lib/mcdata.json, généré depuis les données Mojang).
import raw from './mcdata.json';

export type CatalogKind = 'item' | 'block' | 'entity' | 'effect' | 'particle' | 'sound' | 'biome' | 'enchantment';
export interface CatalogEntry { id: string; label: string; group?: string }

type Row = [string, string, string, string?];
const DATA = raw as unknown as Record<CatalogKind, Row[]>;

export const ITEM_GROUPS: Record<string, string> = {
  weapon: '⚔️ Armes', armor: '🛡️ Armures', tool: '🛠️ Outils', food: '🍖 Nourriture & potions', block: '🧱 Blocs', egg: '🥚 Œufs d’apparition', misc: '💎 Divers',
};

const soundLabel = (id: string) => '🔊 ' + id.replace(/[._]/g, ' ');
const cache = new Map<string, CatalogEntry[]>();

/** Liste des entrées vanilla pour une version de Minecraft (ids complets « minecraft:… ») */
export function catalog(kind: CatalogKind, mc = '1.21.1'): CatalogEntry[] {
  const v21 = !mc.startsWith('1.20');
  const key = kind + (v21 ? '21' : '20');
  const hit = cache.get(key);
  if (hit) return hit;
  const rows = (DATA[kind] || []).filter(([, , v]) => !v || (v === '21') === v21);
  const list = rows.map(([id, label, , group]) => ({ id: 'minecraft:' + id, label: kind === 'sound' ? soundLabel(id) : label, group }));
  cache.set(key, list);
  return list;
}

/** Entrées vanilla avec leur disponibilité (only = '20' ou '21' si propre à une seule version) */
export function catalogRows(kind: CatalogKind): (CatalogEntry & { only?: '20' | '21' })[] {
  const seen = new Set<string>();
  return (DATA[kind] || []).filter(([id]) => !seen.has(id) && !!seen.add(id)).map(([id, label, v, group]) => ({
    id: 'minecraft:' + id, label: kind === 'sound' ? soundLabel(id) : label, group, only: (v || undefined) as '20' | '21' | undefined,
  }));
}

/** Créatures vivantes uniquement (pour l’apparition, les compagnons…) */
export const livingEntities = (mc?: string) => catalog('entity', mc).filter((e) => e.group === 'mob');

const labelIndex = new Map<string, string>();
/** Nom français d’un id vanilla (ou l’id lisible si inconnu) */
export function vanillaLabel(id: string): string {
  if (!labelIndex.size) {
    for (const k of Object.keys(DATA) as CatalogKind[]) {
      if (k === 'sound') continue;
      for (const [rid, label] of DATA[k]) if (!labelIndex.has('minecraft:' + rid)) labelIndex.set('minecraft:' + rid, label);
    }
  }
  return labelIndex.get(id) || id.replace(/^minecraft:/, '').replace(/[._]/g, ' ');
}

/** Normalise pour la recherche (sans accents, minuscules) */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const ITEM_TAGS = ['#minecraft:logs', '#minecraft:planks', '#minecraft:wool', '#minecraft:flowers', '#minecraft:coals', '#minecraft:fishes', '#minecraft:swords', '#minecraft:axes', '#minecraft:pickaxes', '#minecraft:arrows', '#minecraft:saplings', '#minecraft:leaves', '#c:ingots', '#c:gems', '#c:ores', '#c:dusts', '#c:nuggets', '#c:foods', '#forge:ingots', '#forge:gems'];
export const BLOCK_TAGS = ['#minecraft:logs', '#minecraft:leaves', '#minecraft:fire', '#minecraft:ice', '#minecraft:wool', '#minecraft:flowers', '#minecraft:base_stone_overworld', '#minecraft:sand', '#minecraft:dirt', '#minecraft:crops', '#minecraft:doors', '#minecraft:beds', '#c:ores', '#c:chests'];
export const BIOME_TAGS = ['#minecraft:is_overworld', '#minecraft:is_forest', '#minecraft:is_ocean', '#minecraft:is_deep_ocean', '#minecraft:is_mountain', '#minecraft:is_hill', '#minecraft:is_jungle', '#minecraft:is_taiga', '#minecraft:is_badlands', '#minecraft:is_beach', '#minecraft:is_river', '#minecraft:is_savanna', '#minecraft:is_nether', '#minecraft:is_end'];
export const ENTITY_TAGS = ['#minecraft:skeletons', '#minecraft:undead', '#minecraft:arthropod', '#minecraft:aquatic', '#minecraft:raiders', '#minecraft:illager'];
