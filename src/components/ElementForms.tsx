import { Plus, Trash2 } from 'lucide-react';
import type { BiomeData, BlockData, EquipSlot, ItemData, MobCompanion, MobData, MobEquipment, ModProject, OreData } from '../types';
import { Btn, Card, Choice, ColorInput, Field, Grid, NumberInput, Select, Slider, TextInput, Toggle } from './ui';
import McPicker from './McPicker';

type Upd<T> = (patch: Partial<T>) => void;

// ---------------------------------------------------------------- Bloc
export function BlockForm({ d, u, project }: { d: BlockData; u: Upd<BlockData>; project: ModProject }) {
  return (
    <>
      <Card title="Matière & solidité">
        <Field label="Matière" help="Change le son, la couleur sur les cartes et l’aspect">
          <Choice value={d.material} onChange={(material) => u({ material, transparent: material === 'glass' ? true : d.transparent })} options={[
            { value: 'stone', label: 'Pierre', emoji: '🪨' }, { value: 'wood', label: 'Bois', emoji: '🪵' }, { value: 'metal', label: 'Métal', emoji: '⚙️' },
            { value: 'glass', label: 'Verre', emoji: '🔷' }, { value: 'dirt', label: 'Terre', emoji: '🟫' }, { value: 'wool', label: 'Laine', emoji: '🧶' }, { value: 'sand', label: 'Sable', emoji: '⏳' },
          ]} />
        </Field>
        <Grid>
          <Field label="Dureté" help="Temps pour casser (pierre = 1.5, obsidienne = 50)"><Slider value={d.hardness} min={0} max={50} step={0.1} onChange={(hardness) => u({ hardness })} /></Field>
          <Field label="Résistance aux explosions" help="Pierre = 6, obsidienne = 1200"><Slider value={d.resistance} min={0} max={1200} step={0.5} onChange={(resistance) => u({ resistance })} /></Field>
          <Field label="Lumière émise" help="0 = aucune, 15 = comme une torche/glowstone"><Slider value={d.lightLevel} min={0} max={15} onChange={(lightLevel) => u({ lightLevel })} format={(v) => (v ? `${v} 💡` : 'aucune')} /></Field>
          <Field label="Transparent (verre, feuilles…)"><Toggle value={d.transparent} onChange={(transparent) => u({ transparent })} /></Field>
        </Grid>
      </Card>
      <Card title="Outil & récolte">
        <Grid>
          <Field label="Outil adapté">
            <Choice value={d.tool} onChange={(tool) => u({ tool })} options={[
              { value: 'pickaxe', label: 'Pioche', emoji: '⛏️' }, { value: 'axe', label: 'Hache', emoji: '🪓' }, { value: 'shovel', label: 'Pelle', emoji: '🥄' }, { value: 'hoe', label: 'Houe', emoji: '🌾' }, { value: 'none', label: 'Aucun', emoji: '✋' },
            ]} />
          </Field>
          <Field label="Niveau d’outil minimum">
            <Choice value={d.toolTier} onChange={(toolTier) => u({ toolTier })} options={[
              { value: 'wood', label: 'Bois' }, { value: 'stone', label: 'Pierre' }, { value: 'iron', label: 'Fer' }, { value: 'diamond', label: 'Diamant' },
            ]} />
          </Field>
          <Field label="Nécessite le bon outil pour être récupéré"><Toggle value={d.requiresTool} onChange={(requiresTool) => u({ requiresTool })} /></Field>
        </Grid>
        <Field label="Ce que donne le bloc une fois cassé">
          <Choice value={d.drops} onChange={(drops) => u({ drops })} options={[
            { value: 'self', label: 'Lui-même', emoji: '🧱' }, { value: 'item', label: 'Un objet', emoji: '💎' }, { value: 'loot', label: 'Une table de butin', emoji: '🎁' }, { value: 'nothing', label: 'Rien', emoji: '∅' },
          ]} />
        </Field>
        {d.drops === 'loot' && (
          <Field label="Table de butin">
            <Select value={d.lootTable || ''} onChange={(lootTable) => u({ lootTable })} options={[{ value: '', label: '— choisir (créez-en une : + → 🎁 Table de butin)' }, ...project.elements.filter((e) => e.type === 'loot').map((e) => ({ value: e.registryName, label: '🎁 ' + e.name }))]} />
          </Field>
        )}
        {d.drops === 'item' && (
          <Grid cols={3}>
            <Field label="Objet"><McPicker kind="item" value={d.dropItem} onChange={(dropItem) => u({ dropItem })} project={project} /></Field>
            <Field label="Quantité min"><NumberInput value={d.dropMin} min={1} max={64} onChange={(dropMin) => u({ dropMin })} /></Field>
            <Field label="Quantité max"><NumberInput value={d.dropMax} min={1} max={64} onChange={(dropMax) => u({ dropMax })} /></Field>
          </Grid>
        )}
      </Card>
    </>
  );
}

export function BlockPhysics({ d, u }: { d: BlockData; u: Upd<BlockData> }) {
  return (
    <Card title="Physique du bloc">
      <div className="physics-presets">
        <span className="muted small">Raccourcis :</span>
        <Btn small onClick={() => u({ friction: 0.6, speedFactor: 1, jumpFactor: 1, bounce: 0, fallDamageMultiplier: 1, noCollision: false })}>Normal</Btn>
        <Btn small onClick={() => u({ friction: 0.98 })}>🧊 Glace</Btn>
        <Btn small onClick={() => u({ bounce: 0.9, fallDamageMultiplier: 0 })}>🟢 Slime</Btn>
        <Btn small onClick={() => u({ speedFactor: 0.4, jumpFactor: 0.5 })}>🍯 Miel</Btn>
        <Btn small onClick={() => u({ speedFactor: 1.6 })}>⚡ Accélérateur</Btn>
        <Btn small onClick={() => u({ fallDamageMultiplier: 0 })}>🪶 Amortisseur</Btn>
        <Btn small onClick={() => u({ noCollision: true })}>👻 Traversable</Btn>
      </div>
      <Grid>
        <Field label="Glissance" help="0.6 = normal, 0.98 = glace, 0.989 = glace bleue"><Slider value={d.friction} min={0.4} max={0.999} step={0.001} onChange={(friction) => u({ friction })} /></Field>
        <Field label="Vitesse de marche dessus" help="1 = normal, 0.4 = sable des âmes / miel"><Slider value={d.speedFactor} min={0.1} max={3} step={0.05} onChange={(speedFactor) => u({ speedFactor })} format={(v) => `×${v}`} /></Field>
        <Field label="Puissance de saut dessus" help="1 = normal, 0.5 = miel"><Slider value={d.jumpFactor} min={0.1} max={3} step={0.05} onChange={(jumpFactor) => u({ jumpFactor })} format={(v) => `×${v}`} /></Field>
        <Field label="Rebond" help="0 = aucun, 1 = rebondit à la même hauteur (slime ≈ 1)"><Slider value={d.bounce} min={0} max={1.2} step={0.05} onChange={(bounce) => u({ bounce })} format={(v) => (v ? `${Math.round(v * 100)} %` : 'aucun')} /></Field>
        <Field label="Dégâts de chute" help="1 = normaux, 0 = aucun (botte de foin = 0.2)"><Slider value={d.fallDamageMultiplier} min={0} max={3} step={0.05} onChange={(fallDamageMultiplier) => u({ fallDamageMultiplier })} format={(v) => `×${v}`} /></Field>
        <Field label="Traversable (sans collision)"><Toggle value={d.noCollision} onChange={(noCollision) => u({ noCollision })} /></Field>
        <Field label="Ticks aléatoires" help="Active l’événement « de temps en temps » (comme la pousse des plantes)"><Toggle value={d.randomTick} onChange={(randomTick) => u({ randomTick })} /></Field>
      </Grid>
    </Card>
  );
}

// ---------------------------------------------------------------- Minerai
export function OreForm({ d, u }: { d: OreData; u: Upd<OreData> }) {
  return (
    <Card title="Génération dans le monde">
      <Field label="Dimension">
        <Choice value={d.dimension} onChange={(dimension) => u({ dimension, deepslateVariant: dimension === 'overworld' ? d.deepslateVariant : false })} options={[
          { value: 'overworld', label: 'Overworld', emoji: '🌍' }, { value: 'nether', label: 'Nether', emoji: '🔥' }, { value: 'end', label: 'End', emoji: '🌌' },
        ]} />
      </Field>
      <Grid>
        <Field label="Taille d’un filon" help="Nombre max de blocs par filon (fer = 9, diamant = 4)"><Slider value={d.veinSize} min={1} max={32} onChange={(veinSize) => u({ veinSize })} /></Field>
        <Field label="Filons par chunk" help="Rareté : charbon = 20, diamant = 7"><Slider value={d.veinsPerChunk} min={1} max={50} onChange={(veinsPerChunk) => u({ veinsPerChunk })} /></Field>
        <Field label="Hauteur minimum (Y)"><Slider value={d.minY} min={-64} max={320} onChange={(minY) => u({ minY: Math.min(minY, d.maxY) })} /></Field>
        <Field label="Hauteur maximum (Y)"><Slider value={d.maxY} min={-64} max={320} onChange={(maxY) => u({ maxY: Math.max(maxY, d.minY) })} /></Field>
        {d.dimension === 'overworld' && <Field label="Variante deepslate (sous Y=0)"><Toggle value={d.deepslateVariant} onChange={(deepslateVariant) => u({ deepslateVariant })} /></Field>}
      </Grid>
      <div className="ore-depth">
        <div className="ore-depth-bar">
          <div className="ore-zone" style={{ bottom: `${((d.minY + 64) / 384) * 100}%`, height: `${((d.maxY - d.minY) / 384) * 100}%` }} />
          <span className="lvl" style={{ bottom: `${(64 / 384) * 100}%` }}>Y 0</span>
          <span className="lvl" style={{ bottom: `${(127 / 384) * 100}%` }}>mer</span>
        </div>
        <span className="muted small">Zone de génération entre Y {d.minY} et Y {d.maxY}</span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- Objet
export function ItemForm({ d, u }: { d: ItemData; u: Upd<ItemData> }) {
  return (
    <>
      <Card title="Type d’objet">
        <Choice value={d.kind} onChange={(kind) => u({ kind })} options={[
          { value: 'simple', label: 'Objet simple', emoji: '💎', desc: 'Matériau, gemme, outil magique…' },
          { value: 'food', label: 'Nourriture', emoji: '🍎' },
          { value: 'sword', label: 'Arme (épée)', emoji: '🗡️' },
        ]} />
        <Grid>
          {d.kind !== 'sword' && <Field label="Taille de pile max"><Slider value={d.maxStack} min={1} max={99} onChange={(maxStack) => u({ maxStack })} /></Field>}
          <Field label="Résiste au feu / à la lave" help="Comme la netherite"><Toggle value={d.fireResistant} onChange={(fireResistant) => u({ fireResistant })} /></Field>
          <Field label="Effet brillant (enchanté)"><Toggle value={d.glint} onChange={(glint) => u({ glint })} /></Field>
        </Grid>
      </Card>
      {d.kind === 'food' && (
        <Card title="Nourriture">
          <Grid>
            <Field label="Points de faim rendus" help="Pain = 5, steak = 8"><Slider value={d.nutrition} min={1} max={20} onChange={(nutrition) => u({ nutrition })} format={(v) => `${v} 🍗`} /></Field>
            <Field label="Saturation"><Slider value={d.saturation} min={0} max={2} step={0.05} onChange={(saturation) => u({ saturation })} /></Field>
            <Field label="Mangeable même rassasié"><Toggle value={d.alwaysEdible} onChange={(alwaysEdible) => u({ alwaysEdible })} /></Field>
          </Grid>
        </Card>
      )}
      {d.kind === 'sword' && (
        <Card title="Arme">
          <Field label="Matériau (durabilité et dégâts de base)">
            <Choice value={d.tier} onChange={(tier) => u({ tier })} options={[
              { value: 'wood', label: 'Bois' }, { value: 'stone', label: 'Pierre' }, { value: 'iron', label: 'Fer' }, { value: 'gold', label: 'Or' }, { value: 'diamond', label: 'Diamant' }, { value: 'netherite', label: 'Netherite' },
            ]} />
          </Field>
          <Grid>
            <Field label="Bonus de dégâts" help="S’ajoute aux dégâts du matériau (épée vanilla = 3)"><Slider value={d.attackDamage} min={0} max={30} onChange={(attackDamage) => u({ attackDamage })} /></Field>
            <Field label="Vitesse d’attaque" help="-2.4 = épée, -3 = hache (plus bas = plus lent)"><Slider value={d.attackSpeed} min={-3.9} max={0} step={0.1} onChange={(attackSpeed) => u({ attackSpeed })} /></Field>
          </Grid>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Créature
export function MobForm({ d, u, project }: { d: MobData & { scale?: number }; u: Upd<MobData & { scale?: number }>; project: ModProject }) {
  const g = d.goals;
  const goal = (k: keyof MobData['goals'], label: string, emoji: string) => (
    <button type="button" className={`goal ${g[k] ? 'on' : ''}`} onClick={() => u({ goals: { ...g, [k]: !g[k] } })}>
      <span>{emoji}</span>{label}
    </button>
  );
  return (
    <>
      <Card title="Identité">
        <Field label="Type de créature">
          <Choice value={d.category} onChange={(category) => u({ category })} options={[
            { value: 'creature', label: 'Animal / passif', emoji: '🐑' }, { value: 'monster', label: 'Monstre', emoji: '🧟' },
            { value: 'ambient', label: 'Ambiance', emoji: '🦇' }, { value: 'water_creature', label: 'Aquatique', emoji: '🐟' },
          ]} />
        </Field>
        <Field label="Forme du corps (modèle 3D)" help="La texture se peint sur ce modèle (onglet Apparence)">
          <Choice value={d.baseModel} onChange={(baseModel) => u({ baseModel })} options={[
            { value: 'pig', label: 'Quadrupède (cochon)', emoji: '🐷' }, { value: 'cow', label: 'Grand quadrupède (vache)', emoji: '🐄' }, { value: 'humanoid', label: 'Humanoïde', emoji: '🧍' },
          ]} />
        </Field>
        <Grid cols={3}>
          <Field label="Vie (points)" help="1 cœur = 2 points. Zombie = 20"><Slider value={d.health} min={1} max={300} onChange={(health) => u({ health })} format={(v) => `${v} (${v / 2} ❤)`} /></Field>
          <Field label="Vitesse" help="Cochon = 0.25, zombie = 0.23, cheval ≈ 0.3"><Slider value={d.speed} min={0.05} max={0.6} step={0.01} onChange={(speed) => u({ speed })} /></Field>
          <Field label="Dégâts d’attaque"><Slider value={d.attackDamage} min={0} max={40} step={0.5} onChange={(attackDamage) => u({ attackDamage })} /></Field>
          <Field label="Taille (échelle visuelle)"><Slider value={d.scale ?? 1} min={0.3} max={4} step={0.1} onChange={(scale) => u({ scale })} format={(v) => `×${v}`} /></Field>
          <Field label="Largeur de collision"><Slider value={d.width} min={0.2} max={5} step={0.05} onChange={(width) => u({ width })} /></Field>
          <Field label="Hauteur de collision"><Slider value={d.height} min={0.2} max={6} step={0.05} onChange={(height) => u({ height })} /></Field>
        </Grid>
      </Card>
      <Card title="Intelligence (IA) — cliquez pour activer">
        <div className="goals">
          {goal('float', 'Nage', '🏊')}
          {goal('wander', 'Se promène', '🚶')}
          {goal('lookAtPlayer', 'Regarde les joueurs', '👀')}
          {goal('randomLook', 'Regarde autour', '🔄')}
          {goal('panic', 'Fuit quand blessé', '😱')}
          {goal('avoidPlayers', 'Évite les joueurs', '🙈')}
          {goal('tempt', 'Suit un objet', '🥕')}
          {goal('meleeAttack', 'Attaque au corps à corps', '👊')}
          {goal('targetPlayers', 'Chasse les joueurs', '🎯')}
        </div>
        {g.tempt && <Field label="Objet qui l’attire"><McPicker kind="item" allowTags value={d.temptItem} onChange={(temptItem) => u({ temptItem })} project={project} /></Field>}
      </Card>
      <Card title="Apparition naturelle">
        <Grid>
          <Field label="Apparaît naturellement"><Toggle value={d.spawnNaturally} onChange={(spawnNaturally) => u({ spawnNaturally })} /></Field>
          <Field label="Biomes" help="Un tag (#minecraft:is_overworld, #minecraft:is_forest…) ou une liste d’ids séparés par des virgules">
            <Select value={d.spawnBiomes} onChange={(spawnBiomes) => u({ spawnBiomes })} options={[
              { value: '#minecraft:is_overworld', label: 'Tout l’Overworld' }, { value: '#minecraft:is_forest', label: 'Forêts' }, { value: '#minecraft:is_jungle', label: 'Jungles' },
              { value: '#minecraft:is_mountain', label: 'Montagnes' }, { value: '#minecraft:is_ocean', label: 'Océans' }, { value: '#minecraft:is_nether', label: 'Nether' },
              { value: 'minecraft:plains', label: 'Plaines' }, { value: 'minecraft:desert', label: 'Désert' },
              ...project.elements.filter((e) => e.type === 'biome').map((e) => ({ value: `${project.modId}:${e.registryName}`, label: `★ ${e.name}` })),
            ]} />
          </Field>
          {d.spawnNaturally && (
            <>
              <Field label="Fréquence (poids)" help="Cochon = 10, zombie = 100"><Slider value={d.spawnWeight} min={1} max={150} onChange={(spawnWeight) => u({ spawnWeight })} /></Field>
              <Field label="Taille de groupe"><div className="row gap-s"><NumberInput value={d.spawnMin} min={1} max={16} onChange={(spawnMin) => u({ spawnMin })} /> à <NumberInput value={d.spawnMax} min={1} max={16} onChange={(spawnMax) => u({ spawnMax })} /></div></Field>
            </>
          )}
          <Field label="Butin à la mort" help="Ce que la créature laisse tomber en mourant">
            <Select value={d.lootTable || ''} onChange={(lootTable) => u({ lootTable })} options={[{ value: '', label: 'Rien' }, ...project.elements.filter((e) => e.type === 'loot').map((e) => ({ value: e.registryName, label: '🎁 ' + e.name }))]} />
          </Field>
          <Field label="Couleurs de l’œuf d’apparition"><div className="row gap-s"><ColorInput value={d.eggColor1} onChange={(eggColor1) => u({ eggColor1 })} /><ColorInput value={d.eggColor2} onChange={(eggColor2) => u({ eggColor2 })} /></div></Field>
        </Grid>
      </Card>
      <MobSpawnExtras d={d} u={u} project={project} />
    </>
  );
}

const SLOTS: { value: EquipSlot; label: string; emoji: string }[] = [
  { value: 'mainhand', label: 'Main droite', emoji: '🗡️' }, { value: 'offhand', label: 'Main gauche', emoji: '🛡️' },
  { value: 'head', label: 'Tête', emoji: '⛑️' }, { value: 'chest', label: 'Torse', emoji: '👕' }, { value: 'legs', label: 'Jambes', emoji: '👖' }, { value: 'feet', label: 'Pieds', emoji: '🥾' },
];
const rid = () => Math.random().toString(36).slice(2, 9);

/** Équipement et compagnons donnés à la créature quand elle apparaît */
function MobSpawnExtras({ d, u, project }: { d: MobData; u: Upd<MobData>; project: ModProject }) {
  const eq = d.equipment || [];
  const co = d.companions || [];
  const setEq = (id: string, patch: Partial<MobEquipment>) => u({ equipment: eq.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const setCo = (id: string, patch: Partial<MobCompanion>) => u({ companions: co.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  return (
    <>
      <Card title="🎒 Équipement à l’apparition" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ equipment: [...eq, { id: rid(), slot: 'mainhand', item: 'minecraft:iron_sword', chance: 100, dropChance: 8.5 }] })}>Ajouter</Btn>}>
        <p className="muted small">Arme, outil, armure ou n’importe quel objet / bloc, avec une chance en %. Si plusieurs objets visent la même place, le premier qui « gagne » son tirage est choisi (ex : épée 20 %, sinon hache 50 %).{d.baseModel !== 'humanoid' ? ' Seul le modèle humanoïde affiche les objets portés (ils restent actifs : dégâts, butin).' : ''}</p>
        {eq.map((x) => (
          <div className="spawn-extra" key={x.id}>
            <McPicker kind="item" value={x.item} onChange={(item) => setEq(x.id, { item })} project={project} />
            <Select value={x.slot} onChange={(slot) => setEq(x.id, { slot })} options={SLOTS.map((sl) => ({ value: sl.value, label: `${sl.emoji} ${sl.label}` }))} />
            <Field label="Chance" inline><Slider value={x.chance} min={1} max={100} onChange={(chance) => setEq(x.id, { chance })} format={(v) => `${v} %`} /></Field>
            <Field label="Lâché à la mort" inline help="Chance que la créature laisse tomber l’objet en mourant (zombie : 8,5 %)"><Slider value={x.dropChance} min={0} max={100} step={0.5} onChange={(dropChance) => setEq(x.id, { dropChance })} format={(v) => `${v} %`} /></Field>
            <button className="icon-btn" onClick={() => u({ equipment: eq.filter((y) => y.id !== x.id) })}><Trash2 size={15} /></button>
          </div>
        ))}
        {!eq.length && <p className="muted small">Aucun équipement.</p>}
      </Card>
      <Card title="👥 Compagnons à l’apparition" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ companions: [...co, { id: rid(), entity: 'minecraft:wolf', min: 1, max: 2, chance: 50, mode: 'near' }] })}>Ajouter</Btn>}>
        <p className="muted small">D’autres créatures (de Minecraft ou de votre mod) apparaissent avec celle-ci. Elles n’amènent pas leurs propres compagnons (pas de boucle infinie).</p>
        {co.map((x) => (
          <div className="spawn-extra" key={x.id}>
            <McPicker kind="mob" value={x.entity} onChange={(entity) => setCo(x.id, { entity })} project={project} />
            <Select value={x.mode} onChange={(mode) => setCo(x.id, { mode })} options={[{ value: 'near', label: '📍 à côté' }, { value: 'rider', label: '🏇 monte sur la créature' }, { value: 'mount', label: '🐴 sert de monture' }]} />
            <Field label="Nombre" inline><div className="row gap-xs"><NumberInput value={x.min} min={1} max={16} onChange={(min) => setCo(x.id, { min })} /> à <NumberInput value={x.max} min={1} max={16} onChange={(max) => setCo(x.id, { max })} /></div></Field>
            <Field label="Chance" inline><Slider value={x.chance} min={1} max={100} onChange={(chance) => setCo(x.id, { chance })} format={(v) => `${v} %`} /></Field>
            <button className="icon-btn" onClick={() => u({ companions: co.filter((y) => y.id !== x.id) })}><Trash2 size={15} /></button>
          </div>
        ))}
        {!co.length && <p className="muted small">Aucun compagnon.</p>}
        <p className="muted small">Astuce : pour équiper ou accompagner des créatures <b>de Minecraft</b> (zombies, squelettes…), utilisez une Fonctionnalité avec l’événement « ✨ quand … apparaît dans le monde ».</p>
      </Card>
    </>
  );
}

export function MobPhysics({ d, u }: { d: MobData; u: Upd<MobData> }) {
  return (
    <Card title="Physique de la créature">
      <Grid>
        <Field label="Sans gravité (flotte / vole)"><Toggle value={d.noGravity} onChange={(noGravity) => u({ noGravity })} /></Field>
        <Field label="Immunisé au feu et à la lave"><Toggle value={d.fireImmune} onChange={(fireImmune) => u({ fireImmune })} /></Field>
        <Field label="Résistance au recul" help="0 = normal, 1 = ne recule jamais (golem de fer)"><Slider value={d.knockbackResistance} min={0} max={1} step={0.05} onChange={(knockbackResistance) => u({ knockbackResistance })} /></Field>
        <Field label="Hauteur de marche" help="0.6 = demi-bloc, 1.0 = monte un bloc sans sauter (cheval)"><Slider value={d.stepHeight} min={0} max={3} step={0.1} onChange={(stepHeight) => u({ stepHeight })} /></Field>
        <Field label="Portée de détection (blocs)"><Slider value={d.followRange} min={4} max={64} onChange={(followRange) => u({ followRange })} /></Field>
      </Grid>
      <p className="muted small">Pour des effets physiques dynamiques (propulsion, lévitation, gravité qui change…), utilisez l’onglet « Comportement » → catégorie 🚀 Physique.</p>
    </Card>
  );
}

// ---------------------------------------------------------------- Biome
export function BiomeForm({ d, u, project }: { d: BiomeData; u: Upd<BiomeData>; project: ModProject }) {
  return (
    <>
      <Card title="Ambiance">
        <div className="biome-preview" style={{ background: `linear-gradient(${d.skyColor}, ${d.fogColor} 70%)` }}>
          <div className="biome-ground" style={{ background: d.useCustomGrass ? d.grassColor : '#79c05a' }} />
          <div className="biome-water" style={{ background: d.waterColor }} />
          {d.vegetation !== 'none' && d.vegetation !== 'desert' && <div className="biome-tree" style={{ color: d.useCustomGrass ? d.foliageColor : '#59ae30' }}>🌳🌲🌳</div>}
          {d.vegetation === 'desert' && <div className="biome-tree">🌵</div>}
          {d.ambientParticle && <div className="biome-particles">· ˙ · ˙ ·</div>}
        </div>
        <Grid cols={3}>
          <Field label="Ciel"><ColorInput value={d.skyColor} onChange={(skyColor) => u({ skyColor })} /></Field>
          <Field label="Brouillard"><ColorInput value={d.fogColor} onChange={(fogColor) => u({ fogColor })} /></Field>
          <Field label="Eau"><ColorInput value={d.waterColor} onChange={(waterColor) => u({ waterColor })} /></Field>
          <Field label="Brouillard sous l’eau"><ColorInput value={d.waterFogColor} onChange={(waterFogColor) => u({ waterFogColor })} /></Field>
          <Field label="Herbe & feuillage personnalisés"><Toggle value={d.useCustomGrass} onChange={(useCustomGrass) => u({ useCustomGrass })} /></Field>
          {d.useCustomGrass && <Field label="Herbe"><ColorInput value={d.grassColor} onChange={(grassColor) => u({ grassColor })} /></Field>}
          {d.useCustomGrass && <Field label="Feuillage"><ColorInput value={d.foliageColor} onChange={(foliageColor) => u({ foliageColor })} /></Field>}
        </Grid>
        <Field label="Particules dans l’air">
          <Choice value={d.ambientParticle} onChange={(ambientParticle) => u({ ambientParticle })} options={[
            { value: '', label: 'Aucune' }, { value: 'minecraft:spore_blossom_air', label: 'Pollen', emoji: '🌸' }, { value: 'minecraft:white_ash', label: 'Cendre blanche', emoji: '🤍' },
            { value: 'minecraft:ash', label: 'Cendre', emoji: '🌫️' }, { value: 'minecraft:crimson_spore', label: 'Spores rouges', emoji: '🔴' }, { value: 'minecraft:warped_spore', label: 'Spores bleues', emoji: '🔵' },
          ]} />
        </Field>
      </Card>
      <Card title="Climat & végétation">
        <Grid cols={3}>
          <Field label="Température" help="< 0.15 : neige ; 2 : désert"><Slider value={d.temperature} min={-1} max={2} step={0.05} onChange={(temperature) => u({ temperature })} format={(v) => `${v} ${v < 0.15 ? '❄️' : v > 1.5 ? '🔥' : '🌤️'}`} /></Field>
          <Field label="Humidité"><Slider value={d.downfall} min={0} max={1} step={0.05} onChange={(downfall) => u({ downfall })} /></Field>
          <Field label="Précipitations"><Toggle value={d.precipitation} onChange={(precipitation) => u({ precipitation })} /></Field>
        </Grid>
        <Field label="Végétation">
          <Choice value={d.vegetation} onChange={(vegetation) => u({ vegetation })} options={[
            { value: 'plains', label: 'Plaines', emoji: '🌼' }, { value: 'forest', label: 'Forêt', emoji: '🌳' }, { value: 'desert', label: 'Désert', emoji: '🌵' }, { value: 'none', label: 'Aucune', emoji: '⬜' },
          ]} />
        </Field>
      </Card>
      <Card title="Créatures qui y vivent" actions={<Btn small icon={<Plus size={14} />} onClick={() => u({ spawns: [...d.spawns, { entity: 'minecraft:pig', weight: 10, min: 1, max: 3 }] })}>Ajouter</Btn>}>
        {d.spawns.map((s, i) => (
          <div className="row gap-s spawn-row" key={i}>
            <McPicker kind="mob" value={s.entity} onChange={(entity) => u({ spawns: d.spawns.map((x, j) => (j === i ? { ...x, entity } : x)) })} project={project} />
            <span className="muted small">poids</span><NumberInput value={s.weight} min={1} onChange={(weight) => u({ spawns: d.spawns.map((x, j) => (j === i ? { ...x, weight } : x)) })} />
            <span className="muted small">groupe</span><NumberInput value={s.min} min={1} onChange={(min) => u({ spawns: d.spawns.map((x, j) => (j === i ? { ...x, min } : x)) })} />
            <NumberInput value={s.max} min={1} onChange={(max) => u({ spawns: d.spawns.map((x, j) => (j === i ? { ...x, max } : x)) })} />
            <button className="icon-btn" onClick={() => u({ spawns: d.spawns.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
          </div>
        ))}
      </Card>
      <Card title="Accès au biome">
        <Field label="Créer une dimension entièrement composée de ce biome" help="Permet de visiter le biome sans mod de génération supplémentaire : /execute in <mod>:<biome> run tp @s ~ 120 ~, ou le bloc « envoyer dans la dimension ».">
          <Toggle value={d.createDimension} onChange={(createDimension) => u({ createDimension })} />
        </Field>
        <p className="muted small">
          Ajouter un nouveau biome à la génération naturelle de l’Overworld demande un mod tiers (TerraBlender). Ici, le biome est utilisable via sa dimension dédiée,
          via <code>/fillbiome</code>, et comme biome d’apparition pour vos créatures et structures.
        </p>
      </Card>
    </>
  );
}

