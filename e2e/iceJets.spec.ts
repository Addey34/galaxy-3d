import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES JETS DES MONDES GLACÉS (lot 66) : allumer la couche met les geysers d'Encelade en vue, une rayure donne son compte, le bouton mène au moment
 * le plus fort, et Europe ne montre que des points d'interrogation. Les places et les nombres sont tenus par `core/iceJets.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les geysers d’Encelade, le moment le plus fort, puis le doute sur Europe', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=enceladus&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#ice-jets');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  const open = () =>
    block.evaluate((details: HTMLDetailsElement) => {
      details.open = true;
    });
  await open();
  await expect(block).toContainText('100 geysers', { timeout: 30_000 });
  const overlay = page.locator('#ice-jets-overlay');
  await expect(overlay).toHaveCount(0);

  await page.locator('#ice-jets-shown').dispatchEvent('click');
  // De profil, presque tous dépassent du bord ou sont de notre côté.
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-jets')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(90);

  const orbit = page.locator('#ice-jets-orbit');
  await expect(orbit).toContainText('It will be at its farthest in');
  await page.locator('#ice-jets-peak').dispatchEvent('click');
  await expect(orbit).toContainText('It is at its farthest', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-pulse', /^(0\.9\d?|1)$/);

  const choose = (id: string) =>
    block.locator('select').evaluate((list: HTMLSelectElement, value) => {
      list.value = value;
      list.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
  await choose('damascus');
  await expect(block.locator('[role=status]')).toHaveText(
    '29 of the 100 geysers are on this stripe.'
  );
  await expect(overlay).toHaveAttribute('data-names', 'Damascus stripe', {
    timeout: 30_000,
  });
  const axe = await new AxeBuilder({ page }).include('#ice-jets').analyze();
  expect(axe.violations).toEqual([]);

  await page.locator('#orbit-europa').dispatchEvent('click');
  await expect(block.locator('summary')).toHaveText('Geysers? Nobody knows', {
    timeout: 30_000,
  });
  await expect(overlay).toBeHidden();
  await open();
  await choose('hubble-2012');
  await expect(block.locator('[role=status]')).toContainText('less than 90%');
  await expect(overlay).toHaveAttribute('data-names', 'Suspected in 2012', {
    timeout: 30_000,
  });
});
