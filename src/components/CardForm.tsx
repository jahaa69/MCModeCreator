import { Plus, Trash2 } from 'lucide-react';
import type { CardData, CardParam, CardParamType } from '../types';
import { CARD_KINDS, PARAM_TYPES, cardKindInfo, choiceOptions, paramTypeInfo } from '../lib/cards';
import { Btn, Card, Choice, ColorInput, Field, Grid, NumberInput, Select, TextArea, TextInput } from './ui';

/** Code de départ du mode DEVELOPER selon le type de carte */
function starterCode(d: CardData): string {
  const head = '// Votre carte en Java. Ctrl+Espace = suggestions ; survolez une fonction pour son aide.\n// Variables : entity (l’entité), player (le joueur), target (l’autre entité).\n';
  switch (d.kind) {
    case 'condition': return head + '// Renvoyez true (vrai) ou false (faux).\nreturn health(entity) < maxHealth(entity) / 2;\n';
    case 'value': return head + '// Renvoyez un nombre.\nreturn maxHealth(entity) - health(entity);\n';
    case 'text': return head + '// Renvoyez un texte.\nif (isPlayer(entity)) {\n    return "👑 " + nameOf(entity);\n}\nreturn "???";\n';
    case 'timer': return head + '// Exécuté à chaque tour de la minuterie. « return false; » arrête la minuterie.\nheal(entity, 1);\nparticles(entity, "minecraft:heart");\n';
    case 'event': return head + '// Exécuté quand l’événement est déclenché (les blocs « 📣 quand … » réagissent aussi).\nbroadcast("Événement !");\n';
    default: return head + 'heal(entity, 4);\nparticles(entity, "minecraft:heart");\nif (chance(25)) {\n    sendMessage(player, "Soin critique !");\n    heal(entity, 4);\n}\n';
  }
}

/** Code de départ en Python */
function starterPy(d: CardData): string {
  const head = '# Votre carte en Python (traduit en Java). Ctrl+Espace = suggestions.\n# Variables : entity (l’entité), player (le joueur), target (l’autre entité).\n';
  switch (d.kind) {
    case 'condition': return head + 'return health(entity) < maxHealth(entity) / 2\n';
    case 'value': return head + 'return maxHealth(entity) - health(entity)\n';
    case 'text': return head + 'if isPlayer(entity):\n    return f"👑 {nameOf(entity)}"\nreturn "???"\n';
    case 'timer': return head + '# « return False » arrête la minuterie.\nheal(entity, 1)\nparticles(entity, "minecraft:heart")\n';
    case 'event': return head + 'broadcast("Événement !")\n';
    default: return head + 'heal(entity, 4)\nparticles(entity, "minecraft:heart")\nfor e in entitiesNear("minecraft:zombie", 6):\n    damage(e, 2)\nif chance(25):\n    sendMessage(player, "Soin critique !")\n    heal(entity, 4)\n';
  }
}

/** Code de départ en JavaScript */
function starterJs(d: CardData): string {
  const head = '// Votre carte en JavaScript (traduit en Java). Ctrl+Espace = suggestions.\n// Variables : entity (l’entité), player (le joueur), target (l’autre entité).\n';
  switch (d.kind) {
    case 'condition': return head + 'return health(entity) < maxHealth(entity) / 2;\n';
    case 'value': return head + 'return maxHealth(entity) - health(entity);\n';
    case 'text': return head + 'if (isPlayer(entity)) {\n  return `👑 ${nameOf(entity)}`;\n}\nreturn "???";\n';
    case 'timer': return head + '// « return false; » arrête la minuterie.\nheal(entity, 1);\nparticles(entity, "minecraft:heart");\n';
    case 'event': return head + 'broadcast("Événement !");\n';
    default: return head + 'heal(entity, 4);\nparticles(entity, "minecraft:heart");\nfor (const e of entitiesNear("minecraft:zombie", 6)) {\n  damage(e, 2);\n}\nif (chance(25)) {\n  sendMessage(player, "Soin critique !");\n  heal(entity, 4);\n}\n';
  }
}

/** Réglages d'une carte personnalisée (son apparence, son type et ses paramètres) */
export default function CardForm({ d, u, fromBlocks }: { d: CardData; u: (p: Partial<CardData>) => void; fromBlocks?: (lang: 'javascript' | 'python') => string | null }) {
  const kind = cardKindInfo(d.kind);
  const params = d.params || [];
  const setParam = (i: number, patch: Partial<CardParam>) => u({ params: params.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const prefix = d.kind === 'event' ? '📣 déclencher' : d.kind === 'timer' ? '⏱️ lancer' : '🃏';
  const shape = kind.output === 'Boolean' ? 'condition' : kind.output ? 'value' : 'action';
  const usedNames = (name: string, i: number) => params.some((x, j) => j !== i && x.name === name);

  return (
    <div className="stack">
      <Card title="À quoi ressemble votre carte">
        <div className="card-preview-wrap">
          <div className={`card-preview kind-${shape}`} style={{ background: d.color }}>
            {shape === 'action' && <span className="notch" />}
            {prefix} {d.label || 'ma carte'}
            {params.map((p) => <span key={p.name} className="cp-param">{p.name} <i>{paramTypeInfo(p.type).emoji} {paramTypeInfo(p.type).short}</i></span>)}
          </div>
        </div>
        {d.kind === 'event' && (
          <div className="card-preview-wrap" style={{ marginTop: -6 }}>
            <div className="card-preview kind-action" style={{ background: '#f0a030' }}>📣 quand « {d.label || 'ma carte'} » se produit</div>
          </div>
        )}
        <Grid>
          <Field label="Texte affiché sur la carte"><TextInput value={d.label} onChange={(label) => u({ label })} /></Field>
          <Field label="Couleur"><ColorInput value={d.color} onChange={(color) => u({ color })} /></Field>
        </Grid>
        <Field label="Type de carte">
          <Choice value={d.kind} onChange={(k) => u({ kind: k, ...(k === 'timer' && !d.interval ? { interval: 1, repeat: 5 } : {}) })}
            options={CARD_KINDS.map((k) => ({ value: k.kind, label: k.label, emoji: k.emoji }))} />
        </Field>
        <p className="muted small">{kind.help}<br /><b>Exemple :</b> {kind.example}</p>
        <Field label="Comment écrire le contenu de la carte">
          <Choice value={d.mode === 'code' ? (d.language === 'javascript' || d.language === 'python' ? d.language : 'java') : 'blocks'} onChange={(m) => {
            if (m === 'blocks') return u({ mode: 'blocks' });
            const lang = m as 'java' | 'javascript' | 'python';
            // Nouveau langage : on propose un code de départ (sauf si le code actuel est déjà de ce langage)
            const keep = d.code && (d.language || 'java') === lang;
            // depuis les blocs vers JavaScript / Python : le contenu des blocs est converti (s'il n'y a pas encore de code)
            const converted = !keep && d.mode !== 'code' && lang !== 'java' ? fromBlocks?.(lang) : null;
            u({ mode: 'code', language: lang, code: keep ? d.code : converted || (lang === 'javascript' ? starterJs(d) : lang === 'python' ? starterPy(d) : starterCode(d)) });
          }} options={[
            { value: 'blocks', label: 'Avec des blocs (NO-CODE)', emoji: '🧩' },
            { value: 'java', label: 'En Java (DEVELOPER)', emoji: '☕' },
            { value: 'javascript', label: 'En JavaScript (DEVELOPER)', emoji: '🟨' },
            { value: 'python', label: 'En Python (DEVELOPER)', emoji: '🐍' },
          ]} />
        </Field>
        {d.mode === 'code' && (
          <p className="muted small">
            Le contenu s’écrit dans l’onglet <b>Code ({d.language === 'javascript' ? 'JavaScript' : d.language === 'python' ? 'Python' : 'Java'})</b>, avec suggestions (Ctrl+Espace), aide au survol et vérification pendant la frappe.
            Vos blocs sont gardés : revenez à « Avec des blocs » pour les retrouver.
            {(d.language === 'javascript' || d.language === 'python') && ` Le ${d.language === 'python' ? 'Python' : 'JavaScript'} est traduit en Java par l’application : seules les fonctions de l’API sont utilisables (pas de listes [ ] ni ${d.language === 'python' ? 'de dictionnaires' : 'd’objets'} { }).`}
            {' '}Changer de langage remplace le code par un exemple (depuis les blocs, le contenu des blocs est converti).
            {(d.language === 'javascript' || d.language === 'python') && <> Dans l’onglet du code, « Blocs » et « Les deux » montrent le même programme en blocs ; toutes les fonctions des blocs s’écrivent aussi <code>mc.nomDuBloc(…)</code>.</>}
          </p>
        )}
        {d.kind === 'timer' && (
          <Grid>
            <Field label="Toutes les … secondes" help="Temps entre deux tours (0,05 = à chaque tick du jeu).">
              <NumberInput value={d.interval ?? 1} min={0.05} step={0.5} onChange={(interval) => u({ interval: Math.max(0.05, interval) })} />
            </Field>
            <Field label="Nombre de tours" help="0 = sans fin (jusqu’à « ⏹ arrêter la minuterie » ou la disparition de l’entité).">
              <NumberInput value={d.repeat ?? 0} min={0} onChange={(repeat) => u({ repeat: Math.max(0, Math.round(repeat)) })} />
            </Field>
          </Grid>
        )}
        <Field label="Description (info-bulle)"><TextArea value={d.description} onChange={(description) => u({ description })} rows={2} /></Field>
      </Card>

      <Card title="Paramètres (optionnels)" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ params: [...params, { name: `param${params.length + 1}`, type: 'number' }] })}>Ajouter</Btn>}>
        <p className="muted small">
          Les paramètres sont des trous dans la carte que l’on remplit en l’utilisant (ex : « soin magique [points] »).
          Dans le contenu de la carte : « 📥 paramètre » pour un nombre / oui-non / texte, et dans les menus déroulants
          (objet, bloc, entité, effet) le paramètre apparaît en haut de la liste avec 📥. Dans un message, écrivez <code>{'{nom}'}</code>.
        </p>
        {params.map((p, i) => {
          const info = paramTypeInfo(p.type);
          return (
            <div key={i} className="card-param-row">
              <div className="row gap-s">
                <TextInput value={p.name} placeholder="nom" onChange={(name) => {
                  const clean = name.replace(/[^a-zA-Z0-9_àâéèêëîïôûùüç]/g, '');
                  if (!usedNames(clean, i)) setParam(i, { name: clean });
                }} />
                <Select<CardParamType> value={p.type} onChange={(type) => setParam(i, { type, ...(type === 'choice' && !p.options?.length ? { options: ['facile', 'normal', 'difficile'] } : {}) })}
                  options={PARAM_TYPES.map((t) => ({ value: t.type, label: `${t.emoji} ${t.label}` }))} />
                <button className="icon-btn" title="Supprimer ce paramètre" onClick={() => u({ params: params.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>
              <p className="muted small">{info.help} <i>Ex. : {info.example}</i></p>
              {p.type === 'choice' && (
                <Field label="Choix proposés (un par ligne)">
                  <TextArea rows={3} value={(p.options || []).join('\n')} onChange={(v) => setParam(i, { options: v.split('\n').map((x) => x.replace(/:/g, '')) })} />
                </Field>
              )}
              {p.type === 'choice' && <p className="muted small">Dans la carte : « 📋 paramètre {p.name} est {choiceOptions(p)[0]} ».</p>}
            </div>
          );
        })}
      </Card>

      <Card title="Comment l’utiliser">
        <ol className="muted small">
          <li>Onglet <b>Contenu (blocs)</b> : construisez ce que fait la carte sous « 🃏 ce que fait ma carte ».</li>
          {(d.kind === 'condition' || d.kind === 'value' || d.kind === 'text') && <li>Terminez par « ↩️ renvoyer … » (catégorie 🃏 Ma carte).</li>}
          {d.kind === 'timer' && <li>Le contenu est répété à chaque tour. « ↩️ renvoyer » arrête la minuterie.</li>}
          {d.kind === 'event' && <li>Dans n’importe quel élément : « 📣 déclencher {d.label || 'ma carte'} » lance l’événement, et les blocs « 📣 quand … » (catégorie ⭐ Mes cartes) réagissent.</li>}
          {d.kind === 'text' && <li>Dans un message de n’importe quel élément, écrivez <code>{'{'}{(d.label || 'ma carte').trim()}{'}'}</code> pour insérer ce texte (si la carte n’a pas de paramètre).</li>}
          <li>Dans n’importe quel autre élément, la carte apparaît dans la catégorie <b>⭐ Mes cartes</b>.</li>
        </ol>
      </Card>
    </div>
  );
}
