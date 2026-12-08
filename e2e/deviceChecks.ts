import type { Page } from '@playwright/test';

/**
 * MESURES DE MISE EN PAGE COMMUNES AUX SCÉNARIOS `device-*` (extraites de `device-journeys.spec.ts`, GAL-DEVICE-QUALIFICATION-001).
 */

/** Débordement de page, en pixels. */
export const pageOverflow = (page: Page): Promise<number> =>
  page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
  );

/**
 * Descendants visibles d'une surface dont le contenu dépasse leur boîte (texte rogné) ou sort de
 * l'écran, `.sr-only` exclus (leur texte dépasse toujours). Mesure ÉLÉMENT PAR ÉLÉMENT : un
 * conteneur en `overflow: hidden` rapporte `scrollWidth === clientWidth`.
 */
export async function clipped(page: Page, selector: string): Promise<string[]> {
  return page
    .locator(selector)
    .first()
    .evaluate((root) => {
      const out: string[] = [];
      const vw = window.innerWidth;
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
        if (el.closest('.sr-only')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        const tag = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${
          el.className && typeof el.className === 'string'
            ? `.${el.className.split(' ')[0]}`
            : ''
        }`;
        if (
          el.scrollWidth - el.clientWidth > 1 &&
          style.overflowX !== 'auto' &&
          style.overflowX !== 'scroll'
        )
          out.push(`${tag} rogné de ${el.scrollWidth - el.clientWidth}px`);
        if (r.right > vw + 1 && !el.closest('[data-scrolls]'))
          out.push(`${tag} sort de l'écran (${Math.round(r.right)} > ${vw})`);
      }
      return out;
    });
}

/**
 * Boutons et champs visibles d'une surface dont la cible tactile est sous 24 px (WCAG 2.5.8).
 * Exemptés comme le critère les exempte : un lien DANS une phrase, un curseur (sa poignée est la
 * cible) et une case dont l'étiquette, qui la déclenche, atteint 24 px.
 */
export async function smallTargets(
  page: Page,
  selector: string
): Promise<string[]> {
  return page
    .locator(selector)
    .first()
    .evaluate((root) => {
      const out: string[] = [];
      const sel =
        'button, [role="button"], input, select, a[href], [role="tab"]';
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(sel))) {
        if (el.closest('.sr-only')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (getComputedStyle(el).visibility === 'hidden') continue;
        if (el instanceof HTMLInputElement && el.type === 'range') continue;
        if (el.tagName === 'A' && getComputedStyle(el).display === 'inline')
          continue;
        const label =
          el instanceof HTMLInputElement
            ? (el.closest('label') ?? el.labels?.[0])
            : null;
        const box = label ? label.getBoundingClientRect() : r;
        if (box.width < 24 || box.height < 24)
          out.push(
            `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} ${Math.round(box.width)}x${Math.round(box.height)}`
          );
      }
      return out;
    });
}

/**
 * Les éléments visibles de `rootSelector` (hors `.sr-only`) dont la boîte recouvre celle de `coverSelector` (le volet
 * qui les masquerait). Rend `balise#id.classe LxH` pour chaque recouvrement de plus d'un pixel dans les deux sens.
 */
export async function coveredBy(
  page: Page,
  rootSelector: string,
  coverSelector: string
): Promise<string[]> {
  return page.evaluate(
    ([root, cover]) => {
      const side = document.querySelector(cover!)?.getBoundingClientRect();
      if (!side) return ['volet absent'];
      const out: string[] = [];
      const top = document.querySelector(root!);
      if (!top) return ['racine absente'];
      for (const el of Array.from(
        top.querySelectorAll<HTMLElement>(
          '.sv-head *, .sv-help, :scope > button, :scope > p'
        )
      )) {
        if (el.closest('.sr-only') || el.closest(cover!)) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (getComputedStyle(el).visibility === 'hidden') continue;
        const ix = Math.min(r.right, side.right) - Math.max(r.left, side.left);
        const iy = Math.min(r.bottom, side.bottom) - Math.max(r.top, side.top);
        if (ix > 1 && iy > 1)
          out.push(
            `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} ${Math.round(ix)}x${Math.round(iy)}`
          );
      }
      return out;
    },
    [rootSelector, coverSelector]
  );
}
