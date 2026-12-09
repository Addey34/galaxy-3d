/**
 * LE BLOC « MESURER LE RELIEF » DE LA FICHE (GAL-SURFACE-SCIENCE-001). Dans le morceau des blocs de fiche.
 *
 * Il n'apparaît que pour un corps dont le relief MESURÉ est livré (`SURFACE_HEIGHT_SETS`) : jamais pour un corps
 * qui n'en a pas, où une mesure ne pourrait rien dire de vrai. Le bouton passe par la commande que la racine prête
 * (`ObservationActions.openMeasure`) ; la carte, elle, ne se charge qu'à ce clic.
 */
import './labBlock.css';
import { SURFACE_HEIGHT_SETS } from '@/config/surfaceHeights';
import { onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';

export function setupSurfaceMeasureBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: ObservationActions
): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector('.bi-instruments');
  if (!panel || !anchor) return;
  const box = document.createElement('div');
  box.className = 'bi-lab bi-measure';
  box.hidden = true;
  const buttons = document.createElement('div');
  buttons.className = 'bi-lab-buttons';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bi-lab-button';
  button.id = 'measure-open';
  const note = document.createElement('p');
  note.className = 'bi-lab-note';
  buttons.append(button);
  box.append(buttons, note);
  anchor.before(box);

  let shown: string | null = null;
  const render = (current: string | null): void => {
    shown = current;
    box.hidden = !current || !SURFACE_HEIGHT_SETS.has(current);
    button.textContent = t('measure.trigger');
    note.textContent = t('measure.trigger.note');
  };
  button.addEventListener('click', () => {
    if (shown) observation.openMeasure(shown);
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (current !== shown) render(current);
  });
  onLocaleChange(() => render(shown));
}
