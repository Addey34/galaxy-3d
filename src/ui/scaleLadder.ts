/**
 * LA BARRE DES ÉCHELLES (GAL-UNIVERSE-CONTINUITY-001) : la même dans la vue du voisinage solaire et
 * dans l'espace profond. Ses barreaux vont du voisinage au Groupe local ; le Système solaire reste le
 * bouton « Retour » de la vue (aucune entrée en double). Les barreaux que la vue possède déjà (les
 * niveaux de l'espace profond) y entrent tels quels, les autres basculent de vue. Sous la barre, la
 * lecture de l'échelle courante : rayon montré, temps que la lumière met à le traverser, rapport au
 * barreau précédent.
 *
 * Ni scène ni rendu : du DOM et du texte. Les nombres viennent de `core/scaleLadder`.
 */
import { readableDistance } from '@/core/deepSpace';
import { rungReading, RUNG_IDS, type RungId } from '@/core/scaleLadder';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import { getLocale, t } from '@/i18n';
import './scaleLadder.css';

/** Le demi-grand axe de la planète la plus lointaine du catalogue : l'échelle du Système solaire. */
export function outermostPlanetAU(): number {
  return Math.max(
    ...allBodies(CELESTIAL_CONFIG)
      .filter((b) => b.config.kind === 'planet')
      .map((b) => b.config.realData?.distanceAU ?? 0)
  );
}

const significant = (value: number, digits: number): string =>
  new Intl.NumberFormat(getLocale(), {
    maximumSignificantDigits: digits,
  }).format(value);

export interface ScaleLadderOptions {
  current(): RungId;
  /** Les barreaux que la vue possède déjà : leur texte et leur geste restent les siens. */
  own?: ReadonlyMap<RungId, HTMLButtonElement>;
  /** Un barreau que la vue ne possède pas : on bascule vers la sienne. */
  go(rung: RungId): void;
}

export interface ScaleLadder {
  element: HTMLElement;
  /** Réécrit les textes et le barreau courant (changement d'échelle ou de langue). */
  render(): void;
  /**
   * Après l'ouverture d'une vue : si c'est la barre qui l'a demandée, le focus revient sur le barreau
   * courant au lieu du bouton « Retour » (au clavier, monter d'échelle en échelle sans retabuler).
   */
  takeFocus(): void;
}

/** La dernière bascule vient-elle d'un barreau ? Partagé par les deux vues, consommé à l'ouverture. */
let focusAsked = false;

/**
 * Sous ces tailles (téléphone en portrait ou en paysage), l'en-tête n'a pas la hauteur d'une barre et
 * de sa lecture sans cacher la scène : elles passent en tête de la feuille.
 */
export const COMPACT_LADDER_QUERY = '(max-width: 900px), (max-height: 500px)';

/** Pose la barre dans l'en-tête (`head`, avant `before`) ou dans la feuille ; rend le désabonnement. */
export function placeScaleLadder(
  ladder: HTMLElement,
  head: HTMLElement,
  before: Node | null,
  sheet: HTMLElement,
  onMove: () => void
): () => void {
  const compact = window.matchMedia(COMPACT_LADDER_QUERY);
  const place = (): void => {
    if (compact.matches) sheet.prepend(ladder);
    else head.insertBefore(ladder, before?.parentNode === head ? before : null);
  };
  place();
  const changed = (): void => {
    place();
    onMove();
  };
  // Safari 14 ne connaît que `addListener`.
  compact.addEventListener?.('change', changed);
  return () => compact.removeEventListener?.('change', changed);
}

export function createScaleLadder(options: ScaleLadderOptions): ScaleLadder {
  const element = document.createElement('nav');
  element.className = 'scale-ladder';
  const list = document.createElement('ol');
  list.className = 'scale-ladder-rungs';
  const reading = document.createElement('p');
  reading.className = 'sv-scale scale-ladder-reading';
  element.append(list, reading);

  const rungs = RUNG_IDS.map((id) => {
    const own = options.own?.get(id);
    const button = own ?? document.createElement('button');
    if (!own) {
      button.type = 'button';
      button.className = 'sv-button';
      button.addEventListener('click', () => {
        if (options.current() === id) return;
        focusAsked = true;
        options.go(id);
      });
    }
    button.dataset['rung'] = id;
    const li = document.createElement('li');
    li.append(button);
    list.append(li);
    return { id, button, own: own !== undefined };
  });
  const outermost = outermostPlanetAU();

  const render = (): void => {
    const current = options.current();
    element.setAttribute('aria-label', t('ladder.label'));
    for (const { id, button, own } of rungs) {
      if (!own)
        button.textContent = t(
          id === 'neighbourhood' ? 'ladder.neighbourhood' : `ds.level.${id}`
        );
      if (id === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    const { radiusPc, crossingYears, ratio } = rungReading(current, outermost);
    const radius = readableDistance(radiusPc);
    const text = t(
      current === 'neighbourhood'
        ? 'ladder.reading.neighbourhood'
        : 'ladder.reading',
      {
        radius: `${significant(radius.value, 3)} ${radius.unit}`,
        years: significant(crossingYears, 3),
        ratio: significant(ratio, 2),
      }
    );
    if (reading.textContent !== text) reading.textContent = text;
  };
  const takeFocus = (): void => {
    if (!focusAsked) return;
    focusAsked = false;
    rungs.find(({ id }) => id === options.current())?.button.focus();
  };
  return { element, render, takeFocus };
}
