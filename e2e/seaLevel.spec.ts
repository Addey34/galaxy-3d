import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA MER QUI MONTE ET QUI DESCEND (lot 70) : le curseur, un endroit, l'époque choisie sur la courbe, puis la mer d'aujourd'hui. Les niveaux sont
 * tenus par `core/seaLevel.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('la mer descend, montre la Manche à sec, remonte le temps et revient', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#sea-level');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const pick = page.locator('#sea-level-place');
  await expect(pick.locator('option')).not.toHaveCount(0, { timeout: 30_000 });
  const overlay = page.locator('#sea-level-overlay');
  await expect(overlay).toHaveCount(0);

  const slide = (id: string, value: string) =>
    page.locator(id).evaluate((input: HTMLInputElement, to) => {
      input.value = to;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  await slide('#sea-level-height', '-60');
  await expect(overlay).toHaveAttribute('data-metres', '-60', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-ice', '0');
  await expect(block).toContainText('the dry land gains');

  await pick.evaluate((select: HTMLSelectElement) => {
    select.value = 'channel';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-metres', '-125', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-ice', '1', {
    timeout: 30_000,
  });
  await expect(block.getByRole('status')).toContainText('The Channel was dry');
  const axe = await new AxeBuilder({ page }).include('#sea-level').analyze();
  expect(axe.violations).toEqual([]);

  await slide('#sea-level-time', '-125');
  await expect(page.locator('#sea-level-time')).toHaveAttribute(
    'aria-valuetext',
    /125,000 years ago/
  );
  await page
    .locator('#sea-level-now')
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(overlay).toBeHidden();
  await expect(block).toContainText('today’s level');
});
