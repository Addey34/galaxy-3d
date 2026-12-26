import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseShapeGlb } from '@/components/celestial/shapeGlb';
import { EphemerisService } from '@/core/EphemerisService';
import {
  equatorialToScene,
  geographicToLocalDirection,
  localDirectionToGeographic,
} from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { PUBLISHED_ROTATIONS } from './datedRotation';

/**
 * LA CARTE D'UN ASTÉROÏDE SURVOLÉ PROUVE SA ROTATION (2026-12-25).
 *
 * Gaspra, Ida et Lutetia n'ont été vus de près qu'une fois, en quelques minutes : la partie NETTE de leur carte est donc
 * exactement le sol que la sonde voyait éclairé à cet instant. On pose le modèle de forme livré par la chaîne de l'application
 * (pôle et méridien de `PUBLISHED_ROTATIONS`), on marque ce que la sonde voyait au jour, relief et ombres portées compris, et on
 * compare à la netteté de la carte. Tourner le modèle d'un angle quelconque doit faire moins bien.
 *
 * Témoin de la méthode : elle a retrouvé seule, à 5° près, les 164,7° que le noyau de l'ESA écrit pour Lutetia.
 * Les positions de sonde (km, équatorial J2000, depuis l'astéroïde) viennent d'Horizons, lu le 2026-12-25 ; celle de Lucy, des
 * noyaux de la mission (`lcy_200101_500103_250610_donj_v1.bsp`, 2026-12-26).
 */
const PASSES = [
  ['gaspra', '1991-10-29T22:26:00Z', [3285.0, 3778.4, 1771.0]],
  ['ida', '1993-08-28T16:48:00Z', [3066.9, 1070.0, -2315.1]],
  ['lutetia', '2010-07-10T15:40:00Z', [4487.4, 3004.1, 577.9]],
  // La fin de l'approche : ce sont ces images qui couvrent la carte, les suivantes n'y ajoutent que du détail.
  ['donaldjohanson', '2025-04-20T17:49:00Z', [2055.3, -18.0, 169.5]],
] as const;

const CELL = 5;
const COLUMNS = 360 / CELL;
const ROWS = 180 / CELL;
const PIXELS = 20;

/** Netteté de la carte livrée, par case de 5° : l'écart moyen d'un pixel à ses quatre voisins. */
async function sharpness(body: string): Promise<Float32Array> {
  const dir = `public/assets/textures/${body}/`;
  const file = readdirSync(dir).find((f) => /_surface.*_2k\.jpg$/.test(f))!;
  const width = COLUMNS * PIXELS;
  const map = await sharp(dir + file)
    .resize(width, ROWS * PIXELS, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
  const out = new Float32Array(COLUMNS * ROWS);
  for (let row = 0; row < ROWS; row++)
    for (let column = 0; column < COLUMNS; column++) {
      let sum = 0;
      for (let y = 1; y < PIXELS - 1; y++)
        for (let x = 1; x < PIXELS - 1; x++) {
          const at = (row * PIXELS + y) * width + column * PIXELS + x;
          sum += Math.abs(
            4 * map[at]! -
              map[at - 1]! -
              map[at + 1]! -
              map[at - width]! -
              map[at + width]!
          );
        }
      out[row * COLUMNS + column] = Math.log(1 + sum / (PIXELS - 2) ** 2);
    }
  return out;
}

type Facet = {
  a: THREE.Vector3;
  e1: THREE.Vector3;
  e2: THREE.Vector3;
  normal: THREE.Vector3;
  centre: THREE.Vector3;
  area: number;
};

function facets(body: string): Facet[] {
  const file = readFileSync(
    `public/assets/models/${body}/${body}_shape_1k.glb`
  );
  const { scene } = parseShapeGlb(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  );
  let geometry!: THREE.BufferGeometry;
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) geometry = o.geometry as THREE.BufferGeometry;
  });
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  const vertex = (k: number) =>
    new THREE.Vector3().fromBufferAttribute(position, index.getX(k));
  return Array.from({ length: index.count / 3 }, (_, k) => {
    const [a, b, c] = [vertex(3 * k), vertex(3 * k + 1), vertex(3 * k + 2)];
    const e1 = b!.clone().sub(a!);
    const e2 = c!.clone().sub(a!);
    const cross = e1.clone().cross(e2);
    return {
      a: a!,
      e1,
      e2,
      area: cross.length() / 2,
      normal: cross.normalize(),
      centre: a!.clone().add(b!).add(c!).divideScalar(3),
    };
  });
}

/** Un rayon parti de `from` dans la direction `to` rencontre-t-il le corps ? (Möller et Trumbore) */
function blocked(all: Facet[], from: THREE.Vector3, to: THREE.Vector3) {
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (const { a, e1, e2 } of all) {
    const det = e1.dot(p.crossVectors(to, e2));
    if (Math.abs(det) < 1e-9) continue;
    const u = s.subVectors(from, a).dot(p) / det;
    if (u < 0 || u > 1) continue;
    const q = s.cross(e1);
    const v = to.dot(q) / det;
    if (v < 0 || u + v > 1) continue;
    if (e2.dot(q) / det > 0.05) return true;
  }
  return false;
}

describe('la partie nette de la carte est le sol que la sonde voyait éclairé', () => {
  const service = horizonsServiceFromDisk();
  const ephemeris = new EphemerisService();

  it.each(PASSES)('%s, %s', async (body, iso, probe) => {
    const date = new Date(iso);
    const model = PUBLISHED_ROTATIONS.get(body)!;
    const north = ephemeris.getPublishedPole(model, date);
    const meridian = ephemeris.getPublishedMeridian(model, date);
    const east = north.clone().cross(meridian);
    /** Latitude et longitude Est, dans le repère de la carte, d'une direction de la scène. */
    const onMap = (d: THREE.Vector3): [number, number] => [
      THREE.MathUtils.radToDeg(Math.asin(d.dot(north))),
      THREE.MathUtils.radToDeg(Math.atan2(d.dot(east), d.dot(meridian))),
    ];
    const [x, y, z] = probe;
    const toProbe = onMap(equatorialToScene(x, y, z).normalize());
    const toSun = onMap(
      service.getHeliocentricAU(body, date)!.clone().negate().normalize()
    );

    const all = facets(body);
    const sampled = all.filter((_, k) => k % 6 === 0);
    const map = await sharpness(body);
    const detail = sampled.map(({ centre }) => {
      const { latitudeDeg, longitudeDeg } = localDirectionToGeographic(centre);
      const lon = (((longitudeDeg + 180) % 360) + 360) % 360;
      return map[
        Math.min(ROWS - 1, Math.floor((90 - latitudeDeg) / CELL)) * COLUMNS +
          Math.min(COLUMNS - 1, Math.floor(lon / CELL))
      ]!;
    });

    /** Corrélation, pondérée par l'aire, entre « vu et éclairé » et la netteté, le modèle tourné de `turn` degrés. */
    const agreement = (turn: number): number => {
      const [p, s] = [toProbe, toSun].map(([lat, lon]) =>
        geographicToLocalDirection(lat, lon + turn)
      );
      let [w, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
      sampled.forEach(({ centre, normal, area }, k) => {
        const from = centre.clone().addScaledVector(normal, 0.02);
        const seen =
          normal.dot(p!) > 0.17 &&
          normal.dot(s!) > 0.1 &&
          !blocked(all, from, p!) &&
          !blocked(all, from, s!)
            ? 1
            : 0;
        w += area;
        a += area * seen;
        b += area * detail[k]!;
        aa += area * seen;
        bb += area * detail[k]! ** 2;
        ab += area * seen * detail[k]!;
      });
      return (
        (ab / w - (a * b) / w ** 2) /
        Math.sqrt((aa / w - (a / w) ** 2) * (bb / w - (b / w) ** 2))
      );
    };

    const asDelivered = agreement(0);
    expect(asDelivered).toBeGreaterThan(0.6);
    for (let turn = 30; turn < 360; turn += 30)
      expect(agreement(turn), `${turn}°`).toBeLessThan(asDelivered);
  });
});
