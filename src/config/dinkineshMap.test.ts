import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * LA CARTE DE DINKINESH EST DANS LE REPÈRE DE L'UAI (2026-12-26).
 *
 * L'article qui publie sa forme ne fixe aucune origine des longitudes, et le noyau de la mission n'a que des valeurs d'attente. Les
 * noms que l'UAI a adoptés en 2024 portent, eux, des coordonnées. Totoka Saxum est un BLOC : au soleil du survol, il jette une ombre
 * nette sur la crête de l'équateur ; il CALE l'origine des longitudes (`seenLongitudeDeg`), sa latitude reste un témoin. Bella Dorsum
 * est une CRÊTE : elle borde le grand sillon, un côté éclairé, l'autre dans l'ombre ; elle n'a servi à rien et doit se lire à l'endroit
 * publié. Falsifié le 2026-12-29 : avec zéro pour origine, l'ombre de Totoka Saxum tombait à près de huit degrés de sa place.
 */
const WIDTH = 1440;
const PER_DEG = WIDTH / 360;

const NAMES = JSON.parse(
  readFileSync('public/assets/gazetteer/dinkinesh.json', 'utf8')
) as { name: string; lat: number; lon: number }[];
const published = (name: string): { lat: number; lon: number } => {
  const { lat, lon } = NAMES.find((n) => n.name === name)!;
  return { lat, lon: lon > 180 ? lon - 360 : lon };
};

let map: Buffer;
beforeAll(async () => {
  map = await sharp(
    'public/assets/textures/dinkinesh/dinkinesh_surface__lucy_relief_2k.jpg'
  )
    .resize(WIDTH, WIDTH / 2, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
});

/** Clarté moyenne d'un carré de `half` degrés de demi-côté ; longitude Est, 0 au centre de la carte. */
function tone(lat: number, lon: number, half: number): number {
  let sum = 0;
  let count = 0;
  for (let dy = -half; dy <= half; dy += 1 / PER_DEG)
    for (let dx = -half; dx <= half; dx += 1 / PER_DEG) {
      const x = Math.floor((lon + dx + 180) * PER_DEG);
      const y = Math.floor((90 - lat - dy) * PER_DEG);
      sum += map[y * WIDTH + x]!;
      count++;
    }
  return sum / count;
}

describe('la carte de Dinkinesh, contre les noms de l’UAI', () => {
  it('montre l’ombre la plus noire de la crête à l’endroit de Totoka Saxum', () => {
    let darkest = { lat: 0, lon: 0, contrast: Infinity };
    for (let lat = -6; lat <= 6; lat += 0.5)
      for (let lon = -45; lon <= 5; lon += 0.5) {
        const contrast = tone(lat, lon, 0.75) / tone(lat, lon, 5);
        if (contrast < darkest.contrast) darkest = { lat, lon, contrast };
      }
    const totoka = published('Totoka Saxum');
    expect(
      Math.hypot(darkest.lat - totoka.lat, darkest.lon - totoka.lon)
    ).toBeLessThan(2.5);
  });

  it('montre le bord du sillon à la latitude de Bella Dorsum', () => {
    const { lat, lon } = published('Bella Dorsum');
    // Le long de son méridien : la marche la plus forte, du flanc éclairé (sud) à l'ombre (nord).
    let edge = { at: 0, step: -Infinity };
    for (let at = 8; at <= 42; at += 0.5) {
      const step = tone(at - 1.5, lon, 1.25) - tone(at + 1.5, lon, 1.25);
      if (step > edge.step) edge = { at, step };
    }
    expect(Math.abs(edge.at - lat)).toBeLessThan(3);
  });
});
