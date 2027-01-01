// Mode DEVELOPER : classe Java ModScript (API simple générée depuis src/catalog/devapi.ts) et
// classe par carte en code (le code de l'utilisateur devient le corps de sa méthode run()).
import { DEV_FUNCTIONS, DEV_VARIABLES } from '../catalog/devapi';
import type { CardData, ModVariable } from '../types';
import { cardKindInfo, paramTypeInfo } from '../lib/cards';
import { initialJava, varKey } from '../lib/variables';
import { translateJs, type JsIssue } from './jsToJava';
import { translatePython } from './pyToJava';

/** Marqueur placé juste avant le code de l'utilisateur dans ModCards.java (sert à ramener les erreurs de compilation à sa ligne) */
export const CODE_MARK = '// >>> mcm-code';

const JAVA_RESERVED = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield '
  + 'ctx entity player target world position eventValue message').split(' '));

/** Nom Java d'un paramètre dans le code (« Points de vie » → points_de_vie) */
export function devParamName(name: string): string {
  let n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_]/g, '_');
  if (!n || /^[0-9]/.test(n) || JAVA_RESERVED.has(n) || DEV_FUNCTIONS.some((f) => f.name === n)) n = 'p_' + n;
  return n;
}

export function modScriptJava(PKG: string, variables: ModVariable[] = []): string {
  const fns = DEV_FUNCTIONS.map((f) => {
    const ret = f.returns.replace('List<', 'java.util.List<');
    return `    /** ${f.doc.replace(/\*\//g, '')} */\n    protected ${ret} ${f.name}(${f.params.map((p) => `${p.type.replace('List<', 'java.util.List<')} ${p.name}`).join(', ')}) {\n        ${f.java}\n    }`;
  }).join('\n\n');
  const vars = variables.map((v) => {
    const init = v.type === 'number' ? initialJava(v) : v.type === 'boolean' ? initialJava(v) : v.type === 'text' ? initialJava(v) : '""';
    const scope = v.scope === 'local' ? 0 : v.scope === 'world' ? 2 : 1;
    return `        m.put(${JSON.stringify(v.name)}, new Object[] { ${JSON.stringify(varKey(v))}, ${scope}, ${v.saved && v.scope !== 'local'}, ${JSON.stringify(v.scope)}, ${init} });`;
  }).join('\n');
  return `package ${PKG};

import java.util.HashMap;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;

/** API simple du mode DEVELOPER (cartes écrites en code). Généré par MC Mod Creator. */
public abstract class ModScript {
    protected final ModContext ctx;
${DEV_VARIABLES.map((v) => `    /** ${v.doc} */\n    protected final ${v.type} ${v.name};`).join('\n')}

    protected ModScript(ModContext ctx) {
        this.ctx = ctx;
${DEV_VARIABLES.map((v) => `        this.${v.name} = ${v.java};`).join('\n')}
    }

${fns}

    // ---- Variables du gestionnaire de variables (par nom) : { clé, portée, sauvegardée, portée (texte), valeur de départ }
    private static final Map<String, Object[]> VARS = new HashMap<>();
    static {
        Map<String, Object[]> m = VARS;
${vars || '        // (aucune variable)'}
    }

    private Object[] varDef(String name) {
        Object[] v = VARS.get(name);
        if (v == null) ModActions.log(ctx, "Variable inconnue : « " + name + " » (voir le gestionnaire de variables)");
        return v;
    }

    private Entity varOwner(Object[] v, Entity owner) {
        if ((int) v[1] != 1) return null;
        return owner != null ? owner : "player".equals(v[3]) ? ctx.player : ctx.entity;
    }

    protected Object varGet(String name, Entity owner) {
        Object[] v = varDef(name);
        return v == null ? null : ModVars.get(ctx, (int) v[1], varOwner(v, owner), (String) v[0], (boolean) v[2]);
    }

    protected void varSet(String name, Entity owner, Object value) {
        Object[] v = varDef(name);
        if (v != null) ModVars.set(ctx, (int) v[1], varOwner(v, owner), (String) v[0], (boolean) v[2], value);
    }

    protected double varInitNum(String name) { Object[] v = VARS.get(name); return v != null && v[4] instanceof Double d ? d : 0.0; }
    protected String varInitText(String name) { Object[] v = VARS.get(name); return v != null && v[4] instanceof String s ? s : ""; }
    protected boolean varInitFlag(String name) { Object[] v = VARS.get(name); return v != null && v[4] instanceof Boolean b && b; }
}
`;
}

/** Type renvoyé par run() selon le type de carte (minuterie : false = arrêter) */
const runType = (kind: CardData['kind']) => (kind === 'timer' ? 'boolean' : cardKindInfo(kind).java);
const runFallback = (kind: CardData['kind']) => (kind === 'timer' ? 'true' : cardKindInfo(kind).fallback);

/** Classe Java d'une carte écrite en code + ligne qui l'appelle depuis la méthode de la carte */
export function cardCodeJava(reg: string, name: string, d: CardData, method: string, paramVars: string[]): { cls: string; call: string; errors: JsIssue[] } {
  const cls = 'Script_' + method.replace(/^card_/, '');
  const ret = runType(d.kind);
  const params = (d.params || []).map((p) => `${paramTypeInfo(p.type).java} ${devParamName(p.name)}`).join(', ');
  const fb = runFallback(d.kind);
  let code = String(d.code || '').replace(/\r\n?/g, '\n');
  let methods = '';
  let errors: JsIssue[] = [];
  if (d.language === 'javascript' || d.language === 'python') {
    // JavaScript / Python : traduits en Java (chaque instruction commence par /*@ligne*/)
    const r = (d.language === 'python' ? translatePython : translateJs)(code, d.params || [], ret as 'void' | 'boolean' | 'double' | 'String');
    errors = r.errors;
    code = errors.length ? '// (code non traduit : corrigez les erreurs signalées dans l’éditeur)' : r.java;
    methods = errors.length ? '' : r.methods;
  } else code = code.replace(/\*\//g, '* /');
  const classJava = `    /** Carte « ${name.replace(/\*\//g, '')} » écrite en Java (mode DEVELOPER) */
    static final class ${cls} extends ModScript {
        ${cls}(ModContext ctx) {
            super(ctx);
        }

        ${ret} run(${params}) {
        if (true) {
${CODE_MARK} card=${reg} name=${JSON.stringify(name)}
${code}
        }
${fb ? `        return ${fb};\n` : ''}        }${methods ? '\n\n' + methods : ''}
    }`;
  const args = paramVars.join(', ');
  const newRun = `new ${cls}(ctx).run(${args})`;
  const call = d.kind === 'timer' ? `            if (!${newRun}) return false;\n`
    : ret === 'void' ? `            ${newRun};\n` : `            if (true) return ${newRun};\n`;
  return { cls: classJava, call, errors };
}
