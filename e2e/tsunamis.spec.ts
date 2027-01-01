import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES TSUNAMIS (lot 67) : choisir l'océan Indien en 2004 met la scène au départ de la vague, avancer l'heure mouille des côtes, et les deux vues
 * d'ensemble posent leurs points. Les heures et les comptes sont tenus par `core/tsunamis.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('la vague de 2004 part, touche les côtes, puis tous les tsunamis connus', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=earth&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#tsunamis');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const pick = page.locator('#tsunamis-pick');
  await expect(pick.locator('option')).not.toHaveCount(0, { timeout: 30_000 });
  const overlay = page.locator('#tsunamis-overlay');
  await expect(overlay).toHaveCount(0);

  const choose = (id: string) =>
    pick.evaluate((list: HTMLSelectElement, value) => {
      list.value = value;
      list.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
  await choose('sumatra-2004');
  await expect(overlay).toHaveAttribute('data-view', 'sumatra-2004', {
    timeout: 30_000,
  });
  const state = page.locator('#tsunamis-state');
  await expect(state).toContainText('0 min');

  await page.locator('#tsunamis-hours').evaluate((range: HTMLInputElement) => {
    range.value = '6';
    range.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(state).toContainText('6 h 00', { timeout: 30_000 });
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-wet')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(50);
  expect(Number(await overlay.getAttribute('data-front'))).toBeGreaterThan(0);

  const axe = await new AxeBuilder({ page }).include('#tsunamis').analyze();
  expect(axe.violations).toEqual([]);

  await choose('tsunamis');
  await expect(overlay).toHaveAttribute('data-view', 'tsunamis', {
    timeout: 30_000,
  });
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-marks')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(100);
  await choose('');
  await expect(overlay).toBeHidden();
});
