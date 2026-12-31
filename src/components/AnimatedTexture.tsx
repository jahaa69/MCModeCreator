import { useEffect, useRef, useState } from 'react';
import { Plus, Copy, Trash2, Film, Wand2 } from 'lucide-react';
import type { TextureAnimation } from '../types';
import { ANIM_KINDS, animateFromCanvas, joinFrames, loadImage, splitFrames, type AnimKind } from '../lib/textures';
import PixelEditor from './PixelEditor';
import { Btn, Slider, Toggle } from './ui';

interface Props {
  value?: string;
  anim?: TextureAnimation;
  onChange: (strip: string, anim?: TextureAnimation) => void;
  kind: 'block' | 'item';
  preview?: 'cube' | 'flat';
}

/** Éditeur de texture avec frames d'animation (format .png.mcmeta de Minecraft) */
export default function AnimatedTexture({ value, anim, onChange, kind, preview }: Props) {
  const [frames, setFrames] = useState<string[]>([]);
  const [cur, setCur] = useState(0);
  const [genKind, setGenKind] = useState<AnimKind>('pulse');
  const [genCount, setGenCount] = useState(8);
  const [tick, setTick] = useState(0);
  const emitted = useRef<string | undefined>(undefined);
  const animated = frames.length > 1;
  const settings: TextureAnimation = anim || { frametime: 3, interpolate: false };

  useEffect(() => {
    if (!value) { setFrames([]); return; }
    if (value === emitted.current) return;
    splitFrames(value).then((f) => { setFrames(f); setCur((c) => Math.min(c, f.length - 1)); }).catch(() => setFrames([value]));
  }, [value]);

  // lecture de l'aperçu animé
  useEffect(() => {
    if (!animated) return;
    const t = setInterval(() => setTick((x) => x + 1), Math.max(1, settings.frametime) * 50);
    return () => clearInterval(t);
  }, [animated, settings.frametime]);

  const emit = async (next: string[], nextAnim: TextureAnimation | undefined = settings) => {
    setFrames(next);
    const strip = next.length > 1 ? await joinFrames(next) : next[0];
    emitted.current = strip;
    onChange(strip, next.length > 1 ? nextAnim : undefined);
  };
  const setFrame = (url: string) => {
    if (!frames.length) { emit([url]); return; }
    const next = [...frames];
    next[cur] = url;
    emit(next);
  };
  const generate = async () => {
    const base = frames[cur] || value;
    if (!base) return;
    const img = await loadImage(base);
    const strip = animateFromCanvas(img, genKind, genCount);
    const next = await splitFrames(strip);
    setCur(0);
    emit(next);
  };

  return (
    <div className="anim-tex">
      <div className="anim-bar">
        <Film size={16} />
        <strong>Animation</strong>
        <div className="anim-frames">
          {frames.map((f, i) => (
            <button key={i} className={`anim-frame ${i === cur ? 'active' : ''}`} onClick={() => setCur(i)} title={`Frame ${i + 1}`}>
              <img src={f} className="pixelated" alt="" />
              <span>{i + 1}</span>
            </button>
          ))}
          <button className="anim-frame add" title="Nouvelle frame (copie de la frame actuelle)" onClick={() => { const f = frames[cur] || value; if (!f) return; const next = [...frames]; next.splice(cur + 1, 0, f); setCur(cur + 1); emit(next); }}><Plus size={16} /></button>
        </div>
        {animated && (
          <>
            <button className="icon-btn" title="Dupliquer" onClick={() => { const next = [...frames]; next.splice(cur + 1, 0, frames[cur]); setCur(cur + 1); emit(next); }}><Copy size={15} /></button>
            <button className="icon-btn" title="Supprimer la frame" onClick={() => { const next = frames.filter((_, i) => i !== cur); setCur(Math.max(0, cur - 1)); emit(next); }}><Trash2 size={15} /></button>
          </>
        )}
      </div>
      <div className="anim-tools">
        <div className="anim-gen">
          <span className="muted small">Générer une animation depuis cette frame :</span>
          <div className="row gap-xs wrap">
            {ANIM_KINDS.map((k) => (
              <button key={k.id} className={`chip ${genKind === k.id ? 'active' : ''}`} onClick={() => setGenKind(k.id)}>{k.emoji} {k.label}</button>
            ))}
          </div>
          <div className="row gap-s">
            <span className="muted small">frames</span>
            <input className="input num" type="number" min={2} max={32} value={genCount} onChange={(e) => setGenCount(Math.max(2, Math.min(32, +e.target.value || 8)))} />
            <Btn small kind="primary" icon={<Wand2 size={13} />} onClick={generate}>Créer l’animation</Btn>
          </div>
        </div>
        {animated && (
          <div className="anim-settings">
            <div className="anim-preview"><img src={frames[tick % frames.length]} className="pixelated" alt="" /></div>
            <div style={{ flex: 1 }}>
              <span className="muted small">Vitesse : {settings.frametime} tick(s) par frame ({(20 / settings.frametime).toFixed(1)} images/s)</span>
              <Slider value={settings.frametime} min={1} max={20} onChange={(frametime) => onChange(value!, { ...settings, frametime })} />
              <Toggle value={settings.interpolate} onChange={(interpolate) => onChange(value!, { ...settings, interpolate })} label="Transition douce entre les frames" />
            </div>
          </div>
        )}
      </div>
      <PixelEditor kind={kind} preview={preview} value={frames[cur] || value} onChange={setFrame} />
    </div>
  );
}
