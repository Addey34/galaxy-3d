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

/**
 * LE GOUVERNEUR INTÉGRÉ, SANS DÉPENDRE DE LA VITESSE DE LA MACHINE. Un navigateur piloté rend à résolution constante
 * par défaut (`core/renderScale.resolveRenderScaleMode`) : `?render-scale=auto` active le gouverneur réel, et la sonde
 * `?debug-perf` lui injecte des durées d'image SYNTHÉTIQUES par le même observateur que la boucle de rendu. Le test
 * ne juge donc que la logique et le câblage : descente effective, tampon cohérent avec l'état, qualité explicite
 * respectée (pleine résolution), retour en auto repris à neuf, mise en page et interactions intactes.
 */
test('le gouverneur intégré : descente, qualité explicite, retour en auto, mise en page et sélection intactes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?render-scale=auto&debug-perf');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 120_000 });
  await page.waitForFunction(() => 'perfProbe' in window);
  type Probe = {
    feedFrames(ms: number, n: number): { scale: number; width: number };
    renderScale(): { scale: number; width: number };
  };
  const feed = (ms: number, n: number) =>
    page.evaluate(
      ([m, c]) =>
        (window as unknown as { perfProbe: Probe }).perfProbe.feedFrames(
          m!,
          c!
        ),
      [ms, n] as const
    );
  const state = () =>
    page.evaluate(() =>
      (window as unknown as { perfProbe: Probe }).perfProbe.renderScale()
    );
  // La pleine résolution de référence : qualité explicite d'abord (le gouverneur réel a pu descendre seul, en rendu
  // logiciel lent, avant même la première lecture), puis retour en auto pour la suite.
  await page.evaluate(() => localStorage.setItem('ssv-quality', 'high'));
  await expect.poll(async () => (await state()).scale).toBe(1);
  const full = (await state()).width;
  await page.evaluate(() => localStorage.setItem('ssv-quality', 'auto'));
  const box = await page.locator('canvas').first().boundingBox();

  // 1. Un appareil lent (80 ms l'image) : l'échelle descend, le tampon la suit, la mise en page ne bouge pas.
  const lowered = await feed(80, 80);
  expect(lowered.scale).toBeLessThan(1);
  expect(lowered.width).toBe(Math.round(full * lowered.scale));
  expect(await page.locator('canvas').first().boundingBox()).toEqual(box);
  // La sélection d'un corps (palette, pixels CSS) fonctionne à résolution réduite.
  await page.evaluate(() =>
    (document.querySelector('#orbit-mars') as HTMLElement).click()
  );
  await expect.poll(() => page.url(), { timeout: 30_000 }).toContain('/mars/');

  // 2. Qualité explicite : pleine résolution dès les images suivantes, le gouverneur ne reprend pas la main.
  await page.evaluate(() => localStorage.setItem('ssv-quality', 'high'));
  await expect.poll(async () => (await state()).scale).toBe(1);
  expect((await state()).width).toBe(full);
  expect((await feed(80, 80)).scale).toBe(1);

  // 3. Retour en auto : état neuf, la descente se refait ; un appareil qui retrouve ses images remonte.
  await page.evaluate(() => localStorage.setItem('ssv-quality', 'auto'));
  await expect.poll(async () => (await feed(80, 80)).scale).toBeLessThan(1);
  await expect
    .poll(async () => (await feed(10, 80)).scale)
    .toBeGreaterThan(0.5);
  expect(await page.locator('canvas').first().boundingBox()).toEqual(box);
});
