// Vérification 1 du mode DEVELOPER : problèmes détectés pendant la frappe, sans compiler.
import { DEV_FUNCTIONS, JAVA_KNOWN_CALLS } from './devapi';
import type { CardParam } from '../types';

export interface CodeIssue { line: number; col: number; endCol: number; message: string; severity: 'error' | 'warning' | 'info' }

/** Code « système » (fichiers, réseau, processus, réflexion…) : signalé aux autres joueurs du store */
export const DANGER_RE = /\b(System\s*\.\s*exit|Runtime|ProcessBuilder|Class\s*\.\s*forName|java\s*\.\s*(io|nio|net)|reflect|URLClassLoader|Unsafe)\b/;

/** Vérification 1 : problèmes détectés pendant la frappe (sans compiler) */
export function checkJava(code: string, params: CardParam[] = []): CodeIssue[] {
  const issues: CodeIssue[] = [];
  const lines = code.split('\n');
  const known = new Set([...DEV_FUNCTIONS.map((f) => f.name), ...JAVA_KNOWN_CALLS]);
  const stack: { ch: string; line: number; col: number }[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  lines.forEach((raw, i) => {
    // Sans les chaînes ni les commentaires
    const l = raw.replace(/"(?:[^"\\]|\\.)*"/g, (m) => '"' + ' '.repeat(m.length - 2) + '"').replace(/'(?:[^'\\]|\\.)'/g, "' '").replace(/\/\/.*$/, '');
    for (let c = 0; c < l.length; c++) {
      const ch = l[c];
      if ('([{'.includes(ch)) stack.push({ ch, line: i + 1, col: c + 1 });
      else if (')]}'.includes(ch)) {
        const top = stack.pop();
        if (!top || top.ch !== pairs[ch]) issues.push({ line: i + 1, col: c + 1, endCol: c + 2, severity: 'error', message: `« ${ch} » en trop ou mal placé` });
      }
    }
    if ((raw.match(/"/g) || []).length % 2 === 1 && !/\\"/.test(raw)) issues.push({ line: i + 1, col: 1, endCol: raw.length + 1, severity: 'error', message: 'Guillemet « " » non fermé' });
    for (const m of l.matchAll(/(^|[^.\w])([A-Za-z_]\w*)\s*\(/g)) {
      const name = m[2];
      const prev = l.slice(0, m.index! + m[1].length).trimEnd();
      if (known.has(name) || /\bnew$/.test(prev) || /^[A-Z]/.test(name)) continue;
      const col = m.index! + m[1].length + 1;
      const close = DEV_FUNCTIONS.map((f) => ({ f, d: distance(f.name.toLowerCase(), name.toLowerCase()) })).filter((x) => x.d <= 2).sort((a, c) => a.d - c.d)[0]?.f;
      issues.push({ line: i + 1, col, endCol: col + name.length, severity: 'warning', message: close ? `Fonction inconnue « ${name} » : vouliez-vous « ${close.name} » ?` : `Fonction inconnue « ${name} » (voir l’autocomplétion : Ctrl+Espace)` });
    }
    const danger = DANGER_RE.exec(l);
    if (danger) issues.push({ line: i + 1, col: danger.index + 1, endCol: danger.index + danger[0].length + 1, severity: 'warning', message: 'Code système (fichiers, réseau, processus…) : il sera signalé aux autres joueurs du store (« ☕ Java libre » + avertissement).' });
    const t = l.trim();
    const next = (lines[i + 1] || '').trim();
    if (t && /[\w)"\]]$/.test(t) && !/^(if|else|for|while|do|try|catch|finally|switch|case|default)\b/.test(t) && !/^[.+\-*/&|?:]/.test(next) && !/[,(]$/.test(t) && !/^\{/.test(next)) {
      issues.push({ line: i + 1, col: raw.length, endCol: raw.length + 1, severity: 'info', message: 'Point-virgule « ; » oublié en fin de ligne ?' });
    }
  });
  for (const s of stack) issues.push({ line: s.line, col: s.col, endCol: s.col + 1, severity: 'error', message: `« ${s.ch} » jamais fermé` });
  void params;
  return issues;
}


/** Nombre de lettres à changer pour passer d'un mot à l'autre (pour suggérer le bon nom) */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
