import { useEffect, useRef } from 'react';
import * as Blockly from 'blockly';
import { blocklyContext, mcTheme, registerBlocks, registerCardBlocks, toolboxFor } from '../blockly/register';
import type { ScriptContext } from '../blockly/spec';
import type { BlocklyJson, ModElement, ModProject } from '../types';
import { compileWorkspace, setCardContext } from '../generator/script';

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
    try {
      if (value?.blocks) Blockly.serialization.workspaces.load(value as any, ws);
    } catch (e) {
      console.warn('Chargement Blockly impossible', e);
    }
    const emitCode = () => {
      const json = Blockly.serialization.workspaces.save(ws) as BlocklyJson;
      setCardContext(
        project.elements.filter((e) => e.type === 'card').map((e) => ({ reg: e.registryName, kind: e.data.kind, params: e.data.params || [] })),
        element?.type === 'card' ? element.data.kind : null,
      );
      const hats = compileWorkspace(json, '    ');
      codeRef.current?.(hats.map((h) => `// ${h.type}\n${h.code || '    // (vide)\n'}`).join('\n'));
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

  return <div ref={host} className="blockly-host" />;
}
