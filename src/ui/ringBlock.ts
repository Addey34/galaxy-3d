/**
 * LE BLOC « ANNEAU DE POUSSIÈRE » DE LA FICHE (GAL-DUST-RINGS-001) : dit à quelles conditions un anneau rendu par
 * diffusion est visible, avec le relevé en direct de la visée (angle de diffusion, ouverture de l'anneau, I/F) et la
 * seule aide d'instrument proposée, la « vue assistée », étiquetée comme telle. Il n'existe que pour un corps dont
 * l'objet porte un anneau de poussière (`CelestialObject.dustRing`) : on branche sur cette capacité, jamais sur un nom.
 *
 * Chargé avec `cardBlocks` (hors démarrage). Le DOM est construit ici et inséré après le bloc « lieux remarquables » :
 * aucune ligne de `index.html`. La vue assistée ne persiste pas (le contenu de la scène ne se mémorise jamais).
 */
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import { ASSISTED_GAIN, type DustRing } from '@/components/celestial/dustRing';
import type { BodyInfoPanel } from './bodyInfo';

const SOURCES: { label: string; url: string }[] = [
  {
    label: 'Brooks et al. 2004',
    url: 'https://doi.org/10.1016/j.icarus.2004.03.003',
  },
  {
    label: 'Showalter et al. 1987',
    url: 'https://doi.org/10.1016/0019-1035(87)90018-2',
  },
  {
    label: 'Throop et al. 2004',
    url: 'https://doi.org/10.1016/j.icarus.2003.12.020',
  },
];

export function setupRingBlock(api: PublicAPI, bodyInfo: BodyInfoPanel): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector<HTMLElement>('.bi-notable');
  if (!anchor) return;
  const block = document.createElement('details');
  block.className = 'bi-ring';
  block.hidden = true;
  const summary = document.createElement('summary');
  const label = document.createElement('span');
  label.className = 'bi-ring-label';
  summary.append(label);
  const hint = document.createElement('p');
  hint.className = 'bi-ring-hint';
  const now = document.createElement('p');
  now.className = 'bi-ring-note bi-ring-now';
  const centre = document.createElement('p');
  centre.className = 'bi-ring-note';
  const missing = document.createElement('p');
  missing.className = 'bi-ring-note';
  const assistedLabel = document.createElement('label');
  assistedLabel.className = 'bi-ring-assisted';
  const assisted = document.createElement('input');
  assisted.type = 'checkbox';
  assisted.id = 'ring-assisted';
  const assistedText = document.createElement('span');
  assistedLabel.append(assisted, assistedText);
  const assistedNote = document.createElement('p');
  assistedNote.className = 'bi-ring-note';
  const sources = document.createElement('p');
  sources.className = 'bi-ring-sources';
  block.append(
    summary,
    hint,
    now,
    centre,
    missing,
    assistedLabel,
    assistedNote,
    sources
  );
  anchor.insertAdjacentElement('afterend', block);

  let current: DustRing | null = null;

  const fmt = (value: number, digits: number): string =>
    new Intl.NumberFormat(intlLocale(), {
      maximumSignificantDigits: digits,
    }).format(value);

  /** 3,0 × 10⁻³ : mantisse localisée, exposant en caractères supérieurs (pas de « 10^-3 » ni de point décimal en français). */
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sci = (v: number): string => {
    const exp = Math.floor(Math.log10(v));
    const mant = v / 10 ** exp;
    const digits = String(Math.abs(exp))
      .split('')
      .map((d) => sup[Number(d)])
      .join('');
    return `${fmt(mant, 2)} × 10${exp < 0 ? '⁻' : ''}${digits}`;
  };

  const text = (): void => {
    label.textContent = t('bi.ring.label');
    hint.textContent = t('bi.ring.hint');
    centre.textContent = t('bi.ring.centre');
    missing.textContent = t('bi.ring.missing');
    assistedText.textContent = t('bi.ring.assisted', {
      gain: String(ASSISTED_GAIN),
    });
    assistedNote.textContent = t('bi.ring.assistedNote');
    sources.replaceChildren(
      document.createTextNode(
        `${t('bi.ring.sources')}${getLocale() === 'fr' ? ' : ' : ': '}`
      )
    );
    SOURCES.forEach((s, i) => {
      if (i > 0) sources.append(document.createTextNode(' · '));
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.label;
      sources.append(a);
    });
    readout();
  };

  const readout = (): void => {
    const r = current?.readout();
    if (!r) {
      now.textContent = '';
      return;
    }
    const regime = t(`bi.ring.regime.${r.regime}`);
    now.textContent =
      r.ioverF === null
        ? t('bi.ring.nowOutside', {
            theta: fmt(r.thetaDeg, 3),
            regime,
          })
        : t('bi.ring.now', {
            theta: fmt(r.thetaDeg, 3),
            open: fmt(r.openingDeg, 2),
            iof: sci(r.ioverF),
            regime,
          });
  };

  assisted.addEventListener('change', () =>
    current?.setAssisted(assisted.checked)
  );

  const sync = (): void => {
    const name = bodyInfo.currentBody();
    const ring = name ? api.sceneSystem.getBody(name)?.dustRing : undefined;
    if (ring !== current) {
      current?.setAssisted(false);
      assisted.checked = false;
      current = ring ?? null;
      if (current) text();
    }
    block.hidden = current === null;
    if (current && block.open) readout();
  };

  onLocaleChange(() => {
    if (current) text();
  });
  // Fiche fermée (sans changer de corps : `currentBody` reste) : la vue assistée est coupée, comme la phrase le dit.
  // Un observateur de l'attribut, pas la cadence de `sync` : la fermeture peut durer moins d'un intervalle.
  if (panel)
    new MutationObserver(() => {
      if (!panel.hidden || !assisted.checked) return;
      current?.setAssisted(false);
      assisted.checked = false;
    }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  let lastCheck = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < 250) return;
    lastCheck = at;
    sync();
  });
}
