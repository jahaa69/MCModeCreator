// Données complémentaires du dictionnaire Minecraft : catégories d'entités, types de dégâts, dimensions.
// (Les registres bruts — objets, blocs, entités, effets… — sont dans mcdata.json / catalog.ts.)

/** Catégories d'entités, pour filtrer le dictionnaire */
export const ENTITY_CATEGORIES: Record<string, string> = {
  monster: '😈 Monstres',
  boss: '👑 Boss',
  animal: '🐾 Animaux',
  aquatic: '🐟 Créatures aquatiques',
  npc: '🧑‍🌾 Villageois & marchands',
  ally: '🤖 Golems & alliés',
  projectile: '🏹 Projectiles',
  vehicle: '🛶 Véhicules',
  other: '✨ Décor & technique',
};

const GROUPS: Record<string, string[]> = {
  monster: ['blaze', 'bogged', 'breeze', 'cave_spider', 'creeper', 'drowned', 'elder_guardian', 'enderman', 'endermite', 'evoker', 'ghast', 'giant', 'guardian', 'hoglin', 'husk', 'illusioner', 'magma_cube', 'phantom', 'piglin', 'piglin_brute', 'pillager', 'ravager', 'shulker', 'silverfish', 'skeleton', 'slime', 'spider', 'stray', 'vex', 'vindicator', 'warden', 'witch', 'wither_skeleton', 'zoglin', 'zombie', 'zombie_villager', 'zombified_piglin'],
  boss: ['ender_dragon', 'wither'],
  animal: ['armadillo', 'bat', 'bee', 'camel', 'cat', 'chicken', 'cow', 'donkey', 'fox', 'frog', 'goat', 'horse', 'llama', 'mooshroom', 'mule', 'ocelot', 'panda', 'parrot', 'pig', 'polar_bear', 'rabbit', 'sheep', 'skeleton_horse', 'sniffer', 'strider', 'trader_llama', 'turtle', 'wolf', 'zombie_horse'],
  aquatic: ['axolotl', 'cod', 'dolphin', 'glow_squid', 'pufferfish', 'salmon', 'squid', 'tadpole', 'tropical_fish'],
  npc: ['villager', 'wandering_trader'],
  ally: ['allay', 'iron_golem', 'snow_golem'],
  projectile: ['arrow', 'spectral_arrow', 'trident', 'snowball', 'egg', 'ender_pearl', 'experience_bottle', 'potion', 'fireball', 'small_fireball', 'dragon_fireball', 'wither_skull', 'shulker_bullet', 'llama_spit', 'wind_charge', 'breeze_wind_charge', 'firework_rocket', 'fishing_bobber', 'eye_of_ender', 'evoker_fangs'],
  vehicle: ['boat', 'chest_boat', 'minecart', 'chest_minecart', 'command_block_minecart', 'furnace_minecart', 'hopper_minecart', 'spawner_minecart', 'tnt_minecart'],
};
const ENTITY_GROUP = new Map(Object.entries(GROUPS).flatMap(([g, ids]) => ids.map((id) => [id, g] as const)));

/** Catégorie d'une entité vanilla (id sans « minecraft: ») */
export const entityCategory = (id: string) => ENTITY_GROUP.get(id.replace(/^minecraft:/, '')) || 'other';

/**
 * Types de dégâts (« attaques ») : [id, nom, explication, version d'apparition ('21' = 1.21 seulement)].
 * Utilisables dans les commandes (/damage <cible> <quantité> <type>) et reconnus par le jeu
 * pour les résistances, les messages de mort, etc.
 */
export const DAMAGE_TYPES: [string, string, string, ('21' | undefined)?][] = [
  ['generic', 'Dégâts génériques', 'Dégâts sans cause particulière.'],
  ['generic_kill', 'Élimination', 'Dégâts infinis (commande /kill).'],
  ['player_attack', 'Attaque de joueur', 'Coup donné par un joueur (épée, poing…).'],
  ['mob_attack', 'Attaque de créature', 'Coup donné par une créature.'],
  ['mob_attack_no_aggro', 'Attaque de créature (sans colère)', 'Coup d’une créature qui ne la rend pas agressive envers l’attaquant.'],
  ['arrow', 'Flèche', 'Touché par une flèche.'],
  ['trident', 'Trident', 'Touché par un trident lancé.'],
  ['mob_projectile', 'Projectile de créature', 'Crachat de lama, balle de shulker…'],
  ['thrown', 'Objet lancé', 'Boule de neige, œuf…'],
  ['fireball', 'Boule de feu', 'Boule de feu d’un ghast ou d’un blaze.'],
  ['unattributed_fireball', 'Boule de feu (sans lanceur)', 'Boule de feu tirée par un distributeur.'],
  ['wither_skull', 'Crâne de wither', 'Projectile du Wither.'],
  ['fireworks', 'Feu d’artifice', 'Explosion d’une fusée de feu d’artifice.'],
  ['explosion', 'Explosion', 'TNT, creeper, lit dans le Nether…'],
  ['player_explosion', 'Explosion causée par un joueur', 'Explosion déclenchée par un joueur.'],
  ['sonic_boom', 'Onde sonique', 'Attaque à distance du Warden (traverse l’armure).'],
  ['magic', 'Magie', 'Potion de dégâts instantanés.'],
  ['indirect_magic', 'Magie indirecte', 'Potion jetée, crocs d’évocateur…'],
  ['thorns', 'Épines', 'Enchantement Épines de la victime.'],
  ['sting', 'Piqûre', 'Piqûre d’abeille.'],
  ['in_fire', 'Dans le feu', 'Debout dans un feu.'],
  ['on_fire', 'En feu', 'Brûle après avoir été enflammé.'],
  ['lava', 'Lave', 'Nage dans la lave.'],
  ['hot_floor', 'Sol brûlant', 'Marche sur un bloc de magma.'],
  ['lightning_bolt', 'Foudre', 'Frappé par la foudre.'],
  ['fall', 'Chute', 'Tombe de trop haut.'],
  ['fly_into_wall', 'Collision', 'Percute un mur en volant avec des élytres.'],
  ['in_wall', 'Étouffement', 'Coincé dans un bloc.'],
  ['cramming', 'Écrasement', 'Trop d’entités au même endroit.'],
  ['drown', 'Noyade', 'Plus d’air sous l’eau.'],
  ['dry_out', 'Dessèchement', 'Créature aquatique hors de l’eau.'],
  ['starve', 'Faim', 'Barre de nourriture vide.'],
  ['cactus', 'Cactus', 'Touche un cactus.'],
  ['sweet_berry_bush', 'Buisson à baies', 'Traverse un buisson de baies sucrées.'],
  ['freeze', 'Gel', 'Reste dans la neige poudreuse.'],
  ['stalagmite', 'Stalagmite', 'Tombe sur une stalagmite.'],
  ['falling_block', 'Bloc qui tombe', 'Écrasé par un bloc qui tombe.'],
  ['falling_anvil', 'Enclume', 'Écrasé par une enclume.'],
  ['falling_stalactite', 'Stalactite', 'Touché par une stalactite qui tombe.'],
  ['dragon_breath', 'Souffle du dragon', 'Nuage de souffle de l’Ender Dragon.'],
  ['wither', 'Wither', 'Effet Wither.'],
  ['out_of_world', 'Vide', 'Tombe dans le vide, sous le monde.'],
  ['outside_border', 'Hors de la bordure', 'Au-delà de la bordure du monde.'],
  ['bad_respawn_point', 'Lit ou ancre qui explose', 'Lit dans le Nether / l’End, ancre de réapparition dans l’Overworld.'],
  ['spit', 'Crachat', 'Crachat de lama.', '21'],
  ['wind_charge', 'Charge de vent', 'Charge de vent (Breeze ou joueur).', '21'],
  ['mace_smash', 'Coup de masse', 'Attaque plongeante avec la masse.', '21'],
];

export const DIMENSIONS: [string, string, string][] = [
  ['minecraft:overworld', 'Surface (Overworld)', 'Le monde normal.'],
  ['minecraft:the_nether', 'Le Nether', 'Dimension de lave et de feu.'],
  ['minecraft:the_end', 'L’End', 'Dimension de l’Ender Dragon.'],
];
