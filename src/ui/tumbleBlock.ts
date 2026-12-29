/**
 * L'ORIENTATION D'UN CORPS QUI CULBUTE (Hypérion, 2026-12-28). Elle n'a ni axe fixe ni période : sa vraie face n'est connue que
 * pendant les périodes où la mécanique relie les photos d'une sonde. Le bloc dit si la date de la scène en fait partie, et lesquelles
 * sont connues ; « Poursuivre l'observation » y mène (`SEEN_FROM_PROBE`).
 *
 * La table (`config/hyperionTumble.json`) et son lecteur ne partent qu'avec la fiche de ce corps. Une fois lue, elle oriente le corps
 * à chaque image, fiche fermée comprise (`OrbitalMechanics.setTumble`).
 */
import './surfaceEditionsBlock.css';

import { formatIsoDay } from '@/core/dateText';
import { createTumble, type TumbleTable } from '@/core/tumble';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { PublicAPI } from '@/SolarSystemApp';
import Logger from '@/utils/Logger';
import type { BodyInfoPanel } from './bodyInfo';

const TABLES: Readonly<Record<string, () => Promise<TumbleTable>>> = {
  hyperion: async () => (await import('@/config/hyperionTumble.json')).default,
};

export function setupTumbleBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const position = document.querySelector<HTMLElement>(
    '#body-info .bi-position'
  );
  if (!position) return;
  const om = api.orbitalMechanics;
  const box = document.createElement('section');
  box.className = 'bi-editions';
  box.id = 'tumble';
  box.hidden = true;
  const title = document.createElement('h3');
  title.className = 'bi-editions-title';
  const text = document.createElement('p');
  text.className = 'bi-editions-info';
  box.append(title, text);
  position.before(box);

  const read = new Map<string, ReturnType<typeof createTumble>>();
  let shown: string | null = null;

  const day = (iso: string): string =>
    formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());

  const write = (): void => {
    const tumble = shown ? read.get(shown) : undefined;
    box.hidden = !tumble;
    if (!shown || !tumble) return;
    const { measured } = tumble(om.simulationDate.getTime());
    const state = `${shown} ${measured} ${getLocale()}`;
    if (box.dataset['state'] === state) return;
    box.dataset['state'] = state;
    const body = bodyDisplayName(shown);
    const periods = new Intl.ListFormat(intlLocale()).format(
      tumble.periods.map(({ from, to }) =>
        t('tb.period', { from: day(from), to: day(to) })
      )
    );
    title.textContent = t('tb.title');
    text.textContent = measured
      ? t('tb.known', { body })
      : t('tb.unknown', { body, periods });
  };

  const show = async (body: string | null): Promise<void> => {
    shown = body && TABLES[body] ? body : null;
    write();
    if (!shown || read.has(shown)) return;
    const asked = shown;
    try {
      const tumble = createTumble(await TABLES[asked]!());
      read.set(asked, tumble);
      om.setTumble(asked, tumble);
    } catch (error) {
      // Sans la table, la face reste arbitraire, et la fiche ne prétend rien d'autre.
      Logger.warn(`[tumble] table de ${asked} illisible`, error);
    }
    write();
  };

  let seen: string | null = null;
  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (current !== seen) {
      seen = current;
      void show(current);
    } else if (shown) write();
  });
  onLocaleChange(write);
}
