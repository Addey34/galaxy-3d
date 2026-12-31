/**
 * LE SOLEIL EN LUMIÈRE VISIBLE (lot 29, 2026-12-31) : un disque uni au bord assombri, et un disque sombre par groupe de taches
 * relevé, à sa place et à son aire. L'image du graphiste, dessous, est couverte tant que cette vue est choisie.
 *
 * CE QUI EST MESURÉ : la position, l'aire du groupe et, jusqu'en 1976, celle du cœur sombre ; l'assombrissement du bord, dont la
 * loi à 550 nm est publiée (Cox, « Allen's Astrophysical Quantities », 4e édition, 2000).
 * CE QUI EST UN CHOIX DE DESSIN : la teinte orangée (le Soleil est blanc), la forme ronde (celle du groupe n'est pas dans le relevé),
 * les deux niveaux de sombre, et la part du cœur depuis 1977, qui est la moyenne des relevés de Greenwich.
 */
import * as THREE from 'three';
import { GLOW_GAINS } from '@/config/engine';
import { markGlowSource } from '@/components/systems/glowSelection';
import { geographicToLocalDirection } from '@/core/frames';
import { iauLongitudeToSceneLongitude } from '@/core/gazetteer';
import { spotAngularRadius, type SpotGroup } from '@/core/sunSpots';

/** Part de la lumière que laissent la pénombre et le cœur sombre : des niveaux de dessin. */
const PENUMBRA_LIGHT = 0.5;
const UMBRA_LIGHT = 0.08;

/** Teinte du centre du disque, en lumière linéaire : celle de l'image qu'il couvre, sans la saturer. */
const CENTRE_COLOR = new THREE.Color(1, 0.4, 0.05);

/** Éclat du disque selon le cosinus de l'angle de vue, 1 au centre : la loi à 550 nm, a1 et a2 (a0 = 1 - a1 - a2). */
export const LIMB_LAW = { a1: 0.93, a2: -0.23 } as const;

/**
 * Le disque uni, au-dessus de l'image, et les taches au-dessus de lui. L'écart dépasse le creux d'une facette (0,04 % du rayon à 128
 * côtés), pour que l'image couverte ne puisse pas percer.
 */
const PHOTOSPHERE_LIFT = 1.001;
const LIFT = 1.002;
const DISC_SEGMENTS = 128;
const SEGMENTS = 40;
/** Les anneaux du disque, en fraction du rayon entre le centre, le cœur sombre et le bord. */
const EDGE = 0.12;

export class SunSpots {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly _disc: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.ShaderMaterial
  >;

  constructor(
    private readonly layerRadius: number,
    private readonly umbraShare: number
  ) {
    // La couleur MULTIPLIE ce qui est déjà dessiné : 1 au bord ne change rien, une fraction assombrit.
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.name = 'sun_spots';
    this.mesh.renderOrder = 2;
    this._disc = new THREE.Mesh(
      new THREE.SphereGeometry(
        layerRadius * PHOTOSPHERE_LIFT,
        DISC_SEGMENTS,
        DISC_SEGMENTS
      ),
      new THREE.ShaderMaterial({
        toneMapped: false,
        uniforms: {
          uCentre: { value: CENTRE_COLOR },
          uLimb: { value: new THREE.Vector2(LIMB_LAW.a1, LIMB_LAW.a2) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec4 seen = modelViewMatrix * vec4( position, 1.0 );
            vNormal = normalMatrix * normal;
            vView = -seen.xyz;
            gl_Position = projectionMatrix * seen;
          }`,
        fragmentShader: `
          uniform vec3 uCentre;
          uniform vec2 uLimb;
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float mu = clamp( dot( normalize( vNormal ), normalize( vView ) ), 0.0, 1.0 );
            float light = 1.0 - uLimb.x - uLimb.y + mu * ( uLimb.x + mu * uLimb.y );
            gl_FragColor = vec4( uCentre * light, 1.0 );
            #include <colorspace_fragment>
          }`,
      })
    );
    this._disc.name = 'sun_visible_light';
    this._disc.renderOrder = 1;
    // Le halo naît du disque qu'on voit, pas de l'image qu'il couvre : elle transparaissait dans la lueur.
    markGlowSource(this._disc, GLOW_GAINS.star);
    this.group.add(this._disc, this.mesh);
  }

  /** Remplace les taches ; une liste vide les efface. */
  setGroups(groups: readonly SpotGroup[]): void {
    const position: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const north = new THREE.Vector3(0, 1, 0);
    for (const group of groups) {
      if (group.area <= 0) continue;
      const radius = spotAngularRadius(group.area);
      const share =
        group.umbra > 0 ? group.umbra / group.area : this.umbraShare;
      const core = Math.sqrt(Math.min(share, 1));
      const d = geographicToLocalDirection(
        group.lat,
        iauLongitudeToSceneLongitude(group.lon)
      );
      const centre = new THREE.Vector3(d.x, d.y, d.z);
      const east = new THREE.Vector3().crossVectors(north, centre).normalize();
      const up = new THREE.Vector3().crossVectors(centre, east);
      const rings: [number, number][] = [
        [Math.max(core - EDGE / 2, core / 2), UMBRA_LIGHT],
        [core + EDGE / 2, PENUMBRA_LIGHT],
        [1 - EDGE / 2, PENUMBRA_LIGHT],
        [1 + EDGE / 2, 1],
      ];
      const first = position.length / 3;
      const push = (r: number, angle: number, light: number): void => {
        const p = centre
          .clone()
          .multiplyScalar(Math.cos(r * radius))
          .addScaledVector(east, Math.sin(r * radius) * Math.cos(angle))
          .addScaledVector(up, Math.sin(r * radius) * Math.sin(angle))
          .multiplyScalar(this.layerRadius * LIFT);
        position.push(p.x, p.y, p.z);
        color.push(light, light, light);
      };
      push(0, 0, UMBRA_LIGHT);
      for (const [r, light] of rings)
        for (let i = 0; i < SEGMENTS; i++)
          push(r, (i / SEGMENTS) * 2 * Math.PI, light);
      const at = (ring: number, i: number): number =>
        first + 1 + ring * SEGMENTS + (i % SEGMENTS);
      for (let i = 0; i < SEGMENTS; i++) {
        index.push(first, at(0, i), at(0, i + 1));
        for (let ring = 0; ring < rings.length - 1; ring++)
          index.push(
            at(ring, i),
            at(ring + 1, i),
            at(ring + 1, i + 1),
            at(ring, i),
            at(ring + 1, i + 1),
            at(ring, i + 1)
          );
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(position, 3)
    );
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.setIndex(index);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  dispose(): void {
    this.group.removeFromParent();
    this._disc.geometry.dispose();
    this._disc.material.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
