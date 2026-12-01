import { describe, expect, it } from 'vitest';
import {
  MIN_BUSY_MS_FOR_RATE,
  MIN_BYTES_FOR_RATE,
  RATE_MEMORY_BYTES,
  TransferRateMeter,
} from './transferRate';

/**
 * LE DÉBIT SE MESURE SUR LE TEMPS OCCUPÉ, PAS PAR REQUÊTE.
 *
 * La garde qui vaut le module est `mesure le lien et non la requête` : six requêtes simultanées
 * se partagent la bande passante, donc diviser les octets d'UNE requête par SA durée
 * sous-estime le lien d'un facteur proche du nombre de requêtes en vol. C'est la mesure qui a
 * trompé le lot 15 (64 requêtes de 77 s chacune pour 77 s de trafic au total).
 */
const KIB = 1024;

describe('TransferRateMeter', () => {
  it("ne rend rien tant qu'il n'y a pas de quoi mesurer", () => {
    const meter = new TransferRateMeter();
    expect(meter.bytesPerSecond).toBeNull();
    meter.record(0, 1_000, MIN_BYTES_FOR_RATE - 1);
    expect(meter.bytesPerSecond).toBeNull();
  });

  it('refuse un temps occupé trop court, où la latence pèse plus que le transfert', () => {
    const meter = new TransferRateMeter();
    meter.record(0, MIN_BUSY_MS_FOR_RATE - 1, 10 * MIN_BYTES_FOR_RATE);
    expect(meter.bytesPerSecond).toBeNull();
  });

  it('mesure LE LIEN et non la requête quand elles sont simultanées', () => {
    // Six requêtes de 64 KiB lancées ensemble, toutes finies à 1 s : le lien a servi 384 KiB
    // en une seconde. Une mesure par requête conclurait 64 KiB/s, soit six fois trop peu.
    const meter = new TransferRateMeter();
    for (let i = 0; i < 6; i++) meter.record(0, 1_000, 64 * KIB);
    expect(meter.busyMs).toBe(1_000);
    expect(meter.bytesPerSecond).toBe(384 * KIB);
  });

  it('additionne les périodes occupées et IGNORE les trous', () => {
    const meter = new TransferRateMeter();
    meter.record(0, 500, 32 * KIB);
    // Une seconde sans aucune requête : ce n'est pas du lien lent, c'est du silence.
    meter.record(1_500, 2_000, 32 * KIB);
    expect(meter.busyMs).toBe(1_000);
    expect(meter.bytesPerSecond).toBe(64 * KIB);
  });

  it("compte le temps d'une requête qui ÉCHOUE, avec ses zéro octet", () => {
    const fast = new TransferRateMeter();
    fast.record(0, 1_000, 64 * KIB);
    const withFailure = new TransferRateMeter();
    withFailure.record(0, 1_000, 64 * KIB);
    withFailure.record(1_000, 2_000, 0);
    // Oublier l'échec ferait croire le lien deux fois plus rapide qu'il ne l'est.
    expect(withFailure.bytesPerSecond).toBe(fast.bytesPerSecond! / 2);
  });

  it("ne compte pas deux fois une période chevauchée, quel que soit l'ordre où elles arrivent", () => {
    const meter = new TransferRateMeter();
    meter.record(300, 1_000, 32 * KIB);
    meter.record(0, 800, 32 * KIB);
    expect(meter.busyMs).toBe(1_000);
    // Une période contenue dans une autre n'ajoute rien.
    meter.record(100, 200, 0);
    expect(meter.busyMs).toBe(1_000);
    // Et une période qui en relie deux les réunit sans rien compter deux fois.
    const bridge = new TransferRateMeter();
    bridge.record(0, 100, 0);
    bridge.record(200, 300, 0);
    bridge.record(50, 250, 0);
    expect(bridge.busyMs).toBe(300);
  });

  it('survit à une horloge absurde', () => {
    const meter = new TransferRateMeter();
    meter.record(Number.NaN, 1_000, 64 * KIB);
    meter.record(0, Number.NaN, 64 * KIB);
    meter.record(1_000, 500, 64 * KIB);
    expect(Number.isFinite(meter.busyMs)).toBe(true);
    expect(meter.busyMs).toBe(0);
    // Les octets, eux, ont bien traversé le lien.
    expect(meter.bytes).toBe(3 * 64 * KIB);
  });

  it('un lien deux fois plus lent rend un débit deux fois plus bas', () => {
    const slow = new TransferRateMeter();
    slow.record(0, 2_000, 64 * KIB);
    const fast = new TransferRateMeter();
    fast.record(0, 1_000, 64 * KIB);
    expect(fast.bytesPerSecond).toBe(2 * slow.bytesPerSecond!);
  });

  it("l'attente du fil principal n'est PAS du lien (GAL-CI-RELIABILITY-001)", () => {
    // Quatorze vagues de six requêtes de 8 KiB sur un appareil dont l'image dure 1,5 s : le lien
    // sert chaque vague en 10 ms, mais la réponse n'est lue que trois images plus tard. Compter
    // l'instant de lecture donne ~18 ko/s ; compter la fin du transfert donne le lien.
    const transfer = new TransferRateMeter();
    const reading = new TransferRateMeter();
    for (let wave = 0; wave < 14; wave++) {
      const at = wave * 4_500;
      for (let i = 0; i < 6; i++) {
        transfer.record(at, at + 10, 8 * KIB);
        reading.record(at, at + 4_500, 8 * KIB);
      }
    }
    expect(transfer.busyMs).toBe(140);
    expect(reading.busyMs).toBe(63_000);
    // 14 × 6 × 8 KiB en 140 ms de lien : 4,8 Mo/s ; la lecture tardive en conclut 11 ko/s.
    expect(transfer.bytesPerSecond!).toBeGreaterThan(4_000_000);
    expect(reading.bytesPerSecond!).toBeLessThan(15_000);
  });

  it('un lien réellement lent reste lent : le transfert dure, le débit le dit', () => {
    const meter = new TransferRateMeter();
    // 24 Kio/s : 48 Kio en 2 s de lien, lecture immédiate.
    meter.record(0, 2_000, 48 * KIB);
    expect(meter.bytesPerSecond!).toBeCloseTo(24 * KIB, 6);
  });

  it('mesure le lien RÉCENT : un démarrage rapide ne décide pas de toute la session', () => {
    const meter = new TransferRateMeter();
    // Phase 1 : la mémoire entière remplie à 1 Mo/s (la fibre du départ).
    let now = 0;
    const fastMs = RATE_MEMORY_BYTES / 1_000; // 1 000 o/ms = 1 Mo/s
    meter.record(now, now + fastMs, RATE_MEMORY_BYTES);
    now += fastMs;
    const fast = meter.bytesPerSecond!;
    expect(fast).toBeCloseTo(1_000_000, -3);

    // Phase 2 : le même volume, dix fois plus lentement (le lien du train), par tranches.
    const chunk = RATE_MEMORY_BYTES / 8;
    for (let i = 0; i < 8; i++) {
      const ms = chunk / 100; // 100 o/ms = 100 ko/s
      meter.record(now, now + ms, chunk);
      now += ms;
    }
    const slow = meter.bytesPerSecond!;
    // Il n'a pas à valoir exactement 100 ko/s (c'est une moyenne pondérée), mais il doit avoir
    // MARCHÉ vers le lien réel : sans mémoire bornée il resterait au-dessus de 500 ko/s.
    expect(slow).toBeLessThan(fast / 3);
    expect(slow).toBeGreaterThan(90_000);
  });

  it("oublier ne change PAS le débit à l'instant où l'on oublie", () => {
    const meter = new TransferRateMeter();
    meter.record(0, 1_000, RATE_MEMORY_BYTES);
    const before = meter.bytesPerSecond!;
    // La tranche suivante arrive au MÊME débit : la réduction ne doit rien déplacer.
    meter.record(1_000, 2_000, RATE_MEMORY_BYTES);
    expect(meter.bytesPerSecond!).toBeCloseTo(before, 6);
    // Et les accumulateurs sont bornés.
    expect(meter.bytes).toBeLessThanOrEqual(RATE_MEMORY_BYTES);
  });
});
