import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';

/**
 * GAL-DEEP-UNIVERSE-001 : la zone habitable CALCULÉE (et son absence dite), les rapports de périodes entre planètes
 * voisines (jamais « résonance »), la comparaison angulaire à la Lune d'un objet du ciel profond. Rien n'est inventé :
 * une donnée manquante donne « non calculée », et le test le prouve par un pulsar (sans rayon ni température) et par
 * TRAPPIST-1 (2 566 K, sous la validité de 2 600 K).
 */
const SOLAR = '/?mode=explo&body=neptune&date=2026-09-15T11:00:00Z';

async function quiet(page: Page, locale = 'en'): Promise<void> {
  await blockExternalNetwork(page);
  await page.addInitScript((l) => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', l);
  }, locale);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(SOLAR);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

async function explore(page: Page, host: string): Promise<void> {
  await expect(page.locator('#exoplanets-toggle')).toBeEnabled({
    timeout: 40_000,
  });
  await page.locator('#settings-trigger').dispatchEvent('click');
  await openSettingsTab(page, 'scene');
  if (!(await page.locator('#exoplanets-toggle').isChecked()))
    await page.locator('#exoplanets-toggle').check();
  const field = page.locator('#exoplanets-search');
  await field.fill(host);
  await field.press('Enter');
  await expect(page.locator('#exo-card-name')).toHaveText(host);
  await page.locator('#exo-card-explore').click();
  await expect(page.locator('#system-explorer')).toBeVisible({
    timeout: 60_000,
  });
}

const card = (page: Page) => page.locator('#system-card');
const planet = (page: Page, name: string) =>
  page.locator('#system-list button', { hasText: name }).first();

test.describe('GAL-DEEP-UNIVERSE-001', () => {
  test.setTimeout(240_000);

  test('Kepler-442 : zone calculée, flux reçu, position, bouton et note', async ({
    page,
  }) => {
    await quiet(page);
    await explore(page, 'Kepler-442');
    await expect(card(page)).toContainText('Habitable zone (computed)');
    await expect(card(page)).toContainText(
      '0.353 to 0.657 AU conservative; 0.279 to 0.693 AU optimistic'
    );
    const hz = page.locator('#system-hz');
    await expect(hz).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#system-hz-note')).toBeHidden();
    await hz.click();
    await expect(hz).toHaveAttribute('aria-pressed', 'true');
    const note = page.locator('#system-hz-note');
    await expect(note).toBeVisible();
    await expect(note).toContainText('not a verdict of habitability');
    await expect(note).toContainText('not thereby habitable');
    await planet(page, 'Kepler-442 b').click();
    await expect(card(page)).toContainText('Starlight received (computed)');
    await expect(card(page)).toContainText('0.723 times Earth');
    await expect(card(page)).toContainText('mean over an orbit 0.724 times');
    await expect(card(page)).toContainText('in the conservative zone');
    await expect(card(page)).toContainText('judged at the semi-major axis');
    const axe = await new AxeBuilder({ page })
      .include('#system-explorer')
      .analyze();
    expect(axe.violations).toEqual([]);
  });

  test('données manquantes : TRAPPIST-1 (hors validité) et un pulsar disent « non calculée », jamais une estimation', async ({
    page,
  }) => {
    await quiet(page);
    await explore(page, 'TRAPPIST-1');
    await expect(card(page)).toContainText('2,566 K');
    await expect(card(page)).toContainText('Not computed');
    await expect(card(page)).not.toContainText('conservative;');
    await page.locator('#system-hz').click();
    await expect(page.locator('#system-hz-note')).toContainText('Not computed');
    await planet(page, 'TRAPPIST-1 e').click();
    await expect(card(page)).not.toContainText('Starlight received');
    // Les rapports de périodes se montrent (périodes publiées) : « proche de », jamais « résonance ».
    await expect(card(page)).toContainText('close to 3:2');
    await expect(card(page)).toContainText('not a resonance');
    await expect(card(page)).not.toContainText(/in resonance/i);
  });

  test('excentricité : non publiée = pas de moyenne ; publiée égale à zéro = moyenne égale au flux', async ({
    page,
  }) => {
    await quiet(page);
    await explore(page, 'G 264-012');
    await planet(page, 'G 264-012 b').click();
    await expect(card(page)).toContainText('Starlight received (computed)');
    await expect(card(page)).toContainText('no orbital mean');
    await expect(card(page)).not.toContainText('mean over an orbit');
    await page.locator('#system-back').click();
    await expect(page.locator('#system-explorer')).toBeHidden();
    await explore(page, 'Proxima Cen');
    await planet(page, 'Proxima Cen b').click();
    await expect(card(page)).toContainText('0.539 times Earth');
    await expect(card(page)).toContainText('mean over an orbit 0.539 times');
    await expect(card(page)).toContainText('Period ratio');
    await expect(card(page)).toContainText(
      'if ratios were drawn log-uniformly between 1.05 and 6'
    );
    await expect(card(page)).toContainText(
      'neither an astrophysical probability'
    );
  });

  test('circumbinaire : la raison est dite (modèle à une étoile)', async ({
    page,
  }) => {
    await quiet(page);
    await explore(page, 'Kepler-16');
    await expect(card(page)).toContainText('orbit a pair of stars');
    await page.locator('#system-hz').click();
    await expect(page.locator('#system-hz-note')).toContainText(
      'orbit a pair of stars'
    );
  });

  test('un pulsar sans rayon ni température : « non calculée »', async ({
    page,
  }) => {
    await quiet(page);
    await explore(page, 'PSR B1257+12');
    await expect(card(page)).toContainText('Not computed');
    await expect(card(page)).not.toContainText('conservative;');
  });

  test('fiche d’un objet du ciel profond : comparaison angulaire à la Lune, sans taille physique', async ({
    page,
  }) => {
    await quiet(page, 'fr');
    await expect(page.locator('#deepsky-toggle')).toBeEnabled({
      timeout: 40_000,
    });
    await page.locator('#settings-trigger').dispatchEvent('click');
    await openSettingsTab(page, 'scene');
    await page.locator('#deepsky-toggle').check();
    const search = page.locator('#deepsky-search');
    await search.fill('M 31');
    await search.press('Enter');
    const facts = page.locator('#deepsky-card .exo-facts');
    await expect(facts).toContainText('Comparé à la Lune');
    await expect(facts).toContainText('Environ 5,7 fois le diamètre apparent');
    await expect(facts).toContainText('aucune taille physique');
  });
});
