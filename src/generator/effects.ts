// Effets visuels : particules (auras, anneaux, spirales…) et textures animées
import type { TextureAnimation, VisualEffect } from '../types';

const j = (s: string) => JSON.stringify(s);
const d = (v: number) => { const x = Number(v) || 0; return Number.isInteger(x) ? `${x}.0` : String(x); };

/** Classe utilitaire Java partagée : affiche une forme de particules côté client ou serveur */
export function modEffectsJava(PKG: string) {
  return `package ${PKG};

import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.particles.ParticleType;
import net.minecraft.core.particles.SimpleParticleType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.Level;

/** Effets de particules (auras, anneaux, spirales…). Généré par MC Mod Creator. */
public final class ModEffects {
    private static final RandomSource RANDOM = RandomSource.create();

    private ModEffects() {}

    private static ParticleOptions particle(String id) {
        ParticleType<?> type = BuiltInRegistries.PARTICLE_TYPE.get(ModActions.rl(id));
        return type instanceof SimpleParticleType simple ? simple : null;
    }

    private static double rnd() {
        return RANDOM.nextDouble() - 0.5;
    }

    /** Affiche une forme animée (appelé chaque tick côté client). */
    public static void client(Level level, double x, double y, double z, String id, String shape, int density, double radius, double speed, double height, long time) {
        ParticleOptions p = particle(id);
        if (p == null) return;
        double t = time * 0.1 * speed;
        int n = Math.max(1, density);
        switch (shape) {
            case "ring" -> {
                for (int i = 0; i < n; i++) {
                    double a = t + i * Math.PI * 2.0 / n;
                    level.addParticle(p, x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, 0.0, 0.0, 0.0);
                }
            }
            case "spiral" -> {
                for (int i = 0; i < n; i++) {
                    double k = (t * 0.25 + i / (double) n) % 1.0;
                    double a = k * Math.PI * 4.0 + t;
                    level.addParticle(p, x + Math.cos(a) * radius, y - height / 2.0 + k * height, z + Math.sin(a) * radius, 0.0, 0.0, 0.0);
                }
            }
            case "orbit" -> {
                int m = Math.max(1, n / 3);
                for (int i = 0; i < m; i++) {
                    double a = t * 2.0 + i * Math.PI * 2.0 / m;
                    level.addParticle(p, x + Math.cos(a) * radius, y + Math.sin(t * 1.3 + i) * 0.3, z + Math.sin(a) * radius, 0.0, 0.0, 0.0);
                }
            }
            case "rise" -> {
                for (int i = 0; i < n; i++) {
                    if (RANDOM.nextFloat() > 0.4F) continue;
                    level.addParticle(p, x + rnd() * 2.0 * radius, y - height / 2.0, z + rnd() * 2.0 * radius, 0.0, 0.04 * speed, 0.0);
                }
            }
            case "column" -> {
                for (int i = 0; i < n; i++) {
                    level.addParticle(p, x + rnd() * 0.3 * radius, y - height / 2.0 + RANDOM.nextDouble() * height, z + rnd() * 0.3 * radius, 0.0, 0.01, 0.0);
                }
            }
            case "sparkle" -> {
                for (int i = 0; i < n; i++) {
                    if (RANDOM.nextFloat() > 0.25F) continue;
                    level.addParticle(p, x + rnd() * 2.0 * radius, y + rnd() * 2.0 * radius, z + rnd() * 2.0 * radius, 0.0, 0.0, 0.0);
                }
            }
            default -> {
                for (int i = 0; i < n; i++) {
                    if (RANDOM.nextFloat() > 0.5F) continue;
                    double dx = rnd() * 2.0 * radius, dy = rnd() * 2.0 * radius, dz = rnd() * 2.0 * radius;
                    level.addParticle(p, x + dx, y + dy, z + dz, -dx * 0.02, 0.01, -dz * 0.02);
                }
            }
        }
    }

    /** Effet ponctuel déclenché par un bloc de programmation (côté serveur, visible par tous). */
    public static void burst(ModContext ctx, Entity target, String id, String shape, double radius) {
        if (!(ctx.level instanceof ServerLevel level)) return;
        ParticleOptions p = particle(id);
        if (p == null) return;
        double x = target != null ? target.getX() : ctx.pos.getX() + 0.5;
        double y = target != null ? target.getY() + target.getBbHeight() / 2.0 : ctx.pos.getY() + 0.5;
        double z = target != null ? target.getZ() : ctx.pos.getZ() + 0.5;
        int n = 28;
        switch (shape) {
            case "ring" -> {
                for (int i = 0; i < n; i++) {
                    double a = i * Math.PI * 2.0 / n;
                    level.sendParticles(p, x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, 1, 0.0, 0.0, 0.0, 0.0);
                }
            }
            case "spiral" -> {
                for (int i = 0; i < n * 2; i++) {
                    double k = i / (n * 2.0);
                    double a = k * Math.PI * 4.0;
                    level.sendParticles(p, x + Math.cos(a) * radius, y - 1.0 + k * 2.5, z + Math.sin(a) * radius, 1, 0.0, 0.0, 0.0, 0.0);
                }
            }
            case "column" -> {
                for (int i = 0; i < n; i++) level.sendParticles(p, x, y - 1.0 + i * 3.0 / n, z, 1, 0.1, 0.0, 0.1, 0.0);
            }
            case "burst" -> level.sendParticles(p, x, y, z, 40, 0.0, 0.0, 0.0, 0.25 * radius);
            default -> level.sendParticles(p, x, y, z, 30, radius * 0.6, radius * 0.6, radius * 0.6, 0.02);
        }
    }
}
`;
}

const call = (e: VisualEffect, x: string, y: string, z: string, time: string, level = 'level') =>
  `ModEffects.client(${level}, ${x}, ${y}, ${z}, ${j(e.particle)}, ${j(e.shape)}, ${Math.max(1, Math.round(e.density))}, ${d(e.radius)}, ${d(e.speed)}, ${d(e.height)}, ${time});`;

/** animateTick d'un bloc (machines : effets « quand active » seulement si allumée) */
export function blockAnimateTick(effects: VisualEffect[] | undefined, machine: boolean): string | null {
  const list = (effects || []).filter((e) => e.when !== 'held' && e.when !== 'moving');
  if (!list.length) return null;
  const lines = list.map((e) => {
    const c = call(e, 'pos.getX() + 0.5', 'pos.getY() + 0.5', 'pos.getZ() + 0.5', 'level.getGameTime()');
    return e.when === 'active' && machine ? `        if (state.getValue(BlockStateProperties.LIT)) ${c}` : `        ${c}`;
  });
  return `    @Override
    public void animateTick(BlockState state, Level level, BlockPos pos, RandomSource random) {
${lines.join('\n')}
    }`;
}

/** Code à insérer dans tick() d'une créature (côté client) */
export function mobEffectsCode(effects: VisualEffect[] | undefined): string {
  const list = effects || [];
  if (!list.length) return '';
  return `        if (this.level().isClientSide()) {
${list.map((e) => {
  const c = call(e, 'this.getX()', 'this.getY() + this.getBbHeight() / 2.0', 'this.getZ()', 'this.level().getGameTime()', 'this.level()');
  return e.when === 'moving' ? `            if (this.getDeltaMovement().horizontalDistanceSqr() > 1.0E-4) ${c}` : `            ${c}`;
}).join('\n')}
        }
`;
}

/** inventoryTick d'un objet : effets autour du porteur */
export function itemEffects(effects: VisualEffect[] | undefined, serverCode = ''): string | null {
  const list = effects || [];
  if (!list.length && !serverCode) return null;
  return `    @Override
    public void inventoryTick(ItemStack stack, Level level, Entity entity, int slot, boolean selected) {
        super.inventoryTick(stack, level, entity, slot, selected);
        if (!level.isClientSide()) {
${serverCode}            return;
        }
${list.map((e) => {
  const c = call(e, 'entity.getX()', 'entity.getY() + entity.getBbHeight() / 2.0', 'entity.getZ()', 'level.getGameTime()');
  return e.when === 'always' ? `        ${c}` : `        if (selected) ${c}`;
}).join('\n')}
    }`;
}

/** Dimensions d'un PNG encodé en base64 (lecture de l'en-tête IHDR) */
export function pngSize(b64: string): { w: number; h: number } | null {
  try {
    const bin = atob(b64.slice(0, 64));
    const u32 = (o: number) => ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0;
    return { w: u32(16), h: u32(20) };
  } catch {
    return null;
  }
}

/** Fichier .png.mcmeta si la texture est une bande d'animation (hauteur multiple de la largeur) */
export function mcmeta(b64: string, anim?: TextureAnimation): string | null {
  const s = pngSize(b64);
  if (!s || s.h <= s.w || s.h % s.w !== 0) return null;
  return JSON.stringify({ animation: { frametime: Math.max(1, Math.round(anim?.frametime ?? 2)), interpolate: !!anim?.interpolate } }, null, 2);
}
