// Illustrations des tutoriels, dessinées en HTML/CSS (aucune image à télécharger) :
// pile de blocs, barre de boutons, extrait d'éditeur de code, enchaînement d'étapes.
import type { ReactNode } from 'react';

/** Une pile de blocs façon Blockly. indent = niveau d'emboîtement ; hat = bloc événement (arrondi en haut) */
export function PicBlocks({ rows, caption }: { rows: { text: string; color: string; indent?: number; hat?: boolean }[]; caption?: string }) {
  return (
    <figure className="pic">
      <div className="pic-blocks">
        {rows.map((r, i) => (
          <div key={i} className={`pic-block ${r.hat ? 'hat' : ''}`} style={{ marginLeft: (r.indent || 0) * 18, background: r.color }}>{r.text}</div>
        ))}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Une barre de boutons de l'application ; le bouton `on` est entouré */
export function PicUi({ items, on, caption }: { items: string[]; on: string; caption?: string }) {
  return (
    <figure className="pic">
      <div className="pic-ui">
        {items.map((x) => <span key={x} className={`pic-btn ${x === on ? 'on' : ''}`}>{x}</span>)}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Un extrait d'éditeur de code ; errLine = ligne soulignée en rouge */
export function PicCode({ code, errLine, title, caption }: { code: string; errLine?: number; title?: string; caption?: string }) {
  return (
    <figure className="pic">
      <div className="pic-code">
        {title && <div className="pic-code-title">{title}</div>}
        {code.split('\n').map((l, i) => (
          <div key={i} className="pic-code-line"><span className="pic-ln">{i + 1}</span><span className={errLine === i + 1 ? 'pic-err' : ''}>{l || ' '}</span></div>
        ))}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Étapes reliées par des flèches */
export function PicFlow({ steps, caption }: { steps: ReactNode[]; caption?: string }) {
  return (
    <figure className="pic">
      <div className="pic-flow">
        {steps.map((s, i) => <span key={i} className="pic-flow-item">{i > 0 && <span className="pic-arrow">➜</span>}<span className="pic-chip">{s}</span></span>)}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Une grille de pixels (texture, structure vue de dessus…) : chaque caractère = une couleur de la palette */
export function PicGrid({ rows, palette, caption }: { rows: string[]; palette: Record<string, string>; caption?: string }) {
  return (
    <figure className="pic">
      <div className="pic-grid" style={{ gridTemplateColumns: `repeat(${rows[0]?.length || 1}, 14px)` }}>
        {rows.flatMap((r, y) => [...r].map((ch, x) => <span key={`${x},${y}`} style={{ background: palette[ch] || 'transparent' }} />))}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

// Couleurs des catégories de blocs (identiques à l'éditeur)
export const BC = { event: '#d9a11f', action: '#4a8fd6', cond: '#5ba55b', card: '#ff6f91', math: '#5c68a6', text: '#8d6e63' };
