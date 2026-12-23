import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  addAerialPerspective,
  AERIAL_FRAGMENT_APPLY,
  AERIAL_VERTEX_MAIN,
  AERIAL_VERTEX_MAIN_BELOW,
  hasAerialPerspective,
} from './aerialPerspective';
import { attachSky } from './skyLayer';

const compile = (material: THREE.Material) => {
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader:
      '#include <common>\n#include <opaque_fragment>\n#include <tonemapping_fragment>',
  } as unknown as Parameters<NonNullable<THREE.Material['onBeforeCompile']>>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
};

describe('aerial perspective', () => {
  it('scatters per vertex after projection, and applies before the tone curve', () => {
    const material = new THREE.MeshStandardMaterial();
    const uniforms = { uKmPerUnit: { value: 1 } };
    addAerialPerspective(material, uniforms);
    const shader = compile(material);
    expect(shader.vertexShader).toContain(
      '#include <project_vertex>\n' + AERIAL_VERTEX_MAIN
    );
    // Sur la radiance LINÉAIRE : après `opaque_fragment`, avant `tonemapping_fragment`.
    const f = shader.fragmentShader;
    expect(f.indexOf(AERIAL_FRAGMENT_APPLY)).toBeGreaterThan(
      f.indexOf('#include <opaque_fragment>')
    );
    expect(f.indexOf(AERIAL_FRAGMENT_APPLY)).toBeLessThan(
      f.indexOf('#include <tonemapping_fragment>')
    );
    // Les MÊMES objets d'uniforms que le ciel : il les met à jour, le sol les lit.
    expect(shader.uniforms['uKmPerUnit']).toBe(uniforms.uKmPerUnit);
    expect(material.customProgramCacheKey()).toMatch(/-aerial$/);
  });

  it('keeps the material’s own shader work, and is added once', () => {
    const material = new THREE.MeshStandardMaterial();
    let own = 0;
    material.onBeforeCompile = () => {
      own += 1;
    };
    addAerialPerspective(material, {});
    addAerialPerspective(material, {});
    const shader = compile(material);
    expect(own).toBe(1);
    expect(shader.vertexShader.split(AERIAL_VERTEX_MAIN)).toHaveLength(2);
  });
});

describe('the sky veils the ground it is attached to', () => {
  /** Un corps à l'origine : sa sphère, un carreau déjà posé, ses nuages et sa coque d'air. */
  const planet = () => {
    const group = new THREE.Group();
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.02),
      new THREE.MeshBasicMaterial()
    );
    const surface = new THREE.Mesh(
      new THREE.SphereGeometry(1),
      new THREE.MeshStandardMaterial()
    );
    surface.name = 'earth_surface';
    const tile = new THREE.Mesh(
      new THREE.PlaneGeometry(),
      new THREE.MeshStandardMaterial()
    );
    tile.name = 'tile_5_3_7';
    const clouds = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(
      new THREE.SphereGeometry(1.01),
      new THREE.MeshStandardMaterial()
    );
    clouds.name = 'earth_clouds';
    group.add(surface, tile, clouds, atmosphere);

    const body = {
      group,
      renderedRadius: () => 1,
      figureRatioToward: () => 1,
      sunWorld: new THREE.Vector3(1e6, 0, 0),
      createSurfaceOverlayMaterial: (): THREE.Material =>
        new THREE.MeshStandardMaterial(),
    };
    return { surface, tile, clouds, atmosphere, body };
  };
  /** Le rendu, réduit à ce que lit la géométrie du ciel : le numéro de l'image en cours. */
  const rendererAt = (frame: number) =>
    ({ info: { render: { frame } } }) as unknown as THREE.WebGLRenderer;

  it('patches the body’s sphere, its tiles, and every tile created afterwards', () => {
    const { surface, tile, clouds, atmosphere, body } = planet();
    const original = body.createSurfaceOverlayMaterial;
    const binding = attachSky(body, 'bruneton-2017', 6371, atmosphere);

    expect(hasAerialPerspective(surface.material)).toBe(true);
    expect(hasAerialPerspective(tile.material)).toBe(true);
    // Les nuages : leur matériau COURANT est voilé avant chaque rendu, y compris celui qui le
    // remplace ensuite (la couche du modèle bascule le maillage sur son propre matériau).
    const render = () =>
      clouds.onBeforeRender(
        rendererAt(1),
        new THREE.Scene(),
        new THREE.PerspectiveCamera(),
        clouds.geometry,
        clouds.material,
        new THREE.Group()
      );
    render();
    expect(hasAerialPerspective(clouds.material)).toBe(true);
    // Le voile du sol SOUS le nuage : sa coque à 1,01 rayon est au-dessus de presque tout l'air.
    expect(compile(clouds.material).vertexShader).toContain(
      AERIAL_VERTEX_MAIN_BELOW
    );
    const ownClouds = clouds.material;
    clouds.material = new THREE.MeshStandardMaterial();
    render();
    expect(hasAerialPerspective(clouds.material)).toBe(true);
    expect(hasAerialPerspective(ownClouds)).toBe(true);
    // Pas un matériau en couleurs d'affichage (le modèle) : le voile est une radiance linéaire.
    clouds.material = new THREE.MeshBasicMaterial({ toneMapped: false });
    render();
    expect(hasAerialPerspective(clouds.material)).toBe(false);
    expect(hasAerialPerspective(body.createSurfaceOverlayMaterial())).toBe(
      true
    );

    binding.dispose();
    // Le crochet des nuages est rendu : un matériau neuf n'est plus voilé.
    clouds.material = new THREE.MeshStandardMaterial();
    render();
    expect(hasAerialPerspective(clouds.material)).toBe(false);
    expect(body.createSurfaceOverlayMaterial).toBe(original);
    expect(hasAerialPerspective(body.createSurfaceOverlayMaterial())).toBe(
      false
    );
  });

  it('places the air for the camera that draws, on a tile drawn before the sphere', () => {
    // Un carreau au bord fondu se dessine AVANT la sphère (`SurfaceTile`, ordre `niveau - 100`) : son matériau
    // est le premier à demander la géométrie du ciel, et aucun autre crochet n'a encore tourné. Sans le sien, il
    // lisait la caméra de l'image précédente, et le voile clignotait à chaque cran de molette.
    const { tile, atmosphere, body } = planet();
    const placed = vi.spyOn(body, 'renderedRadius');
    attachSky(body, 'bruneton-2017', 6371, atmosphere);
    const cameraAt = (z: number) => {
      const camera = new THREE.PerspectiveCamera();
      camera.position.z = z;
      camera.updateMatrixWorld();
      return camera;
    };
    const draw = (
      material: THREE.Material,
      frame: number,
      camera: THREE.Camera
    ) => {
      material.onBeforeRender(
        rendererAt(frame),
        new THREE.Scene(),
        camera,
        tile.geometry,
        tile,
        new THREE.Group()
      );
      return (compile(material).uniforms['uCenterView']!.value as THREE.Vector3)
        .z;
    };
    const arrived = body.createSurfaceOverlayMaterial();
    for (const material of [tile.material, arrived]) {
      expect(draw(material, 1, cameraAt(3))).toBeCloseTo(-3, 9);
      expect(draw(material, 2, cameraAt(2))).toBeCloseTo(-2, 9);
    }

    // Une seule fois par image et par caméra : cent carreaux ne refont pas cent fois le calcul, mais le second
    // œil d'une session XR, dessiné dans la même image, a sa propre géométrie.
    placed.mockClear();
    const left = cameraAt(4);
    draw(tile.material, 3, left);
    draw(arrived, 3, left);
    expect(placed).toHaveBeenCalledTimes(1);
    expect(draw(arrived, 3, cameraAt(5))).toBeCloseTo(-5, 9);
  });
});
