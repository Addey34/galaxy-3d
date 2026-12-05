import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * LA RÉSOLUTION ADAPTATIVE NE CHANGE QUE LE TAMPON (GAL-MOBILE-RESILIENCE-001, AC3). `?render-scale=` fixe l'échelle
 * (la décision du gouverneur lui-même est tenue par `core/renderScale.test.ts`) : le tampon du canevas se réduit, la
 * mise en page ne bouge pas, et un choix explicite de qualité (hors `auto`) rend la pleine résolution même quand
 * l'échelle est demandée. Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
});

const canvasWidth = (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.querySelector('canvas')!.width);

test('?render-scale=0.5 réduit le tampon de moitié sans toucher la mise en page', async ({
  page,
}) => {
  await page.goto('/?render-scale=off');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 120_000 });
  const full = await canvasWidth(page);
  const box = await page.locator('canvas').first().boundingBox();
  await page.goto('/?render-scale=0.5');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 120_000 });
  const half = await canvasWidth(page);
  expect(half).toBe(Math.round(full / 2));
  expect(await page.locator('canvas').first().boundingBox()).toEqual(box);
});
