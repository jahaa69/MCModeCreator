// Pont code <-> blocs dans l'onglet « Comportement » d'une carte.
//  - Carte écrite en JavaScript / Python : vue « Code », « Blocs » ou « Les deux » (côte à côte).
//    Le code reste la référence : modifier les blocs réécrit le code, modifier le code reconstruit
//    les blocs. Ce qui n'a pas d'équivalent en blocs apparaît en bloc gris « 📝 code non traduit »
//    et reste inchangé dans le code.
//  - Carte en blocs : le panneau de droite montre le code équivalent en Java, JavaScript ou Python,
//    et propose de continuer la carte en code.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Blocks, Code2, Columns2, Info, TriangleAlert } from 'lucide-react';
const BlocklyEditor = lazy(() => import('./BlocklyEditor'));
import { Btn } from './ui';
import { blocksToCode, cardBodyOf, codeToBlocks, localNames, workspaceFromCode, type CodeLang } from '../lib/codeblocks/convert';
import type { BlocklyJson, CardData, ModElement, ModProject } from '../types';

type View = 'code' | 'blocks' | 'both';
const VIEW_KEY = 'mcm.cardView';
const readView = (): View => { try { const v = localStorage.getItem(VIEW_KEY); return v === 'blocks' || v === 'both' ? v : 'code'; } catch { return 'code'; } };
const saveView = (v: View) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* stockage indisponible */ } };

// =============================================================================================
//  Carte en code (JavaScript / Python)
// =============================================================================================
export function CodeCardView({ el, project, code, onCode, onToBlocks, renderCode }: {
  el: ModElement; project: ModProject; code: string;
  onCode: (code: string) => void;
  /** repasser la carte en blocs (seulement si tout a un équivalent) */
  onToBlocks: (ws: BlocklyJson) => void;
  renderCode: () => ReactNode;
}) {
  const d = el.data as CardData;
  const lang: CodeLang | null = d.language === 'javascript' || d.language === 'python' ? d.language : null;
  const [view, setView] = useState<View>(readView);
  const ctx = useMemo(() => ({ variables: project.variables, params: d.params || [] }), [project.variables, d.params]);

  // Le code envoyé par les blocs ne doit pas reconstruire les blocs (sinon on perdrait la position de l'édition)
  const fromBlocks = useRef<string | null>(null);
  const [src, setSrc] = useState(code);
  useEffect(() => {
    if (code === fromBlocks.current) return;
    const t = setTimeout(() => setSrc(code), view === 'both' ? 600 : 0);
    return () => clearTimeout(t);
  }, [code, view]);

  // en changeant de vue, les blocs repartent du code actuel (qui peut venir des blocs)
  useEffect(() => { setSrc(code); fromBlocks.current = null; }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const conv = useMemo(() => (lang ? codeToBlocks(src, lang, ctx) : null), [src, lang, ctx]);
  // dernière conversion valide (une faute de frappe ne vide pas la vue blocs)
  const good = useRef(conv);
  if (conv && !conv.error) good.current = conv;
  const shown = good.current;
  const version = useRef(0);
  // code « de référence » des blocs affichés, calculé en même temps qu'eux (avant que l'éditeur de blocs ne signale quoi que ce soit)
  const baseline = useRef('');
  const ws = useMemo(() => {
    version.current++;
    const w = shown ? workspaceFromCode(shown) : undefined;
    if (w && lang) baseline.current = blocksToCode(cardBodyOf(w), lang, { ...ctx, locals: localNames(w) }).code;
    return w;
  }, [shown, lang, ctx]);

  const onBlocks = (next: BlocklyJson) => {
    if (!lang) return;
    const out = blocksToCode(cardBodyOf(next), lang, { ...ctx, locals: localNames(next) }).code;
    if (out === baseline.current) return; // simple affichage : on ne réécrit pas le code
    baseline.current = out;
    fromBlocks.current = out;
    onCode(out);
  };
  const pick = (v: View) => { setView(v); saveView(v); };

  if (!lang) return <>{renderCode()}</>;
  const blocksPane = ws && (
    <div className="bridge-blocks">
      <Suspense fallback={<p className="muted" style={{ padding: 20 }}>Chargement des blocs…</p>}>
        <BlocklyEditor key={el.id + ':' + version.current} context="card" value={ws} project={project} element={el} onChange={onBlocks} />
      </Suspense>
    </div>
  );
  return (
    <div className={`bridge view-${view}`}>
      <div className="bridge-bar">
        <div className="bridge-views" role="group" aria-label="Affichage">
          <button className={`chip ${view === 'code' ? 'active' : ''}`} onClick={() => pick('code')}><Code2 size={13} /> Code</button>
          <button className={`chip ${view === 'blocks' ? 'active' : ''}`} onClick={() => pick('blocks')}><Blocks size={13} /> Blocs</button>
          <button className={`chip ${view === 'both' ? 'active' : ''}`} onClick={() => pick('both')}><Columns2 size={13} /> Les deux</button>
        </div>
        {view !== 'code' && conv?.error && <span className="small warn"><TriangleAlert size={13} /> Erreur ligne {conv.error.line} : les blocs montrent la dernière version correcte.</span>}
        {view !== 'code' && !conv?.error && !!shown?.raw && (
          <span className="small muted" title="Ces parties restent écrites en code, inchangées. Elles apparaissent en bloc gris dans la vue Blocs.">
            <Info size={13} /> {shown.raw} partie(s) sans équivalent en blocs (blocs gris 📝), gardée(s) telle(s) quelle(s)
          </span>
        )}
        <span className="grow" />
        {view !== 'code' && (
          <Btn small disabled={!!conv?.error || !!shown?.raw} title={shown?.raw ? 'Impossible : certaines parties n’ont pas d’équivalent en blocs' : 'La carte sera construite avec les blocs (le code est gardé : vous pourrez y revenir)'}
            onClick={() => shown && onToBlocks(workspaceFromCode(shown, el.workspace))}>Repasser la carte en blocs</Btn>
        )}
      </div>
      <div className="bridge-main">
        {view !== 'blocks' && <div className="bridge-code">{renderCode()}</div>}
        {view !== 'code' && blocksPane}
      </div>
    </div>
  );
}

// =============================================================================================
//  Carte en blocs : aperçu du code équivalent
// =============================================================================================
export function BlocksCodePanel({ el, project, java, onToCode }: {
  el: ModElement; project: ModProject; java: string;
  onToCode: (lang: CodeLang, code: string) => void;
}) {
  const [tab, setTab] = useState<'java' | CodeLang>('java');
  const d = el.data as CardData;
  const out = useMemo(() => (tab === 'java' ? null : blocksToCode(cardBodyOf(el.workspace), tab, { variables: project.variables, params: d.params || [], locals: localNames(el.workspace) })), [tab, el.workspace, project.variables, d.params]);
  return (
    <aside className="behavior-code">
      <div className="behavior-code-title bridge-tabs">
        {(['java', 'javascript', 'python'] as const).map((t) => (
          <button key={t} className={`chip ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t === 'java' ? 'Java généré' : t === 'javascript' ? 'JavaScript' : 'Python'}</button>
        ))}
      </div>
      {tab === 'java' ? <pre>{java || '// Glissez « 🃏 ce que fait ma carte » (catégorie Événements) puis construisez son contenu'}</pre> : (
        <>
          <pre>{out?.code || (tab === 'python' ? '# (carte vide)' : '// (carte vide)')}</pre>
          {!!out?.unsupported.length && <p className="small warn" style={{ padding: '0 10px' }}><TriangleAlert size={13} /> Sans équivalent en code : {[...new Set(out.unsupported)].join(', ')}.</p>}
          <div style={{ padding: '0 10px 10px' }}>
            <Btn small kind="primary" disabled={!out || !!out.unsupported.length} onClick={() => out && onToCode(tab, out.code)}
              title="La carte passe en mode DEVELOPER avec ce code (vos blocs sont gardés : vous pourrez y revenir)">
              Continuer cette carte en {tab === 'python' ? 'Python' : 'JavaScript'}
            </Btn>
          </div>
        </>
      )}
    </aside>
  );
}
