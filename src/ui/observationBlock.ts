/**
 * LE BLOC « POURSUIVRE L'OBSERVATION » DE LA FICHE (GAL-OBSERVATION-001). Dans le morceau des blocs de fiche :
 * il n'agit pas avant qu'une fiche existe.
 *
 * Depuis le corps ou la sonde montrés, les expériences de Galaxy qui le concernent RÉELLEMENT : visites qui le
 * rejoignent, sondes qui l'ont survolé ou orbité (à la date mesurée), inspection 3D d'un engin, prochain
 * événement, satellites de la Terre, voisinage solaire depuis le Soleil. Les relations sont DÉRIVÉES
 * (`core/observationLinks`) ; chaque action passe par une commande qui existe déjà (sélection partagée, lecteur
 * de visites, inspection, couches), jamais par un chemin à elle.
 *
 * Le RETOUR : une action qui change la date ou le corps garde ce qu'on regardait (corps, date, mode) et propose
 * d'y revenir. Choisir un autre corps ajoute de plus une entrée d'historique (le permalien), donc le bouton
 * Retour du navigateur ramène aussi au corps d'avant.
 */
import './observationBlock.css';
import tourCatalogue from 'virtual:tour-catalogue';

import {
  EVENT_FOCUS_BODIES,
  eventFocusBody,
  findUpcomingAstronomicalEvents,
} from '@/core/astronomicalEvents';
import { formatIsoDay } from '@/core/dateText';
import { ROVER_BODY, type RoverName } from '@/core/roverRoutes';
import { createStaleGuard } from '@/core/staleGuard';
import {
  bodyLinks,
  probeLinks,
  seenRadii,
  type ObservationData,
  type ObservationLink,
} from '@/core/observationLinks';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import { landingSitesOf } from '@/config/landingSites';
import { knownCraft } from '@/config/lateWorlds';
import {
  ensureWorlds,
  perCatalogue,
  worldReady,
} from '@/config/worldsOnDemand';
import { craftModelById, CRAFT_MODELS } from '@/config/craftModels';
import { CAMERA_SETTINGS } from '@/config/engine';
import { SEEN_FROM_PROBE, seenSideDay, seenSidePass } from '@/config/seenSide';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import type { PublicAPI } from '@/SolarSystemApp';
import { SMALL_BODY_KINDS } from '@/types';
import type { BodyInfoPanel } from './bodyInfo';
import type { CraftOpener } from './craftAccess';
import { getAnnouncer } from './announcer';
import { eventLabel } from './eventLabel';
import type { ObservationActions } from './observationAccess';
import { waitForMorning } from './placeDaylight';
import { loadSearchIndex } from './searchIndexLoader';

const MS_PER_DAY = 86_400_000;
const PROBES: ReadonlySet<string> = new Set(knownCraft().map((m) => m.name));
const PHASES = perCatalogue(() =>
  Object.fromEntries(
    knownCraft().map((m) => [
      m.name,
      m.satelliteOf.map((phase) => ({
        ...phase,
        // Une planète ou un petit corps ; la Lune (LRO, Danuri), portée par la Terre, n'est pas au premier niveau du catalogue.
        proof: SMALL_BODY_KINDS.has(
          CELESTIAL_CONFIG.bodies[phase.body]?.kind ?? 'moon'
        ),
      })),
    ])
  )
);
const bodies = perCatalogue(
  () => new Map(allBodies(CELESTIAL_CONFIG).map((b) => [b.name, b]))
);
const CRAFT = CRAFT_MODELS.map((m) => ({ id: m.id, targets: m.targets }));

const day = (iso: string): string =>
  formatIsoDay(iso.slice(0, 10), getLocale(), intlLocale());

interface Snapshot {
  body: string;
  atMs: number;
  mode: 'educ' | 'explo';
}

export function setupObservationBlock(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel,
  openCraft: CraftOpener,
  actions: ObservationActions
): void {
  const panel = document.getElementById('body-info');
  const anchor = panel?.querySelector('.bi-missions');
  if (!panel || !anchor) return;
  const om = api.orbitalMechanics;

  const box = document.createElement('details');
  box.className = 'bi-observe';
  box.open = true;
  box.hidden = true;
  const summary = document.createElement('summary');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'bi-observe-back';
  back.id = 'observe-back';
  back.hidden = true;
  const list = document.createElement('ul');
  list.className = 'bi-observe-list';
  const note = document.createElement('p');
  note.className = 'bi-observe-note';
  box.append(summary, back, list, note);
  anchor.before(box);

  let index: Awaited<ReturnType<typeof loadSearchIndex>> = null;
  let shown: string | null = null;
  let snapshot: Snapshot | null = null;

  const data = (body: string): ObservationData => ({
    index,
    tours: tourCatalogue,
    craft: CRAFT,
    phases: PHASES(),
    nextEvent: nextEventFor(body),
    seen: seenOf(body),
    shots: SEEN_FROM_PROBE.get(body) ?? null,
  });

  const seenOf = (body: string): ObservationData['seen'] => {
    const day = seenSideDay(body);
    return day
      ? {
          day,
          parent: bodies().get(body)?.parentName ?? null,
          at: seenSidePass(body),
        }
      : null;
  };

  /**
   * Le prochain événement recadré sur ce corps, sur la fenêtre du panneau des événements (730 jours). Calculé
   * SEULEMENT pour un corps qu'un événement peut recadrer (`EVENT_FOCUS_BODIES`), et gardé tant qu'il reste
   * exact : si la date de la scène est dans [instant du calcul, date de l'événement[, aucun autre événement de
   * ce corps ne peut s'intercaler (il aurait été trouvé), donc la réponse ne change pas. Hors de cet intervalle
   * (date reculée, événement passé), on recalcule ; « aucun événement » se recalcule au-delà d'un jour d'écart.
   */
  const nextEventFor = (body: string): { at: string; kind: string } | null => {
    if (!EVENT_FOCUS_BODIES.has(body)) {
      eventCache = null;
      return null;
    }
    if (!eventValid(body)) {
      const fromMs = om.simulationDate.getTime();
      const started = performance.now();
      const event =
        findUpcomingAstronomicalEvents(new Date(fromMs), {
          count: Number.MAX_SAFE_INTEGER,
        }).find((e) => eventFocusBody(e) === body) ?? null;
      eventCostMs = performance.now() - started;
      eventCache = { body, fromMs, event };
    }
    const event = eventCache!.event;
    return event ? { at: event.date.toISOString(), kind: event.kind } : null;
  };
  let eventCache: {
    body: string;
    fromMs: number;
    event: ReturnType<typeof findUpcomingAstronomicalEvents>[number] | null;
  } | null = null;
  /** Durée du dernier calcul, publiée sur le bloc (`data-event-cost-ms`) pour la mesure. */
  let eventCostMs = 0;
  const eventValid = (body: string): boolean => {
    if (!eventCache || eventCache.body !== body) return false;
    const now = om.simulationDate.getTime();
    if (!eventCache.event)
      return Math.abs(now - eventCache.fromMs) < MS_PER_DAY;
    return now >= eventCache.fromMs && now < eventCache.event.date.getTime();
  };

  /** Garde ce qu'on regardait, puis amène la scène à `atIso` (s'il y en a un). */
  const leave = (atIso: string | null): void => {
    if (shown)
      snapshot = {
        body: shown,
        atMs: om.simulationDate.getTime(),
        mode: actions.getMode(),
      };
    if (atIso)
      om.addTimeOffset(
        (Date.parse(atIso) - om.simulationDate.getTime()) / MS_PER_DAY
      );
    // Le retour s'offre TOUT DE SUITE, même quand seul le temps a changé (le corps, lui, n'a pas bougé et
    // ne redéclenche pas de rendu).
    renderBack();
  };

  /**
   * Le côté qu'une sonde a photographié : la date de son passage, lecture figée, puis la caméra du côté du Soleil, ou de la
   * sonde (`from`) quand la scène sait tourner le corps comme il l'était à cet instant. L'ordre
   * compte : la direction du Soleil n'est la bonne qu'une fois la date APPLIQUÉE (un saut attend ses octets) et le vol fini.
   * Abandonné si le visiteur part ailleurs, revient, ou choisit un autre corps entre-temps.
   */
  const guard = createStaleGuard();
  const showSeenSide = (body: string, atIso: string, from = 'sun'): void => {
    const camera = api.cameraSystem;
    // La sonde d'où l'on regarde n'est peut-être pas encore là : elle d'abord, puisque le saut de date demande SES positions aussi.
    if (from !== 'sun' && !worldReady(from)) {
      const waiting = guard.issue();
      void ensureWorlds([from]).then((ready) => {
        if (guard.isCurrent(waiting) && actions.getSelectedBody() === body)
          showSeenSide(body, atIso, ready ? from : 'sun');
      });
      return;
    }
    actions.pause();
    leave(atIso);
    getAnnouncer().announce(t('a11y.dateChanged', { date: day(atIso) }));
    const token = guard.issue();
    let flying = false;
    const off = api.animationSystem.onFrame(() => {
      if (!guard.isCurrent(token) || actions.getSelectedBody() !== body)
        return off();
      if (om.pendingJumpDate !== null) return;
      if (!flying) {
        flying = true;
        actions.setMode('explo');
        actions.selectBody(body);
        actions.sync();
        return;
      }
      // Le passage d'Éduc à Explo glisse : la distance se pose une fois l'échelle atteinte.
      if (camera.isFlying || om.scaleMorph < 0.999) return;
      off();
      camera.viewFromBody(from);
      // Le champ de repos, pas celui du zoom optique : ce que le visiteur a grossi reste grossi.
      const { focusFov } = CAMERA_SETTINGS;
      const extent = bodies().get(body)?.config.model?.extentRatio ?? 1;
      camera.viewAtRadii(
        body,
        seenRadii(extent, focusFov, camera.camera.aspect)
      );
    });
  };

  /**
   * La route d'un rover, depuis la fiche de son voyage : Mars, à une date où il a roulé (aujourd'hui, si la scène est avant son
   * atterrissage) et où il fait jour là-bas, puis la route une fois la caméra arrivée.
   */
  const showRoute = (rover: RoverName): void => {
    const site = landingSitesOf(ROVER_BODY).find((s) => s.name === rover);
    if (!site) return;
    const now = om.simulationDate.getTime();
    const landed = now > Date.parse(site.date) + 2 * MS_PER_DAY;
    leave(landed ? null : new Date().toISOString());
    actions.setMode('explo');
    actions.selectBody(ROVER_BODY);
    actions.sync();
    const token = guard.issue();
    // Après un saut, Mars ne tourne qu'aux images suivantes : le jour ne s'y lit pas tout de suite.
    let settling = 0;
    const off = api.animationSystem.onFrame(() => {
      if (!guard.isCurrent(token) || actions.getSelectedBody() !== ROVER_BODY)
        return off();
      if (settling-- > 0) return;
      if (om.pendingJumpDate !== null || !worldReady(ROVER_BODY)) return;
      if (api.cameraSystem.isFlying || om.scaleMorph < 0.999) return;
      const wait = waitForMorning(api, ROVER_BODY, site.lat, site.lon);
      if (wait) {
        settling = 10;
        return om.addTimeOffset(wait);
      }
      off();
      void actions.showRoute(rover);
    });
  };

  const button = (
    text: string,
    run: () => void,
    kind: string
  ): HTMLLIElement => {
    const item = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bi-observe-action';
    b.dataset['kind'] = kind;
    b.textContent = text;
    b.addEventListener('click', run);
    item.append(b);
    return item;
  };

  const relationText = (
    link: Extract<ObservationLink, { kind: 'probe' }>
  ): string => {
    const probe = bodyDisplayName(link.probe);
    if (link.relation === 'mission')
      return link.at
        ? t('obs.missionFrom', { probe, date: day(link.at) })
        : t('obs.mission', { probe });
    return t(`obs.${link.relation}`, { probe, date: day(link.at ?? '') });
  };

  const bodyText = (
    link: Extract<ObservationLink, { kind: 'body' }>
  ): string => {
    const body = bodyDisplayName(link.body);
    const key =
      link.relation === 'orbit'
        ? 'obs.bodyOrbit'
        : link.relation === 'contact'
          ? 'obs.bodyContact'
          : link.relation === 'flyby'
            ? 'obs.bodyFlyby'
            : link.at
              ? 'obs.bodyMissionFrom'
              : 'obs.bodyMission';
    return t(key, { body, date: link.at ? day(link.at) : '' });
  };

  const items = (current: string): HTMLLIElement[] => {
    const isProbe = PROBES.has(current);
    const links = isProbe
      ? probeLinks(current, data(current))
      : bodyLinks(current, data(current));
    const out: HTMLLIElement[] = [];
    for (const link of links) {
      switch (link.kind) {
        case 'seen':
          out.push(
            button(
              link.probe
                ? t('obs.seenFrom', {
                    probe: bodyDisplayName(link.probe),
                    date: day(link.at),
                  })
                : t('obs.seen', { date: day(link.at) }),
              () => showSeenSide(current, link.at, link.probe),
              'seen'
            )
          );
          break;
        case 'tour': {
          const entry = tourCatalogue.find((e) => e.id === link.tour);
          if (!entry) break;
          const title = entry.title[getLocale()];
          const text = link.place
            ? t('obs.tourPlace', { title, place: link.place })
            : t('obs.tour', { title });
          out.push(
            button(
              text,
              () => {
                void actions.startTour(link.tour);
              },
              'tour'
            )
          );
          break;
        }
        case 'probe':
          // La sonde à la date de la preuve, en Explo, où elle est dessinée à sa vraie place.
          out.push(
            button(
              relationText(link),
              () => {
                leave(link.at);
                actions.setMode('explo');
                actions.selectBody(link.probe);
                actions.sync();
              },
              'probe'
            )
          );
          if (link.model && craftModelById(link.model))
            out.push(
              button(
                t('obs.inspect', { probe: bodyDisplayName(link.probe) }),
                () => openCraft(link.model!, list),
                'inspect'
              )
            );
          break;
        case 'body':
          // Depuis la sonde : la scène à la date de la rencontre, la sonde gardée (le corps est à côté).
          out.push(
            button(
              bodyText(link),
              () => {
                leave(link.at);
                if (link.at) actions.setMode('explo');
                else actions.selectBody(link.body);
                actions.sync();
              },
              'body'
            )
          );
          break;
        case 'events': {
          const event = eventCache?.event;
          if (!event) break;
          out.push(
            button(
              t('obs.event', {
                event: eventLabel(event),
                date: day(link.nextAt),
              }),
              () => {
                // Les garanties du panneau des événements : la lecture figée sur l'instant exact (sinon
                // l'horloge le dépasse aussitôt), la date annoncée, puis le corps observé.
                actions.pause();
                leave(event.date.toISOString());
                getAnnouncer().announce(
                  t('a11y.dateChanged', { date: day(link.nextAt) })
                );
                actions.selectBody(eventFocusBody(event));
                actions.sync();
              },
              'event'
            )
          );
          out[out.length - 1]!.querySelector('button')!.dataset['at'] =
            link.nextAt;
          break;
        }
        case 'satellites':
          out.push(
            button(
              t('obs.satellites'),
              () => actions.showSatellites(),
              'satellites'
            )
          );
          break;
        case 'route':
          out.push(
            button(t('obs.route'), () => showRoute(link.rover), 'route')
          );
          break;
        case 'neighbourhood':
          out.push(
            button(
              t('obs.neighbourhood'),
              () => actions.openNeighbourhood(),
              'neighbourhood'
            )
          );
          break;
      }
    }
    return out;
  };

  function renderBack(): void {
    back.hidden = !snapshot;
    if (snapshot)
      back.textContent = t('obs.back', {
        body: bodyDisplayName(snapshot.body),
        date: day(new Date(snapshot.atMs).toISOString()),
      });
  }

  back.addEventListener('click', () => {
    const was = snapshot;
    if (!was) return;
    guard.invalidate();
    snapshot = null;
    om.addTimeOffset((was.atMs - om.simulationDate.getTime()) / MS_PER_DAY);
    actions.setMode(was.mode);
    actions.selectBody(was.body);
    actions.sync();
    renderBack();
  });

  const render = (current: string | null): void => {
    shown = current;
    if (!current) {
      box.hidden = true;
      return;
    }
    summary.textContent = t('obs.label');
    // Un nouveau rendu ne vole pas le focus : la même ligne le reprend si elle existe encore.
    const focused = [...list.querySelectorAll('button')].indexOf(
      document.activeElement as HTMLButtonElement
    );
    const rows = items(current);
    list.replaceChildren(...rows);
    const buttons = list.querySelectorAll('button');
    if (focused >= 0) buttons[Math.min(focused, buttons.length - 1)]?.focus();
    box.dataset['eventCostMs'] = String(Math.round(eventCostMs * 10) / 10);
    note.textContent = t('obs.note');
    renderBack();
    box.hidden = rows.length === 0 && !snapshot;
  };

  // L'index (sondes ↔ corps) arrive à part ; le bloc se rend sans lui puis se complète.
  void loadSearchIndex().then((file) => {
    index = file;
    render(shown);
  });

  let last = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - last < 500) return;
    last = at;
    const current = bodyInfo.currentBody();
    // Même corps mais date changée (curseur, horloge, saut) : seul l'événement peut devenir faux, et on ne
    // recalcule que lorsqu'il l'est (cadence de 500 ms, jamais à chaque image).
    if (
      current !== shown ||
      (current !== null && eventCache?.body === current && !eventValid(current))
    )
      render(current);
  });
  onLocaleChange(() => render(shown));
}
