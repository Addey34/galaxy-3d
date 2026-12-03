/**
 * LE BLOC « INSPECTER EN 3D » DE LA FICHE D'UNE SONDE (GAL-OBJECT-IMMERSION-001). Dans le morceau des
 * blocs de fiche : il n'agit pas avant qu'une fiche existe.
 *
 * Une sonde qui a un modèle montre le bouton ; une sonde qui n'en a pas le DIT (« aucun modèle fiable »)
 * au lieu de proposer une forme inventée. Un corps qui n'est pas une sonde ne montre rien.
 */
import { craftModelFor } from '@/config/craftModels';
import { SPACECRAFT_MISSIONS } from '@/config/spacecraft';
import { onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel } from './bodyInfo';
import type { CraftApproach, CraftOpener } from './craftAccess';

const PROBES: ReadonlySet<string> = new Set(
  SPACECRAFT_MISSIONS.map((m) => m.name)
);

export function setupCraftBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  openCraft: CraftOpener,
  approachCraft: CraftApproach
): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector('.bi-instruments');
  if (!panel || !anchor) return;
  const box = document.createElement('div');
  box.className = 'bi-craft';
  box.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bi-craft-button';
  button.id = 'craft-inspect';
  // « Approcher » : le modèle dans la scène astronomique, à la position réelle (GAL-SPACECRAFT-EXPLORATION-001).
  const approach = document.createElement('button');
  approach.type = 'button';
  approach.className = 'bi-craft-button';
  approach.id = 'craft-approach';
  const note = document.createElement('p');
  note.className = 'bi-craft-note';
  box.append(button, approach, note);
  anchor.before(box);

  let shown: string | null = null;
  let model: ReturnType<typeof craftModelFor> = null;
  const render = (current: string | null): void => {
    shown = current;
    if (!current || !PROBES.has(current)) {
      box.hidden = true;
      return;
    }
    model = craftModelFor(current);
    button.hidden = !model;
    button.textContent = t('craft.button');
    box.hidden = false;
    renderApproach();
  };
  // « Approcher dans la scène » n'existe qu'en Explo (échelle vraie) : en Éducatif le bouton laisse sa place à la phrase qui le dit.
  let explo = api.orbitalMechanics.scaleMorph >= 1;
  const renderApproach = (): void => {
    approach.hidden = !model || !explo;
    approach.textContent = t('craft.approach');
    note.hidden = !!model && explo;
    note.textContent = !model
      ? t('craft.noModel')
      : explo
        ? ''
        : t('craft.approachNeedsExplo');
  };
  button.addEventListener('click', () => {
    if (model) openCraft(model.id, button);
  });
  approach.addEventListener('click', () => {
    if (model && shown) approachCraft(shown);
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    const nowExplo = api.orbitalMechanics.scaleMorph >= 1;
    if (current !== shown) render(current);
    if (nowExplo !== explo) {
      explo = nowExplo;
      if (shown && PROBES.has(shown)) renderApproach();
    }
  });
  onLocaleChange(() => render(shown));
}
