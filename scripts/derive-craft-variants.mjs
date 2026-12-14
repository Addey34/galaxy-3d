/* global console, process, Buffer */
/**
 * VARIANTES PRIVEES DES MODELES D'ENGINS (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, AC1 a AC3).
 *
 * N'ecrit QUE sous `--out` (`.cache/asset-001/variants/` par defaut) : aucun fichier de `public/`, aucun registre.
 * Une variante n'est PROPOSEE qu'apres la mesure de `scripts/qualify-craft-texture-variants.mjs`, et sa publication
 * reste un GO du proprietaire. Le fichier derive garde noeuds, materiaux et geometries (Draco compris) de l'original ;
 * seuls changent les images, la table des textures (index d'images) et celle des vues de tampon.
 *
 * Variantes (chacune part de l'ORIGINAL, jamais d'une autre variante) :
 *   dedupe     images d'octets IDENTIQUES fusionnees AU NIVEAU glTF (une seule image, donc un seul decodage et une seule
 *              texture GL, pas seulement un fichier plus petit). Sans perte.
 *   lossless   dedupe + chaque PNG recompresse sans perte (verifie : pixels bruts IDENTIQUES, sinon l'image d'origine
 *              est gardee). Meme compatibilite navigateur que l'original.
 *   webp-only  lossless + les PNG de REPLI des textures `EXT_texture_webp` retires (le navigateur decode deja le WebP,
 *              le PNG n'est qu'un repli jamais lu), `EXT_texture_webp` declaree REQUISE. Pixels identiques dans tout
 *              navigateur qui decode le WebP ; un navigateur sans WebP (Safari 14 sur macOS < 11) n'afficherait plus
 *              la texture : DECISION DE PRODUIT (plancher du projet : Safari 14).
 *   half-color webp-only/lossless + textures de couleur (baseColor, emissive) de plus de 512 px reduites de moitie
 *              (Lanczos) ; normales, metal-rugosite et occlusion INTACTES.
 *   half-all   comme l'experience d'origine : toute image > 512 px reduite de moitie, normales comprises.
 *
 *   node scripts/derive-craft-variants.mjs [--out .cache/asset-001/variants] [--ids a,b,c]
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { readGlb, writeGlb } from './glb-dependencies.mjs';

const WEBP = 'EXT_texture_webp';
export const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Role de chaque image : `base` | `emissive` | `normal` | `mr` | `occlusion` (plusieurs si partagee). */
export function imageRoles(json) {
  const roles = new Map();
  const add = (ref, role) => {
    if (!ref) return;
    const tex = json.textures[ref.index];
    for (const s of [tex.source, tex.extensions?.[WEBP]?.source])
      if (s !== undefined) {
        if (!roles.has(s)) roles.set(s, new Set());
        roles.get(s).add(role);
      }
  };
  for (const m of json.materials ?? []) {
    const p = m.pbrMetallicRoughness ?? {};
    add(p.baseColorTexture, 'base');
    add(p.metallicRoughnessTexture, 'mr');
    add(m.normalTexture, 'normal');
    add(m.emissiveTexture, 'emissive');
    add(m.occlusionTexture, 'occlusion');
  }
  return roles;
}

const slice = (json, bin, view) => {
  const v = json.bufferViews[view];
  const o = v.byteOffset ?? 0;
  return bin.subarray(o, o + v.byteLength);
};

/** Pixels bruts RGBA d'une image (pour verifier qu'une recompression est sans perte). */
export async function rawRgba(bytes) {
  return sharp(bytes).ensureAlpha().raw().toBuffer();
}

async function losslessPng(bytes) {
  const out = await sharp(bytes)
    .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true })
    .toBuffer();
  if (out.length >= bytes.length) return bytes;
  const a = await rawRgba(bytes);
  const b = await rawRgba(out);
  return a.equals(b) ? out : bytes;
}

const halve = async (bytes, mime) => {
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
      : img.png({ compressionLevel: 9 }).toBuffer();
};

/**
 * Reecrit un GLB. `plan` : `{ transform?(bytes, {mime, roles}) , dedupe, dropFallbacks }`.
 * Les images sont d'abord transformees, puis fusionnees si identiques, puis les orphelines retirees.
 */
export async function rewrite(buf, plan) {
  const { json, bin } = readGlb(buf);
  const roles = imageRoles(json);
  const images = json.images ?? [];
  // 0. PNG -> WebP SANS PERTE (verifie : pixels bruts identiques, RGB sous alpha 0 compris), seulement si le gain depasse 5 %.
  const override = new Map();
  if (plan.convertToWebp) {
    const done = new Map();
    for (const tex of json.textures ?? []) {
      const s = tex.source;
      if (
        s === undefined ||
        tex.extensions?.[WEBP] ||
        json.images[s].mimeType === 'image/webp'
      )
        continue;
      if (!done.has(s)) {
        const src = slice(json, bin, json.images[s].bufferView);
        const w = await sharp(src)
          .webp({ lossless: true, effort: 6, exact: true })
          .toBuffer();
        const same = (await rawRgba(src)).equals(await rawRgba(w));
        if (same && w.length < src.length * 0.95) {
          images.push({ ...json.images[s], mimeType: 'image/webp' });
          override.set(images.length - 1, w);
          done.set(s, images.length - 1);
        } else done.set(s, null);
      }
      if (done.get(s) !== null) {
        tex.extensions = {
          ...(tex.extensions ?? {}),
          [WEBP]: { source: done.get(s) },
        };
        json.extensionsUsed = [
          ...new Set([...(json.extensionsUsed ?? []), WEBP]),
        ];
      }
    }
  }
  // 1. images retenues : les replis PNG des textures WebP partent si demande.
  const referenced = new Set();
  for (const tex of json.textures ?? []) {
    const w = tex.extensions?.[WEBP]?.source;
    if (plan.dropFallbacks && w !== undefined) {
      delete tex.source;
      referenced.add(w);
    } else {
      if (tex.source !== undefined) referenced.add(tex.source);
      if (w !== undefined) referenced.add(w);
    }
  }
  // 2. octets transformes puis fusion des identiques.
  const canonical = new Map(); // sha -> nouvel index
  const remap = new Map(); // ancien index -> nouvel index
  const kept = [];
  for (const [i, img] of images.entries()) {
    if (!referenced.has(i)) continue;
    if (img.bufferView === undefined) {
      remap.set(i, kept.length);
      kept.push({ img, bytes: null });
      continue;
    }
    let bytes = override.get(i) ?? slice(json, bin, img.bufferView);
    if (plan.transform)
      bytes = await plan.transform(bytes, {
        mime: img.mimeType,
        roles: [...(roles.get(i) ?? [])],
      });
    const key = sha(bytes) + img.mimeType;
    if (plan.dedupe && canonical.has(key)) {
      remap.set(i, canonical.get(key));
      continue;
    }
    canonical.set(key, kept.length);
    remap.set(i, kept.length);
    kept.push({ img: { ...img }, bytes });
  }
  for (const tex of json.textures ?? []) {
    if (tex.source !== undefined) tex.source = remap.get(tex.source);
    const w = tex.extensions?.[WEBP];
    if (w) w.source = remap.get(w.source);
  }
  // 3. vues de tampon : geometrie (accesseurs, Draco) gardee telle quelle, images neuves.
  const used = new Set();
  for (const a of json.accessors ?? [])
    if (a.bufferView !== undefined) used.add(a.bufferView);
  for (const m of json.meshes ?? [])
    for (const p of m.primitives)
      for (const e of Object.values(p.extensions ?? {}))
        if (e.bufferView !== undefined) used.add(e.bufferView);
  const parts = [];
  const views = [];
  const viewMap = new Map();
  let offset = 0;
  const push = (view, bytes) => {
    const aligned = (offset + 3) & ~3;
    if (aligned > offset) parts.push(Buffer.alloc(aligned - offset));
    offset = aligned;
    views.push({ ...view, byteOffset: offset, byteLength: bytes.length });
    parts.push(Buffer.from(bytes));
    offset += bytes.length;
    return views.length - 1;
  };
  for (const old of [...used].sort((a, b) => a - b))
    viewMap.set(old, push(json.bufferViews[old], slice(json, bin, old)));
  for (const k of kept)
    if (k.bytes) {
      const old = k.img.bufferView;
      const base = json.bufferViews[old];
      k.img.bufferView = push({ ...base }, k.bytes);
    }
  for (const a of json.accessors ?? [])
    if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
  for (const m of json.meshes ?? [])
    for (const p of m.primitives)
      for (const e of Object.values(p.extensions ?? {}))
        if (e.bufferView !== undefined)
          e.bufferView = viewMap.get(e.bufferView);
  json.images = kept.map((k) => k.img);
  if (!json.images.length) delete json.images;
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  if (
    plan.dropFallbacks &&
    (json.textures ?? []).some((t) => t.extensions?.[WEBP])
  ) {
    json.extensionsRequired = [
      ...new Set([...(json.extensionsRequired ?? []), WEBP]),
    ];
  }
  return writeGlb(json, Buffer.concat(parts));
}

/** Seuils de `half-safe` : une texture n'est reduite que si l'aller-retour (moitie puis agrandissement) est quasi sans perte. */
export const HALF_SAFE = {
  minPsnr: 38,
  maxP99: 10,
  minSharpness: 0.95,
  minSide: 1024,
};

/** Mesure de l'aller-retour d'une image reduite de moitie puis rendue a sa taille (RGB, alpha controle a part). */
export async function roundTrip(bytes, halvedBytes) {
  const o = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = o.info;
  const r = await sharp(halvedBytes)
    .ensureAlpha()
    .resize(width, height, { kernel: 'lanczos3', fit: 'fill' })
    .raw()
    .toBuffer();
  let se = 0;
  let alpha = 0;
  const errs = new Float32Array(width * height);
  let go = 0;
  let gr = 0;
  const lum = (d, i) =>
    0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  for (let i = 0; i < width * height; i += 1) {
    let m = 0;
    for (let c = 0; c < 3; c += 1) {
      const d = Math.abs(o.data[i * 4 + c] - r[i * 4 + c]);
      se += d * d;
      m = Math.max(m, d);
    }
    errs[i] = m;
    alpha = Math.max(alpha, Math.abs(o.data[i * 4 + 3] - r[i * 4 + 3]));
    if (i % width < width - 1 && i + width < width * height) {
      go +=
        Math.abs(lum(o.data, i + 1) - lum(o.data, i)) +
        Math.abs(lum(o.data, i + width) - lum(o.data, i));
      gr +=
        Math.abs(lum(r, i + 1) - lum(r, i)) +
        Math.abs(lum(r, i + width) - lum(r, i));
    }
  }
  const mse = se / (width * height * 3);
  const sorted = Float32Array.from(errs).sort();
  return {
    psnr: mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse),
    p99: sorted[Math.floor(sorted.length * 0.99)],
    sharpness: go ? gr / go : 1,
    alphaErr: alpha,
  };
}

/** Decisions de `half-safe`, une par image examinee (ecrites dans le rapport). */
export const halfSafeLog = [];

/** Moitie « sure » : reencodage WebP q98 (ou PNG), garde seulement si l'aller-retour tient les seuils. */
const halveSafe = async (bytes, { mime, roles }) => {
  const meta = await sharp(bytes).metadata();
  if (!isColor(roles) || Math.min(meta.width, meta.height) < HALF_SAFE.minSide)
    return bytes;
  const img = sharp(bytes).resize(
    Math.round(meta.width / 2),
    Math.round(meta.height / 2),
    { kernel: 'lanczos3' }
  );
  const candidate =
    mime === 'image/webp'
      ? await img
          .webp({ quality: 98, smartSubsample: true, effort: 6 })
          .toBuffer()
      : mime === 'image/jpeg'
        ? await img.jpeg({ quality: 98, chromaSubsampling: '4:4:4' }).toBuffer()
        : await img.png({ compressionLevel: 9 }).toBuffer();
  const m = await roundTrip(bytes, candidate);
  const ok =
    m.psnr >= HALF_SAFE.minPsnr &&
    m.p99 <= HALF_SAFE.maxP99 &&
    m.sharpness >= HALF_SAFE.minSharpness &&
    m.alphaErr <= 2;
  halfSafeLog.push({
    size: `${meta.width}x${meta.height}`,
    mime,
    roles,
    ...m,
    halved: ok,
    bytesBefore: bytes.length,
    bytesAfter: ok ? candidate.length : bytes.length,
  });
  return ok ? candidate : bytes;
};

const isColor = (roles) =>
  roles.length > 0 && roles.every((r) => r === 'base' || r === 'emissive');

export const VARIANTS = {
  dedupe: { dedupe: true },
  lossless: {
    dedupe: true,
    transform: (b, { mime }) => (mime === 'image/png' ? losslessPng(b) : b),
  },
  'webp-only': {
    dedupe: true,
    dropFallbacks: true,
    transform: (b, { mime }) => (mime === 'image/png' ? losslessPng(b) : b),
  },
  'half-color': {
    dedupe: true,
    dropFallbacks: true,
    transform: async (b, { mime, roles }) =>
      isColor(roles)
        ? halve(b, mime)
        : mime === 'image/png'
          ? losslessPng(b)
          : b,
  },
  // moitie sans le biais de reencodage : memes textures de couleur que `half-color`, WebP q98 sous-echantillonnage soigne
  // WebP SANS PERTE pour tout PNG : pixels identiques (verifie image par image), meme decision de plancher que `webp-only`
  'webp-lossless': {
    dedupe: true,
    dropFallbacks: true,
    convertToWebp: true,
  },
  'half-hq': {
    dedupe: true,
    dropFallbacks: true,
    transform: async (b, { mime, roles }) => {
      if (!isColor(roles)) return mime === 'image/png' ? losslessPng(b) : b;
      const meta = await sharp(b).metadata();
      if (Math.max(meta.width, meta.height) <= 512) return b;
      const img = sharp(b).resize(
        Math.round(meta.width / 2),
        Math.round(meta.height / 2),
        { kernel: 'lanczos3' }
      );
      return mime === 'image/webp'
        ? img.webp({ quality: 98, smartSubsample: true, effort: 6 }).toBuffer()
        : mime === 'image/jpeg'
          ? img.jpeg({ quality: 98, chromaSubsampling: '4:4:4' }).toBuffer()
          : img.png({ compressionLevel: 9 }).toBuffer();
    },
  },
  'half-safe': {
    dedupe: true,
    dropFallbacks: true,
    transform: halveSafe,
  },
  'half-all': {
    dedupe: true,
    dropFallbacks: true,
    transform: (b, { mime }) => halve(b, mime),
  },
};

/** Octets decodes ESTIMES des textures UTILISEES (WebP d'abord quand l'extension existe, comme three). */
export async function decodedEstimate(buf) {
  const { json, bin } = readGlb(buf);
  const used = new Set();
  for (const m of json.materials ?? []) {
    const p = m.pbrMetallicRoughness ?? {};
    for (const t of [
      p.baseColorTexture,
      p.metallicRoughnessTexture,
      m.normalTexture,
      m.emissiveTexture,
      m.occlusionTexture,
    ])
      if (t) {
        const tex = json.textures[t.index];
        used.add(tex.extensions?.[WEBP]?.source ?? tex.source);
      }
  }
  let bytes = 0;
  for (const i of used) {
    const meta = await sharp(
      slice(json, bin, json.images[i].bufferView)
    ).metadata();
    bytes += meta.width * meta.height * 4 * (4 / 3);
  }
  return { images: used.size, bytes: Math.round(bytes) };
}

if (process.argv[1] && process.argv[1].endsWith('derive-craft-variants.mjs')) {
  const args = process.argv.slice(2);
  const flag = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
  const OUT = resolve(flag('--out', '.cache/asset-001/variants'));
  const dir = resolve('public/assets/models/craft');
  const ids =
    flag('--ids', null)?.split(',') ??
    readdirSync(dir)
      .filter((f) => f.endsWith('.glb'))
      .map((f) => f.replace(/\.glb$/, ''));
  mkdirSync(OUT, { recursive: true });
  const report = {};
  for (const id of ids) {
    const original = readFileSync(resolve(dir, `${id}.glb`));
    const imgs = readGlb(original).json.images ?? [];
    if (!imgs.length || imgs.some((i) => i.bufferView === undefined)) {
      report[id] = {
        original: { bytes: original.length, sha256: sha(original) },
        note: imgs.length ? 'images externes : non derive' : 'aucune image',
      };
      continue;
    }
    const row = {
      original: {
        bytes: original.length,
        sha256: sha(original),
        decoded: await decodedEstimate(original),
      },
    };
    for (const [name, plan] of Object.entries(VARIANTS)) {
      halfSafeLog.length = 0;
      const out = await rewrite(original, plan);
      writeFileSync(resolve(OUT, `${id}.${name}.glb`), out);
      row[name] = {
        ...(name === 'half-safe' ? { decisions: [...halfSafeLog] } : {}),
        bytes: out.length,
        ratio: Number((out.length / original.length).toFixed(3)),
        sha256: sha(out),
        decoded: await decodedEstimate(out),
      };
    }
    report[id] = row;
    console.log(
      id,
      Object.entries(row)
        .map(([k, v]) => `${k}=${v.bytes}`)
        .join(' ')
    );
  }
  writeFileSync(resolve(OUT, 'variants.json'), JSON.stringify(report, null, 2));
}
