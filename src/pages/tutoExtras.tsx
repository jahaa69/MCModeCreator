// Compléments des tutoriels : notes (💡 astuces, ⚠ attention), illustrations et « ce que vous apprendrez ».
// Clé = « id du tutoriel|titre de l'étape » (« *|titre » pour les étapes communes à tous les tutoriels).
import type { ReactNode } from 'react';
import { BC, PicBlocks, PicCode, PicFlow, PicGrid, PicUi } from '../components/TutoPics';

export interface StepExtra { tips?: ReactNode[]; warn?: ReactNode[]; pic?: ReactNode }

const TOP = ['Mod & versions', 'Générer', '▶ Tester', 'Compiler .jar', 'Jouer', 'Publier'];

export const TUTO_LEARN: Record<string, string> = {
  block: 'texture, propriétés, premier comportement en blocs',
  ore: 'objets, ce que donne un bloc, génération dans le monde',
  mob: 'créature, intelligence (IA), physique, événements',
  structure: 'construire couche par couche, fréquence d’apparition',
  biome: 'ambiance, créatures qui apparaissent, règles',
  machine: 'recettes de machine, carburant, états visuels',
  effects: 'textures animées, particules, effets en blocs',
  card: 'inventer ses propres blocs (cartes) avec paramètres',
  recipe: 'recettes d’établi, tags, four',
  loot: 'tables de butin, coffres, butin des créatures',
  'code-card': 'écrire une carte en Python, suggestions, erreurs, test en jeu',
};

export const STEP_EXTRAS: Record<string, StepExtra> = {
  // ---- Étapes communes
  '*|Créer (ou ouvrir) un mod': {
    tips: [<>Le <b>nom du mod</b> peut être changé plus tard ; l’<b>identifiant</b> (en minuscules) sert dans les commandes : évitez de le modifier ensuite.</>],
    pic: <PicFlow steps={['🏠 Accueil', '➕ Nouveau mod', '✏️ Nom + version', '✔ Créer']} caption="Depuis l’accueil" />,
  },
  '*|Tester dans Minecraft': {
    tips: [<>Dans le jeu, la touche <b>T</b> ouvre le chat : tapez <code>/give @s</code> puis <b>Tab</b> pour voir vos objets.</>, <>Le bouton <b>Console</b> (en bas à gauche de l’app) montre ce qui se passe pendant le test.</>],
    warn: [<>Le <b>premier</b> test télécharge Minecraft : comptez quelques minutes. Les suivants sont bien plus rapides.</>],
    pic: <PicUi items={TOP} on="▶ Tester" caption="En haut de l’éditeur" />,
  },
  // ---- Bloc
  'block|Ajouter un bloc': {
    tips: [<>Les <b>préréglages</b> donnent un bloc déjà réglé (lampe, trampoline…) : c’est le moyen le plus rapide d’apprendre en modifiant un exemple.</>],
    pic: <PicUi items={['🧱 Blocs  +', '💎 Minerais  +', '🗡️ Objets  +', '🐷 Créatures  +']} on="🧱 Blocs  +" caption="Colonne de gauche : le + ajoute un élément" />,
  },
  'block|Dessiner sa texture': {
    tips: [<>Une texture Minecraft fait <b>16 × 16 pixels</b>. Commencez par une couleur de fond au pot de peinture, puis ajoutez quelques pixels plus clairs et plus foncés.</>],
    pic: <PicGrid rows={['aabbaaba', 'abccbaab', 'bcddcbba', 'bcddcbab', 'abccbaba', 'aabbaabb', 'babaabba', 'aababbaa']} palette={{ a: '#b71c2c', b: '#e53950', c: '#ff8a95', d: '#ffd1d6' }} caption="Exemple : rubis en 8 × 8 (doublez chaque pixel pour 16 × 16)" />,
  },
  'block|Régler les propriétés': {
    tips: [<><b>Dureté</b> : 0,5 = terre, 1,5 = pierre, 50 = obsidienne. <b>Lumière</b> : 15 = comme une torche… en plus fort.</>],
  },
  'block|Programmer un comportement': {
    tips: [<>Un bloc <b>jaune</b> (événement) dit <b>quand</b>, les blocs <b>bleus</b> emboîtés dedans disent <b>quoi faire</b>.</>, <>Les mots entre accolades comme <code>{'{player}'}</code> sont remplacés dans le jeu (nom du joueur…).</>],
    pic: <PicBlocks caption="Emboîtez les actions dans l’événement" rows={[
      { text: '🖱️ quand le bloc est cliqué droit', color: BC.event, hat: true },
      { text: '💬 envoyer « Tu as touché le rubis ! » à le joueur', color: BC.action, indent: 1 },
      { text: '✨ particules cœur sur le joueur', color: BC.action, indent: 1 },
    ]} />,
  },
  // ---- Minerai
  'ore|Créer l’objet « Rubis »': { tips: [<>Créez toujours l’<b>objet</b> avant le minerai : le minerai pourra alors le donner.</>] },
  'ore|Choisir ce qu’il donne': {
    tips: [<>Avec un outil enchanté <b>Fortune</b>, le minerai donne plus : réglez le minimum et le maximum.</>],
    pic: <PicFlow steps={['⛏️ miner le minerai', '💎 1 à 3 Rubis', '✨ un peu d’expérience']} />,
  },
  'ore|Régler la génération': {
    tips: [<><b>Hauteur</b> : les diamants sont entre Y = −64 et 16. <b>Filons par tronçon</b> : 8 = commun (fer), 1 = rare (diamant).</>],
    warn: [<>La génération ne touche que les <b>nouveaux</b> morceaux de monde : explorez loin ou créez un nouveau monde.</>],
  },
  // ---- Créature
  'mob|Ajouter une créature': { tips: [<>Partez d’un préréglage (animal paisible, monstre hostile…) : l’IA et les sons sont déjà réglés.</>] },
  'mob|Lui donner une intelligence': {
    tips: [<>Les <b>objectifs</b> sont rangés par priorité : le plus haut passe en premier (ex. « fuir » avant « se promener »).</>],
    pic: <PicFlow steps={['1. nager', '2. attaquer le joueur', '3. se promener', '4. regarder autour']} caption="Ordre de priorité des comportements" />,
  },
  'mob|Comportement en blocs': {
    pic: <PicBlocks rows={[
      { text: '💀 quand la créature meurt', color: BC.event, hat: true },
      { text: '🎁 faire tomber 2 Rubis', color: BC.action, indent: 1 },
      { text: '📣 annoncer « Le gardien est tombé »', color: BC.action, indent: 1 },
    ]} />,
  },
  // ---- Structure
  'structure|Construire le sol (couche Y = 0)': {
    tips: [<>Construisez <b>couche par couche</b> : la couche 0 est le sol, la couche 1 juste au-dessus, etc.</>],
    pic: <PicGrid rows={['ppppp', 'pwwwp', 'pwwwp', 'pwwwp', 'ppdpp']} palette={{ p: '#8d6e63', w: '#c8a97e', d: '#5d4037' }} caption="Vue de dessus : planches, parquet, porte" />,
  },
  'structure|Où et à quelle fréquence ?': {
    tips: [<><b>Espacement</b> = distance moyenne entre deux structures (en tronçons de 16 blocs). Plus petit = plus fréquent.</>],
    warn: [<>Pour la trouver vite : <code>/locate structure</code> suivi de l’identifiant de votre mod.</>],
  },
  // ---- Biome
  'biome|Choisir l’ambiance': { tips: [<>Couleurs du ciel, de l’eau, de l’herbe et du brouillard : testez des couleurs contrastées pour reconnaître votre biome de loin.</>] },
  'biome|Peupler le biome': { tips: [<>Le <b>poids</b> compare les créatures entre elles : 10 apparaît deux fois plus souvent que 5.</>] },
  // ---- Machine
  'machine|Écrire les recettes': {
    pic: <PicFlow steps={['🪨 entrée', '🔥 carburant', '⏱️ 10 s', '💎 résultat']} caption="Une recette de machine" />,
  },
  'machine|Le carburant': { tips: [<>Durée en secondes : le charbon du four classique brûle 80 secondes.</>] },
  'machine|Réagir à chaque fabrication': {
    pic: <PicBlocks rows={[
      { text: '🏭 quand la machine termine une fabrication', color: BC.event, hat: true },
      { text: '🔊 jouer le son « enclume »', color: BC.action, indent: 1 },
    ]} />,
  },
  // ---- Effets
  'effects|Une aura autour du bloc': { tips: [<><b>Densité</b> = nombre de particules ; restez sous 10 pour ne pas ralentir le jeu.</>] },
  'effects|Un effet déclenché par le code': {
    pic: <PicBlocks rows={[
      { text: '🦘 quand le joueur saute', color: BC.event, hat: true },
      { text: '🌀 effet spirale de flammes sur le joueur', color: BC.action, indent: 1 },
    ]} />,
  },
  // ---- Carte
  'card|Créer une carte': {
    tips: [<>Une carte, c’est <b>votre propre bloc</b> : vous la construisez une fois, puis vous la réutilisez partout.</>, <>Choisissez le <b>type</b> : condition (vrai/faux), action (fait quelque chose), valeur (un nombre), texte…</>],
  },
  'card|Construire ce qu’elle vérifie': {
    pic: <PicBlocks rows={[
      { text: '🃏 la carte « est en danger » renvoie…', color: BC.card, hat: true },
      { text: 'vie de l’entité < 6', color: BC.cond, indent: 1 },
    ]} caption="Le contenu d’une carte condition" />,
  },
  'card|Bonus : une carte avec paramètre': { tips: [<>Un <b>paramètre</b> est un trou à remplir quand on utilise la carte (ex. « combien de cœurs »). Dans la carte, il apparaît avec 📥.</>] },
  'card|Utiliser la carte': {
    pic: <PicBlocks rows={[
      { text: '❤️ quand le joueur est blessé', color: BC.event, hat: true },
      { text: 'si 🃏 est en danger', color: BC.cond, indent: 1 },
      { text: '💚 soigner le joueur de 4', color: BC.action, indent: 2 },
    ]} caption="La carte apparaît dans « 🃏 Mes cartes »" />,
  },
  // ---- Recettes
  'recipe|Une recette d’établi avec forme': {
    tips: [<>Les cases vides comptent : la forme doit être reproduite exactement (mais peut être décalée dans la grille).</>],
    pic: <PicGrid rows={['aba', 'aca', 'aba']} palette={{ a: '#8d6e63', b: '#e53950', c: '#ffd54f' }} caption="Une forme 3 × 3 (bois, rubis, or)" />,
  },
  'recipe|Les tags : « n’importe quelle bûche »': { tips: [<>Un tag commence par <b>#</b>. <code>#c:gems</code> est partagé par beaucoup de mods : vos rubis marcheront dans leurs recettes.</>] },
  // ---- Butin
  'loot|Créer une table de butin': { tips: [<>Poids 10 contre poids 1 : l’objet à 10 sort 10 fois plus souvent. Le pourcentage est affiché à côté.</>] },
  // ---- Carte en code
  'code-card|Créer une carte': { tips: [<>Une carte en code reste une carte : elle apparaît dans <b>🃏 Mes cartes</b> comme les autres.</>] },
  'code-card|Passer en mode code (Python)': {
    tips: [<>Python est conseillé pour débuter : peu de symboles, pas de point-virgule. JavaScript et Java marchent aussi.</>],
    pic: <PicUi items={['🧩 Avec des blocs', '☕ En Java', '🟨 En JavaScript', '🐍 En Python']} on="🐍 En Python" caption="« Comment écrire le contenu » dans l’onglet Ma carte" />,
  },
  'code-card|Écrire le code': {
    tips: [<>Tapez <code>he</code> puis <b>Ctrl+Espace</b> : l’éditeur propose <code>heal</code>. En tapant <code>(</code>, une bulle rappelle les paramètres.</>, <>Dans les guillemets, <b>Ctrl+Espace</b> propose les identifiants Minecraft (particules, objets…).</>],
    pic: <PicCode title="🐍 Python" code={'# Soigne le joueur et repousse les zombies\nheal(player, force)\nparticles(player, "minecraft:heart")\nfor zombie in entitiesNear("minecraft:zombie", 6):\n    push(zombie, 0, 1, 0)'} />,
  },
  'code-card|Comprendre une erreur': {
    warn: [<>Une carte avec des erreurs <b>ne fait rien</b> en jeu : corrigez d’abord les traits rouges.</>],
    pic: <PicCode title="🐍 Python — ❌ 1 erreur" errLine={2} code={'# Oups : parenthèse oubliée\nheal(player, force\nparticles(player, "minecraft:heart")'} caption="Survolez le trait rouge : « parenthèse non fermée »" />,
  },
  'code-card|Utiliser la carte dans les blocs': {
    pic: <PicBlocks rows={[
      { text: '🪄 quand l’objet est utilisé', color: BC.event, hat: true },
      { text: '🃏 soin magique  force : 6', color: BC.card, indent: 1 },
    ]} caption="La carte se glisse comme n’importe quel bloc" />,
  },
};

export const extraFor = (tutoId: string, title: string): StepExtra | undefined => STEP_EXTRAS[`${tutoId}|${title}`] || STEP_EXTRAS[`*|${title}`];
