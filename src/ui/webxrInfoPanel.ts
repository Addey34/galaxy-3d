/**
 * Panneau d'info flottant en 3D — équivalent VR de la fiche `#body-info` (overlay DOM 2D, sans
 * sens en stéréo : apparaîtrait plat par-dessus les deux yeux, casserait la profondeur). Aucune
 * infrastructure de texte 3D n'existe ailleurs dans ce projet — approche neuve, seule solution
 * disponible sans dépendance : texture canvas sur un plan, orienté face caméra chaque frame.
 */
import * as THREE from 'three';

const FONT_STACK =
  "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

export interface InfoPanelSize {
  /** Pixels du canvas. */
  canvasW: number;
  canvasH: number;
  /** Taille du plan dans la scène (unités scène = mètres WebXR). */
  planeW: number;
  planeH: number;
  /** Échelle des polices (1 = la fiche d'un corps). */
  scale: number;
}

/** La fiche d'un corps : deux lignes courtes. */
export const BODY_PANEL: InfoPanelSize = {
  canvasW: 512,
  canvasH: 256,
  planeW: 0.6,
  planeH: 0.3,
  scale: 1,
};
/** La légende d'une visite : un paragraphe, lisible à 1,2 m. */
export const CAPTION_PANEL: InfoPanelSize = {
  canvasW: 1024,
  canvasH: 768,
  planeW: 1.0,
  planeH: 0.75,
  scale: 1.2,
};

export interface XRInfoPanel {
  mesh: THREE.Mesh;
  /** `worldPos` = position du corps ; `bodyRadius` (unités scène) sert à décaler le panneau au-dessus. */
  show(
    title: string,
    lines: string[],
    worldPos: THREE.Vector3,
    bodyRadius: number
  ): void;
  /** Pose le panneau à une position monde donnée (légende de visite posée devant le visiteur). */
  showAt(title: string, lines: string[], worldPos: THREE.Vector3): void;
  hide(): void;
  /** À appeler chaque frame tant que le panneau est visible. */
  updateBillboard(camera: THREE.Camera): void;
}

export function createInfoPanel(size: InfoPanelSize = BODY_PANEL): XRInfoPanel {
  const CANVAS_W = size.canvasW;
  const CANVAS_H = size.canvasH;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size.planeW, size.planeH),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: false, // évite le clipping en s'approchant d'une grosse planète
    })
  );
  mesh.visible = false;
  mesh.renderOrder = 999;

  const draw = (title: string, lines: string[]): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
    ctx.beginPath();
    ctx.roundRect(0, 0, CANVAS_W, CANVAS_H, 24 * size.scale);
    ctx.fill();

    ctx.fillStyle = 'rgba(240, 245, 255, 0.98)';
    const k = size.scale;
    ctx.font = `700 ${40 * k}px ${FONT_STACK}`;
    // `maxWidth` comprime le texte au lieu de le laisser sortir du panneau : un titre long n'est jamais coupé.
    const maxW = CANVAS_W - 56 * k;
    ctx.fillText(title, 28 * k, 64 * k, maxW);

    ctx.fillStyle = 'rgba(205, 220, 245, 0.88)';
    ctx.font = `400 ${28 * k}px ${FONT_STACK}`;
    lines.forEach((line, i) => ctx.fillText(line, 28 * k, (116 + i * 40) * k));

    texture.needsUpdate = true;
  };

  return {
    mesh,
    show(title, lines, worldPos, bodyRadius) {
      draw(title, lines);
      mesh.position
        .copy(worldPos)
        .add(new THREE.Vector3(0, bodyRadius * 2.5 + 0.05, 0));
      mesh.visible = true;
    },
    showAt(title, lines, worldPos) {
      draw(title, lines);
      mesh.position.copy(worldPos);
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
    updateBillboard(camera) {
      if (mesh.visible) mesh.quaternion.copy(camera.quaternion);
    },
  };
}
