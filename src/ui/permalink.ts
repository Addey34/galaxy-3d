import type { LayerChange, SceneChange } from '@/core/viewState';
import { splitLocalePath, withLocalePrefix } from '@/core/localePath';
import { getLocale, onLocaleChange } from '@/i18n';
import { LOCALE_PATH } from '@/i18n/locales';
import {
  parsePermalink,
  pathnameForBody,
  serializePermalink,
  type PermalinkViewAngles,
} from '@/core/permalink';
import {
  eclipseFocusBody,
  eclipseFromPathname,
  eclipseViewFrom,
  eclipsePathname,
  eclipseStillDescribed,
  type EclipseEvent,
} from '@/core/eclipsePages';
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import type { PlanetNavigation } from './planetNav';
import type { ModeSwitcher } from './modeSwitcher';
import type { PlaybackControls } from './playback';

const MS_PER_DAY = 86_400_000;

/** Ce que le bouton Partager ajoute à l'adresse en plus de la caméra (lot 60). */
export interface PermalinkSharedState {
  scene?: SceneChange[];
  layers?: LayerChange[];
  field?: LayerChange[];
}

export interface PermalinkController {
  applyInitialState(): void;
  /**
   * Synchronise l'URL depuis l'état courant. `view` est optionnel et volontairement PAS
   * lu automatiquement depuis la caméra à chaque appel : la plupart des interactions
   * (changer de corps, de date, de mode) invalident le cadrage précédemment partagé — sans
   * `view`, ces params sont retirés de l'URL. Seul le bouton Partager (`ui/share.ts`) capture
   * l'angle courant et le passe explicitement ici.
   */
  sync(view?: PermalinkViewAngles, extra?: PermalinkSharedState): void;
  /**
   * Suspend `sync()` (no-op tant que suspendu) — utilisé par `ui/tourPlayer.ts` pour ne pas
   * écraser le permalien de l'utilisateur à chaque étape intermédiaire d'un tour scénarisé.
   * Lever la suspension ne resynchronise pas automatiquement : appeler `sync()` explicitement.
   */
  setSuspended(suspended: boolean): void;
}

/** Attend que le vol caméra en cours se termine (ou le délai max), puis appelle `then`. */
export interface PermalinkEclipseHooks {
  /** Fige la lecture à l'arrivée sur une éclipse, comme le panneau d'événements. */
  playback?: Pick<PlaybackControls, 'pause'>;
  /** Éclipse que l'adresse nomme après chaque écriture (`null` dès qu'elle ne la nomme plus). */
  onEclipseAddress?: (event: EclipseEvent | null) => void;
  /** Tourne la caméra vers une formation nommée du corps (`?place=`, lot 55). */
  lookAtPlace?: (body: string, place: string) => void;
}

/**
 * Un module chargé à la demande qui possède une entrée d'historique à lui (la vue du voisinage
 * solaire, GAL-UNIVERSE-004) la déclare ici : il reçoit chaque Retour ou Suivant AVANT le permalien
 * solaire et répond `true` quand le mouvement n'était que le sien. Le permalien solaire n'y touche
 * alors pas : son gestionnaire reselectionne le corps, ce qui relance le vol de la caméra et ferait
 * perdre le cadrage du Système solaire. L'ordre ne se règle pas avec les phases d'écoute (capture ou
 * non) : Chromium appelle les écouteurs d'une même cible dans l'ordre où ils ont été ajoutés, et un
 * module chargé plus tard passe donc toujours après celui-ci.
 */
/** Plusieurs modules peuvent en avoir une (la vue stellaire, l'inspection d'un engin) : chacun répond pour lui. */
const historyOwners = new Set<(event: PopStateEvent) => boolean>();

export function claimHistory(owner: (event: PopStateEvent) => boolean): void {
  historyOwners.add(owner);
}

export function setupPermalinks(
  om: OrbitalMechanics,
  navigation: PlanetNavigation,
  modeSwitcher: ModeSwitcher,
  validBodies: ReadonlySet<string>,
  camera: CameraSystem,
  eclipseHooks: PermalinkEclipseHooks = {},
  /**
   * Tout ce qui peut être SÉLECTIONNÉ, y compris les objets d'instrument. Distinct de
   * `validBodies`, qui ne contient que les corps AYANT UNE PAGE : un chemin `/voyager1/`
   * n'existe pas et ne doit pas être écrit, alors que `?body=voyager1` doit être relu.
   * Sans cette distinction, l'application écrivait une adresse qu'elle refusait ensuite de
   * rouvrir : sélectionner une sonde, partager le lien, et le lien ramenait à la vue d'ensemble.
   */
  selectableBodies: ReadonlySet<string> = validBodies
): PermalinkController {
  let applying = false;
  let suspended = false;
  // Le corps que décrit l'entrée d'historique COURANTE (`overview` = vue d'ensemble). C'est lui qui
  // sépare une navigation d'une simple mise à jour : choisir un AUTRE corps ajoute une entrée (le
  // bouton Retour le restaure), tout le reste (date, mode, partage, même corps) réécrit l'entrée.
  let entryBody = 'overview';
  const writeUrl = (url: string, body: string | null): void => {
    const next = body ?? 'overview';
    const same = next === entryBody;
    // Une réécriture garde l'état de l'entrée : les vues secondaires y tiennent leur profondeur.
    window.history[same ? 'replaceState' : 'pushState'](
      same ? window.history.state : null,
      '',
      url
    );
    entryBody = next;
  };
  // Éclipse nommée par le chemin d'ENTRÉE (`/eclipse/2026-08-12/`). Recalculée une seule fois :
  // tant que l'état la décrit, l'adresse la garde ; dès qu'il ne la décrit plus, elle est
  // oubliée et l'adresse redevient le permalien ordinaire, sans retour possible.
  let eclipse: EclipseEvent | null =
    eclipseFromPathname(window.location.pathname) ?? null;

  const sync = (
    view?: PermalinkViewAngles,
    extra?: PermalinkSharedState
  ): void => {
    // Un saut qui ATTEND ses octets (lot 17C) n'est pas encore la scène : écrire l'adresse
    // maintenant la ferait décrire l'instant d'avant, et pire, `eclipse` serait effacé alors
    // que la page d'éclipse est justement en train d'atteindre son pic. `onDateSettled`
    // rappelle cette fonction dès que le saut s'applique.
    if (applying || suspended || om.pendingJumpDate !== null) return;
    const selectedBody = navigation.getSelectedBody();
    if (
      eclipse &&
      !view &&
      eclipseStillDescribed(eclipse, selectedBody, om.simulationDate)
    ) {
      // L'état décrit encore l'éclipse : son adresse indexable reste la bonne. Ni `?date=` ni
      // `?body=` — le chemin les porte, et deux URL pour un même contenu est précisément ce
      // que le canonique existe pour éviter. Le mode, lui, n'est pas porté par le chemin.
      const eclipseUrl = `${eclipsePathname(
        eclipse,
        splitLocalePath(window.location.pathname).prefix
      )}${serializePermalink(
        { mode: modeSwitcher.getMode() },
        window.location.search
      )}${window.location.hash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (eclipseUrl !== currentUrl) writeUrl(eclipseUrl, selectedBody);
      eclipseHooks.onEclipseAddress?.(eclipse);
      return;
    }
    if (eclipse) {
      eclipse = null;
      eclipseHooks.onEclipseAddress?.(null);
    }
    // Le CHEMIN suit la sélection, il n'est plus seulement lu. Chaque corps a déjà son adresse
    // indexable ; la parcourir sans recharger, c'est la lui rendre. `serializePermalink` voit
    // ce chemin et omet alors `?body=`, devenu redondant. Cf. `pathnameForBody`.
    const nextPathname = pathnameForBody(
      selectedBody,
      validBodies,
      window.location.pathname
    );
    const nextSearch = serializePermalink(
      {
        mode: modeSwitcher.getMode(),
        body: selectedBody ?? undefined,
        date: om.simulationDate,
        view,
        scene: extra?.scene,
        layers: extra?.layers,
        field: extra?.field,
      },
      window.location.search,
      nextPathname
    );
    const nextUrl = `${nextPathname}${nextSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) writeUrl(nextUrl, selectedBody);
  };

  /**
   * Un saut de date peut ATTENDRE ses octets depuis le lot 17C : l'adresse se resynchronise
   * donc quand il s'applique, et pas seulement quand l'interface le demande. Sans cela,
   * `?date=2080-03-01` était réécrit avec la date du démarrage, et l'adresse décrivait un
   * instant que la scène n'affichait plus (mesuré sur le build).
   */
  om.onDateSettled(() => sync());

  const applyInitialState = (popped = false): void => {
    // Une ancienne entrée garde l'adresse de la langue d'alors : la langue CHOISIE prime.
    if (popped) alignLocalePath();
    const state = parsePermalink(
      window.location.search,
      selectableBodies,
      window.location.pathname
    );
    // L'entrée que le navigateur vient de rouvrir décrit CE corps : l'écriture qui suit la
    // restauration la réécrit au lieu d'en ajouter une.
    const pathEclipse = eclipseFromPathname(window.location.pathname);
    entryBody =
      state.body ??
      (pathEclipse && eclipseFocusBody(pathEclipse)) ??
      'overview';
    // Pendant une visite guidée, la caméra est à la visite : le navigateur a changé d'entrée, mais
    // le corps suivi ne bouge pas, et la fin de la visite écrira l'adresse.
    if (popped && suspended) return;
    if (popped) {
      // Retour/Suivant : seul le corps est restauré, vue d'ensemble comprise. La date, le mode, le
      // cadrage et la formation ne sont pas une destination (un Retour qui remonterait l'horloge ou
      // basculerait de mode surprendrait), et aucune entrée n'est ajoutée.
      state.mode = state.date = state.view = state.place = undefined;
      state.body = entryBody;
    }
    // Une page d'éclipse porte sa date et son corps dans le CHEMIN (la CSP interdit de les
    // transmettre par un script en ligne). La query, si quelqu'un en ajoute une, prime encore.
    if (pathEclipse) {
      if (!popped) state.date ??= pathEclipse.date;
      state.body ??= eclipseFocusBody(pathEclipse);
    }
    if (!state.mode && !state.body && !state.date && !state.view) return;

    applying = true;
    try {
      if (state.mode) modeSwitcher.setMode(state.mode);
      if (state.date) {
        const deltaDays =
          (state.date.getTime() - om.simulationDate.getTime()) / MS_PER_DAY;
        om.addTimeOffset(deltaDays);
      }
      if (state.body) navigation.selectBody(state.body);
      // Au pic, et pas une seconde plus tard : sans pause, l'horloge repart en temps réel et
      // l'état cesse de décrire l'éclipse avant même que le visiteur l'ait regardée.
      if (pathEclipse && !popped) eclipseHooks.playback?.pause();
    } finally {
      applying = false;
    }

    const view = state.view;
    if (view && state.body) {
      // Le cadrage précis n'a de sens qu'une fois le vol vers le corps sélectionné terminé :
      // appliqué plus tôt, le tween en cours l'écraserait à son arrivée.
      camera.whenSettled(() => {
        camera.applyViewAngles(view.azimuthDeg, view.polarDeg, view.distance);
        sync(view);
      });
    } else if (state.place && state.body && eclipseHooks.lookAtPlace) {
      // La formation n'est cadrée qu'après le vol, par le module qui le fait déjà pour la
      // recherche ; l'adresse réécrite ne la garde pas, c'est une ouverture, pas un état.
      eclipseHooks.lookAtPlace(state.body, state.place);
      sync();
    } else if (pathEclipse && !popped && state.body) {
      // Aucun angle demandé : on impose celui qui MONTRE l'éclipse (cf. eclipseViewFrom),
      // une fois le vol terminé, sinon le tween écraserait la pose.
      const from = eclipseViewFrom(pathEclipse);
      if (from)
        camera.whenSettled(() => {
          camera.viewFromBody(from);
          sync();
        });
      else sync();
    } else {
      sync();
    }
  };

  // La LANGUE du chemin suit celle que le visiteur choisit (lot 56). Depuis `/fr/moon/`, choisir
  // l'anglais écrit `/moon/` : sans cela, un rechargement relirait `/fr/` et rendrait le français
  // contre son choix, puisque le chemin décide de la langue au démarrage (`localeOfPathname`). La
  // vue d'ensemble reste `/`, qu'aucune langue ne préfixe.
  const alignLocalePath = (): void => {
    const { prefix, segments } = splitLocalePath(window.location.pathname);
    const wanted = LOCALE_PATH[getLocale()];
    if (segments.length === 0 || prefix === wanted) return;
    const next = withLocalePrefix(wanted, `/${segments.join('/')}/`);
    window.history.replaceState(
      window.history.state,
      '',
      `${next}${window.location.search}${window.location.hash}`
    );
  };
  onLocaleChange(alignLocalePath);

  window.addEventListener('popstate', (event) => {
    let owned = false;
    for (const owner of historyOwners) owned = owner(event) || owned;
    if (!owned) applyInitialState(true);
  });
  return {
    applyInitialState,
    sync,
    setSuspended: (v) => {
      suspended = v;
    },
  };
}
