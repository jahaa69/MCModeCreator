import type { Family } from '../lib/versions';

/**
 * Toutes les différences d'API entre les familles supportées sont centralisées ici.
 * Ajouter une nouvelle version = ajouter une branche à ces fonctions.
 *
 * Fabric : le mod est compilé avec les noms officiels de Mojang (comme Forge / NeoForge), donc le code
 * « vanilla » est identique. Seuls l'enregistrement, les événements et le client diffèrent.
 */
export function api(f: Family, PKG = 'mod') {
  const neo = f.loader === 'neoforge';
  const fabric = f.loader === 'fabric';
  const forge = f.loader === 'forge';
  const v121 = f.mc.startsWith('1.21');
  const pick = (n: string, fo: string, fa = '') => (neo ? n : forge ? fo : fa);
  return {
    neo,
    fabric,
    forge,
    v121,
    imp: {
      subscribe: pick('net.neoforged.bus.api.SubscribeEvent', 'net.minecraftforge.eventbus.api.SubscribeEvent'),
      ieventbus: pick('net.neoforged.bus.api.IEventBus', 'net.minecraftforge.eventbus.api.IEventBus'),
      mod: pick('net.neoforged.fml.common.Mod', 'net.minecraftforge.fml.common.Mod'),
      dist: pick('net.neoforged.api.distmarker.Dist', 'net.minecraftforge.api.distmarker.Dist'),
      deferredRegister: fabric ? `${PKG}.registry.DeferredRegister` : neo ? 'net.neoforged.neoforge.registries.DeferredRegister' : 'net.minecraftforge.registries.DeferredRegister',
      holder: fabric ? `${PKG}.registry.DeferredRegister` : neo ? 'net.neoforged.neoforge.registries.DeferredHolder' : 'net.minecraftforge.registries.RegistryObject',
      attributeEvent: pick('net.neoforged.neoforge.event.entity.EntityAttributeCreationEvent', 'net.minecraftforge.event.entity.EntityAttributeCreationEvent'),
      playerEvent: pick('net.neoforged.neoforge.event.entity.player.PlayerEvent', 'net.minecraftforge.event.entity.player.PlayerEvent'),
      blockEvent: pick('net.neoforged.neoforge.event.level.BlockEvent', 'net.minecraftforge.event.level.BlockEvent'),
      livingDeath: pick('net.neoforged.neoforge.event.entity.living.LivingDeathEvent', 'net.minecraftforge.event.entity.living.LivingDeathEvent'),
      renderersEvent: pick('net.neoforged.neoforge.client.event.EntityRenderersEvent', 'net.minecraftforge.client.event.EntityRenderersEvent'),
      keyMappingsEvent: pick('net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent', 'net.minecraftforge.client.event.RegisterKeyMappingsEvent'),
      spawnEgg: pick('net.neoforged.neoforge.common.DeferredSpawnEggItem', 'net.minecraftforge.common.ForgeSpawnEggItem', 'net.minecraft.world.item.SpawnEggItem'),
      tickImports: neo
        ? ['net.neoforged.neoforge.event.tick.PlayerTickEvent', 'net.neoforged.neoforge.event.tick.ServerTickEvent']
        : ['net.minecraftforge.event.TickEvent', 'net.minecraftforge.server.ServerLifecycleHooks'],
      gameBus: pick('net.neoforged.neoforge.common.NeoForge', 'net.minecraftforge.common.MinecraftForge'),
      /** préfixe des événements (net.neoforged.neoforge.event / net.minecraftforge.event) */
      ev: neo ? 'net.neoforged.neoforge.event' : 'net.minecraftforge.event',
    },
    spawnEggClass: pick('DeferredSpawnEggItem', 'ForgeSpawnEggItem', 'SpawnEggItem'),
    /** argument « type d'entité » d'un œuf : Forge/NeoForge veulent un fournisseur, Fabric le type lui-même */
    spawnEggType: (holder: string) => (fabric ? `${holder}.get()` : holder),
    gameBusRef: neo ? 'NeoForge.EVENT_BUS' : 'MinecraftForge.EVENT_BUS',
    /** type Java du champ qui contient un objet enregistré */
    holderType: (registryType: string, valueType: string) =>
      fabric ? `DeferredRegister.Holder<${valueType}>` : neo ? `DeferredHolder<${registryType}, ${valueType}>` : `RegistryObject<${valueType}>`,
    rl: (expr: string) => (v121 ? `ResourceLocation.parse(${expr})` : `new ResourceLocation(${expr})`),
    igniteCall: (e: string, sec: string) => (v121 ? `${e}.igniteForSeconds(${sec})` : `${e}.setSecondsOnFire(${sec})`),
    saturation: v121 ? 'saturationModifier' : 'saturationMod',
    alwaysEat: v121 ? 'alwaysEdible' : 'alwaysEat',
    /** données persistantes d'une entité (mémoire des blocs de programmation) */
    persistentData: (e: string) => (fabric ? `${e}.getAttachedOrCreate(ModAttachments.DATA)` : `${e}.getPersistentData()`),
    tabBuilder: fabric ? 'net.fabricmc.fabric.api.itemgroup.v1.FabricItemGroup.builder()' : 'CreativeModeTab.builder()',
    mainCtor: (cls: string, body: string) =>
      fabric
        ? `    @Override\n    public void onInitialize() {\n        Object modEventBus = null; // Fabric : enregistrement direct\n${body}    }`
        : neo
          ? `    public ${cls}(IEventBus modEventBus, ModContainer modContainer) {\n${body}    }`
          : `    @SuppressWarnings("removal")\n    public ${cls}() {\n        IEventBus modEventBus = FMLJavaModLoadingContext.get().getModEventBus();\n${body}    }`,
    mainImports: fabric ? ['net.fabricmc.api.ModInitializer'] : neo ? ['net.neoforged.fml.ModContainer'] : ['net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext'],
    subscriberAnnotation: (modClass: string, bus: 'MOD' | 'GAME', client: boolean) => {
      const dist = client ? ', value = Dist.CLIENT' : '';
      if (neo) return `@EventBusSubscriber(modid = ${modClass}.MODID, bus = EventBusSubscriber.Bus.${bus}${dist})`;
      return `@Mod.EventBusSubscriber(modid = ${modClass}.MODID, bus = Mod.EventBusSubscriber.Bus.${bus === 'GAME' ? 'FORGE' : 'MOD'}${dist})`;
    },
    subscriberImports: neo ? ['net.neoforged.fml.common.EventBusSubscriber'] : ['net.minecraftforge.fml.common.Mod'],
    clientTick: neo
      ? { imp: 'net.neoforged.neoforge.client.event.ClientTickEvent', sig: 'ClientTickEvent.Post event', guard: '' }
      : { imp: 'net.minecraftforge.event.TickEvent', sig: 'TickEvent.ClientTickEvent event', guard: '        if (event.phase != TickEvent.Phase.END) return;\n' },
    data: {
      lootDir: f.singularData ? 'loot_table' : 'loot_tables',
      blockTagDir: f.singularData ? 'block' : 'blocks',
      itemTagDir: f.singularData ? 'item' : 'items',
      entityTagDir: f.singularData ? 'entity_type' : 'entity_types',
      recipeDir: f.singularData ? 'recipe' : 'recipes',
      structureDir: f.singularData ? 'structure' : 'structures',
      biomeModifierDir: neo ? 'neoforge/biome_modifier' : 'forge/biome_modifier',
      biomeModifierNs: neo ? 'neoforge' : 'forge',
    },
  };
}

export type Api = ReturnType<typeof api>;
