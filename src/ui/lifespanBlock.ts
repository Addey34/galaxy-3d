/**
 * UN MONDE QUI N'EXISTE PAS À LA DATE DE LA SCÈNE (2026-12-31) : ISON s'est défaite au Soleil en 2013, 2008 TC3 est tombé sur Terre. La
 * scène n'en dessine rien, et sans ce bloc la fiche s'ouvrait sur un ciel vide sans un mot. Il dit jusqu'à quand, ou depuis quand,
 * Galaxy montre ce monde, et un bouton y mène, la veille de sa fin ou le lendemain de son début.
 */
import './lifespanBlock.css';

import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { formatIsoDay } from '@/core/dateText';
import { livesAt, type Lifespan } from '@/core/lifespan';
import { DAY_MS } from '@/core/temporal';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';

const CONFIGS = perCatalogue(() => flattenBodies(CELESTIAL_CONFIG));

/** Ce que la fiche dit d'un monde absent : sa borne la plus proche, et la date où aller le voir. */
export function absenceAt(
  lifespan: Lifespan | undefined,
  date: Date
): { over: boolean; boundMs: number; visitMs: number } | null {
  if (!lifespan || livesAt({ lifespan }, date)) return null;
  const { fromMs, toMs } = lifespan;
  const over = date.getTime() > toMs;
  return {
    over,
    boundMs: over ? toMs : fromMs,
    visitMs: over
      ? Math.max(fromMs, toMs - DAY_MS)
      : Math.min(toMs, fromMs + DAY_MS),
  };
}

export function setupLifespanBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const panel = document.getElementById('body-info');
  const body = panel?.querySelector<HTMLElement>('.bi-body');
  if (!panel || !body) return;
  const om = api.orbitalMechanics;
  const box = document.createElement('section');
  box.className = 'bi-absence';
  box.id = 'lifespan';
  box.hidden = true;
  const text = document.createElement('p');
  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'bi-absence-go';
  box.append(text, go);
  // Entre le nom et le corps de la fiche : sur un téléphone celui-ci s'ouvre replié, et l'écran ne montrerait qu'un ciel vide.
  body.before(box);

  const day = (ms: number): string =>
    formatIsoDay(
      new Date(ms).toISOString().slice(0, 10),
      getLocale(),
      intlLocale()
    );
  const absence = () => {
    const name = bodyInfo.currentBody();
    const found = name
      ? absenceAt(CONFIGS().get(name)?.lifespan, om.simulationDate)
      : null;
    return name && found ? { name, ...found } : null;
  };

  const write = (): void => {
    const now = absence();
    box.hidden = !now;
    if (!now) return;
    const state = `${now.name} ${now.over} ${getLocale()}`;
    if (box.dataset['state'] === state) return;
    box.dataset['state'] = state;
    text.textContent = t(now.over ? 'life.over' : 'life.notYet', {
      body: bodyDisplayName(now.name),
      date: day(now.boundMs),
    });
    go.textContent = t('life.go', { date: day(now.visitMs) });
  };

  go.addEventListener('click', () => {
    const now = absence();
    if (!now) return;
    // Le bouton disparaît avec sa raison d'être : le focus revient à la fiche, pas au début de la page.
    panel.querySelector<HTMLElement>('.bi-close')?.focus();
    om.jumpToDate(new Date(now.visitMs));
    write();
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    write();
  });
  onLocaleChange(write);
}
