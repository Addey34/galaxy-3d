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

export interface TourXRView {
  title: string;
  /** « 3 / 9 », déjà localisée par la visite. */
  progress: string;
  caption: string;
  /** La visite attend un geste (« Suivant » est possible). */
  canAdvance: boolean;
  /** Une étape d'engin (approche, inspection) a été passée : pas proposée en immersion. */
  craftSkipped?: boolean;
}

export interface TourXRCommands {
  next(): void;
  close(): void;
}

type ViewListener = (view: TourXRView | null) => void;
type FocusListener = (body: string) => void;

let presenting = false;
let view: TourXRView | null = null;
let commands: TourXRCommands | null = null;
const viewListeners = new Set<ViewListener>();
let focusListener: FocusListener | null = null;

export const xrTourBridge = {
  /** La session immersive dit si elle est en cours. */
  setPresenting(value: boolean): void {
    presenting = value;
    if (!value) focusListener = null;
  },
  isPresenting: (): boolean => presenting,

  /** La visite publie sa vue (ou `null` quand elle se ferme) et ses commandes. */
  publish(next: TourXRView | null, cmds: TourXRCommands | null): void {
    view = next;
    commands = next ? cmds : null;
    for (const listener of viewListeners) listener(view);
  },
  current: (): TourXRView | null => view,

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
  requestFocus(body: string): boolean {
    if (!presenting || !focusListener) return false;
    focusListener(body);
    return true;
  },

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
