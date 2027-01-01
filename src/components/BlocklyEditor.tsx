import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Boxes } from 'lucide-react';
import * as Blockly from 'blockly';
import { blocklyContext, mcTheme, registerBlocks, registerCardBlocks, sanitizeWorkspace, toolboxBlock, toolboxCategories, toolboxFor } from '../blockly/register';
import { EVENT_BLOCKS, FABRIC_UNSUPPORTED_EVENTS } from '../blockly/spec';
import type { ScriptContext } from '../blockly/spec';
import type { DictEntry } from '../catalog/dictionary';
import Dictionary from './Dictionary';
import VariablesManager from './VariablesManager';
import type { BlocklyJson, ModElement, ModProject } from '../types';
import { compileCardHats, compileWorkspace, setCardContext, setVariables } from '../generator/script';

interface Props {
  context: ScriptContext;
  value?: BlocklyJson;
  project: ModProject;
  element?: ModElement;
  onChange: (ws: BlocklyJson) => void;
  onCode?: (code: string) => void;
}

/** Éditeur de programmation visuelle (style Scratch) */
export default function BlocklyEditor({ context, value, project, element, onChange, onCode }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const wsRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const changeRef = useRef(onChange);
  const codeRef = useRef(onCode);
  changeRef.current = onChange;
  codeRef.current = onCode;
  blocklyContext.project = project;
  blocklyContext.element = element ?? null;

  useEffect(() => {
    registerBlocks();
    registerCardBlocks(project);
    const ws = Blockly.inject(host.current!, {
      toolbox: toolboxFor(context, project, element?.id) as any,
      theme: mcTheme(),
      renderer: 'zelos',
      trashcan: true,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, startScale: 0.8, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15, pinch: true },
      grid: { spacing: 24, length: 2, colour: '#2c3140', snap: true },
    });
    wsRef.current = ws;
    ws.registerButtonCallback('mcm_manage_vars', () => openVarsRef.current());
    try {
      if (value?.blocks) Blockly.serialization.workspaces.load(sanitizeWorkspace(value, project) as any, ws);
    } catch (e) {
      console.warn('Chargement Blockly impossible', e);
    }
    const emitCode = () => {
      const json = Blockly.serialization.workspaces.save(ws) as BlocklyJson;
      const cardEls = project.elements.filter((e) => e.type === 'card');
      setCardContext(
        cardEls.map((e) => ({ reg: e.registryName, kind: e.data.kind, params: e.data.params || [], label: e.data.label })),
        element?.type === 'card' ? element.registryName : null,
      );
      setVariables(blocklyContext.project?.variables);
      const hats = compileWorkspace(json, '    ');
      const reactions = cardEls.filter((e) => e.data.kind === 'event')
        .map((e) => ({ type: 'card_on_' + e.registryName, code: compileCardHats(json, e.registryName, '    ') }))
        .filter((h) => json.blocks?.blocks?.some((b) => b.type === h.type));
      codeRef.current?.([...hats, ...reactions].map((h) => `// ${h.type}\n${h.code || '    // (vide)\n'}`).join('\n'));
    };
    emitCode();
    const listener = (e: Blockly.Events.Abstract) => {
      if (e.isUiEvent || ws.isDragging()) return;
      const json = Blockly.serialization.workspaces.save(ws) as BlocklyJson;
      changeRef.current(json);
      emitCode();
    };
    ws.addChangeListener(listener);
    const ro = new ResizeObserver(() => Blockly.svgResize(ws));
    ro.observe(host.current!);
    return () => {
      ro.disconnect();
      ws.dispose();
      wsRef.current = null;
    };
    // L'éditeur est recréé quand on change d'élément (clé React) ; pas à chaque modification.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context]);

  const [dictOpen, setDictOpen] = useState(false);
  const [varsOpen, setVarsOpen] = useState(false);
  const openVarsRef = useRef(() => setVarsOpen(true));
  // Après le gestionnaire : réaffiche les noms des variables (renommées) dans les blocs
  const closeVars = () => {
    setVarsOpen(false);
    for (const blk of wsRef.current?.getAllBlocks(false) || []) {
      if (!blk.type.startsWith('var_')) continue;
      for (const input of blk.inputList) for (const field of input.fieldRow as any[]) { field.doValueUpdate_?.(field.getValue()); field.forceRerender?.(); }
    }
  };
  const categories = useMemo(() => toolboxCategories(), []);
  const categoryOf = useCallback((type: string) => categories.get(type), [categories]);
  // Ajoute un bloc du dictionnaire au milieu de la zone visible (avec les mêmes valeurs par défaut que le menu)
  const insertBlock = (e: DictEntry): string | void => {
    const ws = wsRef.current;
    const type = e.blockType;
    if (!ws || !type) return 'Éditeur indisponible';
    if (e.section === 'event' && !EVENT_BLOCKS[context].some((b) => b.type === type)) return 'Cet événement n’existe pas pour ce type d’élément (voir son groupe dans la fiche).';
    if (e.section === 'event' && project.loader === 'fabric' && FABRIC_UNSUPPORTED_EVENTS.has(type)) return 'Cet événement n’est pas disponible avec Fabric.';
    if (type === 'card_return' && context !== 'card') return 'Ce bloc ne sert que dans une carte personnalisée.';
    if (element && (type === 'card_call_' + element.registryName || type === 'card_on_' + element.registryName)) return 'Une carte ne peut pas s’utiliser elle-même.';
    if (!Blockly.Blocks[type]) return 'Bloc introuvable';
    const view = ws.getMetricsManager().getViewMetrics(true);
    const json = { ...toolboxBlock(context, project, type, element?.id), x: view.left + 40, y: view.top + 40 };
    try { Blockly.serialization.blocks.append(json as any, ws); } catch { return 'Impossible d’ajouter ce bloc'; }
  };

  return (
    <div className={`blockly-wrap ${dictOpen ? 'with-dict' : ''}`}>
      <div ref={host} className="blockly-host" />
      <button className={`btn btn-sm dict-toggle ${dictOpen ? 'btn-primary' : ''}`} onClick={() => setDictOpen(!dictOpen)} title="Chercher un bloc, un objet, une entité, un identifiant…">
        <BookOpen size={14} /> Dictionnaire
      </button>
      <button className="btn btn-sm vars-toggle" onClick={() => setVarsOpen(true)} title="Créer et régler les variables du mod (score, équipe, interrupteur…)">
        <Boxes size={14} /> Variables
      </button>
      {varsOpen && <VariablesManager onClose={closeVars} />}
      {dictOpen && (
        <div className="dict-panel">
          <Dictionary project={project} categoryOf={categoryOf} onInsertBlock={insertBlock} onClose={() => setDictOpen(false)} />
        </div>
      )}
    </div>
  );
}
