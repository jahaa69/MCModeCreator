// Choix du dossier de travail (Paramètres + création de compte)
import { useEffect, useState } from 'react';
import { FolderOpen, RotateCcw } from 'lucide-react';
import { api, isDesktop } from '../api';
import { Btn, TextInput } from './ui';

export function WorkspacePicker({ value, onChange, showOpen }: { value: string; onChange: (dir: string) => void; showOpen?: boolean }) {
  const [def, setDef] = useState('');
  useEffect(() => { if (isDesktop) api.defaultWorkspace().then(setDef).catch(() => {}); }, []);
  const inDocuments = /[\\/](Documents|OneDrive)[\\/]?/i.test(value);
  return (
    <>
      <div className="row gap-s">
        <TextInput mono value={value} onChange={onChange} />
        <Btn icon={<FolderOpen size={15} />} onClick={async () => { const d = await api.pickDir(); if (d) onChange(d); }}>Choisir</Btn>
        {def && value !== def && <Btn kind="ghost" icon={<RotateCcw size={14} />} title={def} onClick={() => onChange(def)}>Par défaut</Btn>}
        {showOpen && <Btn onClick={() => api.ensureWorkspace().then(api.openPath).catch(() => {})}>Ouvrir</Btn>}
      </div>
      {inDocuments && (
        <p className="small" style={{ color: '#ffc58a' }}>⚠ Ce dossier est dans « Documents » ou OneDrive : certains antivirus y bloquent Java et empêchent de compiler. Préférez le dossier par défaut.</p>
      )}
    </>
  );
}
