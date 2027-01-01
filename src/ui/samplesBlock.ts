/**
 * LE BLOC « MORCEAUX RAPPORTÉS SUR TERRE » DE LA FICHE (lot 49) : ce que chaque mission a ramené d'un monde, combien, quand, comment, et où
 * on le garde, puis ce qui en est tombé tout seul (lot 50 : la Lune, Mars, Vesta). Les barres sont à l'échelle, sans largeur minimale : celle d'un robot peut ne pas se voir, et la phrase le dit.
 *
 * Chargé avec `cardBlocks`, donc hors démarrage. Absent d'un monde dont rien ne nous est parvenu.
 */
import { landingSitesOf, withLandingSites } from '@/config/landingSites';
import fallenIndex from '@/config/meteoriteOriginIndex.json';
import index from '@/config/returnedSampleIndex.json';
import { formatIsoDay } from '@/core/dateText';
import {
  fallenText,
  sampleAmount,
  sampleHomes,
  sampleShare,
  samplesOf,
  sampleTotals,
  type FallenPieces,
  type ReturnedSample,
} from '@/core/returnedSamples';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { MessageKey } from '@/i18n/locales';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import { requestPlaceDive } from './placeDive';
import './samplesBlock.css';

const SAMPLES = index.samples as readonly ReturnedSample[];
const SOURCES: Readonly<
  Record<
    string,
    { publisher: string; title: string; url: string; retrieved: string }
  >
> = { ...index.sources, ...fallenIndex.sources };
const FALLEN: Readonly<Record<string, FallenPieces | undefined>> =
  fallenIndex.worlds as unknown as Record<string, FallenPieces>;
const text = (key: string, vars?: Record<string, string>): string =>
  t(key as MessageKey, vars);

export function setupSamplesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const anchor = document
    .getElementById('body-info')
    ?.querySelector<HTMLElement>('.bi-notable');
  if (!anchor) return;
  const block = document.createElement('details');
  block.className = 'bi-measured bi-samples';
  block.id = 'samples';
  block.hidden = true;
  anchor.insertAdjacentElement('afterend', block);
  const paragraph = (content: string, className = ''): HTMLParagraphElement => {
    const p = document.createElement('p');
    p.textContent = content;
    p.className = className;
    return p;
  };
  const format = (n: number, digits: number): string =>
    n.toLocaleString(intlLocale(), { maximumFractionDigits: digits });
  const day = (iso: string): string =>
    formatIsoDay(iso, getLocale(), intlLocale());

  const row = (
    sample: ReturnedSample,
    all: readonly ReturnedSample[]
  ): HTMLLIElement => {
    const item = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = sample.mission;
    const amount = document.createElement('strong');
    amount.textContent = sampleAmount(sample, text, format);
    item.append(name, amount);
    const share = sampleShare(sample, all);
    if (share !== null) {
      const bar = document.createElement('i');
      bar.ariaHidden = 'true';
      bar.style.setProperty('--share', String(share));
      item.append(bar);
    }
    const about = document.createElement('span');
    about.textContent = `${t('samples.back', { day: day(sample.returned) })} ${text(`samples.how.${sample.how}`)}`;
    item.append(about);
    const site = landingSitesOf(sample.world).find(
      (s) => s.name === sample.site
    );
    if (site) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bi-notable-place';
      button.textContent = t('samples.place');
      button.setAttribute(
        'aria-label',
        `${t('samples.place')} (${sample.mission})`
      );
      button.addEventListener('click', () => {
        const place = withLandingSites(sample.world, []).find(
          (s) => s.name === site.name
        );
        if (place) requestPlaceDive({ ...place, body: sample.world });
      });
      item.append(button);
    }
    return item;
  };

  let shown: string | null = null;
  const write = (): void => {
    const samples = samplesOf(SAMPLES, shown ?? '');
    const fallen = FALLEN[shown ?? ''];
    block.hidden = samples.length === 0 && !fallen;
    if (block.hidden) return;
    const summary = document.createElement('summary');
    summary.textContent =
      t(samples.length > 0 ? 'samples.label' : 'samples.fallen.label') +
      (samples.length > 1 ? ` (${samples.length})` : '');
    const list = document.createElement('ul');
    list.className = 'bi-samples-list';
    list.append(...samples.map((sample) => row(sample, samples)));
    const totals = sampleTotals(samples, text, format);
    const keys = [
      ...new Set([
        ...samples.flatMap((s) => s.sources),
        ...(fallen?.sources ?? []),
      ]),
    ];
    const alone = fallen
      ? [
          ...(samples.length > 0
            ? [paragraph(t('samples.fallen.label'), 'bi-samples-alone')]
            : []),
          paragraph(
            fallenText(shown!, fallen, text, format, (items) =>
              new Intl.ListFormat(intlLocale()).format(items)
            )
          ),
        ]
      : [];
    const sources = paragraph('', 'bi-ring-sources');
    keys.forEach((key, i) => {
      const { publisher, title, url } = SOURCES[key]!;
      const a = document.createElement('a');
      a.textContent = title;
      a.title = publisher;
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      sources.append(i ? ' · ' : '', a);
    });
    const read = keys
      .map((key) => SOURCES[key]!.retrieved)
      .sort()
      .at(-1)!;
    sources.append(` · ${t('interior.read', { day: day(read) })}`);
    block.replaceChildren(
      summary,
      ...(totals
        ? [paragraph(totals), paragraph(t('samples.scale'), 'bi-notable-hint')]
        : []),
      ...(samples.length > 0 ? [list] : []),
      ...sampleHomes(samples, text).map((home) => paragraph(home)),
      ...alone,
      sources
    );
  };

  onLocaleChange(write);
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
