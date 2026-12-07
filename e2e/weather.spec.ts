import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/sbdb_query.api*', (route) => route.abort());
  await page.route('**/api.open-meteo.com/**', (route) => route.abort());
  await page.route('**galaxy-data.adrianguichard.dev/**', (route) =>
    route.abort()
  );
  await page.route('**/archive-api.open-meteo.com/**', (route) =>
    route.abort()
  );
  await page.route('**/gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function openWeatherPanel(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 30_000 });
  await page.locator('#weather-trigger').click();
  await expect(page.locator('#weather-layers')).toBeVisible();
}

function weatherRow(page: Page, label: string): Locator {
  return page.locator('#weather-layers .wl-item').filter({ hasText: label });
}

/**
 * Ce que montre la Terre AVANT que personne n'ait rien coché.
 *
 * Une seule couche d'emblée, les nuages : ce sont eux qui font ressembler la Terre à la Terre.
 * La pluie s'y empilait au démarrage et noyait la surface — d'où le signalement « pour moi
 * surcharger » ; elle est à un clic depuis `bd06d0c`. Le vent aussi, mais lui pour une raison
 * de règle et non de goût : c'est une couche d'INSTRUMENT au sens de CONTRIBUTING.md.
 *
 * **Ne pas justifier ces défauts par la règle des couches.** Elle range explicitement les
 * précipitations AVEC les nuages, en apparence physique, et elle décide de la largeur du
 * TERMINATEUR, pas de la visibilité au démarrage. `bd06d0c` l'a citée à tort, et ce commentaire
 * a d'abord repris l'erreur. Le défaut ci-dessous est un choix de sobriété, assumé comme tel et
 * réversible en une ligne (`initial:` dans `src/ui/precipLayer.ts`).
 *
 * Ce test a échoué trois runs de suite en CI avant d'être remis d'accord avec le code, parce que
 * le job e2e ne bloque pas le déploiement. C'est le vrai enseignement : un test rouge est parti
 * en production sans que rien ne s'y oppose.
 */
test('desktop weather defaults are explicit and satellite-first', async ({
  page,
}) => {
  await openWeatherPanel(page);

  // Dix depuis le 2026-10-16 : la température de la mer (lot 53) ; neuf depuis le 2026-10-12.
  await expect(page.locator('#weather-layers .wl-item')).toHaveCount(10);
  await expect(
    weatherRow(page, 'Wind (model)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Clouds (NASA)').locator('input')
  ).toBeChecked();
  await expect(
    weatherRow(page, 'Clouds (model)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Rain (NASA IMERG)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Rain (model)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Air temperature (MERRA-2)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Air temperature (model)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Sea surface temperature (GHRSST)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Sea-level pressure (model)').locator('input')
  ).not.toBeChecked();
  await expect(
    weatherRow(page, 'Relative humidity (model)').locator('input')
  ).not.toBeChecked();
});

test('satellite and model layers are mutually exclusive', async ({ page }) => {
  await openWeatherPanel(page);

  const satellite = weatherRow(page, 'Clouds (NASA)').locator('input');
  const model = weatherRow(page, 'Clouds (model)').locator('input');
  await model.check();
  await expect(model).toBeChecked();
  await expect(satellite).not.toBeChecked();

  await satellite.check();
  await expect(satellite).toBeChecked();
  await expect(model).not.toBeChecked();
});

/**
 * Une couche COUPÉE dont le chargement continue en fond ne verrouille pas sa case.
 *
 * Les nuages satellite préchargent dès le démarrage et suivent la date, couche visible ou non.
 * La case était verrouillée pendant TOUT chargement : après un passage au modèle, le visiteur ne
 * pouvait plus revenir au satellite, et la case annonçait « Loading… » pour une couche éteinte.
 * Le scénario précédent l'a attrapé au réessai en CI (run 37190524753), quand GIBS, refusé,
 * repassait par « loading » entre deux tentatives. Ici GIBS ne répond JAMAIS, pour que la couche
 * reste en chargement d'un bout à l'autre et que le verdict ne dépende d'aucune fenêtre.
 */
test('a layer switched off while it loads can be switched back on', async ({
  page,
}) => {
  await page.route('**/gibs.earthdata.nasa.gov/**', () => {
    // Jamais servie : la couche satellite reste en chargement.
  });
  await openWeatherPanel(page);

  const satellite = weatherRow(page, 'Clouds (NASA)').locator('input');
  const model = weatherRow(page, 'Clouds (model)').locator('input');
  // Témoin : la couche active qui charge est bien verrouillée (le clic unique du mobile).
  await expect(satellite).toBeChecked();
  await expect(satellite).toBeDisabled();

  await model.check();
  await expect(satellite).not.toBeChecked();
  await expect(satellite).toBeEnabled();
  await expect(satellite).toHaveAttribute('aria-busy', 'false');
  await expect(
    weatherRow(page, 'Clouds (NASA)').locator('.wl-loading')
  ).toBeHidden();

  await satellite.check();
  await expect(satellite).toBeChecked();
  await expect(model).not.toBeChecked();
  // Réactivée pendant que son chargement court : elle est de nouveau verrouillée.
  await expect(satellite).toBeDisabled();
});

test('weather debug exposes the render contract', async ({ page }) => {
  await page.goto('/?debug-meteo');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 30_000 });

  const debug = page.locator('#meteo-debug');
  await expect(debug).toBeVisible();
  await expect(debug).toContainText('clouds [realtime]');
  await expect(debug).toContainText('clouds-model [model] idle OFF');
  await expect(debug).toContainText('precip [observed]');
  await expect(debug).toContainText('thermal-model [model]');
  await expect(debug).toContainText('pressure-model [model]');
  await expect(debug).toContainText('humidity-model [model]');
  await expect(debug).toContainText('geometry: SphereGeometry');

  const initialDebugText = await debug.innerText();
  const cloudsStart = initialDebugText.indexOf('clouds [realtime]');
  const cloudsEnd = initialDebugText.indexOf(
    String.fromCharCode(10) + String.fromCharCode(10),
    cloudsStart
  );
  const cloudsSnapshot = initialDebugText.slice(cloudsStart, cloudsEnd);
  expect(cloudsSnapshot).toContain('render: hidden');
  await page.locator('#weather-trigger').click();
  await expect(page.locator('#weather-layers')).toBeVisible();
  await weatherRow(page, 'Relative humidity (model)').locator('input').check();
  await expect
    .poll(() => debug.innerText())
    .toMatch(/humidity-model \[model\] (idle|loading|ready|error) ON/);
  const debugText = await debug.innerText();
  const humidityStart = debugText.indexOf('humidity-model [model]');
  const humidityEnd = debugText.indexOf(
    String.fromCharCode(10) + String.fromCharCode(10),
    humidityStart
  );
  const humiditySnapshot = debugText.slice(humidityStart, humidityEnd);
  expect(humiditySnapshot).toContain('render: hidden');
});
test('pressure and humidity models stay optional and mutually exclusive', async ({
  page,
}) => {
  await openWeatherPanel(page);

  const thermal = weatherRow(page, 'Air temperature (model)').locator('input');
  const pressure = weatherRow(page, 'Sea-level pressure (model)').locator(
    'input'
  );
  const humidity = weatherRow(page, 'Relative humidity (model)').locator(
    'input'
  );

  await expect(thermal).not.toBeChecked();
  await expect(pressure).not.toBeChecked();
  await expect(humidity).not.toBeChecked();

  await pressure.check();
  await expect(pressure).toBeChecked();
  await expect(thermal).not.toBeChecked();
  await expect(humidity).not.toBeChecked();

  await humidity.check();
  await expect(humidity).toBeChecked();
  await expect(pressure).not.toBeChecked();

  await thermal.check();
  await expect(thermal).toBeChecked();
  await expect(humidity).not.toBeChecked();
});
test.describe('mobile weather defaults', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('mobile weather layers stay available but disabled by default', async ({
    page,
  }) => {
    await openWeatherPanel(page);

    // Dix depuis le 2026-10-16 : la température de la mer (lot 53) ; neuf depuis le 2026-10-12.
    await expect(page.locator('#weather-layers .wl-item')).toHaveCount(10);
    await expect(
      weatherRow(page, 'Wind (model)').locator('input')
    ).not.toBeChecked();
    await expect(
      weatherRow(page, 'Clouds (NASA)').locator('input')
    ).not.toBeChecked();
    await expect(
      weatherRow(page, 'Rain (NASA IMERG)').locator('input')
    ).not.toBeChecked();
    await expect(
      weatherRow(page, 'Rain (model)').locator('input')
    ).not.toBeChecked();
    await expect(weatherRow(page, 'Sea-level pressure (model)')).toHaveCount(1);
    await expect(weatherRow(page, 'Relative humidity (model)')).toHaveCount(1);
  });

  test('mobile weather layer activates with one click', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('gibs.earthdata.nasa.gov')) {
        requests.push(request.url());
      }
    });

    await openWeatherPanel(page);
    const clouds = weatherRow(page, 'Clouds (NASA)').locator('input');
    await clouds.check();

    await expect(clouds).toBeChecked();
    await expect.poll(() => requests.length).toBeGreaterThan(0);
  });
});

/**
 * Le point du dock dit qu'une couche ACTIVE charge, panneau fermé ou ouvert, et s'éteint quand
 * on la coupe : même règle que le verrou de sa case. GIBS ne répond jamais, pour que la couche
 * reste en chargement d'un bout à l'autre.
 */
test('the weather dock button shows a dot while an active layer loads', async ({
  page,
}) => {
  await page.route('**/gibs.earthdata.nasa.gov/**', () => {});
  await openWeatherPanel(page);

  const trigger = page.locator('#weather-trigger');
  const canvas = page.locator('canvas').first();
  const satellite = weatherRow(page, 'Clouds (NASA)').locator('input');
  await expect(satellite).toBeDisabled();
  await expect(trigger).toHaveAttribute('data-loading', 'true');
  await expect(canvas).toHaveAttribute('data-weather-loading', '1');
  await expect(trigger).toHaveCSS('position', 'relative');

  // Témoin de falsification : couper la couche éteint le point.
  await satellite.evaluate((el: HTMLInputElement) => {
    el.checked = false;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(trigger).toHaveAttribute('data-loading', 'false');
  await expect(canvas).toHaveAttribute('data-weather-loading', '0');
});

test('a refused satellite layer chunk is announced, then the next click retries', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let asked = 0;
  let refuse = true;
  // Le morceau des couches satellite éteintes (GAL-STARTUP-HARDENING-001) : refusé une fois, puis servi.
  await page.route('**/observedWeatherLayers*', (route) => {
    asked += 1;
    if (refuse) return route.abort();
    return route.continue();
  });
  await openWeatherPanel(page);
  expect(asked).toBe(0);

  const rain = weatherRow(page, 'Rain (NASA IMERG)').locator('input');
  await rain.check();
  await expect.poll(() => asked).toBeGreaterThan(0);
  await expect(page.locator('body > p[role="status"]')).toContainText(
    /could not be loaded/,
    { timeout: 10_000 }
  );

  refuse = false;
  await rain.uncheck();
  await rain.check();
  await expect(rain).toBeChecked();
  await expect.poll(() => asked).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
