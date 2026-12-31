// Génération des machines : bloc orientable + block entity (inventaire, recettes, carburant) + menu + écran
import type { MachineData, ModElement } from '../types';
import type { Api } from './family';

const j = (s: string) => JSON.stringify(s);
const argb = (c: string) => '0xFF' + (c || '#c6c6c6').replace('#', '').padStart(6, '0').toUpperCase();

export interface MachineCtx {
  A: Api;
  PKG: string;
  MOD: string;
  MAIN: string;
  el: ModElement<MachineData>;
  reg: string;
  cls: string; // préfixe des classes, ex : MagicFurnace
  CONST: string;
  overrides: string[]; // autres surcharges du bloc (scripts, physique, effets)
  useCode: string | null;
  craftCode: string | null;
}

export interface SlotDef { key: string; role: 'input' | 'fuel' | 'output' | 'storage'; index: number; x: number; y: number }

/** Disposition de l'interface : valeurs par défaut (façon four / coffre) + positions personnalisées */
export function machineLayout(d: MachineData) {
  const storage = d.mode === 'storage';
  const o = d.layout;
  const pos = (key: string, def: [number, number]): [number, number] => (o?.slots?.[key] as [number, number]) || def;
  const slots: SlotDef[] = [];
  if (storage) {
    const rows = Math.max(1, Math.min(6, Math.round(d.rows || 3)));
    for (let i = 0; i < rows * 9; i++) slots.push({ key: 's' + i, role: 'storage', index: i, ...xy(pos('s' + i, [8 + (i % 9) * 18, 18 + Math.floor(i / 9) * 18])) });
    const height = 114 + rows * 18;
    return { storage, slots, size: slots.length, FUEL: -1, OUTPUT: -1, fuel: false, two: false, arrow: [0, 0] as [number, number], flame: [0, 0] as [number, number], title: (o?.title || [8, 6]) as [number, number], invY: height - 82, height };
  }
  const two = d.inputs === 2;
  const fuel = d.useFuel;
  const inY = fuel ? 17 : 35;
  const ins: [number, number][] = two ? [[44, inY], [68, inY]] : [[56, inY]];
  ins.forEach((p, i) => slots.push({ key: 'in' + i, role: 'input', index: i, ...xy(pos('in' + i, p)) }));
  if (fuel) slots.push({ key: 'fuel', role: 'fuel', index: slots.length, ...xy(pos('fuel', [56, 53])) });
  slots.push({ key: 'out', role: 'output', index: slots.length, ...xy(pos('out', two ? [122, 35] : [116, 35])) });
  return {
    storage, slots, size: slots.length, FUEL: fuel ? ins.length : -1, OUTPUT: slots.length - 1, fuel, two,
    arrow: (o?.arrow || (two ? [90, 35] : [79, 35])) as [number, number],
    flame: (o?.flame || [57, 37]) as [number, number],
    title: (o?.title || [8, 6]) as [number, number],
    invY: 84, height: 166,
  };
}
const xy = (p: [number, number]) => ({ x: Math.round(p[0]), y: Math.round(p[1]) });

export function machineFiles(c: MachineCtx) {
  const { A, PKG, MOD, MAIN, el, reg, cls, CONST } = c;
  const d = el.data;
  const L = machineLayout(d);
  const FUEL = L.FUEL;
  const OUTPUT = L.OUTPUT;
  const storage = L.storage;
  const recipes = d.recipes.filter((r) => r.input && r.output);
  const fuels = d.fuels.filter((f) => f.item && f.seconds > 0);
  const files: { path: string; content: string }[] = [];

  // ---------------------------------------------------------------- Bloc
  const useBody = `${c.useCode ? `        ModContext ctx = ModContext.of(level, pos, player, player);\n        {\n${c.useCode}        }\n` : ''}        if (!level.isClientSide() && level.getBlockEntity(pos) instanceof ${cls}BlockEntity machine) {
            player.openMenu(new SimpleMenuProvider((id, inventory, p) -> new ${cls}Menu(id, inventory, machine, machine.data), Component.translatable("container.${MOD}.${reg}")));
        }
        return InteractionResult.sidedSuccess(level.isClientSide());`;
  const useMethod = A.v121
    ? `    @Override
    protected InteractionResult useWithoutItem(BlockState state, Level level, BlockPos pos, Player player, BlockHitResult hit) {
${useBody}
    }`
    : `    @Override
    @SuppressWarnings("deprecation")
    public InteractionResult use(BlockState state, Level level, BlockPos pos, Player player, InteractionHand hand, BlockHitResult hit) {
${useBody}
    }`;

  files.push({ path: `block/${cls}Block.java`, content: `package ${PKG}.block;

import ${PKG}.ModActions;
import ${PKG}.ModBlockEntities;
import ${PKG}.ModCards;
import ${PKG}.ModContext;
import ${PKG}.ModEffects;
import ${PKG}.menu.${cls}Menu;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.Containers;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.SimpleMenuProvider;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.item.context.BlockPlaceContext;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.EntityBlock;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityTicker;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.StateDefinition;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/** Machine « ${el.name} » — généré par MC Mod Creator */
public class ${cls}Block extends Block implements EntityBlock {
    public ${cls}Block(BlockBehaviour.Properties properties) {
        super(properties);
        this.registerDefaultState(this.stateDefinition.any().setValue(BlockStateProperties.HORIZONTAL_FACING, Direction.NORTH).setValue(BlockStateProperties.LIT, false));
    }

    @Override
    protected void createBlockStateDefinition(StateDefinition.Builder<Block, BlockState> builder) {
        builder.add(BlockStateProperties.HORIZONTAL_FACING, BlockStateProperties.LIT);
    }

    @Override
    public BlockState getStateForPlacement(BlockPlaceContext context) {
        return this.defaultBlockState().setValue(BlockStateProperties.HORIZONTAL_FACING, context.getHorizontalDirection().getOpposite());
    }

    @Override
    public BlockEntity newBlockEntity(BlockPos pos, BlockState state) {
        return new ${cls}BlockEntity(pos, state);
    }

    @Override
    public <T extends BlockEntity> BlockEntityTicker<T> getTicker(Level level, BlockState state, BlockEntityType<T> type) {
        ${storage ? 'return null;' : `return level.isClientSide() || type != ModBlockEntities.${CONST}.get() ? null : (lvl, pos, st, be) -> ((${cls}BlockEntity) be).serverTick(lvl, pos, st);`}
    }

${useMethod}

    @Override
    @SuppressWarnings("deprecation")
    public void onRemove(BlockState state, Level level, BlockPos pos, BlockState newState, boolean movedByPiston) {
        if (!state.is(newState.getBlock()) && level.getBlockEntity(pos) instanceof ${cls}BlockEntity machine) {
            Containers.dropContents(level, pos, machine);
            level.updateNeighbourForOutputSignal(pos, this);
        }
        super.onRemove(state, level, pos, newState, movedByPiston);
    }
${d.comparator ? `
    @Override
    public boolean hasAnalogOutputSignal(BlockState state) {
        return true;
    }

    @Override
    public int getAnalogOutputSignal(BlockState state, Level level, BlockPos pos) {
        return AbstractContainerMenu.getRedstoneSignalFromBlockEntity(level.getBlockEntity(pos));
    }
` : ''}${c.overrides.length ? '\n' + c.overrides.join('\n\n') + '\n' : ''}}
` });

  // ---------------------------------------------------------------- Block entity
  const save = A.v121
    ? `    @Override
    protected void saveAdditional(CompoundTag tag, HolderLookup.Provider registries) {
        super.saveAdditional(tag, registries);
        ContainerHelper.saveAllItems(tag, this.items, registries);
        this.saveProgress(tag);
    }

    @Override
    protected void loadAdditional(CompoundTag tag, HolderLookup.Provider registries) {
        super.loadAdditional(tag, registries);
        ContainerHelper.loadAllItems(tag, this.items, registries);
        this.loadProgress(tag);
    }`
    : `    @Override
    protected void saveAdditional(CompoundTag tag) {
        super.saveAdditional(tag);
        ContainerHelper.saveAllItems(tag, this.items);
        this.saveProgress(tag);
    }

    @Override
    public void load(CompoundTag tag) {
        super.load(tag);
        ContainerHelper.loadAllItems(tag, this.items);
        this.loadProgress(tag);
    }`;
  const recipeList = recipes.length
    ? recipes.map((r) => `            new Recipe(${j(r.input)}, ${j(L.two ? r.input2 || '' : '')}, ${j(r.output)}, ${Math.max(1, Math.round(r.count))}, ${Math.max(1, Math.round(r.seconds * 20))})`).join(',\n')
    : '';
  const fuelList = fuels.map((f) => `            Map.entry(${j(f.item)}, ${Math.max(1, Math.round(f.seconds * 20))})`).join(',\n');

  files.push({ path: `block/${cls}BlockEntity.java`, content: `package ${PKG}.block;

import ${PKG}.ModActions;
import ${PKG}.ModBlockEntities;
import ${PKG}.ModCards;
import ${PKG}.ModContext;
import ${PKG}.ModEffects;
import java.util.List;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.NonNullList;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.tags.TagKey;
import net.minecraft.world.Container;
import net.minecraft.world.ContainerHelper;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ContainerData;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;

/** Inventaire et logique de la machine « ${el.name} » — généré par MC Mod Creator */
public class ${cls}BlockEntity extends BlockEntity implements Container {
    public static final int SLOTS = ${L.size};
    public static final int FUEL = ${FUEL};
    public static final int OUTPUT = ${OUTPUT};

    private record Recipe(String input, String input2, String output, int count, int ticks) {}

    private static final List<Recipe> RECIPES = List.of(
${recipeList}
    );

    private static final Map<String, Integer> FUELS = Map.ofEntries(
${fuelList}
    );

    private final NonNullList<ItemStack> items = NonNullList.withSize(SLOTS, ItemStack.EMPTY);
    private int progress;
    private int maxProgress = 200;
    private int burn;
    private int burnTotal;

    public final ContainerData data = new ContainerData() {
        @Override
        public int get(int index) {
            return switch (index) {
                case 0 -> progress;
                case 1 -> maxProgress;
                case 2 -> burn;
                case 3 -> burnTotal;
                default -> 0;
            };
        }

        @Override
        public void set(int index, int value) {
            switch (index) {
                case 0 -> progress = value;
                case 1 -> maxProgress = value;
                case 2 -> burn = value;
                case 3 -> burnTotal = value;
                default -> { }
            }
        }

        @Override
        public int getCount() {
            return 4;
        }
    };

    public ${cls}BlockEntity(BlockPos pos, BlockState state) {
        super(ModBlockEntities.${CONST}.get(), pos, state);
    }

    private static String id(ItemStack stack) {
        return BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();
    }

    public static int fuelTicks(ItemStack stack) {
        if (stack.isEmpty()) return 0;
        Integer ticks = FUELS.get(id(stack));
        if (ticks != null) return ticks;
        for (Map.Entry<String, Integer> fuel : FUELS.entrySet()) {
            if (fuel.getKey().startsWith("#") && stack.is(TagKey.create(Registries.ITEM, ModActions.rl(fuel.getKey().substring(1))))) return fuel.getValue();
        }
        return 0;
    }

    public static boolean isFuel(ItemStack stack) {
        return fuelTicks(stack) > 0;
    }

    private static boolean matches(ItemStack stack, String id) {
        if (id.isEmpty()) return stack.isEmpty();
        if (stack.isEmpty()) return false;
        if (id.startsWith("#")) return stack.is(TagKey.create(Registries.ITEM, ModActions.rl(id.substring(1))));
        return id(stack).equals(id);
    }

    private Recipe findRecipe() {
        for (Recipe recipe : RECIPES) {
            if (!matches(this.items.get(0), recipe.input())) continue;
${L.two ? '            if (!matches(this.items.get(1), recipe.input2())) continue;\n' : ''}            return recipe;
        }
        return null;
    }

    private boolean canOutput(Recipe recipe) {
        ItemStack out = this.items.get(OUTPUT);
        if (out.isEmpty()) return true;
        return id(out).equals(recipe.output()) && out.getCount() + recipe.count() <= out.getMaxStackSize();
    }

    public void serverTick(Level level, BlockPos pos, BlockState state) {${storage ? '\n        // rangement : aucune fabrication\n    }\n\n    private void unusedTick(Level level, BlockPos pos, BlockState state) {' : ''}
        boolean wasActive = state.getValue(BlockStateProperties.LIT);
        boolean changed = false;
        if (this.burn > 0) this.burn--;
        Recipe recipe = this.findRecipe();
        if (recipe != null && this.canOutput(recipe)) {
${L.fuel ? `            if (this.burn == 0) {
                ItemStack fuel = this.items.get(FUEL);
                int ticks = fuelTicks(fuel);
                if (ticks > 0) {
                    this.burn = ticks;
                    this.burnTotal = ticks;
                    fuel.shrink(1);
                    changed = true;
                }
            }
            if (this.burn > 0) {` : '            {'}
                this.maxProgress = recipe.ticks();
                this.progress++;
                if (this.progress >= this.maxProgress) {
                    this.progress = 0;
                    this.items.get(0).shrink(1);
${L.two ? '                    if (!recipe.input2().isEmpty()) this.items.get(1).shrink(1);\n' : ''}                    ItemStack out = this.items.get(OUTPUT);
                    if (out.isEmpty()) this.items.set(OUTPUT, new ItemStack(ModActions.item(recipe.output()), recipe.count()));
                    else out.grow(recipe.count());
                    this.onCraft(level, pos);
                }
                changed = true;
            }${L.fuel ? ` else if (this.progress > 0) {
                this.progress = Math.max(0, this.progress - 2);
                changed = true;
            }` : ''}
        } else if (this.progress > 0) {
            this.progress = 0;
            changed = true;
        }
        boolean active = ${L.fuel ? 'this.burn > 0' : 'this.progress > 0'};
        if (active != wasActive) {
            level.setBlock(pos, state.setValue(BlockStateProperties.LIT, active), 3);
            changed = true;
        }
        if (changed) this.setChanged();
    }

    private void onCraft(Level level, BlockPos pos) {
        ModContext ctx = ModContext.of(level, pos, null, null);
${c.craftCode || '        // (aucun bloc « quand la machine fabrique »)\n'}    }

    private void saveProgress(CompoundTag tag) {
        tag.putInt("Progress", this.progress);
        tag.putInt("MaxProgress", this.maxProgress);
        tag.putInt("Burn", this.burn);
        tag.putInt("BurnTotal", this.burnTotal);
    }

    private void loadProgress(CompoundTag tag) {
        this.progress = tag.getInt("Progress");
        this.maxProgress = Math.max(1, tag.getInt("MaxProgress"));
        this.burn = tag.getInt("Burn");
        this.burnTotal = tag.getInt("BurnTotal");
    }

${save}

    @Override
    public int getContainerSize() {
        return SLOTS;
    }

    @Override
    public boolean isEmpty() {
        for (ItemStack stack : this.items) if (!stack.isEmpty()) return false;
        return true;
    }

    @Override
    public ItemStack getItem(int slot) {
        return this.items.get(slot);
    }

    @Override
    public ItemStack removeItem(int slot, int amount) {
        ItemStack result = ContainerHelper.removeItem(this.items, slot, amount);
        if (!result.isEmpty()) this.setChanged();
        return result;
    }

    @Override
    public ItemStack removeItemNoUpdate(int slot) {
        return ContainerHelper.takeItem(this.items, slot);
    }

    @Override
    public void setItem(int slot, ItemStack stack) {
        this.items.set(slot, stack);
        if (stack.getCount() > this.getMaxStackSize()) stack.setCount(this.getMaxStackSize());
        this.setChanged();
    }

    @Override
    public boolean canPlaceItem(int slot, ItemStack stack) {
        ${storage ? 'return true;' : 'return slot != OUTPUT && (slot != FUEL || isFuel(stack));'}
    }

    @Override
    public boolean stillValid(Player player) {
        return this.level != null && this.level.getBlockEntity(this.worldPosition) == this
                && player.distanceToSqr(this.worldPosition.getX() + 0.5, this.worldPosition.getY() + 0.5, this.worldPosition.getZ() + 0.5) <= 64.0;
    }

    @Override
    public void clearContent() {
        this.items.clear();
    }
}
` });

  // ---------------------------------------------------------------- Menu
  const slotLines = L.slots.map((sl) => {
    if (sl.role === 'fuel') return `        this.addSlot(new Slot(container, ${sl.index}, ${sl.x}, ${sl.y}) {
            @Override
            public boolean mayPlace(ItemStack stack) {
                return ${cls}BlockEntity.isFuel(stack);
            }
        });`;
    if (sl.role === 'output') return `        this.addSlot(new Slot(container, ${sl.index}, ${sl.x}, ${sl.y}) {
            @Override
            public boolean mayPlace(ItemStack stack) {
                return false;
            }
        });`;
    return `        this.addSlot(new Slot(container, ${sl.index}, ${sl.x}, ${sl.y}));`;
  });
  files.push({ path: `menu/${cls}Menu.java`, content: `package ${PKG}.menu;

import ${PKG}.ModMenus;
import ${PKG}.block.${cls}BlockEntity;
import net.minecraft.world.Container;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ContainerData;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;

/** Interface (côté logique) de « ${el.name} » — généré par MC Mod Creator */
public class ${cls}Menu extends AbstractContainerMenu {
    private final Container container;
    private final ContainerData data;

    public ${cls}Menu(int id, Inventory inventory) {
        this(id, inventory, new SimpleContainer(${cls}BlockEntity.SLOTS), new SimpleContainerData(4));
    }

    public ${cls}Menu(int id, Inventory inventory, Container container, ContainerData data) {
        super(ModMenus.${CONST}.get(), id);
        checkContainerSize(container, ${cls}BlockEntity.SLOTS);
        checkContainerDataCount(data, 4);
        this.container = container;
        this.data = data;
        container.startOpen(inventory.player);
${slotLines.join('\n')}
        for (int row = 0; row < 3; row++) {
            for (int col = 0; col < 9; col++) {
                this.addSlot(new Slot(inventory, col + row * 9 + 9, 8 + col * 18, ${L.invY} + row * 18));
            }
        }
        for (int col = 0; col < 9; col++) {
            this.addSlot(new Slot(inventory, col, 8 + col * 18, ${L.invY + 58}));
        }
        this.addDataSlots(data);
    }

    @Override
    public boolean stillValid(Player player) {
        return this.container.stillValid(player);
    }

    @Override
    public void removed(Player player) {
        super.removed(player);
        this.container.stopOpen(player);
    }

    @Override
    public ItemStack quickMoveStack(Player player, int index) {
        ItemStack result = ItemStack.EMPTY;
        Slot slot = this.slots.get(index);
        if (slot.hasItem()) {
            ItemStack stack = slot.getItem();
            result = stack.copy();
            int size = ${cls}BlockEntity.SLOTS;
            if (index < size) {
                if (!this.moveItemStackTo(stack, size, size + 36, true)) return ItemStack.EMPTY;
            } else if (!this.moveItemStackTo(stack, 0, ${storage ? 'size' : `${cls}BlockEntity.OUTPUT`}, false)) {
                return ItemStack.EMPTY;
            }
            if (stack.isEmpty()) slot.set(ItemStack.EMPTY);
            else slot.setChanged();
            if (stack.getCount() == result.getCount()) return ItemStack.EMPTY;
            slot.onTake(player, stack);
        }
        return result;
    }

    public int progressWidth(int width) {
        int progress = this.data.get(0), max = this.data.get(1);
        return max > 0 && progress > 0 ? progress * width / max : 0;
    }

    public int burnHeight(int height) {
        int burn = this.data.get(2), total = this.data.get(3);
        return total > 0 ? burn * height / total : 0;
    }
}
` });

  // ---------------------------------------------------------------- Écran
  const [ax, ay] = L.arrow;
  const [fx, fy] = L.flame;
  const lay = d.layout;
  const hasBg = !!lay?.background;
  const deco = [
    ...(lay?.rects || []).map((r) => `        g.fill(x + ${Math.round(r.x)}, y + ${Math.round(r.y)}, x + ${Math.round(r.x + r.w)}, y + ${Math.round(r.y + r.h)}, ${argb(r.color)});`),
  ].join('\n');
  const labels = (lay?.labels || []).map((l) => `        g.drawString(this.font, ${j(l.text)}, ${Math.round(l.x)}, ${Math.round(l.y)}, ${argb(l.color)}, false);`).join('\n');
  files.push({ path: `client/${cls}Screen.java`, content: `package ${PKG}.client;

import ${PKG}.ModActions;
import ${PKG}.menu.${cls}Menu;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.Slot;

/** Écran de « ${el.name} » (dessiné sans texture) — généré par MC Mod Creator */
public class ${cls}Screen extends AbstractContainerScreen<${cls}Menu> {
    ${hasBg ? `private static final ResourceLocation BACKGROUND = ModActions.rl("${MOD}:textures/gui/${reg}.png");\n\n    ` : ''}public ${cls}Screen(${cls}Menu menu, Inventory inventory, Component title) {
        super(menu, inventory, title);
        this.imageHeight = ${L.height};
        this.inventoryLabelY = this.imageHeight - 94;
        this.titleLabelX = ${L.title[0]};
        this.titleLabelY = ${L.title[1]};
    }

    @Override
    protected void renderBg(GuiGraphics g, float partialTick, int mouseX, int mouseY) {
        int x = this.leftPos;
        int y = this.topPos;
${hasBg
  ? `        g.blit(BACKGROUND, x, y, 0.0F, 0.0F, this.imageWidth, this.imageHeight, this.imageWidth, this.imageHeight);`
  : `        g.fill(x, y, x + this.imageWidth, y + this.imageHeight, ${argb(d.guiColor)});
        g.renderOutline(x, y, this.imageWidth, this.imageHeight, 0xFF000000);`}
${deco}
        for (Slot slot : this.menu.slots) {
            int sx = x + slot.x, sy = y + slot.y;
            g.fill(sx - 1, sy - 1, sx + 17, sy + 17, 0xFF373737);
            g.fill(sx, sy, sx + 17, sy + 17, 0xFFFFFFFF);
            g.fill(sx, sy, sx + 16, sy + 16, 0xFF8B8B8B);
        }
${storage ? '' : `        g.fill(x + ${ax}, y + ${ay + 5}, x + ${ax + 24}, y + ${ay + 11}, 0xFF8B8B8B);
        g.fill(x + ${ax}, y + ${ay + 5}, x + ${ax} + this.menu.progressWidth(24), y + ${ay + 11}, ${argb(d.accentColor)});
        g.fill(x + ${ax + 24}, y + ${ay + 3}, x + ${ax + 26}, y + ${ay + 13}, 0xFF8B8B8B);`}
${L.fuel && !storage ? `        g.fill(x + ${fx}, y + ${fy}, x + ${fx + 14}, y + ${fy + 13}, 0xFF8B8B8B);
        int h = this.menu.burnHeight(13);
        g.fill(x + ${fx}, y + ${fy + 13} - h, x + ${fx + 14}, y + ${fy + 13}, 0xFFFF8C00);
` : ''}    }

${labels ? `    @Override
    protected void renderLabels(GuiGraphics g, int mouseX, int mouseY) {
        super.renderLabels(g, mouseX, mouseY);
${labels}
    }

` : ''}    @Override
    public void render(GuiGraphics g, int mouseX, int mouseY, float partialTick) {
${A.v121 ? '' : '        this.renderBackground(g);\n'}        super.render(g, mouseX, mouseY, partialTick);
        this.renderTooltip(g, mouseX, mouseY);
    }
}
` });

  return {
    files,
    blockEntityEntry: `    public static final ${A.holderType('BlockEntityType<?>', `BlockEntityType<${cls}BlockEntity>`)} ${CONST} = BLOCK_ENTITIES.register("${reg}",
            () -> BlockEntityType.Builder.of(${cls}BlockEntity::new, ModBlocks.${CONST}.get()).build(null));`,
    menuEntry: `    public static final ${A.holderType('MenuType<?>', `MenuType<${cls}Menu>`)} ${CONST} = MENUS.register("${reg}",
            () -> new MenuType<>(${cls}Menu::new, FeatureFlags.DEFAULT_FLAGS));`,
    imports: { be: `import ${PKG}.block.${cls}BlockEntity;`, menu: `import ${PKG}.menu.${cls}Menu;`, screen: `import ${PKG}.client.${cls}Screen;` },
    screenRegistration: A.neo ? `        event.register(ModMenus.${CONST}.get(), ${cls}Screen::new);` : A.fabric ? `        MenuScreens.register(ModMenus.${CONST}.get(), ${cls}Screen::new);` : `            MenuScreens.register(ModMenus.${CONST}.get(), ${cls}Screen::new);`,
    title: d.title || el.name,
    MAIN,
  };
}

/** Modèles et blockstates d'une machine (orientable + variante allumée) */
export function machineAssets(MOD: string, reg: string) {
  const variants: Record<string, any> = {};
  const rot: Record<string, number> = { north: 0, east: 90, south: 180, west: 270 };
  for (const [facing, y] of Object.entries(rot)) {
    for (const lit of [false, true]) {
      variants[`facing=${facing},lit=${lit}`] = { model: `${MOD}:block/${reg}${lit ? '_on' : ''}`, ...(y ? { y } : {}) };
    }
  }
  // cube à 6 faces : nord = face avant (le blockstate tourne le modèle selon l'orientation)
  const t = (suffix: string) => `${MOD}:block/${reg}${suffix}`;
  const model = (front: string) => ({
    parent: 'minecraft:block/cube',
    textures: { particle: t(''), up: t('_top'), down: t('_bottom'), north: `${MOD}:block/${front}`, south: t('_back'), west: t('_right'), east: t('_left') },
  });
  return {
    blockstate: { variants },
    model: model(`${reg}_front`),
    modelOn: model(`${reg}_front_on`),
  };
}
