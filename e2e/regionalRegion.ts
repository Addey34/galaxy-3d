import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { MOON_SCENE_DATE } from './moonScene';
import {
  waitForCalmMainThread,
  waitForInteractiveMainThread,
} from './mainThread';
import { judgeAscent, type AscentStep } from './ascentJudge';
import { HERE, prepareSurfacePage, TILE_JPEG } from './surfaceTiles';

/**
 * LE BANC D'UNE RÉGION CUITE, DANS UN VRAI NAVIGATEUR (GAL-REGIONAL-EXPLORATION-001).
 *
 * Générique : tout ce qui est propre à une région est LU dans ses propres fichiers livrés (la fiche
 * `src/registry/products/tilesets/<id>.json` pour le répertoire haché, l'emprise, les niveaux et le
 * crédit ; l'inventaire `scripts/pending-publication/<id>/objects.json` pour ce que le service
 * répond), jamais recopié ici. Aucun réseau : la base et la région sont des réponses de test, et
 * tout chemin hors inventaire répond 404, comme sur le service. La vérification des vrais octets
 * est faite hors CI (`PUBLICATION.md`).
 */
export interface RegionSpec {
  id: string;
  body: 'moon' | 'mars';
  /** Un nom du gazetteer DANS l'emprise de la région (le permalink `place=`). */
  place: string;
}

export interface RegionFiche {
  service: { template: string; minLevel: number; maxLevel: number };
  providers: Array<{ name: string; roles: string[] }>;
  title: string;
  acquired: { interval: string[][] };
}

export type ServiceMode = 'serve' | 'absent' | 'down';

const read = <T>(path: string): T =>
  JSON.parse(readFileSync(resolve(HERE, path), 'utf8')) as T;

export function regionFiche(id: string): RegionFiche & { hash: string } {
  const fiche = read<RegionFiche>(
    `../src/registry/products/tilesets/${id}.json`
  );
  const hash = new RegExp(`/imagery/${id}/([0-9a-f]+)/`).exec(
    fiche.service.template
  )?.[1];
  if (!hash) throw new Error(`${id} : pas de répertoire haché dans la fiche`);
  return { ...fiche, hash };
}

/** Les années de début et de fin de l'intervalle d'acquisition de la fiche (ce que le bandeau doit dire). */
export function acquiredYears(fiche: RegionFiche): [string, string] {
  const spans = fiche.acquired.interval;
  const first = spans[0]![0]!;
  const last = spans[spans.length - 1]![1]!;
  return [first.slice(0, 4), last.slice(0, 4)];
}

/** Le crédit que le bandeau doit porter : le nom du fournisseur qui accorde l'usage ou produit. */
export function creditOf(fiche: RegionFiche): string {
  const named = fiche.providers.find(
    (p) => p.roles.includes('licensor') || p.roles.includes('producer')
  );
  if (!named) throw new Error('aucun fournisseur crédité');
  // Le début du nom suffit (le nom entier est long et porte les droits) : jusqu'à la première virgule ou parenthèse.
  return named.name.split(/[,(]/)[0]!.trim();
}

export async function setupRegion(
  page: Page,
  spec: RegionSpec,
  mode: ServiceMode
) {
  const fiche = regionFiche(spec.id);
  const inventory = new Set(
    read<{ objects: Array<{ path: string }> }>(
      `../scripts/pending-publication/${spec.id}/objects.json`
    ).objects.map((o) => o.path)
  );
  await prepareSurfacePage(page);
  const requests: Array<{ path: string; status: number }> = [];
  const base = (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: TILE_JPEG,
    });
  await page.route('**trek.nasa.gov/**', base);
  await page.route(
    `**galaxy-data.adrianguichard.dev/assets/imagery/${spec.id}/**`,
    (route) => {
      const url = route.request().url();
      const path = /\/imagery\/[^/]+\/([0-9a-f]+)\/(.*)$/.exec(url);
      const status =
        mode === 'down'
          ? 503
          : mode === 'serve' &&
              path?.[1] === fiche.hash &&
              inventory.has(path[2]!)
            ? 200
            : 404;
      requests.push({ path: path ? `${path[1]}/${path[2]}` : url, status });
      if (status !== 200)
        return route.fulfill({
          status,
          headers: { 'access-control-allow-origin': '*' },
          body: 'absent',
        });
      return base(route);
    }
  );
  await page.goto(
    `/?debug-surface&mode=explo&body=${spec.body}&place=${encodeURIComponent(spec.place)}&date=${MOON_SCENE_DATE}`
  );
  await expect(page.locator('#loader')).toBeHidden({ timeout: 60_000 });
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-search-focus',
    new RegExp(`^${spec.place}[|]`),
    { timeout: 90_000 }
  );
  await waitForInteractiveMainThread(page);
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('canvas absent');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  return {
    fiche,
    requests,
    credit: page.locator('#surface-imagery .si-credit'),
    headline: () => page.locator('#surface-imagery .si-headline').textContent(),
    detail: () => page.locator('#surface-imagery .si-detail').textContent(),
  };
}

/**
 * REMONTER PAR CRANS, JUGER À L'ARRÊT (GAL-MISSION-EXPLORATION-002). Un cran de molette, puis l'arrêt de la scène
 * (aucun vol de caméra, aucun carreau en vol, des images calmes), puis la lecture du bandeau : l'état lu est celui
 * du niveau où la caméra s'est posée, pas une image prise pendant que le moteur rattrape la caméra. S'arrête quand le
 * bandeau est caché (la surface streamée est quittée) ou au plafond de crans (un cran triple l'altitude).
 */
export async function ascendSettled(
  page: Page,
  options: {
    credit: Locator;
    wanted: string;
    regionRequests: () => number;
    maxSteps?: number;
  }
): Promise<AscentStep[]> {
  const badge = page.locator('#surface-imagery');
  const steps: AscentStep[] = [];
  for (let i = 0; i < (options.maxSteps ?? 14); i += 1) {
    await page.mouse.wheel(0, 1500);
    // Budget d'image de 3 s : en rendu logiciel une image lente et régulière n'est pas un fil bloqué.
    await waitForCalmMainThread(page, { budgetMs: 3000, timeoutMs: 180_000 });
    const visible = await badge.isVisible();
    const text = visible ? ((await options.credit.textContent()) ?? '') : '';
    const level = visible
      ? Number(await badge.getAttribute('data-level'))
      : null;
    steps.push({
      visible,
      regional: text.includes(options.wanted),
      hasCredit: text.length > 0,
      level: Number.isFinite(level) ? level : null,
      regionRequests: options.regionRequests(),
    });
    if (!visible) break;
  }
  return steps;
}

/** La base a repris, sans retour de la région et sans nouvelle requête régionale (verdict de `ascentJudge.ts`). */
export function expectBaseResumed(steps: readonly AscentStep[]): void {
  const verdict = judgeAscent(steps);
  const trail = JSON.stringify(steps);
  expect(
    verdict.baseResumedAt,
    `la base n'a jamais repris : ${trail}`
  ).not.toBeNull();
  expect(verdict.regionalAfterBase, trail).toBe(false);
  expect(verdict.requestsAfterBase, trail).toBe(0);
}
