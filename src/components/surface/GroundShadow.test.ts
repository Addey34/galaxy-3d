import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GroundShadow, type GroundShadowInput } from './GroundShadow';

/** Un corps de rayon 1 unité pour 1 000 km, une plaque de sol au pôle, une caméra à 5 km au-dessus. */
function setup(size = 256) {
  const shadow = new GroundShadow(size);
  const body = new THREE.Object3D();
  body.add(shadow.anchor);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.02));
  ground.position.y = 1;
  body.add(ground);
  body.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 1, 1e-5, 10);
  camera.position.set(0, 1.005, 0);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const render = vi.fn();
  const renderer = {
    xr: { isPresenting: false },
    autoClear: false,
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render,
  } as unknown as THREE.WebGLRenderer;
  const input = (over: Partial<GroundShadowInput> = {}): GroundShadowInput => ({
    camera,
    sunWorld: new THREE.Vector3(1000, 1000, 0),
    layerRadius: 1,
    radiusKm: 1000,
    groundRadiusKm: 1000,
    body: 'earth',
    casters: [ground],
    version: 'a',
    ...over,
  });
  return { shadow, renderer, render, input };
}

describe('GroundShadow', () => {
  it('dessine la carte une fois, puis la garde tant que rien ne bouge', () => {
    const { shadow, renderer, render, input } = setup();
    shadow.update(renderer, input());
    shadow.update(renderer, input());
    expect(render).toHaveBeenCalledTimes(1);
    expect(shadow.strength).toBe(1);
    shadow.update(
      renderer,
      input({ sunWorld: new THREE.Vector3(900, 1000, 0) })
    );
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('n’en dessine aucune la nuit, sous les nuages de Vénus, de haut, ni en réalité virtuelle', () => {
    const { shadow, renderer, render, input } = setup();
    shadow.update(
      renderer,
      input({ sunWorld: new THREE.Vector3(1000, -10, 0) })
    );
    shadow.update(renderer, input({ body: 'venus' }));
    // Le même point de vue au-dessus d'un sol bien plus bas : 105 km d'altitude.
    shadow.update(renderer, input({ groundRadiusKm: 900 }));
    renderer.xr.isPresenting = true;
    shadow.update(renderer, input());
    expect(render).not.toHaveBeenCalled();
    expect(shadow.strength).toBe(0);
  });

  it('retouche le matériau une fois, sous une clé de programme à elle', () => {
    const { shadow } = setup();
    const material = new THREE.MeshStandardMaterial();
    material.customProgramCacheKey = () => 'essai';
    shadow.install(material);
    expect(material.customProgramCacheKey()).toBe('essai-ground-shadow');
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms).toHaveProperty('uGroundShadowMap');
    expect(shader.fragmentShader).toContain('groundShadowAt( - vViewPosition');
    // Un matériau sans terminateur adouci (les bâtiments) n'en demande pas la fonction.
    expect(shader.fragmentShader).not.toContain('terminatorLight');
  });
});
