/**
 * LA CARTE DES BASSINS ET LES GRANDS FLEUVES (lot 81) : chaque terre prend la couleur de l'océan où finit son eau, le bassin de la goutte suivie
 * s'éclaire, et les fleuves se dessinent en traits, les plus petits seulement de près.
 */
import * as THREE from 'three';
import { geographicToLocalDirection } from '@/core/frames';
import { RIVER_OCEANS, type RiverGrid, type RiverOcean } from '@/core/rivers';
import { createInkShell } from './inkShell';
import type { DustWorld } from './MarsDust';

/** La hauteur de la carte, en rayons : ce qui se peint par-dessus s'y pose aussi. */
export const RIVER_MAP_LIFT = 0.01;
const SEA_INK = '#0c2138';
/** Une terre que la grille ne connaît pas : l'Antarctique, un îlot. */
const OTHER_LAND = '#3c4247';
export const OCEAN_INKS: Record<RiverOcean, string> = {
  closed: '#7d6a2c',
  atlantic: '#2f6b52',
  pacific: '#8a4a33',
  indian: '#5f4a86',
  arctic: '#47708f',
};
/** L'écart entre deux couleurs dans la texture. */
const STEP = 20;
const UNKNOWN = RIVER_OCEANS.length * 2 + 1;

const light = (ink: string): string =>
  `#${new THREE.Color(ink).offsetHSL(0, 0.06, 0.17).getHexString()}`;

export class RiverMapShell {
  readonly mesh: THREE.Mesh;
  private readonly _sea: { value: THREE.Texture | null } = { value: null };
  private readonly _map: THREE.DataTexture;
  private readonly _inks: Uint8Array;
  private readonly _least = { value: 0 };

  constructor(
    world: DustWorld,
    private readonly _rivers: RiverGrid,
    order: number
  ) {
    const { columns, rows, north, perDeg } = _rivers.file.grid;
    this._inks = new Uint8Array(columns * rows);
    this._map = new THREE.DataTexture(
      this._inks,
      columns,
      rows,
      THREE.RedFormat
    );
    // Au plus près : entre deux océans, une valeur lissée donnerait la couleur d'un troisième.
    this._map.minFilter = this._map.magFilter = THREE.NearestFilter;
    this._map.wrapS = THREE.RepeatWrapping;
    this._map.unpackAlignment = 1;
    const ocean = RIVER_OCEANS.map((name) => OCEAN_INKS[name]);
    this.mesh = createInkShell(world, {
      name: 'river_map',
      height: 1 + RIVER_MAP_LIFT,
      order,
      veil: 1,
      stops: [SEA_INK, ...ocean, ...ocean.map(light), OTHER_LAND].map(
        (ink, k) => [k, ink] as const
      ),
      uniforms: { uSea: this._sea, uBasins: { value: this._map } },
      pars: 'uniform sampler2D uSea;\nuniform sampler2D uBasins;',
      amount: `float down = ( ${north.toFixed(1)} - ( vInkAt.y - 0.5 ) * 180.0 ) * ${perDeg.toFixed(1)} / ${rows.toFixed(1)};
float seen = down < 0.0 || down > 1.0 ? 0.0 : texture2D( uBasins, vec2( vInkAt.x, down ) ).r;
float amount = seen > 0.0 ? floor( seen * ${(255 / STEP).toFixed(3)} + 0.5 ) : ${UNKNOWN.toFixed(1)};`,
      over: 'diffuseColor.rgb = mix( diffuseColor.rgb, uInks[ 0 ], smoothstep( 0.35, 0.65, texture2D( uSea, vInkAt ).r ) );',
    });
    this.light(null);
    this.mesh.add(this._lines(order + 1));
  }

  setSea(map: THREE.Texture | null): void {
    this._sea.value = map;
  }

  /** Ce que doit drainer un fleuve pour être dessiné, en km² : moins on est haut, plus on en voit. */
  setLeast(km2: number): void {
    this._least.value = Math.log10(km2);
  }

  /** Éclaire les bassins qui finissent là. */
  light(ends: readonly number[] | null): void {
    const { ocean } = this._rivers;
    for (let i = 0; i < ocean.length; i++) this._inks[i] = ocean[i]! * STEP;
    for (const end of new Set(ends ?? [])) {
      const inside = this._rivers.basin(end);
      for (let i = 0; i < inside.length; i++)
        if (inside[i]) this._inks[i] = (ocean[i]! + RIVER_OCEANS.length) * STEP;
    }
    this._map.needsUpdate = true;
  }

  private _lines(order: number): THREE.LineSegments {
    const places: number[] = [];
    const sizes: number[] = [];
    const at = new THREE.Vector3();
    for (const [from, to] of this._rivers.bigRivers()) {
      const [a, b] = [this._rivers.spot(from), this._rivers.spot(to)];
      // Un trait ne traverse pas la carte d'un bord à l'autre : en trois dimensions, 180° est un endroit comme un autre.
      for (const [lat, lon] of [a, b]) {
        geographicToLocalDirection(lat, lon, at).multiplyScalar(1.0004);
        places.push(at.x, at.y, at.z);
        sizes.push(Math.log10(this._rivers.area[from]!));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(places, 3)
    );
    geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
    const material = new THREE.ShaderMaterial({
      name: 'river_lines',
      transparent: true,
      depthWrite: false,
      uniforms: { uLeast: this._least },
      vertexShader: `attribute float size;
uniform float uLeast;
varying float vInk;
void main() {
  vInk = clamp( ( size - uLeast ) * 0.9 + 0.12, 0.0, 1.0 ) * step( uLeast, size );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
      fragmentShader: `varying float vInk;
void main() {
  if ( vInk <= 0.0 ) discard;
  gl_FragColor = vec4( vec3( 0.55, 0.8, 1.0 ), vInk );
}`,
    });
    const lines = new THREE.LineSegments(geometry, material);
    lines.name = 'river_lines';
    lines.renderOrder = order;
    lines.raycast = () => undefined;
    return lines;
  }
}
