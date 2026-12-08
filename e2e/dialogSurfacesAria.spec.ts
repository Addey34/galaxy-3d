import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';

/**
 * LES QUATRE SURFACES `role="dialog"` DU CIEL (GAL-DEVICE-QUALIFICATION-001, axe D) : la fiche d'un objet
 * du ciel profond, celle d'une étoile voisine, celle d'un satellite et le panneau des événements
 * astronomiques. Elles étaient des `<aside role="dialog">` : `aria-allowed-role` (règle de bonnes
 * pratiques d'axe, hors des tags WCAG que les audits du dépôt exécutent) les relevait. Ce fichier
 * exécute CETTE règle, nommément, sur chacune, et exige pour chacune :
 *
 *  - un nom accessible tiré d'un titre visible ;
 *  - le focus DANS la surface à l'ouverture (le bouton de fermeture : `ui/surfaceFocus`) ;
 *  - la fermeture par Échap, et un focus qui ne reste pas dans la surface fermée ;
 *  - le retour du focus au déclencheur pour les événements astronomiques, seule des quatre à en avoir
 *    un (les trois fiches s'ouvrent depuis le champ de recherche de leur couche, sans déclencheur :
 *    le focus tombe alors sur `body`, ce que ce test ne fige pas).
 *
 * COÛT, MESURÉ (GAL-DEVICE-QUALIFICATION-001-FIX). Premier passage de `main` (run 48165698231, shard 9,
 * EPYC 7763, rendu logiciel) : trois tentatives épuisent le budget de 120 s ; la trace de la deuxième
 * montre chaque action à 2 à 8 s (clic sur l'onglet 6 à 7 s, `check` 6 à 8 s, `fill` 3,6 s) et le test à
 * peine à la moitié de son parcours, alors que l'axe ne pèse que 0,6 à 1 s. Le fil principal est saturé
 * par le rendu logiciel : une action de Playwright attend plusieurs images, donc son coût suit celui d'une
 * image (`scripts/measure-dialog-surfaces-cost.mjs`, même scène, rendu logiciel, cinq passages alternés :
 * 100 à 109 ms à 1280 x 720, 31 à 32 ms à 800 x 450, `?render-scale=0.5` seul 65 ms). Deux remèdes : la
 * fenêtre de 800 x 450, déjà celle de `satelliteTracking.spec.ts` et qui garde la mise en page de bureau ; et
 * une seule visite des réglages pour allumer les trois couches (le scénario les rouvrait une fois par couche).
 */
const FIXTURE_TEXT = readFileSync(
  new URL('./satellites.fixture.json', import.meta.url),
  'utf8'
);
const INSIDE = '2026-11-02T19:00:00Z';

// Le service worker d'un build servi masque les routes ci-dessous : sans lui, le jeu d'éléments réel est demandé.
test.use({ serviceWorkers: 'block' });
// Voir « COÛT, MESURÉ » en tête de fichier : le rendu logiciel d'une fenêtre de 1280 x 720 saturait le fil.
test.use({ viewport: { width: 800, height: 450 } });

async function boot(page: Page): Promise<void> {
  await blockExternalNetwork(page);
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE_TEXT,
    })
  );
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto(`/?mode=explo&body=earth&date=${INSIDE}&debug-satellites`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  for (const id of [
    '#satellites-toggle',
    '#deepsky-toggle',
    '#neighbours-toggle',
  ]) {
    await expect(page.locator(id)).toBeEnabled({ timeout: 40_000 });
  }
}

/**
 * Allume les trois couches en UNE visite des réglages, où vivent aussi leurs champs de recherche :
 * chaque ouverture des réglages coûte, en rendu logiciel sur un processeur lent, plusieurs secondes
 * d'action (trace du run 48165698231). Les réglages restent ouverts ; `search` les rouvre seulement si
 * la surface précédente les a fermés (une seule surface contextuelle à la fois).
 */
async function layersOn(page: Page): Promise<void> {
  await page.locator('#settings-trigger').dispatchEvent('click');
  await expect(page.locator('#orbit-options')).toBeVisible();
  await openSettingsTab(page, 'scene');
  for (const [toggle, search] of [
    ['#satellites-toggle', '#satellite-search'],
    ['#neighbours-toggle', '#neighbour-search'],
    ['#deepsky-toggle', '#deepsky-search'],
  ] as const) {
    await page.locator(toggle).check();
    await expect(page.locator(search)).toBeVisible({ timeout: 20_000 });
  }
}

/** Cherche `name` dans le champ de couche `field`, en rouvrant les réglages s'ils sont fermés. */
async function search(page: Page, field: string, name: string): Promise<void> {
  const input = page.locator(field);
  if (!(await input.isVisible())) {
    await page.locator('#settings-trigger').dispatchEvent('click');
    await expect(page.locator('#orbit-options')).toBeVisible();
    await openSettingsTab(page, 'scene');
  }
  await input.fill(name);
  await input.press('Enter');
}

/** Ouvre la surface par `open`, la juge, la ferme par Échap et rend le focus qu'elle laisse. */
async function openJudgeClose(
  page: Page,
  selector: string,
  open: () => Promise<void>
): Promise<void> {
  await open();
  await expectDialogClean(page, selector);
  await page.keyboard.press('Escape');
  await expect(page.locator(selector)).toBeHidden();
  // Le focus a pu rester un instant sur un bouton masqué : le navigateur le retire à l'image suivante.
  await expect
    .poll(() =>
      page
        .locator(selector)
        .evaluate((node) => node.contains(document.activeElement))
    )
    .toBe(false);
}

async function expectDialogClean(page: Page, selector: string): Promise<void> {
  const surface = page.locator(selector);
  await expect(surface).toBeVisible({ timeout: 20_000 });
  // Un nom accessible, tiré d'un titre visible.
  const labelledby = await surface.getAttribute('aria-labelledby');
  expect(labelledby).toBeTruthy();
  const title = page.locator(`#${labelledby}`);
  await expect(title).toBeVisible();
  expect((await title.innerText()).trim().length).toBeGreaterThan(0);
  // Le focus entre dans la surface qu'on vient d'ouvrir (`ui/surfaceFocus`).
  await expect(surface.locator('.surface-close')).toBeFocused();
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withRules([
      'aria-allowed-role',
      'aria-dialog-name',
      'aria-valid-attr-value',
    ])
    .analyze();
  expect(
    results.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`
    )
  ).toEqual([]);
  // L'élément n'est plus un `aside` : un rôle de dialogue sur un `div` est permis.
  expect(await surface.evaluate((node) => node.tagName)).toBe('DIV');
  await expect(surface).toHaveAttribute('role', 'dialog');
}

test('les quatre surfaces de dialogue du ciel : aucune violation de rôle, nom accessible, focus, Échap', async ({
  page,
}) => {
  await boot(page);
  await layersOn(page);

  // Satellite.
  // Les éléments doivent être chargés avant de chercher un nom (sinon la recherche ne trouve rien).
  await expect
    .poll(
      async () =>
        Number(
          await page.locator('#satellite-overlay').getAttribute('data-markers')
        ),
      { timeout: 20_000 }
    )
    .toBeGreaterThan(0);
  await openJudgeClose(page, '#satellite-card', async () => {
    await search(page, '#satellite-search', 'ISS');
  });

  // Étoile voisine.
  await openJudgeClose(page, '#neighbour-card', async () => {
    await search(page, '#neighbour-search', 'Proxima');
  });

  // Ciel profond.
  await openJudgeClose(page, '#deepsky-card', async () => {
    await search(page, '#deepsky-search', 'M 31');
  });

  // Événements astronomiques : le seul à avoir un déclencheur, où le focus revient.
  await openJudgeClose(page, '#astronomical-events', async () => {
    await page.locator('#events-trigger').dispatchEvent('click');
  });
  await expect(page.locator('#events-trigger')).toBeFocused();
});
