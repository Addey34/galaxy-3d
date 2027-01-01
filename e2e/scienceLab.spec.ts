import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unfoldBodyCard } from './bodyCard';
import { blockExternalNetwork } from './netBlock';

/** Autant d'onglets que d'entrées du registre, lu dans sa source : recopié ici, ce nombre a fait échouer la publication du neuvième. */
const EXPERIMENT_COUNT = readFileSync('src/ui/labExperiments.ts', 'utf8').match(
  /titleKey: 'lab\.exp\./g
)!.length;

/**
 * GAL-SCIENCE-LAB-001 : le laboratoire scientifique est un module chargé AU PREMIER CLIC
 * (`ui/labLauncher`), avec trois expériences qui se montent à la demande. Les scénarios fixent ce que le
 * chargement différé et l'interface ne doivent pas casser :
 *   - rien n'est chargé au démarrage, le déclencheur est étiqueté ;
 *   - le laboratoire s'ouvre, change d'expérience et de monde, et se ferme ;
 *   - la scène est INTACTE : ni la date, ni la vitesse, ni le corps suivi ne bougent (le laboratoire lit,
 *     n'écrit pas) ;
 *   - les valeurs sont celles du catalogue : la masse d'un objet reste la même, son poids change, et une
 *     grandeur sans gravité publiée reste dite indisponible ;
 *   - l'expérience orbitale a sa propre horloge ;
 *   - les ressources sont libérées à la fermeture (plus de boucle d'animation, plus de nœud).
 * Chacun démarre l'application entière : ils sont ici, et non dans `test:pages`.
 */
const CHUNK =
  /\/src\/ui\/lab(Panel|GravityView|ScaleView|OrbitView|LightView|EnergyView)\.ts(\?.*)?$/;
const TRIGGER = '#lab-trigger';
const PANEL = '#science-lab';

async function boot(
  page: Page,
  path = '/earth/'
): Promise<{ requests: string[] }> {
  await blockExternalNetwork(page);
  const requests: string[] = [];
  page.on('request', (request) => {
    if (CHUNK.test(request.url())) requests.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto(path);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  return { requests };
}

/** Ce que le laboratoire ne doit jamais changer de la scène. */
async function sceneState(page: Page): Promise<{
  speed: string;
  slider: string;
  path: string;
  title: string;
  date: string;
}> {
  return page.evaluate(() => ({
    speed: document.getElementById('speed-value')?.textContent ?? '',
    slider: (document.getElementById('speed-range') as HTMLInputElement).value,
    path: location.pathname,
    title: document.title,
    date: new URLSearchParams(location.search).get('date') ?? '',
  }));
}

async function openLab(page: Page): Promise<void> {
  await page.locator(TRIGGER).click();
  await expect(page.locator(PANEL)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(`${PANEL} .lab-card`).first()).toBeVisible({
    timeout: 30_000,
  });
}

/** Un nombre lu dans un texte localisé en anglais : « 113.4 N » vers 113.4. */
function numberOf(text: string | null): number {
  const match = /-?\d[\d,]*\.?\d*(?:E\d+)?/.exec(text ?? '');
  return match ? Number(match[0].replace(/,/g, '')) : Number.NaN;
}

test('rien n’est chargé au démarrage, le déclencheur est étiqueté', async ({
  page,
}) => {
  const { requests } = await boot(page);
  await page.waitForTimeout(1500);
  expect(requests, 'morceaux du laboratoire demandés au démarrage').toEqual([]);
  await expect(page.locator(PANEL)).toHaveCount(0);
  const trigger = page.locator(TRIGGER);
  await expect(trigger).toHaveAttribute('aria-label', 'Science lab');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('s’ouvre avec ses mondes et ses résultats même sans fiche ouverte avant', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await boot(page, '/');
  await openLab(page);
  const panel = page.locator(PANEL);
  await expect(panel.locator('.lab-card')).toHaveCount(3);
  await expect(panel.locator('.lab-card[data-body="moon"]')).toContainText(
    /\d\sN/
  );
});

test('ouvre la gravité, compare des mondes, laisse la scène intacte et se ferme', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { requests } = await boot(page);
  const before = await sceneState(page);

  await openLab(page);
  expect(
    requests.length,
    'le premier clic charge le laboratoire'
  ).toBeGreaterThan(0);
  const panel = page.locator(PANEL);
  await expect(page.locator(TRIGGER)).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('tab')).toHaveCount(EXPERIMENT_COUNT);
  await expect(panel.getByRole('tab', { name: 'Gravity' })).toHaveAttribute(
    'aria-selected',
    'true'
  );

  // Trois mondes par défaut : le poids d'un objet de 70 kg est plus faible sur la Lune que sur Terre.
  const weight = async (body: string): Promise<number> =>
    numberOf(
      await panel
        .locator(`.lab-card[data-body="${body}"] .lab-fig`, {
          hasText: 'Weight of the object',
        })
        .locator('.lab-fig-value')
        .textContent()
    );
  const earth = await weight('earth');
  const moon = await weight('moon');
  expect(earth).toBeGreaterThan(600);
  expect(earth).toBeLessThan(750);
  expect(moon).toBeGreaterThan(100);
  expect(moon).toBeLessThan(125);

  // La masse de l'objet change, le poids suit proportionnellement : le rapport Lune / Terre reste le même.
  const ratioBefore = moon / earth;
  await panel.locator('.lab-number').fill('140');
  await expect
    .poll(async () => weight('earth'), { timeout: 5000 })
    .toBeGreaterThan(earth * 1.9);
  const ratioAfter = (await weight('moon')) / (await weight('earth'));
  expect(ratioAfter).toBeCloseTo(ratioBefore, 2);

  // Une grandeur calculée est dite calculée ; une masse du catalogue ne l'est pas.
  await expect(
    panel
      .locator('.lab-card[data-body="earth"] .lab-fig', {
        hasText: 'Escape speed',
      })
      .locator('.lab-tag')
  ).toHaveText('Calculated by the lab');
  await expect(
    panel
      .locator('.lab-card[data-body="earth"] .lab-fig', {
        hasText: 'Mass of the world',
      })
      .locator('.lab-tag')
  ).toHaveText('Measured');

  // La scène n'a pas bougé : même vitesse, même chemin, même titre.
  expect(await sceneState(page)).toEqual(before);
  // Témoin : la sonde VOIT un changement de vitesse (sans lui, l'égalité ci-dessus ne prouverait rien).
  await page.locator('#speed-range').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '0.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await sceneState(page)).not.toEqual(before);
  await page.locator('#speed-range').evaluate((element, value) => {
    const input = element as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, before.slider);
  await expect
    .poll(async () => (await sceneState(page)).speed)
    .toBe(before.speed);

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator(TRIGGER)).toHaveAttribute('aria-expanded', 'false');
  expect(await sceneState(page)).toEqual(before);
  // Les ressources sont libérées : plus aucune expérience montée.
  await expect(page.locator('#lab-experiment')).toBeEmpty();
});

test('une grandeur sans gravité publiée reste indisponible, sans être reconstruite', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page);
  await openLab(page);
  const panel = page.locator(PANEL);
  // Éros : masse et rayon publiés, gravité déclarée inconnue.
  await panel.locator('.lab-picker-add').selectOption('eros');
  const card = panel.locator('.lab-card[data-body="eros"]');
  await expect(card).toBeVisible();
  await expect(
    card.locator('.lab-fig', { hasText: 'Weight of the object' })
  ).toContainText('Cannot be calculated: reference gravity not available');
  await expect(
    card.locator('.lab-fig', { hasText: 'Escape speed' }).locator('.lab-tag')
  ).toHaveText('Calculated by the lab');
  // Retirer un monde, puis le dernier refusé.
  await panel.getByRole('button', { name: 'Remove Eros' }).click();
  await expect(card).toHaveCount(0);
});

test('les échelles : rapports, zoom sans agrandissement, distances datées', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page);
  const before = await sceneState(page);
  await openLab(page);
  const panel = page.locator(PANEL);
  await panel.getByRole('tab', { name: 'Scale' }).click();
  await expect(panel.locator('.lab-scale')).toBeVisible({ timeout: 30_000 });
  // La sélection de la gravité est reprise (Terre, Lune, Mars) ; on y ajoute Jupiter.
  await expect(panel.locator('.lab-world')).toHaveCount(3);
  await panel.locator('.lab-picker-add').selectOption('jupiter');
  await expect(panel.locator('.lab-world')).toHaveCount(4);

  // À l'échelle commune, Jupiter est 11,2 fois plus large que la Terre (rayons publiés).
  const radius = async (body: string): Promise<number> =>
    page.evaluate((name) => {
      const disc = document.querySelector(
        `#science-lab .lab-world[data-body="${name}"] .lab-disc`
      );
      return disc ? Number(disc.getAttribute('r')) : Number.NaN;
    }, body);
  const jupiter = await radius('jupiter');
  const earth = await radius('earth');
  expect(jupiter / earth).toBeGreaterThan(11);
  expect(jupiter / earth).toBeLessThan(11.4);

  // Le zoom change l'échelle de TOUS les corps : le rapport reste le même sur ceux qui restent, et ceux
  // qui ne tiennent plus dans le cadre sont dits hors cadre au lieu d'être déformés.
  await panel.locator('.lab-select').nth(1).selectOption('moon');
  await expect(panel.locator('.lab-offframe')).toContainText(
    'Jupiter is larger than the frame'
  );
  const marsZoomed = await radius('mars');
  const moonZoomed = await radius('moon');
  expect(moonZoomed).toBeCloseTo(34, 3);
  expect(marsZoomed / moonZoomed).toBeGreaterThan(1.94);
  expect(marsZoomed / moonZoomed).toBeLessThan(1.96);

  // La distance au Soleil porte la date et la source de la position.
  await expect(
    panel.locator('.lab-note', { hasText: 'Distances to the Sun and to Earth' })
  ).toContainText('Positions from');
  const sun = panel
    .locator('.lab-distance[data-body="earth"] .lab-fig', {
      hasText: 'From the Sun',
    })
    .locator('.lab-fig-value');
  await expect(sun).toContainText('AU');
  const au = numberOf((await sun.textContent())?.split('·')[1] ?? '');
  expect(au).toBeGreaterThan(0.98);
  expect(au).toBeLessThan(1.02);
  await expect(
    panel.locator('.lab-distance[data-body="earth"] .lab-light').first()
  ).toContainText('Light takes 8 min');

  // L'axe logarithmique est dit logarithmique.
  await panel.getByLabel('Logarithmic').check();
  await expect(panel.locator('.lab-badge')).toContainText('Logarithmic axis');
  expect(await sceneState(page)).toEqual(before);
});

test('les orbites : horloge propre, résonance exacte puis périodes publiées', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page);
  const before = await sceneState(page);
  await openLab(page);
  const panel = page.locator(PANEL);
  await panel.getByRole('tab', { name: 'Orbits' }).click();
  await expect(panel.locator('.lab-orbit')).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator('.lab-note--model')).toContainText(
    'not an ephemeris'
  );

  const phi = async (): Promise<number> =>
    Number(await panel.locator('.lab-angle-value').getAttribute('data-phi'));
  // Résonance exacte : φ reste à 180° pendant que le modèle avance.
  await expect(panel.locator('.lab-angle .lab-note').first()).toContainText(
    'stays at 180'
  );
  await panel.locator('.lab-range').fill('8');
  await page.getByRole('button', { name: 'Step one day' }).click();
  await page.getByRole('button', { name: 'Step one day' }).click();
  expect(await phi()).toBeCloseTo(180, 3);

  // Périodes publiées : φ dérive, et la vue dit que c'est l'arrondi.
  await panel.getByLabel('Published, four digits').check();
  await expect(panel.locator('.lab-angle .lab-note').first()).toContainText(
    'drifts by'
  );
  await expect(
    panel.locator('.lab-note', { hasText: 'only within rounding' })
  ).toBeVisible();

  // Remise à zéro : le temps du modèle repart de zéro.
  await panel.getByRole('button', { name: 'Reset' }).click();
  await expect(panel.locator('.lab-timer')).toContainText('0.0 days');
  // L'horloge de la scène n'a pas été touchée.
  expect(await sceneState(page)).toEqual(before);
});

test('le changement d’expérience et de corps garde le laboratoire cohérent, et la fiche y mène', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page);
  await unfoldBodyCard(page);
  // Depuis la fiche de la Terre : le bouton ouvre le laboratoire avec la Terre dans la comparaison.
  await page.locator('#lab-compare').click({ timeout: 30_000 });
  const panel = page.locator(PANEL);
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator('.lab-card[data-body="earth"]')).toBeVisible({
    timeout: 30_000,
  });
  // Une autre surface s'ouvre : le coordinateur ferme le laboratoire.
  await page.locator('#events-trigger').click();
  await expect(panel).toBeHidden();
  // Le bouton « Montrer dans la scène » ferme le laboratoire et sélectionne le corps.
  await openLab(page);
  await panel.getByRole('button', { name: 'Show Mars in the scene' }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/mars\//);
});

/**
 * L'ANIMATION EST RÉELLE ET LIBÉRÉE. La suite tourne en mouvement réduit (saut à l'état final) : ici le
 * mouvement est permis, la chute avance image par image, et sa boucle s'arrête à la fermeture. La sonde
 * compte les images demandées par la boucle de chute (reconnue à son code, le serveur de développement
 * ne minifie pas) : un compte qui continue de monter après la fermeture est une fuite.
 */
test('la chute s’anime sans le mouvement réduit, et sa boucle s’arrête à la fermeture', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const w = window as unknown as { __labFrames: number };
    w.__labFrames = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      if (String(callback).includes('longestFall')) w.__labFrames++;
      return original(callback);
    };
  });
  await boot(page);
  await openLab(page);
  const panel = page.locator(PANEL);
  // 1 km : une chute de 14 s sur Terre, assez longue pour la fermer en plein vol.
  await panel.locator('.lab-range').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = input.max;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await panel.getByRole('button', { name: 'Drop' }).click();
  const frames = (): Promise<number> =>
    page.evaluate(
      () => (window as unknown as { __labFrames: number }).__labFrames
    );
  await expect.poll(frames, { timeout: 5000 }).toBeGreaterThan(5);
  const timer = panel.locator('.lab-timer');
  const first = await timer.textContent();
  await expect.poll(async () => timer.textContent()).not.toBe(first);

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  const atClose = await frames();
  await page.waitForTimeout(600);
  expect(await frames(), 'images demandées après la fermeture').toBe(atClose);
});

/**
 * ACCESSIBILITÉ ET MISE EN PAGE, dans les quatre langues, à 390 px. axe sur chaque expérience, puis
 * un débordement mesuré ÉLÉMENT PAR ÉLÉMENT (`.sr-only` exclu, il dépasse toujours) : le panneau défile,
 * donc une mesure globale ne verrait pas un nom rogné.
 */
for (const locale of ['en', 'fr', 'es', 'pt-BR'] as const) {
  test(`axe et débordement à 390 px en ${locale}, sur chaque expérience`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await blockExternalNetwork(page);
    await page.addInitScript((lang) => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
      localStorage.setItem('ssv-locale', lang);
    }, locale);
    await page.goto('/earth/');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
    await openLab(page);
    const panel = page.locator(PANEL);
    const tabs = panel.getByRole('tab');
    for (let index = 0; index < EXPERIMENT_COUNT; index++) {
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
      await expect(
        panel.locator('#lab-experiment').locator('> *').first()
      ).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page })
        .include(PANEL)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations,
        `${locale} / expérience ${index}: ${JSON.stringify(results.violations, null, 2)}`
      ).toEqual([]);
      const overflow = await page.evaluate(() => {
        const root = document.querySelector('#science-lab') as HTMLElement;
        const out: string[] = [];
        for (const node of root.querySelectorAll<HTMLElement>('*')) {
          if (node.closest('.sr-only') || node instanceof SVGElement) continue;
          const over = node.scrollWidth - node.clientWidth;
          if (over > 1 && getComputedStyle(node).overflowX !== 'auto')
            out.push(`${node.className} +${over}px`);
        }
        return out;
      });
      expect(overflow, `${locale} / expérience ${index}`).toEqual([]);
    }
  });
}

test('en unités impériales, le poids est en livres-force et la hauteur en pieds', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await boot(page);
  await page.evaluate(() => localStorage.setItem('ssv-units', 'imperial'));
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await openLab(page);
  const panel = page.locator(PANEL);
  await expect(
    panel
      .locator('.lab-card[data-body="earth"] .lab-fig', {
        hasText: 'Weight of the object',
      })
      .locator('.lab-fig-value')
  ).toContainText('lbf');
  await expect(panel).toContainText(/\d\s?ft/);
});
