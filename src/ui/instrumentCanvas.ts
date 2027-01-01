/**
 * UNE COUCHE D'INSTRUMENT PEINTE À PLAT SUR TOUT L'ÉCRAN, avec sa carte : la toile, la projection, le placement des noms et le cadrage
 * large. Partagé par les frontières du Système solaire (lot 36) et les orbites des pierres filmées (lot 53), chargées à la demande.
 */
import * as THREE from 'three';
import type { CameraSystem } from '@/components/systems/CameraSystem';
import {
  MARKER_LABEL_HEIGHT,
  markerLabelCandidates,
  overlayLabelBounds,
  type LabelSpace,
} from '@/core/labelSpace';
import './instrumentCanvas.css';

/** Un nom à écrire : le texte, sa place, son encre, et s'il se pose d'abord au-dessus du point. */
export type OverlayText = [
  text: string,
  x: number,
  y: number,
  ink: string,
  above?: boolean,
];

export interface InstrumentCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  /** Efface la toile et met la caméra à jour : au début de chaque image peinte. */
  begin(): void;
  /** Projette un point de la scène ; `null` derrière la caméra. Le plan lointain ne compte pas : rien ici n'est un mesh. */
  project(v: THREE.Vector3): { x: number; y: number } | null;
  /** Écrit les noms là où il reste de la place, et rend ceux qui ont été écrits. */
  write(texts: readonly OverlayText[], space: LabelSpace | null): string[];
}

export function createInstrumentCanvas(
  id: string,
  three: THREE.PerspectiveCamera
): InstrumentCanvas {
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.className = 'instrument-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });
  const q = new THREE.Vector3();
  return {
    canvas,
    ctx,
    begin() {
      ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
      three.updateMatrixWorld();
    },
    project(v) {
      q.copy(v).applyMatrix4(three.matrixWorldInverse);
      if (q.z >= 0) return null;
      q.applyMatrix4(three.projectionMatrix);
      return {
        x: (q.x * 0.5 + 0.5) * window.innerWidth,
        y: (-q.y * 0.5 + 0.5) * window.innerHeight,
      };
    },
    write(texts, space) {
      if (!ctx) return [];
      const width = window.innerWidth;
      const height = window.innerHeight;
      const bounds = overlayLabelBounds(width, height);
      const names: string[] = [];
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [text, x, y, ink, above] of texts) {
        const w = ctx.measureText(text).width;
        const around = markerLabelCandidates(w);
        if (above) around.unshift([0, -MARKER_LABEL_HEIGHT / 2]);
        for (const [dx, dy] of around) {
          const rect = {
            left: x + dx - w / 2,
            right: x + dx + w / 2,
            top: y + dy - MARKER_LABEL_HEIGHT / 2,
            bottom: y + dy + MARKER_LABEL_HEIGHT / 2,
          };
          if (
            rect.left < bounds.side ||
            rect.right > width - bounds.side ||
            rect.top < bounds.top ||
            rect.bottom > height - bounds.bottom ||
            space?.collides(rect)
          )
            continue;
          space?.add(rect);
          ctx.fillStyle = ink;
          ctx.fillText(text, x + dx, y + dy);
          names.push(text);
          break;
        }
      }
      return names;
    },
  };
}

/**
 * Cadre une sphère de ce rayon autour du Soleil, vue depuis `direction`, et laisse de la place à ce qui prend le bas de l'écran : la carte
 * sur un téléphone, la légende d'une visite ailleurs.
 */
export async function frameAroundSun(
  camera: CameraSystem,
  direction: THREE.Vector3,
  radius: number,
  cardHidden: boolean,
  margin?: number
): Promise<void> {
  const three = camera.camera;
  const half = THREE.MathUtils.degToRad(three.fov) / 2;
  const narrow = Math.min(half, Math.atan(Math.tan(half) * three.aspect));
  direction.normalize();
  const upright = three.aspect < 1;
  const lift = upright ? 0.45 : cardHidden ? 0.4 : 0;
  const centre = new THREE.Vector3();
  if (lift)
    centre
      .copy(direction)
      .multiplyScalar(direction.y)
      .sub(THREE.Object3D.DEFAULT_UP)
      .normalize()
      .multiplyScalar(radius * lift);
  camera.viewWide({
    direction,
    centre,
    distance:
      (radius * (margin ?? (upright ? 1.35 : cardHidden ? 1.7 : 1.2))) /
      Math.sin(narrow),
  });
  await new Promise<void>((done) => camera.whenSettled(done));
}
