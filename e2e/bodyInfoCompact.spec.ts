import { expect, test, type Page } from '@playwright/test';
import { boot, prepareSurfacePage, serveTiles, zoomIn } from './surfaceTiles';

/**
 * Ouverte en entier, la fiche couvrait 43 % d'un écran de 390 x 844 et la moitié haute du corps
 * visé (mesuré en production le 2026-10-31). Sur téléphone, une sélection l'ouvre repliée
 * (en-tête et distance) ; un bouton la déplie. Sur grand écran elle reste entière.
 */
test('opens the body card folded on a phone, and unfolds it on demand', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareSurfacePage(page);
  await boot(page, '?mode=explo&body=mars');
  const panel = page.locator('#body-info');
  await expect(panel).toBeVisible();
  const toggle = panel.locator('.bi-toggle');
  const stats = panel.locator('.bi-stats');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(stats).toBeHidden();
  const folded = await panel.boundingBox();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(stats).toBeVisible();
  const open = await panel.boundingBox();
  expect(open!.height).toBeGreaterThan(folded!.height);

  await toggle.click();
  await expect(stats).toBeHidden();
});

test('keeps the body card whole on a desktop screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await prepareSurfacePage(page);
  await boot(page, '?mode=explo&body=mars');
  await expect(page.locator('#body-info')).toBeVisible();
  await expect(page.locator('#body-info .bi-toggle')).toBeHidden();
  await expect(page.locator('#body-info .bi-stats')).toBeVisible();
});

/**
 * Descend jusqu'à ce que « Viser le ciel » apparaisse : c'est la définition de « près du sol ». Les tuiles sont
 * SERVIES : sans elles le plancher d'approche reste trop haut et la commande n'apparaît jamais.
 */
async function goDownToTheGround(page: Page): Promise<void> {
  await expect(async () => {
    await zoomIn(page);
    await expect(page.locator('#sky-look')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
}

/**
 * Au sol, sur un téléphone, la fiche se range (mesuré à Paris, 390 x 844 : l'interface passait de 58 % à 39 % de
 * l'écran, légende des bâtiments repliée comprise). Une fois par approche : rouverte, elle reste.
 */
test('puts the body card away near the ground on a phone, once, and keeps it if reopened', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareSurfacePage(page);
  await serveTiles(page);
  await boot(page, '?mode=explo&body=mars');
  const panel = page.locator('#body-info');
  const trigger = page.locator('#info-trigger');
  await expect(panel).toBeVisible();
  // Le focus est DANS la fiche : la ranger ne doit pas le perdre.
  await panel.locator('.bi-toggle').focus();

  await goDownToTheGround(page);
  await expect(panel).toBeHidden();
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();

  await trigger.dispatchEvent('click');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.bi-name')).toContainText('Mars');
  await zoomIn(page, -600);
  await page.waitForTimeout(1_500);
  await expect(page.locator('#sky-look')).toBeVisible();
  await expect(panel).toBeVisible();

  // Petit téléphone, crédits longs (Paris en a 494 signes) : la commande ne recouvre pas le bandeau, qui les porte.
  await page.setViewportSize({ width: 360, height: 640 });
  const badge = page.locator('#surface-imagery');
  await expect(badge).toBeVisible();
  await badge.evaluate((e) => {
    e.style.minHeight = '184px';
  });
  await expect
    .poll(async () => {
      const sky = await page.locator('#sky-look').boundingBox();
      const imagery = await badge.boundingBox();
      if (!sky || !imagery) return 'absent';
      const top = await page.locator('.dock--top-left').boundingBox();
      if (sky.y < top!.y + top!.height) return 'sur la barre du haut';
      return sky.y + sky.height <= imagery.y ? 'dégagé' : 'recouvert';
    })
    .toBe('dégagé');
});

test('leaves the body card open near the ground on a desktop screen', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1024, height: 600 });
  await prepareSurfacePage(page);
  await serveTiles(page);
  await boot(page, '?mode=explo&body=mars');
  await goDownToTheGround(page);
  await expect(page.locator('#body-info')).toBeVisible();
});
