/**
 * LA FICHE D'UN SATELLITE (GAL-SATELLITE-SELECTION-001) : ce que disent les éléments de CelesTrak d'un
 * objet en orbite, et ce que SGP4 en tire à la date de la scène. Dans le morceau de la couche des
 * satellites : elle n'existe pas avant que la couche soit allumée.
 *
 * Honnêteté, dite sur la fiche : les éléments sont une orbite moyenne à UNE époque, propagée par SGP4,
 * valable sept jours de chaque côté (au-delà l'objet n'est pas dessiné) ; l'altitude, la vitesse et le
 * point survolé sont CALCULÉS par SGP4, pas mesurés. Un objet sans modèle 3D (tous, sauf ceux de
 * `CRAFT_SATELLITES` : l'ISS et Hubble) n'en reçoit pas d'inventé : la fiche le dit. Pour ceux-là, un
 * bouton ouvre l'inspection 3D.
 */
import { craftModelFor, craftSatelliteByNorad } from '@/config/craftModels';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { getLocale, onLocaleChange, t } from '@/i18n';
import {
  orbitSummary,
  validityWindow,
  type OrbitSummary,
  type SatelliteElements,
} from '@/core/satellites';
import { getAnnouncer } from './announcer';
import type { CraftOpener } from './craftAccess';
import type { OverlayCoordinator } from './overlayCoordinator';
import { syncSurfaceFocus } from './surfaceFocus';

/** Ce que la fiche sait d'un objet à une date : les éléments, et la propagation quand ils valent. */
export interface SatelliteInfo {
  elements: SatelliteElements;
  epochMs: number;
  /** Les éléments valent à la date de la scène. */
  valid: boolean;
  /** Altitude, vitesse et point survolé calculés par SGP4 ; absents hors validité ou sans solution. */
  now: {
    altitudeKm: number;
    speedKmS: number;
    latitudeDeg: number;
    longitudeDeg: number;
  } | null;
  /** Instant où le service de données a lu CelesTrak, ISO 8601 UTC. */
  fetchedAt: string;
  /** La trace de l'orbite s'arrête avant la fin de la période : les éléments cessent de valoir. */
  pathTruncated?: boolean;
}

export interface SatelliteCard {
  open(id: number, opener?: HTMLElement | null): void;
  close(): void;
  /** À appeler à chaque image : met à jour les valeurs vivantes, deux fois par seconde au plus. */
  tick(): void;
  /** Relit tout de suite l'état vivant (le suivi vient de commencer ou de finir ailleurs que sur la fiche). */
  refresh(): void;
  readonly selected: number | null;
}

interface Options {
  coordinator: OverlayCoordinator;
  canvas: HTMLElement;
  /** Lit ce que la couche sait de cet objet à la date de la scène, ou `null` s'il n'existe pas. */
  info: (id: number) => SatelliteInfo | null;
  /** La sélection a changé (pour peindre l'anneau). */
  onSelect: (id: number | null) => void;
  openCraft?: CraftOpener;
  /** Le suivi caméra (GAL-SATELLITE-TRACKING-001) : qui est suivi, et comment commencer ou finir. */
  follow: {
    active(): number | null;
    start(id: number): void;
    stop(): void;
    /** Suit l'objet puis vole jusqu'à son modèle posé dans la scène (GAL-SPACECRAFT-EXPLORATION-001) ; absent : pas de bouton. */
    approach?(id: number): void;
    /** Le mode Explo est établi : « Approcher » n'existe qu'à l'échelle vraie, le bouton le dit en Éducatif. */
    explo?(): boolean;
    /**
     * Passe à l'échelle vraie À LA DEMANDE du visiteur (le bouton de la fiche en Éducatif) : le mode n'est jamais
     * changé en silence. L'approche part d'elle-même quand l'échelle vraie est établie.
     */
    requestExplo?(): void;
  };
}

function format(value: number, digits: number): string {
  return new Intl.NumberFormat(getLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function day(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function instant(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ');
}

function fact(label: string, value: string): HTMLElement[] {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  return [dt, dd];
}

function degrees(value: number, positive: string, negative: string): string {
  return `${format(Math.abs(value), 2)}° ${value >= 0 ? positive : negative}`;
}

export async function setupSatelliteCard(
  options: Options
): Promise<SatelliteCard> {
  const { coordinator, canvas, info, onSelect, openCraft, follow } = options;
  // Les phrases de la fiche sont hors démarrage : `t()` rendrait les clés brutes sans elles.
  await loadDeferredMessages();

  let current: number | null = null;
  let opener: HTMLElement | null = null;
  let renderedKey = '';

  const card = document.createElement('div');
  card.id = 'satellite-card';
  card.className = 'surface surface--info surface--exoplanet';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', 'satellite-card-name');
  card.hidden = true;

  const header = document.createElement('header');
  header.className = 'bi-header';
  const heading = document.createElement('div');
  heading.className = 'bi-heading';
  const name = document.createElement('h2');
  name.className = 'bi-name';
  name.id = 'satellite-card-name';
  const subtitle = document.createElement('p');
  subtitle.className = 'bi-subtitle';
  heading.append(name, subtitle);
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'bi-close surface-close';
  closeButton.innerHTML =
    '<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  header.append(heading, closeButton);

  const body = document.createElement('div');
  body.className = 'surface-body exo-body';
  // Une zone qui défile doit s'atteindre au clavier (axe : scrollable-region-focusable), et se nommer.
  body.tabIndex = 0;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-labelledby', 'satellite-card-name');
  const status = document.createElement('p');
  status.className = 'exo-source sat-status';
  status.setAttribute('role', 'status');
  const live = document.createElement('dl');
  live.className = 'exo-facts sat-live';
  const facts = document.createElement('dl');
  facts.className = 'exo-facts';
  const followButton = document.createElement('button');
  followButton.type = 'button';
  followButton.className = 'settings-button';
  followButton.id = 'satellite-card-follow';
  const pathNote = document.createElement('p');
  pathNote.className = 'exo-source sat-path-note';
  const inspect = document.createElement('button');
  inspect.type = 'button';
  inspect.className = 'settings-button';
  inspect.id = 'satellite-card-inspect';
  const approach = document.createElement('button');
  approach.type = 'button';
  approach.className = 'settings-button';
  approach.id = 'satellite-card-approach';
  const model = document.createElement('p');
  model.className = 'exo-source';
  const source = document.createElement('p');
  source.className = 'exo-source';
  body.append(
    status,
    live,
    facts,
    followButton,
    pathNote,
    inspect,
    approach,
    model,
    source
  );
  card.append(header, body);
  document.body.append(card);

  // « Approcher » : bouton en Explo, phrase qui dit pourquoi il manque en Éducatif (relue à chaque tick de la fiche).
  let approachWanted = false;
  let modelBase = '';
  let exploShown: boolean | null = null;
  // La phrase PEINTE : sans elle, passer d'un satellite à un autre gardait la note du précédent (même régime, texte
  // déjà posé). Défaut trouvé en jouant Hubble puis Aqua (GAL-OBJECT-COVERAGE-001), présent depuis l'ISS et « sans modèle ».
  let paintedBase: string | null = null;
  /** Le visiteur a demandé l'échelle vraie depuis la fiche : l'approche de CE satellite part quand elle est établie. */
  let approachAfterExplo: number | null = null;
  function syncApproach(): void {
    const explo = follow.explo?.() ?? true;
    if (approachAfterExplo !== null && explo) {
      const id = approachAfterExplo;
      approachAfterExplo = null;
      if (current === id) follow.approach?.(id);
    }
    // Éducatif : le bouton propose le passage en Exploration (geste du visiteur) au lieu de disparaître.
    const canAskExplo = !explo && !!follow.requestExplo;
    approach.textContent = t(
      canAskExplo ? 'craft.presence.goExplo' : 'craft.approach'
    );
    if (explo === exploShown && paintedBase === modelBase && model.textContent)
      return;
    exploShown = explo;
    paintedBase = modelBase;
    approach.hidden = !approachWanted || (!explo && !canAskExplo);
    model.textContent =
      approachWanted && !explo
        ? `${modelBase} ${t('craft.approachNeedsExplo')}`
        : modelBase;
  }

  /** Les lignes qui ne changent que d'objet ou de langue : identité, orbite, validité. */
  function renderStatic(data: SatelliteInfo): void {
    const e = data.elements;
    const s: OrbitSummary = orbitSummary(e);
    const unknown = t('sat.unknown');
    const window_ = validityWindow(data.epochMs);
    name.textContent = e.name;
    subtitle.textContent = [
      t('sat.kind'),
      e.group ? t(`sat.group.${e.group}`) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    closeButton.setAttribute('aria-label', t('surface.close'));
    facts.replaceChildren(
      ...fact(t('sat.norad'), String(e.id)),
      ...fact(t('sat.designator'), e.designator ?? unknown),
      ...fact(
        t('sat.period'),
        t('sat.minutes', { n: format(s.periodMinutes, 2) })
      ),
      ...fact(
        t('sat.altitudes'),
        t('sat.altitudesValue', {
          perigee: format(s.perigeeKm, 0),
          apogee: format(s.apogeeKm, 0),
        })
      ),
      ...fact(t('sat.inclination'), `${format(s.inclinationDeg, 2)}°`),
      ...fact(t('sat.eccentricity'), format(s.eccentricity, 5)),
      ...fact(
        t('sat.epoch'),
        `${instant(new Date(data.epochMs).toISOString())} UTC`
      ),
      ...fact(
        t('sat.validity'),
        t('sat.validityValue', {
          from: day(window_.fromMs),
          to: day(window_.toMs),
        })
      )
    );
    const craft = openCraft ? craftSatelliteByNorad(e.id) : null;
    inspect.hidden = !craft;
    inspect.textContent = t('craft.button');
    approachWanted = !!craft && !!follow.approach;
    modelBase = craft ? t(craft.noteKey) : t('sat.model.none');
    approach.textContent = t('craft.approach');
    syncApproach();
    source.textContent = t('sat.source', { date: instant(data.fetchedAt) });
  }

  /** Les lignes vivantes : altitude, vitesse, point survolé, et l'état à la date de la scène. */
  function renderLive(data: SatelliteInfo): void {
    const n = data.now;
    status.textContent = data.valid ? '' : t('sat.outside');
    status.hidden = data.valid;
    live.replaceChildren(
      ...(n
        ? [
            ...fact(
              t('sat.altitude'),
              t('sat.km', { n: format(n.altitudeKm, 0) })
            ),
            ...fact(
              t('sat.speed'),
              t('sat.kmPerS', { n: format(n.speedKmS, 2) })
            ),
            ...fact(
              t('sat.over'),
              `${degrees(n.latitudeDeg, 'N', 'S')}, ${degrees(n.longitudeDeg, 'E', 'W')}`
            ),
          ]
        : [])
    );
    live.hidden = !n;
    // Le suivi : possible tant qu'une position SGP4 existe ; un suivi déjà en cours reste arrêtable à tout moment.
    const following = follow.active() === current;
    followButton.textContent = following ? t('sat.unfollow') : t('sat.follow');
    followButton.setAttribute('aria-pressed', String(following));
    followButton.disabled = !following && !n;
    // La trace est dessinée pour l'objet choisi tant que ses éléments valent : la fiche dit ce qu'elle est.
    pathNote.textContent = n
      ? `${t('sat.path')}${data.pathTruncated ? ` ${t('sat.pathTruncated')}` : ''}`
      : '';
    pathNote.hidden = !n;
  }

  function render(): void {
    if (current === null) return;
    const data = info(current);
    if (!data) {
      close();
      return;
    }
    renderedKey = `${current}:${getLocale()}`;
    renderStatic(data);
    renderLive(data);
  }

  function close(): void {
    if (card.hidden) return;
    card.hidden = true;
    current = null;
    renderedKey = '';
    onSelect(null);
    syncSurfaceFocus(false, card, opener);
    opener = null;
  }

  function open(id: number, openerHint?: HTMLElement | null): void {
    if (!card.hidden && current === id) return;
    opener =
      openerHint ??
      (document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : canvas);
    current = id;
    onSelect(id);
    render();
    if (current === null) return;
    coordinator.requestOpen('satellite-card');
    card.hidden = false;
    syncSurfaceFocus(true, card, opener);
    const data = info(id);
    if (data)
      getAnnouncer().announce(t('sat.opened', { name: data.elements.name }));
    // CHOISIR UN SATELLITE À MODÈLE, C'EST VOULOIR LE VOIR (GAL-SPACECRAFT-TARGET-EXCELLENCE-001, comme pour une
    // sonde) : en Explo, la caméra suit l'objet puis vole jusqu'à son modèle. Un seul satellite à la fois (celui
    // qu'on vient de choisir : les autres ne chargent rien) ; en Éducatif la fiche garde sa phrase, et une visite
    // guidée garde son cadrage.
    if (
      craftSatelliteByNorad(id) &&
      follow.approach &&
      (follow.explo?.() ?? true) &&
      document.documentElement.dataset['tour'] !== 'on'
    )
      follow.approach(id);
  }

  coordinator.register('satellite-card', () => {
    if (!card.hidden) {
      card.hidden = true;
      current = null;
      renderedKey = '';
      opener = null;
      onSelect(null);
    }
  });
  closeButton.addEventListener('click', close);
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  });
  followButton.addEventListener('click', () => {
    if (current === null) return;
    if (follow.active() === current) follow.stop();
    else follow.start(current);
    const data = info(current);
    if (data) renderLive(data);
  });
  inspect.addEventListener('click', () => {
    const model = current === null ? null : craftSatelliteByNorad(current);
    const craft = model ? craftModelFor(model.target) : null;
    if (craft) openCraft?.(craft.id, inspect);
  });
  approach.addEventListener('click', () => {
    if (current !== null && craftSatelliteByNorad(current)) {
      if (!(follow.explo?.() ?? true) && follow.requestExplo) {
        approachAfterExplo = current;
        follow.requestExplo();
      } else follow.approach?.(current);
    }
    const data = current === null ? null : info(current);
    if (data) renderLive(data);
  });
  onLocaleChange(() => {
    void loadDeferredMessages().then(() => {
      renderedKey = '';
      render();
    });
  });

  let last = 0;
  return {
    open,
    close,
    tick() {
      if (card.hidden || current === null) return;
      const at = performance.now();
      if (at - last < 500) return;
      last = at;
      const data = info(current);
      if (!data) return close();
      if (renderedKey !== `${current}:${getLocale()}`) renderStatic(data);
      else syncApproach();
      renderLive(data);
    },
    refresh() {
      if (card.hidden || current === null) return;
      const data = info(current);
      if (data) renderLive(data);
    },
    get selected(): number | null {
      return current;
    },
  };
}
