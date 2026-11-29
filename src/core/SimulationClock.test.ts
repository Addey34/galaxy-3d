import { afterEach, describe, expect, it, vi } from 'vitest';
import { SimulationClock } from './SimulationClock';

const MS_PER_DAY = 86_400_000;

describe('SimulationClock', () => {
  it('starts at the present with no offset', () => {
    const clock = new SimulationClock();
    clock.syncToRealTime();
    expect(Math.abs(clock.date.getTime() - Date.now())).toBeLessThan(1_000);
    expect(clock.offsetDays).toBeCloseTo(0, 3);
    expect(clock.timeScale).toBe(1);
  });

  it('addDays shifts the simulated date forward by whole days', () => {
    const clock = new SimulationClock();
    const before = clock.date.getTime();
    clock.addDays(3);
    expect(clock.offsetDays).toBeCloseTo(3, 2);
    expect(clock.date.getTime() - before).toBeCloseTo(3 * MS_PER_DAY, -3);
  });

  it('addHours accumulates into the offset', () => {
    const clock = new SimulationClock();
    clock.addHours(12);
    expect(clock.offsetDays).toBeCloseTo(0.5, 2);
  });

  it('resetOffset returns to the present', () => {
    const clock = new SimulationClock();
    clock.addDays(10);
    clock.resetOffset();
    expect(clock.offsetDays).toBeCloseTo(0, 3);
  });

  it('setTimeScale changes speed without jumping the date', () => {
    const clock = new SimulationClock();
    clock.addDays(2);
    const dateBefore = clock.date.getTime();
    clock.setTimeScale(3600);
    expect(clock.timeScale).toBe(3600);
    // La date simulée reste au même instant à la bascule (pas de saut).
    expect(Math.abs(clock.date.getTime() - dateBefore)).toBeLessThan(1_000);
  });

  it('holdAt fige la date SANS dette : la reprise ne rattrape pas l’attente', () => {
    // Lot 17, décision D3 : l'horloge attend ses octets. Si `holdAt` posait la date sans
    // ré-ancrer l'offset, la première synchronisation d'après rendrait d'un coup tout le
    // temps réel écoulé pendant l'attente, multiplié par la vitesse — à un an par seconde,
    // une attente d'une seconde ferait sauter la scène d'un an, c'est-à-dire exactement le
    // saut que ce lot interdit.
    const clock = new SimulationClock();
    clock.setTimeScale(31_557_600);
    const held = new Date('2030-01-01T00:00:00Z');

    // La borne est mesurée AVANT le gel : tout ce que la date a gagné doit s'expliquer par du
    // temps réel écoulé depuis, et par rien d'autre. Prendre le repère après le gel rendrait
    // la garde dépendante de l'ordonnanceur, donc non reproductible.
    const start = Date.now();
    clock.holdAt(held);
    expect(clock.date.getTime()).toBe(held.getTime());
    clock.syncToRealTime();
    const realElapsed = Date.now() - start;
    const drift = clock.date.getTime() - held.getTime();

    expect(drift).toBeGreaterThanOrEqual(0);
    expect(drift).toBeLessThanOrEqual(realElapsed * 31_557_600);
  });

  describe('un changement de vitesse ne perd pas de temps', () => {
    // Temps réel commandé à la main : une image synchronise, puis la vitesse est reposée plus
    // tard, comme le fait le plafond de débit entre deux images.
    const START = Date.UTC(2026, 10, 29);
    const SCALE = 23_760;
    let now = START;
    afterEach(() => {
      vi.restoreAllMocks();
    });
    const running = (): SimulationClock => {
      now = START;
      vi.spyOn(Date, 'now').mockImplementation(() => now);
      const clock = new SimulationClock();
      clock.setTimeScale(SCALE);
      clock.syncToRealTime(now);
      return clock;
    };

    it('réaffirmer la même vitesse entre deux images ne ralentit pas l’horloge', () => {
      const clock = running();
      const from = clock.date.getTime();
      // Dix images de 400 ms, la vitesse reposée 100 ms après chacune.
      for (let image = 0; image < 10; image++) {
        now += 100;
        clock.setTimeScale(SCALE);
        now += 300;
        clock.syncToRealTime(now);
      }
      expect(clock.date.getTime() - from).toBe(4_000 * SCALE);
    });

    it('avant le changement à l’ancienne vitesse, après à la nouvelle', () => {
      const clock = running();
      const from = clock.date.getTime();
      now += 400;
      clock.setTimeScale(-60);
      // La date affichée n'avance qu'à l'image suivante.
      expect(clock.date.getTime()).toBe(from);
      now += 100;
      clock.syncToRealTime(now);
      expect(clock.date.getTime() - from).toBe(400 * SCALE + 100 * -60);
    });

    it('en pause, changer de vitesse puis reprendre repart de la date figée', () => {
      const clock = running();
      const frozen = clock.date.getTime();
      now += 3_600_000; // une heure de pause, aucune image synchronisée
      clock.setTimeScale(86_400);
      expect(clock.date.getTime()).toBe(frozen);
      clock.holdAt(clock.date); // ce que fait la reprise (`OrbitalMechanics.update`)
      now += 100;
      clock.syncToRealTime(now);
      expect(clock.date.getTime() - frozen).toBe(100 * 86_400);
    });
  });

  describe('une seule lecture du temps réel par opération', () => {
    // Chaque appel à `Date.now()` avance d'une milliseconde : le pire cas d'un appareil lent,
    // où l'horloge système tourne entre deux lectures. À un an par seconde, une milliseconde
    // de trop vaut 8,8 h simulées (mesuré le 2026-10-08 sous frein CPU : une date retenue
    // faute d'octets glissait d'image en image).
    const SCALE = 31_557_600;
    afterEach(() => {
      vi.restoreAllMocks();
    });
    /** Rend la DERNIÈRE valeur servie, pour comparer à l'instant réellement lu. */
    const tickingNow = (): (() => number) => {
      let now = Date.UTC(2026, 9, 8);
      vi.spyOn(Date, 'now').mockImplementation(() => (now += 1));
      return () => now;
    };

    it('holdAt pose EXACTEMENT la date retenue', () => {
      tickingNow();
      const clock = new SimulationClock();
      clock.setTimeScale(SCALE);
      const held = new Date('2030-01-01T00:00:00Z');
      clock.holdAt(held);
      expect(clock.date.getTime()).toBe(held.getTime());
    });

    it('setTimeScale ne déplace pas la date', () => {
      tickingNow();
      const clock = new SimulationClock();
      clock.setTimeScale(SCALE);
      const before = clock.date.getTime();
      clock.setTimeScale(SCALE / 2);
      expect(clock.date.getTime()).toBe(before);
    });

    it('un saut arrive EXACTEMENT sur sa cible', () => {
      tickingNow();
      const clock = new SimulationClock();
      clock.setTimeScale(SCALE);
      const before = clock.date.getTime();
      clock.addDays(3);
      expect(clock.date.getTime()).toBe(before + 3 * MS_PER_DAY);
    });

    it('resetOffset revient au présent de SA lecture', () => {
      const lastNow = tickingNow();
      const clock = new SimulationClock();
      clock.setTimeScale(SCALE);
      clock.addDays(10);
      clock.resetOffset();
      expect(clock.offsetDays).toBe(0);
      // La date vaut l'instant d'ancrage, pas une milliseconde plus tard fois la vitesse.
      expect(clock.date.getTime()).toBe(lastNow());
    });
  });
});
