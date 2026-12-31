// Enregistrement des blocs Minecraft dans Blockly + boîte à outils par contexte
import * as Blockly from 'blockly';
import * as Fr from 'blockly/msg/fr';
import { ACTION_BLOCKS, COLORS, CONDITION_BLOCKS, EVENT_BLOCKS, FABRIC_UNSUPPORTED_EVENTS, type ScriptContext } from './spec';
import { norm, vanillaLabel } from '../lib/catalog';
import { pickerOptions, type PickerOption } from '../components/McPicker';
import type { CardData, ModElement, ModProject } from '../types';

/** Projet courant : sert à remplir les menus déroulants (objets, blocs, créatures, menus du mod) */
export const blocklyContext: { project: ModProject | null; element: ModElement | null } = { project: null, element: null };

const label = (id: string) => {
  const [ns, path] = id.includes(':') ? id.split(':') : ['minecraft', id];
  if (ns === 'minecraft') return vanillaLabel(id);
  return `★ ${path.replace(/[._]/g, ' ')}`;
};

const VANILLA_LOOT: [string, string][] = [
  ['coffre de village (forgeron)', 'minecraft:chests/village/village_weaponsmith'], ['coffre de donjon', 'minecraft:chests/simple_dungeon'],
  ['coffre de temple du désert', 'minecraft:chests/desert_pyramid'], ['coffre de temple de la jungle', 'minecraft:chests/jungle_temple'],
  ['coffre de mineshaft', 'minecraft:chests/abandoned_mineshaft'], ['coffre de bastion (trésor)', 'minecraft:chests/bastion_treasure'],
  ['coffre de cité de l’End', 'minecraft:chests/end_city_treasure'], ['coffre de forteresse du Nether', 'minecraft:chests/nether_bridge'],
  ['coffre d’avant-poste', 'minecraft:chests/pillager_outpost'], ['coffre au trésor enfoui', 'minecraft:chests/buried_treasure'],
  ['coffre de navire (trésor)', 'minecraft:chests/shipwreck_treasure'], ['coffre de manoir', 'minecraft:chests/woodland_mansion'],
  ['coffre bonus (début de partie)', 'minecraft:chests/spawn_bonus_chest'], ['pêche', 'minecraft:gameplay/fishing'],
];

/** Options d'un menu déroulant, avec leur groupe (pour la recherche) */
function optionsWithGroups(kind: string): PickerOption[] {
  const p = blocklyContext.project;
  const o = (label: string, value: string, group = ''): PickerOption => ({ label, value, group });
  const any = (text: string) => [o(text, '*', '')];
  switch (kind) {
    case 'item': return pickerOptions('item', p, true);
    case 'item_only': return pickerOptions('item', p, false);
    case 'block': return pickerOptions('block', p, true);
    case 'block_only': return pickerOptions('block', p, false);
    case 'block_any': return [...any('n’importe quel bloc'), ...pickerOptions('block', p, true)];
    case 'item_any': return [...any('n’importe quel objet'), ...pickerOptions('item', p, true)];
    case 'entity': return pickerOptions('entity', p, false);
    case 'mob': return pickerOptions('mob', p, false);
    case 'entity_any': return [...any('n’importe quelle entité'), o('un joueur', 'minecraft:player', ''), ...pickerOptions('entity', p, true)];
    case 'biome': return pickerOptions('biome', p, true);
    case 'effect': return pickerOptions('effect', p);
    case 'particle': return pickerOptions('particle', p);
    case 'sound': return pickerOptions('sound', p);
    case 'enchantment': return pickerOptions('enchantment', p);
    case 'loot': return [
      ...(p ? p.elements.filter((e) => e.type === 'loot').map((e) => o(`🎁 ${e.name}`, `${p.modId}:chests/${e.registryName}`, '★ Mon mod')) : []),
      ...VANILLA_LOOT.map(([l, v]) => o(l, v, 'Minecraft')),
    ];
    case 'structure': {
      const list = p ? p.elements.filter((e) => e.type === 'structure').map((e) => o(`🏠 ${e.name}`, `${p.modId}:${e.registryName}`)) : [];
      return list.length ? list : [o('(créez d’abord une structure)', 'none')];
    }
    case 'param': {
      const card = blocklyContext.element?.type === 'card' ? (blocklyContext.element.data as CardData) : null;
      const list = (card?.params || []).map((x) => o(x.name, x.name));
      return list.length ? list : [o('(ajoutez un paramètre à la carte)', 'none')];
    }
    case 'dimension': return [
      ...(p ? p.elements.filter((e) => e.type === 'biome' && (e.data as any).createDimension).map((e) => o(`★ ${e.name}`, `${p.modId}:${e.registryName}`)) : []),
      o('Overworld', 'minecraft:overworld'), o('Nether', 'minecraft:the_nether'), o('End', 'minecraft:the_end'),
    ];
    case 'menu': {
      const list = p ? p.elements.filter((e) => e.type === 'menu').map((e) => o(`🖼️ ${e.name}`, e.registryName)) : [];
      return list.length ? list : [o('(créez d’abord un menu)', 'none')];
    }
  }
  return [];
}

function optionsFor(kind: string): [string, string][] {
  const list = optionsWithGroups(kind).map((x) => [
    x.group.startsWith('★') && !/^[★🎁🏠🖼️]/u.test(x.label) ? `★ ${x.label}` : x.value.startsWith('#') ? `🏷️ ${x.label}` : x.label,
    x.value,
  ] as [string, string]);
  return list.length ? list : [['—', 'none']];
}

/** Menu déroulant dont les options dépendent du projet ; conserve une valeur inconnue (ex. élément renommé).
 *  Les longues listes (objets, blocs, sons…) s'ouvrent avec une barre de recherche. */
class FieldMc extends Blockly.FieldDropdown {
  private kind: string;
  private extra: string | null = null;
  constructor(kind: string, value?: string) {
    super(function (this: FieldMc) {
      const o = optionsFor(kind);
      const extra = (this as any)?.extra as string | null;
      if (extra && !o.some(([, v]) => v === extra)) o.push([label(extra), extra]);
      return o;
    } as unknown as Blockly.MenuGeneratorFunction);
    this.kind = kind;
    this.setValue(value || optionsFor(kind)[0][1]);
  }
  static fromJson(options: any) {
    return new FieldMc(options.kind, options.value);
  }
  protected doClassValidation_(v?: any): string | null {
    if (typeof v === 'string' && v) {
      if (!optionsFor(this.kind).some(([, x]) => x === v)) this.extra = v;
      return v;
    }
    return null;
  }
  protected showEditor_(e?: MouseEvent) {
    const all = optionsWithGroups(this.kind);
    if (all.length <= 24) { super.showEditor_(e); return; }
    Blockly.DropDownDiv.clearContent();
    const root = document.createElement('div');
    root.className = 'mcb-search';
    const input = document.createElement('input');
    input.placeholder = '🔎 Rechercher (français ou identifiant)…';
    const list = document.createElement('div');
    list.className = 'mcb-list';
    root.append(input, list);
    const choose = (v: string) => { this.setValue(v); Blockly.DropDownDiv.hideIfOwner(this, true); };
    let first: string | null = null;
    const row = (text: string, value: string, selected = false) => {
      const r = document.createElement('div');
      r.className = 'mcb-row' + (selected ? ' sel' : '');
      r.textContent = text;
      r.title = value;
      r.addEventListener('mousedown', (ev) => { ev.preventDefault(); ev.stopPropagation(); choose(value); });
      return r;
    };
    const render = () => {
      const q = norm(input.value.trim());
      list.replaceChildren();
      first = null;
      const raw = input.value.trim().toLowerCase();
      if (/^#?[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(raw) && !all.some((x) => x.value === raw)) {
        list.append(row(`➕ utiliser « ${raw} » (autre mod)`, raw));
        first = raw;
      }
      let n = 0, group = '';
      for (const opt of all) {
        if (q && !norm(opt.label + ' ' + opt.value).includes(q)) continue;
        if (++n > 200) break;
        if (opt.group && opt.group !== group) {
          group = opt.group;
          const g = document.createElement('div'); g.className = 'mcb-group'; g.textContent = group; list.append(g);
        }
        first ??= opt.value;
        list.append(row(opt.label, opt.value, opt.value === this.getValue()));
      }
      if (!list.childElementCount) { const g = document.createElement('div'); g.className = 'mcb-group'; g.textContent = 'aucun résultat'; list.append(g); }
    };
    input.addEventListener('input', render);
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && first) choose(first);
      if (ev.key === 'Escape') Blockly.DropDownDiv.hideIfOwner(this, true);
    });
    render();
    Blockly.DropDownDiv.getContentDiv().append(root);
    Blockly.DropDownDiv.setColour('#2a2f3d', '#4a5163');
    Blockly.DropDownDiv.showPositionedByField(this);
    setTimeout(() => { input.focus(); list.querySelector('.sel')?.scrollIntoView({ block: 'center' }); }, 30);
  }
}

let registered = false;
export function registerBlocks() {
  if (registered) return;
  registered = true;
  Blockly.setLocale(Fr as any);
  Blockly.fieldRegistry.register('field_mc', FieldMc as any);
  Blockly.Extensions.register('mc_hat', function (this: any) { this.hat = 'cap'; });
  Blockly.common.defineBlocksWithJsonArray([...Object.values(EVENT_BLOCKS).flat(), ...ACTION_BLOCKS, ...CONDITION_BLOCKS]);
}

/** Crée (ou met à jour) un bloc Blockly pour chaque carte personnalisée du projet */
export function registerCardBlocks(project: ModProject | null) {
  for (const el of project?.elements.filter((e) => e.type === 'card') || []) {
    const c = el.data as CardData;
    const type = 'card_call_' + el.registryName;
    (Blockly.Blocks as any)[type] = {
      init(this: Blockly.Block) {
        this.appendDummyInput().appendField(`🃏 ${c.label || el.name}`);
        for (const p of c.params || []) {
          this.appendValueInput('P_' + p.name).setCheck(p.type === 'number' ? 'Number' : 'Boolean').appendField(p.name);
        }
        this.setInputsInline(true);
        if (c.kind === 'action') {
          this.setPreviousStatement(true);
          this.setNextStatement(true);
        } else {
          this.setOutput(true, c.kind === 'condition' ? 'Boolean' : 'Number');
        }
        this.setColour(c.color || COLORS.card);
        this.setTooltip(c.description || 'Carte personnalisée');
      },
    };
  }
}

function cardToolbox(project: ModProject | null, exceptId?: string) {
  const cards = (project?.elements || []).filter((e) => e.type === 'card' && e.id !== exceptId);
  if (!cards.length) return [{ kind: 'label', text: 'Aucune carte : « + » → 🃏 Carte personnalisée' }];
  return cards.map((e) => {
    const c = e.data as CardData;
    const inputs = Object.fromEntries((c.params || []).map((p) => [
      'P_' + p.name,
      p.type === 'number' ? { shadow: { type: 'math_number', fields: { NUM: 1 } } } : { block: { type: 'logic_boolean', fields: { BOOL: 'TRUE' } } },
    ]));
    return { kind: 'block', type: 'card_call_' + e.registryName, inputs };
  });
}

export const mcTheme = () =>
  Blockly.Theme.defineTheme('mc-dark', {
    name: 'mc-dark',
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#1b1e26',
      toolboxBackgroundColour: '#232733',
      toolboxForegroundColour: '#e8eaf0',
      flyoutBackgroundColour: '#2a2f3d',
      flyoutForegroundColour: '#e8eaf0',
      flyoutOpacity: 0.97,
      scrollbarColour: '#4a5163',
      insertionMarkerColour: '#ffffff',
      insertionMarkerOpacity: 0.3,
      cursorColour: '#d0d0d0',
    },
    fontStyle: { family: 'Inter, Segoe UI, sans-serif', weight: '600', size: 11 },
    startHats: true,
  });

const blk = (type: string, extra: Record<string, unknown> = {}) => ({ kind: 'block', type, ...extra });
const num = (v: number) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });

export function toolboxFor(ctx: ScriptContext, project: ModProject | null = null, elementId?: string) {
  const actionTypes = (types: string[]) => types.map((t) => blk(t));
  const fabric = project?.loader === 'fabric';
  const events = EVENT_BLOCKS[ctx].filter((b) => !(fabric && FABRIC_UNSUPPORTED_EVENTS.has(b.type)));
  return {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: '⚡ Événements', colour: COLORS.event, contents: [{ kind: 'label', text: 'Quand…  (glissez un événement, puis accrochez des actions dedans)' }, ...events.map((b) => blk(b.type))] },
      { kind: 'category', name: '🧍 Joueur', colour: COLORS.action, contents: actionTypes(['act_message', 'act_title', 'act_broadcast', 'act_give', 'act_take_item', 'act_drop_item', 'act_loot_give', 'act_xp', 'act_xp_levels', 'act_feed', 'act_gamemode', 'act_clear_inventory']) },
      {
        kind: 'category', name: '❤️ Entités', colour: COLORS.entity,
        contents: [
          blk('act_effect'), blk('act_heal', { inputs: { AMOUNT: num(4) } }), blk('act_damage', { inputs: { AMOUNT: num(2) } }), blk('act_set_health', { inputs: { VALUE: num(20) } }),
          blk('act_attribute', { inputs: { VALUE: num(40) } }),
          ...actionTypes(['act_equip', 'act_enchant', 'act_name', 'act_fire', 'act_teleport', 'act_tp_to']),
          blk('act_tp_abs', { inputs: { X: num(0), Y: num(100), Z: num(0) } }),
          ...actionTypes(['act_dimension', 'act_ride', 'act_dismount', 'act_set_target', 'act_kill', 'act_clear_effects', 'act_spawnpoint']),
        ],
      },
      { kind: 'category', name: '🚀 Physique', colour: COLORS.physics, contents: actionTypes(['act_velocity', 'act_launch', 'act_freeze', 'act_gravity', 'act_explode']) },
      { kind: 'category', name: '🌍 Monde', colour: COLORS.world, contents: actionTypes(['act_setblock', 'act_fill', 'act_break_block', 'act_place_structure', 'act_summon', 'act_summon_count', 'act_lightning', 'act_loot_drop', 'act_weather', 'act_time', 'act_gamerule', 'act_sound', 'act_particle', 'act_command']) },
      { kind: 'category', name: '✨ Effets visuels', colour: COLORS.visual, contents: actionTypes(['act_effect_shape', 'act_glow', 'act_particle']) },
      { kind: 'category', name: '🖼️ Interface', colour: COLORS.ui, contents: actionTypes(['act_open_menu']) },
      {
        kind: 'category', name: '🧠 Mémoire', colour: COLORS.memory,
        contents: [
          { kind: 'label', text: 'Retenir des nombres : compteurs, temps de recharge, niveaux…' },
          blk('act_mem_set', { inputs: { VALUE: num(0) } }), blk('act_mem_add', { inputs: { VALUE: num(1) } }), blk('val_mem'),
        ],
      },
      { kind: 'category', name: '📦 Variables', colour: '#a55b80', custom: 'VARIABLE' },
      { kind: 'category', name: '⭐ Mes cartes', colour: COLORS.card, contents: cardToolbox(project, elementId) },
      ...(ctx === 'card' ? [{ kind: 'category', name: '🃏 Ma carte', colour: COLORS.card, contents: [blk('card_return'), blk('card_param')] }] : []),
      { kind: 'sep' },
      {
        kind: 'category', name: '❓ Conditions', colour: COLORS.condition,
        contents: [
          blk('controls_if'),
          blk('controls_if', { extraState: { hasElse: true } }),
          ...CONDITION_BLOCKS.filter((b) => b.output === 'Boolean').map((b) => blk(b.type)),
          blk('logic_operation'), blk('logic_negate'), blk('logic_boolean'),
        ],
      },
      {
        kind: 'category', name: '🔢 Nombres', colour: '#5b67a5',
        contents: [
          blk('logic_compare', { inputs: { A: { block: { type: 'val_health', fields: { TARGET: 'entity' } } }, B: num(10) } }),
          blk('math_number'), blk('math_arithmetic', { inputs: { A: num(1), B: num(1) } }), blk('math_random_int', { inputs: { FROM: num(1), TO: num(6) } }),
          blk('math_single', { inputs: { NUM: num(9) } }), blk('math_round', { inputs: { NUM: num(3.1) } }), blk('math_modulo', { inputs: { DIVIDEND: num(64), DIVISOR: num(10) } }),
          blk('math_constrain', { inputs: { VALUE: num(50), LOW: num(1), HIGH: num(100) } }),
          ...CONDITION_BLOCKS.filter((b) => b.output === 'Number').map((b) => blk(b.type)),
        ],
      },
      {
        kind: 'category', name: '⏳ Contrôle & boucles', colour: '#5ba55b',
        contents: [
          blk('ctl_wait'), blk('controls_repeat_ext', { inputs: { TIMES: num(3) } }), blk('ctl_repeat_while'),
          blk('ctl_for_players'), blk('ctl_for_entities'), blk('ctl_stop'), blk('act_cancel'), blk('act_log'),
        ],
      },
    ],
  };
}
