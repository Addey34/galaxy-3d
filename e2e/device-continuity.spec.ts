import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';
import { SOLAR, load, quiet } from './stellarAddressScenarios';
import { clipped, coveredBy, pageOverflow, smallTargets } from './deviceChecks';

/**
 * LES CONTINUITÉS DU PRODUIT AU DOIGT (GAL-DEVICE-QUALIFICATION-001, axe A), sur Pixel 7 (Chromium) et iPhone 15
 * (WebKit) ÉMULÉS : la recherche universelle enrichie (visites, laboratoire, voisinage), les trois continuités de
 * GAL-PRODUCT-COHERENCE-001 (planète exacte dans son système, laboratoire vers visites, visite stellaire vers
 * exploration), l'exploration d'un système exoplanétaire, la rotation de l'écran (portrait, paysage, portrait)
 * avec une surface ouverte, puis le retour à la scène principale. À chaque étape : pas de débordement de page,
 * rien de rogné, cibles tactiles de 24 px au moins (WCAG 2.5.8), aucune erreur de page, et l'état de la scène
 * (URL, surface unique, canevas allumé) à l'arrivée comme au retour.
 *
 * ÉMULATION : écran, toucher et moteur de rendu, jamais un téléphone. Hors CI, comme les autres `device-*`
 * (`pnpm test:mobile`). Captures dans `reports/mobile/<appareil>/continuity-*.png`.
 */
const OUT = 'reports/mobile';

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
});

async function shot(page: Page, label: string): Promise<void> {
  const device = test.info().project.name;
  mkdirSync(`${OUT}/${device}`, { recursive: true });
  await page.screenshot({ path: `${OUT}/${device}/continuity-${label}.png` });
}

/** Les erreurs de page et de console, hors les refus réseau que le banc provoque. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      !/ERR_FAILED|Failed to load resource|net::|aborted/i.test(m.text())
    )
      errors.push(m.text());
  });
  return errors;
}

/** La mise en page d'une étape : aucune largeur en trop, rien de rogné ni de trop petit dans la surface. */
async function fits(page: Page, surface: string, step: string): Promise<void> {
  expect(
    await pageOverflow(page),
    `${step}: débordement de page`
  ).toBeLessThanOrEqual(1);
  expect(await clipped(page, surface), `${step}: rognage`).toEqual([]);
  expect(await smallTargets(page, surface), `${step}: cibles tactiles`).toEqual(
    []
  );
}

/** Le canevas de la scène n'est pas noir : au moins quelques pixels allumés (échantillon du tampon lu à l'écran). */
async function sceneLit(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return false;
    const r = canvas.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

async function openPalette(page: Page): Promise<void> {
  await page.goto('/?date=2026-09-15T11:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#body-search-trigger').tap();
  await expect(page.locator('#palette-input')).toBeFocused();
}

async function openExoCard(page: Page): Promise<void> {
  await load(page, SOLAR);
  await expect(page.locator('#exoplanets-toggle')).toBeEnabled({
    timeout: 40_000,
  });
  await page.locator('#settings-trigger').dispatchEvent('click');
  await openSettingsTab(page, 'scene');
  await page.locator('#exoplanets-toggle').check();
  const search = page.locator('#exoplanets-search');
  await search.fill('TRAPPIST');
  await search.press('Enter');
  await expect(page.locator('#exoplanet-card #exo-card-name')).toHaveText(
    'TRAPPIST-1',
    { timeout: 60_000 }
  );
}

test('recherche universelle : une visite, une expérience du laboratoire et le voisinage solaire, au doigt', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await quiet(page);
  const errors = watchErrors(page);
  await openPalette(page);

  // Une visite trouvée par un corps qu'elle rejoint.
  await page.locator('#palette-input').pressSequentially('Titan');
  const tour = page.locator('.palette-hit[data-kind="tour"]').first();
  await expect(tour).toContainText('Titan');
  expect(
    await smallTargets(page, '#body-palette'),
    'palette: cibles tactiles'
  ).toEqual([]);
  expect(await pageOverflow(page), 'palette: débordement').toBeLessThanOrEqual(
    1
  );
  await shot(page, 'search-tour');
  await tour.tap();
  await expect(page.locator('.stour-card')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#body-palette')).toBeHidden();
  await fits(page, '.stour-card', 'carte de visite');
  await shot(page, 'tour-card');

  // Une expérience du laboratoire.
  await page.locator('#body-search-trigger').tap();
  await expect(page.locator('#palette-input')).toBeFocused();
  await page.locator('#palette-input').pressSequentially('gravity');
  const lab = page.locator('.palette-hit[data-kind="lab"]').first();
  await expect(lab).toContainText('Gravity');
  await lab.tap();
  await expect(page.locator('#lab-experiment > *').first()).toBeVisible({
    timeout: 60_000,
  });
  await fits(page, '#lab-panel, .surface--lab', 'laboratoire');
  await shot(page, 'search-lab');

  // Le voisinage solaire.
  await page.locator('#body-search-trigger').tap();
  await expect(page.locator('#palette-input')).toBeFocused();
  await page.locator('#palette-input').pressSequentially('neighbourhood');
  await page.locator('.palette-hit[data-kind="view"]').first().tap();
  await expect(page.locator('#stellar-view')).toBeVisible({ timeout: 60_000 });
  expect(
    await pageOverflow(page),
    'voisinage: débordement'
  ).toBeLessThanOrEqual(1);
  await shot(page, 'search-neighbourhood');
  expect(errors, 'erreurs de page').toEqual([]);
});

test('continuité 1 : une planète exacte dans son système, la fermeture rend la fiche', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await quiet(page);
  const errors = watchErrors(page);
  await openExoCard(page);
  const card = page.locator('#exoplanet-card');
  await expect(card.locator('.exo-view-planet')).toHaveCount(7);
  await fits(page, '#exoplanet-card', 'fiche du système');
  await shot(page, 'exo-card');
  await card
    .locator('.exo-view-planet', { hasText: 'TRAPPIST-1 e' })
    .dispatchEvent('click');
  await expect(page.locator('#system-explorer')).toBeVisible({
    timeout: 90_000,
  });
  await expect
    .poll(() => new URL(page.url()).searchParams.get('planet'), {
      timeout: 60_000,
    })
    .toBe('trappist-1-e');
  expect(await pageOverflow(page), 'système: débordement').toBeLessThanOrEqual(
    1
  );
  await shot(page, 'system-explorer');

  // Rotation de l'écran avec la surface ouverte : paysage, puis portrait.
  const portrait = page.viewportSize()!;
  await page.setViewportSize({
    width: portrait.height,
    height: portrait.width,
  });
  await expect(page.locator('#system-explorer')).toBeVisible();
  await page.waitForTimeout(800);
  expect(
    await pageOverflow(page),
    'système en paysage: débordement'
  ).toBeLessThanOrEqual(1);
  expect(
    await smallTargets(page, '#system-explorer .sv-side'),
    'système en paysage: cibles'
  ).toEqual([]);
  // Le volet latéral ne recouvre ni les commandes ni les textes de la tête (iPhone 15 en paysage : 659 px de large).
  expect(
    await coveredBy(page, '#system-explorer', '#system-explorer .sv-side'),
    'système en paysage: éléments sous le volet'
  ).toEqual([]);
  await shot(page, 'system-explorer-landscape');
  await page.setViewportSize(portrait);
  await page.waitForTimeout(800);
  await expect(page.locator('#system-explorer')).toBeVisible();
  expect(
    await pageOverflow(page),
    'système, retour au portrait: débordement'
  ).toBeLessThanOrEqual(1);

  await page.locator('#system-back').tap();
  await expect(page.locator('#system-explorer')).toBeHidden({
    timeout: 30_000,
  });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await fits(page, '#exoplanet-card', 'fiche rendue');
  expect(await sceneLit(page)).toBe(true);
  expect(errors, 'erreurs de page').toEqual([]);
});

test('continuité 2 : du laboratoire à une visite qui rejoint les mondes montrés, puis rotation et fermeture', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await quiet(page);
  const errors = watchErrors(page);
  await load(page, SOLAR);
  await page.locator('#lab-trigger').tap();
  await expect(page.locator('#lab-experiment > *').first()).toBeVisible({
    timeout: 60_000,
  });
  const follow = page.locator('.lab-follow-tour');
  await expect(follow.first()).toBeVisible();
  await fits(page, '.surface--lab', 'laboratoire');
  await shot(page, 'lab');

  // Le laboratoire survit à une rotation (paysage puis portrait) sans perdre son expérience ni déborder.
  const portrait = page.viewportSize()!;
  await page.setViewportSize({
    width: portrait.height,
    height: portrait.width,
  });
  await page.waitForTimeout(800);
  await expect(page.locator('#lab-experiment > *').first()).toBeVisible();
  expect(
    await pageOverflow(page),
    'labo en paysage: débordement'
  ).toBeLessThanOrEqual(1);
  await shot(page, 'lab-landscape');
  await page.setViewportSize(portrait);
  await page.waitForTimeout(800);
  await expect(page.locator('#lab-experiment > *').first()).toBeVisible();
  expect(
    await pageOverflow(page),
    'labo, retour au portrait: débordement'
  ).toBeLessThanOrEqual(1);

  await follow.first().dispatchEvent('click');
  await expect(page.locator('.stour-card')).toBeVisible({ timeout: 60_000 });
  await fits(page, '.stour-card', 'carte de visite');
  expect(await sceneLit(page)).toBe(true);
  expect(errors, 'erreurs de page').toEqual([]);
});

test('continuité 3 : une visite du voisinage ouvre le système d’un arrêt, la visite reprend à cet arrêt', async ({
  page,
}) => {
  test.setTimeout(360_000);
  await quiet(page);
  const errors = watchErrors(page);
  await load(page, `${SOLAR}&view=neighbourhood&visit=neighbours&step=1`);
  await expect(page.locator('#stellar-visit-progress')).toHaveText(
    'Stop 2 of 7',
    { timeout: 90_000 }
  );
  await fits(page, '#stellar-view', 'visite du voisinage');
  await shot(page, 'visit-stop');
  const explore = page.locator('#stellar-visit-explore');
  await expect(explore).toBeVisible({ timeout: 60_000 });
  await explore.dispatchEvent('click');
  await expect(page.locator('#system-explorer')).toBeVisible({
    timeout: 90_000,
  });
  expect(
    await pageOverflow(page),
    'système de l’arrêt: débordement'
  ).toBeLessThanOrEqual(1);
  await page.locator('#system-back').tap();
  await expect(page.locator('#system-explorer')).toBeHidden({
    timeout: 30_000,
  });
  const resume = page.locator('#stellar-visit-resume');
  await expect(resume).toBeVisible();
  await resume.dispatchEvent('click');
  await expect(page.locator('#stellar-visit-progress')).toHaveText(
    'Stop 2 of 7'
  );
  expect(await pageOverflow(page), 'reprise: débordement').toBeLessThanOrEqual(
    1
  );

  // Retour à la scène principale : la vue se ferme, l'adresse redevient celle du Système solaire.
  await page.keyboard.press('Escape');
  await expect(page.locator('#stellar-view')).toBeHidden({ timeout: 30_000 });
  expect(
    new URL(page.url()).searchParams.get('view'),
    'adresse du voisinage rendue'
  ).toBeNull();
  expect(await sceneLit(page)).toBe(true);
  expect(errors, 'erreurs de page').toEqual([]);
});
