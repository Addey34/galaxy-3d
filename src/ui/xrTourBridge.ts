/**
 * Pont entre le lecteur de visites (DOM, `ui/tourPlayer`) et la session immersive (`ui/webxr`)
 * (GAL-IMMERSIVE-EXPLORATION-003). Les deux modules sont chargés à la demande et ne se connaissent pas :
 * ils se parlent par ce point unique, sans dépendance, qui ne porte AUCUNE étape nouvelle (le vocabulaire
 * des visites reste fermé) mais seulement leur présentation.
 *
 * - La visite PUBLIE ce qu'elle montre (progression, légende, attente d'un geste) et accepte les commandes
 *   « suivant » et « fermer ».
 * - La session PUBLIE qu'elle est en cours, demande à être placée devant un corps (`flyTo` en XR est un saut
 *   discret du joueur, le vol de caméra n'existe pas en stéréo) et envoie les gestes de la manette.
 */
import type { StaticXRLimit } from '@/registry/tours/catalogue';

export interface TourXRView {
  title: string;
  /** « 3 / 9 », déjà localisée par la visite. */
  progress: string;
  caption: string;
  /** La visite attend un geste (« Suivant » est possible). */
  canAdvance: boolean;
  /** Ce que la visite a demandé et que l'immersion ne reproduit PAS (dit sur le panneau, jamais caché). */
  limits?: readonly XRLimit[];
}

/** `craft` : approche ou inspection d'un engin ; `view` : point de vue `from`/`side` ; `dive` : plongée sur un lieu ; `place` : objet sans corps dans la scène (une sonde), le joueur ne peut pas s'y rendre. */
export type XRLimit = StaticXRLimit | 'place';

export interface TourXRCommands {
  next(): void;
  close(): void;
}

type ViewListener = (view: TourXRView | null) => void;
/** Une demande de placement du joueur : `radii` = distance d'arrivée en rayons du corps (étape `distanceRadii`). */
export interface FocusRequest {
  body: string;
  radii?: number;
  /** Visite qui la demande (`epoch()` à l'instant de la demande) : périmée si la visite est close ou remplacée. */
  epoch: number;
}
/** Vrai si la session a pris la demande en charge (le corps existe dans la scène). */
type FocusListener = (request: FocusRequest) => boolean;

let presenting = false;
let view: TourXRView | null = null;
let commands: TourXRCommands | null = null;
const viewListeners = new Set<ViewListener>();
let focusListener: FocusListener | null = null;
let epoch = 0;
let settling = false;

export const xrTourBridge = {
  /** La session immersive dit si elle est en cours. */
  setPresenting(value: boolean): void {
    presenting = value;
    if (!value) {
      focusListener = null;
      settling = false;
    }
  },
  isPresenting: (): boolean => presenting,

  /** La visite publie sa vue (ou `null` quand elle se ferme) et ses commandes. */
  publish(next: TourXRView | null, cmds: TourXRCommands | null): void {
    // Une visite close ou remplacée change d'identité : ses placements encore en attente deviennent périmés.
    if (!next || !view || next.title !== view.title) epoch++;
    view = next;
    commands = next ? cmds : null;
    for (const listener of viewListeners) listener(view);
  },
  current: (): TourXRView | null => view,
  /** Nombre d'abonnés à la vue (bancs : une session close n'en laisse aucun). */
  listenerCount: (): number => viewListeners.size,

  /** La session s'abonne à la vue ; la vue courante est rendue tout de suite. Rend le désabonnement. */
  subscribe(listener: ViewListener): () => void {
    viewListeners.add(listener);
    listener(view);
    return () => viewListeners.delete(listener);
  },

  /** La session accepte de placer le joueur devant un corps quand la visite le demande. */
  onFocusRequest(listener: FocusListener | null): void {
    focusListener = listener;
  },
  /** Vrai si la session a pris la demande en charge (sinon la visite garde son vol de caméra). */
  requestFocus(body: string, radii?: number): boolean {
    if (!presenting || !focusListener) return false;
    return focusListener({ body, radii, epoch });
  },
  /** Identité de la visite courante : change quand elle se ferme ou qu'une autre la remplace. */
  epoch: (): number => epoch,

  /** La session dit qu'un saut est demandé et pas encore appliqué : la visite n'avance pas, la légende attend. */
  setSettling(value: boolean): void {
    settling = value;
  },
  isSettling: (): boolean => settling,

  /** Gestes de la manette. Rendent `false` quand aucune visite n'écoute. */
  next(): boolean {
    if (!commands || !view?.canAdvance) return false;
    commands.next();
    return true;
  },
  close(): boolean {
    if (!commands) return false;
    commands.close();
    return true;
  },
};
