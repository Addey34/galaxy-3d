/**
 * LE DESSIN D'UN BOUCLIER MAGNÉTIQUE (lot 40), en 2D par-dessus la scène et toujours à vraie échelle : son contour vu de côté, un
 * anneau pour dire qu'il fait le tour, le vent qui arrive du Soleil, les lunes, et les deux axes de la planète. La queue s'efface vers
 * l'arrière parce qu'elle continue au-delà du dessin.
 */
import * as THREE from 'three';
import { MAGNETIC_SHIELDS } from '@/config/magneticShields';
import type { ShieldPlanet } from '@/core/frontierView';
import { geographicToLocalDirection } from '@/core/frames';
import { bodyDirectionToScene } from '@/core/magneticAxis';
import { shieldProfile } from '@/core/magnetopause';
import { SQRT_K } from '@/core/ScaleService';
import { convertDistanceKm } from '@/core/units';
import { intlLocale, t } from '@/i18n';
import { bodyDisplayName } from '@/i18n/bodyText';

export type OverlayText = [
  text: string,
  x: number,
  y: number,
  ink: string,
  above?: boolean,
];

const AU_KM = 149_597_870.7;
/** Combien de fois la distance du nez on dessine de queue. */
const TAIL = 3;
const INK = '150, 170, 255';
const WIND = 'rgb(255, 214, 130)';
const MOONS: Readonly<Partial<Record<ShieldPlanet, readonly string[]>>> = {
  jupiter: ['callisto', 'ganymede', 'europa', 'io'],
  saturn: ['titan'],
  uranus: ['titania', 'oberon'],
  neptune: ['triton'],
};

/** Le nez le plus lointain, en unités de scène : ce que la caméra doit cadrer. */
export const shieldReach = (planet: ShieldPlanet): number => {
  const { noses, unitKm } = MAGNETIC_SHIELDS[planet];
  return ((noses.at(-1)! * unitKm) / AU_KM) * SQRT_K;
};

export interface ShieldScene {
  ctx: CanvasRenderingContext2D;
  eye: THREE.Vector3;
  /** Un point de la scène à l'écran, ou `null` derrière la caméra. */
  project(at: THREE.Vector3): { x: number; y: number } | null;
  helioAU(name: string): THREE.Vector3 | null;
  /** L'orientation de la planète telle qu'elle est dessinée. */
  spin(name: string, out: THREE.Quaternion): THREE.Quaternion | null;
  date: Date;
}

export function drawShield(
  planet: ShieldPlanet,
  { ctx, eye, project, helioAU, spin, date }: ShieldScene
): OverlayText[] {
  const { noses, unitKm, flare, pole, dated } = MAGNETIC_SHIELDS[planet];
  const centre = helioAU(planet)?.multiplyScalar(SQRT_K);
  if (!centre) return [];
  const texts: OverlayText[] = [];
  const unit = (unitKm / AU_KM) * SQRT_K;
  const sunward = centre.clone().negate().normalize();
  // Le profil se dessine dans le plan qui fait face à l'œil : c'est là que le contour se lit.
  const side = sunward.clone().cross(eye.clone().sub(centre)).normalize();
  const depth = sunward.clone().cross(side);
  const p = new THREE.Vector3();
  const at = (x: number, y: number, z = 0): { x: number; y: number } | null =>
    project(
      p
        .copy(centre)
        .addScaledVector(sunward, x * unit)
        .addScaledVector(side, y * unit)
        .addScaledVector(depth, z * unit)
    );
  const trace = (
    points: readonly ({ x: number; y: number } | null)[]
  ): void => {
    ctx.beginPath();
    let open = false;
    for (const point of points) {
      if (!point) continue;
      if (open) ctx.lineTo(point.x, point.y);
      else ctx.moveTo(point.x, point.y);
      open = true;
    }
  };

  // Les lunes d'abord : leur nom passe avant les autres, c'est elles qu'on cherche derrière le bord.
  for (const moon of MOONS[planet] ?? []) {
    const here = helioAU(moon)?.multiplyScalar(SQRT_K);
    const seen = here && project(here);
    if (!seen) continue;
    ctx.fillStyle = 'rgb(225, 230, 240)';
    ctx.beginPath();
    ctx.arc(seen.x, seen.y, 2, 0, Math.PI * 2);
    ctx.fill();
    texts.push([bodyDisplayName(moon), seen.x, seen.y, 'rgb(205, 212, 226)']);
  }

  const far = noses.at(-1)!;
  const kilometres = (radii: number): string => {
    const { value, unit: name } = convertDistanceKm(radii * unitKm);
    return `${value.toLocaleString(intlLocale(), { maximumSignificantDigits: 2 })} ${name}`;
  };
  noses.forEach((nose, index) => {
    const nearest = at(nose, 0);
    const end = at(-TAIL * far, 0);
    if (!nearest || !end) return;
    const fade = (alpha: number): CanvasGradient => {
      const gradient = ctx.createLinearGradient(
        nearest.x,
        nearest.y,
        end.x,
        end.y
      );
      gradient.addColorStop(0, `rgba(${INK}, ${alpha})`);
      gradient.addColorStop(0.5, `rgba(${INK}, ${alpha})`);
      gradient.addColorStop(1, `rgba(${INK}, 0)`);
      return gradient;
    };
    const profile = shieldProfile(nose, flare, TAIL * far);
    trace([
      ...profile.map(([x, y]) => at(x, y)).reverse(),
      ...profile.map(([x, y]) => at(x, -y)),
    ]);
    ctx.fillStyle = fade(0.09);
    ctx.fill();
    ctx.strokeStyle = fade(0.95);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Un seul anneau, au-dessus de la limite jour-nuit : assez pour voir que le bouclier fait le tour de la planète.
    if (index === noses.length - 1) {
      const wide = nose * 2 ** flare;
      trace(
        Array.from({ length: 65 }, (_, i) => {
          const angle = (i / 64) * Math.PI * 2;
          return at(0, wide * Math.cos(angle), wide * Math.sin(angle));
        })
      );
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = `rgba(${INK}, 0.45)`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const key =
      noses.length === 1
        ? 'shield.edge'
        : index
          ? 'shield.relaxed'
          : 'shield.squeezed';
    // Le nez d'un contour serré se nomme sur son flanc : les deux noms ne se gênent pas.
    const mark =
      index === 0 && (noses.length > 1 || window.innerWidth <= 640)
        ? at(...profile[20]!)
        : nearest;
    if (mark)
      texts.push([
        t(key, { distance: kilometres(nose) }),
        mark.x,
        mark.y,
        `rgb(${INK})`,
      ]);
  });

  // Le vent du Soleil : trois flèches qui s'arrêtent devant le bord.
  ctx.strokeStyle = WIND;
  ctx.fillStyle = WIND;
  ctx.lineWidth = 1.4;
  for (const lane of [-0.75, 0.75]) {
    const from = at(far * 1.75, far * lane);
    const to = at(far * 1.3, far * lane);
    if (!from || !to) continue;
    trace([from, to]);
    ctx.stroke();
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    trace(
      [0, 2.6, -2.6].map((turn) => ({
        x: to.x + (turn ? 7 * Math.cos(angle + turn) : 0),
        y: to.y + (turn ? 7 * Math.sin(angle + turn) : 0),
      }))
    );
    ctx.fill();
    if (lane > 0)
      texts.push([
        t('shield.wind'),
        (from.x + to.x) / 2,
        (from.y + to.y) / 2 - 6,
        WIND,
        true,
      ]);
  }

  // Les deux axes, assez longs pour dépasser d'une planète minuscule : seul leur angle est à lire.
  const turn = spin(planet, new THREE.Quaternion());
  const home = project(p.copy(centre));
  if (turn && home) {
    const reach = Math.max(noses[0]! * 0.45, 1.35);
    const axis = (
      direction: THREE.Vector3,
      ink: string,
      dash: number[],
      name: string,
      below = false
    ): void => {
      const [a, b] = [reach, -reach].map((length) =>
        project(p.copy(centre).addScaledVector(direction, length * unit))
      );
      if (!a || !b) return;
      trace([a, b]);
      ctx.setLineDash(dash);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.setLineDash([]);
      // Un nom à chaque bout : deux axes presque confondus gardent chacun le leur.
      const end = below ? b : a;
      texts.push([name, end.x, end.y, ink, !below]);
    };
    axis(
      new THREE.Vector3(0, 1, 0).applyQuaternion(turn),
      'rgb(225, 230, 240)',
      [4, 4],
      t(pole ? 'shield.spinAxis' : 'shield.oneAxis')
    );
    if (pole)
      axis(
        dated
          ? bodyDirectionToScene(dated.body, pole, date, dated.day)
          : geographicToLocalDirection(...pole).applyQuaternion(turn),
        'rgb(255, 150, 190)',
        [],
        t('shield.magneticAxis'),
        true
      );
    // De si loin la planète n'est plus qu'un pixel : sans ce repère, il manquerait le milieu du dessin.
    const limb = at(0, 1);
    if (limb && Math.hypot(limb.x - home.x, limb.y - home.y) < 2.5) {
      ctx.fillStyle = 'rgb(225, 230, 240)';
      ctx.beginPath();
      ctx.arc(home.x, home.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return texts;
}
