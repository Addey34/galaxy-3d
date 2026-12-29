import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * LA RÉGION QU'AUCUNE SONDE N'A VUE : la fiche dit la part photographiée, la sonde et le jour, et le globe charge la carte
 * dont cette région est unie (`scripts/lib/never-seen.mjs`), plus celle où elle était noire.
 */
test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.setViewportSize({ width: 800, height: 450 });
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
});

test('Triton : la fiche dit ce que Voyager 2 a vu, et la carte est la nouvelle', async ({
  page,
}) => {
  const map = page.waitForResponse((r) =>
    /triton_surface.*_1k\.jpg$/.test(new URL(r.url()).pathname)
  );
  await page.goto('/?body=triton&date=2026-12-25T12:00:00Z');
  const response = await map;
  expect(response.status()).toBe(200);
  expect(response.url()).toContain(
    'triton_surface__usgs_600m_flat_unseen_1k.jpg'
  );
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const note = page.locator('#body-info .bi-surface-note');
  await expect(note).toHaveText(
    /^About 67% of this surface comes from Voyager 2 images .* 1989/,
    { timeout: 30_000 }
  );
});

test('un monde vu en entier ne porte pas cette note ; à 390 px en français, elle ne déborde pas', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('ssv-locale', 'fr'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?body=callisto&date=2026-12-25T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const note = page.locator('#body-info .bi-surface-note');
  await expect(page.locator('#body-info .bi-color-nature')).not.toBeEmpty();
  await expect(note).toHaveAttribute('hidden', '');

  await page.goto('/?body=miranda&date=2026-12-25T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const toggle = page.locator('.bi-toggle');
  if (await toggle.isVisible()) await toggle.dispatchEvent('click');
  await expect(note).toBeVisible({ timeout: 30_000 });
  await expect(note).toContainText('Environ 30');
  await expect(note).toContainText('24 janvier 1986');
  expect(
    await note.evaluate((n) => n.scrollWidth - n.clientWidth)
  ).toBeLessThanOrEqual(0);
});

test('Mathilde : la fiche dit que sa moitié lisse n’est pas une forme mesurée', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('ssv-locale', 'fr'));
  await page.goto('/?body=mathilde&date=2026-12-25T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const note = page.locator('#body-info .bi-surface-note');
  await expect(note).toBeVisible({ timeout: 30_000 });
  await expect(note).toContainText('NEAR Shoemaker');
  await expect(note).toContainText('27 juin 1997');
  await expect(note).toContainText('y met une sphère');
});

test('Sedna : la couleur mesurée, d’une teinte unie, et aucune image demandée', async ({
  page,
}) => {
  const images: string[] = [];
  page.on('request', (r) => {
    if (/\/textures\/sedna\//.test(r.url())) images.push(r.url());
  });
  await page.goto('/?body=sedna&date=2026-12-26T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const note = page.locator('#body-info .bi-surface-note');
  await expect(note).toContainText('the colour measured from Earth', {
    timeout: 30_000,
  });
  // Ce n'est plus une « surface fictive ».
  await expect(page.locator('#body-info .bi-fictional-badge')).toBeHidden();
  expect(images).toEqual([]);
});

test('Éris : la couleur mesurée d’office, le relief imaginé au choix, puis retour', async ({
  page,
}) => {
  const images: string[] = [];
  page.on('request', (r) => {
    if (/\/textures\/(eris|makemake)\//.test(r.url()))
      images.push(new URL(r.url()).pathname.split('/').pop()!);
  });
  await page.goto('/?body=eris&date=2026-12-26T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const box = page.locator('#imagined-relief');
  const note = page.locator('#body-info .bi-surface-note');
  const badge = page.locator('#body-info .bi-fictional-badge');
  const measured = box.getByRole('radio', { name: 'Measured colour' });
  const imagined = box.getByRole('radio', { name: 'Imagined relief' });
  await expect(measured).toBeChecked({ timeout: 30_000 });
  await expect(note).toContainText('the colour measured from Earth');
  await expect(badge).toBeHidden();
  expect(images).toEqual([]);

  await imagined.click();
  await expect(box).toHaveAttribute('data-shown', 'imagined', {
    timeout: 30_000,
  });
  await expect(box).toContainText('This relief is imagined');
  await expect(note).toBeHidden();
  await expect(badge).toBeVisible();
  await expect(box).toContainText('Solar System Scope');
  expect(images).toEqual(['eris_surface_2k.jpg']);

  // Le choix vaut pour le monde suivant, dont la fiche dit la même chose.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#orbit-makemake')!.click();
  });
  await expect(page.locator('#body-info')).toContainText('Makemake');
  await expect
    .poll(() => images, { timeout: 30_000 })
    .toContain('makemake_surface_2k.jpg');
  await expect(box).toHaveAttribute('data-shown', 'imagined', {
    timeout: 30_000,
  });

  // Au clavier, retour à la mesure.
  await imagined.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(measured).toBeChecked();
  await expect(box).toHaveAttribute('data-shown', 'measured');
  await expect(note).toContainText('the colour measured from Earth');
  await expect(badge).toBeHidden();
});

test('Éris : une image qui manque se dit, et la couleur mesurée reste', async ({
  page,
}) => {
  await page.route('**/textures/eris/**', (route) => route.abort());
  await page.goto('/?body=eris&date=2026-12-26T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const box = page.locator('#imagined-relief');
  await box
    .getByRole('radio', { name: 'Imagined relief' })
    .click({ timeout: 30_000 });
  await expect(box).toContainText('could not be loaded', { timeout: 30_000 });
  await expect(
    box.getByRole('radio', { name: 'Measured colour' })
  ).toBeChecked();
  await expect(box).toHaveAttribute('data-shown', 'measured');
});

test('Hygie : sa forme mesurée sans cratère inventé, et la fiche ne parle que de clarté', async ({
  page,
}) => {
  const images: string[] = [];
  page.on('request', (r) => {
    if (/\/textures\/hygiea\//.test(r.url()))
      images.push(new URL(r.url()).pathname.split('/').pop()!);
  });
  const shape = page.waitForResponse((r) => /hygiea_shape_1k/.test(r.url()));
  await page.goto('/?body=hygiea&date=2026-12-28T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  expect((await shape).status()).toBe(200);
  const box = page.locator('#imagined-relief');
  await expect(
    box.getByRole('radio', { name: 'Measured brightness' })
  ).toBeChecked({ timeout: 30_000 });
  await expect(page.locator('#body-info .bi-surface-note')).toContainText(
    'one flat tone, with no invented detail'
  );
  expect(images).toEqual([]);

  await box.getByRole('radio', { name: 'Imagined relief' }).click();
  await expect(box).toHaveAttribute('data-shown', 'imagined', {
    timeout: 30_000,
  });
  await expect(box).toContainText('Image generated by Galaxy');
  await expect(box).not.toContainText('Solar System Scope');
  await expect(page.locator('#body-info .bi-fictional-badge')).toBeVisible();
  expect(images).toEqual(['hygiea_surface_2k.jpg']);
});

test('Pallas : le sol photographié de la Terre se montre d’office, et la fiche le dit', async ({
  page,
}) => {
  const map = page.waitForResponse((r) =>
    /pallas_surface__vlt_sphere_1k/.test(r.url())
  );
  await page.goto('/?body=pallas&date=2026-12-28T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  expect((await map).status()).toBe(200);
  await expect(page.locator('#body-info .bi-surface-note')).toContainText(
    'About 92% of this surface comes from photographs taken from Earth by the VLT',
    { timeout: 30_000 }
  );
  await expect(page.locator('#imagined-relief')).toBeHidden();
  await expect(page.locator('#body-info .bi-fictional-badge')).toBeHidden();
});

test('Hauméa : la fiche dit d’où vient sa forme, et son anneau s’éclaircit à la demande seulement', async ({
  page,
}) => {
  await page.goto('/?body=haumea&mode=explo&date=2026-12-26T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const origin = page.locator('#shape-origin');
  await expect(origin).toContainText('in front of a star on January 21, 2017', {
    timeout: 30_000,
  });
  await expect(origin).toContainText('Which way it spins is not known');
  // La case n'existe qu'avec l'anneau, chargé à l'approche.
  const assisted = page.locator('#dense-ring-assisted');
  await expect(assisted).toBeVisible({ timeout: 30_000 });
  await expect(assisted).not.toBeChecked();
  await assisted.dispatchEvent('click');
  await expect(assisted).toBeChecked();

  // Un autre corps n'a ni la phrase ni la case ; de retour, elle n'est plus cochée.
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('Orcus');
  await page.locator('#palette-input').press('Enter');
  await expect(origin).toBeHidden({ timeout: 30_000 });
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('Haumea');
  await page.locator('#palette-input').press('Enter');
  await expect(assisted).toBeVisible({ timeout: 30_000 });
  await expect(assisted).not.toBeChecked();

  // Quaoar : deux anneaux presque transparents, et une face d'aujourd'hui que personne ne connaît.
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('Quaoar');
  await page.locator('#palette-input').press('Enter');
  await expect(origin).toContainText('the face you see is arbitrary', {
    timeout: 30_000,
  });
  await expect(origin).toContainText('Brighten the rings (100 times)', {
    timeout: 30_000,
  });
  await expect(assisted).not.toBeChecked();

  // Neptune : des anneaux invisibles, et deux arcs placés à leur longitude du jour.
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('Neptune');
  await page.locator('#palette-input').press('Enter');
  await expect(origin).toContainText('Brighten the rings (1000 times)', {
    timeout: 30_000,
  });
  await expect(origin).toContainText('Fraternité');
});

/** Les lunes d'Hauméa, qu'Horizons ne sert pas : la fiche nomme l'article qui les place, et ne dit jamais « Horizons ». */
test('Haumea’s moons say which article places them, and what is not known', async ({
  page,
}) => {
  await page.goto('/?body=namaka&mode=explo&date=2026-12-26T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  const card = page.locator('#body-info');
  await expect(card).toContainText(
    'Mean gap to the positions of Proudfoot et al. 2024: 650 km (2005 to 2029)',
    { timeout: 30_000 }
  );
  await expect(card).not.toContainText('Horizons');
  await expect(card).toContainText('at least about 83 kilometres wide');
  await expect(page.locator('#shape-origin')).toBeHidden();

  // Sa voisine se cherche sans l'apostrophe hawaïenne, et sa forme est mesurée.
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('hiiaka');
  await page.locator('#palette-input').press('Enter');
  await expect(page.locator('#shape-origin')).toContainText(
    'a star it hid on April 16, 2021',
    { timeout: 30_000 }
  );
});
