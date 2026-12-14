import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import { clickWhenCalm, clickWhenInteractive } from './mainThread';
import { openSettingsTab } from './settingsTab';

/**
 * LE SUIVI D'UN SATELLITE (GAL-SATELLITE-TRACKING-001) : depuis la fiche, la caméra suit l'objet (il reste au
 * centre de l'écran quand la date change), la trace de son orbite est dessinée (une période en avant, calculée
 * par SGP4), et le suivi s'arrête proprement : sur demande, sur choix d'un autre corps, hors de la validité des
 * éléments. Le fichier servi est la lecture RÉELLE de CelesTrak du 2026-11-03, à la date de son époque.
 */
const FIXTURE_TEXT = readFileSync(
  new URL('./satellites.fixture.json', import.meta.url),
  'utf8'
);
const INSIDE = '2026-11-02T19:00:00Z';
const ISS = 25544;
/**
 * Fenêtre réduite (GAL-ICE-GIANTS-001, durcissement) : en rendu logiciel le coût d'une image est un nombre de PIXELS. Mesuré par
 * `scripts/measure-satellite-close-click.mjs` (SwiftShader, frein CPU x8, suivi de l'ISS) : images de 420 à 770 ms en 1280 x 720,
 * de 29 à 47 ms (médiane) en 800 x 450 ; 640 x 360 est trop étroit : la mise en page change et `#time-readout` n'y devient jamais stable. Le run `47591798628` (EPYC 7763) avait vu le clic de fermeture de la fiche expirer deux fois à 15 s.
 * Ces scénarios jugent le suivi (marqueur, centrage, arrêt), pas la mise en page : la taille ne change aucune assertion.
 */
const TRACKING_VIEWPORT = { width: 800, height: 450 } as const;

async function boot(page: Page): Promise<void> {
  await page.setViewportSize(TRACKING_VIEWPORT);
  await blockExternalNetwork(page);
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE_TEXT,
    })
  );
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
  await page.goto(`/?mode=explo&body=earth&date=${INSIDE}&debug-satellites`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#satellites-toggle')).toBeEnabled({
    timeout: 40_000,
  });
  await page.locator('#settings-trigger').dispatchEvent('click');
  await openSettingsTab(page, 'scene');
  await page.locator('#satellites-toggle').check();
  await expect
    .poll(
      async () =>
        Number(
          await page.locator('#satellite-overlay').getAttribute('data-markers')
        ),
      { timeout: 20_000 }
    )
    .toBeGreaterThan(0);
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await expect(page.locator('#satellite-card')).toBeVisible();
}

/** Le repère de l'ISS à la dernière image : [x, y] en pixels fenêtre, ou `null` quand il n'est pas peint. */
async function issPoint(page: Page): Promise<[number, number] | null> {
  const raw =
    (await page.locator('#satellite-overlay').getAttribute('data-points')) ??
    '[]';
  const found = (JSON.parse(raw) as [number, number, number][]).find(
    ([id]) => id === ISS
  );
  return found ? [found[1], found[2]] : null;
}

async function arrived(page: Page): Promise<void> {
  await expect
    .poll(
      async () =>
        page.locator('canvas').first().getAttribute('data-scene-moving'),
      { timeout: 60_000, intervals: [100] }
    )
    .not.toBe('1');
}

/**
 * Le temps qu'un saut de date peut mettre à s'appliquer, borne et non attente : le test attend
 * l'ÉTAT (l'adresse décrit la date), pas cette durée. Un saut ne s'applique que quand ses
 * fenêtres d'éphémérides sont arrivées (décision D3), et la réponse à chaque requête n'est lue
 * qu'à l'image suivante : sur un lien dont le débit n'est pas mesurable le pool reste à six
 * requêtes, soit 80 requêtes en 14 vagues de trois images. Mesuré le 2026-12-01
 * (`scripts/measure-date-jump.mjs`, GAL-CI-RELIABILITY-001) : 5,2 s à 130 ms par image, 65 s à
 * 1,5 s par image, à l'identique avant et après la correction du débit. Les coureurs lents de
 * la CI sont à 0,2 à 0,45 s par image, soit une vingtaine de secondes : les 20 s d'avant
 * tombaient au hasard de la machine. 90 s = 1,4 fois le pire mesuré.
 */
const DATE_SETTLE_MS = 90_000;

/**
 * Pose la date et attend que la SCÈNE l'ait appliquée : `ui/permalink` n'écrit `?date=` dans
 * l'adresse qu'une fois le saut appliqué (jamais pendant qu'il attend ses octets). Les
 * assertions qui suivent portent donc sur la scène à cette date, et non sur le retard d'une
 * machine lente.
 */
async function setDate(page: Page, day: string): Promise<void> {
  const readout = page.locator('#time-readout');
  // `#date-input` est dans le DOM même refermé : c'est l'état du bouton qui dit si le panneau est ouvert.
  if ((await readout.getAttribute('aria-expanded')) !== 'true')
    await clickWhenCalm(page, readout);
  const date = page.locator('#date-input');
  await expect(date).toBeVisible({ timeout: 30_000 });
  await date.fill(day);
  await date.blur();
  await expect(date).toHaveValue(day);
  await expect
    .poll(() => new URL(page.url()).searchParams.get('date') ?? '', {
      timeout: DATE_SETTLE_MS,
      intervals: [250],
    })
    .toMatch(new RegExp(`^${day}`));
}

test('suivi : la trace de l’orbite est dessinée, la caméra garde l’ISS au centre quand la date change, l’arrêt revient sur la Terre', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await boot(page);
  const canvas = page.locator('#satellite-overlay');
  const card = page.locator('#satellite-card');

  // La trace : une période en avant, calculée, dite sur la fiche ; aucun passé.
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-path')), {
      timeout: 20_000,
    })
    .toBeGreaterThan(0);
  await expect(card).toContainText('computed by SGP4');
  await expect(card).toContainText('no past path is drawn');

  // Suivre : le bouton bascule, le bandeau d'arrêt apparaît, la caméra vient.
  const follow = page.locator('#satellite-card-follow');
  // Choisir l'ISS (satellite à modèle) la SUIT déjà et mène à son modèle (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : le
  // bouton le montre. Il bascule toujours : un clic arrête le suivi, le suivant le reprend.
  await expect(follow).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toHaveAttribute('data-following', '');
  await expect(page.locator('#satellite-follow-chip')).toBeHidden();
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#satellite-follow-chip')).toBeVisible();
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await arrived(page);

  // L'objet suivi est au centre de l'écran, et le reste quand la date change dans la validité.
  const size = page.viewportSize()!;
  const centered = async (): Promise<number> => {
    const point = await issPoint(page);
    if (!point) return Number.POSITIVE_INFINITY;
    return Math.hypot(point[0] - size.width / 2, point[1] - size.height / 2);
  };
  await expect.poll(centered, { timeout: 20_000 }).toBeLessThan(40);
  await setDate(page, '2026-11-05');
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await expect.poll(centered, { timeout: 20_000 }).toBeLessThan(40);
  // ferme la fiche : le suivi continue
  await clickWhenInteractive(
    page,
    page.locator('#satellite-card .surface-close')
  );
  await expect(card).toBeHidden();
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await expect(page.locator('#satellite-follow-stop')).toBeVisible();
  // La carte fermée, l'objet suivi garde sa trace.
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-path')), {
      timeout: 10_000,
    })
    .toBeGreaterThan(0);

  // Aucune violation d'accessibilité sur le bandeau.
  const axe = await new AxeBuilder({ page })
    .include('#satellite-follow-chip')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

  // Arrêt volontaire : au clavier, le bandeau disparaît, la caméra revient sur la Terre (l'ISS n'est plus au centre).
  await page.locator('#satellite-follow-stop').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#satellite-follow-chip')).toBeHidden();
  await expect(canvas).toHaveAttribute('data-following', '');
  await arrived(page);
  await expect.poll(centered, { timeout: 20_000 }).toBeGreaterThan(40);
});

test('suivi : sortir de la validité des éléments arrête le suivi sans garder de position périmée ; choisir un autre corps l’arrête aussi', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await boot(page);
  const canvas = page.locator('#satellite-overlay');

  // Le suivi d'UN objet dont les éléments s'arrêtent avant ceux des autres : à minuit du 9 novembre, les éléments
  // de SPACEMOBILE-003 (époque du 1er) ne valent plus, ceux de l'ISS et de presque tous les autres valent encore.
  // La couche reste dessinée, mais ce suivi-là s'arrête et le dit : aucune position périmée n'est gardée.
  await clickWhenInteractive(
    page,
    page.locator('#satellite-card .surface-close')
  );
  await page.locator('#settings-trigger').dispatchEvent('click');
  await openSettingsTab(page, 'scene');
  await page.locator('#satellite-search').fill('SPACEMOBILE-003');
  await page.locator('#satellite-search').press('Enter');
  await expect(page.locator('#satellite-card-name')).toHaveText(
    'SPACEMOBILE-003'
  );
  await page.locator('#satellite-card-follow').click();
  await expect(canvas).toHaveAttribute('data-following', '61045');
  await arrived(page);
  await setDate(page, '2026-11-09');
  await expect(canvas).toHaveAttribute('data-following', '', {
    timeout: 20_000,
  });
  await expect(page.locator('#satellite-follow-chip')).toBeHidden();
  await expect(page.locator('#satellite-card-follow')).toBeDisabled();
  await expect(page.locator('#satellite-card .sat-status')).toContainText(
    'out of validity'
  );
  expect(Number(await canvas.getAttribute('data-markers'))).toBeGreaterThan(50);

  // Tout le fichier hors validité, l'ISS suivie : le suivi s'arrête aussi.
  await setDate(page, '2026-11-02');
  await page.locator('#settings-trigger').dispatchEvent('click');
  await openSettingsTab(page, 'scene');
  await page.locator('#satellite-search').fill('ISS');
  await page.locator('#satellite-search').press('Enter');
  await expect(page.locator('#satellite-card-name')).toHaveText('ISS (ZARYA)');
  // Choisir l'ISS la suit déjà (satellite à modèle, GAL-SPACECRAFT-TARGET-EXCELLENCE-001).
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await arrived(page);
  await setDate(page, '2026-12-20');
  await expect(canvas).toHaveAttribute('data-following', '', {
    timeout: 20_000,
  });
  await expect(page.locator('#satellite-follow-chip')).toBeHidden();

  // Retour dans la fenêtre : on peut suivre de nouveau, puis choisir un autre corps par la palette l'arrête.
  await setDate(page, '2026-11-02');
  await expect(page.locator('#satellite-card-follow')).toBeEnabled({
    timeout: 20_000,
  });
  await page.locator('#satellite-card-follow').click();
  await expect(canvas).toHaveAttribute('data-following', String(ISS));
  await arrived(page);
  await clickWhenCalm(page, page.locator('#body-search-trigger'));
  await clickWhenCalm(page, page.locator('#orbit-moon'));
  await expect(canvas).toHaveAttribute('data-following', '', {
    timeout: 20_000,
  });
});
