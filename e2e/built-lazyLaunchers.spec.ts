import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * GAL-PERF-001A (REV1) : les lanceurs des chargements différés, sur le BUILD de production (morceaux
 * `/assets/<nom>-<empreinte>.js`, pas les modules du serveur de développement). Quatre contrôles :
 * échec puis reprise d'un import dynamique, premiers clics sous réseau lent, ordre WebXR avec un
 * environnement XR simulé, et le nudge d'Exploration quand l'aide est refermée pendant le chargement.
 * Aucun casque : le runtime XR est un double, c'est dit dans le rapport de la PR.
 *
 * Les service workers sont bloqués : un `sw.js` précache tous les morceaux et masquerait ce que ces
 * tests contrôlent (le chargement à la demande).
 */
// GAL-ENGINE-ADAPTIVE-001 (AC5) : une fenêtre de 800 x 450 au lieu de 1280 x 720. En rendu logiciel (le runner de la CI)
// le coût d'une image est celui de ses PIXELS, et ces scénarios éprouvent le CÂBLAGE (chargement à la demande,
// annonces, hors ligne), pas la mise en page : mesuré en rendu logiciel local, tourOnDemand et lazyLaunchers passent
// de 123 s à 73 s. 800 px reste au-dessus du point de rupture mobile de 768 px (à 640 px de large, un scénario ne
// terminait plus : la mise en page change).
test.use({ serviceWorkers: 'block', viewport: { width: 800, height: 450 } });

const CHUNK = (name: string): RegExp =>
  new RegExp(`/assets/${name}-[^/]*\\.js(\\?.*)?$`);

async function boot(
  page: Page,
  options: { firstVisitNudge?: boolean; xr?: boolean; url?: string } = {}
): Promise<void> {
  await blockExternalNetwork(page);
  // Une build dotée de `VITE_ASSET_ORIGIN` demande les éphémérides à `galaxy-data`, coupé par
  // `blockExternalNetwork` : on les sert depuis le build (comme `built-skyLayersCsp.spec.ts`).
  const origin = test.info().project.use.baseURL;
  await page.route(
    '**galaxy-data.adrianguichard.dev/assets/ephemerides/**',
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const response = await route.fetch({ url: new URL(path, origin).href });
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': '*',
          'access-control-expose-headers': '*',
        },
      });
    }
  );
  await page.addInitScript(
    ([nudge, xr]) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      if (!nudge) localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', 'en');
      if (xr) {
        const w = window as unknown as { __xr: string[] };
        w.__xr = [];
        const log = (what: string): number => w.__xr.push(what);
        const session = Object.assign(new EventTarget(), {
          end: () => {
            log('session.end');
            session.dispatchEvent(new Event('end'));
            return Promise.resolve();
          },
          updateRenderState: () => undefined,
          requestReferenceSpace: () => Promise.reject(new Error('double XR')),
          inputSources: [],
          renderState: {},
        });
        const add = session.addEventListener.bind(session);
        session.addEventListener = ((type: string, ...rest: never[]) => {
          log(`session.listen:${type}`);
          return (add as (t: string, ...r: never[]) => void)(type, ...rest);
        }) as typeof session.addEventListener;
        Object.defineProperty(navigator, 'xr', {
          configurable: true,
          value: {
            isSessionSupported: () => Promise.resolve(true),
            requestSession: () => {
              // Un geste est-il encore actif ? C'est ce que le navigateur exige d'un vrai appel.
              log(
                `requestSession:gesture=${navigator.userActivation.isActive}`
              );
              return Promise.resolve(session);
            },
          },
        });
      }
    },
    [!!options.firstVisitNudge, !!options.xr] as const
  );
  await page.goto(options.url ?? '/earth/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

/** Sert le morceau demandé après `ms` millisecondes, comme un réseau lent. */
async function slow(page: Page, name: string, ms: number): Promise<void> {
  await page.route(CHUNK(name), async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.fulfill({ response });
  });
}

/** Retient le morceau demandé jusqu'à l'appel de la fonction rendue (pas de délai à deviner). */
async function hold(page: Page, name: string): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(CHUNK(name), async (route) => {
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response });
  });
  return release;
}

test('un import dynamique qui échoue est annoncé, puis le clic suivant le réussit', async ({
  page,
}) => {
  await boot(page);
  await page.route(CHUNK('capture'), (route) => route.abort());
  await page.locator('#capture-btn').click();
  await expect(page.locator('[role="status"].sr-only').first()).toContainText(
    'could not be loaded',
    { timeout: 15_000 }
  );
  await page.unroute(CHUNK('capture'));
  if (test.info().project.name === 'iphone') {
    // WebKit garde l'échec du module en mémoire et ne le redemande pas (mesuré) : le clic suivant
    // ne peut pas réussir, et le texte le DIT au lieu de répéter « réessayez ».
    await page.locator('#capture-btn').click();
    await expect(page.locator('[role="status"].sr-only').first()).toContainText(
      'Reload the page',
      { timeout: 15_000 }
    );
    return;
  }
  const download = page.waitForEvent('download', { timeout: 40_000 });
  await page.locator('#capture-btn').click();
  expect((await download).suggestedFilename()).toMatch(/^galaxy-earth-/);
});

/**
 * PUBLIE une nouvelle version sous les pieds de l'onglet ouvert : chaque morceau prend un autre nom, et l'hébergeur
 * répond aux anciens par l'accueil, en HTML et en 200. Garder les noms simulerait un autre cas, où recharger ne
 * répare pas WebKit : il garde en mémoire la première réponse d'une adresse (mesuré le 2026-12-23).
 */
async function publishNewVersion(page: Page): Promise<void> {
  const { origin } = new URL(page.url());
  await page.route(
    (url) =>
      url.origin === origin && /(\.(js|css|html)|\/[^/.]*)$/.test(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (/^\/assets\/[^/]*-[\w-]{8}\.(js|css)$/.test(pathname)) {
        await route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html>',
        });
        return;
      }
      const response = await route.fetch({
        url: origin + pathname.replace('~2.', '.'),
      });
      const body = (await response.text()).replace(
        /-([\w-]{8})\.(js|css)\b/g,
        '-$1~2.$2'
      );
      await route.fulfill({ response, body });
    }
  );
}

test('un onglet resté ouvert pendant une publication : l’échec se voit, et recharger remet tout en place', async ({
  page,
}) => {
  await boot(page);
  await publishNewVersion(page);
  const notice = page.locator('#load-failure-notice');
  await page.locator('#capture-btn').click();
  await expect(notice).toContainText('could not be loaded', {
    timeout: 15_000,
  });
  await expect(notice.getByRole('button', { name: 'Reload' })).toHaveCount(0);
  // L'annonceur l'a déjà dit : le bandeau n'est pas une seconde région live.
  await expect(notice).not.toHaveAttribute('role', /.*/);
  await expect(notice).not.toHaveAttribute('aria-live', /.*/);

  await page.locator('#capture-btn').click();
  await expect(notice).toContainText('Reload the page', { timeout: 15_000 });
  const { pathname } = new URL(page.url());
  await Promise.all([
    page.waitForEvent('load', { timeout: 60_000 }),
    notice.getByRole('button', { name: 'Reload' }).click(),
  ]);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  expect(new URL(page.url()).pathname).toBe(pathname);
  await expect(notice).toHaveCount(0);
  const download = page.waitForEvent('download', { timeout: 40_000 });
  await page.locator('#capture-btn').click();
  expect((await download).suggestedFilename()).toMatch(/^galaxy-earth-/);
});

test('sous réseau lent, un seul clic suffit et un double clic ne capture qu’une fois', async ({
  page,
}) => {
  await boot(page);
  await slow(page, 'capture', 3000);
  const releasePlayer = await hold(page, 'tourPlayer');
  const releaseTour = await hold(page, 'guidedTour');
  let downloads = 0;
  page.on('download', () => downloads++);
  const first = page.waitForEvent('download', { timeout: 60_000 });
  await page.locator('#capture-btn').dblclick();
  await first;
  await page.waitForTimeout(3000);
  expect(downloads).toBe(1);

  // L'aide s'ouvre tout de suite, sans attendre les modules ; leur bouton paraît quand ils arrivent.
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-popover')).toBeVisible();
  await expect(page.locator('.stour-start')).toHaveCount(0);
  releasePlayer();
  releaseTour();
  await expect(page.locator('.stour-start')).toBeVisible({ timeout: 20_000 });
  await page.locator('.stour-start').click();
  await expect(page.locator('.stour-picker-item').first()).toBeVisible();
});

test('WebXR : requestSession dans le geste, la session attend le module, un échec la ferme', async ({
  page,
}) => {
  // Module en retard : requestSession part au clic, mais la session n'est posée qu'après lui.
  const release = await hold(page, 'webxr');
  await boot(page, { xr: true });
  const logs = (): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { __xr: string[] }).__xr);
  await expect(page.locator('#webxr-btn')).toBeVisible();
  await page.locator('#webxr-btn').click();
  await expect.poll(logs).toContain('requestSession:gesture=true');
  await page.waitForTimeout(1000);
  expect(await logs()).not.toContain('session.listen:end');
  release();
  await expect.poll(logs, { timeout: 20_000 }).toContain('session.listen:end');
  const seen = await logs();
  expect(seen.indexOf('requestSession:gesture=true')).toBeLessThan(
    seen.indexOf('session.listen:end')
  );
  // Fermeture : le second clic termine la session.
  await page.locator('#webxr-btn').click();
  await expect.poll(logs).toContain('session.end');
});

test('WebXR : si le module ne charge pas, la session obtenue est refermée et l’échec est annoncé', async ({
  page,
}) => {
  await page.route(CHUNK('webxr'), (route) => route.abort());
  await boot(page, { xr: true });
  await page.locator('#webxr-btn').click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __xr: string[] }).__xr)
    )
    .toContain('session.end');
  await expect(page.locator('[role="status"].sr-only').first()).toContainText(
    'could not be loaded'
  );
});

test('le nudge d’Exploration ne rouvre pas une aide que le visiteur vient de fermer', async ({
  page,
}) => {
  await boot(page, { firstVisitNudge: true });
  await slow(page, 'tourPlayer', 3000);
  await page.locator('[data-mode="explo"]').first().click();
  const action = page.locator('.explo-tour-nudge-action');
  await expect(action).toBeVisible({ timeout: 15_000 });
  await action.click();
  await expect(page.locator('#help-popover')).toBeVisible();
  // Le visiteur change d'avis pendant le chargement.
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-popover')).toBeHidden();
  await page.waitForTimeout(5000);
  // Le sélecteur de visites reste fermé (attribut `hidden`) : le nudge n'a pas cliqué `.stour-start`.
  await expect(page.locator('.stour-picker')).toHaveAttribute('hidden', '');
  // Et rouvrir l'aide plus tard ne montre pas un sélecteur déjà ouvert à l'insu du visiteur.
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-popover')).toBeVisible();
  await expect(page.locator('.stour-start')).toBeVisible();
  await expect(page.locator('.stour-picker')).toHaveAttribute('hidden', '');
});
