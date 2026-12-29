import { allBodies } from '@/config/catalog';
import {
  ensureWorlds,
  lateWorldsModule,
  onWorldsJoined,
} from '@/config/worldsOnDemand';
import type { LateIndexRow } from '@/config/lateWorlds';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { NAVIGABLE_TARGETS } from '@/config/navigable';
import { getLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { SceneSystem } from '@/components/systems/SceneSystem';
import type { CelestialBodyConfig } from '@/types';
import type { ExploHud } from './exploHud';
import { groupTitle, groupWorlds, type ListedWorld } from './bodyGroups';
import { announceLoadFailure } from './loadFailure';
import { defaultDisplay } from './defaultDisplay';
import { bodyAccentColor, hexToRgbTriplet, onAccentChange } from './bodyAccent';
import type { OverlayCoordinator } from './overlayCoordinator';
import type { WeatherLayersApi } from './weatherLayers';
import type { SmallBodyFiltersPanel } from './smallBodyFilters';
import { syncSurfaceFocus } from './surfaceFocus';
import { PRESETS } from '@/registry/presets';
import type { SceneChange } from '@/core/viewState';
import {
  resolvePresetCells,
  resolvePresetField,
  resolvePresetWeather,
} from '@/core/displayPreset';

/** Les trois colonnes du tableau, dans l'ordre de l'en-tête. */
type Column = 'label' | 'object' | 'orbit';
const COLUMNS: readonly Column[] = ['label', 'object', 'orbit'];

interface Row extends ListedWorld {
  cfg: CelestialBodyConfig;
  /** Objet d'instrument (sonde, objet interstellaire) : peint par une couche 2D, sans mesh. */
  instrument: boolean;
  /**
   * Ce que la colonne « Orbite » règle pour cette ligne : une orbite fermée (corps du
   * catalogue), ou une trajectoire (objet interstellaire ; sonde depuis le 2026-10-11, son
   * chemin en route et sa révolution en cours autour d'un corps, cf.
   * `ui/spacecraftTrajectories.ts`).
   */
  orbit: 'orbit' | 'trajectory';
}

/**
 * Ce que le tableau pilote sur la couche instrument. Les deux overlays (sondes, objets
 * interstellaires) l'implémentent et ignorent chacun les noms qui ne sont pas les siens : le
 * tableau n'a donc pas à savoir à qui appartient une ligne.
 */
export interface InstrumentVisibility {
  setHiddenNames(names: ReadonlySet<string>): void;
  setHiddenLabelNames(names: ReadonlySet<string>): void;
  /** Trajectoires à tracer, pour une couche qui en dessine (sondes, objets interstellaires). */
  setTrajectoryNames?(names: ReadonlySet<string>): void;
}

/** Une <td> avec sa case à cocher : la brique répétée par ligne et par groupe. */
function buildToggleCell(
  checked: boolean,
  ariaLabel: string,
  onChange: (checked: boolean) => void
): { cell: HTMLTableCellElement; checkbox: HTMLInputElement } {
  const cell = document.createElement('td');
  cell.className = 'oo-td oo-td-toggle';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'oo-checkbox';
  checkbox.checked = checked;
  checkbox.setAttribute('aria-label', ariaLabel);
  checkbox.addEventListener('change', () => onChange(checkbox.checked));

  cell.append(checkbox);
  return { cell, checkbox };
}

function emptyCell(): HTMLTableCellElement {
  const cell = document.createElement('td');
  cell.className = 'oo-td oo-td-toggle';
  return cell;
}

/**
 * Reflète l'état agrégé de plusieurs lignes sur une case « tout cocher » : cochée si toutes
 * le sont, vide si aucune, tiret entre les deux (sémantique standard d'un tableau).
 */
function reflect(
  box: HTMLInputElement,
  names: readonly string[],
  isOn: (name: string) => boolean
): void {
  const on = names.filter(isOn).length;
  box.checked = names.length > 0 && on === names.length;
  box.indeterminate = on > 0 && on < names.length;
}

/** Ce que le tableau prête au lien de partage (lot 60). */
export interface SceneTableHandle {
  /** Les cases qui diffèrent de la règle de départ. */
  changes(): SceneChange[];
  /** Pose ces cases ; un nom ou une colonne que le tableau ne règle pas est ignoré. */
  apply(changes: readonly SceneChange[]): void;
}

/**
 * Ce qu'un préréglage pilote HORS du tableau (lot 61) : les couches météo de la Terre et les
 * catégories du champ de petits corps. Deux panneaux qui vivent dans leur module ; le sélecteur
 * ne les connaît que par ces deux faces étroites.
 */
export interface PresetCompanions {
  weather: Pick<WeatherLayersApi, 'list' | 'apply' | 'onChange'>;
  field: Pick<SmallBodyFiltersPanel, 'categories' | 'apply' | 'onChange'>;
}

const NO_TABLE: SceneTableHandle = { changes: () => [], apply: () => {} };

export function setupOrbitOptions(
  sceneSystem: SceneSystem,
  exploHud: Pick<ExploHud, 'setHiddenNames'>,
  instrument: readonly InstrumentVisibility[] = [],
  coordinator?: OverlayCoordinator,
  /** Préréglage demandé par l'adresse (`?preset=`), appliqué une fois le tableau construit. */
  initialPreset?: string,
  companions?: PresetCompanions
): SceneTableHandle {
  const panel = document.getElementById('orbit-options');
  if (!panel) return NO_TABLE;

  const tableEl = panel.querySelector<HTMLTableElement>('#settings-table');
  const labelsToggle = panel.querySelector<HTMLInputElement>('#labels-visible');
  const bodiesToggle = panel.querySelector<HTMLInputElement>('#bodies-visible');
  const orbitsToggle = panel.querySelector<HTMLInputElement>('#orbits-visible');
  if (!tableEl || !labelsToggle || !bodiesToggle || !orbitsToggle)
    return NO_TABLE;
  const headers: Record<Column, HTMLInputElement> = {
    label: labelsToggle,
    object: bodiesToggle,
    orbit: orbitsToggle,
  };

  // Une ligne par objet que la scène peut montrer : tout ce qui a une ligne d'orbite
  // (planètes, lunes, naines, petits corps du catalogue ; le Soleil reste toujours affiché, il
  // n'a pas de ligne), puis les objets d'instrument, qui étaient nommés à l'écran et réglables
  // nulle part.
  const rows: Row[] = [];
  const rowByName = new Map<string, Row>();
  // L'état de départ vient d'UNE règle (cf. `defaultDisplay.ts`) : Soleil, planètes et Lune
  // nommés, orbites des planètes seules, objets d'instrument en option.
  const state: Record<Column, Map<string, boolean>> = {
    label: new Map(),
    object: new Map(),
    orbit: new Map(),
  };
  const presetSelect =
    panel.querySelector<HTMLSelectElement>('#oo-preset-select');
  const cellsOf = (
    { name, kind }: ListedWorld,
    preset = PRESETS.find((p) => p.id === presetSelect?.value)
  ): Record<Column, boolean> => {
    const base = defaultDisplay(name, kind);
    return preset ? resolvePresetCells(preset, name, kind, base) : base;
  };

  /** Une ligne par monde de la scène : tous au départ, puis chacun de ceux qui arrivent. Rend celles qui s'ajoutent. */
  function addRows(): string[] {
    const orbitNames = new Set(sceneSystem.orbitBodyNames());
    const fresh = [
      ...allBodies(CELESTIAL_CONFIG)
        .filter(
          ({ name, config: { kind } }) =>
            orbitNames.has(name) && kind !== 'skybox' && kind !== 'star'
        )
        .map(({ name, config, parentName }): Row => ({
          name,
          kind: config.kind,
          parent: parentName,
          cfg: config,
          instrument: false,
          orbit: 'orbit',
        })),
      ...[...NAVIGABLE_TARGETS.entries()].map(([name, cfg]): Row => ({
        name,
        kind: cfg.kind,
        parent: null,
        cfg,
        instrument: true,
        orbit: 'trajectory',
      })),
    ].filter(({ name }) => !rowByName.has(name));
    for (const row of fresh) {
      rows.push(row);
      rowByName.set(row.name, row);
      const cells = cellsOf(row);
      for (const column of COLUMNS)
        if (column !== 'orbit' || row.orbit)
          state[column].set(row.name, cells[column]);
    }
    return fresh.map(({ name }) => name);
  }
  addRows();

  /** Les mondes que le démarrage n'a pas chargés, connus de leur seul index : demandé à la première ouverture. */
  let late: readonly LateIndexRow[] = [];
  let lateAsked = false;
  function listLateWorlds(): void {
    if (lateAsked) return;
    lateAsked = true;
    void lateWorldsModule().then(
      ({ lateWorldRows }) => {
        late = lateWorldRows();
        if (late.length > 0) buildTable();
      },
      () => {
        lateAsked = false; // le lien a lâché : la prochaine ouverture réessaie
      }
    );
  }

  // Les groupes de la palette de recherche, dans son ordre et sous ses noms.
  interface TableGroup {
    readonly id: string;
    readonly title: string;
    readonly rows: readonly Row[];
    /** Les mondes de ce groupe qui ne sont pas encore dans la scène. */
    readonly pending: readonly string[];
  }
  let groups: readonly TableGroup[] = [];
  function groupRows(): void {
    const absent = late
      .filter(({ id }) => !rowByName.has(id))
      .map(({ id, kind, parent }): ListedWorld => ({ name: id, kind, parent }));
    groups = groupWorlds<ListedWorld>([...rows, ...absent]).map((group) => ({
      id: group.id,
      title: groupTitle(group),
      rows: group.rows.flatMap(({ name }) => rowByName.get(name) ?? []),
      pending: group.rows
        .map(({ name }) => name)
        .filter((name) => !rowByName.has(name)),
    }));
  }

  const isOn =
    (column: Column) =>
    (name: string): boolean =>
      state[column].get(name) ?? false;
  /** Lignes de `list` qui ont une case dans cette colonne. */
  const namesOf = (column: Column, list: readonly Row[] = rows): string[] =>
    list.filter((row) => state[column].has(row.name)).map((row) => row.name);
  const hidden = (column: Column, onlyInstrument: boolean): Set<string> =>
    new Set(
      rows
        .filter(
          (row) =>
            (!onlyInstrument || row.instrument) &&
            state[column].has(row.name) &&
            !isOn(column)(row.name)
        )
        .map((row) => row.name)
    );

  // Chaque destinataire reçoit l'ensemble COMPLET et ignore les noms qui ne sont pas les
  // siens : le tableau n'a pas à savoir qui dessine quoi.
  const apply: Record<Column, (names: readonly string[]) => void> = {
    label: () => {
      const names = hidden('label', false);
      exploHud.setHiddenNames(names);
      for (const layer of instrument) layer.setHiddenLabelNames(names);
    },
    object: (names) => {
      for (const name of names)
        if (!rowByName.get(name)?.instrument)
          sceneSystem.setBodyVisible(name, isOn('object')(name));
      const hiddenMarkers = hidden('object', true);
      for (const layer of instrument) layer.setHiddenNames(hiddenMarkers);
    },
    orbit: (names) => {
      for (const name of names)
        if (rowByName.get(name)?.orbit === 'orbit')
          sceneSystem.setBodyOrbitVisible(name, isOn('orbit')(name));
      const trajectories = new Set(
        rows
          .filter(
            (row) => row.orbit === 'trajectory' && isOn('orbit')(row.name)
          )
          .map((row) => row.name)
      );
      for (const layer of instrument) layer.setTrajectoryNames?.(trajectories);
    },
  };
  for (const column of COLUMNS) apply[column](namesOf(column));
  // Une ligne d'orbite que le tableau ne liste pas (aucune aujourd'hui) reste éteinte.
  for (const name of sceneSystem.orbitBodyNames())
    if (!state.orbit.has(name)) sceneSystem.setBodyOrbitVisible(name, false);

  // Cases rendues, pour refléter un changement de groupe ou de colonne sans reconstruire le
  // tableau (ce qui perdrait le focus et le défilement).
  const rowBoxes = new Map<string, Partial<Record<Column, HTMLInputElement>>>();
  const groupBoxes = new Map<
    string,
    Partial<Record<Column, HTMLInputElement>>
  >();
  /** Groupes dépliés. Les planètes seules au départ : le tableau tient alors sur un écran. */
  const expanded = new Set<string>(['nav.group.planet']);

  function syncBoxes(): void {
    for (const [name, boxes] of rowBoxes)
      for (const column of COLUMNS)
        if (boxes[column]) boxes[column].checked = isOn(column)(name);
    for (const group of groups) {
      const boxes = groupBoxes.get(group.id);
      for (const column of COLUMNS)
        if (boxes?.[column])
          reflect(boxes[column], namesOf(column, group.rows), isOn(column));
    }
    for (const column of COLUMNS)
      reflect(headers[column], namesOf(column), isOn(column));
  }

  function setMany(
    column: Column,
    names: readonly string[],
    on: boolean
  ): void {
    for (const name of names) state[column].set(name, on);
    apply[column](names);
    syncBoxes();
    // Une case touchée à la main : l'état n'est plus celui d'un préréglage.
    setPresetChoice(CUSTOM);
  }

  // ─── Préréglages (lot 59) ─────────────────────────────────────────────────────────────────
  const DEFAULT = 'default';
  const CUSTOM = 'custom';
  const presetDesc = panel.querySelector<HTMLElement>('#oo-preset-desc');

  function setPresetChoice(id: string): void {
    if (!presetSelect) return;
    if (presetSelect.value !== id) presetSelect.value = id;
    const preset = PRESETS.find((p) => p.id === id);
    if (presetDesc) {
      const locale = getLocale();
      presetDesc.textContent = preset
        ? (preset.description[locale] ?? preset.description.en)
        : '';
    }
  }

  // Une couche météo ou une catégorie du champ touchée à la main : plus un préréglage. Poser un
  // préréglage clique aussi ces cases, mais `applyPreset` finit par `setPresetChoice(id)`, qui
  // reprend la main sur ces appels.
  const touchedByHand = (): void => setPresetChoice(CUSTOM);
  companions?.weather.onChange(touchedByHand);
  companions?.field.onChange(touchedByHand);

  /** Pose les cases du préréglage (ou de la règle de départ) sur chaque ligne, puis l'applique. */
  function applyPreset(id: string): void {
    const preset = PRESETS.find((p) => p.id === id);
    if (companions) {
      companions.weather.apply(
        resolvePresetWeather(preset, companions.weather.list())
      );
      companions.field.apply(
        resolvePresetField(preset, companions.field.categories())
      );
    }
    for (const row of rows) {
      const cells = preset
        ? cellsOf(row, preset)
        : defaultDisplay(row.name, row.kind);
      for (const column of COLUMNS)
        if (state[column].has(row.name))
          state[column].set(row.name, cells[column]);
    }
    for (const column of COLUMNS) apply[column](namesOf(column));
    syncBoxes();
    setPresetChoice(id);
    // Un préréglage qui MONTRE les sondes les fait venir ; chacune reçoit ses cases en entrant (`addRows`).
    if (preset?.kinds?.spacecraft?.object)
      void lateWorldsModule()
        .then(({ lateWorldRows }) =>
          ensureWorlds(
            lateWorldRows()
              .filter(({ kind }) => kind === 'spacecraft')
              .map((world) => world.id)
          )
        )
        .catch(() => false)
        .then((ready) => {
          if (!ready) announceLoadFailure('worlds');
        });
  }

  function buildPresetOptions(): void {
    if (!presetSelect) return;
    const current = presetSelect.value || DEFAULT;
    const locale = getLocale();
    presetSelect.replaceChildren();
    const add = (value: string, text: string): void => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      presetSelect.append(option);
    };
    add(DEFAULT, t('settings.preset.default'));
    for (const preset of PRESETS)
      add(preset.id, preset.title[locale] ?? preset.title.en);
    // « Personnalisé » n'est proposé que lorsqu'il décrit l'état : on ne le CHOISIT pas.
    add(CUSTOM, t('settings.preset.custom'));
    presetSelect.options[presetSelect.options.length - 1]!.disabled = true;
    presetSelect.value = current;
    setPresetChoice(current);
  }
  presetSelect?.addEventListener('change', () =>
    applyPreset(presetSelect.value)
  );

  for (const column of COLUMNS)
    headers[column].addEventListener('change', () =>
      setMany(column, namesOf(column), headers[column].checked)
    );

  const rowAria: Record<Column, string> = {
    label: 'settings.row.name.aria',
    object: 'settings.row.body.aria',
    orbit: 'settings.row.orbit.aria',
  };
  const groupAria: Record<Column, string> = {
    label: 'settings.group.name.aria',
    object: 'settings.group.body.aria',
    orbit: 'settings.group.orbit.aria',
  };

  /** Fait venir dans la scène les mondes de ce groupe qui n'y sont pas ; le tableau se reconstruit à leur arrivée, le focus reste au groupe. */
  async function bring(group: TableGroup, focus: string): Promise<boolean> {
    const ready = await ensureWorlds(group.pending);
    if (!ready) {
      announceLoadFailure('worlds');
      buildTable();
    }
    tableEl!
      .querySelector<HTMLElement>(`[data-group="${group.id}"] ${focus}`)
      ?.focus({ preventScroll: true });
    return ready;
  }

  /** « Afficher N de plus » : les mondes de ce groupe que rien n'a encore demandés. */
  function moreRow(group: TableGroup): HTMLTableRowElement {
    const tr = document.createElement('tr');
    tr.className = 'oo-tr oo-more-row';
    const cell = document.createElement('td');
    cell.className = 'oo-td';
    cell.colSpan = 1 + COLUMNS.length;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'oo-more';
    button.textContent = t('nav.showMore', { count: group.pending.length });
    button.addEventListener('click', () => {
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-busy', 'true');
      // Le bouton disparaît avec l'ancien tableau : le focus revient à son groupe.
      void bring(group, '.oo-group-toggle');
    });
    cell.append(button);
    tr.append(cell);
    return tr;
  }

  onWorldsJoined(() => {
    const names = addRows();
    if (names.length === 0) return;
    for (const column of COLUMNS) apply[column](names);
    buildTable();
  });

  function buildTable(): void {
    for (const old of [...tableEl!.tBodies]) old.remove();
    rowBoxes.clear();
    groupBoxes.clear();
    groupRows();
    for (const group of groups) {
      const tbody = document.createElement('tbody');
      tbody.className = 'oo-group';
      tbody.dataset['group'] = group.id;
      const { title } = group;
      const open = expanded.has(group.id);

      // Ligne de groupe : son nom déplie ou replie le groupe, ses cases règlent tout le groupe.
      const head = document.createElement('tr');
      head.className = 'oo-group-row';
      const th = document.createElement('th');
      th.scope = 'rowgroup';
      th.className = 'oo-td oo-group-name';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'oo-group-toggle';
      toggle.setAttribute('aria-expanded', String(open));
      const titleEl = document.createElement('span');
      titleEl.className = 'oo-group-title';
      titleEl.textContent = title;
      const count = document.createElement('span');
      count.className = 'oo-group-count';
      count.textContent = String(group.rows.length + group.pending.length);
      toggle.append(titleEl, count);
      th.append(toggle);
      head.append(th);
      const boxes: Partial<Record<Column, HTMLInputElement>> = {};
      for (const column of COLUMNS) {
        const names = namesOf(column, group.rows);
        // Un groupe dont RIEN n'est encore là (les sondes) garde ses cases : en cocher une le fait venir.
        const absent = group.rows.length === 0;
        if (names.length === 0 && !absent) {
          head.append(emptyCell());
          continue;
        }
        const { cell, checkbox } = buildToggleCell(
          false,
          t(groupAria[column], { group: title }),
          (checked) => {
            if (!absent) return setMany(column, names, checked);
            const nth = COLUMNS.indexOf(column) + 2;
            void bring(group, `td:nth-child(${nth}) .oo-checkbox`).then(
              (ready) => {
                if (ready)
                  setMany(
                    column,
                    group.pending.filter((name) => state[column].has(name)),
                    checked
                  );
              }
            );
          }
        );
        boxes[column] = checkbox;
        head.append(cell);
      }
      groupBoxes.set(group.id, boxes);
      tbody.append(head);

      const members: HTMLTableRowElement[] = [];
      for (const row of group.rows) {
        const display = bodyDisplayName(row.name);
        const tr = document.createElement('tr');
        tr.className = 'oo-tr';
        tr.hidden = !open;

        const nameCell = document.createElement('td');
        nameCell.className = 'oo-td oo-td-name';
        const nameInner = document.createElement('span');
        nameInner.className = 'oo-td-name-inner';
        const dot = document.createElement('span');
        dot.className = 'oo-dot';
        dot.style.setProperty(
          '--orbit-rgb',
          hexToRgbTriplet(bodyAccentColor(row.cfg, row.name))
        );
        const nameEl = document.createElement('span');
        nameEl.className = 'oo-name';
        nameEl.textContent = display;
        nameInner.append(dot, nameEl);
        nameCell.append(nameInner);
        tr.append(nameCell);

        const cells: Partial<Record<Column, HTMLInputElement>> = {};
        for (const column of COLUMNS) {
          if (!state[column].has(row.name)) {
            // Une cellule que la ligne ne règle pas reste VIDE plutôt que de porter une case
            // sans effet (une sonde jusqu'au 2026-10-11, avant que sa trajectoire se trace).
            tr.append(emptyCell());
            continue;
          }
          const key =
            column === 'orbit' && row.orbit === 'trajectory'
              ? 'settings.row.trajectory.aria'
              : rowAria[column];
          const { cell, checkbox } = buildToggleCell(
            isOn(column)(row.name),
            t(key, { name: display }),
            (checked) => setMany(column, [row.name], checked)
          );
          cells[column] = checkbox;
          tr.append(cell);
        }
        rowBoxes.set(row.name, cells);
        members.push(tr);
        tbody.append(tr);
      }

      if (group.pending.length > 0) {
        const tr = moreRow(group);
        tr.hidden = !open;
        members.push(tr);
        tbody.append(tr);
      }

      toggle.addEventListener('click', () => {
        const next = !expanded.has(group.id);
        if (next) expanded.add(group.id);
        else expanded.delete(group.id);
        toggle.setAttribute('aria-expanded', String(next));
        for (const tr of members) tr.hidden = !next;
        if (next && group.rows.length === 0)
          void bring(group, '.oo-group-toggle');
      });
      tableEl!.append(tbody);
    }
    syncBoxes();
  }
  buildTable();
  buildPresetOptions();
  if (initialPreset && PRESETS.some((p) => p.id === initialPreset))
    applyPreset(initialPreset);
  onLocaleChange(() => {
    buildTable();
    buildPresetOptions();
  });
  // Mode daltonien basculé : recolore les pastilles déjà rendues.
  onAccentChange(buildTable);

  // Surface contextuelle : ouverte par le déclencheur du dock, fermée par sa croix,
  // Échap ou une autre surface (coordinateur). Démarre masquée.
  const triggerBtn =
    document.querySelector<HTMLButtonElement>('#settings-trigger');
  const closeBtn = panel.querySelector<HTMLButtonElement>('.surface-close');
  let open = false;

  const setOpen = (next: boolean): void => {
    open = next;
    if (open) {
      coordinator?.requestOpen('orbit-options');
      listLateWorlds();
    }
    panel.hidden = !open;
    triggerBtn?.setAttribute('aria-expanded', String(open));
    syncSurfaceFocus(open, panel, triggerBtn);
  };
  coordinator?.register('orbit-options', () => setOpen(false));

  triggerBtn?.addEventListener('click', () => setOpen(!open));
  closeBtn?.addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerBtn?.focus();
    }
  });

  setOpen(false);

  return {
    changes: () =>
      rows.flatMap((row) => {
        const base = defaultDisplay(row.name, row.kind);
        return COLUMNS.filter(
          (column) =>
            state[column].has(row.name) &&
            isOn(column)(row.name) !== base[column]
        ).map((column) => ({
          column,
          name: row.name,
          on: isOn(column)(row.name),
        }));
      }),
    apply: (changes) => {
      for (const { column, name, on } of changes)
        if (state[column].has(name)) state[column].set(name, on);
      for (const column of COLUMNS) apply[column](namesOf(column));
      syncBoxes();
      setPresetChoice(CUSTOM);
    },
  };
}
