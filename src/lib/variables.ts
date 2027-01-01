// Gestionnaire de variables : types, portées et valeurs par défaut (source commune à l'interface,
// aux blocs Blockly et au générateur Java).
import type { ModVariable, VariableScope, VariableType } from '../types';

export interface VarTypeInfo { type: VariableType; label: string; emoji: string; help: string; example: string; defaultInitial: string }
export const VAR_TYPES: VarTypeInfo[] = [
  { type: 'number', label: 'Nombre', emoji: '🔢', defaultInitial: '0', help: 'Un nombre : score, compteur, niveau, temps de recharge…', example: 'score du joueur, nombre de boss vaincus' },
  { type: 'text', label: 'Texte', emoji: '💬', defaultInitial: '', help: 'Un mot ou une phrase : un titre, un nom d’équipe, la dernière commande…', example: 'équipe du joueur (« rouge », « bleue »)' },
  { type: 'boolean', label: 'Oui / non', emoji: '✅', defaultInitial: 'non', help: 'Un interrupteur : vrai ou faux.', example: 'a déjà reçu son cadeau, mode fête activé' },
  { type: 'entity', label: 'Entité', emoji: '🐾', defaultInitial: '', help: 'Se souvient d’une créature ou d’un joueur précis (ex. le dernier qui vous a frappé).', example: 'animal de compagnie, dernier attaquant' },
];
export const varTypeInfo = (t: VariableType | string | undefined) => VAR_TYPES.find((x) => x.type === t) ?? VAR_TYPES[0];

export interface VarScopeInfo { scope: VariableScope; label: string; emoji: string; help: string; canSave: boolean }
export const VAR_SCOPES: VarScopeInfo[] = [
  { scope: 'player', label: 'Chaque joueur', emoji: '🧍', canSave: true, help: 'Chaque joueur a sa propre valeur (ex. son score).' },
  { scope: 'entity', label: 'Chaque entité', emoji: '🐾', canSave: true, help: 'Chaque créature a sa propre valeur (ex. sa colère). Dans les blocs, « de … » choisit laquelle.' },
  { scope: 'world', label: 'Tout le monde (une seule valeur)', emoji: '🌍', canSave: true, help: 'Une seule valeur partagée par tout le serveur (ex. nombre de boss vaincus).' },
  { scope: 'local', label: 'Pendant l’événement seulement', emoji: '⚡', canSave: false, help: 'Oubliée à la fin de l’événement ou de la carte : pour un calcul intermédiaire.' },
];
export const varScopeInfo = (s: VariableScope | string | undefined) => VAR_SCOPES.find((x) => x.scope === s) ?? VAR_SCOPES[0];

export const newVariable = (existing: ModVariable[] = []): ModVariable => {
  let i = existing.length + 1;
  while (existing.some((v) => v.name === `variable${i}`)) i++;
  return { id: 'v' + Math.random().toString(36).slice(2, 9), name: `variable${i}`, type: 'number', scope: 'player', saved: true, initial: '0', description: '' };
};

/** Valeur de départ en Java, selon le type */
export function initialJava(v: ModVariable): string {
  const raw = String(v.initial ?? '').trim();
  switch (v.type) {
    case 'number': { const x = Number(raw.replace(',', '.')); return Number.isFinite(x) ? (Number.isInteger(x) ? `${x}.0` : String(x)) : '0.0'; }
    case 'boolean': return /^(oui|vrai|true|1|yes)$/i.test(raw) ? 'true' : 'false';
    case 'text': return JSON.stringify(raw);
    default: return '""';
  }
}

/** Clé de stockage (identifiant stable, nettoyé) */
export const varKey = (v: ModVariable) => v.id.replace(/[^a-zA-Z0-9_]/g, '_');
