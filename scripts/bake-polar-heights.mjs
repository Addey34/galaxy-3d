#!/usr/bin/env node
/* global console, process, fetch, Buffer */
/**
 * CUISEUR DE HAUTEURS POLAIRES, `pnpm polar:heights` (lot 10, 2026-12-30).
 *
 * Il lit les grilles polaires publiées de LOLA (PDS3, projection stéréographique polaire, 16 bits) et en écrit des tuiles de hauteurs dans la grille
 * de `src/core/polarGrid.ts`, celle des mosaïques polaires de NASA Trek. Rien n'est cuit à la construction du site.
 *
 * Mêmes règles que `bake-surface-height-tiles.mjs`, qui fait le reste du globe : le quantum, le rayon et le découpage se LISENT dans l'étiquette,
 * rien n'est inventé entre deux échantillons, le répertoire porte l'empreinte de son contenu. Deux différences :
 *  - une tuile porte une COURONNE d'un échantillon (`apron`) : la normale d'un bord se calcule sans attendre la tuile voisine ;
 *  - un niveau plus grossier que la source en lit la moyenne (réductions par deux), pas un échantillon sur huit, qui ferait scintiller les pentes.
 *
 * L'ORIENTATION EST PROUVÉE, pas supposée : le témoin de la recette (un cratère nommé par l'UAI) doit être un creux là où la grille le met, et ne
 * pas l'être dans les trois miroirs. Une carte retournée ne lèverait aucune erreur.
 *
 * `tone` : l'accord de tons entre l'image de la calotte et celle du globe, mesuré sur leurs tuiles de base et écrit dans le manifeste.
 *
 * Options : `--only <id>`, `--dry-run`. Les sources (460 Mo chacune) restent dans `.cache/polar-height/`.
 */
import { createHash } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  closeSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { bakeGlobeCap } from './polar-globe-cap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache', 'polar-height');
const TILE_CACHE = join(ROOT, '.cache', 'galaxy-data');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const dryRun = args.includes('--dry-run');

const { createServer } = await import('vite');
const loader = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': join(ROOT, 'src') } },
});
const polarGrid = await loader.ssrLoadModule('/src/core/polarGrid.ts');
const { polarTileNearestKm, polarTilePoint, serviceIndex, toPolarPlane } =
  polarGrid;
const { decodeHeightTile, heightMetresAt } = await loader.ssrLoadModule(
  '/src/core/heightTile.ts'
);
await loader.close();

/** Le texte d'une étiquette PDS3, gardé en cache. */
async function labelOf(url) {
  const file = join(CACHE, url.split('/').pop());
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`étiquette ${response.status} : ${url}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await response.text());
  }
  const text = readFileSync(file, 'utf8');
  if (!text.startsWith('PDS_VERSION_ID'))
    throw new Error(`pas une étiquette PDS3 : ${url}`);
  const value = (key) => {
    const found = text.match(
      new RegExp(
        `^\\s*${key}\\s*=\\s*"?([^"\\r\\n<]+?)"?\\s*(?:<[^>]*>)?\\s*$`,
        'm'
      )
    );
    if (!found) throw new Error(`${key} absent de l'étiquette ${url}`);
    return found[1].trim();
  };
  const read = {
    lines: Number(value('LINES')),
    samples: Number(value('LINE_SAMPLES')),
    scalingFactor: Number(value('SCALING_FACTOR')),
    referenceM: Number(value('OFFSET')),
    radiusKm: Number(value('A_AXIS_RADIUS')),
    metresPerPixel: Number(value('MAP_SCALE')),
    centreLatitude: Number(value('CENTER_LATITUDE')),
    centreLongitude: Number(value('CENTER_LONGITUDE')),
    lineOffset: Number(value('LINE_PROJECTION_OFFSET')),
    sampleOffset: Number(value('SAMPLE_PROJECTION_OFFSET')),
    start: value('START_TIME'),
    stop: value('STOP_TIME'),
    coordinateSystem: value('COORDINATE_SYSTEM_NAME'),
    type: value('SAMPLE_TYPE'),
    projection: value('MAP_PROJECTION_TYPE'),
  };
  if (
    read.projection !== 'POLAR STEREOGRAPHIC' ||
    read.type !== 'LSB_INTEGER' ||
    read.centreLongitude !== 0 ||
    Math.abs(read.centreLatitude) !== 90 ||
    read.lines !== read.samples ||
    read.lineOffset !== (read.lines - 1) / 2 ||
    read.sampleOffset !== read.lineOffset ||
    Math.abs(read.referenceM / 1000 - read.radiusKm) > 1e-6
  )
    throw new Error(`étiquette inattendue : ${url} ${JSON.stringify(read)}`);
  return read;
}

/** La grille entière en mémoire, et ses réductions par deux (moyenne de quatre pixels). */
async function sourceOf(url) {
  const label = await labelOf(url);
  const imageUrl = url.replace(/\.lbl$/, '.img');
  const file = join(CACHE, imageUrl.split('/').pop());
  const bytes = label.lines * label.samples * 2;
  if (!existsSync(file) || statSync(file).size !== bytes) {
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error(`${response.status} : ${imageUrl}`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
  }
  if (statSync(file).size !== bytes)
    throw new Error(
      `${file} : ${statSync(file).size} octets, attendu ${bytes}`
    );
  const buffer = Buffer.alloc(bytes);
  const handle = openSync(file, 'r');
  for (let at = 0; at < bytes;)
    at += readSync(handle, buffer, at, Math.min(1 << 28, bytes - at), at);
  closeSync(handle);
  const pyramid = [
    {
      size: label.lines,
      metres: label.metresPerPixel,
      values: new Int16Array(buffer.buffer, buffer.byteOffset, bytes / 2),
    },
  ];
  while (pyramid.at(-1).size > 512) {
    const { size, metres, values } = pyramid.at(-1);
    const half = size >> 1;
    const next = new Float32Array(half * half);
    for (let j = 0; j < half; j += 1)
      for (let i = 0; i < half; i += 1) {
        const at = 2 * j * size + 2 * i;
        next[j * half + i] =
          (values[at] +
            values[at + 1] +
            values[at + size] +
            values[at + size + 1]) /
          4;
      }
    pyramid.push({ size: half, metres: metres * 2, values: next });
    if (half % 2) break;
  }
  return { label, pyramid };
}

/** Valeur brute au point du plan (km), bilinéaire entre centres de pixels, dans la réduction voulue. */
function sampleAt({ size, metres, values }, x, y) {
  const s = Math.min(
    size - 1.000001,
    Math.max(0, (x * 1000) / metres + (size - 1) / 2)
  );
  const l = Math.min(
    size - 1.000001,
    Math.max(0, (size - 1) / 2 - (y * 1000) / metres)
  );
  const i = Math.floor(s);
  const j = Math.floor(l);
  const u = s - i;
  const v = l - j;
  const at = j * size + i;
  return (
    (values[at] * (1 - u) + values[at + 1] * u) * (1 - v) +
    (values[at + size] * (1 - u) + values[at + size + 1] * u) * v
  );
}

/** Lumière d'un octet sRGB. */
const linear = (byte) => {
  const v = byte / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** Les 2 x 2 tuiles de base d'une mosaïque, en lumière, gardées en cache. */
async function baseImage(set, name, template) {
  const { baseLevel } = set.grid;
  const side = 512;
  const out = new Float32Array(side * side);
  for (let row = 0; row < 2; row += 1)
    for (let column = 0; column < 2; column += 1) {
      const at = serviceIndex(set.grid, { level: baseLevel, row, column });
      const file = join(CACHE, `${set.id}-${name}-${row}-${column}`);
      if (!existsSync(file)) {
        const url = template
          .replace('{z}', at.level)
          .replace('{row}', at.row)
          .replace('{col}', at.column);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${response.status} : ${url}`);
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      }
      const { data, info } = await sharp(readFileSync(file))
        .flatten()
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let y = 0; y < 256; y += 1)
        for (let x = 0; x < 256; x += 1)
          out[(row * 256 + y) * side + column * 256 + x] = linear(
            data[(y * 256 + x) * info.channels]
          );
    }
  return out;
}

/** Le rapport local des deux mosaïques, en log2 sur 8 bits : 128 vaut 1, 32 pas par doublement. */
async function toneOf(set) {
  const { image, globe, imageRadiusKm, blurKm, size } = set.tone;
  const [own, other] = [
    await baseImage(set, 'image', image),
    await baseImage(set, 'globe', globe),
  ];
  const spanKm = (2 * set.grid.rootSpanKm) / 2 ** set.grid.baseLevel;
  const px = spanKm / 512;
  const reach = Math.ceil((3 * blurKm) / px);
  const bytes = Buffer.alloc(size * size);
  for (let j = 0; j < size; j += 1)
    for (let i = 0; i < size; i += 1) {
      const cx = ((i + 0.5) / size) * 512;
      const cy = ((j + 0.5) / size) * 512;
      let a = 0;
      let b = 0;
      let total = 0;
      for (
        let y = Math.max(0, Math.floor(cy - reach));
        y < Math.min(512, cy + reach);
        y += 1
      )
        for (
          let x = Math.max(0, Math.floor(cx - reach));
          x < Math.min(512, cx + reach);
          x += 1
        ) {
          if (Math.hypot(x + 0.5 - 256, y + 0.5 - 256) * px > imageRadiusKm)
            continue;
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) * px;
          const w = Math.exp(-(d * d) / (2 * blurKm * blurKm));
          a += w * own[y * 512 + x];
          b += w * other[y * 512 + x];
          total += w;
        }
      // Un plancher commun : deux noirs valent « pareil », jamais un rapport au hasard.
      const floor = 0.004 * total;
      const gain = total > 0 ? Math.log2((b + floor) / (a + floor)) : 1;
      bytes[j * size + i] = Math.max(
        0,
        Math.min(255, Math.round(128 + 32 * gain))
      );
    }
  return { size, spanKm, stepsPerOctave: 32, gains: bytes.toString('base64') };
}

function checkWitness(set, { pyramid, label }) {
  const { latitudeDeg, longitudeDeg, rimKm, depthM } = set.witness;
  const { x, y } = toPolarPlane(set.grid, latitudeDeg, longitudeDeg);
  const depthAt = (cx, cy) => {
    let rim = 0;
    for (let k = 0; k < 24; k += 1)
      rim +=
        sampleAt(
          pyramid[0],
          cx + rimKm * Math.cos((k * Math.PI) / 12),
          cy + rimKm * Math.sin((k * Math.PI) / 12)
        ) / 24;
    return (rim - sampleAt(pyramid[0], cx, cy)) * label.scalingFactor;
  };
  const here = depthAt(x, y);
  const mirrors = [depthAt(-x, y), depthAt(x, -y), depthAt(-x, -y)];
  console.log(
    `  témoin : creux de ${here.toFixed(0)} m ; miroirs ${mirrors.map((m) => m.toFixed(0)).join(', ')} m`
  );
  if (here < depthM || mirrors.some((m) => m >= depthM))
    throw new Error('le témoin ne prouve pas l’orientation de la grille');
}

function encodeTile({ level, row, column }, samples, quantum, valueAt) {
  const header = 32;
  const bytes = Buffer.alloc(header + samples * samples * 2);
  bytes.write('GXHT', 0, 'latin1');
  bytes.writeUInt16LE(1, 4);
  bytes.writeUInt16LE(header, 6);
  bytes.writeUInt16LE(level, 8);
  bytes.writeUInt16LE(row, 10);
  bytes.writeUInt16LE(column, 12);
  bytes.writeUInt16LE(samples, 14);
  bytes.writeDoubleLE(quantum, 16);
  bytes.writeDoubleLE(0, 24);
  for (let j = 0; j < samples; j += 1)
    for (let i = 0; i < samples; i += 1)
      bytes.writeInt16LE(valueAt(i, j), header + (j * samples + i) * 2);
  return bytes;
}

/** Écrit les tuiles sous leur empreinte et rend leur répertoire ; rien n'est écrit à blanc. */
function writeTiles(set, tiles) {
  const hash = createHash('sha256');
  for (const tile of tiles) hash.update(tile.path).update(tile.bytes);
  const name = hash.digest('hex').slice(0, 12);
  const directory = `assets/polar-heights/${set.id}/${name}`;
  const total = tiles.reduce((sum, tile) => sum + tile.bytes.length, 0);
  console.log(
    `${set.id} : ${tiles.length} tuiles, ${total} octets, ${directory}`
  );
  if (!dryRun) {
    const out = join(TILE_CACHE, directory);
    rmSync(dirname(out), { recursive: true, force: true });
    for (const tile of tiles) {
      const file = join(out, tile.path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, tile.bytes);
    }
    mkdirSync(join(ROOT, set.output), { recursive: true });
  }
  return directory;
}

const writeManifest = (set, manifest) =>
  writeFileSync(
    join(ROOT, set.output, 'manifest.json'),
    `${JSON.stringify(
      {
        $comment: 'Écrit par pnpm polar:heights. Ne pas éditer à la main.',
        id: set.id,
        body: set.body,
        ...manifest,
      },
      null,
      2
    )}\n`
  );

/** Une calotte dont le relief, et l'image s'il le faut, viennent de cartes du globe entier (`polar-globe-cap.mjs`). */
async function globeSet(set) {
  const samples = set.intervals + 3;
  const cap = await bakeGlobeCap(set, {
    ...polarGrid,
    decodeHeightTile,
    heightMetresAt,
  });
  const heights = cap.heightTiles.map(({ index, value }) => ({
    path: `${index.level}/${index.row}/${index.column}.hgt`,
    bytes: encodeTile(index, samples, cap.quantum, value),
  }));
  const directory = writeTiles(set, [...heights, ...cap.imageTiles]);
  const [minimum, maximum] = cap.range();
  console.log(
    `  ${cap.imageTiles.length} images${cap.pixelM ? ` à ${cap.pixelM.toFixed(1)} m` : ''}, relief ${minimum} à ${maximum} m, pas ${cap.levels.at(-1).stepM} m`
  );
  if (dryRun) return;
  writeManifest(set, {
    directory,
    tileOrigin: set.tileOrigin,
    grid: cap.grid,
    intervals: set.intervals,
    segments: set.segments,
    apron: 1,
    quantumMetres: cap.quantum,
    minElevationMetres: minimum,
    maxElevationMetres: maximum,
    levels: cap.levels,
    tiles: heights.length,
    bytes: heights.reduce((sum, tile) => sum + tile.bytes.length, 0),
    ...(cap.imageTiles.length > 0 && {
      images: {
        finest: set.imageLevel,
        outerKm: cap.outerKm,
        tiles: cap.imageBytes.length,
        bytes: cap.imageBytes.reduce((a, b) => a + b, 0),
        // Un poids par tuile, du niveau 1 au plus fin, ligne par ligne : `check-asset-origin.mjs` les confronte à l'origine.
        sizes: cap.imageBytes.join(' '),
      },
    }),
  });
}

const recipe = JSON.parse(
  readFileSync(join(ROOT, 'scripts/polar-height-targets.json'), 'utf8')
);
for (const set of recipe.sets) {
  if (only && set.id !== only) continue;
  if (set.relief) {
    await globeSet(set);
    continue;
  }
  const { grid, intervals } = set;
  const samples = intervals + 3;
  const tiles = [];
  const levels = [];
  let quantum = null;
  let min = Infinity;
  let max = -Infinity;
  const labels = [];
  for (const entry of set.sources) {
    const source = await sourceOf(entry.label);
    labels.push(source.label);
    checkWitness(set, source);
    if (Math.abs(source.label.radiusKm - grid.radiusKm) > 1e-9)
      throw new Error('rayon de la source et de la grille différents');
    quantum ??= source.label.scalingFactor;
    if (source.label.scalingFactor !== quantum)
      throw new Error('deux quanta dans une même calotte');
    for (const { from, to, withinKm } of entry.levels)
      for (let level = from; level <= to; level += 1) {
        const stepM = (grid.rootSpanKm * 1000) / 2 ** level / intervals;
        // La réduction la plus grossière qui reste au moins aussi fine que le pas.
        const image =
          source.pyramid.filter((p) => p.metres <= stepM * 1.05).at(-1) ??
          source.pyramid[0];
        const side = Math.max(1, 2 ** (level - grid.baseLevel + 1));
        let count = 0;
        for (let row = 0; row < side; row += 1)
          for (let column = 0; column < side; column += 1) {
            const index = { level, row, column };
            if (polarTileNearestKm(grid, index) >= withinKm) continue;
            const bytes = encodeTile(index, samples, quantum, (i, j) => {
              const p = polarTilePoint(
                grid,
                index,
                (i - 1) / intervals,
                (j - 1) / intervals
              );
              const value = Math.round(sampleAt(image, p.x, p.y));
              if (value < min) min = value;
              if (value > max) max = value;
              return value;
            });
            tiles.push({ path: `${level}/${row}/${column}.hgt`, bytes });
            count += 1;
          }
        levels.push({
          level,
          withinKm,
          sourceProductId: entry.id,
          stepM: Number(stepM.toFixed(2)),
        });
        console.log(
          `  niveau ${level} : ${count} tuiles, pas de ${stepM.toFixed(1)} m`
        );
      }
  }
  const directory = writeTiles(set, tiles);
  if (dryRun) continue;
  const total = tiles.reduce((sum, tile) => sum + tile.bytes.length, 0);
  const tone = await toneOf(set);
  writeManifest(set, {
    directory,
    tileOrigin: set.tileOrigin,
    grid,
    intervals,
    apron: 1,
    quantumMetres: quantum,
    coordinateSystem: labels[0].coordinateSystem,
    minElevationMetres: min * quantum,
    maxElevationMetres: max * quantum,
    acquired: {
      from: labels.map((l) => l.start).sort()[0],
      to: labels
        .map((l) => l.stop)
        .sort()
        .at(-1),
    },
    levels,
    tone,
    tiles: tiles.length,
    bytes: total,
  });
}
