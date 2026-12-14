/* global console, process, Buffer */
/**
 * QUALIFICATION DES VARIANTES DE TEXTURES DES MODELES D'ENGINS (GAL-SPACECRAFT-ASSET-EXCELLENCE-001, AC1 et AC3).
 *
 * Deux etapes, chacune reproductible et lisible seule :
 *
 *   --stage textures   HORS NAVIGATEUR. Pour chaque modele et chaque variante de `.cache/asset-001/variants/`
 *                      (`scripts/derive-craft-variants.mjs`), compare CHAQUE texture decodee a celle de l'original,
 *                      SEPAREMENT par role (baseColor, emissive, normal, metal-rugosite, occlusion) :
 *                        - octets identiques ? pixels bruts identiques ?
 *                        - PSNR et SSIM par blocs (variante remise a la taille d'origine, Lanczos) ;
 *                        - erreur maximale (p99) par canal ;
 *                        - pour une normale : ecart ANGULAIRE (degres) apres decodage (2c-1) et normalisation ;
 *                        - rapport de nettete (gradient moyen variante / original).
 *                      Controle d'integrite du fichier : memes noeuds, maillages, materiaux, accesseurs, references de
 *                      textures resolues, extensions requises connues de three.
 *   --stage render     NAVIGATEUR (Chromium headless, service worker bloque, `vite preview` d'un BUILD servi). Sert
 *                      chaque variante a la place de l'original (interception des octets du seul fichier du modele),
 *                      memes camera, date, lumiere, resolution, et mesure : octets recus, temps jusqu'a la premiere
 *                      apparition, textures et geometries GL (`window.perfProbe`), octets demandes a WebGL, decodage
 *                      (lu dans la trace), et capture comparee a l'original SUR ZONE, pour le cadrage d'arrivee de la
 *                      presence, la limite de zoom autorisee de la presence (1,15 rayon) et l'inspecteur (cadrage
 *                      initial puis distance minimale `MIN_DISTANCE`). Option `--slow-kbps` : reseau bride (CDP).
 *
 *   node scripts/qualify-craft-texture-variants.mjs --stage textures [--ids parker-solar-probe,...]
 *   node scripts/qualify-craft-texture-variants.mjs --stage render --origin http://localhost:5301 \
 *        [--ids ...] [--variants dedupe,lossless,webp-only,half-color,half-all] [--slow-kbps 1500] [--software]
 *
 * Sortie : `.cache/asset-001/qualify-textures.json`, `.cache/asset-001/qualify-render.json`, captures dans
 * `.cache/asset-001/shots/`. Aucun fichier du depot n'est ecrit.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { readGlb } from './glb-dependencies.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const STAGE = flag('--stage', 'textures');
const IDS = flag('--ids', 'parker-solar-probe,exomars-tgo,new-horizons').split(
  ','
);
const VARIANT_DIR = resolve(
  flag('--variants-dir', '.cache/asset-001/variants')
);
const EVIDENCE = resolve('.cache/asset-001');
const MODEL_DIR = resolve('public/assets/models/craft');
const WEBP = 'EXT_texture_webp';
mkdirSync(EVIDENCE, { recursive: true });

// ------------------------------------------------------------------ etape 1 : textures
const sliceView = (json, bin, view) => {
  const v = json.bufferViews[view];
  const o = v.byteOffset ?? 0;
  return bin.subarray(o, o + v.byteLength);
};

/** Les textures UTILISEES d'un fichier : [{ texture, role, bytes }] (WebP d'abord, comme three). */
function usedTextures(file) {
  const { json, bin } = readGlb(file);
  const roleOf = new Map();
  for (const m of json.materials ?? []) {
    const p = m.pbrMetallicRoughness ?? {};
    const add = (ref, role) => ref && roleOf.set(ref.index, role);
    add(p.baseColorTexture, 'base');
    add(p.metallicRoughnessTexture, 'mr');
    add(m.normalTexture, 'normal');
    add(m.emissiveTexture, 'emissive');
    add(m.occlusionTexture, 'occlusion');
  }
  return [...roleOf.entries()].map(([texture, role]) => {
    const tex = json.textures[texture];
    const source = tex.extensions?.[WEBP]?.source ?? tex.source;
    return {
      texture,
      role,
      bytes: sliceView(json, bin, json.images[source].bufferView),
    };
  });
}

async function decode(bytes, width, height) {
  let img = sharp(bytes).ensureAlpha();
  if (width)
    img = img.resize(width, height, { kernel: 'lanczos3', fit: 'fill' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function psnr(a, b) {
  let se = 0;
  for (let i = 0; i < a.length; i += 4)
    for (let c = 0; c < 3; c += 1) {
      const d = a[i + c] - b[i + c];
      se += d * d;
    }
  const mse = se / ((a.length / 4) * 3);
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
}

function lum(d) {
  const out = new Float32Array(d.length / 4);
  for (let i = 0; i < out.length; i += 1)
    out[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  return out;
}

/** SSIM moyen par blocs de 8 x 8 sur la luminance. */
function ssim(la, lb, w, h) {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  let total = 0;
  let n = 0;
  for (let by = 0; by + 8 <= h; by += 8)
    for (let bx = 0; bx + 8 <= w; bx += 8) {
      let ma = 0,
        mb = 0;
      for (let y = 0; y < 8; y += 1)
        for (let x = 0; x < 8; x += 1) {
          const k = (by + y) * w + bx + x;
          ma += la[k];
          mb += lb[k];
        }
      ma /= 64;
      mb /= 64;
      let va = 0,
        vb = 0,
        cov = 0;
      for (let y = 0; y < 8; y += 1)
        for (let x = 0; x < 8; x += 1) {
          const k = (by + y) * w + bx + x;
          va += (la[k] - ma) ** 2;
          vb += (lb[k] - mb) ** 2;
          cov += (la[k] - ma) * (lb[k] - mb);
        }
      va /= 63;
      vb /= 63;
      cov /= 63;
      total +=
        ((2 * ma * mb + C1) * (2 * cov + C2)) /
        ((ma * ma + mb * mb + C1) * (va + vb + C2));
      n += 1;
    }
  return n ? total / n : 1;
}

function gradient(l, w, h) {
  let s = 0;
  for (let y = 0; y < h - 1; y += 1)
    for (let x = 0; x < w - 1; x += 1) {
      const k = y * w + x;
      s += Math.abs(l[k + 1] - l[k]) + Math.abs(l[k + w] - l[k]);
    }
  return s / (w * h);
}

function percentile(values, p) {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function angular(a, b) {
  const deg = new Float32Array(a.length / 4);
  for (let i = 0; i < deg.length; i += 1) {
    const v = (d) => {
      const x = (d[i * 4] / 255) * 2 - 1;
      const y = (d[i * 4 + 1] / 255) * 2 - 1;
      const z = (d[i * 4 + 2] / 255) * 2 - 1;
      const len = Math.hypot(x, y, z) || 1;
      return [x / len, y / len, z / len];
    };
    const p = v(a);
    const q = v(b);
    const dot = Math.max(
      -1,
      Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])
    );
    deg[i] = (Math.acos(dot) * 180) / Math.PI;
  }
  return deg;
}

async function compareTexture(original, variant, role) {
  const o = await decode(original);
  const v0 = await sharp(variant).metadata();
  const identicalBytes = original.equals(variant);
  const v = await decode(variant, o.width, o.height);
  const sameSize = v0.width === o.width && v0.height === o.height;
  const exact = sameSize && o.data.equals(v.data);
  const row = {
    role,
    size: `${o.width}x${o.height}`,
    variantSize: `${v0.width}x${v0.height}`,
    bytesOriginal: original.length,
    bytesVariant: variant.length,
    identicalBytes,
    pixelsIdentical: exact,
  };
  if (!exact) {
    row.psnr = Number(psnr(o.data, v.data).toFixed(2));
    const lo = lum(o.data);
    const lv = lum(v.data);
    row.ssim = Number(ssim(lo, lv, o.width, o.height).toFixed(4));
    row.sharpness = Number(
      (
        gradient(lv, o.width, o.height) /
        Math.max(1e-9, gradient(lo, o.width, o.height))
      ).toFixed(3)
    );
    const err = new Float32Array(o.data.length / 4);
    for (let i = 0; i < err.length; i += 1)
      err[i] = Math.max(
        Math.abs(o.data[i * 4] - v.data[i * 4]),
        Math.abs(o.data[i * 4 + 1] - v.data[i * 4 + 1]),
        Math.abs(o.data[i * 4 + 2] - v.data[i * 4 + 2])
      );
    row.p99MaxChannelErr = percentile(err, 0.99);
    row.maxChannelErr = percentile(err, 1);
    if (role === 'normal') {
      const deg = angular(o.data, v.data);
      row.normalAngleMeanDeg = Number(
        (deg.reduce((a, b) => a + b, 0) / deg.length).toFixed(3)
      );
      row.normalAngleP99Deg = Number(percentile(deg, 0.99).toFixed(2));
    }
    // alpha
    let alphaDiff = 0;
    for (let i = 3; i < o.data.length; i += 4)
      alphaDiff = Math.max(alphaDiff, Math.abs(o.data[i] - v.data[i]));
    row.maxAlphaErr = alphaDiff;
  }
  return row;
}

/** Controle d'integrite structurelle d'une variante contre l'original. */
function integrity(originalBuf, variantBuf) {
  const a = readGlb(originalBuf).json;
  const b = readGlb(variantBuf).json;
  const issues = [];
  // Les index de vue de tampon sont renumerotes par la derivation : on les retire, puis on compare les OCTETS de geometrie.
  const noViews = (j) => {
    const c = JSON.parse(JSON.stringify(j));
    for (const m of c.meshes ?? [])
      for (const p of m.primitives)
        for (const e of Object.values(p.extensions ?? {})) delete e.bufferView;
    for (const x of c.accessors ?? []) delete x.bufferView;
    return c;
  };
  const na = noViews(a);
  const nb = noViews(b);
  for (const k of [
    'nodes',
    'scenes',
    'meshes',
    'accessors',
    'materials',
    'samplers',
    'animations',
    'skins',
  ])
    if (JSON.stringify(na[k] ?? null) !== JSON.stringify(nb[k] ?? null))
      issues.push(`${k} differe`);
  const geom = (buf) => {
    const { json, bin } = readGlb(buf);
    const ids = [];
    for (const x of json.accessors ?? [])
      if (x.bufferView !== undefined) ids.push(x.bufferView);
    for (const m of json.meshes ?? [])
      for (const p of m.primitives)
        for (const e of Object.values(p.extensions ?? {}))
          if (e.bufferView !== undefined) ids.push(e.bufferView);
    return createHash('sha256')
      .update(
        Buffer.concat(
          [...new Set(ids)]
            .sort((x, y) => x - y)
            .map((i) => sliceView(json, bin, i))
        )
      )
      .digest('hex');
  };
  const geometryBytesIdentical = geom(originalBuf) === geom(variantBuf);
  if (!geometryBytesIdentical) issues.push('octets de geometrie differents');
  // les accesseurs reposent sur des vues remappees : on compare leur nombre et leurs types, pas les index de vue
  const strip = (j) =>
    JSON.stringify((j.accessors ?? []).map(({ bufferView: _view, ...r }) => r));
  const accessorsSameShape = strip(a) === strip(b);
  const idx = (j) =>
    (j.textures ?? []).map((t) => ({
      sampler: t.sampler,
      webp: !!t.extensions?.[WEBP],
      hasSource: t.source !== undefined,
    }));
  const refs = [];
  for (const t of b.textures ?? []) {
    for (const s of [t.source, t.extensions?.[WEBP]?.source])
      if (s !== undefined && !(b.images ?? [])[s]) refs.push('image manquante');
  }
  const known = new Set([
    'KHR_draco_mesh_compression',
    'EXT_texture_webp',
    'KHR_texture_transform',
    'KHR_materials_specular',
  ]);
  for (const e of b.extensionsRequired ?? [])
    if (!known.has(e)) issues.push(`extension requise inconnue ${e}`);
  const transparency =
    JSON.stringify(
      (a.materials ?? []).map((m) => [
        m.alphaMode,
        m.alphaCutoff,
        m.doubleSided,
      ])
    ) ===
    JSON.stringify(
      (b.materials ?? []).map((m) => [
        m.alphaMode,
        m.alphaCutoff,
        m.doubleSided,
      ])
    );
  return {
    issues: [...issues, ...refs].filter(
      (x) => !/^accessors differe$/.test(x) || !accessorsSameShape
    ),
    nodes: (b.nodes ?? []).length,
    meshes: (b.meshes ?? []).length,
    materials: (b.materials ?? []).length,
    textures: (b.textures ?? []).length,
    images: (b.images ?? []).length,
    accessorsSameShape,
    geometryBytesIdentical,
    transparencyAndSidedness: transparency,
    textureTable: idx(b).length === idx(a).length,
    extensionsRequired: b.extensionsRequired ?? [],
  };
}

async function stageTextures() {
  const names = [
    'dedupe',
    'lossless',
    'webp-only',
    'webp-lossless',
    'half-color',
    'half-hq',
    'half-all',
  ];
  const all = {};
  for (const id of IDS) {
    const originalBuf = readFileSync(resolve(MODEL_DIR, `${id}.glb`));
    const original = usedTextures(originalBuf);
    all[id] = {};
    for (const name of names) {
      const file = resolve(VARIANT_DIR, `${id}.${name}.glb`);
      if (!existsSync(file)) continue;
      const buf = readFileSync(file);
      const variant = usedTextures(buf);
      const rows = [];
      for (const o of original) {
        const v = variant.find((x) => x.texture === o.texture);
        rows.push({
          texture: o.texture,
          ...(await compareTexture(o.bytes, v.bytes, o.role)),
        });
      }
      // agregat par role (plus mauvaise valeur par role)
      const byRole = {};
      for (const r of rows) {
        const g = (byRole[r.role] ??= {
          textures: 0,
          identical: 0,
          minPsnr: Infinity,
          minSsim: 1,
          maxP99: 0,
          maxNormalP99Deg: 0,
          minSharpness: 1,
        });
        g.textures += 1;
        if (r.pixelsIdentical) g.identical += 1;
        else {
          g.minPsnr = Math.min(g.minPsnr, r.psnr);
          g.minSsim = Math.min(g.minSsim, r.ssim);
          g.maxP99 = Math.max(g.maxP99, r.p99MaxChannelErr);
          g.minSharpness = Math.min(g.minSharpness, r.sharpness);
          if (r.normalAngleP99Deg !== undefined)
            g.maxNormalP99Deg = Math.max(
              g.maxNormalP99Deg,
              r.normalAngleP99Deg
            );
        }
      }
      for (const g of Object.values(byRole))
        if (g.minPsnr === Infinity) g.minPsnr = null;
      all[id][name] = {
        bytes: buf.length,
        integrity: integrity(originalBuf, buf),
        byRole,
        textures: rows,
      };
      console.log(
        id,
        name,
        buf.length,
        JSON.stringify(byRole),
        JSON.stringify(all[id][name].integrity.issues)
      );
    }
  }
  writeFileSync(
    resolve(EVIDENCE, 'qualify-textures.json'),
    JSON.stringify(all, null, 1)
  );
}

if (STAGE === 'textures') await stageTextures();
else if (STAGE === 'render') {
  const { runRender } =
    await import('./qualify-craft-texture-variants-render.mjs');
  await runRender({ args, flag, IDS, EVIDENCE, MODEL_DIR, VARIANT_DIR });
}
