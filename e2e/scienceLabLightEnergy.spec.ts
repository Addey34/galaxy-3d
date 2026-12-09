import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';

/**
 * GAL-SCIENCE-LAB-002 : les expériences « Lumière et éclipses » et « Énergie stellaire et habitabilité » du
 * laboratoire. Ce que les scénarios fixent (le calcul est tenu par `labLightModel.test` et `labEnergyModel.test`) :
 *   - les deux se trouvent par la recherche universelle ET par le laboratoire ;
 *   - un réglage change les résultats ET tous les schémas ensemble (les grandeurs sont lues sur l'état de la vue) ;
 *   - une grandeur calculée, une constante de référence et un scénario portent chacun leur étiquette ;
 *   - une étoile libre hors du domaine de la zone habitable dit « non calculée » au lieu de supposer ;
 *   - l'instantané de l'archive n'est lu qu'au choix d'une étoile réelle ;
 *   - fermer le laboratoire n'en laisse rien, la scène est intacte.
 * Rendu logiciel : fenêtre 800 x 450, clics par `dispatchEvent` (le fil principal est saturé par la scène 3D).
 */
const PANEL = '#science-lab';

async function boot(page: Page, locale = 'en'): Promise<void> {
  await blockExternalNetwork(page);
  await page.setViewportSize({ width: 800, height: 450 });
  await page.addInitScript((lang) => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', lang);
  }, locale);
  await page.goto('/earth/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
}

async function openExperiment(page: Page, id: 'light' | 'energy') {
  // Le déclencheur bascule : ne le presser que si le laboratoire est fermé.
  if (!(await page.locator(PANEL).isVisible()))
    await page.locator('#lab-trigger').dispatchEvent('click');
  await expect(page.locator(PANEL)).toBeVisible({ timeout: 60_000 });
  await page.locator(`#lab-tab-${id}`).dispatchEvent('click');
  await expect(page.locator(`#lab-tab-${id}`)).toHaveAttribute(
    'aria-selected',
    'true'
  );
  const root = page.locator(id === 'light' ? '.lab-light' : '.lab-energy');
  await expect(root).toBeVisible({ timeout: 30_000 });
  return root;
}

/** Règle un curseur natif comme le ferait la personne : valeur puis événements `input` et `change`. */
async function setRange(
  page: Page,
  control: string,
  value: number
): Promise<void> {
  await page
    .locator(`input[data-control="${control}"]`)
    .evaluate((element, v) => {
      const input = element as HTMLInputElement;
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
}

test('la recherche universelle trouve les deux expériences et ouvre la bonne', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  for (const [query, label, tab] of [
    ['eclipses', 'Light and eclipses', 'light'],
    ['habitability', 'Stellar energy and habitability', 'energy'],
  ] as const) {
    await page.locator('#body-search-trigger').dispatchEvent('click');
    const input = page.locator('#palette-input');
    await expect(input).toBeVisible();
    await input.fill(query);
    const hit = page.locator('.palette-hit[data-kind="lab"]', {
      hasText: label,
    });
    await expect(hit.first()).toBeVisible({ timeout: 30_000 });
    await hit.first().dispatchEvent('click');
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(`#lab-tab-${tab}`)).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.keyboard.press('Escape');
    await expect(page.locator(PANEL)).toBeHidden();
  }
});

test('lumière : le point de départ, les types d’éclipse et la rareté suivent le réglage', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  const before = await page.evaluate(() => ({
    date: new URLSearchParams(location.search).get('date'),
    path: location.pathname,
    speed: document.getElementById('speed-value')?.textContent ?? '',
  }));
  const root = await openExperiment(page, 'light');

  // Quatre schémas, tous présents.
  for (const view of ['top', 'side', 'phase', 'sky'])
    await expect(root.locator(`svg[data-view="${view}"]`)).toBeVisible();

  // Nouvelle Lune sur le nœud, distances moyennes : la Lune est un peu plus petite que le Soleil, donc annulaire.
  await root.locator('[data-preset="solarAtNode"]').dispatchEvent('click');
  await expect(root).toHaveAttribute('data-solar', 'annular');
  await expect(root).toHaveAttribute('data-phase', 'new');
  // La Lune près du périgée : plus grande que le Soleil, donc totale.
  await setRange(page, 'moonDistance', 363_300);
  await expect(root).toHaveAttribute('data-solar', 'total');
  // La phase ne dépend pas de la distance : elle reste « nouvelle », et la part éclairée, à zéro.
  expect(Number(await root.getAttribute('data-illuminated'))).toBeLessThan(
    0.01
  );

  // Loin du nœud, au même alignement : aucune éclipse. C'est la rareté, rendue visible.
  await root.locator('[data-preset="solarOffNode"]').dispatchEvent('click');
  await expect(root).toHaveAttribute('data-solar', 'none');
  await expect(root).toHaveAttribute('data-lunar', 'none');

  // Pleine Lune sur le nœud : l'éclipse de Lune apparaît, la phase est « pleine ».
  await root.locator('[data-preset="lunarAtNode"]').dispatchEvent('click');
  await expect(root).toHaveAttribute('data-phase', 'full');
  await expect(root).toHaveAttribute('data-lunar', 'total');
  await expect(root).toHaveAttribute('data-solar', 'none');

  // Phase et occultation sont deux grandeurs distinctes, dites telles.
  await expect(root).toContainText('Share of the disc lit');
  await expect(root).toContainText('Share of the Sun’s area hidden');

  // Les constantes qui ne sont pas au catalogue portent leur étiquette.
  await expect(root.locator('.lab-tag--reference').first()).toHaveText(
    'Published reference constant'
  );
  // Un calcul n'est pas une prévision : l'avertissement du modèle est présent.
  await expect(root).toContainText('predicts no eclipse on any date');

  // La scène n'a pas bougé.
  const after = await page.evaluate(() => ({
    date: new URLSearchParams(location.search).get('date'),
    path: location.pathname,
    speed: document.getElementById('speed-value')?.textContent ?? '',
  }));
  expect(after).toEqual(before);
});

test('énergie : la loi en inverse du carré, l’albédo et la zone habitable', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  const root = await openExperiment(page, 'energy');
  await expect(root).toHaveAttribute('data-star', 'sun');

  // À 1 UA (le curseur logarithmique, au pas de 0,001, tombe à 0,3 % près), albédo 0, répartition uniforme :
  // 278,3 K ; la température d'équilibre est un scénario.
  await setRange(page, 'albedo', 0);
  // La position 1 UA sur l'axe logarithmique de 0,01 à 50 UA : log10(1/0,01) / log10(50/0,01) = 2/3,699.
  await setRange(page, 'distance', 2 / Math.log10(5000));
  await expect
    .poll(async () => Number(await root.getAttribute('data-flux')), {
      timeout: 10_000,
    })
    .toBeGreaterThan(1340);
  const flux1 = Number(await root.getAttribute('data-flux'));
  expect(flux1).toBeLessThan(1380);
  const teq1 = Number(await root.getAttribute('data-teq'));
  expect(teq1).toBeGreaterThan(277);
  expect(teq1).toBeLessThan(280);
  await expect(root).toHaveAttribute('data-placement', 'conservative');

  // Deux fois plus loin : le flux tombe au quart (log 2 / log 5000 de plus sur le curseur).
  await setRange(page, 'distance', (2 + Math.log10(2)) / Math.log10(5000));
  await expect
    .poll(async () => Number(await root.getAttribute('data-flux')))
    .toBeLessThan(flux1 / 3.9);
  const flux2 = Number(await root.getAttribute('data-flux'));
  expect(flux2).toBeGreaterThan(flux1 / 4.1);

  // Un albédo plus élevé refroidit : T_eq baisse à flux égal.
  const teqBefore = Number(await root.getAttribute('data-teq'));
  await setRange(page, 'albedo', 0.6);
  await expect
    .poll(async () => Number(await root.getAttribute('data-teq')))
    .toBeLessThan(teqBefore - 20);

  // Les natures sont dites : scénario, et la température d'équilibre de la Terre est CALCULÉE par le laboratoire
  // (éclairement solaire et albédo de Bond publié), non une constante publiée : GAL-SURFACE-SCIENCE-001.
  await expect(root.locator('.lab-tag--scenario').first()).toHaveText(
    'Hypothetical scenario'
  );
  await expect(
    root
      .locator('.lab-fig')
      .filter({ hasText: 'Equilibrium temperature of the Earth' })
      .locator('.lab-tag--calculated')
  ).toHaveText('Calculated by the lab');
  await expect(root).toContainText('This is not a surface temperature');
  // La Terre sert de vérification : 255,1 K calculé et la valeur imprimée par la NASA, nommée à part.
  await expect(root).toContainText('254.0 K');
});

test('énergie : une étoile hors domaine ne reçoit pas de zone, une étoile réelle est lue à la demande', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const archive: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/sky\/systems\//.test(request.url()))
      archive.push(request.url());
  });
  await boot(page);
  const root = await openExperiment(page, 'energy');
  await page.waitForTimeout(1000);
  expect(archive, 'paquets de l’archive lus à l’ouverture').toEqual([]);

  // Étoile libre : une naine rouge très froide, hors du domaine de Kopparapu et al. (2014).
  await page.locator('select.lab-select').selectOption('custom');
  await expect(root).toHaveAttribute('data-star', 'custom');
  await setRange(page, 'teff', 2300);
  await expect(root).toHaveAttribute('data-zone', 'outOfDomain');
  await expect(root).toContainText('The habitable zone is not calculated');

  // De nouveau dans le domaine : la zone existe.
  await setRange(page, 'teff', 3500);
  await expect(root).toHaveAttribute('data-zone', 'ok');

  // Une étoile réelle : l'instantané n'est lu qu'à ce choix, et le remerciement de la NASA est affiché.
  await page.locator('select.lab-select').selectOption('Proxima Cen');
  await expect(root).toHaveAttribute('data-star', 'Proxima Cen');
  await expect(root).toHaveAttribute('data-load-state', 'idle', {
    timeout: 60_000,
  });
  expect(archive.length, 'paquet de l’archive lu au choix').toBeGreaterThan(0);
  await expect(root).toContainText('NASA Exoplanet Archive');
  await expect(root.locator('.lab-energy-source')).toContainText(
    'This research has made use of the NASA Exoplanet Archive'
  );
  await expect(root.locator('[data-body="Proxima Cen b"]')).toBeVisible();
});

test('changer d’expérience puis fermer libère le laboratoire', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  await openExperiment(page, 'light');
  await page.locator('#lab-tab-energy').dispatchEvent('click');
  await expect(page.locator('.lab-energy')).toBeVisible();
  await expect(page.locator('.lab-light')).toHaveCount(0);
  await page.locator('#lab-tab-gravity').dispatchEvent('click');
  await expect(page.locator('.lab-energy')).toHaveCount(0);
  await expect(page.locator('.lab-card').first()).toBeVisible();
  // La fiche de classe imprimable prolonge la lumière.
  await page.locator('#lab-tab-light').dispatchEvent('click');
  await expect(page.locator('.lab-follow-activity')).toHaveAttribute(
    'href',
    '/activities/eclipse/'
  );
  await page.keyboard.press('Escape');
  await expect(page.locator(PANEL)).toBeHidden();
});

for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const) {
  test(`lumière et énergie à 390 px en ${locale} : axe et aucun débordement`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await boot(page, locale);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const id of ['light', 'energy'] as const) {
      await openExperiment(page, id);
      await page.waitForTimeout(600);
      const results = await new AxeBuilder({ page })
        .include(PANEL)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations,
        `${locale} / ${id}: ${JSON.stringify(results.violations, null, 2)}`
      ).toEqual([]);
      const overflow = await page.evaluate(() => {
        const root = document.querySelector('#science-lab') as HTMLElement;
        const out: string[] = [];
        for (const node of root.querySelectorAll<HTMLElement>('*')) {
          if (node.closest('.sr-only') || node instanceof SVGElement) continue;
          const over = node.scrollWidth - node.clientWidth;
          if (over > 1 && getComputedStyle(node).overflowX !== 'auto')
            out.push(`${node.className} +${over}px`);
        }
        return out;
      });
      expect(overflow, `${locale} / ${id}`).toEqual([]);
    }
  });
}
