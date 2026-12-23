import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fetchPatiently } from '../../scripts/lib/patient-fetch.mjs';

const URL_READ = 'https://source.example/table.tab';
const reset = (): Error =>
  Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }),
  });

/** Une source qui rend ses réponses dans l'ordre, et les attentes demandées entre elles. */
function source(...answers: (Response | Error)[]) {
  const waits: number[] = [];
  let calls = 0;
  return {
    waits,
    calls: () => calls,
    options: {
      fetchImpl: async () => {
        const answer = answers[Math.min(calls++, answers.length - 1)]!;
        if (answer instanceof Error) throw answer;
        return answer;
      },
      sleep: async (ms: number) => void waits.push(ms),
    },
  };
}

describe('lire une source avec patience', () => {
  it('retente une connexion coupée, en attendant de plus en plus', async () => {
    const s = source(reset(), reset(), new Response('profil'));
    expect(await fetchPatiently(URL_READ, {}, s.options)).toEqual({
      ok: true,
      status: 200,
      body: 'profil',
    });
    expect(s.waits).toEqual([2000, 4000]);
  });

  it('retente une coupure arrivée PENDANT la lecture du corps', async () => {
    const cut = new Response(
      new ReadableStream({ start: (c) => c.error(reset()) })
    );
    const s = source(cut, new Response('entier'));
    expect((await fetchPatiently(URL_READ, {}, s.options)).body).toBe('entier');
  });

  it('retente un 503 et un 429, jamais un 404', async () => {
    const s = source(
      new Response('', { status: 503 }),
      new Response('', { status: 429 }),
      new Response('ok')
    );
    expect((await fetchPatiently(URL_READ, {}, s.options)).body).toBe('ok');
    const missing = source(new Response('absent', { status: 404 }));
    expect(await fetchPatiently(URL_READ, {}, missing.options)).toEqual({
      ok: false,
      status: 404,
      body: 'absent',
    });
    expect(missing.calls()).toBe(1);
  });

  it('finit par abandonner, en nommant la source et la raison', async () => {
    const s = source(reset());
    await expect(fetchPatiently(URL_READ, {}, s.options)).rejects.toThrow(
      `source injoignable après 5 tentatives : ${URL_READ} (ECONNRESET)`
    );
    expect(s.calls()).toBe(5);
    expect(s.waits).toEqual([2000, 4000, 8000, 16000]);
  });

  it('sert aux générateurs du contrôle hebdomadaire qui n’essayaient qu’une fois', () => {
    for (const name of [
      'atmosphere-profiles',
      'mission-index',
      'instrument-index',
      'gazetteer',
      'exoplanet-systems',
    ]) {
      const code = readFileSync(
        resolve(__dirname, `../../scripts/generate-${name}.mjs`),
        'utf8'
      );
      expect(code, name).toContain('fetchPatiently(');
      expect(code, name).not.toMatch(/[^\w.]fetch\(/);
    }
  });
});
