// Événements globaux (onglet « Fonctionnalités » et règles d'environnement des biomes) :
// une table décrit chaque événement pour Forge / NeoForge (@SubscribeEvent) et Fabric (Fabric API).
import type { HatCode } from './script';
import type { Api } from './family';

interface ForgeSide { sig: string; imports: string[]; pre: string; post?: string }
interface FabricSide { imports: string[]; open: string; pre: string; close: string; inLoop?: boolean }
interface EvDef {
  type: string;
  method: string;
  filter?: (h: HatCode) => string;
  forge?: (A: Api) => ForgeSide;
  fabric?: (A: Api) => FabricSide;
}

const j = (s: unknown) => JSON.stringify(String(s ?? ''));
const every = (h: HatCode, def: number) => Math.max(1, Math.round(Number(h.fields.EVERY) || def));
const anyOr = (v: unknown, expr: (id: string) => string) => (v && v !== '*' ? expr(String(v)) : 'true');
const CANCEL = '        if (ctx.cancelled()) event.setCanceled(true);\n';
const FAPI = 'net.fabricmc.fabric.api';

const DEFS: EvDef[] = [
  {
    type: 'ev_player_join', method: 'onPlayerJoin',
    forge: (A) => ({ sig: 'PlayerEvent.PlayerLoggedInEvent event', imports: [`${A.imp.ev}.entity.player.PlayerEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }),
    fabric: () => ({ imports: [`${FAPI}.networking.v1.ServerPlayConnectionEvents`], open: 'ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> {', pre: `            Player player = handler.player;
            ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
`, close: '        });' }),
  },
  {
    type: 'ev_player_respawn', method: 'onPlayerRespawn',
    forge: (A) => ({ sig: 'PlayerEvent.PlayerRespawnEvent event', imports: [`${A.imp.ev}.entity.player.PlayerEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }),
    fabric: () => ({ imports: [`${FAPI}.entity.event.v1.ServerPlayerEvents`], open: 'ServerPlayerEvents.AFTER_RESPAWN.register((oldPlayer, newPlayer, alive) -> {', pre: `            Player player = newPlayer;
            ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
`, close: '        });' }),
  },
  {
    type: 'ev_player_dimension', method: 'onPlayerDimension',
    forge: (A) => ({ sig: 'PlayerEvent.PlayerChangedDimensionEvent event', imports: [`${A.imp.ev}.entity.player.PlayerEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }),
    fabric: () => ({ imports: [`${FAPI}.entity.event.v1.ServerEntityWorldChangeEvents`], open: 'ServerEntityWorldChangeEvents.AFTER_PLAYER_CHANGE_WORLD.register((changed, origin, destination) -> {', pre: `            Player player = changed;
            ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
`, close: '        });' }),
  },
  {
    type: 'ev_player_tick', method: 'onPlayerTick',
    filter: (h) => `player.tickCount % ${every(h, 20)} == 0`,
    forge: (A) => A.neo
      ? { sig: 'PlayerTickEvent.Post event', imports: A.imp.tickImports, pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }
      : { sig: 'TickEvent.PlayerTickEvent event', imports: A.imp.tickImports, pre: `        if (event.phase != TickEvent.Phase.END || event.player.level().isClientSide()) return;
        Player player = event.player;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` },
    fabric: () => ({ imports: [`${FAPI}.event.lifecycle.v1.ServerTickEvents`], inLoop: true, open: 'ServerTickEvents.END_SERVER_TICK.register(server -> {\n            for (Player player : server.getPlayerList().getPlayers()) {', pre: `            ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
`, close: '            }\n        });' }),
  },
  {
    type: 'ev_server_tick', method: 'onServerTick',
    filter: (h) => `serverTicks % ${every(h, 1200)} == 0`,
    forge: (A) => ({
      sig: A.neo ? 'ServerTickEvent.Post event' : 'TickEvent.ServerTickEvent event', imports: A.imp.tickImports,
      pre: `${A.neo ? '        MinecraftServer server = event.getServer();' : '        if (event.phase != TickEvent.Phase.END) return;\n        MinecraftServer server = ServerLifecycleHooks.getCurrentServer();'}
        if (server == null) return;
        serverTicks++;
        ServerLevel level = server.overworld();
        ModContext ctx = ModContext.of(level, level.getSharedSpawnPos(), null, null);
`,
    }),
    fabric: () => ({ imports: [`${FAPI}.event.lifecycle.v1.ServerTickEvents`], open: 'ServerTickEvents.END_SERVER_TICK.register(server -> {', pre: `            serverTicks++;
            ServerLevel level = server.overworld();
            ModContext ctx = ModContext.of(level, level.getSharedSpawnPos(), null, null);
`, close: '        });' }),
  },
  {
    type: 'ev_chat', method: 'onChat',
    filter: (h) => (String(h.fields.TEXT || '').trim() ? `ctx.text.toLowerCase().contains(${j(String(h.fields.TEXT).trim().toLowerCase())})` : 'true'),
    forge: (A) => ({ sig: 'ServerChatEvent event', imports: [`${A.imp.ev}.ServerChatEvent`], pre: `        Player player = event.getPlayer();
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player).withText(event.getRawText());
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.message.v1.ServerMessageEvents`], open: 'ServerMessageEvents.ALLOW_CHAT_MESSAGE.register((message, sender, params) -> {', pre: `            Player player = sender;
            ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player).withText(message.signedContent());
`, close: '            return !ctx.cancelled();\n        });' }),
  },
  {
    type: 'ev_block_broken', method: 'onBlockBroken',
    filter: (h) => anyOr(h.fields.BLOCK, (id) => `ModActions.isBlock(state, ${j(id)})`),
    forge: (A) => ({ sig: 'BlockEvent.BreakEvent event', imports: [A.imp.blockEvent], pre: `        if (!(event.getLevel() instanceof Level level) || level.isClientSide()) return;
        Player player = event.getPlayer();
        BlockState state = event.getState();
        ModContext ctx = ModContext.of(level, event.getPos(), player, player);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.player.PlayerBlockBreakEvents`], open: 'PlayerBlockBreakEvents.BEFORE.register((level, player, pos, state, blockEntity) -> {', pre: `            if (level.isClientSide()) return true;
            ModContext ctx = ModContext.of(level, pos, player, player);
`, close: '            return !ctx.cancelled();\n        });' }),
  },
  {
    type: 'ev_block_placed', method: 'onBlockPlaced',
    filter: (h) => anyOr(h.fields.BLOCK, (id) => `ModActions.isBlock(state, ${j(id)})`),
    forge: (A) => ({ sig: 'BlockEvent.EntityPlaceEvent event', imports: [A.imp.blockEvent], pre: `        if (!(event.getLevel() instanceof Level level) || level.isClientSide()) return;
        BlockState state = event.getPlacedBlock();
        Entity entity = event.getEntity();
        ModContext ctx = ModContext.of(level, event.getPos(), entity, entity instanceof Player p ? p : null);
`, post: CANCEL }),
  },
  {
    type: 'ev_player_use_block', method: 'onUseBlock',
    filter: (h) => anyOr(h.fields.BLOCK, (id) => `ModActions.isBlock(state, ${j(id)})`),
    forge: (A) => ({ sig: 'PlayerInteractEvent.RightClickBlock event', imports: [`${A.imp.ev}.entity.player.PlayerInteractEvent`], pre: `        Level level = event.getLevel();
        if (level.isClientSide() || event.getHand() != InteractionHand.MAIN_HAND) return;
        Player player = event.getEntity();
        BlockState state = level.getBlockState(event.getPos());
        ModContext ctx = ModContext.of(level, event.getPos(), player, player);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.player.UseBlockCallback`], open: 'UseBlockCallback.EVENT.register((player, level, hand, hit) -> {', pre: `            if (level.isClientSide() || hand != InteractionHand.MAIN_HAND) return InteractionResult.PASS;
            BlockState state = level.getBlockState(hit.getBlockPos());
            ModContext ctx = ModContext.of(level, hit.getBlockPos(), player, player);
`, close: '            return ctx.cancelled() ? InteractionResult.FAIL : InteractionResult.PASS;\n        });' }),
  },
  {
    type: 'ev_player_use_item', method: 'onUseItem',
    filter: (h) => anyOr(h.fields.ITEM, (id) => `ModActions.isItem(stack, ${j(id)})`),
    forge: (A) => ({ sig: 'PlayerInteractEvent.RightClickItem event', imports: [`${A.imp.ev}.entity.player.PlayerInteractEvent`], pre: `        Level level = event.getLevel();
        if (level.isClientSide()) return;
        Player player = event.getEntity();
        ItemStack stack = event.getItemStack();
        ModContext ctx = ModContext.of(level, player.blockPosition(), player, player);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.player.UseItemCallback`], open: 'UseItemCallback.EVENT.register((player, level, hand) -> {', pre: `            ItemStack stack = player.getItemInHand(hand);
            if (level.isClientSide()) return InteractionResultHolder.pass(stack);
            ModContext ctx = ModContext.of(level, player.blockPosition(), player, player);
`, close: '            return ctx.cancelled() ? InteractionResultHolder.fail(stack) : InteractionResultHolder.pass(stack);\n        });' }),
  },
  {
    type: 'ev_player_eat', method: 'onFinishUsing',
    filter: (h) => anyOr(h.fields.ITEM, (id) => `ModActions.isItem(stack, ${j(id)})`),
    forge: (A) => ({ sig: 'LivingEntityUseItemEvent.Finish event', imports: [`${A.imp.ev}.entity.living.LivingEntityUseItemEvent`], pre: `        if (!(event.getEntity() instanceof Player player) || player.level().isClientSide()) return;
        ItemStack stack = event.getItem();
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }),
  },
  {
    type: 'ev_item_crafted_any', method: 'onItemCrafted',
    filter: (h) => anyOr(h.fields.ITEM, (id) => `ModActions.isItem(stack, ${j(id)})`),
    forge: (A) => ({ sig: 'PlayerEvent.ItemCraftedEvent event', imports: [`${A.imp.ev}.entity.player.PlayerEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        ItemStack stack = event.getCrafting();
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player).withValue(stack.getCount());
` }),
  },
  {
    type: 'ev_player_attack', method: 'onPlayerAttack',
    filter: (h) => anyOr(h.fields.ENTITY, (id) => `ModActions.isEntity(entity, ${j(id)})`),
    forge: (A) => ({ sig: 'AttackEntityEvent event', imports: [`${A.imp.ev}.entity.player.AttackEntityEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide()) return;
        Entity entity = event.getTarget();
        ModContext ctx = ModContext.of(player.level(), entity.blockPosition(), entity, player, player);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.player.AttackEntityCallback`], open: 'AttackEntityCallback.EVENT.register((player, level, hand, entity, hit) -> {', pre: `            if (level.isClientSide()) return InteractionResult.PASS;
            ModContext ctx = ModContext.of(level, entity.blockPosition(), entity, player, player);
`, close: '            return ctx.cancelled() ? InteractionResult.FAIL : InteractionResult.PASS;\n        });' }),
  },
  {
    type: 'ev_player_interact', method: 'onPlayerInteract',
    filter: (h) => anyOr(h.fields.ENTITY, (id) => `ModActions.isEntity(entity, ${j(id)})`),
    forge: (A) => ({ sig: 'PlayerInteractEvent.EntityInteract event', imports: [`${A.imp.ev}.entity.player.PlayerInteractEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide() || event.getHand() != InteractionHand.MAIN_HAND) return;
        Entity entity = event.getTarget();
        ModContext ctx = ModContext.of(player.level(), entity.blockPosition(), entity, player, player);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.player.UseEntityCallback`], open: 'UseEntityCallback.EVENT.register((player, level, hand, entity, hit) -> {', pre: `            if (level.isClientSide() || hand != InteractionHand.MAIN_HAND) return InteractionResult.PASS;
            ModContext ctx = ModContext.of(level, entity.blockPosition(), entity, player, player);
`, close: '            return ctx.cancelled() ? InteractionResult.FAIL : InteractionResult.PASS;\n        });' }),
  },
  {
    type: 'ev_entity_hurt', method: 'onEntityHurt',
    filter: (h) => anyOr(h.fields.ENTITY, (id) => `ModActions.isEntity(entity, ${j(id)})`),
    forge: (A) => ({
      sig: A.neo ? 'LivingIncomingDamageEvent event' : 'LivingHurtEvent event',
      imports: [A.neo ? 'net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent' : 'net.minecraftforge.event.entity.living.LivingHurtEvent'],
      pre: `        LivingEntity entity = event.getEntity();
        if (entity.level().isClientSide()) return;
        Entity attacker = event.getSource().getEntity();
        ModContext ctx = ModContext.of(entity.level(), entity.blockPosition(), entity, attacker instanceof Player p ? p : null, attacker).withValue(event.getAmount());
`, post: CANCEL,
    }),
    fabric: () => ({ imports: [`${FAPI}.entity.event.v1.ServerLivingEntityEvents`], open: 'ServerLivingEntityEvents.ALLOW_DAMAGE.register((entity, source, amount) -> {', pre: `            Entity attacker = source.getEntity();
            ModContext ctx = ModContext.of(entity.level(), entity.blockPosition(), entity, attacker instanceof Player p ? p : null, attacker).withValue(amount);
`, close: '            return !ctx.cancelled();\n        });' }),
  },
  {
    type: 'ev_entity_death', method: 'onEntityDeath',
    filter: (h) => anyOr(h.fields.ENTITY, (id) => `ModActions.isEntity(entity, ${j(id)})`),
    forge: (A) => ({ sig: 'LivingDeathEvent event', imports: [A.imp.livingDeath], pre: `        LivingEntity entity = event.getEntity();
        if (entity.level().isClientSide()) return;
        Entity killer = event.getSource().getEntity();
        ModContext ctx = ModContext.of(entity.level(), entity.blockPosition(), entity, killer instanceof Player p ? p : null, killer);
` }),
    fabric: () => ({ imports: [`${FAPI}.entity.event.v1.ServerLivingEntityEvents`], open: 'ServerLivingEntityEvents.AFTER_DEATH.register((entity, source) -> {', pre: `            Entity killer = source.getEntity();
            ModContext ctx = ModContext.of(entity.level(), entity.blockPosition(), entity, killer instanceof Player p ? p : null, killer);
`, close: '        });' }),
  },
  {
    type: 'ev_entity_spawn', method: 'onEntitySpawn',
    filter: (h) => anyOr(h.fields.ENTITY, (id) => `ModActions.isEntity(entity, ${j(id)})`),
    forge: (A) => ({ sig: 'EntityJoinLevelEvent event', imports: [`${A.imp.ev}.entity.EntityJoinLevelEvent`], pre: `        if (event.getLevel().isClientSide() || event.loadedFromDisk()) return;
        Entity entity = event.getEntity();
        ModContext ctx = ModContext.of(event.getLevel(), entity.blockPosition(), entity, entity instanceof Player p ? p : null);
`, post: CANCEL }),
    fabric: () => ({ imports: [`${FAPI}.event.lifecycle.v1.ServerEntityEvents`], open: 'ServerEntityEvents.ENTITY_LOAD.register((entity, level) -> {', pre: `            if (!ModActions.firstSeen(entity)) return;
            ModContext ctx = ModContext.of(level, entity.blockPosition(), entity, entity instanceof Player p ? p : null);
`, close: '            if (ctx.cancelled()) entity.discard();\n        });' }),
  },
  {
    type: 'ev_player_levelup', method: 'onLevelUp',
    forge: (A) => ({ sig: 'PlayerXpEvent.LevelChange event', imports: [`${A.imp.ev}.entity.player.PlayerXpEvent`], pre: `        Player player = event.getEntity();
        if (player.level().isClientSide() || event.getLevels() <= 0) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player).withValue(event.getLevels());
` }),
  },
  {
    type: 'ev_player_jump', method: 'onJump',
    forge: (A) => ({ sig: 'LivingEvent.LivingJumpEvent event', imports: [`${A.imp.ev}.entity.living.LivingEvent`], pre: `        if (!(event.getEntity() instanceof Player player) || player.level().isClientSide()) return;
        ModContext ctx = ModContext.of(player.level(), player.blockPosition(), player, player);
` }),
  },
];

const COMMON_IMPORTS = [
  'net.minecraft.core.BlockPos', 'net.minecraft.commands.CommandSourceStack', 'net.minecraft.commands.Commands', 'com.mojang.brigadier.arguments.DoubleArgumentType',
  'net.minecraft.server.MinecraftServer', 'net.minecraft.server.level.ServerLevel', 'net.minecraft.world.InteractionHand', 'net.minecraft.world.InteractionResult',
  'net.minecraft.world.InteractionResultHolder', 'net.minecraft.world.entity.Entity', 'net.minecraft.world.entity.LivingEntity', 'net.minecraft.world.entity.player.Player',
  'net.minecraft.world.item.ItemStack', 'net.minecraft.world.level.Level', 'net.minecraft.world.level.block.state.BlockState',
];

/** Code Java de la classe ModEvents ; `unsupported` liste les événements ignorés (Fabric) */
export function modEventsJava(A: Api, PKG: string, hats: HatCode[], hasWait: boolean, keepPlayerVars = false): { java: string; used: boolean; unsupported: string[] } {
  const imports = new Set<string>(COMMON_IMPORTS);
  const methods: string[] = [];
  const fabricRegs: string[] = [];
  const unsupported: string[] = [];
  const bodyOf = (list: HatCode[], def: EvDef, ind: string) =>
    list.map((h) => `${ind}if (${def.filter ? def.filter(h) : 'true'}) {\n${h.code.replace(/^ {12}/gm, ind + '    ')}${ind}}\n`).join('');
  let needsServerTicks = false;

  for (const def of DEFS) {
    const list = hats.filter((h) => h.type === def.type && h.code);
    if (!list.length) continue;
    if (def.type === 'ev_server_tick') needsServerTicks = true;
    if (A.fabric) {
      if (!def.fabric) { unsupported.push(def.type); continue; }
      const f = def.fabric(A);
      f.imports.forEach((i) => imports.add(i));
      const ind = f.inLoop ? '                ' : '            ';
      const pre = f.inLoop ? f.pre.replace(/^ {12}/gm, '                ') : f.pre;
      fabricRegs.push(`        ${f.open}\n${pre}${bodyOf(list, def, ind)}${f.close}`);
    } else {
      const f = def.forge!(A);
      f.imports.forEach((i) => imports.add(i));
      methods.push(`    @SubscribeEvent
    public static void ${def.method}(${f.sig}) {
${f.pre}${bodyOf(list, def, '        ')}${f.post || ''}    }`);
    }
  }

  // Commandes personnalisées : /nom et /nom <nombre>
  const commands = new Map<string, HatCode[]>();
  for (const h of hats.filter((x) => x.type === 'ev_command' && x.code)) {
    const name = String(h.fields.NAME || 'commande').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_-]/g, '') || 'commande';
    commands.set(name, [...(commands.get(name) || []), h]);
  }
  if (commands.size) {
    const regs = [...commands.keys()].map((name) => {
      const m = 'cmd_' + name.replace(/-/g, '_');
      return `dispatcher.register(Commands.literal(${j(name)})
                .executes(c -> ${m}(c.getSource(), 0.0))
                .then(Commands.argument("valeur", DoubleArgumentType.doubleArg()).executes(c -> ${m}(c.getSource(), DoubleArgumentType.getDouble(c, "valeur")))));`;
    });
    for (const [name, list] of commands) {
      methods.push(`    private static int cmd_${name.replace(/-/g, '_')}(CommandSourceStack source, double value) {
        ServerLevel level = source.getLevel();
        Entity entity = source.getEntity();
        ModContext ctx = ModContext.of(level, BlockPos.containing(source.getPosition()), entity, entity instanceof Player p ? p : null).withValue(value);
${list.map((h) => h.code.replace(/^ {12}/gm, '        ')).join('')}        return 1;
    }`);
    }
    if (A.fabric) {
      imports.add(`${FAPI}.command.v2.CommandRegistrationCallback`);
      fabricRegs.push(`        CommandRegistrationCallback.EVENT.register((dispatcher, registryAccess, environment) -> {\n${regs.map((r) => '            ' + r).join('\n')}\n        });`);
    } else {
      imports.add(`${A.imp.ev}.RegisterCommandsEvent`);
      methods.push(`    @SubscribeEvent
    public static void onRegisterCommands(RegisterCommandsEvent event) {
        var dispatcher = event.getDispatcher();
${regs.map((r) => '        ' + r).join('\n')}
    }`);
    }
  }

  // « attendre » : actions différées
  if (hasWait) {
    if (A.fabric) {
      imports.add(`${FAPI}.event.lifecycle.v1.ServerTickEvents`);
      fabricRegs.push('        ServerTickEvents.END_SERVER_TICK.register(server -> ModActions.runLater());');
    } else {
      A.imp.tickImports.forEach((i) => imports.add(i));
      methods.push(A.neo
        ? `    @SubscribeEvent
    public static void onLaterTick(ServerTickEvent.Post event) {
        ModActions.runLater();
    }`
        : `    @SubscribeEvent
    public static void onLaterTick(TickEvent.ServerTickEvent event) {
        if (event.phase == TickEvent.Phase.END) ModActions.runLater();
    }`);
    }
  }

  // Variables sauvegardées sur le joueur : recopiées quand il réapparaît (mort, retour de l'End)
  if (keepPlayerVars) {
    const copy = (from: string, to: string, ind: string) => `${ind}CompoundTag from = ${from}, to = ${to};
${ind}for (String k : from.getAllKeys()) if (k.startsWith("mcmv_")) to.put(k, from.get(k).copy());
`;
    imports.add('net.minecraft.nbt.CompoundTag');
    if (A.fabric) {
      imports.add(`${FAPI}.entity.event.v1.ServerPlayerEvents`);
      fabricRegs.push(`        ServerPlayerEvents.COPY_FROM.register((oldPlayer, newPlayer, alive) -> {
${copy(A.persistentData('oldPlayer'), A.persistentData('newPlayer'), '            ')}        });`);
    } else {
      imports.add(A.imp.playerEvent);
      methods.push(`    @SubscribeEvent
    public static void onPlayerCloneVars(PlayerEvent.Clone event) {
${copy(A.persistentData('event.getOriginal()'), A.persistentData('event.getEntity()'), '        ')}    }`);
    }
  }

  if (!A.fabric) imports.add(A.imp.subscribe);
  const fields = needsServerTicks ? '    private static long serverTicks = 0;\n\n' : '';
  const used = A.fabric ? fabricRegs.length > 0 : methods.length > 0;
  const body = A.fabric
    ? `    /** Appelé au démarrage du mod */
    public static void register() {
${fabricRegs.join('\n\n')}
    }
${methods.length ? '\n' + methods.join('\n\n') + '\n' : ''}`
    : methods.join('\n\n') + '\n';
  const java = `package ${PKG};

${[...imports].sort().map((i) => `import ${i};`).join('\n')}

/** Fonctionnalités globales (onglet « Fonctionnalités / Environnement »). Généré par MC Mod Creator. */
public final class ModEvents {
${fields}${body}
    private ModEvents() {}
}
`;
  return { java, used, unsupported };
}
