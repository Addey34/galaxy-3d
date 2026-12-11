import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { unfoldBodyCard } from './bodyCard';
import { clickWhenInteractive } from './mainThread';
import { blockExternalNetwork } from './netBlock';
import { serveTiles } from './surfaceTiles';

/**
 * LE JOURNAL DE MISSION (GAL-INSTRUMENTAL-EXPLORATION-001) dans Chromium : ouvert depuis la fiche, frise au
 * clavier, filtres, un moment montré dans la scène puis le retour qui restitue corps, date, mode et lecture ;
 * la mesure de Huygens à part de l'orbiteur Cassini et son profil au laboratoire ; une sonde sans archive.
 * Le calcul (relevés, relations, grandeurs) est confronté aux données dans `core/missionJournal.test.ts` et
 * `config/instrumentObservations.test.ts`.
 *
 * 800 x 450 : en rendu logiciel le coût d'image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
});

async function boot(page: Page, query: string, lang = 'en'): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('ssv-locale', l), lang);
  await page.goto(`/?${query}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

async function openJournal(page: Page): Promise<void> {
  await unfoldBodyCard(page);
  const button = page.locator('#journal-open');
  await expect(button).toBeVisible({ timeout: 60_000 });
  await clickWhenInteractive(page, button);
  await expect(page.locator('#mission-journal')).toBeVisible({
    timeout: 60_000,
  });
}

const detail = (page: Page) => page.locator('#journal-detail');
const rail = (page: Page) => page.locator('#mission-journal .journal-rail');

async function axe(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .include('#mission-journal')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  return result.violations.map((v) => `${v.id}: ${v.nodes.length}`);
}

/** Aucun élément du panneau ne dépasse en largeur (le conteneur `overflow: hidden` masquerait le défaut). */
const overflowing = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#mission-journal *')]
      .filter((n) => !n.closest('.sr-only, svg, select'))
      .filter((n) => n.scrollWidth - n.clientWidth > 1 && n.clientWidth > 0)
      .map((n) => `${n.tagName}.${n.className}`)
  );

test('Juno : fiche, frise au clavier, filtres, scène puis retour au contexte', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'body=juno&mode=explo&date=2026-01-01');
  await openJournal(page);
  const panel = page.locator('#mission-journal');
  await expect(panel.locator('.journal-item')).toHaveCount(103);
  // La première entrée est le lancement.
  await expect(detail(page)).toHaveAttribute('data-entry', 'launch:juno');
  await rail(page).focus();
  await page.keyboard.press('End');
  await expect(rail(page)).toHaveAttribute('aria-valuenow', '103');
  await page.keyboard.press('Home');
  await expect(rail(page)).toHaveAttribute('aria-valuenow', '1');
  await page.keyboard.press('ArrowRight');
  await expect(rail(page)).toHaveAttribute('aria-valuenow', '2');

  // Les périjoves seuls.
  for (const kind of ['launch', 'flyby', 'orbit-insertion'])
    await panel.locator(`.journal-filter--${kind}`).click();
  await expect(panel.locator('.journal-item')).toHaveCount(100);
  await expect(detail(page)).toHaveAttribute('data-entry', /^perijove:juno:/);
  // Un passage postérieur à la lecture du relevé est dit prédit ; le premier ne l'est pas.
  await panel.locator('.journal-item').last().click();
  await expect(detail(page)).toContainText('Predicted');
  await panel.locator('.journal-item').first().click();
  await expect(detail(page)).toContainText('Computed from the trajectory');
  await expect(detail(page)).toContainText('perijove PJ1');

  expect(await axe(page)).toEqual([]);
  expect(await overflowing(page)).toEqual([]);

  // La scène à cet instant, puis le retour.
  const before = new URL(page.url()).searchParams;
  await clickWhenInteractive(page, detail(page).locator('[data-kind="scene"]'));
  await expect(panel).toBeHidden();
  await expect(page.locator('#journal-return')).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('date') ?? '', {
      timeout: 90_000,
    })
    .toMatch(/^2016-08-27/);
  await clickWhenInteractive(page, page.locator('#journal-return'));
  await expect(panel).toBeVisible({ timeout: 90_000 });
  await expect(detail(page)).toContainText('perijove PJ1');
  // La lecture reprend là où elle était : la date restituée avance ensuite au rythme du temps réel.
  const wanted = Date.parse(before.get('date') ?? '');
  await expect
    .poll(
      () =>
        Math.abs(
          Date.parse(new URL(page.url()).searchParams.get('date') ?? '') -
            wanted
        ),
      { timeout: 90_000 }
    )
    .toBeLessThan(90_000);
  expect(new URL(page.url()).searchParams.get('mode')).toBe('explo');
  await expect(page.locator('#journal-return')).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('Cassini : la mesure de Huygens est à part, son profil s’ouvre au laboratoire', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'body=cassini&mode=explo&date=2005-06-01');
  await openJournal(page);
  const panel = page.locator('#mission-journal');
  await panel.locator('.journal-item', { hasText: 'Huygens probe' }).click();
  await expect(detail(page)).toContainText('Huygens Atmospheric Structure');
  await expect(detail(page)).toContainText(
    'not from the orbiter’s instruments'
  );
  // Les instruments de l'orbiteur, et celui qui a une observation dans Galaxy y mène.
  await panel.locator('.journal-instruments summary').click();
  await expect(panel.locator('.journal-link').first()).toBeVisible({
    timeout: 30_000,
  });
  await panel.locator('.journal-item', { hasText: 'Huygens probe' }).click();
  await clickWhenInteractive(
    page,
    detail(page).locator('[data-kind="profile"]')
  );
  await expect(page.locator('#science-lab')).toBeVisible({ timeout: 60_000 });
  await expect(panel).toBeHidden();
  await expect(page.locator('#journal-return')).toBeVisible();
});

test('une sonde sans archive le dit, en français, et le journal se rouvre sans doublon', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'body=parker-solar-probe&mode=explo&date=2026-01-01', 'fr');
  await openJournal(page);
  const panel = page.locator('#mission-journal');
  await panel.locator('.journal-instruments summary').click();
  await expect(panel.locator('.journal-instruments')).toContainText('archive', {
    timeout: 30_000,
  });
  await expect(panel.locator('.journal-heading')).toContainText('lancement');
  for (let cycle = 0; cycle < 4; cycle++) {
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page.locator('#info-trigger').click();
    await openJournal(page);
  }
  await expect(page.locator('#mission-journal')).toHaveCount(1);
  await expect(page.locator('.journal-return')).toHaveCount(1);
});

test('« Look at » rallume la mosaïque optionnelle de Titan et s’approche assez pour la demander', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const requests = await serveTiles(page);
  await boot(page, 'body=titan&mode=explo&date=2026-01-01');
  await openJournal(page);
  await page
    .locator('#mission-journal .journal-item', { hasText: 'Imagery' })
    .click();
  // Rien avant qu'on le demande : la mosaïque en fausses couleurs est éteinte par défaut.
  expect(requests.filter((r) => r.url().includes('trek.nasa.gov'))).toEqual([]);
  await clickWhenInteractive(
    page,
    detail(page).locator('[data-kind="imagery"]')
  );
  await expect
    .poll(() => requests.filter((r) => r.url().includes('/Titan/')).length, {
      timeout: 60_000,
    })
    .toBeGreaterThan(0);
  await expect(page.locator('#journal-return')).toBeVisible();
});

test('une réponse tardive ne réactive rien : module en retard, saut de date abandonné', async ({
  page,
}) => {
  test.setTimeout(240_000);
  // Le module du journal arrive avec 4 s de retard ; les éphémérides aussi, une fois le démarrage fini.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/ui/missionJournal.ts*', async (route) => {
    await held;
    await route.continue();
  });
  await boot(page, 'body=juno&mode=explo&date=2026-01-01');

  await test.step('une autre surface ouverte entre-temps : le journal ne surgit pas', async () => {
    await unfoldBodyCard(page);
    await clickWhenInteractive(page, page.locator('#journal-open'));
    await clickWhenInteractive(page, page.locator('#settings-trigger'));
    release();
    await expect(page.locator('#mission-journal')).toHaveCount(1);
    await expect(page.locator('#mission-journal')).toBeHidden();
    await expect(page.locator('#orbit-options')).toBeVisible();
  });

  await test.step('un autre choix pendant le saut de date : la sonde n’est pas resélectionnée', async () => {
    let letGo = (): void => undefined;
    const waiting = new Promise<void>((resolve) => (letGo = resolve));
    await page.route('**/assets/ephemerides/*.bin', async (route) => {
      await waiting;
      await route.continue();
    });
    await page.locator('#orbit-options .surface-close').click();
    await page.locator('#info-trigger').click();
    await openJournal(page);
    // Le survol de la Terre de 2013 : sa fenêtre d'éphémérides n'est pas tenue, la date attend ses octets.
    await page.locator('#mission-journal .journal-item--flyby').first().click();
    await clickWhenInteractive(
      page,
      detail(page).locator('[data-kind="scene"]')
    );
    await clickWhenInteractive(page, page.locator('#orbit-overview'));
    letGo();
    await expect
      .poll(() => new URL(page.url()).searchParams.get('date') ?? '', {
        timeout: 90_000,
      })
      .toMatch(/^2013-10-09/);
    // La fiche est le témoin d'une sélection : l'URL porte la sonde dans son chemin et ne dirait rien.
    await page.waitForTimeout(1500);
    await expect(page.locator('#body-info')).toBeHidden();
    await expect(page.locator('#body-search-trigger')).not.toContainText(
      'Juno'
    );
  });
});
