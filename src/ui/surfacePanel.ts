/**
 * IMAGERIE DE SURFACE : ce que l'utilisateur règle, et ce que le bandeau lui dit
 * (lot 9, phase 9C).
 *
 * Ce module vit dans le bundle de démarrage et pèse le strict nécessaire : une bascule de
 * réglage, un bandeau, et un `import()` DYNAMIQUE du moteur. Le moteur, les fiches de jeux de
 * tuiles et la géométrie des carreaux partent donc dans leur propre morceau, chargé à
 * l'approche d'un corps et jamais au démarrage — mesuré par comptage de requêtes en e2e.
 *
 * Le bandeau DIT ce qui est servi, pas ce qui est espéré : la résolution du niveau réellement
 * peint, le fait que ce niveau sur-échantillonne la mosaïque publiée quand c'est le cas, la
 * campagne qui a produit les images et la catégorie temporelle que `core/temporal.ts` en tire.
 * Une mosaïque ne décrit pas la date de la scène mais la surface : elle est servie telle quelle
 * quelle que soit la date, et c'est cela qu'il faut lire, pas un écart à combler.
 */
import { Quaternion, Vector3, type Material } from 'three';
import { pointAhead } from '@/core/groundAhead';
import { cloudsOnScreen } from '@/core/cloudsOnScreen';
import { showsFarBase } from '@/core/farBase';
import type { PublicAPI } from '@/SolarSystemApp';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { BOOT_QUALITY_PROFILE, isMobile } from '@/config/engine';
import { classifyTemporal, temporalCategoryLabelKey } from '@/core/temporal';
import { formatIsoDay } from '@/core/dateText';
import { acquiredPhrase, periodKey } from '@/core/imageryProvenance';
import { convertHeightKm, onUnitSystemChange } from '@/core/units';
import { getLocale, intlLocale, onLocaleChange, t } from '@/i18n';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { isSoftwareRenderer } from '@/components/systems/rendererKind';
import Logger from '@/utils/Logger';
import { NOTICE_CHANGED } from './ephemerisNotice';
import { TOUR_CLEARANCE_CHANGED, tourClearancePx } from './tourClearance';
import {
  DEFAULT_SURFACE_CHOICE,
  SURFACE_CHOICES,
  type SurfaceChoiceId,
} from './surfaceChoices';
import EDITION_YEARS from '@/config/eoxEditionYears.json';
import {
  SURFACE_PANEL_LOAD_RADII,
  SURFACE_PANEL_RELEASE_MS,
} from '@/core/layerDistances';
import { SKY_LOOK_SHOW_RAD } from '@/core/skyLook';
import type {
  HeightMeasureSource,
  PlanetarySurfaceEngine,
  SurfaceImageryState,
} from '@/components/surface/PlanetarySurfaceEngine';

/**
 * Altitude sous laquelle les bâtiments sont préparés. PROVISOIRE : une tuile de zoom 14 mesure
 * quelques kilomètres, et la valeur définitive vient de la mesure de l'étape C.5, pas d'un choix.
 */
const BUILDINGS_MAX_ALTITUDE_KM = 300;

function readStored(): boolean {
  try {
    // Par défaut ACTIVÉE : c'est la fonctionnalité. Éteinte, elle ne demande rien du tout.
    return localStorage.getItem(STORAGE_KEYS.surfaceImagery) !== '0';
  } catch {
    return true;
  }
}

function writeStored(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.surfaceImagery, enabled ? '1' : '0');
  } catch {
    // Stockage plein/refusé (mode privé) : le réglage reste actif pour la session.
  }
}

/**
 * LE BUDGET DE CARREAUX, BORNÉ EN RENDU LOGICIEL (lot 54). C'est lui qui borne la finesse montrée
 * près du sol : mesuré le 2026-10-17 sur une RTX 5070 Ti, la descente vers Paris s'arrêtait à
 * 733 m avec 64 carreaux (15 m par texel sous la caméra) et descend à 183 m avec 256 (4 m par
 * texel), pour +64 Mio de textures et 151 appels de dessin au lieu de 79, à 60 i/s. En rendu
 * logiciel, où le processeur rastérise, le budget reste celui d'avant.
 */
export const SOFTWARE_MAX_TILES = 64;

export function surfaceTileBudget(
  profile: { maxTiles: number; maxConcurrentLoads: number },
  software: boolean
): { maxTiles: number; maxConcurrentLoads: number } {
  return software
    ? { ...profile, maxTiles: Math.min(profile.maxTiles, SOFTWARE_MAX_TILES) }
    : profile;
}

/**
 * `?debug-tiles=N` : force le budget de carreaux du moteur de surface, pour un A/B sur le MÊME
 * build (lot 54 : le budget borne la finesse montrée près du sol). Jamais actif sans le drapeau.
 */
function debugTileBudget(): {
  maxTiles: number;
  maxConcurrentLoads: number;
} | null {
  if (typeof window === 'undefined') return null;
  const value = Number(
    new URLSearchParams(window.location.search).get('debug-tiles')
  );
  return Number.isFinite(value) && value > 0
    ? {
        maxTiles: value,
        maxConcurrentLoads:
          BOOT_QUALITY_PROFILE.surfaceTiles.maxConcurrentLoads,
      }
    : null;
}

/** Ce que le panneau laisse à ses voisins : se défaire, et choisir le fond (une visite guidée). */
export interface SurfacePanelHandle {
  dispose: () => void;
  /** Le fond du sol de la Terre en vigueur. */
  base: () => SurfaceChoiceId;
  /** Choisit un fond comme le ferait le réglage ; `false` si le panneau ne le propose pas. */
  setBase: (id: SurfaceChoiceId) => boolean;
  /**
   * Le relief que le moteur a attaché (corps et lecture de ses tuiles), `null` sans moteur ou sans relief :
   * c'est ce que lit la mesure du relief (GAL-SURFACE-SCIENCE-001), sans second cache.
   */
  heightSource: () => {
    body: string;
    source: HeightMeasureSource;
  } | null;
  /** Rallume l'imagerie d'un corps (le réglage « automatique » de ce corps), comme le ferait le visiteur. */
  showBodyImagery: (body: string, falseColour?: boolean) => void;
}

export function setupSurfacePanel(api: PublicAPI): SurfacePanelHandle {
  const radiiKm = perCatalogue(() => {
    const radii = new Map<string, number>();
    for (const [name, cfg] of flattenBodies(CELESTIAL_CONFIG)) {
      const km = cfg.realData?.radiusKm;
      if (km) radii.set(name, km);
    }
    return radii;
  });

  // ── Réglage ────────────────────────────────────────────────────────────────────────────
  const wrapper = document.createElement('label');
  wrapper.id = 'surface-imagery-toggle-wrapper';
  wrapper.className = 'settings-switch';
  const checkbox = document.createElement('input');
  checkbox.id = 'surface-imagery-toggle';
  checkbox.type = 'checkbox';
  checkbox.className = 'oo-checkbox settings-checkbox';
  const switchLabel = document.createElement('span');
  switchLabel.className = 'settings-switch-label';
  wrapper.append(checkbox, switchLabel);
  (document.getElementById('settings-section-layers') ?? document.body).append(
    wrapper
  );

  // IMAGERIE DU CORPS CIBLÉ : automatique (selon la distance) ou masquée pour CE corps seulement.
  // Le choix ne persiste pas, comme le reste du contenu de la scène ; il n'est proposé que pour un
  // corps qui a une mosaïque publiée (`refreshBodyControls`).
  const hiddenBodies = new Set<string>();
  // Corps montrés en FAUSSES COULEURS (Titan) : le fond de rechange `false-colour`, jamais posé d'office.
  const falseColourBodies = new Set<string>();
  const bodyWrapper = document.createElement('label');
  bodyWrapper.id = 'surface-body-imagery-wrapper';
  bodyWrapper.className = 'settings-switch';
  bodyWrapper.hidden = true;
  const bodyLabel = document.createElement('span');
  bodyLabel.className = 'settings-switch-label';
  const bodySelect = document.createElement('select');
  bodySelect.id = 'surface-body-imagery';
  const bodyOptions = (['auto', 'false-colour', 'off'] as const).map((mode) => {
    const option = document.createElement('option');
    option.value = mode;
    return option;
  });
  bodySelect.append(...bodyOptions);
  const bodyMode = (name: string): string =>
    hiddenBodies.has(name)
      ? 'off'
      : falseColourBodies.has(name)
        ? 'false-colour'
        : 'auto';
  bodyWrapper.append(bodyLabel, bodySelect);
  wrapper.after(bodyWrapper);

  // MÉTÉO DE LA TERRE : le panneau des couches météo reste son propre panneau (recherche, liens
  // de partage et préréglages en dépendent) ; cette ligne n'en est que l'entrée depuis les
  // Couches. Ouvrir le panneau ferme les Réglages : une seule surface contextuelle à la fois.
  const weatherLink = document.createElement('button');
  weatherLink.id = 'layers-weather-link';
  weatherLink.type = 'button';
  weatherLink.className = 'settings-switch settings-link-button';
  weatherLink.hidden = false;
  weatherLink.addEventListener('click', () =>
    document.getElementById('weather-trigger')?.click()
  );
  bodyWrapper.after(weatherLink);

  // FOND DE LA TERRE (lot 48) : l'édition Sentinel-2 de l'année de la scène (le défaut), l'image du
  // jour ou un fond de rechange. Rien d'autre que le défaut n'est demandé tant qu'on n'en choisit pas un autre,
  // et le choix ne persiste pas, comme le reste du contenu de la scène.
  const baseWrapper = document.createElement('label');
  baseWrapper.id = 'surface-earth-base-wrapper';
  baseWrapper.className = 'settings-switch';
  const baseLabel = document.createElement('span');
  baseLabel.className = 'settings-switch-label';
  const baseSelect = document.createElement('select');
  baseSelect.id = 'surface-earth-base';
  const baseOptions = SURFACE_CHOICES.map((choice) => {
    const option = document.createElement('option');
    option.value = choice;
    return option;
  });
  baseSelect.append(...baseOptions);
  baseWrapper.append(baseLabel, baseSelect);
  weatherLink.after(baseWrapper);
  let choice: SurfaceChoiceId = DEFAULT_SURFACE_CHOICE;
  /** Mémoire de l'hystérésis du fond de loin. */
  let farBase = false;
  baseSelect.value = choice;

  // RIDEAU AVANT/APRÈS (lot 50, pas 2) : une année à comparer à celle de la scène, proposée
  // seulement avec le fond Sentinel-2, le seul qui soit une série d'éditions. Les années viennent
  // de `pnpm surface:editions` ; elles ne persistent pas, comme le reste du contenu de la scène.
  const compareWrapper = document.createElement('label');
  compareWrapper.id = 'surface-earth-compare-wrapper';
  compareWrapper.className = 'settings-switch';
  compareWrapper.hidden = choice !== 'sentinel-2';
  const compareLabel = document.createElement('span');
  compareLabel.className = 'settings-switch-label';
  const compareSelect = document.createElement('select');
  compareSelect.id = 'surface-earth-compare';
  const noCompare = document.createElement('option');
  noCompare.value = '';
  compareSelect.append(
    noCompare,
    ...EDITION_YEARS.map((year) => {
      const option = document.createElement('option');
      option.value = option.textContent = String(year);
      return option;
    })
  );
  compareWrapper.append(compareLabel, compareSelect);
  baseWrapper.after(compareWrapper);
  let compareYear: number | null = null;

  // ── Bandeau de provenance ──────────────────────────────────────────────────────────────
  const badge = document.createElement('div');
  badge.id = 'surface-imagery';
  badge.className = 'surface-imagery-badge';
  badge.hidden = true;
  const headline = document.createElement('span');
  headline.className = 'si-headline';
  const detail = document.createElement('span');
  detail.className = 'si-detail';
  // Ligne du RELIEF : elle n'existe que quand des hauteurs mesurées sont réellement posées
  // sous les carreaux, et elle nomme sa propre source, qui n'est pas celle de l'imagerie.
  const relief = document.createElement('span');
  relief.className = 'si-relief';
  relief.hidden = true;
  // Les autres jeux visibles en même temps que celui du titre (cf. `SurfaceImageryState.others`).
  const otherLine = document.createElement('span');
  otherLine.className = 'si-others';
  otherLine.hidden = true;
  // Ligne du RIDEAU : l'édition peinte à gauche de la ligne, et son intervalle.
  const compareLine = document.createElement('span');
  compareLine.className = 'si-compare';
  compareLine.hidden = true;
  const credit = document.createElement('span');
  credit.className = 'si-credit';
  // Ligne des BÂTIMENTS 3D (lot 63) : légende des origines de hauteur et attribution de la
  // licence du jeu ; elle est remplie par le module `buildingsOverlay`, chargé à la demande.
  const buildingsLine = document.createElement('span');
  buildingsLine.className = 'si-buildings';
  buildingsLine.hidden = true;
  // Les lignes DESCRIPTIVES (dates, relief, édition comparée, légende des bâtiments) se replient ; l'en-tête et les
  // lignes de CRÉDIT, bâtiments compris, que les licences exigent d'afficher, restent toujours visibles. Replié
  // d'office sur un téléphone (mesuré le 2026-10-31 : le bandeau couvrait 28 % de l'écran à 390 x
  // 844), ouvert ailleurs. Non persistant, comme le reste du contenu de la scène.
  const detailToggle = document.createElement('button');
  detailToggle.type = 'button';
  detailToggle.className = 'si-toggle';
  let folded = window.matchMedia('(max-width: 640px)').matches;
  const renderFold = (): void => {
    badge.classList.toggle('is-folded', folded);
    detailToggle.setAttribute('aria-expanded', String(!folded));
    detailToggle.textContent = t(
      folded ? 'surface.imagery.details' : 'surface.imagery.hideDetails'
    );
  };
  let foldChosen = false;
  // Au-dessus d'une ville, relief, bâtiments et crédits s'ajoutent : déplié, le bandeau cachait 370 des
  // 800 px d'un écran d'ordinateur, la ville comprise (mesuré le 2026-12-30). Il se replie de lui-même,
  // sauf si le visiteur a déjà choisi ; la légende des couleurs et les crédits restent.
  const foldForTheCity = (): void => {
    if (foldChosen || folded) return;
    folded = true;
    renderFold();
    placeBadge();
  };
  detailToggle.addEventListener('click', () => {
    foldChosen = true;
    folded = !folded;
    renderFold();
    placeBadge();
  });
  badge.append(
    headline,
    detailToggle,
    detail,
    otherLine,
    compareLine,
    relief,
    buildingsLine,
    credit
  );
  document.body.append(badge);

  let enabled = readStored();
  checkbox.checked = enabled;

  let engine: PlanetarySurfaceEngine | null = null;
  let cloudShell: import('./cloudShell').CloudShell | null = null;
  let loading = false;
  let engineUnavailable = false;
  let state: SurfaceImageryState | null = null;

  const renderLabels = (): void => {
    renderFold();
    switchLabel.textContent = t('settings.surfaceImagery');
    checkbox.setAttribute('aria-label', t('settings.surfaceImagery'));
    baseLabel.textContent = t('settings.surfaceEarthBase');
    baseOptions.forEach((option, rank) => {
      option.textContent = t(
        `settings.surfaceEarthBase.${SURFACE_CHOICES[rank]!}`
      );
    });
    weatherLink.textContent = t('settings.weatherLink');
    bodyLabel.textContent = t('settings.surfaceBody');
    bodyOptions[0]!.textContent = t('settings.surfaceBody.auto');
    bodyOptions[1]!.textContent = t('settings.surfaceBody.falseColour');
    bodyOptions[2]!.textContent = t('settings.surfaceBody.off');
    compareLabel.textContent = t('settings.surfaceCompare');
    noCompare.textContent = t('settings.surfaceCompare.none');
    renderBadge();
  };

  function renderBadge(): void {
    if (!state || state.painted === 0) {
      badge.hidden = true;
      badge.removeAttribute('data-level');
      badge.removeAttribute('data-painted');
      badge.removeAttribute('data-attached');
      badge.removeAttribute('data-acquired-basis');
      badge.removeAttribute('data-effective-resolution');
      badge.removeAttribute('data-width');
      badge.removeAttribute('data-others');
      // Et le relief avec : ces attributs sont lus par `?debug-surface`, et les laisser
      // derrière annonçait un relief là où plus aucun carreau n'est posé (vu en mesurant, à
      // 10 000 km d'altitude, où le bandeau était pourtant caché).
      badge.removeAttribute('data-relief');
      badge.removeAttribute('data-relief-basis');
      badge.removeAttribute('data-relief-m');
      badge.removeAttribute('data-ground');
      return;
    }
    const stamp = classifyTemporal(
      { kind: 'measurement', validTime: state.acquired },
      api.orbitalMechanics.simulationDate,
      new Date()
    );
    headline.textContent = t('surface.imagery.headline', {
      title: state.title,
      resolution: formatResolution(state.groundResolutionM),
    });
    const from = formatMonth(state.acquired.from);
    const to = formatMonth(state.acquired.to);
    const phrase = acquiredPhrase({
      day: state.day,
      acquiredBasis: state.acquiredBasis,
      sameMonth: from === to,
    });
    // Une enveloppe d'images candidates ou une phase de mission ne sont jamais des dates d'images
    // (`core/imageryProvenance`).
    const parts = [
      t(periodKey('imagery', phrase), {
        from,
        to,
        month: from,
        day: state.day
          ? formatIsoDay(state.day, getLocale(), intlLocale())
          : '',
      }),
      t(temporalCategoryLabelKey(stamp.category)),
    ];
    if (state.oversampling > 1) {
      parts.push(
        t('surface.imagery.oversampled', {
          factor: decimals(state.oversampling, 2),
          // Dans la langue de la page : « 296.5 » s'affichait tel quel en français (lot 48),
          // invisible tant que toutes les mosaïques publiaient un nombre entier.
          published: decimals(
            state.publishedPixelsPerDegree,
            Number.isInteger(state.publishedPixelsPerDegree) ? 0 : 1
          ),
        })
      );
    }
    if (state.effectiveResolution === 'varies-gap-filled')
      parts.push(t('surface.imagery.sampledNotObserved'));
    if (state.oceanMatched) parts.push(t('surface.imagery.oceanMatched'));
    if (state.tintFromBase) parts.push(t('surface.imagery.tintFromBase'));
    if (state.gapsShowBase) parts.push(t('surface.imagery.gapsShowBase'));
    detail.textContent = parts.join(' · ');
    // Lus par les tests et `?debug-surface` : ce que le bandeau a dit de la nature des données.
    if (state.acquiredBasis)
      badge.dataset['acquiredBasis'] = state.acquiredBasis;
    else delete badge.dataset['acquiredBasis'];
    if (state.effectiveResolution)
      badge.dataset['effectiveResolution'] = state.effectiveResolution;
    else delete badge.dataset['effectiveResolution'];

    const reliefState = state.relief;
    relief.hidden = reliefState === null;
    if (reliefState) {
      const reliefParts = [
        t('surface.relief.headline', {
          title: reliefState.title,
          resolution: formatResolution(reliefState.groundResolutionM),
        }),
      ];
      if (reliefState.areaName)
        reliefParts.push(
          t('surface.relief.area', { name: reliefState.areaName })
        );
      const reliefFrom = formatMonth(reliefState.acquired.from);
      const reliefTo = formatMonth(reliefState.acquired.to);
      // La même question que pour l'imagerie : des bornes de mission ou d'images candidates ne sont pas
      // des « hauteurs mesurées entre » deux dates.
      reliefParts.push(
        t(
          periodKey(
            'relief',
            acquiredPhrase({
              day: null,
              acquiredBasis: reliefState.acquiredBasis,
              sameMonth: reliefFrom === reliefTo,
            })
          ),
          { from: reliefFrom, to: reliefTo }
        )
      );
      // Les trous de la source, comblés et DITS (GAL-PLANETARY-RELIEF-001) : jamais une mesure.
      if (reliefState.filledFraction !== null)
        reliefParts.push(
          t('surface.relief.filled', {
            percent: decimals(reliefState.filledFraction * 100, 1),
          })
        );
      // Une grille globale n'est pas une couverture complète (GAL-ICY-WORLDS-001) : les parts du globe, puis ce que
      // le sol est sous la visée quand il n'est pas une mesure.
      const partial = reliefState.measurement;
      if (partial) {
        reliefParts.push(
          t('surface.relief.coverage', {
            measured: decimals(partial.measuredFraction * 100, 1),
            edge: decimals(partial.edgeFraction * 100, 1),
            km: decimals(partial.transitionKm, 0),
            none: decimals(partial.noneFraction * 100, 1),
          })
        );
        if (partial.here !== 'measured')
          reliefParts.push(t(`surface.relief.here.${partial.here}`));
      }
      relief.textContent = reliefParts.join(' · ');
      if (partial) badge.dataset['coverage'] = partial.here;
      else delete badge.dataset['coverage'];
      badge.dataset['relief'] = String(reliefState.level);
      if (reliefState.acquiredBasis)
        badge.dataset['reliefBasis'] = reliefState.acquiredBasis;
      else delete badge.dataset['reliefBasis'];
      badge.dataset['reliefM'] = reliefState.groundResolutionM.toFixed(1);
      // Lu par `?debug-surface` : l'altitude du sol, qui n'est pas celle du rayon de référence.
      if (reliefState.groundElevationM !== null)
        badge.dataset['ground'] = reliefState.groundElevationM.toFixed(0);
      else delete badge.dataset['ground'];
    } else {
      delete badge.dataset['coverage'];
      delete badge.dataset['relief'];
      delete badge.dataset['reliefBasis'];
      delete badge.dataset['reliefM'];
      delete badge.dataset['ground'];
    }
    // Plusieurs jeux à l'écran : chacun est nommé avec sa période, au lieu de laisser le titre parler pour tous.
    otherLine.hidden = state.others.length === 0;
    otherLine.textContent = state.others
      .map((other) => {
        const from = formatMonth(other.acquired.from);
        const to = formatMonth(other.acquired.to);
        const phrase = acquiredPhrase({
          day: other.day,
          acquiredBasis: other.acquiredBasis,
          sameMonth: from === to,
        });
        return t('surface.imagery.also', {
          title: other.title,
          period: t(periodKey('imagery', phrase), {
            from,
            to,
            month: from,
            day: other.day
              ? formatIsoDay(other.day, getLocale(), intlLocale())
              : '',
          }),
        });
      })
      .join(' · ');
    const compared = state.compare;
    compareLine.hidden = compared === null;
    if (compared)
      compareLine.textContent = t('surface.compare.badge', {
        title: compared.title,
        from: formatMonth(compared.acquired.from),
        to: formatMonth(compared.acquired.to),
      });
    // Les conditions de la NASA demandent de citer la source : quand le relief vient d'ailleurs
    // que l'imagerie, les DEUX crédits sont affichés. Avec le rideau, l'attribution de CHAQUE
    // édition est exigée (lot 50) : les deux années paraissent.
    credit.textContent = [
      ...new Set([
        state.credit,
        ...state.others.map((other) => other.credit),
        ...(compared ? [compared.credit] : []),
        ...(reliefState ? [reliefState.credit] : []),
        ...(glowCredit ? [glowCredit] : []),
      ]),
    ].join(' · ');
    badge.dataset['level'] = String(state.level);
    if (state.day) badge.dataset['day'] = state.day;
    else delete badge.dataset['day'];
    // Carreaux VOULUS au niveau courant : peints = voulus veut dire couverture finie, un signal
    // d'état que l'e2e lit au lieu d'un silence de deux secondes, qui ne prouve rien sur un
    // coureur où chaque envoi au GPU fige plusieurs secondes (CI du 2026-10-12).
    badge.dataset['requested'] = String(state.requested);
    // Les jeux visibles à côté de celui du titre, lus par les tests.
    if (state.others.length > 0)
      badge.dataset['others'] = state.others.map((o) => o.tilesetId).join(' ');
    else delete badge.dataset['others'];
    badge.dataset['painted'] = String(state.painted);
    badge.dataset['attached'] = String(state.attached);
    // Lu par `?debug-surface` et par l'e2e : la finesse SERVIE, en pixels sur 360°.
    badge.dataset['width'] = String(state.widthPx);
    badge.hidden = false;
    placeBadge();
  }

  /**
   * Pose le bandeau juste AU-DESSUS du dock du bas, mesuré, pas supposé.
   *
   * La règle CSS le plaçait à une hauteur de contrôle du bas, ce qui est juste sur un grand
   * écran. Sous 768 px, le sélecteur Éduc/Explo s'empile en colonne et monte deux fois plus
   * haut : vu en production à 390 px, il recouvrait la ligne de crédit du bandeau, celle que
   * les conditions de la NASA demandent d'afficher. Recopier sa hauteur ici aurait été une
   * seconde source de la même mise en page ; on lit donc sa position réelle.
   */
  function placeBadge(): void {
    if (badge.hidden) return;
    const dock = document.querySelector('.dock--bottom');
    if (!dock) return;
    const gapPx = 8;
    // Le bandeau des éphémérides manquantes (lot 15) occupe la même bande quand il existe :
    // on s'empile au-dessus de sa hauteur MESURÉE plutôt que de se recouvrir sur un écran
    // étroit, où les deux prennent toute la largeur.
    const notice = document.querySelector('#ephemeris-notice');
    const noticeHeight = notice
      ? notice.getBoundingClientRect().height + gapPx
      : 0;
    const top = dock.getBoundingClientRect().top;
    // Pendant une visite, la carte occupe le bas de l'écran : s'empiler au-dessus d'elle recouvrait
    // le sujet (le centre de l'écran), donc le bandeau passe EN HAUT, sous la barre du haut, où la
    // scène est vide. Les lignes de crédit y restent lisibles, et rien ne les cache.
    const topDock = document.querySelector('.dock--top-left');
    if (tourClearancePx() > 0 && topDock) {
      badge.style.top = `${topDock.getBoundingClientRect().bottom + gapPx}px`;
      badge.style.bottom = 'auto';
      return;
    }
    badge.style.top = '';
    badge.style.bottom = `${Math.max(0, window.innerHeight - top + gapPx + noticeHeight)}px`;
    clearRightPanel(gapPx);
  }

  /**
   * La fiche du corps, ancrée à droite, recouvre le bandeau (z-index 80 contre 5) : mesuré en
   * production le 2026-10-31, 320 px de ses 376 masqués à 1280 x 720 et à 1024 x 768, donc la
   * ligne de crédit que les conditions des fournisseurs demandent d'afficher était illisible. Si
   * les deux se recouvrent, le bandeau recule à gauche de la fiche, mesurée, jamais supposée.
   */
  function clearRightPanel(gapPx: number): void {
    badge.style.right = '';
    const panel = document.querySelector<HTMLElement>(
      '#body-info:not([hidden])'
    );
    if (!panel) return;
    const own = badge.getBoundingClientRect();
    const other = panel.getBoundingClientRect();
    if (other.width <= 0 || other.left < window.innerWidth / 2) return;
    const overlaps =
      own.left < other.right &&
      own.right > other.left &&
      own.top < other.bottom &&
      own.bottom > other.top;
    if (overlaps)
      badge.style.right = `${Math.max(0, window.innerWidth - other.left + gapPx)}px`;
  }

  /** Ce que le moteur du globe annonce, avant que la calotte polaire n'y ajoute la sienne. */
  let globeState: SurfaceImageryState | null = null;
  const onState = (next: SurfaceImageryState | null): void => {
    globeState = next;
    state = withPolarCap(next, polar?.cap.describe() ?? null);
    renderBadge();
    curtain?.update(
      next && next.painted > 0 && next.compare
        ? { before: next.compare.edition, after: next.edition }
        : null
    );
  };

  /** Quand la caméra a dépassé la distance de chargement (ms), `null` tant qu'elle est en deçà. */
  let farSince: number | null = null;
  let parked = false;
  /**
   * Trop loin : le moteur SUSPEND (carreaux retenus, rien demandé, badge éteint) et ne se détache qu'après
   * `SURFACE_PANEL_RELEASE_MS`, ou tout de suite s'il n'a rien à retenir. Les nuages et les bâtiments, eux, sont
   * relâchés comme avant.
   */
  const releaseFar = (): void => {
    const now = performance.now();
    farSince ??= now;
    if (
      !engine ||
      !engine.hasTiles ||
      now - farSince >= SURFACE_PANEL_RELEASE_MS
    ) {
      disable();
      return;
    }
    engine.suspend();
    // Une seule fois par éloignement : ni les nuages ni les bâtiments ne se relâchent à chaque image.
    if (parked) return;
    parked = true;
    cloudShell?.release();
    buildings?.suspend();
    polar?.cap.suspend();
    suspendShadow();
    globeState = state = null;
    renderBadge();
  };

  const disable = (): void => {
    farSince = null;
    parked = false;
    engine?.detach();
    cloudShell?.release();
    buildings?.suspend();
    releasePolar();
    suspendShadow();
    globeState = state = null;
    renderBadge();
  };

  /** `data-surface-busy` du canvas : carreaux en vol ou en fondu, écrit sur CHANGEMENT seulement. */
  let publishedBusy = '';
  const publishBusy = (): void => {
    // Les nuages régionaux comptent : un test (ou une mesure) qui attend le calme attend aussi leurs tuiles.
    const value = String(
      (engine?.busyCount ?? 0) +
        (cloudShell?.busy() ?? 0) +
        (polar?.cap.busyCount ?? 0)
    );
    if (value === publishedBusy) return;
    publishedBusy = value;
    api.sceneSystem.renderer.domElement.dataset['surfaceBusy'] = value;
  };
  /** `data-cloud-shell` du canvas : `jour:niveau:peints/voulus` des nuages régionaux, écrit sur CHANGEMENT. */
  let publishedCloudShell = '';
  const publishCloudShell = (): void => {
    const stats = cloudShell?.stats() ?? null;
    const value = stats
      ? `${stats.day ?? '-'}:${stats.level}:${stats.painted}/${stats.requested}`
      : '';
    if (value === publishedCloudShell) return;
    publishedCloudShell = value;
    const canvas = api.sceneSystem.renderer.domElement;
    if (value) canvas.dataset['cloudShell'] = value;
    else delete canvas.dataset['cloudShell'];
  };

  /**
   * Les contrôles de couches suivent le corps CIBLÉ : le sélecteur d'imagerie n'existe que pour un
   * corps qui a une mosaïque, ceux du fond et de la comparaison que pour la Terre. La liste des
   * mosaïques est un chunk, chargé ici au premier changement de cible (jamais au démarrage).
   */
  let controlsFor: string | null | undefined;
  let tilesetIndex: Promise<typeof import('@/config/surfaceTilesets')> | null =
    null;
  const refreshBodyControls = async (name: string | null): Promise<void> => {
    // Le fond, la comparaison et le lien météo portent « de la Terre » dans leur libellé : ils
    // restent visibles quel que soit le corps ciblé (le choix vaut pour la Terre, pas pour la cible).
    compareWrapper.hidden = choice !== 'sentinel-2';
    if (!name) {
      bodyWrapper.hidden = true;
      return;
    }
    tilesetIndex ??= import('@/config/surfaceTilesets');
    const { SURFACE_TILESETS, SURFACE_VARIANTS } = await tilesetIndex.catch(
      () => ({
        SURFACE_TILESETS: new Map<string, unknown>(),
        SURFACE_VARIANTS: new Map<string, ReadonlyMap<string, unknown>>(),
      })
    );
    if (controlsFor !== name) return; // la cible a changé pendant le chargement
    bodyWrapper.hidden = !SURFACE_TILESETS.has(name);
    const colours = (
      SURFACE_VARIANTS as ReadonlyMap<string, ReadonlyMap<string, unknown>>
    )
      .get(name)
      ?.has('false-colour');
    bodyOptions[1]!.hidden = bodyOptions[1]!.disabled = !colours;
    bodySelect.value = bodyMode(name);
  };

  // « Regarder le ciel » (GAL-EARTH-ATMOSPHERE-003) : chargée la première fois que la caméra arrive près du sol
  // de N'IMPORTE QUEL corps (cadrage d'horizon fort), un seul essai.
  let skyLook: { dispose(): void } | null = null;
  let skyLookRequested = false;
  let disposed = false;
  const maybeLoadSkyLook = (): void => {
    if (skyLookRequested || api.cameraSystem.horizonTiltNow < SKY_LOOK_SHOW_RAD)
      return;
    skyLookRequested = true;
    void import('./skyLook')
      .then(({ setupSkyLook }) => setupSkyLook(api))
      .then((handle) => {
        if (disposed) handle.dispose();
        else skyLook = handle;
      })
      .catch((error: unknown) =>
        Logger.warn(
          `[Surface] visée vers le ciel indisponible : ${String(error)}`
        )
      );
  };

  const tick = (): void => {
    publishBusy();
    publishCloudShell();
    maybeLoadSkyLook();
    const name = api.cameraSystem.targetName;
    const distance = api.cameraSystem.getDistanceToTargetSceneUnits();
    if (name !== controlsFor) {
      controlsFor = name;
      void refreshBodyControls(name);
    }
    if (name && hiddenBodies.has(name)) {
      if (engine?.attachedBody) disable();
      return;
    }
    if (!enabled || !name || distance === null) {
      if (engine?.attachedBody) disable();
      return;
    }
    const body = api.sceneSystem.getBody(name);
    const radiusKm = radiiKm().get(name);
    if (!body || !radiusKm) {
      if (engine?.attachedBody) disable();
      return;
    }
    const renderedRadius =
      (body.group.userData['radius'] as number | undefined) ?? 0;
    if (renderedRadius <= 0) return;
    // Rien n'est chargé, et surtout rien n'est DEMANDÉ, tant que le corps n'occupe pas
    // l'écran : survoler Jupiter de loin ne doit coûter aucune requête.
    if (distance / renderedRadius > SURFACE_PANEL_LOAD_RADII) {
      if (engine?.attachedBody) releaseFar();
      return;
    }
    farSince = null;
    parked = false;

    if (!engine) {
      // Un seul essai de chargement : ce bloc tourne à chaque image, et un échec (hors ligne
      // au premier passage, morceau absent) aurait sinon relancé un `import()` soixante fois
      // par seconde. Sans le moteur, l'application se contente de sa texture livrée.
      if (loading || engineUnavailable) return;
      loading = true;
      void loadEngine()
        .catch((error: unknown) => {
          engineUnavailable = true;
          Logger.warn(
            `[Surface] moteur d'imagerie indisponible : ${String(error)}`
          );
        })
        .finally(() => {
          loading = false;
        });
      return;
    }

    // De loin, la dernière journée finie plutôt que l'édition annuelle (`core/farBase.ts`) ; le choix
    // du visiteur reste celui qu'affiche le réglage.
    // Quand les nuages régionaux servent, le sol reste la mosaïque fine à toute distance : le fond du jour porte
    // ses nuages CUITS, qui doublaient ceux de la coque (mesuré : 49 % puis 31 % de pixels nuageux au passage de
    // 1,3 rayon, GAL-EARTH-CLOUD-REGIONAL-001). Sans eux, le repli de #579 : le jour garde ses nuages jusqu'à 1,02.
    // PRÊTE, pas seulement compatible : une tuile peinte. Avant (chargement lent, service en panne), le repli de #579.
    const regionalClouds = cloudShell?.ready() ?? false;
    farBase =
      choice === 'sentinel-2' &&
      !regionalClouds &&
      showsFarBase(distance / renderedRadius, farBase, cloudsOnScreen.value);
    const effective = falseColourBodies.has(name)
      ? 'false-colour'
      : farBase
        ? 'latest'
        : choice;
    const tileset = chooseTileset?.(name, effective);
    if (!tileset) {
      if (engine.attachedBody) disable();
      return;
    }
    // Le relief n'arrive qu'avec son manifeste, chargé une fois par corps.
    if (ensureHeights(name) === 'pending') return;
    engine.attach(
      body,
      tileset,
      radiusKm,
      heightsFor?.(heights.get(name) ?? [], tileset.matrix) ?? null,
      compareFor?.(name, effective, compareYear, tileset) ?? null
    );
    // L'imagerie régionale du corps, plus fine que sa base dans sa couverture (lot 53, pas 4).
    engine.setRegional(regionalFor?.(name) ?? null);
    curtain?.sync();
    drivePolar(
      name,
      body,
      radiusKm,
      // Le relief du globe est À L'ÉCRAN : de plus loin, la sphère livrée est lisse, et la calotte y ferait une pièce rapportée.
      engine.reliefIsPosed
    );
    engine.update(
      api.cameraSystem.camera,
      api.sceneSystem.renderer.domElement.clientHeight
    );
    driveBuildings(name, body, radiusKm, distance / renderedRadius);
    driveShadow(name, body, radiusKm);
    driveGlow(name, body, radiusKm, choice === 'night-lights');
    // Une autre cible : les nuages régionaux de la Terre se retirent (tuiles, coque abaissée).
    if (name !== 'earth') cloudShell?.release();
    else
      cloudShell?.drive(
        body as unknown as import('@/components/surface/CloudShellHost').CloudShellEarth,
        radiusKm,
        distance / renderedRadius,
        api.cameraSystem.camera,
        api.sceneSystem.renderer.domElement.clientHeight
      );
  };

  /**
   * Les bâtiments 3D (lot 63, C.3b) : un module à part, chargé une fois, et seulement quand la
   * caméra est BASSE. Au-dessus, rien n'est demandé, pas même l'index des jeux.
   */
  let buildings: import('./buildingsOverlay').BuildingsOverlay | null = null;
  /** `data-buildings` du canvas : `jeu:tuiles:bâtiments`, écrit sur CHANGEMENT seulement. */
  let publishedBuildings = '';
  const publishBuildings = (state: {
    setId: string | null;
    loaded: number;
    buildings: number;
  }): void => {
    const value = state.setId
      ? `${state.setId}:${state.loaded}:${state.buildings}`
      : '';
    if (value === publishedBuildings) return;
    publishedBuildings = value;
    const canvas = api.sceneSystem.renderer.domElement;
    if (value) canvas.dataset['buildings'] = value;
    else delete canvas.dataset['buildings'];
  };
  let buildingsLoading = false;
  const driveBuildings = (
    bodyId: string,
    body: import('./buildingsOverlay').BuildingTarget,
    radiusKm: number,
    radii: number
  ): void => {
    const altitudeKm = (radii - 1) * radiusKm;
    if (altitudeKm > BUILDINGS_MAX_ALTITUDE_KM) {
      buildings?.suspend();
      if (buildings) publishBuildings(buildings.state);
      return;
    }
    if (!buildings) {
      if (buildingsLoading) return;
      buildingsLoading = true;
      void import('./buildingsOverlay')
        .then((m) => {
          buildings = m.createBuildingsOverlay(buildingsLine, {
            decorate: (material) => {
              shadow?.install(material);
              glow?.install(material, true);
            },
            onShown: foldForTheCity,
          });
        })
        .catch((error: unknown) =>
          Logger.warn(`[Bâtiments] module indisponible : ${String(error)}`)
        );
      return;
    }
    buildings.update({
      bodyId,
      host: body,
      radiusKm,
      cameraPosition: api.cameraSystem.camera.position,
      ...groundLookedAt(bodyId, radiusKm),
    });
    publishBuildings(buildings.state);
  };

  /** Longueur d'une tuile d'immeubles et demie (zoom 14) : au-delà, celles sous la caméra manqueraient. */
  const LOOK_AHEAD_KM = 3;
  const viewScratch = new Vector3();
  const centreScratch = new Vector3();
  const poleScratch = new Vector3();
  const spinScratch = new Quaternion();
  const groundLookedAt = (
    bodyId: string,
    radiusKm: number
  ): { lookedAt?: Vector3 } => {
    const body = api.sceneSystem.getBody(bodyId);
    if (!body) return {};
    const { camera } = api.cameraSystem;
    const centre = body.group.getWorldPosition(new Vector3());
    const mode = api.cameraSystem.looksAtHorizon ? 'explo' : 'educ';
    const ground = body.getClearanceRadius(mode, camera.position);
    return {
      lookedAt: pointAhead(
        camera.position,
        centre,
        camera.getWorldDirection(viewScratch),
        camera.position.distanceTo(centre) - ground,
        (LOOK_AHEAD_KM * body.getFrameRadius(mode)) / radiusKm
      ),
    };
  };

  /**
   * LA CALOTTE POLAIRE du corps ciblé (lot 10, `components/surface/PolarCap`) : chargée avec le moteur, elle remplace le sol du globe autour d'un
   * pôle. Avant le moteur dans la passe : il lit d'elle le sol sous la visée. La couture, elle, vaut pour le corps : les carreaux du globe la portent,
   * et passer d'un pôle à l'autre ne les refait pas.
   */
  let polar: {
    body: string;
    cap: import('@/components/surface/PolarCap').PolarCap;
  } | null = null;
  let polarFor: string | null = null;
  /** L'hémisphère de la caméra : elle ne voit jamais les deux pôles, une seule calotte est donc chargée. */
  let polarSouth = false;
  /** La couture existe AVANT la calotte : un carreau du globe posé pendant que le manifeste arrive la porte déjà. */
  let polarSeam: import('@/components/surface/PolarSeam').PolarSeam | null =
    null;
  let openPolarCap:
    | ((
        name: string,
        pole: 'north' | 'south',
        seam: import('@/components/surface/PolarSeam').PolarSeam
      ) => Promise<import('@/components/surface/PolarCap').PolarCap> | null)
    | null = null;
  let createPolarSeam:
    | ((
        name: string
      ) => import('@/components/surface/PolarSeam').PolarSeam | null)
    | null = null;
  /** Le numéro du chargement en cours : une réponse arrivée après un changement de cible est jetée. */
  let polarLoad = 0;
  const releaseCap = (): void => {
    polarLoad += 1;
    engine?.setPatch(null);
    polar?.cap.release();
    polar = null;
  };
  const releasePolar = (): void => {
    releaseCap();
    polarFor = null;
    polarSeam?.dispose();
    polarSeam = null;
  };
  const drivePolar = (
    name: string,
    body: ShadowBody,
    radiusKm: number,
    groundIsLowered: boolean
  ): void => {
    const moved = polarFor !== name;
    if (moved) {
      releasePolar();
      polarFor = name;
      polarSeam = createPolarSeam?.(name) ?? null;
    }
    if (!polarSeam) return;
    const { camera } = api.cameraSystem;
    const up = poleScratch
      .set(0, 1, 0)
      .applyQuaternion(body.getSpinQuaternion(spinScratch));
    const sine = camera
      .getWorldPosition(viewScratch)
      .sub(body.group.getWorldPosition(centreScratch))
      .normalize()
      .dot(up);
    // Une marge de part et d'autre de l'équateur : passer dessus ne recharge rien.
    const south = moved || Math.abs(sine) > 0.1 ? sine < 0 : polarSouth;
    if (moved || south !== polarSouth) {
      polarSouth = south;
      releaseCap();
      const load = polarLoad;
      void openPolarCap?.(name, south ? 'south' : 'north', polarSeam)
        ?.then((cap) => {
          if (load !== polarLoad) return;
          polar = { body: name, cap };
          engine?.setPatch(cap);
        })
        .catch((error: unknown) =>
          Logger.warn(`[Surface] calotte indisponible : ${String(error)}`)
        );
    }
    polar?.cap.update(body, {
      camera: api.cameraSystem.camera,
      viewportHeightPx: api.sceneSystem.renderer.domElement.clientHeight,
      radiusKm,
      groundIsLowered,
    });
  };

  type ShadowBody = NonNullable<ReturnType<typeof api.sceneSystem.getBody>>;
  let shadowBody: ShadowBody | null = null;
  let publishedShadow = '';
  /** Les ombres portées du relief et des bâtiments, `null` tant que le moteur n'est pas là ou en rendu logiciel. */
  let shadow: import('@/components/surface/GroundShadow').GroundShadow | null =
    null;
  /** `data-ground-shadow` du canvas : la force des ombres à l'écran, écrite sur CHANGEMENT ; absent quand il n'y en a pas. */
  const publishShadow = (): void => {
    const strength = shadow?.strength ?? 0;
    const value = strength > 0 ? strength.toFixed(1) : '';
    if (value === publishedShadow) return;
    publishedShadow = value;
    const canvas = api.sceneSystem.renderer.domElement;
    if (value) canvas.dataset['groundShadow'] = value;
    else delete canvas.dataset['groundShadow'];
  };
  const suspendShadow = (): void => {
    shadow?.suspend();
    glow?.suspend();
    glowBody?.setNightLightsShare(1);
    publishShadow();
    publishGlow();
  };
  /** La lueur des villes la nuit (`components/surface/NightGlow`), chargée avec le moteur. */
  let glow: import('@/components/surface/NightGlow').NightGlow | null = null;
  let glowBody: ShadowBody | null = null;
  /** Le crédit de l'image des nuits, tant qu'elle éclaire le sol : il s'ajoute à ceux du bandeau. */
  let glowCredit: string | null = null;
  const publishGlow = (): void => {
    const credit = glow?.credit ?? null;
    if (credit === glowCredit) return;
    glowCredit = credit;
    const canvas = api.sceneSystem.renderer.domElement;
    if (credit) canvas.dataset['nightGlow'] = '1';
    else delete canvas.dataset['nightGlow'];
    renderBadge();
  };
  const driveGlow = (
    name: string,
    body: ShadowBody,
    radiusKm: number,
    alreadyNight: boolean
  ): void => {
    if (!glow || !engine) return;
    if (!glow.anchor.parent || glowBody !== body) {
      body.attachSpinningChild(glow.anchor);
      glowBody = body;
    }
    const { camera } = api.cameraSystem;
    glow.update({
      camera,
      sunWorld: body.sunWorld,
      body: name,
      layerRadius: body.layerRadius,
      radiusKm,
      groundRadiusKm: engine.groundRadiusKm,
      aim: body.worldPointToGeographic(camera.position.clone()),
      alreadyNight,
    });
    // La coque des lumières vues de l'orbite s'efface à mesure que le sol s'éclaire.
    body.setNightLightsShare(glow.shellShare);
    publishGlow();
  };
  const driveShadow = (
    name: string,
    body: ShadowBody,
    radiusKm: number
  ): void => {
    if (!shadow || !engine) return;
    if (!shadow.anchor.parent || shadowBody !== body) {
      shadow.suspend();
      body.attachSpinningChild(shadow.anchor);
      shadowBody = body;
    }
    const built = buildings;
    const ground = engine;
    shadow.update(api.sceneSystem.renderer, {
      camera: api.cameraSystem.camera,
      sunWorld: body.sunWorld,
      layerRadius: body.layerRadius,
      radiusKm,
      groundRadiusKm: ground.groundRadiusKm,
      body: name,
      casters: (function* () {
        yield* ground.groundMeshes();
        if (polar) yield* polar.cap.groundMeshes();
        if (built) yield* built.meshes();
      })(),
      cut: polar?.cap.cut ?? null,
      version: `${globeState?.painted ?? 0}/${globeState?.level ?? 0}|${publishedBuildings}|${polar?.cap.signature ?? ''}`,
    });
    publishShadow();
  };

  /** Jeu à attacher (mosaïque ou couche datée), créé avec le moteur (`config/surfaceTilesets.ts`). */
  let chooseTileset: ReturnType<
    typeof import('@/config/surfaceTilesets').createDatedChooser
  > | null = null;

  /** Édition comparée et rideau (lot 50, pas 2), chargés avec le moteur. */
  let compareFor:
    typeof import('@/config/surfaceTilesets').compareEdition | null = null;
  let regionalFor:
    | ((
        name: string
      ) =>
        | (typeof import('@/config/surfaceTilesets').REGIONAL_TILESETS extends ReadonlyMap<
            string,
            infer R
          >
            ? R
            : never)
        | null)
    | null = null;
  let curtain:
    import('@/components/surface/compareCurtain').CompareCurtain | null = null;

  let loadHeights:
    typeof import('@/config/surfaceHeights').loadBodyHeights | null = null;
  let heightsFor:
    typeof import('@/config/surfaceHeights').heightsForGrid | null = null;
  /** Reliefs lus par corps, un par grille d'imagerie ; absent = pas encore demandé. */
  const heights = new Map<
    string,
    import('@/config/surfaceHeights').LoadedHeights[]
  >();
  const heightsLoading = new Set<string>();

  /**
   * Charge les manifestes de hauteurs d'un corps, une fois.
   *
   * Tant qu'ils n'ont pas répondu, le moteur n'attache rien : sans cela le premier attachement se
   * ferait sans relief, le second avec, et le détachement intermédiaire remettrait le plancher
   * d'approche à la finesse de la texture livrée — la caméra remonterait toute seule.
   */
  function ensureHeights(body: string): 'pending' | 'ready' {
    if (heights.has(body)) return 'ready';
    if (!loadHeights) return 'pending';
    if (heightsLoading.has(body)) return 'pending';
    heightsLoading.add(body);
    void loadHeights(body, (message) => Logger.warn(message))
      .then((loaded) => heights.set(body, loaded))
      .finally(() => heightsLoading.delete(body));
    return 'pending';
  }

  async function loadEngine(): Promise<void> {
    const [
      { PlanetarySurfaceEngine },
      { createDatedChooser, compareEdition, REGIONAL_TILESETS },
      { loadBodyHeights, heightsForGrid },
      { createCompareCurtain },
      { createCloudShell },
      { GroundShadow },
      { NightGlow },
      { PolarCap },
      { PolarSeam },
      { parsePolarHeights, POLAR_CAPS },
    ] = await Promise.all([
      import('@/components/surface/PlanetarySurfaceEngine'),
      import('@/config/surfaceTilesets'),
      import('@/config/surfaceHeights'),
      import('@/components/surface/compareCurtain'),
      import('./cloudShell'),
      import('@/components/surface/GroundShadow'),
      import('@/components/surface/NightGlow'),
      import('@/components/surface/PolarCap'),
      import('@/components/surface/PolarSeam'),
      import('@/config/polarCaps'),
      // Les libellés du rideau (`i18n/deferredMessages`, lot 52).
      loadDeferredMessages(),
    ]);
    const software = isSoftwareRenderer(api.sceneSystem.renderer);
    cloudShell = createCloudShell({
      // Des carreaux de nuages, pas de sol : un tiers du budget du sol suffit, et il borne la mémoire GPU.
      budget: {
        maxTiles: software ? 12 : 40,
        maxConcurrentLoads: software ? 2 : 4,
      },
      interior: !software,
      hold: !software,
    });
    chooseTileset = createDatedChooser({
      date: () => api.orbitalMechanics.simulationDate,
    });
    compareFor = compareEdition;
    regionalFor = (name) => REGIONAL_TILESETS.get(name) ?? null;
    curtain = createCompareCurtain(api.sceneSystem.renderer.domElement);
    loadHeights = loadBodyHeights;
    heightsFor = heightsForGrid;
    const forcedBudget = debugTileBudget();
    // Pas en rendu logiciel, où chaque pixel compte. `?ground-shadow=0` ou `=1` force, pour une mesure A/B sur le même build.
    const shadowChoice = new URLSearchParams(location.search).get(
      'ground-shadow'
    );
    if (shadowChoice === '1' || (shadowChoice !== '0' && !software))
      shadow = new GroundShadow(isMobile() ? 1024 : 2048);
    // `?night-glow=0` coupe la lueur, pour comparer sur le même build.
    if (new URLSearchParams(location.search).get('night-glow') !== '0')
      glow = new NightGlow();
    const budget =
      forcedBudget ??
      surfaceTileBudget(BOOT_QUALITY_PROFILE.surfaceTiles, software);
    const decorate = (material: Material): void => {
      shadow?.install(material);
      glow?.install(material);
    };
    // `?polar-cap=0` rend le pôle au globe, pour comparer sur le même build.
    const noCap = new URLSearchParams(location.search).get('polar-cap') === '0';
    createPolarSeam = (name) =>
      !noCap && POLAR_CAPS.some((cap) => cap.body === name)
        ? new PolarSeam()
        : null;
    openPolarCap = (name, pole, seam) => {
      const set = POLAR_CAPS.find(
        (cap) => cap.body === name && cap.pole === pole
      );
      if (!set) return null;
      const load = async (): Promise<InstanceType<typeof PolarCap>> => {
        const response = await fetch(`/${set.relief.manifestPath}`);
        if (!response.ok) throw new Error(`manifeste ${response.status}`);
        const relief = parsePolarHeights(await response.json());
        return new PolarCap(set, relief, seam, {
          budget,
          software,
          decorate,
          onChange: () => onState(globeState),
        });
      };
      return load();
    };
    engine = new PlanetarySurfaceEngine({
      budget,
      // Un budget forcé (`?debug-tiles`) ou borné en rendu logiciel reste ce qu'il est : le
      // rendu logiciel de la CI tient 3,6 i/s à 126 carreaux (mesuré le 2026-10-23).
      scaleBudgetToTileSize: forcedBudget === null && !software,
      decorate: (material) => {
        decorate(material);
        polarSeam?.install(material);
      },
      onState,
      // La finesse servie a changé : `CameraSystem` ne repose ses bornes d'approche qu'à la
      // sélection, il faut donc le lui dire, sinon la descente reste plafonnée par la
      // texture livrée.
      onImageryWidthChanged: () => api.cameraSystem.refreshApproachBounds(),
    });
  }

  checkbox.addEventListener('change', () => {
    enabled = checkbox.checked;
    writeStored(enabled);
    if (!enabled) disable();
  });
  bodySelect.addEventListener('change', () => {
    const name = controlsFor;
    if (!name) return;
    if (bodySelect.value === 'off') hiddenBodies.add(name);
    else hiddenBodies.delete(name);
    if (bodySelect.value === 'false-colour') falseColourBodies.add(name);
    else falseColourBodies.delete(name);
  });
  baseSelect.addEventListener('change', () => {
    choice = baseSelect.value as SurfaceChoiceId;
    compareWrapper.hidden = choice !== 'sentinel-2';
  });
  compareSelect.addEventListener('change', () => {
    compareYear = compareSelect.value ? Number(compareSelect.value) : null;
  });

  renderLabels();
  onLocaleChange(renderLabels);
  onUnitSystemChange(() => renderBadge());
  window.addEventListener('resize', placeBadge);
  // Le bandeau des éphémérides manquantes occupe la même bande : quand il paraît, change de
  // taille ou disparaît, on relit sa position réelle (cf. `ui/ephemerisNotice`).
  window.addEventListener(NOTICE_CHANGED, placeBadge);
  window.addEventListener(TOUR_CLEARANCE_CHANGED, placeBadge);
  // La fiche du corps s'ouvre et se ferme sans événement : on relit sa position quand elle change.
  const bodyInfoPanel = document.getElementById('body-info');
  const panelWatcher = bodyInfoPanel ? new MutationObserver(placeBadge) : null;
  if (bodyInfoPanel && panelWatcher) {
    panelWatcher.observe(bodyInfoPanel, {
      attributes: true,
      attributeFilter: ['hidden', 'class'],
    });
    bodyInfoPanel.addEventListener('transitionend', placeBadge);
  }
  const unsubscribe = api.animationSystem.onFrame(tick);

  return {
    heightSource: () => {
      const body = engine?.attachedBody;
      const source = engine?.heightSource() ?? null;
      return body && source ? { body, source } : null;
    },
    dispose: () => {
      unsubscribe();
      disposed = true;
      skyLook?.dispose();
      skyLook = null;
      panelWatcher?.disconnect();
      bodyInfoPanel?.removeEventListener('transitionend', placeBadge);
      window.removeEventListener('resize', placeBadge);
      window.removeEventListener(TOUR_CLEARANCE_CHANGED, placeBadge);
      glow?.dispose();
      glow = null;
      engine?.dispose();
      engine = null;
      cloudShell?.dispose();
      cloudShell = null;
      curtain?.dispose();
      curtain = null;
      badge.remove();
      wrapper.remove();
      bodyWrapper.remove();
      weatherLink.remove();
      baseWrapper.remove();
      compareWrapper.remove();
    },
    showBodyImagery: (name, falseColour) => {
      hiddenBodies.delete(name);
      if (falseColour) falseColourBodies.add(name);
      else falseColourBodies.delete(name);
      if (controlsFor === name) bodySelect.value = bodyMode(name);
    },
    base: () => choice,
    setBase: (id) => {
      baseSelect.value = id;
      if (baseSelect.value !== id) return false;
      choice = id;
      compareWrapper.hidden = choice !== 'sentinel-2';
      return true;
    },
  };
}

/**
 * Ce que le bandeau dit quand une calotte polaire est à l'écran : sous la caméra, elle porte le titre et le globe s'ajoute ; ailleurs, l'inverse.
 * Les deux sources sont créditées dès qu'elles se voient.
 */
function withPolarCap(
  globe: SurfaceImageryState | null,
  cap: { state: SurfaceImageryState; main: boolean } | null
): SurfaceImageryState | null {
  if (!cap || !globe) return globe;
  const sourceOf = (state: SurfaceImageryState) => ({
    tilesetId: state.tilesetId,
    title: state.title,
    credit: state.credit,
    acquired: state.acquired,
    acquiredBasis: state.acquiredBasis,
    day: state.day,
  });
  const [main, other] = cap.main ? [cap.state, globe] : [globe, cap.state];
  // Une calotte tirée de la mosaïque du globe n'est pas une seconde image : elle ne se cite pas deux fois.
  return {
    ...main,
    others:
      cap.state.title === globe.title
        ? globe.others
        : [...globe.others, sourceOf(other)],
  };
}

/**
 * Un nombre décimal dans la langue de la page. Le séparateur n'est pas le même des deux côtés :
 * `toFixed` écrivait « 1.20 fois plus grande » en français, où la virgule est de rigueur.
 */
function decimals(value: number, digits: number): string {
  return new Intl.NumberFormat(intlLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Mois et année de l'intervalle décrit : la campagne, pas un jour précis qu'elle n'a pas. */
function formatMonth(ms: number): string {
  return new Date(ms).toLocaleDateString(intlLocale(), {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/**
 * Mètres (ou pieds) tant que c'est lisible, kilomètres (ou miles) au-delà : 83 m/px et 1,3 km/px
 * se lisent mal ensemble. L'unité suit le bouton d'unités.
 */
function formatResolution(metres: number): string {
  if (!Number.isFinite(metres)) return 'n/a';
  const length = convertHeightKm(metres / 1000);
  const small = length.unit === 'm' || length.unit === 'ft';
  // Sous l'unité, des décimales : une orthophoto à 0,3 m s'affichait « 0 m/pixel ».
  const digits = small
    ? length.value >= 10
      ? 0
      : length.value >= 1
        ? 1
        : 2
    : length.value >= 10
      ? 0
      : 1;
  const text = decimals(length.value, digits);
  return `${text} ${length.unit}`;
}
