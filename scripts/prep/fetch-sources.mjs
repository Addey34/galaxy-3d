#!/usr/bin/env node
/* global console, process, fetch */
/**
 * GAL-SURFACE-DEPTH-001 (préparation) : télécharge dans `.cache/surface-depth-001/src/` les mosaïques
 * USGS Astrogeology des quatre corps (S3 public `asc-pds-services`, même objet que `planetarymaps.usgs.gov`),
 * confronte la taille ANNONCÉE (HEAD) et le MD5 publié au fichier lu, et relève les étiquettes PDS3.
 * Reprenable : un fichier déjà complet est vérifié, jamais retéléchargé. Rien n'est écrit hors `.cache/`.
 *
 *   node scripts/prep/fetch-sources.mjs [--only io,rhea,iapetus,tethys] [--head]
 */
import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const WORK = join(ROOT, '.cache/surface-depth-001');
const SRC = join(WORK, 'src');
const BASE = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/';

export const SOURCES = {
  io: 'Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km',
  rhea: 'Rhea_Cassini_Voyager_mosaic_global_417m',
  iapetus: 'Iapetus_Cassini_Voyager_mosaic_global_783m',
  tethys: 'Tethys_Cassini_mosaic_global_293m',
};

const md5 = (file) =>
  new Promise((ok, ko) => {
    const h = createHash('md5');
    createReadStream(file)
      .on('data', (c) => h.update(c))
      .on('end', () => ok(h.digest('hex')))
      .on('error', ko);
  });

async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(file));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  mkdirSync(SRC, { recursive: true });
  const onlyArg = process.argv.indexOf('--only');
  const only =
    onlyArg >= 0 ? process.argv[onlyArg + 1].split(',') : Object.keys(SOURCES);
  const headOnly = process.argv.includes('--head');
  const report = {};
  for (const body of only) {
    const stem = SOURCES[body];
    const url = `${BASE}${stem}.tif`;
    const head = await fetch(url, { method: 'HEAD' });
    const announced = Number(head.headers.get('content-length'));
    const entry = {
      url,
      http: head.status,
      contentType: head.headers.get('content-type'),
      announcedBytes: announced,
      lastModified: head.headers.get('last-modified'),
    };
    if (!headOnly) {
      const file = join(SRC, `${stem}.tif`);
      if (!existsSync(file) || statSync(file).size !== announced)
        await download(url, file);
      for (const ext of ['.tif.md5', '_pds3.lbl']) {
        const f = join(SRC, `${stem}${ext}`);
        if (!existsSync(f)) await download(`${BASE}${stem}${ext}`, f);
      }
      entry.bytes = statSync(file).size;
      entry.md5 = await md5(file);
      entry.md5Published = readFileSync(join(SRC, `${stem}.tif.md5`), 'utf8')
        .trim()
        .split(/\s+/)[0];
      entry.md5Match = entry.md5 === entry.md5Published;
    }
    report[body] = entry;
    console.log(body, JSON.stringify(entry));
  }
  // Témoin d'inexistence : un nom qui n'a jamais existé doit répondre 404, sinon le HTTP 200 ne prouve rien.
  const witness = await fetch(`${BASE}Io_Never_Existed_xyz.tif`, {
    method: 'HEAD',
  });
  console.log('witness 404:', witness.status);
  writeFileSync(
    join(WORK, 'sources-report.json'),
    JSON.stringify({ witness: witness.status, report }, null, 2)
  );
}
