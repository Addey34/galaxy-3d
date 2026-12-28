import { expect, type Page, type Request } from '@playwright/test';

/**
 * S'APPROCHER D'UN MONDE JUSQU'À CE QUE SES NOMS SOIENT ÉCRITS, sans dépasser la fenêtre où ils le sont.
 *
 * Un monde s'ouvre à 9 rayons (`core/layerDistances.ts`), au-dessus du seuil des noms (8). La fenêtre est ÉTROITE : mesuré le
 * 2026-12-28 par pas de 1 200, la Terre porte 21 noms au premier pas, 14, 4, puis aucun dès le quatrième ; la Lune 19, 11, 1, 1,
 * puis aucun. Trois tests avaient leur boucle, et deux zoomaient toutes les 400 ms quoi qu'il arrive : la couche et le fichier des
 * noms étant demandés À l'approche, une machine lente finissait au ras d'un océan avant de les avoir reçus (publication du
 * 2026-12-28 refusée pour un test passé au second essai ; reproduit avec un fichier retardé de 1,5 s).
 *
 * La règle : un pas, des images RENDUES, et dès que la couche ou un fichier de noms est demandé (la preuve qu'on est assez
 * près) on ne bouge plus, on attend.
 */
const NAMES_REQUEST = /gazetteerOverlay|\/assets\/(?:earth-names|gazetteer)\//;

/** Une fois demandés, le temps laissé aux noms pour arriver et être peints. */
const NAMES_ARRIVAL_MS = 20_000;

/**
 * Attendre que l'application ait DESSINÉ des images après un geste, au lieu d'une durée.
 *
 * La molette déplace la caméra tout de suite (amortissement désactivé), mais la couche des noms
 * ne relit la caméra qu'à l'image suivante, et `data-names` ne change qu'alors. Avec 400 ms
 * d'attente fixe, une machine dont l'image dure plus (jusqu'à ~600 ms en CI, rendu logiciel)
 * relisait l'état d'AVANT le geste, croyait ne rien voir, et zoomait encore. Trois
 * `requestAnimationFrame` successifs garantissent au moins deux images de l'application après le
 * geste, à la cadence de la machine.
 */
export async function afterRenderedFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let left = 3;
        const tick = (): void => {
          left -= 1;
          if (left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })
  );
}

export async function approachUntilNamed(
  page: Page,
  note: (line: string) => void = () => undefined
): Promise<void> {
  const overlay = page.locator('#gazetteer-overlay');
  const names = async (): Promise<number> =>
    Number((await overlay.getAttribute('data-names')) ?? '0');
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('canvas absent');

  let asked = false;
  const listen = (request: Request): void => {
    if (NAMES_REQUEST.test(request.url())) asked = true;
  };
  page.on('request', listen);
  try {
    for (let i = 0; i < 14; i += 1) {
      if (asked) {
        asked = false;
        note(`approche pas ${i} : noms demandés, on attend sans bouger`);
        await expect
          .poll(names, { timeout: NAMES_ARRIVAL_MS })
          .toBeGreaterThan(0)
          .catch(() => note('aucun nom à cette distance, on continue'));
      }
      const drawn = await names();
      note(`approche pas ${i} : data-names=${drawn}`);
      if (drawn > 0) return;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -1200);
      await afterRenderedFrames(page);
    }
  } finally {
    page.off('request', listen);
  }
}
