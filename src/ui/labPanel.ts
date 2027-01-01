/**
 * LE LABORATOIRE SCIENTIFIQUE (GAL-SCIENCE-LAB-001) : la coque. Un panneau, des onglets, un choix de mondes
 * commun aux expériences qui comparent, et l'expérience montée dans son corps. Tout ce fichier est un
 * morceau DIFFÉRÉ (`ui/labLauncher` l'importe au premier clic) ; chaque expérience en est un autre.
 *
 * Contrats, un point par risque :
 *   - LA SCÈNE EST INTACTE : le panneau LIT la date et les positions (`LabContext`), n'écrit ni l'horloge, ni
 *     la vitesse, ni la caméra, ni le corps suivi. Une expérience qui anime (chute, orbites) a sa propre
 *     horloge, arrêtée à la fermeture. Les boucles d'animation et les écouteurs sont LIBÉRÉS à chaque
 *     changement d'expérience et à la fermeture (`LabInstance.dispose`) ;
 *   - UNE SEULE SURFACE : le coordinateur ferme la fiche, les réglages ou les événements à l'ouverture, et
 *     ferme le laboratoire quand une autre s'ouvre (« Montrer dans la scène » ouvre la fiche du corps) ;
 *   - le focus va à l'onglet actif à l'ouverture et revient à ce qui avait le focus à la fermeture, Échap
 *     ferme, les onglets se parcourent aux flèches (patron WAI-ARIA des onglets) ;
 *   - un chargement d'expérience qui échoue est DIT, et le clic sur l'onglet réessaie ; une réponse tardive
 *     d'un chargement abandonné est ignorée (jeton).
 */
import './lab.css';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import tourCatalogue from 'virtual:tour-catalogue';
import { activityPath, toursForWorlds } from '@/core/labLinks';
import { onUnitSystemChange } from '@/core/units';
import { getLocale, onLocaleChange, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';
import { getAnnouncer } from './announcer';
import {
  catalogueOrder,
  EXPERIMENTS,
  groupOfKind,
  type ExperimentDef,
  type ExperimentId,
} from './labExperiments';
import {
  createBodyPicker,
  el,
  type BodyPicker,
  type LabContext,
  type LabInstance,
} from './labShared';
import type { SkyPlace } from './labSkyView';
import type { TransitPlanet } from '@/config/sunTransits';
import type { OverlayCoordinator } from './overlayCoordinator';

export interface LabRequest {
  experiment?: ExperimentId;
  /** Un monde à mettre dans la comparaison (depuis sa fiche). */
  body?: string;
  /** Un lieu de ce monde, pour l'expérience du ciel. */
  place?: SkyPlace;
  /** La planète dont on veut voir les passages devant le Soleil. */
  transits?: TransitPlanet;
}

export interface LabPanel {
  open(request?: LabRequest): void;
  close(): void;
  isOpen(): boolean;
}

export interface LabDeps {
  om: LabContext['om'];
  coordinator: OverlayCoordinator;
  showBody(name: string): void;
  /** Lance une visite guidée par le lecteur de visites (chargé à la demande). */
  startTour(id: string): void;
}

export function setupLab(deps: LabDeps): LabPanel {
  const { om, coordinator, showBody, startTour } = deps;
  const catalogue = perCatalogue(
    () => new Map(allBodies(CELESTIAL_CONFIG).map((b) => [b.name, b]))
  );

  let place: SkyPlace | undefined;
  let transits: TransitPlanet | undefined;
  const ctx: LabContext = {
    get place() {
      return place;
    },
    get transits() {
      return transits;
    },
    om,
    config: (name) => catalogue().get(name)?.config,
    parentOf: (name) => catalogue().get(name)?.parentName ?? null,
    showBody,
    refreshFollow: () => renderFollow(),
  };

  const trigger = document.getElementById('lab-trigger');

  const panel = el('div', 'surface surface--lab');
  panel.id = 'science-lab';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'science-lab-title');

  const header = el('header', 'surface-header');
  const title = el('h2', 'surface-title');
  title.id = 'science-lab-title';
  const closeButton = el('button', 'surface-close');
  closeButton.type = 'button';
  closeButton.innerHTML =
    '<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  header.append(title, closeButton);

  const tabs = el('div', 'lab-tabs');
  tabs.setAttribute('role', 'tablist');
  const blurb = el('p', 'lab-blurb');
  const body = el('div', 'surface-body lab-body');
  const pickerHost = el('div', 'lab-picker-host');
  const experimentHost = el('div', 'lab-experiment');
  experimentHost.id = 'lab-experiment';
  experimentHost.setAttribute('role', 'tabpanel');
  const sceneNote = el('p', 'lab-scene-note');
  // Poursuivre : les visites qui rejoignent les mondes montrés (GAL-PRODUCT-COHERENCE-001).
  const followHost = el('div', 'lab-follow');
  body.append(blurb, pickerHost, experimentHost, followHost, sceneNote);
  panel.append(header, tabs, body);
  document.body.append(panel);

  const tabButtons = new Map<ExperimentId, HTMLButtonElement>();
  for (const def of EXPERIMENTS) {
    const button = el('button', 'lab-tab');
    button.type = 'button';
    button.id = `lab-tab-${def.id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'lab-experiment');
    button.addEventListener('click', () => select(def.id));
    tabs.append(button);
    tabButtons.set(def.id, button);
  }
  tabs.addEventListener('keydown', (event) => {
    const ids = EXPERIMENTS.map((d) => d.id);
    const at = ids.indexOf(current);
    let next = -1;
    if (event.key === 'ArrowRight') next = (at + 1) % ids.length;
    else if (event.key === 'ArrowLeft')
      next = (at - 1 + ids.length) % ids.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ids.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const id = ids[next] as ExperimentId;
    select(id);
    tabButtons.get(id)?.focus();
  });

  let current: ExperimentId = 'gravity';
  let opened = false;
  let instance: LabInstance | null = null;
  let picker: BodyPicker | null = null;
  let pickerFor: ExperimentId | null = null;
  /** Les mondes choisis, communs à la gravité et aux échelles. */
  let bodies: string[] = [];
  let loadToken = 0;
  let opener: HTMLElement | null = null;

  const definition = (id: ExperimentId): ExperimentDef =>
    EXPERIMENTS.find((d) => d.id === id) as ExperimentDef;

  const releaseInstance = (): void => {
    instance?.dispose();
    instance = null;
    experimentHost.replaceChildren();
  };

  const renderChrome = (): void => {
    title.textContent = t('lab.title');
    closeButton.setAttribute('aria-label', t('lab.close'));
    trigger?.setAttribute('aria-label', t('lab.open'));
    trigger?.setAttribute('title', t('lab.open'));
    tabs.setAttribute('aria-label', t('lab.tablist'));
    sceneNote.textContent = t('lab.sceneKept');
    for (const def of EXPERIMENTS) {
      const button = tabButtons.get(def.id) as HTMLButtonElement;
      button.textContent = t(def.titleKey);
      const active = def.id === current;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    }
    blurb.textContent = t(definition(current).blurbKey);
    experimentHost.setAttribute('aria-labelledby', `lab-tab-${current}`);
    panel.dataset['labExperiment'] = current;
    renderFollow();
  };

  /** Les visites qui rejoignent les mondes montrés : dérivées du catalogue des visites, jamais d'une liste à part. */
  function renderFollow(): void {
    const def = definition(current);
    const worlds =
      instance?.worlds?.() ?? (def.picker ? bodies : (def.fixedWorlds ?? []));
    const ids = toursForWorlds(tourCatalogue, worlds);
    followHost.hidden = ids.length === 0 && !def.activity;
    if (followHost.hidden) {
      followHost.replaceChildren();
      return;
    }
    const heading = el('h3', 'lab-heading');
    heading.textContent = t('lab.follow');
    const list = el('div', 'lab-follow-list');
    for (const id of ids) {
      const entry = tourCatalogue.find((tour) => tour.id === id);
      if (!entry) continue;
      const button = el('button', 'settings-button lab-follow-tour');
      button.type = 'button';
      button.textContent = entry.title[getLocale()];
      button.addEventListener('click', () => startTour(id));
      list.append(button);
    }
    // La fiche imprimable de classe qui prolonge l'expérience (page générée, ouverte dans un nouvel onglet).
    if (def.activity) {
      const link = el('a', 'settings-button lab-follow-activity');
      link.href = activityPath(def.activity, getLocale());
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = t('lab.follow.activity');
      list.append(link);
    }
    followHost.replaceChildren(heading, list);
  }

  /** Prépare le choix de mondes de l'expérience (un seul sélecteur par expérience qui en a un). */
  const preparePicker = (def: ExperimentDef): void => {
    const spec = def.picker;
    pickerHost.replaceChildren();
    picker = null;
    pickerFor = null;
    pickerHost.hidden = spec === null;
    if (!spec) return;
    const eligible = catalogueOrder()
      .filter(({ cfg }) => spec.eligible(cfg))
      .map(({ name }) => name);
    const kept = bodies.filter((name) => eligible.includes(name));
    // Une comparaison d'un seul monde n'apprend rien : sous deux mondes, on complète avec les choix par
    // défaut de l'expérience (jusqu'à trois), sans jamais retirer ce que la personne a choisi.
    const filled = [...kept];
    if (filled.length < 2)
      for (const name of spec.defaults)
        if (
          eligible.includes(name) &&
          !filled.includes(name) &&
          filled.length < 3
        )
          filled.push(name);
    bodies = filled.slice(0, spec.max);
    picker = createBodyPicker({
      eligible,
      min: spec.min,
      max: spec.max,
      groupOf: (name) =>
        groupOfKind(catalogue().get(name)?.config.kind ?? 'planet'),
      onChange: (names) => {
        bodies = [...names];
        instance?.setBodies(bodies);
        renderFollow();
        getAnnouncer().announce(
          names.map((n) => bodyDisplayName(n)).join(', '),
          'lab-bodies'
        );
      },
    });
    picker.set(bodies);
    pickerHost.append(picker.element);
    pickerFor = def.id;
  };

  /** Monte l'expérience `id` : libère la précédente, prépare le choix de mondes, charge puis monte. */
  const show = (id: ExperimentId): void => {
    const def = definition(id);
    current = id;
    releaseInstance();
    if (pickerFor !== id) preparePicker(def);
    renderChrome();
    const token = ++loadToken;
    experimentHost.textContent = t('lab.loading');
    experimentHost.setAttribute('aria-busy', 'true');
    void def
      .load()
      .then((module) => {
        if (token !== loadToken || !opened) return;
        experimentHost.replaceChildren();
        experimentHost.removeAttribute('aria-busy');
        instance = module.mount(experimentHost, ctx, bodies);
        // L'expérience peut montrer d'autres mondes que ceux du panneau : les visites proposées les suivent.
        renderFollow();
      })
      .catch(() => {
        if (token !== loadToken) return;
        experimentHost.removeAttribute('aria-busy');
        experimentHost.textContent = t('lab.loadFailed');
        getAnnouncer().announce(t('lab.loadFailed'));
      });
  };

  /** Un clic sur l'onglet actif réessaie un chargement tombé, sinon ne remonte rien. */
  const select = (id: ExperimentId): void => {
    if (id === current && instance !== null) return;
    show(id);
  };

  const closePanel = (): void => {
    if (!opened) return;
    opened = false;
    loadToken++;
    const hadFocus = panel.contains(document.activeElement);
    releaseInstance();
    panel.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    if (hadFocus) (opener ?? trigger)?.focus();
    opener = null;
  };
  coordinator.register('lab', closePanel);

  const open = (request: LabRequest = {}): void => {
    if (!opened) {
      const active = document.activeElement;
      opener = active instanceof HTMLElement ? active : trigger;
    }
    if (request.body) {
      const next = [request.body, ...bodies.filter((n) => n !== request.body)];
      bodies = next;
    }
    place = request.place;
    transits = request.transits;
    const wanted = request.experiment ?? current;
    coordinator.requestOpen('lab');
    opened = true;
    panel.hidden = false;
    trigger?.setAttribute('aria-expanded', 'true');
    // Un monde demandé depuis une fiche entre dans la comparaison s'il y est éligible ; sinon l'expérience
    // garde ses choix et ne le prend pas. Le sélecteur est reconstruit pour le relire.
    pickerFor = null;
    show(wanted);
    getAnnouncer().announce(
      t('lab.opened', { experiment: t(definition(wanted).titleKey) })
    );
    tabButtons.get(wanted)?.focus();
  };

  trigger?.addEventListener('click', () => {
    if (opened) closePanel();
    else open();
  });
  closeButton.addEventListener('click', closePanel);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
    }
  });

  const rerender = (): void => {
    if (!opened) return;
    renderChrome();
    picker?.render();
    instance?.refresh();
  };
  onLocaleChange(rerender);
  onUnitSystemChange(rerender);
  renderChrome();

  return { open, close: closePanel, isOpen: () => opened };
}
