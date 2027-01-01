// Définitions des blocs visuels (format JSON Blockly), sans dépendance à Blockly
// pour pouvoir être partagées avec le générateur de code.
// Depuis la session 1, elles sont GÉNÉRÉES depuis le catalogue de fonctions (src/catalog) :
// pour ajouter ou modifier un bloc, éditez src/catalog/functions.ts.
import { ACTIONS, CONDITIONS, EVENTS, FABRIC_UNSUPPORTED, toBlockly } from '../catalog';

export { COLORS } from '../catalog';

export type ScriptContext = 'block' | 'item' | 'mob' | 'script' | 'card';

export const EVENT_BLOCKS: Record<ScriptContext, any[]> = Object.fromEntries(
  Object.entries(EVENTS).map(([ctx, list]) => [ctx, list.map(toBlockly)]),
) as Record<ScriptContext, any[]>;

/** Événements non disponibles avec Fabric (pas d'équivalent dans Fabric API) */
export const FABRIC_UNSUPPORTED_EVENTS = FABRIC_UNSUPPORTED;

export const ACTION_BLOCKS: any[] = ACTIONS.map(toBlockly);

export const CONDITION_BLOCKS: any[] = CONDITIONS.map(toBlockly);

export const HAT_TYPES = new Set(Object.values(EVENT_BLOCKS).flat().map((b) => b.type));

// ---------------------------------------------------------------- Listes Minecraft proposées dans les menus déroulants
export const VANILLA = {
  item: ['minecraft:diamond', 'minecraft:emerald', 'minecraft:iron_ingot', 'minecraft:gold_ingot', 'minecraft:apple', 'minecraft:golden_apple', 'minecraft:bread', 'minecraft:cooked_beef', 'minecraft:arrow', 'minecraft:ender_pearl', 'minecraft:torch', 'minecraft:stick', 'minecraft:wheat', 'minecraft:carrot', 'minecraft:bone', 'minecraft:feather', 'minecraft:experience_bottle', 'minecraft:totem_of_undying', 'minecraft:diamond_sword', 'minecraft:bow'],
  block: ['minecraft:stone', 'minecraft:dirt', 'minecraft:grass_block', 'minecraft:oak_planks', 'minecraft:cobblestone', 'minecraft:glass', 'minecraft:glowstone', 'minecraft:gold_block', 'minecraft:diamond_block', 'minecraft:tnt', 'minecraft:fire', 'minecraft:water', 'minecraft:lava', 'minecraft:ice', 'minecraft:air', 'minecraft:torch', 'minecraft:oak_log', 'minecraft:obsidian'],
  entity: ['minecraft:pig', 'minecraft:cow', 'minecraft:sheep', 'minecraft:chicken', 'minecraft:zombie', 'minecraft:skeleton', 'minecraft:creeper', 'minecraft:spider', 'minecraft:villager', 'minecraft:lightning_bolt', 'minecraft:tnt', 'minecraft:wolf', 'minecraft:horse', 'minecraft:enderman', 'minecraft:experience_orb'],
  effect: ['minecraft:speed', 'minecraft:jump_boost', 'minecraft:regeneration', 'minecraft:strength', 'minecraft:resistance', 'minecraft:night_vision', 'minecraft:invisibility', 'minecraft:fire_resistance', 'minecraft:water_breathing', 'minecraft:levitation', 'minecraft:slow_falling', 'minecraft:glowing', 'minecraft:slowness', 'minecraft:poison', 'minecraft:blindness', 'minecraft:hunger', 'minecraft:haste'],
  particle: ['minecraft:heart', 'minecraft:flame', 'minecraft:soul_fire_flame', 'minecraft:smoke', 'minecraft:happy_villager', 'minecraft:enchant', 'minecraft:portal', 'minecraft:end_rod', 'minecraft:totem_of_undying', 'minecraft:cloud', 'minecraft:note', 'minecraft:electric_spark', 'minecraft:glow', 'minecraft:snowflake', 'minecraft:witch', 'minecraft:crit', 'minecraft:dragon_breath', 'minecraft:cherry_leaves', 'minecraft:spore_blossom_air', 'minecraft:dripping_water', 'minecraft:dripping_lava', 'minecraft:explosion'],
  sound: ['minecraft:entity.experience_orb.pickup', 'minecraft:entity.player.levelup', 'minecraft:block.note_block.pling', 'minecraft:block.note_block.bell', 'minecraft:entity.generic.explode', 'minecraft:block.anvil.land', 'minecraft:entity.enderman.teleport', 'minecraft:ui.toast.challenge_complete', 'minecraft:block.amethyst_block.chime', 'minecraft:entity.lightning_bolt.thunder'],
  dimension: ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'],
  biome: ['#minecraft:is_overworld', '#minecraft:is_forest', '#minecraft:is_ocean', '#minecraft:is_mountain', '#minecraft:is_nether', 'minecraft:plains', 'minecraft:desert', 'minecraft:snowy_plains', 'minecraft:jungle', 'minecraft:swamp'],
};
