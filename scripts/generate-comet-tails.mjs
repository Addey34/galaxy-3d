#!/usr/bin/env node
/* global console, fetch, process, URLSearchParams */
/**
 * CE QUI DÉCIDE DE LA LONGUEUR DES QUEUES (lot 30, 2026-12-31) : pour chaque comète du catalogue, l'éclat total que publie le JPL
 * (M1, K1, base SBDB) et, quand une longueur de queue a été relevée dans le ciel à une date connue, l'éclat qui la retrouve.
 *
 * POURQUOI DEUX VOIES. La loi de Kammerer (`core/cometTails.ts`) lit la longueur dans l'éclat. Elle vaut en moyenne, et l'éclat du JPL
 * est souvent celui d'une comète encore lointaine : pour les grandes comètes, elle rend des queues dix fois trop courtes. Une seule
 * longueur datée suffit à la caler ; la pente est alors la pente ordinaire (n = 4, soit K = 10, Meisel et Morris), parce que celle du
 * JPL pour McNaught (20,75) ne vaut qu'avant son passage. Témoin : calée sur le 22 janvier 2007, elle rend à McNaught 156 millions de
 * kilomètres au plus près du Soleil, la NASA en publie plus de 160.
 *
 * L'angle relevé devient une longueur le long de la queue de gaz calculée, la Terre et la comète lues dans les fichiers d'Horizons.
 *
 * Écrit `src/config/cometTails.json`. `--offline` relit `.cache/comet-tails/`, `--check` compare sans écrire (code 1 si dérive).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache', 'comet-tails');
const OUT = join(ROOT, 'src/config/cometTails.json');
const EPHEMERIDES = join(ROOT, 'public/assets/ephemerides');
const OFFLINE = process.argv.includes('--offline');
const CHECK = process.argv.includes('--check');

/** La désignation que SBDB attend, et ce qui arrête l'activité avant la fin de la trajectoire. */
const COMETS = {
  halley: { des: '1P' },
  encke: { des: '2P' },
  'tempel-1': { des: '9P' },
  'pons-brooks': { des: '12P' },
  holmes: { des: '17P' },
  borrelly: { des: '19P' },
  'giacobini-zinner': { des: '21P' },
  'grigg-skjellerup': { des: '26P' },
  'schwassmann-wachmann-1': { des: '29P' },
  wirtanen: { des: '46P' },
  'tempel-tuttle': { des: '55P' },
  'churyumov-gerasimenko': { des: '67P' },
  'wild-2': { des: '81P' },
  'hartley-2': { des: '103P' },
  'swift-tuttle': { des: '109P' },
  '311p-panstarrs': { des: '311P' },
  'hale-bopp': { des: 'C/1995 O1' },
  hyakutake: { des: 'C/1996 B2' },
  mcnaught: { des: 'C/2006 P1' },
  lovejoy: { des: 'C/2011 W3' },
  ison: { des: 'C/2012 S1' },
  'siding-spring': { des: 'C/2013 A1' },
  neowise: { des: 'C/2020 F3' },
  'tsuchinshan-atlas': { des: 'C/2023 A3' },
};

const iauc = (n) => ({
  label: `IAUC ${n}`,
  url: `http://www.cbat.eps.harvard.edu/iauc/${String(n - (n % 100)).padStart(5, '0')}/${String(n).padStart(5, '0')}.html`,
});

/**
 * Les longueurs relevées. Une par comète : datée à mieux qu'une demi-journée, prise par ciel noir. Hyakutake en a des dizaines, de 7 à
 * 100 degrés selon l'observateur ; celle de l'éclipse totale de Lune du 4 avril 1996 est gardée, sans Lune et avec une date sûre.
 */
const OBSERVED = {
  halley: { date: '1986-02-24T09:36:00Z', deg: 9.2, ...iauc(4183) },
  hyakutake: { date: '1996-04-03T23:46:00Z', deg: 18, ...iauc(6372) },
  'hale-bopp': { date: '1997-03-03T04:34:00Z', deg: 9, ...iauc(6573) },
  mcnaught: { date: '2007-01-22T12:14:00Z', deg: 24, ...iauc(8802) },
  'swift-tuttle': { date: '1992-11-23T18:00:00Z', deg: 6.7, ...iauc(5663) },
  lovejoy: {
    date: '2011-12-23T08:00:00Z',
    deg: 20,
    label: 'NASA APOD',
    url: 'https://apod.nasa.gov/apod/ap111228.html',
  },
  // La longueur du jour où Philae s'est posé. Contre-épreuve : les 400 000 km du 8 octobre 2015 (ESA) donnent le même éclat à 0,2 près.
  'churyumov-gerasimenko': {
    date: '2014-11-12T16:00:00Z',
    km: 25_000,
    // « Despite dedicated searches there was no ion tail feature seen. »
    gas: false,
    label: 'Snodgrass et al. 2017',
    url: 'https://arxiv.org/abs/1705.10539',
  },
  neowise: {
    date: '2020-07-14T00:00:00Z',
    deg: 20,
    label: 'NASA APOD',
    url: 'https://apod.nasa.gov/apod/ap200716.html',
  },
  'tsuchinshan-atlas': {
    date: '2024-10-01T19:00:00Z',
    deg: 15,
    label: 'BAA',
    url: 'https://britastro.org/cometobs/2023a3/2023a3_20241001_1900_mmattiazzo.html',
  },
};
/** La pente ordinaire, employée dès qu'une longueur est relevée. */
const USUAL_SLOPE = 10;
/** Sans relevé, la fiche propose le passage le plus proche de cette date. */
const REFERENCE = '2025-01-01T00:00:00Z';

async function published(id, des) {
  const path = join(CACHE, `${id}.json`);
  if (!OFFLINE) {
    const query = new URLSearchParams({ des, 'phys-par': '1' });
    const response = await fetch(
      `https://ssd-api.jpl.nasa.gov/sbdb.api?${query}`,
      { headers: { 'User-Agent': 'small-body-catalogue/1.0' } }
    );
    if (!response.ok) throw new Error(`${des} : HTTP ${response.status}`);
    const body = await response.json();
    if (!body.object?.fullname?.includes(des.replace(/^.*?(\d+P)$/, '$1')))
      throw new Error(`${des} : SBDB répond « ${body.object?.fullname} »`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, JSON.stringify(body));
  }
  if (!existsSync(path)) throw new Error(`rien en cache pour ${id}`);
  const { phys_par: list } = JSON.parse(readFileSync(path, 'utf8'));
  const value = (name) => Number(list.find((p) => p.name === name)?.value);
  const [h, k] = [value('M1'), value('K1')];
  if (!Number.isFinite(h) || !Number.isFinite(k))
    throw new Error(`${des} : M1 ou K1 absent de SBDB`);
  return { h, k };
}

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  resolve: { alias: { '@': join(ROOT, 'src') } },
  server: { middlewareMode: true, watch: null, hmr: false },
});
try {
  const tails = await loader.ssrLoadModule('/src/core/cometTails.ts');
  const { HorizonsEphemerisService } = await loader.ssrLoadModule(
    '/src/core/HorizonsEphemerisService.ts'
  );
  const { MU_SUN_AU3_PER_DAY2 } = await loader.ssrLoadModule(
    '/src/core/twoBodyPropagation.ts'
  );
  const { bodies } = JSON.parse(
    readFileSync(join(EPHEMERIDES, 'manifest.json'), 'utf8')
  );
  const service = new HorizonsEphemerisService(
    new Map(
      ['earth', ...Object.keys(COMETS)].map((name) => {
        const file = readFileSync(join(EPHEMERIDES, bodies[name].file));
        const samples = new Float64Array(
          file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
        );
        return [
          name,
          {
            manifest: bodies[name],
            samples,
            // Comme dans l'application : près du Soleil, une comète va trop vite pour la cubique (ISON y perdait huit heures).
            ...(name === 'earth'
              ? {}
              : { dynamics: { mu: MU_SUN_AU3_PER_DAY2 } }),
          },
        ];
      })
    )
  );
  /**
   * Le passage au plus près du Soleil, lu dans la trajectoire et non dans les éléments d'orbite : ceux-ci, tirés d'une seule époque,
   * manquaient Halley de cinq jours. Une comète revient : le passage retenu est le plus proche du relevé, sinon de REFERENCE.
   */
  const perihelion = (id, nearMs) => {
    const { startJdTdb, stepDays, sampleCount } = bodies[id];
    const time = (i) => (startJdTdb + i * stepDays - 2_440_587.5) * 86_400_000;
    const file = readFileSync(join(EPHEMERIDES, bodies[id].file));
    const r = (i) =>
      Math.hypot(...[0, 8, 16].map((o) => file.readDoubleLE(i * 48 + o)));
    let best = null;
    for (let i = 1; i < sampleCount - 1; i++)
      if (r(i) <= r(i - 1) && r(i) < r(i + 1))
        if (!best || Math.abs(time(i) - nearMs) < Math.abs(best - nearMs))
          best = time(i);
    if (best === null) return null;
    const distance = (ms) =>
      service.getHeliocentricAU(id, new Date(ms))?.length() ?? Infinity;
    let [low, high] = [-1, 1].map((d) => best + d * stepDays * 86_400_000);
    while (high - low > 60_000) {
      const third = (high - low) / 3;
      if (distance(low + third) < distance(high - third)) high -= third;
      else low += third;
    }
    const ms = Math.round((low + high) / 120_000) * 60_000;
    if (distance(ms) > tails.WATER_LIMIT_AU) return null;
    return new Date(ms).toISOString().replace('.000Z', 'Z');
  };
  const out = {};
  for (const [id, { des }] of Object.entries(COMETS)) {
    const { h, k } = await published(id, des);
    const seen = OBSERVED[id];
    const nearest = perihelion(id, Date.parse(seen?.date ?? REFERENCE));
    const near = nearest ? { perihelion: nearest } : {};
    out[id] = { h, k, ...near };
    if (!seen) continue;
    const { gas, ...observed } = seen;
    const ms = Date.parse(seen.date);
    const at = (date) => service.getHeliocentricAU(id, date);
    // La trajectoire de Lovejoy s'arrête deux jours avant sa photographie : l'orbite qu'elle suivait mène jusque-là.
    const { startJdTdb, stepDays, sampleCount } = bodies[id];
    const end =
      (startJdTdb + stepDays * (sampleCount - 1) - 2_440_587.5) * 86_400_000 -
      3_600_000;
    const state =
      ms < end
        ? tails.cometStateAt(at, ms)
        : tails.stateBefore(
            tails.cometStateAt(at, end),
            (end - ms) / 86_400_000
          );
    const earth = service.getHeliocentricAU('earth', new Date(ms));
    const length = seen.km
      ? seen.km / 149_597_870.7
      : tails.lengthFromSky(state, earth, seen.deg);
    if (!length) throw new Error(`${id} : longueur relevée impossible`);
    const r = state.position.length();
    out[id] = {
      h: Number(tails.magnitudeForLength(length, USUAL_SLOPE, r).toFixed(2)),
      k: USUAL_SLOPE,
      ...near,
      ...(gas === false ? { gas } : {}),
      observed: { ...observed, lengthAu: Number(length.toPrecision(3)) },
    };
  }
  const text = `${JSON.stringify(out, null, 2)}\n`;
  if (CHECK) {
    const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'Queues des comètes : à jour.' : 'Queues : dérive.');
    process.exitCode = same ? 0 : 1;
  } else {
    writeFileSync(OUT, text);
    console.log(`${Object.keys(out).length} comètes écrites.`);
  }
} finally {
  await loader.close();
}
