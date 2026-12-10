import { expect, test, type Page } from '@playwright/test';
import { clickWhenInteractive } from './mainThread';
import { diveToPluto } from './surfaceMeasureSupport';
import { prepareSurfacePage } from './surfaceTiles';

/**
 * LA RECHERCHE ET LA CARTE DE MESURE NE SE SUPERPOSENT PLUS (GAL-ATMOSPHERE-SCIENCE-002, défaut trouvé en production
 * après GAL-SURFACE-SCIENCE-001).
 *
 * Le défaut : la palette de recherche (ancrée en haut à gauche, jusqu'à 34 rem) et la carte de mesure (ancrée en bas à
 * gauche) sont deux `.surface` de la MÊME couche ; la carte, plus récente dans le document, passait dessus, et à
 * 1280 x 720 les derniers résultats tombaient sous son en-tête : un clic réel était intercepté. La cause n'était pas
 * un z-index mais l'absence de la carte dans le coordinateur des surfaces (`ui/overlayCoordinator`) : ouvrir la
 * palette fermait la fiche, pas la carte. Elle cède désormais à toute autre surface qui s'ouvre.
 *
 * Ce que ce fichier prouve : un VRAI clic de Playwright (jamais `dispatchEvent`, qui masquerait l'interception, et
 * Playwright refuse un clic dont la cible est couverte) sur le résultat le plus bas de la palette, la carte ouverte ;
 * le clavier ; le focus ; la fermeture ; l'état de visée. La géométrie est propre au gabarit : 800 x 450 couvre cinq
 * résultats à l'arrivée du défaut (mesuré), 1280 x 720 trois ; les deux sont des fenêtres BUREAU courtes. La fenêtre
 * est réduite, sans changer ce qui est prouvé : en rendu logiciel le coût d'image est un nombre de pixels.
 */
test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

async function openCard(page: Page): Promise<void> {
  const card = page.locator('#surface-measure');
  // Une fiche repliée (téléphone) se déplie par sa bascule : le bouton de mesure est dans la fiche.
  const toggle = page.locator('#body-info .bi-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await clickWhenInteractive(page, toggle);
  await clickWhenInteractive(page, page.locator('#measure-open'));
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('body')).toHaveClass(/sm-armed/);
}

/** Les résultats visibles de la palette et ce qui est réellement sous le centre de chacun. */
async function paletteCoverage(
  page: Page
): Promise<{ id: string; covered: boolean }[]> {
  return page.evaluate(() => {
    const panel = document
      .getElementById('body-palette')!
      .getBoundingClientRect();
    return [
      ...document.querySelectorAll<HTMLElement>('#body-palette .palette-hit'),
    ]
      .map((item) => ({ item, box: item.getBoundingClientRect() }))
      .filter(
        ({ box }) =>
          box.height > 0 &&
          box.top >= panel.top &&
          box.bottom <= panel.bottom &&
          box.bottom <= window.innerHeight
      )
      .map(({ item, box }) => {
        const top = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2
        );
        return { id: item.id, covered: !item.contains(top) };
      });
  });
}

for (const size of [
  { name: 'desktop, short window', width: 800, height: 450 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test(`search results stay reachable with the measure card open (${size.name})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await diveToPluto(page);
    await openCard(page);
    const card = page.locator('#surface-measure');

    await test.step('opening the search yields to nothing: the card steps aside', async () => {
      await page.locator('#body-search-trigger').click();
      await page.locator('#palette-input').fill('Pluto');
      await page.locator('#palette-hit-0').waitFor({ timeout: 15_000 });
      await expect(card).toBeHidden();
      await expect(page.locator('body')).not.toHaveClass(/sm-armed/);
      // Le focus est dans le champ de recherche : la fermeture de la carte ne le reprend pas pour son déclencheur.
      await expect(page.locator('#palette-input')).toBeFocused();
    });

    await test.step('every visible result answers a pointer, the lowest one gets a REAL click', async () => {
      const coverage = await paletteCoverage(page);
      expect(coverage.length).toBeGreaterThan(2);
      expect(coverage.filter((c) => c.covered)).toEqual([]);
      const lowest = coverage.at(-1)!;
      await page.locator(`#${lowest.id}`).click({ timeout: 10_000 });
      await expect(page.locator('#body-palette')).toBeHidden();
    });
  });
}

test('keyboard: the card yields to the search, the choice is made without a pointer, nothing stays armed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await diveToPluto(page);
  await openCard(page);
  const card = page.locator('#surface-measure');
  await page.locator('#body-search-trigger').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#palette-input')).toBeFocused();
  await expect(card).toBeHidden();
  await page.keyboard.type('Charon');
  await page.locator('#palette-hit-0').waitFor({ timeout: 15_000 });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#body-palette')).toBeHidden();
  await expect(card).toBeHidden();
  await expect(page.locator('body')).not.toHaveClass(/sm-armed/);
  // Choisir un autre corps ne laisse pas une mesure de Pluton : la carte rouverte repart vide.
  await expect(
    page.locator('#surface-measure .sm-point[data-set="true"]')
  ).toHaveCount(0);
});

test('Escape closes the search and leaves the card closed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 450 });
  await diveToPluto(page);
  await openCard(page);
  await page.locator('#body-search-trigger').click();
  await expect(page.locator('#surface-measure')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#body-palette')).toBeHidden();
  await expect(page.locator('#surface-measure')).toBeHidden();
});
