import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';
import {
  clickWhenCalm,
  clickWhenInteractive,
  waitForInteractiveMainThread,
} from './mainThread';
import { openSettingsTab } from './settingsTab';

/**
 * LA PRÉSENCE D'UN ENGIN DANS LA SCÈNE ASTRONOMIQUE (GAL-SPACECRAFT-EXPLORATION-001), dans Chromium :
 * « Approcher dans la scène », modèle posé à la position réelle (bandeau `#craft-presence-chip`), gestes
 * (masquer, éclairage de lecture, quitter), retour à la vue générale sans modèle fantôme, engin sans modèle,
 * hors couverture (le modèle PART), un engin de chaque régime (orbite planétaire, héliocentrique, mission
 * historique, point de Lagrange, satellite terrestre), quatre langues, 390 px. Les pixels du modèle ne se
 * jugent pas ici (`scripts/measure-craft-presence.mjs`, rendu réel) : on lit l'ÉTAT que l'application publie.
 */
const FIXTURE_TEXT = readFileSync(
  new URL('./satellites.fixture.json', import.meta.url),
  'utf8'
);

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
  });
});

async function boot(
  page: Page,
  body: string,
  date: string,
  lang = 'en'
): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('ssv-locale', l), lang);
  await page.goto(`/?mode=explo&body=${body}&date=${date}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
}

async function approach(page: Page): Promise<void> {
  const button = page.locator('#craft-approach');
  await expect(button).toBeVisible({ timeout: 60_000 });
  await clickWhenCalm(page, button);
  await expect(page.locator('#craft-presence-chip')).toHaveAttribute(
    'data-state',
    'shown',
    { timeout: 90_000 }
  );
}

/** Le temps qu'un saut de date peut mettre à s'appliquer : borne, jamais attente (cf. `satelliteTracking.spec.ts`). */
const DATE_SETTLE_MS = 90_000;

async function setDate(page: Page, day: string): Promise<void> {
  const readout = page.locator('#time-readout');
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

/**
 * FENÊTRE RÉDUITE POUR LES SCÉNARIOS DE L'ISS (GAL-CI-CRAFT-STABILITY-001). En rendu logiciel (le rendu d'un runner de CI)
 * le modèle de l'ISS (174 440 triangles) coûte un nombre de PIXELS : mesuré avec `scripts/measure-iss-presence-load.mjs`
 * (SwiftShader, frein CPU x4, deux passages), la latence d'une action de Playwright avec le modèle posé est de 3,4 à 4,4 s
 * en 1280 x 720 et de 0,46 à 0,49 s en 640 x 360, pour une image de 450 à 830 ms contre 50 à 67 ms. Le run `47178225311`
 * (EPYC 7763) avait vu chaque geste durer plusieurs secondes puis un clic dépasser les 15 s de `actionTimeout`. Ces scénarios
 * vérifient l'identité du satellite, le retrait du modèle, les marqueurs et les géométries, pas la mise en page : la taille
 * de la fenêtre n'y change aucune assertion.
 */
const ISS_VIEWPORT = { width: 640, height: 360 } as const;

/** Une sonde n'est dans la liste qu'une fois celle-ci ouverte : elle n'est pas chargée au démarrage. */
async function chooseJuno(page: Page): Promise<void> {
  await page.locator('[aria-controls="body-palette"]').first().click();
  await page.locator('#orbit-juno').click();
}

test('Juno : approcher, gestes, hors couverture, retour sans modèle fantôme', async ({
  page,
}) => {
  test.setTimeout(360_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.glb')) glb.push(r.url());
  });
  await boot(page, 'juno', '2024-07-01T12:00:00Z');
  // CHOISIR l'engin suffit (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : sans la commande « Approcher », la caméra
  // continue jusqu'au modèle, qui se pose. Avant ce lot le bandeau restait caché et rien ne se chargeait.
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(glb.filter((u) => u.includes('juno-b'))).toHaveLength(1);
  await expect(chip).toContainText('model placed at the real position');
  await expect(chip).toContainText('not measurements');
  // Le repère cède la place au modèle, qui le remplace (jamais les deux).
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    'juno',
    { timeout: 30_000 }
  );

  // Éclairage de lecture : nommé non physique, désactivé d'abord, bascule et se défait.
  const fill = page.locator('#craft-presence-fill');
  await expect(fill).toHaveAttribute('aria-pressed', 'false');
  await expect(fill).toContainText('not physical');
  await fill.click();
  await expect(fill).toHaveAttribute('aria-pressed', 'true');
  await fill.click();
  await expect(fill).toHaveAttribute('aria-pressed', 'false');

  // Accessibilité du bandeau.
  const axe = await new AxeBuilder({ page })
    .include('#craft-presence-chip')
    .analyze();
  expect(axe.violations).toEqual([]);

  // Masquer le modèle (réversible) : le repère revient, le modèle est libéré ; le montrer le recharge.
  await page.locator('#craft-presence-toggle').click();
  await expect(chip).toHaveAttribute('data-state', 'pending');
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    '',
    { timeout: 30_000 }
  );
  await page.locator('#craft-presence-toggle').click();
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 60_000,
  });

  // Hors de la couverture de la mission : le modèle PART, aucune position périmée n'est montrée.
  await setDate(page, '2005-01-01');
  await expect(chip).toHaveAttribute('data-state', 'unavailable', {
    timeout: 60_000,
  });
  await expect(chip).toContainText('has no position at this date');
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
  // De retour dans la couverture : le modèle revient.
  await setDate(page, '2024-07-01');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });

  // Quitter au clavier : retour à la vue générale, plus de bandeau, plus de modèle, le repère revient.
  await page.locator('#craft-presence-leave').focus();
  await page.locator('#craft-presence-leave').press('Enter');
  await expect(chip).toBeHidden();
  await expect(chip).toHaveAttribute('data-state', 'idle');
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
  // Recibler après un retour : une nouvelle session propre, sans résidu.
  await chooseJuno(page);
  await approach(page);
});

for (const [body, date, label] of [
  ['voyager1', '2024-07-01T12:00:00Z', 'héliocentrique (Voyager 1)'],
  ['cassini', '2012-03-01T12:00:00Z', 'mission historique (Cassini)'],
  ['jwst', '2024-07-01T12:00:00Z', 'point de Lagrange (JWST)'],
] as const) {
  test(`régime ${label} : approcher, modèle posé, quitter`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await boot(page, body, date);
    await approach(page);
    await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
      'data-suppressed',
      body,
      { timeout: 30_000 }
    );
    // Changer de cible PENDANT la session : le modèle part et la session finit.
    await page.locator('#orbit-overview').dispatchEvent('click');
    await expect(page.locator('#craft-presence-chip')).toBeHidden();
    await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
      'data-suppressed',
      ''
    );
  });
}

test('un engin sans modèle garde son repère : la fiche le dit, aucun bandeau', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page, 'mars-express', '2024-07-01T12:00:00Z');
  const note = page.locator('.bi-craft-note');
  await expect(note).toBeVisible({ timeout: 60_000 });
  await expect(note).toContainText('No reliable 3D model');
  await expect(page.locator('#craft-approach')).toBeHidden();
  // Le bandeau le DIT aussi (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : la fiche peut être repliée, le visiteur ne
  // doit pas chercher un modèle qui n'existe pas.
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'no-model', {
    timeout: 30_000,
  });
  await expect(chip).toContainText('Galaxy has no reliable 3D model');
  await expect(page.locator('#craft-presence-approach')).toBeHidden();
  // Laisser le suivi tourner quelques images : jamais de modèle ni de repère retiré.
  await page.waitForTimeout(1500);
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
});

test('en français, le bandeau dit la même chose et tient dans 390 px', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, 'juno', '2024-07-01T12:00:00Z', 'fr');
  const button = page.locator('#craft-approach');
  await expect(button).toBeVisible({ timeout: 60_000 });
  await expect(button).toContainText('Approcher dans la scène');
  await clickWhenCalm(page, button);
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  await expect(chip).toContainText('modèle posé à la position réelle');
  await expect(chip).toContainText('ne sont pas des mesures');
  const box = await chip.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  // Posé juste au-dessus de la barre du bas : plus haut, il coupait la place de l'engin en deux bandes étroites.
  const bar = await page.locator('.dock--bottom').boundingBox();
  const gap = bar!.y - (box!.y + box!.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(24);
  // Élément par élément : aucun contrôle du bandeau ne déborde de lui.
  const overflow = await chip.evaluate((el) => {
    const right = el.getBoundingClientRect().right + 0.5;
    return [...el.children].filter(
      (c) => c.getBoundingClientRect().right > right
    ).length;
  });
  expect(overflow).toBe(0);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(0);
});

test('ISS : suivre, approcher, le modèle se pose sur le suivi, arrêter le retire', async ({
  page,
}) => {
  await page.setViewportSize(ISS_VIEWPORT);
  test.setTimeout(300_000);
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE_TEXT,
    })
  );
  await page.goto(
    '/?mode=explo&body=earth&date=2026-11-02T19:00:00Z&debug-satellites'
  );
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
  await expect(page.locator('#satellite-card-approach')).toBeVisible();
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  // Arrêter le suivi : le sujet disparaît, le modèle part.
  await clickWhenInteractive(page, page.locator('#satellite-card-follow'));
  await expect(chip).toBeHidden({ timeout: 30_000 });
  await expect(chip).toHaveAttribute('data-state', 'idle');
});

/** Ouvre la fiche d'un satellite par son nom (même chemin que la recherche au clavier). */
async function openSatellite(page: Page, name: string): Promise<void> {
  // Le modèle de l'ISS (174 440 triangles) pèse en rendu logiciel : on attend que le fil réponde avant d'agir.
  await waitForInteractiveMainThread(page);
  // Le champ vit dans les réglages (onglet scène) : une autre surface le masque, on le rouvre.
  if (!(await page.locator('#satellite-search').isVisible())) {
    await page.locator('#settings-trigger').dispatchEvent('click');
    await openSettingsTab(page, 'scene');
  }
  await page.locator('#satellite-search').fill(name);
  await page.locator('#satellite-search').press('Enter');
  await expect(page.locator('#satellite-card')).toBeVisible();
}

async function bootSatellites(page: Page): Promise<void> {
  await page.route('**/satellites/elements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: FIXTURE_TEXT,
    })
  );
  await page.goto(
    '/?mode=explo&body=earth&date=2026-11-02T19:00:00Z&debug-satellites&debug-perf'
  );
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
}

const geometries = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          perfProbe: { snapshot: () => { geometries: { count: number } } };
        }
      ).perfProbe.snapshot().geometries.count
  );

test('ISS puis un autre satellite sans arrêt, puis retour à l’ISS : le modèle de l’ISS ne représente jamais l’autre', async ({
  page,
}) => {
  await page.setViewportSize(ISS_VIEWPORT);
  test.setTimeout(360_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.glb')) glb.push(r.url());
  });
  await bootSatellites(page);
  const before = await geometries(page);
  await openSatellite(page, 'ISS');
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  await expect(
    page.locator('#spacecraft-overlay, #satellite-overlay').first()
  ).toBeAttached();
  const withModel = await geometries(page);
  expect(withModel).toBeGreaterThan(before);

  // Passage DIRECT à un autre satellite, sans arrêter le suivi : le modèle part, le cadrage revient, rien de l'ISS.
  await openSatellite(page, 'ATLAS CENTAUR 2');
  await clickWhenInteractive(page, page.locator('#satellite-card-follow'));
  await expect(page.locator('#satellite-overlay')).toHaveAttribute(
    'data-following',
    '694'
  );
  await expect(chip).toBeHidden({ timeout: 30_000 });
  await expect(chip).toHaveAttribute('data-state', 'idle');
  // GAL-ENGINE-ADAPTIVE-001 : le modèle quitté est RETENU (borné en durée : 15 s en rendu logiciel, 30 s sinon) au
  // lieu d'être libéré à l'instant. Il n'est plus dans la scène (le bandeau est caché, la présence n'a plus de session),
  // et ses ressources partent à l'expiration : l'attente couvre la durée de rétention, jamais une libération immédiate.
  await expect
    .poll(() => geometries(page), { timeout: 90_000 })
    .toBeLessThanOrEqual(before);
  // Laisser tourner : aucun modèle ne réapparaît sur l'autre satellite.
  await page.waitForTimeout(2500);
  await expect(chip).toBeHidden();
  expect(await geometries(page)).toBeLessThanOrEqual(before);

  // Retour à l'ISS : une session propre, un modèle, le bandeau.
  await openSatellite(page, 'ISS');
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  // Le modèle posé est celui de l'ISS (jamais celui de l'autre satellite), qu'il vienne du réseau ou, si la rétention
  // ne l'avait pas encore libéré, de la mémoire : le nombre de requêtes dépend de la durée de rétention, pas du produit.
  const issTarget = await page.evaluate(
    () =>
      (
        window as unknown as {
          __craftPresence?: { snapshot: () => { modelTarget: string } | null };
        }
      ).__craftPresence?.snapshot()?.modelTarget ?? null
  );
  expect(issTarget).toBe('iss');
  expect(glb.length).toBeGreaterThanOrEqual(1);
});

test('Hubble, Aqua, Terra : la fiche ouvre leur inspection et propose « Approcher », le modèle de Hubble ne représente jamais un autre satellite', async ({
  page,
}) => {
  // GAL-OBJECT-COVERAGE-001 : la table `CRAFT_SATELLITES` donne un modèle à trois satellites de plus que l'ISS.
  await page.setViewportSize(ISS_VIEWPORT);
  test.setTimeout(300_000);
  const glb: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/craft/') && r.url().endsWith('.glb'))
      glb.push(r.url());
  });
  await bootSatellites(page);
  // Un bouton d'accès par satellite à modèle, dans les réglages (les points du canvas n'ont ni clic ni clavier).
  for (const id of [
    'satellites-craft',
    'satellites-craft-hubble',
    'satellites-craft-terra',
    'satellites-craft-aqua',
  ])
    await expect(page.locator(`#${id}`), id).toBeAttached();
  // La fiche de chacun : inspection et approche, la note nomme le bon satellite.
  for (const [search, note] of [
    ['HST', /Hubble/],
    ['AQUA', /Aqua/],
    ['TERRA', /Terra/],
  ] as const) {
    await openSatellite(page, search);
    await expect(page.locator('#satellite-card-inspect'), search).toBeVisible();
    await expect(
      page.locator('#satellite-card-approach'),
      search
    ).toBeVisible();
    await expect(page.locator('#satellite-card'), search).toContainText(note);
  }
  // Un satellite sans modèle n'a ni l'un ni l'autre.
  await openSatellite(page, 'ATLAS CENTAUR 2');
  await expect(page.locator('#satellite-card-inspect')).toBeHidden();
  await expect(page.locator('#satellite-card-approach')).toBeHidden();

  // Hubble : suivre, approcher, le modèle se pose ; passer à un autre satellite le retire sans le déplacer.
  await openSatellite(page, 'HST');
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  const chip = page.locator('#craft-presence-chip');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(glb.some((u) => u.includes('hubble-a'))).toBe(true);
  // Passage DIRECT d'un satellite à modèle à un autre : le modèle de Hubble ne reste jamais sur Aqua, ni avant
  // ni pendant le chargement du second, et chacun charge SON fichier.
  const modelTarget = (): Promise<string | null> =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __craftPresence?: {
              snapshot: () => { modelTarget: string } | null;
            };
          }
        ).__craftPresence?.snapshot()?.modelTarget ?? null
    );
  expect(await modelTarget()).toBe('hubble');
  await openSatellite(page, 'AQUA');
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  await expect.poll(modelTarget, { timeout: 90_000 }).toBe('aqua');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(glb.some((u) => u.includes('aqua-b'))).toBe(true);
  await openSatellite(page, 'TERRA');
  await clickWhenInteractive(page, page.locator('#satellite-card-approach'));
  await expect.poll(modelTarget, { timeout: 90_000 }).toBe('terra');
  await expect(chip).toHaveAttribute('data-state', 'shown', {
    timeout: 90_000,
  });
  expect(glb.some((u) => u.includes('terra'))).toBe(true);

  await openSatellite(page, 'ATLAS CENTAUR 2');
  await clickWhenInteractive(page, page.locator('#satellite-card-follow'));
  await expect(page.locator('#satellite-overlay')).toHaveAttribute(
    'data-following',
    '694'
  );
  await expect(chip).toBeHidden({ timeout: 30_000 });
  await expect(chip).toHaveAttribute('data-state', 'idle');
});

test('« Approcher » attend le morceau, le visiteur choisit autre chose : la commande périmée ne reprend pas la caméra', async ({
  page,
}) => {
  await page.setViewportSize(ISS_VIEWPORT);
  test.setTimeout(240_000);
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(/craftPresence\.ts/, async (route) => {
    await gate;
    await route.continue();
  });
  await boot(page, 'jupiter', '2024-07-01T12:00:00Z');
  // Cibler Juno : le morceau est demandé (et retenu par la porte), la fiche propose « Approcher ».
  await chooseJuno(page);
  const button = page.locator('#craft-approach');
  await expect(button).toBeVisible({ timeout: 60_000 });
  await button.click();
  // Avant l'arrivée du morceau, le visiteur choisit Jupiter.
  await page.locator('#orbit-jupiter').dispatchEvent('click');
  const onJupiter = (): boolean => {
    const url = new URL(page.url());
    return (
      url.pathname.includes('/jupiter') ||
      url.searchParams.get('body') === 'jupiter'
    );
  };
  await expect.poll(onJupiter, { timeout: 30_000 }).toBe(true);
  release();
  await page.waitForTimeout(3000);
  // La commande est périmée : Jupiter reste la cible, aucun bandeau, aucun fichier.
  expect(onJupiter()).toBe(true);
  await expect(page.locator('#craft-presence-chip')).toBeHidden();
  await expect(page.locator('#spacecraft-overlay')).toHaveAttribute(
    'data-suppressed',
    ''
  );
});
