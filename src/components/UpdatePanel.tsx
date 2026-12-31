// Mises à jour de l'application : bandeau global + carte dans les Paramètres
import { useEffect, useState } from 'react';
import { RefreshCw, Download, ExternalLink } from 'lucide-react';
import { api, isDesktop, type UpdateState } from '../api';
import { Btn, Card } from './ui';

export function useUpdate() {
  const [u, setU] = useState<UpdateState | null>(null);
  useEffect(() => {
    if (!isDesktop) return;
    api.updateState().then(setU).catch(() => {});
    return api.on('update:state', setU);
  }, []);
  return u;
}

/** Bandeau en haut de l'écran quand une nouvelle version est prête (ou disponible pour la version portable) */
export function UpdateBanner() {
  const u = useUpdate();
  const [hidden, setHidden] = useState(false);
  if (!u || hidden || (u.status !== 'ready' && u.status !== 'available')) return null;
  return (
    <div className="web-banner update-banner">
      {u.status === 'ready'
        ? <>🎉 La version <b>{u.version}</b> est prête. <Btn small kind="primary" icon={<RefreshCw size={13} />} onClick={() => api.installUpdate()}>Redémarrer et mettre à jour</Btn></>
        : <>🎉 La version <b>{u.version}</b> est disponible. <Btn small kind="primary" icon={<Download size={13} />} onClick={() => api.openUpdatePage()}>Télécharger</Btn></>}
      <Btn small kind="ghost" onClick={() => setHidden(true)}>Plus tard</Btn>
    </div>
  );
}

const label = (u: UpdateState) => {
  switch (u.status) {
    case 'dev': return 'Mode développement : pas de mise à jour automatique.';
    case 'checking': return 'Recherche d’une nouvelle version…';
    case 'latest': return 'Vous avez la dernière version ✔';
    case 'downloading': return `Téléchargement de la version ${u.version ?? ''}… ${u.percent ?? 0} %`;
    case 'ready': return `La version ${u.version} est téléchargée : elle s’installera au prochain redémarrage.`;
    case 'available': return `La version ${u.version} est disponible. La version portable ne peut pas se mettre à jour seule : téléchargez la nouvelle.`;
    case 'error': return `Impossible de vérifier les mises à jour (pas d’internet ?). ${u.error ?? ''}`;
    default: return '';
  }
};

export function UpdateCard() {
  const u = useUpdate();
  if (!u) return null;
  return (
    <Card title="Mises à jour de l’application">
      <p className="muted small">Version installée : <strong>{u.current}</strong>{u.portable ? ' (portable)' : ''}. L’application vérifie toute seule au démarrage et télécharge les nouvelles versions en arrière-plan.</p>
      <p>{label(u)}</p>
      <div className="row gap-s">
        {u.status === 'ready' && <Btn kind="primary" icon={<RefreshCw size={15} />} onClick={() => api.installUpdate()}>Redémarrer et mettre à jour</Btn>}
        {u.status === 'available' && <Btn kind="primary" icon={<Download size={15} />} onClick={() => api.openUpdatePage()}>Télécharger la nouvelle version</Btn>}
        {u.status !== 'dev' && u.status !== 'ready' && <Btn icon={<RefreshCw size={15} />} disabled={u.status === 'checking' || u.status === 'downloading'} onClick={() => api.checkUpdate()}>Vérifier maintenant</Btn>}
        <Btn kind="ghost" icon={<ExternalLink size={15} />} onClick={() => api.openUpdatePage()}>Voir les nouveautés</Btn>
      </div>
    </Card>
  );
}
