// Données du mod : recettes, tables de butin, tags (formats 1.20.1 et 1.21)
import type { LootData, ModElement, RecipeData } from '../types';
import type { Api } from './family';

const ing = (id: string) => (id.startsWith('#') ? { tag: id.slice(1) } : { item: id });

/** JSON d'une recette selon la version */
export function recipeJson(A: Api, d: RecipeData): any | null {
  const result = (id: string, count: number) => (A.v121 ? { id, count } : { item: id, count });
  const count = Math.max(1, Math.round(d.count || 1));
  if (!d.result) return null;
  switch (d.kind) {
    case 'shaped': {
      const grid = Array.from({ length: 9 }, (_, i) => d.grid?.[i] || '');
      let rows = [0, 1, 2].map((r) => grid.slice(r * 3, r * 3 + 3));
      // on retire les lignes / colonnes vides (la forme peut être placée n'importe où dans l'établi)
      rows = rows.filter((r) => r.some(Boolean));
      if (!rows.length) return null;
      const used = [0, 1, 2].filter((c) => rows.some((r) => r[c]));
      rows = rows.map((r) => used.map((c) => r[c]));
      const letters = 'ABCDEFGHI';
      const key: Record<string, any> = {};
      const idOf = new Map<string, string>();
      const pattern = rows.map((r) => r.map((cell) => {
        if (!cell) return ' ';
        if (!idOf.has(cell)) { const l = letters[idOf.size]; idOf.set(cell, l); key[l] = ing(cell); }
        return idOf.get(cell);
      }).join(''));
      return { type: 'minecraft:crafting_shaped', category: 'misc', pattern, key, result: result(d.result, count) };
    }
    case 'shapeless': {
      const list = (d.ingredients || []).filter(Boolean);
      if (!list.length) return null;
      return { type: 'minecraft:crafting_shapeless', category: 'misc', ingredients: list.map(ing), result: result(d.result, count) };
    }
    case 'stonecutting':
      if (!d.input) return null;
      return A.v121
        ? { type: 'minecraft:stonecutting', ingredient: ing(d.input), result: { id: d.result, count } }
        : { type: 'minecraft:stonecutting', ingredient: ing(d.input), result: d.result, count };
    default: {
      if (!d.input) return null;
      const type = { smelting: 'minecraft:smelting', blasting: 'minecraft:blasting', smoking: 'minecraft:smoking', campfire: 'minecraft:campfire_cooking' }[d.kind];
      const defaultTicks = d.kind === 'smelting' ? 200 : d.kind === 'campfire' ? 600 : 100;
      return {
        type, category: d.kind === 'smoking' || d.kind === 'campfire' ? 'food' : 'misc',
        ingredient: ing(d.input),
        result: A.v121 ? { id: d.result } : d.result,
        experience: Number(d.xp) || 0,
        cookingtime: d.seconds ? Math.max(1, Math.round(d.seconds * 20)) : defaultTicks,
      };
    }
  }
}

/** Pools d'une table de butin */
export function lootPools(d: LootData) {
  return (d.pools || []).map((p) => ({
    rolls: p.rollsMin === p.rollsMax ? p.rollsMin : { type: 'minecraft:uniform', min: p.rollsMin, max: Math.max(p.rollsMin, p.rollsMax) },
    bonus_rolls: 0,
    entries: p.entries.filter((e) => e.item).map((e) => {
      if (e.item.startsWith('#')) return { type: 'minecraft:tag', name: e.item.slice(1), expand: true, weight: Math.max(1, Math.round(e.weight)) };
      const functions: any[] = [];
      if (e.min !== 1 || e.max !== 1) functions.push({ function: 'minecraft:set_count', count: { type: 'minecraft:uniform', min: e.min, max: Math.max(e.min, e.max) } });
      if (e.name) functions.push({ function: 'minecraft:set_name', name: { text: e.name, italic: false } });
      if (e.enchant) functions.push({ function: 'minecraft:enchant_randomly' });
      return { type: 'minecraft:item', name: e.item, weight: Math.max(1, Math.round(e.weight)), ...(functions.length ? { functions } : {}) };
    }),
  })).filter((p) => p.entries.length);
}

/** Regroupe les tags déclarés sur les éléments : { 'items/c:gems': [...] } */
export function collectTags(MOD: string, elements: ModElement[]) {
  const out = { item: new Map<string, string[]>(), block: new Map<string, string[]>(), entity: new Map<string, string[]>() };
  const push = (map: Map<string, string[]>, tag: string, id: string) => {
    const t = tag.replace(/^#/, '').trim().toLowerCase();
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(t)) return;
    map.set(t, [...(map.get(t) || []), id]);
  };
  for (const e of elements) {
    for (const tag of e.tags || []) {
      const id = `${MOD}:${e.registryName}`;
      if (['item', 'block', 'ore', 'machine'].includes(e.type)) push(out.item, tag, id);
      if (['block', 'ore', 'machine'].includes(e.type)) push(out.block, tag, id);
      if (e.type === 'ore' && (e.data as any).deepslateVariant) { push(out.item, tag, `${MOD}:deepslate_${e.registryName}`); push(out.block, tag, `${MOD}:deepslate_${e.registryName}`); }
      if (e.type === 'mob') push(out.entity, tag, id);
    }
  }
  return out;
}
