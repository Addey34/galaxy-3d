/**
 * Panneau des ÉVÉNEMENTS TERRESTRES (`#earth-events`) : un interrupteur par couche
 * (séismes USGS, événements naturels NASA EONET, cyclones de la NOAA, boules de feu du CNEOS, météorites du Muséum de Londres, cratères d'impact), son badge de traçabilité et la liste des
 * événements réellement peints.
 *
 * Calqué sur `weatherLayers.ts` — surface contextuelle du dock, rangées construites en JS,
 * re-traduites au changement de langue — avec UNE différence assumée : ici, une couche éteinte
 * ne demande RIEN. Le socle daté (`createDatedDataLayer`) n'est créé qu'à la première
 * activation et détruit à l'extinction. Le panneau météo, lui, garde ses couches vivantes en
 * fond ; ce n'est pas le même marché avec la source, et un service public interrogé pour un
 * affichage que personne n'a demandé n'est pas un bon voisin. `e2e/earthEvents.spec.ts` mesure
 * qu'aucune requête ne part au démarrage.
 *
 * La LISTE n'est pas décorative : elle est le seul endroit où deux informations deviennent
 * visibles. La catégorie temporelle de CHAQUE événement (une mesure sismologique est
 * « observée », un événement EONET est « rapporté » — jamais la même chose), et le fait qu'un
 * événement rapporté n'ait pas de fin déclarée, qui s'écrit « en cours » plutôt que de se
 * combler par une date inventée.
 */
import { t, onLocaleChange, getLocale } from '@/i18n';
import { classifyTemporal, UNAVAILABLE_STAMP } from '@/core/temporal';
import { temporalCategoryLabelKey } from '@/core/temporal';
import type { SourceCandidate } from '@/core/layerSource';
import {
  topEvents,
  type EarthEvent,
  type EarthEventLayer,
  type EarthEventLayerId,
} from '@/core/earthEvents';
import { bestMoment } from '@/core/cyclones';
import { createDatedDataLayer } from './datedDataLayer';
import { craterWidth, eventMeasures, eventName } from './earthEventVisit';
import { sourceBadgeText } from './sourceBadge';
import type { EarthEventsOverlay } from './earthEventsOverlay';
import type { OverlayCoordinator } from './overlayCoordinator';
import type { PublicAPI } from '@/SolarSystemApp';
import { syncSurfaceFocus } from './surfaceFocus';

/** Nombre d'événements détaillés sous l'interrupteur. */
const LISTED_EVENTS = 5;

/** Ce que le montage rend : ouvrir le panneau (premier clic du lanceur) et tout défaire. */
export interface EarthEventsPanel {
  open(): void;
  /** Allume ou éteint une couche, comme sa case (une visite guidée). */
  setLayer(id: EarthEventLayerId, on: boolean): void;
  isOn(id: EarthEventLayerId): boolean;
  /** Retire écouteurs, abonnements et socles datés : un montage raté ne laisse rien derrière. */
  dispose(): void;
}

export function setupEarthEvents(
  api: PublicAPI,
  layers: readonly EarthEventLayer[],
  overlay: EarthEventsOverlay,
  coordinator?: OverlayCoordinator,
  visit?: (event: EarthEvent) => void,
  /** Montre d'où venaient les météorites dont on connaît le chemin (lot 53). */
  showStones?: () => void
): EarthEventsPanel {
  const panel = document.getElementById('earth-events');
  const triggerBtn = document.querySelector<HTMLButtonElement>(
    '#earth-events-trigger'
  );
  const bodyEl = panel?.querySelector<HTMLElement>('.ee-body') ?? null;

  const state = new Map<EarthEventLayerId, boolean>(
    layers.map((layer) => [layer.id, false])
  );
  const loaded = new Map<EarthEventLayerId, EarthEvent[]>();
  /** Tout ce que la couche connaît, quand ce n'est pas ce qu'elle montre à cette date. */
  const known = new Map<EarthEventLayerId, EarthEvent[]>();
  const candidates = new Map<EarthEventLayerId, SourceCandidate | null>();
  const loading = new Set<EarthEventLayerId>();
  /** Socle daté vivant d'une couche allumée — absent tant qu'elle ne l'a jamais été. */
  const running = new Map<EarthEventLayerId, () => void>();

  const start = (layer: EarthEventLayer): void => {
    if (running.has(layer.id)) return;
    // La date qui a PRODUIT la clé, et non celle de l'horloge au moment du chargement : entre
    // les deux, un voyage temporel rapide peut avoir changé de journée, et le lot serait alors
    // rangé sous une clé qu'il ne décrit pas.
    let keyDate = api.orbitalMechanics.simulationDate;
    const dispose = createDatedDataLayer(api, {
      name: `earth-events:${layer.id}`,
      enabled: true,
      keyForDate: (date) => {
        keyDate = date;
        return layer.keyForDate(date, new Date());
      },
      fetchForKey: (_key, signal) => layer.fetch(keyDate, new Date(), signal),
      apply: (batch) => {
        loaded.set(layer.id, batch.events);
        known.set(layer.id, batch.known ?? batch.events);
        candidates.set(layer.id, batch.candidate);
        overlay.setEvents(layer.id, batch.events);
        syncAll();
      },
      onStateChange: (phase) => {
        if (phase === 'loading') loading.add(layer.id);
        else loading.delete(layer.id);
        syncAll();
      },
      // Les deux sources changent au plus une fois par jour simulé : inutile de réévaluer
      // la date plus souvent que le voyage temporel ne la déplace.
      checkIntervalMs: 2000,
    });
    running.set(layer.id, dispose);
  };

  const stop = (layerId: EarthEventLayerId): void => {
    running.get(layerId)?.();
    running.delete(layerId);
    loading.delete(layerId);
    // Et on OUBLIE le lot. Le garder ferait réapparaître, à la réactivation, les événements
    // d'une autre date si l'horloge a bougé entre-temps — pendant la seconde que met le
    // rechargement, la couche affirmerait quelque chose de faux.
    loaded.delete(layerId);
    known.delete(layerId);
    candidates.delete(layerId);
    overlay.setEvents(layerId, []);
  };

  /** Un champ qui emmène à l'événement dont on écrit ou choisit le nom. */
  const searchField = (
    layer: EarthEventLayer,
    go: (event: EarthEvent) => void
  ): { field: HTMLElement; names: HTMLDataListElement } | null => {
    if (!layer.searchKey) return null;
    const field = document.createElement('label');
    field.className = 'ee-search';
    const input = document.createElement('input');
    input.type = 'search';
    const names = document.createElement('datalist');
    names.id = `ee-names-${layer.id}`;
    input.setAttribute('list', names.id);
    input.addEventListener('change', () => {
      const wanted = input.value.trim().toLowerCase();
      const all = known.get(layer.id) ?? [];
      const named = (test: (name: string) => boolean): EarthEvent[] =>
        all.filter((e) => test(eventName(e).toLowerCase()));
      // « Katrina » suffit : sans nom exact, le plus fort de ceux qui commencent ainsi.
      const event =
        named((name) => name === wanted)[0] ??
        (wanted.length > 2
          ? topEvents(
              named((name) => name.startsWith(wanted)),
              1
            )[0]
          : undefined);
      if (event) go(event);
    });
    field.append(t(layer.searchKey), input, names);
    return { field, names };
  };

  const formatDate = (ms: number): string =>
    new Date(ms).toISOString().slice(0, 10);

  /** Ligne de détail d'un événement : nom, date, catégorie temporelle, « en cours ». */
  const describe = (event: EarthEvent): string => {
    // Un cratère n'a pas de date : sa taille d'abord, son âge sur la ligne d'en dessous.
    if (event.crater)
      return `${eventName(event)} · ${craterWidth(event.crater)}`;
    if (event.cyclone)
      return `${eventName(event)} · ${formatDate(bestMoment(event.cyclone).timeMs)}`;
    const stamp = classifyTemporal(
      event.product,
      api.orbitalMechanics.simulationDate,
      new Date()
    );
    const parts = [
      eventName(event),
      event.meteorite?.day ?? formatDate(event.product.validTime.from),
      t(temporalCategoryLabelKey(stamp.category)),
    ];
    if (stamp.ongoing) parts.push(t('earthEvents.ongoing'));
    return parts.join(' · ');
  };

  /**
   * Éléments d'une rangée, gardés pour les METTRE À JOUR plutôt que de reconstruire le
   * panneau. Reconstruire à chaque arrivée de données volerait le focus du clavier à qui
   * vient de cocher la case — la raison est d'accessibilité, pas de performance.
   */
  interface Row {
    checkbox: HTMLInputElement;
    detail: HTMLElement;
    busy: HTMLElement;
    badge: HTMLElement;
    list: HTMLElement;
    empty: HTMLElement;
    /** Les noms proposés par le champ de recherche, si la couche en a un. */
    names: HTMLDataListElement | null;
    /** La liste dont ils viennent : elle compte mille noms, et la ligne se refait à chaque jour de la scène. */
    named: EarthEvent[] | null;
  }
  const rows = new Map<EarthEventLayerId, Row>();

  function syncRow(layer: EarthEventLayer): void {
    const row = rows.get(layer.id);
    if (!row) return;
    row.detail.hidden = state.get(layer.id) !== true;
    row.busy.hidden = !loading.has(layer.id);

    const candidate = candidates.get(layer.id) ?? null;
    row.badge.textContent = candidate
      ? sourceBadgeText(
          candidate,
          api.orbitalMechanics.simulationDate,
          new Date(),
          t
        )
      : `${t('weather.source.prefix')} ${t(
          temporalCategoryLabelKey(UNAVAILABLE_STAMP.category)
        )}`;

    const events = loaded.get(layer.id) ?? [];
    row.empty.hidden = events.length > 0;
    const all = known.get(layer.id) ?? [];
    if (row.names && row.named !== all) {
      row.named = all;
      row.names.replaceChildren(
        ...all.map((event) => new Option('', eventName(event)))
      );
    }
    // Y aller change la date, donc refait la liste : la ligne cliquée garde le focus du clavier.
    const active = document.activeElement;
    const focused =
      active instanceof HTMLElement && row.list.contains(active)
        ? active.dataset['event']
        : undefined;
    row.list.replaceChildren();
    const shown = topEvents(events, LISTED_EVENTS);
    // Ceux du jour, puis les plus forts de tous : un jour sans cyclone montre quand même où aller.
    for (const event of topEvents(all, LISTED_EVENTS * 2))
      if (shown.length < LISTED_EVENTS && !shown.includes(event))
        shown.push(event);
    for (const event of shown) {
      const entry = document.createElement('li');
      if (visit) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'ee-event';
        go.dataset['event'] = event.id;
        go.textContent = describe(event);
        go.addEventListener('click', () => visit(event));
        entry.append(go);
      } else entry.textContent = describe(event);
      const measures = eventMeasures(event);
      if (measures) {
        const line = document.createElement('p');
        line.className = 'ee-note ee-measures';
        line.textContent = measures;
        entry.append(line);
      }
      row.list.append(entry);
      if (focused === event.id) entry.querySelector('button')?.focus();
    }
  }

  const syncAll = (): void => {
    for (const layer of layers) syncRow(layer);
  };

  const setLayer = (id: EarthEventLayerId, on: boolean): void => {
    const layer = layers.find((l) => l.id === id);
    if (!layer) return;
    state.set(id, on);
    overlay.setLayerVisible(id, on);
    if (on) start(layer);
    else stop(id);
    const row = rows.get(id);
    if (row) row.checkbox.checked = on;
    syncRow(layer);
  };

  function build(): void {
    if (!bodyEl) return;
    rows.clear();
    bodyEl.replaceChildren();
    for (const layer of layers) {
      const item = document.createElement('div');
      item.className = 'ee-item';

      const row = document.createElement('label');
      row.className = 'ee-row settings-switch';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'oo-checkbox settings-checkbox';
      checkbox.checked = state.get(layer.id) === true;

      const name = document.createElement('span');
      name.className = 'settings-switch-label';
      name.textContent = t(layer.labelKey);

      const busy = document.createElement('span');
      busy.className = 'ee-loading';
      busy.textContent = t('earthEvents.loading');
      busy.setAttribute('aria-live', 'polite');

      row.append(checkbox, name, busy);

      const detail = document.createElement('div');
      detail.className = 'ee-detail';

      const note = document.createElement('p');
      note.className = 'ee-note';
      note.textContent = t(layer.noteKey, layer.noteVars);

      const badge = document.createElement('p');
      badge.className = 'ee-source';

      const empty = document.createElement('p');
      empty.className = 'ee-note ee-empty';
      empty.textContent = t(layer.emptyKey ?? 'earthEvents.empty');

      const list = document.createElement('ul');
      list.className = 'ee-list';

      const search = visit ? searchField(layer, visit) : null;
      const paths = document.createElement('button');
      paths.type = 'button';
      paths.className = 'ee-event';
      paths.textContent = t('stones.title');
      paths.addEventListener('click', () => {
        setOpen(false);
        showStones?.();
      });
      detail.append(
        note,
        badge,
        ...(search ? [search.field] : []),
        ...(showStones && layer.id === 'meteorites' ? [paths] : []),
        empty,
        list
      );

      checkbox.dataset['layer'] = layer.id;
      checkbox.addEventListener('change', () =>
        setLayer(layer.id, checkbox.checked)
      );

      item.append(row, detail);
      bodyEl.append(item);
      rows.set(layer.id, {
        checkbox,
        detail,
        busy,
        badge,
        list,
        empty,
        names: search?.names ?? null,
        named: null,
      });
      syncRow(layer);
    }
  }

  let open = false;
  const setOpen = (next: boolean): void => {
    open = next;
    try {
      if (open) coordinator?.requestOpen('earth-events');
      if (panel) panel.hidden = !open;
      triggerBtn?.setAttribute('aria-expanded', String(open));
      syncSurfaceFocus(open, panel, triggerBtn);
    } catch (error) {
      // Une ouverture qui lève (AUD-531-02) ne doit laisser ni panneau à moitié ouvert, ni état
      // `open` faux (le clic suivant fermerait ce qui n'est pas ouvert), ni scrim allumé pour une
      // surface qui n'existe pas : tout est ramené à FERMÉ, puis l'erreur remonte à l'appelant.
      open = false;
      try {
        if (panel) panel.hidden = true;
        triggerBtn?.setAttribute('aria-expanded', 'false');
        coordinator?.closeAll();
      } catch {
        // Le retour à fermé ne doit pas masquer l'erreur d'origine.
      }
      throw error;
    }
  };

  // ATOMIQUE : tout ce qui est inscrit ci-dessous (abonnements, écouteurs) est défait par `rollBack`
  // si une étape lève, car la fonction ne rendrait alors aucun `dispose` : un montage raté ne laisse
  // ni écouteur sur le déclencheur, ni callback de rendu, ni rangée dans le panneau. Le retour
  // arrière ne passe PAS par `setOpen` (ni focus, ni coordinateur) : il remet seulement l'attribut.
  const undo: Array<() => void> = [];
  const rollBack = (): void => {
    for (const step of undo.splice(0).reverse()) {
      try {
        step();
      } catch {
        // Un défaire qui échoue ne doit pas masquer l'erreur d'origine.
      }
    }
    for (const layer of layers) stop(layer.id);
    bodyEl?.replaceChildren();
    if (panel) panel.hidden = true;
    triggerBtn?.setAttribute('aria-expanded', 'false');
  };

  try {
    build();
    undo.push(onLocaleChange(build));

    // La catégorie temporelle et l'écart à la scène dépendent de la DATE de la scène : un lot
    // inchangé change d'étiquette dès qu'on voyage dans le temps.
    let lastRender = 0;
    let lastDateKey = '';
    undo.push(
      api.animationSystem.onFrame(() => {
        const at = performance.now();
        if (at - lastRender < 500) return;
        lastRender = at;
        const key = `${formatDate(
          api.orbitalMechanics.simulationDate.getTime()
        )}|${getLocale()}`;
        if (key === lastDateKey) return;
        lastDateKey = key;
        syncAll();
      })
    );

    const unregister = coordinator?.register('earth-events', () =>
      setOpen(false)
    );
    if (unregister) undo.push(unregister);
    const onTrigger = (): void => setOpen(!open);
    const onClose = (): void => setOpen(false);
    const closeBtn = panel?.querySelector<HTMLButtonElement>('.surface-close');
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerBtn?.focus();
      }
    };
    triggerBtn?.addEventListener('click', onTrigger);
    undo.push(() => triggerBtn?.removeEventListener('click', onTrigger));
    closeBtn?.addEventListener('click', onClose);
    undo.push(() => closeBtn?.removeEventListener('click', onClose));
    panel?.addEventListener('keydown', onKey);
    undo.push(() => panel?.removeEventListener('keydown', onKey));
    setOpen(false);
  } catch (error) {
    rollBack();
    throw error;
  }

  return {
    open: () => setOpen(true),
    setLayer,
    isOn: (id) => state.get(id) === true,
    dispose: rollBack,
  };
}
