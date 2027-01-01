/**
 * Boucle de rendu (`requestAnimationFrame`) et orchestrateur de chaque frame.
 *
 * À chaque frame : avance OrbitalMechanics (positions/orientations), calcule le frustum
 * pour le culling, met à jour tous les `IUpdatable` (rotation propre, shaders), suit la
 * caméra et, périodiquement, ajuste le LOD des textures. Plafonne le delta pour éviter un
 * saut de simulation après un onglet masqué, et gère la pause.
 */
import { Group as TweenGroup } from '@tweenjs/tween.js';
import * as THREE from 'three';
import { FPSCounter } from '@/utils/FPSCounter';
import Logger from '@/utils/Logger';
import type { IUpdatable } from '@/types';
import type { OrbitalMechanics } from '@/core/OrbitalMechanics';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { Starfield } from '@/components/celestial/Starfield';
import {
  computeLightAttenuation,
  refractedShadowExposure,
  solarIrradianceFactor,
  subjectLightAdaptation,
  type SphericalOccluder,
} from '@/core/eclipse';
import { LOD_UPDATE_INTERVAL } from '@/core/modelLod';
import { RENDER_SETTINGS } from '@/config/engine';
import { ATTACHED_SKIES } from '@/components/celestial/skyApproach';
import { pixelsPerUnitAngle } from '@/core/apparentSize';
import { SQRT_K } from '@/core/ScaleService';
import {
  adaptiveExposureFor,
  nearGroundExposure,
  stepAdaptation,
} from '@/core/adaptiveExposure';
import { publishedAlbedo } from '@/config/displayAlbedo';
import type { AerialCompileContext } from '@/components/celestial/aerialPrecompile';
import type { CameraSystem } from './CameraSystem';
import type { CelestialBodies } from './SceneSystem';

const LOD_MAX_NORMALIZED_DISTANCE = 250;
const LOD_NORMALIZED_DISTANCE_THRESHOLD = 2;

export class AnimationSystem {
  // Timing
  private readonly clock = new THREE.Clock();
  private lodUpdateFrame = 0;
  private lightingUpdateFrame = 0;
  private lastLightingMode: 'educ' | 'explo' | null = null;
  /** Corps suivi lors de la dernière passe d'éclairage (cf. `_subjectExposure`). */
  private _lightingTarget: string | null = null;

  // State
  private isRunning = false;
  private isPaused = false;

  // Updatable objects
  private readonly updatables = new Set<IUpdatable>();
  private _updatablesList: IUpdatable[] = [];
  private _updatablesDirty = false;

  // Callbacks exécutés en fin de frame (couche UI : HUD explo, etc.). Pas de rendu ici.
  private readonly _frameCallbacks = new Set<() => void>();

  // External systems (set via init)
  readonly tweenGroup = new TweenGroup();
  private readonly fpsCounter = new FPSCounter();
  /** Observateur de la durée de chaque image (gouverneur de résolution). Muet en session XR. */
  private frameObserver: ((frameMs: number, now: number) => void) | null = null;
  private lastFrameAt = 0;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private starfield: Starfield | null = null;
  private cameraSystem!: CameraSystem;
  /**
   * Compensation de l'ombre RÉFRACTÉE pour le corps que la caméra SUIT : la pose du sujet, comme
   * sur une photographie de totalité (`refractedShadowExposure`). Elle multiplie l'éclairage de
   * ce seul corps, limbe éclairé et ombre ensemble, donc leur rapport mesuré (≤ 0,15) est tenu ;
   * le ciel et les autres corps gardent leur exposition. Mesuré le 2026-10-07 : une exposition
   * GLOBALE ×10 rendait bien le disque cuivré, mais éclaircissait aussi la Voie lactée, et la
   * garde de `eclipseLanding.spec.ts` lisait alors un fond bleuté (rouge/bleu 1,06).
   */
  private _subjectExposure(name: string, refractedLevel: number): number {
    return this.cameraSystem?.targetName === name
      ? refractedShadowExposure(refractedLevel)
      : 1;
  }
  /** Facteur d'adaptation au corps suivi, en Explo (cf. `subjectLightAdaptation`). */
  private _subjectAdaptation(
    target: string | null,
    entries: [string, CelestialBodies[string]][],
    sunWorldPosition: THREE.Vector3
  ): number {
    if (target === null || target === 'sun') return 1;
    const index = entries.findIndex(([name]) => name === target);
    if (index >= 0) {
      this._subjectPos.copy(this._lightingSnapshot[index].position);
    } else if (!this.cameraSystem?.getTargetWorldPosition(this._subjectPos)) {
      return 1;
    }
    return subjectLightAdaptation(
      this._subjectPos.distanceTo(sunWorldPosition) / SQRT_K
    );
  }
  private readonly _subjectPos = new THREE.Vector3();
  private _onAdaptiveExposure: ((multiplier: number) => void) | null = null;
  private _adaptiveExposure = 1;

  /**
   * EXPOSITION ADAPTATIVE (lot 65) : le corps suivi, s'il est plus sombre que l'albédo de
   * référence, relève l'exposition d'ensemble, en douceur. Sans corps suivi (vue d'ensemble) ou
   * sur le Soleil, la cible est 1. Le temps écoulé est le temps RÉEL : l'adaptation d'un œil ne
   * se fige pas parce que la simulation est en pause.
   */
  private _updateAdaptiveExposure(realDeltaSeconds: number): void {
    if (!this._onAdaptiveExposure) return;
    const target = this.cameraSystem?.targetName ?? null;
    const goal =
      target === null || target === 'sun'
        ? 1
        : adaptiveExposureFor(publishedAlbedo(target)) *
          this._nearGround(target);
    const next = stepAdaptation(this._adaptiveExposure, goal, realDeltaSeconds);
    if (Math.abs(next - this._adaptiveExposure) < 1e-4) return;
    this._adaptiveExposure = next;
    this._onAdaptiveExposure(next);
  }

  /** Le relèvement d'un sol sans air vu de près (`nearGroundExposure`) ; 1 partout ailleurs. */
  private _nearGround(target: string): number {
    const body = this.celestialBodies[target];
    const radius = body?.group.userData['radius'] as number | undefined;
    const sun = this._getSunWorldPosition();
    if (!body?.airless || !radius || !sun) return 1;
    const centre = body.group.getWorldPosition(this._subjectPos);
    const up = this.camera.getWorldPosition(this._eyePos).sub(centre);
    const height = up.length() / radius;
    if (height > 1.03) return 1;
    up.normalize();
    const downward = -this.camera
      .getWorldDirection(this._viewDirection)
      .dot(up);
    return nearGroundExposure({
      sunSine: up.dot(this._sunDirection.copy(sun).sub(centre).normalize()),
      altitudeRadii: Math.max(0, height - (body.measuredGroundRatio ?? 1)),
      downward,
      tone: body.groundTone,
    });
  }
  private readonly _eyePos = new THREE.Vector3();
  private readonly _sunDirection = new THREE.Vector3();
  private readonly _viewDirection = new THREE.Vector3();
  private celestialBodies!: CelestialBodies;
  private orbitalMechanics: OrbitalMechanics | null = null;

  // Reusable vectors (avoid per-frame allocations)
  private readonly _cameraPos = new THREE.Vector3();
  private readonly _sunWorldPos = new THREE.Vector3();
  private readonly _moonWorldPos = new THREE.Vector3();
  private readonly _bodyWorldPos = new THREE.Vector3();

  // Frustum culling — objets réutilisés pour éviter les allocations à chaque frame
  private readonly _frustum = new THREE.Frustum();
  private readonly _projScreenMatrix = new THREE.Matrix4();
  private readonly _tmpSphere = new THREE.Sphere();

  // Éclipse explo — instantané réutilisé des corps (position monde + rayon), reconstruit
  // en place à chaque passe d'éclairage. Évitait ~n² allocations de Vector3 + un tableau
  // d'occludeurs par corps et par frame (pression GC → micro-saccades). Le pool grandit
  // au besoin puis est réutilisé ; `_occluderList` sert d'argument aux appels sans réallouer.
  // Type = `SphericalOccluder` (celui qu'attend `computeLightAttenuation`), position mutable.
  private readonly _lightingSnapshot: SphericalOccluder[] = [];
  private readonly _occluderList: SphericalOccluder[] = [];

  constructor(_targetFPS = 60) {
    Logger.info('[AnimationSystem] Instance created ✅');
  }

  init(params: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    composer?: EffectComposer | null;
    starfield?: Starfield | null;
    cameraSystem: CameraSystem;
    celestialBodies: CelestialBodies;
    /** Reçoit le facteur d'exposition adaptative au corps suivi (`core/adaptiveExposure.ts`). */
    onAdaptiveExposure?: (multiplier: number) => void;
  }): void {
    this.scene = params.scene;
    this.camera = params.camera;
    this.renderer = params.renderer;
    this.composer = params.composer ?? null;
    this.starfield = params.starfield ?? null;
    this.cameraSystem = params.cameraSystem;
    this.celestialBodies = params.celestialBodies;
    this._onAdaptiveExposure = params.onAdaptiveExposure ?? null;

    // Share tween group with camera system
    this.cameraSystem.tweenGroup = this.tweenGroup;

    this.fpsCounter.init();
    Logger.success('[AnimationSystem] Initialized');
  }

  run(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.clock.start();
    // setAnimationLoop (pas requestAnimationFrame manuel) : WebXR l'exige pour driver le rendu
    // par frame pendant une session casque — sur-ensemble direct de rAF hors XR, même cadence.
    this.renderer.setAnimationLoop(() => this._animate());
  }

  private _animate(): void {
    const rawDelta = Math.min(this.clock.getDelta(), 0.1);
    const now = performance.now();

    // Le requestAnimationFrame se synchronise déjà sur le vsync du navigateur :
    // laisser le RAF dicter le rythme évite les sauts de frame du throttle manuel.
    this.tweenGroup.update(now);

    // Une vue qui prend la main (voisinage solaire) fige la simulation (delta 0 : la date ne dérive
    // pas, l'horloge se réancre à la reprise) et rend à la place de la scène solaire, avec le MÊME
    // renderer et la MÊME boucle.
    const override = this.renderOverride;
    const delta = this.isPaused || override ? 0 : rawDelta;
    this._update(delta, rawDelta);
    if (override) override(rawDelta);
    else this._render();
    this.fpsCounter.update(now);
    // L'observateur voit AUSSI les images de la session XR (il s'y suspend lui-même, `core/renderScale`).
    if (this.frameObserver && this.lastFrameAt)
      this.frameObserver(now - this.lastFrameAt, now);
    this.lastFrameAt = now;
  }

  /** Fait passer une durée d'image à l'observateur (sondes `?debug-perf`, qualification déterministe). */
  feedFrame(frameMs: number, now: number): void {
    this.frameObserver?.(frameMs, now);
  }

  /** Branche (ou retire) l'observateur de durée d'image. */
  setFrameObserver(
    observer: ((frameMs: number, now: number) => void) | null
  ): void {
    this.frameObserver = observer;
    this.lastFrameAt = 0;
  }

  private _update(delta: number, rawDelta: number = delta): void {
    // delta = 0 si paused → positions Kepler figées ; rawDelta = vrai temps écoulé (non utilisé)
    this.orbitalMechanics?.update(delta, rawDelta);
    this._updateAdaptiveExposure(rawDelta);

    const sunWorldPosition = this._getSunWorldPosition();
    this._updatePhysicalLighting(sunWorldPosition);

    // Frustum calculé une fois par frame (réutilise les matrices de la frame précédente — acceptable).
    // En session XR, `this.camera` reste la caméra desktop mono — sa `projectionMatrix` ne
    // représente pas le frustum stéréo réellement affiché. `renderer.xr.getCamera()` (ArrayCamera)
    // porte une projection déjà fusionnée (union des deux frustums œil gauche/droit, calculée par
    // WebXRManager) : c'est la seule source correcte pour le culling en VR.
    const cullingCamera = this._getCullingCamera();
    cullingCamera.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(
      cullingCamera.projectionMatrix,
      cullingCamera.matrixWorldInverse
    );
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    // Rotation physique : utilise les secondes de simulation réelles (pas le delta d'animation).
    // rotationSpeed est en rad/sim-seconde → précis en Réel, 1h/s, 3h/s, 6h/s et éducatif.
    // Grandeur SIGNÉE : négative quand la timebar fait reculer le temps, pour que la rotation
    // propre s'inverse avec lui (cf. OrbitalMechanics.simDeltaSeconds).
    const simRot = this.orbitalMechanics?.simDeltaSeconds ?? delta;
    const moonWorldPosition = this._getMoonWorldPosition();
    this._updateObjects(simRot, sunWorldPosition, moonWorldPosition);
    this.cameraSystem?.update(delta);
    // OrbitControls peut déplacer la caméra après le calcul de frustum ; les callbacks HUD
    // doivent projeter avec sa matrice monde de la frame courante.
    this._updateLOD();

    // Après le suivi caméra : la couche UI lit des positions à jour (HUD explo).
    for (const cb of this._frameCallbacks) cb();
  }

  private _getSunWorldPosition(): THREE.Vector3 | null {
    const sunBody = this.celestialBodies?.['sun'];
    if (!sunBody?.group) return null;
    sunBody.group.getWorldPosition(this._sunWorldPos);
    return this._sunWorldPos;
  }

  private _getMoonWorldPosition(): THREE.Vector3 | null {
    const moonBody = this.celestialBodies?.['moon'];
    if (!moonBody?.group) return null;
    moonBody.group.getWorldPosition(this._moonWorldPos);
    return this._moonWorldPos;
  }

  private _updatePhysicalLighting(
    sunWorldPosition: THREE.Vector3 | null
  ): void {
    if (!sunWorldPosition) return;
    const mode = this.orbitalMechanics?.scaleMode ?? 'educ';
    // Un changement de corps SUIVI force la passe comme un changement de mode : la compensation
    // de l'ombre réfractée en dépend (`_subjectExposure`). Sans cela elle attendait jusqu'à six
    // images, soit plus de 30 s sur le runner le plus lent : la garde de l'éclipse y a lu 1,36 au
    // premier essai (run 37589888455, Xeon 8370C), puis passé au réessai.
    const target = this.cameraSystem?.targetName ?? null;
    const modeChanged = mode !== this.lastLightingMode;
    const forced = modeChanged || target !== this._lightingTarget;
    this.lastLightingMode = mode;
    this._lightingTarget = target;

    if (mode === 'educ') {
      if (modeChanged) {
        for (const body of Object.values(this.celestialBodies)) {
          body.setLightAttenuation(1);
          // Désactive l'ombre d'éclipse PAR FRAGMENT (Terre/Lune) : ses uniforms tiennent
          // des positions monde ÉCHELLE RÉELLE (dernière frame explo), incompatibles avec
          // les positions COMPRESSÉES de l'éducatif — sunRadius=0 neutralise proprement le
          // calcul GLSL (cf. eclipseShadowAt) sans dépendre d'un appel par corps ci-dessous,
          // le proxy pleine-sphère scripté (_updateEducEarthMoonEclipse) prend le relais.
          body.setEclipseShadowSource(sunWorldPosition, 0, null, 0);
        }
      }
      this._updateEducEarthMoonEclipse(forced);
      return;
    }

    this.lightingUpdateFrame++;
    if (!forced && this.lightingUpdateFrame % 6 !== 0) return;

    const sunBody = this.celestialBodies['sun'];
    const sunRadius =
      (sunBody?.group.userData['radius'] as number | undefined) ?? 0;
    const entries = Object.entries(this.celestialBodies);
    // Index Lune/Terre dans `entries` (constants pour la passe) : servent à retrouver leurs
    // instantanés position+rayon pour l'ombre d'éclipse PAR FRAGMENT (Terre occultée par la
    // Lune ; Lune occultée par la Terre lors d'une éclipse lunaire) ci-dessous.
    const moonIndex = entries.findIndex(([name]) => name === 'moon');
    const earthIndex = entries.findIndex(([name]) => name === 'earth');

    // Instantané des positions monde + rayons, calculé UNE fois par passe (pas une fois
    // par corps). Chaque `getWorldPosition` écrit dans un Vector3 déjà alloué du pool ;
    // l'index i du snapshot correspond à entries[i]. Le pool grandit puis est réutilisé.
    for (let i = 0; i < entries.length; i++) {
      let slot = this._lightingSnapshot[i];
      if (!slot) {
        slot = { position: new THREE.Vector3(), radius: 0 };
        this._lightingSnapshot[i] = slot;
      }
      const group = entries[i][1].group;
      group.getWorldPosition(slot.position);
      slot.radius = (group.userData['radius'] as number | undefined) ?? 0;
    }

    // ADAPTATION AU CORPS SUIVI (ligne 45.7) : un facteur COMMUN, qui éclaire le corps suivi
    // comme à 1 UA. Sa position est lue dans l'instantané quand c'est un corps, sinon dans le
    // groupe que suit la caméra (sonde, objet interstellaire), à chaque passe : jamais une valeur
    // mémorisée au clic, qui serait celle d'avant un morph.
    const adaptation = this._subjectAdaptation(
      target,
      entries,
      sunWorldPosition
    );

    for (let i = 0; i < entries.length; i++) {
      const [name, body] = entries[i];
      if (name === 'sun') {
        body.setLightAttenuation(1);
        continue;
      }

      const bodyPosition = this._lightingSnapshot[i].position;
      // Réutilise le tableau d'occludeurs : on le vide (length=0) puis on y réinsère les
      // slots du snapshot (autres que ce corps et le Soleil). Aucun Vector3 alloué ici.
      this._occluderList.length = 0;
      for (let j = 0; j < entries.length; j++) {
        if (j === i) continue;
        if (entries[j][0] === 'sun') continue;
        // Une lune plus petite que sa planète ne peut pas l'éteindre ENTIÈRE : Io passant devant le Soleil assombrissait tout
        // Jupiter. Son ombre est une tache, dessinée par fragment (`components/celestial/moonShadows`).
        if (
          this._lightingSnapshot[j].radius <
          0.6 * this._lightingSnapshot[i].radius
        )
          continue;
        this._occluderList.push(this._lightingSnapshot[j]);
      }

      const eclipse = computeLightAttenuation(
        bodyPosition,
        sunWorldPosition,
        sunRadius,
        this._occluderList
      );
      const distanceAU = bodyPosition.distanceTo(sunWorldPosition) / SQRT_K;
      const irradiance = solarIrradianceFactor(distanceAU);

      if (name === 'earth' || name === 'moon') {
        // Terre et Lune calculent leur propre ombre d'éclipse PAR FRAGMENT dans le shader
        // (bande d'ombre réelle, cf. config/layerConfig.ts option eclipseShadow) : on ne leur
        // envoie donc que l'irradiance via uLightAttenuation, sans la composante `eclipse`
        // scalaire — sinon l'assombrissement se cumulerait (proxy pleine-sphère ET bande
        // projetée). setEclipseShadowSource est un no-op silencieux si le matériau n'a pas
        // cette capacité (ex. texture pas encore chargée).
        const occluderIndex = name === 'earth' ? moonIndex : earthIndex;
        const occluderSlot =
          occluderIndex >= 0 ? this._lightingSnapshot[occluderIndex] : null;
        // Un occulteur qui a une ATMOSPHÈRE réfracte de la lumière dans son ombre : celle de
        // la Terre sur la Lune est cuivrée, celle de la Lune sur la Terre reste neutre. Le
        // critère vient des couches construites depuis le catalogue, pas d'un nom de corps.
        const occluderBody =
          occluderIndex >= 0 ? entries[occluderIndex]?.[1] : undefined;
        body.setEclipseShadowSource(
          sunWorldPosition,
          sunRadius,
          occluderSlot?.position ?? null,
          occluderSlot?.radius ?? 0,
          occluderBody?.refractsLight ?? false
        );
        // En Explo l'ombre est calculée par fragment : aucune teinte CPU par-dessus.
        body.setUmbraTint(null);
        // Ombre par fragment ; la compensation du sujet suit le niveau au CENTRE du corps, et
        // seulement si l'occulteur réfracte (cf. refractedShadowExposure).
        body.setLightAttenuation(
          irradiance *
            adaptation *
            this._subjectExposure(
              name,
              occluderBody?.refractsLight ? eclipse : 1
            )
        );
      } else {
        body.setLightAttenuation(eclipse * irradiance * adaptation);
      }
    }
  }

  /**
   * En educ, applique l'éclipse Terre-Lune-Soleil calculée sur la vraie géométrie
   * (cf. OrbitalMechanics.getEarthMoonEclipse) aux seuls corps `earth` et `moon`.
   * Pas d'irradiance solaire ici : educ garde une luminosité uniforme, seule
   * l'ombre d'éclipse module ces deux corps.
   */
  private _updateEducEarthMoonEclipse(modeChanged: boolean): void {
    if (!this.orbitalMechanics) return;
    this.lightingUpdateFrame++;
    if (!modeChanged && this.lightingUpdateFrame % 6 !== 0) return;

    const earth = this.celestialBodies['earth'];
    const moon = this.celestialBodies['moon'];
    if (!earth && !moon) return;

    const eclipse = this.orbitalMechanics.getEarthMoonEclipse();
    earth?.setLightAttenuation(eclipse.earth);
    // En Éducatif l'ombre de la Terre sur la Lune est toujours celle d'un occulteur qui réfracte.
    moon?.setLightAttenuation(
      eclipse.moon * this._subjectExposure('moon', eclipse.moon)
    );
    // L'ombre de la Terre est cuivrée : en Éducatif elle arrive par cette teinte, faute de
    // pouvoir être calculée par fragment sur des positions comprimées.
    moon?.setUmbraTint(eclipse.moonTint);
  }

  private _updateObjects(
    delta: number,
    sunWorldPosition: THREE.Vector3 | null,
    moonWorldPosition: THREE.Vector3 | null
  ): void {
    this._cameraPos.copy(this._getCullingCamera().position);

    // Array.from(Set) est O(n) et alloue un tableau : on le recrée uniquement
    // quand un objet est ajouté ou retiré, pas à chaque frame. L'ordre d'itération
    // n'a pas d'importance ici — update() ne fait que rotation/shader, le rendu (et
    // donc l'ordre de transparence) est géré par Three.js indépendamment.
    if (this._updatablesDirty) {
      this._updatablesList = Array.from(this.updatables);
      this._updatablesDirty = false;
    }

    // Dans un casque, l'image de chaque œil a sa propre finesse : rien n'y est retiré.
    const scale = this.renderer.xr.isPresenting
      ? Infinity
      : pixelsPerUnitAngle(
          this.camera.projectionMatrix.elements[5]!,
          this.renderer.domElement.height
        );
    for (const obj of this._updatablesList) {
      // Test de visibilité via le frustum ; la position orbitale est mise à jour même hors-champ
      let visible = true;
      if (obj.group) {
        obj.group.getWorldPosition(this._bodyWorldPos);
        this._tmpSphere.center.copy(this._bodyWorldPos);
        this._tmpSphere.radius =
          ((obj.group.userData['radius'] as number | undefined) ?? 10) * 2;
        visible = this._frustum.intersectsSphere(this._tmpSphere);
        if (visible)
          obj.drawAtScale?.(
            scale,
            this._bodyWorldPos.distanceTo(this._cameraPos)
          );
      }
      obj.update(
        delta,
        sunWorldPosition,
        visible,
        this._cameraPos,
        moonWorldPosition,
        this._aerialCompileContext()
      );
    }
  }

  private _compileContext: AerialCompileContext | null = null;

  /**
   * Ce que la précompilation de la perspective aérienne doit connaître du rendu RÉEL : le moteur,
   * la scène, la caméra et la cible du compositeur (elle entre dans la clé de programme). En
   * session XR : rendu direct vers une autre cible, donc aucune précompilation (le rendu de
   * référence s'applique, il compile à la première image comme avant).
   */
  private _aerialCompileContext(): AerialCompileContext | undefined {
    if (this.renderer.xr.isPresenting) return undefined;
    const composer = (): EffectComposer | null => this.composer;
    this._compileContext ??= {
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      // Lu à l'usage : c'est la cible où `composer.render()` dessine la scène (RenderPass).
      get renderTarget() {
        return composer()?.readBuffer ?? null;
      },
    };
    return this._compileContext;
  }

  private _updateLOD(): void {
    this.lodUpdateFrame++;
    if (this.lodUpdateFrame % LOD_UPDATE_INTERVAL !== 0) return;
    if (!this.celestialBodies) return;

    const lodCamera = this._getCullingCamera();
    for (const body of Object.values(this.celestialBodies)) {
      if (typeof body.updateLODTextures === 'function' && body.group) {
        // fire-and-forget; CelestialObject guards concurrent calls with _lodPending
        void body.updateLODTextures(
          lodCamera,
          LOD_MAX_NORMALIZED_DISTANCE,
          LOD_NORMALIZED_DISTANCE_THRESHOLD
        );
      }
    }
  }

  /**
   * Caméra à utiliser pour culling/LOD : la caméra XR fusionnée (deux yeux) pendant une session
   * casque, sinon la caméra desktop. `renderer.xr.getCamera()` ne doit être appelée qu'en session
   * (WebXRManager n'a pas encore de pose valide sinon).
   */
  private _getCullingCamera(): THREE.PerspectiveCamera {
    return this.renderer.xr.isPresenting
      ? this.renderer.xr.getCamera()
      : this.camera;
  }

  /**
   * Sous un ciel de jour, les étoiles s'effacent (`core/atmosphereScattering.ts`) : le champ
   * procédural ET la Voie lactée du fond. Le corps dont l'air entoure la caméra répond ; hors
   * de toute atmosphère, rien ne change.
   */
  private _fadeStarsUnderDaylight(): void {
    let visibility = 1;
    for (const sky of ATTACHED_SKIES)
      visibility = Math.min(
        visibility,
        sky.starVisibilityFrom(this.camera.position)
      );
    if (visibility === this._starVisibility) return;
    this._starVisibility = visibility;
    this.starfield?.setVisibility(visibility);
    this.scene.backgroundIntensity =
      RENDER_SETTINGS.backgroundIntensity * visibility;
  }

  private _starVisibility = 1;

  private renderOverride: ((delta: number) => void) | null = null;

  /**
   * Remplace le rendu de la scène solaire par `render` (ou le rend, avec `null`) : une seule boucle,
   * un seul renderer. La simulation est figée tant qu'il est posé ; l'appelant reste propriétaire
   * de ce qu'il dessine et doit retirer son rendu avant de se libérer.
   */
  setRenderOverride(render: ((delta: number) => void) | null): void {
    this.renderOverride = render;
  }

  private _render(): void {
    // Recentre le champ d'étoiles sur la caméra (décor à l'infini, cf. Starfield).
    this.starfield?.followCamera(this.camera.position);
    if (this.orbitalMechanics)
      this.starfield?.setDate(this.orbitalMechanics.simulationDate);
    this._fadeStarsUnderDaylight();
    // En session XR : rendu direct obligatoire, l'EffectComposer (bloom) n'a pas de chemin
    // stéréo/multiview dans cette version de Three.js. Sinon, le composer prend le relais
    // quand il est actif.
    if (this.renderer.xr.isPresenting)
      this.renderer.render(this.scene, this.camera);
    else if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /** Enregistre un callback exécuté en fin de chaque frame. Retourne une fonction de retrait. */
  onFrame(cb: () => void): () => void {
    this._frameCallbacks.add(cb);
    return () => this._frameCallbacks.delete(cb);
  }

  addUpdatable(obj: IUpdatable): void {
    if (typeof obj.update !== 'function') return;
    this.updatables.add(obj);
    this._updatablesDirty = true;
  }

  removeUpdatable(obj: IUpdatable): void {
    this.updatables.delete(obj);
    this._updatablesDirty = true;
  }

  togglePause(): boolean {
    this.isPaused = !this.isPaused;
    return this.isPaused;
  }

  /** Force l'état de pause (utilisé quand une action externe fige la simulation). */
  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  setOrbitalMechanics(om: OrbitalMechanics): void {
    this.orbitalMechanics = om;
  }

  getOrbitalMechanics(): OrbitalMechanics | null {
    return this.orbitalMechanics;
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.updatables.clear();
    this._updatablesList = [];
    this._frameCallbacks.clear();
    this.orbitalMechanics = null;
    this.fpsCounter.dispose();
    this.isRunning = false;
    Logger.warn('[AnimationSystem] Disposed');
  }
}
