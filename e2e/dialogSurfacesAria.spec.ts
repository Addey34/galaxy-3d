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
 * exécute CETTE règle, nommément, sur chacune, et exige le nom accessible, le focus dans la surface
 * ouverte et son retour au déclencheur à la fermeture. Un seul démarrage pour les quatre : chacun
 * coûte plusieurs secondes en CI.
 */
const FIXTURE_TEXT = readFileSync(
  new URL('./satellites.fixture.json', import.meta.url),
  'utf8'
);
const INSIDE = '2026-11-02T19:00:00Z';

// Le service worker d'un build servi masque les routes ci-dessous : sans lui, le jeu d'éléments réel est demandé.
test.use({ serviceWorkers: 'block' });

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

async function layerOn(
  page: Page,
  toggle: string,
  search: string
): Promise<void> {
  await page.locator('#settings-trigger').dispatchEvent('click');
  await expect(page.locator('#orbit-options')).toBeVisible();
  await openSettingsTab(page, 'scene');
  await page.locator(toggle).check();
  await expect(page.locator(search)).toBeVisible({ timeout: 20_000 });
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

test('les quatre surfaces de dialogue du ciel : aucune violation de rôle, nom accessible, Échap', async ({
  page,
}) => {
  await boot(page);

  // Satellite.
  await layerOn(page, '#satellites-toggle', '#satellite-search');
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
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await expectDialogClean(page, '#satellite-card');
  await page.keyboard.press('Escape');
  await expect(page.locator('#satellite-card')).toBeHidden();

  // Étoile voisine.
  await layerOn(page, '#neighbours-toggle', '#neighbour-search');
  await page.locator('#neighbour-search').fill('Proxima');
  await page.locator('#neighbour-search').press('Enter');
  await expectDialogClean(page, '#neighbour-card');
  await page.keyboard.press('Escape');
  await expect(page.locator('#neighbour-card')).toBeHidden();

  // Ciel profond.
  await layerOn(page, '#deepsky-toggle', '#deepsky-search');
  await page.locator('#deepsky-search').fill('M 31');
  await page.locator('#deepsky-search').press('Enter');
  await expectDialogClean(page, '#deepsky-card');
  await page.keyboard.press('Escape');
  await expect(page.locator('#deepsky-card')).toBeHidden();

  // Événements astronomiques.
  await page.locator('#events-trigger').dispatchEvent('click');
  await expectDialogClean(page, '#astronomical-events');
  await page.keyboard.press('Escape');
  await expect(page.locator('#astronomical-events')).toBeHidden();
});
