import { defineConfig, devices } from '@playwright/test';

/**
 * Config Playwright — tests navigateur de fumée (`e2e/`).
 *
 * Séparés des tests unitaires Vitest (`src/**\/*.test.ts`) : Vitest ne balaie que
 * `src/`, Playwright que `e2e/`. Le serveur de dev Vite est lancé automatiquement et
 * réutilisé s'il tourne déjà.
 *
 * Ces tests valident le CÂBLAGE (boot, UI, navigation) — pas les pixels ni la vitesse.
 * Or chaque test fait un `page.goto('/')` qui reboote toute l'app WebGL (Three.js +
 * décodage de textures haute résolution sur le thread principal) : un boot dure ~15-30 s et
 * ses pics de décodage bloquent le thread par à-coups. Sous charge, l'actionnabilité d'un
 * clic peut alors dépasser le timeout par défaut de 30 s pendant une pause GC/décodage.
 * On calibre donc les timeouts sur ce coût réel (sans masquer une vraie régression : un
 * scénario cassé échoue à toutes les tentatives) et on absorbe l'aléa GPU intrinsèque avec :
 *   - un seul worker + pas de parallélisme → aucune contention GPU entre onglets.
 *
 * CETTE EN-TÊTE AFFIRMAIT « les scénarios sont désormais déterministes et ne masquent plus un
 * échec local par une reprise », deux lignes au-dessus de `retries: process.env.CI ? 2 : 0`.
 * C'était faux de la CI, et le prix est mesuré (lot 24) : sur les huit derniers runs de `main`,
 * DIX scénarios distincts ne sont passés qu'au réessai, dans des jobs verts. Ce que les reprises
 * masquaient a une cause unique, mesurée, et elle est écrite dans `e2e/mainThread.ts` — le
 * chargeur masqué n'est pas le signal « l'application accepte un clic ». Les reprises restent,
 * parce qu'un runner partagé garde son aléa ; ce qui change, c'est que leur usage est désormais
 * LU après chaque fusion par `pnpm ci:health`, au lieu de rester un mot dans un journal.
 */
export default defineConfig({
  testDir: './e2e',
  /**
   * Les scénarios des pages GÉNÉRÉES vivent dans `e2e/` — donc dans le périmètre de `pnpm format`
   * et d'ESLint — mais pas dans cette suite : ils demandent un BUILD, que le job e2e ne fait pas.
   * Ils sont joués par `pnpm test:pages` (`playwright.pages.config.ts`), depuis le job `verify`
   * qui construit déjà. Le partage se fait par motif de nom, jamais par un dossier à part.
   */
  testIgnore: ['**/built-*.spec.ts', '**/device-*.spec.ts'],
  // Un seul worker : toute la suite partage un serveur Vite unique (une seule app WebGL) ;
  // le parallélisme provoquait des timeouts de chargement sous contention.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // Reprises en CI pour absorber l'aléa des machines partagées + décodage texture qui stalle
  // le thread (les scénarios lourds comme titan enchaînent 8 corps × 2 modes). 2 reprises =
  // 3 tentatives : un vrai bug échoue aux 3, un à-coup GPU/GC est absorbé.
  retries: process.env.CI ? 2 : 0,
  // Budget par test : boot (~15-30 s) + interactions + vols caméra (1,2 s chacun). En CI, le
  // runner rend en GPU LOGICIEL (SwiftShader, pas de vrai GPU) : le decodage des textures haute
  // resolution (dont la normal map 8k) est bien plus lent → on double le budget en CI pour les
  // scenarios lourds (titan, solarDebug), sans masquer un vrai bug (qui echoue quand meme aux 3
  // tentatives).
  //
  // Depuis le lot 17C, un boot coûte plus cher SUR LE SERVEUR DE DEV, et la raison est mesurée :
  // les éphémérides sont lues par PLAGES, une réponse 206 n'est jamais servie par le cache du
  // navigateur, et le serveur de dev parle HTTP/1.1 (six connexions par hôte). Les 62 plages
  // occupent donc les connexions et retardent les ressources du document, celles qu'attend
  // l'événement `load` : mesuré, `load` tombe exactement quand la dernière plage arrive
  // (17,0 s à froid, 4,7 s à chaud, contre 3,4 s avec les fichiers entiers servis par le cache).
  // C'est un artefact du serveur de DEV : en production l'hôte parle HTTP/2 et l'A/B ne montre
  // aucun écart (12,5 s contre 12,8 s, lien non bridé). Le budget local rejoint donc celui de
  // la CI au lieu de faire échouer la porte sur une machine chargée.
  //
  // REMESURÉ le 2026-09-24, phase 17D, et le paragraphe ci-dessus ne se reproduit PAS tel quel :
  // sur ce serveur de dev, trois navigations mesurées en quatre instants donnent `load` à
  // **2,4 s** alors que le chargeur de l'application ne se masque qu'à **12,3 s**. `load`
  // n'attend donc ni les plages ni les textures — un `fetch()` ne le retarde pas, et le document
  // a fini bien avant. Les trois expirations de `page.goto` observées ce jour-là (sur 105
  // navigations, sans une seule assertion en cause, et vertes au réessai isolé en 1,8 min)
  // viennent de la CONTENTION de la machine, pas de la sémantique de `load` : la même suite a
  // mis 59,5 min contre 35,8 min au lot 17C pour le même travail. Le budget reste donc celui-ci,
  // et ce qu'il faut retenir est qu'un échec de cette forme se vérifie en relançant le fichier
  // seul avant d'accuser le code.
  timeout: 120_000,
  expect: {
    // Assertions jouées pendant/juste après le boot (thread encore sous à-coups de décodage).
    timeout: process.env.CI ? 30_000 : 15_000,
  },
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5273',
    trace: 'on-first-retry',
    // Un clic peut tomber pendant une pause de décodage de texture : on laisse de la marge
    // à l'actionnabilité au lieu de subir le défaut de 30 s pile sur un à-coup.
    actionTimeout: 15_000,
    // 60 s et non 45 : cf. la note du budget par test ci-dessus, un boot de dev paie désormais
    // ses 62 plages à chaque fois. Une navigation VRAIMENT cassée échoue quand même, elle
    // n'aboutit jamais.
    navigationTimeout: 60_000,
    // Transition Éduc↔Explo instantanée en test (le morph de positions/tailles respecte
    // prefers-reduced-motion) : rend les scénarios déterministes, sans attendre le « dolly zoom ».
    //
    // MESURÉ LE 2026-10-23 : sous Playwright 1.61.1 cette option n'est pas reconnue (absente des
    // types de test) et la page voyait `prefers-reduced-motion: no-preference` ; sous 1.64.1
    // (Chromium 156) elle s'applique et la page voit `reduce`. Deux scénarios qui exigent du
    // mouvement (`textureLoadState.spec.ts`, `surfaceImagery.spec.ts` pour Mars) imposent donc
    // `contextOptions: { reducedMotion: 'no-preference' }`, valable dans les deux versions.
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'chromium',
      // En rendu logiciel le coût d'une image est un nombre de PIXELS : 1024 x 576 au lieu des 1280 x 720 de
      // « Desktop Chrome », soit 36 % de moins à format égal (issue #656). PAS plus petit : sous 1 024 px de
      // grand côté l'application se croit sur un petit appareil (`config/engine.ts::isLowPowerDevice`), donc
      // rendu allégé et nuages à la demande, et ces scénarios ne jugeraient plus le bureau. Un scénario qui
      // vérifie une mise en page impose sa propre taille.
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1024, height: 576 },
      },
    },
  ],
  // Port dédié aux tests (5273) + strictPort : évite toute collision avec un autre
  // serveur de dev sur 5173 (que `reuseExistingServer` réutiliserait à tort).
  webServer: {
    command: 'pnpm exec vite --port 5273 --strictPort',
    url: 'http://localhost:5273',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
