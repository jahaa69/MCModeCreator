// « Jouer » : installe le chargeur (Forge / NeoForge / Fabric) et le mod dans le vrai Minecraft, pas à pas.
import { useEffect, useState } from 'react';
import { Download, ExternalLink, FolderOpen, Hammer, RefreshCw, Wand2 } from 'lucide-react';
import type { ModProject } from '../types';
import { api, isDesktop, type PlayStatus } from '../api';
import { familyOf, LOADER_INFO, loaderName } from '../lib/versions';
import { useStore } from '../store';
import { exportCurrent } from '../pages/ProjectEditor';
import { Btn, Modal } from './ui';

/** Nom du dossier de version créé par l'installeur dans .minecraft/versions */
function profileName(p: ModProject) {
  if (p.loader === 'fabric') return `fabric-loader-${p.loaderVersion}-${p.mcVersion}`;
  if (p.loader === 'neoforge') return `neoforge-${p.loaderVersion}`;
  return `${p.mcVersion}-forge-${p.loaderVersion}`;
}

export default function PlayModal({ p, onClose }: { p: ModProject; onClose: () => void }) {
  const { toast, setConsole, log, saveCurrent } = useStore();
  const [status, setStatus] = useState<PlayStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fam = familyOf(p.loader, p.mcVersion);
  const info = LOADER_INFO[p.loader];
  const refresh = () => api.playStatus().then(setStatus).catch(() => {});
  useEffect(() => { if (isDesktop) refresh(); }, []);

  const step = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setConsole(true);
    try { await fn(); } catch (e: any) { toast(e.message, 'error'); log('✖ ' + e.message, 'error'); } finally { setBusy(null); refresh(); }
  };
  const installLoader = (mode: 'auto' | 'gui') => step(`Installation de ${info.name}…`, async () => {
    const r = await api.installLoader({ loader: p.loader, mc: p.mcVersion, loaderVersion: p.loaderVersion, mode });
    toast(r.opened ? 'L’installeur officiel est ouvert : cliquez sur « Install client » puis OK.' : `${info.name} est installé dans Minecraft !`, 'success');
  });
  const buildAndInstall = () => step('Compilation et installation du mod…', async () => {
    if (!fam) throw new Error('Version non supportée');
    await saveCurrent();
    await exportCurrent(p);
    const r = await api.runGradle(p.modId, 'build', fam.gradleJava || fam.java);
    if (r.code !== 0) throw new Error('La compilation a échoué : regardez la console.');
    const res = await api.installMod({ modId: p.modId, loader: p.loader, mcVersion: p.mcVersion, fabricApiVersion: fam.defaultApiVersion });
    toast(`Mod installé : ${res.copied.join(', ')}`, 'success');
  });

  if (!isDesktop) return <Modal title="Jouer avec mon mod" onClose={onClose}><p>Disponible dans l’application de bureau.</p></Modal>;
  const loaderInstalled = !!status?.installed.includes(profileName(p));
  const modInstalled = !!status?.mods.some((m) => m.startsWith(p.modId + '-'));

  return (
    <Modal title={`Jouer avec « ${p.name} » dans votre Minecraft`} onClose={onClose} wide>
      <p className="muted small">Ce mod est un mod <b>{info.emoji} {info.name}</b> pour Minecraft <b>{p.mcVersion}</b>. Suivez les étapes dans l’ordre (une seule fois pour les étapes 1 et 2).</p>
      <ol className="play-steps">
        <li className={status?.hasLauncher ? 'done' : ''}>
          <h4>{status?.hasLauncher ? '✅' : '1️⃣'} Avoir Minecraft (launcher officiel)</h4>
          {status?.hasLauncher
            ? <p className="muted small">Launcher trouvé dans <code>{status.dir}</code>.</p>
            : <><p className="small">Installez le launcher officiel de Minecraft et lancez-le <b>une fois</b> (connexion à votre compte), puis revenez ici.</p>
              <Btn icon={<ExternalLink size={14} />} onClick={() => api.openExternal('https://www.minecraft.net/fr-fr/download')}>Télécharger Minecraft</Btn></>}
        </li>
        <li className={loaderInstalled ? 'done' : ''}>
          <h4>{loaderInstalled ? '✅' : '2️⃣'} Installer {info.name} {p.loaderVersion}</h4>
          <p className="small">{info.name} permet à Minecraft de charger les mods. Un nouveau profil « {info.name} » apparaîtra dans le launcher.</p>
          <div className="row gap-s wrap">
            <Btn kind="primary" icon={<Wand2 size={14} />} disabled={!!busy} onClick={() => installLoader('auto')}>Installer automatiquement</Btn>
            <Btn icon={<Download size={14} />} disabled={!!busy} onClick={() => installLoader('gui')}>Ouvrir l’installeur officiel</Btn>
          </div>
          <p className="muted small">L’installeur est téléchargé depuis le site officiel de {info.name}. Java est installé automatiquement si besoin.</p>
        </li>
        <li className={modInstalled ? 'done' : ''}>
          <h4>{modInstalled ? '✅' : '3️⃣'} Installer votre mod</h4>
          <p className="small">Compile le mod puis le copie dans le dossier <code>mods</code> de Minecraft{p.loader === 'fabric' ? ' (avec Fabric API, obligatoire pour les mods Fabric)' : ''}. Refaites cette étape après chaque modification.</p>
          <div className="row gap-s wrap">
            <Btn kind="success" icon={<Hammer size={14} />} disabled={!!busy} onClick={buildAndInstall}>Compiler et installer</Btn>
            <Btn icon={<FolderOpen size={14} />} onClick={() => api.openMinecraftDir('mods')}>Ouvrir le dossier mods</Btn>
          </div>
          {!!status?.mods.length && <p className="muted small">Dans le dossier mods : {status.mods.join(', ')}</p>}
        </li>
        <li>
          <h4>4️⃣ Jouer !</h4>
          <p className="small">Ouvrez le launcher Minecraft, choisissez le profil <b>{info.name} {p.mcVersion}</b> (en bas à gauche, à côté de « Jouer »), puis cliquez sur <b>Jouer</b>.</p>
        </li>
      </ol>
      <div className="row gap-s">
        <Btn small kind="ghost" icon={<RefreshCw size={13} />} onClick={refresh}>Actualiser</Btn>
        {busy && <span className="muted small">⏳ {busy}</span>}
      </div>
      <p className="muted small">Pour partager le mod : donnez le fichier .jar (dossier <code>build/libs</code> du projet) à vos amis ; ils suivent les étapes 1 et 2 puis le placent dans leur dossier <code>mods</code>. Ils peuvent aussi télécharger {loaderName(p.loader)} sur le site officiel.</p>
    </Modal>
  );
}
