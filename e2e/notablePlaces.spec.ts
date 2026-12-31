import { expect, test } from '@playwright/test';
import { MOON_SCENE_DATE } from './moonScene';
import { blockExternalNetwork } from './netBlock';

/**
 * LES LIEUX REMARQUABLES D'UNE LUNE, HORS VISITE (GAL-MOONS-DEPTH-001) : la fiche de Titan propose ses
 * mers, un clic plonge sur le lieu (le repère de formation se pose) et la note sourcée s'affiche avec
 * son lien UAI. La Lune et Mars y listent leurs sites d'atterrissage (lot 6), avec un bouton vers le prochain matin quand il y fait nuit. Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

test('Titan : un lieu remarquable plonge, pose son repère et cite ses sources', async ({
  page,
}) => {
  await page.goto('/?mode=explo&body=titan');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const place = page.locator('.bi-notable-place[data-place="Ligeia Mare"]');
  await expect(place).toBeVisible({ timeout: 30_000 });
  await place.dispatchEvent('click');
  await expect(page.locator('.bi-notable-note')).toContainText('170 m');
  await expect(page.locator('.bi-notable-sources a').first()).toHaveAttribute(
    'href',
    /^https:\/\/planetarynames\.wr\.usgs\.gov\/Feature\/\d+$/
  );
  await expect(page.locator('#formation-marker')).toBeVisible({
    timeout: 60_000,
  });
});

test('Lune : un site d’atterrissage dans la nuit propose le prochain matin, et y mène', async ({
  page,
}) => {
  // Deux jours avant la pleine lune, la face cachée est dans la nuit.
  await page.goto(`/?mode=explo&body=moon&date=${MOON_SCENE_DATE}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const block = page.locator('.bi-notable');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.bi-notable-label')).toContainText(
    'Landing sites'
  );
  // Replié d'abord : la liste est longue.
  await expect(block).not.toHaveAttribute('open', '');
  await block.locator('summary').dispatchEvent('click');
  await page
    .locator('.bi-notable-place[data-place="Chang\'e 4"]')
    .dispatchEvent('click');
  await expect(page.locator('.bi-notable-title')).toHaveText(
    /^Chang'e 4 · .*2019/
  );
  await expect(page.locator('.bi-notable-sources a')).toHaveAttribute(
    'href',
    /^https:\/\/nssdc\.gsfc\.nasa\.gov\//
  );
  await expect(page.locator('.bi-notable-night')).toBeVisible();
  // Les points d'impact suivent, dans leur propre liste.
  await expect(
    page.locator('.bi-impact-list [data-place="Apollo 13 S-IVB"]')
  ).toHaveCount(1);
  await page.locator('.bi-notable-morning').dispatchEvent('click');
  await expect(page.locator('.bi-notable-night')).toHaveCount(0, {
    timeout: 60_000,
  });
  // Le Soleil s'y lève après la pleine lune : la date de l'adresse suit.
  await expect
    .poll(() => new URL(page.url()).searchParams.get('date'), {
      timeout: 30_000,
    })
    .toMatch(/^2026-10-0[6-9]/);
  // La seconde liste, ce qui a frappé la Lune : son propre titre, et sa propre phrase.
  await expect(page.locator('.bi-impact-title')).toHaveText([
    /^Impact points \(\d+\)$/,
    /^Notable places \(\d+\)$/,
  ]);
  await page
    .locator('.bi-impact-list .bi-notable-place[data-place="Ranger 7"]')
    .dispatchEvent('click');
  await expect(page.locator('.bi-notable-title')).toHaveText(
    /^Ranger 7 · .*1964/
  );
  // La troisième, les lieux nommés par l'UAI, avec leur phrase.
  await page
    .locator('.bi-notable-list .bi-notable-place[data-place="Linne"]')
    .last()
    .dispatchEvent('click');
  await expect(page.locator('.bi-notable-title')).toHaveText(/^Linne · /);
});

test('un corps sans lieu remarquable n’affiche pas le bloc', async ({
  page,
}) => {
  await page.goto('/?mode=explo&body=jupiter');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
  await expect(page.locator('.bi-notable')).toBeHidden();
});

test('67P, sans aucun nom de l’UAI : Rosetta est dans sa fiche, et un clic y plonge', async ({
  page,
}) => {
  await page.goto(
    '/?mode=explo&body=churyumov-gerasimenko&date=2016-09-30T10:39:34Z'
  );
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const place = page.locator('.bi-notable-place[data-place="Rosetta"]');
  await expect(place).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.bi-notable-label')).toHaveText(
    'Landing sites (2)'
  );
  await place.dispatchEvent('click');
  await expect(page.locator('.bi-notable-title')).toContainText('Rosetta');
  await expect(page.locator('.bi-notable-sources')).toContainText(
    'NASA/JPL Horizons'
  );
  await expect(page.locator('#formation-marker')).toBeVisible({
    timeout: 60_000,
  });
});
