import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES ÉRUPTIONS DU SOLEIL (lot 60) : le 10 mai 2024 montre ses éruptions, une ligne mène à l'heure de la plus forte, côté Terre ; une journée
 * calme le dit ; partir voir un autre monde rend le disque nu. Les nombres sont tenus par `core/sunFlares.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('le 10 mai 2024 : ses éruptions, la plus forte à son heure, puis un jour calme', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=sun&date=2024-05-10T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#sun-flares');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  const overlay = page.locator('#flares-overlay');
  await expect(overlay).toHaveCount(0);
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('12 strong flares, the strongest X3.9', {
    timeout: 30_000,
  });

  await block
    .getByRole('button', { name: '06:54 UTC · X3.9 · NOAA 13664' })
    .dispatchEvent('click');
  await expect(page).toHaveURL(/date=2024-05-10T06(:|%3A)54/, {
    timeout: 30_000,
  });
  await expect(block.locator('[role=status]')).toContainText(
    'X3.9, at its peak on'
  );
  await expect(overlay).toHaveAttribute('data-names', /^X3\.9/, {
    timeout: 30_000,
  });
  const axe = await new AxeBuilder({ page }).include('#sun-flares').analyze();
  expect(axe.violations).toEqual([]);

  // Au bord du Soleil vu de la Terre : le repère se pose sur le bord.
  await block
    .getByRole('button', { name: 'at least X24.8' })
    .dispatchEvent('click');
  await expect(overlay).toHaveAttribute('data-names', /^X24\.8/, {
    timeout: 30_000,
  });

  await page.locator('#orbit-moon').dispatchEvent('click');
  await expect(block).toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(overlay).toBeHidden();
});
