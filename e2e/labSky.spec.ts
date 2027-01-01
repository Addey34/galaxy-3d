import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * « LE CIEL D'UN LIEU » (lot 37) : la vue du laboratoire, de Paris à Io, et le bouton d'une fiche qui y mène. Les positions et les
 * heures sont tenues par `core/groundSky.test.ts` ; ici, ce que la personne lit et touche.
 */
test.use({ viewport: { width: 390, height: 600 } });

test('Paris, puis Io : le bon lieu, la bonne heure, le bon astre', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?date=2026-12-31T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#lab-trigger').dispatchEvent('click');
  await page.locator('#lab-tab-sky').dispatchEvent('click');

  const canvas = page.locator('#lab-sky-canvas');
  await expect(canvas).toHaveAttribute('data-stars', 'ready', {
    timeout: 30_000,
  });
  const place = page.locator('#lab-sky-place');
  await expect(place.locator('option:checked')).toHaveText('Paris');
  // L'heure des almanachs à Paris ce jour-là, à la minute près (secondes de l'arrondi comprises).
  await expect(page.locator('[data-sun="rise"]')).toContainText(/08:4[34]/);
  await expect(page.locator('[data-sun="set"]')).toContainText(/17:0[23]/);

  // Au lever du Soleil, il est sur l'horizon, au sud-est.
  await page.locator('[data-key="lab.sky.toRise"]').dispatchEvent('click');
  await expect(page.locator('#lab-sky-up [data-body="sun"]')).toContainText(
    'south-east'
  );

  await page.locator('#lab-sky-world').selectOption('io');
  await expect(page.locator('#lab-sky-up [data-body="jupiter"]')).toContainText(
    'times as wide as our full Moon'
  );
  await expect(page.locator('.lab-sky-air')).toContainText('black');

  const audit = await new AxeBuilder({ page })
    .include('#science-lab')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await page
      .locator('.lab-body')
      .evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);
});

test('un site d’atterrissage ouvre le ciel de ce lieu', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?body=mars&date=2026-12-31T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const site = page.locator('.bi-notable-place[data-place="Perseverance"]');
  await expect(site).toBeAttached({ timeout: 60_000 });
  await site.dispatchEvent('click');
  await page.locator('.bi-notable-sky').dispatchEvent('click');
  await expect(page.locator('#lab-tab-sky')).toHaveAttribute(
    'aria-selected',
    'true',
    { timeout: 30_000 }
  );
  await expect(page.locator('#lab-sky-world')).toHaveValue('mars');
  await expect(
    page.locator('#lab-sky-place').locator('option:checked')
  ).toHaveText('Perseverance', { timeout: 30_000 });
});

test('une tempête de Mars vue du sol : le jour clair, le jour noir, et le nombre mesuré', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?body=mars&date=2018-06-05T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const below = page.locator('.bi-dust-below');
  await expect(below).toBeAttached({ timeout: 60_000 });
  await below.dispatchEvent('click');

  const [clear, dusty] = [
    page.locator('#lab-mars-clear'),
    page.locator('#lab-mars-dusty'),
  ];
  await expect(dusty).toHaveAttribute('data-tau', '10.8', { timeout: 30_000 });
  await expect(clear).toHaveAttribute('data-tau', /^0\.[67]/);
  await expect(dusty).toHaveAttribute('aria-label', /less than 0\.01%/);
  // La grande vue dit la mesure du jour de la scène.
  await expect(page.locator('.lab-sky-air')).toContainText(
    'Opportunity measured a thickness of 2.26'
  );
  /** La clarté moyenne du haut de l'image : le ciel, sans le Soleil ni le sol. */
  const sky = (id: string): Promise<number> =>
    page.locator(id).evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(4, 4, 20, 20);
      return data.reduce((a, b, i) => (i % 4 === 3 ? a : a + b), 0) / 1200;
    });
  expect(await sky('#lab-mars-clear')).toBeGreaterThan(
    2 * (await sky('#lab-mars-dusty'))
  );

  await page.locator('#lab-mars-rover').selectOption('Curiosity');
  await expect(dusty).toHaveAttribute('data-tau', '8.589');
  await expect(page.locator('#lab-mars-energy')).toBeHidden();
  // Le trait de la courbe tombe sous le bouton du curseur.
  const gap = await page.locator('#lab-mars').evaluate((root) => {
    const input = root.querySelector<HTMLInputElement>('input[type=range]')!;
    const line = root.querySelector('.lab-mars-cursor')!;
    const box = input.getBoundingClientRect();
    const part = Number(input.value) / Number(input.max);
    const mark = line.getBoundingClientRect();
    return Math.abs(
      box.left + 8 + part * (box.width - 16) - (mark.left + mark.width / 2)
    );
  });
  expect(gap).toBeLessThan(4);
  const audit = await new AxeBuilder({ page })
    .include('#science-lab')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await page
      .locator('.lab-body')
      .evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);
});

test('le huit du Soleil : la Terre et Mars côte à côte, et le jour qu’on choisit', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?date=2027-01-01T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#lab-trigger').dispatchEvent('click');
  await page.locator('#lab-tab-sky').dispatchEvent('click');
  const eight = page.locator('#lab-eight');
  await expect(eight).toBeAttached({ timeout: 30_000 });
  await eight.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(page.locator('#lab-eight-earth')).toHaveAttribute(
    'data-ahead',
    '16'
  );
  await expect(page.locator('#lab-eight-mars')).toHaveAttribute(
    'data-ahead',
    '40'
  );
  const captions = eight.locator('figcaption');
  await expect(captions.first()).toContainText('18° high');
  // La moitié de l'année plus loin : l'été à Paris, et une autre saison de Mars.
  await eight
    .locator('input[type=range]')
    .first()
    .evaluate((input: HTMLInputElement) => {
      input.value = '60';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await expect(captions.first()).toContainText('64° high');
  const audit = await new AxeBuilder({ page }).include('#lab-eight').analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await page
      .locator('.lab-body')
      .evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);
});
