import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { openSettingsTab } from './settingsTab';
import { load, quiet, SOLAR } from './stellarAddressScenarios';

/**
 * LA BARRE DES ÉCHELLES (GAL-UNIVERSE-CONTINUITY-001) : du Système solaire au Groupe local sans repasser
 * par les Réglages. Ce qu'on prouve : une seule vue à la fois (une seule boucle), la date de la scène
 * intacte, une entrée d'historique par bascule (Retour et Suivant du navigateur), le bouton « Système
 * solaire » qui revient d'un coup à la scène quel que soit le chemin, la visite du voisinage qui se
 * poursuit dans l'espace profond, la lecture de l'échelle, et la tenue à 390 px.
 */

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
});

const stellar = (page: Page) => page.locator('#stellar-view');
const deep = (page: Page) => page.locator('#deep-space-view');
const param = (page: Page, key: string): string | null =>
  new URL(page.url()).searchParams.get(key);

async function openNeighbourhood(page: Page): Promise<void> {
  await page.locator('#settings-trigger').dispatchEvent('click');
  await expect(page.locator('#orbit-options')).toBeVisible();
  await openSettingsTab(page, 'scene');
  await page.locator('#stellar-open').click();
  await expect(stellar(page)).toBeVisible({ timeout: 60_000 });
}

/** La barre de la vue ouverte : un barreau courant, et une seule vue dans le document. */
async function expectRung(page: Page, rung: string): Promise<void> {
  await expect(page.locator('.stellar-view')).toHaveCount(1, {
    timeout: 60_000,
  });
  await expect(
    page.locator('.scale-ladder [aria-current="true"]')
  ).toHaveAttribute('data-rung', rung);
}

async function sceneClock(page: Page): Promise<string> {
  const day = await page.locator('#date-input').inputValue();
  return day;
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 800, height: 450 } });

  test('du voisinage au Groupe local et retour, avec l’historique et la date', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await quiet(page);
    await load(page, SOLAR);
    const day = await sceneClock(page);
    await openNeighbourhood(page);
    await expectRung(page, 'neighbourhood');
    const ladder = page.locator('.scale-ladder');
    // Quatre barreaux ; le Système solaire est le bouton « Retour » de la vue, pas un second bouton.
    await expect(ladder.locator('button')).toHaveCount(4);
    await expect(page.locator('#stellar-back')).toBeVisible();
    await expect(ladder).toHaveAttribute(
      'aria-label',
      'Scales of the Universe'
    );
    await expect(ladder.locator('.scale-ladder-reading')).toContainText('5 pc');
    await expect(ladder.locator('.scale-ladder-reading')).toContainText(
      '34,000 times the radius of the outermost planet'
    );

    // Au CLAVIER, et le focus reste dans la barre de la vue ouverte : on monte sans retabuler.
    await ladder.locator('[data-rung="galaxy"]').focus();
    await page.keyboard.press('Enter');
    await expect(deep(page)).toBeVisible({ timeout: 60_000 });
    await expectRung(page, 'galaxy');
    await expect(
      page.locator('.scale-ladder [data-rung="galaxy"]')
    ).toBeFocused();
    await expect(page.locator('#stellar-view')).toHaveCount(0);
    expect(param(page, 'view')).toBe('deepspace');
    expect(param(page, 'level')).toBe('galaxy');
    await expect(page.locator('.scale-ladder-reading')).toContainText(
      '20 times the radius of the previous scale'
    );

    // Dans la même vue, un autre barreau change de niveau sans nouvelle entrée.
    await page.locator('.scale-ladder [data-rung="group"]').click();
    await expectRung(page, 'group');
    expect(param(page, 'level')).toBe('group');

    // Retour du navigateur : la vue précédente, et elle seule.
    await page.goBack();
    await expect(stellar(page)).toBeVisible({ timeout: 60_000 });
    await expect(deep(page)).toHaveCount(0);
    await expectRung(page, 'neighbourhood');
    expect(param(page, 'view')).toBe('neighbourhood');

    await page.goForward();
    await expect(deep(page)).toBeVisible({ timeout: 60_000 });
    await expectRung(page, 'group');

    // La barre bascule aussi dans l'autre sens, sans rejouer le recul depuis le Système solaire.
    await page.locator('.scale-ladder [data-rung="neighbourhood"]').click();
    await expect(stellar(page)).toBeVisible({ timeout: 60_000 });
    await expectRung(page, 'neighbourhood');
    await expect(page.locator('#stellar-skip')).toBeHidden();
    await page.goBack();
    await expectRung(page, 'group');
    await expect(page.locator('#stellar-view')).toHaveCount(0);

    // Le bouton « Système solaire » : d'un coup, quel que soit le chemin parcouru.
    await page.locator('#deep-space-back').click();
    await expect(page.locator('.stellar-view')).toHaveCount(0);
    await expect.poll(() => param(page, 'view')).toBeNull();
    await expect(page.locator('body')).not.toHaveClass(/stellar-view-active/);
    expect(await sceneClock(page)).toBe(day);
    // L'entrée précédente n'est pas une vue : un second Retour ne rouvre rien.
    await expect(page.locator('#settings-trigger')).toBeVisible();
  });

  test('la visite du voisinage se poursuit dans l’espace profond, et Retour la retrouve', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await quiet(page);
    await load(page, '/?view=neighbourhood&visit=neighbours&step=0');
    await expect(stellar(page)).toBeVisible({ timeout: 60_000 });
    const next = page.locator('#stellar-visit-next');
    await expect(next).toBeVisible({ timeout: 60_000 });
    const cont = page.locator('#stellar-visit-continue');
    await expect(cont).toBeHidden();
    for (let i = 0; i < 12 && !(await cont.isVisible()); i++)
      await next.click();
    await expect(cont).toBeVisible();
    const step = param(page, 'step');
    await cont.click();
    await expect(deep(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#deep-space-visit')).toBeVisible();
    expect(param(page, 'visit')).toBe('direction-to-length');
    expect(param(page, 'step')).toBe('0');
    await expectRung(page, 'near');
    await page.goBack();
    await expect(page.locator('#stellar-visit')).toBeVisible({
      timeout: 60_000,
    });
    expect(param(page, 'step')).toBe(step);
  });
});

/** Retient le morceau d'une vue tant que `release` n'a pas été appelé : la vue cible tarde à venir. */
async function holdChunk(page: Page, name: 'stellarView' | 'deepSpaceView') {
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const asked = page.waitForRequest(
    new RegExp(`/${name}(\\.ts|-[^/]*\\.js)(\\?|$)`)
  );
  await page.route(
    new RegExp(`/${name}(\\.ts|-[^/]*\\.js)(\\?|$)`),
    async (route) => {
      await gate;
      await route.continue();
    }
  );
  return { asked, release };
}

test.describe('bascule pendant un chargement', () => {
  test.use({ viewport: { width: 800, height: 450 } });

  // La vue cible peut arriver APRÈS un Retour : elle ne doit alors ni s'ouvrir, ni réécrire l'adresse.
  for (const way of [
    {
      title: 'voisinage vers espace profond, Retour avant l’arrivée',
      from: '/?view=neighbourhood',
      here: 'neighbourhood',
      view: '#stellar-view',
      rung: 'galaxy',
      chunk: 'deepSpaceView' as const,
      data: '**/assets/sky/deepsky.json',
    },
    {
      title: 'espace profond vers voisinage, Retour avant l’arrivée',
      from: '/?view=deepspace&level=near',
      here: 'deepspace',
      view: '#deep-space-view',
      rung: 'neighbourhood',
      chunk: 'stellarView' as const,
      data: '**/assets/sky/neighbours.json',
    },
  ]) {
    test(way.title, async ({ page }) => {
      test.setTimeout(180_000);
      await quiet(page);
      await load(page, way.from);
      await expect(page.locator(way.view)).toBeVisible({ timeout: 60_000 });
      const held = await holdChunk(page, way.chunk);
      await page.locator(`.scale-ladder [data-rung="${way.rung}"]`).click();
      await held.asked;
      await page.goBack();
      await expect(page.locator(way.view)).toBeVisible({ timeout: 60_000 });
      const arrived = page.waitForResponse(way.data);
      held.release();
      await arrived;
      // Le temps que la préparation de la vue en retard se termine : elle n'a plus rien à ouvrir.
      await page.waitForTimeout(1500);
      await expect(page.locator('.stellar-view')).toHaveCount(1);
      await expect(page.locator(way.view)).toBeVisible();
      expect(param(page, 'view')).toBe(way.here);
      // Le module est là : Suivant ouvre la cible, seule, et le Système solaire revient entier.
      await page.goForward();
      await expectRung(page, way.rung);
      await page.locator('.sv-back').click();
      await expect(page.locator('.stellar-view')).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveClass(/stellar-view-active/);
      await expect.poll(() => param(page, 'view')).toBeNull();
    });
  }

  test('changer d’échelle au milieu d’une visite, puis Retour, la retrouve au même arrêt', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await quiet(page);
    await load(page, '/?view=neighbourhood&visit=neighbours&step=2');
    const stop = page.locator('#stellar-visit-title');
    await expect(stop).toBeVisible({ timeout: 60_000 });
    const title = await stop.textContent();
    await page.locator('.scale-ladder [data-rung="galaxy"]').click();
    await expectRung(page, 'galaxy');
    // La barre quitte la visite : la vue d'arrivée est libre.
    await expect(page.locator('#deep-space-visit')).toBeHidden();
    expect(param(page, 'visit')).toBeNull();
    await page.goBack();
    await expect(stop).toHaveText(title!, { timeout: 60_000 });
    expect(param(page, 'step')).toBe('2');
    await expectRung(page, 'neighbourhood');
  });
});

test.describe('phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    contextOptions: { reducedMotion: 'reduce' },
  });

  test('la barre passe dans la feuille, sur deux colonnes, sans déborder, lecture en français, axe', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await quiet(page, 'fr');
    await load(page, '/?view=neighbourhood');
    await expect(stellar(page)).toBeVisible({ timeout: 60_000 });
    const ladder = page.locator('.scale-ladder');
    await expect(ladder).toContainText('temps de propagation');
    // Sur téléphone elle est dans la feuille : l'en-tête garde sa hauteur, la scène reste visible.
    await expect(page.locator('.sv-side > .scale-ladder')).toHaveCount(1);
    // Les QUATRE échelles sont dans la largeur de la feuille : aucune n'est cachée par un défilement.
    expect(
      await page.locator('.scale-ladder button').evaluateAll(
        (buttons) =>
          buttons.filter((button) => {
            const box = button.getBoundingClientRect();
            return box.left < 0 || box.right > window.innerWidth;
          }).length
      )
    ).toBe(0);
    const widths = await page.evaluate(() => {
      const rungs = document.querySelector('.scale-ladder-rungs')!;
      return {
        page: document.documentElement.scrollWidth,
        reading: [
          ...document.querySelectorAll<HTMLElement>(
            '.stellar-view .sv-head > *:not(.sr-only), .scale-ladder, .scale-ladder-reading'
          ),
        ].filter((e) => e.getBoundingClientRect().right > 391).length,
        rows: new Set(
          [...rungs.querySelectorAll('button')].map((b) =>
            Math.round(b.getBoundingClientRect().top)
          )
        ).size,
      };
    });
    expect(widths.page).toBeLessThanOrEqual(390);
    expect(widths.reading).toBe(0);
    // Deux colonnes : deux rangées pour quatre échelles.
    expect(widths.rows).toBe(2);
    // Le dernier barreau se touche directement.
    await page.locator('.scale-ladder [data-rung="group"]').tap();
    await expect(deep(page)).toBeVisible({ timeout: 60_000 });
    await expectRung(page, 'group');
    const results = await new AxeBuilder({ page })
      .include('#deep-space-view')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
