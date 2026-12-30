import { expect, test } from '@playwright/test';
import { MOON_SCENE_DATE } from './moonScene';
import {
  boot,
  prepareSurfacePage,
  serveTiles,
  TILE_JPEG,
  zoomIn,
} from './surfaceTiles';

/**
 * LE PÔLE SUD DE LA LUNE DANS UN NAVIGATEUR (lot 10). La sélection, la pose et la couture sont gardées sans navigateur
 * (`components/surface/PolarCap.test.ts`) ; ici, le câblage : le manifeste est lu, la calotte du bon pôle est demandée, et le bandeau nomme
 * l'image que le visiteur regarde.
 */
test.use({ viewport: { width: 800, height: 450 } });

/** Une tuile de hauteurs polaire plate et valide, couronne comprise, à 1 500 m sous la sphère. */
function flatTile(level: number, row: number, column: number): Buffer {
  const samples = 259;
  const header = Buffer.alloc(32);
  header.write('GXHT', 0, 'latin1');
  [1, 32, level, row, column, samples].forEach((value, i) =>
    header.writeUInt16LE(value, 4 + 2 * i)
  );
  header.writeDoubleLE(1, 16);
  const heights = new Int16Array(samples * samples).fill(-1500);
  return Buffer.concat([header, Buffer.from(heights.buffer)]);
}

test('near the south pole of the Moon, the ground comes from the polar map', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await prepareSurfacePage(page);
  await serveTiles(page);
  const asked: string[] = [];
  await page.route('**trek.nasa.gov/tiles/Moon/{SP,NP}/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  });
  await page.route(
    '**galaxy-data.adrianguichard.dev/assets/polar-heights/**',
    (route) => {
      const url = route.request().url();
      asked.push(url);
      const [level, row, column] = url
        .replace('.hgt', '')
        .split('/')
        .slice(-3)
        .map(Number) as [number, number, number];
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'content-type': 'application/octet-stream',
        },
        body: flatTile(level, row, column),
      });
    }
  );
  await boot(
    page,
    `?mode=explo&body=moon&date=${MOON_SCENE_DATE}&place=Shackleton`
  );
  await zoomIn(page, -4000);
  const badge = page.locator('#surface-imagery');
  await expect(badge).toContainText('S Pole', { timeout: 90_000 });
  await expect(badge).toHaveAttribute('data-relief', /\d+/);
  expect(asked.some((url) => url.includes('/polar-heights/moon-south/'))).toBe(
    true
  );
  // Jamais l'autre pôle, que personne ne voit d'ici.
  expect(asked.filter((url) => /\/NP\/|moon-north/.test(url))).toEqual([]);
  expect(errors).toEqual([]);
});
