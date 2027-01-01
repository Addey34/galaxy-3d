import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOON_SCENE_DATE } from './moonScene';
import { blockExternalNetwork } from './netBlock';

/**
 * LES MORCEAUX RAPPORTÉS SUR TERRE (lot 49) : la liste de la Lune et la plongée vers un lieu, un astéroïde, un monde sans ce bloc.
 * Les nombres sont tenus par `core/returnedSamples.test.ts` et par le générateur ; ici, le câblage, l'accessibilité et le débordement.
 */
test.use({ viewport: { width: 390, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function open(page: Page, body: string): Promise<void> {
  await page.goto(`/?body=${body}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const toggle = page.locator('#body-info .bi-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.dispatchEvent('click');
}

test('la Lune liste onze missions et mène au lieu, Bennu sa seule récolte, Mars rien', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, `moon&date=${MOON_SCENE_DATE}`);
  const block = page.locator('#samples');
  await block.locator('summary').dispatchEvent('click');
  await expect(block.locator('li')).toHaveCount(11);
  await expect(block.locator('li').first()).toContainText('21.55 kg');
  await expect(block).toContainText('382 kg');
  expect(
    await block.evaluate(
      (e) =>
        [
          e,
          ...e.querySelectorAll<HTMLElement>('p, li, span, b, strong'),
        ].filter((x) => x.scrollWidth - x.clientWidth > 1 && x.clientWidth > 0)
          .length
    )
  ).toBe(0);
  const audit = await new AxeBuilder({ page }).include('#samples').analyze();
  expect(audit.violations).toEqual([]);
  await block
    .getByRole('button', { name: 'See the place (Luna 24)' })
    .dispatchEvent('click');
  await expect(page.locator('#formation-marker')).toContainText('Luna 24', {
    timeout: 60_000,
  });

  await page.locator('#orbit-bennu').dispatchEvent('click');
  await expect(block).toContainText('121.6 g', { timeout: 60_000 });
  await expect(block.locator('li i')).toHaveCount(0);

  await page.locator('#orbit-mars').dispatchEvent('click');
  await expect(block).toBeHidden({ timeout: 60_000 });
});
