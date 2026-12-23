#!/usr/bin/env node
/* global console, process, URLSearchParams */
/**
 * L'ARCHITECTURE DES SYSTÈMES D'EXOPLANÈTES (GAL-UNIVERSE-006) : instantané daté de la NASA Exoplanet
 * Archive, avec ce que la vue d'un système doit pouvoir dire et la PROVENANCE de chaque valeur.
 *
 *   pnpm exoplanets:systems              # lit le cache .cache/exoplanet-systems/ sinon interroge l'archive
 *   pnpm exoplanets:systems -- --refresh # interroge de nouveau l'archive (un acte délibéré)
 *   pnpm exoplanets:systems -- --check   # code 1 si les fichiers livrés ne sont plus ceux que le cache produit
 *
 * SOURCE. La même table que `exoplanets.json` (`pscomppars`, « Planetary Systems Composite Parameters »,
 * service TAP de l'archive) et le même remerciement exigé (voir `generate-exoplanets.mjs`). Ce fichier
 * NE REMPLACE PAS `exoplanets.json` (couche du ciel, fiche, visite) : il en est un complément, lu
 * seulement quand on explore un système, et il porte sa propre date de lecture.
 *
 * PROVENANCE. La table composite remplit certains trous par un CALCUL de l'archive (relation
 * masse-rayon pour le rayon d'une planète vue en vitesse radiale, troisième loi de Kepler pour un
 * demi-grand axe…) ; la colonne `<paramètre>_reflink` le dit alors (« Calculated Value »). Chaque
 * valeur est donc suivie d'un drapeau : 1 = calculée par l'archive, 0 = tirée d'une publication. Mesuré
 * le 2026-11-25 sur les 47 planètes à moins de 5,5 pc : les 47 rayons sont calculés, aucun n'est mesuré.
 * Une valeur absente est `null`, jamais 0.
 *
 * DÉCOUPAGE. Les systèmes sont répartis en `BUCKETS` fichiers par le hachage FNV-1a du nom d'hôte
 * (`core/exoplanetSystems.bucketOf`, le même calcul) : explorer un système ne télécharge que son paquet.
 */
import { Buffer } from 'node:buffer';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { sameIgnoringReadDates } from './drift-compare.mjs';
import { fetchPatiently } from './lib/patient-fetch.mjs';

const TAP = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';
const COLUMNS = [
  'pl_name',
  'hostname',
  'ra',
  'dec',
  'sy_dist',
  'sy_snum',
  'sy_pnum',
  'cb_flag',
  'pl_controv_flag',
  'pl_orbper',
  'pl_orbper_reflink',
  'pl_orbpererr1',
  'pl_orbpererr2',
  'pl_tranmid',
  'pl_tranmiderr1',
  'pl_tranmiderr2',
  'pl_tranmid_systemref',
  'pl_tranmid_reflink',
  'pl_trandur',
  'pl_trandurerr1',
  'pl_trandurerr2',
  'pl_trandur_reflink',
  'pl_trandep',
  'pl_trandeperr1',
  'pl_trandeperr2',
  'pl_trandep_reflink',
  'pl_ratror',
  'pl_ratrorerr1',
  'pl_ratrorerr2',
  'pl_ratror_reflink',
  'pl_imppar',
  'pl_impparerr1',
  'pl_impparerr2',
  'pl_imppar_reflink',
  'pl_orblper',
  'pl_orblpererr1',
  'pl_orblpererr2',
  'pl_orblper_reflink',
  'tran_flag',
  'pl_orbsmax',
  'pl_orbsmax_reflink',
  'pl_orbeccen',
  'pl_orbeccen_reflink',
  'pl_orbincl',
  'pl_orbincl_reflink',
  'pl_rade',
  'pl_rade_reflink',
  'pl_bmasse',
  'pl_bmasse_reflink',
  'pl_bmassprov',
  'disc_year',
  'discoverymethod',
  'st_spectype',
  'st_teff',
  'st_teff_reflink',
  'st_rad',
  'st_rad_reflink',
  'st_mass',
  'st_mass_reflink',
];
const QUERY = `select ${COLUMNS.join(',')} from pscomppars order by hostname,pl_name`;
const CACHE_DIR = '.cache/exoplanet-systems';
const CACHE = `${CACHE_DIR}/pscomppars.csv`;
const OUT_DIR = 'public/assets/sky/systems';
/** Nombre de paquets : doit être celui de `core/exoplanetSystems.ts` (un test le vérifie). */
const BUCKETS = 32;
const MIN_PLANETS = 6000;
const MIN_SYSTEMS = 4500;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** FNV-1a 32 bits sur les unités UTF-16 du nom : identique à `core/exoplanetSystems.bucketOf`. */
function bucketOf(host) {
  let h = 0x811c9dc5;
  for (let i = 0; i < host.length; i++) {
    h ^= host.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % BUCKETS;
}

async function load() {
  if (existsSync(CACHE) && !process.argv.includes('--refresh'))
    return { text: readFileSync(CACHE, 'utf8'), retrieved: readRetrieved() };
  const url = `${TAP}?${new URLSearchParams({ query: QUERY, format: 'csv' })}`;
  const res = await fetchPatiently(url);
  if (!res.ok) throw new Error(`NASA Exoplanet Archive: HTTP ${res.status}`);
  const text = res.body;
  if (!text.startsWith('pl_name,'))
    throw new Error(
      `NASA Exoplanet Archive: réponse qui n'est pas du CSV attendu (${text.slice(0, 80)})`
    );
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(CACHE, text);
  const retrieved = new Date().toISOString().slice(0, 10);
  writeFileSync(`${CACHE_DIR}/retrieved.txt`, retrieved);
  return { text, retrieved };
}
function readRetrieved() {
  const f = `${CACHE_DIR}/retrieved.txt`;
  if (!existsSync(f)) throw new Error(`${f} absent : relancer avec --refresh`);
  return readFileSync(f, 'utf8').trim();
}

/** Une incertitude : 3 chiffres significatifs (jamais arrondie à zéro, une incertitude de 3e-7 n'est pas nulle). */
const sig = (s) => {
  if (s === '' || s === undefined) return null;
  const v = Number(s);
  return Number.isFinite(v) && v !== 0 ? Number(v.toPrecision(3)) : null;
};
const num = (s, d) => {
  if (s === '' || s === undefined) return null;
  const v = Number(s);
  return Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null;
};
/** 1 quand l'archive a CALCULÉ la valeur, 0 quand elle vient d'une publication, null sans valeur. */
const calc = (value, reflink) =>
  value === null ? null : /Calculated Value/i.test(reflink ?? '') ? 1 : 0;

/**
 * Références : `<a refstr=X href=URL target=ref>Étiquette</a>` (ou « Calculated Value » sans lien). Une référence est
 * rangée UNE fois par paquet (`refs`, [étiquette, url]) et les valeurs la citent par indice ; deux paramètres qui citent
 * le même indice viennent de la MÊME publication (c'est ce que la phase de transit exige de la période et de T0).
 */
const refKey = (reflink) => {
  const m = /<a [^>]*href=([^ >]+)[^>]*>([^<]*)<\/a>/i.exec(reflink ?? '');
  return m ? [decodeEntities(m[2]).trim(), m[1]] : null;
};
/** Les étiquettes de l'archive portent des entités HTML (`&iacute;`, `&amp;`, `&Scaron;`) : rendues en caractères. */
const ACCENTS = {
  acute: '́',
  grave: '̀',
  uml: '̈',
  circ: '̂',
  tilde: '̃',
  cedil: '̧',
  ring: '̊',
  caron: '̌',
};
function decodeEntities(text) {
  return text
    .replace(
      /&([A-Za-z])(acute|grave|uml|circ|tilde|cedil|ring|caron);/g,
      (_, c, a) => (c + ACCENTS[a]).normalize('NFC')
    )
    .replace(/&([A-Za-z])aron;/g, (_, c) =>
      (c + ACCENTS.caron).normalize('NFC')
    )
    .replace(/&oslash;/g, 'ø')
    .replace(/&Oslash;/g, 'Ø')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .replace(/&plusmn;/g, '±')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
/**
 * Une grandeur de transit : [valeur, incertitude haute, incertitude basse, indice de référence, calculée par l'archive].
 * Incertitudes absentes = null (jamais 0). Pas de valeur = pas de grandeur (null).
 */
const quantity = (v, name, d, refs) => {
  const value = num(v(name), d);
  if (value === null) return null;
  const ref = refKey(v(`${name}_reflink`));
  let idx = null;
  if (ref) {
    idx = refs.findIndex((r) => r[0] === ref[0] && r[1] === ref[1]);
    if (idx === -1) idx = refs.push(ref) - 1;
  }
  return [
    value,
    sig(v(`${name}err1`)),
    sig(v(`${name}err2`)),
    idx,
    calc(value, v(`${name}_reflink`)),
  ];
};

/** Table GLOBALE des références (indices globaux) ; chaque paquet la restreint à ce qu'il cite (voir `bucketRefs`). */
const globalRefs = [];
/**
 * Le bloc de transit d'une planète, ou null sans AUCUNE grandeur de transit. Clés : `t0` milieu de transit (JD, dans le
 * référentiel `fr` tel que l'archive le DIT, jamais corrigé ici), `pe` incertitudes [haute, basse] de la période et `pr`
 * sa référence, `du` durée (heures, premier au dernier contact), `de` profondeur (%), `rr` rapport des rayons,
 * `b` paramètre d'impact, `w` argument du périastre (deg), `tr` 1 si l'archive classe la planète « détectée en transit ».
 */
function transitBlock(v, period, periodCalc) {
  const t0 = quantity(v, 'pl_tranmid', 7, globalRefs);
  const du = quantity(v, 'pl_trandur', 4, globalRefs);
  const de = quantity(v, 'pl_trandep', 5, globalRefs);
  const rr = quantity(v, 'pl_ratror', 5, globalRefs);
  const b = quantity(v, 'pl_imppar', 4, globalRefs);
  const w = quantity(v, 'pl_orblper', 3, globalRefs);
  if (!t0 && !du && !de && !rr && !b && !w && v('tran_flag') !== '1')
    return null;
  const pr = refKey(v('pl_orbper_reflink'));
  let prIdx = null;
  if (pr && period !== null) {
    prIdx = globalRefs.findIndex((r) => r[0] === pr[0] && r[1] === pr[1]);
    if (prIdx === -1) prIdx = globalRefs.push(pr) - 1;
  }
  return {
    t0,
    fr: t0 ? v('pl_tranmid_systemref') || null : null,
    pe: [sig(v('pl_orbpererr1')), sig(v('pl_orbpererr2'))],
    pr: prIdx,
    pc: periodCalc,
    du,
    de,
    rr,
    b,
    w,
    tr: v('tran_flag') === '1' ? 1 : 0,
  };
}

const { text, retrieved } = await load();
const rows = parseCsv(text);
const head = rows[0];
const col = Object.fromEntries(head.map((n, i) => [n, i]));
for (const n of COLUMNS)
  if (!(n in col)) throw new Error(`colonne absente « ${n} »`);
const body = rows.slice(1);
if (body.length < MIN_PLANETS)
  throw new Error(
    `${body.length} planètes, moins que le plancher ${MIN_PLANETS}`
  );

const hosts = new Map();
for (const r of body) {
  const v = (name) => r[col[name]];
  const host = v('hostname');
  const ra = num(v('ra'), 5);
  const dec = num(v('dec'), 5);
  if (!host || ra === null || dec === null)
    throw new Error(`planète sans étoile ou sans position : ${v('pl_name')}`);
  let h = hosts.get(host);
  if (!h) {
    const teff = num(v('st_teff'), 0);
    const rad = num(v('st_rad'), 3);
    const mass = num(v('st_mass'), 3);
    h = {
      row: [
        host,
        ra,
        dec,
        num(v('sy_dist'), 3),
        num(v('sy_snum'), 0),
        num(v('sy_pnum'), 0),
        v('st_spectype') || null,
        teff,
        calc(teff, v('st_teff_reflink')),
        rad,
        calc(rad, v('st_rad_reflink')),
        mass,
        calc(mass, v('st_mass_reflink')),
      ],
      planets: [],
    };
    hosts.set(host, h);
  }
  const period = num(v('pl_orbper'), 5);
  const axis = num(v('pl_orbsmax'), 5);
  const ecc = num(v('pl_orbeccen'), 4);
  const incl = num(v('pl_orbincl'), 2);
  const radius = num(v('pl_rade'), 3);
  const massE = num(v('pl_bmasse'), 4);
  h.planets.push([
    v('pl_name'),
    period,
    calc(period, v('pl_orbper_reflink')),
    axis,
    calc(axis, v('pl_orbsmax_reflink')),
    ecc,
    calc(ecc, v('pl_orbeccen_reflink')),
    incl,
    calc(incl, v('pl_orbincl_reflink')),
    radius,
    calc(radius, v('pl_rade_reflink')),
    massE,
    calc(massE, v('pl_bmasse_reflink')),
    massE === null ? null : v('pl_bmassprov') || null,
    num(v('disc_year'), 0),
    v('discoverymethod') || null,
    v('pl_controv_flag') === '1' ? 1 : 0,
    v('cb_flag') === '1' ? 1 : 0,
    transitBlock(v, period, calc(period, v('pl_orbper_reflink'))),
  ]);
}
if (hosts.size < MIN_SYSTEMS)
  throw new Error(
    `${hosts.size} systèmes, moins que le plancher ${MIN_SYSTEMS}`
  );

/** Témoins : des systèmes connus, qui ne peuvent plus perdre de planètes. */
const witness = (name, planets) => {
  const h = hosts.get(name);
  if (!h || h.planets.length < planets)
    throw new Error(
      `témoin ${name} : ${h?.planets.length ?? 0} planètes, attendu ${planets} au moins`
    );
};
witness('TRAPPIST-1', 7);
witness('Proxima Cen', 2);
witness("Barnard's star", 4);

const source = {
  id: 'nasa-exoplanet-archive',
  name: 'NASA Exoplanet Archive, Planetary Systems Composite Parameters',
  url: 'https://exoplanetarchive.ipac.caltech.edu/',
  table: 'pscomppars',
  acknowledgementUrl:
    'https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html',
  citation:
    'Christiansen et al. (2025), Planetary Science Journal, NASA Exoplanet Archive',
  retrieved,
  planets: body.length,
  systems: hosts.size,
};
const fields = [
  'host',
  'raDeg',
  'decDeg',
  'distPc',
  'stars',
  'planetCount',
  'spectral',
  'teffK',
  'teffCalc',
  'radiusSun',
  'radiusCalc',
  'massSun',
  'massCalc',
];
const planetFields = [
  'name',
  'periodDays',
  'periodCalc',
  'semiMajorAxisAu',
  'semiMajorAxisCalc',
  'eccentricity',
  'eccentricityCalc',
  'inclinationDeg',
  'inclinationCalc',
  'radiusEarth',
  'radiusCalc',
  'massEarth',
  'massCalc',
  'massKind',
  'discoveryYear',
  'method',
  'controversial',
  'circumbinary',
  'transit',
];
const buckets = Array.from({ length: BUCKETS }, () => []);
for (const h of hosts.values())
  buckets[bucketOf(h.row[0])].push([...h.row, h.planets]);
/** Restreint les références au paquet : réécrit les indices globaux en indices locaux, rend la table locale. */
function bucketRefs(systems) {
  const local = [];
  const map = new Map();
  const remap = (i) => {
    if (i === null || i === undefined) return null;
    if (!map.has(i)) map.set(i, local.push(globalRefs[i]) - 1);
    return map.get(i);
  };
  for (const sys of systems)
    for (const p of sys[sys.length - 1]) {
      const t = p[p.length - 1];
      if (!t) continue;
      t.pr = remap(t.pr);
      for (const k of ['t0', 'du', 'de', 'rr', 'b', 'w'])
        if (t[k]) t[k][3] = remap(t[k][3]);
    }
  return local;
}
const files = buckets.map((systems, i) => {
  const refs = bucketRefs(systems);
  return {
    name: `${String(i).padStart(2, '0')}.json`,
    json:
      JSON.stringify({
        source,
        bucket: i,
        buckets: BUCKETS,
        fields: [...fields, 'planets'],
        planetFields,
        refs,
        count: systems.length,
        systems,
      }) + '\n',
  };
});

if (process.argv.includes('--check')) {
  const stale = files.filter(
    (f) =>
      !existsSync(`${OUT_DIR}/${f.name}`) ||
      !sameIgnoringReadDates(
        readFileSync(`${OUT_DIR}/${f.name}`, 'utf8'),
        f.json
      )
  );
  const extra = existsSync(OUT_DIR)
    ? readdirSync(OUT_DIR).filter((n) => !files.some((f) => f.name === n))
    : [];
  const same = stale.length === 0 && extra.length === 0;
  console.log(
    same
      ? 'à jour'
      : `DÉRIVE : relancer pnpm exoplanets:systems (${[...stale.map((f) => f.name), ...extra].join(', ')})`
  );
  process.exit(same ? 0 : 1);
}
mkdirSync(OUT_DIR, { recursive: true });
let total = 0;
for (const f of files) {
  writeFileSync(`${OUT_DIR}/${f.name}`, f.json);
  total += f.json.length;
}
console.log(
  `${hosts.size} systèmes, ${body.length} planètes, ${BUCKETS} paquets, ${total} o (relevé du ${retrieved})`
);
