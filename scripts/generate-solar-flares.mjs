#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES ÉRUPTIONS DU SOLEIL (`pnpm flares:generate`, lot 60) : toutes les fortes (classes M et X) depuis 1995, avec leur heure, leur force et
 * l'endroit du disque d'où elles sont parties.
 *
 *   node scripts/generate-solar-flares.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/sun/flares.json`. Cache `.cache/solar-flares/` (un CSV de 13 Mo). Lit aussi les taches livrées : lancer
 * `sunspots:generate` d'abord. `--check` n'écrit rien, code 1 si le fichier a dérivé.
 *
 * SOURCE : « GOES Flare Report » (NOAA NCEI), la liste de référence tirée des satellites GOES, mise à jour chaque jour, « redistributed and used
 * without restriction ». ATTENTION AUX NOMBRES QUI CIRCULENT : avant GOES-16, la NOAA multipliait ses mesures par 0,7 ; cette erreur est
 * corrigée ici, et une éruption connue comme « X28 » n'a plus la même classe. Les deux ne se mélangent pas.
 *
 * D'OÙ ELLE EST PARTIE, par ordre de confiance : l'observation optique au sol (au degré) ; sinon la place, ce jour-là, du groupe de taches que
 * la liste lui attribue ; sinon la mesure en rayons X du satellite (à six degrés près, 2017 et après). Sinon, rien.
 *
 * TÉMOINS : trois éruptions célèbres, à leur jour et sur leur tache ; et la distance entre la mesure en rayons X et le groupe attribué.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { centralLongitude } from './solar-longitude.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/solar-flares');
const SUN = join(ROOT, 'public/assets/sun');
const OUT = join(SUN, 'flares.json');
const FOLDER =
  'https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/multi/l2/data/xrsf-l2-flrpt_science/csv/';
const README =
  'https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/goes16/l2/docs/GOES_Flare_Report_ReadMe.pdf';
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const DAY = 86_400_000;
const MINUTE = 60_000;
const EPOCH = Date.UTC(1995, 0, 1);

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function download(url) {
  const answer = await fetch(url, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(300_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
}
const list = join(CACHE, 'flares.csv');
const meta = join(CACHE, 'meta.json');
if (refresh || !existsSync(list) || !existsSync(meta)) {
  mkdirSync(CACHE, { recursive: true });
  const index = (await download(FOLDER)).toString('utf8');
  const name = index.match(/sci_xrsf-l2-flrpt_geo_s\d+_e\d+_v[\d-]+\.csv/)?.[0];
  if (!name) fail('la liste complète a changé de nom');
  const csv = await download(FOLDER + name);
  writeFileSync(
    meta,
    await download(`${FOLDER}sci_xrsf-l2-flrpt_geo_metadata.json`)
  );
  writeFileSync(list, csv);
}
if (!readFileSync(meta, 'utf8').includes('used without restriction'))
  fail('la licence de la liste a changé');

/* Les groupes de taches livrés, par numéro : où était celui-ci ce jour-là ? */
const spots = new Map();
const manifest = JSON.parse(readFileSync(join(SUN, 'spots.json'), 'utf8'));
for (const { decade } of manifest.files.filter((f) => f.decade >= 1990)) {
  const file = readFileSync(join(SUN, `spots-${decade}.bin`));
  const count = file.readUInt32LE(0);
  let at = 4 + count * 6;
  for (let i = 0; i < count; i++) {
    const ms =
      Date.parse(manifest.epoch) + (file.readInt32LE(4 + i * 6) / 1000) * DAY;
    for (let k = 0; k < file.readInt16LE(8 + i * 6); k++, at += 10) {
      const number = file.readUInt16LE(at);
      if (!spots.has(number)) spots.set(number, []);
      spots.get(number).push({
        ms,
        lon: file.readUInt16LE(at + 2) / 10,
        lat: file.readInt16LE(at + 4) / 10,
      });
    }
  }
}
/** Le groupe au plus près de cet instant ; au-delà de trois jours, il n'est plus là pour en répondre. */
const groupAt = (number, ms) =>
  (spots.get(number) ?? [])
    .filter((g) => Math.abs(g.ms - ms) <= 3 * DAY)
    .sort((a, b) => Math.abs(a.ms - ms) - Math.abs(b.ms - ms))[0];

const DEG = Math.PI / 180;
const apart = (a, b) =>
  Math.acos(
    Math.min(
      1,
      Math.sin(a.lat * DEG) * Math.sin(b.lat * DEG) +
        Math.cos(a.lat * DEG) *
          Math.cos(b.lat * DEG) *
          Math.cos((a.lon - b.lon) * DEG)
    )
  ) / DEG;
const turn = (deg) => ((deg % 360) + 360) % 360;
const utc = (text) => Date.parse(`${text.replace(' ', 'T')}Z`);

const [head, ...lines] = readFileSync(list, 'utf8').trim().split(/\r?\n/);
const columns = head.split(',');
const gaps = { ground: [], satellite: [] };
const placed = { ground: 0, group: 0, satellite: 0, none: 0 };
const flares = [];
for (const line of lines) {
  const cells = line.split(',');
  if (cells.length !== columns.length) fail(`ligne illisible : ${line}`);
  const row = Object.fromEntries(columns.map((c, i) => [c, cells[i]]));
  if (!/^[MX]/.test(row.flare_class)) continue;
  const peak = utc(row.time);
  const start = utc(row.start_time);
  const end = row.end_time ? utc(row.end_time) : 0;
  // M1.3 → 13, X3.9 → 390.
  const size = Math.round(
    Number(row.flare_class.slice(1)) * (row.flare_class[0] === 'X' ? 100 : 10)
  );
  if (!(peak >= start) || !(size >= 10)) fail(`ligne illisible : ${line}`);
  // La liste écrit les numéros sans leur dix mille : 486 pour 10486.
  const short = Number(row.active_region || 0);
  const region = short > 0 && short < 5000 ? short + 10_000 : short;
  const middle = centralLongitude(peak);
  const seen = (source) =>
    row[`flare_loc_${source}_hgs_lon`]
      ? {
          lon: turn(Number(row[`flare_loc_${source}_hgs_lon`]) + middle),
          lat: Number(row[`flare_loc_${source}_hgs_lat`]),
        }
      : undefined;
  const ground = seen('swpc');
  const satellite = seen('xrs');
  const group = region ? groupAt(region, peak) : undefined;
  if (group && ground) gaps.ground.push(apart(group, ground));
  if (group && satellite) gaps.satellite.push(apart(group, satellite));
  const place = ground ?? group ?? satellite;
  const how = ground ? 1 : group ? 2 : satellite ? 3 : 0;
  placed[['none', 'ground', 'group', 'satellite'][how]]++;
  flares.push([
    (peak - EPOCH) / MINUTE,
    (peak - start) / MINUTE,
    end ? (end - peak) / MINUTE : 0,
    size,
    region,
    how,
    ...(place
      ? [Math.round(place.lon * 10) % 3600, Math.round(place.lat * 10)]
      : []),
    ...(row.peak_saturated === '1' ? [1] : []),
  ]);
}
flares.sort((a, b) => a[0] - b[0]);

const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
if (median(gaps.ground) > 6 || median(gaps.satellite) > 8)
  fail(
    `les éruptions ne tombent plus sur leurs taches : ${median(gaps.ground).toFixed(1)}° et ${median(gaps.satellite).toFixed(1)}°`
  );
for (const [time, region, least] of [
  ['2003-11-04T19', 10486, 2000],
  ['2024-05-10T06', 13664, 300],
  ['2024-05-14T16', 13664, 800],
])
  if (
    !flares.some(
      (f) =>
        new Date(EPOCH + f[0] * MINUTE).toISOString().startsWith(time) &&
        f[4] === region &&
        f[3] >= least
    )
  )
    fail(`témoin absent : ${time}, groupe ${region}`);

const text = `${JSON.stringify({
  source: {
    publisher: 'NOAA NCEI',
    title: 'GOES Flare Report',
    url: FOLDER,
    readme: README,
  },
  epoch: new Date(EPOCH).toISOString(),
  last: new Date(
    Math.max(...lines.map((l) => utc(l.slice(0, 19))))
  ).toISOString(),
  retrieved: statSync(list).mtime.toISOString().slice(0, 10),
  placed,
}).slice(
  0,
  -1
)},"flares":[\n${flares.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`;
console.log(
  `${flares.length} éruptions, ${JSON.stringify(placed)}, écart médian au groupe : ${median(gaps.ground).toFixed(1)}° au sol, ${median(gaps.satellite).toFixed(1)}° au satellite, ${text.length} o`
);
if (check) {
  const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
  console.log(same ? 'à jour' : 'DÉRIVE');
  process.exit(same ? 0 : 1);
}
writeFileSync(OUT, text);
