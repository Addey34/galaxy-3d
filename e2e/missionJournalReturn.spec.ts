import { expect, test, type Page } from '@playwright/test';
import { clickWhenInteractive } from './mainThread';
import {
  boot,
  detail,
  openJournal,
  prepareJournalPage,
} from './missionJournalSupport';

/**
 * LE RETOUR AU JOURNAL (GAL-PRODUCT-MATURITY-002) : la puce « Return to the journal » reste cliquable quand la
 * carte de mesure du relief occupe son coin, aux trois tailles où elle était couverte en production ; une carte
 * encore en cours de chargement ne s'ouvre pas par-dessus le journal retrouvé ; après une visite lancée du
 * journal, le retour rend la date, la vitesse et la pause d'origine.
 */
test.use({ viewport: { width: 800, height: 450 }, hasTouch: true });

test.beforeEach(({ page }) => prepareJournalPage(page));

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
      .poll(() => reachable(page), { message: `${size.width}x${size.height}` })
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
    const style = getComputedStyle(document.getElementById('surface-measure')!);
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
  await clickWhenInteractive(page, detail(page).locator('[data-kind="tour"]'));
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
