import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { clickWhenCalm, waitForCalmMainThread } from './mainThread';
import { blockExternalNetwork } from './netBlock';
import { scaleFromSlider } from '../src/ui/speedSlider';

/**
 * UNE VISITE EMPRUNTE LA VITESSE ET LA RENDUE TELLE QUE LE VISITEUR LA VOULAIT (GAL-PRODUCT-013).
 *
 * Défaut constaté sur la production le 2026-11-12 (GAL-PRODUCT-012, § C) : la visite des
 * Galiléennes impose 200 000x par `om.setSimulationSpeed`, hors du module qui possède le curseur,
 * puis remet 1:1 en dur. Avec une vitesse de départ de 6,6 h/s, l'horloge tournait ensuite à 1:1
 * pendant que le curseur et le libellé annonçaient toujours 6,6 h/s : la vitesse annoncée n'était
 * pas la vitesse appliquée, et celle que le visiteur avait choisie était perdue.
 *
 * Ce que ce fichier tient, dans un vrai navigateur :
 *   - PENDANT la visite, curseur, libellé et ARIA disent la vitesse que la visite impose ;
 *   - APRÈS (fin normale, Fermer, Échap), ils redisent la vitesse DEMANDÉE avant, avec son signe,
 *     et l'horloge la suit (mesurée, pas déduite du libellé) ;
 *   - une visite qui ne touche pas à la vitesse ne la touche pas ;
 *   - la date atteinte reste (GAL-PRODUCT-012) et ne fait aucun saut au moment du retour.
 * Le plafond de débit qui bouge pendant une visite est tenu par `ui/playbackTour.test.ts`, où il
 * se règle à la main ; ici un lien lent donnerait une mesure de l'horloge sans valeur.
 */
const TOURS = resolve(import.meta.dirname, '../src/registry/tours');
const ORDER = (
  JSON.parse(readFileSync(resolve(TOURS, 'order.json'), 'utf-8')) as {
    order: string[];
  }
).order;
const GALILEANS = ORDER.indexOf('galileans');
const KUIPER = ORDER.indexOf('kuiper');

/** Libellés anglais des positions de curseur utilisées (80 : 6,6 h/s ; 20 : en arrière). */
const REAL_TIME = '1:1 · Earth real time';
const FORWARD = { slider: 80, label: '6.6 h/s' };
const BACKWARD = { slider: 20, label: '◀ 6.6 h/s (past)' };
/** 200 000x, ce que la visite des Galiléennes impose, vu par le libellé. */
const TOUR_LABEL = '2.3 d/s';
const TOUR_SCALE = 200_000;

const JUMP_TIMEOUT = 90_000;

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  // L'instant de DÉBUT de chaque image, noté avant que l'application n'y synchronise son horloge :
  // posée au chargement du document, cette boucle s'inscrit la première, et chaque image réinscrit
  // les deux dans le même ordre. C'est le temps réel de la valeur affichée ensuite.
  await page.addInitScript(() => {
    const frame = { at: 0, count: 0 };
    (window as unknown as { __frame: typeof frame }).__frame = frame;
    const tick = (): void => {
      requestAnimationFrame(tick);
      frame.at = performance.now();
      frame.count++;
    };
    requestAnimationFrame(tick);
  });
});

async function load(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 30_000 });
  await waitForCalmMainThread(page);
}

/** Pose le curseur comme un glissement le ferait (`input`), puis attend que le libellé suive. */
async function dragSpeed(page: Page, value: number): Promise<void> {
  await page.locator('#speed-range').evaluate((element, next) => {
    const input = element as HTMLInputElement;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function speedUi(
  page: Page
): Promise<{ value: number; label: string; aria: string; capped: boolean }> {
  return page.evaluate(() => {
    const range = document.getElementById('speed-range') as HTMLInputElement;
    return {
      value: Number(range.value),
      label: document.getElementById('speed-value')!.textContent ?? '',
      aria: range.getAttribute('aria-valuetext') ?? '',
      capped: range.dataset['capped'] !== undefined,
    };
  });
}

/** Une valeur affichée de l'horloge, avec le début de l'image qui l'a produite. */
interface ClockSample {
  /** Date et heure de simulation lues ensemble, en secondes. */
  sim: number;
  /** `performance.now()` au début de cette image, en millisecondes. */
  t: number;
}

/** 6,6 h/s, la vitesse des deux positions de départ (80 en avant, 20 en arrière). */
const SIX_POINT_SIX_HOURS = 23_760;
/** Intervalles exigés à 6,6 h/s : assez pour qu'une image retenue ne fasse pas la médiane. */
const FAST_INTERVALS = 8;
/** À 1:1 l'affichage change une fois par seconde : deux intervalles couvrent la fenêtre. */
const REAL_TIME_INTERVALS = 2;
/** Durée minimale observée, en millisecondes. */
const CLOCK_SPAN = 2_000;
/**
 * Délai de garde, pas un seuil : neuf réécritures sur des images de 5 s (les pics mesurés après
 * un démarrage, `e2e/mainThread.ts`). Une horloge arrêtée échoue toujours, à l'expiration.
 */
const CLOCK_TIMEOUT = 45_000;

/**
 * Les valeurs successives de l'horloge AFFICHÉE, datées par l'image qui les a produites.
 *
 * LIRE L'AFFICHAGE À UN INSTANT QUELCONQUE NE MESURE PAS UNE VITESSE (GAL-CI-RELIABILITY-001).
 * `ui/timePanel` réécrit `#clock-display` toutes les 250 ms à partir de la dernière image : la
 * valeur lue a l'âge de cette image, d'autant plus grand que les images sont longues. Deux
 * lectures à 2 s d'écart, d'âges différents, se trompent d'une image ou plus (mesuré avec des
 * images de 430 ms sur une horloge JUSTE : 18 900 et 28 300 s/s pour 23 685). Chaque valeur est
 * donc relevée au moment de son écriture, avec le début de l'image qu'elle décrit.
 *
 * Seules les images postérieures à l'appel comptent : après une visite, une valeur d'AVANT la
 * restitution (200 000x) ne peut pas entrer dans la mesure (GAL-RELEASE-013). On observe des
 * CHANGEMENTS de l'affichage, jamais un délai ; au bout du délai de garde, on rend ce qu'on a,
 * et `expectRate` échoue sur une horloge arrêtée.
 */
async function readClock(
  page: Page,
  startSlider: number
): Promise<ClockSample[]> {
  return page.evaluate(
    ({ intervals, span, timeout }) =>
      new Promise<{ sim: number; t: number }[]>((resolve) => {
        const frame = (
          window as unknown as { __frame: { at: number; count: number } }
        ).__frame;
        const calledAt = frame.count;
        const clock = document.getElementById('clock-display')!;
        const date = document.getElementById('date-input') as HTMLInputElement;
        const samples: { sim: number; t: number }[] = [];
        // Rappelé après la réécriture ENTIÈRE du panneau : date et heure vont ensemble.
        const observer = new MutationObserver(() => {
          const last = samples[samples.length - 1];
          if (frame.count === calledAt || last?.t === frame.at) return;
          const sim = Date.parse(`${date.value}T${clock.textContent}Z`) / 1000;
          samples.push({ sim, t: frame.at });
          if (samples.length > intervals && frame.at - samples[0]!.t >= span)
            done();
        });
        const guard = setTimeout(done, timeout);
        function done(): void {
          observer.disconnect();
          clearTimeout(guard);
          resolve(samples);
        }
        observer.observe(clock, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      }),
    {
      intervals: startSlider === 50 ? REAL_TIME_INTERVALS : FAST_INTERVALS,
      span: CLOCK_SPAN,
      timeout: CLOCK_TIMEOUT,
    }
  );
}

/**
 * La vitesse SIGNÉE de l'horloge, jugée sur ses valeurs successives.
 *
 * La MÉDIANE des intervalles, et non le total : le produit RETIENT la date tant que ses
 * éphémérides ne sont pas arrivées (lot 17, D3), ce qu'une image chargée provoque en lecture
 * rapide. C'est une attente voulue, tenue par `ephemerisClockGate.test.ts`, pas une vitesse. Une
 * horloge arrêtée, trop lente, trop rapide ou lourdement retenue sur la moitié des intervalles
 * échoue, et AUCUN intervalle ne peut aller à contresens.
 */
function expectRate(samples: ClockSample[], startSlider: number): void {
  const rates = samples.slice(1).map((next, i) => {
    const previous = samples[i]!;
    return (next.sim - previous.sim) / ((next.t - previous.t) / 1000);
  });
  const sorted = [...rates].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  const median = (sorted[Math.floor(middle)]! + sorted[Math.ceil(middle)]!) / 2;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const simSeconds = first && last ? last.sim - first.sim : 0;
  const elapsed = first && last ? (last.t - first.t) / 1000 : 0;
  const info = JSON.stringify({
    median: Math.round(median),
    simSeconds,
    elapsed: Math.round(elapsed * 1000) / 1000,
    rates: rates.map(Math.round),
  });
  expect(elapsed, info).toBeGreaterThanOrEqual(CLOCK_SPAN / 1000);
  if (startSlider === 50) {
    // 1:1 : progression cohérente avec le temps réel, À LA PRÉCISION DE L'AFFICHAGE. L'heure se lit à la
    // seconde : sur une fenêtre de ~2 s, la lecture entière se trompe d'une seconde au plus, soit ±50 % en
    // taux. Le seuil en taux (0,5) tombait donc sur sa propre borne (run 45533132380 : 1 s simulée en
    // 2,029 s réelles, taux 0,493, vert au réessai). L'écart en SECONDES reste discriminant : une horloge
    // arrêtée ou doublée s'écarte de 2 s, la précision de lecture d'au plus 1 s (+ 0,25 s de marge).
    expect(rates.length, info).toBeGreaterThanOrEqual(REAL_TIME_INTERVALS);
    expect(Math.abs(simSeconds - elapsed), info).toBeLessThan(1.25);
    return;
  }
  expect(rates.length, info).toBeGreaterThanOrEqual(FAST_INTERVALS);
  // En avant le temps avance, en arrière il RECULE, à la même magnitude.
  const direction = startSlider > 50 ? 1 : -1;
  const slowest = Math.min(...rates.map((rate) => rate * direction));
  expect(slowest, info).toBeGreaterThanOrEqual(0);
  expect(median * direction, info).toBeGreaterThan(SIX_POINT_SIX_HOURS * 0.5);
  expect(median * direction, info).toBeLessThan(SIX_POINT_SIX_HOURS * 1.5);
}

test('la mesure refuse un mauvais signe, un mauvais module et une horloge arrêtée', () => {
  // Des valeurs successives espacées d'une image : une vitesse par intervalle.
  const series = (rates: number[], step = 0.4): ClockSample[] => {
    const samples = [{ sim: 1_800_000_000, t: 5_000 }];
    for (const rate of rates) {
      const last = samples[samples.length - 1]!;
      samples.push({ sim: last.sim + rate * step, t: last.t + step * 1000 });
    }
    return samples;
  };
  const steady = (rate: number, count = 8): ClockSample[] =>
    series(Array<number>(count).fill(rate));
  const six = SIX_POINT_SIX_HOURS;

  expect(() => expectRate(steady(six), 80)).not.toThrow();
  expect(() => expectRate(steady(-six), 20)).not.toThrow();
  // Signe, module : la vitesse de la visite (200 000x) ou 1:1 restées après elle.
  expect(() => expectRate(steady(-six), 80)).toThrow();
  expect(() => expectRate(steady(six), 20)).toThrow();
  expect(() => expectRate(steady(200_000), 80)).toThrow();
  expect(() => expectRate(steady(1), 80)).toThrow();
  expect(() => expectRate(steady(six * 0.4), 80)).toThrow();
  // Un seul intervalle à contresens suffit.
  expect(() =>
    expectRate(series([six, six, six, -six, six, six, six, six]), 80)
  ).toThrow();
  // Une date retenue le temps d'une image (D3) n'est pas une mauvaise vitesse...
  expect(() =>
    expectRate(series([six, six, six / 4, six, six, six / 3, six, six]), 80)
  ).not.toThrow();
  // ...une horloge retenue plus de la moitié du temps, si ; une horloge arrêtée ne réécrit plus
  // rien et n'a pas assez de valeurs.
  expect(() =>
    expectRate(series([six, 0, 0, six / 5, 0, six / 5, six, six / 5]), 80)
  ).toThrow();
  expect(() => expectRate(steady(six, 3), 80)).toThrow();
  expect(() => expectRate([], 80)).toThrow();

  // 1:1, à la seconde près : le relevé du run 45533132380 (1 s en 2,029 s) est juste, une horloge
  // arrêtée ou doublée ne l'est pas, ni la vitesse d'avant la visite.
  const seconds = (simSeconds: number): ClockSample[] => [
    { sim: 0, t: 0 },
    { sim: Math.floor(simSeconds / 2), t: 1_015 },
    { sim: simSeconds, t: 2_029 },
  ];
  expect(() => expectRate(seconds(1), 50)).not.toThrow();
  expect(() => expectRate(seconds(3), 50)).not.toThrow();
  expect(() => expectRate(seconds(0), 50)).toThrow();
  expect(() => expectRate(seconds(4), 50)).toThrow();
  expect(() => expectRate(steady(six), 50)).toThrow();
  expect(() => expectRate([], 50)).toThrow();
});

async function startTour(page: Page, index: number): Promise<void> {
  await page.locator('#help-btn').click();
  await page.locator('.stour-start').click();
  await page.locator('.stour-picker-item').nth(index).click();
  await expect(page.locator('.stour-card')).toBeVisible();
}

async function advanceToEnd(page: Page): Promise<void> {
  const card = page.locator('.stour-card');
  const next = page.locator('.stour-next');
  for (let i = 0; i < 40; i++) {
    if (!(await card.isVisible())) return;
    if (!(await next.isDisabled())) await clickWhenCalm(page, next);
    else await page.waitForTimeout(250);
  }
  await expect(card).toBeHidden({ timeout: JUMP_TIMEOUT });
}

/** Attend que la visite ait imposé SA vitesse : le libellé quitte celui de départ. */
async function waitForTourSpeed(page: Page): Promise<void> {
  await expect(page.locator('#speed-value')).toHaveText(TOUR_LABEL, {
    timeout: JUMP_TIMEOUT,
  });
}

for (const [name, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['mobile 390 px', { width: 390, height: 844 }],
] as const) {
  test.describe(`la vitesse après une visite, ${name}`, () => {
    test.use({ viewport });
    test.setTimeout(240_000);

    for (const [label, start, how] of [
      ['départ 1:1, fin normale', { slider: 50, label: REAL_TIME }, 'end'],
      ['départ en avant, fin normale', FORWARD, 'end'],
      ['départ en arrière, Fermer', BACKWARD, 'close'],
      ['départ en avant, Échap', FORWARD, 'escape'],
    ] as const) {
      test(`Galiléennes : ${label}`, async ({ page }) => {
        await load(page);
        await dragSpeed(page, start.slider);
        await expect(page.locator('#speed-value')).toHaveText(start.label);
        const dateInput = page.locator('#date-input');
        const dateBefore = await dateInput.inputValue();

        await startTour(page, GALILEANS);
        await waitForTourSpeed(page);

        // PENDANT : curseur, libellé et ARIA disent la vitesse de la visite, d'une seule voix.
        const dateDuring = await dateInput.inputValue();
        const during = await speedUi(page);
        expect(during.label).toBe(TOUR_LABEL);
        expect(during.aria).toBe(TOUR_LABEL);
        // Le curseur natif (`step="1"`) arrondit la position : sa vitesse mathématique n'est
        // qu'une représentation APPROCHÉE de celle qui s'applique. L'horloge, le libellé et
        // l'ARIA, eux, disent la vitesse exacte de la visite. Mesuré : voir l'annotation.
        const implied = scaleFromSlider(during.value);
        test.info().annotations.push({
          type: 'curseur',
          description: `valeur DOM ${during.value}, vitesse implicite ${implied}, visite ${TOUR_SCALE}, rapport ${(implied / TOUR_SCALE).toFixed(3)}`,
        });
        expect(Number.isInteger(during.value)).toBe(true);
        expect(implied / TOUR_SCALE).toBeGreaterThan(1 / 1.5);
        expect(implied / TOUR_SCALE).toBeLessThan(1.5);
        expect(during.value).toBeGreaterThan(50);
        expect(during.value).not.toBe(start.slider);

        if (how === 'end') await advanceToEnd(page);
        else {
          await waitForCalmMainThread(page);
          if (how === 'close')
            await clickWhenCalm(page, page.locator('.stour-close'));
          else await page.keyboard.press('Escape');
        }
        await expect(page.locator('.stour-card')).toBeHidden({
          timeout: JUMP_TIMEOUT,
        });

        // La date de la visite reste, sans saut au retour (GAL-PRODUCT-012) : lue AVANT toute
        // mesure de l'horloge, elle n'est jamais en deçà de celle que la visite avait atteinte.
        const dateAfter = await dateInput.inputValue();
        expect(dateAfter >= dateDuring, `${dateDuring} puis ${dateAfter}`).toBe(
          true
        );
        if (how === 'end') expect(dateAfter).not.toBe(dateBefore);
        expect(new URL(page.url()).searchParams.get('date')).not.toBeNull();

        // APRÈS : la vitesse DEMANDÉE avant la visite, avec son signe, partout.
        const after = await speedUi(page);
        expect(after.label).toBe(start.label);
        expect(after.aria).toBe(start.label);
        expect(after.value).toBe(start.slider);
        expect(after.capped).toBe(false);
        expectRate(await readClock(page, start.slider), start.slider);
      });
    }

    test('Kuiper, qui ne touche pas à la vitesse, la laisse telle que choisie', async ({
      page,
    }) => {
      await load(page);
      await dragSpeed(page, FORWARD.slider);
      await expect(page.locator('#speed-value')).toHaveText(FORWARD.label);

      await startTour(page, KUIPER);
      // Aucune vitesse n'est imposée pendant la visite.
      expect((await speedUi(page)).label).toBe(FORWARD.label);
      await advanceToEnd(page);
      await expect(page.locator('.stour-card')).toBeHidden();

      const after = await speedUi(page);
      expect(after.label).toBe(FORWARD.label);
      expect(after.aria).toBe(FORWARD.label);
      expect(after.value).toBe(FORWARD.slider);
      expectRate(await readClock(page, FORWARD.slider), FORWARD.slider);
    });
  });
}
