import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  boot,
  HERE,
  prepareSurfacePage,
  TILE_JPEG,
  zoomIn,
  zoomInSettling,
} from './surfaceTiles';
import { chooseEarthBase, flatHeightTile } from './surfaceImageryEarthSupport';

/**
 * L'IMAGERIE DE SURFACE DE LA TERRE (lots 48 et 50), FONDS STATIQUES ET RELIEF : Blue Marble,
 * relief ombré et lumières nocturnes de GIBS, relief ETOPO. Sentinel-2 est dans
 * `surfaceImageryEarthSentinel.spec.ts`, l'image du jour de VIIRS dans
 * `surfaceImageryEarthViirs.spec.ts`. Séparée de `surfaceImagery.spec.ts` le 2026-10-15 ; mêmes
 * règles (tuiles SERVIES par le test, un démarrage par scénario).
 */

test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

/**
 * LA TERRE, DEPUIS NASA GIBS (lot 48). Ce qui DIFFÈRE de Trek, et que ce scénario tient :
 *
 *   - une grille qui ne double qu'à partir du niveau 3 (`2x1, 3x2, 5x3` puis `10x5…`, tuiles de
 *     512 px, capabilities lues le 2026-10-12) : aucune tuile n'est demandée sous ce niveau, où
 *     la grille déborde du globe et poserait l'image au mauvais endroit ;
 *   - un gabarit sans jeton `{Style}` et en `.jpeg` ;
 *   - une mosaïque d'UN mois (« Blue Marble (August 2004) », métadonnées de la couche), que le
 *     bandeau date.
 */
test('paints the Earth from NASA GIBS, never below its reference level', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const seen: string[] = [];
  await page.route(
    '**gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_NextGeneration/**',
    (route) => {
      seen.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        headers: { 'access-control-allow-origin': '*' },
        body: TILE_JPEG,
      });
    }
  );

  const viirsSeen: string[] = [];
  await page.route(
    (url) =>
      url.hostname === 'gibs.earthdata.nasa.gov' &&
      /VIIRS_(SNPP|NOAA21|NOAA20)_CorrectedReflectance/.test(url.pathname),
    (route) => {
      viirsSeen.push(route.request().url());
      return route.abort();
    }
  );

  await boot(page, '?debug-surface&mode=explo&body=earth');
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  // Le fond d'arrivée est Sentinel-2 depuis le 2026-10-23 : ce scénario tient la Blue Marble.
  await chooseEarthBase(page, 'mosaic');
  // De loin, le fond d'arrivée montre l'image du jour (`core/farBase.ts`) : la garde porte sur
  // ce qui est demandé APRÈS le choix de la Blue Marble.
  viirsSeen.length = 0;
  await zoomIn(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible({ timeout: 30_000 });
  expect(seen.length, 'aucune tuile demandée en approche').toBeGreaterThan(0);

  for (const url of seen) {
    const match =
      /\/BlueMarble_NextGeneration\/default\/500m\/(\d+)\/(\d+)\/(\d+)\.jpeg$/.exec(
        url
      );
    expect(match, url).not.toBeNull();
    const [level, row, column] = match!.slice(1).map(Number) as [
      number,
      number,
      number,
    ];
    expect(level, url).toBeGreaterThanOrEqual(3);
    // La matrice du niveau, telle que les capabilities la publient : 10 × 5 au niveau 3.
    const scale = 2 ** (level - 3);
    expect(row, url).toBeLessThan(5 * scale);
    expect(column, url).toBeLessThan(10 * scale);
  }

  await expect(badge.locator('.si-credit')).toContainText('NASA GIBS');
  await expect(badge).toContainText('2004');
  // La couche DATÉE est éteinte par défaut : ni ses jours publiés ni ses tuiles ne sont demandés.
  expect(viirsSeen, 'la couche du jour, éteinte, a été demandée').toEqual([]);
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * LE RELIEF DE LA TERRE, SERVI PAR LE SERVICE DE DONNÉES (lot 48). ETOPO 2022 cuit sur la grille de
 * l'imagerie GIBS pèse 562 Mo : ses tuiles vivent sur `galaxy-data.adrianguichard.dev`, pas sur
 * Firebase, et son manifeste sur le site. Ce scénario tient les trois choses qu'aucune capture ne
 * montre : l'ORIGINE demandée, le répertoire HACHÉ du manifeste, et la GRILLE (10 × 5 au niveau 3,
 * jamais en dessous) ; sur la grille de Trek, le même indice tomberait ailleurs sur le globe.
 *
 * Les tuiles sont servies par le test, d'altitude nulle et d'en-tête exact (le décodeur refuse une
 * tuile dont l'en-tête ne nomme pas l'indice demandé) : ce qui est mesuré est la DEMANDE.
 */
test('raises the Earth from ETOPO relief, asked of the data service on the GIBS grid', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const manifest = JSON.parse(
    readFileSync(
      resolve(HERE, '../public/assets/height-tiles/earth/manifest.json'),
      'utf-8'
    )
  ) as { directory: string; tileOrigin: string };
  await page.route(
    '**gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_NextGeneration/**',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        headers: { 'access-control-allow-origin': '*' },
        body: TILE_JPEG,
      })
  );
  const asked: string[] = [];
  await page.route('**galaxy-data.adrianguichard.dev/**/*.hgt', (route) => {
    const url = route.request().url();
    asked.push(url);
    const match = /\/(\d+)\/(\d+)\/(\d+)\.hgt$/.exec(url);
    if (!match) return route.abort();
    const [level, row, column] = match.slice(1).map(Number) as [
      number,
      number,
      number,
    ];
    return route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      headers: { 'access-control-allow-origin': '*' },
      body: flatHeightTile(level, row, column),
    });
  });

  await boot(page, '?debug-surface&mode=explo&body=earth');
  await expect(page.locator('#surface-probe')).toContainText('earth', {
    timeout: 30_000,
  });
  // Le fond d'arrivée est Sentinel-2 depuis le 2026-10-23 : ce scénario tient la Blue Marble.
  await chooseEarthBase(page, 'mosaic');
  await zoomInSettling(page);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 30_000,
  });
  await expect(badge.locator('.si-relief')).toContainText('ETOPO 2022');
  await expect(badge.locator('.si-credit')).toContainText('NOAA');

  expect(asked.length, 'aucune tuile de relief demandée').toBeGreaterThan(0);
  for (const url of asked) {
    expect(
      url.startsWith(`${manifest.tileOrigin}/${manifest.directory}/`),
      url
    ).toBe(true);
    const [level, row, column] = /\/(\d+)\/(\d+)\/(\d+)\.hgt$/
      .exec(url)!
      .slice(1)
      .map(Number) as [number, number, number];
    expect(level, url).toBeGreaterThanOrEqual(3);
    const scale = 2 ** (level - 3);
    expect(row, url).toBeLessThan(5 * scale);
    expect(column, url).toBeLessThan(10 * scale);
  }
  expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
});

/**
 * LES FONDS DE RECHANGE DE LA TERRE (lot 48) : relief ombré avec bathymétrie, et lumières
 * nocturnes (Black Marble 2016). Chacun est une mosaïque statique de GIBS, sur la grille de Blue
 * Marble ; le scénario tient qu'un choix fait demander SA couche, et rien de la couche du jour.
 */
test.describe('the Earth’s alternate grounds', () => {
  for (const [choice, layer, extension] of [
    [
      'shaded-relief',
      'BlueMarble_ShadedRelief_Bathymetry/default/500m',
      'jpeg',
    ],
    ['night-lights', 'VIIRS_Black_Marble/default/2016-01-01/500m', 'png'],
  ] as const) {
    test(`paints ${choice} once chosen`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      const asked: string[] = [];
      const viirs: string[] = [];
      await page.route('**gibs.earthdata.nasa.gov/wmts/**', (route) => {
        const url = route.request().url();
        if (/VIIRS_(SNPP|NOAA21|NOAA20)_Corrected/.test(url)) viirs.push(url);
        if (url.includes(`/${layer}/`)) asked.push(url);
        return route.fulfill({
          status: 200,
          contentType: 'image/jpeg',
          headers: { 'access-control-allow-origin': '*' },
          body: TILE_JPEG,
        });
      });
      await boot(page, '?debug-surface&mode=explo&body=earth');
      await expect(page.locator('#surface-probe')).toContainText('earth', {
        timeout: 30_000,
      });
      await chooseEarthBase(page, choice);
      // De loin, le fond d'arrivée montre l'image du jour (`core/farBase.ts`) : ce qui a été
      // demandé AVANT le choix ne compte pas, la garde porte sur ce qui suit.
      viirs.length = 0;
      await zoomIn(page);
      await expect(page.locator('#surface-imagery')).toBeVisible({
        timeout: 30_000,
      });
      await expect
        .poll(() => asked.length, { timeout: 30_000 })
        .toBeGreaterThan(0);
      for (const url of asked)
        expect(url, url).toMatch(
          new RegExp('/' + String.raw`\d+/\d+/\d+\.` + extension + '$')
        );
      expect(viirs, 'la couche du jour, non choisie, a été demandée').toEqual(
        []
      );
      expect(errors, `Erreurs page : ${errors.join(' | ')}`).toEqual([]);
    });
  }
});
