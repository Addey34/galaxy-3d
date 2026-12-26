/**
 * D'OÙ VIENNENT LA FORME, L'AXE ET L'ANNEAU d'un corps qu'une étoile a révélé (Hauméa et Hi'iaka, `config/articleShapes.ts`), et ce
 * qu'on ne sait pas : le sens de la rotation de l'une, l'axe de l'autre. Avec, pour un anneau presque noir, la vue assistée : éteinte à chaque changement de corps et
 * à la fermeture de la fiche, comme celle de l'anneau de Jupiter (`ringBlock`).
 */
import './surfaceEditionsBlock.css';

import { ARTICLE_SHAPES } from '@/config/articleShapes';
import { formatIsoDay } from '@/core/dateText';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';

export function setupShapeOriginBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  const panel = document.getElementById('body-info');
  const position = panel?.querySelector<HTMLElement>('.bi-position');
  if (!panel || !position) return;
  const block = document.createElement('div');
  block.id = 'shape-origin';
  block.hidden = true;
  const text = document.createElement('p');
  text.className = 'bi-editions-info';
  const ring = document.createElement('div');
  ring.hidden = true;
  const label = document.createElement('label');
  label.className = 'bi-editions-check';
  const assisted = document.createElement('input');
  assisted.type = 'checkbox';
  assisted.id = 'dense-ring-assisted';
  const labelText = document.createElement('span');
  label.append(assisted, labelText);
  const ringNote = document.createElement('p');
  ringNote.className = 'bi-editions-info';
  ring.append(label, ringNote);
  block.append(text, ring);
  position.before(block);

  let shown: string | null = null;
  const denseRing = () =>
    shown ? api.sceneSystem.getBody(shown)?.denseRing : undefined;
  const reset = (): void => {
    denseRing()?.setAssisted(false);
    assisted.checked = false;
  };
  /** L'anneau se charge à l'approche : la case n'apparaît qu'avec lui. */
  const offer = (): void => {
    const gain = denseRing()?.assistedGain;
    ring.hidden = gain === undefined;
    if (gain !== undefined)
      labelText.textContent = t('bi.shapeOrigin.assisted', {
        gain: String(gain),
      });
  };
  const render = (): void => {
    const shape = shown ? ARTICLE_SHAPES.get(shown) : undefined;
    block.hidden = !shape;
    if (!shape) return;
    text.textContent = t(
      shape.lockedTo
        ? 'bi.shapeOrigin.locked'
        : shape.assumedPoleOf
          ? 'bi.shapeOrigin.assumed'
          : 'bi.shapeOrigin',
      {
        date: formatIsoDay(
          shape.occultation.seenAt.slice(0, 10),
          getLocale(),
          intlLocale()
        ),
      }
    );
    ringNote.textContent = t('bi.shapeOrigin.ring');
    offer();
  };
  assisted.addEventListener('change', () =>
    denseRing()?.setAssisted(assisted.checked)
  );
  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    if (assisted.checked && (panel.hidden || current !== shown)) reset();
    if (current !== shown) {
      shown = current;
      render();
    }
    if (!block.hidden) offer();
  });
  onLocaleChange(render);
}
