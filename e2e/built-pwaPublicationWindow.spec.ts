import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { blockExternalNetwork } from './netBlock';

/**
 * UNE VISITE PENDANT UNE PUBLICATION (2026-12-23). L'hébergeur sert quelques secondes un document dont un script
 * manque encore, et son repli rend l'accueil (HTML, 200) à l'adresse du script. Le service worker gardait cet HTML
 * pour toujours. `public/sw-guard.js` l'en empêche, et guérit un cache déjà touché. Le serveur est le nôtre : c'est
 * lui qui joue la publication en cours, ce que `vite preview` ne sait pas faire.
 */
test.use({ serviceWorkers: 'allow', viewport: { width: 1024, height: 576 } });

const DIST = join(import.meta.dirname, '..', 'dist');
const TYPES: Record<string, string> = {
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const sw = readFileSync(join(DIST, 'sw.js'), 'utf8');
/** Un morceau chargé à la demande : la page démarre sans lui, seul le service worker le demande. */
const VICTIM = readdirSync(join(DIST, 'assets')).find(
  (file) => /^searchIndexLoader-.*\.js$/.test(file) && sw.includes(file)
)!;

let server: Server;
let origin = '';
let publishing = false;

test.beforeEach(async () => {
  expect(VICTIM, 'un morceau précaché à viser').toBeTruthy();
  publishing = false;
  server = createServer((request, response) => {
    const path = decodeURIComponent(
      new URL(request.url!, 'http://localhost').pathname
    );
    let file = join(DIST, path);
    if (existsSync(file) && statSync(file).isDirectory())
      file = join(file, 'index.html');
    // Le repli de l'hébergeur : 200 et l'accueil, pour tout ce qui manque.
    if (!existsSync(file) || (publishing && path.endsWith(VICTIM)))
      file = join(DIST, 'index.html');
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'public, max-age=0, must-revalidate',
    });
    response.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

/** L'état de l'installation : `redundant` quand elle a échoué, `activated` quand elle a abouti. */
const settled = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js');
    const worker =
      registration.installing ?? registration.waiting ?? registration.active;
    if (!worker) return 'redundant';
    while (!['activated', 'redundant'].includes(worker.state))
      await new Promise((next) =>
        worker.addEventListener('statechange', next, { once: true })
      );
    return worker.state;
  });
const typeInCache = (page: Page): Promise<string | null> =>
  page.evaluate(async (file) => {
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      for (const request of await cache.keys())
        if (request.url.endsWith(file))
          return (await cache.match(request))!.headers.get('content-type');
    }
    return null;
  }, VICTIM);
const served = (page: Page): Promise<string | null> =>
  page.evaluate(
    async (file) =>
      (await fetch(`/assets/${file}`)).headers.get('content-type'),
    VICTIM
  );

test('une visite pendant une publication ne laisse aucune page à la place d’un script, et la suivante installe tout', async ({
  page,
}) => {
  await blockExternalNetwork(page);
  publishing = true;
  await page.goto(`${origin}/privacy.html`);
  expect(await settled(page), 'installation pendant la publication').toBe(
    'redundant'
  );
  expect(
    (await typeInCache(page)) ?? 'rien',
    'rien de faux en cache'
  ).not.toMatch(/html/);

  publishing = false;
  await page.reload();
  expect(await settled(page), 'installation une fois publié').toBe('activated');
  expect(await typeInCache(page)).toBe('application/javascript');
});

test('un visiteur déjà touché reçoit de nouveau le vrai script', async ({
  page,
}) => {
  await blockExternalNetwork(page);
  await page.goto(`${origin}/privacy.html`);
  expect(await settled(page)).toBe('activated');
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  // Son cache, tel que l'ancienne version le laissait : l'accueil à l'adresse du script.
  const poisoned = await page.evaluate(async (file) => {
    const key = (await caches.keys()).find((k) => k.includes('precache'))!;
    const cache = await caches.open(key);
    const request = (await cache.keys()).find((r) => r.url.endsWith(file))!;
    await cache.put(
      request,
      new Response('<!doctype html>', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    );
    return (await cache.match(request))!.headers.get('content-type');
  }, VICTIM);
  expect(poisoned, 'le cache est bien touché').toMatch(/html/);
  expect(await served(page), 'le script servi à la page').toBe(
    'application/javascript'
  );
});
