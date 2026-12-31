import type { BiomeData, BlockData, CardData, ElementType, ItemData, LootData, MachineData, RecipeData, MenuData, MobData, OreData, ScriptData, StructureData, VisualEffect } from '../types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const ELEMENT_INFO: Record<ElementType, { label: string; plural: string; emoji: string; color: string; description: string }> = {
  block: { label: 'Bloc', plural: 'Blocs', emoji: '🧱', color: '#c8834a', description: 'Un bloc à poser : décoratif, lumineux, rebondissant, piégé…' },
  ore: { label: 'Minerai', plural: 'Minerais', emoji: '💎', color: '#4fc3f7', description: 'Un minerai qui apparaît sous terre lors de la génération du monde' },
  machine: { label: 'Machine', plural: 'Machines (blocs fonctionnels)', emoji: '🏭', color: '#ff8a50', description: 'Un bloc avec inventaire et interface : four, broyeur, fusionneur… avec ses recettes' },
  item: { label: 'Objet', plural: 'Objets', emoji: '🗡️', color: '#ffb74d', description: 'Objet simple, nourriture ou arme' },
  mob: { label: 'Créature', plural: 'Créatures', emoji: '🐷', color: '#ef7fa8', description: 'Une créature avec son apparence, sa physique et son comportement' },
  biome: { label: 'Biome', plural: 'Biomes / Environnements', emoji: '🌲', color: '#66bb6a', description: 'Couleurs du ciel, de l’eau, végétation, créatures + dimension visitable' },
  structure: { label: 'Structure', plural: 'Structures', emoji: '🏠', color: '#a1887f', description: 'Une construction qui apparaît dans le monde, dessinée couche par couche' },
  menu: { label: 'Menu', plural: 'Menus', emoji: '🖼️', color: '#ba68c8', description: 'Une interface avec boutons et textes, ouverte par une touche ou un bloc' },
  script: { label: 'Fonctionnalité', plural: 'Fonctionnalités', emoji: '⚙️', color: '#90a4ae', description: 'Règles globales en blocs : événements joueur, météo, cycles du monde…' },
  recipe: { label: 'Recette', plural: 'Recettes de fabrication', emoji: '📜', color: '#ffd54f', description: 'Établi (avec ou sans forme), four, haut fourneau, fumoir, feu de camp, tailleur de pierre' },
  loot: { label: 'Table de butin', plural: 'Tables de butin', emoji: '🎁', color: '#f06292', description: 'Contenu aléatoire des coffres de vos structures, butin des créatures et des blocs' },
  card: { label: 'Carte personnalisée', plural: 'Mes cartes (blocs perso)', emoji: '🃏', color: '#ff6f91', description: 'Votre propre bloc de programmation : une condition, une action ou une valeur réutilisable partout' },
};

export const defaultBlock = (): BlockData => ({
  material: 'stone', hardness: 1.5, resistance: 6, lightLevel: 0, tool: 'pickaxe', toolTier: 'wood', requiresTool: true,
  transparent: false, noCollision: false, friction: 0.6, speedFactor: 1, jumpFactor: 1, bounce: 0, fallDamageMultiplier: 1,
  drops: 'self', dropItem: 'minecraft:diamond', dropMin: 1, dropMax: 1, randomTick: false,
});

export const defaultOre = (): OreData => ({
  ...defaultBlock(), hardness: 3, resistance: 3, toolTier: 'iron', veinSize: 8, veinsPerChunk: 6, minY: -48, maxY: 48,
  deepslateVariant: true, dimension: 'overworld',
});

export const defaultItem = (): ItemData => ({
  kind: 'simple', maxStack: 64, fireResistant: false, nutrition: 4, saturation: 0.6, alwaysEdible: false,
  attackDamage: 4, attackSpeed: -2.4, tier: 'iron', glint: false,
});

export const defaultMob = (): MobData & { scale: number } => ({
  category: 'creature', baseModel: 'pig', health: 10, speed: 0.25, attackDamage: 2, followRange: 16, width: 0.9, height: 0.9,
  noGravity: false, knockbackResistance: 0, stepHeight: 0.6, fireImmune: false, scale: 1,
  goals: { float: true, wander: true, lookAtPlayer: true, randomLook: true, panic: true, meleeAttack: false, targetPlayers: false, tempt: false, avoidPlayers: false },
  temptItem: 'minecraft:wheat', spawnNaturally: true, spawnWeight: 10, spawnMin: 1, spawnMax: 3, spawnBiomes: '#minecraft:is_overworld',
  eggColor1: '#f0a0c0', eggColor2: '#803050',
});

export const defaultBiome = (): BiomeData => ({
  temperature: 0.8, downfall: 0.4, precipitation: true, skyColor: '#78a7ff', fogColor: '#c0d8ff', waterColor: '#3f76e4', waterFogColor: '#050533',
  grassColor: '#79c05a', foliageColor: '#59ae30', useCustomGrass: false, vegetation: 'plains', ambientParticle: '',
  spawns: [{ entity: 'minecraft:sheep', weight: 12, min: 2, max: 4 }], createDimension: true,
});

export const defaultStructure = (): StructureData => ({
  sizeX: 7, sizeY: 5, sizeZ: 7, voxels: {}, biomes: '#minecraft:is_overworld', spacing: 32, separation: 12, terrainAdaptation: 'beard_thin',
});

export const defaultMenu = (): MenuData => ({
  title: 'Mon menu', width: 176, height: 166, background: '#c6c6c6', openWithKey: true, key: 'M',
  widgets: [
    { id: uid(), kind: 'label', x: 8, y: 22, w: 160, h: 10, text: 'Bienvenue !', color: '#404040' },
    { id: uid(), kind: 'button', x: 38, y: 60, w: 100, h: 20, text: 'Il fait jour', action: 'command', value: 'time set day' },
    { id: uid(), kind: 'button', x: 38, y: 130, w: 100, h: 20, text: 'Fermer', action: 'close', value: '' },
  ],
});

export const defaultScript = (): ScriptData => ({ description: '' });

export const defaultMachine = (): MachineData => ({
  ...defaultBlock(), hardness: 3.5, resistance: 3.5, material: 'stone',
  title: 'Machine', mode: 'processing', rows: 3, comparator: false, inputs: 1, useFuel: true,
  fuels: [{ item: 'minecraft:coal', seconds: 80 }, { item: 'minecraft:charcoal', seconds: 80 }, { item: 'minecraft:oak_planks', seconds: 15 }, { item: 'minecraft:lava_bucket', seconds: 1000 }],
  recipes: [{ id: uid(), input: 'minecraft:raw_iron', input2: '', output: 'minecraft:iron_ingot', count: 1, seconds: 5 }],
  activeLight: 13, guiColor: '#c6c6c6', accentColor: '#ffffff',
});

export const defaultRecipe = (): RecipeData => ({
  kind: 'shaped', grid: ['', '', '', '', '', '', '', '', ''], ingredients: [], input: '', result: '', count: 1, xp: 0.1, seconds: 10,
});

export const defaultLoot = (): LootData => ({
  pools: [{ id: uid(), rollsMin: 2, rollsMax: 4, entries: [
    { id: uid(), item: 'minecraft:gold_ingot', weight: 10, min: 1, max: 3, name: '', enchant: false },
    { id: uid(), item: 'minecraft:diamond', weight: 2, min: 1, max: 1, name: '', enchant: false },
  ] }],
});

export const defaultCard = (): CardData => ({ kind: 'condition', label: 'ma condition', color: '#ff6f91', params: [], description: '' });

export const defaultEffect = (): VisualEffect => ({ id: uid(), particle: 'minecraft:end_rod', shape: 'ring', density: 6, radius: 0.8, speed: 1, height: 1.5, when: 'always' });

export function defaultData(type: ElementType): any {
  switch (type) {
    case 'block': return defaultBlock();
    case 'ore': return defaultOre();
    case 'item': return defaultItem();
    case 'mob': return defaultMob();
    case 'biome': return defaultBiome();
    case 'structure': return defaultStructure();
    case 'menu': return defaultMenu();
    case 'script': return defaultScript();
    case 'machine': return defaultMachine();
    case 'card': return defaultCard();
    case 'recipe': return defaultRecipe();
    case 'loot': return defaultLoot();
  }
}

/** Contexte des blocs de programmation pour chaque type d'élément */
export const SCRIPT_CONTEXT: Partial<Record<ElementType, 'block' | 'item' | 'mob' | 'script' | 'card'>> = {
  block: 'block', ore: 'block', machine: 'block', item: 'item', mob: 'mob', script: 'script', biome: 'script', card: 'card',
};
