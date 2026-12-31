// Génère un mod de test complet (tous les préréglages) puis l'écrit via le même code que l'app.
// Usage : npx tsx scripts/gen-test.ts <loader> <mc> <loaderVersion> <outDir>
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { BUILTIN_PRESETS } from '../src/lib/presets';
import { generateProject, toRegistryName } from '../src/generator';
import type { ModProject } from '../src/types';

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
