// Gestionnaire de variables du mod : nom, type, portée, sauvegarde, valeur de départ.
import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { ModVariable, VariableScope, VariableType } from '../types';
import { VAR_SCOPES, VAR_TYPES, newVariable, varScopeInfo, varTypeInfo } from '../lib/variables';
import { Btn, Modal, Select, TextInput, Toggle } from './ui';

/** Nombre d'éléments dont les blocs utilisent la variable */
const usesOf = (id: string, elements: { workspace?: unknown }[]) => elements.filter((e) => e.workspace && JSON.stringify(e.workspace).includes(`"${id}"`)).length;

export default function VariablesManager({ onClose }: { onClose: () => void }) {
  const { current, updateProject, toast } = useStore();
  if (!current) return null;
  const vars = current.variables || [];
  const save = (list: ModVariable[]) => updateProject({ variables: list });
  const patch = (id: string, p: Partial<ModVariable>) => save(vars.map((v) => (v.id === id ? { ...v, ...p } : v)));
  const add = () => save([...vars, newVariable(vars)]);
  const remove = (v: ModVariable) => {
    const n = usesOf(v.id, current.elements);
    if (n && !window.confirm(`« ${v.name} » est utilisée dans ${n} élément(s). Les blocs resteront mais ne feront plus rien. Supprimer quand même ?`)) return;
    save(vars.filter((x) => x.id !== v.id));
  };
  const rename = (v: ModVariable, name: string) => {
    const clean = name.replace(/[{}"\\]/g, '').slice(0, 40);
    if (vars.some((x) => x.id !== v.id && x.name.toLowerCase() === clean.toLowerCase())) { toast('Une autre variable porte déjà ce nom', 'error'); return; }
    patch(v.id, { name: clean });
  };

  return (
    <Modal title="📦 Variables du mod" onClose={onClose} wide footer={<Btn kind="primary" onClick={onClose}>Fermer</Btn>}>
      <p className="muted small">
        Une variable retient une information pour plus tard : un score, une équipe, un interrupteur, une créature…
        Utilisez-la dans les blocs (catégorie <b>📦 Mes variables</b>) ou dans un message avec <code>{'{nom}'}</code>.
        Renommer une variable ne casse pas les blocs qui l’utilisent.
      </p>
      {!vars.length && <p className="muted" style={{ padding: '12px 0' }}>Aucune variable pour l’instant.</p>}
      <div className="vars-list">
        {vars.map((v) => {
          const scope = varScopeInfo(v.scope);
          const type = varTypeInfo(v.type);
          return (
            <div key={v.id} className="card-param-row">
              <div className="var-grid">
                <TextInput value={v.name} placeholder="nom" onChange={(name) => rename(v, name)} />
                <Select<VariableType> value={v.type} onChange={(t) => patch(v.id, { type: t, initial: varTypeInfo(t).defaultInitial })}
                  options={VAR_TYPES.map((t) => ({ value: t.type, label: `${t.emoji} ${t.label}` }))} />
                <Select<VariableScope> value={v.scope} onChange={(s) => patch(v.id, { scope: s, saved: varScopeInfo(s).canSave ? v.saved : false })}
                  options={VAR_SCOPES.map((s) => ({ value: s.scope, label: `${s.emoji} ${s.label}` }))} />
                {scope.canSave ? <Toggle value={v.saved} onChange={(saved) => patch(v.id, { saved })} label="sauvegardée" /> : <span className="muted small">non sauvegardée</span>}
                {v.type === 'entity' ? <span className="muted small">départ : personne</span>
                  : v.type === 'boolean'
                    ? <Select value={/^(oui|vrai|true|1)$/i.test(v.initial || '') ? 'oui' : 'non'} onChange={(initial) => patch(v.id, { initial })} options={[{ value: 'non', label: 'départ : non' }, { value: 'oui', label: 'départ : oui' }]} />
                    : <label className="row gap-s small muted">départ <TextInput value={v.initial ?? ''} placeholder={v.type === 'number' ? '0' : '(vide)'} onChange={(initial) => patch(v.id, { initial })} /></label>}
                <button className="icon-btn" title="Supprimer" onClick={() => remove(v)}><Trash2 size={15} /></button>
              </div>
              <p className="muted small">
                {type.emoji} {type.help} {scope.emoji} {scope.help}{' '}
                {scope.canSave && (v.saved ? 'Gardée quand on quitte et relance le monde.' : 'Remise à la valeur de départ quand on relance le monde.')}
                {' '}<i>Ex. : {type.example}</i>
              </p>
            </div>
          );
        })}
      </div>
      <Btn icon={<Plus size={14} />} onClick={add}>Ajouter une variable</Btn>
    </Modal>
  );
}
