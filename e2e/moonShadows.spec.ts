import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES OMBRES DES LUNES (lot 34) : le bloc de la fiche des géantes, et l'ombre réellement DESSINÉE. Les heures sont tenues par
 * `core/moonShadows.test.ts` ; ici, le câblage : la date, la phrase, le nuanceur, la tache noire sur une planète qui reste éclairée.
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
const drawn = (page: Page) => page.locator('canvas').first();
const SHADOWS = 'data-moon-shadows';

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?mode=explo&${query}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#moon-shadows')).toBeVisible({ timeout: 60_000 });
}

/** Clarté (0 à 255) du point le plus sombre près du centre (la planète est un peu décalée sous la barre du haut), et à côté. */
const brightness = (page: Page): Promise<{ centre: number; beside: number }> =>
  drawn(page).evaluate((source) => {
    const copy = document.createElement('canvas');
    const { width, height } = source as HTMLCanvasElement;
    copy.width = width;
    copy.height = height;
    const c = copy.getContext('2d')!;
    c.drawImage(source as HTMLCanvasElement, 0, 0);
    const at = (y: number): number => {
      const [r, g, b] = c.getImageData(
        Math.round(width / 2),
        Math.round(y),
        1,
        1
      ).data;
      return (r! + g! + b!) / 3;
    };
    const near = Array.from({ length: 41 }, (_, i) =>
      at(height * (0.45 + i / 200))
    );
    return { centre: Math.min(...near), beside: at(height * 0.35) };
  });

test('Jupiter porte trois ombres le 24 janvier 2015, dessinées, et mène à la suivante', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, 'body=jupiter&date=2015-01-24T06:05:00Z');
  await expect(drawn(page)).toHaveAttribute(SHADOWS, 'callisto io europa', {
    timeout: 60_000,
  });
  const block = page.locator('#moon-shadows');
  await expect(block).toContainText('Callisto, Io, and Europa');
  await expect(block).toContainText('36 min later');

  await page.locator('[data-shadow="look"]').dispatchEvent('click');
  await expect
    .poll(async () => (await brightness(page)).beside, { timeout: 60_000 })
    .toBeGreaterThan(60);
  await expect
    .poll(async () => (await brightness(page)).centre, { timeout: 60_000 })
    .toBeLessThan(20);

  await page.locator('[data-shadow="next"]').dispatchEvent('click');
  await expect(drawn(page)).toHaveAttribute(
    SHADOWS,
    /^(io|europa|ganymede|callisto)$/,
    { timeout: 60_000 }
  );

  await block.evaluate((e) => ((e as HTMLDetailsElement).open = true));
  const audit = await new AxeBuilder({ page })
    .include('#moon-shadows')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('Uranus dit qu’aucune ombre ne vient, et la Terre n’a pas ce bloc', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, 'body=uranus&date=2027-07-01T00:00:00Z');
  const block = page.locator('#moon-shadows');
  await expect(drawn(page)).toHaveAttribute(SHADOWS, 'none');
  await expect(block).toContainText('No moon’s shadow');
  await block.evaluate((e) => ((e as HTMLDetailsElement).open = true));
  await page.locator('[data-shadow="next"]').dispatchEvent('click');
  await expect(block.getByText('None in the 60 days')).toBeVisible();
  await page.locator('#orbit-earth').dispatchEvent('click');
  await expect(block).toBeHidden({ timeout: 60_000 });
});
