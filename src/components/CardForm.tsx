import { Plus, Trash2 } from 'lucide-react';
import type { CardData } from '../types';
import { Btn, Card, Choice, ColorInput, Field, Grid, Select, TextArea, TextInput } from './ui';

/** Réglages d'une carte personnalisée (son apparence et ses paramètres) */
export default function CardForm({ d, u }: { d: CardData; u: (p: Partial<CardData>) => void }) {
  const kindHelp: Record<CardData['kind'], string> = {
    condition: 'Répond vrai ou faux. Se branche dans un « si » (ex : « touche le feu ou la lave »).',
    action: 'Fait quelque chose. S’emboîte comme les autres actions (ex : « soin magique »).',
    value: 'Calcule un nombre. Se branche dans une comparaison ou un calcul (ex : « vie manquante »).',
  };
  return (
    <div className="stack">
      <Card title="À quoi ressemble votre carte">
        <div className="card-preview-wrap">
          <div className={`card-preview kind-${d.kind}`} style={{ background: d.color }}>
            {d.kind === 'action' && <span className="notch" />}
            🃏 {d.label || 'ma carte'}
            {d.params.map((p) => <span key={p.name} className="cp-param">{p.name} <i>{p.type === 'number' ? '123' : 'oui/non'}</i></span>)}
          </div>
        </div>
        <Grid>
          <Field label="Texte affiché sur la carte"><TextInput value={d.label} onChange={(label) => u({ label })} /></Field>
          <Field label="Couleur"><ColorInput value={d.color} onChange={(color) => u({ color })} /></Field>
        </Grid>
        <Field label="Type de carte">
          <Choice value={d.kind} onChange={(kind) => u({ kind })} options={[
            { value: 'condition', label: 'Condition (vrai / faux)', emoji: '❓' },
            { value: 'action', label: 'Action', emoji: '▶️' },
            { value: 'value', label: 'Valeur (nombre)', emoji: '🔢' },
          ]} />
        </Field>
        <p className="muted small">{kindHelp[d.kind]}</p>
        <Field label="Description (info-bulle)"><TextArea value={d.description} onChange={(description) => u({ description })} rows={2} /></Field>
      </Card>
      <Card title="Paramètres (optionnels)" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ params: [...d.params, { name: `param${d.params.length + 1}`, type: 'number' }] })}>Ajouter</Btn>}>
        <p className="muted small">Les paramètres sont des trous dans la carte où l’on branche une valeur (ex : « soin magique [points] »). Dans le contenu de la carte, utilisez le bloc « 📥 paramètre ».</p>
        {d.params.map((p, i) => (
          <div key={i} className="row gap-s" style={{ marginBottom: 6 }}>
            <TextInput value={p.name} onChange={(name) => u({ params: d.params.map((x, j) => (j === i ? { ...x, name: name.replace(/[^a-zA-Z0-9_àâéèêëîïôûùüç]/g, '') } : x)) })} />
            <Select value={p.type} onChange={(type) => u({ params: d.params.map((x, j) => (j === i ? { ...x, type } : x)) })} options={[{ value: 'number', label: 'Nombre' }, { value: 'boolean', label: 'Oui / non' }]} />
            <button className="icon-btn" onClick={() => u({ params: d.params.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
          </div>
        ))}
      </Card>
      <Card title="Comment l’utiliser">
        <ol className="muted small">
          <li>Onglet <b>Contenu (blocs)</b> : construisez ce que fait la carte sous « 🃏 ce que fait ma carte ».</li>
          <li>Pour une condition ou une valeur, terminez par « ↩️ renvoyer … » (catégorie 🃏 Ma carte).</li>
          <li>Dans n’importe quel autre élément, la carte apparaît dans la catégorie <b>⭐ Mes cartes</b>.</li>
        </ol>
      </Card>
    </div>
  );
}
