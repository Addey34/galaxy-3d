/* global console, process, document, window, URL, fetch */
/**
 * LE GUETTEUR DE LA PRODUCTION (lot 56) : ce que sert `galaxy.adrianguichard.dev`, lu et non
 * supposé. Il complète le guetteur des SOURCES (`check-source-health.mjs`), qui regarde ce dont le
 * dépôt dépend, et celui de la CI (`check-ci-health.mjs`), qui regarde ce que le dépôt construit :
 * personne ne regardait ce que les visiteurs RECOIVENT.
 *
 * CINQ familles de contrôles, chacune jugée sur ce qui la distingue d'une panne et jamais sur un
 * code HTTP, puisque Firebase réécrit tout chemin inconnu vers la coquille en HTTP 200 :
 *
 *   1. LE TÉMOIN : un chemin qui n'a jamais existé doit rendre la coquille (`canonical` vers la
 *      racine). C'est elle que toute page générée doit NE PAS être.
 *   2. LES PAGES : la première et la dernière adresse de chaque famille du `sitemap.xml` SERVI
 *      (langue + premier segment) doivent rendre du HTML qui n'est pas la coquille, et dont le
 *      `canonical` nomme leur propre chemin. La liste se DÉRIVE du sitemap : une famille nouvelle
 *      est couverte sans que personne y pense, et un déploiement partiel se voit à la dernière.
 *   3. LES EN-TÊTES : ceux que `firebase.json` déclare pour `**`, et la règle de cache d'un actif
 *      au nom stable, comparés VALEUR pour valeur à ce que le service rend.
 *   4. LE DÉMARRAGE, dans un vrai navigateur : une adresse localisée de grand lieu
 *      (`/fr/moon/?place=Mare%20Imbrium`) s'ouvre sur son corps, tournée vers la formation, garde
 *      sa langue et perd `place` ; et aucune erreur de console ni d'exécution au démarrage.
 *   5. LES TUILES CUITES (lot 68) : pour chaque jeu de `public/assets/imagery/`, la première et la
 *      dernière tuile de la pyramide (d'un jeu RÉGIONAL : la tuile du centre de sa région, au plus
 *      petit et au plus grand niveau publiés, car le niveau 0 et le coin de la grille n'existent pas,
 *      cf. `bakedTileProbes`), lues à l'ADRESSE de la fiche (donc au service de données, pas
 *      à Firebase), avec l'`Origin` de la page : 200, `image/jpeg`, CORS vers cette origine, cache
 *      immuable. Un TÉMOIN : la même tuile sous un hachage qui n'a jamais existé doit répondre 404,
 *      sans quoi un 200 ne prouverait rien. Un téléversement oublié ou partiel (404 sans CORS, que le
 *      navigateur lit comme un refus CORS) se voit ici avant un visiteur.
 *
 * Codes de sortie : 0 sain ; 1 un contrôle a échoué ; 2 un contrôle n'a pas pu être MESURÉ
 * (réseau, navigateur), ce qui n'est pas « tout va bien ».
 *
 * Usage :
 *   node scripts/check-production.mjs                 (production)
 *   node scripts/check-production.mjs --origin http://127.0.0.1:4173 --no-browser
 *   node scripts/check-production.mjs --markdown      (corps d'issue)
 *   node scripts/check-production.mjs --place "Mare Inexistentium"   (falsifie le démarrage)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');

/** Le grand lieu que le guetteur ouvre par son adresse localisée (lot 55, `?place=`). */
export const PLACE_NAME = 'Mare Imbrium';
const placeAddress = (name) => `/fr/moon/?place=${encodeURIComponent(name)}`;

/** Le `canonical` d'un document HTML, ou `null`. */
export function canonicalOf(html) {
  const match = /<link\s+rel="canonical"\s+href="([^"]+)"/i.exec(html);
  return match ? match[1] : null;
}

/** Le chemin d'une URL absolue, sans l'hôte. */
function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/**
 * Les familles du sitemap : langue éventuelle + premier segment, une page à un seul segment
 * formant la famille `page`. Rend, par famille, sa première et sa dernière adresse (chemins).
 */
export function sitemapSamples(xml) {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
    pathOf(m[1])
  );
  const families = new Map();
  for (const path of locs) {
    if (path === '/') continue; // la racine EST la coquille
    const parts = path.split('/').filter(Boolean);
    const locale = /^(fr|es|pt-br|pt-BR|en)$/.test(parts[0] ?? '')
      ? parts.shift()
      : '';
    const family = `${locale ? `${locale}/` : ''}${parts.length > 1 ? parts[0] : 'page'}`;
    const list = families.get(family) ?? [];
    list.push(path);
    families.set(family, list);
  }
  const out = [];
  for (const [family, list] of families) {
    out.push({ family, path: list[0] });
    if (list.length > 1) out.push({ family, path: list[list.length - 1] });
  }
  return { count: locs.length, samples: out };
}

/** Juge une page générée contre la coquille du témoin. */
export function judgePage(path, response, shell) {
  const type = response.contentType ?? '';
  if (response.status !== 200)
    return { ok: false, detail: `HTTP ${response.status}` };
  if (!type.includes('text/html'))
    return { ok: false, detail: `content-type ${type}` };
  if (response.body === shell.body)
    return { ok: false, detail: 'rend la coquille (identique au témoin)' };
  const canonical = canonicalOf(response.body);
  // Une page HTML statique sans `canonical` (privacy.html) n'est jugée que sur sa différence
  // avec la coquille ; une page générée doit nommer SON chemin.
  if (canonical !== null && pathOf(canonical) !== path)
    return { ok: false, detail: `canonical ${canonical}` };
  return {
    ok: true,
    detail: canonical
      ? `canonical ${pathOf(canonical)}`
      : 'HTML distinct de la coquille',
  };
}

/** Juge le témoin : la coquille, `canonical` vers la racine. */
export function judgeShell(response) {
  const type = response.contentType ?? '';
  const canonical = canonicalOf(response.body ?? '');
  if (response.status !== 200 || !type.includes('text/html'))
    return { ok: false, detail: `HTTP ${response.status}, ${type}` };
  if (canonical === null || pathOf(canonical) !== '/')
    return { ok: false, detail: `canonical ${canonical}` };
  return { ok: true, detail: `coquille, ${response.body.length} o` };
}

/**
 * Les en-têtes attendus, LUS dans `firebase.json` : ceux de la règle `**` sur toute réponse, et
 * ceux d'une règle de chemin exacte sur ce chemin.
 */
export function expectedHeaders(firebase, path) {
  const hosting = Array.isArray(firebase.hosting)
    ? firebase.hosting[0]
    : firebase.hosting;
  const out = {};
  for (const rule of hosting.headers ?? [])
    if (rule.source === '**' || rule.source === path)
      for (const { key, value } of rule.headers) out[key.toLowerCase()] = value;
  return out;
}

/** Compare des en-têtes servis à ceux attendus, valeur pour valeur. */
export function judgeHeaders(expected, served) {
  const wrong = [];
  for (const [key, value] of Object.entries(expected)) {
    const got = served[key];
    if (got === undefined) wrong.push(`${key} absent`);
    else if (got.trim() !== String(value).trim()) wrong.push(`${key} diffère`);
  }
  return wrong.length === 0
    ? { ok: true, detail: `${Object.keys(expected).length} en-têtes conformes` }
    : { ok: false, detail: wrong.join(', ') };
}

/**
 * Toute erreur de console ou d'exécution compte, sans liste d'exceptions : en production le
 * démarrage n'en émet aucune (mesuré le 2026-10-18). Hors de son origine, la balise Cloudflare
 * échoue en CORS, et c'est ce contrôle qui le dit : il mord.
 */
export function judgeConsole(errors) {
  return errors.length === 0
    ? { ok: true, detail: 'aucune erreur de console ni d’exécution' }
    : { ok: false, detail: errors.slice(0, 5).join(' | ') };
}

/**
 * La tuile qui contient un point, à un niveau : la formule du cuiseur (`bake-imagery-tiles.mjs`,
 * `(90 - latitude) / pas` et `(longitude + 180) / pas`), écrite pour la matrice de la fiche.
 */
function tileAtPoint(level, latitude, longitude, matrix) {
  const rows = matrix.rowsAtLevelZero * 2 ** level;
  const cols = matrix.columnsAtLevelZero * 2 ** level;
  const clamp = (value, count) =>
    Math.min(count - 1, Math.max(0, Math.floor(value)));
  return {
    row: clamp(((90 - latitude) / 180) * rows, rows),
    col: clamp(((longitude + 180) / 360) * cols, cols),
  };
}

/**
 * Les adresses à sonder pour un jeu de tuiles cuit, et la même première tuile sous un hachage qui
 * n'a jamais existé (le témoin). L'adresse se DÉRIVE du gabarit de la fiche : le hachage et l'hôte
 * ne sont écrits nulle part ici.
 *
 * - **Jeu global** (couvre tout le corps) : la première tuile (niveau 0) et la dernière du dernier
 *   niveau, qui existent toutes les deux.
 * - **Jeu régional** (le manifeste porte une `region`, GAL-PRODUCTION-PROBE-001) : le niveau 0 et le
 *   coin de la grille du dernier niveau n'existent PAS, et les sonder déclarait « production non
 *   saine » (issue #554) alors que les tuiles publiées étaient servies. On sonde donc la tuile qui
 *   contient le CENTRE de la région, au plus petit et au plus grand niveau publiés : le centre est
 *   dans l'image source, donc la tuile est écrite. La grille de la boîte englobante, elle, ne l'est
 *   pas (mesuré sur Apollo 11 : 36, 110 et 396 tuiles de grille pour 10, 50 et 274 publiées).
 *   Le témoin reprend alors CETTE tuile réelle sous le hachage fantôme : son 404 prouve que c'est le
 *   hachage qui est refusé, et non une tuile qui n'aurait jamais existé.
 */
export function bakedTileProbes({
  id,
  template,
  style,
  tileMatrixSet,
  matrix,
  maxLevel,
  region,
}) {
  const at = (url, level, row, col) =>
    url
      .replace('{Style}', style)
      .replace('{TileMatrixSet}', tileMatrixSet)
      .replace('{TileMatrix}', String(level))
      .replace('{TileRow}', String(row))
      .replace('{TileCol}', String(col));
  const rows = matrix.rowsAtLevelZero * 2 ** maxLevel;
  const cols = matrix.columnsAtLevelZero * 2 ** maxLevel;
  const hash = /\/([0-9a-f]{12})\/\{Style\}/.exec(template)?.[1];
  if (!hash) throw new Error(`${id} : pas de hachage dans le gabarit`);
  if (region) {
    const { bbox, levels } = region;
    if (
      !Array.isArray(bbox) ||
      bbox.length !== 4 ||
      !bbox.every(Number.isFinite) ||
      !Array.isArray(levels) ||
      levels.length === 0
    )
      throw new Error(`${id} : région illisible dans le manifeste`);
    // Le manifeste désigne ses tuiles-témoins (`region.probes`, choisies parmi les tuiles ÉCRITES) ;
    // sans elles (Apollo 11, cuit avant), la tuile du centre de la région.
    const [west, south, east, north] = bbox;
    const latitude = (south + north) / 2;
    const longitude = (west + east) / 2;
    const designated = Array.isArray(region.probes) ? region.probes : null;
    if (designated && designated.length !== 2)
      throw new Error(`${id} : region.probes doit nommer deux tuiles`);
    const lowest = designated ? designated[0].level : Math.min(...levels);
    const highest = designated ? designated[1].level : Math.max(...levels);
    const first = designated
      ? { row: designated[0].row, col: designated[0].column }
      : tileAtPoint(lowest, latitude, longitude, matrix);
    const last = designated
      ? { row: designated[1].row, col: designated[1].column }
      : tileAtPoint(highest, latitude, longitude, matrix);
    return [
      { id, kind: 'première', url: at(template, lowest, first.row, first.col) },
      { id, kind: 'dernière', url: at(template, highest, last.row, last.col) },
      {
        id,
        kind: 'témoin',
        url: at(
          template.replace(hash, '0'.repeat(12)),
          lowest,
          first.row,
          first.col
        ),
      },
    ];
  }
  return [
    { id, kind: 'première', url: at(template, 0, 0, 0) },
    { id, kind: 'dernière', url: at(template, maxLevel, rows - 1, cols - 1) },
    {
      id,
      kind: 'témoin',
      url: at(template.replace(hash, '0'.repeat(12)), 0, 0, 0),
    },
  ];
}

/** Une tuile cuite servie : 200, JPEG, CORS vers l'origine de la page, cache immuable. */
export function judgeBakedTile(kind, response, origin) {
  if (kind === 'témoin')
    return response.status === 404
      ? { ok: true, detail: 'hachage inconnu : 404, le témoin mord' }
      : {
          ok: false,
          detail: `hachage inconnu servi en HTTP ${response.status} : un 200 ne prouve rien`,
        };
  const wrong = [];
  if (response.status !== 200) wrong.push(`HTTP ${response.status}`);
  if (!/^image\/jpeg/.test(response.contentType ?? ''))
    wrong.push(`type ${response.contentType}`);
  if (response.headers['access-control-allow-origin'] !== origin)
    wrong.push('CORS absent ou autre origine');
  if (!/immutable/.test(response.headers['cache-control'] ?? ''))
    wrong.push('cache non immuable');
  if (response.bytes === 0) wrong.push('corps vide');
  return wrong.length === 0
    ? { ok: true, detail: `${response.bytes} o, JPEG, CORS, immuable` }
    : { ok: false, detail: wrong.join(', ') };
}

/** L'hôte qui sert les éphémérides (`VITE_ASSET_ORIGIN` du build de production) et le manifeste stable. */
const EPHEMERIS_HOST =
  process.env.VITE_ASSET_ORIGIN ?? 'https://galaxy-data.adrianguichard.dev';
const STABLE_MANIFEST = '/assets/ephemerides/startup/manifest.json';

/** Un actif au nom stable : 200, CORS vers l'origine de la page, cache présent et NON immuable. */
export function judgeStableAsset(response, origin) {
  const wrong = [];
  if (response.status !== 200) wrong.push(`HTTP ${response.status}`);
  if (response.headers['access-control-allow-origin'] !== origin)
    wrong.push('CORS absent ou autre origine');
  const cache = response.headers['cache-control'] ?? '';
  if (!cache) wrong.push('cache-control absent');
  if (/immutable/.test(cache)) wrong.push('cache immuable sur un nom stable');
  return wrong.length === 0
    ? { ok: true, detail: `HTTP 200, CORS, ${cache}` }
    : { ok: false, detail: wrong.join(', ') };
}

/** Les jeux cuits du dépôt : les fiches de tuiles qui ont un manifeste dans `public/assets/imagery/`. */
export function bakedTilesets() {
  const imagery = resolve(ROOT, 'public/assets/imagery');
  if (!existsSync(imagery)) return [];
  return readdirSync(imagery)
    .filter((id) => existsSync(resolve(imagery, id, 'manifest.json')))
    .map((id) => {
      const fiche = JSON.parse(
        readFileSync(
          resolve(ROOT, `src/registry/products/tilesets/${id}.json`),
          'utf8'
        )
      );
      const { template, style, tileMatrixSet, matrix, maxLevel } =
        fiche.service;
      // Un jeu RÉGIONAL se reconnaît à la `region` de son manifeste : ses tuiles ne couvrent pas le corps.
      const manifest = JSON.parse(
        readFileSync(resolve(imagery, id, 'manifest.json'), 'utf8')
      );
      const region = manifest.region
        ? {
            bbox: manifest.region.bbox,
            levels: manifest.region.levels,
            // Les tuiles-témoins que le cuiseur désigne (absentes d'Apollo 11, cuite avant).
            probes: manifest.region.probes,
          }
        : undefined;
      return { id, template, style, tileMatrixSet, matrix, maxLevel, region };
    });
}

async function getTile(url, origin) {
  const response = await fetch(url, { headers: { Origin: origin } });
  const headers = {};
  response.headers.forEach((value, key) => (headers[key] = value));
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    headers,
    bytes: (await response.arrayBuffer()).byteLength,
  };
}

async function get(origin, path) {
  const response = await fetch(`${origin}${path}`, { redirect: 'follow' });
  const headers = {};
  response.headers.forEach((value, key) => (headers[key] = value));
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    headers,
    body: await response.text(),
  };
}

async function browserChecks(origin, placeName) {
  const address = placeAddress(placeName);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    await context.addInitScript(() => {
      window.localStorage.setItem('ssv-guided-tour-v1', '1');
      window.localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console : ${m.text()}`);
    });
    page.on('pageerror', (e) => errors.push(`exécution : ${e.message}`));
    await page.goto(`${origin}${address}`, { timeout: 120_000 });
    await page
      .locator('#loader')
      .waitFor({ state: 'hidden', timeout: 180_000 });
    const canvas = page.locator('canvas').first();
    let focus = null;
    try {
      await page.waitForFunction(
        (name) =>
          (
            document.querySelector('canvas')?.dataset.searchFocus ?? ''
          ).startsWith(`${name}|`),
        placeName,
        { timeout: 90_000 }
      );
      focus = await canvas.getAttribute('data-search-focus');
    } catch {
      focus = await canvas.getAttribute('data-search-focus');
    }
    await page.waitForTimeout(5000);
    const url = page.url();
    const lang = await page.evaluate(() => document.documentElement.lang);
    const placeOk =
      (focus ?? '').startsWith(`${placeName}|`) &&
      new URL(url).pathname === '/fr/moon/' &&
      !new URL(url).searchParams.has('place') &&
      lang.startsWith('fr');
    return [
      {
        group: 'démarrage',
        name: address,
        ok: placeOk,
        detail: `visée ${focus ?? 'aucune'}, adresse ${new URL(url).pathname}${new URL(url).search}, langue ${lang}`,
      },
      { group: 'démarrage', name: 'console', ...judgeConsole(errors) },
    ];
  } finally {
    await browser.close();
  }
}

export async function run({ origin, browser = true, placeName = PLACE_NAME }) {
  const results = [];
  const unmeasured = [];
  const firebase = JSON.parse(
    readFileSync(resolve(ROOT, 'firebase.json'), 'utf8')
  );

  let shell;
  try {
    shell = await get(origin, `/__galaxy-never-existed-${Date.now()}/`);
    results.push({
      group: 'témoin',
      name: 'chemin jamais existé',
      ...judgeShell(shell),
    });
  } catch (error) {
    unmeasured.push(`témoin : ${error.message}`);
    return { results, unmeasured };
  }

  try {
    const sitemap = await get(origin, '/sitemap.xml');
    const { count, samples } = sitemapSamples(sitemap.body);
    if (count === 0)
      results.push({
        group: 'pages',
        name: 'sitemap.xml',
        ok: false,
        detail: 'aucune adresse',
      });
    for (const { family, path } of samples) {
      try {
        results.push({
          group: 'pages',
          name: `${family} ${path}`,
          ...judgePage(path, await get(origin, path), shell),
        });
      } catch (error) {
        unmeasured.push(`${path} : ${error.message}`);
      }
    }
  } catch (error) {
    unmeasured.push(`sitemap : ${error.message}`);
  }

  // Les en-têtes de `**` sur la racine.
  try {
    const response = await get(origin, '/');
    results.push({
      group: 'en-têtes',
      name: '/',
      ...judgeHeaders(expectedHeaders(firebase, '/'), response.headers),
    });
  } catch (error) {
    unmeasured.push(`/ : ${error.message}`);
  }

  // Un actif au nom stable n'est plus servi par le site mais par l'hôte des éphémérides : c'est
  // LÀ qu'on le juge, avec l'origine de la page (CORS) et sans `immutable`.
  try {
    results.push({
      group: 'en-têtes',
      name: `${EPHEMERIS_HOST}${STABLE_MANIFEST}`,
      ...judgeStableAsset(
        await getTile(`${EPHEMERIS_HOST}${STABLE_MANIFEST}`, origin),
        origin
      ),
    });
  } catch (error) {
    unmeasured.push(`${STABLE_MANIFEST} : ${error.message}`);
  }

  // Les tuiles cuites, servies par le service de données (hôte lu dans la fiche).
  for (const set of bakedTilesets()) {
    for (const probe of bakedTileProbes(set)) {
      try {
        results.push({
          group: 'tuiles cuites',
          name: `${probe.id} ${probe.kind}`,
          ...judgeBakedTile(
            probe.kind,
            await getTile(probe.url, origin),
            origin
          ),
        });
      } catch (error) {
        unmeasured.push(`${probe.url} : ${error.message}`);
      }
    }
  }

  if (browser)
    try {
      results.push(...(await browserChecks(origin, placeName)));
    } catch (error) {
      unmeasured.push(`navigateur : ${error.message}`);
    }
  return { results, unmeasured };
}

function report({ results, unmeasured }, origin, markdown) {
  const failed = results.filter((r) => !r.ok);
  const lines = [];
  if (markdown) {
    lines.push(
      `## Production ${failed.length || unmeasured.length ? 'NON SAINE' : 'saine'} (${origin})`,
      ''
    );
    lines.push('| | Contrôle | Détail |', '|---|---|---|');
    for (const r of results)
      lines.push(
        `| ${r.ok ? 'ok' : '**ÉCHEC**'} | ${r.group} : \`${r.name}\` | ${r.detail.replaceAll('|', '/')} |`
      );
    for (const u of unmeasured)
      lines.push(`| **non mesuré** | ${u.replaceAll('|', '/')} | |`);
  } else {
    for (const r of results)
      lines.push(
        `${r.ok ? '  ok   ' : 'ÉCHEC  '} ${r.group} : ${r.name} — ${r.detail}`
      );
    for (const u of unmeasured) lines.push(`NON MESURÉ ${u}`);
    lines.push(
      `${results.length - failed.length}/${results.length} contrôles sains, ${unmeasured.length} non mesurés (${origin})`
    );
  }
  console.log(lines.join('\n'));
  return failed.length ? 1 : unmeasured.length ? 2 : 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--origin');
  const origin = (
    at >= 0 ? args[at + 1] : 'https://galaxy.adrianguichard.dev'
  ).replace(/\/$/, '');
  // `--place` sert à FALSIFIER le contrôle du démarrage : une formation que le corps n'a pas.
  const placeAt = args.indexOf('--place');
  const outcome = await run({
    origin,
    browser: !args.includes('--no-browser'),
    placeName: placeAt >= 0 ? args[placeAt + 1] : PLACE_NAME,
  });
  process.exit(report(outcome, origin, args.includes('--markdown')));
}
