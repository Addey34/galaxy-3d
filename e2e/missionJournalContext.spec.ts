import { expect, test, type Page } from '@playwright/test';
import { unfoldBodyCard } from './bodyCard';
import { clickWhenInteractive } from './mainThread';
import {
  boot,
  detail,
  openJournal,
  prepareJournalPage,
  rail,
} from './missionJournalSupport';

/**
 * LE JOURNAL DE MISSION, ce que ses dates disent et ce que le contexte retrouve : la nature des bornes
 * (phase de mission, images candidates, période démontrée), le retour en lecture ou en pause, le mouvement
 * réduit avec son témoin, et le toucher sur la frise.
 *
 * Et le RETOUR (GAL-PRODUCT-MATURITY-002) : la puce « Return to the journal » reste cliquable quand la carte de
 * mesure du relief occupe son coin, aux trois tailles où elle était couverte en production ; une carte encore en
 * cours de chargement ne s'ouvre pas par-dessus le journal retrouvé ; après une visite lancée du journal, le
 * retour rend la date, la vitesse et la pause d'origine.
 *
 * 800 x 450 : en rendu logiciel le coût d'image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(({ page }) => prepareJournalPage(page));

test('la nature des dates : phase de mission, images candidates, période démontrée', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'body=cassini&mode=explo&date=2005-06-01');
  await openJournal(page);
  const panel = page.locator('#mission-journal');
  const subject = panel.locator('select');
  const open = (text: string | RegExp) =>
    panel.locator('.journal-item', { hasText: text }).first().click();
  const when = detail(page).locator('.journal-when');

  // Encelade : la phase orbitale de Cassini, jamais des dates d'images.
  await expect(
    panel.locator('.journal-item', { hasText: 'Imagery: Enceladus' })
  ).toContainText('Mission phase, 2004 to 2017');
  await open('Imagery: Enceladus');
  await expect(when).toContainText('bounds of the mission phase');
  await expect(detail(page)).toContainText(
    'neither the date of one observation'
  );
  await expect(detail(page)).not.toContainText('observation’s dates');
  // Titan VIMS : la période que l'article de la mosaïque donne, au mois.
  await open('Imagery: Titan');
  await expect(when).toHaveText('July 2004 to April 2017');
  // Dioné mêle des missions : non datée ici, et sa période garde sa nature.
  await open('Imagery: Dione');
  await expect(detail(page)).toContainText('mixes several missions');
  await expect(detail(page)).toContainText(
    'candidate images in the PDS indexes, September 1980 to August 2017'
  );

  await subject.selectOption('craft:voyager2');
  await open('Imagery: Triton');
  await expect(when).toContainText('candidate images in the PDS indexes');
  await expect(when).toContainText('not the exact dates');

  await subject.selectOption('body:europa');
  await open('Imagery: Europa');
  await expect(when).toHaveText('March 1979 to November 1999');
});

test('en lecture ou en pause au départ, le retour rend le même état', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'body=juno&mode=educ&date=2026-01-01');
  const play = page.locator('#play-pause-btn');
  const paused = () => expect(play).toHaveClass(/is-paused/);
  const playing = () => expect(play).not.toHaveClass(/is-paused/);
  await clickWhenInteractive(page, play);
  await paused();
  await openJournal(page);
  await page
    .locator('#mission-journal .journal-item--perijove')
    .first()
    .click();
  await clickWhenInteractive(page, detail(page).locator('[data-kind="scene"]'));
  await expect(page.locator('#journal-return')).toBeVisible();
  // La lecture relancée pendant qu'on regarde la scène : le retour remet la pause d'où l'on venait.
  await clickWhenInteractive(page, play);
  await playing();
  await clickWhenInteractive(page, page.locator('#journal-return'));
  await expect(page.locator('#mission-journal')).toBeVisible({
    timeout: 90_000,
  });
  await paused();

  // Et en lecture au départ : la scène s'arrête à l'instant montré, le retour reprend.
  await page.locator('#mission-journal .surface-close').click();
  await clickWhenInteractive(page, play);
  await playing();
  // Le journal fermé ne rouvre pas la fiche : on la redemande.
  await clickWhenInteractive(page, page.locator('#info-trigger'));
  await openJournal(page);
  await page
    .locator('#mission-journal .journal-item--perijove')
    .first()
    .click();
  await clickWhenInteractive(page, detail(page).locator('[data-kind="scene"]'));
  await paused();
  await clickWhenInteractive(page, page.locator('#journal-return'));
  await expect(page.locator('#mission-journal')).toBeVisible({
    timeout: 90_000,
  });
  await playing();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('mode'))
    .toBe('educ');
});

for (const motion of ['reduce', 'no-preference'] as const)
  test(`mouvement « ${motion} » : montrer l’instant dans la scène`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ reducedMotion: motion });
    await boot(page, 'body=juno&mode=educ&date=2026-01-01');
    await openJournal(page);
    await page
      .locator('#mission-journal .journal-item--perijove')
      .first()
      .click();
    // Le canvas dit à chaque image si la caméra vole ou si l'échelle glisse.
    await expect(page.locator('canvas[data-scene-moving="0"]')).toBeVisible({
      timeout: 60_000,
    });
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-scene-moving]')!;
      new MutationObserver(() => {
        if (canvas.getAttribute('data-scene-moving') === '1')
          document.documentElement.dataset['moved'] = '1';
      }).observe(canvas, { attributeFilter: ['data-scene-moving'] });
    });
    await clickWhenInteractive(
      page,
      detail(page).locator('[data-kind="scene"]')
    );
    await expect(page.locator('#journal-return')).toBeVisible();
    await expect
      .poll(() => new URL(page.url()).searchParams.get('mode'), {
        timeout: 90_000,
      })
      .toBe('explo');
    await page.waitForTimeout(1500);
    // Le témoin sans réduction prouve que l'observation voit un mouvement.
    expect(
      await page.evaluate(() => document.documentElement.dataset['moved'])
    ).toBe(motion === 'reduce' ? undefined : '1');
  });

test.describe('au toucher', () => {
  test.use({ viewport: { width: 412, height: 800 }, hasTouch: true });

  test('la frise se touche, et la scène puis le retour aussi', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await boot(page, 'body=juno&mode=explo&date=2026-01-01');
    await unfoldBodyCard(page);
    await page.locator('#journal-open').tap();
    await expect(page.locator('#mission-journal')).toBeVisible({
      timeout: 60_000,
    });
    const value = () => rail(page).getAttribute('aria-valuenow');
    await rail(page).scrollIntoViewIfNeeded();
    const box = (await rail(page).boundingBox())!;
    const tapAt = (ratio: number) =>
      page.touchscreen.tap(box.x + box.width * ratio, box.y + box.height / 2);
    await tapAt(0.97);
    await expect.poll(value).toBe('103');
    await tapAt(0.03);
    await expect.poll(value).toBe('1');
    await tapAt(0.97);
    await detail(page).locator('[data-kind="scene"]').tap();
    await expect(page.locator('#journal-return')).toBeVisible();
    await page.locator('#journal-return').tap();
    await expect(page.locator('#mission-journal')).toBeVisible({
      timeout: 90_000,
    });
    await expect(rail(page)).toHaveAttribute('aria-valuenow', '103');
  });
});

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 412, height: 800 },
] as const;

/** Choisit dans la frise la première entrée qui offre l'action demandée. */
async function entryWith(page: Page, kind: string): Promise<void> {
  const items = page.locator('#mission-journal .journal-item');
  await expect(items.first()).toBeVisible({ timeout: 60_000 });
  const action = detail(page).locator(`[data-kind="${kind}"]`);
  for (let i = 0; i < (await items.count()); i++) {
    await items.nth(i).click();
    if (await action.count()) return;
  }
  throw new Error(`aucune entrée n'offre « ${kind} »`);
}

/** Ce qui est réellement sous le doigt : un élément couvert ne reçoit pas le clic. */
const reachable = (page: Page): Promise<Record<string, boolean>> =>
  page.evaluate(() => {
    const out: Record<string, boolean> = {};
    for (const [name, selector] of [
      ['back', '#journal-return'],
      ['dismiss', '.journal-return-dismiss'],
      ['close', '#surface-measure .bi-close'],
      ['approach', '#surface-measure .sm-approach'],
    ] as const) {
      const element = document.querySelector(selector)!;
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2
      );
      out[name] = box.width > 0 && element.contains(hit);
    }
    return out;
  });

test.describe('le retour au journal', () => {
  test.use({ hasTouch: true });

  test('la puce de retour reste cliquable sur la carte de mesure, aux trois tailles', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    // La première carte arrive en retard : le visiteur revient au journal avant elle.
    let release = (): void => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/src\/ui\/surfaceMeasure\.ts/, async (route) => {
      await gate;
      await route.continue();
    });
    await boot(page, 'body=pluto&mode=explo&date=2026-01-01');
    await openJournal(page);
    await entryWith(page, 'measure');
    const journal = page.locator('#mission-journal');
    const card = page.locator('#surface-measure');
    const back = page.locator('#journal-return');
    const measure = detail(page).locator('[data-kind="measure"]');

    await clickWhenInteractive(page, measure);
    await clickWhenInteractive(page, back);
    await expect(journal).toBeVisible();
    const loaded = page.waitForResponse(/\/src\/ui\/surfaceMeasure\.ts/);
    release();
    await loaded;
    await page.waitForTimeout(2000);
    await expect(card).toBeHidden();
    await expect(journal).toBeVisible();

    for (const size of SIZES) {
      await clickWhenInteractive(page, measure);
      await expect(card).toBeVisible();
      await page.setViewportSize(size);
      await expect
        .poll(() => reachable(page), {
          message: `${size.width}x${size.height}`,
        })
        .toEqual({ back: true, dismiss: true, close: true, approach: true });
      // Un vrai clic (un toucher au téléphone) : Playwright refuse une cible couverte.
      if (size.width < 768) await back.tap();
      else await back.click();
      await expect(journal).toBeVisible();
      await expect(card).toBeHidden();
      // Aucune mesure héritée : la carte rouverte repart sans point.
      await page.setViewportSize({ width: 800, height: 450 });
    }

    await clickWhenInteractive(page, measure);
    await expect(card).toBeVisible();
    await expect(card.locator('.sm-point[data-set="true"]')).toHaveCount(0);
    // Écran bas : même pleine, la carte ancrée en bas ne peut pas monter sur la recherche.
    const room = await page.evaluate(() => {
      const style = getComputedStyle(
        document.getElementById('surface-measure')!
      );
      const search = document.getElementById('body-search-trigger')!;
      return (
        innerHeight -
        parseFloat(style.bottom) -
        parseFloat(style.maxHeight) -
        search.getBoundingClientRect().bottom
      );
    });
    expect(room).toBeGreaterThanOrEqual(0);
    // Carte fermée, la puce retrouve son coin ; au clavier, Entrée revient.
    await card.locator('.bi-close').click();
    await expect(page.locator('body > .journal-return')).toBeVisible();
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(journal).toBeVisible();
    // Congé donné depuis la carte : la puce disparaît, le focus reste dans la carte.
    await clickWhenInteractive(page, measure);
    await page.locator('.journal-return-dismiss').click();
    await expect(back).toBeHidden();
    await expect(card.locator('.bi-close')).toBeFocused();
  });

  test('après une visite lancée du journal, le retour rend date, vitesse et pause', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await boot(page, 'body=pluto&mode=explo&date=2026-01-01');
    const speed = page.locator('#speed-value');
    const play = page.locator('#play-pause-btn');
    await page.locator('#speed-range').evaluate((input: HTMLInputElement) => {
      input.value = '62';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickWhenInteractive(page, play);
    const before = {
      speed: await speed.textContent(),
      play: await play.getAttribute('aria-label'),
    };
    await openJournal(page);
    await entryWith(page, 'tour');
    await clickWhenInteractive(
      page,
      detail(page).locator('[data-kind="tour"]')
    );
    const close = page.locator('.stour-close');
    await expect(close).toBeVisible({ timeout: 90_000 });
    await clickWhenInteractive(page, close);
    // Précondition : la visite a bien emmené la scène à sa date.
    await expect(page).toHaveURL(/date=2015-07-14/, { timeout: 60_000 });
    await clickWhenInteractive(page, page.locator('#journal-return'));
    await expect(page.locator('#mission-journal')).toBeVisible();
    await expect(page).toHaveURL(/date=2026-01-01/, { timeout: 60_000 });
    await expect(page).toHaveURL(/\/pluto\/\?mode=explo/);
    await expect(speed).toHaveText(before.speed!);
    await expect(play).toHaveAttribute('aria-label', before.play!);
  });
});
