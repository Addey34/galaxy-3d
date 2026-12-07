/**
 * Menu des destinations en immersion (GAL-IMMERSIVE-EXPLORATION-003). En Explo les distances et les tailles
 * sont vraies : un corps lointain est invisible et son rayon ne se vise pas (Mars fait 0,0008 unité de rayon
 * depuis le Soleil). Le rayon laser ne suffit donc pas pour VOYAGER ; ce menu est l'équivalent de la palette de
 * corps (`ui/bodyPalette`) : une liste flottante, pointée au rayon, dont chaque ligne est la MÊME commande
 * (`planetNav.selectBody`) suivie du saut discret. Aucune taille minimale, aucun mandataire dans la scène.
 */
import * as THREE from 'three';

const FONT_STACK =
  "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const W = 640;
const HEADER = 96;
const ROW = 56;
const FOOT = 64;
const PLANE_W = 0.8;

export interface MenuEntry {
  name: string;
  label: string;
}

export interface DestinationMenu {
  mesh: THREE.Mesh;
  readonly visible: boolean;
  show(position: THREE.Vector3, title: string, hint: string): void;
  hide(): void;
  /** Nom de la ligne visée par un rayon (monde), ou `null`. Ne change rien à l'affichage. */
  pick(raycaster: THREE.Raycaster): string | null;
  /** Met une ligne en évidence (`null` : aucune). Ne redessine que si cela change. */
  highlight(name: string | null): void;
  /** Remplace les lignes (page de visites, retour aux destinations) : le panneau change de hauteur, jamais de place. */
  setEntries(next: readonly MenuEntry[]): void;
  /** Noms des lignes affichées (bancs de qualification). */
  rowNames(): string[];
  /** Libellés affichés, titre et pied compris (bancs de qualification). */
  rowLabels(): { title: string; hint: string; labels: string[] };
  /** Change titre et pied sans déplacer le panneau. */
  setTexts(nextTitle: string, nextHint: string): void;
  /** Centre monde d'une ligne (bancs de qualification). */
  rowPosition(name: string): THREE.Vector3 | null;
  /** À appeler chaque image : le panneau fait face à la tête. */
  updateBillboard(camera: THREE.Camera): void;
}

export function createDestinationMenu(
  initialEntries: readonly MenuEntry[]
): DestinationMenu {
  let entries = initialEntries;
  let H = HEADER + ROW * entries.length + FOOT;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  let texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PLANE_W, (PLANE_W * H) / W),
    material
  );
  mesh.visible = false;
  mesh.renderOrder = 999;

  let title = '';
  let hint = '';
  let hovered = -1;

  const draw = (): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.88)';
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 28);
    ctx.fill();
    ctx.fillStyle = 'rgba(240, 245, 255, 0.98)';
    ctx.font = `700 44px ${FONT_STACK}`;
    ctx.fillText(title, 32, 64);
    entries.forEach((entry, i) => {
      const y = HEADER + i * ROW;
      if (i === hovered) {
        ctx.fillStyle = 'rgba(74, 143, 255, 0.45)';
        ctx.beginPath();
        ctx.roundRect(16, y, W - 32, ROW - 6, 14);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(225, 238, 255, 0.95)';
      ctx.font = `400 32px ${FONT_STACK}`;
      ctx.fillText(entry.label, 36, y + 38);
    });
    ctx.fillStyle = 'rgba(180, 200, 235, 0.8)';
    ctx.font = `400 22px ${FONT_STACK}`;
    ctx.fillText(hint, 32, H - 24);
    texture.needsUpdate = true;
  };

  const rowAt = (raycaster: THREE.Raycaster): number => {
    if (!mesh.visible) return -1;
    mesh.updateWorldMatrix(true, false);
    const hit = raycaster.intersectObject(mesh, false)[0];
    if (!hit?.uv) return -1;
    const y = (1 - hit.uv.y) * H - HEADER;
    const i = Math.floor(y / ROW);
    return i >= 0 && i < entries.length ? i : -1;
  };

  return {
    mesh,
    get visible() {
      return mesh.visible;
    },
    show(position, nextTitle, nextHint) {
      title = nextTitle;
      hint = nextHint;
      hovered = -1;
      mesh.position.copy(position);
      mesh.visible = true;
      draw();
    },
    hide() {
      mesh.visible = false;
      hovered = -1;
    },
    setEntries(next) {
      entries = next;
      const nextH = HEADER + ROW * entries.length + FOOT;
      hovered = -1;
      if (nextH !== H) {
        H = nextH;
        // Contrat de Three.js : la taille d'une image déjà téléversée ne change pas. Une page de hauteur
        // différente reçoit donc un canevas redimensionné ET une texture neuve ; l'ancienne est libérée
        // (sinon sa mémoire GPU reste prise et le stockage garde l'ancienne taille).
        canvas.height = H; // redimensionner efface le canevas : draw() le repeint
        const previous = texture;
        texture = new THREE.CanvasTexture(canvas);
        material.map = texture;
        previous.dispose();
        mesh.geometry.dispose();
        mesh.geometry = new THREE.PlaneGeometry(PLANE_W, (PLANE_W * H) / W);
      }
      if (mesh.visible) draw();
    },
    rowNames: () => entries.map((e) => e.name),
    rowLabels: () => ({ title, hint, labels: entries.map((e) => e.label) }),
    setTexts(nextTitle, nextHint) {
      title = nextTitle;
      hint = nextHint;
      if (mesh.visible) draw();
    },
    highlight(name) {
      const i = name === null ? -1 : entries.findIndex((e) => e.name === name);
      if (i !== hovered) {
        hovered = i;
        draw();
      }
    },
    pick(raycaster) {
      const i = rowAt(raycaster);
      return i < 0 ? null : (entries[i]?.name ?? null);
    },
    rowPosition(name) {
      const i = entries.findIndex((e) => e.name === name);
      if (i < 0) return null;
      const planeH = (PLANE_W * H) / W;
      const y = planeH / 2 - ((HEADER + (i + 0.5) * ROW) / H) * planeH;
      mesh.updateWorldMatrix(true, false);
      return mesh.localToWorld(new THREE.Vector3(0, y, 0));
    },
    updateBillboard(camera) {
      if (mesh.visible) mesh.quaternion.copy(camera.quaternion);
    },
  };
}
