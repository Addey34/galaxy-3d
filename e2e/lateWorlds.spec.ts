import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/i18n/dict-en';
import { blockExternalNetwork } from './netBlock';
import { clickWhenInteractive } from './mainThread';

/**
 * LES MONDES TARDIFS (2026-12-29) : hors du démarrage, demandés au premier geste. Himalia est le premier.
 *
 * Un test unitaire prouve qu'ils ne pèsent rien (`src/build/lateWorlds.test.ts`). Ici, les trois portes par lesquelles un visiteur les
 * fait entrer : la palette, l'adresse, les Réglages. Fenêtre réduite : en rendu logiciel l'image coûte ses pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

const NAME = 'Himalia';
const card = (page: Page) => page.locator('#body-info .bi-name');

/** Les requêtes qui servent un monde tardif : l'index, son paquet, ses positions. */
function lateRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (/late-(worlds?|shelf)|lateWorlds|himalia/.test(request.url()))
      seen.push(request.url());
  });
  return seen;
}

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

test('la palette nomme un monde tardif, et le choisir le fait entrer dans la scène', async ({
  page,
}) => {
  const late = lateRequests(page);
  await page.goto('/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  // Le démarrage ordinaire n'a rien demandé de lui.
  expect(late).toEqual([]);

  await clickWhenInteractive(page, page.locator('#body-search-trigger'));
  await page.locator('#palette-input').fill(NAME);
  await page.locator('#orbit-himalia').click();

  await expect(card(page)).toHaveText(NAME, { timeout: 30_000 });
  // Ses positions viennent de SON fichier, pas du repli.
  expect(late.some((url) => /himalia\.[0-9a-f]+\.bin/.test(url))).toBe(true);
  await expect(page).toHaveURL(/\/himalia\//);
});

test('l’adresse d’un monde tardif ouvre directement sur lui, et les Réglages le rangent sous sa planète', async ({
  page,
}) => {
  await page.goto('/himalia/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await expect(card(page)).toHaveText(NAME, { timeout: 30_000 });

  await clickWhenInteractive(page, page.locator('#settings-trigger'));
  const group = page.locator('.oo-group[data-group="nav.group.moon.jupiter"]');
  await group.locator('.oo-group-toggle').click();
  await expect(
    group.getByRole('checkbox', {
      name: en['settings.row.orbit.aria'].replace('{name}', NAME),
    })
  ).toBeVisible();
});

test('les Réglages font venir les lunes d’une planète que personne n’a visitées', async ({
  page,
}) => {
  const late = lateRequests(page);
  await page.goto('/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await clickWhenInteractive(page, page.locator('#settings-trigger'));
  const group = page.locator('.oo-group[data-group="nav.group.moon.jupiter"]');
  const orbit = group.getByRole('checkbox', {
    name: en['settings.row.orbit.aria'].replace('{name}', NAME),
  });
  await group.locator('.oo-group-toggle').click();
  await expect(group.locator('.oo-more')).toBeVisible();
  await expect(orbit).toHaveCount(0);
  // « Préparer le hors-ligne » ne compte que la scène : le fichier d'Himalia s'y ajoute quand elle entre.
  const filesToHold = async (): Promise<number> => {
    const text = await page.locator('#offline-status').textContent();
    return Number(/of (\d+) files/.exec(text ?? '')?.[1] ?? 0);
  };
  await expect.poll(filesToHold, { timeout: 30_000 }).toBeGreaterThan(0);
  const before = await filesToHold();
  expect(late.some((url) => url.includes('.bin'))).toBe(false);

  // « Afficher N de plus » : chaque lune apporte son fichier.
  const added = Number(
    /\d+/.exec((await group.locator('.oo-more').textContent()) ?? '')?.[0]
  );
  await group.locator('.oo-more').click();
  // Petite lune : ni orbite ni nom tant qu'on ne les demande pas.
  await expect(orbit).toBeVisible({ timeout: 30_000 });
  await expect(orbit).not.toBeChecked();
  await expect(group.locator('.oo-more')).toHaveCount(0);
  await expect(group.locator('.oo-group-toggle')).toBeFocused();
  await expect.poll(filesToHold, { timeout: 30_000 }).toBe(before + added);
});

test('regarder Jupiter fait entrer ses lunes proches, pas les lointaines, et rien ne change de place', async ({
  page,
}) => {
  const files: string[] = [];
  page.on('response', (response) => {
    const name = /ephemerides\/([a-z-]+)\.[0-9a-f]+\.bin/.exec(response.url());
    if (name && response.ok()) files.push(name[1]!);
  });
  await page.goto('/?body=jupiter');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  for (const moon of ['metis', 'adrastea', 'thebe'])
    await expect.poll(() => files, { timeout: 60_000 }).toContain(moon);
  expect(files).not.toContain('himalia');
  // Personne ne les a choisies : la fiche reste celle de Jupiter, et l'adresse aussi.
  await expect(card(page)).toHaveText('Jupiter');
  await expect(page).toHaveURL(/jupiter/);
});

/**
 * Un monde qui n'existe plus (2026-12-31) : ISON s'est défaite en 2013. Son adresse s'ouvrait sur un ciel vide, sans un mot.
 */
test('un monde disparu dit jusqu’à quand il a existé, et son bouton y mène', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ison/?date=2026-01-01T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await expect(card(page)).toHaveText('ISON', { timeout: 30_000 });
  const absence = page.locator('#lifespan');
  await expect(absence).toContainText('November 28, 2013', { timeout: 30_000 });
  await expect(page).toHaveTitle('ISON in 3D: orbit and key facts');
  await absence.getByRole('button').click();
  await expect(absence).toBeHidden();
  await expect(page).toHaveURL(/date=2013-11-27/, { timeout: 30_000 });
});

/**
 * Un engin en orbite autour de la LUNE (2026-12-30). La Lune n'est pas au premier niveau du catalogue et n'a pas de fichier de position : le bloc
 * « Poursuivre l'observation » tombait en erreur à l'ouverture de n'importe quelle sonde.
 */
test('un engin autour de la Lune s’ouvre à son adresse, sur son segment lunaire, sans erreur', async ({
  page,
}) => {
  const errors: string[] = [];
  const files: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => files.push(request.url()));
  await page.goto('/lro/?date=2020-06-15T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await expect(card(page)).toHaveText('Lunar Reconnaissance Orbiter', {
    timeout: 30_000,
  });
  await expect(page.locator('.bi-observe-list')).toContainText('Moon', {
    timeout: 30_000,
  });
  expect(files.some((url) => /lro--moon-[\d-]+\.\w+\.bin/.test(url))).toBe(
    true
  );
  expect(errors).toEqual([]);
});
