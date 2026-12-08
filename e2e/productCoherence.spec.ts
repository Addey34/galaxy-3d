import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';
import { SOLAR, load, quiet } from './stellarAddressScenarios';

/**
 * GAL-PRODUCT-COHERENCE-001 : trois CONTINUITÉS entre expériences qui existaient chacune de leur côté.
 *   1. fiche du ciel d'un système d'exoplanètes -> LA planète choisie dans son exploration ;
 *   2. laboratoire -> visites guidées qui rejoignent les mondes montrés ;
 *   3. visite du voisinage solaire -> exploration du système de l'arrêt, puis retour à cet arrêt.
 * Chacune passe par la commande qui existe déjà (exploration du système, lecteur de visites, bouton de la fiche).
 */
test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
});

test('exoplanet card: a planet opens the exploration on THAT planet, and closing brings the card back', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await quiet(page);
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
  const card = page.locator('#exoplanet-card');
  await expect(card.locator('#exo-card-name')).toHaveText('TRAPPIST-1');
  await expect(card.locator('.exo-view-planet')).toHaveCount(7);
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
  await page.locator('#system-back').dispatchEvent('click');
  await expect(page.locator('#system-explorer')).toBeHidden({
    timeout: 30_000,
  });
  await expect(card).toBeVisible({ timeout: 30_000 });
});

test('laboratory: the worlds on show lead to the guided tours that reach them', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await quiet(page);
  await load(page, SOLAR);
  await page.locator('#lab-trigger').dispatchEvent('click');
  await expect(page.locator('#lab-experiment > *').first()).toBeVisible({
    timeout: 60_000,
  });
  // Gravité : Terre, Lune, Mars par défaut ; l'orbite : le trio de Jupiter.
  const follow = page.locator('.lab-follow-tour');
  await expect(follow.first()).toBeVisible();
  const gravity = await follow.allTextContents();
  await page.locator('#lab-tab-orbit').click();
  await expect
    .poll(async () => (await follow.allTextContents()).join('|'))
    .not.toBe(gravity.join('|'));
  await follow.first().dispatchEvent('click');
  await expect(page.locator('.stour-card')).toBeVisible({ timeout: 60_000 });
});

test('stellar visit: a stop with planets opens its system, and the visit resumes at that stop', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await quiet(page);
  await load(page, `${SOLAR}&view=neighbourhood&visit=neighbours&step=1`);
  await expect(page.locator('#stellar-visit-progress')).toHaveText(
    'Stop 2 of 7',
    { timeout: 90_000 }
  );
  const explore = page.locator('#stellar-visit-explore');
  await expect(explore).toBeVisible({ timeout: 60_000 });
  await explore.dispatchEvent('click');
  await expect(page.locator('#system-explorer')).toBeVisible({
    timeout: 90_000,
  });
  await page.locator('#system-back').dispatchEvent('click');
  await expect(page.locator('#system-explorer')).toBeHidden({
    timeout: 30_000,
  });
  const resume = page.locator('#stellar-visit-resume');
  await expect(resume).toBeVisible();
  await resume.dispatchEvent('click');
  await expect(page.locator('#stellar-visit-progress')).toHaveText(
    'Stop 2 of 7'
  );
});
