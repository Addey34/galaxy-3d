import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES FRONTIÈRES DU SYSTÈME SOLAIRE (lot 36) : la case charge la couche, chaque vue dessine ce que la carte annonce, un
 * changement de mode recadre, et fermer rend tout. Les positions sont tenues par `core/lagrange.test.ts`.
 */
test.use({ viewport: { width: 390, height: 600 } });

test('chaque vue montre ce qu’elle annonce, dans les deux modes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&date=2026-12-31T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const overlay = page.locator('#frontier-overlay');
  await expect(overlay).toHaveCount(0);

  await page.locator('#frontiers-toggle').dispatchEvent('click');
  const card = page.locator('#frontier-card');
  await expect(card).toBeVisible({ timeout: 30_000 });
  const view = (name: string): Promise<void> =>
    card.locator(`[data-view="${name}"]`).dispatchEvent('click');

  await view('heliosphere');
  await expect(overlay).toHaveAttribute('data-bubbles', '2', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /Heliopause, around 120/);
  await expect(card).toContainText('its true shape is unknown');

  await view('oort');
  await expect(overlay).toHaveAttribute('data-names', /100,000 AU/, {
    timeout: 30_000,
  });
  await expect(card).toContainText('Nobody has ever seen it');

  await view('earthPoints');
  await expect(overlay).toHaveAttribute('data-points', '2', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /L1, Earth.*L2, Earth/);

  // L'autre mode a d'autres distances : la même vue revient, recadrée.
  await view('heliosphere');
  await expect(overlay).toHaveAttribute('data-bubbles', '2', {
    timeout: 30_000,
  });
  await page.locator('[data-mode="educ"]').dispatchEvent('click');
  await expect(overlay).toHaveAttribute(
    'data-names',
    /Heliopause, around 120.*Termination shock/,
    { timeout: 30_000 }
  );

  const audit = await new AxeBuilder({ page })
    .include('#frontier-card')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await card.evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);

  await card.locator('.frontier-close').dispatchEvent('click');
  await expect(card).toBeHidden();
  await expect(overlay).toBeHidden();
  await expect(page.locator('#frontiers-toggle')).not.toBeChecked();
});
