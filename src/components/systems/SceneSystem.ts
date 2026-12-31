/**
 * Socle de rendu Three.js : possède la scène, la caméra perspective, le WebGLRenderer
 * et le fond étoilé. Construit aussi la hiérarchie de transformation des corps et les lignes
 * d'orbite disponibles dans les deux modes.
 */
import * as THREE from 'three';
// Chargées dynamiquement dans setupPostProcessing : le bloom est désactivé sur les paliers
// low/medium (la majorité du parc mobile — cf. BOOT_QUALITY_PROFILE), un import statique
// embarquerait ces modules dans le bundle initial pour des appareils qui ne les utilisent
// jamais. Seul le TYPE est importé ici (effacé à la compilation, aucun poids runtime).
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {
  BLOOM_SETTINGS,
  CAMERA_SETTINGS,
  RENDER_SETTINGS,
  currentMaxPixelRatio,
} from '@/config/engine';
import { educRadius } from '@/core/ScaleService';
import type { CelestialBodyConfig, CelestialConfig } from '@/types';
import Logger from '@/utils/Logger';
import { Starfield } from '@/components/celestial/Starfield';
import { createEquirectangularSky } from '@/components/celestial/equirectangularSky';
import type { TextureSystem } from './TextureSystem';
import type CelestialObject from '@/components/celestial/CelestialObject';
import { flattenBodies } from '@/config/catalog';
import { bodyAccentColor, setColorblindEnabled } from '@/ui/bodyAccent';
import { orbitLineOpacity } from '@/core/orbitFade';

/**
 * Opacité d'une ligne d'orbite loin de son corps. `orbitLineOpacity` la module à l'approche ;
 * elle ne vit qu'ici pour que la création du matériau et l'atténuation par frame ne puissent
 * pas diverger — le défaut classique étant de corriger l'une et d'oublier l'autre.
 */
const ORBIT_LINE_BASE_OPACITY = 0.25;

/** Table nom → corps céleste, partagée entre les systèmes. */
export type CelestialBodies = Record<string, CelestialObject>;

export class SceneSystem {
  readonly scene = new THREE.Scene();
  readonly orbitGroups: Record<string, THREE.Group> = {};

  camera!: THREE.PerspectiveCamera;
  renderer!: THREE.WebGLRenderer;
  /** Composer de post-process (bloom) ; null si désactivé (mobile). */
  composer: EffectComposer | null = null;

  /** Champ d'étoiles procédural (points ronds) superposé au fond Voie lactée. */
  private _starfield: Starfield | null = null;

  /**
   * Callbacks optionnels câblés par la couche UI (voir `src/ui/contextRecovery.ts`) : le
   * GPU peut reprendre le contexte WebGL à tout moment (onglet en arrière-plan sur mobile,
   * reset driver, trop de contextes ouverts) — sans `preventDefault()` sur `webglcontextlost`,
   * le navigateur ne tente même pas de le restaurer.
   */
  onContextLost: (() => void) | null = null;
  onContextRestored: (() => void) | null = null;

  /** Champ d'étoiles procédural, pour que la boucle d'animation le suive à la caméra. */
  get starfield(): Starfield | null {
    return this._starfield;
  }

  private readonly _orbitLines = new Map<string, THREE.Line>();
  private readonly _orbitPts = new Map<string, Float32Array>();
  private _orbitsGloballyVisible = false;
  private readonly _orbitHidden = new Set<string>();
  private readonly _orbitShownListeners: ((name: string) => void)[] = [];
  private readonly _bodyHidden = new Set<string>();

  /** Table des corps, conservée pour exposer leurs positions monde (HUD explo). */
  private _celestialBodies: CelestialBodies = {};
  private readonly _tmpWorldPos = new THREE.Vector3();

  private readonly targetObject = new THREE.Object3D();
  private readonly disposeFunctions: Array<() => void> = [];

  constructor(
    private readonly config: CelestialConfig,
    private readonly textureSystem: TextureSystem
  ) {
    this.targetObject.name = 'mainTarget';
    this.scene.add(this.targetObject);
    Logger.info('[SceneSystem] Scene instance created ✅');
  }

  async init(): Promise<this> {
    this.setupCamera();
    this.setupRenderer();
    // Le TextureSystem doit connaître les capacités WebGL avant tout chargement de texture.
    this.textureSystem.setRenderer(this.renderer);
    await this.setupPostProcessing();
    this.setupStarfield();
    this.setupEventListeners();
    return this;
  }

  /**
   * Chaîne de post-process : rendu de base → halo (`GlowPass` : seules les sources
   * DÉCLARÉES rayonnent — Soleil, étoiles, lumières de ville, cf. `glowSelection.ts`) →
   * OutputPass (tone mapping + conversion sRGB en fin de chaîne). Désactivé sur mobile.
   * Modules chargés à la demande (cf. l'import de type en tête de fichier) : les
   * appareils au palier low/medium ne téléchargent jamais le code du halo.
   */
  private async setupPostProcessing(): Promise<void> {
    if (!BLOOM_SETTINGS.enabled) return;

    const [{ EffectComposer }, { RenderPass }, { GlowPass }, { OutputPass }] =
      await Promise.all([
        import('three/examples/jsm/postprocessing/EffectComposer.js'),
        import('three/examples/jsm/postprocessing/RenderPass.js'),
        import('./GlowPass'),
        import('three/examples/jsm/postprocessing/OutputPass.js'),
      ]);

    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    composer.addPass(
      new GlowPass(this.scene, this.camera, {
        strength: BLOOM_SETTINGS.strength,
        radius: BLOOM_SETTINGS.radius,
        levels: BLOOM_SETTINGS.levels,
        threshold: BLOOM_SETTINGS.threshold,
        knee: BLOOM_SETTINGS.knee,
      })
    );
    // OutputPass reprend le tone mapping du renderer : sans lui, EffectComposer
    // shunte le tone mapping/sRGB câblé sur le renderer et l'image sort délavée.
    composer.addPass(new OutputPass());
    composer.setPixelRatio(this.renderer.getPixelRatio());

    this.composer = composer;
  }

  private setupCamera(): void {
    this.camera = new THREE.PerspectiveCamera(
      CAMERA_SETTINGS.fov,
      window.innerWidth / window.innerHeight,
      CAMERA_SETTINGS.educNear,
      CAMERA_SETTINGS.educFar
    );
    this.camera.position.copy(CAMERA_SETTINGS.initialPosition);
    this.camera.lookAt(this.targetObject.position);
  }

  private setupRenderer(): void {
    this.renderer = new THREE.WebGLRenderer({
      antialias: RENDER_SETTINGS.antialias,
      powerPreference: RENDER_SETTINGS.powerPreference,
      preserveDrawingBuffer: RENDER_SETTINGS.preserveDrawingBuffer,
    });
    const pixelRatio = this.effectivePixelRatio();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = RENDER_SETTINGS.shadowMap.enabled;
    this.renderer.shadowMap.type = RENDER_SETTINGS.shadowMap.type;
    this.renderer.toneMapping = RENDER_SETTINGS.toneMapping;
    this.renderer.toneMappingExposure = RENDER_SETTINGS.toneMappingExposure;
    // Coût nul hors session XR (flag dormant) — active la prise en charge WebXR pour
    // ui/webxr.ts. La stéréo passe par renderer.render() direct, pas par l'EffectComposer
    // (bloom) : aucun chemin multiview-aware dans cette version de Three.js.
    this.renderer.xr.enabled = true;
    document.body.appendChild(this.renderer.domElement);
  }

  private setupStarfield(): void {
    // Le fond de ciel passe par le même LOD que les autres textures : le profil mobile
    // et la limite WebGL réelle sont appliqués avant de lancer le chargement.
    const starsName =
      Object.entries(this.config.bodies).find(
        ([, cfg]) => cfg.kind === 'skybox'
      )?.[0] ?? 'stars';
    this.textureSystem
      .getLODTexture(starsName, 'surface', 0)
      .then((tex) => {
        // Un décor à l'infini, insensible aux plans near/far (l'ancienne sphère de rayon
        // 10000 était entièrement au-delà du far Explo : ciel noir en Exploration). Lu
        // directement dans l'image et non posé en `scene.background`, que Three.js convertit
        // en une cubemap de ~512 Mio pour le 8k (cf. `equirectangularSky.ts`).
        tex.colorSpace = THREE.SRGBColorSpace;
        // Aucun réglage d'échantillonnage n'est changé ici : Three.js range ses textures GPU
        // par image ET paramètres, donc un filtre ou une anisotropie posés après le
        // téléversement retéléversaient toute l'image 8k (100 ms). Le ciel choisit son niveau
        // de mipmap lui-même (`equirectangularSky.ts`).
        this.scene.add(createEquirectangularSky(tex));
        // Rehausse la bande galactique (texture source très sombre) ; le cœur le
        // plus brillant nourrit le bloom pour un ciel vivant.
        this.scene.backgroundIntensity = RENDER_SETTINGS.backgroundIntensity;
      })
      .catch((err) =>
        Logger.warn('[SceneSystem] Starfield texture failed', err)
      );

    // Le ciel réel : les étoiles du catalogue HYG (magnitude <= 6,5) par-dessus la Voie lactée
    // de fond, nettes et rondes, indépendantes de la compression JPEG du fond.
    this._starfield = new Starfield();
    this.scene.add(this._starfield.points);
    void this._starfield.load();
  }

  /**
   * Ré-applique À CHAUD les leviers de qualité ajustables sans recréer le renderer : le
   * plafond de pixel ratio (impact #1 sur la fluidité — divise le nombre de pixels rendus).
   * Antialiasing et anisotropie, figés à la création du renderer/des textures, ne changent
   * qu'au prochain chargement (l'UI le signale). Appelé par le sélecteur de qualité.
   */
  /** Échelle de résolution adaptative (`core/renderScale`) : 1 par défaut, jamais sous 0,5. */
  private renderScale = 1;

  /** Le rapport de pixels réellement appliqué : appareil, plafond du palier de qualité, échelle adaptative. */
  private effectivePixelRatio(): number {
    return (
      Math.min(window.devicePixelRatio, currentMaxPixelRatio()) *
      this.renderScale
    );
  }

  /** Change l'échelle de résolution du rendu (tampon seulement : la mise en page et la sélection n'y dépendent pas). */
  setRenderScale(scale: number): void {
    if (scale === this.renderScale) return;
    this.renderScale = scale;
    const pixelRatio = this.effectivePixelRatio();
    this.renderer.setPixelRatio(pixelRatio);
    if (this.composer) this.composer.setPixelRatio(pixelRatio);
  }

  getRenderScale(): number {
    return this.renderScale;
  }

  applyQualityLive(): void {
    const pixelRatio = this.effectivePixelRatio();
    this.renderer.setPixelRatio(pixelRatio);
    if (this.composer) this.composer.setPixelRatio(pixelRatio);
  }

  /** Expose l'exposition du tone mapping — réglage utilisateur (voir ui/renderExposure.ts). */
  setToneMappingExposure(value: number): void {
    this._userExposure = value;
    this._applyExposure();
  }

  /**
   * Facteur d'exposition adaptative au corps suivi (`core/adaptiveExposure.ts`), posé par
   * l'animation. Il MULTIPLIE le réglage de l'utilisateur au lieu de le remplacer : un curseur
   * qui se ferait effacer par la caméra est le défaut que `ui/renderExposure.ts` raconte.
   */
  setAdaptiveExposure(multiplier: number): void {
    this._adaptiveExposure = multiplier;
    this._applyExposure();
  }

  private _userExposure = RENDER_SETTINGS.toneMappingExposure;
  private _adaptiveExposure = 1;

  private _applyExposure(): void {
    this.renderer.toneMappingExposure =
      this._userExposure * this._adaptiveExposure;
  }

  /**
   * Bascule la palette daltonienne (voir `core/colorblindPalette.ts`) et recolore À CHAUD
   * les lignes d'orbite déjà créées (couleur figée au `LineBasicMaterial` de chacune) —
   * les autres consommateurs (labels Explo, palette de corps, fiche d'info) s'abonnent
   * eux-mêmes à `ui/bodyAccent.ts::onAccentChange`.
   */
  setColorblindMode(enabled: boolean): void {
    setColorblindEnabled(enabled);
    const flat = flattenBodies(this.config);
    for (const [name, line] of this._orbitLines) {
      const cfg = flat.get(name);
      const material = line.material as THREE.LineBasicMaterial;
      material.color.setHex(bodyAccentColor(cfg, name));
    }
  }

  private setupEventListeners(): void {
    const onResize = (): void => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      // Ré-applique le plafond de pixel ratio : franchir le seuil mobile (768px)
      // par redimensionnement bascule 2 ↔ 1.5 sans recréer le renderer.
      const pixelRatio = this.effectivePixelRatio();
      this.renderer.setPixelRatio(pixelRatio);
      if (this.composer) {
        this.composer.setSize(window.innerWidth, window.innerHeight);
        this.composer.setPixelRatio(pixelRatio);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    this.disposeFunctions.push(() =>
      window.removeEventListener('resize', onResize)
    );

    const onContextLost = (event: Event): void => {
      // Sans preventDefault(), la perte est définitive : le navigateur ne relance jamais
      // 'webglcontextrestored'. Three.js (r176+) recrée textures/géométries/matériaux à
      // la volée au prochain render() une fois le contexte restauré ; rien d'autre à refaire ici.
      event.preventDefault();
      Logger.warn('[SceneSystem] WebGL context lost');
      this.onContextLost?.();
    };
    const onContextRestored = (): void => {
      Logger.success('[SceneSystem] WebGL context restored');
      this.onContextRestored?.();
    };
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      onContextLost,
      false
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored,
      false
    );
    this.disposeFunctions.push(() => {
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        onContextLost
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
    });
  }

  /**
   * Pose un corps déjà construit dans le groupe de son parent, avec sa ligne d'orbite. Au démarrage pour tout le catalogue, ensuite pour
   * chaque monde qui arrive (`SolarSystemApp.addWorlds`). `null` : le corps n'existe pas.
   */
  addBody(
    name: string,
    config: CelestialBodyConfig,
    parentGroup: THREE.Group | null = null
  ): THREE.Group | null {
    const body = this._celestialBodies[name];
    if (!body) {
      Logger.warn(`[SceneSystem] Body "${name}" not found`);
      return null;
    }

    body.group.updateMatrixWorld(true);
    // Position initiale placeholder — OrbitalMechanics l'écrase au premier frame (educ comme explo).
    // Dérivée de distanceAU (échelle éducatif √-compressée) si disponible, sinon origine.
    const initR =
      config.realData?.distanceAU != null
        ? educRadius(config.realData.distanceAU)
        : 0;
    body.group.position.set(initR, 0, 0);

    const orbitGroup = new THREE.Group();
    orbitGroup.name = `orbit_${name}`;
    orbitGroup.add(body.group);
    this.orbitGroups[name] = orbitGroup;
    // Les orbites éducatives couvrent tous les corps, y compris les planètes naines texturées
    // et les petits corps sans mesh. Elles servent de repère global dans les deux modes.
    orbitGroup.add(this.createOrbitVisual(name, bodyAccentColor(config, name)));
    (parentGroup ?? this.scene).add(orbitGroup);
    return body.group;
  }

  setupCelestialBodies(celestialBodies: CelestialBodies): void {
    this._celestialBodies = celestialBodies;
    const addBody = (
      name: string,
      config: CelestialBodyConfig,
      parentGroup: THREE.Group | null = null
    ): void => {
      const group = this.addBody(name, config, parentGroup);
      if (!group) return;
      for (const [satName, satConfig] of Object.entries(
        config.satellites ?? {}
      ))
        addBody(satName, satConfig, group);
    };

    // L'étoile centrale est la racine ; les planètes vivent dans son groupe (leurs
    // satellites y sont ajoutés par récursion via addBody). La skybox n'est pas un corps.
    const starEntry = Object.entries(this.config.bodies).find(
      ([, cfg]) => cfg.kind === 'star'
    );
    let starGroup: THREE.Group | null = null;
    if (starEntry) {
      addBody(starEntry[0], starEntry[1]);
      starGroup = celestialBodies[starEntry[0]]?.group ?? null;
    }

    // Tous les corps héliocentriques (planètes ET petits corps) vivent dans le groupe de
    // l'étoile ; seules l'étoile (racine) et la skybox sont exclues. Leurs satellites sont
    // ajoutés par récursion via addBody.
    Object.entries(this.config.bodies)
      .filter(([, cfg]) => cfg.kind !== 'star' && cfg.kind !== 'skybox')
      .forEach(([name, config]) => addBody(name, config, starGroup));

    Logger.success('[SceneSystem] Celestial bodies added to scene');
  }

  /**
   * Applique `cb` à chaque corps navigable (hors skybox) avec sa position monde à jour.
   * Le vecteur passé est réutilisé entre les appels — le copier si on veut le conserver.
   */
  forEachBodyWorldPosition(
    cb: (name: string, worldPos: THREE.Vector3) => void
  ): void {
    for (const [name, body] of Object.entries(this._celestialBodies)) {
      if (!body.group || this.config.bodies[name]?.kind === 'skybox') continue;
      if (body.isNowhere()) continue;
      body.group.getWorldPosition(this._tmpWorldPos);
      cb(name, this._tmpWorldPos);
    }
  }

  /** Renvoie l'objet céleste par nom (ou undefined). Accès ciblé pour l'UI. */
  getBody(name: string): CelestialObject | undefined {
    return this._celestialBodies[name];
  }

  /** Tous les corps de la scène, par nom (lu par l'occultation des couches 2D, ligne 45.8). */
  bodyEntries(): [string, CelestialObject][] {
    return Object.entries(this._celestialBodies);
  }

  private createOrbitVisual(bodyName: string, color: number): THREE.Line {
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: ORBIT_LINE_BASE_OPACITY,
      // The orbit must disappear behind opaque celestial surfaces.
      depthTest: true,
      depthWrite: false,
    });
    const line = new THREE.Line(geometry, material);
    line.renderOrder = 3;
    line.frustumCulled = false;
    this._orbitLines.set(bodyName, line);
    return line;
  }

  setOrbitPoints(bodyName: string, points: Float32Array): void {
    this._orbitPts.set(bodyName, points);
  }

  setOrbitLinesVisible(visible: boolean): void {
    this._orbitsGloballyVisible = visible;
    for (const [name, line] of this._orbitLines) {
      line.visible = visible && !this._orbitHidden.has(name);
    }
  }

  setBodyOrbitVisible(name: string, visible: boolean): void {
    const wasHidden = this._orbitHidden.has(name);
    if (visible) this._orbitHidden.delete(name);
    else this._orbitHidden.add(name);
    const line = this._orbitLines.get(name);
    if (line) line.visible = this._orbitsGloballyVisible && visible;
    // Une ligne qui S'ALLUME n'a peut-être pas encore ses points : l'application ne calcule (et
    // ne télécharge) que les lignes tracées. Elle est prévenue ici, et rien n'est émis pour une
    // ligne déjà visible.
    if (visible && wasHidden)
      for (const listener of this._orbitShownListeners) listener(name);
  }

  /** La ligne d'orbite de ce corps est-elle demandée (indépendamment du masquage global) ? */
  isOrbitLineShown(name: string): boolean {
    return !this._orbitHidden.has(name);
  }

  /** Être prévenu quand une ligne d'orbite masquée est rallumée. */
  onOrbitLineShown(listener: (name: string) => void): void {
    this._orbitShownListeners.push(listener);
  }

  /** Noms de tous les corps dotés d'une ligne d'orbite (planètes, naines, lunes, petits corps). */
  orbitBodyNames(): string[] {
    return [...this._orbitLines.keys()];
  }

  /** Affiche/masque un corps individuellement (checkbox « Corps » du tableau Réglages). */
  setBodyVisible(name: string, visible: boolean): void {
    if (visible) this._bodyHidden.delete(name);
    else this._bodyHidden.add(name);
    this._celestialBodies[name]?.setVisible(!this._bodyHidden.has(name));
  }

  /**
   * Atténue chaque ligne d'orbite selon la proximité de la caméra AU CORPS QU'ELLE DÉCRIT.
   *
   * Appelé à chaque frame : la règle dépend de la pose de caméra, qui bouge en continu
   * (tween de ciblage, molette, OrbitControls, morph éduc↔explo). Le coût est une distance et
   * un polynôme par ligne visible, sur quelques dizaines de lignes.
   *
   * La RÈGLE elle-même est dans `core/orbitFade.ts`, pure et testée ; ici on ne fait que la
   * nourrir et écrire le résultat dans le matériau.
   */
  updateOrbitFade(scaleMode: 'educ' | 'explo'): void {
    if (!this._orbitsGloballyVisible) return;
    for (const [name, line] of this._orbitLines) {
      if (!line.visible) continue;
      const body = this._celestialBodies[name];
      if (!body?.group) continue;
      body.group.getWorldPosition(this._tmpWorldPos);
      const material = line.material as THREE.LineBasicMaterial;
      material.opacity = orbitLineOpacity(
        this.camera.position.distanceTo(this._tmpWorldPos),
        body.getFrameRadius(scaleMode),
        ORBIT_LINE_BASE_OPACITY
      );
    }
  }

  applyOrbitPoints(): void {
    for (const [bodyName, line] of this._orbitLines) {
      const points = this._orbitPts.get(bodyName);
      if (!points) continue;
      const previousGeometry = line.geometry;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
      geometry.computeBoundingSphere();
      line.geometry = geometry;
      previousGeometry.dispose();
    }
  }

  dispose(): void {
    Object.values(this._celestialBodies).forEach((body) => body.dispose());
    this._celestialBodies = {};
    Object.values(this.orbitGroups).forEach((group) => {
      group.traverse((child) => {
        if (child instanceof THREE.Line) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      });
    });
    this.disposeFunctions.forEach((fn) => fn());
    this._starfield?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    Logger.warn('[SceneSystem] Disposed');
  }
}
