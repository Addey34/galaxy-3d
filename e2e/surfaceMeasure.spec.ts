import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { clickWhenInteractive } from './mainThread';
import {
  boot,
  HERE,
  prepareSurfacePage,
  serveTiles,
  zoomIn,
} from './surfaceTiles';

/**
 * LA MESURE DU RELIEF DANS UN NAVIGATEUR (GAL-SURFACE-SCIENCE-001).
 *
 * Ce que ce fichier prouve et qu'aucun test unitaire ne prouve : le bouton de la fiche charge la carte à la demande,
 * la carte lit le relief que le moteur de surface a DÉJÀ attaché (pas de second cache), un profil mesuré se lit,
 * une zone sans mesure dit « indisponible » au lieu d'un zéro, et la carte se défait proprement. Les calculs sont
 * gardés par `src/core/surfaceMeasure.test.ts` et les témoins publiés de `src/config/surfaceMeasureWitnesses.test.ts`.
 *
 * Les tuiles de hauteurs sont servies PAR LE TEST : les témoins du dépôt quand ils existent, une tuile plate valide
 * sinon (le masque de couverture de Pluton décide, lui, de ce qui est mesuré).
 */
test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

const WITNESSES = resolve(HERE, '..', 'src', 'config', 'heightWitnesses');

function flatTile(level: number, row: number, column: number): Buffer {
  const samples = 257;
  const header = Buffer.alloc(32);
  header.write('GXHT', 0, 'latin1');
  header.writeUInt16LE(1, 4);
  header.writeUInt16LE(32, 6);
  header.writeUInt16LE(level, 8);
  header.writeUInt16LE(row, 10);
  header.writeUInt16LE(column, 12);
  header.writeUInt16LE(samples, 14);
  header.writeDoubleLE(1, 16);
  header.writeDoubleLE(0, 24);
  return Buffer.concat([header, Buffer.alloc(samples * samples * 2)]);
}

async function serveHeights(page: Page): Promise<string[]> {
  const requested: string[] = [];
  await page.route(
    '**galaxy-data.adrianguichard.dev/assets/height-tiles/**',
    (route) => {
      const url = new URL(route.request().url());
      requested.push(url.pathname);
      const witness = resolve(WITNESSES, `.${url.pathname}`);
      const [, level, row, column] =
        /\/(\d+)\/(\d+)\/(\d+)\.hgt$/.exec(url.pathname) ?? [];
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'content-type': 'application/octet-stream',
        },
        body: existsSync(witness)
          ? readFileSync(witness)
          : flatTile(Number(level), Number(row), Number(column)),
      });
    }
  );
  return requested;
}

async function diveToPluto(page: Page): Promise<string[]> {
  await serveTiles(page);
  const requested = await serveHeights(page);
  await boot(page, '?debug-surface&mode=explo&body=pluto');
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill('Sputnik Planitia');
  await page.locator('#palette-hit-0').waitFor({ timeout: 15_000 });
  await page.locator('#palette-hit-0').click();
  await zoomIn(page, -12_000);
  await expect(page.locator('#surface-imagery')).toHaveAttribute(
    'data-relief',
    /\d+/,
    { timeout: 60_000 }
  );
  return requested;
}

async function enterPoints(
  page: Page,
  a: [number, number],
  b: [number, number]
): Promise<void> {
  const card = page.locator('#surface-measure');
  // Ouvert par l'attribut, jamais par un clic qui le refermerait au second appel.
  await card
    .locator('.sm-coords')
    .evaluate((node) => ((node as HTMLDetailsElement).open = true));
  await card.locator('#surface-measure-A-lat').fill(String(a[0]));
  await card.locator('#surface-measure-A-lon').fill(String(a[1]));
  await card.locator('#surface-measure-B-lat').fill(String(b[0]));
  await card.locator('#surface-measure-B-lon').fill(String(b[1]));
  await clickWhenInteractive(page, card.locator('.sm-apply'));
}

test('the measure card: loads on demand, reads the attached relief, never invents a height, and cleans up', async ({
  page,
}) => {
  // UN SEUL plongeon pour tout le fichier : démarrer, trouver Pluton et descendre coûte l'essentiel du temps, et
  // le répéter par scénario ferait payer trois fois la même préparation à la CI (voir `e2e/durations.json`).
  // Fenêtre réduite AVANT le démarrage : en rendu logiciel le coût d'image est un nombre de PIXELS (une action
  // dure 2 à 8 s à 1280 x 720 sur un Xeon 8370C de la CI et le test épuisait ses 120 s trois fois, run 48274562676).
  // 800 x 450 reste au-dessus du seuil mobile de 640 px (la fiche ne se replie pas) ; les assertions sont inchangées.
  await page.setViewportSize({ width: 800, height: 450 });
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const chunks: string[] = [];
  page.on('request', (request) => {
    if (/\/surfaceMeasure(\.ts|-[\w-]{8}\.js)/.test(request.url()))
      chunks.push(request.url());
  });
  await diveToPluto(page);
  const card = page.locator('#surface-measure');

  await test.step('nothing exists before the request, then the button loads the card', async () => {
    expect(chunks).toEqual([]);
    await expect(card).toHaveCount(0);
    await clickWhenInteractive(page, page.locator('#measure-open'));
    await expect(card).toBeVisible({ timeout: 30_000 });
    expect(chunks.length).toBeGreaterThan(0);
    await expect(card.locator('.sm-hint')).toContainText('place point A');
  });

  await test.step('two measured points give the quantities, each with its definition', async () => {
    await enterPoints(page, [20, 168], [22, 178]);
    await expect(card.locator('.sm-results')).toBeVisible({ timeout: 60_000 });
    await expect(card.locator('[data-row="distance"] .sm-value')).toContainText(
      /km/
    );
    // Trois définitions de longueur, trois lignes : la surface de référence, le relief, la ligne droite.
    await expect(card.locator('[data-row="profile"]')).toHaveCount(1);
    await expect(card.locator('[data-row="straight"]')).toHaveCount(1);
    // Par rapport à quoi sont comptées les hauteurs : une sphère de référence, pas un niveau de la mer.
    await expect(card.locator('.sm-sections')).toContainText(
      'reference sphere'
    );
    await expect(card.locator('.sm-sections')).toContainText('not a sea level');
  });

  await test.step('the profile reads by keyboard, and its table holds the same data', async () => {
    await card.locator('.sm-chart').focus();
    await page.keyboard.press('End');
    await expect(card.locator('.sm-readout')).toContainText('from A');
    await page.keyboard.press('Home');
    await expect(card.locator('.sm-readout')).toContainText('0 m from A');
    await clickWhenInteractive(page, card.locator('.sm-table > summary'));
    await expect(card.locator('.sm-table tbody tr').first()).toBeVisible();
  });

  await test.step('undo and clear leave nothing behind', async () => {
    await clickWhenInteractive(
      page,
      card.locator('button', { hasText: 'Remove the last point' })
    );
    await expect(card.locator('.sm-results')).toBeHidden();
    await expect(card.locator('.sm-point[data-point="B"]')).toHaveAttribute(
      'data-set',
      'false'
    );
    await clickWhenInteractive(
      page,
      card.locator('button', { hasText: 'Clear' })
    );
    await expect(card.locator('.sm-point[data-point="A"]')).toHaveAttribute(
      'data-set',
      'false'
    );
    await expect(card.locator('.sm-hint')).toContainText('place point A');
  });

  await test.step('where New Horizons measured nothing, heights are unavailable, never zero', async () => {
    // Le côté opposé à la rencontre : le masque de couverture ne porte aucune mesure.
    await enterPoints(page, [10, 0], [12, 8]);
    await expect(card.locator('.sm-results')).toBeVisible({ timeout: 60_000 });
    await expect(card.locator('[data-row="delta"]')).toHaveAttribute(
      'data-available',
      'false'
    );
    await expect(card.locator('[data-row="delta"] .sm-value')).toHaveText(
      'unavailable'
    );
    await expect(card.locator('.sm-sections')).toContainText('no measurement');
    // Aucune hauteur n'est inventée : le profil ne dessine aucun trait.
    await expect(card.locator('.sm-profile')).toHaveCount(0);
  });

  await test.step('the card passes axe and does not overflow at 390 px, with results shown', async () => {
    const check = async (): Promise<void> => {
      await page.waitForTimeout(600);
      const results = await new AxeBuilder({ page })
        .include('#surface-measure')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.length}`),
        'violations axe'
      ).toEqual([]);
      // Élément par élément (un conteneur `overflow: hidden` rend `scrollWidth === clientWidth`), hors `.sr-only`.
      const overflow = await card.evaluate((root) =>
        [...root.querySelectorAll('*')]
          .filter((el) => !el.classList.contains('sr-only'))
          .filter((el) => !(el instanceof SVGElement))
          .filter((el) => el.scrollWidth - el.clientWidth > 1)
          .map(
            (el) =>
              `${el.tagName}.${el.className} +${el.scrollWidth - el.clientWidth}`
          )
      );
      expect(overflow, 'débordement horizontal').toEqual([]);
    };
    await check();
    await page.setViewportSize({ width: 390, height: 844 });
    await check();
  });

  await test.step('the card follows the language, and no language overflows at 390 px', async () => {
    const titles: Record<string, string> = {
      fr: 'Mesurer le relief',
      es: 'Medir el relieve',
      'pt-BR': 'Medir o relevo',
    };
    for (const [locale, title] of Object.entries(titles)) {
      // Le sélecteur vit dans le popover d'aide : l'événement est envoyé à l'élément, sans l'ouvrir.
      await page
        .locator(`#lang-switch .lang-btn[data-locale="${locale}"]`)
        .dispatchEvent('click');
      await expect(card.locator('.bi-name')).toHaveText(title, {
        timeout: 15_000,
      });
      // La mesure en cours est conservée et re-rédigée : une ligne indisponible reste indisponible, dans la langue.
      await expect(card.locator('[data-row="delta"]')).toHaveAttribute(
        'data-available',
        'false'
      );
      await page.waitForTimeout(400);
      const overflow = await card.evaluate((root) =>
        [...root.querySelectorAll('*')]
          .filter((el) => !el.classList.contains('sr-only'))
          .filter((el) => !(el instanceof SVGElement))
          .filter((el) => el.scrollWidth - el.clientWidth > 1)
          .map(
            (el) =>
              `${el.tagName}.${el.className} +${el.scrollWidth - el.clientWidth}`
          )
      );
      expect(overflow, `débordement en ${locale}`).toEqual([]);
    }
  });

  await test.step('closing removes the card state and arms nothing', async () => {
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/sm-armed/);
  });
  expect(errors, errors.join(' | ')).toEqual([]);
});
