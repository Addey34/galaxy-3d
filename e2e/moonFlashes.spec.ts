import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES ÉCLAIRS D'IMPACT SUR LA LUNE (lot 62) : celui du 17 mars 2013 se trouve, mène à son cratère et à son instant ; partir voir un autre
 * monde rend le globe nu. Les nombres et les lieux sont tenus par `core/moonFlashes.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('le 17 mars 2013 : son cratère, son cercle, son instant', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=moon&date=2013-03-26T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#moon-flashes');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('NASA filmed 443 of them', {
    timeout: 30_000,
  });
  const overlay = page.locator('#moon-flashes-overlay');
  await expect(overlay).toHaveCount(0);

  await block.locator('select').evaluate((list: HTMLSelectElement) => {
    list.value = 'march-2013';
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const story = block.locator('[role=status]');
  await expect(story).toContainText('a stone of about 16 kg hit here');
  await expect(story).toContainText('18 m wide');
  await expect(overlay).toHaveAttribute(
    'data-names',
    'Crater of 17 March 2013',
    { timeout: 30_000 }
  );
  const axe = await new AxeBuilder({ page }).include('#moon-flashes').analyze();
  expect(axe.violations).toEqual([]);

  // Il y fait jour à cette date ; à l'instant de l'éclair, il y faisait nuit.
  const morning = block.locator('.bi-morning-line');
  await expect(morning).toHaveAttribute('hidden', '');
  await block
    .getByRole('button', { name: 'Go to the moment of the flash' })
    .dispatchEvent('click');
  await expect(page).toHaveURL(/date=2013-03-17T03/, { timeout: 30_000 });
  await expect(morning).not.toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(overlay).toHaveAttribute('data-live', 'n296');

  await page.locator('#orbit-mars').dispatchEvent('click');
  await expect(block).toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(overlay).toBeHidden();
});
