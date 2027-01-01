// Description des types de cartes personnalisées et de leurs paramètres (source commune à
// l'interface, aux blocs Blockly et au générateur Java).
import type { CardKind, CardParam, CardParamType } from '../types';

export interface ParamTypeInfo {
  type: CardParamType;
  label: string;
  emoji: string;
  /** Texte court affiché dans l'aperçu de la carte */
  short: string;
  help: string;
  example: string;
  /** Type Java de la variable dans la carte */
  java: string;
  /** Valeur Java si rien n'est branché */
  fallback: string;
  /** Menu déroulant Minecraft (field_mc) utilisé pour choisir la valeur */
  mcKind?: string;
}

export const PARAM_TYPES: ParamTypeInfo[] = [
  { type: 'number', label: 'Nombre', emoji: '🔢', short: '123', java: 'double', fallback: '0.0',
    help: 'Un nombre (points de vie, secondes, distance…).', example: 'soin magique [points] → soigne de « points » cœurs' },
  { type: 'boolean', label: 'Oui / non', emoji: '✅', short: 'oui/non', java: 'boolean', fallback: 'false',
    help: 'Vrai ou faux : un interrupteur.', example: 'explosion [avec du feu ?]' },
  { type: 'text', label: 'Texte', emoji: '💬', short: 'abc', java: 'String', fallback: '""',
    help: 'Un mot ou une phrase. Dans un message de la carte, écrivez {nom} pour l’insérer.', example: 'annonce [texte] → message « 📢 {texte} »' },
  { type: 'entity', label: 'Entité (type)', emoji: '🐾', short: 'entité', java: 'String', fallback: '"minecraft:zombie"', mcKind: 'entity',
    help: 'Un type de créature : zombie, vache… ou une créature de votre mod.', example: 'invoquer une armée de [créature]' },
  { type: 'item', label: 'Objet', emoji: '🗡️', short: 'objet', java: 'String', fallback: '"minecraft:stone"', mcKind: 'item',
    help: 'Un objet de Minecraft ou de votre mod.', example: 'récompense [objet]' },
  { type: 'block', label: 'Bloc', emoji: '🧱', short: 'bloc', java: 'String', fallback: '"minecraft:stone"', mcKind: 'block',
    help: 'Un bloc de Minecraft ou de votre mod.', example: 'mur de [bloc]' },
  { type: 'effect', label: 'Effet', emoji: '🧪', short: 'effet', java: 'String', fallback: '"minecraft:speed"', mcKind: 'effect',
    help: 'Un effet de potion (vitesse, force, poison…).', example: 'bénédiction [effet]' },
  { type: 'who', label: '« Qui » (joueur, cible…)', emoji: '🎯', short: 'qui', java: 'net.minecraft.world.entity.Entity', fallback: 'null',
    help: 'Sur qui agir : le joueur, l’entité ou la cible de l’événement. Dans la carte, utilisez « 🎯 pour [qui] ».', example: 'soigner [qui] de 4 cœurs' },
  { type: 'position', label: 'Position', emoji: '📍', short: 'position', java: 'net.minecraft.core.BlockPos', fallback: 'ctx.pos',
    help: 'Un endroit : là où se passe l’événement, ou à la position du joueur, de la cible… Dans la carte, utilisez « 📍 à la position ».', example: 'feu d’artifice à [position]' },
  { type: 'choice', label: 'Liste de choix', emoji: '📋', short: 'choix', java: 'String', fallback: '""',
    help: 'Un choix parmi une liste que vous écrivez (ex. facile, normal, difficile). Dans la carte, testez-le avec « 📋 paramètre … est … ».', example: 'piège [difficulté : facile / difficile]' },
];

export const paramTypeInfo = (t: CardParamType | string | undefined): ParamTypeInfo => PARAM_TYPES.find((p) => p.type === t) ?? PARAM_TYPES[0];

/** Options d'une liste de choix (jamais vide) */
export const choiceOptions = (p: CardParam): string[] => {
  const list = (p.options || []).map((o) => o.trim()).filter(Boolean);
  return list.length ? list : ['choix 1'];
};

export interface CardKindInfo {
  kind: CardKind;
  label: string;
  emoji: string;
  help: string;
  example: string;
  /** Type Java renvoyé par la méthode de la carte */
  java: 'void' | 'boolean' | 'double' | 'String';
  fallback: string;
  /** Sortie Blockly (null = bloc à emboîter) */
  output: 'Boolean' | 'Number' | 'String' | null;
}

export const CARD_KINDS: CardKindInfo[] = [
  { kind: 'condition', label: 'Condition (vrai / faux)', emoji: '❓', java: 'boolean', fallback: 'false', output: 'Boolean',
    help: 'Répond vrai ou faux. Se branche dans un « si ».', example: '« touche le feu ou la lave », « a moins de 5 cœurs »' },
  { kind: 'action', label: 'Action', emoji: '▶️', java: 'void', fallback: '', output: null,
    help: 'Fait quelque chose. S’emboîte comme les autres actions.', example: '« soin magique », « pluie de flèches »' },
  { kind: 'value', label: 'Valeur (nombre)', emoji: '🔢', java: 'double', fallback: '0.0', output: 'Number',
    help: 'Calcule un nombre. Se branche dans une comparaison ou un calcul.', example: '« vie manquante », « dégâts bonus »' },
  { kind: 'text', label: 'Texte', emoji: '💬', java: 'String', fallback: '""', output: 'String',
    help: 'Fabrique un texte. Se branche dans un paramètre « texte » d’une autre carte, ou s’insère dans un message avec {nom de la carte}.', example: '« titre du joueur » → « 👑 Champion » ; message « Bravo {titre_du_joueur} ! »' },
  { kind: 'event', label: 'Événement personnalisé', emoji: '📣', java: 'void', fallback: '', output: null,
    help: 'Votre propre événement : un bloc « 📣 déclencher » le lance, et tous les blocs « 📣 quand … » de votre mod réagissent (dans n’importe quel élément).', example: '« boss vaincu » : déclenché quand le boss meurt ; une fonctionnalité réagit en lançant un feu d’artifice' },
  { kind: 'timer', label: 'Minuterie', emoji: '⏱️', java: 'void', fallback: '', output: null,
    help: 'Répète son contenu toutes les N secondes, un certain nombre de fois (ou sans fin). Le bloc « ⏱️ lancer » la démarre ; « ⏹ arrêter la minuterie » l’arrête.', example: '« poison lent » : 1 dégât toutes les 2 secondes, 5 fois' },
];

export const cardKindInfo = (k: CardKind | string | undefined): CardKindInfo => CARD_KINDS.find((c) => c.kind === k) ?? CARD_KINDS[1];

/** Préfixe des valeurs « paramètre de carte » dans les menus déroulants (survit aux nettoyages des gabarits Java) */
export const PARAM_MARK = 'mcmparam:';

/** Nom de la variable Java d'un paramètre (ex. « Points de vie » → p_points_de_vie) */
export const paramVar = (name: string) => 'p_' + String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]/g, '_');
/** Valeur de menu déroulant qui désigne un paramètre de la carte */
export const paramMark = (name: string) => PARAM_MARK + paramVar(name);
