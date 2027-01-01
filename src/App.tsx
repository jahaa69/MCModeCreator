import { useEffect, useRef } from 'react';
import { Home as HomeIcon, Boxes, Library, Store, GraduationCap, Settings, Terminal, X, Trash2, Loader2 } from 'lucide-react';
import { flushBeforeClose, useStore, type Page } from './store';
import Home from './pages/Home';
import ProjectEditor from './pages/ProjectEditor';
import LibraryPage from './pages/Library';
import StorePage from './pages/Store';
import TutorialsPage, { TUTORIALS } from './pages/Tutorials';
import SettingsPage from './pages/Settings';
import { isDesktop } from './api';
import { UpdateBanner } from './components/UpdatePanel';

const NAV: { id: Page; label: string; icon: JSX.Element }[] = [
  { id: 'home', label: 'Accueil', icon: <HomeIcon size={20} /> },
  { id: 'editor', label: 'Éditeur', icon: <Boxes size={20} /> },
  { id: 'library', label: 'Bibliothèque', icon: <Library size={20} /> },
  { id: 'store', label: 'Store', icon: <Store size={20} /> },
  { id: 'tutorials', label: 'Tutoriels', icon: <GraduationCap size={20} /> },
  { id: 'settings', label: 'Paramètres', icon: <Settings size={20} /> },
];

export default function App() {
  const { page, go, init, current, consoleOpen, setConsole, toasts, busy, progress, logs, tutorial, setTutorial } = useStore();
  const tuto = TUTORIALS.find((t) => t.id === tutorial?.id);
  useEffect(() => { init(); }, []);
  // Fermeture de la fenêtre pendant qu'une modification attend d'être enregistrée : on l'enregistre puis on ferme
  useEffect(() => {
    let closing = false;
    const onClose = (e: BeforeUnloadEvent) => {
      if (closing || !useStore.getState().dirty) return;
      e.preventDefault();
      e.returnValue = false;
      closing = true;
      flushBeforeClose().finally(() => window.close());
    };
    window.addEventListener('beforeunload', onClose);
    return () => window.removeEventListener('beforeunload', onClose);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); useStore.getState().saveCurrent(); useStore.getState().toast('Enregistré', 'success'); }
      if (e.ctrlKey && e.key === '`') setConsole(!useStore.getState().consoleOpen);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const hasErrors = logs.slice(-50).some((l) => l.level === 'error');

  return (
    <div className="app">
      <nav className="nav">
        <div className="logo" title="MC Mod Creator">⛏️</div>
        {NAV.map((n) => (
          <button key={n.id} className={`nav-btn ${page === n.id ? 'active' : ''}`} onClick={() => go(n.id)} disabled={n.id === 'editor' && !current} title={n.label}>
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
        <div className="nav-spacer" />
        <button className={`nav-btn ${consoleOpen ? 'active' : ''}`} onClick={() => setConsole(!consoleOpen)} title="Console (Ctrl+`)">
          <Terminal size={20} />
          <span>Console{hasErrors && <i className="dot-red" />}</span>
        </button>
      </nav>
      <div className="content">
        <UpdateBanner />
        {!isDesktop && <div className="web-banner">Mode navigateur : la génération, les tests Minecraft et GitHub nécessitent l’application de bureau (<code>npm run dev</code>).</div>}
        <div className="page-wrap">
          {page === 'home' && <Home />}
          {page === 'editor' && <ProjectEditor />}
          {page === 'library' && <LibraryPage />}
          {page === 'store' && <StorePage />}
          {page === 'tutorials' && <TutorialsPage />}
          {page === 'settings' && <SettingsPage />}
        </div>
        {consoleOpen && <Console />}
      </div>
      {tuto && page !== 'tutorials' && (
        <div className="tuto-pill">
          <button onClick={() => go('tutorials')}>🎓 <b>{tuto.title}</b> — étape {Math.min(tutorial!.step + 1, tuto.steps.length)}/{tuto.steps.length} · <u>Continuer</u></button>
          <button className="icon-btn" title="Quitter le tutoriel" onClick={() => setTutorial(null)}><X size={14} /></button>
        </div>
      )}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.text}</div>)}
      </div>
      {(busy || progress) && (
        <div className="busy">
          <Loader2 size={16} className="spin" />
          <span>{progress ? `${progress.label} ${progress.pct >= 0 ? progress.pct + ' %' : ''}` : busy}</span>
          {progress && progress.pct >= 0 && <div className="busy-bar"><div style={{ width: progress.pct + '%' }} /></div>}
        </div>
      )}
    </div>
  );
}

function Console() {
  const { logs, clearLogs, setConsole } = useStore();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [logs.length]);
  return (
    <div className="console">
      <header>
        <strong>Console</strong>
        <span className="muted small">Génération, Gradle, Minecraft de test, Git</span>
        <div className="row gap-xs">
          <button className="icon-btn" onClick={clearLogs} title="Effacer"><Trash2 size={15} /></button>
          <button className="icon-btn" onClick={() => setConsole(false)}><X size={15} /></button>
        </div>
      </header>
      <div className="console-body">
        {logs.map((l, i) => <div key={i} className={`log log-${l.level}`}>{l.line}</div>)}
        <div ref={end} />
      </div>
    </div>
  );
}
