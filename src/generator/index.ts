import type { BiomeData, BlockData, CardData, GeneratedFile, ItemData, MachineData, MenuData, MobData, ModElement, ModProject, OreData, StructureData } from '../types';
import { javaComment } from './javaText';
import { familyOf, type Family } from '../lib/versions';
import { api, type Api } from './family';
import { cardMethod, codeFor, compileCardHats, compileWorkspace, paramVar, setCardContext, setModId, setVariables, type CardInfo, type HatCode } from './script';
import { cardKindInfo, paramTypeInfo } from '../lib/cards';
import { cardCodeJava, fillLineMaps, modScriptJava } from './devcode';
import { modEventsJava } from './globalEvents';
import { FABRIC_UNSUPPORTED_EVENTS } from '../blockly/spec';
import { blockAnimateTick, itemEffects, mcmeta, mobEffectsCode, modEffectsJava } from './effects';
import { machineAssets, machineFiles } from './machine';
import { collectTags, lootPools, recipeJson } from './data';
import type { LootData, RecipeData } from '../types';

const PLACEHOLDER_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVR4nGOQk5P7jw/vs7mDFzOMGjAsDCCkgJAFowYMCwMA+iMXH38DUtUAAAAASUVORK5CYII=';

export const pascal = (s: string) => {
  const p = s.replace(/(^|[_\-\s]+)([a-zA-Z0-9])/g, (_m, _a, c) => c.toUpperCase()).replace(/[^a-zA-Z0-9]/g, '');
  return /^[0-9]/.test(p) ? 'X' + p : p;
};
// Texte sûr dans un commentaire Java : un nom contenant « * / » (sans espace) fermerait le commentaire → injection de code
export const cmt = javaComment;
export const CONST = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '_').replace(/^([0-9])/, '_$1');
export const toRegistryName = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^([0-9])/, 'n$1') || 'element';
const hex = (c: string) => '0x' + (c || '#000000').replace('#', '').padStart(6, '0').toUpperCase();
const hexInt = (c: string) => parseInt((c || '#000000').replace('#', ''), 16) || 0;
const json = (o: unknown) => JSON.stringify(o, null, 2);
const b64 = (dataUrl?: string) => (dataUrl && dataUrl.includes(',') ? dataUrl.split(',')[1] : PLACEHOLDER_PNG);
const f1 = (v: number) => { const x = Number(v) || 0; return (Number.isInteger(x) ? `${x}.0` : String(x)) + 'F'; };
const d1 = (v: number) => { const x = Number(v) || 0; return Number.isInteger(x) ? `${x}.0` : String(x); };

const MATERIAL: Record<string, [string, string]> = {
  stone: ['STONE', 'STONE'], wood: ['WOOD', 'WOOD'], metal: ['METAL', 'METAL'], glass: ['NONE', 'GLASS'],
  dirt: ['DIRT', 'GRAVEL'], wool: ['WOOL', 'WOOL'], sand: ['SAND', 'SAND'],
};

export class GenerationError extends Error {}

export interface GenerationResult { files: GeneratedFile[]; warnings: string[]; family: Family }

export function validateProject(p: ModProject): string[] {
  const errors: string[] = [];
  if (!/^[a-z][a-z0-9_]{1,63}$/.test(p.modId)) errors.push('L’identifiant du mod doit être en minuscules (a-z, 0-9, _), 2 à 64 caractères, commencer par une lettre.');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(p.packageName)) errors.push('Le package Java doit ressembler à « com.pseudo.monmod » (minuscules).');
  if (!familyOf(p.loader, p.mcVersion)) errors.push(`La combinaison ${p.loader} ${p.mcVersion} n’est pas encore supportée par le générateur.`);
  const seen = new Map<string, string>();
  const claim = (name: string, who: string) => {
    if (seen.has(name)) errors.push(`Nom de registre en double « ${name} » (${seen.get(name)} et ${who}).`);
    seen.set(name, who);
  };
  for (const e of p.elements) {
    if (!/^[a-z][a-z0-9_]*$/.test(e.registryName)) errors.push(`Nom de registre invalide pour « ${e.name} » : ${e.registryName}`);
    if (['block', 'ore', 'machine', 'item', 'mob'].includes(e.type)) claim(e.registryName, e.name);
    if (e.type === 'machine' && (e.data as MachineData).mode !== 'storage' && !(e.data as MachineData).recipes?.some((r) => r.input && r.output)) errors.push(`La machine « ${e.name} » n’a aucune recette complète.`);
    if (e.type === 'machine' && (e.data as MachineData).mode !== 'storage' && (e.data as MachineData).useFuel && !(e.data as MachineData).fuels?.some((f) => f.item)) errors.push(`La machine « ${e.name} » utilise du carburant mais n’en liste aucun.`);
    if (e.type === 'ore' && (e.data as OreData).deepslateVariant) claim('deepslate_' + e.registryName, e.name + ' (deepslate)');
    if (e.type === 'mob') claim(e.registryName + '_spawn_egg', e.name + ' (œuf)');
  }
  return errors;
}

export function generateProject(p: ModProject): GenerationResult {
  const errors = validateProject(p);
  if (errors.length) throw new GenerationError(errors.join('\n'));
  const fam = familyOf(p.loader, p.mcVersion)!;
  const A = api(fam, p.packageName);
  const files: GeneratedFile[] = [];
  const warnings: string[] = [];
  const MOD = p.modId;
  const PKG = p.packageName;
  const MAIN = pascal(MOD) + 'Mod';
  const javaDir = `src/main/java/${PKG.replace(/\./g, '/')}`;
  const assets = `src/main/resources/assets/${MOD}`;
  const data = `src/main/resources/data/${MOD}`;
  const add = (path: string, content: any, encoding: GeneratedFile['encoding'] = 'utf8') => files.push({ path, content, encoding });
  const java = (rel: string, content: string) => add(`${javaDir}/${rel}`, content);

  const by = <T,>(t: string) => p.elements.filter((e) => e.type === t) as ModElement<T>[];
  const blocks = by<BlockData>('block');
  const ores = by<OreData>('ore');
  const items = by<ItemData>('item');
  const mobs = by<MobData>('mob');
  const biomes = by<BiomeData>('biome');
  const structures = by<StructureData>('structure');
  const menus = by<MenuData>('menu');
  const machines = by<MachineData>('machine');
  const loots = by<LootData>('loot');
  const recipes = by<RecipeData>('recipe');
  const cardEls = by<CardData>('card');
  const cardInfos: CardInfo[] = cardEls.map((c) => ({ reg: c.registryName, kind: c.data.kind, params: c.data.params || [], label: c.data.label }));
  setCardContext(cardInfos);
  setVariables(p.variables);
  setModId(MOD);
  // les biomes peuvent aussi porter des règles d'environnement en blocs
  const scripts = p.elements.filter((e) => e.type === 'script' || e.type === 'biome');
  const allBlocks: { el: ModElement<BlockData>; reg: string; texture?: string; ore?: boolean; machine?: boolean }[] = [
    ...blocks.map((el) => ({ el, reg: el.registryName, texture: el.texture })),
    ...machines.map((el) => ({ el: el as ModElement<BlockData>, reg: el.registryName, texture: el.texture, machine: true })),
    ...ores.flatMap((el) => [
      { el: el as ModElement<BlockData>, reg: el.registryName, texture: el.texture, ore: true },
      ...(el.data.deepslateVariant ? [{ el: el as ModElement<BlockData>, reg: 'deepslate_' + el.registryName, texture: el.data.deepslateTexture || el.texture, ore: true }] : []),
    ]),
  ];
  const lang: Record<string, string> = { [`itemGroup.${MOD}`]: p.name };

  const H = (reg: string, val: string) => A.holderType(reg, val);
  const holderImport = `import ${A.imp.holder};`;
  const hasMenus = menus.length > 0;
  const hasClient = mobs.length > 0 || hasMenus || machines.length > 0;
  const machineOut: ReturnType<typeof machineFiles>[] = [];
  const texMeta = (path: string, b64data: string, anim?: { frametime: number; interpolate: boolean }) => {
    const meta = mcmeta(b64data, anim);
    if (meta) add(path + '.mcmeta', meta);
  };

  // ------------------------------------------------------------------ ModContext / ModActions
  java('ModContext.java', `package ${PKG};

import java.util.HashMap;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;

/** Contexte d'un événement : où il se passe, qui est concerné, et les variables du programme. */
public final class ModContext {
    public final Level level;
    public final BlockPos pos;
    public final Entity entity;
    public final Player player;
    /** l'autre entité : cible, victime ou attaquant selon l'événement */
    public final Entity target;
    /** valeur de l'événement (dégâts, niveaux, nombre tapé…) */
    public double value;
    /** texte de l'événement (message de chat) */
    public String text = "";
    private final Map<String, Double> vars;
    private final boolean[] cancel;
    /** Variables « pendant l'événement » du gestionnaire de variables (partagées avec les boucles) */
    private Map<String, Object> objs;

    private ModContext(Level level, BlockPos pos, Entity entity, Player player, Entity target, Map<String, Double> vars, boolean[] cancel) {
        this.level = level;
        this.pos = pos;
        this.entity = entity;
        this.player = player;
        this.target = target;
        this.vars = vars;
        this.cancel = cancel;
    }

    public static ModContext of(Level level, BlockPos pos, Entity entity, Player player) {
        return new ModContext(level, pos, entity, player, null, new HashMap<>(), new boolean[1]);
    }

    public static ModContext of(Level level, BlockPos pos, Entity entity, Player player, Entity target) {
        return new ModContext(level, pos, entity, player, target, new HashMap<>(), new boolean[1]);
    }

    /** Même événement vu depuis une autre entité (boucles « pour chaque ») */
    public ModContext with(Entity e, Entity other) {
        ModContext c = new ModContext(level, e != null ? e.blockPosition() : pos, e, e instanceof Player p ? p : player, other, vars, cancel);
        c.value = value;
        c.text = text;
        c.objs = objs();
        return c;
    }

    /** Même événement à une autre position (cartes : paramètre « position ») */
    public ModContext at(BlockPos p) {
        ModContext c = new ModContext(level, p != null ? p : pos, entity, player, target, vars, cancel);
        c.value = value;
        c.text = text;
        c.objs = objs();
        return c;
    }

    public ModContext withValue(double v) {
        this.value = v;
        return this;
    }

    public ModContext withText(String t) {
        this.text = t == null ? "" : t;
        return this;
    }

    public double getVar(String name) {
        return vars.getOrDefault(name, 0.0);
    }

    public void setVar(String name, double v) {
        vars.put(name, v);
    }

    public Map<String, Object> objs() {
        if (objs == null) objs = new HashMap<>();
        return objs;
    }

    public Map<String, Double> vars() {
        return vars;
    }

    /** « annuler l'événement » */
    public void cancel() {
        cancel[0] = true;
    }

    public boolean cancelled() {
        return cancel[0];
    }
}
`);

  java('ModActions.java', `package ${PKG};

import net.minecraft.commands.CommandSourceStack;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.tags.TagKey;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobSpawnType;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import net.minecraft.nbt.CompoundTag;

/** Actions utilisées par les blocs de programmation visuelle. Généré par MC Mod Creator. */
public final class ModActions {
    private static final RandomSource RANDOM = RandomSource.create();

    private ModActions() {}

    public static ResourceLocation rl(String id) {
        return ${A.rl('id')};
    }

    public static Item item(String id) {
        return BuiltInRegistries.ITEM.get(rl(id));
    }

    public static Block block(String id) {
        return BuiltInRegistries.BLOCK.get(rl(id));
    }

    public static boolean isBlock(BlockState state, String id) {
        if (id.startsWith("#")) return state.is(TagKey.create(Registries.BLOCK, rl(id.substring(1))));
        return BuiltInRegistries.BLOCK.getKey(state.getBlock()).toString().equals(id);
    }

    public static boolean isItem(ItemStack stack, String id) {
        if (stack.isEmpty()) return false;
        if (id.startsWith("#")) return stack.is(TagKey.create(Registries.ITEM, rl(id.substring(1))));
        return stack.is(item(id));
    }

    public static int countItem(Entity entity, String id) {
        if (!(entity instanceof Player player)) return 0;
        int total = 0;
        for (ItemStack stack : player.getInventory().items) if (isItem(stack, id)) total += stack.getCount();
        return total;
    }

    public static void dropItem(ModContext ctx, Entity at, String id, int count) {
        if (ctx.level.isClientSide()) return;
        double x = at != null ? at.getX() : ctx.pos.getX() + 0.5, y = at != null ? at.getY() + 0.5 : ctx.pos.getY() + 1.0, z = at != null ? at.getZ() : ctx.pos.getZ() + 0.5;
        net.minecraft.world.Containers.dropItemStack(ctx.level, x, y, z, new ItemStack(item(id), count));
    }

    public static void feed(ModContext ctx, Entity to, int food) {
        if (!ctx.level.isClientSide() && to instanceof Player player) player.getFoodData().eat(food, 0.6F);
    }

    public static void title(ModContext ctx, Entity to, String mode, String text) {
        if (ctx.level.isClientSide() || !(to instanceof Player player)) return;
        if (mode.equals("actionbar")) { player.displayClientMessage(Component.literal(format(ctx, text)), true); return; }
        if (!(to instanceof net.minecraft.server.level.ServerPlayer sp)) return;
        Component c = Component.literal(format(ctx, text));
        if (mode.equals("subtitle")) sp.connection.send(new net.minecraft.network.protocol.game.ClientboundSetSubtitleTextPacket(c));
        else sp.connection.send(new net.minecraft.network.protocol.game.ClientboundSetTitleTextPacket(c));
    }

    public static boolean isBaby(Entity entity) {
        return entity instanceof LivingEntity living && living.isBaby();
    }

    public static double food(Entity entity) {
        return entity instanceof Player player ? player.getFoodData().getFoodLevel() : 0.0;
    }

    public static double xpLevel(Entity entity) {
        return entity instanceof Player player ? player.experienceLevel : 0.0;
    }

    public static double armor(Entity entity) {
        return entity instanceof LivingEntity living ? living.getArmorValue() : 0.0;
    }

    public static double distance(ModContext ctx) {
        return ctx.entity != null && ctx.player != null ? ctx.entity.distanceTo(ctx.player) : 0.0;
    }

    public static double players(ModContext ctx) {
        return ctx.level instanceof ServerLevel level ? level.getServer().getPlayerCount() : 0.0;
    }

    public static boolean inDimension(ModContext ctx, String id) {
        return ctx.level.dimension().location().toString().equals(id);
    }

    // ---- « Attendre » : actions différées exécutées par le tick serveur
    private static final java.util.List<Object[]> LATER = new java.util.ArrayList<>();

    public static void later(ModContext ctx, int ticks, Runnable task) {
        if (ctx.level.isClientSide()) return;
        synchronized (LATER) {
            LATER.add(new Object[] { ctx.level.getGameTime() + Math.max(1, ticks), ctx.level, task });
        }
    }

    public static void runLater() {
        java.util.List<Runnable> due = new java.util.ArrayList<>();
        synchronized (LATER) {
            LATER.removeIf(e -> {
                if (((Level) e[1]).getGameTime() >= (long) e[0]) { due.add((Runnable) e[2]); return true; }
                return false;
            });
        }
        due.forEach(Runnable::run);
    }

    public static boolean isEntity(Entity entity, String id) {
        if (entity == null) return false;
        if (id.equals("*")) return true;
        if (id.startsWith("#")) return entity.getType().is(TagKey.create(Registries.ENTITY_TYPE, rl(id.substring(1))));
        return BuiltInRegistries.ENTITY_TYPE.getKey(entity.getType()).toString().equals(id);
    }

    public static String fmt(double v) {
        return v == Math.rint(v) && Math.abs(v) < 1e15 ? String.valueOf((long) v) : String.valueOf(v);
    }

    public static double randDouble(double min, double max) {
        return min + RANDOM.nextDouble() * (max - min);
    }

    public static double maxHealth(Entity entity) {
        return entity instanceof LivingEntity living ? living.getMaxHealth() : 0.0;
    }

    public static void setHealth(ModContext ctx, Entity entity, float value) {
        if (!ctx.level.isClientSide() && entity instanceof LivingEntity living) living.setHealth(Math.max(0F, value));
    }

    public static void teleportTo(ModContext ctx, Entity who, Entity to) {
        if (!ctx.level.isClientSide() && who != null && to != null && who != to) who.teleportTo(to.getX(), to.getY(), to.getZ());
    }

    public static void equip(ModContext ctx, Entity entity, String id, String slot, double dropChance) {
        if (ctx.level.isClientSide() || !(entity instanceof LivingEntity living)) return;
        EquipmentSlot s = EquipmentSlot.byName(slot);
        living.setItemSlot(s, new ItemStack(item(id)));
        if (living instanceof Mob mob) mob.setDropChance(s, (float) dropChance);
    }

    public static boolean isWearing(Entity entity, String slot, String id) {
        return entity instanceof LivingEntity living && isItem(living.getItemBySlot(EquipmentSlot.byName(slot)), id);
    }

    public static void name(ModContext ctx, Entity entity, String text) {
        if (ctx.level.isClientSide() || entity == null) return;
        entity.setCustomName(Component.literal(format(ctx, text)));
        entity.setCustomNameVisible(true);
    }

    public static void ride(ModContext ctx, Entity rider, Entity mount) {
        if (!ctx.level.isClientSide() && rider != null && mount != null && rider != mount) rider.startRiding(mount, true);
    }

    public static void setTarget(ModContext ctx, Entity mob, Entity target) {
        if (mob instanceof Mob m && target instanceof LivingEntity living && mob != target) m.setTarget(living);
    }

    public static void breakBlock(ModContext ctx, int dx, int dy, int dz, boolean drop) {
        if (!ctx.level.isClientSide()) ctx.level.destroyBlock(ctx.pos.offset(dx, dy, dz), drop);
    }

    /** Fait apparaître des entités comme naturellement (les créatures reçoivent leur équipement) */
    public static java.util.List<Entity> summon(ModContext ctx, String id, int count, double dx, double dy, double dz) {
        java.util.List<Entity> out = new java.util.ArrayList<>();
        if (!(ctx.level instanceof ServerLevel level)) return out;
        EntityType<?> type = BuiltInRegistries.ENTITY_TYPE.get(rl(id));
        BlockPos at = BlockPos.containing(ctx.pos.getX() + 0.5 + dx, ctx.pos.getY() + dy, ctx.pos.getZ() + 0.5 + dz);
        for (int i = 0; i < count; i++) {
            Entity e = type.spawn(level, at, MobSpawnType.EVENT);
            if (e != null) out.add(e);
        }
        return out;
    }

    public static java.util.List<Entity> entitiesNear(ModContext ctx, String id, int radius) {
        Vec3 c = ctx.entity != null ? ctx.entity.position() : Vec3.atCenterOf(ctx.pos);
        double r2 = (double) radius * radius;
        return ctx.level.getEntities((Entity) null, AABB.ofSize(c, radius * 2.0, radius * 2.0, radius * 2.0),
                e -> e != ctx.entity && e.isAlive() && e.distanceToSqr(c) <= r2 && isEntity(e, id));
    }

    /** L'entité vivante la plus proche de ce type (identifiant, #tag ou « * »), ou null */
    public static Entity nearest(ModContext ctx, String id, int radius) {
        Vec3 c = ctx.entity != null ? ctx.entity.position() : Vec3.atCenterOf(ctx.pos);
        Entity best = null;
        double bestDist = Double.MAX_VALUE;
        for (Entity e : entitiesNear(ctx, id, radius)) {
            if (!(e instanceof LivingEntity)) continue;
            double d = e.distanceToSqr(c);
            if (d < bestDist) { bestDist = d; best = e; }
        }
        return best;
    }

    public static java.util.List<Player> allPlayers(ModContext ctx) {
        if (ctx.level instanceof ServerLevel level) return new java.util.ArrayList<>(level.getServer().getPlayerList().getPlayers());
        return new java.util.ArrayList<>(ctx.level.players());
    }

    public static void log(ModContext ctx, String text) {
        org.slf4j.LoggerFactory.getLogger(${MAIN}.MODID).info(format(ctx, text));
    }

    /** Équipement et compagnons d'une créature à son apparition (une seule fois) */
    public static boolean firstSpawn(Entity entity) {
        if (entity.getTags().contains("mcm_init")) return false;
        entity.addTag("mcm_init");
        return true;
    }

    public static boolean firstSeen(Entity entity) {
        if (entity.getTags().contains("mcm_seen")) return false;
        entity.addTag("mcm_seen");
        return true;
    }

    public static void companion(ModContext ctx, Entity owner, String id, int min, int max, double percent, String mode) {
        if (!(ctx.level instanceof ServerLevel) || owner == null || owner.getTags().contains("mcm_companion") || !chance(percent)) return;
        int count = randInt(Math.max(0, min), Math.max(min, max));
        for (int i = 0; i < count; i++) {
            for (Entity e : summon(ctx.with(owner, null), id, 1, RANDOM.nextDouble() * 2.0 - 1.0, 0.0, RANDOM.nextDouble() * 2.0 - 1.0)) {
                e.addTag("mcm_companion");
                if (mode.equals("rider") && i == 0) e.startRiding(owner, true);
                else if (mode.equals("mount") && i == 0) owner.startRiding(e, true);
            }
        }
    }

    public static String format(ModContext ctx, String text) {
        String name = ctx.player != null ? ctx.player.getName().getString() : ctx.entity != null ? ctx.entity.getName().getString() : "";
        String out = text.replace("{player}", name)
                .replace("{x}", String.valueOf(ctx.pos.getX()))
                .replace("{y}", String.valueOf(ctx.pos.getY()))
                .replace("{z}", String.valueOf(ctx.pos.getZ()))
                .replace("{value}", fmt(ctx.value))
                .replace("{text}", ctx.text)
                .replace("{entity}", ctx.entity != null ? ctx.entity.getName().getString() : "")
                .replace("{target}", ctx.target != null ? ctx.target.getName().getString() : "");
        if (out.indexOf('{') >= 0) for (Map.Entry<String, Double> v : ctx.vars().entrySet()) out = out.replace("{" + v.getKey() + "}", fmt(v.getValue()));
        return out;
    }

    public static void command(ModContext ctx, Entity as, String cmd) {
        if (!(ctx.level instanceof ServerLevel level)) return;
        MinecraftServer server = level.getServer();
        CommandSourceStack source = server.createCommandSourceStack().withLevel(level).withPermission(4).withSuppressedOutput();
        source = as != null ? source.withEntity(as).withPosition(as.position()) : source.withPosition(Vec3.atCenterOf(ctx.pos));
        server.getCommands().performPrefixedCommand(source, format(ctx, cmd));
    }

    public static void message(ModContext ctx, Entity to, String text) {
        if (ctx.level.isClientSide()) return;
        if (to instanceof Player player) player.sendSystemMessage(Component.literal(format(ctx, text)));
    }

    public static void broadcast(ModContext ctx, String text) {
        if (ctx.level instanceof ServerLevel level) {
            level.getServer().getPlayerList().broadcastSystemMessage(Component.literal(format(ctx, text)), false);
        }
    }

    public static void give(ModContext ctx, Entity to, String id, int count) {
        if (ctx.level.isClientSide() || !(to instanceof Player player)) return;
        ItemStack stack = new ItemStack(item(id), count);
        if (!player.getInventory().add(stack)) player.drop(stack, false);
    }

    public static void effect(ModContext ctx, Entity to, String id, int seconds, int amplifier) {
        if (to != null) command(ctx, to, "effect give @s " + id + " " + seconds + " " + amplifier);
    }

    public static void heal(ModContext ctx, Entity to, float amount) {
        if (!ctx.level.isClientSide() && to instanceof LivingEntity living) living.heal(amount);
    }

    public static void damage(ModContext ctx, Entity to, float amount) {
        if (to != null && amount > 0) command(ctx, to, "damage @s " + amount);
    }

    public static void ignite(ModContext ctx, Entity to, int seconds) {
        if (!ctx.level.isClientSide() && to != null) ${A.igniteCall('to', 'seconds')};
    }

    public static void push(ModContext ctx, Entity to, double x, double y, double z) {
        if (ctx.level.isClientSide() || to == null) return;
        to.setDeltaMovement(to.getDeltaMovement().add(x, y, z));
        to.hurtMarked = true;
    }

    public static void launch(ModContext ctx, Entity to, double power) {
        if (to == null) return;
        Vec3 look = to.getLookAngle();
        push(ctx, to, look.x * power, look.y * power + 0.2, look.z * power);
    }

    public static void freeze(ModContext ctx, Entity to) {
        if (ctx.level.isClientSide() || to == null) return;
        to.setDeltaMovement(Vec3.ZERO);
        to.hurtMarked = true;
    }

    public static void gravity(ModContext ctx, Entity to, boolean enabled) {
        if (!ctx.level.isClientSide() && to != null) to.setNoGravity(!enabled);
    }

    public static void explode(ModContext ctx, float power, boolean fire) {
        if (ctx.level.isClientSide()) return;
        ctx.level.explode(null, ctx.pos.getX() + 0.5, ctx.pos.getY() + 0.5, ctx.pos.getZ() + 0.5, power, fire, Level.ExplosionInteraction.TNT);
    }

    public static void setBlock(ModContext ctx, String id, int dx, int dy, int dz) {
        if (ctx.level.isClientSide()) return;
        ctx.level.setBlockAndUpdate(ctx.pos.offset(dx, dy, dz), block(id).defaultBlockState());
    }

    public static void openMenu(ModContext ctx, String id) {
        ${hasMenus ? `if (ctx.level.isClientSide()) ${PKG}.client.ModScreens.open(id);` : '// Aucun menu dans ce mod'}
    }

    public static boolean isTouching(Entity entity, String id) {
        if (entity == null) return false;
        return entity.level().getBlockStatesIfLoaded(entity.getBoundingBox().inflate(0.05)).anyMatch(state -> isBlock(state, id));
    }

    public static boolean isStandingOn(Entity entity, String id) {
        return entity != null && isBlock(entity.level().getBlockState(BlockPos.containing(entity.getX(), entity.getY() - 0.2, entity.getZ())), id);
    }

    public static boolean isBlockNear(ModContext ctx, String id, int radius) {
        BlockPos center = ctx.entity != null ? ctx.entity.blockPosition() : ctx.pos;
        for (BlockPos p : BlockPos.betweenClosed(center.offset(-radius, -radius, -radius), center.offset(radius, radius, radius))) {
            if (isBlock(ctx.level.getBlockState(p), id)) return true;
        }
        return false;
    }

    public static boolean hasEffect(Entity entity, String id) {
        ${A.v121
          ? 'return entity instanceof LivingEntity living && BuiltInRegistries.MOB_EFFECT.getHolder(rl(id)).map(living::hasEffect).orElse(false);'
          : 'return entity instanceof LivingEntity living && living.hasEffect(BuiltInRegistries.MOB_EFFECT.get(rl(id)));'}
    }

    public static boolean inBiome(ModContext ctx, String id) {
        var biome = ctx.level.getBiome(ctx.entity != null ? ctx.entity.blockPosition() : ctx.pos);
        if (id.startsWith("#")) return biome.is(TagKey.create(Registries.BIOME, rl(id.substring(1))));
        return biome.is(rl(id));
    }

    public static void glow(ModContext ctx, Entity entity, boolean on) {
        if (!ctx.level.isClientSide() && entity != null) entity.setGlowingTag(on);
    }

    // ---- Mémoire : sur une entité (sauvegardée avec elle) ou sur le monde (jusqu'au redémarrage)
    private static final Map<String, Double> WORLD_MEMORY = new HashMap<>();

    public static double memGet(ModContext ctx, Entity entity, String name) {
        if (entity == null) return WORLD_MEMORY.getOrDefault(name, 0.0);
        return persistentData(entity).getDouble("mcm_" + name);
    }

    public static void memSet(ModContext ctx, Entity entity, String name, double value) {
        if (ctx.level.isClientSide()) return;
        if (entity == null) WORLD_MEMORY.put(name, value);
        else persistentData(entity).putDouble("mcm_" + name, value);
    }

    public static CompoundTag persistentData(Entity entity) {
        return ${A.persistentData('entity')};
    }

    public static boolean chance(double percent) {
        return RANDOM.nextDouble() * 100.0 < percent;
    }

    public static int randInt(int min, int max) {
        if (max < min) { int t = min; min = max; max = t; }
        return min + RANDOM.nextInt(max - min + 1);
    }

    public static boolean isSneaking(Entity entity) {
        return entity != null && entity.isShiftKeyDown();
    }

    public static boolean isHolding(Entity entity, String id) {
        return entity instanceof LivingEntity living && isItem(living.getMainHandItem(), id);
    }

    public static double health(Entity entity) {
        return entity instanceof LivingEntity living ? living.getHealth() : 0.0;
    }
}
`);

  // ------------------------------------------------------------------ Blocs
  for (const { el, reg, texture, ore, machine } of allBlocks) {
    const d = el.data;
    const cls = pascal(reg) + 'Block';
    const hats = compileWorkspace(el.workspace, '            ');
    const [mapColor, sound] = MATERIAL[d.material] || MATERIAL.stone;
    const overrides: string[] = [];
    const use = codeFor(hats, 'ev_block_use');
    if (use && !machine) {
      overrides.push(A.v121
        ? `    @Override
    protected InteractionResult useWithoutItem(BlockState state, Level level, BlockPos pos, Player player, BlockHitResult hit) {
        ModContext ctx = ModContext.of(level, pos, player, player);
        {
${use}        }
        return InteractionResult.sidedSuccess(level.isClientSide());
    }`
        : `    @Override
    @SuppressWarnings("deprecation")
    public InteractionResult use(BlockState state, Level level, BlockPos pos, Player player, InteractionHand hand, BlockHitResult hit) {
        ModContext ctx = ModContext.of(level, pos, player, player);
        {
${use}        }
        return InteractionResult.sidedSuccess(level.isClientSide());
    }`);
    }
    const step = codeFor(hats, 'ev_block_step');
    if (step) overrides.push(`    @Override
    public void stepOn(Level level, BlockPos pos, BlockState state, Entity entity) {
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, entity, entity instanceof Player p ? p : null);
${step}        }
        super.stepOn(level, pos, state, entity);
    }`);
    const brk = codeFor(hats, 'ev_block_break');
    if (brk) overrides.push(A.v121
      ? `    @Override
    public BlockState playerWillDestroy(Level level, BlockPos pos, BlockState state, Player player) {
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, player, player);
${brk}        }
        return super.playerWillDestroy(level, pos, state, player);
    }`
      : `    @Override
    public void playerWillDestroy(Level level, BlockPos pos, BlockState state, Player player) {
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, player, player);
${brk}        }
        super.playerWillDestroy(level, pos, state, player);
    }`);
    const place = codeFor(hats, 'ev_block_place');
    if (place) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void onPlace(BlockState state, Level level, BlockPos pos, BlockState oldState, boolean movedByPiston) {
        super.onPlace(state, level, pos, oldState, movedByPiston);
        if (!level.isClientSide() && !oldState.is(state.getBlock())) {
            ModContext ctx = ModContext.of(level, pos, null, null);
${place}        }
    }`);
    const attack = codeFor(hats, 'ev_block_attack');
    if (attack) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void attack(BlockState state, Level level, BlockPos pos, Player player) {
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, player, player);
${attack}        }
        super.attack(state, level, pos, player);
    }`);
    const inside = codeFor(hats, 'ev_block_inside');
    if (inside) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void entityInside(BlockState state, Level level, BlockPos pos, Entity entity) {
        super.entityInside(state, level, pos, entity);
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, entity, entity instanceof Player p ? p : null);
${inside}        }
    }`);
    const projectile = codeFor(hats, 'ev_block_projectile');
    if (projectile) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void onProjectileHit(Level level, BlockState state, BlockHitResult hit, net.minecraft.world.entity.projectile.Projectile projectile) {
        super.onProjectileHit(level, state, hit, projectile);
        if (!level.isClientSide()) {
            Entity owner = projectile.getOwner();
            ModContext ctx = ModContext.of(level, hit.getBlockPos(), projectile, owner instanceof Player p ? p : null, owner);
${projectile}        }
    }`);
    const neighbor = codeFor(hats, 'ev_block_neighbor');
    if (neighbor) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void neighborChanged(BlockState state, Level level, BlockPos pos, Block block, BlockPos fromPos, boolean moving) {
        super.neighborChanged(state, level, pos, block, fromPos, moving);
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, null, null);
${neighbor}        }
    }`);
    const tick = codeFor(hats, 'ev_block_tick');
    if (tick) overrides.push(`    @Override
    @SuppressWarnings("deprecation")
    public void randomTick(BlockState state, ServerLevel level, BlockPos pos, RandomSource random) {
        ModContext ctx = ModContext.of(level, pos, null, null);
${tick}    }`);
    if (d.bounce > 0) overrides.push(`    @Override
    public void updateEntityAfterFallOn(BlockGetter level, Entity entity) {
        if (entity.isSuppressingBounce()) {
            super.updateEntityAfterFallOn(level, entity);
            return;
        }
        Vec3 motion = entity.getDeltaMovement();
        if (motion.y < 0.0) {
            double factor = entity instanceof LivingEntity ? 1.0 : 0.8;
            entity.setDeltaMovement(motion.x, -motion.y * ${d1(d.bounce)} * factor, motion.z);
        }
    }`);
    const fallOn = codeFor(hats, 'ev_block_fall_on');
    const fallPhysics = d.fallDamageMultiplier !== 1 || d.bounce > 0;
    if (fallPhysics || fallOn) overrides.push(`    @Override
    public void fallOn(Level level, BlockState state, BlockPos pos, Entity entity, float fallDistance) {
${fallOn ? `        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, entity, entity instanceof Player p ? p : null).withValue(fallDistance);
${fallOn}        }
` : ''}${fallPhysics ? `        entity.causeFallDamage(fallDistance, ${f1(d.bounce > 0 && d.fallDamageMultiplier === 1 ? 0 : d.fallDamageMultiplier)}, level.damageSources().fall());` : '        super.fallOn(level, state, pos, entity, fallDistance);'}
    }`);
    const anim = !reg.startsWith('deepslate_') ? blockAnimateTick(el.effects, !!machine) : null;
    if (anim) overrides.push(anim);

    if (machine) {
      const md = el.data as unknown as MachineData;
      const out = machineFiles({ A, PKG, MOD, MAIN, el: el as unknown as ModElement<MachineData>, reg, cls: pascal(reg), CONST: CONST(reg), overrides, useCode: use, craftCode: codeFor(hats, 'ev_machine_craft') });
      out.files.forEach((f) => java(f.path, f.content));
      machineOut.push(out);
      const ma = machineAssets(MOD, reg);
      add(`${assets}/blockstates/${reg}.json`, json(ma.blockstate));
      add(`${assets}/models/block/${reg}.json`, json(ma.model));
      add(`${assets}/models/block/${reg}_on.json`, json(ma.modelOn));
      add(`${assets}/models/item/${reg}.json`, json({ parent: `${MOD}:block/${reg}` }));
      const tex: [string, string | undefined, string][] = [
        ['', texture, 'texture'], ['_top', md.topTexture || texture, 'topTexture'],
        ['_front', md.frontTexture || texture, 'frontTexture'], ['_front_on', md.frontActiveTexture || md.frontTexture || texture, 'frontActiveTexture'],
        ['_bottom', md.bottomTexture || md.topTexture || texture, 'bottomTexture'], ['_back', md.backTexture || texture, 'backTexture'],
        ['_left', md.leftTexture || texture, 'leftTexture'], ['_right', md.rightTexture || texture, 'rightTexture'],
      ];
      if (md.layout?.background) add(`${assets}/textures/gui/${reg}.png`, b64(md.layout.background), 'base64');
      for (const [suffix, t, key] of tex) {
        add(`${assets}/textures/block/${reg}${suffix}.png`, b64(t), 'base64');
        texMeta(`${assets}/textures/block/${reg}${suffix}.png`, b64(t), el.anim?.[key] || el.anim?.texture);
      }
      lang[`block.${MOD}.${reg}`] = el.name;
      lang[`container.${MOD}.${reg}`] = md.title || el.name;
      add(`${data}/${A.data.lootDir}/blocks/${reg}.json`, json({ type: 'minecraft:block', pools: [{ rolls: 1, bonus_rolls: 0, entries: [{ type: 'minecraft:item', name: `${MOD}:${reg}` }], conditions: [{ condition: 'minecraft:survives_explosion' }] }] }));
      continue;
    }

    java(`block/${cls}.java`, `package ${PKG}.block;

import ${PKG}.ModActions;
import ${PKG}.ModCards;
import ${PKG}.ModContext;
import ${PKG}.ModEffects;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/** ${cmt(el.name)} — généré par MC Mod Creator */
public class ${cls} extends Block {
    public ${cls}(BlockBehaviour.Properties properties) {
        super(properties);
    }
${overrides.length ? '\n' + overrides.join('\n\n') + '\n' : ''}}
`);

    // assets
    const transparent = d.transparent || d.material === 'glass';
    add(`${assets}/blockstates/${reg}.json`, json({ variants: { '': { model: `${MOD}:block/${reg}` } } }));
    add(`${assets}/models/block/${reg}.json`, json({ parent: 'minecraft:block/cube_all', ...(transparent ? { render_type: 'minecraft:cutout' } : {}), textures: { all: `${MOD}:block/${reg}` } }));
    add(`${assets}/models/item/${reg}.json`, json({ parent: `${MOD}:block/${reg}` }));
    add(`${assets}/textures/block/${reg}.png`, b64(texture), 'base64');
    if (!reg.startsWith('deepslate_')) texMeta(`${assets}/textures/block/${reg}.png`, b64(texture), el.anim?.texture);
    lang[`block.${MOD}.${reg}`] = reg.startsWith('deepslate_') && ore ? `${el.name} (Deepslate)` : el.name;

    // loot table
    const entry: any = { type: 'minecraft:item', name: d.drops === 'item' ? d.dropItem : `${MOD}:${reg}` };
    if (d.drops === 'item') {
      entry.functions = [
        ...(d.dropMin !== 1 || d.dropMax !== 1 ? [{ function: 'minecraft:set_count', count: { type: 'minecraft:uniform', min: d.dropMin, max: d.dropMax } }] : []),
        { function: 'minecraft:apply_bonus', enchantment: 'minecraft:fortune', formula: 'minecraft:ore_drops' },
        { function: 'minecraft:explosion_decay' },
      ];
    }
    const lootEl = d.drops === 'loot' ? loots.find((l) => l.registryName === d.lootTable) : undefined;
    if (lootEl) {
      add(`${data}/${A.data.lootDir}/blocks/${reg}.json`, json({ type: 'minecraft:block', pools: lootPools(lootEl.data) }));
    } else if (d.drops === 'loot') {
      warnings.push(`« ${el.name} » doit donner une table de butin, mais aucune n’est choisie.`);
    } else if (d.drops === 'self' || d.drops === 'item') {
      add(`${data}/${A.data.lootDir}/blocks/${reg}.json`, json({
        type: 'minecraft:block',
        pools: [{ rolls: 1, bonus_rolls: 0, entries: [entry], ...(d.drops === 'self' ? { conditions: [{ condition: 'minecraft:survives_explosion' }] } : {}) }],
      }));
    }
  }

  // Tags d'outils
  const toolTags: Record<string, string[]> = {};
  const tagAdd = (tag: string, id: string) => (toolTags[tag] ||= []).push(id);
  for (const { el, reg } of allBlocks) {
    if (el.data.tool !== 'none') tagAdd(`mineable/${el.data.tool}`, `${MOD}:${reg}`);
    if (el.data.requiresTool && el.data.toolTier !== 'wood') tagAdd(`needs_${el.data.toolTier}_tool`, `${MOD}:${reg}`);
  }
  for (const [tag, values] of Object.entries(toolTags)) {
    add(`src/main/resources/data/minecraft/tags/${A.data.blockTagDir}/${tag}.json`, json({ replace: false, values }));
  }

  // ModBlocks
  const blockProps = (d: BlockData) => {
    const [mapColor, sound] = MATERIAL[d.material] || MATERIAL.stone;
    let s = `BlockBehaviour.Properties.of().mapColor(MapColor.${mapColor}).strength(${f1(d.hardness)}, ${f1(d.resistance)}).sound(SoundType.${sound})`;
    const md = d as unknown as MachineData;
    const isMachine = machines.some((m) => m.data === (d as unknown));
    if (isMachine && md.activeLight > 0) s += `.lightLevel(state -> state.getValue(BlockStateProperties.LIT) ? ${Math.min(15, Math.round(md.activeLight))} : 0)`;
    else if (d.lightLevel > 0) s += `.lightLevel(state -> ${Math.min(15, Math.round(d.lightLevel))})`;
    if (d.requiresTool) s += '.requiresCorrectToolForDrops()';
    if (d.transparent || d.material === 'glass') s += '.noOcclusion()';
    if (d.noCollision) s += '.noCollission()';
    if (d.friction !== 0.6) s += `.friction(${f1(d.friction)})`;
    if (d.speedFactor !== 1) s += `.speedFactor(${f1(d.speedFactor)})`;
    if (d.jumpFactor !== 1) s += `.jumpFactor(${f1(d.jumpFactor)})`;
    if (d.randomTick || (allBlocksHasTick(d))) s += '.randomTicks()';
    if (d.drops === 'nothing') s += '.noLootTable()';
    return s;
  };
  function allBlocksHasTick(d: BlockData) {
    const el = allBlocks.find((b) => b.el.data === d)?.el;
    return !!el && compileWorkspace(el.workspace).some((h) => h.type === 'ev_block_tick');
  }
  if (allBlocks.length) {
    java('ModBlocks.java', `package ${PKG};

${allBlocks.map(({ reg }) => `import ${PKG}.block.${pascal(reg)}Block;`).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.material.MapColor;
import ${A.imp.deferredRegister};
${holderImport}

public final class ModBlocks {
    public static final DeferredRegister<Block> BLOCKS = DeferredRegister.create(Registries.BLOCK, ${MAIN}.MODID);

${allBlocks.map(({ el, reg }) => `    public static final ${H('Block', 'Block')} ${CONST(reg)} = BLOCKS.register("${reg}",
            () -> new ${pascal(reg)}Block(${blockProps(el.data)}));`).join('\n\n')}

    private ModBlocks() {}
}
`);
  }

  if (machineOut.length) {
    java('ModBlockEntities.java', `package ${PKG};

${machineOut.map((m) => m.imports.be).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.level.block.entity.BlockEntityType;
import ${A.imp.deferredRegister};
${holderImport}

public final class ModBlockEntities {
    public static final DeferredRegister<BlockEntityType<?>> BLOCK_ENTITIES = DeferredRegister.create(Registries.BLOCK_ENTITY_TYPE, ${MAIN}.MODID);

${machineOut.map((m) => m.blockEntityEntry).join('\n\n')}

    private ModBlockEntities() {}
}
`);
    java('ModMenus.java', `package ${PKG};

${machineOut.map((m) => m.imports.menu).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.flag.FeatureFlags;
import net.minecraft.world.inventory.MenuType;
import ${A.imp.deferredRegister};
${holderImport}

public final class ModMenus {
    public static final DeferredRegister<MenuType<?>> MENUS = DeferredRegister.create(Registries.MENU, ${MAIN}.MODID);

${machineOut.map((m) => m.menuEntry).join('\n\n')}

    private ModMenus() {}
}
`);
  }

  // ------------------------------------------------------------------ Objets
  const tiers: Record<string, string> = { wood: 'WOOD', stone: 'STONE', iron: 'IRON', gold: 'GOLD', diamond: 'DIAMOND', netherite: 'NETHERITE' };
  const itemEntries: string[] = [];
  const tabEntries: string[] = [];
  const itemImports = new Set<string>();
  for (const { reg } of allBlocks) {
    itemEntries.push(`    public static final ${H('Item', 'Item')} ${CONST(reg)} = ITEMS.register("${reg}", () -> new BlockItem(ModBlocks.${CONST(reg)}.get(), new Item.Properties()));`);
    tabEntries.push(CONST(reg));
  }
  for (const el of items) {
    const d = el.data;
    const reg = el.registryName;
    const cls = pascal(reg) + 'Item';
    itemImports.add(`import ${PKG}.item.${cls};`);
    let props = 'new Item.Properties()';
    if (d.kind !== 'sword') props += `.stacksTo(${Math.max(1, Math.min(99, d.maxStack || 64))})`;
    if (d.fireResistant) props += '.fireResistant()';
    if (d.kind === 'food') props += `.food(new FoodProperties.Builder().nutrition(${Math.round(d.nutrition)}).${A.saturation}(${f1(d.saturation)})${d.alwaysEdible ? `.${A.alwaysEat}()` : ''}.build())`;
    itemEntries.push(`    public static final ${H('Item', 'Item')} ${CONST(reg)} = ITEMS.register("${reg}", () -> new ${cls}(${props}));`);
    tabEntries.push(CONST(reg));
    lang[`item.${MOD}.${reg}`] = el.name;
    add(`${assets}/models/item/${reg}.json`, json({ parent: d.kind === 'sword' ? 'minecraft:item/handheld' : 'minecraft:item/generated', textures: { layer0: `${MOD}:item/${reg}` } }));
    add(`${assets}/textures/item/${reg}.png`, b64(el.texture), 'base64');
    texMeta(`${assets}/textures/item/${reg}.png`, b64(el.texture), el.anim?.texture);

    const hats = compileWorkspace(el.workspace, '        ');
    const ov: string[] = [];
    const use = codeFor(hats, 'ev_item_use');
    if (use) ov.push(`    @Override
    public InteractionResultHolder<ItemStack> use(Level level, Player player, InteractionHand hand) {
        ModContext ctx = ModContext.of(level, player.blockPosition(), player, player);
${use}        ${d.kind === 'food' ? 'return super.use(level, player, hand);' : 'return InteractionResultHolder.sidedSuccess(player.getItemInHand(hand), level.isClientSide());'}
    }`);
    const hit = codeFor(hats, 'ev_item_hit');
    if (hit) ov.push(`    @Override
    public boolean hurtEnemy(ItemStack stack, LivingEntity target, LivingEntity attacker) {
        ModContext ctx = ModContext.of(attacker.level(), target.blockPosition(), target, attacker instanceof Player p ? p : null, attacker);
${hit}        return super.hurtEnemy(stack, target, attacker);
    }`);
    const eaten = codeFor(hats, 'ev_item_eaten');
    if (eaten) ov.push(`    @Override
    public ItemStack finishUsingItem(ItemStack stack, Level level, LivingEntity entity) {
        ModContext ctx = ModContext.of(level, entity.blockPosition(), entity, entity instanceof Player p ? p : null);
${eaten}        return super.finishUsingItem(stack, level, entity);
    }`);
    const useOn = codeFor(hats, 'ev_item_use_on');
    if (useOn) ov.push(`    @Override
    public InteractionResult useOn(net.minecraft.world.item.context.UseOnContext context) {
        Level level = context.getLevel();
        Player player = context.getPlayer();
        ModContext ctx = ModContext.of(level, context.getClickedPos(), player, player);
${useOn}        return InteractionResult.sidedSuccess(level.isClientSide());
    }`);
    const mine = codeFor(hats, 'ev_item_mine');
    if (mine) ov.push(`    @Override
    public boolean mineBlock(ItemStack stack, Level level, net.minecraft.world.level.block.state.BlockState state, net.minecraft.core.BlockPos pos, LivingEntity miner) {
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, pos, miner, miner instanceof Player p ? p : null);
${mine}        }
        return super.mineBlock(stack, level, state, pos, miner);
    }`);
    const crafted = codeFor(hats, 'ev_item_crafted');
    if (crafted) ov.push(`    @Override
    public void onCraftedBy(ItemStack stack, Level level, Player player) {
        super.onCraftedBy(stack, level, player);
        if (!level.isClientSide()) {
            ModContext ctx = ModContext.of(level, player.blockPosition(), player, player).withValue(stack.getCount());
${crafted}        }
    }`);
    const tickHatsItem = hats.filter((h) => (h.type === 'ev_item_held' || h.type === 'ev_item_inventory') && h.code);
    const serverTick = tickHatsItem.map((h) => `            if (${h.type === 'ev_item_held' ? 'selected && ' : ''}entity.tickCount % ${Math.max(1, Math.round(Number(h.fields.EVERY) || 20))} == 0) {
                ModContext ctx = ModContext.of(level, entity.blockPosition(), entity, entity instanceof Player p ? p : null);
${h.code.replace(/^/gm, '        ')}            }
`).join('');
    const held = itemEffects(el.effects, serverTick);
    if (held) ov.push(held);
    if (d.glint) ov.push(`    @Override
    public boolean isFoil(ItemStack stack) {
        return true;
    }`);
    const isSword = d.kind === 'sword';
    const tier = `Tiers.${tiers[d.tier] || 'IRON'}`;
    const ctor = isSword
      ? (A.v121
        ? `        super(${tier}, properties.attributes(SwordItem.createAttributes(${tier}, ${Math.round(d.attackDamage)}, ${f1(d.attackSpeed)})));`
        : `        super(${tier}, ${Math.round(d.attackDamage)}, ${f1(d.attackSpeed)}, properties);`)
      : '        super(properties);';
    java(`item/${cls}.java`, `package ${PKG}.item;

import ${PKG}.ModActions;
import ${PKG}.ModContext;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.InteractionResultHolder;
import ${PKG}.ModCards;
import ${PKG}.ModEffects;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.SwordItem;
import net.minecraft.world.item.Tiers;
import net.minecraft.world.level.Level;

/** ${cmt(el.name)} — généré par MC Mod Creator */
public class ${cls} extends ${isSword ? 'SwordItem' : 'Item'} {
    public ${cls}(Item.Properties properties) {
${ctor}
    }
${ov.length ? '\n' + ov.join('\n\n') + '\n' : ''}}
`);
  }
  for (const el of mobs) {
    const reg = el.registryName + '_spawn_egg';
    itemEntries.push(`    public static final ${H('Item', 'Item')} ${CONST(reg)} = ITEMS.register("${reg}", () -> new ${A.spawnEggClass}(${A.spawnEggType(`ModEntities.${CONST(el.registryName)}`)}, ${hex(el.data.eggColor1)}, ${hex(el.data.eggColor2)}, new Item.Properties()));`);
    tabEntries.push(CONST(reg));
    lang[`item.${MOD}.${reg}`] = `Œuf d'apparition : ${el.name}`;
    add(`${assets}/models/item/${reg}.json`, json({ parent: 'minecraft:item/template_spawn_egg' }));
  }
  if (itemEntries.length) {
    java('ModItems.java', `package ${PKG};

${[...itemImports].join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.food.FoodProperties;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
${mobs.length ? `import ${A.imp.spawnEgg};\n` : ''}import ${A.imp.deferredRegister};
${holderImport}

public final class ModItems {
    public static final DeferredRegister<Item> ITEMS = DeferredRegister.create(Registries.ITEM, ${MAIN}.MODID);

${itemEntries.join('\n')}

    private ModItems() {}
}
`);
    java('ModTabs.java', `package ${PKG};

import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;
import ${A.imp.deferredRegister};
${holderImport}

public final class ModTabs {
    public static final DeferredRegister<CreativeModeTab> TABS = DeferredRegister.create(Registries.CREATIVE_MODE_TAB, ${MAIN}.MODID);

    public static final ${H('CreativeModeTab', 'CreativeModeTab')} MAIN = TABS.register("main", () -> ${A.tabBuilder}
            .title(Component.translatable("itemGroup.${MOD}"))
            .icon(() -> new ItemStack(ModItems.${tabEntries[0]}.get()))
            .displayItems((parameters, output) -> {
${tabEntries.map((c) => `                output.accept(ModItems.${c}.get());`).join('\n')}
            })
            .build());

    private ModTabs() {}
}
`);
  }

  // ------------------------------------------------------------------ Créatures
  const MODELS: Record<string, { renderer: string; model: string; layer: string; imports: string[] }> = {
    humanoid: { renderer: 'HumanoidMobRenderer', model: 'HumanoidModel', layer: 'ZOMBIE', imports: ['net.minecraft.client.renderer.entity.HumanoidMobRenderer', 'net.minecraft.client.model.HumanoidModel'] },
    pig: { renderer: 'MobRenderer', model: 'PigModel', layer: 'PIG', imports: ['net.minecraft.client.renderer.entity.MobRenderer', 'net.minecraft.client.model.PigModel'] },
    cow: { renderer: 'MobRenderer', model: 'CowModel', layer: 'COW', imports: ['net.minecraft.client.renderer.entity.MobRenderer', 'net.minecraft.client.model.CowModel'] },
  };
  /** Fabric : sélecteur de biomes (tag « #… » ou liste d'ids) */
  const biomeSelector = (spec: string) => {
    const v = String(spec || '#minecraft:is_overworld').trim();
    if (v.startsWith('#')) return `BiomeSelectors.tag(TagKey.create(Registries.BIOME, ModActions.rl(${JSON.stringify(v.slice(1))})))`;
    const ids = v.split(',').map((x) => x.trim()).filter(Boolean);
    return `BiomeSelectors.includeByKey(${ids.map((id) => `ResourceKey.create(Registries.BIOME, ModActions.rl(${JSON.stringify(id)}))`).join(', ')})`;
  };
  const fabricWorldgen: string[] = [];
  const categoryEnum: Record<string, string> = { creature: 'CREATURE', monster: 'MONSTER', ambient: 'AMBIENT', water_creature: 'WATER_CREATURE' };
  for (const el of mobs) {
    const d = el.data;
    const reg = el.registryName;
    const cls = pascal(reg) + 'Entity';
    const monster = d.category === 'monster';
    const base = monster ? 'Monster' : 'PathfinderMob';
    const g = d.goals;
    const goals: string[] = [];
    let prio = 0;
    if (g.float) goals.push(`this.goalSelector.addGoal(${prio++}, new FloatGoal(this));`);
    if (g.panic) goals.push(`this.goalSelector.addGoal(${prio++}, new PanicGoal(this, 1.4));`);
    if (g.meleeAttack) goals.push(`this.goalSelector.addGoal(${prio++}, new MeleeAttackGoal(this, 1.2, false));`);
    if (g.avoidPlayers) goals.push(`this.goalSelector.addGoal(${prio++}, new AvoidEntityGoal<>(this, Player.class, 8.0F, 1.0, 1.3));`);
    if (g.tempt) goals.push(`this.goalSelector.addGoal(${prio++}, new TemptGoal(this, 1.2, Ingredient.of(ModActions.item(${JSON.stringify(d.temptItem || 'minecraft:wheat')})), false));`);
    if (g.wander) goals.push(`this.goalSelector.addGoal(${prio++}, new WaterAvoidingRandomStrollGoal(this, 1.0));`);
    if (g.lookAtPlayer) goals.push(`this.goalSelector.addGoal(${prio++}, new LookAtPlayerGoal(this, Player.class, 8.0F));`);
    if (g.randomLook) goals.push(`this.goalSelector.addGoal(${prio++}, new RandomLookAroundGoal(this));`);
    if (g.meleeAttack) goals.push('this.targetSelector.addGoal(1, new HurtByTargetGoal(this));');
    if (g.targetPlayers) goals.push('this.targetSelector.addGoal(2, new NearestAttackableTargetGoal<>(this, Player.class, true));');
    if (g.targetPlayers && !g.meleeAttack) warnings.push(`${el.name} cible les joueurs sans « attaque au corps à corps » : il les suivra sans frapper.`);

    const hats = compileWorkspace(el.workspace, '            ');
    const ov: string[] = [];
    const tickHats = hats.filter((h) => h.type === 'ev_mob_tick');
    const fx = mobEffectsCode(el.effects);
    const glow = d.glowing ? '        if (!this.level().isClientSide() && !this.hasGlowingTag()) this.setGlowingTag(true);\n' : '';
    // Apparition : équipement (avec pourcentage), compagnons, événement « quand la créature apparaît »
    const spawnCode = codeFor(hats, 'ev_mob_spawn') || '';
    const equipBySlot = new Map<string, NonNullable<MobData['equipment']>>();
    for (const eq of (d.equipment || []).filter((x) => x.item)) equipBySlot.set(eq.slot, [...(equipBySlot.get(eq.slot) || []), eq]);
    const equipCode = [...equipBySlot.entries()].map(([slot, list]) => '            ' + list.map((eq) =>
      `if (ModActions.chance(${d1(eq.chance)})) ModActions.equip(ctx, this, ${JSON.stringify(eq.item)}, "${slot}", ${d1(Math.max(0, Math.min(1, eq.dropChance / 100)))});`).join(' else ') + '\n').join('');
    const companionCode = (d.companions || []).filter((c) => c.entity).map((c) =>
      `            ModActions.companion(ctx, this, ${JSON.stringify(c.entity)}, ${Math.max(0, Math.round(c.min))}, ${Math.max(0, Math.round(c.max))}, ${d1(c.chance)}, "${c.mode || 'near'}");\n`).join('');
    const init = equipCode || companionCode || spawnCode ? `        if (!this.level().isClientSide() && ModActions.firstSpawn(this)) {
            ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, null);
${equipCode}${companionCode}${spawnCode}        }
` : '';
    if (tickHats.length || fx || glow || init) ov.push(`    @Override
    public void tick() {
        super.tick();
${fx}${glow}${init}        if (${tickHats.length ? '!this.level().isClientSide()' : 'false'}) {
            ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, null);
${tickHats.map((h) => `            if (this.tickCount % ${Math.max(1, Math.round(Number(h.fields.EVERY) || 20))} == 0) {\n${h.code.replace(/^/gm, '    ')}            }\n`).join('')}        }
    }`);
    const hurt = codeFor(hats, 'ev_mob_hurt');
    if (hurt) ov.push(`    @Override
    public boolean hurt(DamageSource source, float amount) {
        boolean result = super.hurt(source, amount);
        if (result && !this.level().isClientSide()) {
            ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, source.getEntity() instanceof Player p ? p : null, source.getEntity()).withValue(amount);
${hurt}        }
        return result;
    }`);
    const death = codeFor(hats, 'ev_mob_death');
    if (death) ov.push(`    @Override
    public void die(DamageSource source) {
        super.die(source);
        if (!this.level().isClientSide()) {
            ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, source.getEntity() instanceof Player p ? p : null, source.getEntity());
${death}        }
    }`);
    const attackHat = codeFor(hats, 'ev_mob_attack');
    if (attackHat) ov.push(`    @Override
    public boolean doHurtTarget(Entity target) {
        boolean result = super.doHurtTarget(target);
        if (result && !this.level().isClientSide()) {
            ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, target instanceof Player p ? p : null, target);
${attackHat}        }
        return result;
    }`);
    const interact = codeFor(hats, 'ev_mob_interact');
    if (interact) ov.push(`    @Override
    protected InteractionResult mobInteract(Player player, InteractionHand hand) {
        ModContext ctx = ModContext.of(this.level(), this.blockPosition(), this, player, player);
        {
${interact}        }
        return InteractionResult.sidedSuccess(this.level().isClientSide());
    }`);

    java(`entity/${cls}.java`, `package ${PKG}.entity;

import ${PKG}.ModActions;
import ${PKG}.ModCards;
import ${PKG}.ModContext;
import ${PKG}.ModEffects;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.*;
import net.minecraft.world.entity.ai.goal.target.HurtByTargetGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.crafting.Ingredient;
import net.minecraft.world.level.Level;

/** ${cmt(el.name)} — généré par MC Mod Creator */
public class ${cls} extends ${base} {
    public ${cls}(EntityType<? extends ${cls}> type, Level level) {
        super(type, level);${d.noGravity ? '\n        this.setNoGravity(true);' : ''}${!A.v121 && d.stepHeight !== 0.6 ? `\n        this.setMaxUpStep(${f1(d.stepHeight)});` : ''}
    }

    public static AttributeSupplier.Builder createAttributes() {
        return ${monster ? 'Monster.createMonsterAttributes()' : 'Mob.createMobAttributes()'}
                .add(Attributes.MAX_HEALTH, ${d1(d.health)})
                .add(Attributes.MOVEMENT_SPEED, ${d1(d.speed)})
                .add(Attributes.ATTACK_DAMAGE, ${d1(d.attackDamage)})
                .add(Attributes.FOLLOW_RANGE, ${d1(d.followRange)})
                .add(Attributes.KNOCKBACK_RESISTANCE, ${d1(d.knockbackResistance)})${A.v121 ? `\n                .add(Attributes.STEP_HEIGHT, ${d1(d.stepHeight)})` : ''};
    }

    @Override
    protected void registerGoals() {
${goals.map((x) => '        ' + x).join('\n')}
    }
${ov.length ? '\n' + ov.join('\n\n') + '\n' : ''}}
`);

    const m = MODELS[d.baseModel] || MODELS.pig;
    const scale = Number((d as any).scale) || 1;
    java(`client/${pascal(reg)}Renderer.java`, `package ${PKG}.client;

import ${PKG}.ModActions;
import ${PKG}.entity.${cls};
import com.mojang.blaze3d.vertex.PoseStack;
${m.imports.map((i) => `import ${i};`).join('\n')}
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.resources.ResourceLocation;

public class ${pascal(reg)}Renderer extends ${m.renderer}<${cls}, ${m.model}<${cls}>> {
    private static final ResourceLocation TEXTURE = ModActions.rl("${MOD}:textures/entity/${reg}.png");

    public ${pascal(reg)}Renderer(EntityRendererProvider.Context context) {
        super(context, new ${m.model}<>(context.bakeLayer(ModelLayers.${m.layer})), ${f1(0.5 * scale)});${d.baseModel === 'humanoid' ? `
        this.addLayer(new net.minecraft.client.renderer.entity.layers.HumanoidArmorLayer<>(this,
                new HumanoidModel<>(context.bakeLayer(ModelLayers.ZOMBIE_INNER_ARMOR)),
                new HumanoidModel<>(context.bakeLayer(ModelLayers.ZOMBIE_OUTER_ARMOR)),
                context.getModelManager()));` : ''}
    }

    @Override
    public ResourceLocation getTextureLocation(${cls} entity) {
        return TEXTURE;
    }
${scale !== 1 ? `
    @Override
    protected void scale(${cls} entity, PoseStack poseStack, float partialTick) {
        poseStack.scale(${f1(scale)}, ${f1(scale)}, ${f1(scale)});
    }
` : ''}}
`);
    add(`${assets}/textures/entity/${reg}.png`, b64(el.texture), 'base64');
    lang[`entity.${MOD}.${reg}`] = el.name;
    const mobLoot = loots.find((l) => l.registryName === d.lootTable);
    if (mobLoot) add(`${data}/${A.data.lootDir}/entities/${reg}.json`, json({ type: 'minecraft:entity', pools: lootPools(mobLoot.data) }));

    if (d.spawnNaturally && A.fabric) {
      fabricWorldgen.push(`        BiomeModifications.addSpawn(${biomeSelector(d.spawnBiomes)}, MobCategory.${categoryEnum[d.category] || 'CREATURE'}, ModEntities.${CONST(reg)}.get(), ${Math.max(1, Math.round(d.spawnWeight))}, ${Math.max(1, Math.round(d.spawnMin))}, ${Math.max(1, Math.round(d.spawnMax))});`);
    } else if (d.spawnNaturally) {
      const biomesField = d.spawnBiomes.trim().startsWith('#') ? d.spawnBiomes.trim() : d.spawnBiomes.split(',').map((s) => s.trim()).filter(Boolean);
      add(`${data}/${A.data.biomeModifierDir}/spawn_${reg}.json`, json({
        type: `${A.data.biomeModifierNs}:add_spawns`,
        biomes: biomesField,
        spawners: { type: `${MOD}:${reg}`, weight: d.spawnWeight, minCount: d.spawnMin, maxCount: d.spawnMax },
      }));
    }
  }
  if (mobs.length && A.fabric) {
    java('ModEntities.java', `package ${PKG};

${mobs.map((el) => `import ${PKG}.entity.${pascal(el.registryName)}Entity;`).join('\n')}
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;
import net.minecraft.core.registries.Registries;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.SpawnPlacementTypes;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.level.levelgen.Heightmap;
import ${A.imp.deferredRegister};

public final class ModEntities {
    public static final DeferredRegister<EntityType<?>> ENTITIES = DeferredRegister.create(Registries.ENTITY_TYPE, ${MAIN}.MODID);

${mobs.map((el) => {
  const cls = pascal(el.registryName) + 'Entity';
  return `    public static final ${H('EntityType<?>', `EntityType<${cls}>`)} ${CONST(el.registryName)} = ENTITIES.register("${el.registryName}",
            () -> EntityType.Builder.of(${cls}::new, MobCategory.${categoryEnum[el.data.category] || 'CREATURE'})
                    .sized(${f1(el.data.width)}, ${f1(el.data.height)})${el.data.fireImmune ? '\n                    .fireImmune()' : ''}
                    .build("${el.registryName}"));`;
}).join('\n\n')}

    public static void registerAttributes() {
${mobs.map((el) => `        FabricDefaultAttributeRegistry.register(${CONST(el.registryName)}.get(), ${pascal(el.registryName)}Entity.createAttributes());`).join('\n')}
    }

    public static void registerSpawnPlacements() {
${mobs.map((el) => `        SpawnPlacements.register(${CONST(el.registryName)}.get(), SpawnPlacementTypes.ON_GROUND, Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, ${el.data.category === 'monster' ? 'Monster::checkMonsterSpawnRules' : 'Mob::checkMobSpawnRules'});`).join('\n')}
    }

    private ModEntities() {}
}
`);
  } else if (mobs.length) {
    const spawnEvent = A.neo
      ? { imp: ['net.neoforged.neoforge.event.entity.RegisterSpawnPlacementsEvent', 'net.minecraft.world.entity.SpawnPlacementTypes'], sig: 'RegisterSpawnPlacementsEvent event', type: 'SpawnPlacementTypes.ON_GROUND', op: 'RegisterSpawnPlacementsEvent.Operation.REPLACE' }
      : A.v121
        ? { imp: ['net.minecraftforge.event.entity.SpawnPlacementRegisterEvent', 'net.minecraft.world.entity.SpawnPlacementTypes'], sig: 'SpawnPlacementRegisterEvent event', type: 'SpawnPlacementTypes.ON_GROUND', op: 'SpawnPlacementRegisterEvent.Operation.REPLACE' }
        : { imp: ['net.minecraftforge.event.entity.SpawnPlacementRegisterEvent', 'net.minecraft.world.entity.SpawnPlacements'], sig: 'SpawnPlacementRegisterEvent event', type: 'SpawnPlacements.Type.ON_GROUND', op: 'SpawnPlacementRegisterEvent.Operation.REPLACE' };
    java('ModEntities.java', `package ${PKG};

${mobs.map((el) => `import ${PKG}.entity.${pascal(el.registryName)}Entity;`).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.level.levelgen.Heightmap;
${spawnEvent.imp.map((i) => `import ${i};`).join('\n')}
import ${A.imp.attributeEvent};
import ${A.imp.deferredRegister};
${holderImport}

public final class ModEntities {
    public static final DeferredRegister<EntityType<?>> ENTITIES = DeferredRegister.create(Registries.ENTITY_TYPE, ${MAIN}.MODID);

${mobs.map((el) => {
  const cls = pascal(el.registryName) + 'Entity';
  return `    public static final ${H('EntityType<?>', `EntityType<${cls}>`)} ${CONST(el.registryName)} = ENTITIES.register("${el.registryName}",
            () -> EntityType.Builder.of(${cls}::new, MobCategory.${categoryEnum[el.data.category] || 'CREATURE'})
                    .sized(${f1(el.data.width)}, ${f1(el.data.height)})${el.data.fireImmune ? '\n                    .fireImmune()' : ''}
                    .build("${el.registryName}"));`;
}).join('\n\n')}

    public static void registerAttributes(EntityAttributeCreationEvent event) {
${mobs.map((el) => `        event.put(${CONST(el.registryName)}.get(), ${pascal(el.registryName)}Entity.createAttributes().build());`).join('\n')}
    }

    public static void registerSpawnPlacements(${spawnEvent.sig}) {
${mobs.map((el) => `        event.register(${CONST(el.registryName)}.get(), ${spawnEvent.type}, Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, ${el.data.category === 'monster' ? 'Monster::checkMonsterSpawnRules' : 'Mob::checkMobSpawnRules'}, ${spawnEvent.op});`).join('\n')}
    }

    private ModEntities() {}
}
`);
  }

  // ------------------------------------------------------------------ Menus (écrans client)
  const keyMenus = menus.filter((m) => m.data.openWithKey);
  for (const el of menus) {
    const d = el.data;
    const cls = pascal(el.registryName) + 'Screen';
    const btns = d.widgets.filter((w) => w.kind === 'button') as Extract<MenuData['widgets'][number], { kind: 'button' }>[];
    const labels = d.widgets.filter((w) => w.kind === 'label') as Extract<MenuData['widgets'][number], { kind: 'label' }>[];
    const action = (b: (typeof btns)[number]) => {
      switch (b.action) {
        case 'close': return 'this.onClose();';
        case 'open_menu': return `ModScreens.open(${JSON.stringify(b.value)});`;
        case 'chat': return `if (this.minecraft != null && this.minecraft.player != null) this.minecraft.player.connection.sendChat(${JSON.stringify(b.value)});`;
        default: return `if (this.minecraft != null && this.minecraft.player != null) this.minecraft.player.connection.sendCommand(${JSON.stringify(String(b.value).replace(/^\//, ''))}); this.onClose();`;
      }
    };
    const panel = `        guiGraphics.fill(this.left, this.top, this.left + WIDTH, this.top + HEIGHT, ${hex('ff' + (d.background || '#c6c6c6').replace('#', '')).replace('0X', '0x')});
        guiGraphics.renderOutline(this.left, this.top, WIDTH, HEIGHT, 0xFF000000);`;
    java(`client/${cls}.java`, `package ${PKG}.client;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Menu « ${d.title} » — généré par MC Mod Creator */
public class ${cls} extends Screen {
    private static final int WIDTH = ${Math.round(d.width)};
    private static final int HEIGHT = ${Math.round(d.height)};
    private int left;
    private int top;

    public ${cls}() {
        super(Component.literal(${JSON.stringify(d.title)}));
    }

    @Override
    protected void init() {
        this.left = (this.width - WIDTH) / 2;
        this.top = (this.height - HEIGHT) / 2;
${btns.map((b) => `        this.addRenderableWidget(Button.builder(Component.literal(${JSON.stringify(b.text)}), button -> { ${action(b)} })
                .bounds(this.left + ${Math.round(b.x)}, this.top + ${Math.round(b.y)}, ${Math.round(b.w)}, ${Math.round(b.h)}).build());`).join('\n')}
    }
${A.v121 ? `
    @Override
    public void renderBackground(GuiGraphics guiGraphics, int mouseX, int mouseY, float partialTick) {
        super.renderBackground(guiGraphics, mouseX, mouseY, partialTick);
${panel}
    }

    @Override
    public void render(GuiGraphics guiGraphics, int mouseX, int mouseY, float partialTick) {
        super.render(guiGraphics, mouseX, mouseY, partialTick);
        this.renderLabels(guiGraphics);
    }
` : `
    @Override
    public void render(GuiGraphics guiGraphics, int mouseX, int mouseY, float partialTick) {
        this.renderBackground(guiGraphics);
${panel}
        super.render(guiGraphics, mouseX, mouseY, partialTick);
        this.renderLabels(guiGraphics);
    }
`}
    private void renderLabels(GuiGraphics guiGraphics) {
        guiGraphics.drawString(this.font, this.title, this.left + 8, this.top + 6, 0x404040, false);
${labels.map((l) => `        guiGraphics.drawString(this.font, ${JSON.stringify(l.text)}, this.left + ${Math.round(l.x)}, this.top + ${Math.round(l.y)}, ${hex(l.color)}, false);`).join('\n')}
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }
}
`);
  }
  if (hasMenus) {
    java('client/ModScreens.java', `package ${PKG}.client;

import net.minecraft.client.Minecraft;

public final class ModScreens {
    public static void open(String id) {
        Minecraft minecraft = Minecraft.getInstance();
        switch (id) {
${menus.map((m) => `            case "${m.registryName}" -> minecraft.setScreen(new ${pascal(m.registryName)}Screen());`).join('\n')}
            default -> { }
        }
    }

    private ModScreens() {}
}
`);
    for (const m of keyMenus) lang[`key.${MOD}.${m.registryName}`] = `Ouvrir : ${m.name}`;
    if (keyMenus.length) lang[`key.categories.${MOD}`] = p.name;
  }

  if (hasClient && A.fabric) {
    java('client/ModClientSetup.java', `package ${PKG}.client;

${mobs.length ? `import ${PKG}.ModEntities;\n` : ''}${machineOut.length ? `import ${PKG}.ModMenus;\n` : ''}import com.mojang.blaze3d.platform.InputConstants;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.EntityRendererRegistry;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.gui.screens.MenuScreens;
import org.lwjgl.glfw.GLFW;

/** Partie « client » du mod (rendu, touches, écrans). Généré par MC Mod Creator. */
public final class ModClientSetup implements ClientModInitializer {
${keyMenus.map((m) => `    public static final KeyMapping KEY_${CONST(m.registryName)} = new KeyMapping("key.${MOD}.${m.registryName}", InputConstants.Type.KEYSYM, GLFW.GLFW_KEY_${(m.data.key || 'M').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'M'}, "key.categories.${MOD}");`).join('\n')}

    @Override
    public void onInitializeClient() {
${mobs.map((el) => `        EntityRendererRegistry.register(ModEntities.${CONST(el.registryName)}.get(), ${pascal(el.registryName)}Renderer::new);`).join('\n')}
${machineOut.map((m) => m.screenRegistration).join('\n')}
${keyMenus.map((m) => `        KeyBindingHelper.registerKeyBinding(KEY_${CONST(m.registryName)});`).join('\n')}
${keyMenus.length ? `        ClientTickEvents.END_CLIENT_TICK.register(client -> {
${keyMenus.map((m) => `            while (KEY_${CONST(m.registryName)}.consumeClick()) ModScreens.open("${m.registryName}");`).join('\n')}
        });` : ''}
    }
}
`);
  } else if (hasClient) {
    java('client/ModClientSetup.java', `package ${PKG}.client;

import ${PKG}.${MAIN};
${mobs.length ? `import ${PKG}.ModEntities;\n` : ''}import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import org.lwjgl.glfw.GLFW;
import ${A.imp.dist};
import ${A.imp.subscribe};
${A.subscriberImports.map((i) => `import ${i};`).join('\n')}
import ${A.imp.renderersEvent};
import ${A.imp.keyMappingsEvent};
${machineOut.length ? (A.neo ? 'import net.neoforged.neoforge.client.event.RegisterMenuScreensEvent;\n' : 'import net.minecraft.client.gui.screens.MenuScreens;\nimport net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;\n') + `import ${PKG}.ModMenus;\n` : ''}
${A.subscriberAnnotation(MAIN, 'MOD', true)}
public final class ModClientSetup {
${keyMenus.map((m) => `    public static final KeyMapping KEY_${CONST(m.registryName)} = new KeyMapping("key.${MOD}.${m.registryName}", InputConstants.Type.KEYSYM, GLFW.GLFW_KEY_${(m.data.key || 'M').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'M'}, "key.categories.${MOD}");`).join('\n')}

    @SubscribeEvent
    public static void registerRenderers(EntityRenderersEvent.RegisterRenderers event) {
${mobs.map((el) => `        event.registerEntityRenderer(ModEntities.${CONST(el.registryName)}.get(), ${pascal(el.registryName)}Renderer::new);`).join('\n')}
    }

    @SubscribeEvent
    public static void registerKeys(RegisterKeyMappingsEvent event) {
${keyMenus.map((m) => `        event.register(KEY_${CONST(m.registryName)});`).join('\n')}
    }
${machineOut.length ? (A.neo
  ? `
    @SubscribeEvent
    public static void registerScreens(RegisterMenuScreensEvent event) {
${machineOut.map((m) => m.screenRegistration).join('\n')}
    }
`
  : `
    @SubscribeEvent
    public static void clientSetup(FMLClientSetupEvent event) {
        event.enqueueWork(() -> {
${machineOut.map((m) => m.screenRegistration).join('\n')}
        });
    }
`) : ''}
    private ModClientSetup() {}
}
`);
    if (keyMenus.length) {
      java('client/ModClientEvents.java', `package ${PKG}.client;

import ${PKG}.${MAIN};
import ${A.imp.dist};
import ${A.imp.subscribe};
${A.subscriberImports.map((i) => `import ${i};`).join('\n')}
import ${A.clientTick.imp};

${A.subscriberAnnotation(MAIN, 'GAME', true)}
public final class ModClientEvents {
    @SubscribeEvent
    public static void onClientTick(${A.clientTick.sig}) {
${A.clientTick.guard}${keyMenus.map((m) => `        while (ModClientSetup.KEY_${CONST(m.registryName)}.consumeClick()) {
            ModScreens.open("${m.registryName}");
        }`).join('\n')}
    }

    private ModClientEvents() {}
}
`);
    }
  }

  // ------------------------------------------------------------------ Scripts globaux (fonctionnalités / environnement)
  const globalHats: HatCode[] = scripts.flatMap((s) => compileWorkspace(s.workspace, '            '));
  const hasWait = JSON.stringify(p.elements.map((e) => e.workspace || null)).includes('"ctl_wait"') || cardEls.some((c) => c.data.kind === 'timer');
  const events = modEventsJava(A, PKG, globalHats, hasWait, (p.variables || []).some((v) => v.saved && (v.scope === 'player' || v.scope === 'entity')));
  for (const t of events.unsupported) warnings.push(`L’événement « ${t} » n’existe pas avec Fabric : il est ignoré (utilisez Forge ou NeoForge).`);
  java('ModEvents.java', events.java);

  // ------------------------------------------------------------------ Effets & cartes personnalisées
  java('ModEffects.java', modEffectsJava(PKG));
  java('ModVars.java', modVarsJava(PKG, MOD, A.v121));
  java('ModScript.java', modScriptJava(PKG, p.variables, MOD));
  {
    const scriptClasses: string[] = [];
    const methods = cardEls.map((c) => {
      const info = cardInfos.find((x) => x.reg === c.registryName)!;
      const kind = cardKindInfo(info.kind);
      setCardContext(cardInfos, info.reg);
      const method = cardMethod(c.registryName);
      let body = compileWorkspace(c.workspace, '            ').filter((h) => h.type === 'card_def').map((h) => h.code).join('');
      const paramDecl = info.params.map((x) => `${paramTypeInfo(x.type).java} ${paramVar(x.name)}`);
      const params = ['ModContext ctx', ...paramDecl].join(', ');
      const args = ['ctx', ...info.params.map((x) => paramVar(x.name))].join(', ');
      const doc = `    /** ${javaComment(c.data.label || c.name)} */
`;
      if (c.data.mode === 'code') {
        // Mode DEVELOPER : le code de la carte remplace ses blocs
        const dev = cardCodeJava(c.registryName, c.data.label || c.name, c.data, method, info.params.map((x) => paramVar(x.name)));
        scriptClasses.push(dev.cls);
        for (const er of dev.errors) warnings.push(`Carte « ${c.data.label || c.name} » (${c.data.language === 'python' ? 'Python' : 'JavaScript'}), ligne ${er.line} : ${er.message}`);
        body = dev.call;
      }
      if (info.kind === 'event') {
        // Événement personnalisé : contenu de la carte + toutes les réactions « 📣 quand … » du mod
        const reactions = p.elements.filter((e) => e.id !== c.id).map((e) => compileCardHats(e.workspace, info.reg, '            ')).join('');
        setCardContext(cardInfos, info.reg);
        body += reactions;
        return `${doc}    private static int ${method}_depth = 0;

    public static void ${method}(${params}) {
        if (${method}_depth > 8) return; // un événement qui se redéclenche sans fin est coupé
        ${method}_depth++;
        try {
${body || '            // (aucune réaction)\n'}        } finally {
            ${method}_depth--;
        }
    }`;
      }
      if (info.kind === 'timer') {
        const ticks = Math.max(1, Math.round((Number(c.data.interval) || 1) * 20));
        const reps = Math.max(0, Math.round(Number(c.data.repeat) || 0));
        return `${doc}    private static int ${method}_running = 0;

    public static void ${method}(${params}) {
        if (ctx.level.isClientSide() || ${method}_running >= 200) return; // au plus 200 minuteries en même temps
        ${method}_running++;
        ${method}_tick(${args}, 0);
    }

    private static void ${method}_tick(${[params, 'int turn'].join(', ')}) {
        ${reps ? `if (turn >= ${reps}) { ${method}_running--; return; }\n        ` : ''}ModActions.later(ctx, ${ticks}, () -> {
            // l'entité a disparu, ou « renvoyer » : la minuterie s'arrête
            if ((ctx.entity != null && ctx.entity.isRemoved()) || !${method}_turn(${args})) { ${method}_running--; return; }
            ${method}_tick(${args}, turn + 1);
        });
    }

    /** Un tour de la minuterie ; renvoie false pour l'arrêter */
    private static boolean ${method}_turn(${params}) {
        if (true) {
${body || '            // (minuterie vide)\n'}        }
        return true;
    }`;
      }
      const fallback = kind.fallback ? `        return ${kind.fallback};
` : '';
      return `${doc}    public static ${kind.java} ${method}(${params}) {
        if (true) {
${body || '            // (carte vide)\n'}        }
${fallback}    }`;
    });
    setCardContext(cardInfos);
  setVariables(p.variables);
    java('ModCards.java', fillLineMaps(`package ${PKG};
${scriptClasses.length ? `
// Types utilisables dans les cartes écrites en Java (mode DEVELOPER)
import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
` : ''}
/** Cartes personnalisées (blocs de programmation créés dans l'application). Généré par MC Mod Creator. */
public final class ModCards {
${methods.join('\n\n')}
${scriptClasses.length ? '\n' + scriptClasses.join('\n\n') + '\n' : ''}
    private ModCards() {}
}
`));
  }

  // ------------------------------------------------------------------ Classe principale
  const reg: string[] = [];
  if (allBlocks.length) reg.push('        ModBlocks.BLOCKS.register(modEventBus);');
  // Fabric : les entités avant les objets (les œufs d'apparition ont besoin du type d'entité)
  if (mobs.length && A.fabric) reg.push('        ModEntities.ENTITIES.register(modEventBus);');
  if (itemEntries.length) reg.push('        ModItems.ITEMS.register(modEventBus);');
  if (mobs.length && !A.fabric) reg.push('        ModEntities.ENTITIES.register(modEventBus);');
  if (machineOut.length) reg.push('        ModBlockEntities.BLOCK_ENTITIES.register(modEventBus);', '        ModMenus.MENUS.register(modEventBus);');
  if (itemEntries.length) reg.push('        ModTabs.TABS.register(modEventBus);');
  if (mobs.length) reg.push(...(A.fabric
    ? ['        ModEntities.registerAttributes();', '        ModEntities.registerSpawnPlacements();']
    : ['        modEventBus.addListener(ModEntities::registerAttributes);', '        modEventBus.addListener(ModEntities::registerSpawnPlacements);']));
  if (A.fabric) {
    reg.push('        ModAttachments.init();');
    if (ores.length || mobs.some((m) => m.data.spawnNaturally)) reg.push('        ModWorldgen.register();');
    if (events.used) reg.push('        ModEvents.register();');
  } else if (events.used) {
    // NeoForge refuse l'enregistrement d'une classe sans @SubscribeEvent
    reg.push(`        ${A.gameBusRef}.register(ModEvents.class);`);
  }
  java(`${MAIN}.java`, `package ${PKG};

${A.fabric ? '' : `import ${A.imp.ieventbus};
import ${A.imp.mod};
import ${A.imp.gameBus};
`}${A.mainImports.map((i) => `import ${i};`).join('\n')}

/**
 * ${cmt(p.name)} v${cmt(p.version)}
 * ${(p.description || '').replace(/\*\//g, '* /').split('\n').join('\n * ')}
 *
 * Généré par MC Mod Creator — ${fam.label}
 */
${A.fabric ? `public class ${MAIN} implements ModInitializer {` : `@Mod(${MAIN}.MODID)
public class ${MAIN} {`}
    public static final String MODID = "${MOD}";

${A.mainCtor(MAIN, reg.join('\n') + '\n')}
}
`);

  // ------------------------------------------------------------------ Minerais : génération du monde
  for (const el of ores) {
    const d = el.data;
    const reg = el.registryName;
    const targets: any[] = [];
    if (d.dimension === 'nether') targets.push({ target: { predicate_type: 'minecraft:tag_match', tag: 'minecraft:base_stone_nether' }, state: { Name: `${MOD}:${reg}` } });
    else if (d.dimension === 'end') targets.push({ target: { predicate_type: 'minecraft:block_match', block: 'minecraft:end_stone' }, state: { Name: `${MOD}:${reg}` } });
    else {
      targets.push({ target: { predicate_type: 'minecraft:tag_match', tag: 'minecraft:stone_ore_replaceables' }, state: { Name: `${MOD}:${reg}` } });
      if (d.deepslateVariant) targets.push({ target: { predicate_type: 'minecraft:tag_match', tag: 'minecraft:deepslate_ore_replaceables' }, state: { Name: `${MOD}:deepslate_${reg}` } });
    }
    add(`${data}/worldgen/configured_feature/${reg}.json`, json({ type: 'minecraft:ore', config: { size: d.veinSize, discard_chance_on_air_exposure: 0, targets } }));
    add(`${data}/worldgen/placed_feature/${reg}.json`, json({
      feature: `${MOD}:${reg}`,
      placement: [
        { type: 'minecraft:count', count: d.veinsPerChunk },
        { type: 'minecraft:in_square' },
        { type: 'minecraft:height_range', height: { type: 'minecraft:uniform', min_inclusive: { absolute: d.minY }, max_inclusive: { absolute: d.maxY } } },
        { type: 'minecraft:biome' },
      ],
    }));
    const biomeTag = { overworld: '#minecraft:is_overworld', nether: '#minecraft:is_nether', end: '#minecraft:is_end' }[d.dimension];
    if (A.fabric) fabricWorldgen.push(`        BiomeModifications.addFeature(${biomeSelector(biomeTag)}, GenerationStep.Decoration.UNDERGROUND_ORES, ResourceKey.create(Registries.PLACED_FEATURE, ModActions.rl("${MOD}:${reg}")));`);
    else add(`${data}/${A.data.biomeModifierDir}/ore_${reg}.json`, json({ type: `${A.data.biomeModifierNs}:add_features`, biomes: biomeTag, features: `${MOD}:${reg}`, step: 'underground_ores' }));
  }
  if (A.fabric && fabricWorldgen.length) java('ModWorldgen.java', `package ${PKG};

import net.fabricmc.fabric.api.biome.v1.BiomeModifications;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectors;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.TagKey;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.level.levelgen.GenerationStep;

/** Ajouts à la génération du monde (minerais, apparitions). Généré par MC Mod Creator. */
public final class ModWorldgen {
    public static void register() {
${fabricWorldgen.join('\n')}
    }

    private ModWorldgen() {}
}
`);

  // ------------------------------------------------------------------ Biomes / dimensions
  const VEG: Record<string, string[]> = {
    plains: ['minecraft:patch_grass_plain', 'minecraft:flower_plains', 'minecraft:trees_plains'],
    forest: ['minecraft:trees_birch_and_oak', 'minecraft:flower_default', 'minecraft:patch_grass_forest'],
    desert: ['minecraft:patch_dead_bush_2', 'minecraft:patch_cactus_desert'],
    none: [],
  };
  for (const el of biomes) {
    const d = el.data;
    const reg = el.registryName;
    const spawners: Record<string, any[]> = { monster: [], creature: [], ambient: [], axolotls: [], underground_water_creature: [], water_creature: [], water_ambient: [], misc: [] };
    for (const s of d.spawns) {
      const mob = mobs.find((m) => `${MOD}:${m.registryName}` === s.entity);
      const cat = mob ? mob.data.category : /zombie|skeleton|creeper|spider|witch|enderman|slime/.test(s.entity) ? 'monster' : 'creature';
      (spawners[cat] ||= []).push({ type: s.entity, weight: s.weight, minCount: s.min, maxCount: s.max });
    }
    const features: string[][] = Array.from({ length: 11 }, () => []);
    features[1] = ['minecraft:lake_lava_underground', 'minecraft:lake_lava_surface'];
    features[6] = ['minecraft:ore_dirt', 'minecraft:ore_gravel', 'minecraft:ore_coal_upper', 'minecraft:ore_coal_lower', 'minecraft:ore_iron_middle', 'minecraft:ore_iron_upper', 'minecraft:ore_gold', 'minecraft:ore_redstone', 'minecraft:ore_diamond', 'minecraft:ore_lapis', 'minecraft:ore_copper'];
    features[9] = VEG[d.vegetation] || [];
    features[10] = ['minecraft:freeze_top_layer'];
    add(`${data}/worldgen/biome/${reg}.json`, json({
      has_precipitation: d.precipitation,
      temperature: d.temperature,
      downfall: d.downfall,
      effects: {
        sky_color: hexInt(d.skyColor),
        fog_color: hexInt(d.fogColor),
        water_color: hexInt(d.waterColor),
        water_fog_color: hexInt(d.waterFogColor),
        ...(d.useCustomGrass ? { grass_color: hexInt(d.grassColor), foliage_color: hexInt(d.foliageColor) } : {}),
        ...(d.ambientParticle ? { particle: { options: { type: d.ambientParticle }, probability: 0.01 } } : {}),
        mood_sound: { sound: 'minecraft:ambient.cave', tick_delay: 6000, block_search_extent: 8, offset: 2.0 },
      },
      spawners,
      spawn_costs: {},
      carvers: { air: ['minecraft:cave', 'minecraft:cave_extra_underground', 'minecraft:canyon'] },
      features,
    }));
    lang[`biome.${MOD}.${reg}`] = el.name;
    if (d.createDimension) {
      add(`${data}/dimension/${reg}.json`, json({
        type: 'minecraft:overworld',
        generator: { type: 'minecraft:noise', settings: 'minecraft:overworld', biome_source: { type: 'minecraft:fixed', biome: `${MOD}:${reg}` } },
      }));
    }
  }

  // ------------------------------------------------------------------ Structures
  structures.forEach((el, i) => {
    const d = el.data;
    const reg = el.registryName;
    const blocksList = Object.entries(d.voxels).map(([k, raw]) => {
      const [x, y, z] = k.split(',').map(Number);
      const [id, ...extra] = String(raw).split('|');
      const loot = extra.find((e) => e.startsWith('loot:'))?.slice(5).replace('$MOD', MOD);
      return { x, y, z, id, ...(loot ? { nbt: { LootTable: loot } } : {}) };
    })
      .filter((b) => b.x < d.sizeX && b.y < d.sizeY && b.z < d.sizeZ);
    if (!blocksList.length) warnings.push(`La structure « ${el.name} » est vide.`);
    add(`${data}/${A.data.structureDir}/${reg}.nbt`, { size: [d.sizeX, d.sizeY, d.sizeZ], dataVersion: fam.dataVersion, blocks: blocksList }, 'nbt');
    add(`${data}/worldgen/template_pool/${reg}/start.json`, json({
      fallback: 'minecraft:empty',
      elements: [{ weight: 1, element: { element_type: 'minecraft:single_pool_element', location: `${MOD}:${reg}`, projection: 'rigid', processors: 'minecraft:empty' } }],
    }));
    const biomesField = d.biomes.trim().startsWith('#') ? d.biomes.trim() : d.biomes.split(',').map((s) => s.trim()).filter(Boolean);
    add(`${data}/worldgen/structure/${reg}.json`, json({
      type: 'minecraft:jigsaw',
      biomes: biomesField,
      step: 'surface_structures',
      spawn_overrides: {},
      terrain_adaptation: d.terrainAdaptation,
      start_pool: `${MOD}:${reg}/start`,
      size: 1,
      start_height: { absolute: 0 },
      project_start_to_heightmap: 'WORLD_SURFACE_WG',
      max_distance_from_center: 80,
      use_expansion_hack: false,
    }));
    add(`${data}/worldgen/structure_set/${reg}.json`, json({
      structures: [{ structure: `${MOD}:${reg}`, weight: 1 }],
      placement: { type: 'minecraft:random_spread', spacing: Math.max(d.spacing, d.separation + 1), separation: d.separation, salt: 1500000 + hashCode(MOD + reg) % 100000 + i },
    }));
  });

  // ------------------------------------------------------------------ Langues, logo, projet source
  // Recettes de fabrication
  for (const el of recipes) {
    const r = recipeJson(A, el.data);
    if (!r) { warnings.push(`La recette « ${el.name} » est incomplète (résultat ou ingrédients manquants).`); continue; }
    add(`${data}/${A.data.recipeDir}/${el.registryName}.json`, json(r));
  }
  // Tables de butin (utilisables par les coffres de structures et la commande /loot)
  for (const el of loots) add(`${data}/${A.data.lootDir}/chests/${el.registryName}.json`, json({ type: 'minecraft:chest', pools: lootPools(el.data) }));
  // Tags
  const tags = collectTags(MOD, p.elements);
  const writeTags = (map: Map<string, string[]>, dir: string) => {
    for (const [tag, values] of map) {
      const [ns, path] = tag.split(':');
      const file = `src/main/resources/data/${ns}/tags/${dir}/${path}.json`;
      const existing = files.find((f) => f.path === file);
      if (existing) existing.content = json({ replace: false, values: [...new Set([...JSON.parse(existing.content).values, ...values])] });
      else add(file, json({ replace: false, values }));
    }
  };
  writeTags(tags.item, A.data.itemTagDir);
  writeTags(tags.block, A.data.blockTagDir);
  writeTags(tags.entity, A.data.entityTagDir);

  add(`${assets}/lang/en_us.json`, json(lang));
  add(`${assets}/lang/fr_fr.json`, json(lang));
  if (p.icon) add('src/main/resources/logo.png', b64(p.icon), 'base64');
  // Les MDK Forge contiennent « examplemod » en dur : on écrit notre propre mods.toml
  if (A.forge) {
    const esc = (s: string) => String(s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
    const major = parseInt(p.loaderVersion) || 47;
    add('src/main/resources/META-INF/mods.toml', `modLoader="javafml"
loaderVersion="[${major},)"
license="${esc(p.license)}"

[[mods]]
modId="${MOD}"
version="${esc(p.version)}"
displayName="${esc(p.name)}"
authors="${esc(p.author)}"
description='''${String(p.description || '').replace(/'''|\$/g, '')}'''
${p.icon ? 'logoFile="logo.png"\n' : ''}
[[dependencies.${MOD}]]
    modId="forge"
    mandatory=true
    versionRange="[${major},)"
    ordering="NONE"
    side="BOTH"

[[dependencies.${MOD}]]
    modId="minecraft"
    mandatory=true
    versionRange="[${fam.mc}]"
    ordering="NONE"
    side="BOTH"
`);
  }
  if (A.fabric) fabricFiles({ p, fam, PKG, MAIN, MOD, hasClient, add, java });
  add('mcmodcreator/project.json', json({ ...p, remoteId: undefined }));
  add('README.md', readme(p, fam));
  return { files, warnings, family: fam };
}

function hashCode(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function readme(p: ModProject, fam: Family) {
  const count = (t: string) => p.elements.filter((e) => e.type === t).length;
  return `# ${p.name}

${p.description || ''}

| | |
|---|---|
| Version du mod | ${p.version} |
| Minecraft | ${p.mcVersion} |
| Loader | ${p.loader === 'neoforge' ? 'NeoForge' : 'Forge'} ${p.loaderVersion} |
| Java | ${fam.java} |

## Contenu
- Blocs : ${count('block')}
- Minerais : ${count('ore')}
- Objets : ${count('item')}
- Créatures : ${count('mob')}
- Biomes : ${count('biome')}
- Structures : ${count('structure')}
- Menus : ${count('menu')}
- Fonctionnalités : ${count('script')}

## Compiler
\`\`\`
./gradlew build      # le .jar est dans build/libs
./gradlew runClient  # lance Minecraft avec le mod
\`\`\`

## Historique
${p.changelog.map((c) => `- **${c.version}** (${c.date}, ${c.loader} ${c.mcVersion}) — ${c.notes}`).join('\n') || '- Première version'}

---
Créé avec **MC Mod Creator**. Le fichier \`mcmodcreator/project.json\` permet de réimporter le projet dans l’application.
`;
}

/** Fichiers propres à Fabric : fabric.mod.json, registre différé, pièces jointes (mémoire des entités) */
function fabricFiles({ p, fam, PKG, MAIN, MOD, hasClient, add, java }: {
  p: ModProject; fam: Family; PKG: string; MAIN: string; MOD: string; hasClient: boolean;
  add: (path: string, content: any) => void; java: (rel: string, content: string) => void;
}) {
  add('src/main/resources/fabric.mod.json', JSON.stringify({
    schemaVersion: 1,
    id: MOD,
    version: p.version,
    name: p.name,
    description: p.description || '',
    authors: [p.author || 'Inconnu'],
    license: p.license || 'All Rights Reserved',
    ...(p.icon ? { icon: 'logo.png' } : {}),
    environment: '*',
    entrypoints: { main: [`${PKG}.${MAIN}`], ...(hasClient ? { client: [`${PKG}.client.ModClientSetup`] } : {}) },
    depends: { fabricloader: '>=0.15.0', minecraft: `~${fam.mc}`, java: `>=${fam.java}`, 'fabric-api': '*' },
  }, null, 2));
  java('registry/DeferredRegister.java', `package ${PKG}.registry;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.resources.ResourceLocation;

/** Petit équivalent du DeferredRegister de Forge pour Fabric : enregistre tout au démarrage du mod. */
public final class DeferredRegister<T> {
    private final ResourceKey<? extends Registry<T>> key;
    private final String modid;
    private final List<Holder<? extends T>> entries = new ArrayList<>();

    private DeferredRegister(ResourceKey<? extends Registry<T>> key, String modid) {
        this.key = key;
        this.modid = modid;
    }

    public static <T> DeferredRegister<T> create(ResourceKey<? extends Registry<T>> key, String modid) {
        return new DeferredRegister<>(key, modid);
    }

    public <V extends T> Holder<V> register(String name, Supplier<V> supplier) {
        Holder<V> holder = new Holder<>(ResourceLocation.fromNamespaceAndPath(modid, name), supplier);
        entries.add(holder);
        return holder;
    }

    @SuppressWarnings("unchecked")
    public void register(Object ignored) {
        Registry<T> registry = (Registry<T>) BuiltInRegistries.REGISTRY.get(key.location());
        for (Holder<? extends T> holder : entries) holder.bind(registry);
    }

    public static final class Holder<V> implements Supplier<V> {
        private final ResourceLocation id;
        private final Supplier<V> supplier;
        private V value;

        private Holder(ResourceLocation id, Supplier<V> supplier) {
            this.id = id;
            this.supplier = supplier;
        }

        @SuppressWarnings("unchecked")
        private <T> void bind(Registry<T> registry) {
            this.value = (V) Registry.register(registry, id, (T) supplier.get());
        }

        @Override
        public V get() {
            if (value == null) throw new IllegalStateException("Pas encore enregistré : " + id);
            return value;
        }

        public ResourceLocation getId() {
            return id;
        }
    }
}
`);
  java('ModAttachments.java', `package ${PKG};

import net.fabricmc.fabric.api.attachment.v1.AttachmentRegistry;
import net.fabricmc.fabric.api.attachment.v1.AttachmentType;
import net.minecraft.nbt.CompoundTag;

/** Mémoire des blocs de programmation, sauvegardée avec chaque entité (Fabric Data Attachment API). */
public final class ModAttachments {
    public static final AttachmentType<CompoundTag> DATA = AttachmentRegistry.<CompoundTag>builder()
            .persistent(CompoundTag.CODEC)
            .initializer(CompoundTag::new)
            .buildAndRegister(ModActions.rl(${MAIN}.MODID + ":memory"));

    public static void init() {
    }

    private ModAttachments() {}
}
`);
}

/** Variables du gestionnaire : valeurs typées (nombre, texte, oui/non, entité = UUID) rangées
 *  pendant l'événement, sur une entité (sauvegardées avec elle ou non) ou sur le monde (SavedData ou non). */
function modVarsJava(PKG: string, MOD: string, v121: boolean): string {
  const lookup = v121 ? ', net.minecraft.core.HolderLookup.Provider registries' : '';
  return `package ${PKG};

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.WeakHashMap;
import net.minecraft.nbt.ByteTag;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.nbt.DoubleTag;
import net.minecraft.nbt.StringTag;
import net.minecraft.nbt.Tag;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.saveddata.SavedData;

/** Variables du mod (gestionnaire de variables). Généré par MC Mod Creator. */
public final class ModVars {
    private static final Map<String, Object> WORLD = new HashMap<>();
    private static final Map<Entity, Map<String, Object>> TEMP = new WeakHashMap<>();

    /** scope : 0 = pendant l'événement, 1 = sur l'entité « owner », 2 = monde */
    public static Object get(ModContext ctx, int scope, Entity owner, String key, boolean saved) {
        if (scope == 0) return ctx.objs().get(key);
        if (scope == 1) {
            if (owner == null) return null;
            if (saved) {
                CompoundTag t = ModActions.persistentData(owner);
                return t.contains("mcmv_" + key) ? fromTag(t.get("mcmv_" + key)) : null;
            }
            Map<String, Object> m = TEMP.get(owner);
            return m == null ? null : m.get(key);
        }
        if (saved) {
            Data d = data(ctx);
            if (d != null) return d.tag.contains(key) ? fromTag(d.tag.get(key)) : null;
        }
        return WORLD.get(key);
    }

    public static void set(ModContext ctx, int scope, Entity owner, String key, boolean saved, Object value) {
        if (scope == 0) { ctx.objs().put(key, value); return; }
        if (ctx.level.isClientSide()) return;
        if (scope == 1) {
            if (owner == null) return;
            if (saved) ModActions.persistentData(owner).put("mcmv_" + key, toTag(value));
            else TEMP.computeIfAbsent(owner, e -> new HashMap<>()).put(key, value);
            return;
        }
        if (saved) {
            Data d = data(ctx);
            if (d != null) { d.tag.put(key, toTag(value)); d.setDirty(); return; }
        }
        WORLD.put(key, value);
    }

    public static double num(Object o, double def) { return o instanceof Number n ? n.doubleValue() : def; }
    public static boolean bool(Object o, boolean def) { return o instanceof Boolean b ? b : def; }
    public static String text(Object o, String def) { return o instanceof String s ? s : def; }

    public static String uuid(Entity e) { return e == null ? "" : e.getStringUUID(); }

    /** Retrouve l'entité d'une variable « entité » dans tous les mondes du serveur */
    public static Entity entity(ModContext ctx, Object o) {
        if (!(o instanceof String s) || s.isEmpty() || !(ctx.level instanceof ServerLevel level)) return null;
        try {
            UUID id = UUID.fromString(s);
            for (ServerLevel l : level.getServer().getAllLevels()) {
                Entity e = l.getEntity(id);
                if (e != null && !e.isRemoved()) return e;
            }
        } catch (IllegalArgumentException ignored) {
        }
        return null;
    }

    public static List<Entity> list(Entity e) { return e == null ? List.of() : List.of(e); }
    public static String nameOf(Entity e) { return e == null ? "" : e.getName().getString(); }

    private static Tag toTag(Object v) {
        if (v instanceof Boolean b) return ByteTag.valueOf(b);
        if (v instanceof Number n) return DoubleTag.valueOf(n.doubleValue());
        return StringTag.valueOf(String.valueOf(v));
    }

    private static Object fromTag(Tag t) {
        if (t instanceof ByteTag b) return b.getAsByte() != 0;
        if (t instanceof DoubleTag d) return d.getAsDouble();
        return t == null ? null : t.getAsString();
    }

    // ---- Variables du monde sauvegardées (fichier data/${MOD}_variables.dat du monde)
    public static final class Data extends SavedData {
        final CompoundTag tag;

        Data() { this(new CompoundTag()); }

        Data(CompoundTag tag) { this.tag = tag; }

        static Data load(CompoundTag in${lookup}) { return new Data(in.getCompound("vars")); }

        @Override
        public CompoundTag save(CompoundTag out${lookup}) {
            out.put("vars", tag.copy());
            return out;
        }
    }

    private static Data data(ModContext ctx) {
        if (!(ctx.level instanceof ServerLevel level)) return null;
        return level.getServer().overworld().getDataStorage().computeIfAbsent(${v121 ? 'new SavedData.Factory<>(Data::new, Data::load, null)' : 'Data::load, Data::new'}, "${MOD}_variables");
    }

    private ModVars() {}
}
`;
}
