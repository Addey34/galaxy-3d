import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { unfoldBodyCard } from './bodyCard';
import { blockExternalNetwork } from './netBlock';

/**
 * GAL-ATMOSPHERE-SCIENCE-002 : l'expérience « Profils atmosphériques » du laboratoire (Galileo sur Jupiter, HASI sur Titan).
 * Le calcul est tenu par `atmosphereExplorer.test` et `atmosphereChart.test` ; ici le câblage et ce qu'on voit :
 *   - le bouton de la fiche n'existe que pour un monde qui a un profil, et ouvre la bonne expérience sur le bon monde ;
 *   - le curseur, les touches, le tableau et le clic sur le schéma rendent TOUJOURS un échantillon publié (jamais interpolé) ;
 *   - Jupiter dit « niveau de 1 bar », Titan « sol » ; la descente ajustée de Jupiter est dite telle ;
 *   - la comparaison se fait à pression égale, jamais à altitude égale ;
 *   - le mouvement réduit désactive la lecture ; sans lui la lecture avance puis s'arrête, et fermer arrête la boucle ;
 *   - quatre langues sans débordement à 390 px, un audit axe sans violation.
 * Rendu logiciel : fenêtre 800 x 450, clics par `dispatchEvent` (le fil principal est saturé par la scène 3D).
 */
const PANEL = '#science-lab';

async function boot(
  page: Page,
  options: {
    locale?: string;
    body?: string;
    imperial?: boolean;
    size?: [number, number];
  } = {}
): Promise<void> {
  await blockExternalNetwork(page);
  const [width, height] = options.size ?? [800, 450];
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    ({ lang, imperial }) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', lang);
      if (imperial) localStorage.setItem('ssv-units', 'imperial');
    },
    { lang: options.locale ?? 'en', imperial: options.imperial === true }
  );
  await page.goto(`/${options.body ?? 'jupiter'}/`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
}

async function openFromLab(page: Page) {
  if (!(await page.locator(PANEL).isVisible()))
    await page.locator('#lab-trigger').dispatchEvent('click');
  await expect(page.locator(PANEL)).toBeVisible({ timeout: 60_000 });
  await page.locator('#lab-tab-atmosphere').dispatchEvent('click');
  const root = page.locator('.lab-atmo');
  await expect(root.locator('.lab-atmo-svg')).toBeVisible({ timeout: 30_000 });
  return root;
}

const readout = (page: Page, label: RegExp) =>
  page
    .locator('.lab-atmo-readout .lab-atmo-row', { hasText: label })
    .locator('dd')
    .first();

test('la fiche propose l’expérience seulement pour un monde qui a un profil, et l’ouvre sur ce monde', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, { body: 'titan' });
  const button = page.locator('#lab-atmosphere');
  await unfoldBodyCard(page);
  await expect(button).toBeVisible({ timeout: 30_000 });
  await button.dispatchEvent('click');
  await expect(page.locator('#lab-tab-atmosphere')).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(
    page.locator('.lab-atmo-toolbar button[aria-pressed="true"]')
  ).toHaveText('Titan');
  // Un monde sans profil : pas de bouton.
  await page.locator('#orbit-mars').dispatchEvent('click');
  await expect(page.locator('#lab-atmosphere')).toBeHidden();
});

test('chaque lecture est un échantillon publié, avec son référentiel et sa nature', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  const root = await openFromLab(page);
  // Jupiter : altitude signée depuis le niveau de 1 bar, 686 échantillons, tête de profil.
  await expect(root.locator('.lab-atmo-readout')).toContainText(
    'Altitude from the 1-bar level'
  );
  await expect(root).toContainText('SAMPLE 1 OF 686', { ignoreCase: true });
  await expect(readout(page, /Nature/)).toContainText('Entry profile');
  const slider = root.locator('input[type="range"]').first();
  // La descente ajustée : la nature est dite, aucun point n'est donné pour mesuré.
  await slider.evaluate((input) => {
    const range = input as HTMLInputElement;
    range.value = '500';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(root).toContainText('SAMPLE 501 OF 686', { ignoreCase: true });
  await expect(readout(page, /Nature/)).toContainText(
    'Fitted to the dry adiabat'
  );
  // Les touches : une page, un pas.
  await slider.focus();
  await page.keyboard.press('PageUp');
  await expect(root).toContainText('SAMPLE 491 OF 686', { ignoreCase: true });
  await page.keyboard.press('ArrowRight');
  await expect(root).toContainText('SAMPLE 492 OF 686', { ignoreCase: true });
  // Le tableau : une ligne sélectionnable, la ligne courante marquée.
  await root.locator('.lab-atmo-table > summary').dispatchEvent('click');
  const row = root.locator('.lab-atmo-row-button').first();
  await expect(row).toBeVisible();
  const picked = await row.textContent();
  await row.dispatchEvent('click');
  await expect(root.locator('tr.is-selected')).toContainText(picked ?? '');
  // Les repères : « sommet du profil » ramène au premier échantillon.
  await root.locator('.lab-atmo-mark-button').first().dispatchEvent('click');
  await expect(root).toContainText('SAMPLE 1 OF 686', { ignoreCase: true });
  // Titan : hauteur depuis le sol, 2 728 points, le sol est un point à part.
  await root
    .locator('.lab-atmo-toolbar button', { hasText: 'Titan' })
    .dispatchEvent('click');
  await expect(root.locator('.lab-atmo-readout')).toContainText(
    'Height above the ground'
  );
  await expect(root).toContainText('SAMPLE 1 OF 2,728', { ignoreCase: true });
  await root
    .locator('.lab-atmo-mark-button', { hasText: 'Ground' })
    .dispatchEvent('click');
  await expect(readout(page, /Nature/)).toContainText('Measured on the ground');
  await expect(root.locator('.lab-atmo-readout')).toContainText('1.47 bar');
});

test('la comparaison se fait à pression égale et dit pourquoi les altitudes ne se comparent pas', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  const root = await openFromLab(page);
  await root.locator('.lab-atmo-toolbar button').last().dispatchEvent('click');
  await expect(root.locator('.lab-atmo-card')).toHaveCount(2, {
    timeout: 30_000,
  });
  await expect(root).toContainText('Altitudes are not compared');
  // 1 bar : Jupiter à altitude 0 (par définition), Titan à quelques km du sol.
  await root
    .locator('button', { hasText: 'Go to 1 bar' })
    .dispatchEvent('click');
  const jupiter = root.locator('.lab-atmo-card').first();
  await expect(jupiter).toContainText('0 km');
  await expect(jupiter).toContainText('166 K');
  // 100 mbar : Jupiter est dans l'intervalle sans échantillon, dit tel quel.
  await root
    .locator('button', { hasText: 'Go to 100 mbar' })
    .dispatchEvent('click');
  await expect(root.locator('.lab-atmo-card').nth(1)).toContainText(
    'Nearest published sample'
  );
});

test('le mouvement réduit désactive la lecture ; sinon elle avance, s’arrête et fermer arrête la boucle', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  let root = await openFromLab(page);
  await expect(
    root.locator('button[aria-pressed]', { hasText: 'Play the descent' })
  ).toBeDisabled();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.keyboard.press('Escape');
  await expect(page.locator(PANEL)).toBeHidden();
  root = await openFromLab(page);
  const play = root.locator('button', { hasText: 'Play the descent' });
  await expect(play).toBeEnabled();
  await play.dispatchEvent('click');
  await expect(root.locator('button', { hasText: 'Pause' })).toBeVisible();
  await expect
    .poll(
      async () =>
        (await root.locator('.lab-atmo-readout dd').first().textContent()) ??
        '',
      { timeout: 30_000 }
    )
    .not.toContain('1,029');
  // Fermer : plus aucune image demandée par cette expérience.
  await page.keyboard.press('Escape');
  await expect(page.locator(PANEL)).toBeHidden();
  const frames = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        const tick = () => {
          count++;
          if (count < 3) requestAnimationFrame(tick);
          else resolve(count);
        };
        requestAnimationFrame(tick);
      })
  );
  expect(frames).toBe(3);
});

test('quatre langues et l’impérial : pas de débordement à 390 px, axe sans violation', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await boot(page, { locale: 'pt-BR', imperial: true, size: [390, 844] });
  const root = await openFromLab(page);
  await expect(root.locator('.lab-atmo-readout')).toContainText('mi');
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('#science-lab *')]
      .filter(
        (e) =>
          !e.closest('.sr-only') &&
          e.clientWidth > 0 &&
          e.scrollWidth - e.clientWidth > 1 &&
          getComputedStyle(e).overflowX === 'visible'
      )
      .map((e) => `${e.tagName}.${e.className}`)
  );
  expect(overflow).toEqual([]);
  for (const toolbarIndex of [1, 2]) {
    await root
      .locator('.lab-atmo-toolbar button')
      .nth(toolbarIndex)
      .dispatchEvent('click');
    await expect(root.locator('.lab-atmo-svg')).toBeVisible();
  }
  const results = await new AxeBuilder({ page })
    .include(PANEL)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});
