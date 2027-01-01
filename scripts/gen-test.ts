// Génère un mod de test complet (tous les préréglages) puis l'écrit via le même code que l'app.
// Usage : npx tsx scripts/gen-test.ts <loader> <mc> <loaderVersion> <outDir>
import { writeFileSync, mkdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { BUILTIN_PRESETS } from '../src/lib/presets';
import { generateProject, toRegistryName } from '../src/generator';
import type { ModProject } from '../src/types';
import { ACTIONS, CONDITIONS } from '../src/catalog';
import { blocksToCode } from '../src/lib/codeblocks/convert';
import { NOT_IN_CODE } from '../src/lib/codeblocks/mapping';
import { setCardContext, setModId, setVariables } from '../src/generator/script';
import { sampleBlock } from './codeblocks-samples';

const [loader = 'neoforge', mc = '1.21.1', lv = '21.1.268', out = 'test-out'] = process.argv.slice(2);
const seen = new Set<string>();
const project: ModProject = {
  id: 'test', name: 'Mod de Test', modId: 'testmod', description: 'Test automatique', author: 'tests', license: 'MIT',
  version: '1.0.0', mcVersion: mc, loader: loader as any, loaderVersion: lv, packageName: 'com.tests.testmod',
  changelog: [], createdAt: Date.now(), updatedAt: Date.now(),
  elements: BUILTIN_PRESETS.map((p, i) => {
    let reg = toRegistryName(p.name);
    while (seen.has(reg)) reg += '_b';
    seen.add(reg);
    return { id: 'e' + i, registryName: reg, ...p.element, workspace: p.element.workspace } as any;
  }),
};
// Ajoute un menu ouvert depuis un bloc pour tester act_open_menu
project.elements[0].workspace = { blocks: { languageVersion: 0, blocks: [{ type: 'ev_block_use', fields: {}, inputs: { DO: { block: { type: 'act_open_menu', fields: { MENU: 'panneau_de_controle' } } } } }] } };

// Fonctionnalité qui utilise les cartes personnalisées (exemple : feu/lave → régénération)
project.elements.push({
  id: 'cards-usage', type: 'script', name: 'Régénération dans le feu', registryName: 'regen_feu', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [{
    type: 'ev_player_tick', fields: { EVERY: 20 },
    inputs: { DO: { block: {
      type: 'controls_if',
      inputs: {
        IF0: { block: { type: 'logic_operation', fields: { OP: 'AND' }, inputs: {
          A: { block: { type: 'card_call_touche_le_feu_ou_la_lave' } },
          B: { block: { type: 'card_call_recharge_prete', inputs: { P_secondes: { block: { type: 'math_number', fields: { NUM: 3 } } } } } },
        } } },
        DO0: { block: { type: 'act_effect', fields: { EFFECT: 'minecraft:regeneration', LEVEL: 2, SECONDS: 4, TARGET: 'player' },
          next: { block: { type: 'card_call_soin_magique', inputs: { P_points: { block: { type: 'math_number', fields: { NUM: 2 } } } },
            next: { block: { type: 'act_effect_shape', fields: { SHAPE: 'spiral', PARTICLE: 'minecraft:heart', TARGET: 'player', RADIUS: 1 } } } } } } },
      },
    } } },
  }] } },
} as any);

// Tags, recette qui fabrique une machine du mod, butin sur créature et bloc
const byName = (n: string) => project.elements.find((e) => e.name === n)!;
byName('Gemme').tags = ['c:gems', 'testmod:magique'];
byName('Pierre décorative').tags = ['minecraft:mineable/pickaxe', 'testmod:magique'];
byName('Animal passif').data.lootTable = 'butin_de_monstre';
// interface personnalisée : fond, texte, rectangle, emplacements déplacés
byName('Four magique').data.layout = { slots: { in0: [30, 20], out: [130, 40] }, arrow: [70, 38], flame: [31, 40], title: [60, 5], labels: [{ id: 'l', text: 'Chaleur', x: 8, y: 60, color: '#aa0000' }], rects: [{ id: 'r', x: 120, y: 30, w: 36, h: 36, color: '#553311' }], background: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVR4nGOQk5P7jw/vs7mDFzOMGjAsDCCkgJAFowYMCwMA+iMXH38DUtUAAAAASUVORK5CYII=' };
Object.assign(byName('Bloc piégé').data, { drops: 'loot', lootTable: 'reserves_de_mineur' });
project.elements.push({
  id: 'r-four', type: 'recipe', name: 'Fabriquer le four magique', registryName: 'four_magique_craft',
  data: { kind: 'shaped', grid: ['testmod:gemme', 'testmod:gemme', 'testmod:gemme', '#testmod:magique', 'minecraft:furnace', '#testmod:magique', 'testmod:gemme', 'testmod:gemme', 'testmod:gemme'], ingredients: [], input: '', result: 'testmod:four_magique', count: 1, xp: 0, seconds: 0 },
} as any);
const B = (type: string, fields: any = {}, inputs?: any) => ({ type, fields, ...(inputs ? { inputs } : {}) });
const seq = (...list: any[]) => { for (let i = 0; i < list.length - 1; i++) list[i].next = { block: list[i + 1] }; return list[0]; };
const v = (block: any) => ({ block });
const sum = (...vals: any[]): any => vals.length === 1 ? vals[0] : B('math_arithmetic', { OP: 'ADD' }, { A: v(vals[0]), B: v(sum(...vals.slice(1))) });
const or = (x: any, y: any) => B('logic_operation', { OP: 'OR' }, { A: v(x), B: v(y) });
const and = (x: any, y: any) => B('logic_operation', { OP: 'AND' }, { A: v(x), B: v(y) });
const ifThen = (cond: any, ...body: any[]) => B('controls_if', {}, { IF0: v(cond), DO0: v(seq(...body)) });
project.elements.push({
  id: 'all-new', type: 'script', name: 'Tous les nouveaux blocs', registryName: 'tous_nouveaux', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [B('ev_player_join', {}, { DO: v(seq(
    B('act_title', { TEXT: 'Bienvenue', MODE: 'title', TARGET: 'player' }),
    B('ctl_wait', { TICKS: 40 }, { DO: v(seq(
      B('act_loot_give', { LOOT: '$MOD:chests/tresor_de_pirate', TARGET: 'player' }),
      B('act_title', { TEXT: 'Cadeau !', MODE: 'actionbar', TARGET: 'player' }),
    )) }),
    ifThen(and(B('cond_has_item', { TARGET: 'player', COUNT: 2, ITEM: '#minecraft:logs' }), B('logic_compare', { OP: 'GT' }, { A: v(B('val_count', { ITEM: 'minecraft:bread', TARGET: 'player' })), B: v(B('val_light')) })),
      B('act_take_item', { COUNT: 1, ITEM: '#minecraft:logs', TARGET: 'player' }),
      B('act_drop_item', { COUNT: 2, ITEM: 'minecraft:apple', TARGET: 'player' }),
      B('act_feed', { TARGET: 'player', AMOUNT: 4 }),
      B('act_place_structure', { STRUCT: 'testmod:puits' }),
      B('act_loot_drop', { LOOT: 'testmod:chests/reserves_de_mineur' }),
      B('act_clear_effects', { TARGET: 'player' }),
      B('act_spawnpoint', { TARGET: 'player' })),
    ifThen(or(B('cond_baby', { TARGET: 'entity' }), or(B('cond_baby', { TARGET: 'player' }), B('cond_dimension', { DIM: 'minecraft:the_nether' }))), B('act_kill', { TARGET: 'entity' })),
    ifThen(and(B('cond_thunder'), and(B('cond_sky', { TARGET: 'player' }), B('cond_sprinting', { TARGET: 'player' }))),
      B('act_mem_set', { NAME: 'x', SCOPE: 'world' }, { VALUE: v(sum(B('val_coord', { AXIS: 'x', TARGET: 'player' }), B('val_food', { TARGET: 'player' }), B('val_xp', { TARGET: 'player' }), B('val_armor', { TARGET: 'player' }), B('val_distance'), B('val_players'))) })),
    ifThen(B('cond_flying'), B('act_effect', { EFFECT: 'minecraft:slow_falling', LEVEL: 1, SECONDS: 5, TARGET: 'player' })),
  )) })] } },
} as any);

// ---- Nouveaux blocs de comportement : tous les événements globaux, boucles, variables, annulation…
const hatWith = (type: string, fields: any, ...body: any[]) => B(type, fields, { DO: v(seq(...body)) });
const everyAction = () => seq(
  B('act_equip', { TARGET: 'entity', ITEM: 'minecraft:diamond_sword', SLOT: 'mainhand' }),
  B('act_enchant', { TARGET: 'player', ENCH: 'minecraft:sharpness', LEVEL: 2 }),
  B('act_name', { TARGET: 'target', TEXT: 'Chef {player} {value} {points}' }),
  B('act_ride', { A: 'player', B: 'entity' }),
  B('act_dismount', { TARGET: 'player' }),
  B('act_set_health', { TARGET: 'entity' }, { VALUE: v(B('val_max_health', { TARGET: 'entity' })) }),
  B('act_attribute', { ATTR: 'max_health', TARGET: 'player' }, { VALUE: v(B('math_number', { NUM: 30 })) }),
  B('act_set_target', { TARGET: 'player' }),
  B('act_tp_to', { A: 'entity', B: 'player' }),
  B('act_tp_abs', { TARGET: 'player' }, { X: v(B('math_number', { NUM: 0 })), Y: v(B('math_round', { OP: 'ROUND' }, { NUM: v(B('val_random', { MIN: 60, MAX: 90 })) })), Z: v(B('math_modulo', {}, { DIVIDEND: v(B('val_day')), DIVISOR: v(B('math_number', { NUM: 7 })) })) }),
  B('act_lightning', { TARGET: 'target' }),
  B('act_gamemode', { TARGET: 'player', MODE: 'creative' }),
  B('act_xp_levels', { AMOUNT: 3, TARGET: 'player' }),
  B('act_clear_inventory', { TARGET: 'target' }),
  B('act_fill', { BLOCK: 'minecraft:glass', X1: -1, Y1: 0, Z1: -1, X2: 1, Y2: 2, Z2: 1 }),
  B('act_break_block', { X: 0, Y: -1, Z: 0, DROP: true }),
  B('act_gamerule', { RULE: 'keepInventory', VALUE: 'true' }),
  B('act_summon_count', { COUNT: 2, ENTITY: 'minecraft:zombie', X: 1, Y: 0, Z: 1 }),
  B('act_sound', { SOUND: 'minecraft:entity.player.levelup', VOLUME: 0.5, PITCH: 1.5 }),
  B('act_log', { TEXT: 'valeur = {value} texte = {text}' }),
  B('variables_set', { VAR: { id: 'v1' } }, { VALUE: v(B('math_single', { OP: 'ABS' }, { NUM: v(B('val_value')) })) }),
  B('math_change', { VAR: { id: 'v1' } }, { DELTA: v(B('math_number', { NUM: 2 })) }),
  ifThen(and(B('cond_powered'), or(B('cond_block_at', { X: 0, Y: -1, Z: 0, BLOCK: '#minecraft:logs' }), B('cond_target_is', { TARGET: 'target', ENTITY: '#minecraft:undead' }))), B('act_cancel')),
  ifThen(and(B('cond_exists', { TARGET: 'target' }), and(B('cond_hostile', { TARGET: 'target' }), B('cond_wearing', { TARGET: 'player', ITEM: 'minecraft:diamond_helmet', SLOT: 'head' }))), B('ctl_stop')),
  ifThen(or(B('cond_message', { TEXT: 'aide' }), B('cond_entities_near', { ENTITY: 'minecraft:cow', RADIUS: 10 })),
    B('act_message', { TEXT: '{points} vaches : {value}', TARGET: 'player' })),
  B('ctl_for_players', {}, { DO: v(seq(
    B('act_message', { TEXT: 'Salut {player}', TARGET: 'player' }),
    B('ctl_for_entities', { ENTITY: '*', RADIUS: 6 }, { DO: v(seq(B('act_glow', { TARGET: 'entity', ON: 'on' }), B('ctl_wait', { TICKS: 20 }, { DO: v(seq(B('act_glow', { TARGET: 'entity', ON: 'off' }), B('ctl_stop'))) }))) }),
  )) }),
  B('ctl_repeat_while', {}, { COND: v(B('logic_compare', { OP: 'LT' }, { A: v(B('variables_get', { VAR: { id: 'v1' } })), B: v(B('val_entities_near', { ENTITY: '#minecraft:skeletons', RADIUS: 16 })) })), DO: v(B('math_change', { VAR: { id: 'v1' } }, { DELTA: v(B('math_constrain', {}, { VALUE: v(B('math_number', { NUM: 5 })), LOW: v(B('math_number', { NUM: 1 })), HIGH: v(B('math_number', { NUM: 3 })) })) })) }),
);
const GLOBAL_EVENTS: [string, any][] = [
  ['ev_player_join', {}], ['ev_player_respawn', {}], ['ev_player_dimension', {}], ['ev_player_tick', { EVERY: 40 }], ['ev_server_tick', { EVERY: 100 }],
  ['ev_command', { NAME: 'bonus' }], ['ev_command', { NAME: 'soin-total' }], ['ev_chat', { TEXT: 'bonjour' }], ['ev_chat', { TEXT: '' }],
  ['ev_block_broken', { BLOCK: '#minecraft:logs' }], ['ev_block_placed', { BLOCK: 'minecraft:tnt' }], ['ev_player_use_block', { BLOCK: '*' }],
  ['ev_player_use_item', { ITEM: 'minecraft:stick' }], ['ev_player_eat', { ITEM: '*' }], ['ev_item_crafted_any', { ITEM: '#minecraft:planks' }],
  ['ev_player_attack', { ENTITY: 'minecraft:cow' }], ['ev_player_interact', { ENTITY: '*' }], ['ev_entity_hurt', { ENTITY: 'minecraft:player' }],
  ['ev_entity_death', { ENTITY: '#minecraft:undead' }], ['ev_entity_spawn', { ENTITY: 'minecraft:zombie' }], ['ev_player_levelup', {}], ['ev_player_jump', {}],
];
project.elements.push({
  id: 'all-events', type: 'script', name: 'Tous les événements', registryName: 'tous_evenements', data: { description: '' },
  workspace: { variables: [{ id: 'v1', name: 'points' }], blocks: { languageVersion: 0, blocks: GLOBAL_EVENTS.map(([t, f]) => hatWith(t, f, everyAction())) } },
} as any);
// Créature : équipement, compagnons, événements d'apparition / attaque
const mobEl = byName('Animal passif');
Object.assign(mobEl.data, {
  baseModel: 'humanoid',
  equipment: [
    { id: 'q1', slot: 'mainhand', item: 'minecraft:diamond_sword', chance: 20, dropChance: 5 },
    { id: 'q2', slot: 'mainhand', item: 'minecraft:iron_axe', chance: 60, dropChance: 8.5 },
    { id: 'q3', slot: 'head', item: 'minecraft:carved_pumpkin', chance: 100, dropChance: 0 },
  ],
  companions: [
    { id: 'c1', entity: 'minecraft:wolf', min: 1, max: 3, chance: 50, mode: 'near' },
    { id: 'c2', entity: 'minecraft:chicken', min: 1, max: 1, chance: 30, mode: 'mount' },
    { id: 'c3', entity: 'testmod:' + mobEl.registryName, min: 1, max: 1, chance: 10, mode: 'rider' },
  ],
});
mobEl.workspace = { variables: [{ id: 'v1', name: 'points' }], blocks: { languageVersion: 0, blocks: ['ev_mob_spawn', 'ev_mob_attack', 'ev_mob_hurt', 'ev_mob_interact'].map((t) => hatWith(t, {}, everyAction())) } };
// Objet : nouveaux événements
const itemEl = byName('Gemme');
itemEl.workspace = { variables: [{ id: 'v1', name: 'points' }], blocks: { languageVersion: 0, blocks: [
  ...['ev_item_use_on', 'ev_item_mine', 'ev_item_crafted', 'ev_item_hit'].map((t) => hatWith(t, {}, everyAction())),
  hatWith('ev_item_held', { EVERY: 20 }, everyAction()), hatWith('ev_item_inventory', { EVERY: 100 }, everyAction()),
] } };
// Bloc : nouveaux événements (+ physique de chute)
const blockEl = byName('Pierre décorative');
blockEl.workspace = { variables: [{ id: 'v1', name: 'points' }], blocks: { languageVersion: 0, blocks: ['ev_block_attack', 'ev_block_fall_on', 'ev_block_inside', 'ev_block_projectile', 'ev_block_neighbor', 'ev_block_use'].map((t) => hatWith(t, {}, everyAction())) } };
const trampo = project.elements.find((e) => e.type === 'block' && e.data.bounce > 0);
if (trampo) trampo.workspace = { blocks: { languageVersion: 0, blocks: [hatWith('ev_block_fall_on', {}, B('act_message', { TEXT: 'chute de {value}', TARGET: 'player' }))] } };

// ---- Session 3 : nouveaux types de cartes et de paramètres
const M = (name: string) => 'mcmparam:p_' + name;
const card = (id: string, name: string, data: any, ...body: any[]) => project.elements.push({
  id, type: 'card', name, registryName: toRegistryName(name),
  data: { color: '#ff6f91', description: '', params: [], ...data, label: name.toLowerCase() },
  workspace: { blocks: { languageVersion: 0, blocks: [B('card_def', {}, body.length ? { DO: v(seq(...body)) } : undefined)] } },
} as any);
card('c-text', 'Titre du joueur', { kind: 'text' }, B('card_return', {}, { VALUE: v(B('text', { TEXT: '👑 Champion' })) }));
card('c-event', 'Boss vaincu', { kind: 'event', params: [{ name: 'points', type: 'number' }, { name: 'héros', type: 'who' }, { name: 'nom', type: 'text' }, { name: 'lieu', type: 'position' }] },
  B('act_message', { TEXT: '{nom} gagne {points} points ({héros}) à {lieu} — {titre du joueur} {player}', TARGET: 'player' }));
card('c-choice', 'Récompense selon difficulté', { kind: 'action', params: [{ name: 'difficulte', type: 'choice', options: ['facile', 'difficile'] }, { name: 'objet', type: 'item' }, { name: 'bloc', type: 'block' }, { name: 'ok', type: 'boolean' }] },
  ifThen(and(B('card_param_is', { PARAM: 'difficulte', VALUE: 'Difficile' }), B('card_param', { PARAM: 'ok' })),
    B('act_give', { ITEM: M('objet'), COUNT: 2, TARGET: 'player' }),
    B('act_setblock', { BLOCK: M('bloc'), X: 0, Y: 2, Z: 0 }),
    B('act_fill', { BLOCK: M('bloc'), X1: 0, Y1: 3, Z1: 0, X2: 1, Y2: 3, Z2: 1 }),
    B('act_message', { TEXT: 'Difficulté {difficulte}, objet {objet}, ok = {ok}', TARGET: 'player' })),
  ifThen(B('card_param_is', { PARAM: 'objet', VALUE: 'diamond' }), B('act_take_item', { ITEM: M('objet'), COUNT: 1, TARGET: 'player' })));
card('c-timer', 'Poison lent', { kind: 'timer', interval: 2, repeat: 5, params: [{ name: 'effet', type: 'effect' }, { name: 'bestiole', type: 'entity' }, { name: 'cible', type: 'who' }] },
  B('card_as', { PARAM: 'cible' }, { DO: v(seq(
    B('act_effect', { EFFECT: M('effet'), LEVEL: 1, SECONDS: 3, TARGET: 'entity' }),
    B('act_damage', { TARGET: 'entity' }, { AMOUNT: v(B('math_number', { NUM: 1 })) }),
  )) }),
  B('act_summon', { ENTITY: M('bestiole') }),
  B('act_summon_count', { ENTITY: M('bestiole'), COUNT: 1, X: 0, Y: 1, Z: 0 }),
  ifThen(B('card_param_is', { PARAM: 'bestiole', VALUE: 'zombie' }), B('card_return')),
  B('card_call_boss_vaincu', { P_héros: M('cible'), P_lieu: 'entity' }, { P_points: v(B('math_number', { NUM: 3 })), P_nom: v(B('card_call_titre_du_joueur')) }),
  B('ctl_wait', { TICKS: 10 }, { DO: v(B('card_return')) }));
card('c-empty-timer', 'Minuterie vide', { kind: 'timer', interval: 0.05, repeat: 0 });
project.elements.push({
  id: 'cards-v2', type: 'script', name: 'Cartes avancées', registryName: 'cartes_avancees', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [
    B('ev_player_join', {}, { DO: v(seq(
      B('card_call_boss_vaincu', { P_héros: 'player', P_lieu: 'here' }, { P_points: v(B('math_number', { NUM: 10 })), P_nom: v(B('text', { TEXT: 'Alex {titre_du_joueur}' })) }),
      B('card_call_poison_lent', { P_effet: 'minecraft:poison', P_bestiole: 'minecraft:zombie', P_cible: 'target' }),
      B('card_call_minuterie_vide'),
      B('card_call_recompense_selon_difficulte', { P_difficulte: 'difficile', P_objet: 'minecraft:diamond', P_bloc: 'testmod:' + blockEl.registryName }, { P_ok: v(B('logic_boolean', { BOOL: 'TRUE' })) }),
      B('act_broadcast', { TEXT: 'Vive {Titre du joueur} !' }),
    )) }),
    B('card_on_boss_vaincu', {}, { DO: v(seq(
      B('card_as', { PARAM: 'héros' }, { DO: v(seq(B('act_heal', { TARGET: 'entity' }, { AMOUNT: v(B('card_param', { PARAM: 'points' })) }), B('act_message', { TEXT: 'Bravo {nom} !', TARGET: 'player' }))) }),
      B('card_at', { PARAM: 'lieu' }, { DO: v(seq(B('act_explode', { POWER: 1, FIRE: false }), B('act_particle', { PARTICLE: 'minecraft:flame', TARGET: 'entity' }))) }),
      ifThen(B('logic_compare', { OP: 'GT' }, { A: v(B('card_param', { PARAM: 'points' })), B: v(B('math_number', { NUM: 5 })) }), B('card_return')),
    )) }),
  ] } },
} as any);
// Réaction dans un autre élément (la créature)
mobEl.workspace!.blocks!.blocks!.push(B('card_on_boss_vaincu', {}, { DO: v(B('act_broadcast', { TEXT: 'La créature a entendu : {nom}' })) }));

// ---- Session 4 : gestionnaire de variables (tous les types et portées) + blocs de texte
project.variables = [
  { id: 'vscore', name: 'score', type: 'number', scope: 'player', saved: true, initial: '10' },
  { id: 'vequipe', name: 'équipe', type: 'text', scope: 'player', saved: false, initial: 'aucune' },
  { id: 'vfete', name: 'fête', type: 'boolean', scope: 'world', saved: true, initial: 'oui' },
  { id: 'vboss', name: 'boss vaincus', type: 'number', scope: 'world', saved: false, initial: '0' },
  { id: 'vami', name: 'ami', type: 'entity', scope: 'entity', saved: true },
  { id: 'vtemp', name: 'calcul', type: 'number', scope: 'local', saved: false, initial: '2,5' },
  { id: 'vcolere', name: 'colère', type: 'number', scope: 'entity', saved: false },
];
const txt = (t: string) => B('text', { TEXT: t });
project.elements.push({
  id: 'vars-usage', type: 'script', name: 'Variables', registryName: 'variables_test', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [
    B('ev_player_attack', { ENTITY: '*' }, { DO: v(seq(
      B('var_add', { VAR: 'vscore', OF: 'auto' }, { VALUE: v(B('math_number', { NUM: 1 })) }),
      B('var_set', { VAR: 'vtemp', OF: 'auto' }, { VALUE: v(B('math_arithmetic', { OP: 'MULTIPLY' }, { A: v(B('var_get_number', { VAR: 'vtemp', OF: 'auto' })), B: v(B('math_number', { NUM: 2 })) })) }),
      B('var_set', { VAR: 'vequipe', OF: 'player' }, { VALUE: v(B('text_join', {}, { ADD0: v(txt('rouge ')), ADD1: v(B('var_get_number', { VAR: 'vscore', OF: 'auto' })) })) }),
      B('var_set', { VAR: 'vfete', OF: 'auto' }, { VALUE: v(B('logic_negate', {}, { BOOL: v(B('var_get_bool', { VAR: 'vfete', OF: 'auto' })) })) }),
      B('var_add', { VAR: 'vcolere', OF: 'target' }, { VALUE: v(B('math_number', { NUM: 3 })) }),
      B('var_set_entity', { WHO: 'target', VAR: 'vami', OF: 'player' }),
      ifThen(and(B('var_entity_exists', { VAR: 'vami', OF: 'player' }), B('cond_text_equals', {}, { A: v(B('var_get_text', { VAR: 'vequipe', OF: 'auto' })), B: v(txt('rouge 11')) })),
        B('var_as', { VAR: 'vami', OF: 'player' }, { DO: v(seq(B('act_glow', { TARGET: 'entity', ON: 'on' }), B('act_message_text', { TARGET: 'player' }, { TEXT: v(B('val_name_of', { TARGET: 'entity' })) }))) })),
      B('act_message', { TEXT: 'Score {score}, équipe {équipe}, fête {fête}, ami {ami}, boss {boss vaincus}, calcul {calcul}', TARGET: 'player' }),
      B('act_message_text', { TARGET: 'player' }, { TEXT: v(B('text_join', { }, { ADD0: v(txt('Texte : ')), ADD1: v(B('val_event_text')), ADD2: v(B('var_get_bool', { VAR: 'vfete', OF: 'auto' })), ADD3: v(B('var_get_text', { VAR: 'vami', OF: 'auto' })) })) }),
      B('var_set_entity', { WHO: 'none', VAR: 'vami', OF: 'player' }),
      B('var_set', { VAR: 'inconnue', OF: 'auto' }, { VALUE: v(B('math_number', { NUM: 1 })) }),
    )) }),
    B('ev_entity_death', { ENTITY: '*' }, { DO: v(B('var_add', { VAR: 'vboss', OF: 'auto' }, { VALUE: v(B('math_number', { NUM: 1 })) })) }),
  ] } },
} as any);

// ---- Session 5 : cartes en mode DEVELOPER (Java), une par type + toute l'API ModScript
const codeCard = (id: string, name: string, kind: string, code: string, extra: any = {}) => project.elements.push({
  id, type: 'card', name, registryName: toRegistryName(name),
  data: { color: '#5c6bc0', description: '', params: [], label: name.toLowerCase(), kind, mode: 'code', language: 'java', code, ...extra },
} as any);
codeCard('d-action', 'Code action', 'action', [
  'heal(entity, 4);', 'damage(target, 2);', 'setHealth(entity, health(entity));', 'addEffect(qui, effet, 5, 2);',
  'if (hasEffect(player, "minecraft:poison")) setOnFire(target, 3);', 'if (exists(target) && isPlayer(target) && isType(target, "minecraft:player")) kill(target);',
  'rename(entity, "Chef " + nameOf(player));', 'glow(entity, isSneaking(player));',
  'for (Entity e : entitiesNear(bestiole, 8)) push(e, 0, 1, 0);', 'for (Player p : allPlayers()) sendMessage(p, "Salut " + points);',
  'teleport(player, x(player), y(player) + 1, z(player));', 'teleportTo(target, player);', 'launch(player, 1.5);',
  'give(player, "minecraft:diamond", countItem(player, "minecraft:bread"));', 'if (isHolding(player, "minecraft:stick")) dropItem(entity, "minecraft:apple", 1);',
  'setBlock("minecraft:glass", 0, -1, 0);', 'breakBlock(0, 2, 0, true);', 'summon("minecraft:wolf", 1);', 'explode(1, false);', 'lightning(target);',
  'playSound("minecraft:entity.player.levelup");', 'particles(player, "minecraft:heart");', 'command("time set day");', 'commandAs(player, "say hi");',
  'int de = random(1, 6);', 'if (chance(50)) broadcast("de = " + de);', 'later(20, () -> showTitle(player, "1 seconde"));', 'log("position " + position + " valeur " + eventValue + message);',
  'setNumber("score", getNumber("score") + 1);', 'setText("équipe", getText("équipe") + "!");', 'setFlag("fête", !getFlag("fête"));',
  'setNumberOf("colère", target, getNumberOf("colère", target) + 1);', 'if (world.isDay()) sendMessage(player, "jour");',
].join('\n'), { params: [{ name: 'qui', type: 'who' }, { name: 'effet', type: 'effect' }, { name: 'bestiole', type: 'entity' }, { name: 'points', type: 'number' }] });
codeCard('d-cond', 'Code condition', 'condition', 'return health(entity) < maxHealth(entity) / 2;');
codeCard('d-value', 'Code valeur', 'value', 'if (!exists(entity)) return 0;\nreturn maxHealth(entity) - health(entity);');
codeCard('d-text', 'Code texte', 'text', 'return "👑 " + nameOf(entity) + " (" + getNumber("score") + ")";');
codeCard('d-timer', 'Code minuterie', 'timer', 'heal(entity, 1);\nif (health(entity) >= maxHealth(entity)) return false;', { interval: 1, repeat: 10 });
codeCard('d-event', 'Code événement', 'event', 'broadcast("Événement ! " + force);', { params: [{ name: 'force', type: 'number' }] });
codeCard('d-empty', 'Code vide', 'condition', '');
project.elements.push({
  id: 'dev-usage', type: 'script', name: 'Cartes en code', registryName: 'cartes_code', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [B('ev_player_jump', {}, { DO: v(seq(
    B('card_call_code_action', { P_qui: 'player', P_effet: 'minecraft:speed', P_bestiole: 'minecraft:zombie' }, { P_points: v(B('math_number', { NUM: 3 })) }),
    ifThen(and(B('card_call_code_condition'), B('card_call_code_vide')), B('card_call_code_minuterie'), B('card_call_code_evenement', {}, { P_force: v(B('card_call_code_valeur')) })),
    B('act_message_text', { TARGET: 'player' }, { TEXT: v(B('card_call_code_texte')) }),
  )) })] } },
} as any);
// ---- Session 6 : cartes en JavaScript (traduit en Java), une par type + fonctions déclarées
const jsCard = (id: string, name: string, kind: string, code: string, extra: any = {}) => codeCard(id, name, kind, code, { language: 'javascript', ...extra });
jsCard('j-action', 'JS action', 'action', readFileSync('scripts/js-sample.js', 'utf8'), { params: [{ name: 'points', type: 'number' }, { name: 'effet', type: 'effect' }] });
jsCard('j-cond', 'JS condition', 'condition', 'return health(entity) < maxHealth(entity) / 2 && !isSneaking(player);');
jsCard('j-value', 'JS valeur', 'value', 'let v = 0;\nfor (const p of allPlayers()) v += health(p);\nreturn v / Math.max(1, allPlayers().length);');
jsCard('j-text', 'JS texte', 'text', 'const s = getNumber("score");\nreturn s > 10 ? `⭐ ${nameOf(entity)} (${s})` : "débutant";');
jsCard('j-timer', 'JS minuterie', 'timer', 'heal(entity, 1);\nif (health(entity) >= maxHealth(entity)) return false;', { interval: 0.5, repeat: 0 });
jsCard('j-event', 'JS evenement', 'event', 'function crier(t) { broadcast(t.toUpperCase()); }\ncrier("alerte " + force);', { params: [{ name: 'force', type: 'number' }] });
project.elements.push({
  id: 'js-usage', type: 'script', name: 'Cartes en JS', registryName: 'cartes_js', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [B('ev_player_respawn', {}, { DO: v(seq(
    B('card_call_js_action', { P_effet: 'minecraft:speed' }, { P_points: v(B('math_number', { NUM: 2 })) }),
    ifThen(B('card_call_js_condition'), B('card_call_js_minuterie'), B('card_call_js_evenement', {}, { P_force: v(B('card_call_js_valeur')) })),
    B('act_message_text', { TARGET: 'player' }, { TEXT: v(B('card_call_js_texte')) }),
  )) })] } },
} as any);
// ---- Session 7 : cartes en Python (traduit en Java), une par type + exemple complet
const pyCard = (id: string, name: string, kind: string, code: string, extra: any = {}) => codeCard(id, name, kind, code, { language: 'python', ...extra });
pyCard('p-action', 'PY action', 'action', readFileSync('scripts/py-sample.py', 'utf8'), { params: [{ name: 'points', type: 'number' }, { name: 'effet', type: 'effect' }] });
pyCard('p-cond', 'PY condition', 'condition', 'return health(entity) < maxHealth(entity) / 2 and not isSneaking(player)');
pyCard('p-value', 'PY valeur', 'value', 'v = 0\nfor p in allPlayers():\n    v += health(p)\nreturn v / max(1, len(allPlayers()))');
pyCard('p-text', 'PY texte', 'text', 's = getNumber("score")\nreturn f"⭐ {nameOf(entity)} ({s})" if s > 10 else "débutant"');
pyCard('p-timer', 'PY minuterie', 'timer', 'heal(entity, 1)\nif health(entity) >= maxHealth(entity):\n    return False', { interval: 0.5, repeat: 0 });
pyCard('p-event', 'PY evenement', 'event', 'def crier(t):\n    broadcast(t.upper())\n\ncrier("alerte " + str(force))', { params: [{ name: 'force', type: 'number' }] });
project.elements.push({
  id: 'py-usage', type: 'script', name: 'Cartes en Python', registryName: 'cartes_py', data: { description: '' },
  workspace: { blocks: { languageVersion: 0, blocks: [B('ev_player_levelup', {}, { DO: v(seq(
    B('card_call_py_action', { P_effet: 'minecraft:speed' }, { P_points: v(B('math_number', { NUM: 2 })) }),
    ifThen(B('card_call_py_condition'), B('card_call_py_minuterie'), B('card_call_py_evenement', {}, { P_force: v(B('card_call_py_valeur')) })),
    B('act_message_text', { TARGET: 'player' }, { TEXT: v(B('card_call_py_texte')) }),
  )) })] } },
} as any);
// ---- UPDATE 0.3 (U5) : chaque bloc du catalogue écrit en code « mc.xxx(…) » (conversion blocs → code), JS et Python
{
  const vars = { number: 'vscore', text: 'vequipe', boolean: 'vfete', entity: 'vami' };
  setVariables(project.variables); setCardContext([]); setModId(project.modId);
  for (const lang of ['javascript', 'python'] as const) {
    const parts: string[] = [];
    for (const fn of [...ACTIONS, ...CONDITIONS]) {
      if (NOT_IN_CODE.has(fn.id)) continue;
      const blk = sampleBlock(fn.id, vars, 'panneau_de_controle');
      if (blk) parts.push(blocksToCode(blk, lang, { variables: project.variables }).code);
    }
    // « la créature attaque le plus proche de ce type » (bloc et fonctions attack / nearest)
    parts.push(blocksToCode({ type: 'act_set_target', fields: { TARGET: 'nearest', ENTITY: 'testmod:' + mobEl.registryName, RADIUS: 30 } }, lang, {}).code);
    parts.push(lang === 'python' ? 'attack(entity, nearest("minecraft:zombie", 20))\n' : 'attack(entity, nearest("minecraft:zombie", 20));\n');
    codeCard('u5-' + lang, 'Tous les blocs ' + (lang === 'python' ? 'PY' : 'JS'), 'action', parts.join(''), { language: lang });
  }
  project.elements.push({
    id: 'u5-usage', type: 'script', name: 'Tous les blocs en code', registryName: 'tous_blocs_code', data: { description: '' },
    workspace: { blocks: { languageVersion: 0, blocks: [B('ev_player_jump', {}, { DO: v(seq(B('card_call_tous_les_blocs_js'), B('card_call_tous_les_blocs_py'))) })] } },
  } as any);
}
if (process.env.MCM_BROKEN_JS) jsCard('j-broken', 'JS cassée', 'action', 'let n = 1;\nlater(10, () => { heal(entity, n); });\nn = 2;');
if (process.env.MCM_BROKEN_CODE) codeCard('d-broken', 'Carte cassée', 'action', 'heal(entity, 4)\nsendMesage(player, "x");');

const { files, warnings } = generateProject(project);
const cards = files.find((f) => f.path.endsWith('ModCards.java'));
if (cards) console.log(cards.content);
console.log(files.length, 'fichiers', warnings);
writeFileSync(join(out, 'files.json'), JSON.stringify({ meta: project, files }));
for (const f of files) {
  if (f.encoding !== 'utf8') continue;
  const p = join(out, 'preview', f.path);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, f.content);
}
