// Mode DEVELOPER : classe Java ModScript (API simple générée depuis src/catalog/devapi.ts) et
// classe par carte en code (le code de l'utilisateur devient le corps de sa méthode run()).
import { DEV_FUNCTIONS, DEV_VARIABLES } from '../catalog/devapi';
import { javaComment } from './javaText';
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

export function modScriptJava(PKG: string, variables: ModVariable[] = [], modId = 'mcmod'): string {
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

    // ---- Erreur pendant le jeu dans une carte en code : message clair (carte + ligne), le jeu continue
    private static final Map<String, Long> LAST_ERROR = new HashMap<>();

    /** lines = { 1re ligne Java du code } (Java) ou { 1re ligne, ligne utilisateur de chaque ligne Java… } (JavaScript / Python) */
    public static void cardError(ModContext ctx, String card, String cls, int[] lines, Throwable t) {
        int line = -1;
        for (StackTraceElement el : t.getStackTrace()) {
            if (!el.getClassName().endsWith("$" + cls) || el.getLineNumber() < lines[0]) continue;
            int i = el.getLineNumber() - lines[0];
            line = lines.length == 1 ? i + 1 : i + 1 < lines.length ? lines[i + 1] : -1;
            if (line > 0) break;
        }
        String why = t instanceof NullPointerException ? "quelque chose est vide (null) : une entité, un joueur ou une cible absente ? Testez-la avec exists(...) avant"
            : t instanceof ArithmeticException ? "calcul impossible (division par zéro ?)"
            : t instanceof StackOverflowError ? "une fonction s'appelle elle-même sans fin"
            : t instanceof ClassCastException ? "une valeur n'a pas le type attendu (nombre / texte / entité)"
            : t instanceof IndexOutOfBoundsException ? "élément de liste introuvable (liste trop courte ?)"
            : t instanceof NumberFormatException ? "ce texte n'est pas un nombre"
            : t.getClass().getSimpleName() + (t.getMessage() != null ? " : " + t.getMessage() : "");
        String text = "⚠ Carte « " + card + " »" + (line > 0 ? ", ligne " + line : "") + " : " + why;
        org.slf4j.LoggerFactory.getLogger("${modId}").error(text, t);
        long now = System.currentTimeMillis();
        Long last = LAST_ERROR.get(card);
        if (last != null && now - last < 5000) return; // pas plus d'un message toutes les 5 s par carte
        LAST_ERROR.put(card, now);
        if (ctx.level == null || ctx.level.isClientSide()) return;
        net.minecraft.network.chat.Component msg = net.minecraft.network.chat.Component.literal(text + " (le reste de la carte est ignoré cette fois)");
        if (ctx.player != null) ctx.player.sendSystemMessage(msg);
        else if (ctx.level.getServer() != null) ctx.level.getServer().getPlayerList().broadcastSystemMessage(msg, false);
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
  const classJava = `    /** Carte « ${javaComment(name)} » écrite en Java (mode DEVELOPER) */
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

        /** Lignes de votre code (messages d'erreur en jeu) ; rempli par fillLineMaps */
        static final int[] MCM_LINES = { ${LINES_MARK} };
    }`;
  const args = paramVars.join(', ');
  const newRun = `new ${cls}(ctx).run(${args})`;
  const inner = d.kind === 'timer' ? `if (!${newRun}) return false;`
    : ret === 'void' ? `${newRun};` : `if (true) return ${newRun};`;
  // une erreur pendant le jeu (entité absente, division par zéro…) : message au joueur + journal, le jeu continue
  const onError = d.kind === 'timer' ? ' return false;' : ret === 'void' ? '' : ` return ${fb};`;
  const call = `            try {
                ${inner}
            } catch (Throwable mcmErr) {
                ModScript.cardError(ctx, ${JSON.stringify(name)}, "${cls}", ${cls}.MCM_LINES, mcmErr);${onError}
            }
`;
  return { cls: classJava, call, errors };
}

const LINES_MARK = '/*mcm-lines*/';

/** Remplit MCM_LINES de chaque classe de carte en code (après assemblage de ModCards.java : les numéros de ligne sont connus).
 *  Le remplacement se fait sur une seule ligne : aucune ligne du fichier ne bouge. */
export function fillLineMaps(java: string): string {
  const lines = java.split('\n');
  let start = -1;
  let map: number[] = [];
  let cur = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith(CODE_MARK)) { start = i + 2; map = []; cur = 0; continue; }
    if (start < 0) continue;
    if (l.includes(LINES_MARK)) {
      lines[i] = l.replace(LINES_MARK, map.some((x) => x > 0) ? [start, ...map].join(', ') : String(start));
      start = -1;
      continue;
    }
    const m = l.match(/\/\*@(\d+)\*\//);
    if (m) cur = Number(m[1]);
    map.push(cur);
  }
  return lines.join('\n');
}
