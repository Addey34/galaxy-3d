import { expect, test, type Page } from '@playwright/test';
import { boot, prepareSurfacePage, TILE_JPEG, zoomIn } from './surfaceTiles';
import { chooseEarthBase } from './surfaceImageryEarthSupport';

/**
 * L'IMAGERIE DE SURFACE DE LA TERRE, L'IMAGE DU JOUR (VIIRS) : le fond de loin, le réglage « Terre
 * du jour », la chaîne des satellites et le trou de la dimension (le reste est dans
 * `surfaceImageryEarth.spec.ts` et `surfaceImageryEarthSentinel.spec.ts`).
 */

test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

/**
 * LA TERRE DU JOUR DE LA SCÈNE (lot 48) : VIIRS SNPP, un jour par image, sur réglage.
 *
 * Deux affirmations, l'une par scénario, parce qu'aucune ne se voit sur une capture :
 *  1. un jour PUBLIÉ est demandé tel quel, et le bandeau nomme ce jour ;
 *  2. un jour tombé dans un TROU de la dimension n'est JAMAIS demandé : GIBS y rend 404 sans
 *     en-tête CORS (mesuré le 2026-10-12 sur 2022-08-01), et la surface retombe sur la mosaïque.
 *
 * Les jours publiés sont SERVIS PAR LE TEST, dans la forme exacte de la réponse réelle
 * (`src/core/timeDomain.test.ts` en garde une copie), avec un trou délibéré autour du
 * 2022-08-01 comme dans la vraie dimension.
 */
const VIIRS_DOMAINS =
  "<Domains xmlns:ows='http://www.opengis.net/ows/1.1'><DimensionDomain>" +
  '<ows:Identifier>time</ows:Identifier><Domain>2015-11-24/2022-07-27/P1D,' +
  '2022-08-10/2026-10-12/P1D</Domain><Size>2</Size></DimensionDomain></Domains>';

/** NOAA-21 et NOAA-20 (GAL-EARTH-DETAIL-001) : Suomi NPP a cessé le 2026-11-02, ces deux couches publient encore. */
const NOAA21_DOMAINS =
  "<Domains xmlns:ows='http://www.opengis.net/ows/1.1'><DimensionDomain>" +
  '<ows:Identifier>time</ows:Identifier><Domain>2023-02-10/2026-11-24/P1D' +
  '</Domain><Size>1</Size></DimensionDomain></Domains>';
/** Le même trou que Suomi NPP autour du 2022-08-01 : ce monde simulé n'a PAS ce jour-là, dans aucune couche. */
const NOAA20_DOMAINS =
  "<Domains xmlns:ows='http://www.opengis.net/ows/1.1'><DimensionDomain>" +
  '<ows:Identifier>time</ows:Identifier><Domain>2018-01-05/2022-07-27/P1D,' +
  '2022-08-10/2026-11-24/P1D</Domain><Size>2</Size></DimensionDomain></Domains>';
const VIIRS_LAYER = /VIIRS_(SNPP|NOAA21|NOAA20)_CorrectedReflectance_TrueColor/;

async function serveViirs(page: Page): Promise<{
  domains: string[];
  viirs: string[];
  blueMarble: string[];
}> {
  const seen = {
    domains: [] as string[],
    viirs: [] as string[],
    blueMarble: [] as string[],
  };
  const tile =
    (list: string[]) => (route: import('@playwright/test').Route) => {
      list.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        headers: { 'access-control-allow-origin': '*' },
        body: TILE_JPEG,
      });
    };
  const domainsByLayer: Record<string, string> = {
    SNPP: VIIRS_DOMAINS,
    NOAA21: NOAA21_DOMAINS,
    NOAA20: NOAA20_DOMAINS,
  };
  await page.route(
    (url) =>
      url.hostname === 'gibs.earthdata.nasa.gov' &&
      url.pathname.includes('/1.0.0/') &&
      VIIRS_LAYER.test(url.pathname),
    (route) => {
      seen.domains.push(route.request().url());
      const layer = VIIRS_LAYER.exec(route.request().url())![1]!;
      return route.fulfill({
        status: 200,
        contentType: 'text/xml',
        headers: { 'access-control-allow-origin': '*' },
        body: domainsByLayer[layer]!,
      });
    }
  );
  await page.route(
    (url) =>
      url.hostname === 'gibs.earthdata.nasa.gov' &&
      !url.pathname.includes('/1.0.0/') &&
      VIIRS_LAYER.test(url.pathname),
    tile(seen.viirs)
  );
  await page.route(
    '**gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_NextGeneration/**',
    tile(seen.blueMarble)
  );
  return seen;
}

const enableDailyEarth = (page: Page) => chooseEarthBase(page, 'daily');

/**
 * LE FOND DE LOIN (2026-10-23) : sans rien toucher au réglage, la Terre vue de loin se peint dans
 * la dernière journée FINIE de VIIRS, et le réglage continue d'afficher Sentinel-2. Le scénario compte
 * aussi qu'aucune tuile Sentinel-2 ne parte de si loin.
 *
 * L'horloge du visiteur est au jour de la scène : la couche publie déjà ce jour-là, qui se remplit encore,
 * noir partout où le satellite n'est pas encore passé (mesuré le 2026-12-23). Le fond de loin prend la journée
 * des nuages (`core/timeDomain::lastCompleteDay`), et ne demande jamais celle en cours.
 */
test('shows the last finished day of VIIRS from afar while the setting still says Sentinel-2', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveViirs(page);
  const eox: string[] = [];
  await page.route('**tiles.maps.eox.at/**', (route) => {
    eox.push(route.request().url());
    return route.abort();
  });
  // PALIER `medium` (textures 2k au plus). Ce scénario vérifie le CÂBLAGE du fond de loin (VIIRS
  // du jour demandé et peint, aucune tuile Sentinel-2, réglage inchangé), pas le rendu 8k : rien
  // de cela ne dépend de la résolution des textures générales. Au palier par défaut du bureau,
  // les cinq couches 8k de la Terre (surface, relief, nuages, reflets, lumières) se posent l'une
  // après l'autre à l'approche (seuil 2,5 rayons) ; chacune bloque le fil principal 1,2 à 2,9 s
  // en rendu logiciel (`initTexture`, décodage et envoi synchrones, mesuré CPU x6 : 9,7 à
  // 10,4 s cumulées), et les carreaux VIIRS, qui attendent ce fil, n'aboutissent qu'après. Le
  // palier par défaut reste celui des autres scénarios de ce fichier et de `surfaceApproach` ;
  // le choix de la résolution selon la distance est tenu par les tests de `core/textureLod`.
  // La clé est celle de `e2e/modelLod.spec.ts`.
  await page.addInitScript(() => {
    localStorage.setItem('ssv-quality', 'medium');
  });
  // Le palier est APPLIQUÉ, pas seulement enregistré : aucune texture 4k ou 8k de la Terre n'est
  // demandée (le palier par défaut en demande dix, 4k puis 8k).
  const heavyTextures: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/\/earth\/earth_[a-z_]+_(4k|8k)\.jpg/.test(url))
      heavyTextures.push(url.split('/').pop()!);
  });

  await page.clock.setFixedTime(new Date('2026-09-20T10:00:00Z'));
  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2026-09-20T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  // Un cran modéré, mesuré : -4000 amène la caméra à 1,66 rayon, où l'imagerie est demandée et
  // où le fond de loin règne encore (`core/farBase.ts`). -3600 s'arrête à 1,92 rayon sans rien
  // demander, -4400 à 1,44, -5200 au plancher de la texture livrée (mesures depuis l'arrivée à 7
  // rayons). Depuis le 2026-10-31 l'arrivée est à 9 rayons : -4700 donnent 1,66. En deux temps
  // depuis le 2026-10-25 : -3900 (le 8k se pose dans le calme, 2,21 rayons), puis -800.
  // Zoom par ALTITUDE (2026-11-08) : un cran multiplie l'altitude (0,95^(1,5 × |delta| / 100)), pas
  // la distance. Mesuré depuis l'arrivée à 9 rayons : -3300 d'un coup donne 1,63 rayon, puis -800
  // 1,34. Ici -3000 (1,79 rayon, dans le calme) puis -250 retrouvent les 1,66 rayon d'avant.
  const badge = page.locator('#surface-imagery');
  // Premier arrêt, puis l'attente de CE QUE LE SCÉNARIO VÉRIFIE, pas du calme de la scène : la
  // caméra est entrée dans la zone du fond de loin, une tuile du jour est demandée ET peinte
  // (`data-painted`, le bandeau ne compte que le peint), et les textures générales sont posées.
  // L'attente générale du calme exigeait les 22 carreaux, six téléchargements à la fois, donc
  // plus de la moitié des 120 s sur un EPYC 7763.
  await zoomIn(page, -3000);
  await expect
    .poll(
      async () => {
        const text = (await page.locator('#surface-probe').textContent()) ?? '';
        const match = /\(([\d.]+) R\)/.exec(text);
        const radii = match ? Number(match[1]) : null;
        return radii !== null && radii > 1.5 && radii < 1.8;
      },
      {
        timeout: 60_000,
        message: 'la caméra n’est pas dans la zone du fond de loin',
      }
    )
    .toBe(true);
  await expect
    .poll(() => seen.viirs.length, { timeout: 60_000 })
    .toBeGreaterThan(0);
  await expect(badge).toHaveAttribute('data-day', '2026-09-18', {
    timeout: 60_000,
  });
  await expect
    .poll(async () => Number((await badge.getAttribute('data-painted')) ?? 0), {
      timeout: 60_000,
      message: 'aucune tuile du jour peinte',
    })
    .toBeGreaterThan(0);
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-textures-loading',
    '0',
    { timeout: 60_000 }
  );
  await zoomIn(page, -250);
  await expect(badge).toHaveAttribute('data-day', '2026-09-18', {
    timeout: 60_000,
  });
  // Au rayon final aussi, le fond du jour est PEINT, pas seulement nommé : le bandeau publie le
  // jour dès que son état existe.
  await expect
    .poll(async () => Number((await badge.getAttribute('data-painted')) ?? 0), {
      timeout: 60_000,
      message: 'aucune tuile du jour peinte au rayon final',
    })
    .toBeGreaterThan(0);
  expect(seen.viirs.length, 'aucune tuile VIIRS demandée').toBeGreaterThan(0);
  expect(
    seen.viirs.filter((url) => url.includes('/2026-09-20/')),
    'le jour en cours a été demandé'
  ).toEqual([]);
  expect(eox, 'Sentinel-2 demandé de trop loin').toEqual([]);
  expect(heavyTextures, 'le palier medium n’est pas appliqué').toEqual([]);
  // Le clic final tombait dans le travail de la scène sur un runner lent (Xeon 8370C, run
  // 40729356516 : « waiting for element to be visible, enabled and stable » 3 fois sur 3, 15 s).
  // Ni `click()` (il attend un bouton « stable », donc plusieurs images fluides) ni l'attente du
  // calme (elle mesure des images par `requestAnimationFrame`) ne reviennent sur un runner lent
  // en rendu logiciel : EPYC 7763, runs 40803413715 et 40805652678 (ce dernier sur `d4d2a64f`,
  // antérieur aux calques), puis Xeon 8370C, run 40812587060, 120 s à chaque fois. Ce scénario
  // vérifie la valeur du réglage, pas la géométrie du bouton ni la fluidité : le clic est donc
  // ENVOYÉ à l'élément, sans rien attendre de la scène.
  await page.locator('#settings-trigger').dispatchEvent('click');
  await expect(page.locator('#surface-earth-base')).toHaveValue('sentinel-2', {
    timeout: 60_000,
  });
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

test('paints the Earth of the scene’s day from VIIRS, and names that day', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveViirs(page);

  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2026-09-20T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await enableDailyEarth(page);
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-day', '2026-09-20', {
    timeout: 30_000,
  });
  expect(seen.domains.length, 'jours publiés jamais lus').toBeGreaterThan(0);
  expect(seen.domains[0]).toMatch(/\/default\/250m\/all\/all\.xml$/);
  expect(seen.viirs.length, 'aucune tuile VIIRS demandée').toBeGreaterThan(0);
  for (const url of seen.viirs)
    expect(url).toMatch(
      /\/VIIRS_SNPP_CorrectedReflectance_TrueColor\/default\/2026-09-20\/250m\/\d+\/\d+\/\d+\.jpeg$/
    );
  await expect(badge).toContainText('September 20, 2026');
  // Là où le satellite n'a rien vu, c'est le globe qui paraît : le bandeau ne le fait pas passer pour l'image du jour.
  await expect(badge).toContainText(
    'where the image has no data, the base texture shows'
  );
  await expect(badge.locator('.si-credit')).toContainText('Suomi NPP VIIRS');
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

test('after Suomi NPP stopped, NOAA-21 paints the Earth of the scene’s day and the badge names it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveViirs(page);

  // Le 2026-11-20, Suomi NPP ne publie plus (sa dimension s'arrête au 2026-11-02) : avant GAL-EARTH-DETAIL-001,
  // le réglage « Terre du jour » retombait ici sur Blue Marble sans le dire.
  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2026-11-20T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await enableDailyEarth(page);
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-day', '2026-11-20', {
    timeout: 30_000,
  });
  expect(seen.viirs.length, 'aucune tuile VIIRS demandée').toBeGreaterThan(0);
  for (const url of seen.viirs)
    expect(url).toMatch(
      /\/VIIRS_NOAA21_CorrectedReflectance_TrueColor\/default\/2026-11-20\/250m\/\d+\/\d+\/\d+\.jpeg$/
    );
  await expect(badge).toContainText('November 20, 2026');
  await expect(badge.locator('.si-credit')).toContainText('NOAA-21 VIIRS');
  // Les trois dimensions ont été lues, la plus prioritaire d'abord : la chaîne ne devine pas.
  expect(seen.domains.some((u) => u.includes('VIIRS_SNPP_'))).toBe(true);
  expect(seen.domains.some((u) => u.includes('VIIRS_NOAA21_'))).toBe(true);
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

test('never asks VIIRS for an Earth day in a gap of its dimension, and falls back on Blue Marble', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen = await serveViirs(page);

  await boot(
    page,
    '?debug-surface&mode=explo&body=earth&date=2022-08-01T12:00:00Z'
  );
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  await enableDailyEarth(page);
  await zoomIn(page);

  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  // La dimension a bien été LUE : sans cela, le repli prouverait seulement qu'elle manquait.
  await expect.poll(() => seen.domains.length).toBeGreaterThan(0);
  await expect(badge).toContainText('2004');
  await expect(badge).not.toHaveAttribute('data-day', /.+/);
  expect(seen.blueMarble.length).toBeGreaterThan(0);
  expect(
    seen.viirs,
    'un jour hors dimension a été demandé (404 sans CORS chez GIBS)'
  ).toEqual([]);
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});
