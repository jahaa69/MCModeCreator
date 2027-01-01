// API du mode DEVELOPER : fonctions simples disponibles dans le code d'une carte (Java aujourd'hui,
// JavaScript / Python traduits plus tard). Source unique : la classe Java ModScript est générée
// d'ici, ainsi que l'autocomplétion, les info-bulles et la documentation de l'éditeur.

export type DevType = 'void' | 'double' | 'int' | 'boolean' | 'String' | 'Entity' | 'Player' | 'BlockPos' | 'Runnable' | 'List<Entity>' | 'List<Player>';
export interface DevParam { name: string; type: DevType; /** Menu Minecraft proposé dans les guillemets */ mc?: 'item' | 'block' | 'entity' | 'effect' | 'particle' | 'sound' | 'variable' }
export interface DevFunction {
  name: string;
  params: DevParam[];
  returns: DevType;
  group: string;
  doc: string;
  example: string;
  /** Corps Java (dans ModScript, où `ctx` est le contexte de l'événement) */
  java: string;
}

const P = (name: string, type: DevType, mc?: DevParam['mc']): DevParam => ({ name, type, ...(mc ? { mc } : {}) });
const e = P('who', 'Entity');

export const DEV_FUNCTIONS: DevFunction[] = [
  // ---- Chat et écran
  { name: 'sendMessage', group: '💬 Chat et écran', params: [e, P('text', 'String')], returns: 'void', doc: 'Envoie un message dans le chat à un joueur. {player}, {value}… sont remplacés.', example: 'sendMessage(player, "Bravo !");', java: 'ModActions.message(ctx, who, text);' },
  { name: 'broadcast', group: '💬 Chat et écran', params: [P('text', 'String')], returns: 'void', doc: 'Envoie un message à tous les joueurs.', example: 'broadcast("Le boss est vaincu !");', java: 'ModActions.broadcast(ctx, text);' },
  { name: 'showTitle', group: '💬 Chat et écran', params: [e, P('text', 'String')], returns: 'void', doc: 'Affiche un grand titre au milieu de l’écran d’un joueur.', example: 'showTitle(player, "Niveau 2");', java: 'ModActions.title(ctx, who, "title", text);' },
  { name: 'log', group: '💬 Chat et écran', params: [P('text', 'String')], returns: 'void', doc: 'Écrit dans la console du jeu (pour déboguer).', example: 'log("points = " + points);', java: 'ModActions.log(ctx, text);' },
  // ---- Entités
  { name: 'heal', group: '❤️ Entités', params: [e, P('amount', 'double')], returns: 'void', doc: 'Soigne une entité (2 points = 1 cœur).', example: 'heal(entity, 4);', java: 'ModActions.heal(ctx, who, (float) amount);' },
  { name: 'damage', group: '❤️ Entités', params: [e, P('amount', 'double')], returns: 'void', doc: 'Inflige des dégâts à une entité.', example: 'damage(target, 6);', java: 'ModActions.damage(ctx, who, (float) amount);' },
  { name: 'setHealth', group: '❤️ Entités', params: [e, P('value', 'double')], returns: 'void', doc: 'Change la vie d’une entité.', example: 'setHealth(entity, 20);', java: 'ModActions.setHealth(ctx, who, (float) value);' },
  { name: 'health', group: '❤️ Entités', params: [e], returns: 'double', doc: 'La vie actuelle d’une entité.', example: 'if (health(player) < 6) heal(player, 4);', java: 'return ModActions.health(who);' },
  { name: 'maxHealth', group: '❤️ Entités', params: [e], returns: 'double', doc: 'La vie maximale d’une entité.', example: 'double missing = maxHealth(entity) - health(entity);', java: 'return ModActions.maxHealth(who);' },
  { name: 'addEffect', group: '❤️ Entités', params: [e, P('effect', 'String', 'effect'), P('seconds', 'int'), P('level', 'int')], returns: 'void', doc: 'Donne un effet de potion (niveau 1 = normal).', example: 'addEffect(player, "minecraft:speed", 10, 2);', java: 'ModActions.effect(ctx, who, effect, seconds, Math.max(0, level - 1));' },
  { name: 'hasEffect', group: '❤️ Entités', params: [e, P('effect', 'String', 'effect')], returns: 'boolean', doc: 'Vrai si l’entité a cet effet.', example: 'if (hasEffect(player, "minecraft:poison")) heal(player, 2);', java: 'return ModActions.hasEffect(who, effect);' },
  { name: 'setOnFire', group: '❤️ Entités', params: [e, P('seconds', 'int')], returns: 'void', doc: 'Met le feu à une entité.', example: 'setOnFire(target, 5);', java: 'ModActions.ignite(ctx, who, seconds);' },
  { name: 'kill', group: '❤️ Entités', params: [e], returns: 'void', doc: 'Tue une entité.', example: 'kill(target);', java: 'ModActions.command(ctx, who, "kill @s");' },
  { name: 'exists', group: '❤️ Entités', params: [e], returns: 'boolean', doc: 'Vrai si l’entité existe (ex. target peut être vide).', example: 'if (exists(target)) damage(target, 2);', java: 'return who != null && !who.isRemoved();' },
  { name: 'isPlayer', group: '❤️ Entités', params: [e], returns: 'boolean', doc: 'Vrai si l’entité est un joueur.', example: 'if (isPlayer(target)) sendMessage(target, "Aïe");', java: 'return who instanceof net.minecraft.world.entity.player.Player;' },
  { name: 'isType', group: '❤️ Entités', params: [e, P('type', 'String', 'entity')], returns: 'boolean', doc: 'Vrai si l’entité est de ce type (ou de ce tag avec #).', example: 'if (isType(target, "minecraft:zombie")) damage(target, 10);', java: 'return ModActions.isEntity(who, type);' },
  { name: 'nameOf', group: '❤️ Entités', params: [e], returns: 'String', doc: 'Le nom d’une entité ou d’un joueur.', example: 'broadcast(nameOf(player) + " a gagné !");', java: 'return ModVars.nameOf(who);' },
  { name: 'rename', group: '❤️ Entités', params: [e, P('name', 'String')], returns: 'void', doc: 'Donne un nom affiché au-dessus d’une entité.', example: 'rename(entity, "Chef");', java: 'ModActions.name(ctx, who, name);' },
  { name: 'glow', group: '❤️ Entités', params: [e, P('on', 'boolean')], returns: 'void', doc: 'Fait briller (contour) une entité.', example: 'glow(target, true);', java: 'ModActions.glow(ctx, who, on);' },
  { name: 'isSneaking', group: '❤️ Entités', params: [e], returns: 'boolean', doc: 'Vrai si l’entité est accroupie.', example: 'if (isSneaking(player)) launch(player, 1.5);', java: 'return ModActions.isSneaking(who);' },
  { name: 'nearest', group: '❤️ Entités', params: [P('type', 'String', 'entity'), P('radius', 'int')], returns: 'Entity', doc: 'L’entité la plus proche d’un type (de votre mod ou du jeu), ou rien si aucune.', example: 'Entity boss = nearest("minecraft:zombie", 20);', java: 'return ModActions.nearest(ctx, type, radius);' },
  { name: 'attack', group: '❤️ Entités', params: [e, P('target', 'Entity')], returns: 'void', doc: 'Une créature attaque une cible (ex. l’entité la plus proche d’un type).', example: 'attack(entity, nearest("minecraft:zombie", 20));', java: 'ModActions.setTarget(ctx, who, target);' },
  { name: 'entitiesNear', group: '❤️ Entités', params: [P('type', 'String', 'entity'), P('radius', 'int')], returns: 'List<Entity>', doc: 'Les entités d’un type autour (« * » = toutes).', example: 'for (Entity e : entitiesNear("minecraft:zombie", 8)) damage(e, 4);', java: 'return ModActions.entitiesNear(ctx, type, radius);' },
  { name: 'allPlayers', group: '❤️ Entités', params: [], returns: 'List<Player>', doc: 'Tous les joueurs connectés.', example: 'for (Player p : allPlayers()) heal(p, 20);', java: 'return ModActions.allPlayers(ctx);' },
  // ---- Mouvement
  { name: 'teleport', group: '🚀 Mouvement', params: [e, P('x', 'double'), P('y', 'double'), P('z', 'double')], returns: 'void', doc: 'Téléporte à des coordonnées exactes.', example: 'teleport(player, 0, 100, 0);', java: 'ModActions.command(ctx, who, "tp @s " + ModActions.fmt(x) + " " + ModActions.fmt(y) + " " + ModActions.fmt(z));' },
  { name: 'teleportTo', group: '🚀 Mouvement', params: [e, P('to', 'Entity')], returns: 'void', doc: 'Téléporte une entité sur une autre.', example: 'teleportTo(target, player);', java: 'ModActions.teleportTo(ctx, who, to);' },
  { name: 'push', group: '🚀 Mouvement', params: [e, P('x', 'double'), P('y', 'double'), P('z', 'double')], returns: 'void', doc: 'Pousse une entité (vitesse ajoutée).', example: 'push(target, 0, 1.2, 0);', java: 'ModActions.push(ctx, who, x, y, z);' },
  { name: 'launch', group: '🚀 Mouvement', params: [e, P('power', 'double')], returns: 'void', doc: 'Propulse une entité vers là où elle regarde.', example: 'launch(player, 2);', java: 'ModActions.launch(ctx, who, power);' },
  { name: 'x', group: '🚀 Mouvement', params: [e], returns: 'double', doc: 'Coordonnée X d’une entité.', example: 'double px = x(player);', java: 'return who == null ? 0 : who.getX();' },
  { name: 'y', group: '🚀 Mouvement', params: [e], returns: 'double', doc: 'Coordonnée Y (hauteur) d’une entité.', example: 'if (y(player) > 200) sendMessage(player, "Vertige !");', java: 'return who == null ? 0 : who.getY();' },
  { name: 'z', group: '🚀 Mouvement', params: [e], returns: 'double', doc: 'Coordonnée Z d’une entité.', example: 'double pz = z(player);', java: 'return who == null ? 0 : who.getZ();' },
  // ---- Objets
  { name: 'give', group: '🎒 Objets', params: [e, P('item', 'String', 'item'), P('count', 'int')], returns: 'void', doc: 'Donne des objets à un joueur.', example: 'give(player, "minecraft:diamond", 3);', java: 'ModActions.give(ctx, who, item, count);' },
  { name: 'isHolding', group: '🎒 Objets', params: [e, P('item', 'String', 'item')], returns: 'boolean', doc: 'Vrai si l’entité tient cet objet en main.', example: 'if (isHolding(player, "minecraft:stick")) launch(player, 1);', java: 'return ModActions.isHolding(who, item);' },
  { name: 'countItem', group: '🎒 Objets', params: [e, P('item', 'String', 'item')], returns: 'int', doc: 'Nombre de cet objet dans l’inventaire.', example: 'int pains = countItem(player, "minecraft:bread");', java: 'return ModActions.countItem(who, item);' },
  { name: 'dropItem', group: '🎒 Objets', params: [e, P('item', 'String', 'item'), P('count', 'int')], returns: 'void', doc: 'Fait tomber des objets au sol près d’une entité.', example: 'dropItem(target, "minecraft:emerald", 1);', java: 'ModActions.dropItem(ctx, who, item, count);' },
  // ---- Monde
  { name: 'setBlock', group: '🌍 Monde', params: [P('block', 'String', 'block'), P('dx', 'int'), P('dy', 'int'), P('dz', 'int')], returns: 'void', doc: 'Pose un bloc à une position relative à l’événement.', example: 'setBlock("minecraft:gold_block", 0, -1, 0);', java: 'ModActions.setBlock(ctx, block, dx, dy, dz);' },
  { name: 'breakBlock', group: '🌍 Monde', params: [P('dx', 'int'), P('dy', 'int'), P('dz', 'int'), P('drop', 'boolean')], returns: 'void', doc: 'Casse un bloc (relatif), avec ou sans objet lâché.', example: 'breakBlock(0, -1, 0, true);', java: 'ModActions.breakBlock(ctx, dx, dy, dz, drop);' },
  { name: 'summon', group: '🌍 Monde', params: [P('type', 'String', 'entity'), P('count', 'int')], returns: 'List<Entity>', doc: 'Fait apparaître des entités à la position de l’événement.', example: 'summon("minecraft:wolf", 2);', java: 'return ModActions.summon(ctx, type, count, 0, 1, 0);' },
  { name: 'explode', group: '🌍 Monde', params: [P('power', 'double'), P('fire', 'boolean')], returns: 'void', doc: 'Crée une explosion (TNT = 4).', example: 'explode(2, false);', java: 'ModActions.explode(ctx, (float) power, fire);' },
  { name: 'lightning', group: '🌍 Monde', params: [e], returns: 'void', doc: 'Fait tomber la foudre sur une entité.', example: 'lightning(target);', java: 'ModActions.command(ctx, who, "summon minecraft:lightning_bolt ~ ~ ~");' },
  { name: 'playSound', group: '🌍 Monde', params: [P('sound', 'String', 'sound')], returns: 'void', doc: 'Joue un son à la position de l’événement.', example: 'playSound("minecraft:entity.player.levelup");', java: 'ModActions.command(ctx, null, "playsound " + sound + " master @a ~ ~ ~ 1 1");' },
  { name: 'particles', group: '🌍 Monde', params: [e, P('particle', 'String', 'particle')], returns: 'void', doc: 'Fait des particules autour d’une entité.', example: 'particles(player, "minecraft:heart");', java: 'ModActions.command(ctx, who, "particle " + particle + " ~ ~1 ~ 0.5 0.5 0.5 0.05 30");' },
  { name: 'command', group: '🌍 Monde', params: [P('cmd', 'String')], returns: 'void', doc: 'Lance une commande Minecraft (sans « / »).', example: 'command("time set day");', java: 'ModActions.command(ctx, null, cmd);' },
  { name: 'commandAs', group: '🌍 Monde', params: [e, P('cmd', 'String')], returns: 'void', doc: 'Lance une commande en tant qu’une entité (@s = elle).', example: 'commandAs(player, "effect give @s minecraft:glowing 5");', java: 'ModActions.command(ctx, who, cmd);' },
  // ---- Hasard et temps
  { name: 'random', group: '🎲 Hasard et temps', params: [P('min', 'int'), P('max', 'int')], returns: 'int', doc: 'Nombre entier au hasard entre min et max (inclus).', example: 'int de = random(1, 6);', java: 'return ModActions.randInt(min, max);' },
  { name: 'chance', group: '🎲 Hasard et temps', params: [P('percent', 'double')], returns: 'boolean', doc: 'Vrai avec cette probabilité (en %).', example: 'if (chance(25)) give(player, "minecraft:diamond", 1);', java: 'return ModActions.chance(percent);' },
  { name: 'later', group: '🎲 Hasard et temps', params: [P('ticks', 'int'), P('action', 'Runnable')], returns: 'void', doc: 'Fait quelque chose plus tard (20 ticks = 1 seconde).', example: 'later(40, () -> broadcast("2 secondes plus tard"));', java: 'ModActions.later(ctx, ticks, action);' },
  // ---- Variables
  { name: 'getNumber', group: '📦 Variables', params: [P('variable', 'String', 'variable')], returns: 'double', doc: 'Lit une variable « nombre » du gestionnaire de variables (par son nom).', example: 'double s = getNumber("score");', java: 'return ModVars.num(varGet(variable, null), varInitNum(variable));' },
  { name: 'setNumber', group: '📦 Variables', params: [P('variable', 'String', 'variable'), P('value', 'double')], returns: 'void', doc: 'Change une variable « nombre ».', example: 'setNumber("score", getNumber("score") + 1);', java: 'varSet(variable, null, value);' },
  { name: 'getText', group: '📦 Variables', params: [P('variable', 'String', 'variable')], returns: 'String', doc: 'Lit une variable « texte ».', example: 'String equipe = getText("équipe");', java: 'return ModVars.text(varGet(variable, null), varInitText(variable));' },
  { name: 'setText', group: '📦 Variables', params: [P('variable', 'String', 'variable'), P('value', 'String')], returns: 'void', doc: 'Change une variable « texte ».', example: 'setText("équipe", "rouge");', java: 'varSet(variable, null, value);' },
  { name: 'getFlag', group: '📦 Variables', params: [P('variable', 'String', 'variable')], returns: 'boolean', doc: 'Lit une variable « oui / non ».', example: 'if (!getFlag("cadeau reçu")) give(player, "minecraft:cake", 1);', java: 'return ModVars.bool(varGet(variable, null), varInitFlag(variable));' },
  { name: 'setFlag', group: '📦 Variables', params: [P('variable', 'String', 'variable'), P('value', 'boolean')], returns: 'void', doc: 'Change une variable « oui / non ».', example: 'setFlag("cadeau reçu", true);', java: 'varSet(variable, null, value);' },
  { name: 'getNumberOf', group: '📦 Variables', params: [P('variable', 'String', 'variable'), P('owner', 'Entity')], returns: 'double', doc: 'Lit une variable « nombre » d’un joueur / d’une entité précise.', example: 'double s = getNumberOf("score", target);', java: 'return ModVars.num(varGet(variable, owner), varInitNum(variable));' },
  { name: 'setNumberOf', group: '📦 Variables', params: [P('variable', 'String', 'variable'), P('owner', 'Entity'), P('value', 'double')], returns: 'void', doc: 'Change une variable « nombre » d’un joueur / d’une entité précise.', example: 'setNumberOf("score", target, 0);', java: 'varSet(variable, owner, value);' },
];

/** Variables toujours disponibles dans le code (mêmes noms que dans le dictionnaire) */
export const DEV_VARIABLES: { name: string; type: string; doc: string; java: string }[] = [
  { name: 'entity', type: 'Entity', doc: 'L’entité concernée par l’événement (la créature, la victime…).', java: 'ctx.entity' },
  { name: 'player', type: 'Player', doc: 'Le joueur lié à l’événement (peut être vide : testez exists(player)).', java: 'ctx.player' },
  { name: 'target', type: 'Entity', doc: 'L’autre entité : cible ou attaquant (peut être vide).', java: 'ctx.target' },
  { name: 'world', type: 'Level', doc: 'Le monde (Level de Minecraft).', java: 'ctx.level' },
  { name: 'position', type: 'BlockPos', doc: 'La position de l’événement.', java: 'ctx.pos' },
  { name: 'eventValue', type: 'double', doc: 'La valeur de l’événement (dégâts, niveaux…).', java: 'ctx.value' },
  { name: 'message', type: 'String', doc: 'Le texte de l’événement (message de chat…).', java: 'ctx.text' },
];

/** Signature lisible : heal(Entity who, double amount) → void */
export const devSignature = (f: DevFunction) => `${f.name}(${f.params.map((p) => `${p.type} ${p.name}`).join(', ')})${f.returns === 'void' ? '' : ' → ' + f.returns}`;

/** Mots Java autorisés sans avertissement (appels de méthodes courantes) */
export const JAVA_KNOWN_CALLS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'super', 'this', 'synchronized',
  'Math', 'String', 'valueOf', 'format', 'equals', 'equalsIgnoreCase', 'contains', 'startsWith', 'endsWith', 'length', 'size', 'get', 'add', 'isEmpty',
  'abs', 'max', 'min', 'round', 'floor', 'ceil', 'sqrt', 'pow', 'toUpperCase', 'toLowerCase', 'trim', 'substring', 'replace', 'split', 'println',
]);
