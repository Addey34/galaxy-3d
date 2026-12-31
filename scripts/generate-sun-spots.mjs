#!/usr/bin/env node
/* global Buffer, console, process */
/**
 * LES TACHES DU SOLEIL, JOUR PAR JOUR, DEPUIS 1874 : position et aire de chaque groupe relevé.
 *
 *   pnpm sunspots:generate                # lit le cache .cache/sunspots/, télécharge ce qui manque
 *   pnpm sunspots:generate -- --refresh   # relit d'abord les bulletins de l'année en cours
 *   pnpm sunspots:generate -- --check     # code 1 si les fichiers livrés ne sont plus ceux que le cache produit
 *
 * SOURCES, toutes deux du gouvernement des États-Unis, dans le domaine public (lues le 2026-12-31) :
 *   1. de 1874 à 1995, les relevés photographiques de l'observatoire royal de Greenwich (jusqu'en 1976) puis de
 *      l'US Air Force et de la NOAA, mis au même format par la NASA (Marshall Space Flight Center, `greenwch/gAAAA.txt`) ;
 *   2. depuis 1996, le bulletin quotidien « Solar Region Summary » du NOAA Space Weather Prediction Center.
 *
 * L'HEURE SE VÉRIFIE, ELLE NE SE CROIT PAS. Chaque ligne donne la longitude du groupe sur le Soleil ET sa distance au
 * méridien vu de la Terre : leur différence est la longitude du centre du disque, que le modèle de rotation de l'UAI
 * donne pour toute date. Sur un siècle elle tombe juste à 0,1° près ; mais près de deux mille jours sont datés une
 * demi-journée ou une journée à côté (presque tout 1992 à 1995, beaucoup de 1874 à 1884 et de 1980 à 1981), ce que les observations horodatées de l'US Air Force confirment (1995 :
 * 0,49 jour). L'heure est donc rétablie jour par jour, à la demi-journée la plus proche.
 *
 * JOUR SANS TACHE ET JOUR SANS RELEVÉ NE SE CONFONDENT PAS : la NASA écrit une ligne de zéros pour un jour que personne n'a
 * photographié, et rien pour un Soleil sans tache ; un bulletin de la NOAA qui manque est un jour sans relevé, un bulletin
 * qui dit « None » un Soleil sans tache.
 *
 * FORME (`src/core/sunSpots.ts` la relit), un fichier par décennie, petit-boutiste : nombre de jours (uint32) ; par jour,
 * l'instant en millièmes de jour depuis le 1er janvier 1874 à 0 h (int32) et le nombre de groupes (int16, -1 : pas de
 * relevé) ; puis les groupes à la suite, 10 octets : numéro (uint16), longitude de Carrington (uint16, dixièmes de degré),
 * latitude (int16, dixièmes), aire et aire du cœur sombre (uint16, millionièmes de l'hémisphère ; cœur 0 : non mesuré).
 */
import { Body, GeoVector, MakeTime, RotationAxis } from 'astronomy-engine';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';

const CACHE = '.cache/sunspots';
const OUT = 'public/assets/sun';
const NASA = 'https://solarscience.msfc.nasa.gov/greenwch';
const NOAA = 'ftp://ftp.swpc.noaa.gov/pub/warehouse';
const AGENT = 'small-body-catalogue/1.0';
const FIRST_BULLETIN_YEAR = 1996;
const DAY = 86_400_000;
const EPOCH = Date.UTC(1874, 0, 1);
const DEG = Math.PI / 180;

/** Des jours célèbres, lus dans la littérature et non dans ces fichiers : numéro, latitude approchée, aire minimale. */
const WITNESSES = [
  // La plus grande tache du siècle photographié (Newton, 1955 ; page « The Largest Sunspots » de la NASA).
  { day: '1947-04-08', number: 14886, lat: -24, minArea: 6000 },
  // La tempête qui a coupé le courant au Québec.
  { day: '1989-03-13', number: 5395, lat: 34, minArea: 2500 },
  // Les tempêtes de Halloween.
  { day: '2003-10-30', number: 10486, lat: -16, minArea: 2000 },
  // Les aurores de mai 2024.
  { day: '2024-05-10', number: 13664, lat: -18, minArea: 1000 },
];

const curl = (args) =>
  execFileSync(
    'curl',
    ['-sS', '--fail', '-m', '280', '--retry', '3', '-A', AGENT, ...args],
    { maxBuffer: 1 << 28 }
  );

function cached(path, url) {
  if (!existsSync(path)) writeFileSync(path, curl([url]));
  return readFileSync(path);
}

/** Longitude de Carrington du centre du disque vu de la Terre (degrés), par le modèle de l'UAI. */
export function centralLongitude(ms) {
  const time = MakeTime(new Date(ms));
  const seen = GeoVector(Body.Sun, time, true);
  const axis = RotationAxis(Body.Sun, time.AddDays(-499 / 86_400));
  const ra = axis.ra * 15 * DEG;
  const dec = axis.dec * DEG;
  const earth = [-seen.x, -seen.y, -seen.z];
  const pole = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const node = [-Math.sin(ra), Math.cos(ra), 0];
  const east = [
    pole[1] * node[2] - pole[2] * node[1],
    pole[2] * node[0] - pole[0] * node[2],
    pole[0] * node[1] - pole[1] * node[0],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const longitude =
    Math.atan2(dot(earth, east), dot(earth, node)) / DEG - axis.spin;
  return ((longitude % 360) + 360) % 360;
}

const signed = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** @type {{ ms: number, groups: { number: number, lon: number, lat: number, area: number, umbra: number }[] | null }[]} */
const days = [];
const report = { shifted: 0, shiftedYears: {}, missing: 0, inconsistent: 0 };

// 1. La NASA, de 1874 à 1995.
for (let year = 1874; year < FIRST_BULLETIN_YEAR; year++) {
  mkdirSync(`${CACHE}/rgo`, { recursive: true });
  const text = cached(
    `${CACHE}/rgo/g${year}.txt`,
    `${NASA}/g${year}.txt`
  ).toString('latin1');
  const byDay = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [month, date] = [Number(line.slice(4, 6)), Number(line.slice(6, 8))];
    const fraction = Number(line.slice(8, 12));
    const lon = Number(line.slice(57, 62));
    const lat = Number(line.slice(63, 68));
    const cmd = Number(line.slice(69, 74));
    if (
      Number(line.slice(0, 4)) !== year ||
      ![month, date, fraction, lon, lat, cmd].every(Number.isFinite)
    )
      throw new Error(`${year} : ligne illisible « ${line} »`);
    const day = Date.UTC(year, month - 1, date);
    const seen = byDay.get(day) ?? { ms: day + fraction * DAY, rows: [] };
    byDay.set(day, seen);
    if (lon === 0 && lat === 0 && cmd === 0) continue;
    // Un groupe que Greenwich n'a pas numéroté porte un code de date, plus long : il reste sans numéro (0).
    const number = Number(line.slice(12, 20));
    seen.rows.push({
      number: number < 30_000 ? number : 0,
      lon,
      lat,
      cmd,
      umbra: year <= 1976 ? Number(line.slice(35, 39)) : 0,
      area: Number(line.slice(40, 44)),
    });
  }
  const first = Math.min(...byDay.keys());
  for (
    let day = year === 1874 ? first : Date.UTC(year, 0, 1);
    day < Date.UTC(year + 1, 0, 1);
    day += DAY
  ) {
    const seen = byDay.get(day);
    if (!seen) {
      days.push({ ms: day + DAY / 2, groups: [] });
      continue;
    }
    if (!seen.rows.length) {
      report.missing++;
      days.push({ ms: day + DAY / 2, groups: null });
      continue;
    }
    const offset = (ms) =>
      seen.rows.map((r) => signed(r.lon - r.cmd - centralLongitude(ms)));
    let ms = seen.ms;
    const early = -median(offset(ms)) / 13.199;
    if (Math.abs(early) > 0.25 && Math.abs(early) < 1.2) {
      ms += (Math.round(early * 2) / 2) * DAY;
      report.shifted++;
      report.shiftedYears[year] = (report.shiftedYears[year] ?? 0) + 1;
    }
    report.inconsistent += offset(ms).filter((x) => Math.abs(x) > 3).length;
    // Une seule tache à la longitude mal écrite peut pousser son jour sur le suivant : deux relevés n'ont pas le même instant.
    if (ms >= day + 1.5 * DAY) {
      ms = seen.ms;
      report.shifted--;
      report.shiftedYears[year]--;
    }
    days.push({
      ms,
      groups: seen.rows.map(({ number, lon, lat, area, umbra }) => ({
        number,
        lon,
        lat,
        area,
        umbra,
      })),
    });
  }
}

// 2. La NOAA, depuis 1996.
function readBulletin(text, name) {
  // Le nom du fichier porte la date d'émission : un bulletin de 2004 l'a perdue dans son texte.
  const issued = /(\d{4})(\d\d)(\d\d)SRS/.exec(name);
  if (!issued) throw new Error(`${name} : date d'émission illisible`);
  const ms = Date.UTC(
    Number(issued[1]),
    Number(issued[2]) - 1,
    Number(issued[3])
  );
  const start = text.search(/^I\.\s/m);
  const end = text.search(/^IA\./m);
  if (start < 0 || end < start) return { ms, groups: null };
  const groups = [];
  const block = text.slice(start, end);
  for (const line of block.split(/\r?\n/).slice(2)) {
    if (!line.trim() || /^none/i.test(line.trim())) continue;
    const row =
      /^\s*(\d{4,5})\s+([NS])(\d\d)\s*([EW])(\d[\d*])\s+(\d{1,3})\s+(\d+)/.exec(
        line
      );
    if (!row) {
      unread.push(`${name} : ${line.trim()}`);
      continue;
    }
    let number = Number(row[1]);
    // Le numéro a dépassé 9999 le 14 juin 2002 : le bulletin n'en écrit que quatre chiffres.
    if (number < 9000 && ms > Date.UTC(2002, 5, 1)) number += 10_000;
    const cmd = Number(row[5]) * (row[4] === 'W' ? 1 : -1);
    const lon = Number(row[6]);
    if (Math.abs(signed(lon - cmd - centralLongitude(ms))) > 3)
      report.inconsistent++;
    groups.push({
      number,
      lon,
      lat: Number(row[3]) * (row[2] === 'N' ? 1 : -1),
      area: Number(row[7]),
      umbra: 0,
    });
  }
  return { ms, groups };
}
const unread = [];
const bulletins = new Map();
const now = new Date();
for (let year = FIRST_BULLETIN_YEAR; year <= now.getUTCFullYear(); year++) {
  const dir = `${CACHE}/bulletins/${year}`;
  const current = year === now.getUTCFullYear();
  if (!existsSync(dir) || (current && process.argv.includes('--refresh'))) {
    mkdirSync(dir, { recursive: true });
    if (current) {
      const have = new Set(readdirSync(dir));
      const names = curl(['-l', `${NOAA}/${year}/SRS/`])
        .toString()
        .split(/\r?\n/)
        .filter((n) => n.endsWith('SRS.txt') && !have.has(n));
      const config = names
        .map((n) => `url = "${NOAA}/${year}/SRS/${n}"\noutput = "${dir}/${n}"`)
        .join('\n');
      if (names.length) {
        writeFileSync(`${CACHE}/fetch.txt`, config);
        curl(['-K', `${CACHE}/fetch.txt`]);
      }
    } else {
      const archive = `${CACHE}/srs-${year}.tar.gz`;
      cached(archive, `${NOAA}/${year}/${year}_SRS.tar.gz`);
      execFileSync('tar', ['xzf', archive, '--strip-components=1', '-C', dir]);
    }
  }
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.txt'))) {
    const bulletin = readBulletin(
      readFileSync(`${dir}/${name}`, 'latin1'),
      `${year}/${name}`
    );
    bulletins.set(bulletin.ms, bulletin);
  }
}
const lastBulletin = Math.max(...bulletins.keys());
for (
  let ms = Date.UTC(FIRST_BULLETIN_YEAR, 0, 2);
  ms <= lastBulletin;
  ms += DAY
) {
  const bulletin = bulletins.get(ms) ?? { ms, groups: null };
  if (!bulletin.groups) report.missing++;
  days.push(bulletin);
}
days.sort((a, b) => a.ms - b.ms);

// 3. Les témoins.
for (const witness of WITNESSES) {
  const noon = Date.parse(`${witness.day}T12:00:00Z`);
  const near = days.filter((d) => Math.abs(d.ms - noon) <= DAY);
  const hit = near
    .flatMap((d) => d.groups ?? [])
    .some(
      (g) =>
        g.number === witness.number &&
        Math.abs(g.lat - witness.lat) < 5 &&
        g.area >= witness.minArea
    );
  if (!hit)
    throw new Error(
      `témoin absent : ${witness.day} ${witness.number} ; vu ${JSON.stringify(near.map((d) => d.groups))}`
    );
}
if (unread.length > 40)
  throw new Error(
    `${unread.length} lignes de bulletin illisibles : ${unread.slice(0, 10).join(' | ')}`
  );

// 4. Les fichiers.
const decades = new Map();
for (const day of days) {
  const decade = Math.floor(new Date(day.ms).getUTCFullYear() / 10) * 10;
  if (!decades.has(decade)) decades.set(decade, []);
  decades.get(decade).push(day);
}
const outputs = new Map();
const files = [];
for (const [decade, list] of decades) {
  const count = list.reduce((sum, d) => sum + (d.groups?.length ?? 0), 0);
  const bytes = Buffer.alloc(4 + list.length * 6 + count * 10);
  let at = bytes.writeUInt32LE(list.length, 0);
  for (const day of list) {
    at = bytes.writeInt32LE(Math.round(((day.ms - EPOCH) / DAY) * 1000), at);
    at = bytes.writeInt16LE(day.groups?.length ?? -1, at);
  }
  for (const group of list.flatMap((d) => d.groups ?? [])) {
    at = bytes.writeUInt16LE(group.number, at);
    at = bytes.writeUInt16LE(Math.round(group.lon * 10) % 3600, at);
    at = bytes.writeInt16LE(Math.round(group.lat * 10), at);
    at = bytes.writeUInt16LE(group.area, at);
    at = bytes.writeUInt16LE(group.umbra, at);
  }
  outputs.set(`spots-${decade}.bin`, bytes);
  files.push({
    decade,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}
/** La part moyenne du cœur sombre, sur tous les groupes où Greenwich l'a mesurée. */
const measured = days
  .flatMap((d) => d.groups ?? [])
  .filter((g) => g.umbra > 0 && g.area >= 50);
const umbraShare =
  measured.reduce((s, g) => s + g.umbra, 0) /
  measured.reduce((s, g) => s + g.area, 0);
const manifest = {
  epoch: new Date(EPOCH).toISOString(),
  first: new Date(days[0].ms).toISOString(),
  last: new Date(days.at(-1).ms).toISOString(),
  firstBulletin: new Date(Date.UTC(FIRST_BULLETIN_YEAR, 0, 2)).toISOString(),
  days: days.length,
  daysWithoutRecord: report.missing,
  spotlessDays: days.filter((d) => d.groups?.length === 0).length,
  groups: days.reduce((s, d) => s + (d.groups?.length ?? 0), 0),
  daysRedated: report.shifted,
  umbraShare: Number(umbraShare.toFixed(4)),
  umbraShareGroups: measured.length,
  files,
};
outputs.set(
  'spots.json',
  Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)
);

const check = process.argv.includes('--check');
let drift = 0;
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of outputs) {
  const path = `${OUT}/${name}`;
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(bytes)) {
      console.error(`DÉRIVE : ${path}`);
      drift++;
    }
  } else writeFileSync(path, bytes);
}
console.log({ ...manifest, files: files.length }, report);
if (unread.length) console.log('lignes non lues :', unread);
console.log(
  'octets',
  [...outputs.values()].reduce((s, b) => s + b.length, 0)
);
if (drift) process.exitCode = 1;
