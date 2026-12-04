import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';
import { trackModelLoadFailures } from './modelLoadFailures';

/**
 * L'INSPECTION 3D D'UN ENGIN SOUS LA CSP DE PRODUCTION (GAL-OBJECT-IMMERSION-001).
 *
 * Les modèles de la NASA sont compressés en Draco. Le décodeur de three tourne dans un Worker créé
 * depuis un `blob:` et, en WebAssembly, serait refusé par `script-src 'self'` (pas de
 * `wasm-unsafe-eval`). Le serveur de développement ne pose AUCUNE CSP : un décodeur qui ne marche
 * que sans elle passerait tous les autres tests et casserait en production. Ce fichier charge un
 * modèle (la sonde JWST par sa fiche, l'ISS par la couche des satellites) dans un BUILD servi par
 * `vite preview`, avec la politique que `scripts/prepare-pages.mjs` copie de `firebase.json`, et
 * exige un modèle `ready` et AUCUNE violation. Témoin : la même chose sans CSP.
 */
const firebase = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../firebase.json'), 'utf8')
) as {
  hosting: {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
};
const CSP = firebase.hosting.headers
  .find((block) => block.source === '**')
  ?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
const SATELLITES = readFileSync(
  new URL('./satellites.fixture.json', import.meta.url),
  'utf8'
);
const SATELLITES_DATE = '2026-11-02T19:00:00Z';

// GAL-ENGINE-ADAPTIVE-001 (AC5) : une fenêtre de 640 x 360. En rendu logiciel (le runner de la CI) le coût d'une image
// est celui de ses PIXELS (mesuré sur l'ISS : 0,46 s l'action en 640 x 360 contre 2,8 à 4,4 s en 1280 x 720, run
// 47200723319) ; ni la politique de sécurité, ni le décodage, ni les textures `blob:` que ce fichier éprouve ne
// dépendent de la taille de la fenêtre. Mesuré en rendu logiciel local : l'ISS 8,9 s -> 4,5 s, JWST 4,8 s -> 3,3 s.
test.use({ serviceWorkers: 'block', viewport: { width: 640, height: 360 } });

async function boot(
  page: Page,
  options: { csp: boolean; url: string }
): Promise<string[]> {
  expect(CSP, 'la CSP de firebase.json').toContain("script-src 'self'");
  await blockExternalNetwork(page);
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
  // Le build de la CI porte `VITE_STATIC_ORIGIN` : les modèles se demandent à l'origine des gros fichiers,
  // que `blockExternalNetwork` coupe. On les sert depuis le build servi (ce que fera cette origine une
  // fois les fichiers publiés), faute de quoi le modèle ne se charge jamais et le test attend dans le vide.
  await page.route(
    '**galaxy-static.galaxy-3d.workers.dev/assets/models/**',
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const response = await route.fetch({ url: new URL(path, origin).href });
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': '*',
        },
      });
    }
  );
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: SATELLITES,
    })
  );
  if (options.csp) {
    const policy = (): string => {
      const webkit =
        page.context().browser()?.browserType().name() === 'webkit';
      return webkit ? CSP!.replace(/;?\s*upgrade-insecure-requests/, '') : CSP!;
    };
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document')
        return route.fallback();
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'content-security-policy': policy(),
        },
      });
    });
  }
  const violations: string[] = [];
  await page.exposeFunction('reportViolation', (text: string) =>
    violations.push(text)
  );
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    document.addEventListener('securitypolicyviolation', (event) =>
      (
        window as unknown as { reportViolation: (t: string) => void }
      ).reportViolation(`${event.violatedDirective} ${event.blockedURI}`)
    );
  });
  await page.goto(options.url);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  return violations;
}

/**
 * LE TÉMOIN SANS CSP (AC5) prouve qu'un test sous la CSP PEUT réussir quand rien ne l'interdit, donc que son échec
 * viendrait bien de la politique : il n'a pas besoin de rejouer CHAQUE modèle, seulement chaque MÉCANISME
 * (décodeur Draco dans un Worker `blob:`, textures PNG en `blob:`, chargement annulable dans la scène, couche des
 * satellites). `only(csp, liste)` rend toute la liste sous la CSP et son premier élément pour le témoin. Avant ce
 * lot, dix témoins coûtaient 200 s de CPU cumulées sur 465 s pour ce fichier, dans une étape à garde-fou de 15 min
 * (12,6 min mesurées sur `main`, run 47278951900).
 */
function only<T>(csp: boolean, list: readonly T[]): readonly T[] {
  return csp ? list : list.slice(0, 1);
}

for (const csp of [true, false]) {
  const label = csp ? 'sous la CSP de production' : 'sans CSP (témoin)';

  test(`la sonde JWST se décode et s’affiche ${label}`, async ({ page }) => {
    test.setTimeout(240_000);
    const violations = await boot(page, {
      csp,
      url: '/?body=jwst&mode=explo',
    });
    await page.locator('#craft-inspect').click({ timeout: 60_000 });
    await expect(page.locator('#craft-view')).toHaveAttribute(
      'data-craft-state',
      'ready',
      { timeout: 120_000 }
    );
    expect(violations).toEqual([]);
  });

  // Les deux modèles de science.nasa.gov sont des GLB à textures PNG embarquées : leurs images passent par un
  // `blob:` décodé par le navigateur, ce que `img-src` doit autoriser (GAL-OBJECT-IMMERSION-002).
  for (const [body, model] of only(csp, [
    ['new-horizons', 'new-horizons'],
    ['exomars-tgo', 'exomars-tgo'],
    // Déjà livrées dans #569 avec des textures WebP embarquées, jamais jouées sous la CSP avant ce lot.
    ['parker-solar-probe', 'parker-solar-probe'],
    ['rosetta', 'rosetta'],
  ] as const))
    test(`${body} (textures PNG) se décode et s’affiche ${label}`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const violations = await boot(page, {
        csp,
        url: `/?body=${body}&mode=explo`,
      });
      await page.locator('#craft-inspect').click({ timeout: 60_000 });
      await expect(page.locator('#craft-view')).toHaveAttribute(
        'data-craft-model',
        model
      );
      await expect(page.locator('#craft-view')).toHaveAttribute(
        'data-craft-state',
        'ready',
        { timeout: 120_000 }
      );
      expect(violations).toEqual([]);
    });

  // GAL-SPACECRAFT-EXPLORATION-001 : le même modèle, approché DANS LA SCÈNE astronomique. Le chargeur partagé lit
  // désormais le fichier par `fetch` (annulable) puis le décode (`parseAsync`) : sous la CSP, `connect-src` doit
  // l'autoriser, le décodeur Draco JavaScript tourner, et les textures `blob:` passer par `img-src`.
  for (const body of only(csp, [
    'new-horizons',
    'parker-solar-probe',
    'jwst',
  ] as const))
    test(`${body} approché dans la scène : modèle posé, texturé, sans violation ${label}`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const violations = await boot(page, {
        csp,
        url: `/?body=${body}&mode=explo&date=2024-07-01T12:00:00Z&debug-perf`,
      });
      await page.locator('#craft-approach').click({ timeout: 60_000 });
      await expect(page.locator('#craft-presence-chip')).toHaveAttribute(
        'data-state',
        'shown',
        { timeout: 120_000 }
      );
      const snapshot = await page.evaluate(() =>
        (
          window as unknown as {
            __craftPresence: {
              snapshot: () => { loaded: boolean; activeLoads: number };
            };
          }
        ).__craftPresence.snapshot()
      );
      expect(snapshot.loaded).toBe(true);
      expect(violations).toEqual([]);
    });

  // GAL-OBJECT-COVERAGE-001 : Hubble, Terra et Aqua, par la couche des satellites. Leurs fichiers sont des GLB à
  // textures embarquées comme celui de l'ISS : l'inspection de CHACUN sous la CSP, sans violation, avec le BON
  // modèle (jamais celui d'un autre satellite). Un SEUL démarrage de page, et seulement l'inspection : l'étape
  // « pages générées » a un garde-fou de 15 minutes et un rendu logiciel coûte des minutes par modèle (trois
  // tests complets, avec la présence dans la scène, l'avaient portée de 8,6 à 13,5 min sur `main` à 15 min,
  // runs 47224500366, 47229012470 et 47233457549 : TROIS dépassements du garde-fou). Le témoin sans CSP ne
  // rejoue que le premier satellite : il prouve que le test peut échouer, pas qu'il faut tout rejouer. La
  // présence dans la scène sous la CSP est tenue par les tests de l'ISS et de JWST ci-dessus et ci-dessous ;
  // les bascules et l'identité entre satellites sont jouées par `e2e/craftPresence.spec.ts`.
  test(`Hubble, Terra, Aqua : inspection par la couche des satellites ${label}`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // AC3 de GAL-ENGINE-ADAPTIVE-001 : ni 404, ni page HTML à la place d'un fichier, ni erreur du chargeur de modèles.
    const failures = trackModelLoadFailures(page);
    const violations = await boot(page, {
      csp,
      url: `/?mode=explo&body=earth&date=${SATELLITES_DATE}&debug-perf`,
    });
    await page.locator('#settings-trigger').dispatchEvent('click');
    await openSettingsTab(page, 'scene');
    await page.locator('#satellites-toggle').check();
    const targets = [
      ['hubble', 'hubble-a', 'Hubble Space Telescope'],
      ['terra', 'terra', 'Terra satellite'],
      ['aqua', 'aqua-b', 'Aqua satellite'],
    ] as const;
    for (const [id, model, title] of csp ? targets : targets.slice(0, 1)) {
      const button = page.locator(`#satellites-craft-${id}`);
      await expect(button).toBeVisible({ timeout: 60_000 });
      await button.click();
      await expect(page.locator('#craft-view')).toHaveAttribute(
        'data-craft-model',
        model
      );
      await expect(page.locator('#craft-view')).toHaveAttribute(
        'data-craft-state',
        'ready',
        { timeout: 120_000 }
      );
      await expect(page.locator('#craft-title')).toContainText(title);
      await page.keyboard.press('Escape');
      await expect(page.locator('#craft-view')).toHaveCount(0);
      // L'inspection referme les réglages : on les rouvre pour le satellite suivant.
      await page.locator('#settings-trigger').dispatchEvent('click');
      await openSettingsTab(page, 'scene');
    }
    expect(violations).toEqual([]);
    expect(failures.list()).toEqual([]);
  });

  // Pas de témoin pour l'ISS : celui de la couche des satellites est le test précédent (Hubble, le premier).
  if (csp)
    test(`l’ISS, depuis la couche des satellites, s’affiche ${label}`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const violations = await boot(page, {
        csp,
        url: `/?mode=explo&body=earth&date=${SATELLITES_DATE}`,
      });
      await page.locator('#settings-trigger').dispatchEvent('click');
      await openSettingsTab(page, 'scene');
      await page.locator('#satellites-toggle').check();
      const button = page.locator('#satellites-craft');
      await expect(button).toBeVisible({ timeout: 60_000 });
      await button.click();
      await expect(page.locator('#craft-view')).toHaveAttribute(
        'data-craft-state',
        'ready',
        { timeout: 120_000 }
      );
      await expect(page.locator('#craft-title')).toContainText(
        'International Space Station'
      );
      expect(violations).toEqual([]);
      // Fermée, la couche des satellites et son bouton sont tels qu'avant.
      await page.keyboard.press('Escape');
      await expect(page.locator('#craft-view')).toHaveCount(0);
      await page.locator('#info-trigger').waitFor({ state: 'attached' });
    });
}
