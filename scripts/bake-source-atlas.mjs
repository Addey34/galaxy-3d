#!/usr/bin/env node
/* global Buffer, console, fetch, process */
/**
 * LA CARTE D'UN MODÈLE DE FORME, REPORTÉE DANS L'ATLAS DU MODÈLE LIVRÉ (2026-12-26).
 *
 *   node scripts/bake-source-atlas.mjs [--only arrokoth]
 *
 * Certaines cartes sont publiées dans les coordonnées de texture de LEUR maillage, pas en longitude et latitude : celle
 * d'Arrokoth (Porter et al. 2024) a une projection polaire par lobe. Le modèle livré est décimé et a son propre dépliage
 * (`unwrap-shape-model.mjs`). Chaque texel de l'atlas livré prend donc la valeur du point le plus proche du maillage source.
 *
 * La carte est un ALBÉDO mesuré : aucun éclairage à retirer. Là où la source n'a rien vu, elle porte une valeur constante ;
 * ces texels, et tout ce qui est hors des îles, reçoivent la moyenne du sol vu, sans détail inventé. La bande du haut est la
 * pastille que lit la sphère de repli (`core/modelUv.ts`). Seuls les CONTRASTES comptent : la luminosité est réglée ensuite
 * sur l'albédo géométrique publié (`pnpm textures:albedo`).
 *
 * Sortie : `.cache/small-body-maps/<corps>_atlas.png`, importée par `import-textures.mjs`.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache/small-body-maps');

const PORTER =
  'https://pdssbn.astro.umd.edu/holdings/pds4-nh_derived:arrokoth_shapemodel_porter2024-v1.0/';
const TARGETS = {
  arrokoth: {
    mesh: {
      file: 'arrokoth_porter_2024_v01.obj',
      url: `${PORTER}arrokoth_porter_2024_v01.obj`,
      sha256:
        'be05f22df9c985d4bcaa87d2b62a761c100aa02750433d3cf03dc0c5f529f3b5',
    },
    // Tableau FITS de 600 × 1 200 nombres à 32 bits ; l'étiquette dit « Bottom to Top » : la ligne 0 est v = 0.
    map: {
      file: 'albedo_arrokoth4_fp36h2_masked1.fits',
      url: `${PORTER}albedo_arrokoth4_fp36h2_masked1.fits`,
      sha256:
        '013c84b1ae333bff506527b4b1b60e3a8f1b619c6e287774b4939ccdb5a7cc39',
      width: 600,
      height: 1200,
      header: 2880,
    },
    model: 'arrokoth/arrokoth_shape__atlas_2k.glb',
    size: 1024,
  },
};

/** Luminance linéaire du point le plus clair : l'application remonte ensuite l'ensemble à l'albédo publié, sans écrêter. */
const BRIGHTEST = 0.9;
/** Même valeur que `ATLAS_CHART_TOP` (`core/modelUv.ts`). */
const CHART_TOP = 0.98;
/** Débord d'une île, en texels : ce que lisent le filtrage et les premiers niveaux réduits de la texture. */
const BLEED = 6;

async function source({ file, url, sha256 }) {
  const path = join(CACHE, file);
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(path);
  const found = createHash('sha256').update(bytes).digest('hex');
  if (found !== sha256)
    throw new Error(`${file} : empreinte ${found}, attendue ${sha256}`);
  return bytes;
}

/** Sommets (repère de l'application : `--z-up`, donc x, z, −y), coordonnées de carte et faces d'un OBJ. */
function readObj(bytes) {
  const pos = [];
  const uv = [];
  const faces = [];
  for (const line of bytes.toString('utf8').split('\n')) {
    const t = line.trim().split(/\s+/);
    if (t[0] === 'v') pos.push([Number(t[1]), Number(t[3]), -Number(t[2])]);
    else if (t[0] === 'vt') uv.push([Number(t[1]), Number(t[2])]);
    else if (t[0] === 'f')
      faces.push(
        t.slice(1, 4).map((c) => c.split('/').map((n) => Number(n) - 1))
      );
  }
  return { pos, uv, faces };
}

function readGlb(path) {
  const bytes = readFileSync(path);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const read = (index, Type, per) => {
    const accessor = gltf.accessors[index];
    const start =
      bytes.byteOffset +
      28 +
      jsonLength +
      (gltf.bufferViews[accessor.bufferView].byteOffset ?? 0);
    return new Type(
      bytes.buffer.slice(
        start,
        start + accessor.count * per * Type.BYTES_PER_ELEMENT
      )
    );
  };
  const { attributes, indices } = gltf.meshes[0].primitives[0];
  if (attributes.TEXCOORD_0 === undefined)
    throw new Error(`${path} : aucun atlas (unwrap-shape-model.mjs d'abord)`);
  return {
    pos: read(attributes.POSITION, Float32Array, 3),
    uv: read(attributes.TEXCOORD_0, Float32Array, 2),
    index: read(
      indices,
      gltf.accessors[indices].componentType === 5125
        ? Uint32Array
        : Uint16Array,
      1
    ),
  };
}

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Le point d'un triangle le plus proche de `p`, en coordonnées barycentriques, et sa distance au carré. */
function closest(p, [a, b, c]) {
  const ab = minus(b, a);
  const ac = minus(c, a);
  const ap = minus(p, a);
  const [d00, d01, d11, d20, d21] = [
    dot(ab, ab),
    dot(ab, ac),
    dot(ac, ac),
    dot(ap, ab),
    dot(ap, ac),
  ];
  const det = d00 * d11 - d01 * d01;
  let v = (d11 * d20 - d01 * d21) / det;
  let w = (d00 * d21 - d01 * d20) / det;
  if (!(v >= 0 && w >= 0 && v + w <= 1)) {
    // Hors du triangle : le meilleur point de ses trois côtés.
    let best = Infinity;
    const edge = (origin, along, set) => {
      const t = clamp(dot(minus(p, origin), along) / dot(along, along), 0, 1);
      const gap = minus(
        p,
        origin.map((x, k) => x + t * along[k])
      );
      const d = dot(gap, gap);
      if (d < best) {
        best = d;
        [v, w] = set(t);
      }
    };
    edge(a, ab, (t) => [t, 0]);
    edge(a, ac, (t) => [0, t]);
    edge(b, minus(c, b), (t) => [1 - t, t]);
    return { v, w, d: best };
  }
  const gap = minus(
    p,
    a.map((x, k) => x + v * ab[k] + w * ac[k])
  );
  return { v, w, d: dot(gap, gap) };
}

const only = process.argv.includes('--only')
  ? process.argv[process.argv.indexOf('--only') + 1]
  : null;
for (const [body, target] of Object.entries(TARGETS)) {
  if (only && only !== body) continue;
  const mesh = readObj(await source(target.mesh));
  const { width: W, height: H, header } = target.map;
  const raw = await source(target.map);
  const map = Float32Array.from({ length: W * H }, (_, i) =>
    raw.readFloatBE(header + 4 * i)
  );
  // La valeur du sol jamais vu est, de loin, la plus répandue du tableau.
  const counts = new Map();
  for (const value of map) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [unseen, times] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));
  if (times < 0.5 * map.length)
    throw new Error(`${body} : aucune valeur de remplissage évidente`);
  const isSeen = (value) => Math.abs(value - unseen) > 1e-6;
  const sample = (u, v) => {
    const x = clamp(u * W - 0.5, 0, W - 1);
    const y = clamp(v * H - 0.5, 0, H - 1);
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [x1, y1] = [Math.min(W - 1, x0 + 1), Math.min(H - 1, y0 + 1)];
    const at = (i, j) => map[j * W + i];
    // Un voisin jamais vu ne se mélange pas à un sol vu : le plus proche décide, les autres pèsent seulement s'ils sont du
    // même côté.
    const side = isSeen(at(x - x0 < 0.5 ? x0 : x1, y - y0 < 0.5 ? y0 : y1));
    let sum = 0;
    let weight = 0;
    for (const [i, j, k] of [
      [x0, y0, (1 - x + x0) * (1 - y + y0)],
      [x1, y0, (x - x0) * (1 - y + y0)],
      [x0, y1, (1 - x + x0) * (y - y0)],
      [x1, y1, (x - x0) * (y - y0)],
    ]) {
      if (isSeen(at(i, j)) !== side) continue;
      sum += k * at(i, j);
      weight += k;
    }
    return sum / weight;
  };
  const triangles = mesh.faces.map((face) => {
    const at = face.map(([p]) => mesh.pos[p]);
    const uv = face.map(([, t]) => mesh.uv[t]);
    const spread = [0, 1].map(
      (k) => Math.max(...uv.map((c) => c[k])) - Math.min(...uv.map((c) => c[k]))
    );
    return {
      at,
      uv,
      // Au col, un triangle relie les deux lobes, donc les deux moitiés de la carte : entre ses sommets, l'image n'est pas lui.
      corners: Math.max(...spread) > 0.1 ? uv.map((c) => sample(...c)) : null,
    };
  });
  // Grille régulière des triangles : on ne compare un point qu'à ceux de son voisinage.
  const cell = 0.4;
  const cells = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  for (const triangle of triangles) {
    const [lo, hi] = [Math.min, Math.max].map((f) =>
      [0, 1, 2].map((k) =>
        Math.floor(f(...triangle.at.map((p) => p[k])) / cell)
      )
    );
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const list = cells.get(key(x, y, z)) ?? [];
          list.push(triangle);
          cells.set(key(x, y, z), list);
        }
  }
  let farthest = 0;
  const albedoAt = (p) => {
    const c = p.map((x) => Math.floor(x / cell));
    let best = null;
    for (let x = c[0] - 1; x <= c[0] + 1; x++)
      for (let y = c[1] - 1; y <= c[1] + 1; y++)
        for (let z = c[2] - 1; z <= c[2] + 1; z++)
          for (const triangle of cells.get(key(x, y, z)) ?? []) {
            const hit = closest(p, triangle.at);
            if (!best || hit.d < best.d) best = { ...hit, triangle };
          }
    if (!best) throw new Error(`${body} : point sans maillage source à côté`);
    farthest = Math.max(farthest, best.d);
    const { v, w, triangle } = best;
    const u = 1 - v - w;
    if (triangle.corners)
      return (
        u * triangle.corners[0] +
        v * triangle.corners[1] +
        w * triangle.corners[2]
      );
    const [a, b, d] = triangle.uv;
    return sample(
      u * a[0] + v * b[0] + w * d[0],
      u * a[1] + v * b[1] + w * d[1]
    );
  };

  const N = target.size;
  const { pos, uv, index } = readGlb(
    join(ROOT, 'public/assets/models', target.model)
  );
  const values = new Float32Array(N * N).fill(NaN);
  for (let t = 0; t < index.length; t += 3) {
    const corner = [0, 1, 2].map((k) => {
      const i = index[t + k];
      return {
        x: uv[i * 2] * N - 0.5,
        y: (1 - uv[i * 2 + 1]) * N - 0.5,
        p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
      };
    });
    const [a, b, c] = corner;
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (!area) continue;
    const range = (k) => [
      Math.max(0, Math.ceil(Math.min(...corner.map((q) => q[k])))),
      Math.min(N - 1, Math.floor(Math.max(...corner.map((q) => q[k])))),
    ];
    const [y0, y1] = range('y');
    const [x0, x1] = range('x');
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const v = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / area;
        const w = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        values[y * N + x] = albedoAt(
          a.p.map((q, k) => q + v * (b.p[k] - q) + w * (c.p[k] - q))
        );
      }
  }
  // L'atlas donne à chaque texel à peu près la même aire : la moyenne n'a pas de poids.
  let sum = 0;
  let seen = 0;
  let covered = 0;
  let brightest = 0;
  for (const value of values) {
    if (Number.isNaN(value)) continue;
    covered++;
    if (!isSeen(value)) continue;
    seen++;
    sum += value;
    brightest = Math.max(brightest, value);
  }
  const mean = sum / seen;
  for (let i = 0; i < values.length; i++)
    if (!Number.isNaN(values[i]) && !isSeen(values[i])) values[i] = mean;
  let edge = values;
  for (let pass = 0; pass < BLEED; pass++) {
    const next = edge.slice();
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (!Number.isNaN(edge[y * N + x])) continue;
        let total = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const [i, j] = [x + dx, y + dy];
            if (i < 0 || j < 0 || i >= N || j >= N) continue;
            const value = edge[j * N + i];
            if (Number.isNaN(value)) continue;
            total += value;
            n++;
          }
        if (n) next[y * N + x] = total / n;
      }
    edge = next;
  }
  const swatch = Math.floor((1 - CHART_TOP) * N) - BLEED;
  const srgb = (linear) =>
    linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  const out = Uint8Array.from(edge, (value, i) =>
    Math.round(
      255 *
        srgb(
          ((Number.isNaN(value) || i < swatch * N ? mean : value) / brightest) *
            BRIGHTEST
        )
    )
  );
  const file = join(CACHE, `${body}_atlas.png`);
  await sharp(out, { raw: { width: N, height: N, channels: 1 } })
    .png()
    .toFile(file);
  console.log(
    `${body} : ${N} × ${N}, îles sur ${((100 * covered) / N ** 2).toFixed(1)} %, ${((100 * seen) / covered).toFixed(1)} % de la surface vue, ` +
      `albédo moyen ${mean.toFixed(4)}, point le plus clair ${(brightest / mean).toFixed(2)} fois la moyenne, ` +
      `au plus ${(Math.sqrt(farthest) * 1000).toFixed(0)} m entre les deux maillages`
  );
}
