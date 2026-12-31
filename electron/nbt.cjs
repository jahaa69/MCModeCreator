// Écrivain NBT minimal (format Java Edition, gzip) pour générer des fichiers de structure .nbt
const zlib = require('zlib');

const T = { END: 0, BYTE: 1, SHORT: 2, INT: 3, LONG: 4, FLOAT: 5, DOUBLE: 6, BYTE_ARRAY: 7, STRING: 8, LIST: 9, COMPOUND: 10, INT_ARRAY: 11 };

class Writer {
  constructor() { this.chunks = []; }
  byte(v) { const b = Buffer.alloc(1); b.writeInt8(v); this.chunks.push(b); }
  short(v) { const b = Buffer.alloc(2); b.writeInt16BE(v); this.chunks.push(b); }
  int(v) { const b = Buffer.alloc(4); b.writeInt32BE(v); this.chunks.push(b); }
  string(s) { const d = Buffer.from(s, 'utf8'); const b = Buffer.alloc(2); b.writeUInt16BE(d.length); this.chunks.push(b, d); }
  buffer() { return Buffer.concat(this.chunks); }
}

// Valeurs typées : { t: 'int', v: 1 } | { t: 'string', v: '' } | { t: 'list', of: 'int', v: [...] } | { t: 'compound', v: {k: typed} }
function writePayload(w, node) {
  switch (node.t) {
    case 'byte': return w.byte(node.v);
    case 'short': return w.short(node.v);
    case 'int': return w.int(node.v);
    case 'string': return w.string(node.v);
    case 'list': {
      const tag = node.v.length === 0 ? T.END : T[node.of.toUpperCase()];
      w.byte(tag); w.int(node.v.length);
      for (const item of node.v) writePayload(w, node.of === 'compound' ? { t: 'compound', v: item } : { t: node.of, v: item });
      return;
    }
    case 'compound': {
      for (const [k, child] of Object.entries(node.v)) {
        w.byte(T[child.t.toUpperCase()]); w.string(k); writePayload(w, child);
      }
      w.byte(T.END);
      return;
    }
    default: throw new Error('Type NBT inconnu: ' + node.t);
  }
}

function encodeRoot(compound) {
  const w = new Writer();
  w.byte(T.COMPOUND); w.string(''); writePayload(w, { t: 'compound', v: compound });
  return zlib.gzipSync(w.buffer());
}

/**
 * Construit un fichier de structure à partir de
 * { size:[x,y,z], dataVersion, blocks:[{x,y,z,id}] }
 */
/**
 * blocks: [{ x, y, z, id, props?: {facing:'north'}, nbt?: {LootTable:'mod:chests/x'} }]
 * Les propriétés font partie de la palette ; nbt devient les données de la block entity (coffre…).
 */
function buildStructureNbt(def) {
  const palette = [];
  const index = new Map();
  const blocks = [];
  const str = (obj) => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [k, { t: 'string', v: String(v) }]));
  for (const b of def.blocks) {
    if (!b.id || b.id === 'minecraft:air_skip') continue;
    const key = b.id + JSON.stringify(b.props || {});
    if (!index.has(key)) { index.set(key, palette.length); palette.push({ id: b.id, props: b.props }); }
    const entry = { pos: { t: 'list', of: 'int', v: [b.x, b.y, b.z] }, state: { t: 'int', v: index.get(key) } };
    if (b.nbt) entry.nbt = { t: 'compound', v: str({ id: b.id, ...b.nbt }) };
    blocks.push(entry);
  }
  return encodeRoot({
    DataVersion: { t: 'int', v: def.dataVersion },
    size: { t: 'list', of: 'int', v: def.size },
    palette: { t: 'list', of: 'compound', v: palette.map((p) => ({ Name: { t: 'string', v: p.id }, ...(p.props && Object.keys(p.props).length ? { Properties: { t: 'compound', v: str(p.props) } } : {}) })) },
    blocks: { t: 'list', of: 'compound', v: blocks },
    entities: { t: 'list', of: 'compound', v: [] },
  });
}

module.exports = { buildStructureNbt };
