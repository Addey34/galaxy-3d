/* global URL, console, fetch */
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { readByteOrtho } from './byte-ortho.mjs';
import { readCtxWindow, sha256File } from './ctx-zip.mjs';
import { readHiriseWindow } from './hirise-ortho.mjs';
import { readIsisOrtho } from './isis-ortho.mjs';
import { parsePds3Header, readRegionSource } from './pds-region.mjs';

/**
 * LA SOURCE D'UNE RÉGION CUITE (GAL-REGIONAL-EXPLORATION-001) : un seul point d'entrée pour le
 * cuiseur (`bake-imagery-tiles.mjs`) et pour les mesures qui lisent la même source
 * (`region-tone-match.mjs`, `measure-region-relief.mjs`).
 *
 * Cinq familles, une seule forme rendue (celle que lit `pds-region.resampleTile`) :
 *   - `format` absent ou `pds3-float32` : un produit PDS3 ISIS flottant 32 bits (mosaïque ROI de LROC) ;
 *   - `format: 'murray-ctx-zip'` : un quad ZIP du Murray Lab, fenêtre `source.window` lue dans le
 *     GeoTIFF 8 bits sans l'extraire (`ctx-zip.mjs`) ;
 *   - `format: 'hirise-ortho-cog'` : une ortho-image HiRISE de l'USGS (GeoTIFF à tuiles, 1 m par pixel) et son étiquette PDS3
 *     (`source.label`), qui tranche la géoréférence (`hirise-ortho.mjs`) ;
 *   - `format: 'usgs-isis-ortho'` : une mosaïque contrôlée de l'USGS (GeoTIFF flottant, étiquette ISIS, `isis-ortho.mjs`), avec une image plus
 *     fine posée dessus si la recette en déclare une (`source.inset`) : deux régions d'un même monde ne peuvent pas se recouvrir ;
 *   - `format: 'byte-ortho'` : un GeoTIFF 8 bits déjà placé (ortho-images de MESSENGER, radar de Titan, `byte-ortho.mjs`).
 *
 * Le téléchargement est REPRENABLE (plage `Range` depuis la taille déjà reçue), en flux (un quad pèse
 * 1,8 Go) et sa taille est CONFRONTÉE à la recette : un fichier remplacé chez l'éditeur ne se cuit pas
 * en silence.
 */
export const SOURCE_FORMATS = [
  'pds3-float32',
  'murray-ctx-zip',
  'hirise-ortho-cog',
  'usgs-isis-ortho',
  'byte-ortho',
];

/** `name` : le nom du fichier en cache, quand l'adresse ne le porte pas (un service qui répond à `stream?label=…`). */
export async function downloadSource(url, bytes, cacheDir, name) {
  mkdirSync(cacheDir, { recursive: true });
  const file = join(cacheDir, name ?? basename(new URL(url).pathname));
  const have = existsSync(file) ? statSync(file).size : 0;
  if (have === bytes) return file;
  if (have > bytes)
    throw new Error(`${file} : ${have} octets, la recette en attend ${bytes}`);
  console.log(`telechargement ${url} (reprise a ${have})`);
  const response = await fetch(url, {
    headers: have > 0 ? { Range: `bytes=${have}-` } : {},
  });
  if (!(response.status === 200 || response.status === 206))
    throw new Error(`${url} : HTTP ${response.status}`);
  if (have > 0 && response.status !== 206)
    throw new Error(`${url} : la reprise n'est pas servie (HTTP 200)`);
  await pipeline(
    Readable.fromWeb(response.body),
    createWriteStream(file, { flags: have > 0 ? 'a' : 'w' })
  );
  const size = statSync(file).size;
  if (size !== bytes)
    throw new Error(`${url} : ${size} octets, la recette en attend ${bytes}`);
  return file;
}

/**
 * Le fichier d'une recette. `source.rows` ({ first, count }, lignes comptées depuis 0) : les ortho-images de la NAC à 50 cm pèsent de 1 à
 * 6 Go pour quelques kilomètres utiles ; on ne demande alors que l'étiquette et ces lignes (`Range`), et l'extrait, étiquette puis lignes,
 * devient la source : `bytes` et `sha256` de la recette sont les SIENS.
 */
export async function fetchRegionSource(source, cacheDir) {
  const { url, bytes, rows } = source;
  if (!rows) return downloadSource(url, bytes, cacheDir, source.file);
  const name = basename(new URL(url).pathname);
  const file = join(cacheDir, `${name}.rows-${rows.first}-${rows.count}`);
  if (!existsSync(file)) {
    mkdirSync(cacheDir, { recursive: true });
    const range = async (from, length) => {
      const response = await fetch(url, {
        headers: { Range: `bytes=${from}-${from + length - 1}` },
      });
      if (response.status !== 206)
        throw new Error(`${url} : plage non servie (HTTP ${response.status})`);
      const part = Buffer.from(await response.arrayBuffer());
      if (part.length !== length)
        throw new Error(`${url} : ${part.length} octets pour ${length}`);
      return part;
    };
    const label = parsePds3Header(await range(0, 65536));
    const record = label.number('RECORD_BYTES');
    const offset = (label.number('^IMAGE') - 1) * record;
    // Une ligne de l'image est un enregistrement du fichier : sinon le calcul ci-dessous lirait à côté.
    if (
      record !==
      (label.number('LINE_SAMPLES') * label.number('SAMPLE_BITS')) / 8
    )
      throw new Error(`${name} : une ligne n'est pas un enregistrement`);
    console.log(`extrait ${name} : ${rows.count} lignes`);
    const head = await range(0, offset);
    const lines = await range(
      offset + rows.first * record,
      rows.count * record
    );
    writeFileSync(`${file}.part`, Buffer.concat([head, lines]));
    renameSync(`${file}.part`, file);
  }
  const size = statSync(file).size;
  if (bytes !== undefined && size !== bytes)
    throw new Error(`${file} : ${size} octets, la recette en attend ${bytes}`);
  return file;
}

/** La source d'une cible, lue (fenêtre comprise) et son empreinte. */
export async function loadRegionSource(file, source) {
  if (source.format === 'murray-ctx-zip') {
    const src = await readCtxWindow(file, {
      quad: source.quad,
      window: source.window,
    });
    const sha256 = await sha256File(file);
    return {
      ...src,
      sha256,
      bytes: statSync(file).size,
      label: {
        productId: `MurrayLab_GlobalCTXMosaic_V01_${source.quad}`,
        version: 'V01',
        created: source.productCreated ?? null,
        standardParallel: 0,
        centerLongitude: 0,
      },
      deviations: src.geometry.deviations,
    };
  }
  if (source.format === 'hirise-ortho-cog') {
    const label = await downloadSource(
      source.label.url,
      source.label.bytes,
      dirname(file)
    );
    const src = readHiriseWindow(file, label, { window: source.window });
    if (src.label.productId !== source.productId)
      throw new Error(
        `${src.label.productId} lu, la recette attend ${source.productId}`
      );
    return {
      ...src,
      sha256: await sha256File(file),
      bytes: statSync(file).size,
    };
  }
  if (source.format === 'usgs-isis-ortho') {
    const src = await loadIsisOrtho(file, source);
    if (!source.inset) return src;
    const inset = await downloadSource(
      source.inset.url,
      source.inset.bytes,
      dirname(file)
    );
    return { ...src, inset: await loadIsisOrtho(inset, source.inset) };
  }
  if (source.format === 'byte-ortho')
    return {
      ...(await readByteOrtho(file, source)),
      sha256: await sha256File(file),
      bytes: statSync(file).size,
      label: {
        productId: basename(file, '.tif'),
        version: null,
        created: null,
        standardParallel: 0,
        centerLongitude: 0,
      },
    };
  const src = readRegionSource(file, source);
  return src;
}

async function loadIsisOrtho(file, source) {
  const label = await downloadSource(
    source.label.url,
    source.label.bytes,
    dirname(file)
  );
  const src = await readIsisOrtho(file, label, source);
  const sha256 = await sha256File(file);
  if (sha256 !== source.sha256)
    throw new Error(
      `${basename(file)} : SHA-256 ${sha256}, la recette attend ${source.sha256}`
    );
  return {
    ...src,
    sha256,
    bytes: statSync(file).size,
    label: {
      productId: basename(file, '.tif'),
      version: null,
      created: null,
      standardParallel: src.standardParallel,
      centerLongitude: src.centerLongitude,
    },
  };
}

export const hashHex = (data) =>
  createHash('sha256').update(data).digest('hex');
