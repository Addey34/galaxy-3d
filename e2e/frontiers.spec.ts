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

  // Un bouclier magnétique (lot 40) ne se lit qu'à vraie échelle : le choisir en Éducatif passe en Explo.
  await view('saturnShield');
  await expect(overlay).toHaveAttribute('data-shield', 'saturn', {
    timeout: 60_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /Squeezed, 1,300,000 km/);
  await expect(page.locator('[data-mode="explo"]')).toHaveClass(/is-active/);
  // Sur un téléphone la fiche se range, sinon elle et la carte couvrent tout le dessin.
  await expect(page.locator('#body-info')).toBeHidden();

  const audit = await new AxeBuilder({ page })
    .include('#frontier-card')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await card.evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);

  await card.locator('.instrument-close').dispatchEvent('click');
  await expect(card).toBeHidden();
  await expect(overlay).toBeHidden();
  await expect(page.locator('#frontiers-toggle')).not.toBeChecked();
});

test('la fiche d’une planète ouvre son bouclier, et choisir un autre monde l’efface', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 800, height: 450 });
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?body=jupiter&mode=explo&date=2026-12-31T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#see-shield').dispatchEvent('click', undefined, {
    timeout: 60_000,
  });
  const overlay = page.locator('#frontier-overlay');
  await expect(overlay).toHaveAttribute('data-shield', 'jupiter', {
    timeout: 60_000,
  });
  const card = page.locator('#frontier-card');
  await expect(card).toContainText('as far as the orbit of Saturn');
  await expect(page.locator('#frontiers-toggle')).toBeChecked();

  // Vénus n'a pas de bouclier à elle : ni bouton, ni dessin resté de Jupiter.
  await page.locator('#orbit-venus').dispatchEvent('click');
  await expect(overlay).toHaveAttribute('data-shield', '', { timeout: 30_000 });
  await expect(page.locator('#see-shield')).toBeHidden();
  await expect(card.locator('[aria-pressed="true"]')).toHaveCount(0);
});
