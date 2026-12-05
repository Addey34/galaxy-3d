import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * LES LIEUX REMARQUABLES D'UNE LUNE, HORS VISITE (GAL-MOONS-DEPTH-001) : la fiche de Titan propose ses
 * mers, un clic plonge sur le lieu (le repère de formation se pose) et la note sourcée s'affiche avec
 * son lien UAI. Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre de pixels.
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

test('Titan : un lieu remarquable plonge, pose son repère et cite ses sources', async ({
  page,
}) => {
  await page.goto('/?mode=explo&body=titan');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const place = page.locator('.bi-notable-place[data-place="Ligeia Mare"]');
  await expect(place).toBeVisible({ timeout: 30_000 });
  await place.dispatchEvent('click');
  await expect(page.locator('.bi-notable-note')).toContainText('170 m');
  await expect(page.locator('.bi-notable-sources a').first()).toHaveAttribute(
    'href',
    /^https:\/\/planetarynames\.wr\.usgs\.gov\/Feature\/\d+$/
  );
  await expect(page.locator('#formation-marker')).toBeVisible({
    timeout: 60_000,
  });
});

test('un corps sans lieu remarquable n’affiche pas le bloc', async ({
  page,
}) => {
  await page.goto('/?mode=explo&body=mars');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
  await expect(page.locator('.bi-notable')).toBeHidden();
});
