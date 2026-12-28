import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { Mesh, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseShapeGlb } from '@/components/celestial/shapeGlb';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene, geographicToLocalDirection } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { PUBLISHED_ROTATIONS } from './datedRotation';

/**
 * LA CARTE DE PALLAS, CONTRE LES PHOTOS DU VLT (2026-12-28).
 *
 * La tache claire du sud est le point le plus clair des photos qui la montrent de face. On prend celle de l'image LIVRÉE, on la pose
 * sur le modèle livré, tourné par l'axe et la phase de l'application, et on regarde depuis la Terre à l'heure de la photo : elle doit
 * tomber là où la photo la montre. Une carte retournée, décalée, ou une phase fausse la mettrait ailleurs.
 *
 * `north` et `east` (km dans le ciel, depuis le centre du disque) sont imprimés par `pnpm pose:spice map pallas-vlt`, qui les lit sur
 * la photo, sans la carte.
 */
const PHOTOS = [
  { at: '2017-10-08T04:56:05Z', north: 158, east: 43 },
  { at: '2017-10-28T08:32:24Z', north: 82, east: 153 },
];
const DAY_MS = 86_400_000;
const LIGHT_DAYS_PER_AU = 499.004784 / 86_400;
/** Une pose dure 245 s, et l'heure écrite est celle du début. */
const HALF_EXPOSURE_MS = 122_500;

const horizons = horizonsServiceFromDisk();
const ephemeris = new EphemerisService();
const radiusKm =
  flattenBodies(CELESTIAL_CONFIG).get('pallas')!.realData!.radiusKm!;
const spot = { lat: 0, lon: 0 };
/** Le point du modèle livré sous la tache, en kilomètres. */
const ground = new Vector3();

beforeAll(async () => {
  const { data, info } = await sharp(
    'public/assets/textures/pallas/pallas_surface__vlt_sphere_1k.jpg'
  )
    .greyscale()
    .blur(4)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let best = -1;
  for (let y = height / 2; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = data[(y * width + x) * channels]!;
      if (value <= best) continue;
      best = value;
      spot.lat = 90 - ((y + 0.5) / height) * 180;
      spot.lon = -180 + ((x + 0.5) / width) * 360;
    }

  const file = readFileSync('public/assets/models/pallas/pallas_shape_1k.glb');
  const vertices: Vector3[] = [];
  parseShapeGlb(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  ).scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const position = o.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++)
      vertices.push(new Vector3().fromBufferAttribute(position, i));
  });
  const way = geographicToLocalDirection(spot.lat, spot.lon);
  const under = vertices
    .toSorted((a, b) => a.angleTo(way) - b.angleTo(way))
    .slice(0, 4);
  const mean = (list: Vector3[]) =>
    list.reduce((sum, v) => sum + v.length(), 0) / list.length;
  // Le fichier a sa propre unité : ramené au rayon moyen publié.
  ground.copy(way).multiplyScalar((mean(under) / mean(vertices)) * radiusKm);
});

/** Où la tache tombe dans le ciel, en km au nord et à l'est du centre ; `turnDeg` tourne la carte en trop. */
function onSky(iso: string, turnDeg = 0) {
  const seen = new Date(Date.parse(iso) + HALF_EXPOSURE_MS);
  const towards = horizons
    .getHeliocentricAU('pallas', seen)!
    .clone()
    .sub(horizons.getHeliocentricAU('earth', seen)!);
  const left = new Date(
    seen.getTime() - towards.length() * LIGHT_DAYS_PER_AU * DAY_MS
  );
  const rotation = PUBLISHED_ROTATIONS.get('pallas')!;
  const pole = ephemeris.getPublishedPole(rotation, left);
  const meridian = ephemeris.getPublishedMeridian(rotation, left);
  const ahead = pole.clone().cross(meridian);
  const sight = towards.normalize();
  const east = equatorialToScene(0, 0, 1).cross(sight).normalize();
  const north = sight.clone().cross(east);
  const local = (to: Vector3): Vector3 =>
    geographicToLocalDirection(
      (Math.asin(to.dot(pole)) * 180) / Math.PI,
      (Math.atan2(to.dot(ahead), to.dot(meridian)) * 180) / Math.PI + turnDeg
    );
  return { north: ground.dot(local(north)), east: ground.dot(local(east)) };
}

const gapKm = (photo: (typeof PHOTOS)[number], turnDeg = 0) => {
  const at = onSky(photo.at, turnDeg);
  return Math.hypot(at.north - photo.north, at.east - photo.east);
};

describe('la carte de Pallas', () => {
  it('porte la tache claire au sud', () => {
    expect(spot.lat).toBeLessThan(-30);
    expect(spot.lat).toBeGreaterThan(-42);
  });

  it.each(PHOTOS)('$at : la tache est là où la photo la montre', (photo) => {
    // Un pixel de la photo vaut 4,5 km.
    expect(gapKm(photo)).toBeLessThan(15);
  });

  it.each(PHOTOS)('$at : une carte tournée la mettrait ailleurs', (photo) => {
    for (let turnDeg = 15; turnDeg <= 345; turnDeg += 15)
      expect(gapKm(photo, turnDeg), String(turnDeg)).toBeGreaterThan(30);
  });
});
