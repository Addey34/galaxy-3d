import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  boot,
  HERE,
  prepareSurfacePage,
  serveTiles,
  zoomIn,
} from './surfaceTiles';

/**
 * LES RELIEFS DE PLUTON, DE CHARON ET D'ENCELADE DANS UN NAVIGATEUR (GAL-ICY-WORLDS-001).
 *
 * Ce que ce fichier prouve et qu'aucun test unitaire ne prouve : le manifeste et son masque de couverture sont
 * LUS par l'application, et le bandeau du relief DIT ce que le visiteur regarde. Pluton n'est mesuré que sur
 * 45 % de sa surface : une grille globale n'est pas une couverture complète.
 *
 * Les tuiles de hauteurs sont servies PAR LE TEST (le réseau vers le service de données est coupé partout) : les
 * témoins du dépôt quand ils existent, une tuile plate valide sinon. Le contenu des octets est gardé par
 * `src/config/icyWorlds.test.ts` ; ici, ce sont le câblage et les mots du bandeau.
 */
test.beforeEach(async ({ page }) => {
  await prepareSurfacePage(page);
});

const WITNESSES = resolve(HERE, '..', 'src', 'config', 'heightWitnesses');

/** Une tuile de hauteurs plate et VALIDE (marque, version, identité, quantum 1 m), pour tout carreau sans témoin. */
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

async function serveHeights(page: Page): Promise<void> {
  await page.route(
    '**galaxy-data.adrianguichard.dev/assets/height-tiles/**',
    (route) => {
      const url = new URL(route.request().url());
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
}

async function dive(page: Page, body: string, place: string) {
  await serveTiles(page);
  await serveHeights(page);
  await boot(page, `?debug-surface&mode=explo&body=${body}`);
  await page.locator('#body-search-trigger').click();
  await page.locator('#palette-input').fill(place);
  await page.locator('#palette-hit-0').waitFor({ timeout: 15_000 });
  await page.locator('#palette-hit-0').click();
  await zoomIn(page, -12_000);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toHaveAttribute('data-relief', /\d+/, {
    timeout: 60_000,
  });
  return badge;
}

test('Pluto: says that only part of the surface is measured, and that Sputnik Planitia is', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const badge = await dive(page, 'pluto', 'Sputnik Planitia');
  const relief = badge.locator('.si-relief');
  await expect(relief).toContainText('New Horizons');
  await expect(relief).toContainText('% of the surface measured');
  await expect(relief).toContainText('without measurement (reference surface');
  // Sputnik Planitia est mesuré : aucune phrase de « sans mesure sous la visée ».
  await expect(badge).toHaveAttribute('data-coverage', 'measured');
  await expect(relief).not.toContainText('no measurement under the view');
  expect(errors, errors.join(' | ')).toEqual([]);
});

test('Pluto: Simonelli crater lies where New Horizons measured nothing, and the banner says the ground is the reference surface', async ({
  page,
}) => {
  const badge = await dive(page, 'pluto', 'Simonelli');
  await expect(badge).toHaveAttribute('data-coverage', 'none');
  await expect(badge.locator('.si-relief')).toContainText(
    'no measurement under the view'
  );
});

test('Charon: the encounter hemisphere is measured, and the banner names the survey', async ({
  page,
}) => {
  const badge = await dive(page, 'charon', 'Mandjet Chasma');
  await expect(badge).toHaveAttribute('data-coverage', 'measured');
  await expect(badge.locator('.si-relief')).toContainText(
    'of the surface measured'
  );
});

test('Enceladus: a fully measured globe says nothing about coverage', async ({
  page,
}) => {
  const badge = await dive(page, 'enceladus', 'Baghdad Sulcus');
  await expect(badge.locator('.si-relief')).toContainText('Cassini');
  await expect(badge.locator('.si-relief')).not.toContainText(
    'without measurement'
  );
  await expect(badge).not.toHaveAttribute('data-coverage', /.+/);
});
