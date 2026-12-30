import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * LE SOL, LES MERS ET LES AURORES À LA DATE DE LA SCÈNE (lot 7, 2026-12-30).
 *
 * Dans un vrai navigateur : chaque couche demande la bonne image au bon jour, dit sa source et sa date, et la
 * banquise repeinte est bien une texture construite à partir des couleurs de la NASA. L'aurore n'existe que pour
 * le présent : à une autre date elle ne demande rien et se dit indisponible.
 */
test.use({ viewport: { width: 800, height: 450 } });

async function open(page: Page, query: string): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
  await page.goto(`/${query}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
}

/** Coche une couche par sa case, comme un clic, sans attendre que la scène lourde se calme. */
async function check(page: Page, id: string): Promise<void> {
  await page
    .locator(`#weather-layers input[data-layer="${id}"]`)
    .evaluate((input: HTMLInputElement) => input.click());
}

const item = (page: Page, id: string) =>
  page.locator('#weather-layers .wl-item').filter({
    has: page.locator(`input[data-layer="${id}"]`),
  });

test('végétation, neige, banquise et feux : la bonne image, sa source et sa date', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  const asked: string[] = [];
  await page.route('**gibs.earthdata.nasa.gov/wms/**', (route) => {
    asked.push(decodeURIComponent(route.request().url()));
    return route.fulfill({
      path: 'public/assets/textures/earth/earth_clouds_1k.jpg',
    });
  });
  await open(page, '?date=2026-03-05T15%3A00%3A00Z');

  for (const [id, source, layer, day] of [
    ['vegetation', 'MODIS Terra', 'MODIS_Terra_L3_NDVI_Monthly', '2026-03-01'],
    [
      'snow',
      'MODIS Terra',
      'MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct',
      '2026-03-01',
    ],
    [
      'sea-ice',
      'GHRSST MUR',
      'GHRSST_L4_MUR_Sea_Ice_Concentration',
      '2026-03-05',
    ],
    [
      'fires',
      'VIIRS NOAA-20',
      'VIIRS_NOAA20_Thermal_Anomalies_375m_All',
      '2026-03-05',
    ],
  ] as const) {
    await check(page, id);
    const badge = item(page, id).locator('.wl-source');
    await expect(badge).toContainText(source, { timeout: 30_000 });
    await expect(badge).toContainText(day);
    await expect(badge).toContainText(
      id === 'sea-ice' ? 'analysed' : 'observed'
    );
    expect(
      asked.some(
        (url) => url.includes(`LAYERS=${layer}`) && url.includes(`TIME=${day}`)
      ),
      id
    ).toBe(true);
  }

  // Les quatre se lisent ensemble ; une carte de température, elle, les remplace, sauf les feux.
  for (const id of ['vegetation', 'snow', 'sea-ice', 'fires'])
    await expect(item(page, id).locator('input')).toBeChecked();
  await check(page, 'thermal');
  for (const id of ['vegetation', 'snow', 'sea-ice'])
    await expect(item(page, id).locator('input')).not.toBeChecked();
  await expect(item(page, 'fires').locator('input')).toBeChecked();
});

/** Une prévision de la NOAA pour maintenant : une bande d'aurore autour de 67 degrés nord. */
function forecastNow(): string {
  const coordinates: number[][] = [];
  for (let lon = 0; lon < 360; lon++)
    for (let lat = -90; lat <= 90; lat++)
      coordinates.push([lon, lat, Math.abs(lat - 67) < 6 ? 40 : 0]);
  const at = Date.now();
  return JSON.stringify({
    'Observation Time': new Date(at - 10 * 60_000).toISOString(),
    'Forecast Time': new Date(at + 35 * 60_000).toISOString(),
    coordinates,
  });
}

test('les aurores du moment : montrées au présent, indisponibles à une autre date', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  let reads = 0;
  await page.route('**services.swpc.noaa.gov/**', (route) => {
    reads += 1;
    return route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: forecastNow(),
    });
  });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /shader|WebGL/i.test(message.text()))
      errors.push(message.text());
  });

  await open(page, '?date=2010-03-05T15%3A00%3A00Z');
  await check(page, 'aurora');
  const badge = item(page, 'aurora').locator('.wl-source');
  await expect(badge).toContainText('NOAA OVATION', { timeout: 30_000 });
  await expect(badge).toContainText('unavailable');
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-aurora',
    'unavailable'
  );
  expect(reads).toBe(0);

  await open(page, '');
  await check(page, 'aurora');
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-aurora',
    'shown',
    { timeout: 30_000 }
  );
  await expect(badge).toContainText('predicted');
  expect(reads).toBe(1);
  expect(errors).toEqual([]);
});

test('les marées : calculées pour la date de la scène, indisponibles hors de leur période', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  const files: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/assets/tides/')) files.push(request.url());
  });
  await open(page, '?date=2035-03-01T06%3A00%3A00Z');
  expect(files).toEqual([]);
  await check(page, 'tides');
  const badge = item(page, 'tides').locator('.wl-source');
  await expect(badge).toContainText('EOT20', { timeout: 30_000 });
  await expect(badge).toContainText('2035-03-01');
  await expect(badge).toContainText('predicted');
  await expect(item(page, 'tides').locator('.wl-detail')).toContainText(
    '1.5 m'
  );
  expect(files).toHaveLength(1);

  // Une carte de température prend la même sphère : elle éteint la marée.
  await check(page, 'thermal');
  await expect(item(page, 'tides').locator('input')).not.toBeChecked();

  await open(page, '?date=1850-03-01T06%3A00%3A00Z');
  await check(page, 'tides');
  await expect(badge).toContainText('unavailable', { timeout: 30_000 });
});
