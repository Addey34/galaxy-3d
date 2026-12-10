import { expect, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { boot, HERE, serveTiles, zoomIn } from './surfaceTiles';

/**
 * CE QUE PARTAGENT LES SPECS DE LA CARTE DE MESURE DU RELIEF : servir des tuiles de hauteurs (les témoins du dépôt quand
 * ils existent, une tuile plate valide sinon) et plonger jusqu'à Sputnik Planitia, où la carte se lit.
 */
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

export async function serveHeights(page: Page): Promise<string[]> {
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

export async function diveToPluto(page: Page): Promise<string[]> {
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
