#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES TREMBLEMENTS DE LA LUNE ET DE MARS (`pnpm quakes:generate`, lot 54) : ceux dont le LIEU est publié, et le compte de tous les autres.
 *
 *   node scripts/generate-quakes.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/quakes/moon.json` et `mars.json`. Cache `.cache/quakes/` (40 Mo). `--check` n'écrit rien, code 1 si un fichier a dérivé.
 *
 * LUNE : archive du PDS (Weber, « Apollo Passive Seismic Experiment Expanded Event Catalog ») : le registre de Nakamura, ses séismes
 * proches de la surface (1979), ses foyers profonds (2005, avec leurs marges) et les engins lâchés exprès (1983).
 * MARS : catalogue V14 du Marsquake Service d'InSight (ETH Zurich et partenaires), archivé au PDS. Seule une poignée d'événements y ont un
 * lieu ; tous les autres y portent, par convention, la position de l'atterrisseur : les placer là serait faux.
 *
 * TÉMOINS, tous obligatoires :
 * - chaque séisme lunaire proche de la surface se retrouve dans le registre, à la même heure et sous le type « H » ;
 * - chaque engin lâché exprès tombe à moins de 15 km de l'impact photographié par LRO quand il l'a été (`landingSites.json`) ;
 * - chaque lieu martien se recalcule depuis l'atterrisseur, la distance et la direction publiées à côté de lui ;
 * - les comptes martiens sont ceux que la notice du catalogue imprime.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/quakes');
const OUT = join(ROOT, 'public/assets/quakes');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const DEG = Math.PI / 180;
const PDS = 'https://pds-geosciences.wustl.edu';
const MOON = `${PDS}/Lunar/urn-nasa-pds-apollo_seismic_event_catalog`;
const MARS = `${PDS}/insight/urn-nasa-pds-insight_seis/data_derived/mqs_catalog_v14`;
const MOON_PAGE = `${PDS}/missions/apollo/seismic_event_catalog.htm`;
const MARS_PAGE = 'https://doi.org/10.12686/a21';
/**
 * Le cratère du 24 décembre 2021, lu au centre du trou sur son image HiRISE (ESP_073077_2155, `marscraters:generate`). Le catalogue le met
 * à 18 km de là, sur un sol intact.
 */
const PHOTOGRAPHED = { S1094b: { lat: 35.111, lon: -170.172 } };
/** Ce que la notice du catalogue V14 imprime : séismes, et craquements « super high frequency ». */
const MARS_COUNTS = { quakes: 1323, crackles: 1392 };
const REGION = { name: 'Cerberus Fossae', withinKm: 1000 };
/** « assuming 100 km depth of focus », notice du PDS de la table des séismes peu profonds (`nakamura_1979_sm_locations.xml`). */
const SHALLOW_DEPTH_KM = 100;
const RADIUS_KM = { moon: 1737.4, mars: 3389.5 };

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function source(name, url) {
  const file = join(CACHE, name);
  const stamp = `${file}.retrieved`;
  if (refresh || !existsSync(file) || !existsSync(stamp)) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(600_000),
    });
    if (!answer.ok) fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return {
    text: readFileSync(file, 'utf8').replace(/^\uFEFF/, ''),
    retrieved: readFileSync(stamp, 'utf8').trim(),
  };
}
const rows = (text) => {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const names = head.split(',');
  return lines.map((line) => {
    // Les commentaires portent des virgules entre guillemets.
    const cells = [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(
      (m) => m[1] ?? m[2]
    );
    return Object.fromEntries(names.map((n, i) => [n, cells[i]?.trim() ?? '']));
  });
};
const dayOfYear = (year, day, hour, minute, second = 0) =>
  new Date(
    Date.UTC(Number(year), 0, Number(day), hour, minute, 0, second * 1000)
  );
const iso = (date) => `${date.toISOString().slice(0, 19)}Z`;
const round = (n, digits) => Number(Number(n).toFixed(digits));
const apart = (a, b, radius) => {
  const [p, q] = [a.lat * DEG, b.lat * DEG];
  const half =
    Math.sin((q - p) / 2) ** 2 +
    Math.cos(p) * Math.cos(q) * Math.sin(((b.lon - a.lon) * DEG) / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(half));
};

async function moon() {
  const read = (name) => source(name, `${MOON}/data/${name}`);
  const [register, near, deep, dropped] = await Promise.all(
    [
      'levent.1008weber.csv',
      'nakamura_1979_sm_locations.csv',
      'nakamura_2005_dm_locations.csv',
      'nakamura_1983_ai_locations.csv',
    ].map(read)
  );
  const events = rows(register.text).map((r) => {
    const clock = (s) => [Math.floor(Number(s) / 100), Number(s) % 100];
    const start = dayOfYear(1900 + Number(r.Y), r.JD, ...clock(r.S));
    let minutes = null;
    if (/^\d+$/.test(r.E) && r.E !== '9999') {
      const [h, m] = clock(r.E);
      const [h0, m0] = clock(r.S);
      minutes = ((((h - h0) * 60 + m - m0) % 1440) + 1440) % 1440;
    }
    return { start, minutes, kind: r.T2, nest: r.N2 };
  });
  const count = (...kinds) =>
    events.filter((e) => kinds.includes(e.kind)).length;
  const close = (kind, at) =>
    events.find((e) => e.kind === kind && Math.abs(e.start - at) < 8 * 60_000);

  const shallow = rows(near.text).flatMap((r) => {
    const at = dayOfYear(r.Year, r.Day, r.H, r.M, Number(r.S));
    const event = close('H', at);
    if (!event) fail(`séisme du ${iso(at)} absent du registre`);
    if (r.Lat === '') return [];
    return [
      {
        at: iso(at),
        lat: Number(r.Lat),
        lon: Number(r.Long),
        magnitude: Number(r.Magnitude),
        minutes: event.minutes,
        // « Or lat -42 long -60 » : la source ne tranche pas entre deux lieux.
        ...(r.Comments.startsWith('Or lat') ? { doubtful: true } : {}),
      },
    ];
  });
  if (shallow.length !== count('H') - 1)
    fail(`${shallow.length} séismes placés sur ${count('H')}`);

  const nests = rows(deep.text).map((r) => ({
    id: `A${r.A}`,
    lat: Number(r.Lat),
    lon: Number(r.Long),
    latError: Number(r.Lat_err),
    lonError: Number(r.Long_err),
    depthKm: Number(r.Depth),
    depthErrorKm: Number(r.Depth_err),
    ...(r.Assumed === 'Y' ? { assumed: true } : {}),
    ...(r.Side === 'F' ? { farside: true } : {}),
    quakes: events.filter((e) => e.kind === 'A' && e.nest === r.A).length,
  }));
  nests.sort((a, b) => b.quakes - a.quakes);

  const photographed = JSON.parse(
    readFileSync(join(ROOT, 'src/config/landingSites.json'), 'utf8')
  ).impacts;
  const seen = Object.values(photographed).flat(2);
  const crashes = rows(dropped.text).map((r) => {
    const at = dayOfYear(
      1900 + Number(r.Y),
      r.JD,
      r.Hour,
      r.Min,
      Number(r.Sec)
    );
    const name = `Apollo ${r.AI}`;
    const event = close(r.AI.endsWith('LM') ? 'L' : 'S', at);
    if (!event) fail(`${name} absent du registre`);
    const place = { lat: Number(r.Lat), lon: Number(r.Long) };
    const photo = seen.find((p) => p?.name === name);
    if (photo && apart(place, photo, RADIUS_KM.moon) > 15)
      fail(
        `${name} : ${apart(place, photo, RADIUS_KM.moon).toFixed(0)} km de sa photo`
      );
    return { name, at: iso(at), ...place, minutes: event.minutes };
  });

  return {
    retrieved: register.retrieved,
    source: {
      title: 'Apollo Passive Seismic Experiment Expanded Event Catalog',
      publisher: 'NASA PDS, Nakamura et al., Weber',
      url: MOON_PAGE,
    },
    from: iso(events[0].start).slice(0, 10),
    to: iso(events.at(-1).start).slice(0, 10),
    counts: {
      all: events.length,
      deep: count('A', 'M'),
      impacts: count('C'),
      shallow: count('H'),
      dropped: count('L', 'S'),
    },
    shallowDepthKm: SHALLOW_DEPTH_KM,
    shallow,
    nests,
    crashes,
  };
}

const child = (xml, tag) =>
  xml.match(
    new RegExp(`<(?:\\w+:)?${tag}(?: [^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`)
  )?.[1];
const value = (xml, tag) => {
  const inner = child(xml, tag);
  return inner === undefined ? null : Number(child(inner, 'value') ?? inner);
};
const blocks = (xml, tag) =>
  [
    ...xml.matchAll(
      new RegExp(
        `<(?:\\w+:)?${tag} ([^>]*)>([\\s\\S]*?)</(?:\\w+:)?${tag}>`,
        'g'
      )
    ),
  ].map(([, attributes, body]) => ({
    id: attributes.match(/publicID="([^"]*)"/)?.[1],
    body,
  }));

async function mars() {
  const name = 'events_mars_extended_multiorigin_v14_2023-01-01.cxml';
  const { text, retrieved } = await source(name, `${MARS}/${name}`);
  const events = blocks(text, 'event');
  const lander = JSON.parse(
    readFileSync(join(ROOT, 'src/config/landingSites.json'), 'utf8')
  ).bodies.mars.find((s) => s.name === 'InSight');
  const crackles = events.filter((e) =>
    e.body.includes('#SUPER_HIGH_FREQUENCY')
  ).length;
  const counts = { quakes: events.length - crackles, crackles };
  for (const key of Object.keys(counts))
    if (counts[key] !== MARS_COUNTS[key])
      fail(`${counts[key]} ${key}, la notice en imprime ${MARS_COUNTS[key]}`);

  const placed = [];
  for (const { body } of events) {
    // Chaque arrivée d'onde porte sa propre distance : elle se lirait avant celle du séisme.
    const origins = blocks(
      body.replace(/<(\w+:)?arrival[ >][\s\S]*?<\/(\w+:)?arrival>/g, ''),
      'origin'
    );
    const preferred = child(body, 'preferredOriginID')?.trim();
    const origin = origins.find((o) => o.id === preferred)?.body;
    if (!origin) continue;
    const hit = origins.find((o) => o.body.includes('Confirmed impact'))?.body;
    const spot = (xml) => ({
      lat: round(value(xml, 'latitude'), 3),
      lon: round(value(xml, 'longitude'), 3),
    });
    const bearing = value(origin, 'BAZ');
    const distance = value(origin, 'distance');
    // Une direction sans distance ne fait pas un lieu : la source écrit alors celui de l'atterrisseur.
    const estimate =
      bearing === null || distance === null ? null : spot(origin);
    if (!estimate && !hit) continue;
    const label = body.match(/>(S\d{4}[a-z])</)?.[1];
    if (!label) fail(`événement sans nom : ${preferred}`);
    const crater = hit && (PHOTOGRAPHED[label] ?? spot(hit));
    if (estimate) {
      const [lat0, d, b] = [lander.lat, distance, bearing].map((x) => x * DEG);
      const lat = Math.asin(
        Math.sin(lat0) * Math.cos(d) +
          Math.cos(lat0) * Math.sin(d) * Math.cos(b)
      );
      const lon =
        lander.lon * DEG +
        Math.atan2(
          Math.sin(b) * Math.sin(d) * Math.cos(lat0),
          Math.cos(d) - Math.sin(lat0) * Math.sin(lat)
        );
      const miss = apart(
        estimate,
        { lat: lat / DEG, lon: lon / DEG },
        RADIUS_KM.mars
      );
      if (miss > 25) fail(`${label} : à ${miss.toFixed(0)} km de sa distance`);
    }
    const magnitudeId = child(body, 'preferredMagnitudeID')?.trim();
    const magnitude = blocks(body, 'magnitude').find(
      (m) => m.id === magnitudeId
    );
    placed.push({
      id: label,
      at: `${child(child(origin, 'time'), 'value').trim().slice(0, 19)}Z`,
      ...(crater ?? estimate),
      magnitude: magnitude ? round(value(magnitude.body, 'mag'), 1) : null,
      ...(crater
        ? {
            impact: true,
            ...(estimate
              ? {
                  estimate,
                  missKm: Math.round(apart(estimate, crater, RADIUS_KM.mars)),
                }
              : {}),
          }
        : {}),
    });
  }
  placed.sort((a, b) => a.at.localeCompare(b.at));
  // La région d'où viennent la plupart : son milieu est celui de l'UAI, le rayon est à l'échelle des erreurs mesurées plus haut.
  const faults = JSON.parse(
    readFileSync(join(ROOT, 'public/assets/gazetteer/mars.json'), 'utf8')
  ).find((p) => p.name === REGION.name);
  const quakes = placed.filter((q) => !q.impact);
  return {
    retrieved,
    source: {
      title: 'Mars Seismic Catalogue, InSight Mission; V14',
      publisher:
        'InSight Marsquake Service (ETHZ, IPGP, JPL, ICL, Univ. Bristol)',
      url: MARS_PAGE,
    },
    from: '2019-01-12',
    to: '2022-12-31',
    counts: { all: events.length, ...counts },
    lander: { lat: lander.lat, lon: lander.lon },
    region: {
      ...REGION,
      lat: faults.lat,
      lon: faults.lon,
      quakes: quakes.filter(
        (q) => apart(q, faults, RADIUS_KM.mars) < REGION.withinKm
      ).length,
      of: quakes.length,
    },
    quakes: placed,
  };
}

const files = { 'moon.json': await moon(), 'mars.json': await mars() };
let drift = false;
for (const [name, content] of Object.entries(files)) {
  const path = join(OUT, name);
  const next = `${JSON.stringify(content, null, 1)}\n`;
  if (existsSync(path) && readFileSync(path, 'utf8') === next) continue;
  drift = true;
  if (check) continue;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, next);
}
console.log(drift ? (check ? 'DÉRIVE' : 'écrit') : 'à jour');
if (drift && check) process.exit(1);
