import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES SÉISMES DE LA LUNE ET DE MARS (lot 54) : la fiche de Mars les montre, en choisir un y plonge et mène à son jour ; partir voir un autre
 * monde rend le globe nu. Les lieux et les nombres sont tenus par `core/quakes.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('de la fiche de Mars au plus fort séisme, puis à la Lune', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=mars&date=2026-06-10T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#quakes');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('17 of the 22 quakes', { timeout: 30_000 });
  const overlay = page.locator('#quakes-overlay');
  // Rien n'est posé sur l'écran avant la première secousse : chaque fiche, même celle de Neptune, ajoutait cette toile.
  await expect(overlay).toHaveCount(0);

  const select = block.locator('select');
  await select.evaluate((list: HTMLSelectElement) => {
    list.value = 'S1222a';
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(block.locator('#quakes-shown')).toBeChecked();
  await expect(block).toContainText('Mars shook here on May 4, 2022');
  await expect(overlay).toHaveAttribute('data-quakes', /S1222a/, {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /magnitude 4\.6/, {
    timeout: 30_000,
  });
  const axe = await new AxeBuilder({ page }).include('#quakes').analyze();
  expect(axe.violations).toEqual([]);

  await block
    .getByRole('button', { name: 'Go to that day' })
    .dispatchEvent('click');
  await expect(page).toHaveURL(/date=2022-05-04/, { timeout: 30_000 });

  // Celui-ci a eu lieu au milieu de la nuit : la fiche le dit, et un bouton amène le matin.
  const morning = block.locator('.bi-morning-line');
  await expect(morning).toHaveAttribute('hidden', '');
  await select.evaluate((list: HTMLSelectElement) => {
    list.value = 'S0802a';
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await block
    .getByRole('button', { name: 'Go to that day' })
    .dispatchEvent('click');
  await expect(page).toHaveURL(/date=2021-02-28/, { timeout: 30_000 });
  await expect(morning).toHaveText('Go to the next morning here', {
    timeout: 30_000,
  });
  await morning.dispatchEvent('click');
  await expect(morning).toHaveAttribute('hidden', '', { timeout: 30_000 });

  await page.locator('#orbit-moon').dispatchEvent('click');
  await expect(block).not.toHaveAttribute('open', '', { timeout: 30_000 });
  await expect(block.locator('#quakes-shown')).not.toBeChecked();
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block).toContainText('106 deep nests', { timeout: 30_000 });
});
