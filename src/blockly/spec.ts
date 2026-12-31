// Définitions des blocs visuels (format JSON Blockly), sans dépendance à Blockly
// pour pouvoir être partagées avec le générateur de code.

export const COLORS = {
  event: '#e6a210',
  action: '#4c8bf5',
  world: '#2f9e5b',
  entity: '#9b59b6',
  physics: '#e8613c',
  condition: '#16a3a3',
  ui: '#d14d8b',
  visual: '#00a6c8',
  memory: '#7b61ff',
  card: '#ff6f91',
};

export type ScriptContext = 'block' | 'item' | 'mob' | 'script' | 'card';

const TARGET_OPTIONS = [['l’entité', 'entity'], ['le joueur', 'player'], ['l’autre entité (cible / attaquant)', 'target']];
const TARGET = { type: 'field_dropdown', name: 'TARGET', options: TARGET_OPTIONS };
const tgt = (name: string) => ({ type: 'field_dropdown', name, options: TARGET_OPTIONS });
const SLOT = { type: 'field_dropdown', name: 'SLOT', options: [['main droite', 'mainhand'], ['main gauche', 'offhand'], ['tête', 'head'], ['torse', 'chest'], ['jambes', 'legs'], ['pieds', 'feet']] };
const valueIn = (name: string, check = 'Number') => ({ type: 'input_value', name, check });
const SCOPE = { type: 'field_dropdown', name: 'SCOPE', options: [['l’entité', 'entity'], ['le joueur', 'player'], ['le monde', 'world']] };
const num = (name: string, value: number, min?: number, max?: number, precision?: number) => ({ type: 'field_number', name, value, min, max, precision });
const mc = (name: string, kind: string) => ({ type: 'field_mc', name, kind });
const stmt = { previousStatement: null, nextStatement: null };
const hat = (type: string, message: string, extraArgs: any[] = [], tooltip = '') => ({
  type,
  message0: message + ' %' + (extraArgs.length + 1) + ' %' + (extraArgs.length + 2),
  args0: [...extraArgs, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
  colour: COLORS.event,
  tooltip,
  extensions: ['mc_hat'],
});

export const EVENT_BLOCKS: Record<ScriptContext, any[]> = {
  block: [
    hat('ev_block_use', '🖱️ quand le bloc est cliqué droit', [], 'Un joueur fait un clic droit sur ce bloc'),
    hat('ev_block_attack', '👊 quand un joueur tape le bloc (clic gauche)'),
    hat('ev_block_step', '👣 quand une entité marche dessus', [], 'Appelé à chaque tick où une entité est sur le bloc'),
    hat('ev_block_fall_on', '🪂 quand une entité tombe dessus', [], 'Valeur de l’événement = hauteur de la chute'),
    hat('ev_block_inside', '🌀 quand une entité est dans le bloc', [], 'Pour les blocs « traversables » (physique) : appelé à chaque tick'),
    hat('ev_block_projectile', '🏹 quand un projectile touche le bloc', [], 'L’entité = le projectile, le joueur = le tireur'),
    hat('ev_block_break', '⛏️ quand le bloc est cassé', [], 'Un joueur casse ce bloc'),
    hat('ev_block_place', '🧱 quand le bloc est posé'),
    hat('ev_block_neighbor', '🔌 quand un bloc voisin change (redstone…)', [], 'Combinez avec la condition « le bloc reçoit du courant »'),
    hat('ev_block_tick', '🎲 de temps en temps (tick aléatoire)', [], 'Comme la pousse des plantes : aléatoire et lent'),
    hat('ev_machine_craft', '🏭 quand la machine fabrique un objet', [], 'Seulement pour les machines'),
  ],
  item: [
    hat('ev_item_use', '🖱️ quand l’objet est utilisé (clic droit)'),
    hat('ev_item_use_on', '🧱 quand l’objet est utilisé sur un bloc', [], 'La position = le bloc visé'),
    hat('ev_item_hit', '⚔️ quand l’objet frappe une entité', [], 'L’entité = la cible, le joueur = l’attaquant'),
    hat('ev_item_mine', '⛏️ quand on casse un bloc avec l’objet'),
    hat('ev_item_eaten', '🍖 quand l’objet est mangé', [], 'Seulement pour la nourriture'),
    hat('ev_item_crafted', '🔨 quand l’objet est fabriqué'),
    hat('ev_item_held', '✋ tenu en main, toutes les %1 ticks', [num('EVERY', 20, 1, 72000, 1)], '20 ticks = 1 seconde'),
    hat('ev_item_inventory', '🎒 dans l’inventaire, toutes les %1 ticks', [num('EVERY', 20, 1, 72000, 1)], 'Tant que l’objet est quelque part dans l’inventaire'),
  ],
  mob: [
    hat('ev_mob_spawn', '✨ quand la créature apparaît', [], 'Une seule fois : œuf, apparition naturelle, commande…'),
    hat('ev_mob_tick', '⏱️ toutes les %1 ticks', [num('EVERY', 20, 1, 72000, 1)], '20 ticks = 1 seconde. L’entité = la créature'),
    hat('ev_mob_attack', '⚔️ quand la créature attaque', [], 'L’autre entité = la victime'),
    hat('ev_mob_hurt', '💥 quand la créature est blessée', [], 'Le joueur = celui qui a frappé (s’il y en a un). Valeur = dégâts'),
    hat('ev_mob_death', '💀 quand la créature meurt'),
    hat('ev_mob_interact', '🤝 quand un joueur clique sur la créature'),
  ],
  card: [
    hat('card_def', '🃏 ce que fait ma carte', [], 'Construisez ici le contenu de votre carte. Pour une condition ou une valeur, terminez par « renvoyer ».'),
  ],
  script: [
    hat('ev_player_join', '👋 quand un joueur rejoint le monde'),
    hat('ev_player_respawn', '🔁 quand un joueur réapparaît'),
    hat('ev_player_dimension', '🌐 quand un joueur change de dimension'),
    hat('ev_player_tick', '⏱️ pour chaque joueur, toutes les %1 ticks', [num('EVERY', 20, 1, 72000, 1)]),
    hat('ev_server_tick', '🌍 dans le monde, toutes les %1 ticks', [num('EVERY', 1200, 1, 720000, 1)], 'Idéal pour gérer l’environnement : météo, heure…'),
    hat('ev_command', '⌨️ quand un joueur tape la commande / %1', [{ type: 'field_input', name: 'NAME', text: 'bonus' }], 'Crée une nouvelle commande. Un nombre peut suivre : /bonus 5 → valeur de l’événement = 5'),
    hat('ev_chat', '💬 quand un joueur écrit un message contenant %1', [{ type: 'field_input', name: 'TEXT', text: 'bonjour' }], 'Laissez vide pour tous les messages. « annuler » empêche le message.'),
    hat('ev_block_broken', '⛏️ quand un joueur casse %1', [mc('BLOCK', 'block_any')], '« annuler » empêche de casser'),
    hat('ev_block_placed', '🧱 quand une entité pose %1', [mc('BLOCK', 'block_any')], '« annuler » empêche de poser (Forge / NeoForge)'),
    hat('ev_player_use_block', '🖱️ quand un joueur clique droit sur %1', [mc('BLOCK', 'block_any')], '« annuler » empêche l’action'),
    hat('ev_player_use_item', '🖐️ quand un joueur utilise %1', [mc('ITEM', 'item_any')], 'Clic droit avec l’objet en main. « annuler » empêche l’utilisation'),
    hat('ev_player_eat', '🍖 quand un joueur finit de manger / boire %1', [mc('ITEM', 'item_any')], 'Forge / NeoForge'),
    hat('ev_item_crafted_any', '🔨 quand un joueur fabrique %1', [mc('ITEM', 'item_any')], 'Forge / NeoForge'),
    hat('ev_player_attack', '🗡️ quand un joueur attaque %1', [mc('ENTITY', 'entity_any')], 'L’entité = la victime, le joueur = l’attaquant. « annuler » empêche le coup'),
    hat('ev_player_interact', '🤝 quand un joueur clique droit sur %1', [mc('ENTITY', 'entity_any')], 'L’entité = celle qui est cliquée'),
    hat('ev_entity_hurt', '💥 quand %1 est blessé', [mc('ENTITY', 'entity_any')], 'L’entité = la victime, l’autre entité = l’attaquant, valeur = dégâts. « annuler » = invulnérable'),
    hat('ev_entity_death', '💀 quand %1 meurt', [mc('ENTITY', 'entity_any')], 'L’entité = celle qui meurt, le joueur = le tueur'),
    hat('ev_entity_spawn', '✨ quand %1 apparaît dans le monde', [mc('ENTITY', 'entity_any')], 'Idéal pour équiper les monstres, ajouter des compagnons… « annuler » empêche l’apparition'),
    hat('ev_player_levelup', '⭐ quand un joueur gagne des niveaux', [], 'Valeur = nombre de niveaux gagnés (Forge / NeoForge)'),
    hat('ev_player_jump', '🦘 quand un joueur saute', [], 'Forge / NeoForge'),
  ],
};

/** Événements non disponibles avec Fabric (pas d'équivalent dans Fabric API) */
export const FABRIC_UNSUPPORTED_EVENTS = new Set(['ev_block_placed', 'ev_player_eat', 'ev_item_crafted_any', 'ev_player_levelup', 'ev_player_jump']);

export const ACTION_BLOCKS: any[] = [
  // Actions joueur / entité
  { type: 'act_message', message0: '💬 envoyer %1 à %2', args0: [{ type: 'field_input', name: 'TEXT', text: 'Bonjour {player} !' }, TARGET], ...stmt, colour: COLORS.action, tooltip: '{player}, {x}, {y}, {z} sont remplacés automatiquement' },
  { type: 'act_broadcast', message0: '📢 annoncer à tout le monde %1', args0: [{ type: 'field_input', name: 'TEXT', text: 'Il se passe quelque chose…' }], ...stmt, colour: COLORS.action },
  { type: 'act_give', message0: '🎁 donner %1 × %2 à %3', args0: [num('COUNT', 1, 1, 64, 1), mc('ITEM', 'item'), TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_xp', message0: '✨ donner %1 points d’XP à %2', args0: [num('AMOUNT', 10, 1, 100000, 1), TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_effect', message0: '🧪 effet %1 niveau %2 pendant %3 s à %4', args0: [mc('EFFECT', 'effect'), num('LEVEL', 1, 1, 255, 1), num('SECONDS', 10, 1, 100000, 1), TARGET], ...stmt, colour: COLORS.entity },
  { type: 'act_heal', message0: '❤️ soigner %1 de %2 points de vie', args0: [TARGET, { type: 'input_value', name: 'AMOUNT', check: 'Number' }], ...stmt, colour: COLORS.entity, inputsInline: true },
  { type: 'act_damage', message0: '🗡️ infliger %1 dégâts à %2', args0: [{ type: 'input_value', name: 'AMOUNT', check: 'Number' }, TARGET], ...stmt, colour: COLORS.entity, inputsInline: true },
  { type: 'act_fire', message0: '🔥 enflammer %1 pendant %2 s', args0: [TARGET, num('SECONDS', 3, 1, 1000, 1)], ...stmt, colour: COLORS.entity },
  { type: 'act_teleport', message0: '🌀 téléporter %1 de x %2 y %3 z %4', args0: [TARGET, num('X', 0), num('Y', 10), num('Z', 0)], ...stmt, colour: COLORS.entity },
  { type: 'act_dimension', message0: '🚪 envoyer %1 dans %2', args0: [TARGET, mc('DIM', 'dimension')], ...stmt, colour: COLORS.entity },
  // Physique
  { type: 'act_velocity', message0: '🚀 propulser %1 x %2 y %3 z %4', args0: [TARGET, num('X', 0), num('Y', 1), num('Z', 0)], ...stmt, colour: COLORS.physics, tooltip: 'Ajoute une vitesse (en blocs/tick)' },
  { type: 'act_launch', message0: '🏹 lancer %1 vers l’avant, force %2', args0: [TARGET, num('POWER', 1.5, 0, 10)], ...stmt, colour: COLORS.physics },
  { type: 'act_freeze', message0: '🧊 stopper net %1', args0: [TARGET], ...stmt, colour: COLORS.physics },
  { type: 'act_gravity', message0: '🪶 gravité de %1 : %2', args0: [TARGET, { type: 'field_dropdown', name: 'ON', options: [['désactivée', 'off'], ['activée', 'on']] }], ...stmt, colour: COLORS.physics },
  { type: 'act_explode', message0: '💣 explosion puissance %1 avec feu %2', args0: [num('POWER', 3, 0, 20), { type: 'field_checkbox', name: 'FIRE', checked: false }], ...stmt, colour: COLORS.physics },
  // Monde
  { type: 'act_setblock', message0: '🧱 placer %1 à x %2 y %3 z %4', args0: [mc('BLOCK', 'block'), num('X', 0, -64, 64, 1), num('Y', 1, -64, 64, 1), num('Z', 0, -64, 64, 1)], ...stmt, colour: COLORS.world, tooltip: 'Position relative à l’événement' },
  { type: 'act_summon', message0: '🐾 faire apparaître %1 ici', args0: [mc('ENTITY', 'entity')], ...stmt, colour: COLORS.world },
  { type: 'act_weather', message0: '🌦️ météo : %1', args0: [{ type: 'field_dropdown', name: 'WEATHER', options: [['beau temps', 'clear'], ['pluie', 'rain'], ['orage', 'thunder']] }], ...stmt, colour: COLORS.world },
  { type: 'act_time', message0: '🕒 mettre l’heure : %1', args0: [{ type: 'field_dropdown', name: 'TIME', options: [['matin', 'day'], ['midi', 'noon'], ['soir', 'night'], ['minuit', 'midnight']] }], ...stmt, colour: COLORS.world },
  { type: 'act_sound', message0: '🔊 jouer le son %1 volume %2 hauteur %3', args0: [mc('SOUND', 'sound'), num('VOLUME', 1, 0, 10), num('PITCH', 1, 0.5, 2)], ...stmt, colour: COLORS.world },
  { type: 'act_particle', message0: '✨ particules %1 autour de %2', args0: [mc('PARTICLE', 'particle'), TARGET], ...stmt, colour: COLORS.world },
  { type: 'act_command', message0: '⌨️ commande / %1 en tant que %2', args0: [{ type: 'field_input', name: 'CMD', text: 'say Bonjour' }, { type: 'field_dropdown', name: 'AS', options: [['l’entité', 'entity'], ['le joueur', 'player'], ['le monde', 'world']] }], ...stmt, colour: COLORS.world },
  // Inventaire & butin
  { type: 'act_take_item', message0: '🧺 retirer %1 × %2 de l’inventaire de %3', args0: [num('COUNT', 1, 1, 2304, 1), mc('ITEM', 'item'), TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_drop_item', message0: '📦 faire tomber %1 × %2 sur %3', args0: [num('COUNT', 1, 1, 64, 1), mc('ITEM', 'item_only'), TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_loot_give', message0: '🎁 donner le butin %1 à %2', args0: [mc('LOOT', 'loot'), TARGET], ...stmt, colour: COLORS.action, tooltip: 'Tire au sort le contenu d’une table de butin et le donne' },
  { type: 'act_loot_drop', message0: '💰 faire tomber le butin %1 ici', args0: [mc('LOOT', 'loot')], ...stmt, colour: COLORS.action },
  { type: 'act_title', message0: '🪧 afficher %1 en %2 à %3', args0: [{ type: 'field_input', name: 'TEXT', text: 'Victoire !' }, { type: 'field_dropdown', name: 'MODE', options: [['grand titre', 'title'], ['sous-titre', 'subtitle'], ['barre d’action', 'actionbar']] }, TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_feed', message0: '🍗 nourrir %1 de %2 points', args0: [TARGET, num('AMOUNT', 4, 1, 20, 1)], ...stmt, colour: COLORS.entity },
  { type: 'act_kill', message0: '☠️ éliminer %1', args0: [TARGET], ...stmt, colour: COLORS.entity },
  { type: 'act_clear_effects', message0: '🧼 retirer tous les effets de %1', args0: [TARGET], ...stmt, colour: COLORS.entity },
  { type: 'act_spawnpoint', message0: '🛏️ point de réapparition de %1 ici', args0: [TARGET], ...stmt, colour: COLORS.entity },
  { type: 'act_place_structure', message0: '🏠 construire la structure %1 ici', args0: [mc('STRUCT', 'structure')], ...stmt, colour: COLORS.world, tooltip: 'Place une structure du mod à la position de l’événement (coffres et butin compris)' },
  // Temps
  { type: 'ctl_wait', message0: '⏳ attendre %1 ticks puis %2 %3', args0: [num('TICKS', 20, 1, 72000, 1), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], ...stmt, colour: '#5ba55b', tooltip: '20 ticks = 1 seconde. Le reste du programme continue sans attendre.' },
  // Effets visuels
  { type: 'act_effect_shape', message0: '🌀 effet %1 de %2 autour de %3 rayon %4', args0: [{ type: 'field_dropdown', name: 'SHAPE', options: [['anneau', 'ring'], ['spirale', 'spiral'], ['aura', 'aura'], ['colonne', 'column'], ['explosion', 'burst']] }, mc('PARTICLE', 'particle'), TARGET, num('RADIUS', 1, 0.2, 10)], ...stmt, colour: COLORS.visual },
  { type: 'act_glow', message0: '💡 contour lumineux sur %1 : %2', args0: [TARGET, { type: 'field_dropdown', name: 'ON', options: [['activé', 'on'], ['désactivé', 'off']] }], ...stmt, colour: COLORS.visual },
  // Mémoire
  { type: 'act_mem_set', message0: '🧠 mémoire %1 de %2 = %3', args0: [{ type: 'field_input', name: 'NAME', text: 'compteur' }, SCOPE, { type: 'input_value', name: 'VALUE', check: 'Number' }], ...stmt, colour: COLORS.memory, inputsInline: true, tooltip: 'Retient un nombre (sur l’entité / le joueur : sauvegardé avec lui ; sur le monde : jusqu’au redémarrage du serveur)' },
  { type: 'act_mem_add', message0: '🧠 ajouter %1 à la mémoire %2 de %3', args0: [{ type: 'input_value', name: 'VALUE', check: 'Number' }, { type: 'field_input', name: 'NAME', text: 'compteur' }, SCOPE], ...stmt, colour: COLORS.memory, inputsInline: true },
  // Cartes
  { type: 'card_return', message0: '↩️ renvoyer %1', args0: [{ type: 'input_value', name: 'VALUE' }], previousStatement: null, colour: COLORS.card, tooltip: 'Termine la carte et renvoie le résultat (condition : vrai/faux, valeur : nombre)' },
  // Contrôle
  { type: 'act_cancel', message0: '🚫 annuler l’événement (empêcher l’action)', ...stmt, colour: '#c0392b', tooltip: 'Empêche ce qui allait se passer : casser / poser un bloc, blessure, clic, message de chat, apparition…' },
  { type: 'ctl_stop', message0: '⏹️ arrêter ici', previousStatement: null, colour: '#5ba55b', tooltip: 'Les blocs suivants ne sont pas exécutés' },
  { type: 'ctl_for_players', message0: '👥 pour chaque joueur connecté %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], ...stmt, colour: '#5ba55b', tooltip: 'Dans la boucle : le joueur et l’entité = chaque joueur' },
  { type: 'ctl_for_entities', message0: '🐾 pour chaque %1 à moins de %2 blocs %3 %4', args0: [mc('ENTITY', 'entity_any'), num('RADIUS', 8, 1, 128, 1), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], ...stmt, colour: '#5ba55b', tooltip: 'Dans la boucle : l’entité = chacune d’elles, l’autre entité = l’entité d’origine' },
  { type: 'ctl_repeat_while', message0: '🔁 répéter tant que %1 %2 %3', args0: [valueIn('COND', 'Boolean'), { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], ...stmt, colour: '#5ba55b', tooltip: 'Maximum 1000 tours (sécurité)' },
  // Créatures & entités (suite)
  { type: 'act_summon_count', message0: '🐾 faire apparaître %1 × %2 à x %3 y %4 z %5', args0: [num('COUNT', 1, 1, 64, 1), mc('ENTITY', 'entity'), num('X', 0, -64, 64), num('Y', 1, -64, 64), num('Z', 0, -64, 64)], ...stmt, colour: COLORS.world, tooltip: 'Position relative à l’événement. Les créatures apparaissent comme naturellement (équipement aléatoire compris)' },
  { type: 'act_equip', message0: '🛡️ équiper %1 de %2 sur %3', args0: [TARGET, mc('ITEM', 'item_only'), SLOT], ...stmt, colour: COLORS.entity, tooltip: 'Arme, outil, armure ou n’importe quel objet / bloc' },
  { type: 'act_enchant', message0: '✨ enchanter l’objet en main de %1 : %2 niveau %3', args0: [TARGET, mc('ENCH', 'enchantment'), num('LEVEL', 1, 1, 10, 1)], ...stmt, colour: COLORS.entity },
  { type: 'act_name', message0: '🏷️ nommer %1 : %2', args0: [TARGET, { type: 'field_input', name: 'TEXT', text: 'Gardien' }], ...stmt, colour: COLORS.entity, tooltip: 'Nom affiché au-dessus de l’entité ({player}, {value}… acceptés)' },
  { type: 'act_ride', message0: '🐴 faire monter %1 sur %2', args0: [tgt('A'), tgt('B')], ...stmt, colour: COLORS.entity },
  { type: 'act_dismount', message0: '🪂 faire descendre %1', args0: [TARGET], ...stmt, colour: COLORS.entity },
  { type: 'act_set_health', message0: '❤️ mettre la vie de %1 à %2', args0: [TARGET, valueIn('VALUE')], ...stmt, colour: COLORS.entity, inputsInline: true },
  { type: 'act_attribute', message0: '📈 mettre %1 de %2 à %3', args0: [{ type: 'field_dropdown', name: 'ATTR', options: [['la vie max', 'max_health'], ['la vitesse', 'movement_speed'], ['les dégâts d’attaque', 'attack_damage'], ['l’armure', 'armor'], ['la résistance au recul', 'knockback_resistance'], ['la taille (1.21)', 'scale'], ['la force de saut (1.21)', 'jump_strength'], ['la gravité (1.21)', 'gravity'], ['la hauteur de marche (1.21)', 'step_height'], ['la vitesse d’attaque', 'attack_speed'], ['la chance', 'luck']] }, TARGET, valueIn('VALUE')], ...stmt, colour: COLORS.entity, inputsInline: true, tooltip: 'Change durablement une caractéristique' },
  { type: 'act_set_target', message0: '😠 la créature attaque %1', args0: [TARGET], ...stmt, colour: COLORS.entity, tooltip: 'L’entité (une créature) prend pour cible…' },
  { type: 'act_tp_to', message0: '🌀 téléporter %1 vers %2', args0: [tgt('A'), tgt('B')], ...stmt, colour: COLORS.entity },
  { type: 'act_tp_abs', message0: '📍 téléporter %1 à x %2 y %3 z %4', args0: [TARGET, valueIn('X'), valueIn('Y'), valueIn('Z')], ...stmt, colour: COLORS.entity, inputsInline: true, tooltip: 'Coordonnées absolues (calculées si besoin)' },
  { type: 'act_lightning', message0: '⚡ faire tomber la foudre sur %1', args0: [TARGET], ...stmt, colour: COLORS.world },
  // Joueur (suite)
  { type: 'act_gamemode', message0: '🎮 mode de jeu de %1 : %2', args0: [TARGET, { type: 'field_dropdown', name: 'MODE', options: [['survie', 'survival'], ['créatif', 'creative'], ['aventure', 'adventure'], ['spectateur', 'spectator']] }], ...stmt, colour: COLORS.action },
  { type: 'act_xp_levels', message0: '⭐ donner %1 niveaux d’XP à %2', args0: [num('AMOUNT', 1, -1000, 1000, 1), TARGET], ...stmt, colour: COLORS.action },
  { type: 'act_clear_inventory', message0: '🗑️ vider l’inventaire de %1', args0: [TARGET], ...stmt, colour: COLORS.action },
  // Monde (suite)
  { type: 'act_fill', message0: '🧱 remplir de %1 de x %2 y %3 z %4 à x %5 y %6 z %7', args0: [mc('BLOCK', 'block_only'), num('X1', -1, -32, 32, 1), num('Y1', 0, -32, 32, 1), num('Z1', -1, -32, 32, 1), num('X2', 1, -32, 32, 1), num('Y2', 2, -32, 32, 1), num('Z2', 1, -32, 32, 1)], ...stmt, colour: COLORS.world, tooltip: 'Zone relative à l’événement (max 32 blocs)' },
  { type: 'act_break_block', message0: '💥 casser le bloc à x %1 y %2 z %3 en le récupérant %4', args0: [num('X', 0, -64, 64, 1), num('Y', 0, -64, 64, 1), num('Z', 0, -64, 64, 1), { type: 'field_checkbox', name: 'DROP', checked: true }], ...stmt, colour: COLORS.world },
  { type: 'act_gamerule', message0: '📜 règle du jeu %1 : %2', args0: [{ type: 'field_dropdown', name: 'RULE', options: [['garder l’inventaire', 'keepInventory'], ['cycle jour/nuit', 'doDaylightCycle'], ['cycle de la météo', 'doWeatherCycle'], ['apparition des monstres', 'doMobSpawning'], ['les monstres cassent des blocs', 'mobGriefing'], ['propagation du feu', 'doFireTick'], ['régénération naturelle', 'naturalRegeneration'], ['dégâts de chute', 'fallDamage'], ['réapparition immédiate', 'doImmediateRespawn'], ['masquer les coordonnées (F3)', 'reducedDebugInfo']] }, { type: 'field_dropdown', name: 'VALUE', options: [['activée', 'true'], ['désactivée', 'false']] }], ...stmt, colour: COLORS.world },
  { type: 'act_log', message0: '📝 noter dans le journal %1', args0: [{ type: 'field_input', name: 'TEXT', text: 'valeur = {value}' }], ...stmt, colour: '#7f8c8d', tooltip: 'Écrit dans la console du jeu (pour vérifier son programme)' },
  // Interface
  { type: 'act_open_menu', message0: '🖼️ ouvrir le menu %1', args0: [mc('MENU', 'menu')], ...stmt, colour: COLORS.ui, tooltip: 'Fonctionne depuis un clic sur un bloc / un objet' },
];

export const CONDITION_BLOCKS: any[] = [
  { type: 'cond_chance', message0: '🎲 %1 % de chance', args0: [num('PERCENT', 50, 0, 100)], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_sneaking', message0: '%1 est accroupi', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_holding', message0: '%1 tient %2', args0: [TARGET, mc('ITEM', 'item')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_on_ground', message0: '%1 est au sol', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_in_water', message0: '%1 est dans l’eau', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_is_player', message0: 'l’entité est un joueur', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_entity_is', message0: 'l’entité est %1', args0: [mc('ENTITY', 'entity')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_day', message0: '☀️ il fait jour', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_night', message0: '🌙 il fait nuit', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_on_fire', message0: '🔥 %1 est en feu', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_in_lava', message0: '🌋 %1 est dans la lave', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_touching', message0: '✋ %1 touche %2', args0: [TARGET, mc('BLOCK', 'block')], output: 'Boolean', colour: COLORS.condition, tooltip: 'Vrai si un bloc de ce type est en contact avec l’entité (feu, lave, cactus…)' },
  { type: 'cond_standing_on', message0: '👣 %1 est debout sur %2', args0: [TARGET, mc('BLOCK', 'block')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_block_near', message0: '📡 %1 à moins de %2 blocs', args0: [mc('BLOCK', 'block'), num('RADIUS', 3, 1, 8, 1)], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_has_effect', message0: '🧪 %1 a l’effet %2', args0: [TARGET, mc('EFFECT', 'effect')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_in_rain', message0: '🌧️ %1 est sous la pluie', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_biome', message0: '🌲 on est dans %1', args0: [mc('BIOME', 'biome')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_creative', message0: '🎨 le joueur est en créatif', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_has_item', message0: '🎒 %1 possède au moins %2 × %3', args0: [TARGET, num('COUNT', 1, 1, 2304, 1), mc('ITEM', 'item')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_thunder', message0: '⛈️ il y a de l’orage', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_sprinting', message0: '🏃 %1 court', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_flying', message0: '🕊️ le joueur vole', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_baby', message0: '👶 %1 est un bébé', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_sky', message0: '☁️ %1 voit le ciel', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_dimension', message0: '🌐 on est dans %1', args0: [mc('DIM', 'dimension')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_rain', message0: '🌧️ il pleut', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_powered', message0: '⚡ le bloc reçoit du courant redstone', output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_block_at', message0: '🧱 le bloc à x %1 y %2 z %3 est %4', args0: [num('X', 0, -64, 64, 1), num('Y', -1, -64, 64, 1), num('Z', 0, -64, 64, 1), mc('BLOCK', 'block')], output: 'Boolean', colour: COLORS.condition, tooltip: 'Position relative à l’événement' },
  { type: 'cond_target_is', message0: '%1 est %2', args0: [TARGET, mc('ENTITY', 'entity_any')], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_exists', message0: '%1 existe', args0: [TARGET], output: 'Boolean', colour: COLORS.condition, tooltip: 'Par exemple : y a-t-il un attaquant ?' },
  { type: 'cond_wearing', message0: '%1 a %2 sur %3', args0: [TARGET, mc('ITEM', 'item'), SLOT], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_message', message0: '💬 le message contient %1', args0: [{ type: 'field_input', name: 'TEXT', text: 'aide' }], output: 'Boolean', colour: COLORS.condition, tooltip: 'Pour l’événement « message de chat »' },
  { type: 'cond_entities_near', message0: '👀 il y a %1 à moins de %2 blocs', args0: [mc('ENTITY', 'entity_any'), num('RADIUS', 8, 1, 128, 1)], output: 'Boolean', colour: COLORS.condition },
  { type: 'cond_hostile', message0: '😈 %1 est un monstre', args0: [TARGET], output: 'Boolean', colour: COLORS.condition },
  { type: 'val_health', message0: '❤️ vie de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_y', message0: '📏 hauteur Y de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_time', message0: '🕒 heure du monde (0-24000)', output: 'Number', colour: COLORS.condition },
  { type: 'val_coord', message0: '📍 %1 de %2', args0: [{ type: 'field_dropdown', name: 'AXIS', options: [['X', 'x'], ['Y', 'y'], ['Z', 'z']] }, TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_food', message0: '🍗 faim de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_xp', message0: '✨ niveau d’XP de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_armor', message0: '🛡️ armure de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_light', message0: '💡 lumière ici (0-15)', output: 'Number', colour: COLORS.condition },
  { type: 'val_count', message0: '🎒 nombre de %1 chez %2', args0: [mc('ITEM', 'item'), TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_distance', message0: '📏 distance entre l’entité et le joueur', output: 'Number', colour: COLORS.condition },
  { type: 'val_players', message0: '👥 joueurs connectés', output: 'Number', colour: COLORS.condition },
  { type: 'val_mem', message0: '🧠 mémoire %1 de %2', args0: [{ type: 'field_input', name: 'NAME', text: 'compteur' }, SCOPE], output: 'Number', colour: COLORS.memory },
  { type: 'val_value', message0: '📊 valeur de l’événement', output: 'Number', colour: COLORS.condition, tooltip: 'Dégâts reçus, niveaux gagnés, nombre tapé après une commande, hauteur de chute…' },
  { type: 'val_max_health', message0: '💗 vie max de %1', args0: [TARGET], output: 'Number', colour: COLORS.condition },
  { type: 'val_day', message0: '📅 jour numéro', output: 'Number', colour: COLORS.condition },
  { type: 'val_entities_near', message0: '🔢 nombre de %1 à moins de %2 blocs', args0: [mc('ENTITY', 'entity_any'), num('RADIUS', 8, 1, 128, 1)], output: 'Number', colour: COLORS.condition },
  { type: 'val_random', message0: '🎲 nombre au hasard entre %1 et %2', args0: [num('MIN', 0), num('MAX', 1)], output: 'Number', colour: COLORS.condition, tooltip: 'Nombre à virgule' },
  { type: 'card_param', message0: '📥 paramètre %1', args0: [mc('PARAM', 'param')], output: null, colour: COLORS.card },
];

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
