// Dictionnaire : tout ce qu'on peut utiliser pour créer un mod, au même endroit.
// Fonctions du catalogue (événements, actions, conditions, valeurs), variables, blocs de contrôle,
// registres Minecraft (blocs, objets, entités, effets, dégâts…) et éléments créés dans le projet.
// Sans dépendance à Blockly ni à React : réutilisable par l'éditeur de blocs et le futur IDE.
import type { ModProject } from '../types';
import { cardKindInfo, paramTypeInfo } from '../lib/cards';
import { DEV_FUNCTIONS, devSignature } from './devapi';
import { varScopeInfo, varTypeInfo } from '../lib/variables';
import type { CardData } from '../types';
import type { ApiFunction, ApiParam } from './types';
import { ACTIONS, CONDITIONS, EVENTS } from './functions';
import { realParams } from './index';
import { ITEM_GROUPS, catalogRows, type CatalogKind } from '../lib/catalog';
import { DAMAGE_TYPES, DIMENSIONS, ENTITY_CATEGORIES, entityCategory } from '../lib/mcextra';

export type DictSection =
  | 'event' | 'action' | 'condition' | 'value' | 'control' | 'variable'
  | 'block' | 'item' | 'entity' | 'effect' | 'enchantment' | 'damage' | 'particle' | 'sound' | 'biome' | 'dimension';

export const SECTIONS: { id: DictSection; label: string; hint: string }[] = [
  { id: 'event', label: '⚡ Événements', hint: 'Ce qui déclenche un programme : clic, coup, apparition, mort…' },
  { id: 'action', label: '▶️ Actions', hint: 'Ce que le programme fait : donner, soigner, téléporter…' },
  { id: 'condition', label: '❓ Conditions', hint: 'Vérifications vrai / faux : tient un objet, il fait nuit…' },
  { id: 'value', label: '🔢 Valeurs', hint: 'Nombres calculés : vie, hauteur, heure…' },
  { id: 'control', label: '⏳ Contrôle', hint: 'Si / sinon, répéter, attendre, calculs…' },
  { id: 'variable', label: '📦 Variables', hint: 'Les données disponibles dans un programme.' },
  { id: 'block', label: '🧱 Blocs', hint: 'Tous les blocs de Minecraft et du mod.' },
  { id: 'item', label: '🎒 Objets', hint: 'Armes, outils, armures, nourriture, ressources…' },
  { id: 'entity', label: '🐾 Entités', hint: 'Monstres, animaux, villageois, projectiles…' },
  { id: 'effect', label: '🧪 Effets', hint: 'Effets de potion.' },
  { id: 'enchantment', label: '✨ Enchantements', hint: 'Enchantements d’objets.' },
  { id: 'damage', label: '💥 Dégâts', hint: 'Types d’attaques et de dégâts.' },
  { id: 'particle', label: '🎆 Particules', hint: 'Effets visuels.' },
  { id: 'sound', label: '🔊 Sons', hint: 'Sons du jeu.' },
  { id: 'biome', label: '🌲 Biomes', hint: 'Biomes de Minecraft et du mod.' },
  { id: 'dimension', label: '🌐 Dimensions', hint: 'Surface, Nether, End.' },
];

export interface DictEntry {
  key: string;
  section: DictSection;
  label: string;
  /** Identifiant Minecraft (minecraft:zombie) ou nom dans le code (sendMessage) */
  id: string;
  group?: string;
  description?: string;
  example?: string;
  /** Existe seulement dans cette version de Minecraft */
  only?: '20' | '21';
  /** Non disponible avec Fabric */
  notFabric?: boolean;
  fromMod?: boolean;
  icon?: string;
  /** Fiche complète (fonctions du catalogue) */
  fn?: ApiFunction;
  /** Type de bloc visuel qu'on peut ajouter à l'éditeur */
  blockType?: string;
  /** Texte de recherche (normalisé) */
  search: string;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texte lisible d'un bloc : « 💬 envoyer %1 à %2 » → « 💬 envoyer … à … » */
export const readableLabel = (label: string) => label.replace(/%\d+/g, '…').replace(/\s+/g, ' ').trim();

const TYPE_LABEL: Record<string, string> = {
  number: 'nombre', boolean: 'oui / non', text: 'texte', who: 'qui (l’entité, le joueur, l’autre entité)',
  scope: 'où (l’entité, le joueur, le monde)', enum: 'choix', any: 'valeur', mc: 'identifiant',
};
const MC_KIND_LABEL: Record<string, string> = {
  item: 'objet', item_any: 'objet (ou n’importe lequel)', item_only: 'objet', block: 'bloc', block_any: 'bloc (ou n’importe lequel)', block_only: 'bloc',
  entity: 'entité', entity_any: 'entité (ou n’importe laquelle)', mob: 'créature', effect: 'effet', particle: 'particule', sound: 'son', biome: 'biome',
  enchantment: 'enchantement', dimension: 'dimension', loot: 'table de butin', structure: 'structure', menu: 'menu', param: 'paramètre de la carte', param_any: 'paramètre de la carte', param_who: 'paramètre « qui » de la carte', param_pos: 'paramètre « position » de la carte',
};
/** Type d'un paramètre en français */
export function paramTypeLabel(p: ApiParam): string {
  if (p.type === 'mc') return MC_KIND_LABEL[p.mcKind || ''] || 'identifiant';
  return TYPE_LABEL[p.type] || p.type;
}

const EVENT_GROUP: Record<string, string> = {
  block: '🧱 Sur un bloc', item: '🎒 Sur un objet', mob: '🐾 Sur une créature', script: '🌍 Fonctionnalité (partout)', card: '🃏 Carte personnalisée',
};

/** Variables disponibles dans un programme (noms de code prévus pour le mode DEVELOPER) */
const VARIABLES: [string, string, string, string][] = [
  ['entity', 'l’entité', 'L’entité concernée par l’événement : la créature, celle qui marche sur le bloc, la victime…', 'heal(entity, 4)'],
  ['player', 'le joueur', 'Le joueur lié à l’événement : celui qui clique, qui casse, qui attaque… (peut être vide).', 'sendMessage("Bravo !", player)'],
  ['target', 'l’autre entité', 'La cible ou l’attaquant, selon l’événement (peut être vide : testez « existe »).', 'if (exists(target)) damage(target, 2)'],
  ['eventValue', 'valeur de l’événement', 'Un nombre fourni par l’événement : dégâts reçus, hauteur de chute, niveaux gagnés, nombre tapé après une commande…', 'if (eventValue > 5) cancel()'],
  ['position', 'position', 'L’endroit où se passe l’événement (le bloc cliqué, l’entité…). Les positions « relatives » partent d’ici.', 'setBlock("minecraft:gold_block", 0, 1, 0)'],
  ['world', 'le monde', 'Le monde (dimension) où se passe l’événement : météo, heure, blocs…', 'if (isNight()) setWeather("clear")'],
  ['message', 'texte du message', 'Pour « message de chat » et « commande » : le texte tapé par le joueur.', 'if (messageContains("aide")) …'],
  ['memory', 'mémoire', 'Nombres retenus sous un nom, sur l’entité, le joueur (sauvegardé avec lui) ou le monde (jusqu’au redémarrage du serveur).', 'addMemory(1, "kills", "player")'],
  ['variables', 'variables du programme', 'Nombres nommés, valables pendant un événement (catégorie « Variables » des blocs).', 'compteur = compteur + 1'],
];

/** Blocs standard (si, répéter, calculs…) fournis par l'éditeur visuel */
const BUILTINS: [string, string, string, string, string][] = [
  ['controls_if', 'si … alors', 'Fait les actions seulement si la condition est vraie. Ajoutez « sinon » avec l’engrenage du bloc.', 'if', 'if (isNight()) { … } else { … }'],
  ['logic_compare', 'comparer deux nombres', 'Compare deux nombres : =, ≠, <, ≤, >, ≥.', '==  !=  <  <=  >  >=', 'if (getHealth(entity) < 10) …'],
  ['logic_operation', 'et / ou', 'Combine deux conditions : les deux vraies (et), ou au moins une (ou).', '&&  ||', 'if (isNight() && isRaining()) …'],
  ['logic_negate', 'non', 'Inverse une condition : vrai devient faux.', '!', 'if (!isOnGround(entity)) …'],
  ['logic_boolean', 'vrai / faux', 'La valeur vrai ou faux.', 'true  false', 'true'],
  ['math_number', 'nombre', 'Un nombre fixe (entier ou à virgule).', '12.5', '12.5'],
  ['math_arithmetic', 'calcul', 'Addition, soustraction, multiplication, division, puissance.', '+  -  *  /', 'getHealth(entity) * 2'],
  ['math_random_int', 'nombre entier au hasard', 'Un nombre entier au hasard entre deux valeurs (incluses).', 'randomInt', 'randomInt(1, 6)'],
  ['math_single', 'racine, valeur absolue…', 'Racine carrée, valeur absolue, négatif, logarithme…', 'Math.sqrt', 'Math.sqrt(16)'],
  ['math_round', 'arrondir', 'Arrondit un nombre (au plus proche, au-dessus, en dessous).', 'Math.round', 'Math.round(3.6)'],
  ['math_modulo', 'reste de la division', 'Le reste d’une division entière (ex. 64 ÷ 10 → reste 4).', '%', 'getDay() % 7'],
  ['math_constrain', 'limiter entre deux valeurs', 'Garde un nombre entre un minimum et un maximum.', 'clamp', 'clamp(x, 1, 100)'],
  ['controls_repeat_ext', 'répéter N fois', 'Répète les actions un certain nombre de fois.', 'for', 'for (i = 0; i < 3; i++) { … }'],
];

/** Construit toutes les entrées du dictionnaire pour un projet. categoryOf : catégorie du menu de blocs d'un type. */
export function buildDictionary(project: ModProject | null, categoryOf: (type: string) => string | undefined = () => undefined, opts: { code?: boolean } = {}): DictEntry[] {
  const mc = project?.mcVersion || '1.21.1';
  const v21 = !mc.startsWith('1.20');
  const out: DictEntry[] = [];
  const push = (e: Omit<DictEntry, 'search'>) => out.push({ ...e, search: norm(`${e.label} ${e.id} ${e.group || ''} ${e.description || ''}`) });

  if (opts.code) {
    // Mode code : les fonctions de l'API Java (mêmes noms que l'autocomplétion)
    for (const f of DEV_FUNCTIONS) push({
      key: 'dev:' + f.name, section: f.returns === 'void' ? 'action' : f.returns === 'boolean' ? 'condition' : 'value', label: f.name, id: devSignature(f), group: f.group,
      description: f.doc, example: f.example,
    });
  } else {
    // Fonctions du catalogue
    const fnEntry = (fn: ApiFunction, section: DictSection, group?: string) => push({
      key: 'fn:' + fn.id, section, label: readableLabel(fn.label), id: fn.code, group: group ?? categoryOf(fn.id),
      description: fn.description + (fn.tooltip && fn.tooltip !== fn.description ? `\n${fn.tooltip}` : ''), example: DEV_FUNCTIONS.find((d) => d.name === fn.code)?.example, // seulement si la fonction existe vraiment en code
      notFabric: fn.unsupported?.includes('fabric'), fn, blockType: fn.id,
    });
    for (const [ctx, list] of Object.entries(EVENTS)) for (const fn of list) fnEntry(fn, 'event', EVENT_GROUP[ctx]);
    for (const fn of [...ACTIONS, ...CONDITIONS]) {
      const section: DictSection = fn.kind === 'control' ? 'control' : fn.kind === 'condition' ? 'condition' : fn.kind === 'value' ? 'value' : 'action';
      if (fn.id.startsWith('card_') && fn.id !== 'card_def') fnEntry(fn, 'control', '🃏 Carte personnalisée');
      else if (fn.id.startsWith('var_')) fnEntry(fn, fn.kind === 'action' || fn.kind === 'control' ? 'action' : section, '📦 Mes variables');
      else fnEntry(fn, section);
    }
    for (const [type, label, description, code, example] of BUILTINS) {
      push({ key: 'builtin:' + type, section: type.startsWith('math_') && type !== 'math_number' ? 'value' : 'control', label, id: code, group: '🧩 Blocs de base', description, example, blockType: type });
    }
  }
  for (const [code, label, description, example] of VARIABLES) push({ key: 'var:' + code, section: 'variable', label, id: code, description, example });
  for (const v of project?.variables || []) {
    const t = varTypeInfo(v.type), s = varScopeInfo(v.scope);
    push({
      key: 'myvar:' + v.id, section: 'variable', label: `${t.emoji} ${v.name}`, id: v.name, group: '📦 Mes variables', fromMod: true,
      description: `${v.description ? v.description + '\n' : ''}Variable « ${t.label.toLowerCase()} » · ${s.label.toLowerCase()}${s.canSave ? (v.saved ? ' · sauvegardée' : ' · non sauvegardée') : ''}. Dans un message : {${v.name}}.`,
      example: v.type === 'number' ? `${v.name} = ${v.name} + 1` : `{${v.name}}`,
      blockType: v.type === 'number' ? 'var_get_number' : v.type === 'text' ? 'var_get_text' : v.type === 'boolean' ? 'var_get_bool' : 'var_entity_exists',
    });
  }

  if (!opts.code) {
  // Cartes personnalisées du projet
    for (const e of project?.elements.filter((x) => x.type === 'card') || []) {
      const c = e.data as CardData;
      const section: DictSection = c.kind === 'condition' ? 'condition' : c.kind === 'value' || c.kind === 'text' ? 'value' : 'action';
      const kind = cardKindInfo(c.kind);
      push({
        key: 'card:' + e.id, section, label: `${kind.emoji} ${c.label || e.name}`, id: 'card_' + e.registryName, group: '⭐ Mes cartes', fromMod: true,
        description: (c.description || `Carte personnalisée : ${kind.label.toLowerCase()}.`) + (c.params?.length ? `
  Paramètres : ${c.params.map((p) => `${p.name} (${paramTypeInfo(p.type).label.toLowerCase()})`).join(', ')}` : ''),
        blockType: 'card_call_' + e.registryName,
      });
      if (c.kind === 'event') push({
        key: 'cardon:' + e.id, section: 'event', label: `📣 quand « ${c.label || e.name} »`, id: 'on_' + e.registryName, group: '⭐ Mes cartes', fromMod: true,
        description: 'Réagit à votre événement personnalisé, dans n’importe quel élément du mod.', blockType: 'card_on_' + e.registryName,
      });
    }
  }

  // Éléments du mod
  const modId = project?.modId || 'monmod';
  const mod = (types: string[], section: DictSection, group: string, suffix = '') => {
    for (const e of project?.elements.filter((x) => types.includes(x.type)) || []) {
      push({ key: `mod:${section}:${e.id}${suffix}`, section, label: e.name, id: `${modId}:${e.registryName}${suffix}`, group, fromMod: true, icon: e.texture, description: 'Créé dans ce mod.' });
    }
  };
  mod(['block', 'ore', 'machine'], 'block', '★ Mon mod');
  mod(['item', 'block', 'ore', 'machine'], 'item', '★ Mon mod');
  mod(['mob'], 'entity', '★ Mes créatures');
  mod(['mob'], 'item', '★ Mon mod', '_spawn_egg');
  mod(['biome'], 'biome', '★ Mes biomes');

  // Registres Minecraft
  const vanilla = (kind: CatalogKind, section: DictSection, groupOf: (g?: string, id?: string) => string | undefined) => {
    for (const r of catalogRows(kind)) {
      if (r.only === (v21 ? '20' : '21')) continue; // absent de la version du projet
      push({ key: `mc:${kind}:${r.id}`, section, label: r.label, id: r.id, group: groupOf(r.group, r.id), only: r.only });
    }
  };
  vanilla('block', 'block', () => '🧱 Blocs Minecraft');
  vanilla('item', 'item', (g) => ITEM_GROUPS[g || 'misc'] || ITEM_GROUPS.misc);
  vanilla('entity', 'entity', (_g, id) => ENTITY_CATEGORIES[entityCategory(id || '')]);
  vanilla('effect', 'effect', () => undefined);
  vanilla('enchantment', 'enchantment', () => undefined);
  vanilla('particle', 'particle', () => undefined);
  vanilla('sound', 'sound', (_g, id) => '🔊 ' + String(id).replace('minecraft:', '').split('.')[0]);
  vanilla('biome', 'biome', () => '🌲 Biomes Minecraft');
  for (const [id, label, description, only] of DAMAGE_TYPES) {
    if (only === '21' && !v21) continue;
    push({ key: 'dmg:' + id, section: 'damage', label, id: 'minecraft:' + id, description, only, example: `runCommand("damage @s 4 minecraft:${id}", "entity")` });
  }
  for (const [id, label, description] of DIMENSIONS) push({ key: 'dim:' + id, section: 'dimension', label, id, description });
  return out;
}

/** Recherche dans le dictionnaire (tous les mots doivent apparaître) */
export function searchDictionary(entries: DictEntry[], query: string, section?: DictSection | 'all'): DictEntry[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return entries.filter((e) => (!section || section === 'all' || e.section === section) && words.every((w) => e.search.includes(w)));
}

export { realParams };
