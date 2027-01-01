import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * DEVANT LE SOLEIL (lot 65) : la fiche de Vénus mène au passage de 1769, vu de Tahiti ; une étape se choisit, un second lieu se compare, et le
 * curseur de distance dit quand il redonne une mesure. Les heures sont tenues par `config/sunTransits.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('1769 depuis Tahiti, comparé à la Norvège, puis la distance du Soleil', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=venus');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const open = page.locator('#lab-transits');
  await expect(open).toHaveCount(1, { timeout: 30_000 });
  await expect(open).not.toHaveAttribute('hidden', '', { timeout: 30_000 });
  await open.dispatchEvent('click');

  const lab = page.locator('.lab-transit');
  const now = lab.locator('.lab-transit-now');
  await expect(now).toContainText('Tahiti, Point Venus, June 3, 1769, 12:26', {
    timeout: 30_000,
  });
  await expect(now).toContainText('49° above the horizon');
  await expect(lab.locator('.lab-transit-steps li')).toHaveCount(5);
  await lab.locator('.lab-transit-steps button').first().dispatchEvent('click');
  await expect(now).toContainText('09:23 local time');

  await lab.locator('#lab-transit-other').selectOption('vardo');
  await expect(lab).toContainText('6 h 30 min 6 s from Vardø');

  const verdict = lab.locator('.lab-transit-verdict');
  await expect(verdict).toContainText('the Sun must be farther');
  await lab
    .locator('#lab-transit-distance')
    .evaluate((input: HTMLInputElement) => {
      input.value = '155.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await expect(verdict).toContainText('155.5 million km: this is what');

  const axe = await new AxeBuilder({ page }).include('#science-lab').analyze();
  expect(axe.violations).toEqual([]);

  // Vu de Mars, aucun lieu de la Terre n'a de sens.
  await lab.locator('#lab-transit-which').selectOption('earth-2084-11-10');
  await expect(now).toContainText('The Earth is in front of the Sun');
  await expect(lab.locator('#lab-transit-place')).toBeHidden();
});
