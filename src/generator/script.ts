// Convertit un espace de travail Blockly (JSON sérialisé) en code Java.
// Le code généré s'appuie sur la variable `ctx` (ModContext) et la classe utilitaire ModActions.
import type { BlockJson, BlocklyJson } from '../types';
import { HAT_TYPES } from '../blockly/spec';

export interface HatCode { type: string; fields: Record<string, any>; code: string }

const str = (s: unknown) => JSON.stringify(String(s ?? ''));
const n = (v: unknown, def = 0) => { const x = Number(v); return Number.isFinite(x) ? x : def; };
const dbl = (v: unknown, def = 0) => { const x = n(v, def); return Number.isInteger(x) ? `${x}.0` : String(x); };
const flt = (v: unknown) => dbl(v) + 'F';
const int = (v: unknown) => String(Math.round(n(v)));
const who = (v: unknown) => (v === 'player' ? 'ctx.player' : v === 'target' ? 'ctx.target' : 'ctx.entity');
const target = (b: BlockJson) => who(b.fields?.TARGET);
const clean = (v: unknown) => String(v ?? '').replace('$MOD', MODID).replace(/[^a-z0-9_:./#-]/g, '');
const ATTR_IDS: Record<string, string> = {
  max_health: 'generic.max_health', movement_speed: 'generic.movement_speed', attack_damage: 'generic.attack_damage', armor: 'generic.armor',
  knockback_resistance: 'generic.knockback_resistance', scale: 'generic.scale', jump_strength: 'generic.jump_strength', gravity: 'generic.gravity',
  step_height: 'generic.step_height', attack_speed: 'generic.attack_speed', luck: 'generic.luck',
};

let loopCounter = 0;

/** Cartes personnalisées connues pendant la génération (définies dans le projet) */
export interface CardInfo { reg: string; kind: 'action' | 'condition' | 'value'; params: { name: string; type: 'number' | 'boolean' }[] }
let cards: CardInfo[] = [];
let currentCardKind: CardInfo['kind'] | null = null;
let lambdaDepth = 0;
let MODID = 'mod';
/** Noms des variables Blockly (id → nom) de l'espace de travail en cours */
let varNames: Record<string, string> = {};
export function setModId(id: string) { MODID = id; }
export function setCardContext(list: CardInfo[], current: CardInfo['kind'] | null = null) {
  cards = list;
  currentCardKind = current;
}
export const cardMethod = (reg: string) => 'card_' + reg.replace(/[^a-z0-9_]/g, '_');
export const paramVar = (name: string) => 'p_' + String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]/g, '_');
const scope = (b: BlockJson) => (b.fields?.SCOPE === 'player' ? 'ctx.player' : b.fields?.SCOPE === 'world' ? 'null' : 'ctx.entity');
const varName = (f: any) => {
  const v = f?.VAR;
  const id = typeof v === 'object' && v ? v.id : v;
  return varNames[id] ?? (typeof v === 'object' && v?.name) ?? String(id ?? 'x');
};
/** Sortie d'un bloc « arrêter » : dans une attente (lambda) on quitte la lambda, sinon le bloc étiqueté de l'événement */
const stopStatement = () => (lambdaDepth > 0 ? 'if (true) return;' : 'if (true) break mcm;');

function cardCall(b: BlockJson): string | null {
  if (!b.type.startsWith('card_call_')) return null;
  const card = cards.find((c) => 'card_call_' + c.reg === b.type);
  if (!card) return null;
  const args = card.params.map((p) => {
    const v = b.inputs?.['P_' + p.name]?.block ?? b.inputs?.['P_' + p.name]?.shadow;
    return v ? `${p.type === 'number' ? '(double) ' : ''}${expr(v)}` : p.type === 'number' ? '0.0' : 'false';
  });
  return `ModCards.${cardMethod(card.reg)}(${['ctx', ...args].join(', ')})`;
}

function expr(b: BlockJson | undefined, def = 'false'): string {
  if (!b) return def;
  const f = b.fields || {};
  const inp = (name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  const num = (name: string) => expr(inp(name), '0.0');
  switch (b.type) {
    case 'logic_boolean': return f.BOOL === 'TRUE' ? 'true' : 'false';
    case 'logic_negate': return `!(${expr(inp('BOOL'))})`;
    case 'logic_operation': return `(${expr(inp('A'))} ${f.OP === 'OR' ? '||' : '&&'} ${expr(inp('B'))})`;
    case 'logic_compare': {
      const ops: Record<string, string> = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
      return `(${num('A')} ${ops[f.OP] || '=='} ${num('B')})`;
    }
    case 'math_number': return dbl(f.NUM);
    case 'math_arithmetic': {
      const a = num('A'), c = num('B');
      if (f.OP === 'POWER') return `Math.pow(${a}, ${c})`;
      const ops: Record<string, string> = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' };
      return `(${a} ${ops[f.OP] || '+'} ${c})`;
    }
    case 'math_single': {
      const x = num('NUM');
      const m: Record<string, string> = { ROOT: `Math.sqrt(${x})`, ABS: `Math.abs(${x})`, NEG: `(-(${x}))`, LN: `Math.log(${x})`, LOG10: `Math.log10(${x})`, EXP: `Math.exp(${x})`, POW10: `Math.pow(10.0, ${x})` };
      return m[f.OP] || x;
    }
    case 'math_round': {
      const x = num('NUM');
      return f.OP === 'ROUNDUP' ? `Math.ceil(${x})` : f.OP === 'ROUNDDOWN' ? `Math.floor(${x})` : `(double) Math.round(${x})`;
    }
    case 'math_modulo': return `(${num('DIVIDEND')} % ${num('DIVISOR')})`;
    case 'math_constrain': return `Math.max(${num('LOW')}, Math.min(${num('HIGH')}, ${num('VALUE')}))`;
    case 'math_random_int': return `(double) ModActions.randInt((int) ${num('FROM')}, (int) ${num('TO')})`;
    case 'math_random_float': return 'ModActions.randDouble(0.0, 1.0)';
    case 'variables_get': return `ctx.getVar(${str(varName(f))})`;
    case 'text': return str(f.TEXT);
    case 'cond_chance': return `ModActions.chance(${dbl(f.PERCENT)})`;
    case 'cond_sneaking': return `ModActions.isSneaking(${target(b)})`;
    case 'cond_holding': return `ModActions.isHolding(${target(b)}, ${str(f.ITEM)})`;
    case 'cond_on_ground': return `(${target(b)} != null && ${target(b)}.onGround())`;
    case 'cond_in_water': return `(${target(b)} != null && ${target(b)}.isInWater())`;
    case 'cond_is_player': return '(ctx.entity instanceof net.minecraft.world.entity.player.Player)';
    case 'cond_entity_is': return `ModActions.isEntity(ctx.entity, ${str(f.ENTITY)})`;
    case 'cond_target_is': return `ModActions.isEntity(${target(b)}, ${str(f.ENTITY)})`;
    case 'cond_exists': return `(${target(b)} != null)`;
    case 'cond_hostile': return `(${target(b)} instanceof net.minecraft.world.entity.monster.Enemy)`;
    case 'cond_wearing': return `ModActions.isWearing(${target(b)}, ${str(f.SLOT || 'mainhand')}, ${str(f.ITEM)})`;
    case 'cond_powered': return 'ctx.level.hasNeighborSignal(ctx.pos)';
    case 'cond_block_at': return `ModActions.isBlock(ctx.level.getBlockState(ctx.pos.offset(${int(f.X)}, ${int(f.Y)}, ${int(f.Z)})), ${str(f.BLOCK)})`;
    case 'cond_message': return `ctx.text.toLowerCase().contains(${str(String(f.TEXT || '').toLowerCase())})`;
    case 'cond_entities_near': return `(ModActions.entitiesNear(ctx, ${str(f.ENTITY || '*')}, ${int(f.RADIUS)}).size() > 0)`;
    case 'cond_day': return 'ctx.level.isDay()';
    case 'cond_rain': return 'ctx.level.isRaining()';
    case 'val_health': return `ModActions.health(${target(b)})`;
    case 'val_max_health': return `ModActions.maxHealth(${target(b)})`;
    case 'val_y': return `(${target(b)} != null ? ${target(b)}.getY() : ctx.pos.getY())`;
    case 'cond_night': return '!ctx.level.isDay()';
    case 'cond_on_fire': return `(${target(b)} != null && ${target(b)}.isOnFire())`;
    case 'cond_in_lava': return `(${target(b)} != null && ${target(b)}.isInLava())`;
    case 'cond_touching': return `ModActions.isTouching(${target(b)}, ${str(f.BLOCK)})`;
    case 'cond_standing_on': return `ModActions.isStandingOn(${target(b)}, ${str(f.BLOCK)})`;
    case 'cond_block_near': return `ModActions.isBlockNear(ctx, ${str(f.BLOCK)}, ${int(f.RADIUS)})`;
    case 'cond_has_effect': return `ModActions.hasEffect(${target(b)}, ${str(f.EFFECT)})`;
    case 'cond_in_rain': return `(${target(b)} != null && ctx.level.isRainingAt(${target(b)}.blockPosition()))`;
    case 'cond_biome': return `ModActions.inBiome(ctx, ${str(f.BIOME)})`;
    case 'cond_creative': return '(ctx.player != null && ctx.player.isCreative())';
    case 'val_time': return '(double) (ctx.level.getDayTime() % 24000L)';
    case 'val_day': return '(double) (ctx.level.getDayTime() / 24000L)';
    case 'val_value': return 'ctx.value';
    case 'val_random': return `ModActions.randDouble(${dbl(f.MIN)}, ${dbl(f.MAX, 1)})`;
    case 'val_entities_near': return `(double) ModActions.entitiesNear(ctx, ${str(f.ENTITY || '*')}, ${int(f.RADIUS)}).size()`;
    case 'val_coord': return `(${target(b)} != null ? ${target(b)}.get${String(f.AXIS || 'y').toUpperCase()}() : (double) ctx.pos.get${String(f.AXIS || 'y').toUpperCase()}())`;
    case 'val_food': return `ModActions.food(${target(b)})`;
    case 'val_xp': return `ModActions.xpLevel(${target(b)})`;
    case 'val_armor': return `ModActions.armor(${target(b)})`;
    case 'val_light': return '(double) ctx.level.getMaxLocalRawBrightness(ctx.entity != null ? ctx.entity.blockPosition() : ctx.pos)';
    case 'val_count': return `(double) ModActions.countItem(${target(b)}, ${str(f.ITEM)})`;
    case 'val_distance': return 'ModActions.distance(ctx)';
    case 'val_players': return 'ModActions.players(ctx)';
    case 'cond_has_item': return `(ModActions.countItem(${target(b)}, ${str(f.ITEM)}) >= ${int(f.COUNT)})`;
    case 'cond_thunder': return 'ctx.level.isThundering()';
    case 'cond_sprinting': return `(${target(b)} != null && ${target(b)}.isSprinting())`;
    case 'cond_flying': return '(ctx.player != null && ctx.player.getAbilities().flying)';
    case 'cond_baby': return `ModActions.isBaby(${target(b)})`;
    case 'cond_sky': return `ctx.level.canSeeSky(${target(b)} != null ? ${target(b)}.blockPosition() : ctx.pos.above())`;
    case 'cond_dimension': return `ModActions.inDimension(ctx, ${str(f.DIM)})`;
    case 'val_mem': return `ModActions.memGet(ctx, ${scope(b)}, ${str(f.NAME)})`;
    case 'card_param': return f.PARAM && f.PARAM !== 'none' ? paramVar(f.PARAM) : '0.0';
    default: {
      const call = cardCall(b);
      if (call) return call;
      return `${def} /* bloc inconnu : ${b.type} */`;
    }
  }
}

/** Code d'une boucle qui change d'entité : le corps utilise un nouveau contexte c<N> */
function loopWith(header: string, ctxExpr: string, body: BlockJson | undefined, ind: string, n: number) {
  const inner = chain(body, ind + '    ').replace(/\bctx\b/g, `c${n}`);
  return `${ind}${header} {\n${ind}    ModContext c${n} = ${ctxExpr};\n${inner}${ind}}\n`;
}

function single(b: BlockJson, ind: string): string {
  const f = b.fields || {};
  const t = target(b);
  const inp = (name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  const num = (name: string, def = '0.0') => (inp(name) ? expr(inp(name), def) : def);
  const L = (s: string) => `${ind}${s}\n`;
  switch (b.type) {
    case 'act_message': return L(`ModActions.message(ctx, ${t}, ${str(f.TEXT)});`);
    case 'act_broadcast': return L(`ModActions.broadcast(ctx, ${str(f.TEXT)});`);
    case 'act_give': return L(`ModActions.give(ctx, ${t}, ${str(f.ITEM)}, ${int(f.COUNT)});`);
    case 'act_xp': return L(`ModActions.command(ctx, ${t}, "xp add @s ${int(f.AMOUNT)} points");`);
    case 'act_xp_levels': return L(`ModActions.command(ctx, ${t}, "xp add @s ${int(f.AMOUNT)} levels");`);
    case 'act_effect': return L(`ModActions.effect(ctx, ${t}, ${str(f.EFFECT)}, ${int(f.SECONDS)}, ${Math.max(0, Math.round(n(f.LEVEL, 1)) - 1)});`);
    case 'act_heal': return L(`ModActions.heal(ctx, ${t}, ${inp('AMOUNT') ? `(float) (${expr(inp('AMOUNT'), '0.0')})` : flt(f.AMOUNT ?? 4)});`);
    case 'act_damage': return L(`ModActions.damage(ctx, ${t}, ${inp('AMOUNT') ? `(float) (${expr(inp('AMOUNT'), '0.0')})` : flt(f.AMOUNT ?? 2)});`);
    case 'act_set_health': return L(`ModActions.setHealth(ctx, ${t}, (float) (${num('VALUE', '20.0')}));`);
    case 'act_attribute': return L(`ModActions.command(ctx, ${t}, "attribute @s minecraft:${ATTR_IDS[f.ATTR] || 'generic.max_health'} base set " + ModActions.fmt(${num('VALUE', '1.0')}));`);
    case 'act_fire': return L(`ModActions.ignite(ctx, ${t}, ${int(f.SECONDS)});`);
    case 'act_teleport': return L(`ModActions.command(ctx, ${t}, "tp @s ~${n(f.X)} ~${n(f.Y)} ~${n(f.Z)}");`);
    case 'act_tp_abs': return L(`ModActions.command(ctx, ${t}, "tp @s " + ModActions.fmt(${num('X')}) + " " + ModActions.fmt(${num('Y', '100.0')}) + " " + ModActions.fmt(${num('Z')}));`);
    case 'act_tp_to': return L(`ModActions.teleportTo(ctx, ${who(f.A)}, ${who(f.B)});`);
    case 'act_dimension': return L(`ModActions.command(ctx, ${t}, "execute in ${String(f.DIM).replace(/[^a-z0-9_:./-]/g, '')} run spreadplayers ~ ~ 0 1 false @s");`);
    case 'act_equip': return L(`ModActions.equip(ctx, ${t}, ${str(f.ITEM)}, ${str(f.SLOT || 'mainhand')}, 1.0);`);
    case 'act_enchant': return L(`ModActions.command(ctx, ${t}, "enchant @s ${clean(f.ENCH)} ${Math.max(1, Math.round(n(f.LEVEL, 1)))}");`);
    case 'act_name': return L(`ModActions.name(ctx, ${t}, ${str(f.TEXT)});`);
    case 'act_ride': return L(`ModActions.ride(ctx, ${who(f.A)}, ${who(f.B)});`);
    case 'act_dismount': return L(`if (${t} != null) ${t}.stopRiding();`);
    case 'act_set_target': return L(`ModActions.setTarget(ctx, ctx.entity, ${t});`);
    case 'act_lightning': return L(`ModActions.command(ctx, ${t}, "summon minecraft:lightning_bolt ~ ~ ~");`);
    case 'act_gamemode': return L(`ModActions.command(ctx, ${t}, "gamemode ${['survival', 'creative', 'adventure', 'spectator'].includes(f.MODE) ? f.MODE : 'survival'} @s");`);
    case 'act_clear_inventory': return L(`ModActions.command(ctx, ${t}, "clear @s");`);
    case 'act_velocity': return L(`ModActions.push(ctx, ${t}, ${dbl(f.X)}, ${dbl(f.Y)}, ${dbl(f.Z)});`);
    case 'act_launch': return L(`ModActions.launch(ctx, ${t}, ${dbl(f.POWER)});`);
    case 'act_freeze': return L(`ModActions.freeze(ctx, ${t});`);
    case 'act_gravity': return L(`ModActions.gravity(ctx, ${t}, ${f.ON === 'on'});`);
    case 'act_explode': return L(`ModActions.explode(ctx, ${flt(f.POWER)}, ${f.FIRE ? 'true' : 'false'});`);
    case 'act_setblock': return L(`ModActions.setBlock(ctx, ${str(f.BLOCK)}, ${int(f.X)}, ${int(f.Y)}, ${int(f.Z)});`);
    case 'act_fill': {
      const c = (k: string) => Math.max(-32, Math.min(32, Math.round(n(f[k]))));
      return L(`ModActions.command(ctx, null, "fill ~${c('X1')} ~${c('Y1')} ~${c('Z1')} ~${c('X2')} ~${c('Y2')} ~${c('Z2')} ${clean(f.BLOCK)}");`);
    }
    case 'act_break_block': return L(`ModActions.breakBlock(ctx, ${int(f.X)}, ${int(f.Y)}, ${int(f.Z)}, ${f.DROP === false || f.DROP === 'FALSE' ? 'false' : 'true'});`);
    case 'act_summon': return L(`ModActions.command(ctx, null, "summon ${String(f.ENTITY).replace(/[^a-z0-9_:./-]/g, '')} ~ ~1 ~");`);
    case 'act_summon_count': return L(`ModActions.summon(ctx, ${str(f.ENTITY)}, ${Math.max(1, Math.round(n(f.COUNT, 1)))}, ${dbl(f.X)}, ${dbl(f.Y, 1)}, ${dbl(f.Z)});`);
    case 'act_weather': return L(`ModActions.command(ctx, null, "weather ${f.WEATHER}");`);
    case 'act_time': return L(`ModActions.command(ctx, null, "time set ${f.TIME}");`);
    case 'act_gamerule': return L(`ModActions.command(ctx, null, "gamerule ${String(f.RULE || 'keepInventory').replace(/[^a-zA-Z]/g, '')} ${f.VALUE === 'false' ? 'false' : 'true'}");`);
    case 'act_sound': return L(`ModActions.command(ctx, null, "playsound ${String(f.SOUND).replace(/[^a-z0-9_:./-]/g, '')} master @a ~ ~ ~ ${n(f.VOLUME, 1)} ${n(f.PITCH, 1)}");`);
    case 'act_particle': return L(`ModActions.command(ctx, ${t}, "particle ${String(f.PARTICLE).replace(/[^a-z0-9_:./-]/g, '')} ~ ~1 ~ 0.5 0.5 0.5 0.05 30");`);
    case 'act_command': {
      const as = f.AS === 'player' ? 'ctx.player' : f.AS === 'world' ? 'null' : f.AS === 'target' ? 'ctx.target' : 'ctx.entity';
      return L(`ModActions.command(ctx, ${as}, ${str(String(f.CMD || '').replace(/^\//, ''))});`);
    }
    case 'act_log': return L(`ModActions.log(ctx, ${str(f.TEXT)});`);
    case 'act_cancel': return L('ctx.cancel();');
    case 'ctl_stop': return L(stopStatement());
    case 'act_open_menu': return L(`ModActions.openMenu(ctx, ${str(f.MENU)});`);
    case 'act_take_item': return L(`ModActions.command(ctx, ${t}, "clear @s ${clean(f.ITEM)} ${int(f.COUNT)}");`);
    case 'act_drop_item': return L(`ModActions.dropItem(ctx, ${t}, ${str(f.ITEM)}, ${int(f.COUNT)});`);
    case 'act_loot_give': return f.LOOT && f.LOOT !== 'none' ? L(`ModActions.command(ctx, ${t}, "loot give @s loot ${clean(f.LOOT)}");`) : L('// (aucune table de butin choisie)');
    case 'act_loot_drop': return f.LOOT && f.LOOT !== 'none' ? L(`ModActions.command(ctx, null, "loot spawn ~ ~1 ~ loot ${clean(f.LOOT)}");`) : L('// (aucune table de butin choisie)');
    case 'act_title': return L(`ModActions.title(ctx, ${t}, ${str(f.MODE || 'title')}, ${str(f.TEXT)});`);
    case 'act_feed': return L(`ModActions.feed(ctx, ${t}, ${int(f.AMOUNT)});`);
    case 'act_kill': return L(`ModActions.command(ctx, ${t}, "kill @s");`);
    case 'act_clear_effects': return L(`ModActions.command(ctx, ${t}, "effect clear @s");`);
    case 'act_spawnpoint': return L(`ModActions.command(ctx, ${t}, "spawnpoint @s ~ ~ ~");`);
    case 'act_place_structure': return f.STRUCT && f.STRUCT !== 'none' ? L(`ModActions.command(ctx, null, "place template ${clean(f.STRUCT)} ~ ~ ~");`) : L('// (aucune structure choisie)');
    case 'ctl_wait': {
      lambdaDepth++;
      const body = chain(inp('DO'), ind + '    ');
      lambdaDepth--;
      return `${ind}ModActions.later(ctx, ${int(f.TICKS)}, () -> {\n${body}${ind}});\n`;
    }
    case 'ctl_for_players': {
      const k = loopCounter++;
      return loopWith(`for (net.minecraft.world.entity.player.Player e${k} : ModActions.allPlayers(ctx))`, `ctx.with(e${k}, ctx.entity)`, inp('DO'), ind, k);
    }
    case 'ctl_for_entities': {
      const k = loopCounter++;
      return loopWith(`for (net.minecraft.world.entity.Entity e${k} : ModActions.entitiesNear(ctx, ${str(f.ENTITY || '*')}, ${int(f.RADIUS)}))`, `ctx.with(e${k}, ctx.entity)`, inp('DO'), ind, k);
    }
    case 'ctl_repeat_while': {
      const k = loopCounter++;
      return `${ind}for (int w${k} = 0; w${k} < 1000 && (${expr(inp('COND'))}); w${k}++) {\n${chain(inp('DO'), ind + '    ')}${ind}}\n`;
    }
    case 'act_effect_shape': return L(`ModEffects.burst(ctx, ${t}, ${str(f.PARTICLE)}, ${str(f.SHAPE)}, ${dbl(f.RADIUS)});`);
    case 'act_glow': return L(`ModActions.glow(ctx, ${t}, ${f.ON !== 'off'});`);
    case 'act_mem_set': return L(`ModActions.memSet(ctx, ${scope(b)}, ${str(f.NAME)}, ${inp('VALUE') ? expr(inp('VALUE'), '0.0') : '0.0'});`);
    case 'act_mem_add': return L(`ModActions.memSet(ctx, ${scope(b)}, ${str(f.NAME)}, ModActions.memGet(ctx, ${scope(b)}, ${str(f.NAME)}) + ${inp('VALUE') ? expr(inp('VALUE'), '1.0') : '1.0'});`);
    case 'variables_set': return L(`ctx.setVar(${str(varName(f))}, ${num('VALUE')});`);
    case 'math_change': return L(`ctx.setVar(${str(varName(f))}, ctx.getVar(${str(varName(f))}) + ${num('DELTA', '1.0')});`);
    case 'card_return': {
      if (lambdaDepth > 0 || currentCardKind === 'action' || currentCardKind === null) return L(lambdaDepth > 0 ? 'if (true) return;' : stopStatement());
      const v = inp('VALUE');
      return L(`if (true) return ${v ? (currentCardKind === 'value' ? `(double) ${expr(v, '0.0')}` : expr(v)) : currentCardKind === 'value' ? '0.0' : 'false'};`);
    }
    case 'controls_if': {
      let out = '';
      let i = 0;
      while (b.inputs?.[`IF${i}`] || b.inputs?.[`DO${i}`]) {
        out += `${ind}${i === 0 ? 'if' : '} else if'} (${expr(inp(`IF${i}`))}) {\n${chain(inp(`DO${i}`), ind + '    ')}`;
        i++;
      }
      if (i === 0) out += `${ind}if (false) {\n`;
      if (b.inputs?.ELSE) out += `${ind}} else {\n${chain(inp('ELSE'), ind + '    ')}`;
      return out + `${ind}}\n`;
    }
    case 'controls_repeat_ext':
    case 'controls_repeat': {
      const v = `i${loopCounter++}`;
      const times = b.type === 'controls_repeat' ? int(f.TIMES) : `(int) ${num('TIMES')}`;
      return `${ind}for (int ${v} = 0; ${v} < ${times}; ${v}++) {\n${chain(inp('DO'), ind + '    ')}${ind}}\n`;
    }
    default: {
      const call = cardCall(b);
      if (call) return L(`${call};`);
      return L(`// bloc non supporté : ${b.type}`);
    }
  }
}

export function chain(b: BlockJson | undefined, ind = '        '): string {
  let out = '';
  let cur = b;
  while (cur) {
    out += single(cur, ind);
    cur = cur.next?.block;
  }
  return out;
}

/** Retourne le code de chaque bloc "événement" présent dans l'espace de travail.
 *  Chaque événement est enveloppé dans un bloc étiqueté « mcm » (utilisé par « arrêter ici »). */
export function compileWorkspace(ws: BlocklyJson | undefined, ind = '            '): HatCode[] {
  const tops = ws?.blocks?.blocks || [];
  varNames = Object.fromEntries(((ws as any)?.variables || []).map((v: any) => [v.id, v.name]));
  return tops
    .filter((b) => HAT_TYPES.has(b.type))
    .map((b) => {
      const body = chain(b.inputs?.DO?.block, ind + '    ');
      return { type: b.type, fields: b.fields || {}, code: body ? `${ind}mcm: {\n${body}${ind}}\n` : '' };
    });
}

/** Regroupe le code des événements d'un même type (plusieurs blocs identiques sont cumulés). */
export function codeFor(hats: HatCode[], type: string): string | null {
  const list = hats.filter((h) => h.type === type);
  if (!list.length) return null;
  return list.map((h) => h.code).join('');
}
