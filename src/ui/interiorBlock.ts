/**
 * LE BLOC « L'INTÉRIEUR, EN COUPE » DE LA FICHE (lot 35) : les couches d'un monde à l'échelle, chacune avec la mesure publiée qui la
 * donne et l'étude dont elle vient. Un grand monde dont personne n'a publié la taille des couches le dit, au lieu d'en montrer d'inventées.
 *
 * Chargé avec `cardBlocks`, donc hors démarrage. Le dessin ne porte rien que la liste ne dise : il est masqué aux lecteurs d'écran.
 */
import interiors from '@/config/interiorIndex.json';
import { formatIsoDay } from '@/core/dateText';
import {
  interiorStops,
  layerMeasure,
  wedge,
  type Interior,
} from '@/core/interior';
import { convertDistanceKm, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import './interiorBlock.css';

/** Des couleurs choisies, pas mesurées : une famille par matière, du métal clair à l'eau bleue. */
const COLOURS: Readonly<Record<string, string>> = {
  convective: '#f3a13b',
  radiative: '#f8c95c',
  fusion: '#fff3c4',
  crust: '#8a6f5a',
  mantle: '#b4582f',
  rock: '#a86542',
  moltenRock: '#e8772e',
  liquidCore: '#f2b544',
  solidCore: '#fdeeb5',
  metalCore: '#f6cd6b',
  hydrogen: '#c9a27c',
  diluteCore: '#6f4a3c',
  waterRich: '#3f86c6',
  carbonNitrogen: '#5a4b8c',
  rockCore: '#8f6248',
  iceOcean: '#8cc7e6',
  ice: '#dcecf5',
  ocean: '#2f6fb3',
  iceThenRock: '#8d97a6',
  iceRock: '#a3a9ad',
  rockMetalCore: '#b98a55',
  pressureIce: '#9ab8d6',
  oceanThenRock: '#53718f',
  iceSaltCrust: '#cfd3cd',
  hydratedRock: '#7d7f66',
};
const WORLDS = interiors.worlds as unknown as Readonly<
  Record<string, Interior>
>;
const SIZE = 240;
const SVG = 'http://www.w3.org/2000/svg';

function figure(world: Interior): SVGSVGElement {
  const node = (
    name: string,
    attributes: Record<string, string | number>
  ): SVGElement => {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes))
      element.setAttribute(key, String(value));
    return element;
  };
  const { width, height, apexX, outline, arc } = wedge(SIZE);
  const svg = node('svg', {
    viewBox: `-1 -1 ${width + 2} ${height + 2}`,
    class: 'bi-interior-figure',
    'aria-hidden': 'true',
  }) as SVGSVGElement;
  const fill = node('radialGradient', {
    id: 'bi-interior-fill',
    gradientUnits: 'userSpaceOnUse',
    cx: apexX,
    cy: SIZE,
    r: SIZE,
  });
  for (const { offset, layer } of interiorStops(world))
    fill.append(
      node('stop', {
        offset,
        'stop-color': COLOURS[world.layers[layer]!.name] ?? '#888',
      })
    );
  svg.append(
    fill,
    node('path', {
      d: outline,
      fill: 'url(#bi-interior-fill)',
      stroke: 'rgba(255,255,255,0.55)',
      'stroke-width': 1,
    })
  );
  for (const { topRangeKm, diffuse } of world.layers) {
    if (!topRangeKm || diffuse) continue;
    const [low, high] = topRangeKm.map((km) => km / world.radiusKm);
    // Sous trois points d'écart, deux traits se confondraient avec la frontière.
    if ((high! - low!) * SIZE < 3) continue;
    for (const part of [low!, high!])
      svg.append(
        node('path', {
          d: arc(part),
          fill: 'none',
          stroke: '#0b0f1c',
          'stroke-width': 1.2,
          'stroke-dasharray': '4 3',
        })
      );
  }
  return svg;
}

export function setupInteriorBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  if (!anchor) return;
  const block = document.createElement('details');
  block.className = 'bi-measured bi-interior';
  block.id = 'interior';
  block.hidden = true;
  anchor.insertAdjacentElement('afterend', block);
  const paragraph = (text: string, className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.textContent = text;
    p.className = className;
    return p;
  };

  let shown: string | null = null;
  const write = (): void => {
    const world = shown ? WORLDS[shown] : undefined;
    block.hidden = !world && !(shown && interiors.unmeasured.includes(shown));
    if (block.hidden) return;
    const summary = document.createElement('summary');
    summary.textContent = t('interior.label');
    if (!world) {
      block.replaceChildren(summary, paragraph(t('interior.unmeasured')));
      return;
    }
    const format = (n: number, digits: number): string =>
      n.toLocaleString(intlLocale(), { maximumFractionDigits: digits });
    const list = document.createElement('ol');
    list.className = 'bi-interior-layers';
    world.layers.forEach((layer, index) => {
      const row = document.createElement('li');
      const swatch = document.createElement('i');
      swatch.style.background = COLOURS[layer.name] ?? '#888';
      swatch.ariaHidden = 'true';
      const name = document.createElement('b');
      name.textContent = t(`interior.layer.${layer.name}` as MessageKey);
      const measure = document.createElement('span');
      measure.textContent = layerMeasure(
        world,
        index,
        t,
        convertDistanceKm,
        format
      );
      row.append(swatch, name, measure);
      list.append(row);
    });
    const sources = paragraph('', 'bi-ring-sources');
    world.sources.forEach(({ publisher, title, url }, index) => {
      const a = document.createElement('a');
      a.textContent = publisher;
      a.title = title;
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      sources.append(index ? ' · ' : '', a);
    });
    const read = world.sources
      .map((s) => s.retrieved)
      .sort()
      .at(-1)!;
    sources.append(
      ` · ${t('interior.read', { day: formatIsoDay(read, getLocale(), intlLocale()) })}`
    );
    block.replaceChildren(
      summary,
      figure(world),
      list,
      paragraph(t(`interior.basis.${world.basis}` as MessageKey)),
      ...(world.note
        ? [paragraph(t(`interior.note.${world.note}` as MessageKey))]
        : []),
      paragraph(t('interior.scale'), 'bi-notable-hint'),
      sources
    );
  };

  onLocaleChange(write);
  onUnitSystemChange(write);
  let lastCheck = -Infinity;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < 250) return;
    lastCheck = at;
    const current = bodyInfo.currentBody();
    if (current === shown) return;
    shown = current;
    block.open = false;
    write();
  });
}
