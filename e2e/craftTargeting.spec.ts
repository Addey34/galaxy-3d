import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * CIBLER UN ENGIN, C'EST POUVOIR LE VOIR, OU SAVOIR POURQUOI ON NE LE VOIT PAS (GAL-SPACECRAFT-TARGET-EXCELLENCE-001).
 *
 * Le propriétaire disait : « quand je cible un engin, je ne le vois pas ». Sur `main`, choisir une sonde laissait la
 * caméra à 8 unités de scène (34 millions de kilomètres, 34 millions de rayons de présentation) devant un point : le
 * modèle n'était pas chargé, le bandeau caché, et seule une commande de la fiche (« Approcher ») menait au modèle.
 *
 * Ces scénarios lisent l'ÉTAT publié par la sonde `?debug-perf` (`window.__craftPresence.snapshot()`, dont la TAILLE
 * PROJETÉE du modèle en pixels) et le bandeau, sans jamais toucher la caméra. Fenêtre 800 x 450 : en rendu logiciel
 * le coût d'une image est un nombre de pixels (cf. `craftPresence.spec.ts`), et rien ici ne juge la mise en page.
 * Le rendu réel (GPU) est jugé par `scripts/qualify-craft-targeting.mjs`.
 */
const VIEWPORT = { width: 800, height: 450 } as const;
const DATE = '2024-07-01T12:00:00Z';

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.setViewportSize(VIEWPORT);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function boot(page: Page, mode: 'educ' | 'explo'): Promise<void> {
  await page.goto(`/?mode=${mode}&date=${DATE}&debug-perf`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

/** Choisit un engin dans la liste de la palette : le geste d'un visiteur, jamais un réglage de caméra. */
async function pick(page: Page, name: string): Promise<void> {
  await page.locator('[aria-controls="body-palette"]').first().click();
  await page.locator(`#orbit-${name}`).click();
}

const chip = (page: Page) => page.locator('#craft-presence-chip');

interface Snapshot {
  state: string;
  radii: number;
  projected: {
    fractionOfHeight: number;
    fractionOfWidth: number;
    inView: boolean;
  } | null;
}
const snapshot = (page: Page): Promise<Snapshot | null> =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __craftPresence?: { snapshot(): Snapshot | null };
        }
      ).__craftPresence?.snapshot() ?? null
  );

test('Explo : choisir une sonde à modèle MÈNE au modèle, lisible et entier dans la fenêtre, sans autre geste', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (/craft\/.*\.glb$/.test(r.url())) glb.push(r.url());
  });
  await boot(page, 'explo');
  expect(glb).toHaveLength(0);
  await pick(page, 'juno');
  // Aucun clic sur « Approcher » : la sélection suffit.
  await expect(chip(page)).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(glb.filter((u) => u.includes('juno-b'))).toHaveLength(1);
  await expect
    .poll(
      async () => (await snapshot(page))?.projected?.fractionOfHeight ?? 0,
      {
        timeout: 30_000,
      }
    )
    .toBeGreaterThan(0.1);
  const s = (await snapshot(page))!;
  // L'engin est à quelques rayons de présentation (et non à 34 millions) et tient dans la fenêtre.
  expect(s.radii).toBeGreaterThan(1.15);
  expect(s.radii).toBeLessThan(10);
  expect(s.projected!.inView).toBe(true);
  expect(s.projected!.fractionOfHeight).toBeLessThan(1);
});

test('Éducatif : le modèle n existe qu à l échelle vraie, le bandeau le dit, et le visiteur décide du passage', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (/craft\/.*\.glb$/.test(r.url())) glb.push(r.url());
  });
  await boot(page, 'educ');
  await pick(page, 'juno');
  await expect(chip(page)).toHaveAttribute('data-state', 'suspended', {
    timeout: 60_000,
  });
  await expect(chip(page)).toContainText('Exploration');
  // Le mode n'a PAS été changé en silence, rien n'est chargé.
  await expect(
    page.locator('#mode-controls .mode-btn.is-active')
  ).toHaveAttribute('data-mode', 'educ');
  await page.waitForTimeout(1500);
  expect(glb).toHaveLength(0);
  // Le geste du visiteur : l'échelle vraie, puis l'approche part d'elle-même.
  await page.locator('#craft-presence-explo').click();
  await expect(
    page.locator('#mode-controls .mode-btn.is-active')
  ).toHaveAttribute('data-mode', 'explo');
  await expect(chip(page)).toHaveAttribute('data-state', 'shown', {
    timeout: 120_000,
  });
  expect((await snapshot(page))!.projected!.inView).toBe(true);
});

test('une sonde sans modèle fiable : le bandeau le dit, le repère est entouré, aucun fichier', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (/craft\/.*\.glb$/.test(r.url())) glb.push(r.url());
  });
  await boot(page, 'explo');
  await pick(page, 'bepicolombo');
  await expect(chip(page)).toHaveAttribute('data-state', 'no-model', {
    timeout: 60_000,
  });
  await expect(chip(page)).toContainText('Galaxy has no reliable 3D model');
  await expect(page.locator('#craft-presence-approach')).toBeHidden();
  await expect(page.locator('#craft-presence-explo')).toBeHidden();
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
  await page.waitForTimeout(1500);
  expect(glb).toHaveLength(0);
});

test('un fichier qui échoue ne ferme pas la porte : « Réessayer » recharge', async ({
  page,
}) => {
  test.setTimeout(240_000);
  let attempts = 0;
  await page.route(/craft\/juno-b\.glb/, (route) => {
    attempts += 1;
    return attempts === 1 ? route.abort() : route.continue();
  });
  await boot(page, 'explo');
  await pick(page, 'juno');
  await expect(chip(page)).toHaveAttribute('data-state', 'failed', {
    timeout: 90_000,
  });
  const retry = page.locator('#craft-presence-approach');
  await expect(retry).toBeVisible();
  await expect(retry).toContainText('Try again');
  await retry.click();
  await expect(chip(page)).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(attempts).toBeGreaterThanOrEqual(2);
});

test('des changements de cible rapides ne laissent ni modèle, ni repère retiré, ni fichier en trop', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (/craft\/.*\.glb$/.test(r.url())) glb.push(r.url());
  });
  await boot(page, 'explo');
  // Juno, puis Voyager 1, puis une sonde sans modèle, sans attendre : la dernière cible fait foi.
  await pick(page, 'juno');
  await pick(page, 'voyager1');
  await pick(page, 'bepicolombo');
  await expect(chip(page)).toHaveAttribute('data-state', 'no-model', {
    timeout: 60_000,
  });
  // Plus de modèle posé ni de repère retiré : le repère de la cible est peint.
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
  await page.waitForTimeout(1500);
  expect((await snapshot(page))!.projected).toBeNull();
  // Jamais plus de deux fichiers demandés (la porte de chargement), et aucun n'est celui de la dernière cible.
  expect(glb.length).toBeLessThanOrEqual(2);
  // Retour à la vue d'ensemble : plus de bandeau, plus de session.
  await page.locator('#orbit-overview').dispatchEvent('click');
  await expect(chip(page)).toBeHidden();
  // La sonde ne décrit plus aucune session (seuls les compteurs de chargement restent) : rien n'est en cours.
  const idle = (await snapshot(page)) as unknown as {
    state?: string;
    activeLoads: number;
  };
  expect(idle.state).toBeUndefined();
  expect(idle.activeLoads).toBe(0);
});
