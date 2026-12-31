import { heavyAssetUrl, STARTUP_MANIFEST_PATH } from '@/config/assetOrigin';
import CelestialObjectFactory from './components/celestial/CelestialObjectFactory';
import { AnimationSystem } from './components/systems/AnimationSystem';
import { CameraSystem } from './components/systems/CameraSystem';
import { LightingSystem } from './components/systems/LightingSystem';
import { SceneSystem } from './components/systems/SceneSystem';
import type { CelestialBodies } from './components/systems/SceneSystem';
import { TextureSystem } from './components/systems/TextureSystem';
import type { TextureSystemConfig } from './components/systems/TextureSystem';
import { SimulationClock } from './core/SimulationClock';
import { EphemerisService } from './core/EphemerisService';
import { OrbitalElementsService } from './core/OrbitalElementsService';
import { OrbitalMechanics } from './core/OrbitalMechanics';
import { openPathDates } from './core/orbitPath';
import type { EphemerisWindows } from './core/OrbitalMechanics';
import { HorizonsEphemerisService } from './core/HorizonsEphemerisService';
import { FallbackPreciseEphemerisProvider } from './core/PreciseEphemerisProvider';
import { SpkKernelWorkerClient } from './core/SpkKernelWorkerClient';
import { SpkWorkerEphemerisProvider } from './core/SpkWorkerEphemerisProvider';
import { APP_SETTINGS, SPK_SETTINGS, TEXTURE_SETTINGS } from './config/engine';
import { CELESTIAL_CONFIG } from './config/bodies';
import { bodyDynamics } from './config/gravity';
import { allBodies, flattenBodies, forEachBody } from './config/catalog';
import type { JoinedWorlds } from './config/lateWorlds';
import { attachScene, earlyEphemerides } from './config/worldsOnDemand';
import { orbitLineShownByDefault } from './core/orbitLineDefaults';
import type { CelestialBodyConfig } from './types';
import { t } from './i18n';
import Logger from './utils/Logger';
import {
  createRenderScaleController,
  resolveRenderScaleMode,
} from './core/renderScale';
import { readQualityMode } from './core/qualityTier';

type ProgressCallback = (percent: number, message: string) => void;

/**
 * Période de révolution de chaque corps dont la ligne d'orbite est TRACÉE.
 *
 * C'est ce que coûte une ligne en octets d'éphéméride : `orbitPath` échantillonne une période
 * ENTIÈRE centrée sur la date. Jusqu'au 2026-10-04 la demande portait sur TOUS les corps, la
 * visibilité d'une ligne n'étant décidée qu'ensuite, dans la scène : Halley coûtait 333 Ko au
 * démarrage pour une ligne masquée par défaut. Avec 23 cibles de missions de plus, la première vue
 * du 2015-06-15 demandait 2 037 696 octets pour un budget de 1 800 000. On ne demande désormais
 * que les lignes tracées ; une ligne allumée plus tard fait venir sa période à ce moment-là
 * (`_queueOrbitLine`).
 */
function orbitLinesByBody(
  shown: (name: string, kind: CelestialBodyConfig['kind']) => boolean
) {
  const orbitPeriodDays: Record<string, number> = {};
  const spans: Record<string, { from: Date; to: Date }> = {};
  for (const [name, cfg] of flattenBodies(CELESTIAL_CONFIG)) {
    if (!shown(name, cfg.kind)) continue;
    const period = cfg.realData?.orbitPeriodDays;
    if (period !== undefined && period > 0) orbitPeriodDays[name] = period;
    // Une orbite ouverte n'a pas d'année : c'est tout son trajet qui est tracé.
    const path = openPathDates(cfg, 2);
    if (path) spans[name] = { from: path[0]!, to: path[1]! };
  }
  return { orbitPeriodDays, spans };
}

/** Au démarrage, avant que la scène existe : la règle par défaut, et rien d'autre. */
const shownAtBoot = (_name: string, kind: CelestialBodyConfig['kind']) =>
  orbitLineShownByDefault(kind);

function reportProgress(
  progressCallback: ProgressCallback,
  start: number,
  end: number,
  fraction: number,
  message: string
): void {
  const bounded = Math.min(1, Math.max(0, fraction));
  progressCallback(start + (end - start) * bounded, message);
}

/** Surface publique renvoyée par `init()` : ce que la couche UI (MainSolarSystemApp) pilote. */
export interface PublicAPI {
  sceneSystem: SceneSystem;
  animationSystem: AnimationSystem;
  cameraSystem: CameraSystem;
  orbitalMechanics: OrbitalMechanics;
  horizonsEphemeris: HorizonsEphemerisService;
  textureSystem: TextureSystem;
  cleanup: () => void;
}

/**
 * Façade de l'application : orchestre l'initialisation de tous les systèmes dans l'ordre
 * (textures → scène → lumières → corps → caméra → astronomie → boucle de rendu), en
 * remontant la progression via un callback, puis expose une `PublicAPI` à l'UI.
 */
export class SolarSystemApp {
  // bodyCache évite de recréer les CelestialObject si init() était appelé deux fois
  // (guard initialized) ou si _getCelestialBodies() est appelé en interne plusieurs fois.
  private bodyCache: CelestialBodies | null = null;
  private initialized = false;

  private readonly systems = {
    texture: null as TextureSystem | null,
    scene: null as SceneSystem | null,
    lighting: new LightingSystem(),
    camera: new CameraSystem(),
    animation: new AnimationSystem(APP_SETTINGS.performance.targetFPS),
  };

  // Conservés pour le callback de recomputation des orbites
  private _orbitalMechanics: OrbitalMechanics | null = null;
  private _ephemerisService: EphemerisService | null = null;
  private _horizonsEphemeris: HorizonsEphemerisService | null = null;
  private _spkProvider: SpkWorkerEphemerisProvider | null = null;

  /**
   * Date à laquelle la scène doit DÉMARRER, quand l'adresse en demande une.
   *
   * La couche de composition la lit (`core/permalink.requestedSceneDate`) et la passe : cette
   * façade ne touche pas au DOM. Sans elle, une page d'éclipse ou un lien daté chargeait la
   * fenêtre d'éphéméride d'aujourd'hui, puis celle de la date demandée, la seconde arrivant
   * pendant la première image (8,4 s mesurées avant correction).
   */
  private _startDate: Date | null = null;

  async init(
    progressCallback: ProgressCallback,
    startDate: Date | null = null
  ): Promise<PublicAPI> {
    this._startDate = startDate;
    if (this.initialized) {
      Logger.warn('[SolarSystemApp] init() called twice — ignored.');
      return this._publicAPI();
    }
    try {
      Logger.group('SolarSystemApp Init');
      progressCallback(5, t('loader.core'));
      await this._loadResources(progressCallback);
      await this._initCoreSystems(progressCallback);

      progressCallback(65, t('loader.bodies'));
      const bodies = await this._getCelestialBodies(progressCallback);

      this._finalizeSetup(bodies, progressCallback);
      this.initialized = true;

      Logger.success('Solar System successfully initialized ✅');
      Logger.groupEnd();
      return this._publicAPI();
    } catch (error) {
      Logger.error('❌ SolarSystemApp failed to initialize:', error);
      this.dispose();
      throw error;
    }
  }

  private async _loadResources(
    progressCallback: ProgressCallback
  ): Promise<void> {
    const config: TextureSystemConfig = {
      basePath: TEXTURE_SETTINGS.basePath,
      defaultSettings: TEXTURE_SETTINGS.defaultSettings,
      bodies: CELESTIAL_CONFIG.bodies,
      performance: APP_SETTINGS.performance,
    };
    this.systems.texture = TextureSystem.getInstance(config);
    // Le manifeste du DÉMARRAGE : les mondes tardifs apportent leurs propres lignes (`config/lateWorlds.ts`).
    const manifestUrl = heavyAssetUrl(STARTUP_MANIFEST_PATH);
    let textureProgress = 0;
    let ephemeridesReady = false;
    let lastTextureMessage = t('loader.core');
    const reportResourceProgress = (message = lastTextureMessage): void => {
      const combined = textureProgress * 0.75 + (ephemeridesReady ? 0.25 : 0);
      reportProgress(progressCallback, 8, 45, combined, message);
    };

    const texturePromise = this.systems.texture.preloadCriticalTextures(
      (percent, msg) => {
        textureProgress = percent;
        lastTextureMessage = msg;
        reportResourceProgress(msg);
      }
    );
    // Les masses du catalogue disent au service autour de quoi chaque fichier est centre :
    // il en a besoin pour interpoler par la dynamique les satellites que son pas
    // d'echantillonnage ne resout pas (cf. HorizonsEphemerisService).
    //
    // Et depuis le lot 17, ce que la SCÈNE demande : le loader n'attend plus les 38,4 Mo de
    // deux siècles de trajectoires, mais les octets de la première vue — la position de
    // chaque corps à cette date, et la période entière de ceux dont une ligne d'orbite sera
    // tracée. Mesuré en production : 45,81 Mo et 15,3 s de démarrage, dont 77,5 % pour les
    // seules éphémérides ; la première vue en demande 1,47 %.
    const horizonsPromise = HorizonsEphemerisService.load(
      manifestUrl,
      bodyDynamics(CELESTIAL_CONFIG),
      {
        scene: {
          date: this._startDate ?? new Date(),
          ...orbitLinesByBody(shownAtBoot),
        },
        filesFrom: '..',
        joined: earlyEphemerides(),
      }
    ).then((horizons) => {
      ephemeridesReady = true;
      reportResourceProgress(t('loader.ephemerides'));
      return horizons;
    });

    this._startOptionalSpk();

    const [, horizons] = await Promise.all([texturePromise, horizonsPromise]);
    this._horizonsEphemeris = horizons;
  }

  /**
   * Le contrat que l'horloge interroge avant d'avancer (cf. `EphemerisWindows`). Cette couche
   * est la seule à connaître à la fois le service et le catalogue : le moteur de mouvement
   * ignore d'où viennent les octets, et le service ignore quelles lignes sont tracées.
   */
  private _ephemerisWindows(): EphemerisWindows {
    const service = this._horizonsEphemeris!;
    // Relues À CHAQUE demande : l'ensemble des lignes tracées change quand le tableau change.
    const shownLines = () =>
      orbitLinesByBody((name) => this.systems.scene!.isOrbitLineShown(name));
    const request = (
      date: Date,
      leadDays: number,
      lines: boolean
    ): Parameters<typeof service.hasCoverageFor>[0] => ({
      date,
      leadDays,
      ...(lines ? shownLines() : {}),
    });
    return {
      ready: (date, leadDays, lines) =>
        service.hasCoverageFor(request(date, leadDays, lines)),
      ensure: async (date, leadDays, lines) => {
        await service.ensureCoverage(request(date, leadDays, lines));
      },
    };
  }

  private _startOptionalSpk(): void {
    if (!SPK_SETTINGS.url) return;
    const provider = new SpkWorkerEphemerisProvider(
      new SpkKernelWorkerClient(),
      SPK_SETTINGS.bodyIds
    );
    this._spkProvider = provider;
    void provider
      .loadUrl(SPK_SETTINGS.url)
      .then(() => Logger.success('[SolarSystemApp] SPK provider ready'))
      .catch((error) => {
        Logger.warn(
          '[SolarSystemApp] SPK unavailable; keeping Horizons',
          error
        );
        provider.dispose();
        if (this._spkProvider === provider) this._spkProvider = null;
      });
  }
  private async _initCoreSystems(
    progressCallback: ProgressCallback
  ): Promise<void> {
    progressCallback(45, t('loader.scene'));
    this.systems.scene = new SceneSystem(
      CELESTIAL_CONFIG,
      this.systems.texture!
    );
    await this.systems.scene.init();
    // Le renderer existe désormais : le TextureSystem peut uploader les textures LOD au
    // GPU dès leur décodage (hors boucle de rendu), évitant les pics de frame-time.
    this.systems.texture!.setRenderer(this.systems.scene.renderer);
    this._startRenderScaleGovernor();

    progressCallback(60, t('loader.lighting'));
    this.systems.lighting.setup(this.systems.scene.scene);
    progressCallback(65, t('loader.lighting'));
  }

  /**
   * Résolution adaptative (`core/renderScale`, GAL-MOBILE-RESILIENCE-001). Seulement en mode de qualité `auto` :
   * le choix explicite de l'utilisateur est respecté. `?render-scale=off|0.75|0.5` fixe le comportement (A/B).
   */
  private _startRenderScaleGovernor(): void {
    const scene = this.systems.scene!;
    const mode = resolveRenderScaleMode(
      window.location.search,
      navigator.webdriver === true
    );
    if (mode.kind === 'off') return;
    if (mode.kind === 'fixed') {
      scene.setRenderScale(mode.scale);
      return;
    }
    const renderer = scene.renderer;
    const controller = createRenderScaleController({
      isAuto: () => readQualityMode() === 'auto',
      isXR: () => renderer.xr.isPresenting,
      current: () => scene.getRenderScale(),
      apply: (scale) => scene.setRenderScale(scale),
    });
    this.systems.animation.setFrameObserver(controller.frame);
  }

  private _factory(): CelestialObjectFactory {
    return new CelestialObjectFactory(
      this.systems.texture!,
      CELESTIAL_CONFIG,
      this.systems.animation
    );
  }

  /**
   * FAIT ENTRER DANS LA SCÈNE des mondes que le catalogue vient de recevoir (`config/worldsOnDemand.ts`). Rend la main quand ils sont à
   * leur place : construits, dans le groupe de leur parent, avec les positions de cette date. La table des corps est partagée par la
   * caméra, l'animation et la mécanique : les y poser suffit à ce que chacune les voie.
   */
  private async _addWorlds({
    names,
    ephemerides,
  }: JoinedWorlds): Promise<void> {
    const om = this._orbitalMechanics!;
    const scene = this.systems.scene!;
    const horizons = this._horizonsEphemeris!;
    const bodies = this.bodyCache!;
    const wanted = new Set(names);
    const entries = allBodies(CELESTIAL_CONFIG).filter(({ name }) =>
      wanted.has(name)
    );
    horizons.join(ephemerides, bodyDynamics(CELESTIAL_CONFIG));
    const covered = horizons.ensureCoverage({ date: om.simulationDate });

    const factory = this._factory();
    const built: CelestialBodies = {};
    for (const { name, config: cfg, parentName } of entries) {
      this.systems.texture!.adoptBody(name, cfg);
      await factory.create(name, cfg, parentName, built);
    }
    await covered;
    Object.assign(bodies, built);
    // D'un seul tenant : une image dessinée au milieu montrerait un monde posé sur son parent.
    for (const entry of entries) {
      const { name, config: cfg, parentName } = entry;
      om.adoptBody(entry);
      scene.addBody(
        name,
        cfg,
        parentName ? (bodies[parentName]?.group ?? null) : null
      );
      scene.setBodyOrbitVisible(name, orbitLineShownByDefault(cfg.kind));
      bodies[name]?.setScaleMorph(om.scaleMorph);
    }
    om.placeBodies(wanted);
  }

  private async _getCelestialBodies(
    progressCallback: ProgressCallback
  ): Promise<CelestialBodies> {
    if (this.bodyCache) return this.bodyCache;
    this.bodyCache = await this._factory().createAll((percent, msg) => {
      reportProgress(progressCallback, 65, 82, percent, msg);
    });
    return this.bodyCache;
  }

  private _finalizeSetup(
    bodies: CelestialBodies,
    progressCallback: ProgressCallback
  ): void {
    progressCallback(84, t('loader.finalize'));

    this.systems.scene!.setupCelestialBodies(bodies);
    progressCallback(87, t('loader.finalize'));

    this.systems.camera.init(
      this.systems.scene!.camera,
      this.systems.scene!.renderer,
      bodies
    );
    progressCallback(90, t('loader.finalize'));

    this.systems.animation.init({
      scene: this.systems.scene!.scene,
      camera: this.systems.scene!.camera,
      renderer: this.systems.scene!.renderer,
      composer: this.systems.scene!.composer,
      starfield: this.systems.scene!.starfield,
      cameraSystem: this.systems.camera,
      celestialBodies: bodies,
      onAdaptiveExposure: (multiplier) =>
        this.systems.scene!.setAdaptiveExposure(multiplier),
    });
    progressCallback(93, t('loader.finalize'));

    // Créer les systèmes astronomiques
    this._ephemerisService = new EphemerisService();
    const clock = new SimulationClock();
    // L'horloge part à la date demandée par l'adresse, et pas à aujourd'hui : c'est la même
    // date que celle dont les éphémérides ont été chargées quelques secondes plus tôt, donc
    // la première image est déjà la bonne et aucun saut n'a lieu.
    //
    // Honnêteté sur cette ligne : la suite e2e ne la distingue PAS, et c'est mesuré (la
    // retirer laisse le scénario vert). La raison est que `ui/permalink` applique la date
    // dans la même tâche que ce démarrage, avant la première image, donc la fenêtre déjà
    // chargée suffit. Ce qu'elle apporte est le DÉTERMINISME : sans elle, tout dépend de cette
    // course, et une image rendue avant l'application de l'adresse verrait la scène à
    // aujourd'hui avec les octets de la date demandée — donc des positions de repli, une
    // ligne d'orbite épissée, et une seconde fenêtre chargée pour rien.
    if (this._startDate)
      clock.addDays(
        (this._startDate.getTime() - clock.date.getTime()) / 86_400_000
      );
    this._orbitalMechanics = new OrbitalMechanics(
      clock,
      this._ephemerisService,
      new OrbitalElementsService(),
      this._spkProvider
        ? new FallbackPreciseEphemerisProvider(
            this._spkProvider,
            this._horizonsEphemeris!
          )
        : this._horizonsEphemeris!,
      CELESTIAL_CONFIG,
      bodies
    );

    this._orbitalMechanics.setEphemerisWindows(this._ephemerisWindows());

    // Transition animée Éduc↔Explo : la taille visuelle de chaque corps morphe avec sa
    // position. Les lignes éducatives sont masquées dès que l'Exploration devient active.
    this._orbitalMechanics.onOrbitsChanged = () => {
      this._recomputeOrbits();
      this.systems.scene?.setOrbitLinesVisible(true);
      // Les orbites restent disponibles dans les deux modes ; le panneau Paramètres
      // permet de réduire la densité sans imposer une règle liée au mode d’échelle.
    };
    this._orbitalMechanics.onScaleMorph = (p) => {
      forEachBody(CELESTIAL_CONFIG, ({ name, config: cfg }) => {
        if (cfg.kind === 'skybox') return;
        this.bodyCache?.[name]?.setScaleMorph(p);
      });
    };
    // Le paramètre `active` est IGNORÉ VOLONTAIREMENT : on masque au début du morph comme à
    // sa fin. Réafficher ici paraîtrait la correction évidente et serait une régression — à
    // cet instant les lignes décrivent encore la géométrie de l'ANCIEN mode, et on les
    // montrerait une frame aux positions du nouveau. Le réaffichage appartient à
    // `onOrbitsChanged` ci-dessus, qui recalcule AVANT de montrer.
    //
    // Ce qui rend l'ensemble correct est donc un ORDRE, pas une valeur, et cet ordre est tenu
    // par `src/core/OrbitalMechanics.test.ts` (« fin de transition éduc↔explo »). L'inverser
    // ferait disparaître les lignes d'orbite pour de bon après un changement de mode, sans
    // erreur nulle part.
    this._orbitalMechanics.onMorphPhase = () => {
      this.systems.scene?.setOrbitLinesVisible(false);
    };
    // Un corps suivi qui SAUTE le long de son orbite (premier calcul, saut de date) garde la
    // face que la caméra en voyait (ligne 45.9, `CameraSystem.realignAfterPositionJump`).
    this._orbitalMechanics.onPositionsJumped(() =>
      this.systems.camera.realignAfterPositionJump()
    );
    this.systems.animation.setOrbitalMechanics(this._orbitalMechanics);

    // Positionner les planètes sur leurs positions réelles avant le premier rendu
    this._orbitalMechanics.syncAnglesFromEphemeris(
      this._orbitalMechanics.simulationDate
    );
    forEachBody(CELESTIAL_CONFIG, ({ name, config: cfg }) => {
      if (cfg.kind !== 'skybox') bodies[name]?.setScaleMode('educ');
      // Les lignes tracées au départ sont celles dont la période a été demandée : la règle par
      // défaut. Le tableau « Dans la scène » l'applique à son tour, sans contradiction.
      if (cfg.kind !== 'skybox' && cfg.kind !== 'star')
        this.systems.scene?.setBodyOrbitVisible(
          name,
          orbitLineShownByDefault(cfg.kind)
        );
    });
    this.systems.scene?.onOrbitLineShown((name) => this._queueOrbitLine(name));
    this._recomputeOrbits();
    // Synchronise _orbitsGloballyVisible avec l'état réel des lignes (educ au démarrage).
    // Sans cet appel, le flag reste false alors que les lignes THREE.Line sont visibles
    // par défaut, ce qui casse le toggle master OFF→ON avant le premier changement de mode.
    this.systems.scene?.setOrbitLinesVisible(true);

    // Les lignes d'orbite s'effacent à l'approche du corps qu'elles décrivent : de près, le
    // trait passe DEVANT le globe et se lit comme un globe transparent (cf. core/orbitFade).
    // Par frame et non au ciblage : la pose de caméra bouge en continu — molette, contrôles
    // orbitaux, tween de vol, morph éduc↔explo — et aucun de ces mouvements ne passe par une
    // sélection.
    this.systems.animation.onFrame(() => {
      this.systems.scene?.updateOrbitFade(this._orbitalMechanics!.scaleMode);
    });

    attachScene((worlds) => this._addWorlds(worlds));

    progressCallback(98, t('loader.starting'));
    this.systems.animation.run();
  }

  /**
   * Recalcule le cercle éducatif ou la trajectoire réelle du mode courant.
   *
   * Appelé au démarrage, et par `onOrbitsChanged` — que le moteur n'émet QUE lorsque les
   * octets d'une période entière sont là (cf. `OrbitalMechanics._emitOrbitsChanged`) : une
   * ligne tracée sur une fenêtre trop courte épisserait deux sources.
   */
  private _recomputeOrbits(): void {
    const om = this._orbitalMechanics!;
    const scene = this.systems.scene!;
    const bodies = this.bodyCache!;
    const date = om.simulationDate;
    const mode = om.scaleMode;

    forEachBody(CELESTIAL_CONFIG, ({ name, config: cfg }) => {
      if (cfg.kind === 'skybox') return;
      bodies[name]?.setScaleMode(mode);
      if (cfg.kind === 'star') return;
      // Une ligne masquée n'est ni calculée ni payée : elle le sera quand on l'allumera.
      if (!scene.isOrbitLineShown(name)) return;
      const points = om.computeOrbitPoints(name, cfg, date);
      if (points) scene.setOrbitPoints(name, points);
    });
    scene.applyOrbitPoints();
  }

  /** Lignes allumées dans la même tâche, servies par UNE demande d'octets. */
  private readonly _pendingOrbitLines = new Set<string>();

  /**
   * Une ligne d'orbite vient d'être allumée : faire venir sa période, PUIS la tracer. Les
   * allumages d'une même tâche (une colonne entière du tableau) sont regroupés, pour ne pas
   * émettre une requête par corps.
   */
  private _queueOrbitLine(name: string): void {
    const first = this._pendingOrbitLines.size === 0;
    this._pendingOrbitLines.add(name);
    if (!first) return;
    queueMicrotask(() => void this._flushOrbitLines());
  }

  private async _flushOrbitLines(): Promise<void> {
    const names = [...this._pendingOrbitLines];
    this._pendingOrbitLines.clear();
    const om = this._orbitalMechanics;
    const scene = this.systems.scene;
    if (!om || !scene || !this._horizonsEphemeris) return;
    const wanted = new Set(names);
    const lines = orbitLinesByBody((n) => wanted.has(n));
    if (Object.values(lines).some((l) => Object.keys(l).length > 0))
      await this._horizonsEphemeris.ensureCoverage({
        date: om.simulationDate,
        ...lines,
      });
    const all = flattenBodies(CELESTIAL_CONFIG);
    for (const name of names) {
      const cfg = all.get(name);
      // Éteinte entre-temps : rien à tracer.
      if (!cfg || !scene.isOrbitLineShown(name)) continue;
      const points = om.computeOrbitPoints(name, cfg, om.simulationDate);
      if (points) scene.setOrbitPoints(name, points);
    }
    scene.applyOrbitPoints();
  }

  private _publicAPI(): PublicAPI {
    return {
      sceneSystem: this.systems.scene!,
      animationSystem: this.systems.animation,
      cameraSystem: this.systems.camera,
      orbitalMechanics: this._orbitalMechanics!,
      horizonsEphemeris: this._horizonsEphemeris!,
      textureSystem: this.systems.texture!,
      cleanup: () => this.dispose(),
    };
  }

  dispose(): void {
    this.systems.animation.dispose();
    this.systems.camera.dispose();
    this.systems.lighting.dispose();
    this.systems.scene?.dispose();
    this.systems.texture?.dispose();
    this._spkProvider?.dispose();
    this._spkProvider = null;
    this.bodyCache = null;
    this.initialized = false;
    Logger.success('Cleanup complete.');
  }
}
