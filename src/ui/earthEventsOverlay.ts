/**
 * Couche instrument 2D des ÉVÉNEMENTS TERRESTRES — séismes USGS et événements rapportés EONET.
 *
 * Même famille que `smallBodyOverlay` et `spacecraftOverlay`, et pour la même raison : à vraie
 * échelle, un épicentre n'a aucune taille. Lui en donner une — un mesh, un sprite, une sphère
 * plancher — violerait l'invariant Explo. Un marqueur d'instrument, lui, est assumé comme tel :
 * il dit « ici », il ne prétend pas être un objet.
 *
 * LE POINT QUI SE PAIE SI ON LE RATE : un marqueur doit tomber sur sa VRAIE longitude, donc
 * derrière la phase de rotation de surface de la Terre — la seule grandeur que le moteur
 * recalcule à chaque image (`OrbitalMechanics.syncEarthSurfaceRotation`). D'où le passage par
 * `CelestialObject.surfacePointToWorld`, qui compose la translation du corps, le quaternion du
 * vrai pôle IAU et cette phase. Recalculer la position à partir du rayon et de l'axe donnerait
 * une phase indépendante de celle qui est RENDUE : les épicentres glisseraient par rapport aux
 * continents sans jamais déformer quoi que ce soit, donc sans se voir sur une capture isolée.
 * `e2e/earthEvents.spec.ts` mesure cette phase contre des coordonnées publiées.
 *
 * ZOOM SÉMANTIQUE : chaque couche déclare le rayon apparent minimal de la Terre sous lequel
 * elle ne peint rien (`EarthEventLayer.minEarthRadiusPx`). Vue depuis Saturne, la Terre fait
 * moins d'un pixel ; y empiler des centaines de marqueurs masquerait la planète pour ne rien
 * dire. La face cachée est écartée de la même façon, par le signe du produit scalaire.
 */
import { entryPoint, ENTRY_ALTITUDE_KM } from '@/core/fireballs';
import { craterRim } from '@/core/impactCraters';
import {
  cycloneCategory,
  HURRICANE_KNOTS,
  type CyclonePoint,
} from '@/core/cyclones';
import { eventName, eventSpot } from './earthEventVisit';
import * as THREE from 'three';
import {
  MARKER_LABEL_HEIGHT,
  markerLabelCandidates,
  overlayLabelBounds,
} from '@/core/labelSpace';
import type { LabelSpace } from '@/core/labelSpace';
import {
  topEvents,
  type EarthEvent,
  type EarthEventLayer,
  type EarthEventLayerId,
} from '@/core/earthEvents';
import type CelestialObject from '@/components/celestial/CelestialObject';

/** Au-delà de cet angle entre la caméra et un cratère, le sol mesuré sous elle n'est plus le sien (cosinus de deux degrés). */
const SAME_GROUND_COS = Math.cos((2 * Math.PI) / 180);
/** Rayon du marqueur (px) : du plus léger au plus lourd. Taille ÉCRAN, jamais une taille scène. */
/** Longueur à l'écran sous laquelle l'arrivée d'une boule de feu ne se lit pas (px). */
const MIN_ARRIVAL_PX = 24;
const EARTH_RADIUS_KM = 6371;
/** Un cyclone est au milieu de la vue, là où le nom de la Terre a déjà réservé sa place : le sien s'écarte. */
const FURTHER = [-30, 30, -46, 46].map((dy) => [0, dy] as const);
/** La route d'un cyclone : avant la force d'un ouragan, puis ses cinq catégories, du clair au foncé. */
const WIND_INKS = [
  '#dfe9f5',
  '#ffe08a',
  '#ffbe4d',
  '#ff9433',
  '#ff5f2e',
  '#e0245e',
] as const;
const MARKER_MIN_RADIUS_PX = 2;
const MARKER_MAX_RADIUS_PX = 7;

/** Nombre de noms écrits par couche : au-delà, les marqueurs restent seuls et lisibles. */
const MAX_LABELS_PER_LAYER = 6;

export class EarthEventsOverlay {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly layers: readonly EarthEventLayer[];
  private readonly events = new Map<EarthEventLayerId, EarthEvent[]>();
  private readonly visible = new Set<EarthEventLayerId>();
  private active = false;
  private labelsOn = true;
  private readonly _point = new THREE.Vector3();
  private readonly _earth = new THREE.Vector3();
  private readonly _camera = new THREE.Vector3();
  private readonly _normal = new THREE.Vector3();
  private readonly _toCamera = new THREE.Vector3();

  constructor(layers: readonly EarthEventLayer[]) {
    this.layers = [...layers].sort((a, b) => a.priority - b.priority);
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'earth-events-overlay';
    this.ctx = this.canvas.getContext('2d');
  }

  mount(parent: HTMLElement = document.body): void {
    // Monté APRÈS le démarrage (module différé), mais à la place qu'il avait avant : les canvas
    // d'instruments partagent `z-index: 21` et c'est l'ordre du document qui les départage. Les
    // sondes se peignent par-dessus les événements terrestres, comme avant le chargement différé.
    const spacecraft = parent.querySelector(':scope > #spacecraft-overlay');
    if (spacecraft) parent.insertBefore(this.canvas, spacecraft);
    else parent.append(this.canvas);
    this._resize();
    window.addEventListener('resize', this._resize, { passive: true });
  }

  /**
   * Remplace le lot d'une couche (appelé quand un chargement aboutit).
   *
   * Le tri par poids est fait ICI, une fois par lot, et non à chaque image : `topEvents`
   * alloue une copie triée, ce qui à 160 marqueurs et 60 images par seconde serait du déchet
   * produit en pure perte dans la boucle de rendu.
   */
  setEvents(layerId: EarthEventLayerId, events: EarthEvent[]): void {
    const layer = this.layers.find((l) => l.id === layerId);
    this.events.set(
      layerId,
      topEvents(events, layer?.maxMarkers ?? events.length)
    );
  }

  /** Étiquettes seules : les marqueurs restent, leur texte (et la place qu'il réserve) disparaît. */
  setLabelsActive(on: boolean): void {
    this.labelsOn = on;
  }

  /** Allume ou éteint une couche. Le canvas reste monté ; seul ce qu'il peint change. */
  setLayerVisible(layerId: EarthEventLayerId, visible: boolean): void {
    if (visible) this.visible.add(layerId);
    else this.visible.delete(layerId);
    this.active = this.visible.size > 0;
    this.canvas.classList.toggle('is-visible', this.active);
    if (!this.active) this._clear();
  }

  /**
   * À appeler chaque frame. `earth` est le corps RENDU : c'est lui qui porte la phase de
   * rotation à laquelle les marqueurs doivent obéir. Absent (catalogue partiel, contexte
   * WebGL perdu) : rien n'est peint, sans erreur.
   */
  update(
    camera: THREE.PerspectiveCamera,
    earth: CelestialObject | null,
    space: LabelSpace | null = null,
    /** L'instant de la scène : un cyclone avance. */
    simulationMs = 0
  ): void {
    if (!this.active || !this.ctx || !earth) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    this._clear();

    if (earth.group.userData['otherAge']) return;

    earth.group.getWorldPosition(this._earth);
    camera.getWorldPosition(this._camera);
    const distance = this._camera.distanceTo(this._earth);
    const sceneRadius = Number(earth.group.userData['radius']);
    if (!Number.isFinite(sceneRadius) || sceneRadius <= 0 || distance <= 0)
      return;

    // Rayon apparent en pixels. `asin` et non `atan` : ce qu'on voit est le limbe TANGENT,
    // pas le grand cercle, et la différence cesse d'être négligeable de près. L'angle est
    // ensuite projeté par sa tangente, comme le fait la caméra, et non proportionnellement
    // au champ. Le résultat sert de SEUIL (« la Terre est-elle assez grande pour qu'un point
    // veuille dire un lieu ? »), pas de mesure publiée : l'approximation qui reste, valable
    // sur l'axe optique, n'a pas d'incidence sur cette décision. Le rapport est borné sous 1 :
    // caméra posée sur la surface, `asin` rendrait un angle droit et la tangente l'infini.
    const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const earthRadiusPx =
      (Math.tan(Math.asin(Math.min(sceneRadius / distance, 0.9999))) /
        Math.tan(halfFov)) *
      (h / 2);

    const bounds = overlayLabelBounds(w, h);
    for (const layer of this.layers) {
      if (!this.visible.has(layer.id)) continue;
      if (earthRadiusPx < layer.minEarthRadiusPx) continue;
      const events = this.events.get(layer.id);
      if (!events || events.length === 0) continue;

      let labelled = 0;
      for (const event of events) {
        if (event.cyclone)
          this._drawRoute(event.cyclone.track, earth, camera, w, h);
        const spot = eventSpot(event, simulationMs);
        earth.surfacePointToWorld(
          spot.latitudeDeg,
          spot.longitudeDeg,
          this._point
        );

        // Face cachée : le marqueur d'un point situé de l'autre côté du globe doit
        // disparaître derrière lui, pas se peindre par-dessus.
        this._normal.subVectors(this._point, this._earth).normalize();
        this._toCamera.subVectors(this._camera, this._point).normalize();
        if (this._normal.dot(this._toCamera) <= 0) continue;

        this._point.project(camera);
        if (
          this._point.z < -1 ||
          this._point.z > 1 ||
          this._point.x < -1 ||
          this._point.x > 1 ||
          this._point.y < -1 ||
          this._point.y > 1
        ) {
          continue;
        }

        const x = (this._point.x * 0.5 + 0.5) * w;
        const y = (-this._point.y * 0.5 + 0.5) * h;
        const radius =
          MARKER_MIN_RADIUS_PX +
          (MARKER_MAX_RADIUS_PX - MARKER_MIN_RADIUS_PX) * event.weight;
        const color = `#${event.color.toString(16).padStart(6, '0')}`;

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 1.4;
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius, 0, Math.PI * 2);
        if (!this._drawRim(event, earth, camera, w, h)) this.ctx.stroke();
        this._drawArrival(event, earth, camera, x, y, color, w, h);

        const name = eventName(event);
        if (!this.labelsOn || labelled >= MAX_LABELS_PER_LAYER) continue;
        this.ctx.font = '11px sans-serif';
        const textWidth = this.ctx.measureText(name).width;
        // Même règle que les sondes : un nom ne s'écrit que s'il trouve une place libre dans
        // la place commune à toutes les couches (cf. `core/labelSpace.ts`).
        const placed = space
          ? space.placeText(
              x,
              y,
              textWidth,
              MARKER_LABEL_HEIGHT,
              event.cyclone
                ? [...markerLabelCandidates(textWidth), ...FURTHER]
                : markerLabelCandidates(textWidth),
              bounds
            )
          : { dx: 8 + textWidth / 2, dy: 0, rect: null };
        // Seuls les marqueurs QUI PORTENT UN NOM réservent leur place. Déclarer les centaines
        // d'autres rendrait chaque recherche de place linéaire en leur nombre, pour protéger
        // des points de deux pixels que rien ne rend illisibles.
        space?.add({
          left: x - radius,
          right: x + radius,
          top: y - radius,
          bottom: y + radius,
        });
        if (!placed) continue;
        if (placed.rect) space?.add(placed.rect);
        // Un cyclone est nommé SUR ses nuages, blancs : sans liseré, son nom disparaît.
        if (event.cyclone) {
          this.ctx.lineWidth = 3;
          this.ctx.strokeStyle = 'rgba(8, 10, 18, 0.85)';
          this.ctx.strokeText(
            name,
            x + placed.dx - textWidth / 2,
            y + placed.dy + 4
          );
        }
        this.ctx.fillStyle = 'rgba(225, 238, 255, 0.9)';
        this.ctx.fillText(
          name,
          x + placed.dx - textWidth / 2,
          y + placed.dy + 4
        );
        labelled++;
      }
    }
  }

  /**
   * LA ROUTE d'un cyclone, d'un point officiel au suivant, de la couleur du vent qu'il y faisait. Un liseré sombre dessous : elle passe sur des
   * nuages blancs comme sur la mer. Le bout qui est derrière le globe n'est pas dessiné.
   */
  private _drawRoute(
    track: readonly CyclonePoint[],
    earth: CelestialObject,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const spots = track.map(({ latitudeDeg, longitudeDeg }) => {
      earth.surfacePointToWorld(latitudeDeg, longitudeDeg, this._point);
      this._normal.subVectors(this._point, this._earth).normalize();
      this._toCamera.subVectors(this._camera, this._point).normalize();
      if (this._normal.dot(this._toCamera) <= 0) return null;
      this._point.project(camera);
      return Math.abs(this._point.z) > 1
        ? null
        : {
            x: (this._point.x / 2 + 0.5) * w,
            y: (0.5 - this._point.y / 2) * h,
          };
    });
    ctx.lineCap = 'round';
    for (const halo of [true, false])
      for (let i = 1; i < spots.length; i++) {
        const [from, to] = [spots[i - 1], spots[i]];
        if (!from || !to) continue;
        const knots = Math.max(track[i - 1]!.knots, track[i]!.knots);
        const strong = knots >= HURRICANE_KNOTS;
        ctx.strokeStyle = halo
          ? 'rgba(8, 10, 18, 0.6)'
          : WIND_INKS[cycloneCategory(knots)]!;
        ctx.lineWidth = (strong ? 3 : 1.6) + (halo ? 2 : 0);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    ctx.lineCap = 'butt';
  }

  /**
   * LE BORD d'un cratère, au diamètre publié : un cercle posé sur le sol, tourné et aplati comme lui. Dessiné dès qu'il dépasse son repère,
   * qu'il remplace alors ; faux sinon. De près, il monte au sol MESURÉ sous la caméra : à 1,7 km d'altitude, Meteor Crater aurait un
   * cercle trop petit d'un tiers.
   */
  private _drawRim(
    event: EarthEvent,
    earth: CelestialObject,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number
  ): boolean {
    const { crater } = event;
    if (!this.ctx || !crater || crater.coarse) return false;
    const ground = earth.measuredGroundRatio;
    earth.surfacePointToWorld(
      crater.latitudeDeg,
      crater.longitudeDeg,
      this._point
    );
    const figure = earth.figureRatioToward(this._point);
    this._normal.subVectors(this._point, this._earth).normalize();
    this._toCamera.subVectors(this._camera, this._earth).normalize();
    const lift =
      ground !== null && this._normal.dot(this._toCamera) > SAME_GROUND_COS
        ? ground / figure
        : 1;
    const at = (lat: number, lon: number): [number, number] | null => {
      earth.surfacePointToWorld(lat, lon, this._point);
      this._point
        .sub(this._earth)
        .multiplyScalar(lift)
        .add(this._earth)
        .project(camera);
      return Math.abs(this._point.z) > 1
        ? null
        : [(this._point.x * 0.5 + 0.5) * w, (-this._point.y * 0.5 + 0.5) * h];
    };
    const rim = craterRim(
      crater.latitudeDeg,
      crater.longitudeDeg,
      (crater.lowKm + crater.highKm) / 2,
      EARTH_RADIUS_KM
    );
    // Deux points opposés suffisent à savoir s'il est plus large que son repère : 200 cratères, et la plupart sont des points.
    const ends = [rim[0]!, rim[rim.length / 2]!].map(([a, b]) => at(a, b));
    if (
      !ends[0] ||
      !ends[1] ||
      Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]) <
        MARKER_MAX_RADIUS_PX * 2
    )
      return false;
    const path = rim.map(([a, b]) => at(a, b));
    if (path.includes(null)) return false;
    this.ctx.beginPath();
    for (const point of path as [number, number][]) this.ctx.lineTo(...point);
    this.ctx.closePath();
    this.ctx.stroke();
    return true;
  }

  /**
   * L'ARRIVÉE d'une boule de feu : le trait va du point où le rocher a franchi 100 km d'altitude jusqu'à celui où il a le plus brillé, aux
   * vraies altitudes. Dessiné seulement quand il se lit (vu de loin il serait plus court que son repère), et pour celles dont la source
   * donne la direction et l'altitude.
   */
  private _drawArrival(
    event: EarthEvent,
    earth: CelestialObject,
    camera: THREE.PerspectiveCamera,
    x: number,
    y: number,
    color: string,
    w: number,
    h: number
  ): void {
    const ball = event.fireball;
    const entry = ball && entryPoint(ball);
    if (!this.ctx || !ball || !entry) return;
    const at = (
      latitudeDeg: number,
      longitudeDeg: number,
      altitudeKm: number
    ): [number, number] | null => {
      earth.surfacePointToWorld(latitudeDeg, longitudeDeg, this._point);
      this._point
        .sub(this._earth)
        .multiplyScalar(1 + altitudeKm / EARTH_RADIUS_KM)
        .add(this._earth)
        .project(camera);
      if (this._point.z < -1 || this._point.z > 1) return null;
      return [
        (this._point.x * 0.5 + 0.5) * w,
        (-this._point.y * 0.5 + 0.5) * h,
      ];
    };
    const start = at(entry.latitudeDeg, entry.longitudeDeg, ENTRY_ALTITUDE_KM);
    const end = at(ball.latitudeDeg, ball.longitudeDeg, ball.altitudeKm!);
    if (!start || !end) return;
    if (Math.hypot(end[0] - start[0], end[1] - start[1]) < MIN_ARRIVAL_PX)
      return;
    const fade = this.ctx.createLinearGradient(...start, ...end);
    fade.addColorStop(0, `${color}00`);
    fade.addColorStop(1, color);
    this.ctx.strokeStyle = fade;
    this.ctx.lineWidth = 2.5;
    this.ctx.beginPath();
    this.ctx.moveTo(...start);
    this.ctx.lineTo(...end);
    this.ctx.stroke();
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(end[0], end[1], 3, 0, Math.PI * 2);
    this.ctx.fill();
    // Du point d'éclat au sol, à la verticale.
    this.ctx.strokeStyle = `${color}80`;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.moveTo(...end);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
  }

  private _clear(): void {
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private readonly _resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  dispose(): void {
    window.removeEventListener('resize', this._resize);
    this.canvas.remove();
  }
}
