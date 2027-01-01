import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES VOLCANS DE IO (lot 56) : Loki Patera se trouve, se voit et dit sa chaleur ; s'il est dans la nuit, un bouton y amène le matin ; partir
 * voir un autre monde rend le globe nu. Les nombres et les lieux sont tenus par `core/ioVolcanoes.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('Loki Patera : sa place, sa puissance, sa température, et le jour', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=io&date=2027-01-01T13:13:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#volcanoes');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('found 343 volcanic heat sources', {
    timeout: 30_000,
  });
  const overlay = page.locator('#volcanoes-overlay');
  await expect(overlay).toHaveCount(0);

  await block.locator('select').evaluate((list: HTMLSelectElement) => {
    list.value = [...list.options].find(
      ({ text }) => text === 'Loki Patera'
    )!.value;
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const story = block.locator('[role=status]');
  await expect(story).toContainText('Power: 9,600 GW');
  await expect(story).toContainText('Average temperature: 25 °C');
  await expect(overlay).toHaveAttribute('data-names', /^Loki Patera/, {
    timeout: 30_000,
  });
  const axe = await new AxeBuilder({ page }).include('#volcanoes').analyze();
  expect(axe.violations).toEqual([]);

  const morning = block.locator('.bi-volcano-morning');
  await expect(morning).not.toHaveAttribute('hidden', '');
  await morning.dispatchEvent('click');
  await expect(page).toHaveURL(/date=2027-01-02/, { timeout: 30_000 });
  await expect(morning).toHaveAttribute('hidden', '', { timeout: 30_000 });

  await page.locator('#orbit-moon').dispatchEvent('click');
  await expect(block).toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(overlay).toBeHidden();
});
