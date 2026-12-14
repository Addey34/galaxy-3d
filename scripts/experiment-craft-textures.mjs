/* global console, process, Buffer */
/**
 * EXPÉRIENCE PRIVÉE ET RÉVERSIBLE : ALLÉGER LES TEXTURES DES MODÈLES D'ENGINS LOURDS
 * (GAL-SPACECRAFT-TARGET-EXCELLENCE-001, AC4). N'écrit QUE sous `.cache/` : aucun fichier de `public/`, aucune référence
 * de production, aucun registre ne change. Une variante n'est PROPOSÉE qu'après mesure, et sa publication reste un GO.
 *
 * Variantes (sur Parker, ExoMars TGO, New Horizons) :
 *   dedupe   images d'octets IDENTIQUES partagées (sans perte : ExoMars en porte huit en double) ;
 *   half     dedupe + toute image de plus de 512 px de côté réduite de moitié (Lanczos, même format) ;
 *   palette  dedupe + PNG quantifiés (palette 256, qualité 90, même taille d'image, même format).
 * Le fichier dérivé garde les noeuds, matériaux, géométries (Draco compris) du fichier d'origine ; seuls les octets des
 * images et la table des vues de tampon changent. Provenance : fichier de la NASA, dérivé par ce script, empreinte de
 * l'original rappelée dans le rapport.
 *
 *   node scripts/experiment-craft-textures.mjs [--out .cache/target-001/textures] [--ids parker-solar-probe,...]
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const OUT = resolve(flag('--out', '.cache/target-001/textures'));
const IDS = flag('--ids', 'parker-solar-probe,exomars-tgo,new-horizons').split(
  ','
);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const pad4 = (n) => (n + 3) & ~3;

function parse(buf) {
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const binOffset = 20 + pad4(jlen) + 8;
  const binLen = buf.readUInt32LE(20 + pad4(jlen));
  return { json, bin: buf.subarray(binOffset, binOffset + binLen) };
}

function build(json, bin) {
  const jbuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jpad = Buffer.concat([
    jbuf,
    Buffer.alloc(pad4(jbuf.length) - jbuf.length, 0x20),
  ]);
  const bpad = Buffer.concat([
    bin,
    Buffer.alloc(pad4(bin.length) - bin.length, 0),
  ]);
  const total = 12 + 8 + jpad.length + 8 + bpad.length;
  const head = Buffer.alloc(12);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jpad.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bpad.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, jpad, bh, bpad]);
}

/** Réécrit les images (`transform(bytes, index, meta) -> bytes`) et ne garde que les vues de tampon encore référencées. */
async function rewrite(buf, { dedupe, transform }) {
  const { json, bin } = parse(buf);
  const viewBytes = (v) =>
    bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const images = json.images ?? [];
  const seen = new Map();
  const newBytes = [];
  for (const [i, img] of images.entries()) {
    let bytes = viewBytes(json.bufferViews[img.bufferView]);
    const key = sha(bytes);
    if (dedupe && seen.has(key)) {
      newBytes[i] = { same: seen.get(key) };
      continue;
    }
    seen.set(key, i);
    if (transform) bytes = await transform(bytes, i, img.mimeType);
    newBytes[i] = { bytes };
  }
  // Vues de tampon encore référencées : accesseurs, extension Draco, images conservées.
  const used = new Set();
  for (const a of json.accessors ?? [])
    if (a.bufferView !== undefined) used.add(a.bufferView);
  for (const m of json.meshes ?? [])
    for (const p of m.primitives)
      for (const e of Object.values(p.extensions ?? {}))
        if (e.bufferView !== undefined) used.add(e.bufferView);
  const keepImage = images.map((_, i) => newBytes[i].same === undefined);
  images.forEach((img, i) => keepImage[i] && used.add(img.bufferView));
  const order = [...used].sort((a, b) => a - b);
  const remap = new Map();
  const parts = [];
  let offset = 0;
  const views = [];
  for (const old of order) {
    const v = json.bufferViews[old];
    const imageIndex = images.findIndex(
      (im, i) => keepImage[i] && im.bufferView === old
    );
    const bytes = imageIndex >= 0 ? newBytes[imageIndex].bytes : viewBytes(v);
    remap.set(old, views.length);
    const aligned = pad4(offset);
    if (aligned > offset) parts.push(Buffer.alloc(aligned - offset));
    offset = aligned;
    views.push({ ...v, byteOffset: offset, byteLength: bytes.length });
    parts.push(Buffer.from(bytes));
    offset += bytes.length;
  }
  // Les vues d'ORIGINE d'abord : réécrire une image avant de lire celle dont une autre dépend fausserait l'index.
  const originalViews = images.map((img) => img.bufferView);
  images.forEach((img, i) => {
    img.bufferView = remap.get(originalViews[newBytes[i].same ?? i]);
  });
  for (const a of json.accessors ?? [])
    if (a.bufferView !== undefined) a.bufferView = remap.get(a.bufferView);
  for (const m of json.meshes ?? [])
    for (const p of m.primitives)
      for (const e of Object.values(p.extensions ?? {}))
        if (e.bufferView !== undefined) e.bufferView = remap.get(e.bufferView);
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  return build(json, Buffer.concat(parts));
}

const half = async (bytes, _i, mime) => {
  const meta = await sharp(bytes).metadata();
  if (Math.max(meta.width, meta.height) <= 512) return bytes;
  const img = sharp(bytes).resize(
    Math.round(meta.width / 2),
    Math.round(meta.height / 2),
    { kernel: 'lanczos3' }
  );
  return mime === 'image/webp'
    ? img.webp({ quality: 90 }).toBuffer()
    : mime === 'image/jpeg'
      ? img.jpeg({ quality: 92 }).toBuffer()
      : img.png().toBuffer();
};
const palette = async (bytes, _i, mime) =>
  mime === 'image/png'
    ? sharp(bytes).png({ palette: true, quality: 90, effort: 8 }).toBuffer()
    : bytes;

/** Octets décodés estimés des textures UTILISÉES par un matériau (largeur x hauteur x 4, plus un tiers de niveaux). */
async function decodedEstimate(buf) {
  const { json, bin } = parse(buf);
  const used = new Set();
  for (const m of json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    for (const t of [
      pbr.baseColorTexture,
      pbr.metallicRoughnessTexture,
      m.normalTexture,
      m.emissiveTexture,
      m.occlusionTexture,
    ])
      if (t)
        // WebP d'abord quand l'extension existe : c'est l'image que three décode, la source PNG n'est qu'un repli.
        used.add(
          json.textures[t.index].extensions?.EXT_texture_webp?.source ??
            json.textures[t.index].source
        );
  }
  let bytes = 0;
  for (const i of used) {
    const v = json.bufferViews[json.images[i].bufferView];
    const meta = await sharp(
      bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)
    ).metadata();
    bytes += meta.width * meta.height * 4 * (4 / 3);
  }
  return { textures: used.size, bytes: Math.round(bytes) };
}

mkdirSync(OUT, { recursive: true });
const report = {};
for (const id of IDS) {
  const original = readFileSync(
    resolve(`public/assets/models/craft/${id}.glb`)
  );
  const row = {
    original: {
      sha256: sha(original),
      bytes: original.length,
      decoded: await decodedEstimate(original),
    },
  };
  for (const [name, options] of Object.entries({
    dedupe: { dedupe: true },
    half: { dedupe: true, transform: half },
    palette: { dedupe: true, transform: palette },
  })) {
    console.log(id, name);
    const out = await rewrite(original, options);
    writeFileSync(resolve(OUT, `${id}.${name}.glb`), out);
    row[name] = {
      bytes: out.length,
      sha256: sha(out),
      decoded: await decodedEstimate(out),
      ratio: Number((out.length / original.length).toFixed(3)),
    };
  }
  report[id] = row;
  console.log(
    id,
    JSON.stringify({
      original: row.original.bytes,
      dedupe: row.dedupe.bytes,
      half: row.half.bytes,
      palette: row.palette.bytes,
      decodedMB: [row.original, row.half].map((r) =>
        Math.round(r.decoded.bytes / 1e6)
      ),
    })
  );
}
writeFileSync(resolve(OUT, 'variants.json'), JSON.stringify(report, null, 2));
