#!/usr/bin/env node
/* global AbortSignal, console, fetch, process */
/**
 * LES VOLCANS DE IO ET LEUR CHALEUR (lot 56) : les 343 sources de chaleur que Juno, Galileo et les grands télescopes ont vues, avec leur place,
 * leur puissance et, quand elle est connue, leur température → `public/assets/io-volcanoes/sources.json`.
 *
 * Source : Davies, Perry, Williams, Veeder et Nelson, « New Global Map of Io's Volcanic Thermal Emission and Discovery of Hemispherical
 * Dichotomies », Planetary Science Journal 5, 121 (2024), CC BY 4.0, table A1 lisible par une machine. La comparaison avec l'électricité
 * du monde vient d'Ember (CC BY 4.0) : sa phrase est cherchée dans la page.
 *
 * TÉMOINS, sans lesquels rien n'est écrit :
 *   - la puissance additionnée par tranche de longitude et de latitude est celle des tables 5 et 6 de l'article : ni une colonne décalée ni
 *     un est pris pour un ouest n'y survivrait ;
 *   - un volcan nommé tombe sur le lieu de ce nom au registre de l'UAI.
 *
 * La source écrit les longitudes vers l'OUEST, Galaxy vers l'est. Une puissance de Juno est un MAXIMUM, les autres des moyennes ou des relevés.
 *
 * `--refresh` relit les pages, `--check` compare le fichier livré. Cache : `.cache/io-volcanoes/`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/io-volcanoes');
const OUT = join(ROOT, 'public/assets/io-volcanoes/sources.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const ARTICLE = 'https://iopscience.iop.org/article/10.3847/PSJ/ad4346';
const TABLE =
  'https://content.cld.iop.org/journals/2632-3338/5/5/121/revision3/psjad4346t10_mrt.txt';
const EMBER =
  'https://ember-energy.org/latest-insights/global-electricity-review-2026/electricity-demand-and-supply-trends/';
const RADIUS_KM = 1821.49;

/** Les sommes imprimées dans l'article, GW : tranches de 30° de longitude ouest (table 5), puis de latitude depuis le nord (table 6). */
const BY_LONGITUDE = [
  1557, 1901, 5523, 6612, 4040, 3088, 2564, 5313, 3152, 3823, 17677, 2406,
];
const BY_LATITUDE = [1890, 12243, 19797, 12862, 9998, 867];
const SOURCES = 343;

/** Ce que l'article et Ember disent, mot pour mot. */
const LOKI = {
  from: 6000,
  to: 12000,
  said: 'The most powerful hot spot in the list is Loki Patera, which varies between about 6000 and 12,000 GW.',
};
const ELECTRICITY = {
  year: 2025,
  terawattHours: 31779,
  said: 'Global electricity demand increased by 2.8% (+849 TWh) in 2025, to a new record high of 31,779 TWh.',
};

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const stampFile = join(CACHE, 'retrieved.json');
const stamps = existsSync(stampFile)
  ? JSON.parse(readFileSync(stampFile, 'utf8'))
  : {};
const cached = async (name, url) => {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file) || !stamps[name]) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!answer.ok) fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await answer.text());
    stamps[name] = new Date().toISOString().slice(0, 10);
    writeFileSync(stampFile, JSON.stringify(stamps, null, 2));
  }
  return readFileSync(file, 'utf8');
};
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\s+/g, ' ')
    .replace(/&amp;/g, '&');

const RAD = Math.PI / 180;
const apartKm = (a, b) =>
  RADIUS_KM *
  Math.acos(
    Math.min(
      1,
      Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
        Math.cos(a.lat * RAD) *
          Math.cos(b.lat * RAD) *
          Math.cos((a.lon - b.lon) * RAD)
    )
  );

const gazetteer = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/gazetteer/io.json'), 'utf8')
);
const letters = (name) =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
const official = new Map(
  gazetteer.map((place) => [
    `${letters(place.name)}${place.code === 'ER' ? '!' : ''}`,
    place,
  ])
);

/** L'UAI donne certains centres éruptifs sans taille, au degré près ou moins bien (Xihe : 116 km). */
const slackKm = ({ diameterKm }) => (diameterKm ? diameterKm / 2 + 60 : 150);

/**
 * Le nom écrit en entier. Un numéro de carte (« P197 », « PFu1410 ») n'est pas un nom : rien. « E.C. » est un centre éruptif, que l'UAI nomme
 * sans mot de genre : il reste distinct de la cuvette du même nom.
 */
function nameOf(raw, place) {
  const text = raw
    .replace(/\(was [^)]*\)/, '')
    .replace(/["“”]/g, '')
    .replace('Fluct?s', 'Fluctus')
    .trim();
  if (
    !text ||
    /^(P|PV|P?F[ud])\s?\d+\??$/i.test(text) ||
    /^(no name|I\d+A|\(.*\))$/i.test(text)
  )
    return {};
  if (/E\.C\.$/.test(text)) {
    const name = text.replace(/\s*E\.C\.$/, '');
    const known = official.get(`${letters(name)}!`);
    return { name: known?.name ?? name, centre: true, known };
  }
  const [, base, kind, part = ''] = text.match(
    /^(.*?)(?:\s+([PF]\.))?(?:\s+('?[A-Z]'?|\([A-Z]+\)|East))?$/
  );
  const words = { 'P.': ['Patera', 'Paterae'], 'F.': ['Fluctus'] }[kind] ?? [
    '',
  ];
  let known;
  let word = words[0];
  for (const candidate of words) {
    const found = official.get(letters(`${base}${candidate}`));
    if (!found) continue;
    known = found;
    word = candidate;
    break;
  }
  if (!word) known ??= official.get(`${letters(base)}!`);
  // Une partie d'une longue coulée (« Lei-Kung F. (ENE) ») est loin de son milieu : seul un nom entier se confronte.
  if (known && !part && apartKm(place, known) > slackKm(known))
    fail(
      `${raw} : ${apartKm(place, known).toFixed(0)} km du lieu de ce nom à l'UAI`
    );
  const suffix = part.replace(/[()']/g, '').replace('East', 'E');
  return {
    // L'orthographe de l'UAI quand elle le connaît (« Ülgen Patera », que l'article écrit « Ulgen »).
    name: [known?.name ?? base, known ? '' : word, suffix && `(${suffix})`]
      .filter(Boolean)
      .join(' '),
    known,
  };
}

async function build() {
  const table = await cached('table-a1.txt', TABLE);
  const article = plain(await cached('article.html', ARTICLE));
  const ember = plain(await cached('ember.html', EMBER));
  if (!article.includes(LOKI.said)) fail('la phrase sur Loki a changé');
  if (!article.includes('Creative Commons Attribution 4.0'))
    fail("la licence de l'article n'est plus écrite");
  if (!ember.includes(ELECTRICITY.said))
    fail("la phrase d'Ember sur l'électricité a changé");

  const body = table.slice(table.lastIndexOf('-----\n') + 6);
  let recognised = 0;
  const sources = body
    .split(/\r?\n/)
    .filter((row) => row.trim())
    .map((row) => {
      const cut = (from, to) => row.slice(from - 1, to).trim();
      const number = (from, to) =>
        cut(from, to) === '' ? null : Number(cut(from, to));
      const west = number(44, 48);
      const place = {
        lat: number(38, 42),
        lon: Math.round(((360 - west) % 360) * 10) / 10,
      };
      const { name, centre, known } = nameOf(cut(14, 36), place);
      if (known) recognised++;
      const [areaKm2, kelvin, gigawatts] = [
        number(50, 59),
        number(61, 64),
        number(66, 72),
      ];
      if ([place.lat, west, gigawatts].some((n) => !Number.isFinite(n)))
        fail(`ligne illisible : ${row}`);
      const status = cut(5, 5);
      return {
        ...(name ? { name } : {}),
        ...(centre ? { centre } : {}),
        ...place,
        gigawatts,
        ...(kelvin === null ? {} : { kelvin }),
        ...(areaKm2 === null ? {} : { areaKm2 }),
        ...(status ? { seenBy: status === '1' ? 'juno' : 'telescope' } : {}),
      };
    });
  if (sources.length !== SOURCES) fail(`${sources.length} sources lues`);

  const sum = (test) =>
    sources.reduce((n, s) => n + (test(s) ? s.gigawatts : 0), 0);
  const agree = (what, got, printed) => {
    // La source arrondit chaque puissance avant d'additionner : un gigawatt et demi au plus par tranche.
    if (Math.abs(got - printed) > 1.5)
      fail(`${what} : ${got.toFixed(1)} GW lus, ${printed} imprimés`);
  };
  BY_LONGITUDE.forEach((printed, i) =>
    agree(
      `longitude ${i * 30}° O`,
      sum(({ lon }) => Math.floor(((360 - lon) % 360) / 30) === i),
      printed
    )
  );
  BY_LATITUDE.forEach((printed, i) =>
    agree(
      `latitude ${90 - i * 30}°`,
      sum(({ lat }) => Math.min(5, Math.floor((90 - lat) / 30)) === i),
      printed
    )
  );
  if (recognised < 130) fail(`${recognised} noms reconnus par l'UAI`);

  sources.sort((a, b) => b.gigawatts - a.gigawatts);
  const names = sources.flatMap((s) =>
    s.name ? [`${s.name}${s.centre ? '!' : ''}`] : []
  );
  const twice = names.filter((name, i) => names.indexOf(name) !== i);
  if (twice.length) fail(`noms en double : ${twice.join(', ')}`);
  console.log(
    `${SOURCES} sources, ${names.length} nommées, ${recognised} reconnues par l'UAI, ${Math.round(sum(() => true))} GW`
  );
  return {
    retrieved: stamps['table-a1.txt'],
    source: {
      title: 'New Global Map of Io’s Volcanic Thermal Emission',
      authors: 'Davies et al., 2024',
      url: 'https://doi.org/10.3847/PSJ/ad4346',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    loki: { from: LOKI.from, to: LOKI.to },
    electricity: {
      year: ELECTRICITY.year,
      terawattHours: ELECTRICITY.terawattHours,
      publisher: 'Ember',
      url: EMBER,
    },
    sources,
  };
}

const text = `${JSON.stringify(await build())}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/io-volcanoes/sources.json est périmé');
  console.log('public/assets/io-volcanoes/sources.json à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit : ${text.length} o`);
}
