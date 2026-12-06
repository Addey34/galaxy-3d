#!/usr/bin/env node
/* global console, process, Buffer */
/**
 * GAL-SURFACE-DEPTH-001 (préparation, rien n'est publié) : de la mosaïque USGS à une pyramide de tuiles
 * CANDIDATE, avec les preuves chiffrées qui décident de l'utilité du palier tuilé.
 *
 *   node scripts/prep/fetch-sources.mjs                         # sources dans .cache/surface-depth-001/src
 *   node scripts/prep/depth-pipeline.mjs --body io [--max-level 5] [--quality 85] [--no-tiles] [--validate]
 *
 * Pour un corps : (1) ANALYSE de la source (taille, trous = pixels à zéro, orientation contre la texture
 * livrée : décalage de longitude et miroir testés, jamais devinés) ; (2) CUISSON d'une pyramide 2 x 1 de
 * tuiles JPEG de 256 px, mêmes règles que `scripts/bake-imagery-tiles.mjs` (chaque niveau est réduit depuis
 * la source entière), écrite sous `.cache/surface-depth-001/tiles/<id>/<hachage>/` (jamais dans le dépôt) ;
 * (3) COMPARAISON texture globale livrée contre tuiles : corrélation, rapport de luminosité linéaire pondérée
 * par cos(latitude) (le gain d'affichage de `measure-tile-gain.mjs`), netteté (énergie du laplacien), et
 * l'information NEUVE du niveau le plus fin (résidu du niveau n contre le niveau n-1 étiré) ; (4) BUDGETS
 * d'octets, de requêtes et de mémoire ; (5) FICHE de tuiles candidate (`fiches/<id>.json`, validée par le
 * schéma Zod avec `--validate`). Rapport : `.cache/surface-depth-001/report-<body>.json`.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SOURCES, WORK } from './fetch-sources.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TILE_PATH = 'default/galaxy-eq2x1';
const TILE = 256;

/** Une entrée par corps : tout ce qui est lu à la source (pages Astropedia, étiquettes PDS3, OPUS, index PDS), daté du 2026-12-06. */
const TARGETS = {
  io: {
    id: 'io-galileossi-voyager-clrmerge-1km',
    texture: 'public/assets/textures/io/io_surface_8k.jpg',
    title:
      'Io Galileo SSI / Voyager color merged global mosaic, 1 km (Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km)',
    mission: 'Voyager 1, Voyager 2, Galileo',
    instrument: 'ISS (Voyager) and Solid State Imaging (Galileo)',
    interval: ['1979-01-10T08:37:23Z', '2001-10-16T19:23:18Z'],
    intervalBasis:
      'derive-acquisition-envelope.mjs, index PDS vg1_vg2-j-iss-2-edr-v3.0 (16 volumes) et go-j_jsa-ssi-2-redr-v1.0 (7 volumes), cible IO',
    page: 'https://astrogeology.usgs.gov/search/map/io_galileo_ssi_voyager_color_merged_global_mosaic_1km',
    producer:
      'USGS Astrogeology Science Center; Galileo SSI and Voyager Imaging Science Teams',
    effectiveResolution: 'varies-gap-filled',
  },
  rhea: {
    id: 'rhea-cassini-voyager-global-417m',
    texture: 'public/assets/textures/rhea/rhea_surface_8k.jpg',
    title:
      'Rhea Cassini - Voyager global mosaic, 417 m (Rhea_Cassini_Voyager_mosaic_global_417m)',
    mission: 'Cassini-Huygens, Voyager 1, Voyager 2',
    instrument: 'Imaging Science Subsystem (Cassini) and ISS (Voyager)',
    interval: ['1980-08-27T00:38:57Z', '2017-05-02T05:28:36Z'],
    intervalBasis:
      'OPUS (opus.pds-rings.seti.org) : Cassini ISS RHEA 2004-02-06 a 2017-05-02 (5 914 observations) et Voyager ISS RHEA 1980-08-27 a 1981-08-25 (233)',
    page: 'https://astrogeology.usgs.gov/search/map/rhea_cassini_voyager_global_mosaic_417m',
    producer:
      'NASA/JPL-Caltech/Space Science Institute, Cassini ISS Team; NASA Voyager Imaging Team',
  },
  iapetus: {
    id: 'iapetus-cassini-voyager-global-803m',
    texture: 'public/assets/textures/iapetus/iapetus_surface_4k.jpg',
    title:
      'Iapetus Cassini - Voyager global mosaic, 803 m (Iapetus_Cassini_Voyager_mosaic_global_783m)',
    mission: 'Cassini-Huygens, Voyager 1, Voyager 2',
    instrument: 'Imaging Science Subsystem (Cassini) and ISS (Voyager)',
    interval: ['1980-11-06T23:18:09Z', '2017-05-30T14:24:48Z'],
    intervalBasis:
      'OPUS : Cassini ISS IAPETUS 2004-02-06 a 2017-05-30 (6 815) et Voyager ISS IAPETUS 1980-11-06 a 1981-08-23 (151)',
    page: 'https://astrogeology.usgs.gov/search/map/iapetus_cassini_voyager_global_mosaic_803m',
    producer:
      'NASA/JPL-Caltech/Space Science Institute, Cassini Team; NASA Voyager Imaging Team',
  },
  tethys: {
    id: 'tethys-cassini-global-293m',
    texture: 'public/assets/textures/tethys/tethys_surface_8k.jpg',
    title:
      'Tethys Cassini global mosaic, 293 m (Tethys_Cassini_mosaic_global_293m)',
    mission: 'Cassini-Huygens',
    instrument: 'Imaging Science Subsystem (ISS)',
    interval: ['2004-02-16T20:24:06Z', '2017-04-13T05:41:57Z'],
    intervalBasis:
      'OPUS : Cassini ISS TETHYS 2004-02-16 a 2017-04-13 (3 796 observations) ; la fiche USGS ne nomme que Cassini',
    page: 'https://astrogeology.usgs.gov/search/map/tethys_cassini_global_mosaic_293m',
    producer: 'NASA/JPL-Caltech/Space Science Institute, Cassini ISS Team',
  },
};

// --- petits outils -----------------------------------------------------------------------------------------
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const SRGB = Float64Array.from({ length: 256 }, (_, c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});

/** Octets 1 ou 3 bandes vers une luminance 8 bits (Rec. 709 sur les valeurs codées, suffisant pour comparer). */
function toGray(raw, ch) {
  if (ch === 1) return raw;
  const out = Buffer.allocUnsafe(raw.length / 3);
  for (let i = 0, k = 0; i < out.length; i++, k += 3)
    out[i] = (0.2126 * raw[k] + 0.7152 * raw[k + 1] + 0.0722 * raw[k + 2]) | 0;
  return out;
}

/** Luminance LINEAIRE moyenne pondérée par cos(latitude), pixels exactement noirs écartés (comme measure-tile-gain). */
function linearMean(gray, w, h) {
  let sum = 0;
  let weight = 0;
  let black = 0;
  for (let y = 0; y < h; y++) {
    const cw = Math.cos(((y + 0.5) / h - 0.5) * Math.PI);
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x];
      if (v === 0) {
        black += cw;
        continue;
      }
      sum += SRGB[v] * cw;
      weight += cw;
    }
  }
  return { mean: sum / weight, blackShare: black / (black + weight) };
}

function pearson(a, b) {
  const n = a.length;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  const ma = sa / n;
  const mb = sb / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - ma;
    const db = b[i] - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  return sab / Math.sqrt(saa * sbb);
}

/** Energie du laplacien a 4 voisins sur la bande 25 a 75 % des lignes (hors poles, ou les pixels sont etires). */
function laplacianEnergy(gray, w, h) {
  let sum = 0;
  let n = 0;
  for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l =
        4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      sum += l * l;
      n++;
    }
  return sum / n;
}

/** Decale chaque ligne de `shift` colonnes (vers la gauche) ; miroir horizontal facultatif AVANT le decalage. */
function transformRows(raw, w, h, ch, shift, mirror) {
  const out = Buffer.allocUnsafe(raw.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sx = (x + shift) % w;
      if (mirror) sx = w - 1 - sx;
      raw.copy(
        out,
        (y * w + x) * ch,
        (y * w + sx) * ch,
        (y * w + sx) * ch + ch
      );
    }
  }
  return out;
}

async function grayAt(input, width, height) {
  return sharp(input.data, {
    raw: { width: input.width, height: input.height, channels: input.channels },
    limitInputPixels: false,
  })
    .resize(width, height, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
}

// --- corps ---------------------------------------------------------------------------------------------------
async function main() {
  const JPEG_QUALITY = Number(arg('quality', 85));
  const suffix = JPEG_QUALITY === 85 ? '' : `-q${JPEG_QUALITY}`;
  const body = arg('body');
  const target = TARGETS[body];
  if (!target)
    throw new Error(`--body parmi ${Object.keys(TARGETS).join(', ')}`);
  const stem = SOURCES[body];
  const srcFile = join(WORK, 'src', `${stem}.tif`);
  if (!existsSync(srcFile))
    throw new Error(
      `${srcFile} absent : node scripts/prep/fetch-sources.mjs --only ${body}`
    );
  const label = readFileSync(join(WORK, 'src', `${stem}_pds3.lbl`), 'latin1');
  const labelNumber = (key) =>
    Number(new RegExp(`${key}\\s*=\\s*([0-9.]+)`).exec(label)?.[1]);
  const report = {
    body,
    id: target.id,
    generated: new Date().toISOString().slice(0, 10),
  };

  // 1. Source ---------------------------------------------------------------------------------------------------
  const meta = await sharp(srcFile, { limitInputPixels: false }).metadata();
  const ch = meta.channels;
  // Piège connu : une source à UNE bande sort de sharp en trois canaux (extractChannel(0)).
  const rawPipe = sharp(srcFile, { limitInputPixels: false });
  const raw = await (ch === 1 ? rawPipe.extractChannel(0) : rawPipe)
    .raw()
    .toBuffer();
  if (raw.length !== meta.width * meta.height * ch)
    throw new Error('octets lus != largeur x hauteur x bandes');
  const W = meta.width;
  const H = meta.height;
  report.source = {
    file: `${stem}.tif`,
    width: W,
    height: H,
    channels: ch,
    labelLineSamples: labelNumber('LINE_SAMPLES'),
    labelLines: labelNumber('LINES'),
    metersPerPixel: labelNumber('MAP_SCALE'),
    pixelsPerDegreeLabel: labelNumber('MAP_RESOLUTION'),
    pixelsPerDegreeMeasured: W / 360,
    projection: /MAP_PROJECTION_TYPE\s*=\s*(\S+)/.exec(label)?.[1],
    positiveLongitude: /POSITIVE_LONGITUDE_DIRECTION\s*=\s*(\S+)/.exec(
      label
    )?.[1],
    labelCenterLongitude: labelNumber('CENTER_LONGITUDE'),
  };
  if (report.source.labelLineSamples !== W)
    throw new Error(
      `étiquette ${report.source.labelLineSamples} px, fichier ${W} px`
    );
  const srcGray = toGray(raw, ch);
  const srcLinear = linearMean(srcGray, W, H);
  report.source.noDataShare = srcLinear.blackShare;

  // 2. Orientation contre la texture livrée ---------------------------------------------------------------------
  const tex = await sharp(join(ROOT, target.texture))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const texImg = {
    data: tex.data,
    width: tex.info.width,
    height: tex.info.height,
    channels: tex.info.channels,
  };
  const texGrayFull = toGray(tex.data, tex.info.channels);
  const COARSE = [512, 256];
  const texCoarse = await grayAt(texImg, ...COARSE);
  const srcCoarse = await grayAt(
    { data: raw, width: W, height: H, channels: ch },
    ...COARSE
  );
  const flipped = (g, w, h) => {
    const o = Buffer.allocUnsafe(g.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) o[y * w + x] = g[y * w + (w - 1 - x)];
    return o;
  };
  const rolled = (g, w, h, s) => {
    const o = Buffer.allocUnsafe(g.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) o[y * w + x] = g[y * w + ((x + s) % w)];
    return o;
  };
  const scan = [];
  for (const mirror of [false, true]) {
    const base = mirror ? flipped(srcCoarse, ...COARSE) : srcCoarse;
    for (let s = 0; s < COARSE[0]; s++)
      scan.push({
        mirror,
        shift: s,
        r: pearson(rolled(base, ...COARSE, s), texCoarse),
      });
  }
  scan.sort((a, b) => b.r - a.r);
  const at = (mirror, shift) =>
    scan.find((e) => e.mirror === mirror && e.shift === shift).r;
  const half = COARSE[0] / 2;
  const candidates = [
    { mirror: false, shift: 0 },
    { mirror: false, shift: half },
    { mirror: true, shift: 0 },
    { mirror: true, shift: half },
  ].map((c) => ({ ...c, r: at(c.mirror, c.shift) }));
  candidates.sort((a, b) => b.r - a.r);
  const chosen = candidates[0];
  report.orientation = {
    searched: '512 x 256 gris, 512 décalages de longitude x miroir oui/non',
    bestAnyShift: scan[0],
    exactCandidates: candidates,
    chosen: {
      centerLongitude: chosen.shift === 0 ? 0 : 180,
      mirror: chosen.mirror,
      correlation: chosen.r,
    },
    note: 'centerLongitude 180 = la colonne 0 de la source est à 0 degré (roulée d une demi-largeur), même convention que imagery-tile-targets.json',
  };
  if (chosen.r < 0.9)
    throw new Error(
      `orientation non établie (meilleure corrélation ${chosen.r.toFixed(3)})`
    );
  const shiftPx = chosen.shift === 0 ? 0 : Math.floor(W / 2);
  const oriented =
    shiftPx === 0 && !chosen.mirror
      ? raw
      : transformRows(raw, W, H, ch, shiftPx, chosen.mirror);

  // 3. Pyramide ----------------------------------------------------------------------------------------------------
  const maxLevel = Number(
    arg('max-level', Math.min(5, Math.ceil(Math.log2(W / 512))))
  );
  const noTiles = flag('no-tiles');
  const staging = join(WORK, 'tiles', `${target.id}${suffix}`, '.baking');
  rmSync(staging, { recursive: true, force: true });
  const hash = createHash('sha256');
  const levels = [];
  const buffers = {};
  for (let level = 0; level <= maxLevel; level++) {
    const columns = 2 ** (level + 1);
    const rows = 2 ** level;
    const width = TILE * columns;
    const height = TILE * rows;
    const resized = sharp(oriented, {
      raw: { width: W, height: H, channels: ch },
      limitInputPixels: false,
    }).resize(width, height, { fit: 'fill' });
    const buf = await (ch === 1 ? resized.extractChannel(0) : resized)
      .raw()
      .toBuffer();
    if (buf.length !== width * height * ch)
      throw new Error(
        `niveau ${level} : ${buf.length} octets pour ${width * height * ch}`
      );
    if (level >= maxLevel - 1) buffers[level] = { buf, width, height };
    let bytes = 0;
    let maxBytes = 0;
    const sizes = [];
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const line = TILE * ch;
        const tile = Buffer.allocUnsafe(line * TILE);
        for (let y = 0; y < TILE; y++) {
          const start = ((row * TILE + y) * width + column * TILE) * ch;
          buf.copy(tile, y * line, start, start + line);
        }
        const jpeg = await sharp(tile, {
          raw: { width: TILE, height: TILE, channels: ch },
        })
          .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
          .toBuffer();
        const rel = `${TILE_PATH}/${level}/${row}/${column}.jpg`;
        hash.update(rel).update(jpeg);
        bytes += jpeg.length;
        maxBytes = Math.max(maxBytes, jpeg.length);
        sizes.push(jpeg.length);
        if (!noTiles) {
          const path = join(staging, rel);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, jpeg);
        }
      }
    sizes.sort((a, b) => a - b);
    levels.push({
      level,
      widthPx: width,
      tiles: columns * rows,
      bytes,
      meanTileBytes: Math.round(bytes / (columns * rows)),
      medianTileBytes: sizes[sizes.length >> 1],
      maxTileBytes: maxBytes,
      p95TileBytes: sizes[Math.floor(sizes.length * 0.95)],
      metersPerPixelEquator:
        (Math.PI * 2 * (report.source.metersPerPixel * W)) /
        (2 * Math.PI) /
        width,
    });
    console.log(
      `${body} niveau ${level} : ${columns * rows} tuiles, ${bytes} octets`
    );
  }
  const digest = hash.digest('hex').slice(0, 12);
  const totalBytes = levels.reduce((s, l) => s + l.bytes, 0);
  const tileCount = levels.reduce((s, l) => s + l.tiles, 0);
  const final = join(WORK, 'tiles', `${target.id}${suffix}`, digest);
  if (!noTiles) {
    rmSync(final, { recursive: true, force: true });
    const { renameSync } = await import('node:fs');
    renameSync(staging, final);
  }
  report.pyramid = {
    maxLevel,
    tileSizePx: TILE,
    jpegQuality: JPEG_QUALITY,
    hash: digest,
    tileCount,
    totalBytes,
    levels,
    outDir: noTiles ? null : final,
  };

  // 4. Comparaison texture livrée contre tuiles ----------------------------------------------------------------
  const compare = {};
  const lvlTex = Math.round(Math.log2(texImg.width / 512));
  const tileLevelForTexture = buffers[lvlTex];
  if (tileLevelForTexture) {
    const t = tileLevelForTexture;
    const tg = toGray(t.buf, ch);
    const texAtTileGrid =
      t.width === texImg.width
        ? texGrayFull
        : await grayAt(texImg, t.width, t.height);
    const lt = linearMean(tg, t.width, t.height);
    const lx = linearMean(texAtTileGrid, t.width, t.height);
    const lapT = laplacianEnergy(tg, t.width, t.height);
    const lapX = laplacianEnergy(texAtTileGrid, t.width, t.height);
    compare.sameGridAsTexture = {
      tileLevel: lvlTex,
      gridPx: `${t.width} x ${t.height}`,
      textureFile: target.texture,
      correlation: pearson(tg, texAtTileGrid),
      linearLuminanceTiles: lt.mean,
      linearLuminanceTexture: lx.mean,
      luminanceRatioTilesOverTexture: lt.mean / lx.mean,
      sharpnessTiles: lapT,
      sharpnessTexture: lapX,
      sharpnessRatioTilesOverTexture: lapT / lapX,
      blackShareTiles: lt.blackShare,
      blackShareTexture: lx.blackShare,
    };
  }
  // Information NEUVE du niveau le plus fin : le niveau n-1 étiré (bilinéaire) reproduit-il le niveau n ?
  const top = buffers[maxLevel];
  const below = buffers[maxLevel - 1];
  if (top && below) {
    const topGray = toGray(top.buf, ch);
    const belowUp = await sharp(toGray(below.buf, ch), {
      raw: { width: below.width, height: below.height, channels: 1 },
    })
      .resize(top.width, top.height, { fit: 'fill', kernel: 'cubic' })
      .extractChannel(0)
      .raw()
      .toBuffer();
    let se = 0;
    let n = 0;
    for (
      let y = Math.floor(top.height * 0.25);
      y < Math.floor(top.height * 0.75);
      y++
    )
      for (let x = 0; x < top.width; x++) {
        const i = y * top.width + x;
        const d = topGray[i] - belowUp[i];
        se += d * d;
        n++;
      }
    const sourceToTop = W / top.width;
    compare.finestLevelNewInformation = {
      level: maxLevel,
      gridPx: `${top.width} x ${top.height}`,
      sourceWidthOverLevelWidth: sourceToTop,
      residualRmsGrayLevels: Math.sqrt(se / n),
      note: 'RMS (niveaux de gris sur 255) du niveau n moins le niveau n-1 étiré en cubique, bande 25-75 % des lignes : proche de 0 = le niveau n n ajoute rien que l interpolation ne donne',
      laplacianEnergyTop: laplacianEnergy(topGray, top.width, top.height),
      laplacianEnergyBelowStretched: laplacianEnergy(
        belowUp,
        top.width,
        top.height
      ),
    };
  }
  report.compare = compare;

  // 5. Budgets ----------------------------------------------------------------------------------------------------
  const perLevel = (l) => levels[l]?.meanTileBytes ?? 0;
  const DESCENT_TILES = 42; // plafond mesuré sur Ganymède (ARCHITECTURE, GAL-SURFACE-COVERAGE-002 : 26 à 42 tuiles)
  const deepest = Math.min(maxLevel, 5);
  report.budget = {
    storageBytesAllLevels: totalBytes,
    storageBytesPublishedIfLevelsFrom: {
      fromLevel2: totalBytes - levels[0].bytes - levels[1].bytes,
    },
    objects: tileCount,
    transferDescentToGroundBytes: Math.round(
      DESCENT_TILES * ((perLevel(deepest) + perLevel(deepest - 1)) / 2)
    ),
    transferDescentAssumption: `${DESCENT_TILES} tuiles (maximum observé sur Ganymède), moyenne des deux niveaux les plus fins`,
    decodedTileRgbaBytes: TILE * TILE * 4,
    retentionCeilingBytes: 64 * 1024 * 1024,
    retentionTilesAtCeiling: Math.floor((64 * 1024 * 1024) / (TILE * TILE * 4)),
    baseTextureGpuBytesEstimate8k: 8192 * 4096 * 4 * (4 / 3),
    note: 'mémoire = octets décodés RGBA + chaîne de mips, estimation, PAS la VRAM mesurée (le registre du pilote compte les octets demandés à WebGL)',
  };

  // 6. Fiche candidate --------------------------------------------------------------------------------------------
  const fiche = {
    $schema: '../../schema/product.schema.json',
    id: target.id,
    type: 'tileset',
    body,
    title: target.title,
    providerId: 'galaxy-data-tiles',
    mission: target.mission,
    instrument: target.instrument,
    service: {
      template: `https://galaxy-data.adrianguichard.dev/assets/imagery/${target.id}/${digest}/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg`,
      style: 'default',
      tileMatrixSet: 'galaxy-eq2x1',
      format: 'image/jpeg',
      matrix: { columnsAtLevelZero: 2, rowsAtLevelZero: 1, tileSizePx: TILE },
      minLevel: 0,
      maxLevel,
    },
    publishedPixelsPerDegree: Number((W / 360).toFixed(2)),
    acquired: { interval: [target.interval], basis: 'candidate-envelope' },
    ...(target.effectiveResolution
      ? { effectiveResolution: target.effectiveResolution }
      : {}),
    license: 'other',
    rights: 'public-domain',
    links: [
      {
        rel: 'license',
        href: 'https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits',
      },
      {
        rel: 'describedby',
        href: `https://galaxy.adrianguichard.dev/assets/imagery/${target.id}/manifest.json`,
      },
      { rel: 'via', href: target.page },
    ],
    providers: [
      {
        name: 'Galaxy',
        roles: ['host'],
        url: 'https://galaxy.adrianguichard.dev/',
      },
      { name: target.producer, roles: ['producer'] },
      {
        name: 'USGS Astrogeology Science Center',
        roles: ['processor'],
        url: target.page,
      },
    ],
    verified: '2026-12-06',
  };
  mkdirSync(join(WORK, 'fiches'), { recursive: true });
  writeFileSync(
    join(WORK, 'fiches', `${target.id}${suffix}.json`),
    `${JSON.stringify(fiche, null, 2)}\n`
  );
  const manifest = {
    id: target.id,
    body,
    source: {
      url: `https://planetarymaps.usgs.gov/mosaic/${stem}.tif`,
      bytes: statBytes(srcFile),
      width: W,
      height: H,
      channels: ch,
      centerLongitude: chosen.shift === 0 ? 0 : 180,
      ...(chosen.mirror ? { mirrored: true } : {}),
    },
    matrix: { columnsAtLevelZero: 2, rowsAtLevelZero: 1, tileSizePx: TILE },
    maxLevel,
    format: 'image/jpeg',
    jpegQuality: JPEG_QUALITY,
    path: TILE_PATH,
    hash: digest,
    tileCount,
    totalBytes,
  };
  writeFileSync(
    join(WORK, 'fiches', `${target.id}${suffix}.manifest.json`),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  report.interval = { value: target.interval, basis: target.intervalBasis };

  if (flag('validate')) {
    const { createServer } = await import('vite');
    const loader = await createServer({
      configFile: false,
      logLevel: 'error',
      appType: 'custom',
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      resolve: { alias: { '@': join(ROOT, 'src') } },
    });
    const { productSchema } = await loader.ssrLoadModule(
      '/src/registry/schema/product.ts'
    );
    const parsed = productSchema.safeParse(fiche);
    await loader.close();
    report.ficheSchemaValid = parsed.success;
    if (!parsed.success)
      report.ficheSchemaIssues = parsed.error.issues.slice(0, 5);
  }

  writeFileSync(
    join(WORK, `report-${body}${suffix}.json`),
    JSON.stringify(report, null, 2)
  );
  console.log(
    JSON.stringify(
      {
        orientation: report.orientation.chosen,
        compare,
        budget: { ...report.budget, note: undefined },
      },
      null,
      1
    )
  );
}

function statBytes(file) {
  return readFileSync(file).length;
}

await main();
