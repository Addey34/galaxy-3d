/**
 * Contrôles de lecture : play/pause et vitesse de simulation (#play-pause-btn, #speed-range).
 *
 * `om.setSimulationSpeed(scale)` prend un ratio SIGNÉ par rapport au temps réel. Le curseur est
 * bidirectionnel et exponentiel, du 1:1 au centre à un an simulé par seconde réelle au bord,
 * dans les deux sens (cf. `ui/speedSlider`, qui porte toute l'arithmétique).
 *
 * La liste discrète que ce bandeau citait jusqu'au 2026-09-24 (« 3 600, 10 800, 21 600 ») est
 * SUPERSEDED depuis longtemps : budgéter pour 21 600x se tromperait d'un facteur 1 461, ce qui
 * compte pour tout ce qui charge de la donnée contre l'horloge.
 *
 * Depuis la phase 17D la vitesse est PLAFONNÉE à ce que la connexion soutient, et le plafond est
 * dit à l'écran : la date reste exacte plutôt que d'attendre des octets en silence.
 */
import type { AnimationSystem } from '@/components/systems/AnimationSystem';
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import { onLocaleChange, t } from '@/i18n';
import {
  applyCeiling,
  scaleFromSlider,
  sliderFromScale,
  speedLabel,
  SPEED_SLIDER_CENTER,
  type CappedSpeed,
} from './speedSlider';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createPlaybackIcon(paused: boolean): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '11');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 11 13');
  svg.setAttribute('fill', 'currentColor');

  if (paused) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M1 0.8L10.5 6.5L1 12.2V0.8Z');
    svg.append(path);
  } else {
    for (const x of ['0', '7.2']) {
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', x);
      rect.setAttribute('y', '0');
      rect.setAttribute('width', '3.8');
      rect.setAttribute('height', '13');
      rect.setAttribute('rx', '1.4');
      svg.append(rect);
    }
  }

  return svg;
}

/** Poignée exposée au panneau date-heure pour revenir au temps réel (bouton reset). */
export interface PlaybackControls {
  selectRealtime(): void;
  /** Met la simulation en pause et synchronise le bouton lecture/pause. */
  pause(): void;
  /** La lecture est-elle en pause ? */
  isPaused(): boolean;
  /** Reprend la lecture, à la vitesse inchangée, et synchronise le bouton. */
  resume(): void;
  /**
   * Relit le plafond de vitesse mesuré et réapplique la vitesse s'il a bougé.
   *
   * Appelée à chaque image par la composition : au démarrage aucun débit n'est encore mesuré,
   * donc le plafond n'existe pas, et il apparaît quand les premières fenêtres sont arrivées.
   * Le calcul complet n'a lieu que si le débit ou le jour affiché a changé.
   */
  syncCeiling(): void;
  /**
   * Une visite impose cette vitesse (signée, en secondes simulées par seconde réelle) : l'horloge,
   * le curseur, le libellé et l'ARIA la disent ensemble, plafond du lien compris. La vitesse
   * demandée par le visiteur n'est pas touchée. C'est le SEUL chemin d'une visite vers la vitesse :
   * elle n'écrit ni l'horloge ni le DOM.
   */
  borrowSpeed(scale: number): void;
  /**
   * La visite rend la main : la vitesse DEMANDÉE avant elle, signe compris, revient partout. Sans
   * effet si aucune vitesse n'était empruntée, ce qui laisse intact le réglage du visiteur.
   */
  releaseSpeed(): void;
  /** La vitesse demandée ou empruntée, avant le plafond de la connexion (menu du casque). */
  speed(): number;
  /** Le visiteur demande cette vitesse sans passer par le curseur : même effet que de le déplacer. */
  askSpeed(scale: number): void;
  /** Le libellé affiché au bureau, plafond compris. */
  speedText(): string;
}

/**
 * Ce que la connexion soutient, en secondes simulées par seconde réelle, ou `null` s'il n'y a
 * rien à plafonner. Fourni par la composition, qui seule connaît le service d'éphémérides.
 */
export type PlaybackCeiling = () => number | null;

const playPauseBtn = document.getElementById('play-pause-btn')!;
const speedRange = document.getElementById('speed-range') as HTMLInputElement;
const speedValue = document.getElementById('speed-value')!;

/**
 * Applique une vitesse déjà RÉSOLUE (plafond du lien compris) : l'horloge, la
 * poignée, le libellé et l'ARIA, d'une seule voix.
 *
 * Décision du § 9b du plan du lot 17, prise le 2026-09-24 : la date reste exacte (D3), et c'est
 * le curseur qui renonce, en le disant. Le plafond est mesuré (`core/playbackBudget` sur le
 * débit de `core/transferRate`) ; l'arithmétique vit dans `ui/speedSlider`, ce module ne fait
 * que la câbler au DOM.
 */
function applySpeed(applied: CappedSpeed, om: OrbitalMechanics): void {
  const { scale, sliderValue: value, limited } = applied;
  const label = limited
    ? `${speedLabel(scale)} · ${t('speed.limited')}`
    : speedLabel(scale);
  om.setSimulationSpeed(scale);
  speedRange.value = String(value);
  speedRange.setAttribute('aria-valuetext', label);
  speedValue.textContent = label;
  // Lu par la garde e2e : un plafond ANNONCÉ doit être celui qui a servi.
  if (limited) speedRange.dataset['capped'] = String(Math.abs(scale));
  else delete speedRange.dataset['capped'];
}

export function setupPlayback(
  anim: AnimationSystem,
  om: OrbitalMechanics,
  ceiling: PlaybackCeiling = () => null
): PlaybackControls {
  let cap: number | null = null;
  /**
   * La position que l'utilisateur a DEMANDÉE, distincte de celle qu'on affiche.
   *
   * Défaut trouvé en relisant ce fichier : sans cette mémoire, un plafonnement passager était
   * définitif. La poignée revenant sur le plafond, la valeur du curseur DEVENAIT la vitesse
   * plafonnée, et une amélioration du lien ne rendait plus la vitesse demandée : un creux de
   * connexion de trois secondes aurait brimé la lecture pour le reste de la session.
   */
  let askedValue = SPEED_SLIDER_CENTER;
  /**
   * La position de curseur que la vitesse d'une VISITE représente, ou `null`.
   * Constaté sur la production le 2026-11-12 : une visite qui écrivait l'horloge en direct laissait
   * le curseur et le libellé sur une autre vitesse que celle qui s'appliquait, puis remettait 1:1
   * en dur. Trois choses se distinguent : la demande du visiteur (`askedValue`, que la visite ne
   * touche JAMAIS), l'emprunt de la visite, et ce qui s'applique (l'un des deux, plafonné).
   */
  let borrowed: number | null = null;
  const apply = (): void =>
    applySpeed(applyCeiling(borrowed ?? askedValue, cap), om);
  // Synchronise l'icône, les classes et l'ARIA du bouton sur l'état de pause donné.
  const syncPauseButton = (paused: boolean): void => {
    playPauseBtn.replaceChildren(createPlaybackIcon(paused));
    playPauseBtn.classList.toggle('is-paused', paused);
    playPauseBtn.setAttribute('aria-pressed', String(paused));
    playPauseBtn.setAttribute(
      'aria-label',
      t(paused ? 'playback.play' : 'playback.pause')
    );
  };

  playPauseBtn.addEventListener('click', () => {
    syncPauseButton(anim.togglePause());
  });

  // Le choix du visiteur gagne : il met fin à un emprunt en cours.
  speedRange.addEventListener('input', () => {
    askedValue = Number(speedRange.value);
    borrowed = null;
    apply();
  });

  // Démarrage au CENTRE = temps réel 1:1.
  apply();
  playPauseBtn.setAttribute('aria-label', t('playback.pause'));
  onLocaleChange(() => {
    apply();
    playPauseBtn.setAttribute(
      'aria-label',
      playPauseBtn.classList.contains('is-paused')
        ? t('playback.play')
        : t('playback.pause')
    );
  });

  return {
    selectRealtime: () => {
      askedValue = SPEED_SLIDER_CENTER;
      borrowed = null;
      apply();
    },
    pause: () => {
      anim.setPaused(true);
      syncPauseButton(true);
    },
    isPaused: () => playPauseBtn.classList.contains('is-paused'),
    resume: () => {
      anim.setPaused(false);
      syncPauseButton(false);
    },
    syncCeiling: () => {
      const next = ceiling();
      if (next === cap) return;
      cap = next;
      // Depuis la position DEMANDÉE (ou l'emprunt en cours) : un plafond qui se relâche rend la
      // vitesse demandée.
      apply();
    },
    borrowSpeed: (scale) => {
      borrowed = sliderFromScale(scale);
      apply();
    },
    releaseSpeed: () => {
      // Sans effet visible quand rien n'était emprunté : la même vitesse est réaffirmée.
      borrowed = null;
      apply();
    },
    speed: () => scaleFromSlider(borrowed ?? askedValue),
    askSpeed: (scale) => {
      askedValue = sliderFromScale(scale);
      borrowed = null;
      apply();
    },
    speedText: () => speedValue.textContent ?? '',
  };
}
