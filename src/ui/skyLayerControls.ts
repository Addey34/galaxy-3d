/**
 * LES COMMANDES DES COUCHES DU CIEL, chargées au premier geste (lot 36, 2026-12-31) : `skyLayerToggles` ne garde au démarrage que
 * les cases et les boutons. Chaque couche, chaque fiche et chaque vue reste chargée à sa propre première activation.
 */
import type { Starfield } from '@/components/celestial/Starfield';
import { onLocaleChange, t } from '@/i18n';
import type { DeepSkyFile } from '@/core/deepsky';
import type { ConstellationNames } from './constellationNames';
import type { DeepSkyCard } from './deepSkyCard';
import type { DeepSkyLayer } from './deepSkyLayer';
import type { DeepSpaceView } from './deepSpaceView';
import type { ExoplanetCard } from './exoplanetCard';
import type { MeteorLayer } from './meteorLayer';
import type { NeighbourCard } from './neighbourCard';
import type { NeighbourLayer } from './neighbourLayer';
import type { SkyLayerEnvironment } from './skyLayerToggles';
import type { StellarView } from './stellarView';

export type SkyLayerControls = ReturnType<typeof createSkyLayerControls>;

export function createSkyLayerControls(
  starfield: Starfield,
  environment: SkyLayerEnvironment
) {
  // La fiche n'existe pas au démarrage : elle se charge à la première activation de la couche.
  let card: Promise<ExoplanetCard> | null = null;
  let wanted = false;
  let names: Promise<ConstellationNames | null> | null = null;
  let deep: Promise<DeepSkyLayer | null> | null = null;
  let deepCard: Promise<DeepSkyCard | null> | null = null;
  let neighbours: Promise<NeighbourLayer | null> | null = null;
  let neighbourCard: Promise<NeighbourCard | null> | null = null;
  // La vue 3D du voisinage solaire : chargée au premier appel, jamais au démarrage.
  let stellar: Promise<StellarView | null> | null = null;
  const openStellar = (
    focus?: string,
    fromAddress = false,
    visit = false,
    direct = false
  ): void => {
    const host = environment.stellar;
    if (!host) return;
    void (stellar ??= import('./stellarView').then((m) =>
      m.setupStellarView({
        ...host,
        // Bascule d'échelle (GAL-UNIVERSE-CONTINUITY-001) : l'adresse est écrite, la vue cible la lit.
        switchTo: () => openDeepSpace(undefined, true),
        coordinator: environment.coordinator,
        simulationDate: environment.simulationDate,
      })
    )).then((view) => {
      if (view) view.open(focus, fromAddress, visit, direct);
      else {
        stellar = null;
        // Une adresse qui demandait la vue : on dit pourquoi elle ne s'ouvre pas et on la retire.
        if (fromAddress)
          void import('./stellarView').then((m) => m.abandonStellarAddress());
      }
    });
  };
  // L'espace profond (GAL-UNIVERSE-EXPANSION-001) : chargé au premier appel, jamais au démarrage. Le catalogue du
  // ciel profond déjà lu par la couche n'est pas relu ; au retour (« Voir dans le ciel »), la fiche du même objet
  // s'ouvre, recentrée, quand la couche est allumée.
  let deepSkyFile: DeepSkyFile | null = null;
  let deepSpace: Promise<DeepSpaceView | null> | null = null;
  let deepSkyWanted = false;
  const openDeepSpace = (
    focus?: string,
    fromAddress = false,
    visit = false
  ): void => {
    const host = environment.stellar;
    if (!host) return;
    void (deepSpace ??= import('./deepSpaceView').then((m) =>
      m.setupDeepSpaceView({
        animation: host.animation,
        renderer: host.renderer,
        coordinator: environment.coordinator,
        switchTo: () => openStellar(undefined, true, false, true),
        deepSky: () => deepSkyFile,
        onReturnToSky: (designation) => {
          if (!deepSkyWanted) return;
          void deepCard?.then((c) => {
            const object = deepSkyFile?.objects.find(
              (o) => o[0] === designation
            );
            if (c && object) c.open(object);
          });
        },
      })
    )).then((view) => {
      if (view) view.open(focus, fromAddress, visit);
      else {
        deepSpace = null;
        if (fromAddress)
          void import('./deepSpaceView').then((m) =>
            m.abandonDeepSpaceAddress()
          );
      }
    });
  };
  // L'exploration d'un système choisi dans le CIEL (GAL-UNIVERSE-007) : l'enveloppe se charge au premier
  // « Explorer ce système » ou pour une adresse `view=system`, jamais au démarrage.
  let systemView: Promise<import('./systemView').SystemView> | null = null;
  const openSystem = (
    host: string,
    fromAddress = false,
    planet?: string
  ): void => {
    const stellarHost = environment.stellar;
    if (!stellarHost) return;
    void (systemView ??= import('./systemView').then((m) =>
      m.setupSystemView({
        animation: stellarHost.animation,
        renderer: stellarHost.renderer,
        coordinator: environment.coordinator,
        skyArchive: () => {
          const hosts = starfield.exoplanetHosts;
          return hosts
            ? { systems: hosts.systems, retrieved: hosts.retrieved }
            : null;
        },
        // Le retour rend l'observation d'origine : la fiche du même système, recentrée, si la couche est allumée.
        onReturn: (name) => {
          if (!wanted) return;
          void card?.then((c) => {
            const system = starfield.exoplanetHosts?.systems.find(
              (s) => s[0] === name
            );
            if (system) c.open(system);
          });
        },
      })
    ))
      .then((view) => view.open(host, fromAddress, planet))
      .catch(() => {
        systemView = null;
      });
  };
  let meteors: Promise<MeteorLayer | null> | null = null;
  // Les pluies de météores : la case dit combien de pluies sont actives à la date de la scène.
  // (Il y en a toujours au moins une, gardé par `core/meteors.test.ts` : pas d'état « aucune ».)
  let meteorTimer = 0;
  const meteorStatus = document.createElement('p');
  meteorStatus.id = 'meteors-status';
  meteorStatus.className = 'settings-hint';
  meteorStatus.hidden = true;
  document.getElementById('meteors-toggle-wrapper')?.after(meteorStatus);
  let meteorLayer: MeteorLayer | null = null;
  let meteorOn = false;
  const showMeteorStatus = (layer: MeteorLayer | null, on: boolean): void => {
    meteorLayer = layer;
    meteorOn = on;
    const count = layer?.activeCount() ?? 0;
    const text =
      on && count > 0
        ? t('settings.meteors.active', { count: String(count) })
        : '';
    if (meteorStatus.textContent !== text) meteorStatus.textContent = text;
    meteorStatus.hidden = text === '';
  };
  onLocaleChange(() => showMeteorStatus(meteorLayer, meteorOn));
  return {
    constellations(on: boolean): void {
      starfield.setConstellationsVisible(on);
      // Les noms se chargent à la première activation des figures, pas au démarrage.
      void (names ??= import('./constellationNames').then((m) =>
        m.setupConstellationNames({ starfield, ...environment })
      )).then((n) => n?.setActive(on));
    },
    exoplanets(on: boolean): void {
      starfield.setExoplanetsVisible(on);
      wanted = on;
      if (on && !card) {
        card = import('./exoplanetCard').then((m) =>
          m.setupExoplanetCard({
            starfield,
            ...environment,
            onExplore: environment.stellar
              ? (system, planet) => openSystem(system[0], false, planet)
              : undefined,
          })
        );
      }
      void card?.then((c) => c.setActive(wanted));
    },
    deepsky(on: boolean): void {
      deepSkyWanted = on;
      // Fichier et repères n'existent pas au démarrage : ils se chargent à la première activation.
      if (on || deep)
        void (deep ??= import('./deepSkyLayer').then((m) =>
          m.setupDeepSkyLayer({ starfield, ...environment })
        )).then((l) => {
          l?.setActive(on);
          deepSkyWanted = on;
          if (l) deepSkyFile = l.file;
          // La fiche d'un objet se charge avec la couche, à sa première activation.
          if (l && on && !deepCard)
            deepCard = import('./deepSkyCard').then((m) =>
              m.setupDeepSkyCard({
                markers: l.markers,
                file: l.file,
                ...environment,
                onOpenSpace: environment.stellar
                  ? (designation) => openDeepSpace(designation)
                  : undefined,
              })
            );
          void deepCard?.then((c) => c?.setActive(on));
        });
    },
    neighbours(on: boolean): void {
      // Fichier et repères n'existent pas au démarrage : ils se chargent à la première activation.
      if (on || neighbours)
        void (neighbours ??= import('./neighbourLayer').then((m) =>
          m.setupNeighbourLayer({ starfield, ...environment })
        )).then((l) => {
          l?.setActive(on);
          // La fiche d'une étoile se charge avec la couche, à sa première activation.
          if (l && on && !neighbourCard)
            neighbourCard = import('./neighbourCard').then((m) =>
              m.setupNeighbourCard({
                markers: l.markers,
                file: l.file,
                ...environment,
                openStellar: environment.stellar ? openStellar : undefined,
              })
            );
          void neighbourCard?.then((c) => c?.setActive(on));
        });
    },
    meteors(on: boolean): void {
      window.clearInterval(meteorTimer);
      if (on || meteors)
        void (meteors ??= import('./meteorLayer').then((m) =>
          m.setupMeteorLayer({ starfield, ...environment })
        )).then((l) => {
          if (!l) {
            // Le fichier est illisible : la case se décoche au lieu de promettre une couche.
            meteors = null;
            const box = document.getElementById(
              'meteors-toggle'
            ) as HTMLInputElement | null;
            if (box) box.checked = false;
            return;
          }
          l.setActive(on);
          showMeteorStatus(l, on);
          if (on && l)
            meteorTimer = window.setInterval(
              () => showMeteorStatus(l, true),
              1000
            );
        });
      else showMeteorStatus(null, false);
    },
    openStellar,
    openDeepSpace,
    openFromAddress(): void {
      if (!environment.stellar) return;
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'neighbourhood') openStellar(undefined, true);
      // Un système choisi dans le ciel (`view=system&host=`, GAL-UNIVERSE-007).
      else if (view === 'system') openSystem(params.get('host') ?? '', true);
      // L'espace profond (`view=deepspace`, GAL-UNIVERSE-EXPANSION-001) : objet, niveau et étape se lisent dans le morceau.
      else if (view === 'deepspace') openDeepSpace(undefined, true);
    },
  };
}
