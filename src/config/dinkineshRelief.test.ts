import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from './bodies';
import { modelFile, readGlbGeometry } from './shapeModelFixture';

/**
 * LE RELIEF DE DINKINESH EST UNE MESURE (2026-12-29).
 *
 * Aucun modèle de forme n'est publié : Galaxy l'a calculé depuis les photos de Lucy (`scripts/spice-pose/stereo.py`). Ses témoins sont
 * écrits dans `scripts/stereo-shapes.json` ; ce test tient les nombres que l'application et `docs/ARCHITECTURE.md` annoncent, et
 * vérifie que le fichier 3D livré est bien ce relief et non la toupie lisse de l'article.
 */
const REPORT = (
  JSON.parse(readFileSync('scripts/stereo-shapes.json', 'utf8')) as Record<
    string,
    {
      stereoShare: number;
      twoSets: {
        medianGapM: number;
        rmsGapM: number;
        reliefM: number;
        likeness: number;
        likenessShifted24Deg: number;
      };
      silhouettesNotUsed: { reliefM: number; publishedM: number };
      shadows: { relief: number; published: number };
      meanDiameterM: { relief: number };
      shift: Record<string, [number, number]>;
    }
  >
)['dinkinesh-lucy']!;
const DOC = readFileSync('docs/ARCHITECTURE.md', 'utf8');
const RECIPE = (
  JSON.parse(readFileSync('scripts/spice-pose-targets.json', 'utf8')) as {
    targets: Record<string, { stereo?: { images: string[] } }>;
  }
).targets['dinkinesh-lucy']!;

const french = (value: number): string => String(value).replace('.', ',');

/** Rayon du modèle livré dans une direction (longitude Est, pôle sur +Y), en rayons moyens : le sommet le plus proche. */
function radiusAt(lat: number, lon: number): number {
  const { positions } = readGlbGeometry(modelFile('dinkinesh', '2k'));
  const [phi, lambda] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  const u = [
    Math.cos(phi) * Math.cos(lambda),
    Math.sin(phi),
    -Math.cos(phi) * Math.sin(lambda),
  ];
  let best = { cos: -1, r: 0 };
  for (let i = 0; i < positions.length; i += 3) {
    const p = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    const r = Math.hypot(...p);
    const cos = (p[0]! * u[0]! + p[1]! * u[1]! + p[2]! * u[2]!) / r;
    if (cos > best.cos) best = { cos, r };
  }
  return best.r;
}

describe('le relief de Dinkinesh, mesuré sur les photos de Lucy', () => {
  it('se retrouve avec deux lots de photos sans aucune en commun', () => {
    const { rmsGapM, reliefM, likeness, likenessShifted24Deg } = REPORT.twoSets;
    expect(rmsGapM).toBeLessThan(reliefM / 5);
    expect(likeness).toBeGreaterThan(0.95);
    expect(likenessShifted24Deg).toBeLessThan(0.7);
  });

  it('suit mieux que la toupie les silhouettes et les ombres des photos', () => {
    const { silhouettesNotUsed, shadows } = REPORT;
    expect(silhouettesNotUsed.reliefM).toBeLessThan(
      silhouettesNotUsed.publishedM / 2
    );
    expect(shadows.relief).toBeGreaterThan(2 * shadows.published);
  });

  it('garde la taille publiée, 719 mètres à 24 près', () => {
    const radius = CELESTIAL_CONFIG.bodies.dinkinesh.realData!.radiusKm!;
    expect(Math.abs(REPORT.meanDiameterM.relief - 2000 * radius)).toBeLessThan(
      24
    );
  });

  /** Hauteur du modèle livré au-dessus de la toupie de l'article, en mètres. */
  const height = (lat: number, lon: number): number => {
    const phi = (Math.abs(lat) * Math.PI) / 180;
    let [low, high] = [0.3, 0.45];
    for (let i = 0; i < 40; i++) {
      const r = (low + high) / 2;
      const inside =
        ((r * Math.cos(phi)) / 0.4) ** 2 + ((r * Math.sin(phi)) / 0.35) ** 1.35;
      if (inside > 1) high = r;
      else low = r;
    }
    return 1000 * (radiusAt(lat, lon) - low);
  };

  it('est dans le fichier 3D : la crête dépasse, ses flancs sont creux', () => {
    // À 60 degrés Ouest, au milieu du côté vu. La toupie lisse n'a ni l'un ni l'autre.
    expect(height(0, -60)).toBeGreaterThan(20);
    expect(height(35, -60)).toBeLessThan(-20);
    expect(height(-60, -60)).toBeLessThan(-20);
  });

  it('dresse une crête là où l’UAI nomme Bella Dorsum', () => {
    // Le long de son méridien, une bosse entre deux creux, qu'aucun réglage n'a cherchée : 24,4 degrés Nord publiés.
    const along = (lat: number): number =>
      [-2, 0, 2].reduce((sum, d) => sum + height(lat, -48.9 + d) / 3, 0);
    let crest = { lat: 0, m: -Infinity };
    for (let lat = 19; lat <= 30; lat += 1)
      if (along(lat) > crest.m) crest = { lat, m: along(lat) };
    expect(Math.abs(crest.lat - 24.4)).toBeLessThan(4);
    expect(crest.m - along(15)).toBeGreaterThan(4);
    expect(crest.m - along(32)).toBeGreaterThan(8);
  });

  it('annonce dans la documentation les nombres du relevé', () => {
    const section = DOC.slice(
      DOC.indexOf('**Le relief est mesuré par stéréo**')
    );
    const { twoSets, silhouettesNotUsed, shadows, meanDiameterM } = REPORT;
    for (const text of [
      `La stéréo couvre ${Math.round(100 * REPORT.stereoShare)} % de la surface`,
      `écart médian de ${french(twoSets.medianGapM)} m et quadratique de ${french(twoSets.rmsGapM)} m pour ${french(twoSets.reliefM)} m de relief`,
      `à ${french(silhouettesNotUsed.reliefM)} m de ce relief contre ${french(silhouettesNotUsed.publishedM)} m de la toupie`,
      `à ${french(shadows.relief)} contre ${french(shadows.published)}`,
      `redonne ${meanDiameterM.relief} m de diamètre moyen`,
    ])
      expect(section).toContain(text);
  });

  it('compte dans la fiche les photos vraiment utilisées', () => {
    const images = RECIPE.stereo!.images;
    expect(Object.keys(REPORT.shift).sort()).toEqual([...images].sort());
    for (const locale of ['en', 'fr', 'es', 'pt-BR'])
      expect(
        readFileSync(`src/i18n/dict-card-${locale}.ts`, 'utf8').match(
          /'bi\.shapeOrigin\.top':\s*'([^']*)'/
        )![1]
      ).toContain(` ${images.length} `);
  });
});
