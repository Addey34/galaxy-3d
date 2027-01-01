/**
 * UN CARREAU d'imagerie posé sur la surface d'un corps (lot 9, phase 9C).
 *
 * La géométrie est un morceau de la MÊME sphère que la couche `surface` : même rayon local,
 * même paramétrisation. C'est la décision 1 du plan du lot — un carreau est un enfant du groupe
 * qui porte la rotation diurne, il hérite donc de la translation, du pôle IAU et de la phase
 * recalée à chaque image, au lieu de recalculer une orientation parallèle. Le dépôt a déjà payé
 * quatre défauts pour avoir laissé deux couches décider d'une même grandeur.
 *
 * La correspondance angle → texture n'est pas choisie ici : c'est celle de
 * `frames.geographicToLocalDirection` (`phi = longitude + π`, `theta = 90° − latitude`), donc
 * celle de `THREE.SphereGeometry` et d'une équirectangulaire standard, et elle est MESURÉE
 * depuis le lot 8 contre quatre épicentres publiés de l'USGS. Une tuile WMTS a sa ligne 0 au
 * nord et sa colonne 0 à −180° : son bord haut tombe donc sur `thetaStart` et son bord gauche
 * sur `phiStart`, ce que les UV de `SphereGeometry` rendent sans conversion.
 *
 * Sans hauteurs, aucun décalage radial, et c'est délibéré : la sphère de base est INSCRITE
 * (64 segments, 2,09 km de flèche sur la Lune, mesuré en 9B), donc un carreau finement
 * subdivisé passe naturellement au-dessus d'elle presque partout. `polygonOffset` couvre le
 * reste sans déplacer un seul sommet — déplacer la géométrie sans mesure reviendrait à
 * afficher une altitude inventée, ce que l'invariant du lot interdit.
 *
 * AVEC des hauteurs (lot 9, phase 9D), les sommets sont déplacés radialement par des altitudes
 * MESURÉES, cuites depuis un modèle d'élévation publié. Le carreau gagne alors une jupe, et sa
 * géométrie vient du module pur `core/tilePatch.ts`, où elle est testée.
 */
import { deformToFigure, isSphere, type Figure } from '@/core/ellipsoid';
import * as THREE from 'three';
import { TEXTURE_SETTINGS } from '@/config/engine';
import { setCompareMap } from './compareMaterial';
import { tileFadeOpacity } from '@/core/tileFade';

import {
  buildTilePatch,
  type PatchHeights,
  type TilePatchSpec,
} from '@/core/tilePatch';
import { clipTriangles, uncoveredBuckets } from '@/core/tileClip';
import {
  tileBounds,
  type TileBounds,
  type TileIndex,
  type TileMatrixShape,
} from '@/core/tilePyramid';
import {
  approach,
  COVERAGE_FEATHER_GLSL,
  COVERAGE_FEATHER_PARS_GLSL,
  NO_FADE,
  type EdgeFade,
} from '@/core/coverageFeather';
import {
  MISSING_BLACK_LINEAR,
  MISSING_DATA_GLSL,
  MISSING_DATA_PARS_GLSL,
  NOTHING_MISSING,
} from '@/core/missingData';
import { chainOnBeforeCompile } from '@/config/layerConfig';

/** Segments par carreau SANS relief : la courbure d'un carreau est faible, 8 suffisent. */
const TILE_SEGMENTS = 8;

export class SurfaceTile {
  readonly mesh: THREE.Mesh;
  /** Niveau de la pyramide : le moteur s'en sert pour retirer un niveau une fois le suivant complet. */
  readonly level: number;
  /** Le carreau porte-t-il des hauteurs mesurées ? Lu par le bandeau et par l'e2e. */
  private _hasHeights: boolean;
  /** Son emprise en degrés : la couverture du moteur se lit sur ces emprises (`core/coverageFeather`). */
  readonly bounds: TileBounds;
  /** La clarté moyenne de son image (`tileTone`), lue seulement pour un monde sans air. */
  tone: number | null = null;
  /**
   * Le fondu de la frontière extérieure de la couverture (GAL-EARTH-VISUAL-COHERENCE-001), posé seulement
   * pour les jeux qui le demandent (`coverageFeather`) : poids courants et cibles, côtés puis coins.
   */
  private readonly _feather: {
    side: THREE.Vector4;
    corner: THREE.Vector4;
    target: EdgeFade;
  } | null = null;
  private _geometry: THREE.BufferGeometry;
  /** Tous les triangles du carreau : l'index dessiné en est un extrait (`setCover`). */
  private _triangles: Uint32Array;
  private _coverKey = '';
  private _clippedAway = false;
  private _covers: readonly TileBounds[] = [];
  /** Ce qu'il faut pour rebâtir la géométrie quand les hauteurs arrivent après coup. */
  private readonly _radius: number;
  private readonly _figure: Figure | null;
  private readonly _at: TilePatchSpec['at'] | null;
  private readonly _material: THREE.Material;
  private readonly _baseTransparent: boolean;
  private _texture: THREE.Texture | null = null;
  /** Image de l'édition comparée (rideau avant/après, lot 50), ou `null`. */
  private _compare: THREE.Texture | null = null;
  private readonly _releaseMaterial?: (material: THREE.Material) => void;
  /** Instant (ms) où le fondu d'entrée a commencé, ou `null` hors fondu. */
  private _fadeStart: number | null = null;
  /** Posé mais RETENU à l'opacité 0, en attente de la révélation du groupe (`core/tileReveal.ts`). */
  private _held = false;

  constructor(params: {
    index: TileIndex;
    /** Rayon LOCAL des couches du corps (`CelestialObject.layerRadius`). */
    radius: number;
    /**
     * L'ellipsoïde du corps : un carreau SANS hauteurs s'y pose, comme la surface qu'il recouvre.
     * Un carreau avec hauteurs porte déjà le rayon mesuré et l'ignore.
     */
    figure?: Figure | null;
    /** Forme de la matrice, pour retrouver l'emprise du carreau. */
    shape: TileMatrixShape;
    /**
     * Un carreau d'une AUTRE projection (calotte polaire, `core/polarGrid`) : son emprise dans son plan, qui ne sert qu'à comparer des carreaux
     * de la même grille, et le point du sol à une fraction de son côté.
     */
    plane?: { bounds: TileBounds; at: NonNullable<TilePatchSpec['at']> };
    /**
     * Matériau fourni par le corps, pour s'éclairer comme sa surface. UN PAR CARREAU : il porte
     * la carte du carreau, et un matériau partagé n'afficherait que la dernière image posée.
     */
    material: THREE.Material;
    /** Rendu au corps avant destruction, pour qu'il cesse de l'éclairer chaque frame. */
    releaseMaterial?: (material: THREE.Material) => void;
    /** Hauteurs mesurées du carreau, couronne comprise (`core/tilePatch.ts`). */
    heights?: PatchHeights;
    /** Profondeur de la jupe, en unités locales. N'a de sens qu'avec des hauteurs. */
    skirtDepth?: number;
    /** Fondre la frontière extérieure de la couverture (`core/coverageFeather`) : jeux qui le demandent. */
    coverageFeather?: boolean;
    /** Le noir du jeu est une absence de mesure (`core/missingData`) : le globe paraît dessous. */
    noData?: 'black';
  }) {
    this._releaseMaterial = params.releaseMaterial;
    // La transparence PROPRE du matériau, rendue à la fin du fondu : un carreau de sol est opaque, un carreau
    // de nuages (couche régionale) reste transparent. Forcer l'opaque faisait passer les nuages dans la passe
    // opaque, où le sol dessiné après les recouvrait par bandes de niveaux (GAL-EARTH-CLOUD-REGIONAL-001).
    this._baseTransparent = params.material.transparent;
    this.level = params.index.level;
    this._hasHeights = params.heights !== undefined;
    const bounds =
      params.plane?.bounds ?? tileBounds(params.index, params.shape);
    this._at = params.plane?.at ?? null;
    this.bounds = bounds;

    this._radius = params.radius;
    this._figure = params.figure ?? null;
    const built = this._buildGeometry(params.heights, params.skirtDepth);
    this._geometry = built.geometry;
    this._triangles = built.triangles;
    this._material = params.material;
    // Le carreau et la sphère qu'il recouvre occupent la MÊME surface : on décale la
    // profondeur écrite, jamais la géométrie — un décalage radial serait une altitude
    // inventée, ce que l'invariant du lot interdit.
    //
    // Le décalage CROÎT avec le niveau, parce que deux niveaux se recouvrent le temps qu'un
    // changement de niveau s'achève (le moteur garde l'ancien jusque-là, pour que le sol ne
    // disparaisse pas) : le plus fin doit gagner, sans quoi les deux se disputeraient le même
    // plan de profondeur.
    //
    // AVEC des hauteurs, ce décalage est retiré, et c'est une mesure qui l'a décidé : la
    // sphère livrée est alors descendue sous le relief (cf. `setSurfaceShellScale`), donc plus
    // rien ne se dispute ce plan de profondeur ; en revanche le décalage s'applique AUSSI à la
    // jupe, qui pend sous le bord du carreau, et la tirer vers la caméra dessinait une ligne
    // sombre le long de CHAQUE carreau — un carrelage sur toute la vue, vu à l'écran le
    // 2026-09-21 et invisible autrement.
    this._material.polygonOffset = !this._hasHeights;
    this._material.polygonOffsetFactor = -1 - this.level;
    this._material.polygonOffsetUnits = -1 - this.level;
    // Une seule variante de programme pour les deux retouches de bord, l'absence étant un PARAMÈTRE : l'image du
    // jour et la mosaïque annuelle se relaient pendant une descente, et une variante de plus se compilerait là.
    if (params.coverageFeather || params.noData) {
      const missingBlack =
        params.noData === 'black' ? MISSING_BLACK_LINEAR : NOTHING_MISSING;
      const feather = {
        side: new THREE.Vector4(0, 0, 0, 0),
        corner: new THREE.Vector4(0, 0, 0, 0),
        target: { ...NO_FADE },
      };
      if (params.coverageFeather) this._feather = feather;
      chainOnBeforeCompile(this._material, (shader) => {
        shader.uniforms['uEdgeSide'] = { value: feather.side };
        shader.uniforms['uEdgeCorner'] = { value: feather.corner };
        shader.uniforms['uMissingBlack'] = { value: missingBlack };
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>' +
              COVERAGE_FEATHER_PARS_GLSL +
              MISSING_DATA_PARS_GLSL
          )
          .replace(
            '#include <map_fragment>',
            '#include <map_fragment>' +
              MISSING_DATA_GLSL +
              COVERAGE_FEATHER_GLSL
          );
      });
      const previousKey = this._material.customProgramCacheKey?.bind(
        this._material
      );
      this._material.customProgramCacheKey = () =>
        `${previousKey ? previousKey() : ''}-coverage-feather`;
    }
    this.mesh = new THREE.Mesh(this._geometry, this._material);
    this.mesh.name = `tile_${params.index.level}_${params.index.row}_${params.index.column}`;
    // Le carreau n'est montré qu'une fois son image décodée : un carreau blanc au-dessus de
    // la surface serait pire que l'absence de carreau.
    this.mesh.visible = false;
    // Marque lue par la couche de bâtiments : le sol RENDU se mesure sur ces maillages-là.
    this.mesh.userData['surfaceTile'] = true;
    this.mesh.renderOrder = 1 + this.level;
    // Un carreau de SOL qui fond son bord devient transparent : dans la passe transparente, son ordre
    // (1 + niveau) le faisait dessiner APRÈS les carreaux de nuages et la coque, qu'il recouvrait alors par
    // rectangles (mesuré : Lisbonne, 502 km). Le sol se dessine avant toute couche posée au-dessus de lui ;
    // entre carreaux de sol, le plus fin reste devant.
    if (params.coverageFeather) this.mesh.renderOrder = this.level - 100;
  }

  get hasHeights(): boolean {
    return this._hasHeights;
  }

  private _buildGeometry(
    heights: PatchHeights | undefined,
    skirtDepth: number | undefined
  ): { geometry: THREE.BufferGeometry; triangles: Uint32Array } {
    const patch = buildTilePatch({
      bounds: this.bounds,
      radius: this._radius,
      ...(this._at ? { at: this._at } : {}),
      segments: heights?.segments ?? TILE_SEGMENTS,
      ...(heights ? { heights } : {}),
      ...(heights && skirtDepth ? { skirtDepth } : {}),
    });
    if (!heights && this._figure && !isSphere(this._figure))
      deformToFigure(
        patch.positions,
        patch.normals,
        this._radius,
        this._figure
      );
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(patch.positions, 3)
    );
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(patch.normals, 3)
    );
    geometry.setAttribute('uv', new THREE.BufferAttribute(patch.uvs, 2));
    const triangles = patch.indices.slice();
    geometry.setIndex(new THREE.BufferAttribute(patch.indices, 1));
    geometry.computeBoundingSphere();
    return { geometry, triangles };
  }

  /**
   * Un carreau posé PLAT (le fournisseur de hauteurs se taisait) reçoit son relief sans être
   * remplacé : même maillage, même image, même découpe, seule la géométrie change. L'ancienne est
   * libérée.
   */
  applyHeights(heights: PatchHeights, skirtDepth: number): void {
    const built = this._buildGeometry(heights, skirtDepth);
    this._geometry.dispose();
    this._geometry = built.geometry;
    this._triangles = built.triangles;
    this.mesh.geometry = built.geometry;
    this._hasHeights = true;
    this._material.polygonOffset = false;
    this._coverKey = '';
    this._clippedAway = false;
    if (this._covers.length > 0) this._clip(this._covers);
  }

  /**
   * Pose l'image décodée et rend le carreau visible. Avec une seconde image, celle de l'édition
   * COMPARÉE (lot 50), le carreau montre l'une ou l'autre selon le côté de la ligne du rideau
   * (`compareMaterial.ts`) ; les deux sont réglées de la même façon.
   */
  /** Le carreau est-il en train d'apparaître ? Lu par le moteur et par le signal d'occupation. */
  get fading(): boolean {
    return this._fadeStart !== null || this._held;
  }

  /** Le carreau attend-il la révélation de son groupe ? */
  get held(): boolean {
    return this._held;
  }

  /**
   * Termine le fondu d'un coup : l'image est décodée, le carreau devient un carreau fini (opaque).
   * Sert à RETENIR un carreau encore en train d'apparaître plutôt que de le détruire : revenu, il
   * est complet, jamais à moitié fait.
   */
  finishFade(): void {
    this._held = false;
    this._fadeStart = null;
    this._material.opacity = 1;
    this._syncTransparency();
  }

  /**
   * Transparente tant qu'elle apparaît OU qu'un de ses bords s'efface ; sinon sa transparence propre. Un
   * changement de transparence recompile le programme : il n'est posé que s'il change vraiment.
   */
  private _syncTransparency(): void {
    const wanted =
      this._fadeStart !== null || this._held || this.featherActive
        ? true
        : this._baseTransparent;
    if (this._material.transparent !== wanted) {
      this._material.transparent = wanted;
      this._material.needsUpdate = true;
    }
  }

  /** Un bord s'efface-t-il (même un peu) ? */
  get featherActive(): boolean {
    const f = this._feather;
    if (!f) return false;
    return (
      f.side.x +
        f.side.y +
        f.side.z +
        f.side.w +
        f.corner.x +
        f.corner.y +
        f.corner.z +
        f.corner.w >
      0
    );
  }

  /** Les côtés et coins vers lesquels la tuile doit s'effacer, d'après la couverture du moteur. */
  setEdgeTarget(target: EdgeFade): void {
    if (this._feather) this._feather.target = target;
  }

  /**
   * Rapproche les poids de leur cible (lissage `core/coverageFeather.approach`) ; rend vrai tant qu'ils
   * bougent. Sous mouvement réduit, le moteur passe un pas infini : la cible est atteinte d'un coup.
   */
  advanceEdges(dtMs: number): boolean {
    const f = this._feather;
    if (!f) return false;
    const t = f.target;
    const before = f.side.toArray().join() + f.corner.toArray().join();
    f.side.set(
      approach(f.side.x, t.west, dtMs),
      approach(f.side.y, t.east, dtMs),
      approach(f.side.z, t.south, dtMs),
      approach(f.side.w, t.north, dtMs)
    );
    f.corner.set(
      approach(f.corner.x, t.southWest, dtMs),
      approach(f.corner.y, t.southEast, dtMs),
      approach(f.corner.z, t.northWest, dtMs),
      approach(f.corner.w, t.northEast, dtMs)
    );
    this._syncTransparency();
    return before !== f.side.toArray().join() + f.corner.toArray().join();
  }

  /**
   * Ne plus dessiner ce que des carreaux plus fins recouvrent (`core/tileClip`) ; une liste vide rend le carreau
   * entier. `key` nomme cet ensemble de recouvrement : le même ne refait aucun travail. L'index est réécrit dans
   * son tampon, sans allocation GPU.
   */
  setCover(key: string, covers: readonly TileBounds[]): void {
    if (key === this._coverKey) return;
    this._coverKey = key;
    this._covers = covers;
    this._clip(covers);
  }

  private _clip(covers: readonly TileBounds[]): void {
    const index = this._geometry.getIndex()!;
    const kept = clipTriangles(
      this._triangles,
      this._geometry.getAttribute('uv').array,
      uncoveredBuckets(this.bounds, covers),
      index.array as Uint32Array
    );
    index.needsUpdate = true;
    this._clippedAway = kept === 0;
    this._geometry.setDrawRange(0, kept);
  }

  /** Entièrement recouvert : le carreau ne dessine plus rien. */
  get clippedAway(): boolean {
    return this._clippedAway;
  }

  /** Lève la rétention : le fondu commence à `nowMs`, le même instant pour tout le groupe. */
  startFade(nowMs: number): void {
    if (!this._held) return;
    this._held = false;
    this._fadeStart = nowMs;
  }

  /**
   * Fait avancer le fondu d'entrée à l'instant `nowMs` ; rend vrai tant qu'il dure. À la fin, le
   * matériau redevient OPAQUE : un matériau transparent ne s'écrit pas comme un opaque (Three le
   * compile avec `OPAQUE` ou sans), et un carreau fini doit se comporter comme avant le fondu.
   */
  advanceFade(nowMs: number): boolean {
    if (this._held) return true;
    if (this._fadeStart === null) return false;
    const opacity = tileFadeOpacity(nowMs - this._fadeStart);
    const material = this._material;
    if (opacity >= 1) {
      this._fadeStart = null;
      material.opacity = 1;
      this._syncTransparency();
      return false;
    }
    material.opacity = opacity;
    return true;
  }

  setTexture(
    texture: THREE.Texture,
    compare?: THREE.Texture,
    fadeFromMs?: number | 'hold'
  ): void {
    for (const image of compare ? [texture, compare] : [texture]) {
      image.colorSpace = THREE.SRGBColorSpace;
      // Le bord d'un carreau touche celui du voisin : répéter y ramènerait le pixel opposé.
      image.wrapS = THREE.ClampToEdgeWrapping;
      image.wrapT = THREE.ClampToEdgeWrapping;
      image.minFilter = THREE.LinearMipmapLinearFilter;
      image.magFilter = THREE.LinearFilter;
      image.generateMipmaps = true;
      // Le sol se regarde de biais (la caméra vise l'horizon près du sol) : sans filtrage
      // anisotrope le texel s'étire en bouillie. Le réglage existait pour les textures livrées et
      // n'atteignait pas les carreaux ; three le borne au maximum du GPU.
      image.anisotropy = TEXTURE_SETTINGS.defaultSettings.anisotropy;
      image.needsUpdate = true;
    }
    this._texture = texture;
    const material = this._material as THREE.MeshStandardMaterial;
    material.map = texture;
    if (compare) {
      this._compare = compare;
      setCompareMap(material, compare);
    }
    if (fadeFromMs !== undefined) {
      // 'hold' : posé mais invisible jusqu'à `startFade` (révélation groupée).
      if (fadeFromMs === 'hold') this._held = true;
      else this._fadeStart = fadeFromMs;
      material.transparent = true;
      material.opacity = 0;
    }
    material.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this._geometry.dispose();
    this._texture?.dispose();
    this._texture = null;
    this._compare?.dispose();
    this._compare = null;
    this._releaseMaterial?.(this._material);
    this._material.dispose();
  }
}
