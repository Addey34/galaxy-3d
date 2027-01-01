/* global console, process, fetch, Buffer, URL */
/**
 * LE CUISEUR DES MOSAIQUES EN TUILES (lot 66) : lit un fichier d'imagerie publie (GeoTIFF equirectangulaire
 * en une bande), le ROULE si sa carte est centree sur 180 degres, et ecrit une pyramide de tuiles
 * JPEG sur la matrice 2 x 1 que lit le moteur d'imagerie (`core/tilePyramid.ts`, niveau, LIGNE,
 * colonne). Cibles dans `scripts/imagery-tile-targets.json`, jamais ici.
 *
 *   node scripts/bake-imagery-tiles.mjs [--only <id>] [--dry-run]
 *
 * Ecrit les tuiles dans `.cache/galaxy-data/assets/imagery/<id>/<hachage>/default/galaxy-eq2x1/<z>/<ligne>/<colonne>.jpg`
 * (a televerser sur le service de donnees, cf. `services/galaxy-data/README.md`) et le manifeste
 * dans `public/assets/imagery/<id>/manifest.json`, qui nomme le repertoire hache : televerser les
 * tuiles AVANT de livrer un manifeste ou une fiche qui les nomme. Le chemin `default/galaxy-eq2x1/`
 * imite le WMTS RESTful, pour que la fiche et ses gardes restent celles d'un service WMTS.
 *
 * REGION JAMAIS VUE (`neverSeen: true` dans la recette) : ce qu'aucune image ne couvre (nuit polaire d'un survol) est peint
 * de la teinte moyenne du sol vu, comme dans la texture du globe (`scripts/lib/never-seen.mjs`), au lieu du noir.
 *
 * MODE REGION (`region: true` dans la recette) : voir `bakeRegion` ; une source PDS3 flottante qui
 * ne couvre qu'une emprise, des tuiles seulement la ou tout est valide ; avec `fillFromBase`, les tuiles a cheval sont
 * completees par la carte generale (`resampleFilledTile`) et leur part d'image est ecrite a l'inventaire (`share`) ; avec
 * `fillFromBase.region`, par la region plus large ou cette image plus fine est posee (Apollo a 50 cm dans Apollo a 5 m).
 *
 * La source est telechargee une fois dans `.cache/imagery-bake/`, sa taille CONFRONTEE a la recette
 * (un fichier remplace chez l'editeur ne se cuit pas en silence) et son SHA-256 ecrit au manifeste.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readTiffTags } from './geotiff-grid.mjs';
import {
  cropPadding,
  fillMissingLean,
  readFloat32Strips,
} from './icy-sources.mjs';
import { meanSeenTone, neverSeenMask, paintMask } from './lib/never-seen.mjs';
import {
  photometryStats,
  regionExtent,
  resampleFilledTile,
  resampleTile,
} from './pds-region.mjs';
import { openBase } from './region-base.mjs';
import { regionProbes } from './region-probes.mjs';
import { fetchRegionSource, loadRegionSource } from './region-source.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RECIPE = join(ROOT, 'scripts', 'imagery-tile-targets.json');
const SOURCE_CACHE = join(ROOT, '.cache', 'imagery-bake');
const TILE_OUT = join(ROOT, '.cache', 'galaxy-data', 'assets', 'imagery');
const MANIFEST_OUT = join(ROOT, 'public', 'assets', 'imagery');
const TILE_PATH = 'default/galaxy-eq2x1';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const DRY_RUN = args.includes('--dry-run');

const recipe = JSON.parse(readFileSync(RECIPE, 'utf8'));
const ids = Object.keys(recipe.targets).filter((id) => !only || id === only);
if (ids.length === 0) {
  console.error(`aucune cible${only ? ` nommee ${only}` : ''}`);
  process.exit(1);
}

async function download(url, bytes, name) {
  mkdirSync(SOURCE_CACHE, { recursive: true });
  const file = join(SOURCE_CACHE, name ?? basename(new URL(url).pathname));
  if (existsSync(file) && statSync(file).size === bytes) return file;
  console.log(`telechargement ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  const body = Buffer.from(await response.arrayBuffer());
  if (body.length !== bytes)
    throw new Error(
      `${url} : ${body.length} octets, la recette en attend ${bytes}`
    );
  writeFileSync(file, body);
  return file;
}

/** Roule la carte d'une demi-largeur : la colonne 0 de la source est a 0 degre, pas a -180. */
function rollHalf(raw, width, height, channels) {
  const half = (width / 2) * channels;
  const stride = width * channels;
  const out = Buffer.allocUnsafe(raw.length);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw.copy(out, row, row + half, row + stride);
    raw.copy(out, row + half, row, row + half);
  }
  return out;
}

/** Largeur a laquelle la region jamais vue est reperee : celle du plus haut palier de la texture du globe. */
const NEVER_SEEN_WIDTH = 8192;
const NEVER_SEEN_MARGIN_PX = 2;

/** Peint la region jamais vue de la teinte moyenne du sol vu ; rend ce que le manifeste en dit. */
async function flattenNeverSeen(id, raw, width, height, channels) {
  const w = NEVER_SEEN_WIDTH;
  const h = w / 2;
  let small = sharp(raw, {
    raw: { width, height, channels },
    limitInputPixels: false,
  }).resize(w, h, { fit: 'fill' });
  if (channels === 1) small = small.extractChannel(0);
  const reduced = await small.raw().toBuffer();
  const { mask, share, regions } = neverSeenMask(
    reduced,
    w,
    h,
    channels,
    NEVER_SEEN_MARGIN_PX
  );
  if (regions === 0)
    throw new Error(`${id} : neverSeen, mais aucune region sans donnee`);
  const tone = meanSeenTone(reduced, mask, w, h, channels);
  paintMask(raw, width, height, channels, { mask, width: w, height: h }, tone);
  return { seenShare: Number((1 - share).toFixed(4)), tone };
}

/**
 * UNE SOURCE FLOTTANTE EN 8 BITS (GAL-ICY-WORLDS-001, mosaïque d'Encelade de Schenk et McKinnon 2024) : GeoTIFF
 * flottant 32 bits non compressé, dont `paddingRows` premières lignes sont du remplissage (valeur absente). Un
 * étirement LINÉAIRE entre deux percentiles déclarés de la source, lus sur les octets et écrits au manifeste ;
 * les échantillons absents valent 0 (noir : « sans donnée », comme `measure-tile-gain`). Rend un tampon d'octets
 * `width x height` et l'étirement employé.
 */
function floatSourceToBytes(file, convert) {
  const bytes = readFileSync(file);
  const tags = readTiffTags(bytes);
  const width = tags.get(256)[0];
  const fullHeight = tags.get(257)[0];
  if (tags.get(258)[0] !== 32 || (tags.get(339) ?? [1])[0] !== 3)
    throw new Error(`${file} : pas un GeoTIFF flottant 32 bits`);
  const grid = {
    fullWidth: width,
    fullHeight,
    width,
    height: fullHeight - convert.paddingRows - (convert.paddingBottomRows ?? 0),
    paddingRows: convert.paddingRows,
    paddingBottomRows: convert.paddingBottomRows ?? 0,
    paddingColumns: 0,
    stripOffsets: tags.get(273),
    stripByteCounts: tags.get(279),
    rowsPerStrip: (tags.get(278) ?? [fullHeight])[0],
  };
  const values = cropPadding(
    readFloat32Strips(bytes, grid, file),
    grid,
    (v) => v < -1e30
  );
  // Percentiles sur un échantillon régulier (un sur 16 : 8 millions de valeurs, stable au millième).
  const sample = [];
  for (let k = 0; k < values.length; k += 16)
    if (values[k] >= -1e30) sample.push(values[k]);
  sample.sort((a, b) => a - b);
  const at = (q) =>
    sample[Math.min(sample.length - 1, Math.floor(q * sample.length))];
  const low = at(convert.lowPercentile / 100);
  const high = at(convert.highPercentile / 100);
  const out = Buffer.alloc(values.length);
  let absent = 0;
  for (let k = 0; k < values.length; k += 1) {
    if (values[k] < -1e30) {
      absent += 1;
      continue;
    }
    const t = (values[k] - low) / (high - low);
    out[k] = Math.max(1, Math.min(255, Math.round(1 + 254 * t)));
  }
  return {
    raw: out,
    width: grid.width,
    height: grid.height,
    stretch: {
      kind: 'linear',
      lowPercentile: convert.lowPercentile,
      highPercentile: convert.highPercentile,
      lowValue: low,
      highValue: high,
      absentSamples: absent,
      note: 'octet = 1 + 254 x (valeur − bas) / (haut − bas), borné à 1…255 ; 0 = sans donnée',
    },
  };
}

/**
 * Une PETITE lacune (échantillons à 0) prend un fond lisse tendu entre ses bords, aucun détail ajouté (Titan : un coin de 0,02 % de la
 * sphère). Une seule bande. Au-delà de 1 %, ce n'est plus une lacune mais une région jamais vue (`neverSeen`) : refusé.
 */
function fillGaps(id, raw, { width, height, channels }) {
  if (channels !== 1) throw new Error(`${id} : fillGaps, une bande attendue`);
  // Des boucles et des constructeurs, jamais `TypedArray.from` : 265 millions d'échantillons y font tomber Node.
  const measured = new Uint8Array(raw.length);
  for (let k = 0; k < raw.length; k += 1) measured[k] = raw[k] === 0 ? 0 : 1;
  let area = 0;
  let missing = 0;
  for (let y = 0; y < height; y += 1) {
    const w = Math.cos((0.5 - (y + 0.5) / height) * Math.PI);
    let holes = 0;
    for (let x = 0; x < width; x += 1) holes += 1 - measured[y * width + x];
    area += w * width;
    missing += w * holes;
  }
  const share = missing / area;
  if (!(share > 0 && share < 0.01))
    throw new Error(`${id} : fillGaps, part absente ${share}`);
  const values = new Float32Array(raw);
  fillMissingLean(values, measured, width, height);
  for (let k = 0; k < raw.length; k += 1)
    if (!measured[k]) raw[k] = Math.max(1, Math.round(values[k]));
  return { areaShare: Number(share.toFixed(6)) };
}

async function bake(id, target) {
  const { source, tileSizePx, maxLevel, jpegQuality } = target;
  // Le demi-tour exige une largeur paire ; une source deja a l'orientation de l'application (Charon,
  // Triton) n'est pas roulee et peut avoir n'importe quelle largeur.
  if (target.centerLongitude === 180 && source.width % 2 !== 0)
    throw new Error(
      `${id} : largeur impaire, impossible de la rouler d'une demi-largeur`
    );
  const file = await download(source.url, source.bytes, source.file);
  const sourceSha256 = createHash('sha256')
    .update(readFileSync(file))
    .digest('hex');

  // Une source flottante est convertie d'abord (`source.convert`) : la recette dit la taille de la grille UTILE.
  const converted = source.convert
    ? floatSourceToBytes(file, source.convert)
    : null;
  const meta = converted
    ? { width: converted.width, height: converted.height, channels: 1 }
    : await sharp(file, { limitInputPixels: false }).metadata();
  if (
    meta.width !== source.width ||
    meta.height !== source.height ||
    meta.channels !== source.channels
  )
    throw new Error(
      `${id} : la source mesure ${meta.width}x${meta.height}x${meta.channels}, ` +
        `la recette ${source.width}x${source.height}x${source.channels}`
    );

  // Une bande (niveaux de gris) ou trois (couleur) ; aucune autre. Une image a UNE bande sort de
  // sharp en TROIS canaux des qu'elle est brute (piege mesure au lot 61) : on garde alors la
  // premiere (`extractChannel(0)`), apres le controle `channels` ci-dessus.
  const ch = source.channels;
  if (ch !== 1 && ch !== 3)
    throw new Error(`${id} : ${ch} bandes, 1 ou 3 attendues`);
  const only = (pipeline) => (ch === 1 ? pipeline.extractChannel(0) : pipeline);
  let raw = converted
    ? converted.raw
    : await only(sharp(file, { limitInputPixels: false }))
        .raw()
        .toBuffer();
  if (raw.length !== source.width * source.height * ch)
    throw new Error(
      `${id} : ${raw.length} octets lus pour ${source.width * source.height * ch} attendus`
    );
  if (target.centerLongitude === 180)
    raw = rollHalf(raw, source.width, source.height, ch);

  const neverSeen = target.neverSeen
    ? await flattenNeverSeen(id, raw, source.width, source.height, ch)
    : null;

  const filledGaps = target.fillGaps ? fillGaps(id, raw, source) : null;

  const staging = join(TILE_OUT, id, '.baking');
  rmSync(staging, { recursive: true, force: true });
  const hash = createHash('sha256');
  let tileCount = 0;
  let totalBytes = 0;

  for (let level = 0; level <= maxLevel; level++) {
    const columns = 2 ** (level + 1);
    const rows = 2 ** level;
    const width = tileSizePx * columns;
    const height = tileSizePx * rows;
    // Chaque niveau est reduit (ou, au plus fin, etire) DEPUIS la source entiere, jamais du niveau
    // precedent : un niveau ne porte pas l'erreur de ceux qu'il surmonte.
    const levelInput = sharp(raw, {
      raw: { width: source.width, height: source.height, channels: ch },
      limitInputPixels: false,
    });
    const levelBuffer = await only(
      levelInput.resize(width, height, { fit: 'fill' })
    )
      .raw()
      .toBuffer();
    if (levelBuffer.length !== width * height * ch)
      throw new Error(
        `${id} niveau ${level} : ${levelBuffer.length} octets pour ${width * height * ch} attendus`
      );

    const jobs = [];
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) jobs.push([row, column]);

    for (let i = 0; i < jobs.length; i += 64) {
      const batch = await Promise.all(
        jobs.slice(i, i + 64).map(async ([row, column]) => {
          const line = tileSizePx * ch;
          const tile = Buffer.allocUnsafe(line * tileSizePx);
          for (let y = 0; y < tileSizePx; y++) {
            const start =
              ((row * tileSizePx + y) * width + column * tileSizePx) * ch;
            levelBuffer.copy(tile, y * line, start, start + line);
          }
          const jpeg = await sharp(tile, {
            raw: { width: tileSizePx, height: tileSizePx, channels: ch },
          })
            .jpeg({ quality: jpegQuality, mozjpeg: true })
            .toBuffer();
          return { row, column, jpeg };
        })
      );
      for (const { row, column, jpeg } of batch) {
        const rel = `${TILE_PATH}/${level}/${row}/${column}.jpg`;
        if (!DRY_RUN) {
          const path = join(staging, rel);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, jpeg);
        }
        hash.update(rel).update(jpeg);
        tileCount++;
        totalBytes += jpeg.length;
      }
    }
    console.log(`${id} niveau ${level} : ${jobs.length} tuiles`);
  }

  const digest = hash.digest('hex').slice(0, 12);
  const manifest = {
    id,
    body: target.body,
    source: {
      url: source.url,
      bytes: source.bytes,
      sha256: sourceSha256,
      width: source.width,
      height: source.height,
      channels: ch,
      centerLongitude: target.centerLongitude ?? 0,
      ...(converted ? { stretch: converted.stretch } : {}),
    },
    ...(neverSeen ? { neverSeen } : {}),
    ...(filledGaps ? { filledGaps } : {}),
    matrix: { columnsAtLevelZero: 2, rowsAtLevelZero: 1, tileSizePx },
    maxLevel,
    format: 'image/jpeg',
    jpegQuality,
    path: TILE_PATH,
    hash: digest,
    tileCount,
    totalBytes,
  };

  if (DRY_RUN) {
    console.log(JSON.stringify(manifest, null, 2));
    return;
  }
  const final = join(TILE_OUT, id, digest);
  rmSync(final, { recursive: true, force: true });
  renameSync(staging, final);
  mkdirSync(join(MANIFEST_OUT, id), { recursive: true });
  writeFileSync(
    join(MANIFEST_OUT, id, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  console.log(
    `${id} : ${tileCount} tuiles, ${totalBytes} octets, hachage ${digest} -> ${final}`
  );
  // Les repertoires d'une cuisson precedente restent (un visiteur peut tenir l'ancien manifeste) :
  // ils se retirent a la main une fois le nouveau livre.
  const others = readdirSync(join(TILE_OUT, id)).filter((d) => d !== digest);
  if (others.length)
    console.log(
      `anciennes cuissons a retirer plus tard : ${others.join(', ')}`
    );
}

/** L'emprise des tuiles du premier niveau écrit. */
function tileExtent(objects) {
  const all = objects.map(({ path }) =>
    /(\d+)\/(\d+)\/(\d+)\.jpg$/.exec(path).slice(1).map(Number)
  );
  const level = Math.min(...all.map((t) => t[0]));
  const deg = 180 / 2 ** level;
  const rows = all.filter((t) => t[0] === level).map((t) => t[1]);
  const columns = all.filter((t) => t[0] === level).map((t) => t[2]);
  return [
    -180 + Math.min(...columns) * deg,
    90 - (Math.max(...rows) + 1) * deg,
    -180 + (Math.max(...columns) + 1) * deg,
    90 - Math.min(...rows) * deg,
  ];
}

/** La carte générale autour d'une région ; `fillFromBase.limit` garde une tuile complétée hors de la région voisine. */
async function openFill(target, src) {
  const { base, sampler } = await openBase(
    target.body,
    target.fillFromBase.region
  );
  const { lonEast, latSouth } = regionExtent(src);
  const margin = 180 / 2 ** Math.min(...target.levels);
  const around = {
    // La matrice s'arrête à l'antiméridien (Libya Linea, Cilix) : au-delà, aucune tuile à lire.
    west: Math.max(-180, src.lonWest - margin),
    east: Math.min(180, lonEast + margin),
    south: Math.max(-90, latSouth - margin),
    north: Math.min(90, src.latTop + margin),
  };
  const limit = { ...around, ...(target.fillFromBase.limit ?? {}) };
  // Posée dans une région : on ne lit que ses tuiles sous la fenêtre, leurs voisines peuvent manquer.
  const read = target.fillFromBase.region
    ? {
        west: limit.west + 1e-7,
        east: limit.east - 1e-7,
        south: limit.south + 1e-7,
        north: limit.north - 1e-7,
      }
    : around;
  return {
    base,
    colour: target.body !== 'moon',
    // Posée dans une région : le moteur demande TOUTES les tuiles du rectangle, aucune ne peut manquer.
    complete: Boolean(target.fillFromBase.region),
    rectangle: target.fillFromBase.region ? read : null,
    // Le bord est EXCLU de la lecture : 180° y désignerait la colonne d'après la dernière.
    colourAt: await sampler({
      ...read,
      east: Math.min(180 - 1e-6, read.east),
    }),
    allows(level, row, column) {
      const deg = 180 / 2 ** level;
      return (
        -180 + column * deg >= limit.west - 1e-9 &&
        -180 + (column + 1) * deg <= limit.east + 1e-9 &&
        90 - row * deg <= limit.north + 1e-9 &&
        90 - (row + 1) * deg >= limit.south - 1e-9
      );
    },
  };
}

async function bakeRegion(id, target) {
  const { source, tileSizePx, levels, jpegQuality, dnPerUnit } = target;
  const file = await fetchRegionSource(source, SOURCE_CACHE);
  const src = await loadRegionSource(file, source);
  if (src.sha256 !== source.sha256)
    throw new Error(
      `${id} : SHA-256 ${src.sha256}, la recette attend ${source.sha256}`
    );
  const staging = join(TILE_OUT, id, '.baking');
  rmSync(staging, { recursive: true, force: true });
  const hash = createHash('sha256');
  const perLevel = {};
  const objects = [];
  let tileCount = 0;
  let totalBytes = 0;
  const { lonEast, latSouth } = regionExtent(src);
  const fill = target.fillFromBase ? await openFill(target, src) : null;
  const over = fill?.rectangle ?? {
    west: src.lonWest,
    east: lonEast,
    south: latSouth,
    north: src.latTop,
  };
  for (const level of levels) {
    const tileDeg = 180 / 2 ** level;
    const column0 = Math.floor((over.west + 180) / tileDeg);
    const column1 = Math.floor((over.east + 180) / tileDeg);
    const row0 = Math.floor((90 - over.north) / tileDeg);
    const row1 = Math.floor((90 - over.south) / tileDeg);
    perLevel[level] = { written: 0, skipped: 0 };
    for (let row = row0; row <= row1; row++)
      for (let column = column0; column <= column1; column++) {
        const at = [src, level, row, column, tileSizePx, dnPerUnit];
        const gray = resampleTile(...at);
        const filled =
          !gray && fill?.allows(level, row, column)
            ? resampleFilledTile(...at, fill.colourAt, fill.complete)
            : null;
        if (!gray && !filled) {
          perLevel[level].skipped += 1;
          continue;
        }
        let image = sharp(gray ?? filled.data, {
          raw: {
            width: tileSizePx,
            height: tileSizePx,
            channels: gray ? 1 : 3,
          },
        });
        if (filled && !fill.colour) image = image.extractChannel(0);
        const jpeg = await image
          .jpeg({ quality: jpegQuality, mozjpeg: true })
          .toBuffer();
        const rel = `${TILE_PATH}/${level}/${row}/${column}.jpg`;
        if (!DRY_RUN) {
          const path = join(staging, rel);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, jpeg);
        }
        hash.update(rel).update(jpeg);
        objects.push({
          path: rel,
          bytes: jpeg.length,
          sha256: createHash('sha256').update(jpeg).digest('hex'),
          // Absent : tuile entièrement montrée par l'image.
          ...(filled ? { share: Number(filled.share.toFixed(3)) } : {}),
        });
        if (filled) perLevel[level].filled = (perLevel[level].filled ?? 0) + 1;
        perLevel[level].written += 1;
        tileCount++;
        totalBytes += jpeg.length;
      }
    console.log(`${id} niveau ${level} : ${JSON.stringify(perLevel[level])}`);
  }
  const digest = hash.digest('hex').slice(0, 12);
  const halfLon = 0.5 / src.pixelsPerDegreeLon;
  const halfLat = 0.5 / src.pixelsPerDegree;
  // Le moteur ne demande une tuile à la région que si elle est TOUT ENTIÈRE dans son emprise : avec des tuiles complétées, l'emprise est
  // celle des tuiles du premier niveau, pas celle de l'image.
  const bbox = fill
    ? tileExtent(objects)
    : [
        src.lonWest - halfLon,
        latSouth - halfLat,
        lonEast + halfLon,
        src.latTop + halfLat,
      ];
  const manifest = {
    id,
    body: target.body,
    source: {
      url: source.url,
      bytes: src.bytes,
      sha256: src.sha256,
      // Largeur et hauteur de la grille CUITE : le produit entier, ou la fenêtre de la recette.
      width: src.width,
      height: src.height,
      channels: 1,
      format:
        {
          'murray-ctx-zip':
            'GeoTIFF 8 bits non compresse, dans un ZIP (Murray Lab)',
          'hirise-ortho-cog': 'GeoTIFF 8 bits a tuiles (USGS, HiRISE)',
        }[source.format] ??
        src.sampleFormat ??
        'PDS3 PC_REAL 32 bits',
      productId: src.label.productId,
      productVersion: src.label.version,
      productCreated: src.label.created,
      ...(src.productWidth
        ? { productWidth: src.productWidth, productHeight: src.productHeight }
        : {}),
      ...(source.window ? { window: source.window } : {}),
      ...(source.rows ? { rows: source.rows } : {}),
      ...(source.quad ? { quad: source.quad } : {}),
      ...(source.stretch ? { stretch: source.stretch } : {}),
      ...(src.inset
        ? {
            inset: {
              url: source.inset.url,
              bytes: src.inset.bytes,
              sha256: src.inset.sha256,
              productId: src.inset.label.productId,
              pixelsPerDegree: src.inset.pixelsPerDegree,
              stretch: source.inset.stretch,
            },
          }
        : {}),
      pixelsPerDegree: src.pixelsPerDegree,
      standardParallel: src.label.standardParallel,
      centerLongitude: src.label.centerLongitude,
      radiusKm: src.radiusKm,
      georeferenceDeviationDeg: src.deviations,
    },
    region: {
      bbox,
      // Les niveaux DEMANDÉS par la recette, puis ceux où au moins une tuile est écrite (une fenêtre
      // plus petite que la tuile d'un niveau n'en écrit aucune à ce niveau).
      levels,
      writtenLevels: levels.filter((l) => perLevel[l].written > 0),
      ...(fill
        ? { fill: { base: fill.base.id, level: fill.base.maxLevel } }
        : {}),
      dnPerUnit,
      toneMatch: target.toneMatch,
      photometry: photometryStats(src, dnPerUnit),
      tilesPerLevel: perLevel,
      probes: regionProbes(objects, bbox),
      ...(target.provenance ? { provenance: target.provenance } : {}),
    },
    matrix: { columnsAtLevelZero: 2, rowsAtLevelZero: 1, tileSizePx },
    minLevel: Math.min(...levels.filter((l) => perLevel[l].written > 0)),
    maxLevel: Math.max(...levels.filter((l) => perLevel[l].written > 0)),
    format: 'image/jpeg',
    jpegQuality,
    path: TILE_PATH,
    hash: digest,
    tileCount,
    totalBytes,
  };
  if (DRY_RUN) {
    console.log(JSON.stringify(manifest, null, 2));
    return;
  }
  const final = join(TILE_OUT, id, digest);
  rmSync(final, { recursive: true, force: true });
  renameSync(staging, final);
  // Un jeu `pending` n'est PAS livré : manifeste et inventaire des objets restent à côté de sa fiche
  // (`scripts/pending-publication/<id>/`), hors de ce que l'application charge et de `public/`.
  const manifestDir = target.pending
    ? join(ROOT, 'scripts', 'pending-publication', id)
    : join(MANIFEST_OUT, id);
  mkdirSync(manifestDir, { recursive: true });
  writeFileSync(
    join(manifestDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}
`
  );
  // L'inventaire des objets à publier (chemin, octets, SHA-256) est écrit pour TOUTE région, livrée ou en
  // attente : c'est ce que lisent la vérification après téléversement et les scénarios navigateur.
  const inventoryDir = join(ROOT, 'scripts', 'pending-publication', id);
  mkdirSync(inventoryDir, { recursive: true });
  writeFileSync(
    join(inventoryDir, 'objects.json'),
    `${JSON.stringify({ id, hash: digest, root: `assets/imagery/${id}/${digest}`, count: objects.length, totalBytes, objects }, null, 1)}
`
  );
  console.log(
    `${id} : ${tileCount} tuiles, ${totalBytes} octets, hachage ${digest} -> ${final}`
  );
}

for (const id of ids) {
  const target = recipe.targets[id];
  if (target.region) await bakeRegion(id, target);
  else await bake(id, target);
}
