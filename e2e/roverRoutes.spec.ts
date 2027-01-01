import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * LES ROUTES DES ROVERS SUR MARS (lot 41) : éteintes au départ, ouvertes depuis la fiche de Mars ou depuis celle du voyage, et
 * arrêtées à la date de la scène. Les positions et les distances sont tenues par `core/roverRoutes.test.ts`.
 */
test.use({ viewport: { width: 390, height: 600 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

test('la fiche de Mars ouvre la route d’un rover, la case l’éteint', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?mode=explo&body=mars&date=2006-09-28T05:27:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const overlay = page.locator('#rover-routes-overlay');
  await expect(overlay).toHaveCount(0);
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await page
    .locator('.bi-notable-place[data-place="Opportunity"]')
    .dispatchEvent('click', undefined, { timeout: 30_000 });
  await page.locator('.bi-notable-route').dispatchEvent('click');
  await expect(page.locator('.bi-notable-route-note')).toContainText('9.3 km', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-routes', /Opportunity@/, {
    timeout: 90_000,
  });
  const toggle = page.locator('#rover-routes-toggle');
  await expect(toggle).toBeChecked();
  await toggle.dispatchEvent('click');
  await expect(overlay).toHaveAttribute('data-routes', '');
});

test('la fiche du voyage de Spirit mène à sa route sur Mars', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?mode=explo&body=spirit&date=2003-10-01T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  // Sur un téléphone la fiche s'ouvre réduite : le bouton doit se voir une fois dépliée, d'où un vrai clic.
  if (await page.locator('#body-info.is-compact').count())
    await page.locator('#body-info .bi-toggle').dispatchEvent('click');
  await page
    .locator('.bi-observe-action[data-kind="route"]')
    .click({ timeout: 60_000 });
  await expect(page.locator('#rover-routes-overlay')).toHaveAttribute(
    'data-routes',
    /Spirit@/,
    { timeout: 120_000 }
  );
});

test('la fiche de la Lune ouvre les pas d’Armstrong et d’Aldrin, le jour où ils marchent', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?mode=explo&body=moon&date=1969-07-21T04:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await page
    .locator('.bi-notable-place[data-place="Apollo 11"]')
    .dispatchEvent('click', undefined, { timeout: 30_000 });
  await page.locator('.bi-notable-route').dispatchEvent('click');
  await expect(page.locator('.bi-notable-route-note')).toContainText(
    'Neil Armstrong',
    { timeout: 30_000 }
  );
  await expect(page.locator('#rover-routes-overlay')).toHaveAttribute(
    'data-routes',
    /Apollo 11@.*\|Apollo 11@/,
    { timeout: 90_000 }
  );
});
