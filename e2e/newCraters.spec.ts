import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES CRATÈRES NEUFS DE MARS (lot 64) : celui du 24 décembre 2021 se trouve et son cercle se dessine ; un essaim donne ses dates et sa largeur ;
 * partir voir un autre monde rend le globe nu. Les nombres et les lieux sont tenus par `core/marsNewCraters.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('le 24 décembre 2021, puis un essaim avec ses dates', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=mars&date=2022-02-27T12:21:30Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#new-craters');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('1,204 holes', { timeout: 30_000 });
  const overlay = page.locator('#new-craters-overlay');
  await expect(overlay).toHaveCount(0);

  const choose = (id: string) =>
    block.locator('select').evaluate((list: HTMLSelectElement, value) => {
      list.value = value;
      list.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
  await choose('december-2021');
  const story = block.locator('[role=status]');
  await expect(story).toContainText('150 m wide and 21 m deep');
  await expect(overlay).toHaveAttribute(
    'data-names',
    'Crater of 24 December 2021',
    { timeout: 30_000 }
  );
  const axe = await new AxeBuilder({ page }).include('#new-craters').analyze();
  expect(axe.violations).toEqual([]);

  await choose('ESP_066587_2040');
  await expect(story).toContainText('dug several holes');
  await expect(story).toContainText('54 m wide');
  await expect(story).toContainText('October 30, 2014');

  await page.locator('#orbit-venus').dispatchEvent('click');
  await expect(block).toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(overlay).toBeHidden();
});
