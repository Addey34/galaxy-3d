import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { injectCss } from './injectCss';
import { SOLAR, load, quiet } from './stellarAddressScenarios';

/**
 * GAL-EXOPLANET-PERMALINK-001 : l'instant du panneau de transit (`tt=`) dans l'adresse. Il est propre à la planète
 * choisie, distinct de `date=` (l'horloge du Système solaire), écrit sans ajouter d'entrée d'historique, relu à
 * l'ouverture d'un lien, refusé proprement quand la planète n'a pas d'éphéméride propagable ou que la valeur est
 * invalide. Planètes témoins : HD 3167 b et c (éphéméride complète), TRAPPIST-1 b (publications mêlées : refus).
 */
const panel = (page: Page) => page.locator('#system-transit');
const input = (page: Page) =>
  panel(page).locator('input[type="datetime-local"]');
const search = (page: Page): URLSearchParams =>
  new URLSearchParams(new URL(page.url()).search);
const sky = (host: string, planet: string, tt?: string): string =>
  `${SOLAR}&view=system&host=${host}&planet=${planet}${tt ? `&tt=${tt}` : ''}`;

async function setUtc(page: Page, value: string): Promise<void> {
  await input(page).fill(value);
  await input(page).dispatchEvent('change');
}

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.setViewportSize({ width: 1280, height: 800 });
});

test.describe('GAL-EXOPLANET-PERMALINK-001', () => {
  test.setTimeout(240_000);

  test('lien froid, choix, planète voisine, historique et partage', async ({
    page,
  }) => {
    await quiet(page);
    await load(page, sky('hd-3167', 'hd-3167-b', '2030-01-01T12:30Z'));
    await expect(panel(page)).toBeVisible({ timeout: 60_000 });
    // Entrée directe : l'instant du lien est celui du panneau, la date solaire n'est pas touchée.
    await expect(input(page)).toHaveValue('2030-01-01T12:30');
    await expect.poll(() => search(page).get('tt')).toBe('2030-01-01T12:30Z');
    expect(search(page).get('date')).toBe('2026-09-15T11:00:00Z');
    const entries = await page.evaluate(() => window.history.length);

    // Un nouvel instant : l'adresse le suit, sans entrée d'historique, `date=` intact.
    await setUtc(page, '2031-06-15T03:00');
    await expect.poll(() => search(page).get('tt')).toBe('2031-06-15T03:00Z');
    expect(search(page).get('date')).toBe('2026-09-15T11:00:00Z');
    await panel(page).getByRole('button', { name: 'Next transit' }).click();
    await expect
      .poll(() => search(page).get('tt'))
      .not.toBe('2031-06-15T03:00Z');
    expect(await page.evaluate(() => window.history.length)).toBe(entries);

    // Le partage copie cette adresse (le bouton relit `location.href`) : `tt` y est.
    expect(page.url()).toContain('tt=');

    // Une autre planète : l'instant de la première ne lui est pas donné.
    const chosen = await input(page).inputValue();
    await page
      .locator('#system-list button', { hasText: 'HD 3167 c' })
      .first()
      .click();
    await expect.poll(() => search(page).get('planet')).toBe('hd-3167-c');
    await expect.poll(() => search(page).get('tt')).toBeNull();
    await expect(input(page)).toBeVisible({ timeout: 30_000 });
    expect(await input(page).inputValue()).not.toBe(chosen);
    // Et la première retrouve SON instant.
    await page
      .locator('#system-list button', { hasText: 'HD 3167 b' })
      .first()
      .click();
    await expect(input(page)).toHaveValue(chosen);
    await expect.poll(() => search(page).get('tt')).not.toBeNull();

    const results = await new AxeBuilder({ page })
      .include('#system-explorer')
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('planète sans éphéméride propagable : l’instant du lien est refusé, dit, et retiré de l’adresse', async ({
    page,
  }) => {
    await quiet(page);
    await load(page, sky('trappist-1', 'trappist-1-b', '2030-01-01T12:30Z'));
    await expect(panel(page)).toBeVisible({ timeout: 60_000 });
    await expect(panel(page)).toContainText('two different publications');
    await expect(panel(page)).toContainText('were not applied');
    await expect(input(page)).toHaveCount(0);
    await expect.poll(() => search(page).get('tt')).toBeNull();
    expect(search(page).get('planet')).toBe('trappist-1-b');
  });

  test('voisinage : même contrat, la planète du lien reste dans l’adresse et l’instant refusé en part', async ({
    page,
  }) => {
    await quiet(page);
    await load(
      page,
      `${SOLAR}&view=neighbourhood&star=proxima-centauri&explore=1&planet=proxima-cen-b&tt=2030-01-01T12:30Z`
    );
    await expect(panel(page)).toContainText('were not applied', {
      timeout: 60_000,
    });
    await expect.poll(() => search(page).get('tt')).toBeNull();
    expect(search(page).get('planet')).toBe('proxima-cen-b');
    expect(search(page).get('explore')).toBe('1');
  });

  test('valeurs invalides : ignorées, état propre, jamais une erreur', async ({
    page,
  }) => {
    await quiet(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await load(page, sky('hd-3167', 'hd-3167-b', '2030-02-31T99:99Z'));
    await expect(panel(page)).toBeVisible({ timeout: 60_000 });
    await expect(input(page)).toBeVisible();
    await expect.poll(() => search(page).get('tt')).toBeNull();
    expect(errors).toEqual([]);
  });

  test('Retour et Suivant : l’exploration rouverte retrouve la planète et son instant', async ({
    page,
  }) => {
    await quiet(page);
    await load(page, sky('hd-3167', 'hd-3167-b', '2030-01-01T12:30Z'));
    await expect(input(page)).toHaveValue('2030-01-01T12:30', {
      timeout: 60_000,
    });
    await page.locator('#system-back').click();
    await expect(page.locator('#system-explorer')).toBeHidden({
      timeout: 30_000,
    });
    await expect.poll(() => search(page).get('tt')).toBeNull();
    // Une entrée d'historique à elle (comme celle qu'ajoute l'ouverture par un geste), puis Retour et Suivant.
    const url = sky('hd-3167', 'hd-3167-b', '2030-01-01T12:30Z');
    await page.evaluate((u) => {
      window.history.pushState(null, '', u);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, url);
    await expect(input(page)).toHaveValue('2030-01-01T12:30', {
      timeout: 60_000,
    });
    await page.goBack();
    await expect(page.locator('#system-explorer')).toBeHidden({
      timeout: 30_000,
    });
    expect(search(page).get('tt')).toBeNull();
    await page.goForward();
    await expect(page.locator('#system-explorer')).toBeVisible({
      timeout: 60_000,
    });
    await expect(input(page)).toHaveValue('2030-01-01T12:30');
    expect(search(page).get('tt')).toBe('2030-01-01T12:30Z');
  });

  test('en français, à 390 px : rien ne déborde', async ({ page }) => {
    await quiet(page, 'fr');
    await page.setViewportSize({ width: 390, height: 844 });
    await load(page, sky('trappist-1', 'trappist-1-b', '2030-01-01T12:30Z'));
    await expect(panel(page)).toContainText('n’ont pas été appliquées', {
      timeout: 60_000,
    });
    await injectCss(
      page,
      '#system-explorer * { letter-spacing: 1px !important; }'
    );
    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('#system-transit *'))
        .filter((e) => !e.classList.contains('sr-only'))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)
          );
        })
        .map((e) => e.className)
    );
    expect(overflow).toEqual([]);
  });
});
