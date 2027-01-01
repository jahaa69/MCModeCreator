// Éditeur de code du mode DEVELOPER (Monaco, le moteur de VS Code, embarqué hors ligne).
// Autocomplétion, info-bulles et vérifications pendant la frappe viennent de src/catalog/devapi.ts.
import { useEffect, useRef, useState } from 'react';
import { BookOpen, GraduationCap } from 'lucide-react';
import * as monaco from 'monaco-editor/editor/editor.api.js';
// editor.api.js ne contient AUCUNE fonctionnalité (suggestions Ctrl+Espace, survol,
// aide des paramètres, snippets, recherche…) : on les enregistre toutes.
import 'monaco-editor/features/register.all.js';
import 'monaco-editor/languages/definitions/java/register.js';
import 'monaco-editor/languages/definitions/javascript/register.js';
import 'monaco-editor/languages/definitions/python/register.js';
import { translatePython } from '../generator/pyToJava';
import { translateJs } from '../generator/jsToJava';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import { DEV_FUNCTIONS, DEV_VARIABLES, devSignature } from '../catalog/devapi';
import { checkJava, type CodeIssue } from '../catalog/devcheck';
import { pickerOptions } from './McPicker';
import Dictionary from './Dictionary';
import DevDocs from './DevDocs';
import type { DictEntry } from '../catalog/dictionary';
import type { CardParam, ModProject } from '../types';
import { paramTypeInfo } from '../lib/cards';
import { devParamName } from '../generator/devcode';

(self as any).MonacoEnvironment = { getWorker: () => new EditorWorker() };

/** Contexte courant (projet + paramètres de la carte) lu par les fournisseurs Monaco, enregistrés une seule fois */
const current: { project: ModProject | null; params: CardParam[] } = { project: null, params: [] };
import { toJsExample, toPyExample, type DevLanguage } from '../catalog/devexamples';
import { BLOCK_BY_CODE, mcHasBody, mcParams } from '../lib/codeblocks/mapping';
export { toJsExample, toPyExample, type DevLanguage };

let registered = false;
function registerJavaHelpers() {
  if (registered) return;
  registered = true;
  for (const lang of ['java', 'javascript', 'python'] as DevLanguage[]) registerLanguage(lang);
}

function registerLanguage(lang: DevLanguage) {
  const ex = (s: string) => (lang === 'javascript' ? toJsExample(s) : lang === 'python' ? toPyExample(s) : s);
  if (lang === 'java') monaco.editor.defineTheme('mcm-dark', {
    base: 'vs-dark', inherit: true,
    rules: [{ token: 'comment', foreground: '7f8aa3', fontStyle: 'italic' }, { token: 'string', foreground: 'a5d6a7' }, { token: 'keyword', foreground: 'ffb86c' }],
    colors: { 'editor.background': '#1b1e26', 'editorLineNumber.foreground': '#4a5163', 'editor.lineHighlightBackground': '#232733' },
  });
  const byName = new Map(DEV_FUNCTIONS.map((f) => [f.name, f]));

  monaco.languages.registerCompletionItemProvider(lang, {
    triggerCharacters: ['"', ':', '.'],
    provideCompletionItems(model, position) {
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
      // mc.… : tous les blocs du catalogue (JavaScript / Python)
      if (lang !== 'java' && /\bmc\.\w*$/.test(line)) {
        return {
          suggestions: [...BLOCK_BY_CODE.values()].map((f) => {
            const ps = mcParams(f).map((p) => p.name || p.field.toLowerCase());
            const body = mcHasBody(f);
            const insert = lang === 'python' && body ? `${f.code}(${ps.map((p, i) => `\${${i + 1}:${p}}`).join(', ')}):\n    \${0:pass}` : `${f.code}(${[...ps.map((p, i) => `\${${i + 1}:${p}}`), ...(body ? ['() => {\n\t$0\n}'] : [])].join(', ')})`;
            return {
              label: f.code, kind: monaco.languages.CompletionItemKind.Function, range,
              detail: `bloc « ${f.label.replace(/%\d+/g, '…').replace(/\s+/g, ' ').trim()} »`,
              documentation: { value: `${f.description}\n\n\`mc.${f.code}(${[...ps, ...(body ? ['() => { … }'] : [])].join(', ')})\`${lang === 'python' && body ? `\n\nEn Python : \`with mc.${f.code}(${ps.join(', ')}):\` puis les actions en dessous (indentées).` : ''}` },
              insertText: insert, insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              // Python : un bloc « faire… » s'écrit « with mc.xxx(…): » → on ajoute « with » s'il manque
              ...(lang === 'python' && body && !/with\s+mc\.\w*$/.test(line) ? { additionalTextEdits: [{ range: new monaco.Range(position.lineNumber, line.search(/mc\.\w*$/) + 1, position.lineNumber, line.search(/mc\.\w*$/) + 1), text: 'with ' }] } : {}),
            };
          }),
        };
      }
      // Dans des guillemets : identifiants Minecraft (ou noms de variables) selon le paramètre de la fonction
      const quotes = (line.match(/"/g) || []).length;
      if (quotes % 2 === 1) {
        const before = line.slice(0, line.lastIndexOf('"'));
        const call = /(\w+)\s*\(([^()]*)$/.exec(before);
        const fn = call && byName.get(call[1]);
        const arg = call ? call[2].split(',').length - 1 : -1;
        const kind = fn?.params[arg]?.mc;
        const start = line.lastIndexOf('"') + 2;
        const r = new monaco.Range(position.lineNumber, start, position.lineNumber, position.column);
        if (kind === 'variable') {
          return { suggestions: (current.project?.variables || []).map((v) => ({ label: v.name, kind: monaco.languages.CompletionItemKind.Variable, insertText: v.name, detail: `variable ${v.type}`, range: r })) };
        }
        if (kind) {
          return {
            suggestions: pickerOptions(kind, current.project, kind === 'entity' || kind === 'item' || kind === 'block').slice(0, 3000).map((o) => ({
              label: `${o.value}`, detail: o.label, kind: monaco.languages.CompletionItemKind.Value, insertText: o.value, filterText: `${o.value} ${o.label}`, range: r,
            })),
          };
        }
        return { suggestions: [] };
      }
      if (/\.\s*\w*$/.test(line)) return { suggestions: [] }; // méthode d'un objet Java : pas nos fonctions
      const suggestions: monaco.languages.CompletionItem[] = [
        ...DEV_FUNCTIONS.map((f) => ({
          label: f.name, kind: monaco.languages.CompletionItemKind.Function, detail: devSignature(f),
          documentation: { value: `${f.doc}\n\n\`\`\`${lang}\n${ex(f.example)}\n\`\`\`` },
          insertText: `${f.name}(${f.params.map((p, i) => (p.mc ? `"\${${i + 1}:${p.name}}"` : `\${${i + 1}:${p.name}}`)).join(', ')})`,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, range, sortText: '1' + f.name,
        })),
        ...DEV_VARIABLES.map((v) => ({ label: v.name, kind: monaco.languages.CompletionItemKind.Variable, detail: v.type, documentation: v.doc, insertText: v.name, range, sortText: '0' + v.name })),
        ...current.params.map((p) => ({
          label: devParamName(p.name), kind: monaco.languages.CompletionItemKind.Variable, detail: `paramètre (${paramTypeInfo(p.type).label})`,
          documentation: paramTypeInfo(p.type).help, insertText: devParamName(p.name), range, sortText: '0' + p.name,
        })),
        ...(lang === 'python' ? [
          ['si', 'if ${1:condition}:\n\t$0', 'if …:'],
          ['sinon', 'if ${1:condition}:\n\t$2\nelse:\n\t$0', 'if … else'],
          ['pour', 'for i in range(${1:10}):\n\t$0', 'boucle de 0 à N'],
          ['pourchaque', 'for e in entitiesNear("${1:*}", ${2:8}):\n\t$0', 'pour chaque entité autour'],
          ['fonction', 'def ${1:nom}(${2:x}):\n\t$0', 'déclarer une fonction'],
        ] : [
          ['si', 'if (${1:condition}) {\n\t$0\n}', 'if (…) { … }'],
          ['sinon', 'if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}', 'if … else …'],
          lang === 'javascript' ? ['pour', 'for (let i = 0; i < ${1:10}; i++) {\n\t$0\n}', 'boucle de 0 à N'] : ['pour', 'for (int i = 0; i < ${1:10}; i++) {\n\t$0\n}', 'boucle de 0 à N'],
          lang === 'javascript'
            ? ['pourchaque', 'for (const e of entitiesNear("${1:*}", ${2:8})) {\n\t$0\n}', 'pour chaque entité autour']
            : ['pourchaque', 'for (Entity e : entitiesNear("${1:*}", ${2:8})) {\n\t$0\n}', 'pour chaque entité autour'],
          ...(lang === 'javascript' ? [['fonction', 'function ${1:nom}(${2:x}) {\n\t$0\n}', 'déclarer une fonction'], ['variable', 'let ${1:nom} = ${2:0};', 'déclarer une variable']] : []),
        ]).map(([label, text, detail]) => ({
          label, detail, kind: monaco.languages.CompletionItemKind.Snippet, insertText: text,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, range, sortText: '2' + label,
        })),
      ];
      return { suggestions };
    },
  });

  monaco.languages.registerHoverProvider(lang, {
    provideHover(model, position) {
      const w = model.getWordAtPosition(position);
      if (!w) return null;
      const f = byName.get(w.word);
      const v = DEV_VARIABLES.find((x) => x.name === w.word);
      const p = current.params.find((x) => devParamName(x.name) === w.word);
      const text = f ? `**${devSignature(f)}**\n\n${f.doc}\n\n\`\`\`${lang}\n${ex(f.example)}\n\`\`\``
        : v ? `**${v.name}** : ${v.type}\n\n${v.doc}` : p ? `**${w.word}** : paramètre de la carte (${paramTypeInfo(p.type).label})` : null;
      return text ? { contents: [{ value: text }] } : null;
    },
  });

  monaco.languages.registerSignatureHelpProvider(lang, {
    signatureHelpTriggerCharacters: ['(', ','],
    provideSignatureHelp(model, position) {
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const call = /(\w+)\s*\(([^()]*)$/.exec(line);
      const f = call && byName.get(call[1]);
      if (!f) return null;
      return {
        value: {
          signatures: [{ label: devSignature(f), documentation: f.doc, parameters: f.params.map((p) => ({ label: `${p.type} ${p.name}` })) }],
          activeSignature: 0, activeParameter: call![2].split(',').length - 1,
        },
        dispose() {},
      };
    },
  });
}

interface Props {
  value: string;
  onChange: (code: string) => void;
  project: ModProject;
  params: CardParam[];
  /** Ce que la carte doit renvoyer (affiché en aide) */
  returns: string;
  language?: DevLanguage;
}

export default function CodeEditor({ value, onChange, project, params, returns, language = 'java' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const edRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  current.project = project;
  current.params = params;
  const [issues, setIssues] = useState<CodeIssue[]>([]);
  const [panel, setPanel] = useState<'' | 'dict' | 'docs'>('');
  const dictOpen = panel !== '';

  useEffect(() => {
    registerJavaHelpers();
    const ed = monaco.editor.create(host.current!, {
      value, language, theme: 'mcm-dark', automaticLayout: true, fontSize: 14, minimap: { enabled: false },
      tabSize: 4, scrollBeyondLastLine: false, fixedOverflowWidgets: true, wordBasedSuggestions: 'off',
    });
    edRef.current = ed;
    const check = () => {
      const model = ed.getModel();
      if (!model) return;
      const list: CodeIssue[] = language !== 'java'
        ? (language === 'python' ? translatePython : translateJs)(model.getValue(), current.params, returns as 'void' | 'boolean' | 'double' | 'String').errors.map((x) => ({ line: x.line, col: x.col, endCol: x.col + 1 + Math.max(0, (model.getLineContent(Math.min(x.line, model.getLineCount())).length - x.col)), message: x.message, severity: 'error' as const }))
        : checkJava(model.getValue(), current.params);
      setIssues(list);
      monaco.editor.setModelMarkers(model, 'mcm', list.map((x) => ({
        startLineNumber: x.line, endLineNumber: x.line, startColumn: x.col, endColumn: x.endCol, message: x.message,
        severity: x.severity === 'error' ? monaco.MarkerSeverity.Error : x.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
      })));
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    check();
    const sub = ed.onDidChangeModelContent(() => {
      changeRef.current(ed.getValue());
      clearTimeout(timer);
      timer = setTimeout(check, 350);
    });
    return () => { clearTimeout(timer); sub.dispose(); ed.getModel()?.dispose(); ed.dispose(); edRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Code changé ailleurs (vue blocs) : on remplace le texte en gardant l'historique (Ctrl+Z possible)
  useEffect(() => {
    const ed = edRef.current;
    const model = ed?.getModel();
    if (!ed || !model || model.getValue() === value) return;
    ed.executeEdits('blocs', [{ range: model.getFullModelRange(), text: value }]);
    ed.pushUndoStop();
  }, [value]);

  /** Insère du texte à la place de la sélection (depuis le dictionnaire) */
  const insertCode = (e: DictEntry): string | void => {
    const ed = edRef.current;
    if (!ed) return 'Éditeur indisponible';
    const text = e.key.startsWith('dev:') ? (language === 'javascript' ? toJsExample(e.example!) : language === 'python' ? toPyExample(e.example!) : e.example!) : e.section === 'variable' ? e.id : `"${e.id}"`;
    ed.executeEdits('dictionary', [{ range: ed.getSelection()!, text, forceMoveMarkers: true }]);
    ed.focus();
  };

  /** Insère un exemple de la documentation (sur une nouvelle ligne si le curseur n'est pas en début de ligne) */
  const insertDoc = (text: string) => {
    const ed = edRef.current;
    const sel = ed?.getSelection();
    if (!ed || !sel) return;
    const before = ed.getModel()?.getLineContent(sel.startLineNumber).slice(0, sel.startColumn - 1) || '';
    ed.executeEdits('docs', [{ range: sel, text: (before.trim() ? '\n' : '') + text + '\n', forceMoveMarkers: true }]);
    ed.focus();
  };

  const errors = issues.filter((x) => x.severity === 'error').length;
  const warnings = issues.filter((x) => x.severity === 'warning').length;
  return (
    <div className={`code-wrap ${dictOpen ? 'with-dict' : ''}`}>
      <div className="code-head">
        <span className="muted small">
          {language === 'javascript' ? '🟨 JavaScript' : language === 'python' ? '🐍 Python' : '☕ Java'} · variables : <code>entity</code> <code>player</code> <code>target</code>
          {params.length > 0 && <> · paramètres : {params.map((p) => <code key={p.name}>{devParamName(p.name)}</code>)}</>}
          {returns !== 'void' && <> · renvoyez un <b>{returns}</b> avec <code>return …;</code></>}
          {' '}· <b>Ctrl+Espace</b> : suggestions
        </span>
        <span className={`small ${errors ? 'danger' : warnings ? 'warn' : 'ok'}`}>{errors ? `❌ ${errors} erreur(s)` : warnings ? `⚠ ${warnings} avertissement(s)` : '✔ aucun problème détecté'}</span>
        <button className={`btn btn-sm ${panel === 'docs' ? 'btn-primary' : ''}`} onClick={() => setPanel(panel === 'docs' ? '' : 'docs')} title="Guide, syntaxe, toutes les fonctions, débogage"><GraduationCap size={14} /> Documentation</button>
        <button className={`btn btn-sm ${panel === 'dict' ? 'btn-primary' : ''}`} onClick={() => setPanel(panel === 'dict' ? '' : 'dict')}><BookOpen size={14} /> Dictionnaire</button>
      </div>
      <div className="code-main">
        <div ref={host} className="code-host" />
        {panel === 'dict' && <div className="dict-panel"><Dictionary project={project} code onInsertCode={insertCode} onClose={() => setPanel('')} /></div>}
        {panel === 'docs' && <div className="dict-panel docs-panel"><DevDocs language={language} onInsert={insertDoc} onClose={() => setPanel('')} /></div>}
      </div>
    </div>
  );
}
