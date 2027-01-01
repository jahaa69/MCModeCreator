import { useState, type ReactNode } from 'react';
import { CheckCircle2, Circle, Wand2, ArrowRight, ArrowLeft, Play } from 'lucide-react';
import { useStore } from '../store';
import type { ModElement, ModProject } from '../types';
import { BUILTIN_PRESETS, act, fx, hat, iff, n, ws } from '../lib/presets';
import { generateAnimatedTexture, generateMachineFront, generateTexture, generateMobTexture } from '../lib/textures';
import { uid } from '../lib/defaults';
import { Btn } from '../components/ui';
import DevDocs, { LevelBadge, LEVELS, type DocLevel } from '../components/DevDocs';
import { extraFor, TUTO_LEARN } from './tutoExtras';

const CODE_CARD = `# Soigne le joueur et repousse les zombies proches\nheal(player, force)\nparticles(player, "minecraft:heart")\nfor zombie in entitiesNear("minecraft:zombie", 6):\n    push(zombie, 0, 1, 0)\nsendMessage(player, f"💚 +{force} points de vie")\n`;


interface Step {
  title: string;
  body: ReactNode;
  visual?: string;
  doIt?: () => void;
  done?: (p: ModProject | null) => boolean;
}
interface Tutorial { id: string; title: string; emoji: string; level: string; duration: string; intro: string; steps: Step[] }

const S = () => useStore.getState();
const ensureProject = () => {
  if (!S().current) S().createProject({ name: 'Mon premier mod', modId: 'mon_premier_mod', author: 'moi', packageName: 'com.moi.mon_premier_mod' });
};
const find = (p: ModProject | null, type: string, name?: string): ModElement | undefined => p?.elements.find((e) => e.type === type && (!name || e.name === name));
const preset = (type: string, name: string) => BUILTIN_PRESETS.find((p) => p.type === type && p.name === name);
const select = (e?: ModElement) => { if (e) { S().selectElement(e.id); S().go('editor'); } };

const projectStep: Step = {
  title: 'Créer (ou ouvrir) un mod',
  visual: '📦',
  body: <>Un <b>mod</b> regroupe tous vos éléments. Cliquez sur <b>Nouveau mod</b> depuis l’accueil, choisissez un nom et la version de Minecraft. Vous pourrez changer de version plus tard (menu <b>Mod & versions</b>).</>,
  doIt: ensureProject,
  done: (p) => !!p,
};
const testStep = (extra: ReactNode): Step => ({
  title: 'Tester dans Minecraft',
  visual: '🎮',
  body: <>Cliquez sur <b className="tag-green">▶ Tester</b> en haut. L’app génère le mod et lance un Minecraft de test (le 1er lancement télécharge le jeu, quelques minutes). Créez un monde en <b>Créatif</b> avec les <b>commandes activées</b>. {extra}</>,
  doIt: () => S().go('editor'),
});

export const TUTORIALS: Tutorial[] = [
  {
    id: 'block', title: 'Créer un bloc', emoji: '🧱', level: 'Débutant', duration: '5 min',
    intro: 'Vous allez créer un bloc de rubis lumineux qui envoie un message quand on clique dessus.',
    steps: [
      projectStep,
      {
        title: 'Ajouter un bloc', visual: '➕',
        body: <>Dans la colonne de gauche, cliquez sur le <b>+</b> à côté de « 🧱 Blocs ». Choisissez « Vide » ou un préréglage. Donnez-lui le nom <b>Bloc de rubis</b>.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'block', 'Bloc de rubis')) S().addElement('block', undefined, 'Bloc de rubis'); S().go('editor'); },
        done: (p) => !!find(p, 'block', 'Bloc de rubis'),
      },
      {
        title: 'Dessiner sa texture', visual: '🎨',
        body: <>Onglet <b>Apparence</b> : dessinez pixel par pixel avec le crayon, le pot de peinture et la pipette — ou utilisez <b>Générer automatiquement</b> (style + couleur). L’aperçu 3D montre le cube.</>,
        doIt: () => { const e = find(S().current, 'block', 'Bloc de rubis'); if (e) { S().updateElement(e.id, { texture: generateTexture('bricks', '#e53950', 7) }); select(e); } },
        done: (p) => !!find(p, 'block', 'Bloc de rubis')?.texture,
      },
      {
        title: 'Régler les propriétés', visual: '⚙️',
        body: <>Onglet <b>Propriétés</b> : matière, dureté, outil nécessaire… Mettez la <b>lumière émise</b> à 10 pour qu’il éclaire. Onglet <b>Physique</b> : essayez le raccourci « Slime » pour qu’il fasse rebondir !</>,
        doIt: () => { const e = find(S().current, 'block', 'Bloc de rubis'); if (e) { S().updateElementData(e.id, { lightLevel: 10, hardness: 3, material: 'metal' }); select(e); } },
        done: (p) => (find(p, 'block', 'Bloc de rubis')?.data.lightLevel ?? 0) > 0,
      },
      {
        title: 'Programmer un comportement', visual: '🧩',
        body: <>Onglet <b>Comportement</b> : glissez le bloc jaune « 🖱️ quand le bloc est cliqué droit » (catégorie ⚡ Événements), puis emboîtez dedans « 💬 envoyer … à le joueur » et « ✨ particules ». Le code Java s’affiche en direct à droite.</>,
        doIt: () => {
          const e = find(S().current, 'block', 'Bloc de rubis');
          if (e) { S().updateElement(e.id, { workspace: ws(hat('ev_block_use', {}, act('act_message', { TEXT: 'Tu as touché le rubis, {player} !', TARGET: 'player' }), act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'player' }))) }); select(e); }
        },
        done: (p) => !!find(p, 'block', 'Bloc de rubis')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Votre bloc est dans l’onglet créatif portant le nom de votre mod. Posez-le et faites un clic droit !</>),
    ],
  },
  {
    id: 'ore', title: 'Créer un minerai', emoji: '💎', level: 'Débutant', duration: '7 min',
    intro: 'Un minerai de rubis qui apparaît sous terre et donne des rubis quand on le mine.',
    steps: [
      projectStep,
      {
        title: 'Créer l’objet « Rubis »', visual: '🔴',
        body: <>Le minerai va donner un objet : ajoutez d’abord un <b>Objet</b> (préréglage « Gemme ») nommé <b>Rubis</b>.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'item', 'Rubis')) { const e = S().addElement('item', preset('item', 'Gemme'), 'Rubis'); S().updateElement(e.id, { texture: generateTexture('gem', '#e53950') }); } S().go('editor'); },
        done: (p) => !!find(p, 'item', 'Rubis'),
      },
      {
        title: 'Ajouter le minerai', visual: '💎',
        body: <>Ajoutez un <b>Minerai</b> (préréglage « Minerai précieux ») nommé <b>Minerai de rubis</b>. Sa texture et sa variante deepslate sont générées automatiquement — retouchez-les dans <b>Apparence</b>.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'ore', 'Minerai de rubis')) S().addElement('ore', preset('ore', 'Minerai précieux'), 'Minerai de rubis'); S().go('editor'); },
        done: (p) => !!find(p, 'ore', 'Minerai de rubis'),
      },
      {
        title: 'Choisir ce qu’il donne', visual: '⛏️',
        body: <>Onglet <b>Propriétés</b> → « Ce que donne le bloc » : choisissez <b>Un objet</b> puis <b>★ Rubis</b>, de 1 à 2. La fortune est gérée automatiquement.</>,
        doIt: () => { const p = S().current; const ore = find(p, 'ore', 'Minerai de rubis'), ruby = find(p, 'item', 'Rubis'); if (ore && ruby && p) { S().updateElementData(ore.id, { drops: 'item', dropItem: `${p.modId}:${ruby.registryName}`, dropMin: 1, dropMax: 2 }); select(ore); } },
        done: (p) => find(p, 'ore', 'Minerai de rubis')?.data.drops === 'item',
      },
      {
        title: 'Régler la génération', visual: '🗺️',
        body: <>Dans <b>Génération dans le monde</b> : taille des filons, nombre par chunk et hauteur. La jauge montre la zone. Ex. : filons de 6, 5 par chunk, entre Y -40 et Y 20.</>,
        doIt: () => { const e = find(S().current, 'ore', 'Minerai de rubis'); if (e) { S().updateElementData(e.id, { veinSize: 6, veinsPerChunk: 5, minY: -40, maxY: 20 }); select(e); } },
        done: (p) => find(p, 'ore', 'Minerai de rubis')?.data.veinSize === 6,
      },
      testStep(<>⚠️ Les minerais n’apparaissent que dans les <b>nouveaux chunks</b> : créez un nouveau monde, creusez vers Y -20 (F3 affiche la hauteur), ou utilisez le mode spectateur pour voir sous terre.</>),
    ],
  },
  {
    id: 'mob', title: 'Créer une créature', emoji: '🐷', level: 'Intermédiaire', duration: '10 min',
    intro: 'Un animal qui suit les carottes, fuit quand on le frappe et donne un cadeau quand on le caresse.',
    steps: [
      projectStep,
      {
        title: 'Ajouter une créature', visual: '🐾',
        body: <>Ajoutez une <b>Créature</b> (préréglage « Animal passif ») nommée <b>Lapinou</b>. Choisissez la forme du corps : quadrupède, grande bête ou humanoïde.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'mob', 'Lapinou')) S().addElement('mob', preset('mob', 'Animal passif'), 'Lapinou'); S().go('editor'); },
        done: (p) => !!find(p, 'mob', 'Lapinou'),
      },
      {
        title: 'Peindre sa texture', visual: '🖌️',
        body: <>Onglet <b>Apparence</b> : le bouton <b>UV</b> affiche le patron — chaque rectangle est une face (tête, corps, pattes). Survolez pour savoir où vous peignez. « Générer » crée une base colorée avec des yeux.</>,
        doIt: () => { const e = find(S().current, 'mob', 'Lapinou'); if (e) { S().updateElement(e.id, { texture: generateMobTexture(e.data.baseModel, '#ffffff', '#ffb6c1', 9) }); select(e); } },
        done: (p) => !!find(p, 'mob', 'Lapinou')?.texture,
      },
      {
        title: 'Lui donner une intelligence', visual: '🧠',
        body: <>Dans <b>Intelligence (IA)</b>, cliquez sur les comportements : « Se promène », « Fuit quand blessé », « Suit un objet » → choisissez <b>carrot</b>. Réglez vie et vitesse avec les curseurs.</>,
        doIt: () => { const e = find(S().current, 'mob', 'Lapinou'); if (e) { S().updateElementData(e.id, { goals: { ...e.data.goals, tempt: true, panic: true, wander: true }, temptItem: 'minecraft:carrot', speed: 0.3 }); select(e); } },
        done: (p) => find(p, 'mob', 'Lapinou')?.data.temptItem === 'minecraft:carrot',
      },
      {
        title: 'Physique', visual: '🪶',
        body: <>Onglet <b>Physique</b> : sans gravité, résistance au recul, hauteur de marche… Mettez la hauteur de marche à <b>1</b> pour qu’il monte les blocs sans sauter.</>,
        doIt: () => { const e = find(S().current, 'mob', 'Lapinou'); if (e) { S().updateElementData(e.id, { stepHeight: 1 }); select(e); } },
        done: (p) => find(p, 'mob', 'Lapinou')?.data.stepHeight === 1,
      },
      {
        title: 'Comportement en blocs', visual: '🧩',
        body: <>Onglet <b>Comportement</b> : « 🤝 quand un joueur clique sur la créature » → « 🎲 50 % de chance » → « 🎁 donner 1 × carrot à le joueur ».</>,
        doIt: () => { const e = find(S().current, 'mob', 'Lapinou'); if (e) { S().updateElement(e.id, { workspace: ws(hat('ev_mob_interact', {}, act('act_particle', { PARTICLE: 'minecraft:heart', TARGET: 'entity' }), iff(act('cond_chance', { PERCENT: 50 }), [act('act_give', { COUNT: 1, ITEM: 'minecraft:carrot', TARGET: 'player' })]))) }); select(e); } },
        done: (p) => !!find(p, 'mob', 'Lapinou')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Un <b>œuf d’apparition</b> est créé automatiquement dans l’onglet créatif du mod. La créature apparaît aussi naturellement selon les réglages « Apparition naturelle ».</>),
    ],
  },
  {
    id: 'structure', title: 'Créer une structure', emoji: '🏠', level: 'Intermédiaire', duration: '10 min',
    intro: 'Une petite cabane qui apparaît dans le monde, construite couche par couche.',
    steps: [
      projectStep,
      {
        title: 'Ajouter une structure', visual: '🏗️',
        body: <>Ajoutez une <b>Structure</b> nommée <b>Cabane</b> (vide), ou partez du préréglage « Petite maison ».</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'structure', 'Cabane')) S().addElement('structure', undefined, 'Cabane'); S().go('editor'); },
        done: (p) => !!find(p, 'structure', 'Cabane'),
      },
      {
        title: 'Construire le sol (couche Y = 0)', visual: '🟫',
        body: <>Onglet <b>Construction</b> : choisissez « Pierre taillée » dans la palette, puis cliquez-glissez sur la grille — ou le bouton ▦ pour remplir toute la couche. L’aperçu 3D se met à jour (cliquez dessus pour le tourner).</>,
        doIt: () => {
          const e = find(S().current, 'structure', 'Cabane');
          if (!e) return;
          const v: Record<string, string> = { ...e.data.voxels };
          for (let x = 0; x < e.data.sizeX; x++) for (let z = 0; z < e.data.sizeZ; z++) v[`${x},0,${z}`] = 'minecraft:cobblestone';
          S().updateElementData(e.id, { voxels: v }); select(e);
        },
        done: (p) => Object.keys(find(p, 'structure', 'Cabane')?.data.voxels || {}).some((k) => k.endsWith(',0,0') || k.includes(',0,')),
      },
      {
        title: 'Monter les murs et le toit', visual: '🧱',
        body: <>Passez à la couche suivante avec ▲. Dessinez le contour en planches ; utilisez « copier la couche du dessous » pour aller vite. « Vide forcé » (⊘) creuse le terrain à l’intérieur.</>,
        doIt: () => {
          const e = find(S().current, 'structure', 'Cabane');
          if (!e) return;
          const { sizeX: X, sizeY: Y, sizeZ: Z } = e.data;
          const v: Record<string, string> = { ...e.data.voxels };
          for (let y = 1; y < Y; y++) for (let x = 0; x < X; x++) for (let z = 0; z < Z; z++) {
            const edge = x === 0 || z === 0 || x === X - 1 || z === Z - 1;
            v[`${x},${y},${z}`] = y === Y - 1 ? 'minecraft:oak_planks' : edge ? (y === 2 && (x === Math.floor(X / 2) || z === Math.floor(Z / 2)) ? 'minecraft:glass' : 'minecraft:oak_planks') : 'minecraft:air';
          }
          delete v[`${Math.floor(X / 2)},1,0`]; delete v[`${Math.floor(X / 2)},2,0`];
          S().updateElementData(e.id, { voxels: v }); select(e);
        },
        done: (p) => Object.keys(find(p, 'structure', 'Cabane')?.data.voxels || {}).some((k) => k.split(',')[1] === '3'),
      },
      {
        title: 'Où et à quelle fréquence ?', visual: '📍',
        body: <>Onglet <b>Propriétés</b> : biomes, adaptation au terrain, espacement. Un espacement de 16 chunks rend la cabane fréquente (pratique pour tester).</>,
        doIt: () => { const e = find(S().current, 'structure', 'Cabane'); if (e) { S().updateElementData(e.id, { spacing: 16, separation: 6 }); select(e); } },
        done: (p) => find(p, 'structure', 'Cabane')?.data.spacing === 16,
      },
      testStep(<>Dans un <b>nouveau monde</b>, tapez <code>/locate structure {'<id du mod>'}:cabane</code> puis cliquez sur les coordonnées pour vous téléporter.</>),
    ],
  },
  {
    id: 'biome', title: 'Créer un biome', emoji: '🌲', level: 'Intermédiaire', duration: '8 min',
    intro: 'Une forêt enchantée au ciel violet, avec sa dimension pour la visiter.',
    steps: [
      projectStep,
      {
        title: 'Ajouter un biome', visual: '🌍',
        body: <>Ajoutez un <b>Biome</b> (préréglage « Forêt enchantée ») nommé <b>Bois mystique</b>.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'biome', 'Bois mystique')) S().addElement('biome', preset('biome', 'Forêt enchantée'), 'Bois mystique'); S().go('editor'); },
        done: (p) => !!find(p, 'biome', 'Bois mystique'),
      },
      {
        title: 'Choisir l’ambiance', visual: '🎨',
        body: <>Onglet <b>Environnement</b> : couleurs du ciel, du brouillard, de l’eau, de l’herbe et du feuillage, particules dans l’air. L’aperçu en haut se met à jour.</>,
        doIt: () => { const e = find(S().current, 'biome', 'Bois mystique'); if (e) { S().updateElementData(e.id, { skyColor: '#6a3cff', waterColor: '#00e5ff', ambientParticle: 'minecraft:warped_spore' }); select(e); } },
        done: (p) => find(p, 'biome', 'Bois mystique')?.data.ambientParticle === 'minecraft:warped_spore',
      },
      {
        title: 'Peupler le biome', visual: '🐇',
        body: <>Dans « Créatures qui y vivent », ajoutez des animaux (ou vos propres créatures ★). Le poids règle leur fréquence.</>,
        doIt: () => { const e = find(S().current, 'biome', 'Bois mystique'); if (e) { S().updateElementData(e.id, { spawns: [{ entity: 'minecraft:rabbit', weight: 10, min: 2, max: 3 }, { entity: 'minecraft:wolf', weight: 4, min: 1, max: 2 }] }); select(e); } },
        done: (p) => (find(p, 'biome', 'Bois mystique')?.data.spawns.length ?? 0) >= 2,
      },
      {
        title: 'Des règles d’environnement', visual: '⛈️',
        body: <>Onglet <b>Règles (blocs)</b> : par exemple « 🌍 dans le monde, toutes les 6000 ticks » → « 🌦️ météo : orage ». Les fonctionnalités globales (onglet ⚙️) fonctionnent pareil.</>,
        doIt: () => { const e = find(S().current, 'biome', 'Bois mystique'); if (e) { S().updateElement(e.id, { workspace: ws(hat('ev_player_join', {}, act('act_message', { TEXT: 'Tapez /execute in <mod>:bois_mystique run tp @s ~ 120 ~ pour visiter le Bois mystique', TARGET: 'player' }))) }); select(e); } },
        done: (p) => !!find(p, 'biome', 'Bois mystique')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Comme « Créer une dimension » est activé, visitez le biome avec <code>/execute in {'<id du mod>'}:bois_mystique run tp @s ~ 120 ~</code> — ou ajoutez à un objet le bloc « 🚪 envoyer le joueur dans ★ Bois mystique ».</>),
    ],
  },
  {
    id: 'machine', title: 'Créer une machine (four)', emoji: '🏭', level: 'Intermédiaire', duration: '10 min',
    intro: 'Un four à rubis avec son interface : on met un ingrédient en haut, du charbon en bas, et le résultat sort à droite.',
    steps: [
      projectStep,
      {
        title: 'Ajouter une machine', visual: '🏭',
        body: <>Une <b>Machine</b> est un bloc avec un inventaire et une interface, comme le four ou l’alambic. Ajoutez une machine vide nommée <b>Four à rubis</b> (ou partez des préréglages « Four magique », « Broyeur », « Fusionneur »).</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'machine', 'Four à rubis')) S().addElement('machine', undefined, 'Four à rubis'); S().go('editor'); },
        done: (p) => !!find(p, 'machine', 'Four à rubis'),
      },
      {
        title: 'Écrire les recettes', visual: '📜',
        body: <>Onglet <b>Recettes & interface</b> : chaque ligne dit « ce qu’on met → ce qui sort, en combien de secondes ». Ajoutez par exemple <b>sable → verre</b> en 3 s et <b>minerai de fer brut → lingot</b> en 5 s. Avec « 2 entrées », on peut fusionner deux objets. L’aperçu à droite montre l’interface du jeu.</>,
        doIt: () => { const e = find(S().current, 'machine', 'Four à rubis'); if (e) { S().updateElementData(e.id, { title: 'Four à rubis', recipes: [
          { id: uid(), input: 'minecraft:raw_iron', input2: '', output: 'minecraft:iron_ingot', count: 1, seconds: 5 },
          { id: uid(), input: 'minecraft:sand', input2: '', output: 'minecraft:glass', count: 1, seconds: 3 },
          { id: uid(), input: 'minecraft:raw_gold', input2: '', output: 'minecraft:gold_ingot', count: 2, seconds: 6 },
        ] }); select(e); } },
        done: (p) => (find(p, 'machine', 'Four à rubis')?.data.recipes.length ?? 0) >= 2,
      },
      {
        title: 'Le carburant', visual: '🔥',
        body: <>Laissez <b>Utilise du carburant</b> activé et choisissez ce qui brûle (charbon = 80 s). Désactivez-le pour une machine qui marche toute seule, comme un broyeur. Réglez aussi la <b>lumière quand elle fonctionne</b>.</>,
        doIt: () => { const e = find(S().current, 'machine', 'Four à rubis'); if (e) { S().updateElementData(e.id, { useFuel: true, activeLight: 13, fuels: [{ item: 'minecraft:coal', seconds: 80 }, { item: 'minecraft:charcoal', seconds: 80 }, { item: 'minecraft:blaze_rod', seconds: 120 }] }); select(e); } },
        done: (p) => !!find(p, 'machine', 'Four à rubis')?.data.fuels?.some((f: any) => f.item === 'minecraft:blaze_rod'),
      },
      {
        title: 'Son apparence', visual: '🎨',
        body: <>Onglet <b>Apparence</b> : 4 textures — côtés, dessus, face avant éteinte et <b>face avant allumée</b>. La face allumée est déjà animée (flamme vacillante) : vous pouvez ajouter ou modifier des frames, ou générer une autre animation.</>,
        doIt: () => { const e = find(S().current, 'machine', 'Four à rubis'); if (e) { S().updateElement(e.id, { texture: generateTexture('bricks', '#b71c1c', 4), data: { ...e.data, topTexture: generateTexture('stone', '#7f0000', 5), frontTexture: generateMachineFront('#8e1b1b', false) } }); select(e); } },
        done: (p) => !!find(p, 'machine', 'Four à rubis')?.data.topTexture,
      },
      {
        title: 'Des flammes quand il chauffe', visual: '✨',
        body: <>Onglet <b>Effets visuels</b> : ajoutez « 🔥 Aura de feu » et réglez <b>Quand</b> sur « Quand la machine fonctionne ». L’aperçu montre le rendu.</>,
        doIt: () => { const e = find(S().current, 'machine', 'Four à rubis'); if (e) { S().updateElement(e.id, { effects: [fx('minecraft:flame', 'rise', { when: 'active', radius: 0.4, density: 3 }), fx('minecraft:smoke', 'column', { when: 'active', radius: 0.3, density: 2 })] }); select(e); } },
        done: (p) => (find(p, 'machine', 'Four à rubis')?.effects?.length ?? 0) > 0,
      },
      {
        title: 'Réagir à chaque fabrication', visual: '🧩',
        body: <>Onglet <b>Comportement</b> : « 🏭 quand la machine fabrique un objet » → « 🔊 jouer le son » + « 🌀 effet anneau ». Vous pouvez aussi donner de l’XP, faire exploser la machine 1 fois sur 100…</>,
        doIt: () => { const e = find(S().current, 'machine', 'Four à rubis'); if (e) { S().updateElement(e.id, { workspace: ws(hat('ev_machine_craft', {}, act('act_sound', { SOUND: 'minecraft:block.note_block.pling' }), act('act_effect_shape', { SHAPE: 'ring', PARTICLE: 'minecraft:flame', TARGET: 'entity', RADIUS: 1 }))) }); select(e); } },
        done: (p) => !!find(p, 'machine', 'Four à rubis')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Posez le four, faites un <b>clic droit</b> : l’interface s’ouvre. Mettez du sable en haut, du charbon en bas : la flèche avance, la face s’allume et le verre sort à droite. Les hoppers (entonnoirs) fonctionnent aussi.</>),
    ],
  },
  {
    id: 'effects', title: 'Effets visuels & animations', emoji: '✨', level: 'Débutant', duration: '8 min',
    intro: 'Un bloc animé qui scintille, une créature entourée d’une aura et une épée qui fait exploser des étoiles.',
    steps: [
      projectStep,
      {
        title: 'Un bloc à la texture animée', visual: '🎞️',
        body: <>Ajoutez un bloc <b>Cristal vivant</b>. Dans <b>Apparence</b>, la barre <b>Animation</b> permet d’ajouter des frames (+) et de les dessiner une par une, ou de <b>créer l’animation</b> automatiquement : pulsation, défilement (lave), scintillement, arc-en-ciel, flamme. Réglez la vitesse et la transition douce.</>,
        doIt: () => { ensureProject(); let e = find(S().current, 'block', 'Cristal vivant'); if (!e) e = S().addElement('block', undefined, 'Cristal vivant'); S().updateElement(e.id, { texture: generateAnimatedTexture('glow', '#00e5ff', 'pulse', 8), anim: { texture: { frametime: 3, interpolate: true } }, data: { ...e.data, lightLevel: 12 } }); select(e); },
        done: (p) => !!find(p, 'block', 'Cristal vivant')?.anim?.texture,
      },
      {
        title: 'Une aura autour du bloc', visual: '🔆',
        body: <>Onglet <b>Effets visuels</b> : choisissez une particule, une forme (anneau, spirale, aura, orbite, montée, colonne, étincelles), la densité et le rayon. Plusieurs effets peuvent se combiner.</>,
        doIt: () => { const e = find(S().current, 'block', 'Cristal vivant'); if (e) { S().updateElement(e.id, { effects: [fx('minecraft:electric_spark', 'sparkle', { radius: 0.9, density: 6 }), fx('minecraft:end_rod', 'ring', { radius: 0.9, density: 3, speed: 0.6 })] }); select(e); } },
        done: (p) => (find(p, 'block', 'Cristal vivant')?.effects?.length ?? 0) > 0,
      },
      {
        title: 'Une créature avec une aura', visual: '👻',
        body: <>Ajoutez une créature <b>Spectre</b>. Dans <b>Effets visuels</b> : une spirale de flammes d’âmes + le <b>contour lumineux</b> (visible à travers les murs). « Quand elle se déplace » crée une traînée.</>,
        doIt: () => { ensureProject(); let e = find(S().current, 'mob', 'Spectre'); if (!e) e = S().addElement('mob', preset('mob', 'Esprit flottant'), 'Spectre'); S().updateElement(e.id, { effects: [fx('minecraft:soul_fire_flame', 'spiral', { radius: 0.7, density: 4, height: 2 }), fx('minecraft:soul_fire_flame', 'rise', { when: 'moving', radius: 0.3, density: 3 })], data: { ...e.data, glowing: true } }); select(e); },
        done: (p) => !!find(p, 'mob', 'Spectre')?.data.glowing,
      },
      {
        title: 'Un effet déclenché par le code', visual: '🌀',
        body: <>Les effets peuvent aussi être <b>déclenchés</b> : catégorie <b>✨ Effets visuels</b> des blocs de programmation → « 🌀 effet explosion de totem autour de l’entité ». Ici : une épée qui fait jaillir des étoiles quand elle frappe.</>,
        doIt: () => { ensureProject(); let e = find(S().current, 'item', 'Épée stellaire'); if (!e) e = S().addElement('item', preset('item', 'Épée de feu'), 'Épée stellaire'); S().updateElement(e.id, { workspace: ws(hat('ev_item_hit', {}, act('act_effect_shape', { SHAPE: 'burst', PARTICLE: 'minecraft:totem_of_undying', TARGET: 'entity', RADIUS: 1.5 }), act('act_glow', { TARGET: 'entity', ON: 'on' }))) }); select(e); },
        done: (p) => !!find(p, 'item', 'Épée stellaire'),
      },
      testStep(<>Les effets des blocs s’affichent quand vous êtes à proximité ; ceux de la créature et de l’épée (en main) en permanence.</>),
    ],
  },
  {
    id: 'card', title: 'Créer ma propre carte (condition)', emoji: '🃏', level: 'Intermédiaire', duration: '8 min',
    intro: 'Votre propre bloc « si touche le feu ou la lave », puis une règle : si je touche le feu ou la lave → régénération.',
    steps: [
      projectStep,
      {
        title: 'Créer une carte', visual: '🃏',
        body: <>Ajoutez un élément <b>Carte personnalisée</b> (catégorie « Mes cartes ») nommé <b>Touche le feu ou la lave</b>. Dans l’onglet <b>Ma carte</b>, choisissez le type <b>Condition (vrai / faux)</b>, le texte affiché et la couleur.</>,
        doIt: () => { ensureProject(); let e = find(S().current, 'card', 'Touche le feu ou la lave'); if (!e) e = S().addElement('card', undefined, 'Touche le feu ou la lave'); S().updateElementData(e.id, { kind: 'condition', label: 'touche le feu ou la lave', color: '#ff7043' }); select(e); },
        done: (p) => find(p, 'card', 'Touche le feu ou la lave')?.data.kind === 'condition',
      },
      {
        title: 'Construire ce qu’elle vérifie', visual: '🧩',
        body: <>Onglet <b>Contenu (blocs)</b> : prenez « 🃏 ce que fait ma carte », puis « ↩️ renvoyer » (catégorie 🃏 Ma carte). Dedans, combinez avec « ou » (catégorie ❓ Conditions) : <b>🔥 l’entité est en feu</b> OU <b>🌋 l’entité est dans la lave</b> OU <b>✋ l’entité touche fire</b>.</>,
        doIt: () => { const e = find(S().current, 'card', 'Touche le feu ou la lave'); if (e) { S().updateElement(e.id, { workspace: preset('card', 'Touche le feu ou la lave')!.element.workspace }); select(e); } },
        done: (p) => !!find(p, 'card', 'Touche le feu ou la lave')?.workspace?.blocks?.blocks?.length,
      },
      {
        title: 'Bonus : une carte avec paramètre', visual: '📥',
        body: <>Une carte peut avoir des <b>paramètres</b> : des trous où l’on branche un nombre. Exemple : <b>« soin magique [points] »</b> soigne du nombre de points donné. Dans son contenu, le bloc « 📥 paramètre points » récupère la valeur.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'card', 'Soin magique')) S().addElement('card', preset('card', 'Soin magique'), 'Soin magique'); S().go('editor'); },
        done: (p) => !!find(p, 'card', 'Soin magique'),
      },
      {
        title: 'Utiliser la carte', visual: '⭐',
        body: <>Ajoutez une <b>Fonctionnalité</b> « Pouvoir du feu ». Dans les blocs, la catégorie <b>⭐ Mes cartes</b> contient vos cartes ! Construisez : « ⏱️ pour chaque joueur, toutes les 20 ticks » → « si <b>🃏 touche le feu ou la lave</b> » → « 🧪 effet régénération » + « 🃏 soin magique 2 ».</>,
        doIt: () => {
          ensureProject();
          const p = S().current!;
          const fire = find(p, 'card', 'Touche le feu ou la lave'), heal = find(p, 'card', 'Soin magique');
          if (!fire) return;
          let e = find(p, 'script', 'Pouvoir du feu');
          if (!e) e = S().addElement('script', undefined, 'Pouvoir du feu');
          const actions = [act('act_effect', { EFFECT: 'minecraft:regeneration', LEVEL: 2, SECONDS: 3, TARGET: 'player' }), ...(heal ? [act('card_call_' + heal.registryName, {}, { P_points: n(2) })] : [])];
          S().updateElement(e.id, { workspace: ws(hat('ev_player_tick', { EVERY: 20 }, iff(act('card_call_' + fire.registryName), actions))) });
          select(e);
        },
        done: (p) => !!find(p, 'script', 'Pouvoir du feu')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Allumez un feu (briquet) ou approchez la lave : dès que vous êtes en feu, la régénération s’active. Les cartes se réutilisent partout : dans les blocs, objets, créatures, machines… et peuvent être enregistrées comme préréglages.</>),
    ],
  },
  {
    id: 'recipe', title: 'Recette de fabrication', emoji: '📜', level: 'Débutant', duration: '6 min',
    intro: 'Rendre vos créations fabricables : une gemme en lingots, et un four magique à l’établi avec un tag.',
    steps: [
      projectStep,
      {
        title: 'Avoir quelque chose à fabriquer', visual: '💎',
        body: <>On fabrique des éléments du mod : ajoutons un objet <b>Rubis</b> et une machine <b>Four magique</b> (préréglage).</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'item', 'Rubis')) S().addElement('item', preset('item', 'Gemme'), 'Rubis'); if (!find(S().current, 'machine', 'Four magique')) S().addElement('machine', preset('machine', 'Four magique'), 'Four magique'); S().go('editor'); },
        done: (p) => !!find(p, 'item', 'Rubis') && !!find(p, 'machine', 'Four magique'),
      },
      {
        title: 'Une recette d’établi avec forme', visual: '🛠️',
        body: <>Ajoutez un élément <b>📜 Recette</b> nommé <b>Fabriquer le four magique</b>. Type « Établi (avec forme) » : choisissez un <b>pinceau</b> (★ Rubis) et cliquez sur les cases de la grille 3×3 ; clic droit pour vider. Au centre, un four ; résultat : ★ Four magique.</>,
        doIt: () => {
          ensureProject();
          const p = S().current!;
          const ruby = find(p, 'item', 'Rubis'), furnace = find(p, 'machine', 'Four magique');
          let e = find(p, 'recipe', 'Fabriquer le four magique');
          if (!e) e = S().addElement('recipe', undefined, 'Fabriquer le four magique');
          if (ruby && furnace) {
            const R = `${p.modId}:${ruby.registryName}`;
            S().updateElementData(e.id, { kind: 'shaped', grid: [R, R, R, '#minecraft:logs', 'minecraft:furnace', '#minecraft:logs', R, R, R], result: `${p.modId}:${furnace.registryName}`, count: 1 });
          }
          select(e);
        },
        done: (p) => !!find(p, 'recipe', 'Fabriquer le four magique')?.data.result,
      },
      {
        title: 'Les tags : « n’importe quelle bûche »', visual: '🏷️',
        body: <>Dans la recette précédente, les cases du milieu contiennent <b>#minecraft:logs</b> : un <b>tag</b> accepte tout un groupe (chêne, bouleau… et les bûches d’autres mods). Vous pouvez aussi ranger vos éléments dans des tags : dans les propriétés du Rubis, ajoutez <b>#c:gems</b>.</>,
        doIt: () => { const e = find(S().current, 'item', 'Rubis'); if (e) { S().updateElement(e.id, { tags: [...new Set([...(e.tags || []), 'c:gems'])] }); select(e); } },
        done: (p) => !!find(p, 'item', 'Rubis')?.tags?.includes('c:gems'),
      },
      {
        title: 'Une recette de four', visual: '🔥',
        body: <>Une autre recette, type <b>Four</b> : <b>lingot d’or → Rubis</b> en 10 secondes, avec un peu d’expérience. Le haut fourneau, le fumoir, le feu de camp et le tailleur de pierre fonctionnent pareil.</>,
        doIt: () => {
          ensureProject();
          const p = S().current!;
          const ruby = find(p, 'item', 'Rubis');
          let e = find(p, 'recipe', 'Rubis au four');
          if (!e) e = S().addElement('recipe', undefined, 'Rubis au four');
          if (ruby) S().updateElementData(e.id, { kind: 'smelting', input: 'minecraft:gold_ingot', result: `${p.modId}:${ruby.registryName}`, xp: 0.7, seconds: 10 });
          select(e);
        },
        done: (p) => find(p, 'recipe', 'Rubis au four')?.data.kind === 'smelting',
      },
      testStep(<>Ouvrez un établi en survie : la recette du four magique est là. Les recettes apparaissent aussi dans le livre de recettes une fois les ingrédients obtenus.</>),
    ],
  },
  {
    id: 'loot', title: 'Structure avec coffre au trésor', emoji: '🎁', level: 'Intermédiaire', duration: '8 min',
    intro: 'Une table de butin (objets aléatoires, nom spécial, enchantements), un coffre dans une cabane, et une créature qui lâche un trésor.',
    steps: [
      projectStep,
      {
        title: 'Créer une table de butin', visual: '🎁',
        body: <>Ajoutez un élément <b>🎁 Table de butin</b> (préréglage « Trésor de pirate »). Chaque <b>tirage</b> pioche un nombre d’objets ; le <b>poids</b> règle la probabilité (le % est affiché). Vous pouvez donner un <b>nom spécial</b>, <b>enchanter</b> aléatoirement, ou mettre un <b>#tag</b>. Cliquez sur « Tirage d’essai » pour voir un coffre possible.</>,
        doIt: () => { ensureProject(); if (!find(S().current, 'loot', 'Trésor de pirate')) S().addElement('loot', preset('loot', 'Trésor de pirate'), 'Trésor de pirate'); S().go('editor'); },
        done: (p) => !!find(p, 'loot', 'Trésor de pirate'),
      },
      {
        title: 'Placer le coffre dans une structure', visual: '🏠',
        body: <>Ajoutez la structure « Cabane au trésor » (ou une des vôtres). Dans <b>Construction</b>, la palette propose <b>🎁 Coffre : Trésor de pirate</b> (et un tonneau) : posez-le où vous voulez. Le coffre sera rempli aléatoirement à chaque génération.</>,
        doIt: () => { ensureProject(); const p = S().current!; let e = find(p, 'structure', 'Cabane au trésor'); if (!e) e = S().addElement('structure', preset('structure', 'Cabane au trésor'), 'Cabane au trésor'); const loot = find(S().current, 'loot', 'Trésor de pirate'); if (loot) S().updateElementData(e.id, { voxels: { ...e.data.voxels, '1,1,5': `minecraft:chest|loot:${p.modId}:chests/${loot.registryName}` }, spacing: 16, separation: 6 }); select(e); },
        done: (p) => Object.values(find(p, 'structure', 'Cabane au trésor')?.data.voxels || {}).some((v: any) => String(v).includes('|loot:')),
      },
      {
        title: 'Une créature qui lâche le trésor', visual: '💀',
        body: <>Sur une créature, propriété <b>Butin à la mort</b> → choisissez la table. Sur un bloc : « Ce que donne le bloc » → <b>Une table de butin</b>.</>,
        doIt: () => { ensureProject(); let e = find(S().current, 'mob', 'Pirate fantôme'); if (!e) e = S().addElement('mob', preset('mob', 'Monstre hostile'), 'Pirate fantôme'); const loot = find(S().current, 'loot', 'Trésor de pirate'); if (loot) S().updateElementData(e.id, { lootTable: loot.registryName }); select(e); },
        done: (p) => !!find(p, 'mob', 'Pirate fantôme')?.data.lootTable,
      },
      {
        title: 'Faire apparaître une structure en blocs', visual: '🧩',
        body: <>Les blocs de programmation ont maintenant <b>🏠 construire la structure ici</b>, <b>🎁 donner le butin</b> et <b>💰 faire tomber le butin</b>. Exemple : un objet « carte au trésor » qui, au clic droit, fait apparaître la cabane devant vous et affiche un titre.</>,
        doIt: () => {
          ensureProject();
          const p = S().current!;
          const st = find(p, 'structure', 'Cabane au trésor');
          let e = find(p, 'item', 'Carte au trésor');
          if (!e) e = S().addElement('item', preset('item', 'Gemme'), 'Carte au trésor');
          if (st) S().updateElement(e.id, { texture: generateTexture('solid', '#d7ccc8', 3), workspace: ws(hat('ev_item_use', {}, act('act_place_structure', { STRUCT: `${p.modId}:${st.registryName}` }), act('act_title', { TEXT: 'Trésor trouvé !', MODE: 'title', TARGET: 'player' }))) });
          select(e);
        },
        done: (p) => !!find(p, 'item', 'Carte au trésor')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Nouveau monde, puis <code>/locate structure {'<id du mod>'}:cabane_au_tresor</code>. Ouvrez le coffre : son contenu change à chaque cabane. Avec la carte au trésor en main, clic droit pour construire la cabane devant vous.</>),
    ],
  },
  {
    id: 'code-card', title: 'Ma première carte en code', emoji: '🐍', level: 'Avancé', duration: '10 min',
    intro: 'Écrire le contenu d’une carte en Python (mode DEVELOPER) : suggestions, erreurs expliquées, puis l’utiliser avec une baguette.',
    steps: [
      projectStep,
      {
        title: 'Créer une carte', visual: '🃏',
        body: <>Ajoutez un élément <b>🃏 Carte</b> nommé <b>Soin en code</b>. Type : <b>⚡ Action</b> (elle fait quelque chose). Ajoutez un paramètre <b>force</b> de type <b>nombre</b> : ce sera le nombre de points de vie rendus.</>,
        doIt: () => {
          ensureProject();
          let e = find(S().current, 'card', 'Soin en code');
          if (!e) e = S().addElement('card', undefined, 'Soin en code');
          if (!(e.data.params || []).length) S().updateElementData(e.id, { kind: 'action', label: 'soin en code', color: '#66bb6a', params: [{ name: 'force', type: 'number' }] });
          select(e);
        },
        done: (p) => !!find(p, 'card', 'Soin en code'),
      },
      {
        title: 'Passer en mode code (Python)', visual: '🐍',
        body: <>Dans l’onglet <b>Ma carte</b>, rubrique « Comment écrire le contenu », choisissez <b>🐍 En Python (DEVELOPER)</b>. Un onglet <b>Code (Python)</b> apparaît, avec un code de départ commenté.</>,
        doIt: () => { const e = find(S().current, 'card', 'Soin en code'); if (e) { if (e.data.mode !== 'code') S().updateElementData(e.id, { mode: 'code', language: 'python', code: '# Votre carte en Python\nheal(player, force)\n' }); select(e); } },
        done: (p) => find(p, 'card', 'Soin en code')?.data.mode === 'code',
      },
      {
        title: 'Écrire le code', visual: '⌨️',
        body: <>Ouvrez l’onglet <b>Code (Python)</b> et écrivez le programme illustré au-dessus (ou cliquez sur « Faire pour moi »). Les mots <code>player</code>, <code>entity</code>, <code>target</code> sont déjà prêts ; <code>force</code> est votre paramètre. Le bouton <b>📚 Documentation</b> de l’éditeur liste toutes les fonctions, avec des exemples à insérer.</>,
        doIt: () => { const e = find(S().current, 'card', 'Soin en code'); if (e) { S().updateElementData(e.id, { mode: 'code', language: 'python', code: CODE_CARD }); select(e); } },
        done: (p) => /entitiesNear/.test(find(p, 'card', 'Soin en code')?.data.code || ''),
      },
      {
        title: 'Comprendre une erreur', visual: '🐞',
        body: <>Essayez : effacez une parenthèse fermante. Un <b>trait rouge</b> apparaît et le compteur passe à « ❌ 1 erreur ». Survolez le trait : l’explication est en français (« parenthèse non fermée », « vouliez-vous dire heal ? »…). Remettez la parenthèse : « ✔ aucun problème détecté ».</>,
      },
      {
        title: 'Utiliser la carte dans les blocs', visual: '🪄',
        body: <>Créez un objet <b>Baguette de soin</b>. Dans son onglet <b>Comportement</b>, glissez « 🪄 quand l’objet est utilisé », puis, depuis la catégorie <b>🃏 Mes cartes</b>, la carte <b>soin en code</b> avec <b>force = 6</b>.</>,
        doIt: () => {
          ensureProject();
          const card = find(S().current, 'card', 'Soin en code');
          let e = find(S().current, 'item', 'Baguette de soin');
          if (!e) e = S().addElement('item', preset('item', 'Gemme'), 'Baguette de soin');
          if (card) S().updateElement(e.id, { texture: generateTexture('solid', '#a5d6a7', 5), workspace: ws(hat('ev_item_use', {}, act('card_call_' + card.registryName, {}, { P_force: n(6) }))) });
          select(e);
        },
        done: (p) => !!find(p, 'item', 'Baguette de soin')?.workspace?.blocks?.blocks?.length,
      },
      testStep(<>Prenez la baguette (<code>/give @s</code> + Tab), faites un clic droit près d’un zombie : vous êtes soigné et il est repoussé. Si un problème arrive pendant la partie (ex. une cible absente), le jeu ne plante pas : un message « ⚠ Carte « soin en code », ligne N » explique quoi corriger.</>),
    ],
  },
];

/** Niveau d'un tutoriel : 🟢 débutant, 🟡 intermédiaire, 🔴 avancé (code) */
const tutoLevel = (t: Tutorial): DocLevel => (t.level === 'Débutant' ? 1 : t.level === 'Intermédiaire' ? 2 : 3);
const LEVEL_TITLES: Record<DocLevel, string> = { 1: 'Débutant — premiers pas', 2: 'Intermédiaire — combiner les éléments', 3: 'Avancé — mode DEVELOPER (code)' };

export default function TutorialsPage() {
  const { current } = useStore();
  // progression conservée dans l'état global : on peut aller voir l'éditeur et revenir
  const tutorial = useStore((st) => st.tutorial);
  const setTutorial = useStore((st) => st.setTutorial);
  const active = TUTORIALS.find((x) => x.id === tutorial?.id) || null;
  const step = Math.max(0, Math.min(tutorial?.step ?? 0, (active?.steps.length ?? 1) - 1));
  const setActive = (x: Tutorial | null) => setTutorial(x ? { id: x.id, step: 0 } : null);
  const setStep = (i: number) => active && setTutorial({ id: active.id, step: i });
  const [tab, setTab] = useState<'tutos' | 'docs'>('tutos');

  if (!active) return (
    <div className="page">
      <h1>Tutoriels</h1>
      <div className="tuto-tabs">
        <button className={`chip ${tab === 'tutos' ? 'active' : ''}`} onClick={() => setTab('tutos')}>🎓 Tutoriels pas à pas</button>
        <button className={`chip ${tab === 'docs' ? 'active' : ''}`} onClick={() => setTab('docs')}>💻 Documentation développeur (code)</button>
      </div>
      {tab === 'docs' ? <>
        <p className="muted">Tout pour écrire des cartes en <b>Python</b>, <b>JavaScript</b> ou <b>Java</b> : guide, syntaxe, toutes les fonctions avec exemples, débogage. Les sujets sont classés par catégorie et par difficulté ({([1, 2, 3] as DocLevel[]).map((l) => `${LEVELS[l].dot} ${LEVELS[l].label.toLowerCase()}`).join(', ')}).</p>
        <div className="docs-page"><DevDocs /></div>
      </> : <>
        <p className="muted">Des guides pas à pas, cliquables. Chaque étape peut être faite à la main… ou avec le bouton <b>« Faire pour moi »</b> pour voir le résultat. Commencez par les tutoriels 🟢 : les suivants réutilisent ce qu’ils apprennent.</p>
        {([1, 2, 3] as DocLevel[]).map((lvl) => {
          const list = TUTORIALS.filter((t) => tutoLevel(t) === lvl);
          if (!list.length) return null;
          return (
            <section key={lvl}>
              <div className="tuto-level-head"><h2>{LEVEL_TITLES[lvl]}</h2><LevelBadge level={lvl} /></div>
              <div className="tuto-grid">
                {list.map((t) => (
                  <button key={t.id} className="tuto-card" onClick={() => setActive(t)}>
                    <span className="tuto-emoji">{t.emoji}</span>
                    <strong>{t.title}</strong>
                    <span className="muted small">{t.intro}</span>
                    {TUTO_LEARN[t.id] && <span className="tuto-learn">🎯 Vous apprendrez : {TUTO_LEARN[t.id]}</span>}
                    <span className="tuto-meta">{LEVELS[lvl].dot} {t.level} · {t.duration} · {t.steps.length} étapes</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </>}
    </div>
  );

  const s = active.steps[step];
  const extra = extraFor(active.id, s.title);
  const doneCount = active.steps.filter((x) => x.done?.(current)).length;
  return (
    <div className="page tuto">
      <div className="row between">
        <Btn kind="ghost" icon={<ArrowLeft size={15} />} onClick={() => setActive(null)}>Tous les tutoriels</Btn>
        <span className="muted">{doneCount}/{active.steps.filter((x) => x.done).length} étapes validées</span>
      </div>
      <h1>{active.emoji} {active.title} <LevelBadge level={tutoLevel(active)} /></h1>
      <div className="tuto-layout">
        <ol className="tuto-steps">
          {active.steps.map((x, i) => (
            <li key={i} className={`${i === step ? 'active' : ''}`} onClick={() => setStep(i)}>
              {x.done?.(current) ? <CheckCircle2 size={18} className="ok" /> : <Circle size={18} />}
              <span>{x.title}</span>
            </li>
          ))}
        </ol>
        <div className="tuto-step">
          {extra?.pic ? <div className="tuto-pic">{extra.pic}</div> : <div className="tuto-visual">{s.visual}</div>}
          <h2>Étape {step + 1} — {s.title}</h2>
          <p className="tuto-body">{s.body}</p>
          {(extra?.tips?.length || extra?.warn?.length) ? (
            <div className="tuto-tips">
              {extra.tips?.map((t, i) => <div key={'t' + i} className="doc-note">💡 {t}</div>)}
              {extra.warn?.map((t, i) => <div key={'w' + i} className="doc-note warn">⚠ {t}</div>)}
            </div>
          ) : null}
          <div className="row gap-s">
            {s.doIt && <Btn kind="primary" icon={<Wand2 size={15} />} onClick={() => { s.doIt!(); }}>Faire pour moi</Btn>}
            {current && <Btn icon={<Play size={15} />} onClick={() => S().go('editor')}>Voir dans l’éditeur</Btn>}
          </div>
          <div className="row between tuto-nav">
            <Btn kind="ghost" disabled={step === 0} icon={<ArrowLeft size={15} />} onClick={() => setStep(step - 1)}>Précédent</Btn>
            {step < active.steps.length - 1
              ? <Btn kind="primary" onClick={() => setStep(step + 1)}>Suivant <ArrowRight size={15} /></Btn>
              : <Btn kind="success" onClick={() => setActive(null)}>Terminé 🎉</Btn>}
          </div>
        </div>
      </div>
    </div>
  );
}
