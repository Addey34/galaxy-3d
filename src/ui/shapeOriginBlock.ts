/**
 * D'OÙ VIENNENT LA FORME, L'AXE ET L'ANNEAU (Neptune n'a ici que ses anneaux) d'un corps qu'une étoile a révélé (Hauméa, Quaoar et leurs lunes, `config/articleShapes.ts`) ou
 * qu'une sonde n'a vu que de loin (les petites lunes de Pluton), et ce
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
    const drawn = denseRing();
    ring.hidden = !drawn;
    if (!drawn) return;
    labelText.textContent = t(
      drawn.faint || drawn.several
        ? 'bi.shapeOrigin.assistedRings'
        : 'bi.shapeOrigin.assisted',
      { gain: String(drawn.assistedGain) }
    );
    ringNote.textContent = t(
      drawn.hasArcs
        ? 'bi.shapeOrigin.arcs'
        : drawn.faint
          ? 'bi.shapeOrigin.faintRings'
          : drawn.several === 'changing'
            ? 'bi.shapeOrigin.changingRings'
            : drawn.several
              ? 'bi.shapeOrigin.severalRings'
              : 'bi.shapeOrigin.ring'
    );
  };
  const render = (): void => {
    const shape = shown ? ARTICLE_SHAPES.get(shown) : undefined;
    text.hidden = !shape;
    block.hidden = !shape && !denseRing()?.hasArcs;
    if (!shape) return;
    const km = new Intl.NumberFormat(intlLocale());
    const size = shape.radiiKm.map((r) => km.format(2 * r)).join(' × ');
    if (shape.imaged) {
      text.textContent = [
        t('bi.shapeOrigin.imaged', { size }),
        ...(shape.twoLobes ? [t('bi.shapeOrigin.twoLobes')] : []),
      ].join(' ');
      offer();
      return;
    }
    // Les trois dimensions de chaque lobe, en mètres.
    const [near, far] = (shape.lobesKm ?? []).map((lobe) =>
      lobe.map((km) => Math.round(2000 * km)).join(' × ')
    );
    text.textContent = t(
      shape.lobesKm
        ? 'bi.shapeOrigin.lobes'
        : shape.closeUp
          ? 'bi.shapeOrigin.closeUp'
          : shape.lockedTo
            ? ARTICLE_SHAPES.get(shape.lockedTo)?.lockedTo === shape.body
              ? 'bi.shapeOrigin.twins'
              : 'bi.shapeOrigin.locked'
            : shape.assumedPoleOf
              ? 'bi.shapeOrigin.assumed'
              : shape.polarExponent
                ? 'bi.shapeOrigin.top'
                : shape.lightCurve
                  ? 'bi.shapeOrigin.lightCurve'
                  : shape.ringed
                    ? 'bi.shapeOrigin.ringed'
                    : shape.periodErrorHours
                      ? 'bi.shapeOrigin.lostPhase'
                      : 'bi.shapeOrigin',
      {
        size,
        near: near ?? '',
        far: far ?? '',
        date: formatIsoDay(
          shape.occultation.seenAt.slice(0, 10),
          getLocale(),
          intlLocale()
        ),
      }
    );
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
    // Les anneaux de Neptune arrivent après sa fiche, et rien d'autre n'y ouvre ce bloc.
    if (current !== shown || (block.hidden && denseRing()?.hasArcs)) {
      shown = current;
      render();
    }
    if (!block.hidden) offer();
  });
  onLocaleChange(render);
}
