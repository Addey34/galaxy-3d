import { describe, expect, it } from 'vitest';
import { TransferEndLookup, type ResourceEntrySource } from './networkTiming';

/**
 * LA FIN DU TRANSFERT, PAS LA REPRISE DU FIL PRINCIPAL (GAL-CI-RELIABILITY-001).
 *
 * `TransferEndLookup` apparie une requête à l'entrée Resource Timing qu'elle a produite. Une
 * source de test remplace l'observateur du navigateur : ce qui est vérifié ici est
 * l'appariement, la réclamation et les refus, pas Chromium.
 */
const URL_A = 'https://data.example/assets/ephemerides/mars.abc.bin';
const URL_B = 'https://data.example/assets/ephemerides/venus.def.bin';

interface Entry {
  name: string;
  startTime: number;
  responseEnd: number;
}

function sourceOf(batches: Entry[][]): ResourceEntrySource {
  let next = 0;
  return { take: () => batches[next++] ?? [] };
}

describe('TransferEndLookup', () => {
  it('rend la fin du transfert de la requête, pas celle de la lecture', () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([[{ name: URL_A, startTime: 100, responseEnd: 105 }]])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 99)).toBe(105);
  });

  it('ne garde que les adresses annoncées', () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([[{ name: URL_B, startTime: 100, responseEnd: 105 }]])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_B, 99)).toBeNull();
  });

  it("réclame l'entrée : deux requêtes sur le même fichier ont chacune la leur, dans l'ordre", () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([
        [
          { name: URL_A, startTime: 100, responseEnd: 105 },
          { name: URL_A, startTime: 300, responseEnd: 306 },
        ],
      ])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 99)).toBe(105);
    expect(lookup.endOf(URL_A, 99)).toBe(306);
    expect(lookup.endOf(URL_A, 99)).toBeNull();
  });

  it("ignore une entrée antérieure à l'appel (une requête précédente du même fichier)", () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([[{ name: URL_A, startTime: 10, responseEnd: 15 }]])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 200)).toBeNull();
  });

  it('une entrée qui arrive APRÈS la question est trouvée à la suivante', () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([[], [{ name: URL_A, startTime: 100, responseEnd: 105 }]])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 99)).toBeNull();
    expect(lookup.endOf(URL_A, 99)).toBe(105);
  });

  it('refuse une réponse opaque (fin à zéro) et des valeurs absurdes', () => {
    const lookup = new TransferEndLookup(() =>
      sourceOf([
        [
          { name: URL_A, startTime: 100, responseEnd: 0 },
          { name: URL_A, startTime: Number.NaN, responseEnd: 120 },
        ],
      ])
    );
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 99)).toBeNull();
  });

  it("sans source (Node, vieux navigateur), ne répond jamais : la mesure d'avant reste", () => {
    const lookup = new TransferEndLookup(() => null);
    lookup.watch(URL_A);
    expect(lookup.endOf(URL_A, 0)).toBeNull();
  });

  it("ne crée la source qu'à la première annonce", () => {
    let created = 0;
    const lookup = new TransferEndLookup(() => {
      created += 1;
      return null;
    });
    expect(created).toBe(0);
    lookup.watch(URL_A);
    lookup.watch(URL_B);
    expect(created).toBe(1);
  });
});
