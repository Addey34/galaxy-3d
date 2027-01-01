/**
 * LA CALOTTE POLAIRE (lot 10, 2026-12-30) : l'image et le relief d'un pôle sur leur propre grille (`core/polarGrid`), à la place des tuiles du
 * globe, qui s'y pincent en stries. Le moteur de surface garde tout le reste du corps ; celui-ci ne tient qu'un disque.
 *
 * La sélection est celle du moteur (`core/tileSelection`), les carreaux sont les siens (`SurfaceTile`), la couture est dans `PolarSeam`.
 * Trois règles tiennent le sol sans trou :
 *  - les quatre carreaux de base restent posés tant que la calotte sert, et rien ne se montre avant qu'ils soient tous là ;
 *  - un carreau voulu et absent laisse voir l'ancêtre déjà posé, et ce qu'il avait de plus fin ;
 *  - un carreau ne dessine pas ce que de plus fins recouvrent (`core/tileClip`).
 */
import * as THREE from 'three';
import {
  hasPolarHeights,
  polarImageUrl,
  type PolarCapSet,
  type PolarHeights,
} from '@/config/polarCaps';
import { tileToneRatio } from '@/config/tileGain';
import {
  decodeHeightTile,
  heightMetresAt,
  type HeightTile,
} from '@/core/heightTile';
import { loadDeadline, withDeadline } from '@/core/loadDeadline';
import {
  fromPolarPlane,
  heightWindow,
  polarShape,
  polarTileAt,
  polarTileNearestKm,
  polarTilePoint,
  polarTileSpanKm,
  toPolarPlane,
} from '@/core/polarGrid';
import { screenPixelsPerKm } from '@/core/surfaceApproach';
import type { PatchHeights } from '@/core/tilePatch';
import type { TileBounds, TileIndex } from '@/core/tilePyramid';
import { selectTiles, tileBudgetForSize } from '@/core/tileSelection';
import { geographicToLocalDirection } from '@/core/frames';
import Logger from '@/utils/Logger';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import {
  defaultFetcher,
  TileHttpError,
  type GroundPatch,
  type SurfaceHost,
  type SurfaceImageryState,
  type TileBudget,
} from './PlanetarySurfaceEngine';
import type { PolarSeam } from './PolarSeam';
import { SurfaceTile } from './SurfaceTile';

/** Au-dessus du sol lu sous la caméra, ce qui peut dépasser l'horizon ou une boîte englobante (km). */
const HIGHEST_RELIEF_KM = 7;
/** Ancêtres demandés sous une feuille fine, en niveaux au-dessus de la base : le sol se précise par étapes au lieu d'attendre la plus fine. */
const RELAY_STEPS = [2, 4] as const;
const MAX_HEIGHT_TILES = 64;
const RETRY_MS = 8000;
const MISSING_HOLD_MS = 600_000;

interface Place {
  latitudeDeg: number;
  longitudeDeg: number;
}

const keyOf = (index: TileIndex): string =>
  `${index.level}/${index.row}/${index.column}`;
const parentOf = (index: TileIndex, level: number): TileIndex => {
  const step = 2 ** (index.level - level);
  return {
    level,
    row: Math.floor(index.row / step),
    column: Math.floor(index.column / step),
  };
};

export interface PolarCapInput {
  camera: THREE.PerspectiveCamera;
  viewportHeightPx: number;
  radiusKm: number;
  /** Le globe est-il abaissé sous son relief ? Sans cela, il recouvrirait les fonds de la calotte. */
  groundIsLowered: boolean;
}

export class PolarCap implements GroundPatch {
  private readonly _anchor = new THREE.Object3D();
  private readonly _tiles = new Map<string, SurfaceTile>();
  private readonly _index = new Map<string, TileIndex>();
  private readonly _usedAt = new Map<string, number>();
  private readonly _pending = new Map<string, AbortController>();
  private readonly _failed = new Map<
    string,
    { until: number; count: number }
  >();
  private readonly _heights = new Map<string, HeightTile>();
  private readonly _heightPending = new Map<string, Promise<HeightTile>>();
  private _leaves: TileIndex[] = [];
  private _wanted = new Set<string>();
  private _drawn = new Set<string>();
  private _signature = '';
  private _host: SurfaceHost | null = null;
  private _radiusKm = 0;
  private _shownLevel = 0;
  private _floorLevel = 0;
  private _under = false;
  /** Tout ce qui est voulu est posé, plus rien ne fond ni n'arrive. */
  private _settled = false;
  private readonly _seen = new THREE.Matrix4();
  private _groundMetres: number | null = null;

  private readonly _toLocal = new THREE.Matrix4();
  private readonly _eye = new THREE.Vector3();
  private readonly _frustum = new THREE.Frustum();
  private readonly _projection = new THREE.Matrix4();
  private readonly _spheres = new Map<string, THREE.Sphere>();
  private readonly _nearest = new THREE.Vector3();
  private readonly _corner = new THREE.Vector3();

  constructor(
    readonly set: PolarCapSet,
    private readonly _relief: PolarHeights,
    readonly seam: PolarSeam,
    private readonly _options: {
      budget: TileBudget;
      software: boolean;
      decorate?: (material: THREE.Material) => void;
      onChange: () => void;
    }
  ) {
    this._anchor.name = `polar-cap-${set.id}`;
    this.seam.setTone(_relief.tone, set.imagery.gain);
  }

  /** Les quatre carreaux de base sont posés : le globe peut s'arrêter au bord du disque. */
  get ready(): boolean {
    return this.seam.open;
  }

  /** Change quand le sol dessiné change : la carte d'ombres se redessine alors. */
  get signature(): string {
    return this._signature;
  }

  get busyCount(): number {
    let fading = 0;
    for (const key of this._drawn)
      if (this._tiles.get(key)?.fading) fading += 1;
    return this._pending.size + fading;
  }

  /** Sinus de la distance au pôle où le globe s'arrête, signé par le pôle, pour la carte d'ombres ; `null` tant que rien n'est posé. */
  get cut(): number | null {
    if (!this.ready) return null;
    const sine = this._sineAt(this.set.innerRadiusKm);
    return this._relief.grid.pole === 'south' ? -sine : sine;
  }

  *groundMeshes(): Generator<THREE.Mesh> {
    if (!this.ready) return;
    for (const key of this._drawn) {
      const tile = this._tiles.get(key);
      if (tile && !tile.clippedAway) yield tile.mesh;
    }
  }

  // ───────── ce que le moteur du globe lit (`GroundPatch`) ─────────

  covers(bounds: TileBounds): boolean {
    if (!this.ready) return false;
    const { grid } = this._relief;
    const edge = toPolarPlane(
      grid,
      grid.pole === 'south' ? bounds.north : bounds.south,
      0
    );
    return Math.hypot(edge.x, edge.y) <= this.set.innerRadiusKm;
  }

  groundRadiusKm(centre: Place): number | null {
    if (!this.ready) return null;
    const { grid } = this._relief;
    const p = toPolarPlane(grid, centre.latitudeDeg, centre.longitudeDeg);
    if (Math.hypot(p.x, p.y) > this.set.outerRadiusKm) return null;
    const metres = this._metresAt(p.x, p.y);
    return metres === null ? null : grid.radiusKm + metres / 1000;
  }

  get widthPx(): number {
    if (!this.ready || !this._under) return 0;
    return this._widthAt(this._floorLevel);
  }

  private _widthAt(level: number): number {
    const { grid } = this._relief;
    return (
      (2 * Math.PI * grid.radiusKm * this.set.imagery.tileSizePx) /
      polarTileSpanKm(grid, level)
    );
  }

  /**
   * La boîte englobante d'un carreau, lue dans le relief le plus grossier, celui des carreaux de base : la même que le carreau soit chargé ou non.
   * La lire sur le maillage posé faisait osciller la sélection : un carreau disparaissait en arrivant, puis se redemandait.
   */
  private _sphereOf(index: TileIndex, unit: number): THREE.Sphere {
    const key = keyOf(index);
    const known = this._spheres.get(key);
    if (known) return known;
    const { grid, coarsest } = this._relief;
    const metres = (p: { x: number; y: number }) =>
      this._metresAt(p.x, p.y, coarsest);
    const middle = polarTilePoint(grid, index, 0.5, 0.5);
    const corner = polarTilePoint(grid, index, 0, 0);
    const at = metres(middle);
    const place = (p: { x: number; y: number }, out: THREE.Vector3) => {
      const { latitudeDeg, longitudeDeg } = fromPolarPlane(grid, p.x, p.y);
      return geographicToLocalDirection(
        latitudeDeg,
        longitudeDeg,
        out
      ).multiplyScalar((grid.radiusKm + (at ?? 0) / 1000) * unit);
    };
    const centre = place(middle, new THREE.Vector3());
    const across = centre.distanceTo(place(corner, this._corner));
    const sphere = new THREE.Sphere(
      centre,
      at === null
        ? across + HIGHEST_RELIEF_KM * unit
        : Math.min(across + HIGHEST_RELIEF_KM * unit, 1.7 * across + unit)
    );
    if (at !== null) this._spheres.set(key, sphere);
    return sphere;
  }

  private _sineAt(planeKm: number): number {
    return Math.sin(2 * Math.atan(planeKm / (2 * this._relief.grid.radiusKm)));
  }

  // ───────── la passe ─────────

  update(host: SurfaceHost, input: PolarCapInput): void {
    if (this._host !== host || this._anchor.parent === null) {
      this.release();
      this._host = host;
      host.attachSpinningChild(this._anchor);
      this.seam.place(this._anchor, this._relief.grid.pole === 'south', [
        this._sineAt(this.set.innerRadiusKm),
        this._sineAt(this.set.outerRadiusKm),
        this._sineAt(this.set.toneRadiusKm),
      ]);
    }
    this._radiusKm = input.radiusKm;
    const { grid } = this._relief;
    const kmPerUnit = input.radiusKm / host.layerRadius;
    this._anchor.updateWorldMatrix(true, false);
    input.camera.updateMatrixWorld();
    this._projection
      .multiplyMatrices(
        input.camera.projectionMatrix,
        input.camera.matrixWorldInverse
      )
      .multiply(this._anchor.matrixWorld);
    // Rien n'a bougé et rien ne manque : la passe rendrait la même chose.
    if (
      this._settled &&
      input.groundIsLowered &&
      sameView(this._projection, this._seen)
    )
      return;
    this._seen.copy(this._projection);
    this._toLocal.copy(this._anchor.matrixWorld).invert();
    const eye = this._eye
      .setFromMatrixPosition(input.camera.matrixWorld)
      .applyMatrix4(this._toLocal);
    const eyeKm = eye.length() * kmPerUnit;
    const centre: Place = {
      latitudeDeg: THREE.MathUtils.radToDeg(
        Math.asin(THREE.MathUtils.clamp(eye.y / eye.length(), -1, 1))
      ),
      longitudeDeg: THREE.MathUtils.radToDeg(Math.atan2(-eye.z, eye.x)),
    };
    const plane = toPolarPlane(grid, centre.latitudeDeg, centre.longitudeDeg);
    const under = Math.hypot(plane.x, plane.y) <= this.set.innerRadiusKm;
    this._groundMetres = under ? this._metresAt(plane.x, plane.y) : null;
    const groundKm = Math.min(
      eyeKm,
      grid.radiusKm + (this._groundMetres ?? 0) / 1000
    );
    const horizon =
      Math.acos(Math.min(1, groundKm / eyeKm)) +
      Math.acos(groundKm / (groundKm + HIGHEST_RELIEF_KM));
    this._frustum.setFromProjectionMatrix(this._projection);

    const nearestOn = (index: TileIndex): Place => {
      const a = polarTilePoint(grid, index, 0, 1);
      const b = polarTilePoint(grid, index, 1, 0);
      return fromPolarPlane(
        grid,
        THREE.MathUtils.clamp(plane.x, a.x, b.x),
        THREE.MathUtils.clamp(plane.y, a.y, b.y)
      );
    };
    const unit = 1 / kmPerUnit;
    const pointAt = (place: Place, km: number, out: THREE.Vector3) =>
      geographicToLocalDirection(
        place.latitudeDeg,
        place.longitudeDeg,
        out
      ).multiplyScalar(km * unit);

    const view = {
      visible: (index: TileIndex): boolean => {
        if (polarTileNearestKm(grid, index) >= this.set.outerRadiusKm)
          return false;
        const near = pointAt(nearestOn(index), 1, this._nearest);
        if (near.angleTo(eye) > horizon) return false;
        return this._frustum.intersectsSphere(this._sphereOf(index, unit));
      },
      pixelsPerTexel: (index: TileIndex): number => {
        const place = nearestOn(index);
        const p = toPolarPlane(grid, place.latitudeDeg, place.longitudeDeg);
        const metres = this._metresAt(p.x, p.y) ?? this._groundMetres ?? 0;
        const distanceKm =
          pointAt(
            place,
            grid.radiusKm + metres / 1000,
            this._nearest
          ).distanceTo(eye) * kmPerUnit;
        return (
          (polarTileSpanKm(grid, index.level) / this.set.imagery.tileSizePx) *
          screenPixelsPerKm({
            altitudeKm: Math.max(distanceKm, 1e-6),
            fovDeg: input.camera.fov,
            viewportHeightPx: Math.max(1, input.viewportHeightPx),
          })
        );
      },
    };
    const { maxTiles } = this._options.budget;
    const leaves = input.groundIsLowered
      ? selectTiles(view, {
          shape: polarShape(grid, this.set.imagery.tileSizePx),
          maxLevel: this.set.imagery.maxLevel,
          firstDrawableLevel: grid.baseLevel,
          maxTiles: this._options.software
            ? maxTiles
            : tileBudgetForSize(maxTiles, this.set.imagery.tileSizePx) / 2,
        })
      : [];
    if (leaves.length === 0) {
      this.suspend();
      return;
    }
    this._leaves = leaves;
    this._load(leaves);
    this._arrange(performance.now());

    // Le plancher suit ce qui est PEINT sous la caméra, un niveau plus loin, et ne se referme pas tant qu'elle reste au-dessus de la calotte.
    this._under = under;
    let shown = 0;
    for (const key of this._drawn) {
      const index = this._index.get(key)!;
      if (index.level <= shown || this._tiles.get(key)!.fading) continue;
      const found = polarTileAt(grid, index.level, plane.x, plane.y);
      if (found && keyOf(found.index) === key) shown = index.level;
    }
    this._shownLevel = shown;
    this._floorLevel = under
      ? Math.max(
          this._floorLevel,
          Math.min(this.set.imagery.maxLevel, shown + 1)
        )
      : 0;
    this._settled =
      this.busyCount === 0 &&
      [...this._wanted].every((key) => this._tiles.has(key));
  }

  // ───────── les carreaux ─────────

  private _roots(): TileIndex[] {
    const level = this._relief.grid.baseLevel;
    return [0, 1].flatMap((row) =>
      [0, 1].map((column) => ({ level, row, column }))
    );
  }

  private _load(leaves: readonly TileIndex[]): void {
    const now = performance.now();
    const order = new Map<string, TileIndex>();
    for (const root of this._roots()) order.set(keyOf(root), root);
    for (const step of RELAY_STEPS)
      for (const leaf of leaves)
        if (leaf.level > this._relief.grid.baseLevel + step + 1) {
          const level = this._relief.grid.baseLevel + step;
          const relay = parentOf(leaf, level);
          order.set(keyOf(relay), relay);
        }
    for (const leaf of leaves) order.set(keyOf(leaf), leaf);
    this._wanted = new Set(order.keys());

    const slots = this._options.budget.maxConcurrentLoads;
    const missing = [...order].filter(
      ([key]) =>
        !this._tiles.has(key) &&
        !this._pending.has(key) &&
        (this._failed.get(key)?.until ?? 0) <= now
    );
    // Un chargement que la vue n'a plus ne s'annule que pour laisser sa place.
    let toFree = Math.min(missing.length, slots) - (slots - this._pending.size);
    for (const [key, controller] of this._pending) {
      if (toFree <= 0) break;
      if (this._wanted.has(key)) continue;
      controller.abort();
      this._pending.delete(key);
      toFree -= 1;
    }
    for (const [key, index] of missing) {
      if (this._pending.size >= slots) break;
      void this._fetchTile(key, index);
    }
  }

  private async _fetchTile(key: string, index: TileIndex): Promise<void> {
    const controller = new AbortController();
    this._pending.set(key, controller);
    const host = this._host!;
    const current = () =>
      this._pending.get(key) === controller && this._host === host;
    let image: ImageBitmap | null = null;
    try {
      const failures = this._failed.get(key)?.count ?? 0;
      const [loaded, relief] = await Promise.all([
        withDeadline(
          controller.signal,
          loadDeadline(failures),
          (signal, onHeaders) =>
            defaultFetcher(
              polarImageUrl(this.set, this._relief, index),
              signal,
              onHeaders
            ),
          (late) => late.close?.()
        ).then((bitmap) => (image = bitmap)),
        this._reliefFor(index, host),
      ]);
      if (!current()) {
        loaded.close?.();
        return;
      }
      this._failed.delete(key);
      this._place(key, index, host, loaded, relief);
    } catch (error) {
      (image as ImageBitmap | null)?.close?.();
      if (!current() || controller.signal.aborted) return;
      const count = (this._failed.get(key)?.count ?? 0) + 1;
      const gone = error instanceof TileHttpError && error.status === 404;
      this._failed.set(key, {
        count,
        until:
          performance.now() +
          (gone ? MISSING_HOLD_MS : RETRY_MS * Math.min(count, 8)),
      });
      Logger.warn(
        `[Surface] calotte, carreau ${key} : ${(error as Error)?.message}`
      );
    } finally {
      if (this._pending.get(key) === controller) this._pending.delete(key);
    }
  }

  private _place(
    key: string,
    index: TileIndex,
    host: SurfaceHost,
    image: ImageBitmap,
    relief: { heights: PatchHeights; skirtDepth: number }
  ): void {
    const { grid } = this._relief;
    const span = polarTileSpanKm(grid, index.level);
    const corner = polarTilePoint(grid, index, 0, 1);
    const bounds: TileBounds = {
      west: corner.x,
      east: corner.x + span,
      south: corner.y,
      north: corner.y + span,
    };
    const farthest = Math.hypot(
      Math.max(-bounds.west, bounds.east),
      Math.max(-bounds.south, bounds.north)
    );
    const edge = farthest > this.set.innerRadiusKm;
    const material = host.createSurfaceOverlayMaterial();
    (material as THREE.MeshStandardMaterial).color?.multiplyScalar(
      tileToneRatio(this.set.body) * this.set.imagery.gain
    );
    // Transparent seulement là où il s'efface : un matériau opaque se dessine d'avant en arrière, sans rien payer.
    if (edge) material.transparent = true;
    if (farthest > this.set.toneRadiusKm) {
      const { spanKm } = this._relief.tone;
      this.seam.install(
        material,
        new THREE.Vector4(
          bounds.west / spanKm + 0.5,
          bounds.south / spanKm + 0.5,
          span / spanKm,
          span / spanKm
        )
      );
    }
    const tile = new SurfaceTile({
      index,
      radius: host.layerRadius,
      shape: polarShape(grid, this.set.imagery.tileSizePx),
      plane: {
        bounds,
        at: (u, v) => {
          const p = polarTilePoint(grid, index, u, v);
          return fromPolarPlane(grid, p.x, p.y);
        },
      },
      material,
      releaseMaterial: (used) => host.releaseSurfaceOverlayMaterial(used),
      heights: relief.heights,
      skirtDepth: relief.skirtDepth,
    });
    this._options.decorate?.(material);
    if (edge) tile.mesh.renderOrder = 40 + index.level;
    tile.mesh.userData['polarCap'] = true;
    const texture = new THREE.Texture();
    texture.image = image;
    texture.flipY = false;
    // Rien à fondre avant que la calotte se montre, ni sous un sol plus fin que ce carreau.
    const fades =
      this.ready &&
      !prefersReducedMotion() &&
      ![...this._drawn].some((other) => {
        const o = this._index.get(other)!;
        return o.level > index.level && keyOf(parentOf(o, index.level)) === key;
      });
    tile.setTexture(texture, undefined, fades ? performance.now() : undefined);
    tile.mesh.visible = false;
    this._anchor.add(tile.mesh);
    this._tiles.set(key, tile);
    this._index.set(key, index);
  }

  /** Quels carreaux se montrent, et ce que chacun laisse à de plus fins. */
  private _arrange(now: number): void {
    const wasReady = this.ready;
    this.seam.open = this._roots().every((root) =>
      this._tiles.has(keyOf(root))
    );
    for (const tile of this._tiles.values()) tile.advanceFade(now);
    const drawn = new Set<string>();
    if (this.ready) {
      const uncovered = new Set<string>();
      for (const leaf of this._leaves) {
        const own = this._tiles.get(keyOf(leaf));
        if (own) drawn.add(keyOf(leaf));
        if (own && !own.fading) continue;
        if (!own) uncovered.add(keyOf(leaf));
        for (
          let level = leaf.level - 1;
          level >= this._relief.grid.baseLevel;
          level -= 1
        ) {
          const key = keyOf(parentOf(leaf, level));
          const tile = this._tiles.get(key);
          if (!tile) continue;
          drawn.add(key);
          if (!tile.fading) break;
        }
      }
      // Ce qui était plus fin qu'une feuille encore absente reste à l'écran.
      for (const key of this._drawn) {
        const index = this._index.get(key);
        if (!index || drawn.has(key)) continue;
        for (
          let level = index.level - 1;
          level >= this._relief.grid.baseLevel;
          level -= 1
        )
          if (uncovered.has(keyOf(parentOf(index, level)))) {
            drawn.add(key);
            break;
          }
      }
    }
    // Le plus fin gagne : chaque carreau fini découpe tous ses ancêtres dessinés.
    const covers = new Map<string, SurfaceTile[]>();
    for (const key of drawn) {
      const tile = this._tiles.get(key)!;
      if (tile.fading) continue;
      const index = this._index.get(key)!;
      for (
        let level = index.level - 1;
        level >= this._relief.grid.baseLevel;
        level -= 1
      ) {
        const above = keyOf(parentOf(index, level));
        if (!drawn.has(above)) continue;
        const list = covers.get(above);
        if (list) list.push(tile);
        else covers.set(above, [tile]);
      }
    }
    for (const [key, tile] of this._tiles) {
      const shown = drawn.has(key);
      tile.mesh.visible = shown;
      if (!shown) continue;
      this._usedAt.set(key, now);
      const over = covers.get(key) ?? [];
      tile.setCover(
        over.map((t) => t.mesh.id).join(','),
        over.map((t) => t.bounds)
      );
    }
    this._drawn = drawn;
    this._trim();
    const signature = [...drawn].sort().join('|');
    if (signature !== this._signature || wasReady !== this.ready) {
      this._signature = signature;
      this._options.onChange();
    }
  }

  /** Les carreaux quittés restent pour le retour, les plus anciens partent d'abord. */
  private _trim(): void {
    const limit = 2 * this._options.budget.maxTiles;
    if (this._tiles.size <= limit) return;
    const roots = new Set(this._roots().map(keyOf));
    const spare = [...this._tiles.keys()]
      .filter(
        (key) =>
          !roots.has(key) && !this._drawn.has(key) && !this._wanted.has(key)
      )
      .sort((a, b) => (this._usedAt.get(a) ?? 0) - (this._usedAt.get(b) ?? 0));
    for (const key of spare.slice(0, this._tiles.size - limit)) this._drop(key);
  }

  private _drop(key: string): void {
    this._tiles.get(key)?.dispose();
    this._tiles.delete(key);
    this._index.delete(key);
    this._usedAt.delete(key);
  }

  // ───────── le relief ─────────

  private async _heightTile(index: TileIndex): Promise<HeightTile> {
    const key = keyOf(index);
    const known = this._heights.get(key);
    if (known) {
      this._heights.delete(key);
      this._heights.set(key, known);
      return known;
    }
    let pending = this._heightPending.get(key);
    if (!pending) {
      pending = withDeadline(
        new AbortController().signal,
        loadDeadline(0),
        async (signal, onHeaders) => {
          const response = await fetch(this._relief.tileUrl(index), {
            signal,
            credentials: 'omit',
          });
          onHeaders();
          if (!response.ok)
            throw new Error(`hauteurs ${key} : HTTP ${response.status}`);
          return response.arrayBuffer();
        }
      )
        .then((bytes) => {
          const tile = decodeHeightTile(bytes, index);
          if (tile.samples !== this._relief.intervals + 3)
            throw new Error(`hauteurs ${key} : ${tile.samples} échantillons`);
          this._heights.set(key, tile);
          // Le plus grossier reste : la sélection le lit partout.
          for (const [oldest, held] of this._heights) {
            if (this._heights.size <= MAX_HEIGHT_TILES) break;
            if (held.level > this._relief.coarsest)
              this._heights.delete(oldest);
          }
          return tile;
        })
        .finally(() => this._heightPending.delete(key));
      this._heightPending.set(key, pending);
    }
    return pending;
  }

  /** Les hauteurs d'un carreau : une fenêtre de sa tuile, couronne comprise. Sans elles, pas de carreau : plat, il flotterait. */
  private async _reliefFor(
    index: TileIndex,
    host: SurfaceHost
  ): Promise<{ heights: PatchHeights; skirtDepth: number }> {
    const relief = this._relief;
    const window = heightWindow(
      index,
      relief.intervals,
      relief.segments,
      relief.coarsest,
      relief.finest,
      (at) => hasPolarHeights(relief, at)
    );
    if (!window) throw new Error(`aucune hauteur pour ${keyOf(index)}`);
    const tile = await this._heightTile(window.index);
    // Le pas du relief publié, ou un sur deux quand le budget est petit.
    const most =
      tileBudgetForSize(
        this._options.budget.maxTiles,
        this.set.imagery.tileSizePx
      ) >= 256 && !this._options.software
        ? relief.segments
        : relief.segments / 2;
    let step = 1;
    while (window.segments / step > most) step *= 2;
    const segments = window.segments / step;
    const apron = segments + 3;
    const perKm = host.layerRadius / this._radiusKm;
    const offsetKm = relief.grid.radiusKm - this._radiusKm;
    const values = new Float32Array(apron * apron);
    let low = Infinity;
    let high = -Infinity;
    for (let j = -1; j <= segments + 1; j += 1)
      for (let i = -1; i <= segments + 1; i += 1) {
        // La couronne de la tuile a UN pas : au bord d'une tuile lue un pas sur deux, elle est prolongée en ligne droite.
        const metres = apronMetres(
          tile,
          window.x + i * step,
          window.y + j * step
        );
        const value = (offsetKm + metres / 1000) * perKm;
        values[(j + 1) * apron + i + 1] = value;
        if (value < low) low = value;
        if (value > high) high = value;
      }
    return { heights: { values, segments }, skirtDepth: high - low };
  }

  /** L'altitude lue dans la plus fine tuile de hauteurs déjà là. */
  private _metresAt(
    x: number,
    y: number,
    finest = this._relief.finest
  ): number | null {
    const { grid, intervals, coarsest } = this._relief;
    for (let level = finest; level >= coarsest; level -= 1) {
      const found = polarTileAt(grid, level, x, y);
      const tile = found && this._heights.get(keyOf(found.index));
      if (!tile) continue;
      const s = 1 + found.u * intervals;
      const l = 1 + found.v * intervals;
      const i = Math.floor(s);
      const j = Math.floor(l);
      const u = s - i;
      const v = l - j;
      return (
        (heightMetresAt(tile, i, j) * (1 - u) +
          heightMetresAt(tile, i + 1, j) * u) *
          (1 - v) +
        (heightMetresAt(tile, i, j + 1) * (1 - u) +
          heightMetresAt(tile, i + 1, j + 1) * u) *
          v
      );
    }
    return null;
  }

  // ───────── ce que le bandeau dit ─────────

  /** Ce que la calotte montre, avec les mots du bandeau ; `main` : elle est sous la caméra, son image est donc celle du titre. */
  describe(): { state: SurfaceImageryState; main: boolean } | null {
    if (!this.ready || this._drawn.size === 0) return null;
    const { imagery, relief, mission, credit } = this.set;
    const level =
      this._shownLevel ||
      Math.max(...[...this._drawn].map((key) => this._index.get(key)!.level));
    const { grid } = this._relief;
    const metresPerPixel = (at: number) =>
      (polarTileSpanKm(grid, at) * 1000) / imagery.tileSizePx;
    const heights = Math.min(
      this._relief.finest,
      Math.max(
        this._relief.coarsest,
        level - Math.log2(this._relief.intervals / this._relief.segments)
      )
    );
    return {
      main: this._under,
      state: {
        body: this.set.body,
        tilesetId: this.set.id,
        title: imagery.title,
        mission,
        instrument: imagery.instrument,
        credit,
        level,
        groundResolutionM: metresPerPixel(level),
        widthPx: Math.round(this._widthAt(level)),
        oversampling: 1,
        requested: this._leaves.length,
        painted: this._leaves.filter((leaf) => this._tiles.has(keyOf(leaf)))
          .length,
        attached: this._drawn.size,
        acquired: imagery.acquired,
        acquiredBasis: imagery.acquiredBasis,
        effectiveResolution: null,
        day: null,
        publishedPixelsPerDegree: this._widthAt(imagery.maxLevel) / 360,
        relief: {
          setId: this.set.id,
          title: relief.title,
          credit,
          level: heights,
          groundResolutionM:
            (polarTileSpanKm(grid, heights) * 1000) / this._relief.intervals,
          areaName: null,
          filledFraction: null,
          measurement: null,
          acquired: relief.acquired,
          acquiredBasis: relief.acquiredBasis,
          groundElevationM: this._groundMetres,
        },
        edition: null,
        oceanMatched: false,
        tintFromBase: false,
        gapsShowBase: false,
        compare: null,
        others: [],
      },
    };
  }

  /** Hors du champ : plus rien ne se montre ni ne se demande, les carreaux restent. */
  suspend(): void {
    this._settled = false;
    this._leaves = [];
    this._wanted = new Set();
    this._under = false;
    this._floorLevel = 0;
    for (const controller of this._pending.values()) controller.abort();
    this._pending.clear();
    if (this._drawn.size === 0 && !this.ready) return;
    this._drawn = new Set();
    for (const tile of this._tiles.values()) {
      if (tile.fading) tile.finishFade();
      tile.mesh.visible = false;
    }
    this.seam.open = false;
    this._signature = '';
    this._options.onChange();
  }

  release(): void {
    this.suspend();
    for (const key of [...this._tiles.keys()]) this._drop(key);
    this._failed.clear();
    this._spheres.clear();
    this._anchor.removeFromParent();
    this._host = null;
  }
}

/** Deux vues qui choisiraient les mêmes carreaux : le temps qui s'écoule fait tourner le corps d'un rien à chaque image. */
function sameView(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  return a.elements.every(
    (value, i) =>
      Math.abs(value - b.elements[i]!) <= 1e-5 * Math.max(1, Math.abs(value))
  );
}

/** Altitude à (x, y) en pas de la tuile, 0 à son premier bord ; au-delà de la couronne, la pente du bord se prolonge. */
function apronMetres(tile: HeightTile, x: number, y: number): number {
  const last = tile.samples - 1;
  const at = (i: number, j: number) => heightMetresAt(tile, i, j);
  const i = x + 1;
  const j = y + 1;
  const ci = Math.min(last, Math.max(0, i));
  const cj = Math.min(last, Math.max(0, j));
  if (ci === i && cj === j) return at(i, j);
  const inI = ci + Math.sign(ci - i);
  const inJ = cj + Math.sign(cj - j);
  return (
    at(ci, cj) +
    Math.abs(i - ci) * (at(ci, cj) - at(inI, cj)) +
    Math.abs(j - cj) * (at(ci, cj) - at(ci, inJ))
  );
}
