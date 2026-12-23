import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { SurfaceTile } from './SurfaceTile';
import { chainOnBeforeCompile } from '@/config/layerConfig';
import { NO_FADE } from '@/core/coverageFeather';
import { MISSING_BLACK_LINEAR, NOTHING_MISSING } from '@/core/missingData';
import { TEXTURE_SETTINGS } from '@/config/engine';
import { geographicToLocalDirection } from '@/core/frames';
import { tileBounds, WMTS_EQUIRECTANGULAR_2x1 } from '@/core/tilePyramid';

/**
 * UN CARREAU EST POSÉ SUR LA MÊME SPHÈRE QUE LA SURFACE, À LA MÊME PARAMÉTRISATION.
 *
 * C'est la décision 1 du lot 9 : un carreau hérite du pôle IAU et de la phase de rotation
 * parce qu'il est un enfant du groupe qui tourne, et il n'a le droit de recalculer NI l'un
 * NI l'autre. Ce qui reste à prouver ici est la seule chose qu'il calcule lui-même : que
 * l'emprise géographique de sa tuile tombe exactement là où `frames.geographicToLocalDirection`
 * la place — la fonction MESURÉE au lot 8 contre quatre épicentres publiés de l'USGS.
 *
 * Une erreur de convention ne se voit pas : le carreau s'affiche, il est net, et il montre un
 * autre endroit du corps. C'est pour cela que ce test compare des sommets, pas une capture.
 */
describe('géométrie d’un carreau', () => {
  const RADIUS = 0.27;

  function tileFor(index: {
    level: number;
    row: number;
    column: number;
  }): SurfaceTile {
    return new SurfaceTile({
      index,
      radius: RADIUS,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material: new THREE.MeshBasicMaterial(),
    });
  }

  /** Sommets extrêmes de la géométrie, comme `SphereGeometry` les range. */
  function corners(tile: SurfaceTile): {
    first: THREE.Vector3;
    last: THREE.Vector3;
  } {
    const position = tile.mesh.geometry.getAttribute('position');
    return {
      first: new THREE.Vector3().fromBufferAttribute(position, 0),
      last: new THREE.Vector3().fromBufferAttribute(
        position,
        position.count - 1
      ),
    };
  }

  it.each([
    { level: 0, row: 0, column: 0 },
    { level: 3, row: 2, column: 11 },
    { level: 8, row: 98, column: 471 },
  ])(
    'place les coins de la tuile $level/$row/$column sur leur latitude et leur longitude',
    (index) => {
      const bounds = tileBounds(index, WMTS_EQUIRECTANGULAR_2x1);
      const { first, last } = corners(tileFor(index));

      // `SphereGeometry` commence au coin (phiStart, thetaStart) : ouest et NORD, ce qui est
      // exactement le coin haut-gauche d'une tuile WMTS. Le dernier sommet est le coin opposé.
      const northWest = geographicToLocalDirection(
        bounds.north,
        bounds.west
      ).multiplyScalar(RADIUS);
      const southEast = geographicToLocalDirection(
        bounds.south,
        bounds.east
      ).multiplyScalar(RADIUS);

      // 1e-6 unité sur un rayon de 0,27 : c'est la précision d'un `Float32Array`, où la
      // géométrie est rangée. Une erreur de CONVENTION, elle, se compterait en dixièmes
      // d'unité — un hémisphère entier de décalage —, donc ce seuil discrimine largement.
      expect(first.distanceTo(northWest)).toBeLessThan(1e-6);
      expect(last.distanceTo(southEast)).toBeLessThan(1e-6);
    }
  );

  it('couvre exactement l’emprise de sa tuile, sans déborder ni manquer', () => {
    const index = { level: 4, row: 5, column: 20 };
    const bounds = tileBounds(index, WMTS_EQUIRECTANGULAR_2x1);
    const position = tileFor(index).mesh.geometry.getAttribute('position');
    const vertex = new THREE.Vector3();
    let minLat = 90;
    let maxLat = -90;
    let minLon = 180;
    let maxLon = -180;
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i).normalize();
      const lat = Math.asin(vertex.y) * (180 / Math.PI);
      const lon =
        (((Math.atan2(vertex.z, -vertex.x) / (2 * Math.PI) + 1) % 1) - 0.5) *
        360;
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
    }
    // 4 décimales de degré, soit environ 3 mètres au sol sur la Lune : très en deçà d'un
    // carreau, et au-dessus du bruit d'un `Float32Array`.
    expect(minLat).toBeCloseTo(bounds.south, 4);
    expect(maxLat).toBeCloseTo(bounds.north, 4);
    expect(minLon).toBeCloseTo(bounds.west, 4);
    expect(maxLon).toBeCloseTo(bounds.east, 4);
  });

  it('reste invisible tant qu’aucune image n’est posée', () => {
    // Un carreau blanc au-dessus de la surface serait pire que l'absence de carreau.
    const tile = tileFor({ level: 5, row: 1, column: 1 });
    expect(tile.mesh.visible).toBe(false);
    tile.setTexture(new THREE.Texture());
    expect(tile.mesh.visible).toBe(true);
  });

  it('filtre son image en anisotrope, la caméra regardant le sol de biais', () => {
    // Mesuré le 2026-10-23 au Mont Blanc, même vue : variance du laplacien 262 sans, 461 avec
    // (+76 %), à 60 i/s des deux côtés. Le réglage existait pour les textures livrées (8) et
    // n'atteignait pas les carreaux, laissés à 1 par three.
    const tile = tileFor({ level: 5, row: 1, column: 1 });
    const image = new THREE.Texture();
    expect(image.anisotropy).toBe(1);
    tile.setTexture(image);
    expect(image.anisotropy).toBe(TEXTURE_SETTINGS.defaultSettings.anisotropy);
    expect(image.anisotropy).toBeGreaterThan(1);
  });

  it('DÉPLACE ses sommets quand on lui donne des hauteurs, et retire le décalage de profondeur', () => {
    // Les deux moitiés de la même décision (lot 9, phase 9D) : un carreau qui porte du relief
    // n'est plus sur la sphère, donc il n'a plus à se disputer son plan de profondeur — et le
    // décalage, qui s'applique aussi à la jupe, dessinait une ligne sombre le long de chaque
    // carreau. Mesuré à l'écran, invisible à la relecture.
    const segments = 4;
    const apron = segments + 3;
    const heights = {
      values: new Float32Array(apron * apron).fill(0.01),
      segments,
    };
    const tile = new SurfaceTile({
      index: { level: 6, row: 30, column: 90 },
      radius: RADIUS,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material: new THREE.MeshBasicMaterial(),
      heights,
      skirtDepth: 0.002,
    });
    expect(tile.hasHeights).toBe(true);
    const position = tile.mesh.geometry.getAttribute('position');
    const vertex = new THREE.Vector3();
    let deepest = Number.POSITIVE_INFINITY;
    let highest = 0;
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i);
      deepest = Math.min(deepest, vertex.length());
      highest = Math.max(highest, vertex.length());
    }
    expect(highest).toBeCloseTo(RADIUS + 0.01, 6);
    // La jupe descend de la profondeur demandée, et de rien de plus : une jupe qui rejoindrait
    // la sphère livrée ferait des murs de dix kilomètres sous chaque carreau.
    expect(deepest).toBeCloseTo(RADIUS + 0.01 - 0.002, 6);
    expect((tile.mesh.material as THREE.Material).polygonOffset).toBe(false);
  });

  it('décale la PROFONDEUR, jamais la géométrie', () => {
    // Un décalage radial serait une altitude inventée, ce que l'invariant du lot interdit :
    // les sommets doivent rester exactement sur la sphère de rayon `radius`.
    const tile = tileFor({ level: 6, row: 30, column: 90 });
    const position = tile.mesh.geometry.getAttribute('position');
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i);
      expect(vertex.length()).toBeCloseTo(RADIUS, 6);
    }
    const material = tile.mesh.material as THREE.Material;
    expect(material.polygonOffset).toBe(true);
    // Le niveau le plus fin doit gagner quand deux niveaux se recouvrent brièvement.
    expect(material.polygonOffsetUnits).toBeLessThan(-6);
  });
});

/**
 * UN CARREAU APPARAÎT EN FONDU, PUIS REDEVIENT UN OPAQUE ORDINAIRE (2026-10-19).
 *
 * Sans fondu, l'océan du Blue Marble (plus sombre que la texture de base) remplaçait celle-ci par
 * à-coups, carreau après carreau. Le matériau n'est transparent que le temps du fondu : Three
 * compile un matériau opaque avec `OPAQUE` (alpha forcé à 1), donc un carreau fini doit le
 * redevenir, sinon il resterait mélangé à ce qu'il recouvre.
 */
describe('fondu d’entrée d’un carreau', () => {
  function fadingTile() {
    const material = new THREE.MeshBasicMaterial();
    const tile = new SurfaceTile({
      index: { level: 3, row: 1, column: 2 },
      radius: 0.27,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material,
    });
    return { tile, material };
  }

  it('starts transparent at zero opacity, and says it is fading', () => {
    const { tile, material } = fadingTile();
    tile.setTexture(new THREE.Texture(), undefined, 1000);
    expect(tile.fading).toBe(true);
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBe(0);
  });

  it('rises with the clock, then goes back to an opaque material', () => {
    const { tile, material } = fadingTile();
    tile.setTexture(new THREE.Texture(), undefined, 1000);
    expect(tile.advanceFade(1200)).toBe(true);
    expect(material.opacity).toBeGreaterThan(0);
    expect(material.opacity).toBeLessThan(1);
    expect(tile.advanceFade(5000)).toBe(false);
    expect(tile.fading).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
  });

  it('rend à un matériau TRANSPARENT sa transparence après le fondu (couche de nuages)', () => {
    // Un carreau de nuages passé opaque était dessiné dans la passe opaque, puis recouvert par le sol.
    const material = new THREE.MeshBasicMaterial({ transparent: true });
    const tile = new SurfaceTile({
      index: { level: 3, row: 1, column: 2 },
      radius: 0.27,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material,
    });
    tile.setTexture(new THREE.Texture(), undefined, 1000);
    expect(tile.advanceFade(5000)).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(true);
    tile.setTexture(new THREE.Texture(), undefined, 1000);
    tile.finishFade();
    expect(material.transparent).toBe(true);
  });

  it('does not fade at all without a start instant (reduced motion)', () => {
    const { tile, material } = fadingTile();
    tile.setTexture(new THREE.Texture());
    expect(tile.fading).toBe(false);
    expect(material.transparent).toBe(false);
    expect(tile.advanceFade(5000)).toBe(false);
  });
});

describe('SurfaceTile retenu (révélation groupée)', () => {
  function heldTile() {
    const material = new THREE.MeshBasicMaterial();
    const tile = new SurfaceTile({
      index: { level: 3, row: 1, column: 2 },
      radius: 1,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material,
    });
    tile.setTexture(new THREE.Texture(), undefined, 'hold');
    return { tile, material };
  }

  it('reste à l’opacité 0 tant qu’on ne lève pas la rétention, et dit qu’il attend', () => {
    const { tile, material } = heldTile();
    expect(tile.held).toBe(true);
    expect(tile.fading).toBe(true);
    expect(material.opacity).toBe(0);
    expect(tile.advanceFade(10_000)).toBe(true);
    expect(material.opacity).toBe(0);
  });

  it('se fond depuis l’instant commun de startFade, puis redevient opaque', () => {
    const { tile, material } = heldTile();
    tile.startFade(5000);
    expect(tile.held).toBe(false);
    expect(tile.advanceFade(5000)).toBe(true);
    expect(material.opacity).toBe(0);
    expect(tile.advanceFade(5000 + 10_000)).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
  });
});

/**
 * #468 : un carreau encore en fondu que le moteur ne veut plus est RETENU, pas détruit. Pour que
 * son retour soit un carreau complet et non une moitié de fondu, `finishFade` le termine d'un coup.
 */
describe('finishFade (carreau en fondu retenu)', () => {
  function tileWith(fadeFromMs: number | 'hold') {
    const material = new THREE.MeshBasicMaterial();
    const tile = new SurfaceTile({
      index: { level: 3, row: 1, column: 2 },
      radius: 1,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material,
    });
    tile.setTexture(new THREE.Texture(), undefined, fadeFromMs);
    return { tile, material };
  }

  it('rend opaque un carreau à mi-fondu, qui ne fond plus ensuite', () => {
    const { tile, material } = tileWith(1000);
    expect(tile.advanceFade(1200)).toBe(true);
    expect(material.opacity).toBeLessThan(1);
    tile.finishFade();
    expect(tile.fading).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
    expect(tile.advanceFade(1300)).toBe(false);
    expect(material.opacity).toBe(1);
  });

  it('libère aussi un carreau encore en attente de la révélation du groupe', () => {
    const { tile, material } = tileWith('hold');
    expect(tile.held).toBe(true);
    tile.finishFade();
    expect(tile.held).toBe(false);
    expect(tile.fading).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(false);
  });
});

describe('SurfaceTile, fondu de la frontière de couverture (GAL-EARTH-VISUAL-COHERENCE-001)', () => {
  const RADIUS = 0.27;
  const make = (coverageFeather: boolean): SurfaceTile =>
    new SurfaceTile({
      index: { level: 2, row: 1, column: 3 },
      radius: RADIUS,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material: new THREE.MeshBasicMaterial(),
      coverageFeather,
    });

  it('n’est posé que pour un jeu qui le demande : sans lui, rien ne change (autres corps, nuages)', () => {
    const plain = make(false);
    expect(plain.featherActive).toBe(false);
    plain.setEdgeTarget({ ...NO_FADE, east: 1 });
    expect(plain.advanceEdges(16)).toBe(false);
    expect(
      (plain.mesh.material as THREE.Material).customProgramCacheKey?.() ?? ''
    ).not.toContain('coverage-feather');
    const feathered = make(true);
    expect(
      (feathered.mesh.material as THREE.Material).customProgramCacheKey!()
    ).toContain('coverage-feather');
  });

  it('un bord découvert rend la tuile transparente le temps du fondu, puis rend sa transparence propre', () => {
    const tile = make(true);
    const material = tile.mesh.material as THREE.Material;
    expect(material.transparent).toBe(false);
    tile.setEdgeTarget({ ...NO_FADE, east: 1 });
    expect(tile.advanceEdges(Number.POSITIVE_INFINITY)).toBe(true);
    expect(tile.featherActive).toBe(true);
    expect(material.transparent).toBe(true);
    // La couverture revient : le poids retombe, la tuile redevient opaque.
    tile.setEdgeTarget(NO_FADE);
    tile.advanceEdges(Number.POSITIVE_INFINITY);
    expect(tile.featherActive).toBe(false);
    expect(material.transparent).toBe(false);
  });

  it('porte son emprise en degrés, celle que le moteur compare', () => {
    const tile = make(true);
    expect(tile.bounds.east).toBeGreaterThan(tile.bounds.west);
    expect(tile.bounds.north).toBeGreaterThan(tile.bounds.south);
  });
});

describe('SurfaceTile, absence de mesure (`noData`)', () => {
  const compile = (
    noData: 'black' | undefined,
    coverageFeather = true
  ): { fragment: string; missing: unknown; key: string } => {
    const material = new THREE.MeshBasicMaterial();
    // Une retouche du corps posée avant, comme le recalage de l'océan : l'absence doit la précéder.
    chainOnBeforeCompile(material, (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n/* océan */'
      );
    });
    const tile = new SurfaceTile({
      index: { level: 2, row: 1, column: 3 },
      radius: 0.27,
      shape: WMTS_EQUIRECTANGULAR_2x1,
      material,
      coverageFeather,
      ...(noData ? { noData } : {}),
    });
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '',
      fragmentShader: '#include <common>\n#include <map_fragment>',
    };
    const built = tile.mesh.material as THREE.Material;
    built.onBeforeCompile(
      shader as unknown as THREE.WebGLProgramParametersWithUniforms,
      undefined as unknown as THREE.WebGLRenderer
    );
    return {
      fragment: shader.fragmentShader,
      missing: shader.uniforms['uMissingBlack']?.value,
      key: built.customProgramCacheKey(),
    };
  };

  it('abandonne le noir de la couleur PUBLIÉE, avant que l’océan ne la teinte', () => {
    const { fragment, missing } = compile('black');
    expect(missing).toBe(MISSING_BLACK_LINEAR);
    expect(fragment.indexOf('discard;')).toBeGreaterThan(0);
    expect(fragment.indexOf('discard;')).toBeLessThan(
      fragment.indexOf('/* océan */')
    );
  });

  it('une mosaïque annuelle partage le programme sans rien abandonner', () => {
    const daily = compile('black');
    const yearly = compile(undefined);
    expect(yearly.missing).toBe(NOTHING_MISSING);
    expect(yearly.fragment).toBe(daily.fragment);
    expect(yearly.key).toBe(daily.key);
  });

  it('un jeu qui ne demande rien garde son shader', () => {
    expect(compile(undefined, false).fragment).not.toContain('discard;');
  });
});

describe('SurfaceTile, ordre de rendu du sol qui fond son bord', () => {
  it('se dessine avant les couches posées au-dessus (nuages : 1 + niveau), le plus fin devant le plus grossier', () => {
    const tile = (level: number, coverageFeather: boolean): SurfaceTile =>
      new SurfaceTile({
        index: { level, row: 1, column: 3 },
        radius: 0.27,
        shape: WMTS_EQUIRECTANGULAR_2x1,
        material: new THREE.MeshBasicMaterial(),
        coverageFeather,
      });
    const groundFine = tile(8, true);
    const groundCoarse = tile(5, true);
    const cloud = tile(3, false);
    expect(groundFine.mesh.renderOrder).toBeLessThan(cloud.mesh.renderOrder);
    expect(groundFine.mesh.renderOrder).toBeLessThan(0);
    expect(groundFine.mesh.renderOrder).toBeGreaterThan(
      groundCoarse.mesh.renderOrder
    );
  });
});
