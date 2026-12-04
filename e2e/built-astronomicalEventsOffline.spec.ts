import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * GAL-PERF-001B-01 : le panneau des événements s'ouvre HORS LIGNE, après installation complète du
 * service worker. Le morceau différé est servi par le précache : l'application démarre en ligne, le
 * réseau est coupé, le premier clic charge le morceau depuis le cache.
 */
// GAL-ENGINE-ADAPTIVE-001 (AC5) : une fenêtre de 800 x 450 au lieu de 1280 x 720. En rendu logiciel (le runner de la CI)
// le coût d'une image est celui de ses PIXELS, et ces scénarios éprouvent le CÂBLAGE (chargement à la demande,
// annonces, hors ligne), pas la mise en page : mesuré en rendu logiciel local, tourOnDemand et lazyLaunchers passent
// de 123 s à 73 s. 800 px reste au-dessus du point de rupture mobile de 768 px (à 640 px de large, un scénario ne
// terminait plus : la mise en page change).
test.use({
  viewport: { width: 800, height: 450 },
  serviceWorkers: 'allow',
  // Le service worker adresse lui-même ses requêtes `galaxy-data` au réseau, hors de portée de
  // `page.route` : on rend les hôtes externes introuvables au niveau du navigateur, pour que ce test
  // ne touche JAMAIS la production (ni ses éphémérides, ni la balise d'audience).
  launchOptions: {
    args: [
      '--host-resolver-rules=MAP static.cloudflareinsights.com ~NOTFOUND, MAP galaxy-data.adrianguichard.dev ~NOTFOUND, MAP galaxy-static.galaxy-3d.workers.dev ~NOTFOUND',
    ],
  },
});

const CHUNK = readdirSync(
  join(import.meta.dirname, '..', 'dist', 'assets')
).find((f) => /^astronomicalEvents-.*\.js$/.test(f));

test('le panneau des événements s’ouvre hors ligne, depuis le précache', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  expect(CHUNK, 'morceau du panneau dans le build').toBeDefined();
  await blockExternalNetwork(page);
  // Les requêtes de la PAGE pour le morceau (le précache du service worker, lui, n'en est pas une).
  const requested: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(CHUNK!)) requested.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/earth/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  // Installation COMPLÈTE : le service worker est actif et le morceau est dans son cache.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(
      () =>
        page.evaluate(async (name) => {
          for (const key of await caches.keys()) {
            const cache = await caches.open(key);
            for (const request of await cache.keys())
              if (request.url.includes(name)) return true;
          }
          return false;
        }, CHUNK!),
      { timeout: 60_000, message: 'morceau précaché' }
    )
    .toBe(true);
  // Au démarrage ordinaire, la page n'a PAS demandé le morceau et le panneau n'existe pas.
  expect(requested, 'requêtes de la page pour le morceau').toEqual([]);
  await expect(page.locator('#astronomical-events')).toHaveCount(0);
  await context.setOffline(true);
  await page.locator('#events-trigger').click();
  await expect(page.locator('#astronomical-events')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('#astronomical-events .event-row')).toHaveCount(8);
});
