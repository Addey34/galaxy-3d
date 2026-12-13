/**
 * LA PRÉSENCE D'UN ENGIN DANS LA SCÈNE ASTRONOMIQUE : la VUE (le bandeau, ses trois gestes, l'annonce) et
 * l'inscription des sujets (GAL-SPACECRAFT-EXPLORATION-001). Chargée à la demande, au premier engin ciblé,
 * jamais au démarrage ; le fichier du modèle, lui, ne se charge que sous 2 000 rayons de présentation ou
 * sur la commande « Approcher » (`core/craftPresence.shouldLoadModel`).
 *
 * La logique (session, chargement annulable, pose sur l'ancre, cadrage, lumière, bascule repère / modèle)
 * est dans `components/craft/CraftPresenceController`, sans DOM. Ici : le bandeau qui DIT ce qui est vrai
 * (position réelle ; taille agrandie et orientation illustratives, pas des mesures), et qui garde à
 * portée trois gestes : masquer le modèle, l'éclairage de lecture (nommé non physique), quitter.
 */
import {
  createPresenceController,
  type CraftPresence,
  type PresenceHost,
  type PresenceSubject,
  type PresenceView,
} from '@/components/craft/CraftPresenceController';
import type * as THREE from 'three';
import type { CameraTarget } from '@/components/systems/CameraSystem';
import { isSoftwareRenderer } from '@/components/systems/rendererKind';
import { IS_MOBILE } from '@/config/engine';
import { craftBudgetFor } from '@/core/craftRetention';
import { hasDebugFlag } from '@/utils/debugFlags';
import { queuedLoadCount } from '@/core/loadGate';
import { activeCraftLoads } from '@/components/craft/craftLoader';
import { centeredFreeSize, type PresenceState } from '@/core/craftPresence';
import { loadDeferredMessages } from '@/i18n/deferredMessages';
import { getLocale, onLocaleChange, t } from '@/i18n';
import type { LocalizedText } from '@/types';
import { getAnnouncer } from './announcer';
import './craftPresence.css';

export type {
  CraftPresence,
  PresenceHost,
  PresenceSubject,
} from '@/components/craft/CraftPresenceController';

const TEXT_KEY: Record<PresenceState, string | null> = {
  idle: null,
  pending: 'craft.presence.pending',
  loading: 'craft.presence.loading',
  shown: 'craft.presence.shown',
  failed: 'craft.presence.failed',
  unavailable: 'craft.presence.unavailable',
  suspended: 'craft.presence.suspended',
  'no-model': 'craft.presence.noModel',
};

/** Le bandeau : un groupe de contrôles au bas de l'écran, caché tant qu'il n'a rien à dire. */
function createChip(): PresenceView {
  const chip = document.createElement('div');
  chip.id = 'craft-presence-chip';
  chip.className = 'craft-presence-chip';
  chip.hidden = true;
  chip.dataset['state'] = 'idle';
  chip.setAttribute('role', 'group');
  const text = document.createElement('span');
  text.className = 'craft-presence-text';
  text.id = 'craft-presence-text';
  const button = (id: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'craft-presence-button';
    return b;
  };
  const approach = button('craft-presence-approach');
  const explo = button('craft-presence-explo');
  const toggleModel = button('craft-presence-toggle');
  const fill = button('craft-presence-fill');
  const leave = button('craft-presence-leave');
  chip.append(text, approach, explo, toggleModel, fill, leave);
  document.body.append(chip);

  let last: Parameters<PresenceView['render']>[0] | null = null;
  const draw = (): void => {
    const info = last;
    if (!info) return;
    chip.dataset['state'] = info.state;
    // Masqué par le visiteur : `pending` porte alors SA phrase (le modèle existe, c'est lui qui l'a retiré).
    const hidden = info.state === 'pending' && info.hiddenByVisitor;
    const key = hidden ? 'craft.presence.hidden' : TEXT_KEY[info.state];
    const message = key ? t(key, { name: info.name }) : '';
    if (text.textContent !== message) text.textContent = message;
    chip.hidden = key === null;
    // Le geste qui répond à ce que dit la phrase : approcher (modèle trop petit d'ici), réessayer (échec), ou
    // demander l'échelle vraie (Éducatif). Jamais un bouton sans objet.
    approach.hidden = !(
      (info.state === 'pending' && !info.hiddenByVisitor) ||
      info.state === 'failed'
    );
    approach.textContent = t(
      info.state === 'failed' ? 'craft.presence.retry' : 'craft.approach'
    );
    explo.hidden = !(info.state === 'suspended' && info.canRequestExplo);
    explo.textContent = t('craft.presence.goExplo');
    toggleModel.hidden = !(info.state === 'shown' || hidden);
    fill.hidden = info.state !== 'shown';
    toggleModel.textContent = t(
      info.hiddenByVisitor ? 'craft.presence.show' : 'craft.presence.hide'
    );
    fill.textContent = t('craft.presence.fill');
    fill.setAttribute('aria-pressed', String(info.readingFill));
    leave.textContent = t('craft.presence.leave');
    chip.setAttribute('aria-label', info.name);
  };
  onLocaleChange(() => void loadDeferredMessages().then(draw));

  chip.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      leave.click();
    }
  });

  return {
    render(info) {
      last = info;
      draw();
    },
    announce(state, name) {
      getAnnouncer().announce(
        t(
          state === 'shown'
            ? 'craft.presence.announceShown'
            : state === 'failed'
              ? 'craft.presence.failed'
              : 'craft.presence.unavailable',
          { name }
        )
      );
    },
    clear() {
      last = null;
      chip.hidden = true;
      chip.dataset['state'] = 'idle';
    },
    onToggleModel: (callback) =>
      toggleModel.addEventListener('click', callback),
    onToggleFill: (callback) => fill.addEventListener('click', callback),
    onApproach: (callback) => approach.addEventListener('click', callback),
    onExplo: (callback) => explo.addEventListener('click', callback),
    onLeave: (callback) => leave.addEventListener('click', callback),
    dispose: () => chip.remove(),
  };
}

/**
 * Le format de la zone libre autour de la visée : la fenêtre moins ce que la fiche du corps recouvre (à droite en
 * bureau, en feuille basse sur un téléphone). Les gabarits sont ceux du DOM au moment de l'arrivée ; sans fiche
 * ouverte, c'est le format de la caméra.
 */
function freeExtent(cameraAspect: number): {
  widthRatio: number;
  heightRatio: number;
} {
  const whole = { widthRatio: cameraAspect, heightRatio: 1 };
  const panel = document.getElementById('body-info');
  if (!panel || panel.hidden) return whole;
  const box = panel.getBoundingClientRect();
  if (!(box.width > 0) || !(box.height > 0)) return whole;
  const free = centeredFreeSize(window.innerWidth, window.innerHeight, [
    { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
  ]);
  return {
    widthRatio: free.width / window.innerHeight,
    heightRatio: free.height / window.innerHeight,
  };
}

export async function setupCraftPresence(
  host: PresenceHost,
  renderer?: THREE.WebGLRenderer
): Promise<CraftPresence> {
  // Les phrases du bandeau sont hors démarrage : `t()` rendrait les clés brutes sans elles.
  await loadDeferredMessages();
  // Le profil matériel (mobile figé au démarrage, rendu logiciel reconnu à son nom) fixe le budget de la présence :
  // seuil de chargement par taille apparente et rétention des modèles quittés (`core/craftRetention`). Lu une fois.
  const budget = craftBudgetFor({
    mobile: IS_MOBILE,
    software: renderer ? isSoftwareRenderer(renderer) : false,
  });
  const presence = createPresenceController(
    {
      ...host,
      budget: () => budget,
      framingExtent: () => freeExtent(host.camera.aspect),
    },
    createChip()
  );
  // Instantané pour les bancs de mesure, avec le paramètre seulement (jamais en usage normal).
  if (hasDebugFlag('debug-perf'))
    (window as unknown as Record<string, unknown>)['__craftPresence'] = {
      snapshot: () => ({
        ...presence.debug(),
        activeLoads: activeCraftLoads(),
        queuedLoads: queuedLoadCount(),
      }),
    };
  return presence;
}

/** Ce que les sondes demandent des ancres : leurs cibles de caméra et leur disponibilité mesurée. */
export interface ProbeAnchors {
  readonly targets: Record<string, CameraTarget>;
  isAvailable(name: string): boolean;
}

/**
 * Inscrit TOUTES les sondes (GAL-SPACECRAFT-TARGET-EXCELLENCE-001) : leur ancre est celle de `ui/navigableAnchors`,
 * leur disponibilité celle que cette ancre MESURE (la source a répondu à la date de la scène). Le modèle se joint
 * par `craftModelFor`, jamais par le nom. Une sonde SANS modèle fiable garde son repère, sans cadrage prêté, et le
 * bandeau le DIT (état `no-model`) au lieu de laisser le visiteur chercher ce qui n'existe pas.
 */
export function registerProbeSubjects(
  presence: CraftPresence,
  anchors: ProbeAnchors,
  missions: readonly { name: string; displayName: LocalizedText }[]
): void {
  for (const mission of missions) {
    const target = anchors.targets[mission.name];
    if (!target) continue;
    const subject: PresenceSubject = {
      key: mission.name,
      modelTarget: mission.name,
      name: () => mission.displayName[getLocale()] ?? mission.displayName.en,
      group: target.group,
      target,
      available: () => anchors.isAvailable(mission.name),
    };
    presence.registerSubject(subject);
  }
}
