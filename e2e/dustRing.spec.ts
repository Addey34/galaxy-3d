import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * L'ANNEAU DE POUSSIÈRE DE JUPITER (GAL-DUST-RINGS-001) : la fiche de Jupiter dit comment l'anneau est dessiné, donne le
 * relevé de la visée et propose la seule aide d'instrument (vue assistée), étiquetée. Saturne et Uranus n'ont pas ce
 * bloc (leurs anneaux sont des cartes d'opacité). Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre
 * de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function openCard(
  page: import('@playwright/test').Page,
  body: string
): Promise<void> {
  await page.goto(`/?mode=explo&body=${body}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
}

test('Jupiter : le bloc de l’anneau dit le modèle, le relevé et la vue assistée, sans erreur', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openCard(page, 'jupiter');
  const block = page.locator('.bi-ring');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.locator('summary').click();
  await expect(block).toContainText('Brooks et al. 2004');
  await expect(block).toContainText('Not drawn');
  await expect(block.locator('.bi-ring-now')).toContainText(
    'angle of diffusion'
  );
  const assisted = block.locator('#ring-assisted');
  await expect(assisted).not.toBeChecked();
  await assisted.check();
  await expect(block).toContainText('not what an eye or a camera');
  // Fermer puis rouvrir la fiche SANS changer de corps : l'aide est coupée.
  await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeHidden();
  await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
  await expect(assisted).not.toBeChecked();
  const results = await new AxeBuilder({ page }).include('.bi-ring').analyze();
  expect(results.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('Saturne : pas de bloc d’anneau de poussière', async ({ page }) => {
  await openCard(page, 'saturn');
  await expect(page.locator('.bi-ring')).toBeHidden();
});

test('en français à 390 px : aucun débordement', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ssv-locale', 'fr'));
  await page.setViewportSize({ width: 390, height: 844 });
  await openCard(page, 'jupiter');
  // Sur petit écran la fiche démarre repliée.
  const toggle = page.locator('.bi-toggle');
  if (await toggle.isVisible()) await toggle.dispatchEvent('click');
  const block = page.locator('.bi-ring');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.locator('summary').click();
  await expect(block).toContainText('Vue assistée');
  const overflow = await page.evaluate(() => {
    const bad: string[] = [];
    for (const n of document.querySelectorAll('.bi-ring *')) {
      if (n.closest('.sr-only')) continue;
      const r = n.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 1)
        bad.push(`${n.tagName} ${Math.round(r.right)}`);
    }
    return bad;
  });
  expect(overflow).toEqual([]);
});
