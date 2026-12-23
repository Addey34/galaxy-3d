import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `public/sw-guard.js` est servi tel quel et exécuté par le service worker avant Workbox : on l'exécute ici sur un
 * faux `self`. Le vrai service worker, dans un vrai navigateur, est joué par `e2e/built-pwaPublicationWindow.spec.ts`.
 */
const CODE = readFileSync(
  resolve(import.meta.dirname, '../../public/sw-guard.js'),
  'utf-8'
);
const page = () =>
  new Response('<!doctype html>', {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
const script = () =>
  new Response('export {}', {
    headers: { 'content-type': 'application/javascript' },
  });

type Worker = {
  location: { href: string };
  fetch: (request: string | URL | Request) => Promise<Response>;
  caches: {
    match: (request: string | Request) => Promise<Response | undefined>;
  };
};
function guarded(answer: () => Response | undefined): Worker {
  const worker = {
    location: { href: 'https://galaxy.example/sw.js' },
    fetch: async () => answer()!,
    caches: { match: async () => answer() },
  };
  new Function('self', CODE)(worker);
  return worker;
}
const ASSET = 'https://galaxy.example/assets/three-Ab12Cd34.js';

describe('le service worker ne garde jamais une page à la place d’un fichier', () => {
  it('reçue du réseau à l’adresse d’un fichier, une page HTML vaut une absence', async () => {
    const worker = guarded(page);
    for (const request of [
      ASSET,
      new URL(ASSET),
      new Request(ASSET),
      '/assets/x.js',
    ])
      expect((await worker.fetch(request)).status).toBe(404);
  });

  it('trouvée dans un cache à l’adresse d’un fichier, elle est ignorée', async () => {
    const worker = guarded(page);
    expect(await worker.caches.match(ASSET)).toBeUndefined();
    expect(await worker.caches.match(new Request(ASSET))).toBeUndefined();
  });

  it('laisse passer les vrais fichiers, les vraies pages, et une absence du cache', async () => {
    expect(await (await guarded(script).fetch(ASSET)).text()).toBe('export {}');
    expect(await (await guarded(script).caches.match(ASSET))!.text()).toBe(
      'export {}'
    );
    for (const url of ['https://galaxy.example/', '/index.html', '/mars/'])
      expect((await guarded(page).fetch(url)).status, url).toBe(200);
    expect((await guarded(page).caches.match('/index.html'))?.status).toBe(200);
    expect(await guarded(() => undefined).caches.match(ASSET)).toBeUndefined();
  });

  it('est chargé par le service worker, et n’est pas lui-même précaché', () => {
    const config = readFileSync(
      resolve(import.meta.dirname, '../../vite.config.ts'),
      'utf-8'
    );
    expect(config).toMatch(/importScripts: \['\/sw-guard\.js'\]/);
  });
});
