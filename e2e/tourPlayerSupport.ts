import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  clickWhenCalm,
  clickWhenInteractive,
  waitForCalmMainThread,
  waitForInteractiveMainThread,
} from './mainThread';
import { reportFailureDiagnostics } from './failureDiagnostics';
import { blockExternalNetwork } from './netBlock';

/**
 * LES VISITES SONT LUES DANS LE REGISTRE, PAS ÉCRITES ICI (lot 21).
 *
 * Ce fichier comptait « 3 » en dur. Depuis que les visites sont des fiches
 * (`src/registry/tours/`), le compte et les titres viennent d'`order.json` et des fiches
 * elles-mêmes : c'est ce qui rend vraie la promesse du lot — ajouter une visite est une fiche et
 * une ligne d'ordre, sans toucher une ligne de `.ts`, pas même un test.
 */
const TOURS = resolve(import.meta.dirname, '../src/registry/tours');
export const ORDER = (
  JSON.parse(readFileSync(resolve(TOURS, 'order.json'), 'utf-8')) as {
    order: string[];
  }
).order;
export const FICHES = ORDER.map(
  (id) =>
    JSON.parse(readFileSync(resolve(TOURS, `${id}.json`), 'utf-8')) as {
      title: { en: string };
      steps: { kind: string; text?: { en: string }; durationMs?: number }[];
    }
);
/** La légende anglaise la plus longue du registre, et la visite qui la porte. */
export const LONGEST_CAPTION = FICHES.flatMap((fiche, index) =>
  fiche.steps
    .filter((step) => step.kind === 'caption' && step.text !== undefined)
    .map((step) => ({ index, text: step.text!.en }))
).reduce((best, entry) =>
  entry.text.length > best.text.length ? entry : best
);
export const TITLES_EN = FICHES.map((fiche) => fiche.title.en);

/** Les crochets communs des specs de visites (GAL-ICE-GIANTS-001, durcissement : le fichier a été scindé). */
export function installTourHooks(): void {
  test.afterEach(async ({ page }, testInfo) => {
    await reportFailureDiagnostics(page, testInfo);
  });

  test.beforeEach(async ({ page }) => {
    await blockExternalNetwork(page);
    // Évite que le tour d'accueil première-visite (`ui/guidedTour.ts`) ne s'affiche par-dessus
    // et n'intercepte les clics — sans rapport avec les tours scénarisés testés ici.
    await page.addInitScript(() => {
      localStorage.setItem('ssv-guided-tour-v1', '1');
      localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    });
  });
}

export async function openPicker(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 30_000 });
  // Le chargeur masqué ne veut pas dire « cliquable » : la mesure est dans `e2e/mainThread.ts`.
  // C'est la même cause qui a fait expirer `.stour-next` à 15 s dans le shard 6 rouge de la
  // PR #42, juste après `titan.spec.ts`, le journal s'arrêtant à « done scrolling ».
  await waitForCalmMainThread(page);
  await page.locator('#help-btn').click();
  await page.locator('.stour-start').click();
  await expect(page.locator('.stour-picker')).toBeVisible();
}

/**
 * Clique « Suivant » tant qu'il est actif (légende sans durée), attend sinon (étape
 * flyTo/jumpToDate en cours — instantanée sous `reducedMotion: 'reduce'`, cf. playwright.config.ts).
 */
export async function advanceToEnd(page: Page): Promise<void> {
  const card = page.locator('.stour-card');
  const next = page.locator('.stour-next');
  for (let i = 0; i < 20; i++) {
    if (!(await card.isVisible())) return;
    if (!(await next.isDisabled())) {
      // Une visite en cours enchaîne vols de caméra et sauts de date : le thread est occupé
      // par à-coups, et c'est ce clic-ci qui a expiré dans le shard 6 rouge de la PR #42.
      await clickWhenCalm(page, next);
    } else {
      await page.waitForTimeout(200);
    }
  }
  await expect(card).toBeHidden({ timeout: 20_000 });
}

/**
 * Démarre la visite `index` et attend que la scène ait fini d'encaisser sa première étape.
 *
 * L'apaisement n'est pas décoratif : la visite de l'éclipse commence par un SAUT DE DATE, qui
 * recharge des fenêtres d'éphémérides et recalcule toutes les positions. Sous frein CPU × 8, le
 * clic suivant sur `.stour-close` expirait à 15 s — et seulement pour l'éclipse, les trois
 * autres visites passant (mesuré le 2026-09-28). C'est la même cause que dans
 * `e2e/mainThread.ts`, à un autre instant : le thread, pas le réseau.
 */
export async function startTour(page: Page, index: number): Promise<void> {
  await page.locator('.stour-picker-item').nth(index).click();
  await expect(page.locator('.stour-card')).toBeVisible();
  if (!reachesAGestureCaption(index)) {
    // Aucune légende n'attend un geste (visite à légendes minutées) : rien ne dit quand ses
    // étapes automatiques sont finies, on garde l'attente de calme d'avant, sans changement.
    await waitForCalmMainThread(page);
    return;
  }
  // DISPONIBLE POUR UN CLIC, pas « surface entièrement peinte » (GAL-CI-STABILITY-001C).
  //
  // Le défaut : `waitForCalmMainThread` exige aussi `data-surface-busy` à zéro. Les visites de la
  // Terre plongent sur des lieux et chargent des dizaines de carreaux, que le moteur admet un par
  // image : le compte descend de 51 à 0 en autant d'images, soit plus d'une minute quand l'image
  // dure 650 ms (delta du Nil, run `43641969374` : images de 528 à 696 ms, sous le budget de
  // 1 500, 2 carreaux restants à l'expiration des 60 s).
  //
  // Ignorer ce compte seul ne suffit PAS, mesuré en local sous frein ×8 : le fil paraît calme
  // 0,6 à 4 s après le départ, alors que la visite joue encore ses étapes automatiques (vol, saut
  // de date, plongée) ; la vague de carreaux et de textures arrive ensuite, et le clic sur
  // « Fermer » tombait dessus (2 échecs sur 6, 15 s à « scrolling into view »). Le compte de
  // carreaux était, sans le dire, ce qui retenait le test jusqu'à la fin de ces étapes.
  //
  // On attend donc l'ÉTAT QUI LE DIT VRAIMENT : la visite s'est arrêtée sur une légende qui
  // attend un geste (« Suivant » actif), donc ses étapes automatiques sont finies ; puis le fil
  // doit répondre (images sous le budget, aucune texture en vol, scène immobile). Les carreaux
  // encore en file à ce moment ne gênent pas un clic : mesuré, leurs images font 25 à 80 ms.
  await expect(page.locator('.stour-next')).toBeEnabled({ timeout: 60_000 });
  await waitForInteractiveMainThread(page);
}

/**
 * Cette visite a-t-elle une légende sans durée, donc qui attend un geste ? Lu dans la fiche, comme
 * le reste du fichier : la boucle sur le registre n'a pas de liste à tenir à la main.
 */
export function reachesAGestureCaption(index: number): boolean {
  return FICHES[index]!.steps.some(
    (step) => step.kind === 'caption' && step.durationMs === undefined
  );
}

/**
 * CHAQUE visite du registre démarre et se ferme — la boucle est sur `order.json`, jamais sur des
 * indices écrits à la main.
 *
 * Deux tests nommaient `nth(1)` et `nth(2)` (« galileans », « kuiper ») : une visite ajoutée
 * n'était donc exercée par rien. Cette forme-ci couvre la quatrième sans être modifiée, ce qui est
 * la même promesse que le lot tient sur le reste de la chaîne.
 */
export function defineRegistryTours(group: 1 | 2 | 3 | 4): void {
  test.describe(`every tour of the registry (group ${group} of 4)`, () => {
    // Ces tests jugent le câblage (la visite part, son compte est juste, elle se ferme), pas l'image : en rendu logiciel, 800 x 450 les joue
    // deux fois plus vite que 1024 x 576 (dix visites : 3,2 min puis 1,5). L'image du bureau est jugée par les autres fichiers de visites.
    test.use({ viewport: { width: 800, height: 450 } });
    installTourHooks();
    for (const [index, id] of ORDER.entries()) {
      if (index % 4 !== group - 1) continue;
      test(`${id} runs and can be closed`, async ({ page }) => {
        await openPicker(page);
        await startTour(page, index);

        const card = page.locator('.stour-card');
        await expect(card).toBeVisible();
        // Le TOTAL, pas l'étape courante : une visite dont les premières étapes sont instantanées
        // (l'éclipse saute la date, puis vole) a déjà dépassé l'étape 1 quand on regarde, et une
        // assertion sur « 1 » serait une course. Le total, lui, vient de la fiche et ne bouge pas.
        await expect(page.locator('.stour-progress')).toHaveText(
          new RegExp(`\\b${FICHES[index]!.steps.length}$`)
        );

        // La visite CONTINUE de jouer pendant qu'on regarde : on ferme quand la scène a rendu la
        // main, sinon le clic tombe dans le vol ou le saut de date de l'étape suivante.
        await clickWhenInteractive(page, page.locator('.stour-close'));
        await expect(card).toBeHidden();
        await expect(page.locator('#body-info')).toBeHidden();
      });
    }
  });
}
