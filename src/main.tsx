import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './store';

// accès console / scripts de capture
(window as any).__store = useStore;

/** Évite l'écran blanc : affiche l'erreur et permet de revenir à l'accueil */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h2>Oups, cet écran a rencontré une erreur</h2>
        <pre>{String(this.state.error.stack || this.state.error.message)}</pre>
        <button className="btn btn-primary" onClick={() => { useStore.getState().go('home'); this.setState({ error: null }); }}>Revenir à l’accueil</button>
        <p className="muted small">Votre projet est enregistré automatiquement.</p>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(<ErrorBoundary><App /></ErrorBoundary>);
