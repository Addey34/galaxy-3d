/**
 * LES COMPOSANTS PARTAGÉS DU LABORATOIRE (GAL-SCIENCE-LAB-001) : seulement ce que deux expériences au
 * moins utilisent réellement. Une grandeur avec sa nature et sa source (`figure`), le choix des
 * mondes (`createBodyPicker`), la liste des hypothèses (`assumptions`), les helpers SVG et le
 * formatage de nombres localisé.
 *
 * Tout ce qui est calcul vit dans `core/lab*` ; tout ce qui est état interactif vit dans la vue de
 * chaque expérience ; ici il n'y a que de la présentation.
 */
import { factSource } from '@/config/factSourceRegistry';
import type { LabNature, LabResult, Unavailable } from '@/core/labFacts';
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import { intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { localizedOrKey } from '@/i18n/localizedOrKey';
import type { CelestialBodyConfig } from '@/types';
import type { SkyPlace } from './labSkyView';
import type { TransitPlanet } from '@/config/sunTransits';

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** Ce qu'une expérience reçoit du panneau : des lectures et des commandes qui existent déjà. */
export interface LabContext {
  /** Date de la scène et positions : LUS, jamais écrits (le laboratoire ne touche pas à l'horloge). */
  readonly om: Pick<
    OrbitalMechanics,
    'simulationDate' | 'heliocentricAU' | 'positionSourceOf'
  >;
  config(name: string): CelestialBodyConfig | undefined;
  /** Le lieu demandé par une fiche (« Le ciel d'ici ») ; lu au montage de l'expérience du ciel. */
  readonly place?: SkyPlace | undefined;
  /** La planète dont la fiche demande les passages devant le Soleil ; lue au montage de l'expérience. */
  readonly transits?: TransitPlanet | undefined;
  /** Le parent d'un satellite du catalogue, ou `null`. */
  parentOf(name: string): string | null;
  /** La sélection partagée de l'application (`planetNav.selectBody`) : ferme le laboratoire. */
  showBody(name: string): void;
  /** L'expérience a changé de mondes (`LabInstance.worlds`) : le panneau relit ses visites. */
  refreshFollow?(): void;
}

export interface LabInstance {
  /** Les mondes choisis ont changé. */
  setBodies(names: readonly string[]): void;
  /** La langue ou le système d'unités a changé : tout se réécrit. */
  refresh(): void;
  /**
   * Les mondes que l'expérience montre à cet instant, quand ce ne sont pas ceux de son sélecteur ni `fixedWorlds` : le
   * panneau en tire les visites à proposer (`LabContext.refreshFollow` le prévient d'un changement).
   */
  worlds?(): readonly string[];
  /** Libère les boucles d'animation et les écouteurs. */
  dispose(): void;
}

export interface LabExperimentModule {
  mount(
    host: HTMLElement,
    ctx: LabContext,
    bodies: readonly string[]
  ): LabInstance;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs))
    node.setAttribute(name, String(value));
  return node;
}

/** Vrai si la personne demande moins de mouvement : les expériences posent alors l'état final. */
export function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const formatters = new Map<string, Intl.NumberFormat>();
function formatter(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${intlLocale()}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(intlLocale(), options);
    formatters.set(key, f);
  }
  return f;
}

/**
 * Un nombre avec `digits` chiffres significatifs, dans la langue active. Au-delà de 10⁷ ou en deçà
 * de 10⁻³, l'écriture scientifique : une masse de 1,9 × 10²⁷ kg ne s'écrit pas autrement.
 */
export function formatSignificant(value: number, digits = 3): string {
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude >= 1e7 || magnitude < 1e-3))
    return formatter({
      notation: 'scientific',
      maximumFractionDigits: Math.max(0, digits - 1),
    }).format(value);
  return formatter({ maximumSignificantDigits: digits }).format(value);
}

/** Un nombre avec exactement `digits` décimales, localisé. */
export function formatDecimals(value: number, digits: number): string {
  return formatter({
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Un nombre entier avec séparateur de milliers. */
export function formatWhole(value: number): string {
  return formatter({ maximumFractionDigits: 0 }).format(value);
}

/**
 * Une distance en km écrite pour une lecture humaine : l'entier avec ses milliers sous dix millions de
 * kilomètres, le compact de la langue au-delà (« 150 M »), jamais la notation scientifique.
 */
export function formatDistanceValue(value: number): string {
  if (Math.abs(value) < 1e7)
    return Math.abs(value) < 100
      ? formatSignificant(value, 3)
      : formatWhole(value);
  return formatter({ notation: 'compact', maximumFractionDigits: 1 }).format(
    value
  );
}

/** « 12,3 km » : une grandeur et son unité, séparées d'une espace insécable. */
export function withUnit(value: string, unit: string): string {
  return `${value}\u00a0${unit}`;
}

/** La raison d'une grandeur indisponible, dite dans la langue active. */
export function unavailableText(why: Unavailable): string {
  switch (why.reason) {
    case 'declaredUnknown':
      return t('lab.unavailable.declaredUnknown', {
        reason: why.unknown ? localizedOrKey(why.unknown) : '',
      });
    case 'missingInput':
      return t('lab.unavailable.missingInput', {
        missing: (why.missing ?? [])
          .map((field) =>
            field === 'massKg' || field === 'radiusKm' || field === 'gravity'
              ? t(`lab.field.${field}`)
              : field
          )
          .join(', '),
      });
    case 'unsourced':
      return t('lab.unavailable.unsourced');
    case 'illustrative':
      return t('lab.unavailable.illustrative');
    default:
      return t('lab.unavailable.absent');
  }
}

export function natureLabel(nature: LabNature): string {
  return t(`lab.nature.${nature}`);
}

export interface FigureOptions {
  label: string;
  result: LabResult;
  /** Écrit la valeur avec son unité, dans la langue et les unités actives. */
  format: (value: number) => string;
  /** Une phrase de plus sous la valeur (convention, rapport…). */
  note?: string;
}

/**
 * UNE GRANDEUR : son libellé, sa valeur, sa NATURE (mesurée, déduite par le catalogue, calculée ici) et
 * sa source. Indisponible, elle dit pourquoi à la place de la valeur : jamais un tiret muet.
 */
export function figure(options: FigureOptions): HTMLElement {
  const { label, result, format, note } = options;
  const root = el('div', 'lab-fig');
  const term = el('span', 'lab-fig-label', label);
  const value = el('span', 'lab-fig-value');
  root.append(term, value);
  if (!result.ok) {
    root.classList.add('lab-fig--na');
    value.textContent = unavailableText(result.why);
    return root;
  }
  value.textContent = format(result.quantity.value);
  const tag = el('span', `lab-tag lab-tag--${result.quantity.nature}`);
  tag.textContent = natureLabel(result.quantity.nature);
  root.append(tag);
  const source = result.quantity.source
    ? factSource(result.quantity.source)?.publisher
    : undefined;
  if (source)
    root.append(el('span', 'lab-fig-source', t('lab.source', { source })));
  if (note) root.append(el('span', 'lab-fig-note', note));
  return root;
}

/** Le bloc dépliable « Hypothèses et limites » d'une expérience, chaque phrase une clé. */
/** Une hypothèse : sa clé, ou sa clé et les valeurs qui remplissent ses emplacements (calculées, jamais écrites dans la phrase). */
export type Assumption =
  | Parameters<typeof t>[0]
  | { key: Parameters<typeof t>[0]; vars: Record<string, string | number> };

export function assumptions(items: readonly Assumption[]): HTMLElement {
  const details = el('details', 'lab-assume');
  details.append(el('summary', undefined, t('lab.assumptions')));
  const list = el('ul');
  for (const item of items)
    list.append(
      el(
        'li',
        undefined,
        typeof item === 'string' ? t(item) : t(item.key, item.vars)
      )
    );
  details.append(list);
  return details;
}

export interface BodyPickerOptions {
  /** Tous les mondes éligibles, dans l'ordre où le sélecteur les propose. */
  eligible: readonly string[];
  max: number;
  min: number;
  groupOf(name: string): 'star' | 'planet' | 'moon' | 'other';
  onChange(names: readonly string[]): void;
}

export interface BodyPicker {
  readonly element: HTMLElement;
  set(names: readonly string[]): void;
  get(): readonly string[];
  /** Réécrit les libellés (changement de langue). */
  render(): void;
}

const GROUP_ORDER = ['star', 'planet', 'moon', 'other'] as const;

/**
 * LE CHOIX DES MONDES, commun à la gravité et aux échelles : des pastilles pour ce qui est choisi, un
 * `<select>` natif pour ajouter (clavier, lecteur d'écran et mobile gratuits). Retirer le dernier
 * monde est refusé : une comparaison vide n'apprend rien.
 */
export function createBodyPicker(options: BodyPickerOptions): BodyPicker {
  const { eligible, max, min, groupOf, onChange } = options;
  let selected: string[] = [];

  const root = el('div', 'lab-picker');
  const label = el('p', 'lab-picker-label');
  const chips = el('ul', 'lab-chips');
  const select = el('select', 'lab-picker-add');
  select.id = `lab-picker-add-${Math.random().toString(36).slice(2, 8)}`;
  const hint = el('p', 'lab-picker-hint');
  root.append(label, chips, select, hint);

  const render = (): void => {
    label.textContent = t('lab.bodies.label');
    hint.textContent = t('lab.bodies.max', { max });
    chips.replaceChildren();
    for (const name of selected) {
      const chip = el('li', 'lab-chip');
      chip.dataset['body'] = name;
      chip.append(el('span', undefined, bodyDisplayName(name)));
      const remove = el('button', 'lab-chip-remove');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute(
        'aria-label',
        t('lab.bodies.remove', { name: bodyDisplayName(name) })
      );
      remove.disabled = selected.length <= min;
      remove.addEventListener('click', () => {
        if (selected.length <= min) return;
        selected = selected.filter((n) => n !== name);
        render();
        onChange(selected);
      });
      chip.append(remove);
      chips.append(chip);
    }
    select.replaceChildren();
    select.setAttribute('aria-label', t('lab.bodies.add'));
    select.disabled = selected.length >= max;
    const placeholder = el('option', undefined, t('lab.bodies.addNone'));
    placeholder.value = '';
    select.append(placeholder);
    const free = eligible.filter((name) => !selected.includes(name));
    for (const group of GROUP_ORDER) {
      const names = free.filter((name) => groupOf(name) === group);
      if (names.length === 0) continue;
      const optgroup = el('optgroup');
      optgroup.label = t(`lab.bodies.group.${group}`);
      for (const name of names) {
        const option = el('option', undefined, bodyDisplayName(name));
        option.value = name;
        optgroup.append(option);
      }
      select.append(optgroup);
    }
  };

  select.addEventListener('change', () => {
    const name = select.value;
    if (name && selected.length < max && !selected.includes(name)) {
      selected = [...selected, name];
      render();
      onChange(selected);
    } else select.value = '';
  });

  return {
    element: root,
    set(names) {
      selected = names.filter((n) => eligible.includes(n)).slice(0, max);
      render();
    },
    get: () => selected,
    render,
  };
}

/** Un bouton qui montre le corps dans la scène (ferme le laboratoire, la scène garde son état). */
export function showInSceneButton(
  name: string,
  showBody: (name: string) => void
): HTMLButtonElement {
  const button = el('button', 'lab-link');
  button.type = 'button';
  button.textContent = bodyDisplayName(name);
  button.title = t('lab.bodies.open', { name: bodyDisplayName(name) });
  button.setAttribute(
    'aria-label',
    t('lab.bodies.open', { name: bodyDisplayName(name) })
  );
  button.addEventListener('click', () => showBody(name));
  return button;
}

/** Le temps de propagation d'une lumière, écrit « 8 min 19 s » ou « 4 h 7 min » selon l'ordre de grandeur. */
export function formatLightTime(seconds: number): string {
  if (seconds < 120)
    return t('lab.s.timeS', {
      v: formatSignificant(seconds, seconds < 10 ? 3 : 2),
    });
  if (seconds < 1200)
    return t('lab.s.timeMS', {
      m: formatWhole(Math.floor(seconds / 60)),
      s: formatWhole(Math.round(seconds % 60) % 60),
    });
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 120)
    return t('lab.s.timeMin', { v: formatWhole(totalMinutes) });
  return t('lab.s.timeHM', {
    h: formatWhole(Math.floor(totalMinutes / 60)),
    m: formatWhole(totalMinutes % 60),
  });
}

/** Une grandeur que le laboratoire calcule (ou cite) lui-même, sous la forme que `figure` sait écrire. */
export function quantityResult(
  value: number,
  nature: LabNature = 'calculated'
): LabResult {
  return Number.isFinite(value)
    ? { ok: true, quantity: { value, nature } }
    : { ok: false, why: { reason: 'absent' } };
}

export interface SliderOptions {
  min: number;
  max: number;
  step: number;
  value: number;
  /** À chaque déplacement. */
  onInput(value: number): void;
  /** Quand la personne relâche le curseur (annonce pour les lecteurs d'écran). */
  onChange?(value: number): void;
}

export interface Slider {
  readonly root: HTMLElement;
  readonly input: HTMLInputElement;
  /** Réécrit le libellé et la valeur lue par le lecteur d'écran. */
  setText(caption: string, valueText: string): void;
  set(value: number): void;
  get(): number;
}

/** Un curseur natif étiqueté : le clavier, le lecteur d'écran et le tactile sont ceux du navigateur. */
export function createSlider(options: SliderOptions): Slider {
  const root = el('label', 'lab-control');
  const caption = el('span', 'lab-control-label');
  const input = el('input', 'lab-range');
  input.type = 'range';
  input.min = String(options.min);
  input.max = String(options.max);
  input.step = String(options.step);
  input.value = String(options.value);
  root.append(caption, input);
  input.addEventListener('input', () => options.onInput(Number(input.value)));
  input.addEventListener('change', () =>
    options.onChange?.(Number(input.value))
  );
  return {
    root,
    input,
    setText(text, valueText) {
      caption.textContent = text;
      input.setAttribute('aria-valuetext', valueText);
    },
    set(value) {
      input.value = String(value);
    },
    get: () => Number(input.value),
  };
}
