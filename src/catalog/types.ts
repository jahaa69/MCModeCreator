// Catalogue de fonctions : UNE fiche par action / condition / valeur / événement.
// C'est la source unique d'où sont générés les blocs visuels (Blockly), le code Java,
// et (sessions suivantes) le dictionnaire, l'autocomplétion, la doc et la vérification du code.
import type { BlockJson } from '../types';

/** Type d'un paramètre, tel que le verra l'utilisateur (menus, autocomplétion, vérification) */
export type ParamType =
  | 'number' | 'boolean' | 'text'
  | 'who'          // l'entité / le joueur / l'autre entité
  | 'scope'        // l'entité / le joueur / le monde (mémoire)
  | 'enum'         // liste de choix fixe (options)
  | 'mc'           // identifiant Minecraft ou du mod (voir mcKind : item, block, entity, effect…)
  | 'any'          // valeur quelconque (renvoyer)
  | 'statements'   // suite d'actions imbriquées (faire…)
  | 'dummy';       // séparateur visuel Blockly (pas un vrai paramètre)

export interface ApiParam {
  /** Nom du champ dans le bloc Blockly (ne JAMAIS changer : compatibilité des projets) */
  field: string;
  /** Nom du paramètre dans le code (Java / JS / Python) */
  name: string;
  type: ParamType;
  /** true : on peut brancher un calcul (entrée « valeur » du bloc) */
  input?: boolean;
  /** Type accepté par l'entrée Blockly (Number / Boolean) ; null = tout */
  check?: 'Number' | 'Boolean' | null;
  default?: number | string | boolean;
  min?: number;
  max?: number;
  precision?: number;
  /** Pour enum / who / scope : [texte affiché, valeur] */
  options?: [string, string][];
  /** Pour mc : catégorie du sélecteur (item, item_any, item_only, block, block_any, block_only, entity, entity_any, effect…) */
  mcKind?: string;
  /** Aide affichée dans la doc / l'autocomplétion */
  help?: string;
}

export type ApiKind = 'event' | 'action' | 'condition' | 'value' | 'control';
export type Loader = 'forge' | 'neoforge' | 'fabric';

/** Outils disponibles pour écrire le gabarit Java d'une fonction */
export interface JavaHelpers {
  /** Champs du bloc */
  f: Record<string, any>;
  /** Expression Java de la cible (champ TARGET) */
  t: string;
  /** Chaîne Java échappée */
  str: (v: unknown) => string;
  n: (v: unknown, def?: number) => number;
  int: (v: unknown) => string;
  dbl: (v: unknown, def?: number) => string;
  flt: (v: unknown) => string;
  /** Expression Java pour une valeur de « qui » (entity / player / target) */
  who: (v: unknown) => string;
  /** Identifiant nettoyé ($MOD remplacé par le modid) */
  clean: (v: unknown) => string;
  /** Texte Java d'une entrée (nombre formaté sans « .0 », oui/non, texte…) */
  txt: (name: string) => string;
  /** Expression Java de la portée mémoire (champ SCOPE) */
  scope: () => string;
  /** Bloc branché dans une entrée (ou undefined) */
  inp: (name: string) => BlockJson | undefined;
  /** Expression Java d'un bloc branché (def si rien ou inconnu) */
  expr: (b: BlockJson | undefined, def?: string) => string;
  /** Expression Java d'une entrée nombre : def si rien n'est branché */
  num: (name: string, def?: string) => string;
  ATTR_IDS: Record<string, string>;
}

export interface ApiFunction {
  /** Type du bloc Blockly (ne JAMAIS changer : compatibilité des projets) */
  id: string;
  kind: ApiKind;
  /** Nom dans le code (Java / JS / Python), en anglais camelCase */
  code: string;
  /** Texte du bloc (format Blockly : %1, %2… = paramètres dans l'ordre) */
  label: string;
  /** Explication en français simple (doc, dictionnaire, info-bulle de l'IDE) */
  description: string;
  params: ApiParam[];
  /** Info-bulle du bloc Blockly */
  tooltip?: string;
  colour: string;
  /** Forme du bloc : action qui s'enchaîne, action finale (rien après), valeur / condition */
  shape: 'statement' | 'terminal' | 'output' | 'hat';
  /** Type renvoyé (shape output) ; null = n'importe quoi */
  output?: 'Boolean' | 'Number' | 'String' | null;
  inputsInline?: boolean;
  /** Cibles non supportées */
  unsupported?: Loader[];
  /** Limites connues (doc) */
  limits?: string;
  /** Exemple de code (sinon généré automatiquement) */
  example?: string;
  /**
   * Gabarit Java. Action : instruction(s) sans indentation ; condition / valeur : expression.
   * Absent : bloc de contrôle géré directement par le générateur (boucles, attente, événements…).
   */
  java?: (h: JavaHelpers) => string;
}
