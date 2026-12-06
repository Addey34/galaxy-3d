#!/usr/bin/env node
/* global console, fetch, process, URLSearchParams */
/**
 * VALIDATION CROISÉE DES ÉPHÉMÉRIDES DE TRANSIT (GAL-TRANSIT-PHASE-001) : la prédiction d'une publication à l'époque de T0
 * d'une AUTRE publication de la même planète retombe-t-elle dans les incertitudes combinées ?
 *
 *   node scripts/validate-transit-ephemerides.mjs            # lit .cache/transit-validation/ps.csv (le télécharge sinon)
 *   node scripts/validate-transit-ephemerides.mjs --write    # écrit src/config/transitValidation.json (le résumé livré)
 *   node scripts/validate-transit-ephemerides.mjs --refresh  # relit la table `ps` de l'archive
 *
 * SOURCE : table `ps` (« Planetary Systems », une ligne par publication) du NASA Exoplanet Archive, service TAP, lignes
 * qui portent T0, période et leurs deux incertitudes. Le fichier brut (~30 000 lignes, ~7 Mo) reste dans `.cache/`, jamais
 * dans le dépôt ; seul le résumé est livré.
 *
 * HYPOTHÈSES (écrites dans le résumé) : (1) `ps` ne donne pas le référentiel de T0 : tous sont supposés BJD_TDB, ce qui est
 * FAUX pour une part des lignes (la composite en compte 2 733 « BJD » sans échelle, 1 436 « JD ») et élargit les queues ;
 * (2) une incertitude asymétrique est ramenée à la plus grande ; (3) paires de publications DIFFÉRENTES de la même
 * planète, 5 à 20 000 périodes d'écart, 2 à 6 publications par planète ; (4) l'incertitude de la mesure cible s'ajoute en
 * quadrature (somme linéaire pour la borne). Les formules sont celles de `core/transitEphemeris` (un test les confronte).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const TAP = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';
const CACHE_DIR = '.cache/transit-validation';
const CACHE = `${CACHE_DIR}/ps.csv`;
const QUERY =
  'select pl_name,default_flag,pl_refname,pl_orbper,pl_orbpererr1,pl_orbpererr2,pl_tranmid,pl_tranmiderr1,pl_tranmiderr2 ' +
  'from ps where pl_tranmid is not null and pl_orbper is not null and pl_orbpererr1 is not null and pl_tranmiderr1 is not null';
export const MIN_CYCLES = 5;
export const MAX_CYCLES = 20_000;

/** Le résidu de la prédiction de A au T0 de B : écart en jours, incertitudes combinées (indépendant, borne). */
export function predictionResidual(a, b) {
  const n = Math.round((b.t - a.t) / a.p);
  const predicted = a.t + n * a.p;
  const residual = b.t - predicted;
  const sigmaIndependent = Math.hypot(a.te, Math.abs(n) * a.pe, b.te);
  const sigmaBound = a.te + Math.abs(n) * a.pe + b.te;
  return { n, residual, sigmaIndependent, sigmaBound };
}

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

export function analyse(csvText) {
  const rows = parseCsv(csvText).slice(1);
  const byPlanet = new Map();
  for (const r of rows) {
    const label = /href=[^>]*>([^<]*)</.exec(r[2])?.[1]?.trim() ?? r[2];
    const p = Number(r[3]);
    const pe = Math.max(Math.abs(Number(r[4])), Math.abs(Number(r[5]) || 0));
    const t = Number(r[6]);
    const te = Math.max(Math.abs(Number(r[7])), Math.abs(Number(r[8]) || 0));
    if (!(p > 0) || !(t > 2e6) || !(pe > 0) || !(te > 0)) continue;
    if (!byPlanet.has(r[0])) byPlanet.set(r[0], new Map());
    byPlanet.get(r[0]).set(label, { p, pe, t, te });
  }
  const zi = [];
  const zb = [];
  for (const sets of byPlanet.values()) {
    const list = [...sets.entries()];
    if (list.length < 2 || list.length > 6) continue;
    for (const [la, a] of list)
      for (const [lb, b] of list) {
        if (la === lb) continue;
        const r = predictionResidual(a, b);
        if (Math.abs(r.n) < MIN_CYCLES || Math.abs(r.n) > MAX_CYCLES) continue;
        zi.push(Math.abs(r.residual) / r.sigmaIndependent);
        zb.push(Math.abs(r.residual) / r.sigmaBound);
      }
  }
  const within = (z, k) =>
    Math.round((z.filter((v) => v <= k).length / z.length) * 1000) / 10;
  return {
    pairs: zi.length,
    planets: byPlanet.size,
    independent: {
      within1: within(zi, 1),
      within2: within(zi, 2),
      within3: within(zi, 3),
    },
    bound: {
      within1: within(zb, 1),
      within2: within(zb, 2),
      within3: within(zb, 3),
    },
  };
}

if (
  process.argv[1] &&
  process.argv[1].endsWith('validate-transit-ephemerides.mjs')
) {
  if (!existsSync(CACHE) || process.argv.includes('--refresh')) {
    const res = await fetch(
      `${TAP}?${new URLSearchParams({ query: QUERY, format: 'csv' })}`
    );
    if (!res.ok) throw new Error(`NASA Exoplanet Archive: HTTP ${res.status}`);
    const text = await res.text();
    if (!text.startsWith('pl_name,'))
      throw new Error('réponse qui n’est pas du CSV attendu');
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(CACHE, text);
    writeFileSync(
      `${CACHE_DIR}/retrieved.txt`,
      new Date().toISOString().slice(0, 10)
    );
  }
  const stats = analyse(readFileSync(CACHE, 'utf8'));
  const retrieved = existsSync(`${CACHE_DIR}/retrieved.txt`)
    ? readFileSync(`${CACHE_DIR}/retrieved.txt`, 'utf8').trim()
    : '2026-12-06';
  const summary = {
    source: 'NASA Exoplanet Archive, table ps (TAP)',
    retrieved,
    query: QUERY,
    ...stats,
    beyond3Sigma: {
      independentPercent:
        Math.round((100 - stats.independent.within3) * 10) / 10,
      boundPercent: Math.round((100 - stats.bound.within3) * 10) / 10,
    },
    assumptions: [
      'ps does not give the time reference of T0: all assumed BJD_TDB (false for part of the rows, widens the tails)',
      'asymmetric uncertainties reduced to the larger one',
      `pairs of different publications of one planet, ${MIN_CYCLES} to ${MAX_CYCLES} periods apart, 2 to 6 publications per planet`,
      'the target measurement uncertainty is added in quadrature (linearly for the bound)',
    ],
  };
  console.log(JSON.stringify(summary, null, 2));
  if (process.argv.includes('--write'))
    writeFileSync(
      'src/config/transitValidation.json',
      JSON.stringify(summary, null, 2) + '\n'
    );
}
