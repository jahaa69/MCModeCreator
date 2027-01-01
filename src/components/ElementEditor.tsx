import { lazy, Suspense, useMemo, useState } from 'react';
import { Copy, Save, Trash2, Palette, Settings2, Atom, Puzzle, Code2, Hammer, LayoutTemplate, Sparkles } from 'lucide-react';
import { useStore } from '../store';
import type { ModElement, ModProject, OreData, StructureData, MenuData, MachineData, TextureAnimation } from '../types';
import { ELEMENT_INFO, SCRIPT_CONTEXT } from '../lib/defaults';
import { Btn, Card, Choice, Field, Grid, Modal, Select, Slider, Tabs, TextArea, TextInput } from './ui';
import { BiomeForm, BlockForm, BlockPhysics, ItemForm, MobForm, MobPhysics, OreForm } from './ElementForms';
import PixelEditor from './PixelEditor';
import StructureEditor from './StructureEditor';
import MenuDesigner from './MenuDesigner';
import AnimatedTexture from './AnimatedTexture';
import EffectsEditor from './EffectsEditor';
import MachineForm from './MachineForm';
import CardForm from './CardForm';
import { BlocksCodePanel, CodeCardView } from './CardCodeBridge';
import { blocksToCode, cardBodyOf, localNames } from '../lib/codeblocks/convert';
import { cardKindInfo } from '../lib/cards';
// Monaco est lourd : chargé seulement quand on ouvre une carte en mode code
const CodeEditor = lazy(() => import('./CodeEditor'));
// Blockly (~1 Mo) n'est chargé qu'à l'ouverture d'un onglet de blocs : démarrage plus rapide
const BlocklyEditor = lazy(() => import('./BlocklyEditor'));
import { LootForm, RecipeForm, TagsEditor } from './RecipeLootForms';
import { generateProject, pascal, toRegistryName } from '../generator';
import { MOB_UV } from '../lib/textures';

type Tab = 'machine' | 'props' | 'look' | 'effects' | 'physics' | 'behavior' | 'build' | 'design' | 'code';

export default function ElementEditor({ el, project }: { el: ModElement; project: ModProject }) {
  const { updateElement, updateElementData, removeElement, duplicateElement, saveAsPreset, toast } = useStore();
  const t = el.type;
  const tabs: { id: Tab; label: string; icon: JSX.Element; hidden?: boolean }[] = [
    { id: 'build', label: 'Construction', icon: <Hammer size={15} />, hidden: t !== 'structure' },
    { id: 'design', label: 'Designer', icon: <LayoutTemplate size={15} />, hidden: t !== 'menu' },
    { id: 'machine', label: 'Recettes & interface', icon: <Hammer size={15} />, hidden: t !== 'machine' },
    { id: 'props', label: t === 'biome' ? 'Environnement' : t === 'card' ? 'Ma carte' : t === 'machine' ? 'Bloc & tags' : t === 'recipe' ? 'Recette' : t === 'loot' ? 'Contenu' : 'Propriétés', icon: <Settings2 size={15} />, hidden: t === 'menu' || t === 'script' },
    { id: 'look', label: 'Apparence', icon: <Palette size={15} />, hidden: !['block', 'ore', 'machine', 'item', 'mob'].includes(t) },
    { id: 'effects', label: 'Effets visuels', icon: <Sparkles size={15} />, hidden: !['block', 'ore', 'machine', 'item', 'mob'].includes(t) },
    { id: 'physics', label: 'Physique', icon: <Atom size={15} />, hidden: !['block', 'ore', 'machine', 'mob'].includes(t) },
    { id: 'behavior', label: t === 'biome' ? 'Règles (blocs)' : t === 'card' ? (el.data.mode === 'code' ? (el.data.language === 'javascript' ? 'Code (JavaScript)' : el.data.language === 'python' ? 'Code (Python)' : 'Code (Java)') : 'Contenu (blocs)') : 'Comportement (blocs)', icon: <Puzzle size={15} />, hidden: !SCRIPT_CONTEXT[t] },
    { id: 'code', label: 'Code généré', icon: <Code2 size={15} /> },
  ];
  const first = tabs.find((x) => !x.hidden)!.id;
  const [tab, setTab] = useState<Tab>(t === 'script' ? 'behavior' : first);
  const [presetModal, setPresetModal] = useState(false);
  const [presetName, setPresetName] = useState(el.name);
  const [presetDesc, setPresetDesc] = useState('');
  const [codePreview, setCodePreview] = useState('');
  const info = ELEMENT_INFO[t];
  const u = (patch: Record<string, any>) => updateElementData(el.id, patch);
  const effectiveTab = tabs.find((x) => x.id === tab && !x.hidden) ? tab : first;
  const setTex = (slot: string, isData: boolean) => (strip: string, anim?: TextureAnimation) => {
    const nextAnim = { ...(el.anim || {}) };
    if (anim) nextAnim[slot] = anim; else delete nextAnim[slot];
    if (isData) updateElement(el.id, { data: { ...el.data, [slot]: strip }, anim: nextAnim });
    else updateElement(el.id, { texture: strip, anim: nextAnim });
  };

  return (
    <div className="element-editor">
      <header className="ee-head">
        <div className="ee-icon" style={{ background: info.color + '33', borderColor: info.color }}>
          {el.texture ? <img src={el.texture} className="pixelated" alt="" /> : <span>{info.emoji}</span>}
        </div>
        <div className="ee-names">
          <input className="ee-name" value={el.name} onChange={(e) => updateElement(el.id, { name: e.target.value })} />
          <div className="ee-reg">
            <span className="muted">{info.label} · id :</span>
            <input className="mono" value={el.registryName} onChange={(e) => updateElement(el.id, { registryName: toRegistryName(e.target.value) })} title="Identifiant interne (minuscules, chiffres, _)" />
            <span className="muted mono small">{project.modId}:{el.registryName}</span>
          </div>
        </div>
        <div className="ee-actions">
          <Btn small icon={<Save size={14} />} onClick={() => { setPresetName(el.name); setPresetModal(true); }} title="Réutiliser cet élément dans d’autres mods">Enregistrer comme préréglage</Btn>
          <Btn small icon={<Copy size={14} />} onClick={() => duplicateElement(el.id)}>Dupliquer</Btn>
          <Btn small kind="danger" icon={<Trash2 size={14} />} onClick={() => { if (confirm(`Supprimer « ${el.name} » ?`)) removeElement(el.id); }} />
        </div>
      </header>
      <Tabs value={effectiveTab} onChange={setTab} tabs={tabs} />
      <div className={`ee-body ${effectiveTab === 'behavior' || effectiveTab === 'design' ? 'ee-body-full' : ''}`}>
        {effectiveTab === 'props' && (
          <div className="stack">
            {['block', 'ore', 'machine', 'item', 'mob'].includes(t) && <TagsEditor type={t} tags={el.tags || []} onChange={(tags) => updateElement(el.id, { tags })} />}
            {t === 'recipe' && <RecipeForm d={el.data} u={u} project={project} />}
            {t === 'loot' && <LootForm d={el.data} u={u} project={project} />}
            {(t === 'block' || t === 'ore' || t === 'machine') && <BlockForm d={el.data} u={u} project={project} />}
            {t === 'card' && <CardForm d={el.data} u={u} fromBlocks={(lang) => {
              // passer une carte en blocs à JavaScript / Python : on garde son contenu (converti) au lieu d'un exemple
              if (!cardBodyOf(el.workspace)) return null;
              const r = blocksToCode(cardBodyOf(el.workspace), lang, { variables: project.variables, params: el.data.params || [], locals: localNames(el.workspace) });
              return r.unsupported.length ? null : r.code;
            }} />}
            {t === 'ore' && <OreForm d={el.data} u={u} />}
            {t === 'item' && <ItemForm d={el.data} u={u} />}
            {t === 'mob' && <MobForm d={el.data} u={u} project={project} />}
            {t === 'biome' && <BiomeForm d={el.data} u={u} project={project} />}
            {t === 'structure' && <StructureProps d={el.data} u={u} project={project} />}
          </div>
        )}
        {effectiveTab === 'look' && (
          <div className="stack">
            {t === 'mob' ? (
              <Card title={`Texture de la créature (${MOB_UV[el.data.baseModel]?.width}×${MOB_UV[el.data.baseModel]?.height})`}>
                <p className="muted small">Chaque zone colorée du patron correspond à une face du modèle 3D. Survolez pour voir la partie du corps.</p>
                <PixelEditor kind="mob" mobModel={el.data.baseModel} width={MOB_UV[el.data.baseModel]?.width} height={MOB_UV[el.data.baseModel]?.height} value={el.texture} onChange={(texture) => updateElement(el.id, { texture })} onModelChange={(baseModel) => updateElement(el.id, { data: { ...el.data, baseModel } })} />
              </Card>
            ) : t === 'machine' ? (
              <>
                <p className="muted small">6 faces : avant (éteinte / allumée), dessus, dessous, arrière, gauche, droite. Une face laissée vide reprend la texture des « Côtés » (le dessous reprend le dessus).</p>
                {([['texture', 'Côtés (par défaut)'], ['frontTexture', 'Face avant (éteinte)'], ['frontActiveTexture', 'Face avant (allumée) — souvent animée'], ['topTexture', 'Dessus'], ['bottomTexture', 'Dessous'], ['backTexture', 'Arrière'], ['leftTexture', 'Gauche (vue de face)'], ['rightTexture', 'Droite (vue de face)']] as const).map(([slot, label]) => (
                  <Card key={slot} title={label}>
                    <AnimatedTexture kind="block" preview="cube" value={slot === 'texture' ? el.texture : (el.data as MachineData)[slot]} anim={el.anim?.[slot]} onChange={setTex(slot, slot !== 'texture')} />
                  </Card>
                ))}
              </>
            ) : (
              <Card title={t === 'item' ? 'Texture de l’objet (16×16)' : 'Texture du bloc (16×16)'}>
                <AnimatedTexture kind={t === 'item' ? 'item' : 'block'} preview={t === 'item' ? 'flat' : 'cube'} value={el.texture} anim={el.anim?.texture} onChange={setTex('texture', false)} />
              </Card>
            )}
            {t === 'ore' && (el.data as OreData).deepslateVariant && (
              <Card title="Texture de la variante deepslate">
                <PixelEditor kind="block" preview="cube" value={(el.data as OreData).deepslateTexture} onChange={(deepslateTexture) => u({ deepslateTexture })} />
              </Card>
            )}
          </div>
        )}
        {effectiveTab === 'physics' && (
          <div className="stack">
            {(t === 'block' || t === 'ore' || t === 'machine') && <BlockPhysics d={el.data} u={u} />}
            {t === 'mob' && <MobPhysics d={el.data} u={u} />}
          </div>
        )}
        {effectiveTab === 'behavior' && SCRIPT_CONTEXT[t] && (
          <div className="behavior">
            {t === 'script' && (
              <div className="script-desc">
                <TextInput value={el.data.description} onChange={(description) => u({ description })} placeholder="Décrivez ce que fait cette fonctionnalité…" />
              </div>
            )}
            {t === 'card' && el.data.mode === 'code' ? (
              <CodeCardView el={el} project={project} code={el.data.code || ''} onCode={(code) => u({ code })}
                onToBlocks={(workspace) => updateElement(el.id, { workspace, data: { ...el.data, mode: 'blocks' } })}
                renderCode={() => (
                  <Suspense fallback={<p className="muted" style={{ padding: 20 }}>Chargement de l’éditeur de code…</p>}>
                    <CodeEditor key={el.id + (el.data.language || 'java')} language={el.data.language === 'javascript' || el.data.language === 'python' ? el.data.language : 'java'} value={el.data.code || ''} onChange={(code) => u({ code })} project={project} params={el.data.params || []}
                      returns={el.data.kind === 'timer' ? 'boolean' : cardKindInfo(el.data.kind).java} />
                  </Suspense>
                )} />
            ) : (
            <div className="behavior-main">
              <Suspense fallback={<p className="muted" style={{ padding: 20 }}>Chargement des blocs…</p>}>
                <BlocklyEditor key={el.id} context={SCRIPT_CONTEXT[t]!} value={el.workspace} project={project} element={el} onChange={(workspace) => updateElement(el.id, { workspace })} onCode={setCodePreview} />
              </Suspense>
              {t === 'card' ? (
                <BlocksCodePanel el={el} project={project} java={codePreview} onToCode={(language, code) => u({ mode: 'code', language, code })} />
              ) : (
                <aside className="behavior-code">
                  <div className="behavior-code-title">Java généré en direct</div>
                  <pre>{codePreview || '// Glissez un bloc « ⚡ Événement » puis des actions dedans'}</pre>
                </aside>
              )}
            </div>
            )}
          </div>
        )}
        {effectiveTab === 'machine' && t === 'machine' && <MachineForm d={el.data} u={u} project={project} />}
        {effectiveTab === 'effects' && (
          <EffectsEditor type={t} effects={el.effects || []} onChange={(effects) => updateElement(el.id, { effects })}
            glowing={t === 'mob' ? !!el.data.glowing : undefined} onGlowing={t === 'mob' ? (glowing) => u({ glowing }) : undefined} />
        )}
        {effectiveTab === 'build' && t === 'structure' && <StructureEditor data={el.data} onChange={u} project={project} />}
        {effectiveTab === 'design' && t === 'menu' && <MenuDesigner data={el.data as MenuData} onChange={u} project={project} />}
        {effectiveTab === 'code' && <CodeView el={el} project={project} />}
      </div>
      {presetModal && (
        <Modal title="Enregistrer comme préréglage" onClose={() => setPresetModal(false)} footer={
          <>
            <Btn onClick={() => setPresetModal(false)}>Annuler</Btn>
            <Btn kind="primary" onClick={async () => { await saveAsPreset(el, presetName, presetDesc); setPresetModal(false); toast('Préréglage enregistré dans la bibliothèque', 'success'); }}>Enregistrer</Btn>
          </>
        }>
          <p className="muted">Le préréglage garde toutes les propriétés, la texture et le comportement. Vous pourrez le réutiliser dans n’importe quel mod (bouton « + » → préréglages) et le partager à la communauté.</p>
          <Field label="Nom"><TextInput value={presetName} onChange={setPresetName} /></Field>
          <Field label="Description"><TextArea value={presetDesc} onChange={setPresetDesc} /></Field>
        </Modal>
      )}
    </div>
  );
}

function StructureProps({ d, u, project }: { d: StructureData; u: (p: Partial<StructureData>) => void; project: ModProject }) {
  return (
    <Card title="Apparition dans le monde">
      <Grid>
        <Field label="Biomes">
          <Select value={d.biomes} onChange={(biomes) => u({ biomes })} options={[
            { value: '#minecraft:is_overworld', label: 'Tout l’Overworld' }, { value: '#minecraft:is_forest', label: 'Forêts' }, { value: '#minecraft:is_taiga', label: 'Taïgas' },
            { value: '#minecraft:is_mountain', label: 'Montagnes' }, { value: '#minecraft:has_structure/village_plains', label: 'Plaines (villages)' }, { value: 'minecraft:desert', label: 'Désert' },
            ...project.elements.filter((e) => e.type === 'biome').map((e) => ({ value: `${project.modId}:${e.registryName}`, label: `★ ${e.name}` })),
          ]} />
        </Field>
        <Field label="Adaptation au terrain">
          <Choice value={d.terrainAdaptation} onChange={(terrainAdaptation) => u({ terrainAdaptation })} options={[
            { value: 'beard_thin', label: 'Douce' }, { value: 'beard_box', label: 'Socle' }, { value: 'bury', label: 'Enterrée' }, { value: 'none', label: 'Aucune' },
          ]} />
        </Field>
        <Field label="Espacement moyen (chunks)" help="Plus c’est grand, plus la structure est rare (village = 34)"><Slider value={d.spacing} min={4} max={128} onChange={(spacing) => u({ spacing, separation: Math.min(d.separation, spacing - 1) })} /></Field>
        <Field label="Distance minimale (chunks)"><Slider value={d.separation} min={1} max={Math.max(1, d.spacing - 1)} onChange={(separation) => u({ separation })} /></Field>
      </Grid>
      <p className="muted small">Pour la trouver en jeu : <code>/locate structure {project.modId}:…</code> (activez les commandes dans le monde de test).</p>
    </Card>
  );
}

function CodeView({ el, project }: { el: ModElement; project: ModProject }) {
  const [file, setFile] = useState(0);
  const result = useMemo(() => {
    try {
      const { files } = generateProject(project);
      const cls = pascal(el.registryName);
      const rel = files.filter((f) => f.encoding === 'utf8' && (f.path.includes(`/${el.registryName}`) || f.path.includes(`/${cls}`) || f.path.includes(`_${el.registryName}`)));
      return { files: rel, error: null as string | null };
    } catch (e: any) {
      return { files: [], error: e.message as string };
    }
  }, [el, project]);
  if (result.error) return <Card title="Impossible de générer le code"><pre className="error-pre">{result.error}</pre></Card>;
  const f = result.files[Math.min(file, result.files.length - 1)];
  return (
    <div className="codeview">
      <div className="codeview-files">
        {result.files.map((x, i) => (
          <button key={x.path} className={i === file ? 'active' : ''} onClick={() => setFile(i)} title={x.path}>{x.path.split('/').pop()}</button>
        ))}
      </div>
      <pre className="codeview-src">{f ? f.content : '—'}</pre>
    </div>
  );
}
