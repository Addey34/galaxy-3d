import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';

/**
 * GAL-TRANSIT-PHASE-001 : le panneau « transit et phase » de la fiche d'une planète. Cinq niveaux de données, chacun
 * prouvé sur un vrai système : éphéméride complète (GJ 1214 b), publications mêlées refusées (TRAPPIST-1 b), simple
 * temps de conjonction sans transit détecté (Proxima b), excentricité extrême et référentiel supposé (HD 80606 b), et
 * rien à calculer (Teegarden b). La phase n'est JAMAIS une position 3D et le panneau ne dit jamais « observé ».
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

const panel = (page: Page) => page.locator('#system-transit');
async function open(page: Page, host: string, name: string): Promise<void> {
  await explore(page, host);
  await page.locator('#system-list button', { hasText: name }).first().click();
  await expect(panel(page)).toBeVisible({ timeout: 30_000 });
}
async function setUtc(page: Page, value: string): Promise<void> {
  const input = panel(page).locator('input[type="datetime-local"]');
  await input.fill(value);
  await input.dispatchEvent('change');
}

test.describe('GAL-TRANSIT-PHASE-001', () => {
  test.setTimeout(240_000);

  test('GJ 1214 b : éphéméride complète, phase à la date, transits calculés puis prédits, courbe MODÈLE', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'GJ 1214', 'GJ 1214 b');
    const p = panel(page);
    await expect(p).toContainText('Reference mid-transit time (T0)');
    await expect(p).toContainText('BJD-TDB');
    await expect(p).toContainText('Transit duration');
    await expect(p).toContainText(
      'Galaxy holds no individual transit observations'
    );
    await expect(p).not.toContainText(/observed transit/i);
    // Le milieu de transit de référence : phase 0, transit de référence.
    await p.getByRole('button', { name: 'Reference transit' }).click();
    await expect(p.locator('.tp-readout')).toContainText('0.0000');
    await expect(p.locator('.tp-events')).toContainText('Reference (T0)');
    // Deux ans plus tard : la phase est encore connue (période à 2e-8 j), des transits calculés et prédits.
    await setUtc(page, '2030-01-01T00:00');
    await expect(p.locator('.tp-events')).toContainText('Predicted, future');
    await expect(p.locator('.tp-events li')).toHaveCount(3);
    // Un siècle plus tard : la phase n'est plus « connue » seulement si l'incertitude dépasse 5 % ; ici elle reste connue.
    await setUtc(page, '2100-01-01T00:00');
    await expect(p.locator('.tp-readout')).toContainText(/±/);
    // Courbe de lumière : un modèle, dit tel quel, et sa géométrie.
    await expect(p).toContainText('model, not a measurement');
    await expect(p.locator('svg.tp-svg')).toHaveCount(2);
    // Transit précédent / suivant : la date change dans le sens demandé.
    const before = await p.locator('input[type="datetime-local"]').inputValue();
    await p.getByRole('button', { name: 'Next transit' }).click();
    const after = await p.locator('input[type="datetime-local"]').inputValue();
    expect(after > before).toBe(true);
    await p.getByRole('button', { name: 'Previous transit' }).click();
    await p.getByRole('button', { name: 'Previous transit' }).click();
    expect(
      (await p.locator('input[type="datetime-local"]').inputValue()) < before
    ).toBe(true);
    const results = await new AxeBuilder({ page })
      .include('#system-explorer')
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('TRAPPIST-1 b : T0 et période de deux publications, le calcul est REFUSÉ et les deux sont nommées', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'TRAPPIST-1', 'TRAPPIST-1 b');
    const p = panel(page);
    await expect(p).toContainText('two different publications');
    await expect(p).toContainText('Ducrot');
    await expect(p.locator('input[type="datetime-local"]')).toHaveCount(0);
    // La courbe modèle, elle, ne dépend pas du temps : elle reste.
    await expect(p).toContainText('model, not a measurement');
  });

  test('Proxima b : un temps de conjonction (pas un transit), deux publications mêlées : refus, et pas de courbe', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'Proxima Cen', 'Proxima Cen b');
    const p = panel(page);
    await expect(p).toContainText(
      'does not class this planet as detected in transit'
    );
    await expect(p).toContainText('two different publications');
    await expect(p).toContainText('No light curve');
  });

  test('HD 3167 d : conjonction calculable (même publication), sans transit détecté ni courbe', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'HD 3167', 'HD 3167 d');
    const p = panel(page);
    await expect(p).toContainText(
      'does not class this planet as detected in transit'
    );
    // Conjonction : intitulés, événements, phase et figures disent « conjonction », jamais « transit ».
    await expect(
      p.getByRole('button', { name: 'Previous conjunction' })
    ).toBeVisible();
    await expect(
      p.getByRole('button', { name: 'Next conjunction' })
    ).toBeVisible();
    await expect(
      p.getByRole('button', { name: 'Reference transit' })
    ).toHaveCount(0);
    await p.getByRole('button', { name: 'Reference conjunction' }).click();
    await expect(p.locator('.tp-events')).toContainText(
      'Reference conjunction (T0)'
    );
    await expect(p.locator('.tp-readout')).toContainText('0 = conjunction');
    await expect(p).toContainText('No light curve: no transit is detected');
    await expect(p).toContainText('no transit geometry is drawn');
  });

  test('HD 80606 b : excentricité 0,93, référentiel « BJD » supposé et son plancher dits', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'HD 80606', 'HD 80606 b');
    const p = panel(page);
    await expect(p).toContainText('time scale or origin is assumed');
    await p.getByRole('button', { name: 'Reference transit' }).click();
    await expect(p.locator('.tp-events')).toContainText('Reference (T0)');
    // Quatre-vingt-dix ans plus tard (290 périodes de 111 jours) : l'incertitude croît, la borne est affichée.
    await setUtc(page, '2050-01-01T00:00');
    await expect(p.locator('.tp-readout')).toContainText(/at most ±|Not known/);
    await expect(p).toContainText(
      'geometric parameters come from different publications'
    );
  });
  test('phase non connue : ni planète ni curseur dessinés, le modèle statique reste', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, 'HD 715', 'HD 715 b');
    const p = panel(page);
    await setUtc(page, '2900-01-01T00:00');
    await expect(p.locator('.tp-readout')).toContainText('Not known');
    await expect(p.locator('.tp-planet')).toHaveCount(0);
    await expect(p.locator('.tp-cursor')).toHaveCount(0);
    await expect(p).toContainText('the planet is not drawn');
    await expect(p.locator('.tp-curve')).toHaveCount(1);
  });

  test('Teegarden b : aucun temps de transit publié, aucune phase', async ({
    page,
  }) => {
    await quiet(page);
    await open(page, "Teegarden's Star", "Teegarden's Star b");
    const p = panel(page);
    await expect(p).toContainText('No reference transit time is published');
    await expect(p.locator('input[type="datetime-local"]')).toHaveCount(0);
  });

  test('en français à 390 px : aucun débordement, mêmes états', async ({
    page,
  }) => {
    await quiet(page, 'fr');
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'GJ 1214', 'GJ 1214 b');
    const p = panel(page);
    await expect(p).toContainText('Transit et phase (calculés)');
    await expect(p).toContainText(
      'Courbe de lumière simplifiée (modèle, pas une mesure)'
    );
    await p.getByRole('button', { name: 'Transit de référence' }).click();
    const overflow = await page.evaluate(() => {
      const bad: string[] = [];
      for (const n of document.querySelectorAll('#system-transit *')) {
        if (n.closest('.sr-only')) continue;
        const r = n.getBoundingClientRect();
        if (r.width > 0 && r.right > window.innerWidth + 1)
          bad.push(
            `${n.tagName}.${(n as HTMLElement).className} ${Math.round(r.right)}`
          );
      }
      return bad;
    });
    expect(overflow).toEqual([]);
  });
});
