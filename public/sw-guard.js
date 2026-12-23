/* global self, URL, Response */
/*
 * Chargé par le service worker avant Workbox (`workbox.importScripts`, vite.config.ts).
 *
 * Pendant une publication, l'hébergeur sert quelques secondes un document dont un script n'est pas encore là (ou
 * n'est plus là) : son repli rend alors l'accueil, en HTML et en 200, à l'adresse du script. Workbox n'écarte que
 * les statuts d'erreur : il gardait cet HTML à la place du script, et ne le redemandait jamais. Reproduit le
 * 2026-12-23 : un visiteur passé à cet instant gardait un site cassé à chaque visite, serveur redevenu sain.
 *
 * Deux règles, pour toute adresse sous `/assets/`, où aucun fichier n'est une page :
 *   - reçu du réseau, un document HTML vaut une absence (404) : l'installation échoue et reprend plus tard ;
 *   - trouvé dans un cache, il vaut une absence aussi : un visiteur déjà touché redemande le vrai fichier.
 */
(function (worker) {
  const isAsset = (request) =>
    new URL(
      typeof request === 'string' ? request : (request.url ?? String(request)),
      worker.location.href
    ).pathname.startsWith('/assets/');
  const isPage = (response) =>
    /^text\/html\b/i.test(response?.headers.get('content-type') ?? '');

  const nativeFetch = worker.fetch.bind(worker);
  worker.fetch = async (request, init) => {
    const response = await nativeFetch(request, init);
    return isAsset(request) && isPage(response)
      ? new Response(null, { status: 404, statusText: 'Not Found' })
      : response;
  };

  const nativeMatch = worker.caches.match.bind(worker.caches);
  worker.caches.match = async (request, options) => {
    const response = await nativeMatch(request, options);
    return isAsset(request) && isPage(response) ? undefined : response;
  };
})(self);
