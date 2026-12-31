# ⛏️ MC Mod Creator

Application de bureau pour **créer des mods Minecraft sans écrire de code** : tout est visuel, cliquable et en français.
Elle génère un vrai projet **Forge / NeoForge / Fabric** (Java + ressources), le compile, le lance dans un Minecraft de test, l’envoie sur GitHub et le publie dans un store communautaire (Supabase).

## Fonctionnalités

| Domaine | Ce que vous pouvez faire |
|---|---|
| 🧱 **Blocs** | matière, dureté, lumière, outil, ce qu’il donne, transparence |
| 🏭 **Machines** | blocs fonctionnels avec inventaire : **transformation** (four, broyeur, fusion : 1 ou 2 entrées, carburant optionnel, recettes) ou **rangement** (coffre de 1 à 6 rangées) ; **interface personnalisable** (emplacements déplaçables, image de fond importée / générée / dessinée, textes, décor) ; 6 faces texturables ; comparateur ; entonnoirs |
| 📜 **Recettes** | établi avec forme (grille 3×3 cliquable) ou sans forme, four, haut fourneau, fumoir, feu de camp, tailleur de pierre ; ingrédients par objet ou par **#tag** |
| 🎁 **Butin** | tables de butin (poids, quantités, nom spécial, enchantement aléatoire, tags) pour les coffres et tonneaux de structures, le butin des créatures et des blocs, et les blocs de programmation |
| 🏷️ **Tags** | rangez vos éléments dans des tags (c:gems, minecraft:logs, vos propres groupes…) et utilisez les tags de Minecraft ou d’autres mods dans les recettes, butins et conditions |
| 💎 **Minerais** | génération dans le monde (Overworld / Nether / End), taille et fréquence des filons, hauteurs, variante deepslate |
| 🗡️ **Objets** | objets simples, nourriture (faim, saturation), épées (matériau, dégâts, vitesse), effet enchanté |
| 🐷 **Créatures** | modèle (quadrupède, vache, humanoïde), texture peinte sur le patron UV, vie / vitesse / dégâts, IA à cocher (promenade, fuite, attaque, suivre un objet…), apparition naturelle, œuf d’apparition, **équipement à l’apparition** (arme, armure, objet ou bloc, chance en % et chance de le lâcher), **compagnons** (créatures vanilla ou du mod : à côté, chevauchant ou servant de monture, avec nombre et chance) |
| 🌲 **Biomes / environnements** | couleurs du ciel, de l’eau, de l’herbe, particules, climat, végétation, créatures, dimension visitable + règles d’environnement en blocs |
| 🏠 **Structures** | éditeur voxel couche par couche avec aperçu 3D, apparition dans le monde (biomes, rareté, adaptation au terrain) |
| 🖼️ **Menus** | designer glisser-déposer (boutons, textes), ouverture par une touche ou depuis un bloc / objet |
| ⚙️ **Fonctionnalités** | règles globales : arrivée d’un joueur, chaque tick, bloc cassé, mort d’une entité… |
| 🚀 **Physique** | glissance, rebond, vitesse, saut, dégâts de chute, traversable (blocs) ; gravité, recul, hauteur de marche (créatures) ; propulsion, lancer, gravité dynamique (blocs de programmation) |
| 🧩 **Low-code** | programmation par blocs façon Scratch (Blockly) : ~45 événements (bloc tapé / chute / projectile / redstone, objet tenu / fabriqué / utilisé sur un bloc, créature qui apparaît / attaque, joueur qui rejoint / réapparaît / change de dimension / saute / mange, chat, **commandes personnalisées** `/nom <nombre>`, entité blessée / tuée / qui apparaît…), ~60 actions (équiper, enchanter, nommer, monter, attributs, remplir une zone, foudre, règles du jeu…), « l’autre entité » (cible / attaquant), **annuler l’événement**, variables, boucles « pour chaque joueur / entité proche », « tant que », « arrêter ici » ; le Java généré s’affiche en direct |
| 📚 **Catalogue Minecraft complet** | tous les objets (1 334), blocs (1 061), entités, effets, particules, sons, biomes et enchantements de Minecraft, **avec leurs noms français**, filtrés selon la version (1.20.1 / 1.21.1), dans des sélecteurs avec recherche (formulaires et blocs de programmation) |
| ✨ **Effets visuels** | textures animées image par image (pulsation, défilement, scintillement, arc-en-ciel, flamme), auras de particules (anneau, spirale, orbite, colonne…) autour des blocs, machines, créatures et objets en main, contour lumineux, effets déclenchés en blocs |
| 🃏 **Cartes personnalisées** | créez vos propres blocs de programmation : conditions, actions ou valeurs, avec paramètres, réutilisables partout (catégorie « ⭐ Mes cartes ») |
| 🧠 **Mémoire** | compteurs et temps de recharge par entité (sauvegardés) ou par monde |
| 🎨 **Textures** | éditeur pixel-art (crayon, gomme, pot de peinture, pipette, symétrie, annuler), génération procédurale, import / export PNG, aperçu 3D |
| 🧰 **Préréglages** | +30 préréglages intégrés ; enregistrez les vôtres ; partagez-les à la communauté |
| 🔁 **Versions** | **NeoForge 1.21.1, Forge 1.21.1, Forge 1.20.1, Fabric 1.21.1** (compatible Quilt) ; versions de loader lues en direct ; changement de loader / version en un clic ; numéros de version et changelog |
| 🎮 **Jouer** | installe Forge / NeoForge / Fabric dans le vrai Minecraft (installation automatique ou installeur officiel), compile le mod et le copie dans `.minecraft/mods` (avec Fabric API pour Fabric) |
| ▶️ **Test** | « Tester » génère le mod et lance `gradlew runClient` (Java 17/21 téléchargé automatiquement si absent) ; « Compiler .jar » produit le mod installable |
| 🐙 **GitHub** | `git push` vers un dépôt public ou privé (GitHub CLI ou token) |
| 📚 **Bibliothèque & Store** | vos créations, celles des autres, publication / mise à jour / téléchargement, historique des versions, .jar hébergés |
| 🎓 **Tutoriels** | bloc, minerai, créature, structure, biome, machine, effets visuels, carte personnalisée — pas à pas, avec « Faire pour moi », validation automatique et reprise depuis l’éditeur |

## Démarrage

Prérequis : **Node.js 20+** et **git**. Java est installé automatiquement au premier test si nécessaire.

```bash
npm install
npm run dev        # mode développement (Vite + Electron)
npm run build      # vérification TypeScript + build de l’interface
npm start          # lance l’app sur le build
npm run dist       # crée l’installeur Windows (electron-builder)
```

Les mods générés sont écrits dans `Documents/MCModCreator/<modid>/` (modifiable dans les Paramètres ; le dossier est créé automatiquement au démarrage s’il n’existe pas).
Chaque dossier est un projet Gradle standard, ouvrable dans IntelliJ IDEA.

> Premier test : Gradle télécharge Minecraft et le loader (plusieurs centaines de Mo, 5 à 10 minutes). Les lancements suivants sont rapides.
> Dans le monde de test, activez les **commandes** pour profiter des menus et de `/locate`.

## Store et bibliothèque communautaire (Supabase)

1. Créez un projet gratuit sur [supabase.com](https://supabase.com).
2. **SQL Editor** → exécutez [`supabase/schema.sql`](supabase/schema.sql) (tables `mods`, `mod_versions`, `presets`, sécurité RLS, bucket `mod-files` pour les .jar).
3. **Project Settings → API** → copiez l’URL et la clé *anon public* dans **Paramètres** de l’app.
4. Créez un compte depuis l’onglet **Store**. Seul votre pseudo est affiché publiquement.

Sans Supabase, l’app fonctionne entièrement en local ; seuls le store et les créations des autres sont désactivés.

## GitHub

Le bouton **GitHub** utilise la [GitHub CLI](https://cli.github.com) si elle est connectée (`gh auth login`), sinon un token renseigné dans les Paramètres.
Le dépôt contient le projet Gradle complet et `mcmodcreator/project.json`, qui permet de réimporter le projet dans l’app.

## Architecture

```
electron/
  main.cjs        processus principal : fichiers, MDK, Gradle, Java, Git, dialogues
  preload.cjs     pont sécurisé (contextIsolation) vers l’interface
  nbt.cjs         écriture des structures .nbt (gzip)
src/
  generator/      ★ génération du mod
    index.ts        projet → fichiers (Java, modèles, textures, loot tables, worldgen, langues…)
    family.ts       différences d’API entre Forge / NeoForge / Fabric et les versions de Minecraft
    script.ts       blocs Blockly (JSON) → Java
    globalEvents.ts événements globaux (table Forge / NeoForge / Fabric)
  blockly/        définition des blocs, boîte à outils, menus déroulants dynamiques
  components/     éditeurs : pixel-art, structures, menus, formulaires, Blockly
  pages/          Accueil, Éditeur, Bibliothèque, Store, Tutoriels, Paramètres
  lib/            versions, préréglages, textures procédurales, Supabase, catalogue Minecraft (mcdata.json)
supabase/schema.sql
scripts/          tests de génération et de compilation de bout en bout
```

**Comment un mod est produit.** Le projet est un JSON. Le générateur le transforme en fichiers. Le processus principal télécharge le **MDK officiel** de la version choisie (NeoForge : `NeoForgeMDKs/MDK-<mc>-ModDevGradle`, Forge : `forge-<version>-mdk.zip`, Fabric : `FabricMC/fabric-example-mod` branche `<mc>`, noms officiels Mojang ; Gradle est lancé avec Java 25 pour Fabric Loom), le met en cache, y dépose les fichiers générés et met à jour `gradle.properties`. Quand vous changez de version, les fichiers de build sont remplacés automatiquement ; vos mondes de test et votre historique git sont conservés.

### Ajouter une version de Minecraft

1. Ajoutez une entrée dans `FAMILIES` (`src/lib/versions.ts`).
2. Adaptez les différences d’API dans `src/generator/family.ts` (et, si besoin, `src/generator/index.ts`).
3. Validez avec le test de bout en bout :

```bash
npx tsx scripts/gen-test.ts neoforge 1.21.1 21.1.268 <dossier>
node scripts/export-test.cjs <dossier>/files.json <dossier>/ws build
```

Le mod de test contient **tous les préréglages** (blocs, minerais, objets, créatures, biomes, structures, menus, fonctionnalités), **tous les événements et blocs de programmation**, l’équipement et les compagnons de créatures, et doit compiler sans erreur sur les quatre cibles (`neoforge 1.21.1`, `forge 1.21.1`, `forge 1.20.1`, `fabric 1.21.1`).

## Limites connues

- L’ajout d’un biome à la génération **naturelle** de l’Overworld nécessite TerraBlender ; ici, chaque biome peut avoir sa propre dimension visitable.
- Les créatures réutilisent les modèles 3D vanilla (quadrupède, vache, humanoïde). Les modèles Blockbench personnalisés ne sont pas encore pris en charge. Seul le modèle humanoïde affiche l’équipement porté ; un arc en main ne fait pas tirer la créature.
- Fabric : 5 événements globaux n’ont pas d’équivalent dans Fabric API (bloc posé, manger, fabriquer, gagner un niveau, sauter) ; ils sont masqués dans la boîte à outils et signalés à la génération.
- Les boutons de menu exécutent des commandes côté joueur : elles nécessitent les droits de commande.
- Minecraft 1.21.2+ et 26.x (nouveaux systèmes de rendu et de composants) ne sont pas encore générés ; ils apparaissent dans la liste comme non supportés.
