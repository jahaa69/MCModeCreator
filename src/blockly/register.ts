// Enregistrement des blocs Minecraft dans Blockly + boîte à outils par contexte
import * as Blockly from 'blockly';
import * as Fr from 'blockly/msg/fr';
import { ACTION_BLOCKS, COLORS, CONDITION_BLOCKS, EVENT_BLOCKS, FABRIC_UNSUPPORTED_EVENTS, type ScriptContext } from './spec';
import { norm, vanillaLabel } from '../lib/catalog';
import { pickerOptions, type PickerOption } from '../components/McPicker';
import type { CardData, CardParam, CardParamType, ModElement, ModProject } from '../types';
import { TARGET_OPTIONS } from '../catalog/blockly';
import { PARAM_MARK, cardKindInfo, choiceOptions, paramMark, paramTypeInfo } from '../lib/cards';
import { varScopeInfo, varTypeInfo } from '../lib/variables';

/** Projet courant : sert à remplir les menus déroulants (objets, blocs, créatures, menus du mod) */
export const blocklyContext: { project: ModProject | null; element: ModElement | null } = { project: null, element: null };

const label = (id: string) => {
  const v = blocklyContext.project?.variables?.find((x) => x.id === id);
  if (v) return v.name;
  if (id.startsWith(PARAM_MARK)) return `📥 ${id.slice(PARAM_MARK.length + 2).replace(/_/g, ' ')}`;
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

/** Bloc dont on calcule le menu déroulant (pour connaître les paramètres de carte utilisables) */
let scopeBlock: Blockly.Block | null = null;
/** Paramètres de carte utilisables par un bloc : ceux de l'événement personnalisé du bloc « 📣 quand … » qui le contient,
 *  sinon ceux de la carte en cours d'édition */
export function scopeParams(block: Blockly.Block | null = scopeBlock): CardParam[] {
  const root = block?.getRootBlock();
  const p = blocklyContext.project;
  if (root?.type.startsWith('card_on_')) {
    const el = p?.elements.find((e) => e.type === 'card' && 'card_on_' + e.registryName === root.type);
    return (el?.data as CardData | undefined)?.params || [];
  }
  return blocklyContext.element?.type === 'card' ? (blocklyContext.element.data as CardData).params || [] : [];
}
/** Type de paramètre de carte accepté par chaque menu Minecraft */
const MC_PARAM_TYPE: Record<string, CardParamType> = {
  item: 'item', item_only: 'item', item_any: 'item', block: 'block', block_only: 'block', block_any: 'block',
  entity: 'entity', mob: 'entity', entity_any: 'entity', effect: 'effect',
};
const paramOptions = (types: CardParamType[]): PickerOption[] =>
  scopeParams().filter((x) => types.includes(x.type)).map((x) => ({ label: `📥 ${x.name} (paramètre)`, value: paramMark(x.name), group: '📥 Paramètres de la carte' }));

/** Options d'un menu déroulant, avec leur groupe (pour la recherche) */
function optionsWithGroups(kind: string): PickerOption[] {
  const params = MC_PARAM_TYPE[kind] ? paramOptions([MC_PARAM_TYPE[kind]]) : [];
  return [...params, ...baseOptions(kind)];
}

function baseOptions(kind: string): PickerOption[] {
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
    case 'param':
    case 'param_any':
    case 'param_who':
    case 'param_pos': {
      const types: CardParamType[] | null = kind === 'param' ? ['number', 'boolean', 'text'] : kind === 'param_who' ? ['who'] : kind === 'param_pos' ? ['position'] : null;
      const list = scopeParams().filter((x) => !types || types.includes(x.type)).map((x) => o(`${x.name}  ${paramTypeInfo(x.type).emoji}`, x.name));
      const what = kind === 'param_who' ? 'un paramètre « qui »' : kind === 'param_pos' ? 'un paramètre « position »' : 'un paramètre';
      return list.length ? list : [o(`(ajoutez ${what} à la carte)`, 'none')];
    }
    case 'var_number': case 'var_text': case 'var_boolean': case 'var_entity': case 'var_value': case 'var_any': {
      const want = kind === 'var_value' ? ['number', 'text', 'boolean'] : kind === 'var_any' ? null : [kind.slice(4)];
      const list = (p?.variables || []).filter((v) => !want || want.includes(v.type))
        .map((v) => o(`${v.name}  ${varTypeInfo(v.type).emoji}${varScopeInfo(v.scope).emoji}`, v.id, '📦 Mes variables'));
      return list.length ? list : [o('(créez une variable : bouton « 📦 Gérer les variables »)', 'none')];
    }
    case 'card_who': return [...TARGET_OPTIONS.map(([l, v]) => o(l, v)), ...paramOptions(['who'])];
    case 'card_pos': return [
      o('ici (là où se passe l’événement)', 'here'), o('à la position du joueur', 'player'), o('à la position de l’entité', 'entity'),
      o('à la position de l’autre entité', 'target'), ...paramOptions(['position']),
    ];
    case 'dimension': return [
      ...(p ? p.elements.filter((e) => e.type === 'biome' && (e.data as any).createDimension).map((e) => o(`★ ${e.name}`, `${p.modId}:${e.registryName}`)) : []),
      o('Overworld', 'minecraft:overworld'), o('Nether', 'minecraft:the_nether'), o('End', 'minecraft:the_end'),
    ];
    case 'menu': {
      const list = p ? p.elements.filter((e) => e.type === 'menu').map((e) => o(`🖼️ ${e.name}`, e.registryName)) : [];
      return list.length ? list : [o('(créez d’abord un menu)', 'none')];
    }
  }
  if (typeof kind === 'string' && kind.startsWith('choice:')) {
    // choice:<registryName de la carte>:<nom du paramètre>
    const [, reg, name] = kind.split(':');
    const el = p?.elements.find((e) => e.type === 'card' && e.registryName === reg);
    const prm = (el?.data as CardData | undefined)?.params?.find((x) => x.name === name);
    return [...(prm ? choiceOptions(prm).map((v) => o(v, v)) : [o('—', 'none')]), ...paramOptions(['choice', 'text'])];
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
      scopeBlock = (this as any)?.getSourceBlock?.() ?? null;
      const o = optionsFor(kind);
      scopeBlock = null;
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
    scopeBlock = this.getSourceBlock();
    const all = optionsWithGroups(this.kind);
    scopeBlock = null;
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
  // « 📝 code non traduit » : partie d'une carte écrite en code sans équivalent en blocs (texte gardé tel quel)
  (Blockly.Blocks as any).code_raw = {
    init(this: any) {
      this.appendDummyInput().appendField('📝 code').appendField(new Blockly.FieldLabelSerializable(''), 'PREVIEW');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour('#607d8b');
      this.setTooltip(() => {
        let text = '';
        try { text = JSON.parse(this.data || '{}').text || ''; } catch { text = String(this.data || ''); }
        return `Partie écrite en code, sans équivalent en blocs : elle reste exactement comme dans le code.\n\n${text}`;
      });
    },
  };
}

/** Crée (ou met à jour) un bloc Blockly pour chaque carte personnalisée du projet
 *  (et, pour un événement personnalisé, son bloc « 📣 quand … ») */
export function registerCardBlocks(project: ModProject | null) {
  for (const el of project?.elements.filter((e) => e.type === 'card') || []) {
    const c = el.data as CardData;
    const type = 'card_call_' + el.registryName;
    const kind = cardKindInfo(c.kind);
    const title = c.label || el.name;
    const prefix = c.kind === 'event' ? '📣 déclencher' : c.kind === 'timer' ? '⏱️ lancer' : '🃏';
    (Blockly.Blocks as any)[type] = {
      init(this: Blockly.Block) {
        this.appendDummyInput().appendField(`${prefix} ${title}`);
        for (const p of c.params || []) {
          const key = 'P_' + p.name;
          switch (p.type) {
            case 'number': case 'boolean': case 'text':
              this.appendValueInput(key).setCheck(p.type === 'number' ? 'Number' : p.type === 'boolean' ? 'Boolean' : 'String').appendField(p.name);
              break;
            default: {
              const info = paramTypeInfo(p.type);
              const fkind = p.type === 'who' ? 'card_who' : p.type === 'position' ? 'card_pos' : p.type === 'choice' ? `choice:${el.registryName}:${p.name}` : info.mcKind!;
              this.appendDummyInput(key).appendField(p.name).appendField(new FieldMc(fkind), key);
            }
          }
        }
        this.setInputsInline(true);
        if (kind.output) this.setOutput(true, kind.output);
        else {
          this.setPreviousStatement(true);
          this.setNextStatement(true);
        }
        this.setColour(c.color || COLORS.card);
        const tips: Record<string, string> = {
          event: 'Déclenche votre événement : tous les blocs « 📣 quand … » du mod réagissent.',
          timer: `Démarre la minuterie (toutes les ${c.interval || 1} s${c.repeat ? `, ${c.repeat} fois` : ', sans fin'}).`,
        };
        this.setTooltip(c.description || tips[c.kind] || 'Carte personnalisée');
      },
    };
    // Toujours défini (même si la carte n'est plus un événement) pour ne pas perdre les blocs déjà posés
    {
      const isEvent = c.kind === 'event';
      (Blockly.Blocks as any)['card_on_' + el.registryName] = {
        init(this: Blockly.Block) {
          this.appendDummyInput().appendField(isEvent ? `📣 quand « ${title} » se produit` : `📣 quand « ${title} » (⚠ n’est plus un événement : ignoré)`);
          this.appendStatementInput('DO');
          this.setColour(COLORS.event);
          this.setTooltip('Réagit à votre événement personnalisé. Dedans, les paramètres de l’événement sont dans « 📥 paramètre ».');
          (this as any).hat = 'cap';
        },
      };
    }
  }
}

/** Prépare un espace de travail enregistré pour le chargement : Blockly refuse TOUT l'espace si un bloc
 *  a une entrée qui n'existe plus (paramètre de carte renommé ou changé de type) ou un type inconnu
 *  (carte supprimée). On retire seulement ces morceaux, le reste est conservé. */
export function sanitizeWorkspace<T extends { blocks?: { blocks?: any[] } }>(ws: T, project: ModProject | null): T {
  const cards = new Map((project?.elements || []).filter((e) => e.type === 'card').map((e) => [e.registryName, e.data as CardData]));
  const fix = (b: any): any => {
    if (!b || typeof b !== 'object') return b;
    if (!(Blockly.Blocks as any)[b.type]) return fix(b.next?.block) ?? undefined; // bloc inconnu : on garde la suite
    const out = { ...b };
    if (b.inputs) {
      const card = b.type.startsWith('card_call_') ? cards.get(b.type.slice(10)) : undefined;
      const allowed = card ? new Set((card.params || []).filter((p) => ['number', 'boolean', 'text'].includes(p.type)).map((p) => 'P_' + p.name)) : null;
      out.inputs = {};
      for (const [k, v] of Object.entries<any>(b.inputs)) {
        if (allowed && !allowed.has(k)) continue;
        const iv: any = {};
        if (v?.block) { const x = fix(v.block); if (x) iv.block = x; }
        if (v?.shadow) { const x = fix(v.shadow); if (x) iv.shadow = x; }
        if (iv.block || iv.shadow) out.inputs[k] = iv;
      }
    }
    if (b.next?.block) { const x = fix(b.next.block); out.next = x ? { block: x } : undefined; if (!x) delete out.next; }
    return out;
  };
  if (!ws?.blocks?.blocks) return ws;
  return { ...ws, blocks: { ...ws.blocks, blocks: ws.blocks.blocks.map(fix).filter(Boolean) } };
}

/** Valeur par défaut d'une entrée de paramètre dans le menu */
function paramShadow(p: CardParam) {
  if (p.type === 'number') return { shadow: { type: 'math_number', fields: { NUM: 1 } } };
  if (p.type === 'boolean') return { block: { type: 'logic_boolean', fields: { BOOL: 'TRUE' } } };
  if (p.type === 'text') return { shadow: { type: 'text', fields: { TEXT: '' } } };
  return null;
}

function cardToolbox(project: ModProject | null, ctx: ScriptContext, exceptId?: string) {
  const cards = (project?.elements || []).filter((e) => e.type === 'card' && e.id !== exceptId);
  if (!cards.length) return [{ kind: 'label', text: 'Aucune carte : « + » → 🃏 Carte personnalisée' }];
  const out: any[] = [];
  for (const e of cards) {
    const c = e.data as CardData;
    const inputs = Object.fromEntries((c.params || []).map((p) => ['P_' + p.name, paramShadow(p)]).filter(([, v]) => v));
    out.push({ kind: 'block', type: 'card_call_' + e.registryName, inputs });
  }
  const events = cards.filter((e) => (e.data as CardData).kind === 'event');
  if (events.length) {
    out.push({ kind: 'label', text: '📣 Réagir à vos événements (dans n’importe quel élément)' });
    for (const e of events) out.push({ kind: 'block', type: 'card_on_' + e.registryName });
    const types = new Set(events.flatMap((e) => ((e.data as CardData).params || []).map((p) => p.type)));
    if (types.size && ctx !== 'card') {
      out.push({ kind: 'label', text: 'Dans « 📣 quand … » : les paramètres de l’événement' });
      if (types.has('number') || types.has('boolean') || types.has('text')) out.push(blk('card_param'));
      out.push(blk('card_param_is'));
      if (types.has('who')) out.push(blk('card_as'));
      if (types.has('position')) out.push(blk('card_at'));
    }
  }
  return out;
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

/** Catégorie du menu de blocs (« 🧍 Joueur », « ❤️ Entités »…) de chaque type de bloc */
export function toolboxCategories(): Map<string, string> {
  const map = new Map<string, string>();
  for (const cat of toolboxFor('script').contents as any[]) {
    for (const item of cat.contents || []) if (item.kind === 'block' && !map.has(item.type)) map.set(item.type, cat.name);
  }
  return map;
}

/** Modèle d'un bloc tel que dans le menu (avec ses valeurs par défaut), prêt à être ajouté à l'espace de travail */
export function toolboxBlock(ctx: ScriptContext, project: ModProject | null, type: string, elementId?: string): Record<string, any> {
  for (const cat of toolboxFor(ctx, project, elementId).contents as any[]) {
    const item = (cat.contents || []).find((i: any) => i.kind === 'block' && i.type === type);
    if (item) { const { kind: _k, ...json } = item; return json; }
  }
  return { type };
}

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
      {
        kind: 'category', name: '📦 Mes variables', colour: COLORS.memory,
        contents: [
          { kind: 'button', text: '📦 Gérer les variables (créer, renommer…)', callbackKey: 'mcm_manage_vars' },
          { kind: 'label', text: 'Scores, équipes, interrupteurs, entités à retenir… (voir le gestionnaire)' },
          blk('var_set', { inputs: { VALUE: num(0) } }), blk('var_add', { inputs: { VALUE: num(1) } }),
          blk('var_get_number'), blk('var_get_text'), blk('var_get_bool'),
          blk('var_set_entity'), blk('var_entity_exists'), blk('var_as'),
        ],
      },
      { kind: 'category', name: '🧮 Variables rapides (nombres)', colour: '#a55b80', custom: 'VARIABLE' },
      {
        kind: 'category', name: '💬 Textes', colour: COLORS.ui,
        contents: [
          { kind: 'label', text: 'Dans un message, {nom} insère une variable, un paramètre de carte ou une carte « texte »' },
          blk('text'), blk('text_join', { extraState: { itemCount: 2 }, inputs: { ADD0: { shadow: { type: 'text', fields: { TEXT: 'Score : ' } } } } }),
          blk('act_message_text', { inputs: { TEXT: { shadow: { type: 'text', fields: { TEXT: 'Bonjour' } } } } }),
          blk('val_name_of'), blk('val_event_text'), blk('cond_text_equals'),
        ],
      },
      { kind: 'category', name: '⭐ Mes cartes', colour: COLORS.card, contents: cardToolbox(project, ctx, elementId) },
      ...(ctx === 'card' ? [{ kind: 'category', name: '🃏 Ma carte', colour: COLORS.card, contents: [blk('card_return'), blk('card_param'), blk('card_param_is'), blk('card_as'), blk('card_at')] }] : []),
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
