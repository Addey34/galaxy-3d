import { expect, test } from '@playwright/test';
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
