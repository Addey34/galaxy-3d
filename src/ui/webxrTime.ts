/**
 * Le temps et les mains dans une session immersive (lot 8, 2026-12-30). Chargé À L'ENTRÉE en session par `ui/webxr`,
 * comme le menu des visites : rien de tout cela ne pèse sur un appareil qui sait faire de la VR sans y entrer.
 *
 * - Manette droite : stick vers l'avant ou l'arrière = un cran de vitesse, A = pause ou reprise, B = temps réel.
 * - Mains : dessinées en petites sphères, une par articulation suivie. Le pincement est le geste « sélection » que
 *   WebXR envoie déjà ; il n'y a donc pas de reconnaissance de geste ici.
 * La vitesse passe par `ui/playback`, comme celle du curseur : plafond de la connexion, libellé et visite compris.
 */
import * as THREE from 'three';
import { nextXRSpeed, stepSpeedStick } from '@/core/xrTime';
import { formatDateText } from '@/core/dateText';
import { getLocale, intlLocale, t } from '@/i18n';
import type { PlaybackControls } from './playback';
import { createInfoPanel } from './webxrInfoPanel';

/** Boutons d'une manette `xr-standard` : gâchette, prise, pavé, stick, puis A et B. */
const BUTTON_A = 4;
const BUTTON_B = 5;
/** Le panneau de vitesse s'efface de lui-même. */
const PANEL_SECONDS = 4;
/** Part du rayon mesuré d'une articulation : à taille réelle, les sphères de la paume se fondent en boule. */
const JOINT_SHARE = 0.6;
/** Articulations d'une main WebXR. */
const JOINTS = 25;

export interface XRTimeControl {
  /** Une ligne du menu, ou un geste de manette. `quiet` : le menu dit déjà la vitesse, pas de second panneau. */
  act(
    action: 'faster' | 'slower' | 'toggle' | 'realtime',
    quiet?: boolean
  ): void;
  isPaused(): boolean;
  /** Vitesse affichée, dans la langue de l'interface. */
  label(): string;
  /** À chaque image. */
  update(session: XRSession, head: THREE.Camera, dt: number): void;
  /** Lu par les bancs de qualification. */
  panelVisible(): boolean;
  trackedJoints(): number;
  dispose(): void;
}

export function createTimeControl(deps: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  playback: PlaybackControls;
  date: () => Date;
}): XRTimeControl {
  const { scene, renderer, playback, date } = deps;
  const panel = createInfoPanel();
  scene.add(panel.mesh);
  let remaining = 0;
  let stickArmed = true;
  const pressed = new Set<number>();

  const label = (): string =>
    playback.isPaused() ? t('webxr.time.paused') : playback.speedText();

  const dateText = (): string =>
    formatDateText(
      date(),
      { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' },
      getLocale(),
      intlLocale()
    );

  const act: XRTimeControl['act'] = (action, quiet = false) => {
    if (action === 'toggle') {
      if (playback.isPaused()) playback.resume();
      else playback.pause();
    } else {
      if (action === 'realtime') playback.selectRealtime();
      else
        playback.askSpeed(
          nextXRSpeed(playback.speed(), action === 'faster' ? 1 : -1)
        );
      // Choisir une vitesse en pause veut dire repartir : sans cela le geste semblerait sans effet.
      if (playback.isPaused()) playback.resume();
    }
    remaining = quiet ? 0 : PANEL_SECONDS;
    if (quiet) panel.hide();
  };

  const pollController = (session: XRSession): void => {
    for (const source of session.inputSources) {
      if (source.handedness !== 'right' || !source.gamepad || source.hand)
        continue;
      const { axes, buttons } = source.gamepad;
      const step = stepSpeedStick(axes[2] ?? 0, axes[3] ?? 0, stickArmed);
      stickArmed = step.armed;
      if (step.direction !== 0) act(step.direction > 0 ? 'faster' : 'slower');
      for (const [index, action] of [
        [BUTTON_A, 'toggle'],
        [BUTTON_B, 'realtime'],
      ] as const) {
        const down = buttons[index]?.pressed ?? false;
        if (down && !pressed.has(index)) act(action);
        if (down) pressed.add(index);
        else pressed.delete(index);
      }
    }
  };

  // Matériau non éclairé : près de Neptune, une main éclairée par le Soleil serait invisible.
  const jointGeometry = new THREE.SphereGeometry(1, 12, 8);
  const jointMaterial = new THREE.MeshBasicMaterial({
    color: 0x9cc8ff,
    transparent: true,
    opacity: 0.85,
  });
  const hands = [0, 1].map((index) => {
    const space = renderer.xr.getHand(index);
    const mesh = new THREE.InstancedMesh(jointGeometry, jointMaterial, JOINTS);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1000; // devant le menu, que la main désigne
    scene.add(space, mesh);
    return { space, mesh };
  });
  const _matrix = new THREE.Matrix4();
  const _scale = new THREE.Vector3();

  const updateHands = (): void => {
    for (const { space, mesh } of hands) {
      let count = 0;
      if (space.visible)
        for (const joint of Object.values(space.joints)) {
          if (!joint?.visible || !joint.jointRadius || count >= JOINTS)
            continue;
          joint.updateWorldMatrix(true, false);
          _matrix
            .copy(joint.matrixWorld)
            .scale(_scale.setScalar(joint.jointRadius * JOINT_SHARE));
          mesh.setMatrixAt(count++, _matrix);
        }
      mesh.count = count;
      if (count > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    act,
    isPaused: () => playback.isPaused(),
    label,
    update(session, head, dt) {
      pollController(session);
      updateHands();
      if (remaining <= 0) return;
      remaining -= dt;
      if (remaining <= 0) {
        panel.hide();
        return;
      }
      // Posé une fois devant le visiteur, sous l'axe du regard, puis fixe : un panneau collé à la tête fatigue.
      if (!panel.mesh.visible) {
        const from = head.getWorldPosition(new THREE.Vector3());
        panel.mesh.position
          .copy(from)
          .addScaledVector(head.getWorldDirection(new THREE.Vector3()), 1.2);
        panel.mesh.position.y -= 0.3;
      }
      panel.showAt(label(), [dateText()], panel.mesh.position);
      panel.updateBillboard(head);
    },
    panelVisible: () => panel.mesh.visible,
    trackedJoints: () => hands.reduce((sum, h) => sum + h.mesh.count, 0),
    dispose() {
      scene.remove(panel.mesh);
      panel.mesh.geometry.dispose();
      const material = panel.mesh.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
      for (const { space, mesh } of hands) {
        scene.remove(space, mesh);
        mesh.dispose();
      }
      jointGeometry.dispose();
      jointMaterial.dispose();
    },
  };
}
