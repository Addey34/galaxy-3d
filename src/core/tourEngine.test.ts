import { describe, expect, it, vi } from 'vitest';
import {
  CRAFT_PRESENCE_TIMEOUT_MS,
  DATE_SETTLE_TIMEOUT_MS,
  DIVE_ATTEMPTS,
  SURFACE_SETTLE_TIMEOUT_MS,
  runTour,
  type CraftApproachOutcome,
  type CraftApproachStart,
  type CraftPresenceState,
  type MissionEventFailure,
  type MissionEventRequest,
  type TourRuntimeHost,
  type TourScript,
  type TourSignal,
  tourBodies,
  type TourStep,
} from './tourEngine';

describe('tourBodies', () => {
  it('nomme chaque corps approché ou regardé, une fois, sans la vue d’ensemble', () => {
    const steps = [
      { kind: 'flyTo', body: 'himalia', from: 'jupiter' },
      { kind: 'wait', durationMs: 10 },
      { kind: 'flyTo', body: 'overview' },
      { kind: 'flyTo', body: 'himalia', side: 'elara' },
    ] as TourStep[];
    expect(tourBodies({ steps })).toEqual(['himalia', 'jupiter', 'elara']);
  });
});

function makeHost(overrides: Partial<TourRuntimeHost> = {}): TourRuntimeHost {
  return {
    flyTo: vi.fn(),
    isFlying: vi.fn(() => false),
    sceneRedrawn: vi.fn(() => Promise.resolve()),
    viewFrom: vi.fn(),
    viewBeside: vi.fn(),
    viewDistance: vi.fn(),
    viewTails: vi.fn(),
    isTailsPending: vi.fn(() => false),
    jumpToDate: vi.fn(),
    jumpToEvent: vi.fn(),
    setTimeScale: vi.fn(),
    setMode: vi.fn(),
    isMorphing: vi.fn(() => false),
    diveTo: vi.fn(() => Promise.resolve(true)),
    isDiving: vi.fn(() => false),
    diveReached: vi.fn(() => true),
    isSurfaceBusy: vi.fn(() => false),
    isDatePending: vi.fn(() => false),
    setSurface: vi.fn(() => true),
    waitForAdvance: vi.fn(() => Promise.resolve()),
    inspectCraft: vi.fn(() => Promise.resolve(true)),
    isInspecting: vi.fn(() => false),
    setEdition: vi.fn(() => Promise.resolve(true)),
    showFrontiers: vi.fn(() => Promise.resolve()),
    showEvents: vi.fn(() => Promise.resolve(false)),
    showRoute: vi.fn(() => Promise.resolve(true)),
    showQuakes: vi.fn(() => Promise.resolve(true)),
    showVolcanoes: vi.fn(() => Promise.resolve(true)),
    showMoonFlashes: vi.fn(() => Promise.resolve(true)),
    showNewCraters: vi.fn(() => Promise.resolve(true)),
    showIceJets: vi.fn(() => Promise.resolve(true)),
    showLightning: vi.fn(() => Promise.resolve(true)),
    showEruptions: vi.fn(() => Promise.resolve(true)),
    showSeaLevel: vi.fn(() => Promise.resolve(true)),
    showLaunches: vi.fn(() => Promise.resolve(true)),
    showDustDevils: vi.fn(() => Promise.resolve(true)),
    showMoonHeat: vi.fn(() => Promise.resolve(true)),
    showWarming: vi.fn(() => Promise.resolve(true)),
    showSeaIce: vi.fn(() => Promise.resolve(true)),
    showMagneticPole: vi.fn(() => Promise.resolve(true)),
    showDrift: vi.fn(() => Promise.resolve(true)),
    showGravity: vi.fn(() => Promise.resolve(true)),
    showTravellers: vi.fn(() => Promise.resolve(true)),
    showPeople: vi.fn(() => Promise.resolve(true)),
    showRain: vi.fn(() => Promise.resolve(true)),
    drainOcean: vi.fn(() => Promise.resolve(true)),
    showRedSpot: vi.fn(() => Promise.resolve(true)),
    showLights: vi.fn(() => Promise.resolve(true)),
    showCrowd: vi.fn(() => Promise.resolve(true)),
    showOzone: vi.fn(() => Promise.resolve(true)),
    showForest: vi.fn(() => Promise.resolve(true)),
    showBelt: vi.fn(() => Promise.resolve(true)),
    showTsunamis: vi.fn(() => Promise.resolve(true)),
    showTransit: vi.fn(() => Promise.resolve()),
    showAncientEarth: vi.fn(() => Promise.resolve(true)),
    showPlates: vi.fn(() => Promise.resolve(true)),
    showFlares: vi.fn(() => Promise.resolve()),
    showStoneOrbit: vi.fn(() => Promise.resolve()),
    jumpToMissionEvent: vi.fn((): Promise<MissionEventRequest> =>
      Promise.resolve({
        status: 'requested',
        date: new Date('2016-07-05T02:55:34Z'),
      })
    ),
    sceneAt: vi.fn(() => true),
    missionEventFailed: vi.fn(() => Promise.resolve()),
    approachCraft: vi.fn((): Promise<CraftApproachStart> =>
      Promise.resolve('started')
    ),
    craftPresenceState: vi.fn((): CraftPresenceState => 'shown'),
    craftApproachEnded: vi.fn(),
    ...overrides,
  };
}

function makeSignal(): TourSignal {
  return { cancelled: false, paused: false };
}

const text = {
  en: 'Caption',
  fr: 'Légende',
  es: 'Leyenda',
  'pt-BR': 'Legenda',
};

describe('runTour', () => {
  it('runs every step in order and reports progress via onStepChange', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'flyTo', body: 'earth' },
        { kind: 'jumpToDate', date: new Date('2030-01-01T00:00:00Z') },
        { kind: 'setTimeScale', scale: 1000 },
      ],
    };
    const seen: number[] = [];
    const promise = runTour(script, host, (i) => seen.push(i), makeSignal());
    await vi.runAllTimersAsync();
    await promise;

    expect(seen).toEqual([0, 1, 2]);
    expect(host.flyTo).toHaveBeenCalledWith('earth');
    expect(host.jumpToDate).toHaveBeenCalledWith(
      new Date('2030-01-01T00:00:00Z')
    );
    expect(host.setTimeScale).toHaveBeenCalledWith(1000);
    vi.useRealTimers();
  });

  /**
   * L'étape qui a fait disparaître l'exception `id === 'eclipse'` de `ui/tourPlayer.ts` (lot 21).
   * Le moteur ne résout AUCUNE date : il passe la forme et le corps à l'hôte, qui sait.
   */
  it('hands a jumpToEvent step to the host, with its body when it has one', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'jumpToEvent', event: 'solar-eclipse' },
        { kind: 'jumpToEvent', event: 'opposition', body: 'mars' },
      ],
    };
    const promise = runTour(script, host, () => {}, makeSignal());
    await vi.runAllTimersAsync();
    await promise;

    expect(host.jumpToEvent).toHaveBeenNthCalledWith(1, 'solar-eclipse', undefined); // prettier-ignore
    expect(host.jumpToEvent).toHaveBeenNthCalledWith(2, 'opposition', 'mars');
    expect(host.jumpToDate).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('waits for isFlying() to become false before advancing past a flyTo step', async () => {
    vi.useFakeTimers();
    let flying = true;
    const host = makeHost({ isFlying: () => flying });
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'flyTo', body: 'moon' },
        { kind: 'setTimeScale', scale: 1 },
      ],
    };
    const seen: number[] = [];
    const promise = runTour(script, host, (i) => seen.push(i), makeSignal());

    await vi.advanceTimersByTimeAsync(200);
    expect(seen).toEqual([0]); // toujours bloqué sur le vol

    flying = false;
    await vi.advanceTimersByTimeAsync(200);
    await promise;
    expect(seen).toEqual([0, 1]);
    vi.useRealTimers();
  });

  it('ne pose la vue `from` qu’APRÈS le vol, sinon l’arrivée l’écraserait', async () => {
    vi.useFakeTimers();
    let flying = true;
    const host = makeHost({ isFlying: () => flying });
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [{ kind: 'flyTo', body: 'earth', from: 'moon' }],
    };
    const promise = runTour(script, host, () => {}, makeSignal());

    await vi.advanceTimersByTimeAsync(200);
    expect(host.flyTo).toHaveBeenCalledWith('earth');
    expect(host.viewFrom).not.toHaveBeenCalled();

    flying = false;
    await vi.advanceTimersByTimeAsync(200);
    await promise;
    expect(host.viewFrom).toHaveBeenCalledWith('moon');
    vi.useRealTimers();
  });

  it('pose le profil `side` APRÈS le vol, et lui seul', async () => {
    vi.useFakeTimers();
    let flying = true;
    const host = makeHost({ isFlying: () => flying });
    const promise = runTour(
      {
        id: 'demo',
        title: text,
        steps: [{ kind: 'flyTo', body: 'earth', side: 'sun' }],
      },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(200);
    expect(host.viewBeside).not.toHaveBeenCalled();
    flying = false;
    await vi.advanceTimersByTimeAsync(200);
    await promise;
    expect(host.viewBeside).toHaveBeenCalledWith('sun');
    expect(host.viewFrom).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('pose la distance en rayons APRÈS le cadrage, et seulement quand elle est demandée', async () => {
    vi.useFakeTimers();
    let flying = true;
    const order: string[] = [];
    const host = makeHost({
      isFlying: () => flying,
      viewFrom: vi.fn(() => void order.push('from')),
      viewDistance: vi.fn(() => void order.push('distance')),
    });
    const promise = runTour(
      {
        id: 'demo',
        title: text,
        steps: [
          { kind: 'flyTo', body: 'earth', from: 'moon', distanceRadii: 4 },
        ],
      },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(200);
    expect(host.viewDistance).not.toHaveBeenCalled();
    flying = false;
    await vi.advanceTimersByTimeAsync(200);
    await promise;
    expect(host.viewDistance).toHaveBeenCalledWith('earth', 4);
    expect(order).toEqual(['from', 'distance']);
    vi.useRealTimers();
  });

  it('attend que la scène soit redessinée avant de poser une vue, même si le vol est instantané', async () => {
    // « Mouvement réduit » : `isFlying` est faux tout de suite, la sonde n'est pas encore replacée.
    for (const step of [
      { kind: 'flyTo', body: 'mathilde', from: 'near-shoemaker' },
      { kind: 'flyTo', body: 'mathilde', side: 'sun' },
    ] as const) {
      vi.useFakeTimers();
      let redraw = (): void => {};
      const host = makeHost({
        sceneRedrawn: vi.fn(
          () => new Promise<void>((resolve) => void (redraw = resolve))
        ),
      });
      const promise = runTour(
        { id: 'demo', title: text, steps: [step] },
        host,
        () => {},
        makeSignal()
      );
      await vi.advanceTimersByTimeAsync(300);
      expect(host.viewFrom).not.toHaveBeenCalled();
      expect(host.viewBeside).not.toHaveBeenCalled();
      redraw();
      await vi.advanceTimersByTimeAsync(300);
      await promise;
      expect(
        vi.mocked(host.viewFrom).mock.calls.length +
          vi.mocked(host.viewBeside).mock.calls.length
      ).toBe(1);
      vi.useRealTimers();
    }
  });

  it('un flyTo sans `from` garde la vue du vol', async () => {
    const host = makeHost();
    await runTour(
      { id: 'demo', title: text, steps: [{ kind: 'flyTo', body: 'earth' }] },
      host,
      () => {},
      makeSignal()
    );
    expect(host.viewFrom).not.toHaveBeenCalled();
    expect(host.viewBeside).not.toHaveBeenCalled();
    expect(host.viewDistance).not.toHaveBeenCalled();
  });

  it('stops advancing once cancelled', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isFlying: () => true });
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'flyTo', body: 'jupiter' },
        { kind: 'setTimeScale', scale: 1 },
      ],
    };
    const signal = makeSignal();
    const seen: number[] = [];
    const promise = runTour(script, host, (i) => seen.push(i), signal);

    await vi.advanceTimersByTimeAsync(200);
    signal.cancelled = true;
    await vi.runAllTimersAsync();
    await promise;

    expect(seen).toEqual([0]);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('suspends progress while paused without cancelling an in-flight arrival wait', async () => {
    vi.useFakeTimers();
    let flying = true;
    const host = makeHost({ isFlying: () => flying });
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'flyTo', body: 'saturn' },
        { kind: 'setTimeScale', scale: 1 },
      ],
    };
    const signal = makeSignal();
    signal.paused = true;
    const seen: number[] = [];
    const promise = runTour(script, host, (i) => seen.push(i), signal);

    // En pause avant même la première étape : rien ne démarre.
    await vi.advanceTimersByTimeAsync(200);
    expect(seen).toEqual([]);

    signal.paused = false;
    await vi.advanceTimersByTimeAsync(50);
    expect(seen).toEqual([0]);

    flying = false;
    await vi.advanceTimersByTimeAsync(200);
    await promise;
    expect(seen).toEqual([0, 1]);
    vi.useRealTimers();
  });

  it('waits on host.waitForAdvance() for a caption without durationMs', async () => {
    let resolveAdvance: () => void = () => {};
    const advance = new Promise<void>((resolve) => {
      resolveAdvance = resolve;
    });
    const host = makeHost({ waitForAdvance: () => advance });
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [{ kind: 'caption', text }],
    };
    let done = false;
    const promise = runTour(script, host, () => {}, makeSignal()).then(() => {
      done = true;
    });

    await Promise.resolve();
    expect(done).toBe(false);
    resolveAdvance();
    await promise;
    expect(done).toBe(true);
  });

  it('auto-advances a timed caption after durationMs', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const script: TourScript = {
      id: 'demo',
      title: text,
      steps: [
        { kind: 'caption', text, durationMs: 500 },
        { kind: 'setTimeScale', scale: 42 },
      ],
    };
    const promise = runTour(script, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(500);
    await promise;
    expect(host.setTimeScale).toHaveBeenCalledWith(42);
    vi.useRealTimers();
  });
});

/**
 * LE MODE D'ÉCHELLE EST DEVENU UNE ÉTAPE (lot 35, ligne 22.8 d).
 *
 * Le patron est celui de `flyTo`, délibérément : l'hôte agit, puis le moteur ATTEND un fait.
 * Aucune durée n'est recopiée ici — `MORPH_DURATION_S` vit dans `OrbitalMechanics` et pourrait
 * changer demain, ce qui rendrait une attente fixe silencieusement trop courte : la légende
 * suivante s'afficherait alors sur une scène à mi-chemin, c'est-à-dire sur aucune des deux
 * échelles.
 */
describe('setMode', () => {
  it('bascule, puis attend la FIN du morph avant l’étape suivante', async () => {
    let morphing = true;
    const setMode = vi.fn(() => {
      morphing = true;
    });
    const caption = vi.fn();
    const host = makeHost({
      setMode,
      isMorphing: () => morphing,
      waitForAdvance: vi.fn(() => {
        caption();
        return Promise.resolve();
      }),
    });
    const script: TourScript = {
      id: 't',
      title: text,
      steps: [
        { kind: 'setMode', mode: 'explo' },
        { kind: 'caption', text },
      ],
    };
    const signal = makeSignal();
    const run = runTour(script, host, () => {}, signal);

    // Tant que la scène morphe, la légende n'est PAS encore demandée.
    await new Promise((r) => setTimeout(r, 120));
    expect(setMode).toHaveBeenCalledWith('explo');
    expect(caption, 'légende affichée pendant le morph').not.toHaveBeenCalled();

    morphing = false;
    await run;
    expect(caption).toHaveBeenCalledTimes(1);
  });

  it('s’interrompt si la visite est fermée pendant le morph', async () => {
    // Sans cela, fermer une visite pendant la transition laisserait le moteur tourner.
    const host = makeHost({ isMorphing: () => true });
    const script: TourScript = {
      id: 't',
      title: text,
      steps: [
        { kind: 'setMode', mode: 'explo' },
        { kind: 'caption', text },
      ],
    };
    const signal = makeSignal();
    const run = runTour(script, host, () => {}, signal);
    await new Promise((r) => setTimeout(r, 80));
    signal.cancelled = true;
    await expect(run).resolves.toBeUndefined();
    expect(host.waitForAdvance).not.toHaveBeenCalled();
  });
});

describe('runTour : la surface (diveTo, setSurface)', () => {
  const caption = { kind: 'caption', text, durationMs: 1 } as const;

  it('attend la fin de la plongée PUIS la surface calme avant la légende', async () => {
    vi.useFakeTimers();
    let diving = true;
    let busy = true;
    const order: string[] = [];
    const host = makeHost({
      diveTo: vi.fn(() => {
        order.push('dive');
        return Promise.resolve(true);
      }),
      isDiving: () => diving,
      isSurfaceBusy: () => busy,
    });
    const script: TourScript = {
      id: 't',
      title: text,
      steps: [{ kind: 'diveTo', place: 'Nile Delta', frameKm: 150 }, caption],
    };
    const run = runTour(
      script,
      host,
      (_, step) => order.push(step.kind),
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(2000);
    expect(order, 'la légende attend la plongée').toEqual(['diveTo', 'dive']);
    diving = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(order, 'la légende attend les carreaux').toEqual(['diveTo', 'dive']);
    busy = false;
    await vi.advanceTimersByTimeAsync(2000);
    await run;
    expect(order).toEqual(['diveTo', 'dive', 'caption']);
    expect(host.diveTo).toHaveBeenCalledWith('Nile Delta', 150);
    vi.useRealTimers();
  });

  it('ne reste JAMAIS suspendue au réseau : la surface occupée est bornée dans le temps', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isSurfaceBusy: () => true });
    const script: TourScript = {
      id: 't',
      title: text,
      steps: [{ kind: 'diveTo', place: 'Nile Delta' }, caption],
    };
    let reached = false;
    const run = runTour(
      script,
      host,
      (_, step) => {
        if (step.kind === 'caption') reached = true;
      },
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(SURFACE_SETTLE_TIMEOUT_MS / 2);
    expect(reached).toBe(false);
    await vi.advanceTimersByTimeAsync(SURFACE_SETTLE_TIMEOUT_MS);
    await run;
    expect(reached).toBe(true);
    vi.useRealTimers();
  });

  it('saute une plongée refusée au lieu de s’y bloquer', async () => {
    vi.useFakeTimers();
    const host = makeHost({
      diveTo: vi.fn(() => Promise.resolve(false)),
      isDiving: () => true,
      isSurfaceBusy: () => true,
    });
    const script: TourScript = {
      id: 't',
      title: text,
      steps: [{ kind: 'diveTo', place: 'Nulle part' }, caption],
    };
    const run = runTour(script, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(500);
    await run;
    vi.useRealTimers();
  });

  it('un saut de date n’attend la surface QUE si la visite y a touché', async () => {
    vi.useFakeTimers();
    const busy = vi.fn(() => true);
    const jump = {
      kind: 'jumpToDate',
      date: new Date('2025-07-01T10:00:00Z'),
    } as const;
    const without = makeHost({ isSurfaceBusy: busy });
    await runTour(
      { id: 't', title: text, steps: [jump] },
      without,
      () => {},
      makeSignal()
    );
    expect(
      busy,
      'les autres visites ne ralentissent pas'
    ).not.toHaveBeenCalled();

    const withSurface = makeHost({ isSurfaceBusy: () => false });
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [{ kind: 'setSurface', base: 'sentinel-2' }, jump],
      },
      withSurface,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(3000);
    await run;
    expect(withSurface.setSurface).toHaveBeenCalledWith('sentinel-2');
    vi.useRealTimers();
  });
});

describe('runTour : un saut de date attend d’être appliqué', () => {
  const jump = {
    kind: 'jumpToDate',
    date: new Date('2016-07-01T10:00:00Z'),
  } as const;
  const dive = { kind: 'diveTo', place: 'Nile Delta' } as const;

  it('ne plonge pas tant que la date demandée attend ses octets', async () => {
    vi.useFakeTimers();
    let pending = true;
    const order: string[] = [];
    const host = makeHost({
      isDatePending: () => pending,
      diveTo: vi.fn(() => {
        order.push(pending ? 'plonge AVANT la date' : 'plonge après la date');
        return Promise.resolve(true);
      }),
    });
    const run = runTour(
      { id: 't', title: text, steps: [jump, dive] },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(2000);
    expect(host.diveTo, 'la plongée attend la date').not.toHaveBeenCalled();
    pending = false;
    await vi.advanceTimersByTimeAsync(2000);
    await run;
    expect(order).toEqual(['plonge après la date']);
    vi.useRealTimers();
  });

  it('se débloque sans réseau, après son plafond', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isDatePending: () => true });
    const run = runTour(
      { id: 't', title: text, steps: [jump, dive] },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(DATE_SETTLE_TIMEOUT_MS + 2000);
    await run;
    expect(host.diveTo).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('runTour : la plongée est rejouée jusqu’à son cadrage', () => {
  const text4 = { en: 'c', fr: 'c', es: 'c', 'pt-BR': 'c' };
  const script: TourScript = {
    id: 't',
    title: text4,
    steps: [{ kind: 'diveTo', place: 'Cairo', frameKm: 40 }],
  };

  it('plonge de nouveau tant que la caméra n’est pas arrivée, puis s’arrête', async () => {
    vi.useFakeTimers();
    let arrivals = 0;
    const host = makeHost({
      // Les bornes d'approche suivent l'imagerie servie : la caméra n'arrive qu'au 3e essai.
      diveReached: () => ++arrivals >= 3,
    });
    const run = runTour(script, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(10_000);
    await run;
    expect(host.diveTo).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('s’arrête après un nombre borné d’essais si l’imagerie n’arrive jamais', async () => {
    vi.useFakeTimers();
    const host = makeHost({ diveReached: () => false });
    const run = runTour(script, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(60_000);
    await run;
    expect(host.diveTo).toHaveBeenCalledTimes(DIVE_ATTEMPTS);
    vi.useRealTimers();
  });
});

describe('runTour : les durées sont du temps réel écoulé, pas des tours de polling', () => {
  const timed = (ms: number): TourScript => ({
    id: 't',
    title: text,
    steps: [
      { kind: 'caption', text, durationMs: ms },
      { kind: 'setTimeScale', scale: 1 },
    ],
  });
  /** Un fil principal saturé : le minuteur de 50 ms ne se réveille qu'après `ms`, d'un seul coup. */
  const lateWake = async (ms: number): Promise<void> => {
    vi.advanceTimersByTime(ms);
    await vi.advanceTimersByTimeAsync(0);
  };

  it('un délai nominal dure sa durée déclarée, ni moins ni beaucoup plus', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const run = runTour(timed(9000), host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(8900);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(150);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('un minuteur réveillé très en retard ne rallonge pas le délai : 9 s de temps réel suffisent', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const run = runTour(timed(9000), host, () => {}, makeSignal());
    // UN seul réveil, 9 s plus tard : l'ancien compte (50 ms par tour) en aurait attendu 179 de plus.
    await lateWake(9000);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('une pause suspend le délai, la reprise continue avec le temps RESTANT', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const signal = makeSignal();
    const run = runTour(timed(1000), host, () => {}, signal);
    await vi.advanceTimersByTimeAsync(400);
    signal.paused = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    // Maintien de pause avec un réveil très tardif : toujours rien, la pause ne compte pas.
    await lateWake(60_000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    signal.paused = false;
    // Restent environ 600 ms : 400 ne suffisent pas, 300 de plus (marge d'un tour) suffisent.
    await vi.advanceTimersByTimeAsync(400);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('l’annulation interrompt l’attente tout de suite, sans en attendre la durée restante', async () => {
    vi.useFakeTimers();
    const host = makeHost();
    const signal = makeSignal();
    const run = runTour(timed(9000), host, () => {}, signal);
    await vi.advanceTimersByTimeAsync(100);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  const dive: TourScript = {
    id: 't',
    title: text,
    steps: [
      { kind: 'diveTo', place: 'Nile Delta' },
      { kind: 'setTimeScale', scale: 1 },
    ],
  };

  it('le plafond d’une attente est du temps réel : un fil ralenti ne le prolonge pas', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isSurfaceBusy: () => true });
    const run = runTour(dive, host, () => {}, makeSignal());
    // Quelques réveils très tardifs suffisent (le délai d'attention, puis le plafond) : l'ancien
    // compte aurait exigé 500 tours de 50 ms.
    let done = false;
    void run.then(() => (done = true));
    let wakes = 0;
    while (!done && wakes < 6) {
      await lateWake(SURFACE_SETTLE_TIMEOUT_MS + 1000);
      wakes++;
    }
    expect(done).toBe(true);
    expect(wakes).toBeLessThanOrEqual(4);
    // Expiré : la visite continue (secours prévu), la surface n'est pas déclarée calme.
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    expect(host.isSurfaceBusy()).toBe(true);
    vi.useRealTimers();
  });

  it('le plafond n’expire pas avant son temps : 24 s de surface occupée attendent encore', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isSurfaceBusy: () => true });
    const run = runTour(dive, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(SURFACE_SETTLE_TIMEOUT_MS - 3000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('un plafond ne compte pas la pause', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isSurfaceBusy: () => true });
    const signal = makeSignal();
    const run = runTour(dive, host, () => {}, signal);
    await vi.advanceTimersByTimeAsync(10_000);
    signal.paused = true;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    signal.paused = false;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(8000);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('un prédicat qui devient vrai avant le plafond libère l’attente aussitôt', async () => {
    vi.useFakeTimers();
    let busy = true;
    const host = makeHost({ isSurfaceBusy: () => busy });
    const run = runTour(dive, host, () => {}, makeSignal());
    await vi.advanceTimersByTimeAsync(3000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    busy = false;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('une attente SANS plafond reste sans plafond, même après un très long moment', async () => {
    vi.useFakeTimers();
    let flying = true;
    const host = makeHost({ isFlying: () => flying });
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          { kind: 'flyTo', body: 'jupiter' },
          { kind: 'setTimeScale', scale: 1 },
        ],
      },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(3_600_000);
    await lateWake(3_600_000);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    flying = false;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('showFrontiers (lot 36)', () => {
  it('attend l’arrivée de la caméra avant la légende', async () => {
    let arrive: () => void = () => {};
    const host = makeHost({
      showFrontiers: vi.fn(
        () => new Promise<void>((resolve) => (arrive = resolve))
      ),
    });
    const shown: number[] = [];
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          { kind: 'showFrontiers', view: 'heliosphere' },
          { kind: 'caption', text, durationMs: 1 },
        ],
      },
      host,
      (index) => shown.push(index),
      makeSignal()
    );
    await new Promise((r) => setTimeout(r, 5));
    expect(host.showFrontiers).toHaveBeenCalledWith('heliosphere');
    expect(shown).toEqual([0]);
    arrive();
    await run;
    expect(shown).toEqual([0, 1]);
  });
});

describe('showEvents (lots 42 et 50)', () => {
  it('attend que la couche soit là avant la légende', async () => {
    const seen: string[] = [];
    const host = makeHost({
      showEvents: vi.fn(async () => {
        await Promise.resolve();
        seen.push('couche');
        return false;
      }),
    });
    await runTour(
      {
        id: 't',
        title: text,
        steps: [
          { kind: 'showEvents', layer: 'fireballs' },
          { kind: 'caption', text, durationMs: 1 },
        ],
      },
      host,
      (index) => seen.push(`légende ${index}`),
      makeSignal()
    );
    expect(seen.indexOf('couche')).toBeLessThan(seen.indexOf('légende 1'));
    expect(seen).toContain('couche');
  });
});

describe('showRoute (lot 41)', () => {
  it('relance la caméra sans redessiner la route tant qu’elle n’est pas arrivée', async () => {
    let calls = 0;
    const showRoute = vi.fn(() => {
      calls += 1;
      return Promise.resolve(true);
    });
    const host = makeHost({ showRoute, diveReached: () => calls > 1 });
    await runTour(
      { id: 't', title: text, steps: [{ kind: 'showRoute', route: 'Spirit' }] },
      host,
      () => {},
      makeSignal()
    );
    expect(showRoute.mock.calls).toEqual([
      ['Spirit', false],
      ['Spirit', true],
    ]);
  });
});

describe('inspectCraft et setEdition (GAL-TOUR-EXCELLENCE-002)', () => {
  it('attend que l’inspection soit refermée avant l’étape suivante', async () => {
    vi.useFakeTimers();
    let open = true;
    const host = makeHost({ isInspecting: () => open });
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          { kind: 'inspectCraft', craft: 'juno' },
          { kind: 'setTimeScale', scale: 1 },
        ],
      },
      host,
      () => {},
      makeSignal()
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(host.inspectCraft).toHaveBeenCalledWith('juno');
    expect(host.setTimeScale).not.toHaveBeenCalled();
    open = false;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('une inspection qui ne s’ouvre pas est sautée, la visite continue', async () => {
    const host = makeHost({
      inspectCraft: vi.fn(() => Promise.resolve(false)),
      isInspecting: vi.fn(() => true),
    });
    await runTour(
      {
        id: 't',
        title: text,
        steps: [
          { kind: 'inspectCraft', craft: 'juno' },
          { kind: 'setTimeScale', scale: 1 },
        ],
      },
      host,
      () => {},
      makeSignal()
    );
    expect(host.isInspecting).not.toHaveBeenCalled();
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
  });

  it('pose l’édition et attend qu’elle soit posée avant la légende', async () => {
    let resolveEdition: (ok: boolean) => void = () => {};
    const host = makeHost({
      setEdition: vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveEdition = resolve;
          })
      ),
    });
    const seen: string[] = [];
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          {
            kind: 'setEdition',
            body: 'jupiter',
            edition: 'opal_2015a_natural',
          },
          { kind: 'caption', text },
        ],
      },
      host,
      (_, step) => seen.push(step.kind),
      makeSignal()
    );
    await Promise.resolve();
    expect(host.setEdition).toHaveBeenCalledWith(
      'jupiter',
      'opal_2015a_natural'
    );
    expect(seen).toEqual(['setEdition']);
    resolveEdition(true);
    await run;
    expect(seen).toEqual(['setEdition', 'caption']);
  });

  it('une fermeture pendant une édition qui ne répond pas rend la main tout de suite', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    const host = makeHost({
      setEdition: vi.fn(() => new Promise<boolean>(() => {})),
    });
    let done = false;
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          {
            kind: 'setEdition',
            body: 'jupiter',
            edition: 'opal_2015a_natural',
          },
          { kind: 'setTimeScale', scale: 1 },
        ],
      },
      host,
      () => {},
      signal
    ).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(done).toBe(false);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(done).toBe(true);
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('une édition abandonnée qui échoue plus tard ne laisse aucun rejet non traité', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    let reject: (e: Error) => void = () => {};
    const host = makeHost({
      setEdition: vi.fn(
        () =>
          new Promise<boolean>((_, r) => {
            reject = r;
          })
      ),
    });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const run = runTour(
      {
        id: 't',
        title: text,
        steps: [
          {
            kind: 'setEdition',
            body: 'jupiter',
            edition: 'opal_2015a_natural',
          },
        ],
      },
      host,
      () => {},
      signal
    );
    await vi.advanceTimersByTimeAsync(100);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(100);
    await run;
    reject(new Error('chargement refusé après la fermeture'));
    await vi.advanceTimersByTimeAsync(100);
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('runTour : jumpToMissionEvent', () => {
  const step = {
    kind: 'jumpToMissionEvent',
    craft: 'juno',
    event: 'orbit-insertion',
    body: 'jupiter',
  } as const;
  const run = (host: TourRuntimeHost, signal = makeSignal()) =>
    runTour(
      {
        id: 't',
        title: text,
        steps: [step, { kind: 'setTimeScale', scale: 1 }],
      },
      host,
      () => {},
      signal
    );

  it('passe le sélecteur à l’hôte SANS l’étiquette de l’étape, vérifie la scène, puis continue', async () => {
    const host = makeHost();
    await run(host);
    expect(host.jumpToMissionEvent).toHaveBeenCalledWith({
      craft: 'juno',
      event: 'orbit-insertion',
      body: 'jupiter',
    });
    expect(host.sceneAt).toHaveBeenCalledWith(new Date('2016-07-05T02:55:34Z'));
    expect(host.missionEventFailed).not.toHaveBeenCalled();
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
  });

  it.each(['absent', 'ambiguous', 'load-failed'] as const)(
    'un événement « %s » arrête la visite : la carte le dit et rien ne suit',
    async (status) => {
      const host = makeHost({
        jumpToMissionEvent: vi.fn(() => Promise.resolve({ status })),
      });
      await run(host);
      expect(host.missionEventFailed).toHaveBeenCalledWith(status);
      expect(host.jumpToDate).not.toHaveBeenCalled();
      expect(host.setTimeScale).not.toHaveBeenCalled();
    }
  );

  it('une date qui reste en attente de ses octets arrête la visite (not-applied) après le plafond', async () => {
    vi.useFakeTimers();
    const host = makeHost({ isDatePending: () => true });
    const done = run(host);
    await vi.advanceTimersByTimeAsync(DATE_SETTLE_TIMEOUT_MS + 500);
    await done;
    expect(host.missionEventFailed).toHaveBeenCalledWith(
      'not-applied' satisfies MissionEventFailure
    );
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('une scène sur une AUTRE date que celle de l’événement arrête la visite', async () => {
    const host = makeHost({ sceneAt: vi.fn(() => false) });
    await run(host);
    expect(host.missionEventFailed).toHaveBeenCalledWith('not-applied');
    expect(host.setTimeScale).not.toHaveBeenCalled();
  });

  it('une visite fermée pendant le chargement des relevés ne saute ni n’annonce rien', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    let release: (value: MissionEventRequest) => void = () => {};
    const host = makeHost({
      jumpToMissionEvent: vi.fn(
        () =>
          new Promise<MissionEventRequest>((resolve) => {
            release = resolve;
          })
      ),
    });
    const done = run(host, signal);
    await vi.advanceTimersByTimeAsync(200);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(200);
    await done;
    // Le chargement tardif aboutit APRÈS la fermeture : l'hôte (qui connaît sa visite) n'applique rien, et le
    // moteur n'a rien demandé de plus.
    release({ status: 'requested', date: new Date('2016-07-05T02:55:34Z') });
    await vi.advanceTimersByTimeAsync(200);
    expect(host.sceneAt).not.toHaveBeenCalled();
    expect(host.missionEventFailed).not.toHaveBeenCalled();
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('runTour : approachCraft', () => {
  const steps = [
    { kind: 'approachCraft', craft: 'rosetta' } as const,
    { kind: 'setTimeScale', scale: 1 } as const,
  ];
  const run = (host: TourRuntimeHost, signal = makeSignal()) =>
    runTour({ id: 't', title: text, steps }, host, () => {}, signal);

  it('attend la caméra, puis le verdict de la présence, et dit « shown »', async () => {
    vi.useFakeTimers();
    let flying = true;
    let state: CraftPresenceState = 'loading';
    const host = makeHost({
      isFlying: () => flying,
      craftPresenceState: vi.fn(() => state),
    });
    const done = run(host);
    await vi.advanceTimersByTimeAsync(500);
    expect(host.craftApproachEnded).not.toHaveBeenCalled();
    flying = false;
    await vi.advanceTimersByTimeAsync(500);
    expect(host.craftApproachEnded).not.toHaveBeenCalled();
    state = 'shown';
    await vi.advanceTimersByTimeAsync(200);
    await done;
    expect(host.craftApproachEnded).toHaveBeenCalledWith(
      'rosetta',
      'shown' satisfies CraftApproachOutcome
    );
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it.each(['failed', 'unavailable'] as const)(
    'un modèle « %s » ne bloque pas la visite : elle continue et le dit',
    async (state) => {
      const host = makeHost({ craftPresenceState: () => state });
      await run(host);
      expect(host.craftApproachEnded).toHaveBeenCalledWith('rosetta', state);
      expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    }
  );

  it('un modèle qui n’arrive pas est borné : « timeout », la visite continue', async () => {
    vi.useFakeTimers();
    const host = makeHost({ craftPresenceState: () => 'loading' });
    const done = run(host);
    await vi.advanceTimersByTimeAsync(CRAFT_PRESENCE_TIMEOUT_MS + 500);
    await done;
    expect(host.craftApproachEnded).toHaveBeenCalledWith('rosetta', 'timeout');
    expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it.each(['suspended', 'no-model'] as const)(
    'une approche « %s » ne lance pas la caméra et le dit tout de suite',
    async (start) => {
      const host = makeHost({
        approachCraft: vi.fn(() => Promise.resolve(start)),
      });
      await run(host);
      expect(host.isFlying).not.toHaveBeenCalled();
      expect(host.craftPresenceState).not.toHaveBeenCalled();
      expect(host.craftApproachEnded).toHaveBeenCalledWith('rosetta', start);
      expect(host.setTimeScale).toHaveBeenCalledTimes(1);
    }
  );

  it('fermer la visite pendant le chargement du morceau ne dit rien et ne reprend rien', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    let release: (value: CraftApproachStart) => void = () => {};
    const host = makeHost({
      approachCraft: vi.fn(
        () =>
          new Promise<CraftApproachStart>((resolve) => {
            release = resolve;
          })
      ),
    });
    const done = run(host, signal);
    await vi.advanceTimersByTimeAsync(200);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(200);
    await done;
    release('started');
    await vi.advanceTimersByTimeAsync(200);
    expect(host.craftApproachEnded).not.toHaveBeenCalled();
    expect(host.craftPresenceState).not.toHaveBeenCalled();
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('fermer la visite PENDANT l’attente du modèle rend la main sans verdict', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    const host = makeHost({ craftPresenceState: () => 'loading' });
    const done = run(host, signal);
    await vi.advanceTimersByTimeAsync(1000);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(200);
    await done;
    expect(host.craftApproachEnded).not.toHaveBeenCalled();
    expect(host.setTimeScale).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('un rejet tardif de l’hôte après la fermeture n’est jamais « non traité »', async () => {
    vi.useFakeTimers();
    const signal = makeSignal();
    let reject: (error: Error) => void = () => {};
    const host = makeHost({
      approachCraft: vi.fn(
        () =>
          new Promise<CraftApproachStart>((_, r) => {
            reject = r;
          })
      ),
    });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const done = run(host, signal);
    await vi.advanceTimersByTimeAsync(100);
    signal.cancelled = true;
    await vi.advanceTimersByTimeAsync(100);
    await done;
    reject(new Error('morceau refusé après la fermeture'));
    await vi.advanceTimersByTimeAsync(100);
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
