// Préréglages intégrés : des éléments prêts à l'emploi pour ne pas tout recréer.
import type { BlockJson, BlocklyJson, ElementType, Preset } from '../types';
import { defaultBiome, defaultBlock, defaultCard, defaultItem, defaultLoot, defaultMachine, defaultRecipe, defaultMenu, defaultMob, defaultOre, defaultScript, defaultStructure, uid } from './defaults';
import type { VisualEffect } from '../types';

// ---------- mini DSL pour écrire des programmes Blockly en code
export const act = (type: string, fields: Record<string, any> = {}, inputs?: Record<string, BlockJson>): BlockJson => ({
  type, fields, ...(inputs ? { inputs: Object.fromEntries(Object.entries(inputs).map(([k, b]) => [k, { block: b }])) } : {}),
});
function chainList(list: BlockJson[]): BlockJson | undefined {
  if (!list.length) return undefined;
  const [first, ...rest] = list.map((b) => ({ ...b }));
  let cur = first;
  for (const b of rest) { cur.next = { block: b }; cur = b; }
  return first;
}
export const iff = (cond: BlockJson, then: BlockJson[], otherwise?: BlockJson[]): BlockJson => ({
  type: 'controls_if',
  ...(otherwise ? { extraState: { hasElse: true } } : {}),
  inputs: { IF0: { block: cond }, DO0: { block: chainList(then) }, ...(otherwise ? { ELSE: { block: chainList(otherwise) } } : {}) },
} as BlockJson);
export const hat = (type: string, fields: Record<string, any>, ...body: BlockJson[]): BlockJson => ({ type, fields, inputs: { DO: { block: chainList(body) } } });
export const n = (v: number): BlockJson => ({ type: 'math_number', fields: { NUM: v } });
export const fx = (particle: string, shape: VisualEffect['shape'], extra: Partial<VisualEffect> = {}): VisualEffect => ({ id: uid(), particle, shape, density: 6, radius: 0.8, speed: 1, height: 1.5, when: 'always', ...extra });
export const ws = (...hats: BlockJson[]): BlocklyJson => ({ blocks: { languageVersion: 0, blocks: hats.map((h, i) => ({ ...h, x: 30, y: 30 + i * 220 })) } });

const P = (type: ElementType, name: string, description: string, data: any, extra: Partial<Preset> & { workspace?: BlocklyJson; effects?: VisualEffect[]; anim?: boolean } = {}): Preset => ({
  id: 'builtin-' + type + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name, description, type, builtin: true,
  textureGen: extra.textureGen,
  element: { type, name, data, workspace: extra.workspace, effects: extra.effects, ...(extra.anim ? { anim: { texture: { frametime: 3, interpolate: true } } } : {}) },
});

// ---------- structures de démonstration
function house(): Record<string, string> {
  const v: Record<string, string> = {};
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) {
    v[`${x},0,${z}`] = 'minecraft:cobblestone';
    v[`${x},4,${z}`] = 'minecraft:oak_planks';
    for (let y = 1; y < 4; y++) {
      const edge = x === 0 || z === 0 || x === 6 || z === 6;
      if (!edge) continue;
      const corner = (x === 0 || x === 6) && (z === 0 || z === 6);
      let id = corner ? 'minecraft:oak_log' : 'minecraft:oak_planks';
      if (y === 2 && !corner && (x === 3 || z === 3)) id = 'minecraft:glass';
      v[`${x},${y},${z}`] = id;
    }
  }
  delete v['3,1,0']; delete v['3,2,0'];
  v['3,3,3'] = 'minecraft:torch';
  for (let x = 1; x < 6; x++) for (let z = 1; z < 6; z++) for (let y = 1; y < 4; y++) v[`${x},${y},${z}`] ??= 'minecraft:air';
  v['3,3,3'] = 'minecraft:glowstone';
  return v;
}
function tower(): Record<string, string> {
  const v: Record<string, string> = {};
  for (let y = 0; y < 9; y++) for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
    const edge = x === 0 || z === 0 || x === 4 || z === 4;
    if (y === 0 || y === 6) v[`${x},${y},${z}`] = 'minecraft:stone_bricks';
    else if (y < 6 && edge) v[`${x},${y},${z}`] = (y === 3 && (x === 2 || z === 2)) ? 'minecraft:glass' : 'minecraft:stone_bricks';
    else if (y === 7 && edge && (x + z) % 2 === 0) v[`${x},${y},${z}`] = 'minecraft:stone_bricks';
  }
  delete v['2,1,0']; delete v['2,2,0'];
  for (let y = 1; y < 6; y++) v[`1,${y},1`] = 'minecraft:ladder';
  v['2,7,2'] = 'minecraft:lantern';
  return v;
}
function well(): Record<string, string> {
  const v: Record<string, string> = {};
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
    v[`${x},0,${z}`] = 'minecraft:cobblestone';
    const inner = x > 0 && x < 3 && z > 0 && z < 3;
    v[`${x},1,${z}`] = inner ? 'minecraft:water' : 'minecraft:cobblestone';
    v[`${x},4,${z}`] = 'minecraft:oak_slab';
  }
  for (const [x, z] of [[0, 0], [3, 0], [0, 3], [3, 3]]) { v[`${x},2,${z}`] = 'minecraft:oak_fence'; v[`${x},3,${z}`] = 'minecraft:oak_fence'; }
  return v;
}

export const BUILTIN_PRESETS: Preset[] = [
  // ---------------------------------------------------------------- Blocs
  P('block', 'Pierre décorative', 'Un bloc de construction simple', { ...defaultBlock() }, { textureGen: { style: 'bricks', color: '#8f8f9a' } }),
  P('block', 'Lampe magique', 'Émet une lumière maximale et des particules au clic', { ...defaultBlock(), material: 'glass', lightLevel: 15, hardness: 0.3, resistance: 0.3, tool: 'none', requiresTool: false },
    { textureGen: { style: 'glow', color: '#ffd54f', animate: 'pulse' }, anim: true, effects: [fx('minecraft:end_rod', 'sparkle', { radius: 0.9, density: 4 })], workspace: ws(hat('ev_block_use', {}, act('act_particle', { PARTICLE: 'minecraft:end_rod', TARGET: 'player' }), act('act_sound', { SOUND: 'minecraft:block.amethyst_block.chime' }))) }),
  P('block', 'Trampoline', 'Fait rebondir les entités, sans dégâts de chute', { ...defaultBlock(), material: 'wool', hardness: 0.8, resistance: 0.8, tool: 'none', requiresTool: false, bounce: 0.95, fallDamageMultiplier: 0 },
    { textureGen: { style: 'solid', color: '#66bb6a' } }),
  P('block', 'Glace ultra-glissante', 'Physique : on glisse comme sur de la glace bleue', { ...defaultBlock(), material: 'glass', hardness: 0.5, friction: 0.989, tool: 'pickaxe', requiresTool: false, transparent: false },
    { textureGen: { style: 'stone', color: '#9fd8ff' } }),
  P('block', 'Boue collante', 'Ralentit la marche et empêche de sauter haut', { ...defaultBlock(), material: 'dirt', hardness: 0.6, tool: 'shovel', requiresTool: false, speedFactor: 0.4, jumpFactor: 0.5 },
    { textureGen: { style: 'stone', color: '#5d4037' } }),
  P('block', 'Bloc de lancement', 'Propulse vers le ciel ceux qui marchent dessus', { ...defaultBlock(), material: 'metal' },
    { textureGen: { style: 'glow', color: '#ff7043' }, workspace: ws(hat('ev_block_step', {}, act('act_velocity', { TARGET: 'entity', X: 0, Y: 1.6, Z: 0 }), act('act_particle', { PARTICLE: 'minecraft:cloud', TARGET: 'entity' }))) }),
  P('block', 'Bloc de soin', 'Clic droit : rend de la vie au joueur', { ...defaultBlock(), lightLevel: 7 },
    { textureGen: { style: 'glow', color: '#ef5350' }, workspace: ws(hat('ev_block_use', {}, act('act_heal', { TARGET: 'player' }, { AMOUNT: n(6) }), act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'player' }), act('act_sound', { SOUND: 'minecraft:entity.experience_orb.pickup' }))) }),
  P('block', 'Bloc piégé', 'Une chance sur 3 d’exploser quand on le casse', { ...defaultBlock() },
    { textureGen: { style: 'stone', color: '#7d7d7d' }, workspace: ws(hat('ev_block_break', {}, iff(act('cond_chance', { PERCENT: 33 }), [act('act_explode', { POWER: 2, FIRE: false })]))) }),
  P('block', 'Bloc de magma vivant', 'Texture animée qui défile + flammes qui montent', { ...defaultBlock(), lightLevel: 10 },
    { textureGen: { style: 'glow', color: '#ff5722', animate: 'scroll' }, anim: true, effects: [fx('minecraft:flame', 'rise', { radius: 0.5, density: 4, height: 1 })] }),
  P('block', 'Cristal arc-en-ciel', 'Texture animée aux couleurs changeantes', { ...defaultBlock(), material: 'glass', lightLevel: 12, transparent: true },
    { textureGen: { style: 'glass', color: '#80deea', animate: 'hue' }, anim: true, effects: [fx('minecraft:electric_spark', 'aura', { radius: 0.9, density: 3 })] }),
  // ---------------------------------------------------------------- Machines
  P('machine', 'Four magique', 'Cuit les minerais et le sable avec du charbon (comme un four)', {
    ...defaultMachine(), title: 'Four magique',
    recipes: [
      { id: uid(), input: 'minecraft:raw_iron', input2: '', output: 'minecraft:iron_ingot', count: 1, seconds: 5 },
      { id: uid(), input: 'minecraft:raw_gold', input2: '', output: 'minecraft:gold_ingot', count: 1, seconds: 5 },
      { id: uid(), input: 'minecraft:sand', input2: '', output: 'minecraft:glass', count: 1, seconds: 3 },
      { id: uid(), input: 'minecraft:cobblestone', input2: '', output: 'minecraft:stone', count: 1, seconds: 3 },
    ],
  }, { textureGen: { style: 'bricks', color: '#7e57c2', front: '#5e35b1' }, effects: [fx('minecraft:flame', 'rise', { when: 'active', radius: 0.4, density: 3 }), fx('minecraft:smoke', 'column', { when: 'active', radius: 0.3, density: 2, height: 1.2 })] }),
  P('machine', 'Broyeur', 'Sans carburant : réduit les blocs en poudre', {
    ...defaultMachine(), title: 'Broyeur', useFuel: false, fuels: [], activeLight: 0, accentColor: '#9be38b',
    recipes: [
      { id: uid(), input: 'minecraft:cobblestone', input2: '', output: 'minecraft:gravel', count: 1, seconds: 2 },
      { id: uid(), input: 'minecraft:gravel', input2: '', output: 'minecraft:sand', count: 1, seconds: 2 },
      { id: uid(), input: 'minecraft:bone', input2: '', output: 'minecraft:bone_meal', count: 5, seconds: 1 },
      { id: uid(), input: 'minecraft:blaze_rod', input2: '', output: 'minecraft:blaze_powder', count: 3, seconds: 2 },
    ],
  }, { textureGen: { style: 'stone', color: '#78909c', front: '#546e7a' }, effects: [fx('minecraft:crit', 'sparkle', { when: 'active', radius: 0.6, density: 4 })] }),
  P('machine', 'Coffre renforcé', 'Rangement de 6 rangées (54 cases) avec signal de comparateur', {
    ...defaultMachine(), title: 'Coffre renforcé', mode: 'storage', rows: 6, comparator: true, recipes: [], fuels: [], useFuel: false, activeLight: 0, material: 'metal', hardness: 5, resistance: 1200, guiColor: '#b0bec5',
  }, { textureGen: { style: 'planks', color: '#90a4ae', front: '#607d8b' } }),
  P('machine', 'Fusionneur alchimique', 'Deux entrées : combine deux objets en un nouveau', {
    ...defaultMachine(), title: 'Fusionneur', inputs: 2, guiColor: '#d7ccc8', accentColor: '#ffd54f',
    recipes: [
      { id: uid(), input: 'minecraft:apple', input2: 'minecraft:gold_ingot', output: 'minecraft:golden_apple', count: 1, seconds: 6 },
      { id: uid(), input: 'minecraft:carrot', input2: 'minecraft:gold_nugget', output: 'minecraft:golden_carrot', count: 1, seconds: 4 },
      { id: uid(), input: 'minecraft:sand', input2: 'minecraft:gunpowder', output: 'minecraft:tnt', count: 1, seconds: 5 },
    ],
  }, { textureGen: { style: 'planks', color: '#8d6e63', front: '#6d4c41' }, effects: [fx('minecraft:enchant', 'spiral', { when: 'active', radius: 0.7, density: 4, height: 1.5 })],
    workspace: ws(hat('ev_machine_craft', {}, act('act_sound', { SOUND: 'minecraft:block.amethyst_block.chime' }), act('act_effect_shape', { SHAPE: 'ring', PARTICLE: 'minecraft:totem_of_undying', TARGET: 'entity', RADIUS: 1 }))) }),
  // ---------------------------------------------------------------- Minerais
  P('ore', 'Minerai précieux', 'Minerai d’Overworld avec variante deepslate', { ...defaultOre() }, { textureGen: { style: 'ore', color: '#e53950' } }),
  P('ore', 'Minerai du Nether', 'Apparaît dans la netherrack', { ...defaultOre(), dimension: 'nether', deepslateVariant: false, minY: 10, maxY: 110, veinsPerChunk: 10 }, { textureGen: { style: 'ore', color: '#ffca28' } }),
  P('ore', 'Minerai rare profond', 'Petits filons très profonds', { ...defaultOre(), veinSize: 4, veinsPerChunk: 2, minY: -64, maxY: -20, toolTier: 'diamond', hardness: 5 }, { textureGen: { style: 'deepslate_ore', color: '#7c4dff' } }),
  // ---------------------------------------------------------------- Objets
  P('item', 'Gemme', 'Un matériau précieux', { ...defaultItem() }, { textureGen: { style: 'gem', color: '#e53950' } }),
  P('item', 'Lingot', 'Un lingot de métal', { ...defaultItem() }, { textureGen: { style: 'ingot', color: '#b0bec5' } }),
  P('item', 'Pomme magique', 'Nourriture qui donne régénération et vitesse', { ...defaultItem(), kind: 'food', nutrition: 6, saturation: 1.2, alwaysEdible: true, glint: true },
    { textureGen: { style: 'food', color: '#ab47bc' }, workspace: ws(hat('ev_item_eaten', {}, act('act_effect', { EFFECT: 'minecraft:regeneration', LEVEL: 2, SECONDS: 10, TARGET: 'entity' }), act('act_effect', { EFFECT: 'minecraft:speed', LEVEL: 1, SECONDS: 30, TARGET: 'entity' }))) }),
  P('item', 'Épée de feu', 'Enflamme les ennemis frappés', { ...defaultItem(), kind: 'sword', attackDamage: 5, tier: 'diamond' },
    { textureGen: { style: 'sword', color: '#ff7043' }, effects: [fx('minecraft:flame', 'orbit', { when: 'held', radius: 0.6, density: 6, speed: 1.5 })], workspace: ws(hat('ev_item_hit', {}, act('act_fire', { TARGET: 'entity', SECONDS: 4 }), act('act_particle', { PARTICLE: 'minecraft:flame', TARGET: 'entity' }))) }),
  P('item', 'Bâton de propulsion', 'Clic droit : vous propulse vers l’avant', { ...defaultItem(), maxStack: 1 },
    { textureGen: { style: 'sword', color: '#80deea' }, workspace: ws(hat('ev_item_use', {}, act('act_launch', { TARGET: 'player', POWER: 1.8 }), act('act_effect', { EFFECT: 'minecraft:slow_falling', LEVEL: 1, SECONDS: 3, TARGET: 'player' }))) }),
  P('item', 'Baguette d’éclair', 'Clic droit : fait tomber la foudre devant vous', { ...defaultItem(), maxStack: 1, glint: true },
    { textureGen: { style: 'sword', color: '#fff176' }, workspace: ws(hat('ev_item_use', {}, act('act_command', { CMD: 'execute at @s anchored eyes run summon minecraft:lightning_bolt ^ ^ ^8', AS: 'player' }))) }),
  // ---------------------------------------------------------------- Créatures
  P('mob', 'Animal passif', 'Se promène, fuit quand on le frappe, suit le blé', { ...defaultMob(), goals: { ...defaultMob().goals, tempt: true } },
    { textureGen: { style: 'mob', color: '#f48fb1', secondary: '#ad1457' }, workspace: ws(hat('ev_mob_interact', {}, act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'entity' }))) }),
  P('mob', 'Monstre hostile', 'Attaque les joueurs la nuit', {
    ...defaultMob(), category: 'monster', baseModel: 'humanoid', health: 24, speed: 0.28, attackDamage: 4, width: 0.6, height: 1.95,
    goals: { float: true, wander: true, lookAtPlayer: true, randomLook: true, panic: false, meleeAttack: true, targetPlayers: true, tempt: false, avoidPlayers: false },
    eggColor1: '#2e7d32', eggColor2: '#000000',
  }, { textureGen: { style: 'mob', color: '#43a047', secondary: '#1b5e20' } }),
  P('mob', 'Esprit flottant', 'Physique : ignore la gravité et flotte, aura spirale lumineuse', { ...defaultMob(), baseModel: 'humanoid', noGravity: true, glowing: true, health: 8, width: 0.6, height: 1.95, scale: 0.8, goals: { ...defaultMob().goals, panic: false, avoidPlayers: true } },
    { textureGen: { style: 'mob', color: '#b3e5fc', secondary: '#4fc3f7' }, effects: [fx('minecraft:soul_fire_flame', 'spiral', { radius: 0.7, density: 3, height: 2 }), fx('minecraft:end_rod', 'ring', { radius: 0.9, density: 2, speed: 0.6 })] }),
  P('mob', 'Golem gardien', 'Énorme, résistant, impossible à repousser', {
    ...defaultMob(), baseModel: 'humanoid', health: 80, speed: 0.22, attackDamage: 10, knockbackResistance: 1, width: 1.2, height: 2.9, scale: 1.5, stepHeight: 1.1,
    goals: { float: true, wander: true, lookAtPlayer: true, randomLook: true, panic: false, meleeAttack: true, targetPlayers: false, tempt: false, avoidPlayers: false }, spawnNaturally: false,
  }, { textureGen: { style: 'mob', color: '#9e9e9e', secondary: '#5d4037' } }),
  // ---------------------------------------------------------------- Biomes
  P('biome', 'Forêt enchantée', 'Ciel violet, feuillage magique, particules', {
    ...defaultBiome(), skyColor: '#9c6bff', fogColor: '#d1b3ff', waterColor: '#7b5cff', useCustomGrass: true, grassColor: '#5ad6a0', foliageColor: '#a46bff',
    vegetation: 'forest', ambientParticle: 'minecraft:spore_blossom_air', spawns: [{ entity: 'minecraft:rabbit', weight: 10, min: 2, max: 3 }],
  }),
  P('biome', 'Désert écarlate', 'Chaud, sec, ciel orangé', {
    ...defaultBiome(), temperature: 2, downfall: 0, precipitation: false, skyColor: '#ff9e5e', fogColor: '#ffcf9e', waterColor: '#ff7043',
    useCustomGrass: true, grassColor: '#c0a060', foliageColor: '#b08040', vegetation: 'desert', ambientParticle: 'minecraft:white_ash', spawns: [{ entity: 'minecraft:husk', weight: 20, min: 1, max: 2 }],
  }),
  P('biome', 'Toundra gelée', 'Froid, neige et brouillard', {
    ...defaultBiome(), temperature: -0.5, downfall: 0.8, skyColor: '#cfe8ff', fogColor: '#ffffff', waterColor: '#3938c9', vegetation: 'none', spawns: [{ entity: 'minecraft:polar_bear', weight: 5, min: 1, max: 2 }],
  }),
  // ---------------------------------------------------------------- Structures
  P('structure', 'Petite maison', 'Cabane 7×5×7 avec fenêtres et lumière', { ...defaultStructure(), voxels: house() }),
  P('structure', 'Tour de guet', 'Tour en pierre avec échelle et créneaux', { ...defaultStructure(), sizeX: 5, sizeY: 9, sizeZ: 5, voxels: tower(), spacing: 40, separation: 16 }),
  P('structure', 'Cabane au trésor', 'La petite maison avec un coffre rempli par la table « Trésor de pirate » (à ajouter au mod)', { ...defaultStructure(), voxels: { ...house(), '1,1,5': 'minecraft:chest|loot:$MOD:chests/tresor_de_pirate' } }),
  P('structure', 'Puits', 'Un puits de village', { ...defaultStructure(), sizeX: 4, sizeY: 5, sizeZ: 4, voxels: well(), spacing: 24, separation: 8 }),
  // ---------------------------------------------------------------- Menus
  P('menu', 'Panneau de contrôle', 'Change l’heure et la météo en un clic (touche M)', {
    ...defaultMenu(), title: 'Contrôle du monde',
    widgets: [
      { id: uid(), kind: 'label', x: 8, y: 22, w: 160, h: 10, text: 'Heure et météo :', color: '#404040' },
      { id: uid(), kind: 'button', x: 8, y: 38, w: 78, h: 20, text: '☀ Jour', action: 'command', value: 'time set day' },
      { id: uid(), kind: 'button', x: 90, y: 38, w: 78, h: 20, text: '☾ Nuit', action: 'command', value: 'time set night' },
      { id: uid(), kind: 'button', x: 8, y: 62, w: 78, h: 20, text: 'Beau temps', action: 'command', value: 'weather clear' },
      { id: uid(), kind: 'button', x: 90, y: 62, w: 78, h: 20, text: 'Pluie', action: 'command', value: 'weather rain' },
      { id: uid(), kind: 'button', x: 38, y: 136, w: 100, h: 20, text: 'Fermer', action: 'close', value: '' },
    ],
  }),
  P('menu', 'Menu de téléportation', 'Raccourcis pour voyager (touche T)', {
    ...defaultMenu(), title: 'Voyage', key: 'T',
    widgets: [
      { id: uid(), kind: 'button', x: 38, y: 30, w: 100, h: 20, text: 'Point de spawn', action: 'command', value: 'tp @s 0 100 0' },
      { id: uid(), kind: 'button', x: 38, y: 55, w: 100, h: 20, text: 'Monter de 50', action: 'command', value: 'tp @s ~ ~50 ~' },
      { id: uid(), kind: 'button', x: 38, y: 136, w: 100, h: 20, text: 'Fermer', action: 'close', value: '' },
    ],
  }),
  // ---------------------------------------------------------------- Recettes
  P('recipe', 'Établi : selle', 'Recette avec forme : cuir en arc + ficelle + lingot de fer', { ...defaultRecipe(), kind: 'shaped', grid: ['minecraft:leather', 'minecraft:leather', 'minecraft:leather', 'minecraft:leather', 'minecraft:string', 'minecraft:leather', 'minecraft:iron_ingot', '', 'minecraft:iron_ingot'], result: 'minecraft:saddle' }),
  P('recipe', 'Sans forme : 4 planches → 2 bâtons ×4', 'Recette sans forme utilisant un tag : n’importe quelles planches', { ...defaultRecipe(), kind: 'shapeless', ingredients: ['#minecraft:planks', '#minecraft:planks'], result: 'minecraft:stick', count: 8 }),
  P('recipe', 'Four : chair putréfiée → cuir', 'Cuisson au four (10 s)', { ...defaultRecipe(), kind: 'smelting', input: 'minecraft:rotten_flesh', result: 'minecraft:leather', xp: 0.3, seconds: 10 }),
  P('recipe', 'Tailleur : pierre → 4 boutons', 'Tailleur de pierre', { ...defaultRecipe(), kind: 'stonecutting', input: 'minecraft:stone', result: 'minecraft:stone_button', count: 4 }),
  // ---------------------------------------------------------------- Tables de butin
  P('loot', 'Trésor de pirate', 'Or, émeraudes, épée enchantée nommée et parfois un diamant', {
    pools: [
      { id: uid(), rollsMin: 3, rollsMax: 6, entries: [
        { id: uid(), item: 'minecraft:gold_ingot', weight: 20, min: 2, max: 6, name: '', enchant: false },
        { id: uid(), item: 'minecraft:emerald', weight: 15, min: 1, max: 4, name: '', enchant: false },
        { id: uid(), item: 'minecraft:diamond', weight: 3, min: 1, max: 2, name: '', enchant: false },
      ] },
      { id: uid(), rollsMin: 1, rollsMax: 1, entries: [
        { id: uid(), item: 'minecraft:iron_sword', weight: 1, min: 1, max: 1, name: 'Lame du Capitaine', enchant: true },
      ] },
    ],
  }),
  P('loot', 'Réserves de mineur', 'Nourriture, torches, charbon et bûches de n’importe quel type (tag)', {
    pools: [{ id: uid(), rollsMin: 4, rollsMax: 8, entries: [
      { id: uid(), item: 'minecraft:bread', weight: 15, min: 1, max: 4, name: '', enchant: false },
      { id: uid(), item: 'minecraft:torch', weight: 15, min: 4, max: 16, name: '', enchant: false },
      { id: uid(), item: 'minecraft:coal', weight: 12, min: 2, max: 8, name: '', enchant: false },
      { id: uid(), item: '#minecraft:logs', weight: 10, min: 1, max: 1, name: '', enchant: false },
      { id: uid(), item: 'minecraft:iron_pickaxe', weight: 2, min: 1, max: 1, name: '', enchant: true },
    ] }],
  }),
  P('loot', 'Butin de monstre', 'À mettre sur une créature : os, poudre et parfois une perle', defaultLoot()),
  // ---------------------------------------------------------------- Cartes personnalisées
  P('card', 'Touche le feu ou la lave', 'Condition : vrai si l’entité est en feu, dans la lave ou touche du feu', { ...defaultCard(), kind: 'condition', label: 'touche le feu ou la lave', color: '#ff7043' }, {
    workspace: ws(hat('card_def', {}, act('card_return', {}, {
      VALUE: act('logic_operation', { OP: 'OR' }, {
        A: act('logic_operation', { OP: 'OR' }, { A: act('cond_on_fire', { TARGET: 'entity' }), B: act('cond_in_lava', { TARGET: 'entity' }) }),
        B: act('cond_touching', { TARGET: 'entity', BLOCK: 'minecraft:fire' }),
      }),
    }))),
  }),
  P('card', 'Soin magique', 'Action avec paramètre : soigne l’entité du nombre de points choisi, avec des cœurs', { ...defaultCard(), kind: 'action', label: 'soin magique', color: '#ec407a', params: [{ name: 'points', type: 'number' }] }, {
    workspace: ws(hat('card_def', {}, act('act_heal', { TARGET: 'entity' }, { AMOUNT: act('card_param', { PARAM: 'points' }) }), act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'entity' }))),
  }),
  P('card', 'Recharge prête', 'Condition : vrai au plus une fois toutes les N secondes par entité (utilise la mémoire)', { ...defaultCard(), kind: 'condition', label: 'recharge prête', color: '#7b61ff', params: [{ name: 'secondes', type: 'number' }] }, {
    workspace: ws(hat('card_def', {},
      act('act_mem_add', { NAME: 'recharge', SCOPE: 'entity' }, { VALUE: n(-1) }),
      iff(act('logic_compare', { OP: 'LTE' }, { A: act('val_mem', { NAME: 'recharge', SCOPE: 'entity' }), B: n(0) }), [
        act('act_mem_set', { NAME: 'recharge', SCOPE: 'entity' }, { VALUE: act('math_arithmetic', { OP: 'MULTIPLY' }, { A: act('card_param', { PARAM: 'secondes' }), B: n(20) }) }),
        act('card_return', {}, { VALUE: act('logic_boolean', { BOOL: 'TRUE' }) }),
      ]),
      act('card_return', {}, { VALUE: act('logic_boolean', { BOOL: 'FALSE' }) }),
    )),
  }),
  P('card', 'Rang du joueur', 'Texte : « ⭐ Vétéran » au-delà de 30 niveaux d’expérience, sinon « 🌱 Débutant ». À insérer dans un message avec {rang du joueur}', { ...defaultCard(), kind: 'text', label: 'rang du joueur', color: '#26a69a' }, {
    workspace: ws(hat('card_def', {},
      iff(act('logic_compare', { OP: 'GT' }, { A: act('val_xp', { TARGET: 'player' }), B: n(30) }), [act('card_return', {}, { VALUE: act('text', { TEXT: '⭐ Vétéran' }) })]),
      act('card_return', {}, { VALUE: act('text', { TEXT: '🌱 Débutant' }) }),
    )),
  }),
  P('card', 'Trésor découvert', 'Événement personnalisé : « 📣 déclencher » le lance (ex. en cassant un bloc), et chaque « 📣 quand … » du mod réagit', {
    ...defaultCard(), kind: 'event', label: 'trésor découvert', color: '#ffb300', params: [{ name: 'qui', type: 'who' }, { name: 'objet', type: 'item' }],
  }, {
    workspace: ws(hat('card_def', {}, hat('card_as', { PARAM: 'qui' },
      act('act_title', { TEXT: '💰 Trésor !', MODE: 'title', TARGET: 'entity' }),
      act('act_give', { ITEM: 'mcmparam:p_objet', COUNT: 1, TARGET: 'entity' }),
      act('act_sound', { SOUND: 'minecraft:entity.player.levelup', VOLUME: 1, PITCH: 1 }),
    ))),
  }),
  P('card', 'Régénération progressive', 'Minuterie : soigne de 1 point chaque seconde, 10 fois, avec des cœurs', {
    ...defaultCard(), kind: 'timer', label: 'régénération progressive', color: '#66bb6a', interval: 1, repeat: 10, params: [{ name: 'qui', type: 'who' }],
  }, {
    workspace: ws(hat('card_def', {}, hat('card_as', { PARAM: 'qui' },
      act('act_heal', { TARGET: 'entity' }, { AMOUNT: n(1) }),
      act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'entity' }),
    ))),
  }),
  // Cartes DEVELOPER (écrites en code)
  P('card', 'Frappe du tonnerre (Java)', 'DEVELOPER · Java : foudroie les créatures autour et compte les touchées', {
    ...defaultCard(), kind: 'action', label: 'frappe du tonnerre', color: '#ffca28', params: [{ name: 'puissance', type: 'number' }],
    mode: 'code', language: 'java', code: [
      '// Foudroie toutes les créatures (pas les joueurs) dans un rayon de 8 blocs',
      'int touches = 0;',
      'for (Entity e : entitiesNear("*", 8)) {',
      '    if (isPlayer(e)) continue;   // on épargne les joueurs',
      '    lightning(e);',
      '    damage(e, puissance);',
      '    touches++;',
      '}',
      'if (exists(player)) sendMessage(player, "⚡ " + touches + " créature(s) foudroyée(s) !");',
      '',
    ].join('\n'),
  }),
  P('card', 'Soin de zone (Python)', 'DEVELOPER · Python : soigne les joueurs proches et leur donne de la régénération', {
    ...defaultCard(), kind: 'action', label: 'soin de zone', color: '#66bb6a', params: [{ name: 'rayon', type: 'number' }],
    mode: 'code', language: 'python', code: [
      '# Soigne tous les joueurs dans le rayon choisi',
      'soignes = 0',
      'for p in entitiesNear("minecraft:player", rayon):',
      '    heal(p, 6)',
      '    addEffect(p, "minecraft:regeneration", 5, 1)',
      '    particles(p, "minecraft:heart")',
      '    soignes += 1',
      'broadcast(f"💚 {soignes} joueur(s) soigné(s)")',
      '',
    ].join('\n'),
  }),
  P('card', 'Attaque critique (JavaScript)', 'DEVELOPER · JavaScript : valeur de dégâts, doublée accroupi, 25 % de coup critique', {
    ...defaultCard(), kind: 'value', label: 'dégâts critiques', color: '#ef5350', params: [{ name: 'base', type: 'number' }],
    mode: 'code', language: 'javascript', code: [
      '// Renvoie les dégâts à infliger (utilisez la carte dans « infliger … dégâts »)',
      'let degats = base;',
      'if (exists(player) && isSneaking(player)) degats = degats * 2;',
      'if (chance(25)) {',
      '  degats += 5;',
      '  if (exists(target)) particles(target, "minecraft:crit");',
      '  if (exists(player)) showTitle(player, "CRITIQUE !");',
      '}',
      'return degats;',
      '',
    ].join('\n'),
  }),
  // ---------------------------------------------------------------- Fonctionnalités
  P('script', 'Message de bienvenue', 'Accueille chaque joueur et lui donne du pain', { ...defaultScript() }, {
    workspace: ws(hat('ev_player_join', {}, act('act_message', { TEXT: 'Bienvenue {player} !', TARGET: 'player' }), act('act_give', { COUNT: 3, ITEM: 'minecraft:bread', TARGET: 'player' }))),
  }),
  P('script', 'Météo dynamique', 'Toutes les 5 minutes, la météo change au hasard', { ...defaultScript() }, {
    workspace: ws(hat('ev_server_tick', { EVERY: 6000 }, iff(act('cond_chance', { PERCENT: 50 }), [act('act_weather', { WEATHER: 'rain' }), act('act_broadcast', { TEXT: 'La pluie arrive…' })], [act('act_weather', { WEATHER: 'clear' })]))),
  }),
  P('script', 'Super saut accroupi', 'S’accroupir donne un saut amélioré', { ...defaultScript() }, {
    workspace: ws(hat('ev_player_tick', { EVERY: 10 }, iff(act('cond_sneaking', { TARGET: 'player' }), [act('act_effect', { EFFECT: 'minecraft:jump_boost', LEVEL: 3, SECONDS: 2, TARGET: 'player' })]))),
  }),
  P('script', 'Mineur chanceux', '5 % de chance de trouver un diamant en cassant de la pierre', { ...defaultScript() }, {
    workspace: ws(hat('ev_block_broken', { BLOCK: 'minecraft:stone' }, iff(act('cond_chance', { PERCENT: 5 }), [act('act_give', { COUNT: 1, ITEM: 'minecraft:diamond', TARGET: 'player' }), act('act_sound', { SOUND: 'minecraft:entity.player.levelup' })]))),
  }),
];
