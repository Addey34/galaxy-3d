#!/usr/bin/env node
/* global console, process, fetch, Buffer */
/**
 * CUISEUR DE TUILES DE HAUTEURS — `pnpm surface:tiles` (lot 9, phase 9D).
 *
 * Il lit un modèle numérique d'élévation PUBLIÉ (PDS3 : une étiquette `.lbl` et un tableau brut
 * `.img`) et en écrit des tuiles de hauteurs 16 bits dans la MÊME pyramide équirectangulaire que
 * l'imagerie (`src/core/tilePyramid.ts`). Rien n'est cuit à la construction du site : ces fichiers
 * sont produits ici, une fois, et commités.
 *
 * POURQUOI un cuiseur hors ligne, et pas des tuiles distantes comme pour l'imagerie : la seule
 * couche de NASA Trek qui s'appelle « DEM » est une IMAGE 8 bits (en-tête PNG `bitDepth 8`,
 * `colorType 4`, une trentaine de gris distincts par tuile, alpha constant), donc environ 78 m par
 * pas sur la Lune. L'employer comme géométrie terrasserait le corps. Mesure refaite le 2026-09-21,
 * inchangée depuis le 2026-09-20 : c'est le piège 1 du plan du lot.
 *
 * TROIS RÈGLES QUE CE SCRIPT NE DOIT JAMAIS ENFREINDRE :
 *

 *  1. **le quantum vient de l'étiquette**, jamais d'une constante écrite ici : `SCALING_FACTOR`
 *     est lu puis RÉÉCRIT dans l'en-tête de chaque tuile produite, avec l'offset de nos tuiles
 *     (nul : elles portent des altitudes rapportées au rayon de référence). Ce rayon, l'étiquette
 *     le donne deux fois (`OFFSET` en mètres, `A_AXIS_RADIUS` en kilomètres) : les deux sont lus
 *     et confrontés, et c'est le second que le manifeste déclare. Un décodeur ne devine rien ;
 *  2. **la géométrie de la source est vérifiée, pas supposée** : le nombre de lignes et de
 *     colonnes doit concorder avec l'emprise et la résolution déclarées, sinon on s'arrête. Une
 *     source qui change de découpage ne doit pas produire un relief silencieusement décalé ;
 *  3. **aucun détail inventé** : le rééchantillonnage est bilinéaire (la source est à registre
 *     PIXEL, nos tuiles à registre GRILLE), et rien n'est ajouté entre deux échantillons.
 *
 * Sortie : `<output>/<hachage>/<niveau>/<ligne>/<colonne>.hgt` plus `<output>/manifest.json`.
 * Le répertoire porte le hachage du contenu — même raison que les binaires d'éphémérides, dont le
 * nom porte déjà une empreinte : les octets d'une adresse ne changent jamais, donc le cache d'un an
 * de `/assets/**` est JUSTE pour eux, et une nouvelle cuisson produit de nouvelles adresses. Seul
 * `manifest.json` a un nom stable, et il reçoit sa règle de revalidation dans `firebase.json`.
 *
 * Options : `--only <id>`, `--dry-run` (ne rien écrire), `--cache <répertoire>`.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { levelWater, WATER_RULE } from './earth-water-level.mjs';
import { geoTiffGrid, readTiffTags } from './geotiff-grid.mjs';
import {
  fillHoles,
  localEquirectangularGrid,
  parseGtdrLabel,
  projectedEquirectangularGrid,
  readInt16Strips,
  reprojectGtdrSinusoidal,
} from './height-sources.mjs';
import {
  buildCoverageMask,
  buildLocalMask,
  cropPadding,
  degreeFloatGrid,
  ellipsoidResidual,
  float32EquirectangularGrid,
  parsePds4Dtm,
  readFloat32Raw,
  readFloat32Strips,
  transitionToReference,
  triaxialRadiusM,
} from './icy-sources.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = join(ROOT, 'scripts', 'surface-height-targets.json');

/** Échantillons par côté d'une tuile : 256 intervalles, donc 257 sommets (registre GRILLE). */
const TILE_SAMPLES = 257;
/** Finesse de la grille de relief des terres qui choisit où cuire ETOPO 15″ (`bakeFine`). */
const RELIEF_CELLS_PER_DEGREE = 4;
/** Un échantillon sur six, dans chaque direction, pour ajuster un ellipsoïde (6,5 M sur Cérès). */
const FIT_SAMPLE_STEP = 6;
/** Octets d'en-tête d'une tuile. Doit rester pair : les hauteurs sont des entiers 16 bits. */
const HEADER_BYTES = 32;
/** Version du format, relue et vérifiée par `src/core/heightTile.ts`. */
const FORMAT_VERSION = 1;
/** Marque de format : un fichier absent renvoie la page SPA en 200, et elle ne commence pas par ça. */
const MAGIC = 'GXHT';

// ── Étiquette PDS3 ────────────────────────────────────────────────────────────────────────────

/**
 * Lit les champs dont le cuiseur a besoin dans une étiquette PDS3, puis VÉRIFIE que la grille
 * décrite est cohérente avec son emprise. Les deux étiquettes LOLA employées ici (globale à
 * 64 px/degré, régionale à 1024) ont la même forme, et c'est cette forme qui est vérifiée.
 */
function parseLabel(text, source) {
  /**
   * UNE HAUTEUR RAPPORTÉE À L'ARÉOÏDE N'EST PAS UN RAYON (ligne 45.3, 2026-10-09). Le relief de Mars
   * a été livré depuis MEGT, « planetary radius minus the areoid radius » : posé sur la sphère de
   * référence, il mettait les pôles environ 20 km trop haut, puisque l'aréoïde suit l'aplatissement.
   * Le cuiseur ne place que des RAYONS (sphère de référence + hauteur) ; un produit qui se déclare
   * relatif à un géoïde est donc refusé ici, et son jumeau de rayon (MEGR) doit être employé.
   */
  // La règle vise la DÉFINITION de l'échantillon, pas le mot : l'étiquette LOLA parle du géoïde
  // pour définir sa topographie, mais ses échantillons sont bien un rayon (`PLANETARY_RADIUS =
  // (DN * SCALING_FACTOR) + OFFSET`).
  if (/radius\s+minus\s+the\s+(?:are|ge)oid/i.test(text.replace(/\s+/g, ' ')))
    throw new Error(
      `${source} : hauteurs rapportées à un géoïde (aréoïde), pas un rayon planétaire ; employer le produit de rayon`
    );
  /**
   * Un champ de l'étiquette. `optional` rend `undefined` au lieu d'échouer, et il ne s'emploie
   * QUE pour les champs dont l'absence a une lecture déclarée plus bas : une absence silencieuse
   * qui se change en valeur par défaut est exactement ce que ce script refuse ailleurs.
   */
  const field = (name, { optional = false } = {}) => {
    // `^IMAGE` porte un `^`, qui est une ancre pour une expression régulière : le nom s'échappe.
    const escaped = name.replace(/[$^]/g, '\\$&');
    const match = new RegExp(`^\\s*${escaped}\\s*=\\s*([^\\r\\n]+)`, 'm').exec(
      text
    );
    if (!match) {
      if (optional) return undefined;
      throw new Error(`${source} : champ ${name} absent`);
    }
    return match[1]
      .trim()
      .replace(/<[^>]*>\s*$/, '')
      .trim();
  };
  const number = (name, { optional = false } = {}) => {
    const found = field(name, { optional });
    if (found === undefined) return undefined;
    const raw = found.replace(/"/g, '');
    const value = Number.parseFloat(raw);
    if (!Number.isFinite(value))
      throw new Error(`${source} : ${name} illisible (« ${raw} »)`);
    return value;
  };

  const label = {
    productId: field('PRODUCT_ID').replace(/"/g, ''),
    instrument: field('INSTRUMENT_NAME').replace(/"/g, ''),
    // Deux mots-clés PDS3 publiés pour la MÊME chose : LOLA écrit `INSTRUMENT_HOST_NAME`,
    // MOLA `SPACECRAFT_NAME`. On lit les deux et on échoue si aucun n'est là, plutôt que de
    // laisser la provenance vide.
    mission: (
      field('INSTRUMENT_HOST_NAME', { optional: true }) ??
      field('SPACECRAFT_NAME', { optional: true }) ??
      (() => {
        throw new Error(
          `${source} : ni INSTRUMENT_HOST_NAME ni SPACECRAFT_NAME, provenance introuvable`
        );
      })()
    ).replace(/"/g, ''),
    startTime: field('START_TIME').replace(/"/g, ''),
    stopTime: field('STOP_TIME').replace(/"/g, ''),
    coordinateSystem: field('COORDINATE_SYSTEM_NAME').replace(/"/g, ''),
    lines: number('LINES'),
    lineSamples: number('LINE_SAMPLES'),
    sampleType: field('SAMPLE_TYPE'),
    sampleBits: number('SAMPLE_BITS'),
    /**
     * DEUX CONVENTIONS PUBLIÉES, et la seconde n'écrit ni l'un ni l'autre.
     *
     * LOLA (Lune) donne `SCALING_FACTOR` et `OFFSET`. MOLA (Mars, `megt`) donne des altitudes
     * en mètres BRUTS rapportées au rayon de référence, et son étiquette ne porte donc aucun
     * des deux champs : le quantum y vaut 1 m, ce que `UNIT = METER` établit et ce que la
     * garde ci-dessous exige AVANT de le supposer.
     */
    unit: field('UNIT', { optional: true }),
    quantumMetres: number('SCALING_FACTOR', { optional: true }),
    offsetMetres: number('OFFSET', { optional: true }),
    pixelsPerDegree: number('MAP_RESOLUTION'),
    radiusKm: number('A_AXIS_RADIUS'),
    northDeg: number('MAXIMUM_LATITUDE'),
    southDeg: number('MINIMUM_LATITUDE'),
    westDeg: number('WESTERNMOST_LONGITUDE'),
    eastDeg: number('EASTERNMOST_LONGITUDE'),
    imageByteOffset: imageByteOffset(field, number, source),
    // Valeur « pas de mesure » (Dawn : −32768 sur la ligne extrême du pôle sud). Absente chez LOLA
    // et MOLA, qui couvrent tout.
    missingDn: number('MISSING_CONSTANT', { optional: true }),
  };

  // DEUX ORDRES D'OCTETS PUBLIÉS : LOLA écrit en petit-boutiste, MOLA en gros-boutiste. L'ordre
  // est LU dans l'étiquette et porté jusqu'au décodage ; le deviner donnerait un relief de bruit
  // parfaitement plausible à l'œil, puisque des altitudes aux octets inversés restent des nombres.
  if (
    (label.sampleType !== 'LSB_INTEGER' &&
      label.sampleType !== 'MSB_INTEGER') ||
    label.sampleBits !== 16
  )
    throw new Error(
      `${source} : échantillons ${label.sampleType}/${label.sampleBits} bits, ` +
        `attendu LSB_INTEGER ou MSB_INTEGER sur 16 bits`
    );
  label.bigEndian = label.sampleType === 'MSB_INTEGER';

  // Quantum absent : il vaut 1 m, mais SEULEMENT si l'étiquette dit que l'unité est le mètre.
  if (label.quantumMetres === undefined) {
    if (label.unit !== 'METER')
      throw new Error(
        `${source} : ni SCALING_FACTOR ni UNIT = METER, le quantum n'est pas déterminable`
      );
    label.quantumMetres = 1;
    label.quantumAssumed = true;
  }
  // L'étiquette donne DEUX fois le rayon de référence : `OFFSET` (en mètres, le rayon auquel les
  // hauteurs sont rapportées) et `A_AXIS_RADIUS` (en kilomètres). Nos tuiles portent des
  // altitudes rapportées à ce rayon, donc un offset nul, et le manifeste déclare le rayon. Les
  // deux champs doivent concorder : s'ils divergeaient, le relief serait décalé de leur écart.
  if (label.offsetMetres === undefined) {
    // MOLA n'écrit pas `OFFSET` : le recoupement ci-dessus est alors IMPOSSIBLE, et on le DIT
    // plutôt que de faire comme s'il avait eu lieu. Le rayon vient d'`A_AXIS_RADIUS` seul.
    label.offsetMetres = label.radiusKm * 1000;
    label.offsetCrossCheckUnavailable = true;
  } else if (Math.abs(label.offsetMetres / 1000 - label.radiusKm) > 1e-6)
    throw new Error(
      `${source} : OFFSET ${label.offsetMetres} m et A_AXIS_RADIUS ${label.radiusKm} km ne concordent pas`
    );
  const expectedLines = Math.round(
    (label.northDeg - label.southDeg) * label.pixelsPerDegree
  );
  const expectedSamples = Math.round(
    (label.eastDeg - label.westDeg) * label.pixelsPerDegree
  );
  if (label.lines !== expectedLines || label.lineSamples !== expectedSamples)
    throw new Error(
      `${source} : grille ${label.lineSamples} x ${label.lines} incohérente avec ` +
        `${label.eastDeg - label.westDeg}° x ${label.northDeg - label.southDeg}° ` +
        `à ${label.pixelsPerDegree} px/degré (attendu ${expectedSamples} x ${expectedLines})`
    );
  return label;
}

/**
 * OÙ COMMENCENT LES ÉCHANTILLONS (2026-10-08). LOLA et MOLA publient l'étiquette À CÔTÉ de
 * l'image (`^IMAGE = "LDEM_64.IMG"`) : l'image commence à son premier octet. Le relief de Dawn
 * (Cérès, `DWNCHSPG_2`) la publie DANS le fichier, suivie d'un en-tête VICAR : `^IMAGE = 4`
 * désigne alors le quatrième enregistrement de `RECORD_BYTES` octets. Lire l'image depuis
 * l'octet 0 donnerait un relief décalé de trois enregistrements, et rien d'anormal à l'œil.
 */
function imageByteOffset(field, number, source) {
  const pointer = field('^IMAGE', { optional: true });
  if (pointer === undefined || /^"/.test(pointer)) return 0;
  const record = Number.parseInt(pointer, 10);
  const recordBytes = number('RECORD_BYTES', { optional: true });
  if (!(record >= 1) || !(recordBytes > 0))
    throw new Error(
      `${source} : ^IMAGE = ${pointer} sans RECORD_BYTES lisible, l'image est introuvable`
    );
  return (record - 1) * recordBytes;
}

/**
 * Le texte de l'étiquette. Attachée à l'image (même adresse), elle n'en lit que le DÉBUT par une
 * requête de plage, jusqu'à sa ligne `END` : le fichier de Cérès pèse 466 Mo, et l'en-tête VICAR
 * qui suit contient des mots-clés qu'un lecteur trop gourmand prendrait pour ceux de l'étiquette.
 */
async function fetchLabel(labelUrl, imageUrl) {
  if (labelUrl !== imageUrl) return fetchText(labelUrl);
  const response = await fetch(labelUrl, {
    headers: { Range: 'bytes=0-262143' },
  });
  if (response.status !== 206)
    throw new Error(
      `${labelUrl} : requête de plage refusée (HTTP ${response.status})`
    );
  const text = Buffer.from(await response.arrayBuffer()).toString('latin1');
  const end = /^END\s*$/m.exec(text);
  if (!end)
    throw new Error(
      `${labelUrl} : fin d'étiquette introuvable dans les 256 premiers Ko`
    );
  return text.slice(0, end.index);
}

// ── Accès aux échantillons de la source ──────────────────────────────────────────────────────

/**
 * Une grille PDS chargée en mémoire, ou une FENÊTRE de grille tirée par requêtes de plage.
 *
 * Le registre est PIXEL (le centre du premier échantillon est à un demi-pas du bord déclaré),
 * celui de nos tuiles est GRILLE (un sommet exactement sur chaque bord), d'où l'interpolation.
 * La longitude s'enroule seulement si la grille fait bien 360° : sur une fenêtre régionale, sortir
 * de l'emprise est une erreur, pas un repli silencieux sur l'autre bord.
 */
class DemGrid {
  /**
   * `samples` reste en entiers BRUTS (comme la source) et la conversion en mètres se fait à la
   * lecture : convertir la grille globale d'avance coûterait un gigaoctet de mémoire pour rien.
   */
  constructor(label, samples, window) {
    this.label = label;
    this.samples = samples;
    this.scale = label.quantumMetres;
    // Fenêtre lue : origine (en échantillons de la grille complète) et dimensions.
    this.window = window ?? {
      column: 0,
      row: 0,
      columns: label.lineSamples,
      rows: label.lines,
    };
    this.wrapsLongitude =
      Math.abs(label.eastDeg - label.westDeg - 360) < 1e-9 &&
      this.window.columns === label.lineSamples;
  }

  /** Hauteur en mètres d'un échantillon de la grille complète, bornée à la fenêtre lue. */
  rawAt(column, row) {
    const { label, window } = this;
    let c = column;
    if (this.wrapsLongitude)
      c = ((c % label.lineSamples) + label.lineSamples) % label.lineSamples;
    const localColumn = c - window.column;
    const localRow = row - window.row;
    if (
      localColumn < 0 ||
      localColumn >= window.columns ||
      localRow < 0 ||
      localRow >= window.rows
    ) {
      const clampedColumn = Math.min(
        window.columns - 1,
        Math.max(0, localColumn)
      );
      const clampedRow = Math.min(window.rows - 1, Math.max(0, localRow));
      // Hors fenêtre : on borne. Le cuiseur lit toujours une marge d'un échantillon autour de
      // ce dont il a besoin, donc ce cas ne se produit qu'aux bords réels de la source.
      return (
        this.samples[clampedRow * window.columns + clampedColumn] * this.scale
      );
    }
    return this.samples[localRow * window.columns + localColumn] * this.scale;
  }

  /** Hauteur en mètres à une position géographique, par interpolation bilinéaire. */
  elevationAt(latitudeDeg, longitudeDeg) {
    const { label } = this;
    const ppd = label.pixelsPerDegree;
    let lon = longitudeDeg;
    // L'emprise d'une étiquette LOLA est exprimée en longitude EST croissante (0 à 360 pour la
    // grille globale, 330 à 360 pour une région) : on ramène la longitude dans cette convention.
    while (lon < label.westDeg) lon += 360;
    while (lon >= label.westDeg + 360) lon -= 360;
    const x = (lon - label.westDeg) * ppd - 0.5;
    const y = (label.northDeg - latitudeDeg) * ppd - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const a = this.rawAt(x0, y0);
    const b = this.rawAt(x0 + 1, y0);
    const c = this.rawAt(x0, y0 + 1);
    const d = this.rawAt(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  /** Moyenne d'une ligne entière de la grille, en mètres : la valeur d'un pôle. */
  rowMean(row) {
    let total = 0;
    for (let column = 0; column < this.window.columns; column += 1)
      total +=
        this.samples[(row - this.window.row) * this.window.columns + column];
    return (total / this.window.columns) * this.scale;
  }
}

// ── Lecture des sources (cache local, requêtes de plage) ─────────────────────────────────────

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  return response.text();
}

/** Télécharge (ou relit du cache) un fichier entier. */
async function cachedFile(url, cacheDir, name = url.split('/').pop()) {
  const path = join(cacheDir, name);
  if (existsSync(path)) return readFileSync(path);
  process.stdout.write(`  téléchargement ${name}…\n`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path, bytes);
  return bytes;
}

/**
 * Lit une FENÊTRE rectangulaire d'une grille distante par requêtes de plage multiples.
 *
 * Un fichier régional LOLA pèse 944 Mo pour 15° x 30° ; une aire nommée en occupe quelques
 * millièmes. Le serveur PDS annonce `Accept-Ranges: bytes` et répond en `multipart/byteranges`,
 * ce qui permet de ne lire QUE les tronçons de ligne utiles (mesuré le 2026-09-21).
 */
async function fetchWindow(url, label, window, cacheDir, cacheKey) {
  const path = join(cacheDir, `${cacheKey}.bin`);
  if (existsSync(path))
    return new Int16Array(
      readFileSync(path).buffer.slice(0, window.columns * window.rows * 2)
    );

  const bytesPerSample = 2;
  const rowBytes = label.lineSamples * bytesPerSample;
  const out = new Int16Array(window.columns * window.rows);
  const BATCH = 64;
  for (let first = 0; first < window.rows; first += BATCH) {
    const rows = Math.min(BATCH, window.rows - first);
    const ranges = [];
    for (let k = 0; k < rows; k += 1) {
      const start =
        label.imageByteOffset +
        (window.row + first + k) * rowBytes +
        window.column * bytesPerSample;
      ranges.push(`${start}-${start + window.columns * bytesPerSample - 1}`);
    }
    const response = await fetch(url, {
      headers: { Range: `bytes=${ranges.join(', ')}` },
    });
    if (response.status !== 206)
      throw new Error(
        `${url} : requête de plage refusée (HTTP ${response.status})`
      );
    const body = Buffer.from(await response.arrayBuffer());
    const parts = splitByteRanges(body, response.headers.get('content-type'));
    if (parts.length !== rows)
      throw new Error(
        `${url} : ${parts.length} tronçons reçus pour ${rows} demandés`
      );
    for (let k = 0; k < rows; k += 1) {
      const part = parts[k];
      if (part.length !== window.columns * bytesPerSample)
        throw new Error(`${url} : tronçon de ${part.length} octets inattendu`);
      for (let i = 0; i < window.columns; i += 1)
        out[(first + k) * window.columns + i] = label.bigEndian
          ? part.readInt16BE(i * 2)
          : part.readInt16LE(i * 2);
    }
    process.stdout.write(
      `  \r  fenêtre ${Math.min(first + rows, window.rows)}/${window.rows} lignes`
    );
  }
  process.stdout.write('\n');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path, Buffer.from(out.buffer));
  return out;
}

/** Découpe une réponse `multipart/byteranges` en ses tronçons, dans l'ordre demandé. */
function splitByteRanges(body, contentType) {
  const boundary = /boundary=(.+)$/.exec(contentType ?? '')?.[1];
  if (!boundary) return [body];
  const marker = Buffer.from(`--${boundary}`);
  const parts = [];
  let index = body.indexOf(marker);
  while (index >= 0) {
    const headerEnd = body.indexOf('\r\n\r\n', index);
    if (headerEnd < 0) break;
    const next = body.indexOf(marker, headerEnd);
    const end = next < 0 ? body.length : next - 2;
    parts.push(body.subarray(headerEnd + 4, end));
    if (next < 0) break;
    if (
      body
        .subarray(next + marker.length, next + marker.length + 2)
        .toString() === '--'
    )
      break;
    index = next;
  }
  return parts;
}

/**
 * LES TROUS DE LA SOURCE (ligne 45.3, 2026-10-09). Le relief de Dawn ne mesure pas sa ligne
 * extrême du pôle sud (−32768 partout, `MISSING_CONSTANT`) : interpolée telle quelle, elle aurait
 * mis le pôle à −32 km. Une ligne EXTRÊME (bande de 1/60° au pôle) reprend la ligne voisine,
 * colonne par colonne, et le cuiseur le dit ; un trou AILLEURS fait échouer la cuisson, parce que
 * le combler serait inventer du relief là où la source n'en a pas.
 */
function fillExtremeRows(samples, label, source) {
  const missing = label.missingDn;
  const width = label.lineSamples;
  const last = label.lines - 1;
  let filled = 0;
  for (const [row, neighbour] of [
    [0, 1],
    [last, last - 1],
  ]) {
    for (let c = 0; c < width; c += 1) {
      if (samples[row * width + c] !== missing) continue;
      const value = samples[neighbour * width + c];
      if (value === missing)
        throw new Error(
          `${source} : la ligne ${row} et sa voisine sont sans mesure en colonne ${c}`
        );
      samples[row * width + c] = value;
      filled += 1;
    }
  }
  let holes = 0;
  for (let i = width; i < last * width; i += 1)
    if (samples[i] === missing) holes += 1;
  if (holes > 0)
    throw new Error(
      `${source} : ${holes} échantillons sans mesure hors des lignes extrêmes, refus de combler`
    );
  if (filled > 0)
    console.log(
      `${filled} échantillons sans mesure sur les lignes extrêmes, repris de la ligne voisine`
    );
}

// ── La figure du globe RENDU, et le plancher de l'enveloppe (ligne 45.3) ──────────────────────

const SNAPSHOT = join(ROOT, 'src', 'config', 'factSources.snapshot.json');
const FITTED = join(ROOT, 'src', 'config', 'fittedFigures.json');

/** Le rayon de la fiche du corps, en km : celui sur lequel l'application dessine le globe. */
function ficheRadiusKm(body) {
  const fiche = JSON.parse(
    readFileSync(
      join(ROOT, 'src', 'registry', 'entities', `${body}.json`),
      'utf8'
    )
  );
  const value = fiche.facts?.radiusKm?.value;
  if (typeof value === 'number') return value;
  if (value && typeof value.$diameterKm === 'number')
    return value.$diameterKm / 2;
  throw new Error(`${body} : rayon de fiche illisible`);
}

/**
 * Les demi-axes du globe tel que l'APPLICATION le dessine (`config/bodyFigure.ts`) : ceux du noyau
 * PCK quand il en publie de différents, sinon ceux ajustés au relief (`fittedFigures.json`), sinon
 * une sphère du rayon de la fiche. Même règle que l'application, recopiée parce que ce script ne
 * lit pas de TypeScript ; `config/surfaceHeights.test.ts` confronte le manifeste à l'application.
 */
function renderFigure(body, fitted) {
  const radiusKm = ficheRadiusKm(body);
  const pck = JSON.parse(readFileSync(SNAPSHOT, 'utf8')).naifRotation.bodies[
    body
  ]?.radiiKm;
  const distinct = (r) =>
    Array.isArray(r) && r.length === 3 && !(r[0] === r[1] && r[1] === r[2]);
  if (distinct(pck)) return { radiusKm, radiiKm: pck, source: 'naif-pck' };
  const fit =
    fitted ??
    (existsSync(FITTED)
      ? JSON.parse(readFileSync(FITTED, 'utf8'))[body]
      : null);
  if (fit && distinct(fit.radiiKm))
    return { radiusKm, radiiKm: fit.radiiKm, source: 'fitted' };
  return { radiusKm, radiiKm: null, source: 'sphere' };
}

/** Rayon du globe rendu, en km, dans la direction (latitude, longitude Est) en degrés. */
function renderRadiusAt(figure, latitudeDeg, longitudeDeg) {
  if (!figure.radiiKm) return figure.radiusKm;
  const [a, b, c] = figure.radiiKm;
  const lat = (latitudeDeg * Math.PI) / 180;
  const lon = (longitudeDeg * Math.PI) / 180;
  const x = Math.cos(lat) * Math.cos(lon);
  const y = Math.cos(lat) * Math.sin(lon);
  const z = Math.sin(lat);
  return 1 / Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
}

/**
 * L'ELLIPSOÏDE AJUSTÉ AU RELIEF, quand aucun rayon publié ne décrit le corps tel que la mission l'a
 * mesuré (Cérès : le noyau PCK ne porte que les rayons d'avant Dawn). Moindres carrés LINÉAIRES sur
 * 1/r² = P·(x² + y²) + Q·z², pondérés par l'aire (cos φ), un échantillon sur `step` dans chaque
 * direction. Aplati, et c'est mesuré : le triaxial n'abaisse le résidu que de 2,01 à 1,93 km rms
 * sur Cérès, et met son grand axe à 45,9° de longitude, ce que la figure de l'application (a au
 * méridien origine) n'exprime pas.
 */
function fitOblate(samples, label, step) {
  const ppd = label.pixelsPerDegree;
  const datumM = label.radiusKm * 1000;
  let n11 = 0;
  let n12 = 0;
  let n22 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let row = 0; row < label.lines; row += step) {
    const latDeg = label.northDeg - (row + 0.5) / ppd;
    const lat = (latDeg * Math.PI) / 180;
    const w = Math.cos(lat);
    const z2 = Math.sin(lat) ** 2;
    const e2 = Math.cos(lat) ** 2;
    for (let col = 0; col < label.lineSamples; col += step) {
      const r =
        (datumM +
          samples[row * label.lineSamples + col] * label.quantumMetres) /
        1000;
      const t = 1 / (r * r);
      n11 += w * e2 * e2;
      n12 += w * e2 * z2;
      n22 += w * z2 * z2;
      b1 += w * e2 * t;
      b2 += w * z2 * t;
    }
  }
  const det = n11 * n22 - n12 * n12;
  const P = (b1 * n22 - b2 * n12) / det;
  const Q = (n11 * b2 - n12 * b1) / det;
  const a = 1 / Math.sqrt(P);
  const c = 1 / Math.sqrt(Q);
  // Résidu, sur les mêmes échantillons.
  let sum = 0;
  let weight = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let row = 0; row < label.lines; row += step) {
    const latDeg = label.northDeg - (row + 0.5) / ppd;
    const lat = (latDeg * Math.PI) / 180;
    const w = Math.cos(lat);
    const fit = 1 / Math.sqrt(P * Math.cos(lat) ** 2 + Q * Math.sin(lat) ** 2);
    for (let col = 0; col < label.lineSamples; col += step) {
      const r =
        (datumM +
          samples[row * label.lineSamples + col] * label.quantumMetres) /
        1000;
      const d = r - fit;
      sum += w * d * d;
      weight += w;
      if (d < min) min = d;
      if (d > max) max = d;
    }
  }
  const round = (v) => Number(v.toFixed(2));
  return {
    radiiKm: [round(a), round(a), round(c)],
    method: 'oblate-least-squares-inverse-square-radius-area-weighted',
    sourceProductId: label.productId,
    sampleStep: step,
    residualKm: {
      rms: round(Math.sqrt(sum / weight)),
      minimum: round(min),
      maximum: round(max),
    },
  };
}

// ── Cuisson d'une tuile ──────────────────────────────────────────────────────────────────────

/**
 * LA GRILLE DES HAUTEURS EST CELLE DE L'IMAGERIE DU CORPS, et elle se LIT dans ses fiches (lot 48).
 *
 * Une tuile d'imagerie ne désigne sa tuile de hauteurs que par son indice (`core/heightPyramid.ts`).
 * Trek double dès le niveau 0 sur une grille 2 × 1 ; NASA GIBS publie 10 × 5 au niveau 3. Cuire la
 * Terre sur la grille de Trek aurait posé chaque relief à côté de son image, en silence. Toutes les
 * fiches d'imagerie du corps doivent donc décrire la MÊME grille, sinon le cuiseur refuse.
 */
const TREK_GRID = {
  columnsAtLevelZero: 2,
  rowsAtLevelZero: 1,
  referenceLevel: 0,
};

function imageryGrid(body, gridOf) {
  const dir = join(ROOT, 'src', 'registry', 'products', 'tilesets');
  const fiches = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')))
    .filter((fiche) => fiche.body === body);
  const gridOfFiche = (fiche) => {
    const matrix = fiche.service?.matrix;
    return matrix
      ? {
          columnsAtLevelZero: matrix.columnsAtLevelZero,
          rowsAtLevelZero: matrix.rowsAtLevelZero,
          referenceLevel: matrix.referenceLevel ?? 0,
        }
      : TREK_GRID;
  };
  if (fiches.length === 0)
    throw new Error(
      `${body} : aucune fiche d'imagerie, donc aucune grille à suivre`
    );
  // Un corps servi sur DEUX grilles (la Terre : GIBS et EOX, lot 48) cuit un relief par grille, et
  // chaque cible NOMME la fiche dont elle suit la grille : rien n'est deviné, et une cible qui
  // nommerait une fiche absente ou d'un autre corps échoue ici.
  if (gridOf) {
    const fiche = fiches.find((f) => f.id === gridOf);
    if (!fiche)
      throw new Error(
        `${body} : aucune fiche d'imagerie « ${gridOf} » dont suivre la grille`
      );
    return gridOfFiche(fiche);
  }
  const grids = fiches.map(gridOfFiche);
  const keys = new Set(grids.map((grid) => JSON.stringify(grid)));
  if (keys.size !== 1)
    throw new Error(
      `${body} : ses fiches d'imagerie décrivent ${keys.size} grilles différentes ; la cible doit nommer celle qu'elle suit (gridOf)`
    );
  return grids[0];
}

/** Dimensions de la grille à un niveau (jamais sous le niveau de référence : il n'existe pas). */
function gridAt(grid, level) {
  if (level < grid.referenceLevel)
    throw new Error(
      `niveau ${level} sous le niveau de référence ${grid.referenceLevel} de la grille`
    );
  const factor = 2 ** (level - grid.referenceLevel);
  return {
    columns: grid.columnsAtLevelZero * factor,
    rows: grid.rowsAtLevelZero * factor,
  };
}

function tileBounds(grid, level, row, column) {
  const { columns, rows } = gridAt(grid, level);
  const lonStep = 360 / columns;
  const latStep = 180 / rows;
  const west = -180 + column * lonStep;
  const north = 90 - row * latStep;
  return { west, east: west + lonStep, north, south: north - latStep };
}

/**
 * Cuit une tuile : `TILE_SAMPLES` sommets par côté, du nord-ouest au sud-est, en entiers signés
 * de `quantum` mètres.
 *
 * `poles` porte la hauteur du pôle nord et celle du pôle sud, calculées UNE fois sur la grille
 * entière. Sans cela, chaque tuile polaire donnerait à son sommet dégénéré la moyenne de sa seule
 * portion de longitude, et le pôle deviendrait une étoile à autant de branches qu'il y a de
 * colonnes (piège 4 du plan).
 */
function bakeTile(dem, grid, level, row, column, quantum, poles) {
  const bounds = tileBounds(grid, level, row, column);
  const values = new Int16Array(TILE_SAMPLES * TILE_SAMPLES);
  const latSpan = bounds.north - bounds.south;
  const lonSpan = bounds.east - bounds.west;
  for (let j = 0; j < TILE_SAMPLES; j += 1) {
    const latitude = bounds.north - (latSpan * j) / (TILE_SAMPLES - 1);
    const polar =
      latitude >= 90 ? poles.north : latitude <= -90 ? poles.south : null;
    for (let i = 0; i < TILE_SAMPLES; i += 1) {
      const longitude = bounds.west + (lonSpan * i) / (TILE_SAMPLES - 1);
      const metres = polar ?? dem.elevationAt(latitude, longitude);
      const dn = Math.round(metres / quantum);
      if (dn < -32768 || dn > 32767)
        throw new Error(
          `hauteur ${metres.toFixed(1)} m hors des 16 bits au quantum ${quantum} m`
        );
      values[j * TILE_SAMPLES + i] = dn;
    }
  }
  return values;
}

function encodeTile(level, row, column, values, quantum, offset) {
  const header = Buffer.alloc(HEADER_BYTES);
  header.write(MAGIC, 0, 'latin1');
  header.writeUInt16LE(FORMAT_VERSION, 4);
  header.writeUInt16LE(HEADER_BYTES, 6);
  header.writeUInt16LE(level, 8);
  header.writeUInt16LE(row, 10);
  header.writeUInt16LE(column, 12);
  header.writeUInt16LE(TILE_SAMPLES, 14);
  header.writeDoubleLE(quantum, 16);
  header.writeDoubleLE(offset, 24);
  return Buffer.concat([
    header,
    Buffer.from(values.buffer, values.byteOffset, values.byteLength),
  ]);
}

// ── Choix des tuiles ─────────────────────────────────────────────────────────────────────────

/**
 * Emprise cuite autour d'une aire nommée, en degrés.
 *
 * Elle DÉRIVE du diamètre publié par le répertoire de nomenclature de l'UAI, avec une marge d'un
 * quart, un plancher (un point de mission n'a pas de diamètre) et un plafond (au-delà, une aire
 * coûterait plus que le socle entier).
 *
 * Le demi-côté en LONGITUDE est divisé par le cosinus de la latitude : un degré de longitude
 * couvre moins de sol en s'éloignant de l'équateur, et un carré en degrés laisserait les
 * remparts est et ouest de Tycho (43° sud) HORS de l'aire, c'est-à-dire exactement le morceau
 * qu'on vient y chercher.
 */
function areaSpanDeg(diameterKm, radiusKm, latitudeDeg, fullExtent = false) {
  const kmPerDegree = (2 * Math.PI * radiusKm) / 360;
  const half = ((diameterKm / 2) * 1.25) / kmPerDegree;
  // Le plafond (2° x 3°) borne le coût des aires de la Lune et de Mars, toutes petites. Une aire qui le
  // DÉCLARE (`fullExtent`, GAL-PLANETARY-RELIEF-001 : Caloris Planitia fait 1 500 km) prend son diamètre
  // publié entier ; les autres ne changent pas.
  const latitude = fullExtent
    ? Math.max(0.5, half)
    : Math.min(2, Math.max(0.5, half));
  const cos = Math.max(0.2, Math.cos((latitudeDeg * Math.PI) / 180));
  return {
    latitude,
    longitude: fullExtent
      ? Math.min(180, latitude / cos)
      : Math.min(3, latitude / cos),
  };
}

function tilesForBox(grid, level, box) {
  const { columns, rows } = gridAt(grid, level);
  const lonStep = 360 / columns;
  const latStep = 180 / rows;
  const first = {
    column: Math.floor((box.west + 180) / lonStep),
    row: Math.floor((90 - box.north) / latStep),
  };
  const last = {
    column: Math.ceil((box.east + 180) / lonStep) - 1,
    row: Math.ceil((90 - box.south) / latStep) - 1,
  };
  const tiles = [];
  for (
    let row = Math.max(0, first.row);
    row <= Math.min(rows - 1, last.row);
    row += 1
  )
    for (let column = first.column; column <= last.column; column += 1)
      tiles.push({
        level,
        row,
        column: ((column % columns) + columns) % columns,
      });
  return tiles;
}

// ── Programme ────────────────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const only = args.includes('--only')
    ? args[args.indexOf('--only') + 1]
    : null;
  const dryRun = args.includes('--dry-run');
  const cacheDir = args.includes('--cache')
    ? resolve(args[args.indexOf('--cache') + 1])
    : join(ROOT, '.cache', 'surface-heights');

  const targets = JSON.parse(readFileSync(TARGETS, 'utf8'));
  for (const set of targets.sets) {
    if (only && set.id !== only) continue;
    await bakeSet(set, { cacheDir, dryRun });
  }
}

/** Le socle d'une étiquette PDS3 et de son image brute (Lune, Mars, Cérès). */
async function loadPdsBase(set, cacheDir) {
  const baseLabel = parseLabel(
    await fetchLabel(set.base.label, set.base.image),
    set.base.label.split('/').pop()
  );
  console.log(
    `source ${baseLabel.productId} : ${baseLabel.lineSamples} x ${baseLabel.lines} ` +
      `à ${baseLabel.pixelsPerDegree} px/degré, quantum ${baseLabel.quantumMetres} m, ` +
      `rayon de référence ${baseLabel.radiusKm} km`
  );
  const file = await cachedFile(set.base.image, cacheDir);
  const expected = baseLabel.lines * baseLabel.lineSamples * 2;
  const offset = baseLabel.imageByteOffset;
  // Séparée, l'image fait EXACTEMENT sa grille ; attachée, l'étiquette et l'en-tête la précèdent.
  if (offset === 0 ? file.length !== expected : file.length < offset + expected)
    throw new Error(
      `${set.base.image} : ${file.length} octets, attendu ${offset} + ${expected}`
    );
  const bytes = file.subarray(offset, offset + expected);
  if (bytes.byteOffset % 2 !== 0)
    throw new Error(
      'tampon désaligné : impossible de lire des entiers 16 bits'
    );
  /**
   * L'ORDRE DES OCTETS SE LIT, IL NE SE SUPPOSE PAS, et cette vue-ci le supposait.
   *
   * `new Int16Array(buffer)` décode dans l'ordre de la MACHINE, petit-boutiste partout où ce
   * dépôt tourne. Sur LOLA c'est le bon ordre et rien ne se voyait ; sur MOLA, gros-boutiste,
   * le socle sortait avec un pôle nord à 22 496 m et des altitudes saturées de −32768 à 32767,
   * c'est-à-dire du bruit parfaitement plausible pour qui ne regarde pas les nombres. Les
   * fenêtres régionales, elles, passaient déjà par `readInt16BE`.
   */
  const count = baseLabel.lines * baseLabel.lineSamples;
  let samples;
  if (baseLabel.bigEndian) {
    samples = new Int16Array(count);
    for (let i = 0; i < count; i += 1) samples[i] = bytes.readInt16BE(i * 2);
  } else {
    samples = new Int16Array(bytes.buffer, bytes.byteOffset, count);
  }
  if (baseLabel.missingDn !== undefined)
    fillExtremeRows(samples, baseLabel, set.base.image);
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, samples),
    samples,
    water: null,
    geoid: null,
  };
}

/**
 * LE SOCLE D'UN GEOTIFF PROJETÉ (GAL-PLANETARY-RELIEF-001, Mercure) : équirectangulaire en mètres, entiers
 * 16 bits mis à l'échelle, emprise et méridien central lus dans les balises (`height-sources.mjs`). Les
 * hauteurs sont rapportées à la sphère DÉCLARÉE par la source (2 439,4 km pour Mercure) : c'est elle que le
 * manifeste annonce, comme pour les étiquettes PDS. Un trou serait comblé ET déclaré (`filled`).
 */
async function loadProjectedGeoTiffBase(set, cacheDir) {
  const url = set.base.projectedGeoTiff;
  const name = url.split('/').pop();
  const bytes = await cachedFile(url, cacheDir);
  const grid = projectedEquirectangularGrid(readTiffTags(bytes), name);
  const raw = readInt16Strips(bytes, grid, name);
  const samples = new Float32Array(raw.length);
  const missing = new Uint8Array(raw.length);
  for (let k = 0; k < raw.length; k += 1) {
    if (grid.noData !== undefined && raw[k] === grid.noData) missing[k] = 1;
    else samples[k] = raw[k] * grid.quantumMetres;
  }
  const filled = fillHoles(samples, missing, grid.width, grid.height);
  console.log(
    `source ${name} : ${grid.width} x ${grid.height} à ${grid.pixelsPerDegree} px/degré, ` +
      `ouest ${grid.westDeg}° (méridien central ${grid.centerLongDeg}°), quantum ${grid.quantumMetres} m, ` +
      `sphère ${grid.radiusKm} km, ${filled.holes} échantillons sans mesure`
  );
  const baseLabel = {
    productId: name,
    coordinateSystem: `Équirectangulaire, sphère de ${grid.radiusKm} km, longitudes Est`,
    pixelsPerDegree: grid.pixelsPerDegree,
    westDeg: grid.westDeg,
    eastDeg: grid.eastDeg,
    northDeg: grid.northDeg,
    southDeg: grid.southDeg,
    lines: grid.height,
    lineSamples: grid.width,
    // Les échantillons sont déjà en mètres (flottants) : le quantum des TUILES est celui de la source.
    quantumMetres: 1,
    tileQuantumMetres: grid.quantumMetres,
    radiusKm: grid.radiusKm,
  };
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, samples),
    samples,
    water: null,
    geoid: null,
    filled,
  };
}

/**
 * LE SOCLE DU GTDR DE MAGELLAN (GAL-PLANETARY-RELIEF-001, Vénus) : les 32 trames sinusoïdales, réassemblées
 * et reprojetées en équirectangulaire (`height-sources.mjs`, équations de `dsmap.lbl`), les trous comblés et
 * leur part DÉCLARÉE. Hauteurs rapportées à la sphère des étiquettes (6 051,0 km).
 */
async function loadGtdrBase(set, cacheDir) {
  const source = set.base.gtdr;
  const dir = join(cacheDir, source.cacheFolder);
  const framelets = [];
  for (let k = 1; k <= source.framelets; k += 1) {
    const stem = `f${String(k).padStart(2, '0')}`;
    const labelText = (
      await cachedFile(`${source.directory}/${stem}.lbl`, dir)
    ).toString('latin1');
    const label = parseGtdrLabel(labelText, `${stem}.lbl`);
    const file = await cachedFile(`${source.directory}/${stem}.img`, dir);
    const at = (label.imageRecord - 1) * label.recordBytes;
    const count = label.lines * label.lineSamples;
    if (file.length < at + count * 2)
      throw new Error(
        `${stem}.img : ${file.length} octets, attendu ${at} + ${count * 2}`
      );
    const samples = new Uint16Array(count);
    for (let n = 0; n < count; n += 1)
      samples[n] = file.readUInt16LE(at + n * 2);
    framelets.push({ label, samples });
  }
  const datumKm = framelets[0].label.radiusKm;
  const grid = reprojectGtdrSinusoidal(framelets, {
    columns: source.columns,
    datumKm,
  });
  const filled = fillHoles(grid.values, grid.missing, grid.width, grid.height);
  console.log(
    `source ${framelets[0].label.dataSetId} : ${source.framelets} trames sinusoïdales reprojetées en ` +
      `${grid.width} x ${grid.height} à ${grid.pixelsPerDegree} px/degré, sphère ${datumKm} km ; ` +
      `${filled.holes} cellules sans mesure comblées (${(100 * filled.filledFraction).toFixed(2)} % de l'aire)`
  );
  const baseLabel = {
    productId: framelets[0].label.dataSetId,
    coordinateSystem: `Sinusoïdale (GTDR) reprojetée en équirectangulaire, sphère de ${datumKm} km, longitudes Est`,
    pixelsPerDegree: grid.pixelsPerDegree,
    westDeg: -180,
    eastDeg: 180,
    northDeg: 90,
    southDeg: -90,
    lines: grid.height,
    lineSamples: grid.width,
    quantumMetres: 1,
    tileQuantumMetres: framelets[0].label.scalingMetres,
    radiusKm: datumKm,
  };
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, grid.values),
    samples: grid.values,
    water: null,
    geoid: null,
    filled,
  };
}

/**
 * LE SOCLE D'UN MNT RELATIF À UN ELLIPSOÏDE TRIAXIAL (GAL-ICY-WORLDS-001, Encelade) : GeoTIFF flottant
 * équirectangulaire dont les hauteurs sont des KILOMÈTRES au-dessus de l'ellipsoïde de référence de la source.
 * Le cuiseur ne place que des RAYONS : chaque échantillon devient (rayon de l'ellipsoïde dans sa direction +
 * hauteur) − rayon de référence du manifeste. La référence est lue dans l'article de la source (déclarée dans
 * la cible) puis CONFRONTÉE aux octets (`ellipsoidResidual`) : un résidu à trois axes hors de la borne fait
 * échouer la cuisson. L'unité est confrontée de la même façon (relief rms plausible), l'étiquette ne la dit pas.
 */
async function loadEllipsoidalGeoTiffBase(set, cacheDir) {
  const src = set.base.ellipsoidalGeoTiff;
  const name = src.url.split('/').pop();
  const bytes = await cachedFile(src.url, cacheDir);
  const grid = float32EquirectangularGrid(readTiffTags(bytes), name, {
    paddingRows: src.paddingRows ?? 0,
    paddingColumns: src.paddingColumns ?? 0,
  });
  const MISSING = -1e30;
  const full = readFloat32Strips(bytes, grid, name);
  const heights = cropPadding(full, grid, (v) => v < MISSING);
  const unitMetres = src.heightUnitMetres;
  const datumKm = src.datumRadiusKm;
  const radii = src.reference.radiiKm;
  // Les hauteurs en mètres, pour la confrontation.
  const heightsM = new Float32Array(heights.length);
  let sumSquares = 0;
  for (let k = 0; k < heights.length; k += 1) {
    heightsM[k] = heights[k] * unitMetres;
    sumSquares += heightsM[k] * heightsM[k];
  }
  const rms = Math.sqrt(sumSquares / heights.length);
  if (rms < src.plausibleRmsMetres[0] || rms > src.plausibleRmsMetres[1])
    throw new Error(
      `${name} : relief de ${rms.toFixed(3)} m rms avec l'unité déclarée (${unitMetres} m), hors de la plage ` +
        `plausible ${src.plausibleRmsMetres.join(' à ')} m : l'unité est fausse`
    );
  const residual = ellipsoidResidual(heightsM, grid.width, grid.height);
  const worst = Math.max(...residual.deltaM.map(Math.abs));
  console.log(
    `source ${name} : ${grid.width} x ${grid.height} (remplissage retiré : ${grid.paddingRows} ligne, ` +
      `${grid.paddingColumns} colonne), ${grid.pixelsPerDegree.toFixed(5)} px/degré (publié ${grid.nominalPixelsPerDegree.toFixed(5)}), ` +
      `relief ${rms.toFixed(1)} m rms, résidu à trois axes ${residual.deltaM.map((d) => d.toFixed(1)).join(' / ')} m ` +
      `(moyenne ${residual.meanM.toFixed(1)} m), emprise déclarée à ${grid.gridMismatchDeg.toFixed(4)}° du globe`
  );
  if (worst > src.maxAxisResidualMetres)
    throw new Error(
      `${name} : résidu à trois axes de ${worst.toFixed(1)} m, au-delà de ${src.maxAxisResidualMetres} m : ` +
        `les hauteurs ne sont pas relatives à l'ellipsoïde ${radii.join(' x ')} km`
    );
  // Rayon au-dessus de la sphère du manifeste : (rayon de l'ellipsoïde + hauteur) − rayon de référence.
  const samples = new Float32Array(grid.width * grid.height);
  for (let row = 0; row < grid.height; row += 1) {
    const latitude = 90 - (row + 0.5) / grid.pixelsPerDegree;
    for (let col = 0; col < grid.width; col += 1) {
      const longitude = grid.westDeg + (col + 0.5) / grid.pixelsPerDegree;
      samples[row * grid.width + col] =
        triaxialRadiusM(radii, latitude, longitude) -
        datumKm * 1000 +
        heightsM[row * grid.width + col];
    }
  }
  const baseLabel = {
    productId: name,
    coordinateSystem:
      `Équirectangulaire (sphère de projection ${grid.radiusKm} km), hauteurs rapportées à l'ellipsoïde ` +
      `triaxial ${radii.join(' x ')} km puis converties en rayons au-dessus de ${datumKm} km, longitudes Est`,
    pixelsPerDegree: grid.pixelsPerDegree,
    westDeg: grid.westDeg,
    eastDeg: grid.eastDeg,
    northDeg: grid.northDeg,
    southDeg: grid.southDeg,
    lines: grid.height,
    lineSamples: grid.width,
    quantumMetres: 1,
    tileQuantumMetres: src.quantumMetres,
    radiusKm: datumKm,
  };
  let sourceMin = Infinity;
  let sourceMax = -Infinity;
  for (let k = 0; k < heightsM.length; k += 1) {
    if (heightsM[k] < sourceMin) sourceMin = heightsM[k];
    if (heightsM[k] > sourceMax) sourceMax = heightsM[k];
  }
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, samples),
    samples,
    water: null,
    geoid: null,
    reference: {
      kind: 'triaxial-ellipsoid',
      radiiKm: radii,
      source: src.reference.source,
      heightUnit: `${unitMetres} m`,
      sourceElevationMetres: {
        minimum: Number(sourceMin.toFixed(1)),
        maximum: Number(sourceMax.toFixed(1)),
      },
      axisResidualMetres: residual.deltaM.map((d) => Number(d.toFixed(1))),
      rmsMetres: Number(rms.toFixed(1)),
      verticalPrecisionMetres: src.verticalPrecisionMetres,
      gridMismatchDeg: Number(grid.gridMismatchDeg.toFixed(5)),
    },
  };
}

/**
 * LE SOCLE D'UN MNT PDS4 PARTIELLEMENT MESURÉ (GAL-ICY-WORLDS-001, Pluton et Charon de New Horizons) : étiquette
 * `.lblx` vérifiée, tableau brut de flottants en mètres au-dessus de la sphère de référence, valeur absente
 * 0xFF7FFFFB sur plus de la moitié du globe. Les échantillons sans mesure ne sont PAS inventés : ils valent la
 * sphère de référence, et une transition de `fadeKm` ramène la dernière mesure vers elle (voir
 * `icy-sources.transitionToReference`). Le masque de couverture et les parts sont écrits au manifeste.
 */
async function loadPds4DtmBase(set, cacheDir) {
  const src = set.base.pds4Dtm;
  const labelName = src.label.split('/').pop();
  const imageName = src.image.split('/').pop();
  const label = parsePds4Dtm(
    (await cachedFile(src.label, cacheDir)).toString('utf8'),
    labelName
  );
  const bytes = await cachedFile(src.image, cacheDir);
  const { values, minimum, maximum } = readFloat32Raw(bytes, label, imageName);
  return partlyMeasuredBase(
    imageName,
    label,
    { values, minimum, maximum },
    src
  );
}

/**
 * LE MÊME SOCLE À TROUS, DEPUIS UN GEOTIFF EN DEGRÉS (lot 19, Io) : la NASA sert le MNT stéréo de White et al. 2014 en flottants, en mètres
 * au-dessus de la sphère que ses balises déclarent, « sans donnée » là où la stéréo manque. Sphère, pas et emprise sont lus et confrontés
 * au globe ; le registre « point » de ce fichier attache pourtant son coin (-180, 90) : à une demi-cellule près (500 m), la grille est le globe.
 */
async function loadPartialGeoTiffBase(set, cacheDir) {
  const src = set.base.partialGeoTiff;
  const file = await cachedFile(src.url, cacheDir, src.file);
  const sha256 = createHash('sha256').update(file).digest('hex');
  if (sha256 !== src.sha256)
    throw new Error(
      `${src.file} : SHA-256 ${sha256}, la cible attend ${src.sha256}`
    );
  const grid = degreeFloatGrid(readTiffTags(file), src.file);
  const { data } = await sharp(join(cacheDir, src.file), {
    limitInputPixels: false,
  })
    .extractChannel(0)
    .raw({ depth: 'float' })
    .toBuffer({ resolveWithObject: true });
  const values = new Float32Array(
    data.buffer,
    data.byteOffset,
    grid.samples * grid.lines
  );
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let k = 0; k < values.length; k += 1) {
    if (!(values[k] > -1e30)) {
      values[k] = NaN;
      continue;
    }
    if (values[k] < minimum) minimum = values[k];
    if (values[k] > maximum) maximum = values[k];
  }
  // La source ne dit pas à quelle surface ses hauteurs se rapportent ; les octets le disent. Rapportées à la sphère de leurs balises, elles
  // porteraient les 13,7 km d'écart entre les demi-axes d'Io : elles n'en portent rien. Elles se posent donc sur l'ellipsoïde.
  const radii = src.reference.radiiKm;
  const residual = ellipsoidResidual(values, grid.samples, grid.lines);
  const worst = Math.max(...residual.deltaM.map(Math.abs));
  if (worst > src.maxAxisResidualMetres)
    throw new Error(
      `${src.file} : résidu à trois axes de ${worst.toFixed(1)} m, au-delà de ${src.maxAxisResidualMetres} m : ` +
        `les hauteurs ne sont pas relatives à l'ellipsoïde ${radii.join(' x ')} km`
    );
  const base = partlyMeasuredBase(
    src.file,
    grid,
    { values, minimum, maximum },
    src
  );
  for (let row = 0; row < grid.lines; row += 1) {
    const latitude = 90 - (row + 0.5) / grid.pixelsPerDegree;
    for (let col = 0; col < grid.samples; col += 1)
      values[row * grid.samples + col] +=
        triaxialRadiusM(
          radii,
          latitude,
          grid.westDeg + (col + 0.5) / grid.pixelsPerDegree
        ) -
        grid.radiusKm * 1000;
  }
  return {
    ...base,
    reference: {
      kind: 'triaxial-ellipsoid',
      radiiKm: radii,
      source: src.reference.source,
      heightUnit: '1 m',
      sourceElevationMetres: {
        minimum: Number(minimum.toFixed(1)),
        maximum: Number(maximum.toFixed(1)),
      },
      axisResidualMetres: residual.deltaM.map((d) => Number(d.toFixed(1))),
    },
  };
}

/** Ce que deux MNT à trous partagent : la transition vers la sphère, le masque de couverture, les parts écrites au manifeste. */
function partlyMeasuredBase(
  imageName,
  label,
  { values, minimum, maximum },
  src
) {
  let measuredSamples = 0;
  for (let k = 0; k < values.length; k += 1)
    if (!Number.isNaN(values[k])) measuredSamples += 1;
  console.log(
    `source ${imageName} : ${label.samples} x ${label.lines} à ${label.pixelsPerDegree} px/degré, rayon de ` +
      `référence ${label.radiusKm} km, ${((100 * measuredSamples) / values.length).toFixed(1)} % des échantillons ` +
      `mesurés (par cellule), extrêmes lus ${minimum.toFixed(1)} à ${maximum.toFixed(1)} m, ` +
      `grille à ${label.gridMismatchDeg.toFixed(4)}° du globe`
  );
  const transition = transitionToReference(values, label.samples, label.lines, {
    radiusKm: label.radiusKm,
    fadeKm: src.fadeKm,
  });
  const mask = buildCoverageMask(transition.state, label.samples, label.lines, {
    cellDeg: src.maskCellDeg,
    westDeg: label.westDeg,
  });
  const cellShare = (state) =>
    mask.cells.reduce((n, c) => n + (c === state ? 1 : 0), 0) /
    mask.cells.length;
  console.log(
    `couverture (aire) : mesuré ${(100 * transition.fractions.measured).toFixed(1)} %, transition ` +
      `${(100 * transition.fractions.edge).toFixed(1)} % (${src.fadeKm} km), sans mesure ` +
      `${(100 * transition.fractions.none).toFixed(1)} % ; masque ${mask.columns} x ${mask.rows} cellules de ` +
      `${src.maskCellDeg}° (mesurées ${(100 * cellShare(0)).toFixed(1)} %, bord ${(100 * cellShare(1)).toFixed(1)} %, ` +
      `sans mesure ${(100 * cellShare(2)).toFixed(1)} %, en nombre de cellules)`
  );
  const baseLabel = {
    productId: imageName,
    coordinateSystem: `Équirectangulaire, sphère de ${label.radiusKm} km, longitudes Est, méridien central ${label.centerLongDeg}°`,
    pixelsPerDegree: label.gridPixelsPerDegree,
    westDeg: label.westDeg,
    eastDeg: label.eastDeg,
    northDeg: label.northDeg,
    southDeg: label.southDeg,
    lines: label.lines,
    lineSamples: label.samples,
    quantumMetres: 1,
    tileQuantumMetres: src.quantumMetres,
    radiusKm: label.radiusKm,
  };
  // Les cellules décodées ne vont pas au manifeste : il porte `data`, leur forme compacte.
  const { cells: _cells, ...maskForManifest } = mask;
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, values),
    samples: values,
    water: null,
    geoid: null,
    measurement: {
      measuredFraction: Number(transition.fractions.measured.toFixed(4)),
      edgeFraction: Number(transition.fractions.edge.toFixed(4)),
      noneFraction: Number(transition.fractions.none.toFixed(4)),
      transitionKm: src.fadeKm,
      rule: 'mesuré : la valeur du MNT ; transition : surface lisse tendue depuis le bord mesuré, ramenée à la sphère de référence sur la largeur déclarée ; sans mesure : la sphère de référence (aucun relief)',
      measuredElevationMetres: {
        minimum: Number(minimum.toFixed(1)),
        maximum: Number(maximum.toFixed(1)),
        declaredByLabel: label.declaredStatistics !== null,
      },
      gridMismatchDeg: Number(label.gridMismatchDeg.toFixed(5)),
      mask: maskForManifest,
    },
  };
}

/**
 * UN SOCLE SANS AUCUNE MESURE, ET DES RELIEFS LOCAUX (lot 20, Europe). Aucun modèle global n'existe : le socle est l'ellipsoïde que
 * l'application dessine, et seules les aires qui portent un `dtm` ont un relief. Les altitudes de ces aires sont RELATIVES (la notice de
 * l'USGS le dit : « not tied to a global elevation reference ») : chacune se pose sur sa propre médiane, écrite au manifeste. Autour de
 * la mesure, la même transition que Pluton, sur la largeur que l'aire déclare.
 */
async function loadLocalDtms(set, cacheDir, grid) {
  const src = set.base.localDtms;
  const radii = src.reference.radiiKm;
  const datumKm = ficheRadiusKm(set.body);
  const aboveDatum = (latitude, longitude) =>
    triaxialRadiusM(radii, latitude, longitude) - datumKm * 1000;
  const labelOf = (productId, g) => ({
    productId,
    coordinateSystem: `Équirectangulaire, sphère de ${datumKm} km, longitudes Est`,
    pixelsPerDegree: g.pixelsPerDegree,
    westDeg: g.westDeg,
    eastDeg: g.westDeg + g.samples / g.pixelsPerDegree,
    northDeg: g.northDeg,
    southDeg: g.northDeg - g.lines / g.pixelsPerDegree,
    lines: g.lines,
    lineSamples: g.samples,
    quantumMetres: 1,
    tileQuantumMetres: src.quantumMetres,
    radiusKm: datumKm,
  });
  const demOf = (productId, g, heightAt) => {
    const values = new Float32Array(g.samples * g.lines);
    for (let row = 0; row < g.lines; row += 1) {
      const latitude = g.northDeg - (row + 0.5) / g.pixelsPerDegree;
      for (let col = 0; col < g.samples; col += 1)
        values[row * g.samples + col] =
          heightAt(row * g.samples + col) +
          aboveDatum(latitude, g.westDeg + (col + 0.5) / g.pixelsPerDegree);
    }
    const label = labelOf(productId, g);
    return { label, dem: new DemGrid(label, values), values };
  };
  const sphereKm2 = 4 * Math.PI * datumKm ** 2;
  const share = { measured: 0, edge: 0 };
  const relative = [];
  const locals = [];
  const areas = [];
  for (const area of set.areas) {
    const { url, sha256, fadeKm } = area.dtm;
    const name = url.split('/').pop();
    const file = await cachedFile(url, cacheDir);
    const seen = createHash('sha256').update(file).digest('hex');
    if (seen !== sha256)
      throw new Error(`${name} : SHA-256 ${seen}, la cible attend ${sha256}`);
    const own = localEquirectangularGrid(readTiffTags(file), name);
    if (own.radiusKm !== datumKm)
      throw new Error(
        `${name} : sphère de ${own.radiusKm} km, la fiche dit ${datumKm} km`
      );
    const { data, info } = await sharp(join(cacheDir, name))
      .extractChannel(0)
      .raw({ depth: 'float' })
      .toBuffer({ resolveWithObject: true });
    if (info.width !== own.width || info.height !== own.height)
      throw new Error(`${name} : dimensions lues et déclarées différentes`);
    const source = new Float32Array(
      data.buffer,
      data.byteOffset,
      own.width * own.height
    );
    const sorted = source.filter((v) => v > -1e30).sort();
    if (sorted.length === 0) throw new Error(`${name} : aucune mesure`);
    const median = sorted[sorted.length >> 1];
    // L'emprise à cuire : la mesure et sa transition ; la grille locale couvre les tuiles du niveau le plus grossier, marge comprise.
    const fadeLat = (fadeKm * 180) / Math.PI / datumKm;
    const south = own.northDeg - own.height / own.pixelsPerDegree;
    const fadeLon =
      fadeLat /
      Math.cos(
        (Math.max(Math.abs(own.northDeg), Math.abs(south)) * Math.PI) / 180
      );
    const box = {
      west: own.westDeg - fadeLon,
      east: own.westDeg + own.width / own.pixelsPerDegree + fadeLon,
      north: own.northDeg + fadeLat,
      south: south - fadeLat,
    };
    if (box.east > 180)
      throw new Error(`${name} : la transition passe l'antiméridien`);
    const around = tilesForBox(grid, Math.min(...area.levels), box).map((t) =>
      tileBounds(grid, t.level, t.row, t.column)
    );
    const ppd = own.pixelsPerDegree;
    const left =
      Math.ceil((own.westDeg - Math.min(...around.map((b) => b.west))) * ppd) +
      1;
    const top =
      Math.ceil(
        (Math.max(...around.map((b) => b.north)) - own.northDeg) * ppd
      ) + 1;
    const g = {
      pixelsPerDegree: ppd,
      westDeg: own.westDeg - left / ppd,
      northDeg: own.northDeg + top / ppd,
      samples:
        left +
        Math.ceil(
          (Math.max(...around.map((b) => b.east)) - own.westDeg) * ppd
        ) +
        1,
      lines:
        top +
        Math.ceil(
          (own.northDeg - Math.min(...around.map((b) => b.south))) * ppd
        ) +
        1,
    };
    const heights = new Float32Array(g.samples * g.lines).fill(NaN);
    for (let y = 0; y < own.height; y += 1)
      for (let x = 0; x < own.width; x += 1) {
        const v = source[y * own.width + x];
        if (v > -1e30) heights[(y + top) * g.samples + x + left] = v - median;
      }
    const t = transitionToReference(heights, g.samples, g.lines, {
      radiusKm: datumKm,
      fadeKm,
      local: { northDeg: g.northDeg, pixelsPerDegree: ppd },
    });
    share.measured += t.areaKm2.measured / sphereKm2;
    share.edge += t.areaKm2.edge / sphereKm2;
    // Le masque s'arrête à la transition : au-delà, le masque du globe répond déjà « sans mesure ».
    const maskLeft = Math.max(0, Math.floor((box.west - g.westDeg) * ppd));
    const maskTop = Math.max(0, Math.floor((g.northDeg - box.north) * ppd));
    const maskWidth =
      Math.min(g.samples, Math.ceil((box.east - g.westDeg) * ppd)) - maskLeft;
    const maskHeight =
      Math.min(g.lines, Math.ceil((g.northDeg - box.south) * ppd)) - maskTop;
    const near = new Uint8Array(maskWidth * maskHeight);
    for (let y = 0; y < maskHeight; y += 1)
      near.set(
        t.state.subarray(
          (y + maskTop) * g.samples + maskLeft,
          (y + maskTop) * g.samples + maskLeft + maskWidth
        ),
        y * maskWidth
      );
    locals.push(
      buildLocalMask(near, maskWidth, maskHeight, {
        factor: src.maskFactor,
        pixelsPerDegree: ppd,
        westDeg: g.westDeg + maskLeft / ppd,
        northDeg: g.northDeg - maskTop / ppd,
      })
    );
    relative.push({
      id: area.id,
      medianMetres: Number(median.toFixed(1)),
      minimumMetres: Number((sorted[0] - median).toFixed(1)),
      maximumMetres: Number((sorted.at(-1) - median).toFixed(1)),
      transitionKm: fadeKm,
    });
    const local = demOf(name, g, (k) => heights[k]);
    // Un niveau par entrée de couverture : l'emprise d'une entrée est celle de ses tuiles, plus large au niveau le plus grossier.
    for (const level of area.levels)
      areas.push({ ...area, levels: [level], local: { ...local, box } });
    console.log(
      `relief local ${name} : ${own.width} x ${own.height} à ${ppd.toFixed(2)} px/degré, médiane ${median.toFixed(1)} m ` +
        `(${relative.at(-1).minimumMetres} à ${relative.at(-1).maximumMetres} m autour), ${Math.round(t.areaKm2.measured)} km² mesurés`
    );
  }
  const base = demOf(
    'ellipsoïde de référence, aucune mesure',
    {
      pixelsPerDegree: 4,
      westDeg: -180,
      northDeg: 90,
      samples: 1440,
      lines: 720,
    },
    () => 0
  );
  const flat = buildCoverageMask(new Uint8Array(360 * 180).fill(2), 360, 180, {
    cellDeg: src.maskCellDeg,
    westDeg: -180,
  });
  const { cells: _cells, ...mask } = flat;
  return {
    baseLabel: base.label,
    baseDem: base.dem,
    samples: base.values,
    water: null,
    geoid: null,
    areas,
    measurement: {
      measuredFraction: Number(share.measured.toFixed(6)),
      edgeFraction: Number(share.edge.toFixed(6)),
      noneFraction: Number((1 - share.measured - share.edge).toFixed(6)),
      transitionKm: Math.max(...set.areas.map((a) => a.dtm.fadeKm)),
      rule: "mesuré : la valeur du relief local, moins la médiane de l'aire ; transition : surface lisse tendue depuis le bord mesuré, ramenée à la surface de référence ; ailleurs : la surface de référence (aucun relief)",
      mask: { ...mask, locals },
    },
    reference: {
      kind: 'triaxial-ellipsoid',
      radiiKm: radii,
      source: src.reference.source,
      heightUnit: '1 m',
      relative: true,
      areas: relative,
    },
  };
}

/**
 * Un GeoTIFF flottant d'ETOPO, lu en entier : ses balises (emprise EXACTE attendue, le globe par
 * défaut) et ses valeurs. Une source à trous est refusée : on ne comble pas.
 */
async function readFloatGeoTiff(url, cacheDir, expected) {
  const name = url.split('/').pop();
  const bytes = await cachedFile(url, cacheDir);
  const grid = geoTiffGrid(bytes, name, expected);
  // `sharp` relit le fichier depuis le disque : garder 466 Mo en double ne sert à rien.
  const { data, info } = await sharp(join(cacheDir, name), {
    limitInputPixels: false,
  })
    .extractChannel(0)
    .raw({ depth: 'float' })
    .toBuffer({ resolveWithObject: true });
  if (info.width !== grid.width || info.height !== grid.height)
    throw new Error(
      `${name} : sharp rend ${info.width} x ${info.height}, les balises ${grid.width} x ${grid.height}`
    );
  const values = new Float32Array(
    data.buffer,
    data.byteOffset,
    grid.width * grid.height
  );
  if (grid.noData !== undefined) {
    let holes = 0;
    for (const value of values) if (value === grid.noData) holes += 1;
    if (holes > 0)
      throw new Error(
        `${name} : ${holes} échantillons sans mesure, refus de combler`
      );
  }
  return { name, grid, values };
}

/**
 * LE SOCLE D'UN GEOTIFF (lot 48, la Terre) : ETOPO 2022, surface ET géoïde, plus le masque d'eau.
 *
 * ETOPO publie des hauteurs au-dessus du GÉOÏDE EGM2008, en flottants. Le cuiseur ne place que
 * des RAYONS (règle de la ligne 45.3 : une hauteur rapportée à un géoïde n'est pas un rayon, et
 * posée sur une sphère elle met les pôles 21 km trop haut sur la Terre). On la convertit donc
 * ici, cellule par cellule, en distance au centre : rayon du globe RENDU dans cette direction
 * (l'ellipsoïde du noyau PCK, celui que l'application dessine) + ondulation du géoïde publiée
 * par ETOPO pour ce même géoïde + hauteur. Le rayon de référence des tuiles est celui de la
 * fiche, comme ailleurs. Ce que cette conversion néglige est écrit : la latitude d'ETOPO est
 * GÉODÉSIQUE, et l'application la pose comme une direction (l'imagerie aussi, donc les deux
 * restent l'une sur l'autre) ; l'écart de rayon qui en résulte est borné par 75 m vers 45°.
 *
 * Le quantum ne vient pas d'une étiquette : la source est en flottants. Il est DÉCLARÉ par la
 * cible (1 m, sous la précision verticale publiée d'ETOPO), et c'est le seul nombre de la cuisson
 * qui ne soit pas lu.
 */
async function loadGeoTiffBase(set, cacheDir) {
  const source = set.base.geotiff;
  if (source.quantumMetres !== 1)
    throw new Error(
      `${set.id} : quantum ${source.quantumMetres} m, seul 1 m est lu (les échantillons sont en mètres)`
    );
  const surface = await readFloatGeoTiff(source.surface, cacheDir);
  const geoid = await readFloatGeoTiff(source.geoid, cacheDir);
  for (const key of [
    'width',
    'height',
    'westDeg',
    'northDeg',
    'pixelsPerDegree',
  ])
    if (Math.abs(surface.grid[key] - geoid.grid[key]) > 1e-9)
      throw new Error(
        `${geoid.name} : ${key} ${geoid.grid[key]}, la surface dit ${surface.grid[key]}`
      );
  const { width, height, pixelsPerDegree } = surface.grid;
  console.log(
    `source ${surface.name} : ${width} x ${height} à ${pixelsPerDegree} px/degré, ` +
      `attachée au ${surface.grid.attachedTo === 'corner' ? 'coin' : 'centre'} ; géoïde ${geoid.name} ` +
      `attaché au ${geoid.grid.attachedTo === 'corner' ? 'coin' : 'centre'}, mêmes centres`
  );

  const waterMask = await readWaterMask(source.water, width, height, cacheDir);
  const { dryLand, bodies: water } = levelWater(
    surface.values,
    waterMask,
    width,
    height
  );
  console.log(
    `terre sèche au-dessus de ${dryLand.lowestFlatWaterMetres} m (surface d'eau plate la plus basse, ` +
      `${dryLand.at.latitudeDeg.toFixed(2)}, ${dryLand.at.longitudeDeg.toFixed(2)}) : ` +
      `${dryLand.cellsTurnedToWater} cellules de « terre » plus basses rendues à l'eau, ` +
      `${dryLand.shoreCellsFlooded} cellules de rive sous une eau voisine`
  );
  for (const body of water.slice(0, 12))
    console.log(
      `eau ${body.kind} ${body.latitudeDeg.toFixed(2)}, ${body.longitudeDeg.toFixed(2)} : ` +
        `${body.cells} cellules, niveau ${body.levelMetres} m, fond ${body.deepestMetres} m`
    );
  console.log(`${water.length} étendues ramenées à leur niveau`);

  // LE RELIEF DES TERRES, par cellule d'un quart de degré : où cuire ETOPO 15″ (`bakeFine`). Lu
  // AVANT la conversion en rayons, sinon l'ellipsoïde (plusieurs km sur quelques degrés) s'y
  // mêlerait ; sur la terre seule (> 0 m), sinon toute côte compterait la profondeur de la mer.
  const reliefStep = Math.round(pixelsPerDegree / RELIEF_CELLS_PER_DEGREE);
  const reliefWidth = 360 * RELIEF_CELLS_PER_DEGREE;
  const reliefHeight = 180 * RELIEF_CELLS_PER_DEGREE;
  const landMin = new Float32Array(reliefWidth * reliefHeight).fill(Infinity);
  const landMax = new Float32Array(reliefWidth * reliefHeight).fill(-Infinity);
  for (let row = 0; row < height; row += 1) {
    const r = Math.floor(row / reliefStep) * reliefWidth;
    for (let column = 0; column < width; column += 1) {
      const h = surface.values[row * width + column];
      if (!(h > 0)) continue;
      const cell = r + Math.floor(column / reliefStep);
      if (h < landMin[cell]) landMin[cell] = h;
      if (h > landMax[cell]) landMax[cell] = h;
    }
  }

  let geoidMin = Number.POSITIVE_INFINITY;
  let geoidMax = Number.NEGATIVE_INFINITY;
  for (const value of geoid.values) {
    if (value < geoidMin) geoidMin = value;
    if (value > geoidMax) geoidMax = value;
  }
  const figure = renderFigure(set.body, null);
  const datumKm = figure.radiusKm;
  const heights = surface.values;
  for (let row = 0; row < height; row += 1) {
    const latitude = 90 - (row + 0.5) / pixelsPerDegree;
    for (let column = 0; column < width; column += 1) {
      const longitude = -180 + (column + 0.5) / pixelsPerDegree;
      const cell = row * width + column;
      const ellipsoidM =
        (renderRadiusAt(figure, latitude, longitude) - datumKm) * 1000;
      heights[cell] = ellipsoidM + geoid.values[cell] + heights[cell];
    }
  }
  const baseLabel = {
    productId: surface.name,
    coordinateSystem: 'GEODETIC (WGS 84 + EGM2008), posée comme direction',
    pixelsPerDegree,
    westDeg: -180,
    eastDeg: 180,
    northDeg: 90,
    southDeg: -90,
    lines: height,
    lineSamples: width,
    quantumMetres: 1,
    radiusKm: datumKm,
  };
  return {
    baseLabel,
    baseDem: new DemGrid(baseLabel, heights),
    samples: heights,
    geoid: {
      productId: geoid.name,
      // L'écart publié entre hauteur au-dessus du géoïde et hauteur au-dessus de l'ellipsoïde :
      // il borne ce qu'une garde peut affirmer sur une tuile sans relire le géoïde.
      minimumMetres: Math.floor(geoidMin * 10) / 10,
      maximumMetres: Math.ceil(geoidMax * 10) / 10,
    },
    fine: {
      landMin,
      landMax,
      reliefWidth,
      waterMask,
      maskPixelsPerDegree: pixelsPerDegree,
      maskWidth: width,
      maskHeight: height,
      figure,
      datumKm,
    },
    water: {
      mask: source.water.template.replace(
        '{TileMatrix}',
        String(source.water.level)
      ),
      rule: WATER_RULE,
      dryLand,
      bodies: water,
    },
  };
}

/**
 * Le masque d'eau sur la grille de la source : tuiles PNG de NASA GIBS (eau opaque, terre
 * transparente, lu dans sa palette publiée), prises au plus proche du centre de chaque cellule.
 * Les tuiles sont gardées en cache : 800 requêtes au niveau 5, une fois.
 */
async function readWaterMask(water, width, height, cacheDir) {
  const tileSize = water.tileSizePx;
  const columns = water.columns;
  const rows = water.rows;
  const maskWidth = columns * tileSize;
  const maskHeight = rows * tileSize;
  if (maskWidth / maskHeight !== 2)
    throw new Error(
      `masque d'eau ${columns} x ${rows} tuiles : pas un globe 2:1`
    );
  const mask = new Uint8Array(maskWidth * maskHeight);
  const dir = join(cacheDir, 'modis-water-mask', String(water.level));
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1) {
      const path = join(dir, String(row), `${column}.png`);
      if (!existsSync(path)) {
        const url = water.template
          .replace('{TileMatrix}', String(water.level))
          .replace('{TileRow}', String(row))
          .replace('{TileCol}', String(column));
        const response = await fetch(url);
        // Une erreur GIBS peut venir en 200 : le type de contenu tranche, pas le code.
        if (
          !response.ok ||
          response.headers.get('content-type') !== 'image/png'
        )
          throw new Error(
            `${url} : HTTP ${response.status} ${response.headers.get('content-type')}`
          );
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, Buffer.from(await response.arrayBuffer()));
      }
      const { data, info } = await sharp(readFileSync(path))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      if (info.width !== tileSize || info.height !== tileSize)
        throw new Error(
          `${path} : ${info.width} x ${info.height}, attendu ${tileSize}`
        );
      for (let y = 0; y < tileSize; y += 1)
        for (let x = 0; x < tileSize; x += 1)
          mask[(row * tileSize + y) * maskWidth + column * tileSize + x] =
            data[(y * tileSize + x) * 4 + 3] > 127 ? 1 : 0;
    }
  const out = new Uint8Array(width * height);
  for (let j = 0; j < height; j += 1) {
    const my = Math.min(
      maskHeight - 1,
      Math.floor(((j + 0.5) / height) * maskHeight)
    );
    for (let i = 0; i < width; i += 1) {
      const mx = Math.min(
        maskWidth - 1,
        Math.floor(((i + 0.5) / width) * maskWidth)
      );
      out[j * width + i] = mask[my * maskWidth + mx];
    }
  }
  return out;
}

async function bakeSet(set, { cacheDir, dryRun }) {
  console.log(`
=== ${set.id} (${set.body}) ===`);
  const grid = imageryGrid(set.body, set.gridOf);
  const baseLevels = set.base.levels ?? [set.base.level];
  const {
    baseLabel,
    baseDem,
    samples,
    water,
    geoid,
    fine: fineContext,
    filled,
    measurement,
    reference,
    areas: localAreas,
  } = set.base.localDtms
    ? await loadLocalDtms(set, cacheDir, grid)
    : set.base.geotiff
      ? await loadGeoTiffBase(set, cacheDir)
      : set.base.projectedGeoTiff
        ? await loadProjectedGeoTiffBase(set, cacheDir)
        : set.base.gtdr
          ? await loadGtdrBase(set, cacheDir)
          : set.base.ellipsoidalGeoTiff
            ? await loadEllipsoidalGeoTiffBase(set, cacheDir)
            : set.base.pds4Dtm
              ? await loadPds4DtmBase(set, cacheDir)
              : set.base.partialGeoTiff
                ? await loadPartialGeoTiffBase(set, cacheDir)
                : await loadPdsBase(set, cacheDir);
  const poles = {
    north: baseDem.rowMean(0),
    south: baseDem.rowMean(baseLabel.lines - 1),
  };
  console.log(
    `pôles (moyenne de la ligne extrême) : nord ${poles.north.toFixed(1)} m, ` +
      `sud ${poles.south.toFixed(1)} m`
  );

  // Le quantum des TUILES : celui de la source (0,5 m pour Mercure, 1 m pour le GTDR), même quand ses
  // échantillons ont été convertis en mètres flottants pour la lecture.
  const quantum = baseLabel.tileQuantumMetres ?? baseLabel.quantumMetres;
  const entries = [];
  const entryIndex = new Map();
  const coverage = [];
  let minElevation = Number.POSITIVE_INFINITY;
  let maxElevation = Number.NEGATIVE_INFINITY;

  // La figure du globe rendu : ajustée ici quand la cible le demande, sinon lue (PCK ou sphère).
  const fitted =
    set.figure === 'fit'
      ? fitOblate(samples, baseLabel, FIT_SAMPLE_STEP)
      : null;
  if (fitted)
    console.log(
      `ellipsoïde ajusté : ${fitted.radiiKm.join(' x ')} km, résidu ${fitted.residualKm.rms} km rms ` +
        `(${fitted.residualKm.minimum} à ${fitted.residualKm.maximum} km)`
    );
  const figure = renderFigure(set.body, fitted);
  // Le plancher : le plus petit rapport, sur TOUS les échantillons cuits, entre le rayon mesuré et
  // le rayon du globe rendu dans la même direction. L'enveloppe abaissée de ce facteur reste sous
  // le relief partout, et ne descend pas plus bas : sur Cérès, l'ancienne règle (minimum des
  // hauteurs rapporté à une sphère) l'aurait rétrécie de 8 % au lieu de 1,5 %.
  let floorRatio = Number.POSITIVE_INFINITY;
  const datumKm = baseLabel.radiusKm;

  const emit = (level, row, column, values) => {
    const b = tileBounds(grid, level, row, column);
    for (let j = 0; j < TILE_SAMPLES; j += 1) {
      const latitude = b.north - ((b.north - b.south) * j) / (TILE_SAMPLES - 1);
      for (let i = 0; i < TILE_SAMPLES; i += 1) {
        const dn = values[j * TILE_SAMPLES + i];
        const m = dn * quantum;
        if (m < minElevation) minElevation = m;
        if (m > maxElevation) maxElevation = m;
        const longitude = b.west + ((b.east - b.west) * i) / (TILE_SAMPLES - 1);
        const ratio =
          (datumKm + m / 1000) / renderRadiusAt(figure, latitude, longitude);
        if (ratio < floorRatio) floorRatio = ratio;
      }
    }
    // Deux aires dont les emprises se recouvrent (Sputnik Planitia et Hillary Montes) cuisent la même tuile : une
    // seule adresse, une seule entrée (le manifeste comptait deux fois ses tuiles et ses octets).
    const entry = {
      level,
      row,
      column,
      bytes: encodeTile(level, row, column, values, quantum, 0),
    };
    const key = `${level}/${row}/${column}`;
    const known = entryIndex.get(key);
    if (known === undefined) {
      entryIndex.set(key, entries.length);
      entries.push(entry);
    } else {
      // La dernière cuisson l'emporte, comme avant : c'était déjà le fichier écrit en dernier.
      entries[known] = entry;
    }
  };

  // Socle global, à chaque niveau déclaré : une tuile d'imagerie ne prend qu'un relief de niveau
  // inférieur ou égal au sien (`core/heightPyramid.ts`), donc un socle qui commence trop fin
  // laisserait les premiers niveaux de l'imagerie plats. Sur la Terre, l'imagerie commence au
  // niveau 3 de GIBS.
  for (const level of baseLevels) {
    const baseTiles = tilesForBox(grid, level, {
      west: -180,
      east: 180,
      north: 90,
      south: -90,
    });
    console.log(`socle niveau ${level} : ${baseTiles.length} tuiles`);
    for (const tile of baseTiles)
      emit(
        tile.level,
        tile.row,
        tile.column,
        bakeTile(
          baseDem,
          grid,
          tile.level,
          tile.row,
          tile.column,
          quantum,
          poles
        )
      );
  }
  coverage.push({
    level: Math.max(...baseLevels),
    ...(baseLevels.length > 1
      ? { levels: [...baseLevels].sort((a, b) => a - b) }
      : {}),
    global: true,
    sourcePixelsPerDegree: baseLabel.pixelsPerDegree,
    sourceProductId: baseLabel.productId,
    // Les trous de la source, comblés ET déclarés : jamais une mesure (`height-sources.fillHoles`).
    ...(filled && filled.holes > 0
      ? {
          filled: {
            fraction: Number(filled.filledFraction.toFixed(4)),
            samples: filled.holes,
            rule: 'pyramide push-pull : moyenne des échantillons mesurés voisins, aucun détail ajouté',
          },
        }
      : {}),
    // Une grille globale n'est pas une couverture complète (Pluton, Charon) : les parts et le masque.
    ...(measurement ? { measurement } : {}),
  });

  // ETOPO 15″ SUR LES GRANDS RELIEFS (lot 48, pas 8). À 60″, à 3 km du sol, les crêtes sont rondes
  // et molles (mesuré au-dessus du Mont-Blanc, pas 5). Le global à 15″ demanderait de refaire la
  // règle de l'eau tuile par tuile (3,7 milliards de cellules) : on cuit d'abord les BOÎTES du
  // niveau `boxLevel` dont le relief des terres dépasse `minReliefMetres`, mesuré sur le socle
  // lu. Chaque boîte est cuite ENTIÈREMENT au niveau fin, donc une tuile d'imagerie qui y tombe
  // trouve toujours sa tuile de hauteurs (le moteur ne prend qu'une emprise qui la contient).
  // L'eau n'est pas recalculée : là où le masque dit « eau », c'est la valeur du socle, déjà
  // ramenée à son niveau, qui est prise.
  const fine = set.base.geotiff?.fine;
  if (fine && fineContext) {
    const ctx = fineContext;
    const ppd = fine.pixelsPerDegree;
    const reliefAt = (b) => {
      let lo = Infinity;
      let hi = -Infinity;
      const r0 = Math.max(
        0,
        Math.floor((90 - b.north) * RELIEF_CELLS_PER_DEGREE)
      );
      const r1 = Math.min(
        180 * RELIEF_CELLS_PER_DEGREE,
        Math.ceil((90 - b.south) * RELIEF_CELLS_PER_DEGREE)
      );
      const c0 = Math.floor((b.west + 180) * RELIEF_CELLS_PER_DEGREE);
      const c1 = Math.ceil((b.east + 180) * RELIEF_CELLS_PER_DEGREE);
      for (let r = r0; r < r1; r += 1)
        for (let c = c0; c < c1; c += 1) {
          const cell =
            r * ctx.reliefWidth + ((c + ctx.reliefWidth) % ctx.reliefWidth);
          if (ctx.landMin[cell] < lo) lo = ctx.landMin[cell];
          if (ctx.landMax[cell] > hi) hi = ctx.landMax[cell];
        }
      return hi > lo ? hi - lo : 0;
    };
    const boxes = tilesForBox(grid, fine.boxLevel, {
      west: -180,
      east: 180,
      north: 90,
      south: -90,
    })
      .map((t) => ({
        ...t,
        bounds: tileBounds(grid, t.level, t.row, t.column),
      }))
      .map((t) => ({ ...t, relief: reliefAt(t.bounds) }))
      .filter((t) => t.relief > fine.minReliefMetres);
    console.log(
      `ETOPO 15″ : ${boxes.length} boîtes de niveau ${fine.boxLevel} au relief des terres > ` +
        `${fine.minReliefMetres} m, cuites au niveau ${fine.level}`
    );

    // Les tuiles sources (15° x 15°, coin nord-ouest dans le nom), gardées tant qu'elles servent.
    const sourceName = (north, west) =>
      `${north >= 0 ? 'N' : 'S'}${String(Math.abs(north)).padStart(2, '0')}` +
      `${west >= 0 ? 'E' : 'W'}${String(Math.abs(west)).padStart(3, '0')}`;
    const sources = new Map();
    const source = async (north, west) => {
      const key = sourceName(north, west);
      if (!sources.has(key)) {
        const expected = { west, east: west + 15, north, south: north - 15 };
        const url = (kind) => fine[kind].replace('{tile}', key);
        const surface = await readFloatGeoTiff(
          url('surface'),
          cacheDir,
          expected
        );
        const geoid = await readFloatGeoTiff(url('geoid'), cacheDir, expected);
        if (
          surface.grid.pixelsPerDegree !== ppd ||
          geoid.grid.pixelsPerDegree !== ppd
        )
          throw new Error(
            `${key} : ${surface.grid.pixelsPerDegree} px/degré, la cible dit ${ppd}`
          );
        sources.set(key, { surface: surface.values, geoid: geoid.values });
      }
      return sources.get(key);
    };

    let fineTiles = 0;
    let finestSamples = 0;
    let finestFallback = 0;
    for (const box of boxes) {
      const b = box.bounds;
      // Fenêtre d'échantillons de 15″ couvrant la boîte, avec une marge d'un échantillon pour
      // l'interpolation bilinéaire. Centres en `ouest + (i + 0,5) / ppd`, comme la source.
      const west = Math.floor(b.west * ppd - 1) / ppd;
      const north = Math.ceil(b.north * ppd + 1) / ppd;
      const columns = Math.round((b.east - b.west) * ppd) + 2;
      const rows = Math.round((b.north - b.south) * ppd) + 2;
      const values = new Float32Array(columns * rows);
      // Les sources de la boîte, chargées d'avance : la boucle par cellule reste synchrone. Une
      // boîte (moins de 15°) touche au plus deux sources par dimension : ses quatre coins suffisent.
      const needed = new Map();
      for (const latitude of [north - 0.5 / ppd, north - (rows - 0.5) / ppd])
        for (const lon of [west + 0.5 / ppd, west + (columns - 0.5) / ppd]) {
          const lat = Math.max(-89.999, Math.min(89.999, latitude));
          const longitude = ((((lon + 180) % 360) + 360) % 360) - 180;
          const tileNorth = Math.floor(lat / 15) * 15 + 15;
          const tileWest = Math.floor(longitude / 15) * 15;
          needed.set(sourceName(tileNorth, tileWest), [tileNorth, tileWest]);
        }
      const loaded = new Map();
      for (const [key, [n, w]] of needed) loaded.set(key, await source(n, w));
      for (let j = 0; j < rows; j += 1) {
        const latitude = Math.max(
          -89.999,
          Math.min(89.999, north - (j + 0.5) / ppd)
        );
        for (let i = 0; i < columns; i += 1) {
          let longitude = west + (i + 0.5) / ppd;
          if (longitude >= 180) longitude -= 360;
          if (longitude < -180) longitude += 360;
          const maskRow = Math.min(
            ctx.maskHeight - 1,
            Math.floor((90 - latitude) * ctx.maskPixelsPerDegree)
          );
          const maskColumn = Math.min(
            ctx.maskWidth - 1,
            Math.floor((longitude + 180) * ctx.maskPixelsPerDegree)
          );
          if (ctx.waterMask[maskRow * ctx.maskWidth + maskColumn]) {
            values[j * columns + i] = baseDem.elevationAt(latitude, longitude);
            continue;
          }
          const tileNorth = Math.floor(latitude / 15) * 15 + 15;
          const tileWest = Math.floor(longitude / 15) * 15;
          const src = loaded.get(sourceName(tileNorth, tileWest));
          if (!src)
            throw new Error(
              `source ${sourceName(tileNorth, tileWest)} non chargée pour la boîte`
            );
          const x = Math.min(
            15 * ppd - 1,
            Math.floor((longitude - tileWest) * ppd)
          );
          const y = Math.min(
            15 * ppd - 1,
            Math.floor((tileNorth - latitude) * ppd)
          );
          const at = y * 15 * ppd + x;
          const ellipsoidM =
            (renderRadiusAt(ctx.figure, latitude, longitude) - ctx.datumKm) *
            1000;
          values[j * columns + i] =
            ellipsoidM + src.geoid[at] + src.surface[at];
        }
      }
      const label = {
        productId: 'ETOPO_2022_v1_15s',
        pixelsPerDegree: ppd,
        westDeg: west,
        eastDeg: west + columns / ppd,
        northDeg: north,
        southDeg: north - rows / ppd,
        lines: rows,
        lineSamples: columns,
        quantumMetres: 1,
        radiusKm: ctx.datumKm,
      };
      const dem = new DemGrid(label, values);
      for (const tile of tilesForBox(grid, fine.level, b)) {
        emit(
          tile.level,
          tile.row,
          tile.column,
          bakeTile(dem, grid, tile.level, tile.row, tile.column, quantum, poles)
        );
        fineTiles += 1;
      }
      // LE RELIEF À 5″ (lot 53, pas 3) : la même boîte, recuite aux niveaux plus fins depuis le
      // Copernicus DEM GLO-30, tiré et réduit à 5″ par `scripts/pull-glo30.mjs`. Même masque
      // d'eau et même géoïde que l'étape à 15″ (GLO-30 est en altitudes EGM2008, comme le
      // géoïde d'ETOPO) ; un degré absent de GLO-30 (la mer) ou pas encore tiré retombe sur la
      // valeur ETOPO de la même formule, et le compte en est publié.
      let finestLevels = [];
      const finest = set.base.geotiff?.finest;
      if (finest) {
        const fppd = finest.pixelsPerDegree;
        const fWest = Math.floor(b.west * fppd - 1) / fppd;
        const fNorth = Math.ceil(b.north * fppd + 1) / fppd;
        const fColumns = Math.round((b.east - b.west) * fppd) + 2;
        const fRows = Math.round((b.north - b.south) * fppd) + 2;
        const fValues = new Float32Array(fColumns * fRows);
        const cells = new Map();
        const cellAt = (south, westDeg) => {
          const key = `${south},${westDeg}`;
          if (!cells.has(key)) {
            const name =
              `${south >= 0 ? 'N' : 'S'}${String(Math.abs(south)).padStart(2, '0')}` +
              `${westDeg >= 0 ? 'E' : 'W'}${String(Math.abs(westDeg)).padStart(3, '0')}`;
            const path = join(ROOT, finest.cells, `${name}.i16`);
            if (existsSync(path)) {
              const raw = readFileSync(path);
              cells.set(
                key,
                new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2)
              );
            } else cells.set(key, null);
          }
          return cells.get(key);
        };
        for (let j = 0; j < fRows; j += 1) {
          const latitude = Math.max(
            -89.999,
            Math.min(89.999, fNorth - (j + 0.5) / fppd)
          );
          for (let i = 0; i < fColumns; i += 1) {
            let longitude = fWest + (i + 0.5) / fppd;
            if (longitude >= 180) longitude -= 360;
            if (longitude < -180) longitude += 360;
            const maskRow = Math.min(
              ctx.maskHeight - 1,
              Math.floor((90 - latitude) * ctx.maskPixelsPerDegree)
            );
            const maskColumn = Math.min(
              ctx.maskWidth - 1,
              Math.floor((longitude + 180) * ctx.maskPixelsPerDegree)
            );
            if (ctx.waterMask[maskRow * ctx.maskWidth + maskColumn]) {
              fValues[j * fColumns + i] = baseDem.elevationAt(
                latitude,
                longitude
              );
              continue;
            }
            const tileNorth = Math.floor(latitude / 15) * 15 + 15;
            const tileWest = Math.floor(longitude / 15) * 15;
            const src = loaded.get(sourceName(tileNorth, tileWest));
            if (!src)
              throw new Error(
                `source ${sourceName(tileNorth, tileWest)} non chargée pour la boîte`
              );
            const x = Math.min(
              15 * ppd - 1,
              Math.floor((longitude - tileWest) * ppd)
            );
            const y = Math.min(
              15 * ppd - 1,
              Math.floor((tileNorth - latitude) * ppd)
            );
            const at = y * 15 * ppd + x;
            const ellipsoidM =
              (renderRadiusAt(ctx.figure, latitude, longitude) - ctx.datumKm) *
              1000;
            const cellSouth = Math.floor(latitude);
            const cellWest = Math.floor(longitude);
            const cell = cellAt(cellSouth, cellWest);
            let orthometric = src.surface[at];
            if (cell) {
              const row = Math.min(
                fppd - 1,
                Math.floor((cellSouth + 1 - latitude) * fppd)
              );
              const column = Math.min(
                fppd - 1,
                Math.floor((longitude - cellWest) * fppd)
              );
              const v = cell[row * fppd + column];
              if (v !== finest.noData) {
                orthometric = v;
                finestSamples += 1;
              } else finestFallback += 1;
            } else finestFallback += 1;
            fValues[j * fColumns + i] =
              ellipsoidM + src.geoid[at] + orthometric;
          }
        }
        const fDem = new DemGrid(
          {
            productId: finest.productId,
            pixelsPerDegree: fppd,
            westDeg: fWest,
            eastDeg: fWest + fColumns / fppd,
            northDeg: fNorth,
            southDeg: fNorth - fRows / fppd,
            lines: fRows,
            lineSamples: fColumns,
            quantumMetres: 1,
            radiusKm: ctx.datumKm,
          },
          fValues
        );
        for (const level of finest.levels)
          for (const tile of tilesForBox(grid, level, b)) {
            emit(
              tile.level,
              tile.row,
              tile.column,
              bakeTile(
                fDem,
                grid,
                tile.level,
                tile.row,
                tile.column,
                quantum,
                poles
              )
            );
            fineTiles += 1;
          }
        finestLevels = finest.levels;
      }
      coverage.push({
        level: fine.level,
        levels: [fine.level, ...finestLevels],
        bounds: b,
        reliefMetres: Math.round(box.relief),
        sourcePixelsPerDegree: ppd,
        sourceProductId: 'ETOPO_2022_v1_15s (surface + géoïde)',
        ...(finestLevels.length > 0
          ? {
              finestPixelsPerDegree: set.base.geotiff.finest.pixelsPerDegree,
              finestProductId: set.base.geotiff.finest.productId,
            }
          : {}),
      });
      // Au-delà de huit paires gardées (≈ 100 Mo chacune), on libère celles que cette boîte n'a pas
      // lues : les boîtes voisines, cuites ensuite, sont les plus susceptibles de les reprendre.
      if (sources.size > 8)
        for (const key of [...sources.keys()])
          if (!needed.has(key)) sources.delete(key);
    }
    console.log(
      `ETOPO 15″ : ${fineTiles} tuiles, ${sources.size} sources encore en mémoire`
    );
    if (set.base.geotiff?.finest)
      console.log(
        `GLO-30 5″ : ${finestSamples} échantillons de terre lus, ${finestFallback} retombés sur ETOPO ` +
          `(${((100 * finestFallback) / Math.max(1, finestSamples + finestFallback)).toFixed(2)} %)`
      );
  }

  // Aires nommées.
  for (const area of localAreas ?? set.areas ?? []) {
    // Une aire « fromBase » (Mercure) relit la source du socle, plus fine que lui : même fichier, mêmes
    // échantillons, d'autres niveaux. Les autres ont leur propre étiquette PDS.
    const label = area.local
      ? area.local.label
      : area.fromBase
        ? baseLabel
        : parseLabel(
            await fetchLabel(area.label, area.image),
            area.label.split('/').pop()
          );
    const span = areaSpanDeg(
      area.diameterKm,
      baseLabel.radiusKm,
      area.centre.latitudeDeg,
      area.fullExtent === true
    );
    // L'emprise est bornée par celle de la source : le rempart sud de Tycho touche la limite du
    // fichier régional (45° sud), et déborder rendrait des hauteurs recopiées du dernier
    // échantillon sans que rien ne le dise.
    // Une source GLOBALE (0 à 360 Est, Cérès) ne borne rien en longitude : ramenées dans
    // −180..180, ses deux bornes se confondent, et la boîte sortait VIDE. Avec des bornes
    // infinies, la fenêtre de lecture qui suit ne finissait jamais (1 h 40 figée, 2026-10-09).
    const globalSource = Math.abs(label.eastDeg - label.westDeg - 360) < 1e-9;
    const box = area.local?.box ?? {
      west: globalSource
        ? area.centre.longitudeDeg - span.longitude
        : Math.max(
            normaliseEast(label.westDeg, -180),
            area.centre.longitudeDeg - span.longitude
          ),
      east: globalSource
        ? area.centre.longitudeDeg + span.longitude
        : Math.min(
            normaliseEast(label.eastDeg, -180 + 1e-9),
            area.centre.longitudeDeg + span.longitude
          ),
      north: Math.min(label.northDeg, area.centre.latitudeDeg + span.latitude),
      south: Math.max(label.southDeg, area.centre.latitudeDeg - span.latitude),
    };
    // UNE AIRE QUI FRANCHIT L'ANTIMÉRIDIEN (Caloris Planitia, centrée à 162° E sur 52° de large) se coupe en DEUX
    // boîtes, deux entrées de couverture du même nom : en une seule, son emprise devenait la bande entière de
    // −180° à 180°, et l'application y aurait cherché des tuiles jamais cuites (vu au premier essai, 2026-11-28).
    const parts =
      box.east > 180
        ? [
            { ...box, east: 180 },
            { ...box, west: -180, east: box.east - 360 },
          ]
        : box.west < -180
          ? [
              { ...box, west: box.west + 360, east: 180 },
              { ...box, west: -180 },
            ]
          : [box];
    for (const part of parts) {
      const tiles = area.levels.flatMap((level) =>
        tilesForBox(grid, level, part)
      );
      if (tiles.length === 0)
        throw new Error(
          `aire ${area.id} : aucune tuile dans l'emprise demandée, la cible ou la source est fausse`
        );
      // Emprise RÉELLE : celle des tuiles cuites, pas celle du carré demandé. C'est elle que
      // l'application consultera pour savoir si une tuile d'imagerie est couverte.
      const finest = Math.max(...area.levels);
      const finestTiles = tilesForBox(grid, finest, part);
      const bounds = finestTiles.reduce(
        (acc, tile) => {
          const b = tileBounds(grid, tile.level, tile.row, tile.column);
          return {
            west: Math.min(acc.west, b.west),
            east: Math.max(acc.east, b.east),
            south: Math.min(acc.south, b.south),
            north: Math.max(acc.north, b.north),
          };
        },
        {
          west: Number.POSITIVE_INFINITY,
          east: Number.NEGATIVE_INFINITY,
          south: Number.POSITIVE_INFINITY,
          north: Number.NEGATIVE_INFINITY,
        }
      );
      console.log(
        `aire ${area.id} (${area.name}) : ${tiles.length} tuiles, ` +
          `emprise ${bounds.west.toFixed(3)}…${bounds.east.toFixed(3)}° x ` +
          `${bounds.south.toFixed(3)}…${bounds.north.toFixed(3)}°, source ${label.productId}`
      );

      // Fenêtre de source à lire, avec une marge d'un échantillon pour l'interpolation.
      const ppd = label.pixelsPerDegree;
      const west = normaliseEast(bounds.west, label.westDeg);
      const east = normaliseEast(bounds.east, label.westDeg);
      if (
        west < label.westDeg ||
        east > label.eastDeg ||
        bounds.north > label.northDeg ||
        bounds.south < label.southDeg
      )
        throw new Error(
          `aire ${area.id} : l'emprise déborde la source ${label.productId}`
        );
      // La marge d'un échantillon sert à l'interpolation ; au bord réel de la source elle n'existe
      // pas, et `DemGrid.rawAt` borne alors sur la dernière ligne ou colonne lue.
      const column = Math.max(0, Math.floor((west - label.westDeg) * ppd) - 1);
      const columnEnd = Math.min(
        label.lineSamples,
        Math.ceil((east - label.westDeg) * ppd) + 1
      );
      const row = Math.max(
        0,
        Math.floor((label.northDeg - bounds.north) * ppd) - 1
      );
      const rowEnd = Math.min(
        label.lines,
        Math.ceil((label.northDeg - bounds.south) * ppd) + 1
      );
      const window = {
        column,
        row,
        columns: columnEnd - column,
        rows: rowEnd - row,
      };
      // Une aire qui lit le MÊME fichier que le socle (Cérès : un seul modèle global à 60 px/degré)
      // reprend la grille déjà en mémoire. La lire par plages serait inutile, et l'archive de Dawn
      // refuse les requêtes multi-plages (HTTP 200, le fichier entier).
      const dem = area.local
        ? area.local.dem
        : area.fromBase || area.image === set.base.image
          ? baseDem
          : new DemGrid(
              label,
              await fetchWindow(
                area.image,
                label,
                window,
                cacheDir,
                `${set.id}-${area.id}-${window.column}-${window.row}-${window.columns}x${window.rows}`
              ),
              window
            );
      for (const tile of tiles)
        emit(
          tile.level,
          tile.row,
          tile.column,
          bakeTile(dem, grid, tile.level, tile.row, tile.column, quantum, poles)
        );
      coverage.push({
        level: finest,
        levels: [...area.levels].sort((a, b) => a - b),
        area: {
          id: area.id,
          name: area.name,
          gazetteerFeatureId: area.gazetteerFeatureId,
          centre: area.centre,
          diameterKm: area.diameterKm,
        },
        bounds,
        sourcePixelsPerDegree: label.pixelsPerDegree,
        sourceProductId: label.productId,
      });
    }
  }

  // Hachage du CONTENU : il nomme le répertoire, donc une cuisson différente donne des adresses
  // différentes et le cache long de `/assets/**` reste juste.
  const digest = createHash('sha256');
  for (const entry of entries) {
    digest.update(`${entry.level}/${entry.row}/${entry.column}`);
    digest.update(entry.bytes);
  }
  const hash = digest.digest('hex').slice(0, 12);

  const manifest = {
    $comment:
      'Écrit par pnpm surface:tiles. Ne pas éditer à la main : les tuiles portent le même quantum et le même offset dans leur propre en-tête.',
    id: set.id,
    body: set.body,
    directory: `${set.output.replace(/^public\//, '')}/${hash}`,
    format: { magic: MAGIC, version: FORMAT_VERSION, samples: TILE_SAMPLES },
    quantumMetres: quantum,
    offsetMetres: 0,
    datumRadiusKm: baseLabel.radiusKm,
    coordinateSystem: baseLabel.coordinateSystem,
    // La grille de l'imagerie du corps, que le relief suit (`imageryGrid`) ; `tileSizePx` y compte
    // les INTERVALLES d'une tuile de hauteurs, ses échantillons moins un.
    matrix: { ...grid, tileSizePx: TILE_SAMPLES - 1 },
    ...(set.tiles ? { tileOrigin: set.tiles.origin } : {}),
    baseLevel: Math.min(...baseLevels),
    ...(geoid ? { geoid } : {}),
    ...(water ? { water } : {}),
    coverage,
    elevationMetres: {
      minimum: Number(minElevation.toFixed(1)),
      maximum: Number(maxElevation.toFixed(1)),
    },
    // Quand la source est relative à un ellipsoïde (Encelade), ses hauteurs d'origine, et pas seulement
    // les rayons posés : les altitudes ci-dessus incluent l'aplatissement du corps.
    ...(reference ? { elevationReference: reference } : {}),
    // Le globe que l'application dessine, et le facteur qui met son enveloppe sous le relief
    // (arrondi PAR DÉFAUT au millionième : arrondir au plus proche pourrait la remonter au-dessus).
    figure: {
      source: figure.source,
      renderRadiusKm: figure.radiusKm,
      radiiKm: figure.radiiKm,
    },
    figureFloorRatio: Math.floor(floorRatio * 1e6) / 1e6,
    tiles: entries.length,
    bytes: entries.reduce((total, entry) => total + entry.bytes.length, 0),
  };

  console.log(
    `${entries.length} tuiles, ${(manifest.bytes / 1e6).toFixed(1)} Mo, ` +
      `altitudes ${manifest.elevationMetres.minimum} à ${manifest.elevationMetres.maximum} m, ` +
      `répertoire ${manifest.directory}`
  );
  console.log(
    `globe rendu : ${figure.source}, plancher de l'enveloppe ${manifest.figureFloorRatio}`
  );
  if (dryRun) {
    console.log('--dry-run : rien écrit');
    return;
  }
  if (fitted) {
    const all = existsSync(FITTED)
      ? JSON.parse(readFileSync(FITTED, 'utf8'))
      : {};
    all.$comment =
      "Écrit par pnpm surface:tiles (scripts/bake-surface-height-tiles.mjs, fitOblate) : l'ellipsoïde ajusté au relief d'un corps dont aucun rayon publié ne décrit la forme mesurée. Lu par config/bodyFigure.ts. Ne pas éditer à la main.";
    all[set.body] = fitted;
    const sorted = Object.fromEntries(
      Object.keys(all)
        .sort((x, y) =>
          x === '$comment' ? -1 : y === '$comment' ? 1 : x.localeCompare(y)
        )
        .map((key) => [key, all[key]])
    );
    writeFileSync(FITTED, `${JSON.stringify(sorted, null, 2)}\n`);
  }

  const outputDir = join(ROOT, set.output);
  // Les tuiles servies AILLEURS que par le site (la Terre, sur le service de données) s'écrivent
  // dans un dossier ignoré par git, à téléverser ; le manifeste, lui, reste dans `public/`.
  const tilesRoot = set.tiles
    ? join(ROOT, set.tiles.output)
    : join(ROOT, 'public');
  const tilesDir = join(tilesRoot, set.output.replace(/^public\//, ''));
  // La cuisson précédente vivait dans un répertoire haché différent : la laisser doublerait le
  // poids du dépôt à chaque passage.
  for (const dir of new Set([outputDir, tilesDir]))
    if (existsSync(dir)) rmSync(dir, { recursive: true });
  for (const entry of entries) {
    const path = join(
      tilesRoot,
      manifest.directory,
      String(entry.level),
      String(entry.row),
      `${entry.column}.hgt`
    );
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, entry.bytes);
  }
  // Les témoins (tuiles servies ailleurs) : copiés tels quels dans le dépôt, sous le MÊME chemin
  // haché, pour que les gardes lisent les octets servis et qu'un témoin périmé ne se lise plus.
  const witnesses = set.tiles?.witnesses;
  if (witnesses) {
    const witnessDir = join(
      ROOT,
      witnesses.output,
      set.output.replace(/^public\//, '')
    );
    if (existsSync(witnessDir)) rmSync(witnessDir, { recursive: true });
    for (const tile of witnesses.tiles) {
      const entry = entries.find(
        (e) =>
          e.level === tile.level &&
          e.row === tile.row &&
          e.column === tile.column
      );
      if (!entry)
        throw new Error(
          `témoin ${tile.level}/${tile.row}/${tile.column} (${tile.why}) non cuit`
        );
      const path = join(
        ROOT,
        witnesses.output,
        manifest.directory,
        String(tile.level),
        String(tile.row),
        `${tile.column}.hgt`
      );
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, entry.bytes);
    }
    console.log(
      `${witnesses.tiles.length} témoins copiés dans ${witnesses.output}`
    );
  }
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(
    join(outputDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  console.log(`écrit dans ${set.output}`);
}

/** Ramène une longitude dans la convention est de l'étiquette (`westDeg` … `westDeg + 360`). */
function normaliseEast(longitudeDeg, westDeg) {
  let lon = longitudeDeg;
  while (lon < westDeg) lon += 360;
  while (lon >= westDeg + 360) lon -= 360;
  return lon;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
