/** LE BLOC « D'OÙ VENAIENT CES PIERRES » DE LA FICHE DE LA TERRE (lot 53) : ce que c'est, et la porte vers `stoneOrbitLayer`. */
import type { PublicAPI } from '@/SolarSystemApp';
import { onLocaleChange, t } from '@/i18n';
import type { BodyInfoPanel } from './bodyInfo';
import type { ObservationActions } from './observationAccess';

export function setupStonesBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  observation: Pick<ObservationActions, 'showStones'>
): void {
  const anchor = document.getElementById('samples');
  if (!anchor) return;
  const block = document.createElement('details');
  block.className = 'bi-measured';
  block.id = 'stones';
  block.hidden = true;
  const summary = document.createElement('summary');
  const lead = document.createElement('p');
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'bi-notable-place';
  open.addEventListener('click', () => observation.showStones('all'));
  block.append(summary, lead, open);
  anchor.insertAdjacentElement('afterend', block);
  const render = (): void => {
    summary.textContent = t('stones.title');
    lead.textContent = t('stones.lead');
    open.textContent = t('stones.open');
  };
  render();
  onLocaleChange(render);
  api.animationSystem.onFrame(() => {
    block.hidden = bodyInfo.currentBody() !== 'earth';
  });
}
