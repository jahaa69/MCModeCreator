export type Loader = 'forge' | 'neoforge' | 'fabric';
export type ElementType = 'block' | 'ore' | 'machine' | 'item' | 'mob' | 'biome' | 'structure' | 'menu' | 'script' | 'card' | 'recipe' | 'loot';

/** Recette de fabrication (établi, four, tailleur de pierre…). Ingrédient = id d'objet ou #tag */
export interface RecipeData {
  kind: 'shaped' | 'shapeless' | 'smelting' | 'blasting' | 'smoking' | 'campfire' | 'stonecutting';
  grid: string[]; // 9 cases (établi avec forme)
  ingredients: string[]; // sans forme (1 à 9)
  input: string; // cuisson / tailleur
  result: string;
  count: number;
  xp: number;
  seconds: number;
}

/** Table de butin (coffres de structures, butin des créatures, blocs, commandes) */
export interface LootEntry { id: string; item: string; weight: number; min: number; max: number; name: string; enchant: boolean }
export interface LootPool { id: string; rollsMin: number; rollsMax: number; entries: LootEntry[] }
export interface LootData { pools: LootPool[] }

/** Interface personnalisée d'une machine (positions en pixels GUI, 176 de large) */
export interface GuiLayout {
  slots: Record<string, [number, number]>; // clé : in0, in1, fuel, out, s0..sN (stockage)
  arrow: [number, number];
  flame: [number, number];
  title: [number, number];
  labels: { id: string; text: string; x: number; y: number; color: string }[];
  rects: { id: string; x: number; y: number; w: number; h: number; color: string }[];
  background?: string; // image PNG (dataURL) de la taille de l'interface
}

/** Effet visuel de particules (aura, anneau, spirale…) */
export interface VisualEffect {
  id: string;
  particle: string;
  shape: 'aura' | 'ring' | 'spiral' | 'rise' | 'orbit' | 'sparkle' | 'column';
  density: number; // particules par apparition (1-10)
  radius: number; // en blocs
  speed: number; // vitesse d'animation
  height: number; // hauteur (spirale / colonne)
  when: 'always' | 'active' | 'held' | 'moving';
}

/** Animation d'une texture : l'image est une bande verticale de frames carrées */
export interface TextureAnimation { frametime: number; interpolate: boolean }

/** Machine (bloc fonctionnel avec inventaire et interface, ex : four) */
export interface MachineRecipe { id: string; input: string; input2: string; output: string; count: number; seconds: number }
export interface MachineFuel { item: string; seconds: number }
export interface MachineData extends BlockData {
  /** processing = transforme des objets (four) ; storage = rangement (coffre) */
  mode?: 'processing' | 'storage';
  rows?: number; // stockage : 1 à 6 rangées de 9
  comparator?: boolean; // signal de comparateur selon le remplissage
  layout?: GuiLayout;
  bottomTexture?: string;
  backTexture?: string;
  leftTexture?: string;
  rightTexture?: string;
  title: string;
  inputs: 1 | 2;
  useFuel: boolean;
  fuels: MachineFuel[];
  recipes: MachineRecipe[];
  activeLight: number;
  guiColor: string;
  accentColor: string;
  topTexture?: string;
  frontTexture?: string;
  frontActiveTexture?: string;
}

/** Carte personnalisée (bloc de programmation créé par l'utilisateur) */
export interface CardParam { name: string; type: 'number' | 'boolean' }
export interface CardData {
  kind: 'action' | 'condition' | 'value';
  label: string;
  color: string;
  params: CardParam[];
  description: string;
}

/** Espace de travail Blockly sérialisé (Blockly.serialization.workspaces.save) */
export type BlocklyJson = { blocks?: { languageVersion?: number; blocks?: BlockJson[] }; [k: string]: unknown };
export type BlockJson = {
  type: string;
  id?: string;
  fields?: Record<string, any>;
  inputs?: Record<string, { block?: BlockJson; shadow?: BlockJson }>;
  next?: { block?: BlockJson };
  x?: number;
  y?: number;
};

export interface BlockData {
  material: 'stone' | 'wood' | 'metal' | 'glass' | 'dirt' | 'wool' | 'sand';
  hardness: number;
  resistance: number;
  lightLevel: number;
  tool: 'pickaxe' | 'axe' | 'shovel' | 'hoe' | 'none';
  toolTier: 'wood' | 'stone' | 'iron' | 'diamond';
  requiresTool: boolean;
  transparent: boolean;
  noCollision: boolean;
  // physique
  friction: number;
  speedFactor: number;
  jumpFactor: number;
  bounce: number; // 0 = pas de rebond, 1 = slime
  fallDamageMultiplier: number;
  drops: 'self' | 'item' | 'nothing' | 'loot';
  lootTable?: string; // registryName d'une table de butin du mod
  dropItem: string;
  dropMin: number;
  dropMax: number;
  randomTick: boolean;
}

export interface OreData extends BlockData {
  veinSize: number;
  veinsPerChunk: number;
  minY: number;
  maxY: number;
  deepslateVariant: boolean;
  deepslateTexture?: string;
  dimension: 'overworld' | 'nether' | 'end';
}

export interface ItemData {
  kind: 'simple' | 'food' | 'sword';
  maxStack: number;
  fireResistant: boolean;
  nutrition: number;
  saturation: number;
  alwaysEdible: boolean;
  attackDamage: number;
  attackSpeed: number;
  tier: 'wood' | 'stone' | 'iron' | 'gold' | 'diamond' | 'netherite';
  glint: boolean;
}

export interface MobData {
  category: 'creature' | 'monster' | 'ambient' | 'water_creature';
  baseModel: 'humanoid' | 'pig' | 'cow';
  health: number;
  speed: number;
  attackDamage: number;
  followRange: number;
  width: number;
  height: number;
  // physique
  noGravity: boolean;
  knockbackResistance: number;
  stepHeight: number;
  fireImmune: boolean;
  // IA
  goals: {
    float: boolean;
    wander: boolean;
    lookAtPlayer: boolean;
    randomLook: boolean;
    panic: boolean;
    meleeAttack: boolean;
    targetPlayers: boolean;
    tempt: boolean;
    avoidPlayers: boolean;
  };
  temptItem: string;
  // apparition
  spawnNaturally: boolean;
  spawnWeight: number;
  spawnMin: number;
  spawnMax: number;
  spawnBiomes: string; // tag ou id
  lootTable?: string; // butin à la mort (registryName d'une table du mod)
  eggColor1: string;
  eggColor2: string;
  glowing?: boolean;
  scale?: number;
  /** objets portés à l'apparition (arme, armure, bloc…) avec une chance en % */
  equipment?: MobEquipment[];
  /** entités qui apparaissent avec la créature */
  companions?: MobCompanion[];
}

export type EquipSlot = 'mainhand' | 'offhand' | 'head' | 'chest' | 'legs' | 'feet';
export interface MobEquipment { id: string; slot: EquipSlot; item: string; chance: number; dropChance: number }
export interface MobCompanion { id: string; entity: string; min: number; max: number; chance: number; mode: 'near' | 'rider' | 'mount' }

export interface BiomeData {
  temperature: number;
  downfall: number;
  precipitation: boolean;
  skyColor: string;
  fogColor: string;
  waterColor: string;
  waterFogColor: string;
  grassColor: string;
  foliageColor: string;
  useCustomGrass: boolean;
  vegetation: 'plains' | 'forest' | 'desert' | 'none';
  ambientParticle: '' | 'minecraft:ash' | 'minecraft:white_ash' | 'minecraft:spore_blossom_air' | 'minecraft:crimson_spore' | 'minecraft:warped_spore';
  spawns: { entity: string; weight: number; min: number; max: number }[];
  createDimension: boolean;
}

export interface StructureData {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  /** clé "x,y,z" -> id de bloc */
  voxels: Record<string, string>;
  biomes: string;
  spacing: number;
  separation: number;
  terrainAdaptation: 'none' | 'beard_thin' | 'beard_box' | 'bury';
}

export type MenuWidget =
  | { id: string; kind: 'button'; x: number; y: number; w: number; h: number; text: string; action: 'command' | 'close' | 'open_menu' | 'chat'; value: string }
  | { id: string; kind: 'label'; x: number; y: number; w: number; h: number; text: string; color: string };

export interface MenuData {
  title: string;
  width: number;
  height: number;
  background: string;
  widgets: MenuWidget[];
  openWithKey: boolean;
  key: string; // lettre
}

export interface ScriptData {
  description: string;
}

export type ElementData = BlockData | OreData | ItemData | MobData | BiomeData | StructureData | MenuData | ScriptData;

export interface ModElement<T = any> {
  id: string;
  type: ElementType;
  name: string;
  registryName: string;
  data: T;
  texture?: string; // dataURL PNG
  workspace?: BlocklyJson;
  /** effets de particules (blocs, machines, minerais, créatures, objets) */
  effects?: VisualEffect[];
  /** animations par emplacement de texture : 'texture', 'frontActiveTexture'… */
  anim?: Record<string, TextureAnimation>;
  /** tags auxquels appartient l'élément (ex : c:gems, minecraft:logs, monmod:magique) */
  tags?: string[];
}

export interface ChangelogEntry {
  version: string;
  /** Version avant cette montée (pour pouvoir l'annuler) */
  from?: string;
  date: string;
  notes: string;
  mcVersion: string;
  loader: Loader;
}

export interface ModProject {
  id: string;
  name: string;
  modId: string;
  description: string;
  author: string;
  license: string;
  version: string;
  mcVersion: string;
  loader: Loader;
  loaderVersion: string;
  packageName: string;
  icon?: string;
  elements: ModElement[];
  changelog: ChangelogEntry[];
  github?: { repo: string; visibility: 'public' | 'private'; url?: string };
  remoteId?: string;
  tags?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  type: ElementType;
  icon?: string;
  builtin?: boolean;
  element: Omit<ModElement, 'id' | 'registryName'>;
  /** texture générée à l'application du préréglage */
  textureGen?: { style: string; color: string; secondary?: string; front?: string; animate?: string };
  remoteId?: string;
  author?: string;
}

export interface Settings {
  workspaceDir: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  githubToken: string;
  javaPaths: Record<string, string>;
  theme: string;
  ramMb: number;
}

export interface GeneratedFile {
  path: string;
  content: any;
  encoding: 'utf8' | 'base64' | 'nbt';
}
