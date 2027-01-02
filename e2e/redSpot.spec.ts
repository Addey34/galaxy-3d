import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LA GRANDE TACHE ROUGE (lot 83) : sa largeur à une date, les Terres qu'elle contient, et la carte de cette année-là. */
test.use({ viewport: { width: 800, height: 450 } });

test('trois Terres puis une seule, et la carte de Hubble suit l’année', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=jupiter');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const block = page.locator('#red-spot');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const overlay = page.locator('#red-spot-overlay');
  const now = page.locator('#red-spot-now');
  await expect(now).toBeHidden();
  await page
    .locator('#red-spot-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(now).toContainText('3.2 times the Earth');
  // Les Terres ne se comptent que si la Tache est en vue.
  await expect(overlay).toHaveAttribute('data-earths', '3', {
    timeout: 30_000,
  });

  const map = page.waitForResponse((answer) =>
    answer.url().includes('opal_2015a_natural')
  );
  const choice = block.locator('button[data-size="2015"]');
  await choice.evaluate((button: HTMLButtonElement) => button.click());
  expect((await map).ok()).toBe(true);
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expect(overlay).toHaveAttribute('data-size', '2015');
  await expect(overlay).toHaveAttribute('data-earths', '1');
  await expect(now).toContainText('1.3 times the Earth');
  const axe = await new AxeBuilder({ page }).include('#red-spot').analyze();
  expect(axe.violations).toEqual([]);

  await page
    .locator('#red-spot-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
