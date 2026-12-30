/* global console, fetch, Buffer */
/**
 * UNE CALOTTE TIRÉE DES CARTES DU GLOBE ENTIER (lot 11, 2026-12-30). Le relief y est toujours reporté sur la grille de `src/core/polarGrid.ts`.
 * L'image : celle que son éditeur publie déjà en projection polaire quand c'est la même mosaïque, au moins aussi fine (`grid` de la recette, rien
 * n'est cuit) ; sinon la mosaïque que Galaxy montre, reportée elle aussi (`imageLevel`). Aucun détail neuf dans ce cas : ce qui change, c'est qu'un
 * carreau reste carré au pôle au lieu de s'y pincer. Même image donc même luminosité : il n'y a pas d'accord de tons à mesurer.
 *
 * Près du pôle, un pixel de la calotte couvre beaucoup de colonnes de la carte : il en lit la MOYENNE, un seul point choisi au hasard y ferait
 * scintiller l'image. Employé par `bake-polar-heights.mjs` pour une recette qui porte `relief`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readTiffTags } from './geotiff-grid.mjs';
import {
  fillHoles,
  projectedEquirectangularGrid,
  readInt16Strips,
} from './height-sources.mjs';
import { openBase } from './region-base.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache', 'polar-height');
const MOST_COLUMNS = 24;
const CONCURRENT = 12;

const inBatches = async (items, work) => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: CONCURRENT }, async () => {
      for (let item = queue.pop(); item; item = queue.pop()) await work(item);
    })
  );
};

/**
 * Une bande de carte autour d'un pôle. `at(lat, lon, widthDeg, out)` : moyenne sur `widthDeg` de longitude, bilinéaire, la dernière ligne avant le
 * pôle étant ramenée vers sa propre moyenne (au pôle exact, toutes les longitudes sont le même point).
 */
function band({ data, channels, width, height, north, perDegree }) {
  const step = 1 / perDegree;
  const edgeMean = (row) => {
    const sum = new Array(channels).fill(0);
    for (let x = 0; x < width; x += 1)
      for (let c = 0; c < channels; c += 1)
        sum[c] += data[(row * width + x) * channels + c] / width;
    return sum;
  };
  const poleRow = north > 89.999 ? 0 : height - 1;
  const poleMean = edgeMean(poleRow);
  return (lat, lon, widthDeg, out) => {
    const count = Math.max(
      1,
      Math.min(MOST_COLUMNS, Math.round(widthDeg * perDegree))
    );
    const y = Math.min(
      height - 1,
      Math.max(0, (north - lat) * perDegree - 0.5)
    );
    const y0 = Math.min(height - 2, Math.floor(y));
    const fy = y - y0;
    out.fill(0);
    for (let k = 0; k < count; k += 1) {
      const at = lon + ((k + 0.5) / count - 0.5) * widthDeg;
      let x = (((at % 360) + 360) % 360) * perDegree - 0.5;
      if (x < 0) x += width;
      const x0 = Math.floor(x) % width;
      const x1 = (x0 + 1) % width;
      const fx = x - Math.floor(x);
      for (let c = 0; c < channels; c += 1)
        out[c] +=
          ((data[(y0 * width + x0) * channels + c] * (1 - fx) +
            data[(y0 * width + x1) * channels + c] * fx) *
            (1 - fy) +
            (data[((y0 + 1) * width + x0) * channels + c] * (1 - fx) +
              data[((y0 + 1) * width + x1) * channels + c] * fx) *
              fy) /
          count;
    }
    const toPole = (90 - Math.abs(lat)) / (step / 2);
    if (toPole < 1)
      for (let c = 0; c < channels; c += 1)
        out[c] = out[c] * toPole + poleMean[c] * (1 - toPole);
  };
}

/** La mosaïque du globe au niveau le plus fin, de `reachDeg` au pôle. Les colonnes partent de la longitude 0. */
async function imageBand(body, south, reachDeg) {
  const { base, readTile } = await openBase(body);
  const level = base.maxLevel;
  const px = base.matrix.tileSizePx;
  const columns = base.matrix.columnsAtLevelZero * 2 ** level;
  const lines = base.matrix.rowsAtLevelZero * 2 ** level;
  const perDegree = (columns * px) / 360;
  const rows = Math.ceil((reachDeg * perDegree) / px);
  const first = south ? lines - rows : 0;
  const width = columns * px;
  const data = Buffer.alloc(width * rows * px * 3);
  let done = 0;
  await inBatches(
    Array.from({ length: rows * columns }, (_, i) => ({
      row: first + Math.floor(i / columns),
      column: i % columns,
    })),
    async ({ row, column }) => {
      const tile = await readTile({ level, row, column });
      const c = tile.info.channels;
      // La grille du globe commence à 180° Ouest.
      const left = ((column + columns / 2) % columns) * px;
      for (let y = 0; y < px; y += 1)
        for (let x = 0; x < px; x += 1) {
          const from = (y * px + x) * c;
          const to = (((row - first) * px + y) * width + left + x) * 3;
          for (let k = 0; k < 3; k += 1)
            data[to + k] = tile.data[from + (c < 3 ? 0 : k)];
        }
      done += 1;
      if (done % 512 === 0)
        console.log(`  image : ${done}/${rows * columns} tuiles lues`);
    }
  );
  return {
    base,
    perDegree,
    at: band({
      data,
      channels: 3,
      width,
      height: rows * px,
      north: south ? -90 + (rows * px) / perDegree : 90,
      perDegree,
    }),
  };
}

/** Le relief que le globe montre : ses propres tuiles, la plus fine qui existe en chaque point. */
async function ownRelief(body, decodeHeightTile, heightMetresAt) {
  const manifest = JSON.parse(
    readFileSync(
      join(ROOT, `public/assets/height-tiles/${body}/manifest.json`),
      'utf8'
    )
  );
  const homes = [join(ROOT, 'public'), join(ROOT, '.cache', 'galaxy-data')];
  const levels = [...new Set(manifest.coverage.map((c) => c.level))].sort(
    (a, b) => b - a
  );
  const steps = manifest.format.samples - 1;
  const cache = new Map();
  const tileOf = (level, row, column) => {
    const key = `${level}/${row}/${column}`;
    if (!cache.has(key)) {
      const file = homes
        .map((home) => join(home, manifest.directory, `${key}.hgt`))
        .find(existsSync);
      const bytes = file && readFileSync(file);
      cache.set(
        key,
        bytes
          ? decodeHeightTile(
              bytes.buffer.slice(
                bytes.byteOffset,
                bytes.byteOffset + bytes.byteLength
              ),
              { level, row, column }
            )
          : null
      );
    }
    return cache.get(key);
  };
  const read = (lat, lon) => {
    const east = (((lon + 180) % 360) + 360) % 360;
    for (const level of levels) {
      const span = 180 / 2 ** level;
      const column = Math.min(2 ** (level + 1) - 1, Math.floor(east / span));
      const row = Math.min(2 ** level - 1, Math.floor((90 - lat) / span));
      const tile = tileOf(level, row, column);
      if (!tile) continue;
      const x = (east / span - column) * steps;
      const y = ((90 - lat) / span - row) * steps;
      const i = Math.min(steps - 1, Math.floor(x));
      const j = Math.min(steps - 1, Math.floor(y));
      const u = x - i;
      const v = y - j;
      return (
        (heightMetresAt(tile, i, j) * (1 - u) +
          heightMetresAt(tile, i + 1, j) * u) *
          (1 - v) +
        (heightMetresAt(tile, i, j + 1) * (1 - u) +
          heightMetresAt(tile, i + 1, j + 1) * u) *
          v
      );
    }
    throw new Error(`${body} : aucune hauteur à ${lat}, ${lon}`);
  };
  const finest = 2 ** levels.at(-1) * (steps / 180);
  return {
    radiusKm: manifest.datumRadiusKm,
    perDegree: finest,
    quantum: manifest.quantumMetres,
    source: manifest.coverage.find((c) => c.global).sourceProductId,
    at(lat, lon, widthDeg) {
      const count = Math.max(
        1,
        Math.min(MOST_COLUMNS, Math.round(widthDeg * finest))
      );
      let sum = 0;
      for (let k = 0; k < count; k += 1)
        sum += read(lat, lon + ((k + 0.5) / count - 0.5) * widthDeg);
      return sum / count;
    },
  };
}

const withOneValue = (reader) => {
  const out = [0];
  return (lat, lon, widthDeg) => {
    reader(lat, lon, widthDeg, out);
    return out[0];
  };
};

/** La grille publiée elle-même (GeoTIFF projeté), plus fine que les tuiles générales du globe. */
function tiffRelief(file) {
  const bytes = readFileSync(join(ROOT, '.cache/surface-heights', file));
  const grid = projectedEquirectangularGrid(readTiffTags(bytes), file);
  const raw = readInt16Strips(bytes, grid, file);
  const samples = new Float32Array(raw.length);
  const missing = new Uint8Array(raw.length);
  for (let k = 0; k < raw.length; k += 1)
    if (grid.noData !== undefined && raw[k] === grid.noData) missing[k] = 1;
    else samples[k] = raw[k] * grid.quantumMetres;
  fillHoles(samples, missing, grid.width, grid.height);
  const shift = Math.round(
    ((((-grid.westDeg % 360) + 360) % 360) / 360) * grid.width
  );
  const data = new Float32Array(samples.length);
  for (let y = 0; y < grid.height; y += 1)
    for (let x = 0; x < grid.width; x += 1)
      data[y * grid.width + x] =
        samples[y * grid.width + ((x + shift) % grid.width)];
  const one = (north) =>
    withOneValue(
      band({
        data: north
          ? data.subarray(0, (data.length >> 2) * 1)
          : data.subarray(data.length - (data.length >> 2)),
        channels: 1,
        width: grid.width,
        height: grid.height / 4,
        north: north ? 90 : -45,
        perDegree: grid.pixelsPerDegree,
      })
    );
  const [north, south] = [one(true), one(false)];
  return {
    radiusKm: grid.radiusKm,
    perDegree: grid.pixelsPerDegree,
    quantum: grid.quantumMetres,
    source: file,
    at: (lat, lon, w) => (lat > 0 ? north : south)(lat, lon, w),
  };
}

/** Les deux feuilles MEGDR d'un hémisphère (0-180 E, 180-360 E), lues seulement près du pôle. */
async function megdrRelief({ directory, sheets, radiusKm, perDegree }, south) {
  const rows = perDegree * 24;
  const half = perDegree * 180;
  const lines = perDegree * 90;
  const data = new Float32Array(rows * half * 2);
  await Promise.all(
    sheets.map(async (sheet, k) => {
      const from = south ? (lines - rows) * half * 2 : 0;
      const file = join(CACHE, `${sheet}-${south ? 'south' : 'north'}-${rows}`);
      const label = await (await fetch(`${directory}${sheet}.lbl`)).text();
      for (const expected of [
        `LINES                        = ${lines}`,
        `LINE_SAMPLES                 = ${half}`,
        'SAMPLE_TYPE                  = MSB_INTEGER',
        `OFFSET                       = ${radiusKm * 1000}`,
        'SCALING_FACTOR               = 1',
        `WESTERNMOST_LONGITUDE        = ${k * 180}.0`,
      ])
        if (!label.includes(expected))
          throw new Error(`${sheet} : l'étiquette ne dit pas « ${expected} »`);
      if (!existsSync(file)) {
        const response = await fetch(`${directory}${sheet}.img`, {
          headers: { range: `bytes=${from}-${from + rows * half * 2 - 1}` },
        });
        if (response.status !== 206)
          throw new Error(`${sheet} : HTTP ${response.status}`);
        mkdirSync(CACHE, { recursive: true });
        writeFileSync(file, Buffer.from(await response.arrayBuffer()));
      }
      const bytes = readFileSync(file);
      for (let y = 0; y < rows; y += 1)
        for (let x = 0; x < half; x += 1)
          data[y * half * 2 + k * half + x] = bytes.readInt16BE(
            (y * half + x) * 2
          );
    })
  );
  return {
    radiusKm,
    perDegree,
    quantum: 1,
    source: sheets.join(' + '),
    at: withOneValue(
      band({
        data,
        channels: 1,
        width: half * 2,
        height: rows,
        north: south ? -66 : 90,
        perDegree,
      })
    ),
  };
}

/** Les tuiles d'une calotte, et ce que le manifeste en dit. */
export async function bakeGlobeCap(set, core) {
  const { fromPolarPlane, polarTileNearestKm } = core;
  const south = set.pole === 'south';
  const relief = await (set.relief.projectedGeoTiff
    ? tiffRelief(set.relief.projectedGeoTiff)
    : set.relief.megdr
      ? megdrRelief(set.relief.megdr, south)
      : ownRelief(set.body, core.decodeHeightTile, core.heightMetresAt));
  const degPerKm = 180 / (Math.PI * relief.radiusKm);
  /** Largeur en longitude de `km` au sol, à cette distance du pôle. */
  const lonWidth = (km, x, y) =>
    Math.min(360, (km / Math.max(1e-6, Math.hypot(x, y))) * (180 / Math.PI));
  let grid = set.grid && {
    pole: set.pole,
    radiusKm: relief.radiusKm,
    ...set.grid,
  };
  let pixelKm = 0;
  let outerKm = 0;
  const images = [];
  const tiles = [];
  if (!grid) {
    const image = await imageBand(set.body, south, set.reachDeg);
    // Le pixel de la calotte est celui de la mosaïque : ni détail perdu, ni pixel inventé.
    pixelKm = 1 / degPerKm / image.perDegree;
    grid = {
      pole: set.pole,
      radiusKm: relief.radiusKm,
      rootSpanKm: Number((pixelKm * 256 * 2 ** set.imageLevel).toFixed(6)),
      baseLevel: 1,
    };
    outerKm = Number(((set.outer * grid.rootSpanKm) / 2).toFixed(3));
    if (outerKm * degPerKm * 1.01 > set.reachDeg)
      throw new Error(`${set.id} : la bande lue est trop étroite`);
    // L'image, au plus fin puis réduite de moitié en moitié
    const side = 256 * 2 ** set.imageLevel;
    const raster = Buffer.alloc(side * side * 3);
    const rgb = [0, 0, 0];
    for (let j = 0; j < side; j += 1)
      for (let i = 0; i < side; i += 1) {
        let x = (i + 0.5 - side / 2) * pixelKm;
        let y = (side / 2 - j - 0.5) * pixelKm;
        // Hors du disque dessiné, la dernière couleur se prolonge : la réduction du bord n'y mêle pas de noir.
        const far = Math.hypot(x, y) / outerKm;
        if (far > 1) {
          x /= far;
          y /= far;
        }
        const p = fromPolarPlane(grid, x, y);
        image.at(p.latitudeDeg, p.longitudeDeg, lonWidth(pixelKm, x, y), rgb);
        const at = (j * side + i) * 3;
        for (let k = 0; k < 3; k += 1) raster[at + k] = Math.round(rgb[k]);
      }
    for (let level = 1; level <= set.imageLevel; level += 1) {
      const count = 2 ** level;
      const size = 256 * count;
      const whole =
        size === side
          ? raster
          : await sharp(raster, {
              raw: { width: side, height: side, channels: 3 },
            })
              .resize(size, size, { kernel: 'cubic' })
              .raw()
              .toBuffer();
      for (let row = 0; row < count; row += 1)
        for (let column = 0; column < count; column += 1) {
          if (polarTileNearestKm(grid, { level, row, column }) >= outerKm)
            continue;
          const bytes = await sharp(whole, {
            raw: { width: size, height: size, channels: 3 },
          })
            .extract({
              left: column * 256,
              top: row * 256,
              width: 256,
              height: 256,
            })
            .jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' })
            .toBuffer();
          images.push(bytes.length);
          tiles.push({ path: `${level}/${row}/${column}.jpg`, bytes });
        }
    }
  }

  // ── les hauteurs : la grille de nœuds la plus fine, puis ses moitiés, lissées [1 2 1]
  // Le relief couvre les 2 x 2 tuiles de base ; `k` compte les divisions depuis la tuile unique qui les porte.
  const coarsest = grid.baseLevel - 1;
  const spanKm = grid.rootSpanKm / 2 ** coarsest;
  const finest = set.heightLevel - coarsest;
  const { intervals } = set;
  const margin = 2 ** (finest + 2);
  const nodes = intervals * 2 ** finest;
  const stepKm = spanKm / nodes;
  let width = nodes + 1 + 2 * margin;
  let edge = margin;
  let heights = new Float32Array(width * width);
  for (let j = 0; j < width; j += 1)
    for (let i = 0; i < width; i += 1) {
      const x = (i - margin - nodes / 2) * stepKm;
      const y = (nodes / 2 + margin - j) * stepKm;
      const p = fromPolarPlane(grid, x, y);
      heights[j * width + i] = relief.at(
        p.latitudeDeg,
        p.longitudeDeg,
        lonWidth(stepKm, x, y)
      );
    }
  const heightTiles = [];
  const levels = [];
  let min = Infinity;
  let max = -Infinity;
  for (let k = finest; k >= 0; k -= 1) {
    const level = k + coarsest;
    const count = 2 ** k;
    const [from, across, inset] = [heights, width, edge];
    for (let row = 0; row < count; row += 1)
      for (let column = 0; column < count; column += 1)
        heightTiles.push({
          index: { level, row, column },
          /** `i`, `j` : rang dans la tuile, couronne comprise. */
          value(i, j) {
            const line = inset + row * intervals + j - 1;
            const v = Math.round(
              from[line * across + inset + column * intervals + i - 1] /
                relief.quantum
            );
            if (v < min) min = v;
            if (v > max) max = v;
            return v;
          },
        });
    levels.unshift({
      level,
      withinKm: Math.ceil(spanKm),
      sourceProductId: relief.source,
      stepM: Number(((spanKm * 1000) / count / intervals).toFixed(2)),
    });
    if (k === 0) break;
    const nextEdge = edge / 2;
    const nextWidth = (nodes >> (finest - k + 1)) + 1 + 2 * nextEdge;
    const next = new Float32Array(nextWidth * nextWidth);
    const clamp = (v) => Math.min(width - 1, Math.max(0, v));
    for (let j = 0; j < nextWidth; j += 1)
      for (let i = 0; i < nextWidth; i += 1) {
        let sum = 0;
        for (const [dj, wj] of [
          [-1, 1],
          [0, 2],
          [1, 1],
        ])
          for (const [di, wi] of [
            [-1, 1],
            [0, 2],
            [1, 1],
          ])
            sum +=
              wi * wj * heights[clamp(2 * j + dj) * width + clamp(2 * i + di)];
        next[j * nextWidth + i] = sum / 16;
      }
    heights = next;
    width = nextWidth;
    edge = nextEdge;
  }
  return {
    grid,
    outerKm,
    imageTiles: tiles,
    imageBytes: images,
    heightTiles,
    levels,
    quantum: relief.quantum,
    range: () => [min * relief.quantum, max * relief.quantum],
    pixelM: pixelKm * 1000,
  };
}
