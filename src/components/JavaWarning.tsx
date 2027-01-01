// Badge « Java libre » et avertissement affiché avant de télécharger / importer un projet ou un
// préréglage qui contient des cartes écrites en Java (code non limité à l'API de l'application).
import { Badge, Btn, Modal } from './ui';
import type { CodeInfo } from '../lib/codeSafety';

/** Badges du store / de la bibliothèque à partir des compteurs publiés (ou d'une analyse locale) */
export function CodeBadges({ java = 0, scripts = 0, system = 0 }: { java?: number; scripts?: number; system?: number }) {
  return <>
    {java > 0 && <span title={`${java} carte(s) en Java libre : ce code n’est pas limité aux fonctions de l’application. Avertissement avant téléchargement.`}><Badge color={system ? '#ef5350' : '#ff9800'}>☕ Java libre{system ? ' ⚠' : ''}</Badge></span>}
    {scripts > 0 && <span title={`${scripts} carte(s) en Python / JavaScript : traduites par l’application et limitées à ses fonctions (sûr).`}><Badge color="#26a69a">💻 code sûr</Badge></span>}
  </>;
}

export function JavaWarning({ what, info, onCancel, onConfirm, confirmLabel = 'Je comprends, continuer' }: {
  what: string; info: CodeInfo; onCancel: () => void; onConfirm: () => void; confirmLabel?: string;
}) {
  return (
    <Modal title="☕ Ce contenu contient du Java libre" onClose={onCancel}
      footer={<><Btn onClick={onCancel}>Annuler</Btn><Btn kind="danger" onClick={onConfirm}>{confirmLabel}</Btn></>}>
      <p><b>{what}</b> contient {info.java.length} carte(s) écrite(s) en <b>Java libre</b> : {info.java.map((n) => `« ${n} »`).join(', ')}.</p>
      <p className="muted">Contrairement aux blocs, au Python et au JavaScript (limités aux fonctions de l’application), le Java libre peut <b>tout faire sur l’ordinateur</b> qui lance le mod : lire ou effacer des fichiers, se connecter à Internet… La plupart du temps c’est sans danger, mais ne continuez que si vous faites confiance à l’auteur.</p>
      {info.system.length > 0 && (
        <div className="warn-box">
          <b>⚠ Code « système » repéré</b> (fichiers, réseau, programmes…) :
          <ul className="small">
            {info.system.slice(0, 8).map((s, i) => <li key={i}>« {s.card} », ligne {s.line} : <code>{s.text}</code></li>)}
          </ul>
        </div>
      )}
      <p className="muted small">Vous pourrez lire ce code avant de tester : ouvrez chaque carte, onglet « Code (Java) ».</p>
    </Modal>
  );
}
