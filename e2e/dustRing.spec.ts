import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * L'ANNEAU DE POUSSIÈRE DE JUPITER (GAL-DUST-RINGS-001) : la fiche de Jupiter dit comment l'anneau est dessiné, donne le
 * relevé de la visée et propose la seule aide d'instrument (vue assistée), étiquetée. Saturne et Uranus n'ont pas ce
 * bloc (leurs anneaux sont des cartes d'opacité). Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre
 * de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function openCard(
  page: import('@playwright/test').Page,
  body: string
): Promise<void> {
  await page.goto(`/?mode=explo&body=${body}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
}

test('Jupiter : le bloc de l’anneau dit le modèle, le relevé et la vue assistée, sans erreur', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openCard(page, 'jupiter');
  const block = page.locator('.bi-ring');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.locator('summary').click();
  await expect(block).toContainText('Brooks et al. 2004');
  await expect(block).toContainText('Not drawn');
  await expect(block.locator('.bi-ring-now')).toContainText(
    'angle of diffusion'
  );
  const assisted = block.locator('#ring-assisted');
  await expect(assisted).not.toBeChecked();
  await assisted.check();
  await expect(block).toContainText('not what an eye or a camera');
  // Fermer puis rouvrir la fiche SANS changer de corps : l'aide est coupée.
  await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeHidden();
  await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#body-info')).toBeVisible();
  await expect(assisted).not.toBeChecked();
  const results = await new AxeBuilder({ page }).include('.bi-ring').analyze();
  expect(results.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('Saturne : pas de bloc d’anneau de poussière, et des anneaux clairs à l’arrivée', async ({
  page,
}) => {
  // Un nuanceur refusé par la carte graphique ne se voit qu'ici : three.js l'écrit dans la console.
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('THREE'))
      errors.push(m.text());
  });
  // L'anneau reste caché jusqu'à ses mesures, posées dès l'arrivée de ce morceau.
  const measuredRing = page.waitForResponse(
    (response) => /(celestial|assets)\/denseRing/.test(response.url()),
    { timeout: 90_000 }
  );
  // 2017 : les anneaux ouverts à 27 degrés, éclairés par le nord.
  await openCard(page, 'saturn&debug-perf&date=2017-07-01T00:00:00Z');
  await expect(page.locator('.bi-ring')).toBeHidden();
  await page.waitForFunction(() => 'perfProbe' in window);
  await measuredRing;
  // Surface claire de l'image avec les anneaux, sur la même sans eux : 2,5 (mesuré le 2026-12-25) ; 1,0
  // avec des anneaux noirs, 1,3 vus par la tranche.
  const gain = (): Promise<number> =>
    page.evaluate(async () => {
      const probe = (
        window as unknown as {
          perfProbe: { setVisibleByName(name: string, on: boolean): unknown };
        }
      ).perfProbe;
      const litArea = async (): Promise<number> => {
        for (let i = 0; i < 2; i++)
          await new Promise((done) => requestAnimationFrame(done));
        const copy = document.createElement('canvas');
        copy.width = 400;
        copy.height = 225;
        const context = copy.getContext('2d')!;
        context.drawImage(document.querySelector('canvas')!, 0, 0, 400, 225);
        const { data } = context.getImageData(0, 0, 400, 225);
        let lit = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i]! > 45) lit++;
        return lit;
      };
      const natural = await litArea();
      probe.setVisibleByName('saturn_ring', false);
      const without = await litArea();
      probe.setVisibleByName('saturn_ring', true);
      return natural / Math.max(without, 1);
    });
  await expect.poll(gain, { timeout: 60_000 }).toBeGreaterThan(1.7);
  expect(errors).toEqual([]);
});

test('en français à 390 px : aucun débordement', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ssv-locale', 'fr'));
  await page.setViewportSize({ width: 390, height: 844 });
  await openCard(page, 'jupiter');
  // Sur petit écran la fiche démarre repliée.
  const toggle = page.locator('.bi-toggle');
  if (await toggle.isVisible()) await toggle.dispatchEvent('click');
  const block = page.locator('.bi-ring');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.locator('summary').click();
  await expect(block).toContainText('Vue assistée');
  const overflow = await page.evaluate(() => {
    const bad: string[] = [];
    for (const n of document.querySelectorAll('.bi-ring *')) {
      if (n.closest('.sr-only')) continue;
      const r = n.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 1)
        bad.push(`${n.tagName} ${Math.round(r.right)}`);
    }
    return bad;
  });
  expect(overflow).toEqual([]);
});
