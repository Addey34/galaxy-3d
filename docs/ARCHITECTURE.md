# Architecture — Solar System 3D

> Vue d'ensemble et arborescence : [`README.md`](../README.md). Invariants à respecter et marche
> à suivre pour contribuer : [`CONTRIBUTING.md`](../CONTRIBUTING.md). Cette page documente
> l'ordre exact de la boucle par frame, la propriété des ressources, la carte CSS, le contrat de
> sécurité et le pipeline de contenu.

## Boucle par frame

```text
requestAnimationFrame
  -> tween caméra
  -> OrbitalMechanics (date + positions)
  -> éclairage physique / occultation en Exploration
  -> frustum culling + rotation des corps + shaders
  -> suivi caméra
  -> LOD textures périodique
  -> callbacks UI (labels, petits corps, distance cible)
  -> rendu WebGL
```

## Index des répertoires

| Répertoire                 | Responsabilité                                                                                        | Dépendances autorisées                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/config`               | Catalogues et réglages moteur                                                                         | Données pures et types partagés                                                                 |
| `src/core`                 | Horloges, repères, échelles, éphémérides, mécanique orbitale                                          | Three.js seulement à la frontière service                                                       |
| `src/components/systems`   | Renderer, caméra, textures, éclairage, animation                                                      | Three.js et config                                                                              |
| `src/components/celestial` | Construction et disposal des meshes/couches                                                           | Three.js, config et TextureSystem                                                               |
| `src/ui`                   | Contrôles DOM et overlays projetés                                                                    | DOM, i18n et PublicAPI                                                                          |
| `src/i18n`                 | État de locale et traduction statique/dynamique                                                       | DOM seulement dans `dom.ts`                                                                     |
| `src/utils`                | Helpers navigateur transverses et logging                                                             | Pas d'orchestration applicative                                                                 |
| `src/seo`                  | Pages d'atterrissage par corps et par éclipse, pages `/methodology` et `/sources`, sitemap, vignettes | Catalogue seulement — **jamais chargé par l'application**, tenu par `src/seo/buildOnly.test.ts` |
| `scripts`                  | Génération d'assets réservée aux mainteneurs                                                          | Node.js et dépendances de dev                                                                   |

## Propriété des ressources

- `SceneSystem` possède scène, renderer, lignes d'orbite et corps construits.
- `TextureSystem` possède le cache de textures GPU et les promesses de chargement.
- `CelestialObject` possède géométries et matériaux et se désinscrit d'`AnimationSystem` lors de `dispose()`.
- `AnimationSystem` annule le RAF, vide ses callbacks et son cache d'updatables.
- `SolarSystemApp.dispose()` orchestre le nettoyage dans l'ordre inverse de l'initialisation.

Toute nouvelle ressource doit avoir un propriétaire unique et un chemin de libération explicite.

## Carte CSS

`src/styles.css` est volontairement une seule feuille déployable. Ses sections sont ordonnées par
propriétaire de mise en page : surface de scène partagée et règles d'input navigateur ; nav du
haut ; sélecteur de mode ; loader/erreur ; aide/langue/crédits ; panneau temps/lecture ; visite
guidée ; overrides mobile ; options d'orbite ; labels Exploration projetés et fiche corps.

Les variables partagées `.scene-panel` sont le contrat visuel des overlays : un composant peut
surcharger son accent ou sa géométrie, mais ne doit pas dupliquer la surface, la bordure, le flou
et l'ombre de base. Les règles mobiles désactivent le flou de fond coûteux, bornent la largeur des
panneaux au viewport, préservent des cibles tactiles classe 44px, et gardent les contrôles de mode
au-dessus du panneau temps.

`overlayCoordinator.ts` possède l'exclusivité contextuelle (fiche corps, options d'orbite,
événements et aide se ferment mutuellement). `timePanel.ts` compose le deck de commande persistant.
Quand on ajoute un sélecteur, vérifier son producteur dans `index.html` ou `src/ui` — les labels
dynamiques d'`exploHud.ts` peuvent être absents du HTML statique tout en étant vivants. Préférer
l'état de classe à l'état de style inline pour que le clavier et les audits d'accessibilité
automatisés observent le même résultat.

## Contrat de sécurité

Cloudflare Pages (depuis le 2026-10-26 ; Firebase Hosting avant) fournit CSP et en-têtes de durcissement : `scripts/prepare-pages.mjs` dérive le fichier `_headers` du bloc `**` de `firebase.json`, qui reste la source déclarative. L'application doit
donc garder scripts et styles externes et ne jamais réintroduire de gestionnaires d'événements
inline. Le texte utilisateur est assigné via `textContent` ; pas de parsing HTML pour du contenu
traduit ou dérivé du réseau.

Le manifeste Horizons est traité comme une entrée non fiable : schéma, plages numériques, nom de
fichier binaire haché et URL same-origin sont vérifiés avant de charger un binaire. Les liens
externes vers un corps sont restreints aux hôtes Wikipedia HTTPS, toujours avec `noopener
noreferrer`.

Ces contrôles ne font pas d'un front public un coffre secret : clés API, identifiants et fichiers
de compte de service restent hors du bundle client et sont ignorés par Git.

**Ces en-têtes sont désormais TENUS, au commit et après déploiement.** Ils ne l'étaient pas :
leur disparition ne casse rien, ne ralentit rien, et ne se voit qu'en interrogeant le site à la
main — une en-tête retirée par inadvertance ne se manifeste que le jour où elle aurait servi.
`src/config/hostingPayload.test.ts` exige les huit sur le bloc `**` et refuse une CSP qui
passerait la liste sans rien protéger (`default-src *`), parce que vérifier la présence d'une clé
ne dit rien de sa valeur.

Le même test garde le **cache**, et celui-là est sans retour arrière : `/assets/**` porte un cache
immuable d'un an, ce qui est juste puisque ces noms sont hachés, mais les vignettes de partage ont
un nom STABLE et des octets réécrits à chaque build. Les faire tomber sous cette règle figerait
une image fausse chez tous ceux qui l'ont déjà vue, et aucun redéploiement ne la corrigerait.
Tout cache long déclaré hors de `/assets/` est donc refusé.

Enfin, `scripts/check-deployed-bundle.mjs` tourne en CI **après** le déploiement : il récupère
l'index servi et compare le nom haché de l'entrée applicative à celle qu'on vient de construire,
puis vérifie l'en-tête de cache d'une vignette. Il ne bloque rien — il tourne après, il ne peut
rien empêcher — mais il transforme une question qu'il fallait penser à se poser en une réponse
qui s'affiche. « CI verte » ne dit rien de ce qui est en ligne, et lire la pastille globale d'un
run au lieu du job qui déploie a produit deux affirmations fausses sur l'état de la production.

Le script est BORNÉ : chaque requête expire (15 s par défaut, `FETCH_TIMEOUT_MS`, bornes validées
dans `scripts/deployed-bundle-limits.mjs`, code 2 si un réglage est invalide), son corps n'est jamais
laissé ouvert, et l'étape CI porte son propre `timeout-minutes: 4` pour un pire cumul de 185 s. Le
2026-11-16 le processus n'était pas sorti après ses quatre « OK » (corps de la vignette ni lu ni
annulé, aucun délai) et avait consommé les six minutes restantes du job. Il sort de lui-même, jamais
par `process.exit()` (libuv plante sous Windows). `src/config/checkDeployedBundle.test.ts` le lance
contre un serveur local (corps inachevé, serveur muet, lecture bloquée, ancien bundle, cache long).

## Pipeline de contenu et d'assets

Le catalogue est organisé en trois niveaux : données (position, époque, référentiel, rayon,
orientation, source, incertitude), représentation (sphère, couche texturée, anneau, particules ou
futur modèle 3D), présentation (labels, fiche, couleur, filtres, aides de navigation).

**Depuis le lot 7 (phase 4), le catalogue est de la donnée, pas du TypeScript.** Chaque corps est
une fiche JSON dans `src/registry/entities/` (un fait = un seul objet : valeur, unité, source,
méthode, `asOf`, incertitude, ou `published: false` + raison ; un calcul se DÉCLARE par une forme
nommée sur un ensemble fermé, `{"$deg": 7.25}`, `{"$gm": …}`, connu de `src/registry/load.ts`),
l'ordre de premier niveau est `order.json` et les satellites sont la liste de leur fiche parente.
`src/registry/load.ts` reconstruit le `CelestialConfig` à l'identité de bits près, et
`config/bodies.ts` ne garde que du code : dérivation des chemins de texture et contrôles
structurels. Ajouter un corps = ajouter une fiche et régénérer les artefacts de relevé
(`pnpm facts:snapshot`, `pnpm ephemeris:validate`) — corps d'épreuve livré : 16 Psyché, ajoutée
sans toucher une ligne de TypeScript, fiche et artefacts régénérés par script uniquement.

Les corps naturels sont ajoutés au catalogue avant leurs assets. Les textures JPEG suivent
`public/assets/textures/{body}/{body}_{layer}_{quality}.jpg` (snake_case ; le chemin est dérivé de
la clé du corps par `catalog.texturePath`, jamais écrit à la main). Modèles GLB, missions,
populations et ciel profond attendent une capacité de rendu typée, un propriétaire GPU, une
politique LOD et un fallback avant d'entrer dans le catalogue — voir `docs/UNIVERSE_CATALOG.md`
pour la matrice complète des familles, assets et candidats.

`generate-horizons-ephemerides.mjs` télécharge des vecteurs JPL Horizons fixes et écrit le
manifeste local plus les binaires hachés ; ces fichiers générés vivent dans
`public/assets/ephemerides` car le déploiement doit fonctionner sans appel réseau NASA au
démarrage. `resize-textures.mjs` crée les résolutions dérivées manquantes sans jamais écraser une
destination existante — outil mainteneur, pas partie du bundle navigateur. Ne pas ajouter de
rapports générés, fichiers temporaires, identifiants ou état Firebase local au dépôt : `.gitignore`
couvre ces sorties, les éphémérides et textures commitées restent des assets de déploiement
intentionnellement suivis.

## Checklist de changement

1. Étendre la configuration/catalogue en premier.
2. Garder les calculs purs dans `src/core` et ajouter un test Vitest déterministe.
3. Donner à chaque ressource Three.js un propriétaire unique et un chemin de disposal explicite.
4. Utiliser les API DOM et des nœuds de texte traduits pour la sortie UI.
5. Ajouter ou mettre à jour un contrat Playwright pour tout comportement UI/WebGL visible.
6. Lancer `pnpm verify`, `pnpm build`, et l'e2e ciblé ; `pnpm verify:all` pour une release ou un
   changement UI substantiel.

Voir aussi [`TESTING.md`](./TESTING.md).

## Position d'un corps — quelle source, quelle interpolation

Quatre défauts livrés se sont logés dans cette chaîne sans qu'aucun ne produise d'erreur ni de
log : une position fausse reste une position. Les règles ci-dessous sont donc écrites une fois
ici, et chacune est verrouillée par un test nommé.

### Les sources, par ordre de priorité

`OrbitalMechanics._positionAU` essaie dans cet ordre, et le premier qui répond gagne :

| Source                                        | Pour qui                                                                                                                                                    | Remarque                                                                                                                                               |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Binaire Horizons (`HorizonsEphemerisService`) | planètes (dont Jupiter et Uranus depuis le lot 2b), naines, satellites, sondes, et depuis le lot 11 tous les petits corps du catalogue                      | états exacts à pas fixe par fichier (4 jours en général, 1 jour pour 5 sondes, 4 à 64 jours pour les petits corps : cf. « Binaires des petits corps ») |
| Noyau SPK (optionnel, `VITE_SPK_KERNEL_URL`)  | lunes de Saturne de SAT441                                                                                                                                  | prime sur les binaires quand il est actif                                                                                                              |
| `JupiterMoons()` d'astronomy-engine           | Io et Europe ; Ganymède et Callisto hors de la couverture de leur fichier                                                                                   | vecteurs jovicentriques directs                                                                                                                        |
| Éphéméride astronomy-engine (`astroBody`)     | la Lune, Io et Europe (plus précis que tout fichier abordable, mesuré au lot 12), le Soleil, et le repli des planètes hors de la couverture de leur fichier | théorie planétaire                                                                                                                                     |
| Éléments képlériens du catalogue              | **repli** d'un petit corps hors de la couverture de son binaire, et de tout satellite                                                                       | cf. « le repli » ci-dessous                                                                                                                            |

Une position issue d'un binaire passe d'abord `isPlausibleRelativePosition` /
`isPlausibleHeliocentricPosition`, qui bornent la distance **des deux côtés**. La borne basse
n'est pas décorative : c'est son absence qui a laissé Encelade osciller d'un facteur 11,4 en
distance à Saturne pendant des mois, sous un garde-fou censé attraper exactement ça.

La borne héliocentrique d'un corps qui a des éléments est **[q/2 ; 2Q]** (périhélie, aphélie),
comme la borne relative, et non plus [a/2 ; 2a]. Celle-ci ne vaut que pour une orbite presque
circulaire : mesurée au lot 11 sur les vecteurs Horizons à un jour de 1900 à 2100, elle aurait
refusé Sedna **tous les jours** (a = 506 UA, le corps entre 76 et 132 UA) et Halley 5 284 jours
autour de ses périhélies. Un binaire exact aurait été écarté en silence au profit des éléments.
`ephemerisPlausibility.test.ts` balaie désormais 2 000 dates de chaque binaire héliocentrique
(il ne regardait que la date du milieu, où Halley passait).

**Tout est mesuré contre JPL Horizons** par `pnpm ephemeris:validate`
(`scripts/validate-against-horizons.mjs`, rapport dans `reports/`, non versionné, et un résumé
versionné `src/config/horizons-validation-summary.json` que publie `/methodology`) : erreur
moyenne, médiane, p95, max par corps et par source, en km et en rayons.

### Une seule échelle de temps : `core/timeScale.ts`

Une `Date` est lue en UTC ; TT = UTC + table des secondes intercalaires depuis 1972, **figée à
69,184 s après 2017** (ce que fait Horizons pour `TIME_TYPE=UT`, et l'hypothèse défendable
depuis l'abandon des secondes intercalaires voté en 2022) ; avant 1972, UT1 et le ΔT historique
d'Espenak-Meeus. Le module installe cette convention dans astronomy-engine
(`SetDeltaTFunction`) à son import, et fournit la seule conversion vers TDB (binaires, SPK).
Trois chemins avaient chacun la leur : le SPK et astronomy-engine extrapolaient ΔT (383 s en
2175), d'où Titan à 1 733 km en 2175 pour une erreur de noyau de quelques km, et Mercure à
51 000 km en 2400. `timeScale.test.ts` exige l'import dans tout module qui passe une date à
astronomy-engine.

### Interpolation entre deux échantillons : jamais une cubique seule

Un fichier Horizons est échantillonné à pas fixe. L'interpolation de Hermite entre deux états
suppose un mouvement **lisse sur l'intervalle**, hypothèse fausse dès que le corps y fait
plusieurs tours. Avec le pas de 4 jours livré, 22 des 24 satellites du catalogue ont une période
plus courte que ce pas, et la cubique ne reconstruisait alors plus rien : Phobos balayait 2° au
lieu de 360° sur une période.

`HorizonsEphemerisService` choisit donc son interpolation d'après le nombre d'échantillons par
révolution, calculé sur la période **catalogue** (stable) et non sur la période osculatrice de
l'état courant (erratique dès que le mouvement n'est pas à deux corps) :

- **≥ 100 échantillons/orbite** → Hermite cubique (planètes, sondes).
- **< 100** → `twoBodyPropagation.ts` : les deux états qui encadrent la date sont propagés le long
  de leur conique, l'un vers l'avant l'autre vers l'arrière, puis fondus en smoothstep. Chaque
  ancre reste exacte à l'échantillon (poids 0 puis 1, dérivée nulle aux deux bouts → raccord C¹),
  donc les perturbations réelles restent portées par les données. **On ne remplace pas les
  données par un modèle, on les relie par la bonne courbe.**

Le seuil a longtemps valu 5, mesuré alors que la dynamique portait encore les deux biais
ci-dessous ; remesuré ensuite palier par palier contre Horizons : Hypérion 5 455 → 65 km,
Néréide 50 → 12, Japet 47 → 39, et Mars (172 éch./orbite), où la cubique repasse devant.

Deux biais retirés, parce qu'ils faisaient perdre la dynamique pour de mauvaises raisons :

- **Le ballant autour d'un barycentre** (`BodyDynamics.reflex`, `config/gravity.ts`). Un
  satellite de plus de 5 % de sa planète la fait tourner hors d'elle : Charon promène Pluton sur
  ~2 100 km en 6,39 jours, que 4 jours ne résolvent pas (Pluton 579 km d'erreur, ses petites
  lunes 460 à 570). Les échantillons étant exacts, le barycentre l'est aussi à chaque
  échantillon (B = P + q·C) : on interpole la série lisse et on rajoute le ballant à la date
  depuis le binaire de Charon. Pluton 579 → 1,9 km, sans un octet d'asset.
- **La période osculatrice sous J2** (`MEAN_MOTION_PROPAGATION`). Près d'une planète aplatie,
  l'état osculateur surestime a, donc la période (Mimas 5 355 ppm) : la conique est parcourue au
  rythme moyen, facteur constant par fichier. Liste déclarée et non règle, parce que mesurée
  corps par corps : ailleurs la correction dégrade (Titan 19 → 33 km).

La propagation a besoin d'un μ : `config/gravity.ts` le dérive des masses du catalogue, avec la
règle du problème à deux corps relatif : **la masse du parent plus tout ce qui orbite à
l'intérieur de l'orbite du corps, lui compris**. Charon pèse 12,2 % de Pluton : l'ignorer donnait
13° d'erreur de phase par pas.

**SPK** : la façade synchrone (`SpkWorkerEphemerisProvider`) et le Worker choisissent leurs
segments par la même fonction, `planSpkSegments` (segment direct, sinon centre commun). La façade
n'indexait que les paires directes ; SAT441 ne stockant les lunes que par rapport au barycentre
de Saturne, aucune position n'était jamais demandée, même noyau activé.

### Binaires des petits corps (lot 11)

Les quatorze corps que seuls leurs éléments plaçaient (erreur moyenne de 1,4e4 km pour Sedna à
1,7e8 km pour Bennu sur 1900-2100) ont un binaire, produit par
`scripts/generate-horizons-ephemerides.mjs --only …`. L'écart mesuré en production tombe à
quelques km pour chacun ; les chiffres font foi sur `/methodology`, pas ici. Trois décisions :

- **Le pas est choisi par corps, et mesuré.** C'est le plus grossier dont l'interpolation, par
  le chemin même du service, reste sous 20 km d'écart MAXIMAL à des vecteurs Horizons au pas
  d'un jour sur toute la plage (l'écart maximal déjà accepté du fichier de Cérès), jamais plus
  fin que 4 jours. Transneptuniens à 64 jours, astéroïdes de la ceinture à 8 ou 16, géocroiseurs
  et Halley à 4 (leur écart maximal vient des rencontres avec la Terre ou du périhélie). Le
  tableau de mesure est en commentaire dans le générateur. Coût : 6,4 Mo, contre 12,3 au pas
  uniforme de 4 jours.
- **La requête est coupée à l'époque de la solution** (`splitAtSolutionEpoch`). Pour un petit
  corps qu'il intègre, Horizons rend une position qui dépend de l'ÉTENDUE de la requête : une
  requête 1900-2101 coïncide avec une requête courte au début de la plage et s'en écarte ensuite,
  comme une intégration partie de la première date. Itokawa, qui croise souvent la Terre,
  s'écartait ainsi de 14 663 km en 2098. Coupée à l'époque (lue dans la ligne `EPOCH=` de
  l'en-tête), chaque moitié part de la solution et l'écart tombe sous 3 km. Bennu est l'exception
  déclarée : Horizons le lit dans le fichier de trajectoire de la mission OSIRIS-REx, sans ligne
  EPOCH, et la requête longue n'y dérive pas (0,0 km).
- **La validation a le même défaut, et il est corrigé au même endroit.** Une liste de 48 dates
  étalée sur deux siècles se comporte comme la requête longue : le binaire d'Itokawa s'en
  écartait de 775 km en moyenne, et de 3,7 km de requêtes courtes, une par date. La référence
  mesurait sa propre dérive. `validate-against-horizons.mjs` coupe donc ses listes à l'époque
  pour tout corps qui en a une. La référence corrigée mesurait Cérès, Éris, Hauméa et Makémaké,
  dont les binaires étaient antérieurs à la coupure, 0,5 à 1 km plus loin ; régénérés coupés
  (lot 11b), ils passent sous leurs valeurs d'avant (Éris 0,32 km en moyenne).

**Chargés au démarrage, comme les autres, par décision mesurée.** Un chargement à la demande
aurait placé le corps sur ses éléments jusqu'à l'arrivée du fichier, puis l'aurait fait sauter
(jusqu'à 1,7e8 km pour Bennu), ou exigé un état « position en attente » qui n'existe nulle part.
Mesuré A/B sur le même build, ancien manifeste servi contre nouveau (`page.route`, réseau bridé
par CDP) : +6,4 Mo servis (32,57 → 38,96 Mo d'éphémérides), aucun écart sans bridage, +1,0 s à
50 Mbit/s (16,1 → 17,0 s jusqu'au loader caché), +5,4 s à 10 Mbit/s (36,7 → 42,1 s). **Les
éphémérides pèsent désormais environ les trois quarts des octets du démarrage** : les charger
toutes à la demande est un chantier à part entière, qui demanderait sa conversation de
conception.

### Pas optimisé pour tous les fichiers, et parité (lot 12)

La règle du lot 11 (le pas le plus grossier sous 20 km d'écart maximal d'interpolation, mesuré
par le code même du service) s'applique à **tous** les fichiers, pas seulement aux nouveaux.
Mesuré en décimant chaque fichier livré contre ses propres échantillons : Cérès passe à 16 jours,
Éris, Hauméa et Makémaké à 64, Mars, Déimos et Triton à 8. Rien d'autre ne tient : Pluton
tiendrait 32 jours, mais son ballant se lit sur Charon à la même grille, et les petites lunes de
Pluton ne tiennent pas plus de 4 jours ; les géantes, les autres lunes et les sondes dépassent
20 km dès le double du pas.

Parité : un corps qu'astronomy-engine plaçait seul reçoit un fichier **quand il fait mieux**,
mesuré contre des vecteurs Horizons à un jour, dans le même repère. Mercure, Vénus et le
barycentre Terre-Lune (où la Terre est dessinée) à 8 jours, Ganymède à 2, Callisto à 4. La Lune,
Io et Europe n'en ont pas, et c'est mesuré : à un pas abordable leur interpolation reste au-dessus
d'astronomy-engine (Lune 86 km au pas de 2 jours contre 10,8 ; Io 362 au mieux contre 218 ;
Europe 250 contre 119). Pour eux, la parité est la position mesurée contre Horizons, qu'ils ont.
Les chiffres de production font foi sur `/methodology`. **La portée de cette méthode a une limite, mesurée au lot 26** : une décimation de vecteurs au pas d'UN JOUR ne peut rien dire d'un satellite dont la période est plus courte qu'un jour, puisque la référence elle-même replie l'orbite. Les quatorze binaires sous-échantillonnés n'ont donc pas été atteints par elle ; voir la section suivante. Poids, en octets exacts du manifeste :
4,46 Mo économisés sur les fichiers existants, 3,96 Mo ajoutés (dont Ganymède, 1,76 Mo au pas de
2 jours), soit 38,94 → 38,45 Mo pour cinq fichiers de plus ; démarrage inchangé à la mesure
(16,9 s à 50 Mbit/s, 41,5 s à 10).

### L'écart d'un satellite se mesure contre l'ARC PROPAGÉ (lot 26)

Sous le seuil d'Hermite, le service propage une conique à deux corps depuis l'échantillon
encadrant. L'écart ne dépend donc pas de QUAND on regarde mais de la durée propagée depuis le
nœud le plus proche, et c'est ce que mesure `pnpm ephemeris:propagation`. Sur Amalthée :

| distance au nœud   | écart moyen           |
| ------------------ | --------------------- |
| 0 à 0,005 j        | **12,7 km**           |
| 0,01 à 0,02 j      | 263 km                |
| 0,04 à 0,08 j      | 851 km                |
| au-delà de 0,125 j | ~1 100 km, **saturé** |

**Deux régimes**, et c'est ce qui explique qu'un pas seize fois plus fin (4 j vers 6 h) n'ait
divisé l'écart que par deux : 6 h propage encore jusqu'à 0,125 jour, soit toujours dans la
saturation. Un pas n'achète quelque chose que s'il maintient l'arc dans le régime linéaire.

Trois choses ont été ÉCARTÉES par la mesure, et non par un avis :

- **le démarrage n'est pas la contrainte.** Depuis la phase 17C les fichiers se lisent par
  fenêtres `Range` : chacune de ces lunes coûte 336 octets au démarrage, 816 au pas d'une heure ;
- **rétrécir la couverture pour financer un pas fin dégraderait tout le reste du temps**, parce
  que le repli képlérien est bien pire que le binaire grossier (Mimas : 504 rayons contre 4,3) ;
- **aucun réglage à zéro octet ne reste.** Le facteur `meanMotionScale` a été balayé sur
  Amalthée (1,0060 rend 1 181 km, 1,0069219 — la valeur publiée — 1 100, 1,0081 1 225) : il est
  déjà à son optimum.

Reste le coût en OCTETS LIVRÉS, et il est économique : Firebase facturait la somme des versions
retenues (SUPERSEDED 2026-10-26 : Galaxy est sur Cloudflare Pages, mais le budget d'octets livrés reste la contrainte, les actifs lourds étant servis par le Worker et la VM). `src/config/ephemerisStepBudget.ts` porte donc la règle, l'arithmétique du coût et la
liste des refus DÉCLARÉS, que `pnpm inventory:gaps` imprime à côté du manque qu'ils expliquent :
un manque ne s'y lit jamais sans sa raison. Le coût n'y est pas écrit, il se dérive du pas, et
sa garde rougit si un corps s'améliore, se dégrade, ou si un chiffre dérive du relevé committé.

Le générateur sait désormais EXÉCUTER une telle décision : il exprime un pas en minutes (le
précédent arrondissait en heures, donc tout pas sous une heure partait en `'0 h'` et Horizons
rendait sa page d'erreur) et découpe une demande trop longue en tranches dont les frontières se
prennent sur la GRILLE DU FICHIER (`JD <nœud>`), jamais sur une date recalculée, qui dériverait
de ~69 s entre TDB et UT. Le chemin découpé rend un fichier identique octet pour octet au chemin
d'un bloc, vérifié sur Encelade.

### Le repli képlérien

Il sert quand un binaire manque, sort de sa couverture ou échoue au test de plausibilité —
notamment si les assets ne se chargent pas, auquel cas il travaille **aux dates courantes**.
Deux règles :

- **Le corps central n'est pas le Soleil.** `kepler.ts` déduit sinon le mouvement moyen de la
  constante de Gauss, soit μ☉ : un satellite tournait de 32× à 11 661× trop vite. Passer
  `periodDays` est obligatoire pour tout `relativeOrbitalElements`.
- **Cette période est la période SIDÉRALE MOYENNE, pas l'osculatrice.** Mimas, Téthys, Dioné,
  Hypérion, les lunes d'Uranus, Protée, Amalthée et Phobos portaient 2π√(a³/μ) de leur état,
  faux de 47 à 6 957 ppm : phase aléatoire en quelques semaines. Elle vient de
  `derive-relative-elements.mjs --mean-motion` (taux moyen mesuré sur 200 ans de binaire, qui
  retrouve les périodes publiées par JPL), et la rotation des lunes synchrones la reprend au
  chiffre près (`bodies.test.ts`). Horizon de validité mesuré et tenu par
  `relativeElements.test.ts` : ≤ 12 % du rayon orbital à 10 ans, sauf Mimas (résonance avec
  Téthys), Hypérion (chaotique) et Miranda (plan qui précesse). Le repli n'est pas coupé au-delà :
  `null` gèlerait le corps en Éduc et le cacherait dans sa planète en Explo.
- **Les angles sont ÉCLIPTIQUES.** Les valeurs publiées le sont souvent par rapport à l'équateur
  de la planète, et rien ne distingue les deux dans un fichier de config : 8 jeux sur 20 étaient
  dans le mauvais repère. Ne pas les saisir à la main : `scripts/derive-relative-elements.mjs`
  (`pnpm ephemeris:elements`) les dérive des états exacts des binaires.

Pour les petits corps héliocentriques (`config/smallBodies.ts`), chaque jeu est l'osculateur
Horizons **exactement** à son époque (`pnpm ephemeris:small-body`), comparé à un vecteur
Horizons à cette époque par `smallBodies.test.ts` (Cérès, Éris, Hauméa, Makémaké et Pluton
étaient faux dès l'époque : Cérès à 5,8e8 km). Au-delà de Neptune ils sont **barycentriques**
(`barycentric: true`, `--center 500@0`, μ augmenté des planètes, barycentre ajouté par
astronomy-engine) : l'osculateur héliocentrique y porte le réflexe solaire de 12 ans (Éris
2,5e7 km sur 1900-2100 en héliocentrique, 1,1e4 en barycentrique ; l'inverse pour Cérès).

### Ligne d'orbite : répartir les points, pas le temps

`computeOrbitPoints` échantillonne une période. Uniformément **dans le temps**, la deuxième loi
de Kepler place presque tous les points près de l'aphélie : Halley (e = 0,967) se retrouvait avec
une corde droite de 130° en travers du périhélie, et la courbe n'atteignait jamais sa distance
minimale. Les points sont donc répartis uniformément en **anomalie excentrique** dès que
e ≥ 0,2 — seule la répartition change, jamais la courbe.

Trois règles de plus, trouvées au lot 11 quand les corps excentriques ont reçu un binaire, et
toutes invisibles tant que corps et ligne venaient des mêmes éléments :

- **La phase 0 tombe sur la date affichée.** L'anomalie moyenne courante est recalculée depuis
  l'anomalie excentrique résolue : `solveKepler` ramène M dans [-π ; π], et la valeur brute,
  qui compte les tours depuis l'époque, décalait chaque date de la ligne d'un nombre entier de
  périodes. Halley en 2026 était tracé sur sa révolution de 1950, à 2e7 km du corps.
- **L'orbite qui répartit les points est celle de la source qui les fournit.** Ligne tirée d'un
  binaire héliocentrique : orbite osculatrice de son état à la date (vitesse par différence
  centrée). Ligne tirée des éléments : les éléments. Répartie par les éléments alors qu'elle
  venait du binaire, la ligne de Halley s'ouvrait de 24° à son périhélie de 2061 en Éducatif.
- **Quand le binaire répond à la date sans couvrir toute la période, la ligne est la conique
  osculatrice de son état** (`osculatingOrbitPoints`), et non plus les éléments. Sinon le corps
  (binaire) et sa ligne (éléments) venaient de deux sources, et leur écart devenait l'écart
  entre le corps et sa propre orbite : 1,5e8 km pour Halley de 1900 à 1938 et de 2063 à 2100,
  jusqu'à 3e6 km pour les astéroïdes dans leur première et leur dernière demi-période, Cérès
  comprise. Pas pour les éléments **barycentriques** (transneptuniens) : leur état
  héliocentrique porte le ballant du Soleil, et leurs éléments ne s'écartent du corps que de
  2,4e6 km au plus (Quaoar en 1900, à 43 UA : 0,02°).

### Trajectoires ouvertes : les objets interstellaires

1I/ʻOumuamua, 2I/Borisov et 3I/ATLAS suivent une hyperbole (e > 1). Ils ne passent **pas** par
`OrbitalMechanics` ni par le catalogue : pas de mesh (quelques centaines de mètres, invisibles à
vraie échelle), donc couche instrument 2D, `ui/interstellarOverlay.ts`. Quatre règles :

- **Le solveur n'est pas celui de l'ellipse.** `solveHyperbolicKepler` résout
  `M = e·sinh F − F` ; M n'est pas un angle et ne se réduit **jamais** modulo 2π (Horizons donne
  818° pour 3I à son époque). `keplerianPositionEcliptic` aiguille sur e > 1 ; a est négatif,
  convention Horizons.
- **La POSITION vient d'un fichier Horizons depuis le 2026-10-08**, les éléments ne servant
  plus que de repli tant que le fichier n'est pas arrivé. Une seule règle,
  `interstellarSceneAU` (`config/interstellar.ts`), lue par le marqueur ET par l'ancre que la
  caméra suit. Pas MESURÉ par objet contre Horizons au pas d'une heure sur ±20 jours autour du
  périhélie : 1I (0,26 UA) tient en 141 km au pas d'un jour et monterait à 32 853 km à
  4 jours ; 2I (2,9 km) et 3I (36,8 km) tiennent à 4 jours. Sur toute la fenêtre, la
  validation donne une médiane de 0,02 à 0,03 km (30 km au pire, 3I), contre 4 à 8,7 MILLIONS
  pour les éléments. Cette décision renverse celle de la ligne 22.7 (2026-09-29, écrire l'écart
  plutôt que le combler, `config/interstellarAccuracy.ts`, marquée SUPERSEDED) : le gain y était
  jugé sous-pixel, mais le marqueur et une ligne tracée par l'AUTRE source se seraient séparés
  de plusieurs unités de scène loin du périhélie.
- **La LIGNE suit le même fichier, demandé à l'affichage.** Une trajectoire est masquée par
  défaut ; cochée, la couche demande au service l'intervalle ENTIER de sa fenêtre (`span`,
  `core/ephemerisWindow.ts`, l'équivalent pour une trajectoire ouverte de la période d'une
  orbite fermée, qui se centre sur la date) et retrace ses 512 points aux mêmes instants
  (`sampleHyperbolicTimes`) dès que tous sont tenus. En attendant, elle est tracée par les
  éléments, seul moment où ligne et marqueur peuvent se séparer. `data-measured-paths` le
  publie, et `e2e/interstellar.spec.ts` l'exige (falsifié).
- **Les éléments viennent d'Horizons, à l'époque de sa propre solution**
  (`scripts/derive-interstellar-elements.mjs`, `pnpm ephemeris:interstellar`, cible vérifiée par
  son nom). Mesuré contre 21 vecteurs Horizons, accélérations non gravitationnelles comprises :
  ≤ 0,1 % de la distance sur ±20 ans, 0,3 % au périhélie de 1I (0,26 UA).
- **Une trajectoire ouverte n'a pas de tour complet : sa fenêtre est bornée**, à ±20 ans autour
  du périhélie — exactement la plage vérifiée. Hors fenêtre, ni marqueur ni ligne. La ligne ne
  dépend donc pas de la date : calculée une fois, seule sa projection change par frame.
- **La ligne est répartie en anomalie hyperbolique F**, pas dans le temps. En temps uniforme,
  1I franchissait 178,5° entre deux points consécutifs et ne descendait jamais sous 2,17 × q :
  le défaut de Halley en pire. En F : 3,7° au pire, 1,0003 × q.

La couche est active dans les **deux** modes. En Éducatif chaque point subit la compression √
des planètes, et pendant la transition elle lit `OrbitalMechanics.scaleMorph`, le même facteur
que les corps — sans quoi la trajectoire décrocherait d'eux pendant 1,2 s.

**Coût de rendu, mesuré.** Active en Éducatif, elle repeint un canvas plein écran là où aucune
couche 2D ne le faisait avant. Sa première version (pointillés `setLineDash`, tous segments
tracés) a été attrapée par `e2e/perf-fps.spec.ts` dans la suite complète, puis mesurée A/B avec
et sans la couche : 12 contre 50 fps en vue mobile sous CPU ×4. Un motif de tirets se calcule sur
toute la longueur tracée, or une trajectoire de ±20 ans déborde de l'écran de milliers de pixels.
Trait plein et segments hors écran écartés : parité (16 / 12,5 / 59 fps), même en forçant un
redessin à chaque frame. Le saut de redessin quand rien ne bouge n'est qu'une économie de repos.

**Pourquoi SBDB écarte toujours e ≥ 1** (`core/sbdb.ts`) : ce n'est plus faute de solveur.
SBDB arrondit `ma` au centième de degré ; pour une comète quasi parabolique (a ≈ −2900 UA) cela
laisse la date du périhélie libre de ±800 jours. Il faudrait `tp` et `q` pour les positionner.

### Un chargement partiel se garde, se reprend, et se dit (lot 15)

Les 64 binaires étaient demandés par un `Promise.all` enveloppé dans un `catch` : **une seule
rejection rendait un service VIDE**, et rien ne le disait, `Logger.warn` étant muet hors debug.
Mesuré en production le 2026-09-22 depuis un lien à 24 ko/s, en rejouant le pipeline du service
dans la page : **25 fetchs sur 64 aboutissent, 39 échouent en « TypeError: Failed to fetch » après
706 s**. Conséquence à l'écran, remesurée depuis sur deux builds du même arbre, cinq fichiers
servis et les 59 autres coupés :

|                                       | avant                          | après                          |
| ------------------------------------- | ------------------------------ | ------------------------------ |
| Mercure, dont le fichier ÉTAIT arrivé | Astronomy Engine, 2 600 km     | binaire Horizons, 7,3 km       |
| Juno, dont le fichier ÉTAIT arrivé    | entrée `aria-disabled`, inerte | sélectionnable                 |
| ce que l'écran en dit                 | rien                           | le bandeau `#ephemeris-notice` |

Trois décisions, prises avant d'écrire, chacune tenue par une garde falsifiée.

**(1) Ce qui arrive est gardé.** Un passage tolère l'échec fichier par fichier, et le service
sert ce qu'il a. Refuser en bloc jetterait les 25 fichiers arrivés pour punir les 39 perdus,
alors que le modèle de position est DÉJÀ par corps et par source (`BodyPositionResolver`) : un
corps sans binaire retombe sur astronomy-engine ou ses éléments, ce qui est une situation
normale et nommée, pas une avarie. Un binaire n'est jamais servi à moitié : la taille exacte est
vérifiée avant de le retenir.

**(2) Ce qui manque est DIT, sans ouvrir une fiche.** `ui/ephemerisNotice` n'existe dans le DOM
que si un fichier manque vraiment — le silence est l'information. Il compte ce qui est arrivé
sur ce qui est déclaré, distingue les corps (placés par une source moins précise, nommée dans
leur fiche) des **sondes**, qui n'ont aucun repli et restent donc sans position, et propose la
reprise. Le projet avait déjà refusé deux fois de dégrader en silence (modèle temporel et
provenance, lot 6) : un `allSettled` posé à la place du `all` aurait corrigé la perte sans
corriger le mensonge.

**(3) La reprise est bornée, et porte sur le PASSAGE.** Deux reprises, 1 s puis 4 s, plus une
reprise manuelle depuis le bandeau, qui remplit le service en place et rafraîchit les lignes
d'orbite (`OrbitalMechanics.refreshPositionSources`) : un corps repris passe alors de son repli à
son binaire EN COURS DE SESSION, ce qui le déplace d'autant. C'est un gain, il est demandé, et sa
fiche nomme la source. Ce qui ne se reprend pas : un 404, une origine étrangère, une taille
fausse — des défauts de déploiement, que réessayer ne ferait que payer sur le lien du visiteur.
Une absence définitive sort donc des passages suivants tout en restant NOMMÉE dans le rapport :
ne plus la redemander n'est pas l'oublier (écrit après avoir relu le diff, où un 404 mêlé à des
pannes de lien repartait à chaque passage). Un seul chargement court à la fois, pour qu'un
double clic sur la reprise ne double pas les requêtes.
**Défaut trouvé en mesurant** : la première forme reprenait chaque FICHIER, donc 64 / 6 × 5 s,
soit 53 s d'attente pure ajoutées au démarrage (85 s jusqu'au loader masqué, contre 24 s par
passage).

**La cause, et pas seulement le symptôme : six requêtes à la fois.** 64 requêtes ouvertes
ensemble partagent une connexion HTTP/2 et la bande passante : chacune reste ouverte aussi
longtemps que le TOTAL, et c'est cette durée qui expirait. Mesuré sur le build, mêmes octets,
bridage à 500 ko/s, page statique de la même origine (la page d'accueil fausserait la mesure avec
ses propres requêtes) :

| requêtes simultanées | total      | requête médiane | requête la plus longue |
| -------------------- | ---------- | --------------- | ---------------------- |
| 64                   | 77,1 s     | 50,1 s          | 77,1 s                 |
| 12                   | 77,1 s     | 12,9 s          | 21,2 s                 |
| **6**                | **77,1 s** | **10,2 s**      | **10,6 s**             |

Le total ne bouge pas, la bande passante le fixe ; la requête la plus longue est divisée par
7,3. Démarrage complet mesuré sur deux builds du même arbre, actifs identiques au SHA-256 :
18,2 → 16,9 s à 50 Mbit/s, 47,9 → 47,0 s à 10 Mbit/s. Aucune régression.

Le service worker met `/assets/**` en CACHE D'ABORD : dès qu'il contrôle la page, un binaire
déjà obtenu revient de son cache, et seul ce qui manque repart sur le réseau. Ce que cela vaut
pour la TOUTE première visite n'est pas établi ici, le service worker s'installant pendant ce
chargement-là. **Piège de mesure** : ce même service worker relaie les requêtes hors de `page.route`,
donc une garde Playwright qui coupe des `.bin` sur le build doit bloquer le service worker, sinon
elle mesure un chargement complet en croyant l'avoir coupé (58 fichiers passés, 6 coupés).

| Garde                                   | Ce qu'elle tient                                                                                                                                                                                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/HorizonsEphemerisService.test.ts` | tolérance par fichier, raison et reprenabilité de chaque absence, calendrier par passage, 404 et taille fausse jamais repris même au milieu d'échecs reprenables, reprise qui ne redemande pas ce qu'elle a, un seul chargement à la fois, borne de simultanéité |
| `utils/concurrency.test.ts`             | la borne elle-même, et l'ordre des résultats                                                                                                                                                                                                                     |
| `e2e/ephemerisDegraded.spec.ts`         | ce qui est arrivé sert, ce qui manque est écrit avec ses comptes, la reprise répare sans recharger, un chargement complet ne dit rien, et à 390 px le bandeau ne recouvre aucun dock                                                                             |

### Une position ne coûte pas un fichier (lot 17, phases 17A et 17B)

Les binaires couvrent 1900-2100 ; la scène, elle, affiche un instant. **Placer un corps coûte
96 octets**, et les 62 corps que la couverture contient au 2026-09-23 en coûtent donc **5 952**
(les deux autres n'ont aucune position à cette date, et ne demandent rien) : `HorizonsEphemerisService._sampleGrid` lit
l'échantillon qui encadre la date et le suivant, rien d'autre. `core/ephemerisWindow.ts` (pur)
traduit cela en un PLAN : date vers index, index vers plage d'octets, et le contrat d'une
réponse partielle.

**Deux consommateurs, et ils ne demandent pas la même chose.** La position lit deux états ; la
LIGNE D'ORBITE (`core/orbitPath.ts`) échantillonne la source précise sur une période entière
centrée sur la date. Une fenêtre trop courte d'un seul échantillon ne dégrade donc pas un peu le
tracé, et ce qu'elle lui fait dépend du corps. Pour un corps qui a des éléments képlériens,
`needsElementsOnly` sonde les deux extrémités et bascule TOUTE la courbe sur les éléments ou sur
la conique osculatrice. Pour un corps qui n'en a pas, et **les huit planètes sont exactement
dans ce cas alors que leur orbite est la seule tracée par défaut**, la ligne est échantillonnée
par `resolve`, qui retombe sur astronomy-engine point par point : la courbe ÉPISSE alors deux
sources, ce que ce module rejette par principe ailleurs. Avant que le binaire d'Uranus n'existe,
les deux sources s'écartaient de 111 196 km (lot 12). Dans les deux cas, rien n'est journalisé. Le
planificateur n'élargit à la période que si elle tient dans la couverture — sinon ces octets
seraient payés pour rien, ce qui est déjà le cas de Neptune, dont la demi-période atteint 2108.

**Deux choses ne se déduisent pas d'une fenêtre, et c'est un test rouge qui l'a montré**, pas
une relecture :

|                                           | ce qu'une fenêtre changeait                    | comment le contrat le règle                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| facteur d'échelle du temps de propagation | 28,2 m sur Encelade, jusqu'à 202,4 m sur Mimas | il est **publié au manifeste** (`meanMotionScale`), calculé une fois depuis le fichier entier                                               |
| ballant de Pluton et de ses petites lunes | position visiblement autre                     | le compagnon (Charon) se charge sur le **même intervalle d'index** : `_withoutReflex` soustrait état par état et exige une grille identique |

Le facteur est la médiane, sur le fichier ENTIER, du rapport période osculatrice sur période du
catalogue : il échantillonne de l'index 0 à l'index `count - 1`, donc aucune fenêtre ne peut le
reconstituer. La formule vit dans `core/meanMotionScale.ts` et **nulle part ailleurs** : le
service la lit, `pnpm ephemeris:meanmotion` la lit pour remplir le manifeste, et le test la lit
pour confronter le manifeste au binaire. Trois copies auraient dérivé sans que rien ne le dise.

**Ce qu'une réponse partielle doit prouver.** Un `206` est accepté seulement si sa taille ET son
`Content-Range` correspondent à ce qui a été demandé, total du fichier compris. Sans cette
confrontation, une plage prise dans le flux COMPRESSÉ passerait : son total annonce alors la
longueur brotli et ses octets ne sont pas ceux du fichier. Un `200` signifie que le serveur a
ignoré la plage et rendu tout le fichier : on le GARDE, ce qui dégrade proprement vers le
comportement d'avant sur un hôte sans plages.

| Garde                               | Ce qu'elle tient                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/ephemerisWindow.test.ts`      | la plage désigne bien ces octets-là dans le fichier livré, l'échantillon suivant est toujours inclus, rien n'est demandé hors couverture, la fenêtre couvre les deux extrémités d'une ligne d'orbite, et **une fenêtre place chaque corps au bit près comme le fichier entier** |
| `core/meanMotionScale.test.ts`      | le facteur est publié pour les corps qui le déclarent et pour eux seuls, il vaut exactement ce que le binaire donne, et forcer 1 déplace le corps (il n'est pas décoratif)                                                                                                      |
| `pnpm ephemeris:meanmotion --check` | le manifeste committé n'a pas dérivé des binaires                                                                                                                                                                                                                               |

### Le service charge des fenêtres, et l'horloge les attend (lot 17, phase 17C)

Le service ne demande plus des FICHIERS, il demande des PLAGES, et l'horloge n'avance que sur
des octets arrivés. Mesuré contre le build livré, service worker bloqué, même build des deux
côtés (un seul drapeau du serveur décide s'il honore `Range`, ce qui reproduit exactement le
comportement d'avant) :

|                                                      | A : fichiers entiers      | B : fenêtres             |                     |
| ---------------------------------------------------- | ------------------------- | ------------------------ | ------------------- |
| éphémérides au démarrage                             | 38 040 720 o, 62 requêtes | **987 168 o**, 62 plages | **38,5 fois moins** |
| octets servis jusqu'au loader masqué, lien non bridé | 48 111 453 o              | **11 057 901 o**         | 4,4 fois moins      |
| démarrage complet, lien non bridé                    | 12,84 / 12,67 s           | 12,49 / 13,47 s          | aucun gain          |
| démarrage, 10 Mbit/s                                 | 47,17 / 55,46 s           | 28,65 / 17,58 s          | ~2 fois             |
| démarrage, 2 Mbit/s                                  | 186,48 / 180,70 s         | **36,80 / 28,00 s**      | ~5,7 fois           |

Annoncer « 38 fois plus léger » serait vrai en octets et trompeur en secondes : sur un lien
rapide il n'y a rien à gagner, ce sont les allers-retours et le décodage qui dominent. Le gain
est celui d'un vrai visiteur mal connecté, et c'est tout l'objet de la série « accès ».

**Ce que la scène demande.** `SceneWindowRequest` porte la date affichée, l'avance de lecture
que réclame la vitesse, et la période de révolution des corps dont une ligne d'orbite sera
tracée. La couche de composition (`SolarSystemApp`) la construit, puisqu'elle seule connaît à
la fois le service et le catalogue. Sans cette demande, le service charge les fichiers entiers
comme avant : c'est ce que font les tests de fixture, le validateur et tout ce qui lit ces
binaires hors du navigateur.

**Le bandeau compte ce que la scène DEMANDE, pas ce que le manifeste déclare.** Un corps hors
couverture n'a aucun fichier à recevoir : il n'est donc ni « reçu » ni « manquant », et
`report.declared` vaut le nombre de corps dont un fichier doit être lu à cette date. Sans cette
règle, le bandeau annonçait « 3 sur 64 » alors qu'UN SEUL fichier était arrivé, les deux missions
closes (Cassini 2017, Rosetta 2016) étant comptées comme reçues. Identité tenue par un test :
reçus + manquants = demandés.

**Un corps que la date ne concerne pas ne coûte RIEN.** Sa couverture se lit au manifeste, et il
n'est pas pour autant « manquant » : il ne répondrait pas davantage avec son fichier entier, donc
le bandeau reste muet. Onze corps sur 64 sont dans ce cas au 1969-07-20. La règle vaut AUSSI
sans plages, et le contrôle est arithmétique : les 38 040 720 octets de la colonne A ci-dessus
sont les 38 445 024 livrés moins 404 304, c'est-à-dire exactement Cassini (349 104) et Rosetta
(55 200), dont les missions sont closes depuis 2017 et 2016.

**Sauf si l'AVANCE y entre (ligne 45.5, 2026-10-08).** Un corps hors couverture à la date, mais
dont la couverture commence avant la fin de l'avance de lecture, est demandé avec les autres, du
bord de sa couverture au bout de l'avance (`planBodyWindow`, puis la même règle pour un fichier
entier). Il n'est pas compté au bandeau tant que la date n'y est pas. La règle d'avant, « c'est
la date affichée qui décide, pas l'avance », est SUPERSEDED : mesurée sous frein CPU à vitesse
maximale, la phase de BepiColombo autour de Mercure, qui commence dans l'avance, n'était jamais
demandée d'avance ; la date qui y entrait relançait une passe complète, puis, au-delà de deux
demandes, avançait avec ce corps sur sa position de repli.

**Six requêtes au moins, davantage si le lien MESURÉ les livre (ligne 45.5, 2026-10-09).** Sur
une machine lente, une passe de fenêtres n'est pas réglée par le réseau mais par le thread
principal : chaque requête y passe deux fois (`fetch`, puis `arrayBuffer`), derrière une image,
donc des vagues de six coûtent deux images chacune quand le réseau rend les octets en 10 ms. Le
pool (`utils/concurrency` § `mapWithByteBudget`) garde TOUJOURS six requêtes permises, la borne
mesurée au lot 15 sur lien pauvre ; au-delà, une requête ne part que si les octets en vol tiennent
dans `débit mesuré × IN_FLIGHT_SECONDS` (2 s), jusqu'à `MAX_CONCURRENCY` (64), et plus aucune ne
s'ajoute tant qu'une requête en vol dépasse deux fois ce budget. Débit pas encore mesuré ou lien
lent : exactement six, comme avant. Mesuré sur le même build (plafond 6 contre 64) : première passe
à vitesse maximale de **18,2 à 7,7 s** sous frein CPU ×20, de **7,9 à 5,7 s** à 250 ko/s,
inchangée à 24 ko/s (56,9 et 57,9 s), sans un échec. Borne écrite dans le code, à côté de
`IN_FLIGHT_SECONDS` : le premier envoi d'une passe se fie au débit MÉMORISÉ, donc sur un lien qui
vient de se dégrader il peut mettre en vol jusqu'à ce débit × 2 s d'octets (45 requêtes, bridées à
24 ko/s après un démarrage rapide), loin des 64 fichiers entiers du lot 15.

**Une fenêtre qui glisse ne redemande que ses échantillons NEUFS (ligne 45.5, 2026-10-08).**
Quand la fenêtre voulue prolonge celle qu'on tient d'un seul côté, seule la tranche manquante
part au réseau (`missingSlice`), et la fenêtre voulue se recompose avec ce qu'on tenait
(`composeWindow`, au bit près, sans jamais dépasser la voulue, donc sans grossir la mémoire avec
la durée de lecture). Un manque des deux côtés, ou aucun contact, redemande la voulue entière.
Avant, chaque glissement redemandait la fenêtre ENTIÈRE des 64 corps : dix glissements à un an par
seconde servaient **12 519 312 octets, contre 1 022 736** désormais, pour le même nombre de
requêtes (`ephemerisWindowLoad.test.ts`, binaires livrés). Le second chiffre est celui que le
modèle du plafond de vitesse suppose (`core/playbackBudget`, 800 octets par jour simulé) : le
plafond décrit enfin ce que le lien paie. Le compteur de débit mesure la tranche reçue, pas la
fenêtre recomposée.

**L'horloge n'avance que sur des données arrivées (décision D3).** `OrbitalMechanics` interroge
`EphemerisWindows.ready` avant de laisser la date bouger ; sinon elle revient où elle était
(`SimulationClock.holdAt`, qui ré-ancre l'offset pour qu'aucune dette ne soit rattrapée à la
reprise ; la reprise après une pause passe par le même appel, tandis qu'un changement de vitesse,
`setTimeScale`, ne perd ni ne déplace de temps : § « La vitesse mesurée après une visite ») et la
fenêtre est redemandée. Un saut de date ne s'applique pas tant que ses octets ne
sont pas là — et il demande les positions ET les lignes en une seule fois, un saut redessinant
toute la scène. Écarté explicitement : afficher la position de repli en attendant, qui est mot
pour mot « une position fausse en attendant » (Mercure à 2 600 km au lieu de 7,3, lot 15).

**Rien ne fige la scène pour toujours.** Après deux demandes revenues sans les octets, la date
avance quand même : les corps concernés repassent sur leur repli et le bandeau du lot 15 les
NOMME. Une attente infinie serait une autre façon de se taire, et redemander sans fin brûlerait
le lien de l'utilisateur.

**L'avance de lecture (décision D4) est mesurée, pas choisie.** Dix secondes de lecture au
curseur maximal (un an simulé par seconde réelle) :

| avance          | 10 Mbit/s                       | 2 Mbit/s                          |
| --------------- | ------------------------------- | --------------------------------- |
| 2 s             | 3,97 ans parcourus, 1,16 Mbit/s | 2,07 ans, 0,71 Mbit/s             |
| **4 s (livré)** | **5,10 ans, 2,01 Mbit/s**       | **2,75 ans, 0,84 Mbit/s**         |
| 12 s            | 6,35 ans, 4,34 Mbit/s           | **la date n'avance plus du tout** |

La dernière ligne est le contre-intuitif du lot : un plus gros tampon d'avance n'aide pas un lien
pauvre, il l'achève, chaque demande portant alors plus de trois mégaoctets.

**Ce que ça coûte, et il faut l'écrire.** Un saut de date passe de **1,2 s à 3,2 s** (10 Mbit/s,
284 352 octets demandés), et la lecture au curseur maximal parcourt **5,1 ans par dix secondes au
lieu de 9,6** : la date ralentit pour rester exacte. C'est la question laissée ouverte au § 9b du
plan — ralentir, ou avancer en disant que les positions sont en retard — et la phase 17D la
tranche en connaissance de cause, maintenant qu'elle est chiffrée.

**Un lien daté démarre À SA date.** `core/permalink.requestedSceneDate` (pure) lit la date que
l'adresse demande — la query, ou le CHEMIN d'une page d'éclipse — et la couche de composition la
passe à `SolarSystemApp.init`, qui en fait la demande de scène ET la date de départ de
l'horloge. Sans cela, l'application chargeait la fenêtre d'aujourd'hui, puis celle du lien, la
seconde arrivant pendant que la première image se rend : **8,4 secondes** mesurées sur
`/eclipse/2026-08-12/` avant la correction, par vagues de six requêtes entre deux images, contre
**zéro requête après le démarrage** ensuite. L'adresse de la page d'éclipse y survit aussi : le
permalien ne se resynchronise pas tant qu'un saut attend ses octets, sinon il effaçait l'adresse
`/eclipse/…` au profit de `/earth/?date=…` au moment même où la page atteignait son pic.

**Les lignes d'orbite ont UNE porte, `OrbitalMechanics._emitOrbitsChanged`.** Tant que les octets
d'une période entière ne sont pas là, la couche app n'est pas prévenue : la ligne précédente
reste à l'écran et personne ne trace une courbe qui épisserait deux sources. Toutes les raisons
de redessiner (saut, changement de mode, fin de morph, reprise des éphémérides) passent par là.

**Un hôte sans plages continue de marcher (décision D7).** Un `200` avec tout le fichier est
gardé, et le service cesse alors d'en demander pour tout le monde — sinon il redemanderait une
plage par corps et par saut pour se faire rendre le fichier entier à chaque fois.

**Ce que ce lot RETIRE, et il faut le dire.** Les réponses `206` ne sont pas mises en cache par
le service worker (`cacheableResponse: statuses [0, 200]`, vérifié dans le `sw.js` construit) :
les éphémérides ne sont donc plus disponibles hors ligne. **La phase 17E le rend**, et autrement
que ce paragraphe l'annonçait : non par une règle de service worker mais par un magasin que
l'application tient elle-même, décrit au § « Ce que l'appareil tient » ci-dessous.

**Et le même fait a une seconde face, mesurée, qui n'était pas dans le plan : la visite de
RETOUR.** Une plage n'est servie ni par le cache du navigateur ni par le service worker, donc un
visiteur qui revient redemande sa fenêtre à chaque visite : **987 168 octets au lieu de zéro**,
mesuré sur trois chargements successifs dans le même navigateur (62 requêtes à chaque fois). La
première visite gagne énormément (186,5 → 32 s à 2 Mbit/s), la suivante perd un peu. **17E
couvre ce cas, et par le même mécanisme que le hors-ligne** (§ « Ce que l'appareil tient »).

**Conséquence sur le SERVEUR DE DEV, et sur lui seul.** Il parle HTTP/1.1, six connexions par
hôte : les 62 plages occupent les connexions et retardent les ressources du document, celles
qu'attend l'événement `load`. Mesuré, contexte neuf : `load` tombe exactement quand la dernière
plage arrive (17,0 s à froid, 4,7 s à chaud, contre 3,4 s avec les fichiers entiers servis par le
cache). Ce n'est pas le serveur qui coûte, il sert une plage PLUS VITE qu'un fichier entier
(1,1 ms contre 1,9 ms, curl) ; et en production, où l'hôte parle HTTP/2, l'A/B sur le même build
ne montre aucun écart (12,5 s contre 12,8 s). C'est pour cette raison, et avec cette mesure écrite
à côté du chiffre, que le budget local de `playwright.config.ts` rejoint celui de la CI.

| Garde                              | Ce qu'elle tient                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/ephemerisWindowLoad.test.ts` | contre les binaires RÉELLEMENT livrés : une fenêtre place chaque corps au bit près comme le fichier entier (Mercure, Uranus, Encelade, Mimas, Pluton, Nix, Bennu, Voyager 1), moins de 3 % des octets, aucune requête pour un corps hors couverture, le compagnon du ballant couvre TOUTE sa famille, un hôte sans plages est absorbé, une fenêtre perdue est nommée et comptée par le bandeau, et un corps hors couverture n'entre dans AUCUN des deux comptes |
| `core/ephemerisClockGate.test.ts`  | la date se fige et est redemandée, elle repart exactement où elle s'était arrêtée, un saut atterrit exactement sur sa cible, deux clics pendant l'attente comptent deux, l'avance suit la vitesse et son signe, et rien ne fige la scène pour toujours                                                                                                                                                                                                          |
| `core/SimulationClock.test.ts`     | `holdAt` ne laisse aucune dette : la reprise ne rattrape pas l'attente ; un changement de vitesse ne perd pas de temps                                                                                                                                                                                                                                                                                                                                          |
| `e2e/ephemerisWindow.spec.ts`      | dans un vrai navigateur : chaque demande porte un `Range`, moins d'un vingtième des octets, la fiche dit toujours « JPL Horizons », un saut de cinquante ans garde cette source, un lien daté démarre à sa date SANS seconde fenêtre, et une fenêtre qui échoue EN COURS DE SESSION fait apparaître le bandeau                                                                                                                                                  |
| `core/permalink.test.ts`           | la date demandée se lit dans la query puis dans le chemin d'éclipse, la query prime, et une date illisible ne devient pas une date                                                                                                                                                                                                                                                                                                                              |

### Le curseur se plafonne au débit mesuré, et une attente se dit (lot 17, phase 17D)

La phase 17C a fait que **la date n'avance que sur des données arrivées**. Elle a aussi chiffré ce
que cela coûte : au curseur maximal, la lecture parcourt 5,1 années par dix secondes au lieu de
9,6 sur un lien à 10 Mbit/s, parce que la date RALENTIT pour rester exacte. Restait une question
de produit, tranchée par l'utilisateur le 2026-09-24 (§ 9b du plan du lot 17, option (c)) :

**La date reste exacte, et c'est le CURSEUR qui renonce, en l'affichant.** Un curseur qui promet
un an par seconde sur un lien qui n'en sert pas le tiers ne mesure rien : il fait attendre, sans
le dire. Les deux options écartées, gardées pour la trace : laisser la date ralentir sans toucher
au curseur (il continue de promettre ce qu'il ne tient pas), et laisser la date avancer en
annonçant des positions en retard, qui est « une position fausse en attendant » sous une étiquette
— ce que la décision D3 a refusé et dont le lot 15 a chiffré le prix (Mercure à 2 600 km).

**Le plafond est DÉRIVÉ, jamais écrit à la main** (`core/playbackBudget.ts`, pur) :

- la DEMANDE vient de ce que la scène demande vraiment. Quand la date avance d'un pas de grille,
  un corps a besoin d'un échantillon de plus, soit `BYTES_PER_SAMPLE` octets tous les `stepDays`
  jours simulés ; la somme sur les corps COUVERTS à cette date donne des octets par jour simulé.
  S'y ajoute le coût fixe des marges, redemandées à chaque glissement de fenêtre (3 072 o/s pour
  64 corps, soit 24,6 kbit/s) ;
- le DÉBIT est mesuré (`core/transferRate.ts`), et le plafond est la vitesse dont la demande y
  tient.

**Le modèle de demande reproduit la seule mesure publiée du plan, et c'est ce qui le valide** :
les 64 corps du manifeste livré (5 fichiers au pas de 1 jour, 1 à 2, 39 à 4, 9 à 8, 3 à 16, 7 à 64) donnent **800,2 octets par jour simulé**, donc **292 291 o/s = 2,34 Mbit/s** à la vitesse
maximale : exactement le chiffre mesuré le 2026-09-23. Conséquence à écrire parce qu'elle borne
l'utilité de la phase : **au-dessus de 2,36 Mbit/s (les 2,34 de demande plus le coût fixe des
marges) il n'y a AUCUN plafond à afficher**, et l'interface n'affiche alors rien. À 2 Mbit/s il
vaut 84,5 % de la course, à 120 ko/s 40 %.

**Mis à jour le 2026-10-04, et c'est un coût, pas une retouche** : les 23 cibles de missions et
leurs deux satellites portent le manifeste à 89 fichiers, donc **993 octets par jour simulé,
2,90 Mbit/s** à la vitesse maximale et 4 272 o/s de marges. Le seuil sans plafond passe à
**2,94 Mbit/s** ; à 2 Mbit/s le plafond vaut **67,8 %** du maximum, à 120 ko/s **31,9 %** (avec
les seules 23 cibles : 2,83 Mbit/s, 69,5 % et 32,7 %). Chaque corps dessiné fait venir ses
positions en lecture accélérée, ligne d'orbite ou non. Mesuré par les fonctions de
`core/playbackBudget.ts`, tenu par `playbackBudget.test.ts`.

**Mis à jour le 2026-10-05** : Patrocle passe du pas de 16 jours au pas de 4 jours de Menoetius,
pour que son ballant autour du barycentre se retire (§ « La position composée d'un satellite de
petit corps »). **1 002 octets par jour simulé, 2,93 Mbit/s** à la vitesse maximale, seuil sans
plafond **2,96 Mbit/s** ; à 2 Mbit/s le plafond vaut **67,1 %** du maximum, à 120 ko/s
**31,6 %**. Les éphémérides livrées passent de 51 193 104 à 51 853 824 octets.

**Mis à jour le 2026-10-05, encore** : Didymos et Dimorphos passent au pas d'un jour, pour que
Dimorphos composé tienne sous son diamètre (même §). **1 074 octets par jour simulé,
3,14 Mbit/s** à la vitesse maximale, seuil sans plafond **3,17 Mbit/s** ; à 2 Mbit/s le plafond
vaut **62,6 %** du maximum, à 120 ko/s **29,5 %**. Les éphémérides livrées passent de
51 853 824 à 54 904 128 octets (Didymos 880 992 → 3 523 920, Dimorphos 135 840 → 543 216).

**Mis à jour le 2026-10-06** : le segment de BepiColombo autour de Mercure (§ « BepiColombo autour
de Mercure : un segment ») ajoute un fichier au pas de 12 h. **1 170 octets par jour simulé,
3,42 Mbit/s** à la vitesse maximale, seuil sans plafond **3,45 Mbit/s** ; à 2 Mbit/s le plafond
vaut **57,5 %** du maximum, à 120 ko/s **27,1 %**. Ces chiffres comptent le segment comme s'il
couvrait toute date ; le plafond réel est calculé sur les corps que la DATE fait demander
(`budgetGrids`), donc il ne bouge que du 2026-10-13 au 2027-04-09. Les éphémérides livrées
passent de 54 904 128 à 54 921 264 octets.

**Mis à jour le 2026-10-08** : les trois objets interstellaires reçoivent leur fichier Horizons
(§ « Trajectoires ouvertes »), 1I au pas d'un jour, 2I et 3I au pas de 4 jours, sur leur fenêtre
de ±20 ans. **1 242 octets par jour simulé, 3,63 Mbit/s** à la vitesse maximale, seuil sans
plafond **3,67 Mbit/s** ; à 2 Mbit/s le plafond vaut **54,1 %** du maximum, à 120 ko/s
**25,5 %**. Le pas a été MESURÉ par objet pour ne payer que ce qui sert : au pas d'un jour
partout, la demande montait à 1 314 octets. Les éphémérides livrées passent de 54 921 264 à
55 973 520 octets.

**Mis à jour le 2026-10-09** : les trois sondes de l'ESA (Solar Orbiter, JUICE, Hera) reçoivent
leur fichier Horizons au pas d'un jour. **1 386 octets par jour simulé, 4,05 Mbit/s** à la vitesse
maximale, seuil sans plafond **4,09 Mbit/s** ; à 2 Mbit/s le plafond vaut **48,5 %** du maximum, à
120 ko/s **22,8 %**. Le pas a été MESURÉ, au survol même et non sur les 48 dates de la validation,
qui n'en touchent aucun : au pas de 4 jours, l'interpolation laissait jusqu'à 256 000 km (JUICE
au survol de la Terre), 134 000 km (Solar Orbiter) et 24 600 km (Hera, Mars) ; au pas d'un jour,
encore 59 000, 36 000 et 10 400 km, ce que la file de travail porte comme un défaut de TOUTES les
sondes à survols (BepiColombo 74 500 km à Vénus, OSIRIS-REx 274 000 km à son retour, même
mesure). Les éphémérides livrées passent de 55 973 520 à 56 343 648 octets.

**Corrigé le même jour (ligne 45.4) : un objet interstellaire que la scène ne montre pas ne
demande rien.** Ces chiffres supposaient les trois objets toujours servis, alors qu'ils sont
MASQUÉS par défaut. Mesuré en CI par un A/B simultané (même machine, même build, manifeste avec
et sans leurs fichiers) : à la vitesse maximale, l'horloge restait figée environ 4 s de plus avant
de repartir (17 contre 21 s sur un EPYC 7763), par une vague de requêtes de plus à chaque passage
et un plafond de vitesse plus bas, qui coûtait une fenêtre de plus avant de libérer la date. Un
objet DORMANT (marqueur masqué, non sélectionné, trajectoire non tracée) n'est donc ni chargé, ni
attendu par l'horloge, ni compté dans `budgetGrids`, ni dans le bandeau
(`HorizonsEphemerisService.setDormant`, règle dans `config/interstellar.ts`
`dormantInterstellarNames`) ; sa position retombe sur ses éléments, que rien ne peint. L'état par
défaut revient ainsi aux chiffres du 2026-10-06 ; montrer un objet le rend de nouveau attendu.
**Les sondes sont exclues de cette règle, délibérément** : elles n'ont pas de repli, et leur
disponibilité dans la palette est MESURÉE sur la position rendue (`ui/navigableAnchors`), donc les
priver d'octets les griserait à tort dès que la date quitte sa fenêtre de démarrage.

**Le débit se mesure sur le TEMPS OCCUPÉ, pas par requête.** Six requêtes simultanées se partagent
la bande passante : `octets / durée` d'UNE requête sous-estime le lien d'un facteur proche du
nombre de requêtes en vol, et c'est la mesure qui a trompé le lot 15 (64 requêtes de 77 s chacune
pour 77 s de trafic au total). Le compteur additionne donc les périodes pendant lesquelles au
moins une requête était en vol, ignore les trous, et compte le temps d'une requête qui ÉCHOUE avec
ses zéro octet — l'oublier ferait passer le lien pour deux fois plus rapide. Il ne répond rien
avant 32 768 octets et 120 ms de temps occupé : plafonner sur du bruit serait pire que ne pas
plafonner.

**Et il OUBLIE.** Au-delà de 4 Mo, octets et temps occupé sont réduits dans la même proportion :
le débit mesuré ne bouge pas à cet instant, mais les mesures suivantes pèsent davantage. Sans
cela, un visiteur qui démarre sur la fibre puis passe sur un lien de train garderait le plafond de
la fibre et la date se remettrait à attendre en silence ; l'inverse est vrai aussi, un démarrage
lent brimerait la lecture pour le reste de la session. Quatre mégaoctets, parce que la fenêtre de
démarrage en pèse environ un : le démarrage n'est pas oublié aussitôt, et quelques mégaoctets de
navigation suffisent à ce qu'il ne décide plus.

**Le plafond ne descend jamais sous le temps réel 1:1**, où la demande est négligeable, et il
s'applique à la MAGNITUDE et non au signe : remonter le temps coûte exactement les mêmes octets
que le parcourir. La poignée REVIENT sur le plafond, sinon deux positions rendraient la même
vitesse et la fin de course ne voudrait plus rien dire.

**Une ATTENTE n'est pas une ABSENCE, et le bandeau ne dit pas la même chose.** Le bandeau du lot 15
est étendu, pas doublé (décision D4) : il gagne un état `waiting`, avec son propre titre, sans
bouton de reprise, et **une absence de fichier PRIME sur une attente** (elle est plus grave et
porte la seule action qui répare). Écrire « précision réduite » pendant une attente serait FAUX :
aucune position n'y est remplacée par une autre, la date est seulement plus lente que demandé. La
décision est prise par une fonction pure, `ui/ephemerisNotice.noticeState`.

**Et on se tait sous 1,5 s.** Mesuré au 2026-09-23 : la fenêtre de démarrage arrive en 0,89 s à
10 Mbit/s et un saut de date coûte 3,2 s. Une attente d'une seconde est donc le prix NORMAL d'un
saut, et l'annoncer ferait clignoter un bandeau à chaque clic dans le panneau de dates.

| Garde                             | Ce qu'elle tient                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/playbackBudget.test.ts`     | la demande reproduit les 2,34 Mbit/s mesurés du plan depuis le manifeste LIVRÉ, le coût fixe des marges est compté, aucun plafond au-dessus de la demande maximale, jamais sous le temps réel, et un pas deux fois plus fin coûte deux fois plus                                                                                                  |
| `core/transferRate.test.ts`       | le débit mesure LE LIEN et non la requête, additionne les périodes occupées sans les trous, compte le temps d'un échec, se tait sous ses deux seuils, et OUBLIE le lien du départ sans déformer le débit à l'instant où il oublie                                                                                                                 |
| `core/playbackCeiling.test.ts`    | chemin de production, contre les binaires livrés : les octets comptés sont ceux que l'hôte a SERVIS, un corps hors couverture n'entre ni dans la mesure ni dans le budget (62 sur 64 au 2026-09-23, Cassini et Rosetta étant des missions closes), et un lien à 2 Mbit/s plafonne là où un lien rapide ne plafonne rien                           |
| `ui/speedSlider.test.ts`          | l'inverse du curseur est exact sur toute la demi-course, la poignée revient sur le plafond, le plafond porte sur la magnitude et garde le sens du temps, et un plafond absurde ne fige pas la scène                                                                                                                                               |
| `ui/ephemerisNotice.test.ts`      | un fichier manquant PRIME sur une attente, le seuil de 1,5 s se tait juste en dessous, et une reprise réussie garde sa ligne                                                                                                                                                                                                                      |
| `core/ephemerisClockGate.test.ts` | l'attente se compte en temps RÉEL, se remet à zéro dès que la date repart, et cesse d'être une attente quand on renonce à attendre                                                                                                                                                                                                                |
| `ui/playbackTour.test.ts`         | une visite emprunte sa vitesse : le plafond baisse puis remonte pendant ou après la visite, et la vitesse demandée avant la visite revient, signe compris                                                                                                                                                                                         |
| `e2e/tourSpeed.spec.ts`           | dans un vrai navigateur : curseur, libellé, ARIA et horloge mesurée disent la vitesse de la visite, puis celle du visiteur, en avant comme en arrière                                                                                                                                                                                             |
| `e2e/playbackCeiling.spec.ts`     | dans un vrai navigateur : sur un lien lent le curseur affiche la vitesse soutenable et sa raison, la poignée y revient, la fiche dit toujours « JPL Horizons » ; quand les octets ne viennent pas le bandeau dit que la date attend, sans le mot « precision » et sans reprise ; et à 390 px il ne couvre aucun dock, passe axe et ne déborde pas |

### Ce que l'appareil tient, et qui ne se redemande pas (lot 17, phase 17E)

La phase 17C a rendu le démarrage 38,5 fois plus léger en lisant des PLAGES. Une réponse `206`
n'est mise en cache ni par le navigateur ni par le service worker, et cela a deux conséquences
qu'il a fallu MESURER pour les voir, le 2026-09-24, sur le build livré de 17D, octets comptés
côté SERVEUR (le trafic du service worker n'apparaît pas dans le CDP de la page), service worker
actif, trois chargements successifs dans le même navigateur :

|                         | visite 1, à froid          | visite 2                   | visite 3               |
| ----------------------- | -------------------------- | -------------------------- | ---------------------- |
| total servi             | 11 310 743 o, 173 requêtes | **987 168 o, 62 requêtes** | 991 799 o, 63 requêtes |
| dont éphémérides        | 987 168 o (62 plages)      | 987 168 o                  | 987 168 o              |
| part des éphémérides    | 8,7 %                      | **100 %**                  | 99,5 %                 |
| entrées `.bin` en cache | 0                          | 0                          | 0                      |

**La visite de retour était donc de l'éphéméride et RIEN d'autre** : textures, modèles,
JavaScript et page venaient tous du service worker, et seuls les 987 168 octets de fenêtres se
repayaient. Et le cache `ssv-assets` ne contenait **aucun `.bin`** (il n'était même pas créé)
là où il en tenait 64 avant 17C, d'où la perte du hors-ligne.

**Un seul mécanisme traite les deux : un magasin que l'application tient elle-même**
(`core/ephemerisStore.ts`), un `Cache` nommé `ssv-ephemerides-v1` où chaque fichier a UNE entrée,
la tranche d'échantillons contiguë qu'on en tient. La question posée au magasin avant toute
requête est celle que 17A avait déjà écrite et testée, `windowContains` : « ce que je tiens
contient-il ce que je veux ? ». Elle répond aussi bien à une fenêtre qu'à un fichier entier, donc
au retour comme au hors-ligne.

**L'option (a3) du plan, une règle de service worker rangeant les fenêtres sous une clé
synthétique, est écartée par ce qu'elle ne sait pas faire**, et pas seulement pour son coût en
code : une clé par plage ne répond que si la plage demandée est EXACTEMENT celle d'avant, et elle
ignore le cas du bouton « préparer le hors-ligne », qui range des fichiers entiers dont toute
fenêtre est ensuite un sous-ensemble.

**La clé n'est PAS l'adresse du binaire**, elle vit sous un chemin qui n'a jamais existé sur le
serveur (`/__ephemeris-store/<fichier>?samples=<premier>-<dernier>`). Une clé ressemblant à
`/assets/ephemerides/…` pourrait être servie par la règle `CacheFirst` du service worker à une
requête réelle, avec des octets partiels présentés comme le fichier entier.

**UNE entrée par fichier, et la règle est celle de l'inclusion.** Une tranche déjà contenue dans
ce qu'on tient ne s'écrit pas : sans quoi la première fenêtre de 96 octets venue remplacerait le
fichier entier qu'une préparation hors ligne vient de ranger ; une tranche plus large ou disjointe
remplace l'ancienne. Deux tranches disjointes ne se fusionnent JAMAIS : les octets du trou n'ont
jamais été téléchargés, et inventer une tranche qu'on ne tient pas ferait lire n'importe quoi.
Sans cette borne, un lecteur qui se promène dans le temps accumulerait une entrée par date
visitée, jusqu'au quota du navigateur.

**Et un doublon se guérit tout seul.** L'écriture range la nouvelle tranche PUIS retire
l'ancienne, et cet ordre est le bon : l'inverse perdrait des octets déjà payés si le navigateur
s'arrêtait entre les deux. Un arrêt entre les deux laisse donc deux entrées pour un fichier ;
l'inventaire choisit alors la plus large, qui répond à tout ce que l'autre répondait, et la purge
du démarrage suivant retire la perdante au lieu de la laisser occuper la place jusqu'au quota.

**RANGER N'EST PAS CHARGER : aucune écriture du magasin ne se trouve dans le chemin de
chargement.** Les écritures partent en tâche de fond, enchaînées une à la fois, et le rangement
de la copie du manifeste comme la purge des orphelins avec elles. La raison est mesurée et elle
a coûté deux passages de CI : `OrbitalMechanics._requestWindows` ne garde QU'UNE demande de
fenêtre en vol, donc une écriture attendue entre deux téléchargements retarde la demande
suivante, et pendant une lecture accélérée l'horloge cale à chaque pas. Rien ne dépend de la fin
d'une écriture, les octets étant déjà en mémoire.

**Ce que cela implique, et qui doit être dit** : le magasin finit de se remplir PEU APRÈS que la
page soit utilisable. Un visiteur qui ferme l'onglet une seconde après le chargement peut n'avoir
rangé qu'une partie de ses fenêtres ; la visite suivante redemande simplement ce qui manque.
Mesuré : avec huit secondes de présence, les visites de retour ne demandent plus AUCUN binaire ;
avec six, un dernier fichier n'était pas encore rangé.

**Toute lecture est CONFRONTÉE à la tranche que sa clé annonce**, comme le chemin HTTP confronte
son `Content-Range` : une entrée tronquée (quota atteint pendant l'écriture) serait sinon lue
comme si elle commençait au bon échantillon, et placerait le corps à une autre date sans que rien
ne le dise. Une entrée fausse est SUPPRIMÉE, pas seulement ignorée.

**Le manifeste a sa copie, et sans elle le hors-ligne ne tiendrait pas une heure.** Il est servi
en `NetworkFirst` avec une péremption d'une heure (`ssv-ephemeris-manifest`), donc un appareil
préparé le matin afficherait l'après-midi « aucune éphéméride précise » alors que tous ses fichiers
sont là. L'ordre reste le réseau d'abord : le manifeste est le seul fichier MUTABLE de cette
famille et il pointe des binaires nommés par le hachage de leur contenu. Quand il arrive, il
purge du magasin ce qu'il ne nomme plus, et c'est la cohérence que ce magasin doit tenir lui-même,
le coût annoncé au § 9a du plan.

**Le bouton « préparer le hors-ligne » (option (a2), tranchée par l'utilisateur le 2026-09-23)**
vit dans une sixième section de la surface de réglages, `#settings-section-offline`. Il télécharge
les fichiers ENTIERS que l'appareil n'a pas, six à la fois, annulable. Ce n'est pas un pis-aller :
une école à connexion pauvre est la cible du projet, et « je prépare chez moi, j'enseigne sans
réseau » est une fonctionnalité. Rien n'est téléchargé sans demande : 38 Mo pris d'office sur le
forfait de quelqu'un seraient une décision prise à sa place.

**Ce que la section affiche est LU, jamais mémorisé.** `offlineState()` recompte les entrées
réellement présentes à chaque lecture. Un « c'est prêt » enregistré après un téléchargement
survivrait à une purge de quota, et l'appareil partirait en classe en ayant oublié ses fichiers.
C'est la règle que le projet applique à la disponibilité des sondes depuis le lot 7e.

**Une lecture du magasin ne mesure RIEN du lien, et c'est un défaut vu en écrivant la phase.**
Des octets relus localement, passés au compteur de débit de 17D, donneraient un débit de plusieurs
gigabits, donc aucun plafond de vitesse, puis la date se remettrait à attendre EN SILENCE à la
première fenêtre réellement manquante, ce que 17D existe pour supprimer. La lecture du magasin se
fait donc AVANT `TransferRateMeter.begin`, et `fetchBody` ne connaît plus que le réseau.

**Et la conséquence vraie de la préparation est écrite, elle aussi** : un corps dont l'appareil
tient le fichier entier sort du budget de `budgetGrids`. Il ne demandera plus un octet à aucune
date, donc le compter plafonnerait la lecture au nom d'un trafic qui n'aura pas lieu. Une fois
tous les fichiers préparés, le curseur de vitesse n'a plus de plafond du tout.

**Ce que la phase ne fait pas, et le dit.** Elle ne remet pas les éphémérides dans le précache du
service worker : `sw.js` continue de ne garder que l'app shell, et les 38 Mo restent une décision
de l'utilisateur. Un navigateur sans `Cache` (navigation privée stricte) n'a pas de magasin du
tout : la section le DIT, et l'application redemande ses fenêtres comme avant cette phase.

| Garde                           | Ce qu'elle tient                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/ephemerisStore.test.ts`   | l'aller-retour d'une clé, le refus d'une clé étrangère ou d'une tranche inversée, l'inclusion exigée à un échantillon près, « fichier entier » qui n'accepte que le fichier entier, une tranche contenue qui n'écrase jamais la plus large, UNE entrée par fichier, un doublon laissé par un arrêt en cours d'écriture qui se résout sans hésiter puis se purge, une entrée tronquée SUPPRIMÉE au lieu d'être lue, la purge qui épargne le manifeste, et l'absence de magasin qui ne lève pas |
| `core/ephemerisOffline.test.ts` | chemin de production contre les binaires livrés : une visite de retour ne fait AUCUNE requête et place les corps au bit près, une date éloignée redemande ce qui manque et lui seul, une lecture du magasin n'entre pas dans le débit observé, la préparation rend un état LU, une visite entière sans le moindre octet à n'importe quelle date, des octets tronqués qui ne sont pas rangés, et un manifeste injoignable qui reste un échec quand le magasin est vide                         |
| `e2e/ephemerisOffline.spec.ts`  | dans un vrai navigateur, avec le vrai `Cache` : la visite de retour ne demande plus un seul octet d'éphéméride, la section dit ce que l'appareil tient et rend la place, et une fois préparé l'appareil place les corps à une date jamais visitée avec TOUT `/assets/ephemerides/**` coupé                                                                                                                                                                                                    |

### Le budget du démarrage, famille par famille (lot 17, phase 17F)

Le lot 17 a fait fondre le démarrage. Restait à empêcher qu'il regrossisse sans que personne le
voie, et la façon de le faire n'est pas neutre : **il n'y a PAS de budget global.** Un seuil unique
« le démarrage doit tenir sous N octets » créerait une pression permanente à dégrader les textures
pour financer autre chose, puisqu'elles sont la plus grosse famille du démarrage. Ce serait la
contradiction frontale de la règle de parité du lot 16, qui vient de poser que chaque corps livre
l'échelle complète de ce que sa source contient. Chaque famille est donc jugée sur SON plafond, et
aucune somme ne circule entre elles : améliorer une texture ne peut pas échouer à cause d'une
régression d'éphéméride, ni l'inverse.

La règle et les plafonds vivent dans `src/core/startupBudget.ts`, module pur.

**Ce que le démarrage coûte, MESURÉ.** Production (`galaxy.adrianguichard.dev`, build de 17E), le
2026-09-26, service worker bloqué, contexte neuf, fenêtre 1280 x 800, octets du FIL relevés par le
CDP (`encodedDataLength`, en-têtes comprises), observation arrêtée quand `#loader` est masqué après
avoir été attendu VISIBLE. Neuf visites ; les six dernières tiennent dans 0,01 % l'une de l'autre.
La méthode est un script, pas un paragraphe : `node scripts/measure-startup-bytes.mjs`.

| famille                     | octets servis  | requêtes | part                     |
| --------------------------- | -------------- | -------- | ------------------------ |
| textures                    | 6 866 520      | 62       | **59,6 %**               |
| éphémérides                 | 1 048 819      | 63       | 9,1 %                    |
| modèles de forme            | 828 987        | 15       | 7,2 %                    |
| JavaScript                  | 309 678        | 12       | 2,7 %                    |
| instantané des petits corps | 177 624        | 1        | 1,5 %                    |
| CSS                         | 9 125          | 1        | 0,1 %                    |
| HTML                        | 7 667          | 1        | 0,1 %                    |
| divers (balise Cloudflare)  | 179            | 2        | 0,0 %                    |
| **total**                   | **11 511 538** | **157**  | chargeur masqué à 10,0 s |

Le renversement du lot 17 est là, en une ligne : les éphémérides pesaient **77,5 %** du démarrage
au § 2 du plan, elles en pèsent **9,1 %**, et ce sont les textures qui dominent désormais.

**Les plafonds sont en octets BRUTS**, ceux des fichiers livrés, parce que c'est la seule grandeur
que le dépôt contrôle et qu'une machine sans réseau peut recompter. Le rapport au fil est MESURÉ à
côté : textures 0,984 (Firebase comprime certains JPEG à faible entropie : la surface 1k d'Uranus
tombe de 11 230 à 3 658 octets), maillages 0,768, JavaScript 0,254, et les plages d'éphémérides
légèrement au-DESSUS de 1, leurs en-têtes pesant plus que ce qu'un `206` économise.

**Deux origines de plafond, et la différence est le cœur de la phase.**

| famille     | plafond     | origine                                                                                                                                                                                                                                                                                   |
| ----------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| textures    | 6 580 464 o | **dérivé** : la somme du palier PLANCHER (`core/textureLadder.TIERS[0]`, soit 1k) des 60 couches que le démarrage touche (5 601 457 o), plus le raffinement de première vue nommé (le ciel, 979 007 o). C'était 6 979 356 o avec le Soleil en 2k (398 892 o de plus), jusqu'au 2026-10-25 |
| modèles     | 1 079 152 o | **dérivé** : le niveau le plus léger (`core/modelLod`) des 15 corps modélisés                                                                                                                                                                                                             |
| éphémérides | 1 800 000 o | **posé** : le pire cas mesuré sur toute la couverture, plus 5,3 %                                                                                                                                                                                                                         |
| JavaScript  | 1 306 000 o | **posé** : la mesure, plus environ huit lots de croissance ordinaire                                                                                                                                                                                                                      |

Un plafond **dérivé** ne se choisit pas, il se recalcule, et c'est ce qui rend ces deux familles
insensibles à la pression : ajouter un palier 2k, 4k ou 8k ne coûte RIEN au démarrage, qui ne
demande que le plancher ; et rétrécir une texture ferait baisser le coût ET le plafond du même
nombre d'octets, donc n'achèterait rien pour une autre famille. La qualité reste arbitrée par
`src/config/textureLadder.test.ts`, son seul propriétaire. Ce qui fait rougir ces familles est
précis : un démarrage qui se met à demander plus gros que le plancher.

**Le raffinement de première vue est nommé, pas noyé dans une somme** : le ciel en 8k
(979 007 o), parce qu'il entoure la caméra et que sa distance normalisée est nulle, donc le LOD
résout `ultra`. C'est le SEUL palier fin que le démarrage demande, mesuré le 2026-10-25. Il y en
avait un second, le Soleil en 2k, tant que la table des paliers le résolvait à moins de 40 rayons ;
elle suit désormais la taille du disque (§ « Quel palier de texture, à quelle distance »), et le
Soleil de la première vue reste en 1k. Une seconde entrée fait rougir la garde : soit la première
vue s'est mise à charger un palier fin, soit c'est légitime et il faut l'écrire avec sa raison.

**Le plafond des éphémérides a corrigé un chiffre que cette série citait depuis 17C.** La fenêtre
de démarrage a été balayée sur toute la couverture livrée, en faisant tourner le VRAI service
contre les VRAIS binaires du dépôt. Elle varie d'un facteur 80 :

| date de scène  | octets de la fenêtre de démarrage                                                              |
| -------------- | ---------------------------------------------------------------------------------------------- |
| 1900-06-15     | 21 216 (presque tout hors couverture)                                                          |
| 1969-07-20     | 984 624                                                                                        |
| **2015-06-15** | **1 709 040**, pire cas : la ligne de Neptune tient dans la couverture, 722 544 o à elle seule |
| 2026-09-23     | 987 264 (17C en mesurait 987 168 dans un navigateur : un échantillon d'écart)                  |
| 2099-12-01     | 57 888                                                                                         |

Les 987 168 octets de 17C sont donc un cas MOYEN, ni le pire ni un majorant : une adresse datée de
l'an 2000 fait payer 1,71 Mo au démarrage, la demi-période de Neptune ne tenant dans la couverture
qu'entre 1982 et 2018 environ. C'est le piège 8 du plan, confirmé dans le sens qui coûte. Le budget
est donc posé sur le PIRE cas : sur la date du jour, il rougirait pour un simple lien daté.

**La famille JavaScript ne se compte pas comme « tout `dist/assets/*.js` »**, ce qui serait faux
dans les deux sens. Elle est la clôture des imports STATIQUES depuis l'entrée déclarée par
`dist/index.html`, plus les morceaux que le démarrage importe DYNAMIQUEMENT, déclarés un par un
avec leur raison. La partition est EXHAUSTIVE : tout morceau est dans la clôture, déclaré
dynamique au démarrage, ou déclaré hors démarrage (le résumé de validation Horizons, le moteur de
surfaces, le noyau SPK, deux façades de fiches). Sans cette exhaustivité, retirer une déclaration
ferait baisser le coût mesuré de 61 703 octets sans qu'aucune garde ne rougisse, et un budget qui
compte moins que la réalité est pire qu'aucun budget. La clôture calculée est en outre CONFRONTÉE
aux `modulepreload` que Vite écrit dans le document : si l'analyse dérive, le script échoue en le
disant au lieu de rendre un nombre plausible.

| Garde                              | Ce qu'elle tient                                                                                                                                                                                       | Où                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `core/startupBudget.test.ts`       | la règle : le classement par famille, l'indépendance des verdicts, le palier du démarrage, et qu'une texture dégradée n'achète rien                                                                    | `pnpm verify`                                   |
| `config/startupBudget.test.ts`     | les trois familles qui se comptent sur les artefacts COMMITTÉS : la fenêtre d'éphémérides à quatre dates fixes dont le pire cas, les 60 couches de texture au plancher, les 15 maillages au plus léger | `pnpm verify`                                   |
| `scripts/check-startup-budget.mjs` | la famille JavaScript, la seule qui exige un build : clôture, partition exhaustive, témoin des `modulepreload`                                                                                         | étape bloquante de `ci.yml`, après `pnpm build` |
| `e2e/startupBudget.spec.ts`        | dans un vrai navigateur : aucun palier au-dessus du plancher sauf les raffinements déclarés, chacun d'eux réellement demandé, les maillages au plus léger, et la fenêtre sous son plafond              | `pnpm test:e2e`                                 |

**Ce que la phase ne budgète pas, et l'écrit.** L'instantané des petits corps (177 624 o), la CSS,
le HTML et la balise d'audience ne portent pas de plafond : ils ne croissent pas par décision de
chargement, et un plafond de plus serait un contrôle que personne ne lirait. Ils restent NOMMÉS
dans le relevé, parce qu'une famille « divers » qui grossit sans nom est exactement la façon dont
un budget se contourne sans mentir. La ligne « autres, 2 228 918 o, 4,9 % » du § 2 du plan n'a
jamais été ouverte, et cette phase a mesuré une fois, au même endroit, **2 263 107 octets de trois
images WMS de NASA GIBS** (1,5 % d'écart, mêmes couches) : très probablement les mêmes octets, mais
ce n'est pas affirmé, la mesure du plan n'ayant pas été refaite. Le classement porte donc désormais
une famille `external-imagery`, pour que ces octets aient un nom la prochaine fois. **Et ce qui
n'est pas expliqué est écrit tel quel** : ces trois requêtes ne sont réapparues dans AUCUNE des huit
visites suivantes, même avec vingt secondes d'observation après le chargeur. Une visite sur neuf,
pour un comportement identique ; le déclencheur n'est pas identifié.

### La profondeur du temps : un écart par millénaire, et ce qu'il a fallu pour l'obtenir (lot 39)

L'horloge accepte n'importe quelle date, mais les fenêtres de validation s'arrêtaient à
1600-2400 : au-delà, la fiche disait « écart à JPL Horizons non mesuré à cette date ». Honnête,
et muet. Le relevé porte désormais **un millénaire par ligne, de l'an 1 à l'an 9999**, pour les
dix corps dont la référence existe si loin. **Aucune ligne d'interface n'a été écrite** : la
fiche nommait déjà la fenêtre à côté du chiffre.

**Ce que l'API sert, mesuré et non supposé.** Le centre d'une planète vient d'une théorie de
satellites bornée, donc Horizons le refuse avant 1600 (Saturne 1749, Neptune et Pluton 1800).
Le **barycentre** du système, lui, vient de DE441 et va du 9999-MAR-21 av. J.-C. (calendrier julien ; « 15 mars », écrit ici au lot 39, n'avait jamais été mesuré, corrigé le 2026-10-02) au
9999-DEC-30. Mercure, Vénus, la Terre et la Lune sont dans DE441 même : leur cible profonde
EST le corps. D'où une substitution, déclarée par corps dans `scripts/validation-targets.json`
et jamais devinée par le script. Un corps sans déclaration n'a pas de profondeur : les petits
corps sont refusés avant le 1599-12-10 (intégration), Io avant 1600, Charon avant 1800.

**Le témoin, et ce qu'il a trouvé.** Une courbe d'écart aux époques profondes est crédible quoi
qu'elle vaille. Le script mesure donc, là où Horizons sert le corps ET son barycentre
(1801-2199), **la même source contre les deux, aux mêmes dates** : la plus grande différence de
leurs écarts est le PLANCHER de la substitution. Ce plancher n'est pas la distance géométrique
corps ↔ barycentre, et les confondre était l'erreur.

Les deux chiffres coïncident pour Mars, Jupiter, Saturne et Pluton. **Pour Uranus et Neptune,
non** : le plancher du chemin réel vaut respectivement 8 915 km et 2 271 km, contre 43 km et
74 km de distance géométrique. **Horizons n'est pas cohérent avec lui-même sur ces deux corps**
— le barycentre qu'il sert comme cible et celui qu'implique l'éphéméride du corps ne sont pas le
même point, et leur écart s'annule autour du survol unique de Voyager 2 qui a caractérisé chaque
système. Sans le témoin, le plancher d'Uranus aurait été annoncé à 43 km. La table complète, à
jour, est celle que publie `/methodology` § « La profondeur du temps », dérivée du bloc `deep`
de `src/config/horizons-validation-summary.json` ; elle n'est pas recopiée ici.

**La règle de publication** : une ligne n'est publiée que si son plancher reste sous un centième
de l'écart mesuré, bien en deçà de la résolution des deux chiffres significatifs qu'affiche la
fiche. Cinq millénaires d'Uranus sont retenus par là, avec leur raison, et restent VISIBLES sur
`/methodology`. Le rayon du corps ne décide de rien — il l'a fait une demi-heure, et refusait les
millénaires de Pluton (barycentre à 1,8 rayon) alors que leur écart se compte en milliards de km.

**Ce que la mesure a dit au lot 39**, et qui ne se devinait pas : sur le millénaire 1000-2000,
Galaxy place Jupiter à 59 440 km en moyenne de là où JPL le place, soit **moins d'un rayon de
Jupiter** ; la Lune est à 50 km de sa position relative à la Terre, et la Terre à 6 900 km. Le
repli képlérien de Pluton, lui, est à 36 millions de km dès 2000-3000 : le chiffre dit de ne pas
s'y fier, ce qu'aucune étiquette ne disait. Ces valeurs vivent dans le résumé et sur
`/methodology` ; celles-ci datent du lot et n'y sont rappelées que pour l'ordre de grandeur.

**Un TROU se dit.** `positionProduct` prenait l'ENVELOPPE [min, max] des fenêtres mesurées d'un
corps. Tant qu'elles étaient emboîtées, l'enveloppe suffisait ; un pavage par millénaires peut
avoir un trou (une ligne retenue), et l'enveloppe le déclarait mesuré — la fiche aurait dit
« reconstruit » sans pouvoir citer le moindre écart. Elle retient maintenant **la fenêtre qui
contient la date**, et rien d'autre.

**Deux bornes ferment la fenêtre, et aucune n'est un choix** : l'API Horizons s'arrête à ±9999
(mesuré ; le noyau DE441 va plus loin, l'API non), et un `<input type="date">` ne sait pas écrire
une année négative — l'application ne pouvait donc pas AFFICHER une date avant l'an 1, même si son
horloge y allait (SUPERSEDED le 2026-10-02 : avant le 15 octobre 1582, la barre de temps affiche un
groupe julien, voir le paragraphe « L'interface » ci-dessous). Au passage, un défaut que la profondeur a rendu ordinaire : le champ écrivait
`500-05-14` pour l'an 500, que le navigateur refuse, et il se vidait sans un mot
(`src/ui/dateField.ts`).

**Avant l'an 1 (ligne 22.10, front des années avant J.-C., pas 1, 2026-10-02).** Les tranches
remontent désormais jusqu'en **9998 av. J.-C.** (année astronomique -9997). L'API répond au jour
julien NÉGATIF et refuse avant ce qu'elle annonce elle-même, « prior to B.C. 9999-MAR-21 » : pour
tous les corps et les deux centres, et dans le calendrier JULIEN qu'Horizons emploie avant 1582.
Le « 15 mars » écrit plus haut au lot 39 n'avait jamais été mesuré ; il est corrigé. Cent lignes
nouvelles, toutes profondes, et les lignes déjà publiées sont inchangées.

**Le témoin ΔT.** Chaque écart compare deux positions à un même Temps universel, que chaque côté
convertit avec son propre ΔT : Horizons le sien (il le publie, quantité 30 de ses tables
d'observation, « TDB-UT »), l'application celui de `core/timeScale.ts`. Avant l'époque des
observations, aucun des deux n'est une mesure. Le script mesure leur désaccord au milieu de chaque
tranche et le publie (`deep.deltaT` du résumé, tableau de `/methodology`) : il entre dans l'écart
sans être une erreur de position. Pour le futur, les deux figent ΔT à sa valeur actuelle, donc
leur accord ne dit rien de la rotation réelle de la Terre, et la page le dit.

**Quatre défauts des années négatives, trouvés avant de livrer** : le script coupait
« -001000-01-01 » en « -001000-01 » (`slice(0, 10)`) ; `/methodology` lisait l'année « -001 »
(`slice(0, 4)`) ; la page ET la garde du pavage triaient des dates comme des chaînes, où
« -001000 » passe avant « -009997 » ; et la fiche comparait l'an 1 à 1901, `Date.UTC` plaçant les
années 0 à 99 en 1900-1999. La fiche écrit une tranche avant l'ère en années av. J.-C. (« 1001
av. J.-C. »), jamais « -1000 », parce que le permalien sait déjà ouvrir une telle date.

**L'interface (pas 2, 2026-10-02) : le calendrier julien avant 1582.** Un champ de date de
navigateur est grégorien : il ne sait écrire ni une année négative, ni le 29 février 1500, que le
julien a et que le grégorien n'a pas, et il se viderait sans un mot. Avant le 15 octobre 1582, la
barre de temps le REMPLACE donc par un groupe jour, mois, année et ère, étiqueté « calendrier
julien » : c'est le calendrier des historiens, et celui dans lequel Horizons imprime ses dates.
Après, le champ de date habituel revient, avec son sélecteur natif. La conversion vit dans
`core/calendar.ts`, pure, testée contre des dates qu'HORIZONS a imprimées (B.C. 0587-Jul-30,
le 4 et le 15 octobre 1582, le 29 février 1500, l'an 1 av. J.-C. bissextile), et non contre
elle-même. **Le permalien ne change pas** : il reste une date ISO dans le grégorien prolongé, le
format machine de JavaScript, si bien qu'aucun lien publié ne casse ; c'est l'AFFICHAGE qui est
julien. Conséquence visible et voulue : le lien `-000584-05-28` s'affiche « 3 juin 585 av. J.-C. »,
la date julienne du même jour.

Gardes : `src/core/calendar.test.ts` (les témoins d'Horizons, l'aller-retour sur toute la plage
de l'horloge, les dates qui n'existent pas en julien) ; `e2e/temporal.spec.ts` (le groupe affiche
la date julienne d'Horizons, une saisie déplace la scène, le 29 février 1500 tient, le champ
habituel revient le 15 octobre 1582) ; `e2e/a11y-audit.spec.ts` (le groupe à 390 px dans les quatre
langues, à un jour de DEUX chiffres et une année de QUATRE : à un jour d'un seul chiffre, la garde
du texte rogné ne pouvait pas voir le champ trop étroit, et sa falsification restait verte).

**Quand l'écart dépasse le diamètre (2026-10-03) : « dessiné hors de sa place réelle ».** La
fiche affichait l'écart juste, sans dire ce qu'il implique : 1 413 000 km pour la Terre vers
9998 av. J.-C., c'est 111 fois son diamètre. Au-delà d'UN diamètre, la sphère dessinée et la vraie
ne se recouvrent plus du tout, et la fiche l'écrit en une seconde phrase du même bloc (« Soit 5,7
fois son diamètre : à cette date, le corps est dessiné hors de sa place réelle. »). Le critère est
celui du diamètre parce qu'il a ce sens physique exact ; le rayon le déclencherait quand les deux
sphères se recouvrent encore. Le calcul est `diametersOff` de `core/positionProvenance.ts`, sur le
rayon que le script de validation écrit dans LA MÊME ligne du résumé que l'écart, jamais recopié.
**Ce n'est pas qu'une affaire de temps profond**, et c'est voulu : mesuré sur le résumé du
2026-10-02, 289 fenêtres dépassent le rayon, dont, AUJOURD'HUI, les satellites interpolés depuis
leur binaire Horizons (Amalthée et Styx à 6 et 8 diamètres). La fiche le dit à toute date.

Gardes : `src/ui/bodyInfo.test.ts` (la phrase juste au-dessus d'un diamètre, son absence juste
en dessous et sans rayon publié, et le cas réel de la Terre) ; `src/config/positionOffset.test.ts`
(chaque ligne mesurée d'un corps du catalogue porte un rayon, ÉGAL à celui de la fiche : les
deux falsifications, rayon absent et rayon décalé d'un kilomètre, sont rouges ; seuls les objets
d'instrument en sont dépourvus, et leur fiche n'a pas de bloc position) ; `e2e/temporal.spec.ts`
(Jupiter en 585 av. J.-C. à 5,7 diamètres, et le contre-témoin, la Terre en 2026 à 0,4 diamètre,
dont la phrase reste masquée alors que le bloc est visible : rouge avec un seuil à 0,1).

Gardes : `src/config/deepTimeWindows.test.ts` (les corps mesurés sont ceux qui se déclarent, la
cible interrogée est la cible déclarée, la règle du centième rejouée sur la donnée livrée, le
pavage sans trou de l'an 1 à l'an 9999), `src/core/positionProvenance.test.ts` (le trou est
extrapolé, pas reconstruit), `src/ui/dateField.test.ts` et `e2e/temporal.spec.ts` (un visiteur
parti à l'an 1000 LIT un chiffre, et la barre de temps garde sa date à l'an 500).

### Tests qui verrouillent tout ça

| Fichier                                      | Ce qu'il garde                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core/horizonsSatelliteOrbits.test.ts`       | chaque satellite boucle un tour sur sa période, sur les binaires **réellement committés**                                                        |
| `core/relativeElements.test.ts`              | le repli décrit la même orbite que le binaire (deux sources sans code commun)                                                                    |
| `core/satelliteOrbitRate.test.ts`            | la cadence du repli, sur la sortie observable                                                                                                    |
| `core/twoBodyPropagation.test.ts`            | la propagation, jusqu'à 40 révolutions                                                                                                           |
| `core/orbitLineSampling.test.ts`             | amplitude **et** régularité de la ligne, dans les deux modes ; le corps à moins de 1 000 km de sa ligne, aux bords de la couverture et au milieu |
| `core/orbitPath.test.ts`                     | la phase 0 de la ligne tombe sur la date affichée, pas une période avant                                                                         |
| `core/kepler.test.ts`                        | solveur hyperbolique (résidu, M non réduite, vis-viva, asymptote ν∞)                                                                             |
| `config/interstellar.test.ts`                | 21 vecteurs Horizons de −20 à +20 ans, Tp dérivé, ligne répartie en F                                                                            |
| `core/ephemerisPlausibility.test.ts`         | les deux bornes, sur 400 dates par fichier relatif et 2 000 par fichier héliocentrique ; Sedna et Halley acceptés                                |
| `core/horizonsInterpolation.test.ts`         | vecteurs Horizons ENTRE échantillons : rythme moyen, ballant de Pluton, seuil 100, binaires de Jupiter et d'Uranus                               |
| `core/timeScale.test.ts`                     | convention TT/TDB unique, installée dans astronomy-engine, importée partout                                                                      |
| `config/smallBodies.test.ts`                 | chaque jeu d'éléments contre Horizons à son époque ; décalage barycentrique                                                                      |
| `components/celestial/spinDirection.test.ts` | sens de rotation des corps du catalogue, dans les deux sens du temps                                                                             |

## Terminateur jour/nuit — contrat partagé entre couches

`src/core/terminator.ts` est la **source unique** de toute décision jour/nuit. Le module expose
une implémentation JS _et_ son miroir GLSL exact (`TERMINATOR_GLSL`, injecté dans les shaders en
remplacement de `#include <common>`) : les deux côtés doivent rester la même formule, c'est ce
qui rend les invariants ci-dessous testables sans GPU.

### Les trois courbes

| Fonction                                 | Pour quoi                                                                | Bande                         | Forme                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------- |
| `terminatorLight(raw, wrap)`             | éclairement direct d'une surface (remplace le `dotNL` de three.js)       | `+wrap` → `−wrap`             | Lambert pur au-dessus de `+wrap`, extinction tangente en `−wrap` |
| `terminatorDay(raw, wrap)`               | fraction de jour d'un calque superposé (nuages, pluie, halo)             | `+wrap` → `−wrap`             | smootherstep                                                     |
| `terminatorNight(raw, onset, rampWidth)` | couche qui **apparaît** la nuit (lumières de ville, clair de Lune)       | `onset` → `onset − rampWidth` | ease-out cubique                                                 |
| `terminatorTwilight(raw, wrap)`          | lueur du **ciel** au-dessus d'un sol déjà éteint (bandeau crépusculaire) | `+wrap` → ~`−wrap`            | colonne d'air éclairée × extinction côté jour                    |

`raw` est **toujours** `dot(normaleMonde, directionSoleil)`, c'est-à-dire le sinus de la hauteur
solaire. Aucune couche ne doit re-dériver sa propre rampe.

### Quatre invariants, chacun verrouillé par un test

1. **Règle produit — rien de nocturne sur le côté éclairé.** Toute couche qui n'existe que la
   nuit vaut `0` _exactement_ dès que le Soleil est au-dessus de l'horizon. C'est pourquoi
   `terminatorNight` part de `onset = 0` et non d'une valeur reculée.

2. **Direction du Soleil par fragment, jamais depuis le centre du corps.** Une direction unique
   pour toute la sphère est fausse de `asin(R/D)` — négligeable en Explo (~0,002° pour la Terre)
   mais ~1,64° en Éducatif, où les distances sont compressées alors que les rayons ne le sont
   pas. C'est l'ordre de grandeur des largeurs de crépuscule elles-mêmes. Les matériaux patchés
   disposent de `fragmentSunDir()`; les shaders écrits à la main calculent
   `normalize(sunPosition - vWorldPosition)`.

3. **Normale géométrique dans la bande du terminateur.** La surface abandonne sa normal map
   avant le terminateur (`reliefFade`, bornes `RELIEF_FADE_START/END`) parce qu'à lumière
   rasante les micro-facettes dessinent des contours durs. Toute couche qui décide un masque sur
   `dot(N, Soleil)` dans cette zone doit donc employer la normale **non perturbée** — sinon deux
   couches concentriques décident du même terminateur à partir de deux normales différentes et
   le bord suit le relief au lieu de suivre l'ombre.

4. **Pas de creux de luminosité au terminateur.** Le sol ne vaut plus que `wrap/4` au coucher et
   s'effondre ; la couche nocturne qui prend le relais doit monter **au moins aussi vite**, dès
   le coucher. D'où l'ease-out cubique (`f'(0) = 3`) et non smootherstep, dont les dérivées
   première et seconde nulles en `0` laissaient une marge sombre le long du terminateur.

5. **La bande ne doit pas dépendre de l'albédo.** L'invariant 4 était formulé en _relatif_ —
   « la somme sol + villes ne descend pas sous sa valeur au terminateur » — et cela ne suffit
   pas : cette valeur de référence, `wrap/4 ≈ 2,6 %` du plein soleil, est elle-même **sous le
   plancher d'affichage** une fois multipliée par l'albédo et compressée par le tone mapping.
   Mesuré sur le rendu (albédo neutre 0,5) : la surface atteint le noir 8 bits dès `raw ≈
+0,013`, soit **0,75° au-dessus** de l'horizon, et vaut 0 sur toute la bande de crépuscule.
   Statistique pixel par pixel du disque texturé : 100 % des pixels au-dessus du plancher à
   +8°, 4 % à +0,6°, **0 % de 0° à −2°**. La rampe des villes ne peut pas combler ce trou —
   elle ne s'allume que là où il y a des villes.

   La lumière qui manque est de la lumière de **ciel**, pas de sol : indépendante de l'albédo,
   présente au-dessus de l'océan comme du continent. `AtmosphereShader` la modélise déjà mais
   son facteur `rim = (1 − |N·V|)^power` s'annule en incidence normale : par construction il ne
   dessine que le limbe. D'où `terminatorTwilight`, ajouté sur la **surface** (là où vit déjà
   le clair de Lune), additif et sans multiplier `diffuseColor` :

   - `sunlitColumnFraction(raw) = exp(−R·(1/cos h − 1)/H)` — la part de colonne d'air encore au
     soleil, avec `H = 8 km` (hauteur d'échelle). Aucun paramètre libre : 1,00 au coucher, 0,89
     à 1°, 0,34 à 3°, 0,012 à 6°. La lueur s'éteint donc d'elle-même à la fin du crépuscule
     civil — la même borne que `TERMINATOR_WRAP_ATMOSPHERE`, sans qu'on l'ait imposée.
   - `× (1 − terminatorDay(raw, wrap))` — nul **exactement** en `+wrap`, ce qui borne la bande
     côté jour.

   **La largeur passée est celle de la COQUE atmosphérique (`TERMINATOR_WRAP_TWILIGHT_SKY`,
   13,2°), pas celle du sol.** C'est une correction du 2026-09-11, et une erreur de couche :
   calé sur le sol, le terme s'annulait en +6° avec une pente nulle, donc restait quasi nul bien
   en dessous — alors que le sol, lui, s'était déjà effondré à cette hauteur. Il restait un
   **creux** entre l'extinction du sol et le démarrage de la lueur : luminance moyenne 23 à +8°,
   **7,5 à +5°**, 25 au terminateur. Ce facteur 3 se lit comme un trait sombre séparant le jour
   de sa propre lueur, et faisait paraître le bandeau posé sur l'image plutôt qu'issu d'elle.
   La règle du projet dit où est la faute : **la largeur est une propriété de la couche**, et
   cette lueur est émise par l'air, pas par le sol. Après correction, 18,6 contre une épaule à 25. Côté nuit rien ne déborde : c'est `sunlitColumnFraction` qui y décide de l'extinction.

   Amplitude posée par **continuité**, pas à l'œil : le maximum vaut l'éclairement du sol au
   haut de la bande (`wrap × I × albédo / π`, albédo de Bond publié 0,306), donc la courbe
   rendue prolonge la rampe du jour au lieu de tomber d'une falaise. Après correction, mesuré au
   même endroit : 100 % des pixels au-dessus du plancher de +3,4° à −4,0°, 0 % dès −5,2° (les
   villes reprennent, contraste intact).

6. **La couleur doit avoir un pilote distinct de la luminosité.** Corollaire du point 5, et le
   défaut qu'il a fallu livrer deux fois pour comprendre. Le bandeau passe du doré au bleu, et
   ce fondu était piloté par `sunlitColumnFraction` — qui est **aussi** un facteur de son
   amplitude. La partie dorée couvrait donc exactement la partie visible, et le bleu n'arrivait
   que là où il ne restait plus rien à colorer. Mesuré tranche par tranche : rapport rouge/bleu
   **11,2 au terminateur**, encore 3,5 à +2,9° au-dessus de l'horizon. Rendu, un bandeau
   brun-rouge en travers de tout le disque, jour compris.

   `terminatorTwilightWarmth(raw, wrap)` rejoint donc le contrat, avec ses propres facteurs :
   `sunlitColumnFraction²` (le rapport bleu/rouge du trajet rasant s'effondre bien plus vite que
   `s` lui-même, loi de Rayleigh en λ⁻⁴) et une retombée **côté jour** via `1 − terminatorDay`
   remis à l'échelle de sa valeur ½ au terminateur — sans quoi la teinte chaude tiendrait à fond
   jusqu'à `+wrap`, alors qu'à 3° de hauteur le ciel est bleu. Résultat : or dans les deux
   degrés qui encadrent le terminateur, bleu de part et d'autre.

7. **Une teinte normalisée en luminance n'est pas une teinte désaturée.** Les deux teintes du
   bandeau étaient sursaturées d'un facteur ~3, chacune pour sa propre raison. La chaude était
   choisie trop rouge (rapport rouge/bleu de 11,6 en linéaire, quand un ciel de soleil rasant
   photographié depuis l'orbite se situe vers 3 à 4). La froide n'était **pas choisie pour cet
   usage** : c'est `atmosphereColor` du catalogue, écrite pour le **halo au limbe**, où le
   regard traverse des centaines de kilomètres d'air en rasant. Vue au zénith d'un point du
   disque, après diffusions multiples, elle doit être gris-bleu — même couleur, deux géométries,
   deux saturations. La normalisation en luminance **aggrave** le problème plutôt que de le
   corriger : diviser un bleu sombre par sa faible luminance fait exploser son canal bleu
   (rapport rendu 0,06 à 2,9° sous l'horizon, un bleu de synthèse sans aucun rouge).
   `TWILIGHT_SKY_NEUTRAL_SHARE` mélange donc la teinte froide vers le blanc — qui a par
   définition une luminance de 1, donc désature **sans** toucher à la luminosité, et la
   séparation teinte/amplitude tient toujours.

   Les deux rapports sont bornés par `src/config/twilightTint.test.ts`, qui lit les uniformes
   réellement posés par le matériau. C'est le test qui manquait : toutes les garanties
   existantes portaient sur la LUMINOSITÉ du bandeau et étaient vraies, or un bandeau brun-rouge
   saturé et un coucher de soleil crédible rendent exactement la même luminance. La sonde de
   terminateur (`?debug-terminator`) renvoie désormais aussi la moyenne des trois canaux par
   tranche — sans elle, ce défaut n'était pas observable.

8. **L'or n'existe qu'en VUE RASANTE — et c'était une erreur de géométrie, pas de teinte.**
   Le point 7 a été réglé deux fois, dans les deux sens, sans succès : bandeau signalé
   « brun-rouge », désaturé, puis signalé « voile blanchâtre ». Trois saturations essayées
   (rapports 3,59 / 3,01 / 2,19) rendent des images **mesurément indiscernables**. La
   saturation n'était pas le levier.

   Deux photographies NASA, mesurées pixel par pixel, donnent la réponse. Sur une vue ISS du
   limbe au lever orbital, la coupe verticale à travers l'arc donne, en rapport rouge/bleu puis
   luminance : bleu 0,30 / 109, blanc 1,00 / 252, or 1,84 / 175, orange 2,60 / 152, rouge
   6,6 / 94. L'or est donc réel **et lumineux**. Sur une image Galileo de la Terre à moitié
   éclairée — le terminateur traversant le disque exactement comme dans cette application — le
   même rapport ne dépasse **jamais 0,75**.

   Le rendu avait 2,05 à une luminance de 25 : la teinte de l'or réel au sixième de sa
   luminosité, ce qui s'appelle du brun, et peinte là où la photographie n'en montre aucun.
   Vers le limbe la ligne de visée traverse des centaines de kilomètres d'air et Rayleigh a
   dépouillé le bleu ; vers le centre du disque elle traverse une seule masse d'air, et le ciel
   crépusculaire y est gris-bleu.

   `twilightWarmthViewFactor(viewCos) = (1 − |N·V|)²` borne donc la chaudeur par la géométrie du
   regard. Le carré n'est pas un réglage : c'est la forme du `rim` du halo atmosphérique, qui
   décrit déjà cette dépendance pour la même raison. Mesuré après correction, terminateur au
   centre du disque : rapport entre 0,51 et 0,79 sur toute la bande, dans la fourchette de la
   photographie. **Leçon de méthode** : « réaliste » se tranche contre une référence mesurée,
   pas contre un jugement — deux réglages à l'aveugle n'avaient rien donné, une photographie a
   réglé la question en une passe.

   Le bandeau est réservé aux corps qui ont **à la fois** une atmosphère et le socle `moonlight`
   dont il réutilise les varyings monde — aujourd'hui la Terre seule. L'étendre à Vénus ou Mars
   demande d'y activer ces varyings, pas de toucher au terme.

### Largeurs

La largeur du crépuscule est une **propriété du corps et de l'altitude de la couche**, pas un
réglage global : `TERMINATOR_WRAP_VACUUM` (3°) pour un corps sans atmosphère,
`TERMINATOR_WRAP_ATMOSPHERE` (6°, crépuscule civil) pour un corps qui en a une, et
`twilightWrapAtAltitude()` pour les couches en altitude — une couche haute reste au soleil après
le coucher au sol, c'est ce qui fait rougeoyer les nuages sur un sol déjà sombre.

### Ajouter une couche

Les couches sont **opt-in par corps** : aujourd'hui seule la Terre porte la pile complète
(surface, lumières, nuages, pluie, thermique, atmosphère) et seule elle a une normal map. Un
corps sans couche ne paie rien — les uniformes et les blocs GLSL ne sont injectés que si l'option
correspondante est demandée (`moonlight`, `cloudShadow`, `eclipseShadow`…). Pour en ajouter une :

1. déclarer la géométrie/matériau dans `config/layerConfig.ts` et son rayon dans
   `LAYER_RADIUS_SCALE` ;
2. trancher d'abord **apparence physique ou couche d'instrument** (voir ci-dessous) ; si c'est
   une apparence, lui donner une entrée dans `LAYER_TERMINATOR_WRAP`, choisie par son
   **altitude réelle** et non par son rayon de mesh ;
3. appeler la fonction partagée qui correspond à sa nature (calque diurne → `terminatorDay`,
   couche nocturne → `terminatorNight`), jamais une formule maison ;
4. dériver la direction du Soleil par fragment.

### Apparence physique ou couche d'instrument

La règle produit est de rendre le plus réaliste possible sous nos contraintes, à l'échelle
équivalente. Elle sépare les couches en deux familles, et c'est cette séparation — longtemps
implicite — qui décide de la présence d'un terminateur :

- **apparence physique** (nuages, précipitations) : un objet qu'on verrait depuis l'orbite. Le
  Soleil l'éclaire, donc il s'éteint la nuit, à la largeur de **son** altitude. Une entrée dans
  `LAYER_TERMINATOR_WRAP`.
- **couche d'instrument** (température, pression, humidité, vent) : un champ de données colorié,
  l'apparence de rien. L'assombrir la nuit ne le rendrait pas plus réaliste, cela rendrait
  illisible une information qui n'a jamais prétendu être une image. Même famille que le HUD et
  les labels (cf. l'invariant Explo). Pas d'entrée.

La largeur est une propriété de la **couche**, jamais de la **source** de la donnée. Défaut
réellement livré et corrigé par cette carte : les couches modèle (Open-Meteo) passent par
`CelestialObject.setDataOverlay`, qui remplaçait le matériau de la couche par un
`MeshBasicMaterial` nu — les nuages satellite s'éteignaient au terminateur et les nuages modèle,
la même chose physique sur le **même mesh**, brillaient à plein régime sur la face nuit.

`src/config/layerConfig.test.ts` et `src/shaders/terminatorUsage.test.ts` refusent une couche qui
appelle une fonction du terminateur sans en embarquer la définition, ou qui contourne le contrat.

### Mesurer le terminateur en pixels (`?debug-terminator`)

Les deux derniers défauts de cette section sont passés sous des tests unitaires verts : les
courbes étaient justes, c'est ce que l'écran en faisait qui ne l'était pas. `src/ui/
terminatorProbe.ts` rend cette mesure reproductible — `frame()` place la caméra à 90° du Soleil
(le terminateur traverse le centre du disque), `sample()` renvoie par tranche d'éclairement la
part de pixels au-dessus du plancher d'affichage, la luminance moyenne et le maximum.
`e2e/terminator.spec.ts` s'en sert comme garde-fou.

Deux pièges y sont encodés, tous deux payés une fois : l'instantané doit être **atomique**
(pixels, pose de caméra et position du corps lus dans la même frame, sinon la correspondance
pixel → éclairement est fausse en silence), et le **bord du disque** doit être exclu (`N·V <
0.45`) — le rayon y est tangent et le halo atmosphérique additif y est brillant, si bien que
chaque tranche ramasse un pixel de limbe et la mesure sort plate.

**Limite connue** : sous le rendu logiciel des runners, la `DataTexture` des couches météo
MODÈLE ne remonte pas — le calque sort noir opaque, avec ou sans correction. Une assertion en
pixels y serait verte pour une mauvaise raison ; c'est pourquoi le test de ces couches lit la
largeur de crépuscule annoncée par le matériau (`twilight=` dans `?debug-meteo`) plutôt que des
pixels.

## Ce que montre la première vue, avant tout réglage

UNE règle, écrite une fois dans `ui/defaultDisplay.ts` et lue par le tableau des Réglages, parce
que chaque couche décidait jusque-là de son propre défaut et que c'est le genre d'incohérence
qu'on ne voit plus à force de la regarder :

- **Les ÉTIQUETTES** : le Soleil, les huit planètes et la Lune (`MAJOR_BODIES` dans
  `ui/exploHud`). Reçue le 2026-09-11 : toutes les afficher donnait vingt-quatre étiquettes
  empilées sur la vue initiale, Phobos, Hygie, Orcus et Bennu comprises.
- **Les OBJETS** : tout le catalogue est dessiné, puisque c'est la scène elle-même.
- **Les ORBITES** : celles des planètes seules ; lunes, naines et petits corps en option.
- **Les OBJETS D'INSTRUMENT** (sondes, objets interstellaires) : ni point ni étiquette, en option
  comme les orbites des petits corps (lot 14, 2026-09-22). Mesuré avant : BepiColombo,
  OSIRIS-REx, Parker Solar Probe, Juno et 3I/ATLAS nommés dès le chargement, le nom
  d'OSIRIS-REx sur celui de Vénus. Ce sont des aides de navigation peintes par-dessus la scène,
  pas des corps qu'elle contient.

Tenu par `ui/defaultDisplay.test.ts` (chaque ligne du tableau confrontée à la règle) et par
`e2e/spacecraft.spec.ts` et `e2e/interstellar.spec.ts` (`data-markers` à 0 au chargement).

Trois exceptions qui ne se devinent pas :

- **L'objet SÉLECTIONNÉ est toujours peint et nommé**, dans toutes les couches
  (`SpacecraftOverlay.setTarget`, `InterstellarOverlay.setTarget`, et le filtre de l'`ExploHud`
  ci-dessous). Sans elle, choisir Juno dans la palette, sondes masquées, ouvrirait une vue sur un
  point que rien ne dessine : le défaut même qui avait rendu les sondes actives dans les deux
  modes. Falsifié : `?body=juno` doit peindre exactement un marqueur.

- **Masquer n'est pas SUPPRIMER.** `ExploHud.update` crée l'élément DOM du libellé AVANT
  d'appliquer le filtre du panneau. L'ordre inverse a été livré une fois : les corps décochés
  n'obtenaient plus d'élément, et Cérès, Vesta, Pallas, Halley et les quatre lunes galiléennes
  devenaient **introuvables par la recherche**, pas seulement anonymes.
- **La cible traverse toujours le filtre**, mais pas pour afficher son nom — le CSS masque
  délibérément texte et trait d'une cible pour ne pas écrire par-dessus l'astre visé. Ce que
  l'exception garantit, mesuré en la retirant, c'est la classe `is-target` : sans elle un corps
  décoché puis sélectionné ne l'obtient jamais, et l'élément reste anonyme pour le HUD,
  l'animation d'acquisition et plusieurs scénarios e2e.

**Les lignes d'orbite s'effacent à l'approche** (`core/orbitFade.ts`). De près, le trait passe
DEVANT le globe — géométriquement juste, puisque la caméra est à l'intérieur de l'orbite — et se
lit comme un globe transparent. Le `depthTest` n'y peut rien, il est déjà actif et a raison : ce
n'est pas un défaut de profondeur mais de PERTINENCE. La règle est énoncée en **rayons du corps**,
seul cadrage valable pour Mercure comme pour Jupiter et invariant au changement d'échelle
éduc↔explo : rien sous 15 rayons (≈ 3,8° de rayon apparent), ligne pleine au-delà de 60 (< 1°,
environ la Lune vue de la Terre). Chaque ligne est jugée sur SON corps, donc celle d'un corps
lointain reste pleine pendant que celle du corps approché s'efface.

## Libellés : une seule place occupée pour toutes les couches

Les noms projetés viennent de deux familles qui s'ignoraient : les libellés DOM de l'`ExploHud`,
qui évitaient déjà les panneaux et leurs voisins, et les noms dessinés au canvas par les couches
d'instrument (sondes, objets interstellaires), qui n'évitaient rien. Le 19 octobre 2017,
« 1I/ʻOumuamua » s'imprimait par-dessus « Lune » et « OSIRIS-REx ».

`core/labelSpace.ts` tient le compte commun — sans DOM, sans canvas, sans Three.js. Une image =
un `reset()` (emprises des panneaux), puis chaque couche demande une place (`placeText`, huit
positions candidates autour du marqueur) et déclare celle qu'elle prend (`add`), dans l'ordre où
elle dessine. Quand rien ne tient, la couche dessine son marqueur SANS son nom : un marqueur seul
reste lisible, deux noms superposés ne le sont ni l'un ni l'autre.

Une subtilité qui se paie si on l'oublie : la couche interstellaire ne repeint que si la vue a
changé. Sa décision inclut donc l'empreinte (`signature()`) de la place commune, sinon elle
garderait un nom posé là où une autre couche vient d'écrire.

**Honnêteté sur la vérification** : le mécanisme est tenu par `core/labelSpace.test.ts` (quatre
mutations tombées, dont une qui a révélé que l'empreinte n'était pas testée), et l'écran montre
des libellés séparés en Éduc comme en Explo. La scène EXACTE du rapport (1I par-dessus « Lune »)
n'a pas pu être reproduite dans cette session : à cette date, ces marqueurs tombent hors des
cadrages essayés. C'est donc vérifié structurellement, pas contre cette image-là.

### Deux pièges des couches canvas

- **Taille d'affichage.** `position: fixed; inset: 0` n'étire PAS un `<canvas>` : élément
  remplacé, il garde la taille de son tampon (fenêtre × densité de pixels). À 125 % (réglage
  Windows courant), sondes, petits corps et objets interstellaires étaient dessinés 1,25 fois trop
  grands et glissaient loin des corps 3D. D'où `width/height: 100%` explicites, tenus par
  `e2e/overlayCanvasSize.spec.ts` à densité 1,25 — le reste de la suite tourne à 1, où le défaut
  est invisible.
- **Écart marqueur-nom.** Il doit dépasser le rayon du point PLUS la marge de respiration :
  à 6 px, la position collée était toujours « occupée » par le point lui-même, et chaque nom
  partait à +40 px jusqu'à être coupé au bord. `markerLabelCandidates` calcule les positions sur
  la largeur du texte, avec `MARKER_LABEL_GAP` = 8 px.

**Trajectoires interstellaires : en option.** Une hyperbole ne se referme jamais ; tracées par
défaut, les trois se lisaient comme des orbites cassées en travers de la vue d'ensemble. Depuis le
lot 14, le tracé est la colonne « Orbite » de la ligne de chaque objet (une hyperbole y tient la
place d'une orbite), et il ne se conserve pas d'une visite à l'autre, comme tout le contenu de la
scène (cf. « La surface Réglages d'affichage »).

## Un repère derrière un corps ne se peint pas par-dessus (ligne 45.8, 2026-10-09)

Les couches instrument (petits corps, sondes, objets interstellaires, marqueurs et étiquettes de
l'Explo) dessinent en 2D sur un canevas posé AU-DESSUS du rendu WebGL : rien ne les masquait quand
leur objet passait derrière une planète. Vu de près, Mars portait 1 064 pixels de marqueurs
d'astéroïdes sur son sol, pris d'abord pour des étoiles. **La mesure a d'abord écarté le
coupable supposé** : la même vue sans le champ d'étoiles ne change aucun pixel du disque, et la
passe de lueur, qui l'aurait expliqué, ne tournait même pas ; c'est la même vue SANS les
catégories de petits corps qui a montré les 1 064 pixels.

`core/screenOcclusion.ts` (pur) répond « ce point est-il caché ? » : le segment caméra → point
traverse-t-il la sphère d'un corps avant de l'atteindre. `MainSolarSystemApp` recompose une fois
par image l'ensemble des occulteurs (corps VISIBLES, sphère INSCRITE au globe rendu : rayon rendu
× plus petit demi-axe de la figure), réduit aux corps dont le rayon apparent dépasse un milliradian
(un ou deux en pratique, donc 8 000 petits corps restent bon marché). Les quatre couches le
consultent avant de projeter ; l'étiquette d'un corps ne se cache pas derrière lui-même, et un
corps qui contient la caméra ne masque rien. La sphère inscrite est un choix : un repère visible au
ras du limbe n'est jamais caché à tort, et seule une bande de l'aplatissement d'une géante peut en
laisser passer un, ce qui est le moindre des deux défauts.

Gardes : `core/screenOcclusion.test.ts`, et `e2e/smallBodyFilters.spec.ts` (au-dessus de Mars qui
remplit l'écran, la couche publie `data-drawn` = 0 et `data-occluded` > 0 ; l'occultation
désactivée, il rougit).

## Couches d'instrument pendant le morph Éduc↔Explo

Les corps 3D n'sautent pas d'un mode à l'autre : `OrbitalMechanics` interpole leur position
pendant 1,2 s (`scaleMorph`). Une couche 2D qui dessine à l'échelle Explo pendant ce temps part
aussitôt à sa position finale et se décolle des corps qu'elle annonce — c'est ce que faisaient
les marqueurs de sondes et de petits corps. `core/overlayScale.ts` porte la règle
(`morphedSceneRadius`, `scaleToScene`) : les positions Éduc et Explo étant colinéaires,
interpoler le rayon revient exactement à interpoler la position.

L'ÉCHELLE de toutes ces couches suit le morph. Leur VISIBILITÉ, elle, ne se décide plus de la
même façon pour toutes. Le champ de petits corps SBDB (`smallBodyOverlay`) suit toujours le
morph : il apparaît dès que la transition démarre et ne disparaît qu'une fois revenu à
l'Éducatif. Les sondes et les objets interstellaires sont, eux, actifs dans les DEUX modes
depuis qu'ils sont sélectionnables (§ « Objets d'instrument navigables » ci-dessous) — les
restreindre à un mode ouvrait une vue sur un point que rien ne dessinait. L'échelle reste tenue
par `core/overlayScale.test.ts`, qui compare les deux extrémités à `ScaleService` — la source
d'échelle de la scène — plutôt qu'à une formule recopiée.

**Ce que les tests ne voient pas** : la suite e2e tourne en `reducedMotion: 'reduce'`, donc le
morph y est INSTANTANÉ ; aucun scénario ne peut observer un état intermédiaire. La vérification
est la comparaison à l'écran, faite à 450 ms de transition : sans la correction, le marqueur de
Juno quitte le champ pendant que Jupiter glisse encore ; avec, il reste collé à la planète.

## Objets d'instrument navigables — sondes et interstellaires

Onze sondes (`src/registry/spacecraft/`) et trois objets interstellaires
(`src/registry/interstellar/`) sont peints par une couche 2D. Ils portaient un nom à l'écran et
n'existaient nulle part ailleurs : introuvables à la recherche, impossibles à cliquer, absents
du tableau Réglages, sans fiche. C'était la seule catégorie d'objets nommés dans cette
situation.

**Ils n'entrent PAS dans `CELESTIAL_CONFIG`, et c'est le choix central.** Ce catalogue décrit ce
que la scène fabrique : un mesh, des textures à précharger, une ligne d'orbite fermée, une page
d'atterrissage, une vignette de partage, une fiche de faits sourcés. Une sonde n'avait rien de tout
cela (**SUPERSEDED pour la page et la vignette le 2026-10-03** : les sondes ont gagné depuis des
faits de lancement sourcés et ce que l'archive du PDS déclare qu'elles embarquent, et elles ont
désormais leur page, par un générateur À PART, sans entrer dans ce catalogue ; cf. § « Pages
d'atterrissage par corps et vignettes de partage », paragraphe « Les objets d'instrument »), et l'invariant Explo lui interdit même une taille apparente plancher. L'y faire entrer
aurait demandé une exception dans `CelestialObjectFactory`, dans `TextureSystem`, dans
`catalogValidation`, dans `OrbitalMechanics` et dans les quatre générateurs de pages — cinq
exceptions pour partager quatre champs. `src/config/navigable.ts` ne partage donc que ce qui est
réellement commun : un nom, une catégorie, une couleur, une description, et le droit d'être
cherché, ciblé et réglé. `NAVIGABLE_BODIES` est la table que consulte la couche UI là où elle
lisait `flattenBodies(CELESTIAL_CONFIG)` ; la scène, elle, ne connaît toujours que le catalogue.
`src/config/navigable.test.ts` tient les deux moitiés du contrat, dont l'absence du catalogue.

**L'ancre.** La caméra a besoin d'un `Object3D` à suivre. `ui/navigableAnchors.ts` en crée un
par objet : un `THREE.Group` VIDE, sans géométrie ni matériau, qui ne dessine aucun pixel. Ce
n'est pas une sphère mandataire déguisée — rien ne la rend visible, et le marqueur affiché reste
celui de la couche 2D. Elle est placée par le placeur que reçoit aussi la couche des sondes
(`core/instrumentPlacement.ts`) : la caméra regarde donc le point où le marqueur est peint, dans
les deux modes, pendant toute la transition, et quand une sonde en orbite est posée dans le
système de son corps (§ suivant). `CameraSystem` les reçoit par
`registerTargets` ; ce qu'il demande d'une cible est décrit par `CameraTarget`, bien plus petit
qu'un `CelestialObject`.

**La disponibilité est MESURÉE, jamais déduite.** Un corps du catalogue existe à toute date ;
une sonde, non. Hors de la couverture de son fichier Horizons — avant le lancement, au-delà de
la solution de trajectoire — la source ne répond pas, et un objet interstellaire n'est dessiné
que dans sa fenêtre autour du périhélie. L'ancre retient donc « la source a répondu », pas une
date écrite à côté d'elle. L'entrée de palette reste listée et cherchable, mais `aria-disabled`
et inerte : son absence dit quelque chose de la DATE affichée, pas de l'objet. Mesuré au
2026-09-19 : Cassini (mission finie en 2017) et Rosetta (2016) sont grisées ; en 1970 les
quatorze le sont.

**Le clic.** Les canvas d'instrument sont en `pointer-events: none`. Le picker du canvas WebGL
consulte donc leurs marqueurs AVANT de lancer son rayon (`ui/bodyPicker.ts`, `OverlayHitTest`) —
dans cet ordre, parce qu'ils sont peints par-dessus la scène : ce qui est sous le pointeur est
le marqueur, pas ce que le rayon trouverait derrière lui. Falsifié en inversant l'ordre.

**Ce qu'ils n'ont pas, et pourquoi.** Pas de case dans la colonne « Orbite » du tableau
Réglages pour une sonde : elle n'a pas d'orbite fermée (assistances gravitationnelles, halo L2),
et sa trajectoire n'est pas dessinée ; la cellule reste vide plutôt que de porter une case sans
effet. [SUPERSEDED le 2026-10-11 : la cellule d'une sonde porte sa trajectoire, cf. le
paragraphe suivant.] Un objet interstellaire, lui, y a sa trajectoire hyperbolique. Pas de fait chiffré dans
leur fiche non plus : leurs registres portent une date de lancement et une désignation, mais
sans champ `source`, et un fait sans provenance ne s'affiche pas (§ « Faits sourcés »). Les
sourcer est le travail qui rendrait leur fiche comparable à celle d'un corps. [SUPERSEDED pour
les faits : les sondes portent des faits de lancement sourcés depuis le 2026-09-20 (PR #14).]

**La trajectoire d'une sonde (2026-10-11).** Sa case de la colonne « Orbite », éteinte par
défaut comme celles des objets interstellaires. Ses positions étant désormais tenues partout à
1 % de la distance au corps rencontré (survols, phases en orbite, petits corps), une ligne qui
passe par elles dit vrai. Deux tracés, parce qu'une sonde change de repère :

- **En route**, hors des phases `satelliteOf` : le chemin héliocentrique sur toute la couverture
  du fichier, en tronçons coupés aux phases (`core/spacecraftTrajectory.ts`). 1 500 instants
  répartis au prorata de la durée, plus 64 dans chaque segment qui touche un tronçon : un survol
  tourne en quelques heures, et une corde entre deux points à un mois d'écart traverserait la
  planète. Chaque point est placé par `scaleToScene`, la règle du marqueur hors d'une phase.
- **En orbite**, quand la date tombe dans une phase : la révolution en cours, sur une période
  osculatrice centrée sur la date (vitesse par différence centrée de ±60 s, vis-viva), bornée à
  la phase. Ses 240 instants sont répartis en ANOMALIE EXCENTRIQUE et non en temps : Juno passe
  son périjove en quelques heures sur une orbite de 53 jours (e ≈ 0,98), et des instants
  réguliers en temps coupaient le périjove d'une corde (vu à l'écran, puis tenu par
  `spacecraftTrajectory.test.ts`). Chaque point est la position du corps À LA DATE DE LA SCÈNE
  plus le vecteur relatif à son instant, puis passe par le placeur du marqueur
  (`core/instrumentPlacement.ts`) : la ligne passe par le marqueur et se pose autour du corps
  comme la ligne d'orbite d'une lune, en Éducatif, en Explo et pendant le morph. En Explo, une
  orbite de Mars Express reste sous le pixel à vraie échelle : c'est l'invariant du mode.
- **Le chemin parcouru** est tracé plus franchement (opacité 0,55) que le chemin à venir (0,22).
- **Rien au démarrage.** Le tracé (`ui/spacecraftTrajectories.ts`) est un morceau déclaré hors
  démarrage, chargé à la première trajectoire allumée ; ses octets se demandent alors, tronçon
  par tronçon, par `ensureCoverage` avec un intervalle par sonde. **Cet intervalle vaut pour les
  segments de la sonde** (`HorizonsEphemerisService._planBody`) : sans cela, le survol de la
  Terre par Juno en 2013 n'était pas chargé pour une scène de 2026, et la ligne y passait par le
  fichier d'un jour. Le planificateur ignorait en effet l'intervalle d'un fichier que la date de
  la scène ne touche pas ; un segment se planifie donc depuis une date qu'il couvre (garde :
  `ephemerisWindowLoad.test.ts`, falsifiée en retirant la règle). La couverture d'une sonde et
  de ses segments se lit au manifeste, avant tout octet (`trajectoryCoverage`), ses bords rentrés
  de deux minutes : le fichier est en TDB, en avance de 69 s sur l'UTC.
- **La garde e2e** (`e2e/spacecraft.spec.ts`) : ni ligne ni module au démarrage, puis la
  trajectoire de Mars Express tracée sans son marqueur, puis éteinte.

## Une sonde en orbite se pose comme une lune (lot 14)

**Le défaut, mesuré.** Les couches d'instrument plaçaient chaque objet par `scaleToScene`, la
compression radiale √r du Soleil. Or l'Éducatif agrandit les corps et écarte les lunes de leur
planète (`educationalParentOrbitScale`) : une sonde en orbite, comprimée comme un objet
héliocentrique, tombait au centre de la sphère agrandie. Au 2026-09-22 : JWST à 0,16 unité du
centre de la Terre (rayon 1), Juno à 0,56 du centre de Jupiter (rayon 4), BepiColombo à 0,19 de
celui de Mercure (rayon 0,38). Sur la couverture de leurs fichiers, Cassini dans Saturne 68 % du
temps, Juno dans Jupiter 72 %, JWST dans la Terre 100 %. Aucun objet n'est jamais dans un corps
à vraie échelle : l'Explo n'était pas en cause.

**La règle.** Le catalogue DÉCLARE le repère d'une lune (`frame: 'parentRelative'`) ; une sonde
déclare les PHASES où elle est le satellite d'un corps (`satelliteOf` dans sa fiche
`src/registry/spacecraft/*.json`). Pendant une phase, `core/instrumentPlacement.ts` la place
comme une lune : la position Éducatif du corps, plus le vecteur relatif réel compressé par
`educationalSatelliteDistance`, qui est la règle des lunes appliquée à un satellite sans rayon
(même facteur commun, puis au moins la surface agrandie plus l'écart, là où la sphère Éducatif
a déjà cessé d'être à l'échelle). L'ordre avec les lunes est conservé : Juno à l'apojove
(0,054 UA) est tracée au-delà de Callisto (0,0126 UA), à 28 unités de Jupiter contre 13,5. La
position du corps vient de `OrbitalMechanics.heliocentricAU`, la règle même qui le dessine.
**L'Explo reste la vraie position, sans exception** (tenu par `core/instrumentPlacement.test.ts`),
et le morph interpole les deux comme pour un corps.

**Les phases sont DÉRIVÉES, jamais saisies** (`core/satellitePhases.ts`, `pnpm spacecraft:phases`),
et `src/config/satellitePhases.test.ts` les confronte aux fichiers livrés. Critère, jour par
jour : énergie à deux corps négative et dans la sphère de Hill ; pour un corps dont toute la
sphère de Hill tombe sur la surface agrandie (`educationalSurfaceClampAU`, Bennu et Ryugu, aucune
planète), la présence dans la sphère suffit, puisque l'énergie d'un astéroïde est sous le bruit.
Une phase va du premier au dernier jour retenu, s'il y en a au moins 30. Résultat : JWST et la
Terre dès le 2021-12-27, lendemain du début de son fichier, jusqu'à sa fin, Juno et Jupiter depuis le 2016-07-05, jour où s'achève son
insertion en orbite (la NASA la publie au 4 juillet, heure de Californie : la combustion s'est
terminée à 03 h 53 UTC le 5), Cassini et Saturne du 2004-07-01 au 2017-09-13, BepiColombo et Mercure dès le 2026-10-13
(fichier prédit), OSIRIS-REx et Bennu du 2018-12-01 au 2021-04-15, Hayabusa2 et Ryugu du
2018-06-22 au 2019-11-20. Aucune pour les Voyager, New Horizons, Parker, Rosetta (67P n'est pas
au catalogue). [SUPERSEDED : 67P est au catalogue depuis le 2026-10-04, sans phase
`satelliteOf` déclarée pour Rosetta, ce que ce § ne mesurait pas.]

**BepiColombo avant son arrivée à Mercure (2026-10-06).** Horizons sert désormais une solution
de l'ESA « ajustée jusqu'au 2026-09-28, prédite ensuite », jusqu'au 2027-04-11. Régénéré, le
fichier diffère de l'ancien de 11 701 km au plus (le 2026-12-12) et de 7 722 km mi-décembre, une
fois la sonde autour de Mercure ; la phase dérivée ne bouge pas (2026-10-13 au 2027-04-08). Une
trajectoire PRÉDITE se révise à chaque manœuvre : régénérer près des échéances (le segment
ci-dessous ET sa référence, `node scripts/capture-segment-reference.mjs`).

**BepiColombo autour de Mercure : un segment (2026-10-06).** Après l'arrivée la sonde tourne
autour de Mercure (2 900 à 3 900 km du centre le 2027-03-15, quelques heures par tour), ce qu'un
fichier au pas d'UN jour ne décrit pas : l'application la plaçait jusqu'à 27 000 km de Mercure
quand Horizons la dit à 3 000, heure par heure. Le manifeste porte donc un SEGMENT,
`bepicolombo-mercury` (`segmentOf: "bepicolombo"`, `center: "mercury"`) : sur sa couverture,
`getHeliocentricAU("bepicolombo")` rend Mercure plus ce fichier, et le fichier grossier n'y sert
PAS de repli (sans les octets du segment, la position est absente, comme hors fenêtre).

- **Ancres de 12 h, propagées à deux corps autour de Mercure** (`attractorMu`, la masse de la
  fiche de Mercure), toujours, sans critère de période : un segment existe justement parce que
  son pas ne résout pas l'orbite. Le pas a été MESURÉ en décimant un tirage au pas de 10 min de
  toute la phase : sans rien d'autre, 12 h laissaient 3 118 km au pire.
- **Les manœuvres sont LUES dans ce tirage, pas écrites** (`core/impulseDetection.ts`) : sur
  10 min, un état propagé à deux corps rejoint le suivant à 14 m en médiane et 104 m au plus ;
  à travers une poussée, de 6,6 à 10,5 km. Seize épisodes de 20 à 40 min, de la capture
  (2026-11-21) aux descentes de mars 2027. Chaque épisode, élargi d'un intervalle de chaque côté
  (une poussée qui remplit une partie d'un intervalle laisse jusqu'à 940 m à ses bords), devient
  un instant publié en `impulses`, où le service propage d'un seul côté, comme à l'impact de
  DART. Le générateur imprime le fond et refuse un fond à moins d'un tiers du seuil (1 km).
- **Mesuré contre Horizons par le service réel** (`segmentReference.test.ts`, vecteurs capturés
  autour de chaque manœuvre et tous les deux jours) : 56 km au pire autour des manœuvres (1,83 %
  de la distance à Mercure, pendant la capture), 10 km ailleurs (0,34 %). Falsifié : sans les
  manœuvres 2 528 km, sans le segment 49 634 km.
- **Le prix** : 357 ancres, 17 136 octets, 96 octets par jour simulé pendant la phase (le pas de
  2 h ne faisait pas mieux au pire, 103 km, pour six fois les octets ; le pas de 10 min, 1,23 Mo,
  aurait multiplié par sept le débit de la lecture accélérée).

**Les survols : un segment par rencontre (2026-10-11, ligne 45.10).** La validation à
48 dates (`pnpm ephemeris:validate`) ne tombe jamais sur un survol, qui dure quelques heures :
elle annonçait 0,1 km pour JUICE, que la scène plaçait à 20 000 km de sa vraie position au
survol de la Terre du 2024-08-20, c'est-à-dire de l'autre côté de la planète. Mesuré sur les
14 sondes : **71 rencontres, 61 hors d'une borne de 1 % de la distance à la planète**, jusqu'à
3 732 % (OSIRIS-REx à son retour de 2023). Le défaut était antérieur aux sondes de l'ESA, qui
l'ont seulement fait voir.

- **L'outil** : `pnpm ephemeris:flybys` (`scripts/measure-flybys.mjs`). Il DÉTECTE les
  rencontres sur la trajectoire VRAIE (Horizons au pas de 6 h, toute la couverture du fichier),
  comme un séjour dans la sphère d'influence de Laplace d'une planète, a·(m/M☉)^(2/5), masses et
  distances lues au catalogue ; aucune date n'est saisie. Il mesure ensuite chaque rencontre au
  pas de 10 min contre la position que le service de production sert. Il garde un TÉMOIN aux
  nœuds du fichier, qui doit rendre zéro : il rend 0,001 à 0,053 km, et c'est lui qui avait
  démasqué la première mesure, fausse d'une unité astronomique (repère de scène contre écliptique).
- **Relatif à la planète DESSINÉE.** L'écart se lit sur la position de la sonde moins celle de
  la planète que la scène dessine, contre le vecteur qu'Horizons sert depuis le CENTRE de la
  planète. C'est ce qui se voit, et c'est la seule comparaison juste pour la Terre, dessinée au
  barycentre Terre-Lune (4 700 km du centre) avec toute sa famille : la Lune y est placée par son
  vecteur géocentrique, et un segment de la Terre l'est de même (centre `399` ajouté au fichier
  `earth`, cible `3`). Mesurée en héliocentrique, chaque rencontre de la Terre portait un plancher
  de 4 700 km qui n'est pas une erreur d'interpolation.
- **Le plan se DÉRIVE, il ne se déclare pas.** Le segment couvre l'intervalle où le seul fichier
  héliocentrique dépasse la moitié de la borne, élargi de 6 h et arrondi à l'heure. Ce critère
  ne change pas quand le segment est ajouté, donc le plan ne dépend pas de l'état qu'il produit.
  Le pas est le plus GROSSIER des candidats (12 h à 10 min) dont la SIMULATION tient la moitié
  de la borne. La simulation insère dans le service réel les états mêmes que le générateur
  demandera, par la même requête. L'outil écrit le plan dans `src/config/flybyEncounters.json`
  (`--write`), et `pnpm ephemeris:generate --flybys` le LIT : il écrit les segments du plan (nom
  `sonde--planète-date`, drapeau `flyby` au manifeste) et retire ceux qui n'y sont plus.
- **L'hyperbole manquait au propagateur.** `propagateTwoBody` rendait `null` pour toute énergie
  positive, et un survol EST une hyperbole autour de la planète : le service retombait alors sans
  bruit sur la cubique de Hermite. Le premier plan exigeait ainsi des ancres toutes les 10 min,
  pour 533 Ko ; 13 km restaient au plus près de Mercure, alors que les voisins à 10 min
  rendaient 2 km. La branche hyperbolique (anomalie hyperbolique, mêmes fonctions f et g) ramène
  le plan à **65 segments et 66 720 octets**, 63 d'entre eux à 6 ou 12 h. Treize de ces rencontres sont le DÉPART de la Terre au lancement et non un survol (un segment qui commence au premier nœud du fichier de sa sonde) : les pages disent « 52 survols et 13 départs », nombres dérivés du manifeste (`isDeparture`). Elle est testée par la
  conservation de l'énergie et du moment cinétique, par un aller-retour, et contre une
  intégration RK4 indépendante d'un survol de la Terre (moins de 10 m sur 6 h).
- **Une exception mesurée** : le survol de la Terre par Hayabusa2 du 2015-12-03 exige 10 min.
  Entre 12 h et 1 h, l'écart au plus près reste près de 660 km, quel que soit le pas ; il ne tombe
  qu'à 30 min. C'est la signature d'une discontinuité de la trajectoire servie, non vérifiée.
  Ce segment pèse 40 Ko, soit 60 % du total, pour six jours.
- **La garde** : `src/config/flybyAccuracy.test.ts` confronte au service réel des vecteurs
  d'Horizons pris à chaque périapse de chaque rencontre, plus son pire instant, et exige moins de
  1 % de la distance vraie. Elle vérifie aussi que le manifeste porte exactement les segments du
  plan. Falsifiée : sans la branche hyperbolique, chaque survol est rouge ; sans le segment de
  JUICE, son survol rend plus de 100 %.
- **Le budget** : un segment couvre au plus dix jours. En lecture accélérée, un survol passe en
  quelques millisecondes et coûte son fichier entier une fois. Réparti sur les années qu'ils
  couvrent, les 65 segments ajoutent quelques octets par jour simulé aux 1 386 des fichiers
  permanents, ce que garde `playbackBudget.test.ts`. La branche hyperbolique coûte 384 octets
  au démarrage : la marge du budget JS tombe de 496 à **112 octets**.
- **Mis à jour le même jour (pas 2)** : la marge du budget JS n'est plus de 112 octets mais
  de 13 465, cf. le paragraphe suivant.

**Juno et Cassini en orbite : l'aplatissement et la mise en orbite (2026-10-11, ligne 45.10,
pas 2).** Les deux phases EN ORBITE restaient hors de la borne, à 538 638 km (728 %) et
340 708 km (551 %) au pire : des années de périapses toutes les quelques semaines, au ras d'une
géante. Mesuré en trois temps, et chaque temps a changé le plan :

- **La conique seule ne suffit à aucun pas raisonnable.** Juno au pas de 90 min (3,4 Mo)
  restait à 1,06 %. Une expérience hors application a désigné la cause : l'APLATISSEMENT de
  Jupiter. Avec le terme J2, sur six mois de 2024, le pas de 12 h tient 0,12 % au lieu de 1,58 %.
- **Le J2 est publié au MANIFESTE, pas au catalogue.** `pnpm ephemeris:oblateness`
  (`scripts/publish-oblateness.mjs`) écrit sur chaque planète son J2 et son rayon équatorial,
  lus sur sa fiche du NSSDCA (la ligne « J2 (x 10-6) », ajoutée au relevé des faits), et son
  pôle IAU, lu dans le noyau PCK. Le catalogue voyage dans le JavaScript du démarrage, alors que
  seul le service des éphémérides s'en sert. `--check` sort en code 1 sur une dérive.
- **La propagation** (`core/oblatePropagation.ts`) est un Runge-Kutta d'ordre 4 à pas variable,
  à 2 % du temps caractéristique local √(r³/μ). Elle sert tout SEGMENT dont la planète publie
  son aplatissement : les phases en orbite, BepiColombo autour de Mercure et les survols. Son
  témoin indépendant est la régression des nœuds, dΩ/dt = −1,5 n J2 (R/a)² cos i, falsifiée par
  un signe inversé. Avec le J2, 63 des 65 survols passent au pas de 12 h.
- **Une seule poussée par phase la casse, et l'outil la TROUVE.** Au pas de 12 h, Juno ne
  dépassait qu'à sa mise en orbite (0,99 %) ; ailleurs 0,16 % au plus. L'outil relit au pas de
  10 min les intervalles qui débordent, propage chaque ligne jusqu'à la suivante sous la même
  dynamique, et prend le barycentre de l'épisode le plus fort. Mesuré : 35 à 49 km par
  intervalle pendant la poussée de Juno, contre 0,2 km au 95ᵉ centile et 7,7 km au ras de
  Jupiter (les harmoniques au-delà de J2). Les instants trouvés sont 2016-07-05 02:50 TDB pour
  Juno (épisode de 40 min) et 2004-07-01 02:04 TDB pour Cassini (100 min). Ils sont publiés en
  `impulses`, et le service propage d'un seul côté.
- **Le plan** : Juno au pas de 12 h (426 240 octets, 0,16 % au pire, mesuré au pas de 30 min) ;
  Cassini au pas de 6 h (925 584 octets, 0,32 %). Au pas de 12 h, les passages près de Titan
  dépassent la moitié de la borne (0,506 %), et ce ne sont pas des poussées.
- **La garde** garde TOUS les périapses d'une phase en orbite (331 pour Juno, 889 pour Cassini),
  et pas 12 comme pour un survol. Sur 12 références seulement, Juno restait à 0,87 % sans le J2,
  et la garde n'aurait rien vu. Elle est falsifiée en permanence : sans l'aplatissement, Juno
  sort de la borne.
- **Deux défauts trouvés en chemin.** D'abord, la fin d'un segment s'arrondissait à l'heure et
  non sur sa grille : le dernier nœud tombait jusqu'à un pas avant la fin voulue, et ces heures
  retombaient sur le fichier héliocentrique (Juno le 2028-08-28 : 21 000 km au pas de 12 h).
  Ensuite, une phase `satelliteOf` s'arrêtait un jour avant la fin du fichier : le dernier nœud
  est daté en TDB, 69 s AVANT le minuit UTC qu'échantillonne la dérivation, donc la sonde
  quittait son corps un jour durant avant de disparaître (Juno : saut de 4,08 rayons Éducatif).
  Une sonde liée au dernier jour couvert l'est désormais jusqu'au minuit suivant ; Cassini,
  BepiColombo, JWST et Rosetta y gagnent un jour.
- **Juno ramené à la couverture d'Horizons** (2028-09-01, au lieu du 2028-09-29 d'une solution
  antérieure). La nouvelle solution diffère de l'ancienne de 755 000 km au plus en 2028, et
  de moins de 100 km avant le 2026-10-11.
- **Le budget JS, libéré avant d'être dépensé.** Les shaders GLSL vivent dans des gabarits
  JavaScript, dont le minifieur ne touche jamais le contenu : 13 832 octets de commentaires
  (en français, ceux qui portent la mesure) et 4 475 d'indentation partaient au démarrage.
  `src/build/glslComments.ts` les retire du SOURCE. Le greffon `stripGlslComments` est actif en
  dev aussi, pour que la suite e2e compile les shaders transformés. La transformation garde
  chaque fin de ligne, ne touche jamais une expression `${…}`, et laisse un commentaire qui
  court jusqu'à une expression. Sa garde confronte tous les shaders du dépôt à une seconde
  méthode : aucun jeton GLSL changé. Le rendu a été comparé pixel à pixel sur trois scènes,
  avec et sans le greffon : l'écart est celui de deux captures d'un même build. La marge passe
  de 112 à 14 972 octets, puis à **13 465** une fois la propagation J2 ajoutée.

**Les phases autour des petits corps (2026-10-11, ligne 45.10, la fin).** La sphère d'influence
de Laplace d'un petit corps fait quelques dizaines de kilomètres (67P : 62 km), et Rosetta a suivi
la comète de 10 à 1 500 km : l'outil ne voyait aucune de ces phases. Mesuré une fois qu'il les a
vues : **Hayabusa2 jusqu'à 1 483 km de sa vraie place relative à Ryugu**, alors qu'elle s'en tenait
à 20 km ; OSIRIS-REx à 11 à 16 km de Bennu en orbite à quelques kilomètres ; Rosetta à 22 à 60 km
de 67P. Le fichier héliocentrique de chaque sonde, au pas de 4 jours, ne suit pas une sonde qui
manœuvre toutes les quelques heures.

- **La détection** : un petit corps (astéroïde, comète, planète naine) se rencontre dans sa
  sphère de HILL à sa distance du moment, le critère des phases `satelliteOf`
  (`core/satellitePhases.ts`). Le passage se juge sur le SEGMENT qui joint deux échantillons de
  détection, parce qu'un survol rapide traverse la sphère en quelques minutes (Rosetta à Šteins).
  Les 71 rencontres planétaires sont restées identiques, plan compris.
- **La référence est la paire DESSINÉE.** Horizons ne sert un petit corps comme centre que s'il
  porte un noyau de mission (Bennu, 67P, Šteins, Arrokoth ; ni Ryugu ni Lutetia, essayé sous trois
  syntaxes). La vérité, et le segment livré, sont donc la sonde MOINS le corps, tous deux servis
  depuis le Soleil, le corps par la solution du fichier qui le dessine (la `primary` de 67P sur la
  mission). Là où le centre existe, le vecteur direct sert de TÉMOIN : 0,0 km pour Bennu et 67P.
  Le plan porte la commande du corps (`relativeTo`), et le générateur la lit (`requestDifference`).
- **Les ancres suivent les manœuvres** (méthode du segment de BepiColombo). Un tirage au pas de
  10 min, les poussées lues dans ses résidus à deux corps (seuil 1 m ; fond de 2 à 7 cm au
  99ᵉ centile, 30 cm sur la fin de mission de Rosetta, poussées de 1 m à 3 km), puis le pas le plus grossier dont la simulation tient la
  moitié de la borne. Un intervalle qui porte PLUSIEURS manœuvres n'en déclare aucune : la
  simulation l'y voit fautif, et c'est l'une des grappes que couvre un détail.
- **Les DÉTAILS.** Là où les instants fautifs se regroupent en quelques heures (les répétitions
  et le prélèvement d'OSIRIS-REx, la descente finale de Rosetta), un segment court au pas de 1 à
  10 min, ses poussées lues au tirage d'une MINUTE (une par minute qui dépasse le seuil), se pose
  sur la phase. Le service prend le segment le plus FIN qui couvre la date
  (`HorizonsEphemerisService._segmentAt`, falsifié : le plus grossier rend quatre rencontres
  rouges). Un détail est vérifié contre une vérité tirée à la minute dans sa fenêtre, et
  marqué `detail` au manifeste. Tous les pas grossiers sont essayés, et le plan le moins LOURD,
  détails compris, gagne : la phase de Rosetta du début de 2015 passe ainsi de 558 Ko au pas de
  30 min à 38 Ko au pas de 12 h avec six détails.
- **Le résultat** : 12 phases (Rosetta et 67P, OSIRIS-REx et Bennu, New Horizons à Pluton, Hera à
  l'approche de Didymos sur sa trajectoire prévue) et 41 détails, 609 696 octets, toutes sous la
  borne. Le prélèvement d'OSIRIS-REx (2020-10-20) ne tient que la borne de 1 % et non sa moitié :
  au contact, une ancre par minute laisse encore 2,1 m, soit 0,92 % de la distance. Le plan le
  dit (`withoutMargin`), et la page aussi.
- **Ce qui n'est PAS corrigé, et pourquoi** : Hayabusa2 près de Ryugu. La trajectoire qu'Horizons
  sert y est discontinue : à l'arrivée, elle oscille entre 31 et 14 km du corps en dix minutes,
  puis saute de 31,5 à 15,3 km entre 00:00 et 00:10 UT le 2018-06-27, vitesse nulle ensuite ; son
  plus grand résidu atteint 60 km en dix minutes (2019-11-20). Et son maintien en vol stationnaire
  ne laisse aucun fond séparable des poussées (99ᵉ centile 0,98 m pour un seuil de 1 m). Le plan
  écrit ces chiffres (`unresolved`), et `/methodology` les publie.
- **Un défaut trouvé en chemin, dans `solveKepler`.** Newton sans encadrement divergeait près de
  e = 1 et de M = 0 : sur 24 006 couples (e de 0,9 à 0,9999), 820 solutions fausses, jusqu'à
  E = −2e20. C'est l'orbite relative d'une sonde qui dérive à quelques cm/s d'un petit corps
  (OSIRIS-REx à 14 km de Bennu : e ≈ 0,99), et la position servie partait à 12 000 km. La racine
  est désormais encadrée sur [−π, π], une bissection prenant le relais quand Newton en sort ; aux
  excentricités ordinaires, rien ne change. Tout corps propagé sur une orbite très excentrique en
  profite.
- **Le budget de lecture se compte au PIC.** Douze phases de quelques mois, comptées comme des
  fichiers permanents, annonçaient 3 882 octets par jour simulé, une demande qui n'existe à aucune
  date. `playbackBudget.test.ts` compte désormais ce que l'application compte
  (`budgetGrids(date)`), à la date la plus chère : 92 fichiers le 2016-09-10, 1 578 octets par
  jour simulé, 4,61 Mbit/s à la vitesse maximale [SUPERSEDED le même jour : 2 238 octets et
  6,54 Mbit/s au 2020-08-16 depuis Mars Express et ExoMars TGO, cf. le paragraphe suivant]. Les
  détails suivent la règle des survols.
- **L'outil** : `pnpm ephemeris:flybys --write`, puis `pnpm ephemeris:generate --flybys`. Garde :
  `src/config/flybyAccuracy.test.ts` (toutes les références de chaque phase, et deux
  falsifications permanentes : sans son détail, le prélèvement sort de la borne).

**Mars Express et ExoMars TGO autour de Mars (2026-10-11, ligne 45.11, pas 2).** Les deux
orbiteurs de l'ESA, chacun avec sa fiche, son fichier au pas d'un jour (bornes LUES dans Horizons :
Mars Express du 2003-06-03 au 2032-12-31, reconstruite jusqu'au 2026-09-23 puis prédite ; TGO du
2016-03-15 au 2039-01-03, ajustée jusqu'au 2025-06-21 puis trajectoire de référence), sa phase
`satelliteOf` dérivée (Mars Express dès le 2003-12-26, TGO dès le 2016-10-20), ses instruments
(registre du PDS, espace `urn:esa:psa` : 7 et 4) et ses faits de lancement, lus dans l'en-tête
Horizons parce que le Master Catalog du NSSDCA sert sa page d'erreur pour 2003-022A et 2016-017A
(Juno témoin lisible). Autour de Mars, le fichier d'un jour les plaçait à 60 448 km (Mars Express)
et 73 484 km (TGO) de leur vraie position relative, c'est-à-dire n'importe où.

- **La recherche de Juno ne suffisait pas.** Elle lit au plus quatre épisodes de poussée ; ces
  deux phases en portent des dizaines (maintien d'orbite sur 29 et 22 ans), et aucun pas jusqu'à
  3 h ne tenait. L'outil retombe alors sur la méthode des petits corps (`planAroundManoeuvres`) :
  tirage au pas de 10 min de TOUTE la phase (en tranches de 40 000 lignes, une réponse d'Horizons
  n'en porte pas plus), poussées lues dans les résidus SOUS LA DYNAMIQUE DU SERVICE, puis le pas
  le plus grossier qui tient, et des détails là où ça casse. Juno et Cassini ne passent pas par
  là : leur plan est inchangé, octet pour octet.
- **Le J2 entre dans la détection.** À 400 km de Mars, le résidu à deux corps sur 10 min est de
  1,4 km en médiane (TGO, 2020-06) et noierait toute poussée ; avec le J2, 0,15 km en médiane et
  0,50 km au 99ᵉ centile, le reste étant les harmoniques au-delà de J2. Seuil : 2 km sur 10 min
  (`PLANET_MANOEUVRE_THRESHOLD_KM`), 0,2 km sur 1 min dans un détail. Mars Express : 30 poussées
  lues, fond de 1,9 m en médiane, dont 28 publiées : une paire tombe dans un même intervalle de
  6 h, où le service ne propage qu'un seul saut, et n'est donc pas déclarée ; la simulation de
  la phase entière tient la borne sans elle ; TGO : 20
  lues et publiées, fond de 144 m. Une poussée sous le seuil écarte la
  sonde de moins que la borne sur un pas.
- **Le pas, mesuré d'abord sur deux semaines calmes** : Mars Express tient la moitié de la borne
  dès 6 h (0,07 %), TGO à 3 h (0,28 %). Le plan : Mars Express au pas de 6 h (2 035 248 octets)
  et UN détail au pas de 5 min sur sa mise en orbite (2003-12-25) ; TGO au pas de 3 h
  (3 114 864 octets) et CINQ détails : sa mise en orbite (2016-10-19, une poussée continue de
  141 minutes, d'où une poussée par minute au pas d'une minute, 6,9 m au pire), trois journées de
  mars et avril 2018, et le 2025-06-21 à 15 h 14, l'instant exact où Horizons passe de la
  trajectoire ajustée à la trajectoire de référence : un raccord de la SOURCE, pris comme une
  poussée. Au pire, 14,7 km (0,317 %) et 22,9 km (0,475 %) de la distance à Mars.
- **Deux défauts de l'outil trouvés en chemin.** D'abord, une phase qui court jusqu'à la FIN de
  son fichier posait son dernier nœud là où tombait la grille de son début : à 19 h pour Mars
  Express, cinq heures avant la fin, que le fichier d'un jour servait à 30 504 km près, à TOUS
  les pas candidats (le même pire, à la même minute, était la signature). Le début est désormais
  reculé sur la grille de 12 h qui aboutit à la fin du fichier, dans ce seul chemin. Ensuite, un
  `--write` rejoué après la livraison de détails les retirait du plan : le service de la
  simulation charge les fichiers LIVRÉS, prend le plus fin qui couvre une date, et les détails
  livrés masquaient ainsi les défauts du pas grossier simulé, qui « tenait » seul. Les détails
  livrés d'une phase sont désormais écartés pendant qu'on la replanifie ; le plan rejoué est
  identique au plan livré, segments compris (seuls bougent quelques vecteurs de référence, dont
  l'un est par construction le pire instant SERVI aujourd'hui).
- **Les références de la garde** : une phase en orbite garde tous ses périapses jusqu'à mille
  (`MAX_ORBIT_PERIAPSES` ; Cassini en a 889, inchangée), puis un sur k : 29 ans de Mars Express en
  compteraient quarante mille. 2 966 et 2 978 vecteurs, tous sous la borne dans
  `flybyAccuracy.test.ts`.
- **Le prix.** 6 090 192 octets livrés en tout pour les deux sondes, dont 5,15 Mo de phases.
  Rien au démarrage : les fichiers se lisent par fenêtres (`Range`). En lecture accélérée, le
  pic de la demande passe au 2020-08-16 (la phase d'OSIRIS-REx au pas de 3 h y croise les deux
  orbiteurs) : 2 238 octets par jour simulé au lieu de 1 578, **6,54 Mbit/s** à la vitesse
  maximale au lieu de 4,61, et un lien à 2 Mbit/s plafonne la vitesse à 30,0 % du maximum au lieu
  de 42,6 % (`playbackBudget.test.ts`). C'est le coût mesuré de deux sondes placées à 0,5 % près
  sur des orbites de 2 et 7 heures.

**Pourquoi un survol reste héliocentrique.** La règle des lunes étire √d : à la frontière de la
sphère de Hill de Jupiter elle poserait l'objet à 35 × 3,43 × √0,355 ≈ 49 unités de la planète,
l'orbite de Saturne à l'écran, et un fondu entre les deux repères le ferait jaillir puis revenir.
3I/ATLAS, passé à 1,01 rayon de Hill de Jupiter en mars 2026, sortirait ainsi de sa propre
trajectoire tracée. Un passage qui n'est pas une mise en orbite garde donc la compression
héliocentrique, et peut traverser la sphère agrandie d'une planète : c'est la conséquence des
tailles Éducatif.

**Ce qui reste, mesuré tous les deux jours sur toutes les couvertures** : 16 350 jours-sonde dans
une sphère Éducatif avant, **1 972 après** (−88 %), tous des approches, départs et survols
(Voyager 2 à Jupiter 140 jours, Hayabusa2 à l'approche de Ryugu 226, BepiColombo à Mercure
jusqu'au 2026-10-11, dont la date du 2026-09-22 : écrit dans le test plutôt qu'omis). Le
changement de repère fait sauter l'objet une fois à l'entrée et à la sortie d'une phase : au plus
3,69 rayons Éducatif du corps, depuis le centre de la sphère où il était caché.

## La surface Réglages d'affichage : un rangement, un vocabulaire

Les réglages avaient été ajoutés au fil des lots, chacun s'accrochant à la fin du panneau dans
l'ordre des appels (les trajectoires interstellaires tombaient sous les quatre boutons de qualité
graphique), et le champ d'astéroïdes avait son propre bouton, visible en Exploration seulement,
qui faisait changer la rangée du haut d'un mode à l'autre. Depuis le lot 14 :

- **Une surface, cinq sections titrées, dans un ordre fixe** : Dans la scène (le tableau), Champ
  d'astéroïdes et de comètes, Rendu (luminosité, qualité, imagerie de surface), Accessibilité et
  unités, Vue (le zoom optique, en Explo seulement). Chaque module se range dans SA section par
  son id (`#settings-section-…`). Les couches de la Terre (météo, événements terrestres) et les
  événements astronomiques gardent leur bouton : ce sont des données à consulter, pas des
  réglages d'affichage.
- **Trois colonnes, les mêmes mots partout** : Étiquette, Objet, Orbite (Label, Object, Orbit),
  dans l'en-tête, dans les lignes de groupe et dans le nom accessible de chaque case. Les groupes
  sont ceux de la palette de recherche (`ui/bodyGroups.ts`), sous les mêmes noms ; une ligne de
  groupe règle tout son groupe et le déplie. Les planètes seules sont dépliées au départ.
- **Les mêmes puces** : pastille de couleur, nom, case, pour une ligne de corps comme pour une
  catégorie du champ d'astéroïdes.
- **Un seul défileur** : le tableau n'a plus sa propre boîte qui défile dans le panneau qui
  défile (huit lignes visibles sur un téléphone). Tenu par `e2e/modes.spec.ts`.
- **Ce qui se conserve** : les préférences de rendu et de lecture (qualité, luminosité, imagerie
  de surface, palette daltonienne, unités). Le contenu de la scène (le tableau, le champ) ne se
  conserve pas : la première vue reste celle de la règle ci-dessus. La clé
  `ssv-interstellar-paths` est retirée et effacée au démarrage (`RETIRED_STORAGE_KEYS`), pour que
  `public/privacy.html` ne liste que ce qui est enregistré.

## Descendre vers une surface — ce qui borne l'approche

Deux grandeurs décident de ce qu'on voit en s'approchant d'un corps, et les deux étaient, jusqu'au
2026-09-21, des constantes uniques pour tout le catalogue. Le calcul vit dans
`core/surfaceApproach.ts` (pur, testé) ; `CameraSystem` et `CelestialObject` ne font que
l'appliquer, et `?debug-surface` (`ui/surfaceProbe.ts`) affiche les chiffres en direct.

**Le plancher d'approche est une propriété du CORPS, pas du système.** `controls.minDistance` vaut
`rayon de dégagement × facteur`, sans jamais passer sous le garde-fou du mode, et ce facteur est
désormais dérivé de la finesse de l'image que le corps affiche : altitude = budget × taille d'un
texel au sol, donc facteur = 1 + budget × 2π / largeur de la texture. Le rayon disparaît de l'expression, ce qui n'est pas une approximation mais une
identité — un texel d'équirectangulaire mesure `2πr / W`, donc les deux termes portent le même `r`.
Le budget (96,1 texels) vient d'un écran de RÉFÉRENCE déclaré une fois (hauteur 800 px, champ de
visite 55°, celui de `focusFov` — l'écran sur lequel la lisibilité a été regardée était
1280 × 800) et d'un agrandissement maximal accepté de 8 pixels par texel : au-delà,
l'écran montre l'image grossie, jamais du détail que la source possède. C'est l'invariant
d'exploration appliqué à la résolution, comme il l'est déjà aux tailles et aux distances.

La constante unique de 1,15 rayon n'était juste que pour une texture 4k, pour laquelle la règle
dérivée rend 1,1473. Mesuré le 2026-09-20, à 1280 × 800 : elle agrandissait un texel à 4 pixels
sur un corps 8k (on s'arrêtait deux fois trop haut) et à 31 sur un corps 1k (on descendait quatre
fois trop bas). Les planchers qui en résultent : Lune 260,6 → 128,0 km, Mars 508,4 → 249,7 km,
Terre 955,6 → 469,3 km, Encelade 37,8 → 148,6 km, Titan 386,2 → 758,7 km.

Deux points qui ne se devinent pas :

- **la qualité prise en compte est celle qui est SERVIE, pas celle que le catalogue déclare**
  (`TextureSystem.resolveSurfaceQuality(nom, 0)`) : le profil mobile plafonne à 2k et un GPU peut
  refuser le 8k. Mesuré avant correction : un viewport de 390 px atteignait 33,8 pixels par texel
  alors que la règle en visait 8. Le plancher de la Lune y vaut donc 512 km, pas 128 ;
- **une cible sans surface garde `targetMinRadiusFactor`** : les ancres de sondes et d'objets
  interstellaires, les petits corps sans texture. Elles n'affichent aucune image, donc rien ne les
  rend plus ou moins approchables ; leur finesse est celle d'un maillage, une autre question.
- **en Éducatif aussi, le plan proche suit la cible dès que le near fixe la couperait** (lot 53,
  2026-10-16). Le near Éduc valait 0,1 unité en toutes circonstances, soit 637 km pour la Terre,
  alors que le plancher d'approche descend à ~1,007 rayon : sous 637 km d'altitude, la Terre était
  découpée par le plan proche et DISPARAISSAIT de l'écran, en production (« near vs sol COUPE LE
  CORPS » sous `?debug-surface`, mesuré à 469 et 47 km). `CameraSystem._updateEducClipPlanes`
  applique alors la règle du suivi rapproché (`followNearPlane`, moitié de l'altitude) et ramène
  le far au système intérieur, comme l'Explo ; au-dessus, le near et le far fixes restent.

**Le plan proche vaut la MOITIÉ DE L'ALTITUDE, et rien ne doit le relever.** Un plancher exprimé
en fraction du rayon (il valait 1 %) passe devant la surface dès qu'on descend sous cette
fraction, et le corps entier disparaît : pas d'erreur, pas de trace, une caméra correctement
placée, une distance juste dans la fiche, et un ciel vide. Mesuré le 2026-09-20 en abaissant le
plancher d'approche : Lune invisible sous 17,4 km d'altitude, Terre sous 63,7 km, Mars sous
33,9 km. Le défaut était présent depuis que ce plancher existe et restait invisible parce que
l'approche s'arrêtait quinze fois plus haut. Le minimum qui subsiste (`exploMinFloor`) ne sert
qu'à rester strictement positif si la caméra touche la sphère de dégagement ; il n'a pas à
protéger la précision de profondeur, que le `far` adaptatif borne déjà.

**Ce que la profondeur coûte réellement, mesuré plutôt que redouté.** Avec ce `near` serré, un
tampon de 24 bits distingue 1,5 cm au sol à 128 km au-dessus de la Lune et 5,6 cm à 469 km
au-dessus de la Terre (`depthResolutionKm`, `Δz = z² (1/n − 1/f) / (2^B − 1)`). Aucun tampon
logarithmique, aucune passe de rendu séparée n'est justifié aujourd'hui : le rapport `far/near`
est énorme (5,9e6 sur la Lune) mais c'est le terme `1/n` qui domine, et il est petit parce que
le `near` suit la surface.

**Ce que la descente ne corrige pas.** La silhouette reste une sphère de 64 segments, soit
2,09 km d'écart à la vraie surface sur la Lune — invisible tant que le limbe n'entre pas dans le
champ, ce qui n'arrive pas au ras du sol (moins d'un pixel à ces distances). Les couches
d'instrument 2D (petits corps, sondes, interstellaires) continuent de peindre leurs marqueurs
par-dessus le sol, sans zoom sémantique, contrairement aux événements terrestres. Et l'approche
d'un corps se termine souvent du côté NUIT (mesuré sur Mars : noir dès 3 100 km d'altitude, donc
déjà à l'ancien plancher), parce que la direction d'approche vise le terminateur. Aucun de ces
trois points n'a changé au lot 9C (2026-09-21), qui n'a touché ni la géométrie de la sphère, ni
les couches d'instrument, ni la direction d'approche ; le § suivant dit ce qu'il a changé.

### Le fond d'arrivée de la Terre (2026-10-23)

Le fond du sol de la Terre à l'arrivée est Sentinel-2, l'édition de l'année de la scène
(`DEFAULT_SURFACE_CHOICE`, `ui/surfaceChoices.ts`), et non la Blue Marble. Mesuré au Mont Blanc, GPU
réel : la Blue Marble (489 m par texel) arrête la descente à 47 km du sol sous le plafond
d'agrandissement de `core/surfaceApproach.ts`, Sentinel-2 (10 m) à 0,9 km. De loin rien n'est
demandé (la texture livrée reste affichée au-delà de 6 rayons apparents), donc ce choix ne coûte
rien au démarrage. Le visiteur peut toujours choisir la Blue Marble dans le réglage.

Ses carreaux font 256 px, ceux de GIBS 512 : à budget égal en carreaux ils couvrent quatre fois moins
de pixels. À Paris, 256 carreaux étaient épuisés au niveau 13 et l'IGN n'était jamais demandée
(plancher à 458 m). `core/tileSelection.ts::tileBudgetForSize` ramène donc le budget au côté du
carreau servi (×2 à 256 px) : 512 carreaux rendent l'IGN et un plancher de 229 m, 1024 n'ajoutent
rien. Le facteur ne s'applique ni à un budget forcé (`?debug-tiles`) ni au rendu logiciel, borné à
64 carreaux (126 carreaux y coûtent 3,6 i/s). **Conséquence non couverte par la CI** : en rendu
logiciel, Sentinel-2 n'atteint pas l'IGN ; le scénario `e2e/regionalImagery.spec.ts` tient la règle
de la base sur la Blue Marble, et l'articulation Sentinel-2 plus IGN n'est mesurée que sur GPU.

### D'où viennent les gros fichiers du site (2026-10-24)

Textures, modèles de forme et éphémérides (la part qui fait le poids d'une visite : 10 Mo à l'accueil, 39 Mo sur la Terre) ont une origine posée AU BUILD, `VITE_ASSET_ORIGIN`, lue par `config/assetOrigin.ts` (`heavyAssetUrl`). Vide par défaut : ils viennent du site, et la CI, les tests et le développement ne changent pas. Posée, ils viennent de ce serveur (`services/galaxy-data/README.md` § « Les gros fichiers du site » pour la copie). La raison : Firebase Hosting a coupé le site, et les autres sites du même projet, le 2026-10-24 à 10,3 Go de transfert sur la période.

Ce qui ne bouge pas : les pages, le JavaScript et les petits JSON (gazetteer, missions, recherche) restent sur le site ; la CSP autorisait déjà cet hôte pour les images et les requêtes ; le chargeur d'éphémérides refuse un fichier d'une autre origine que son manifeste, donc le manifeste et ses `.bin` partent ensemble. Le manifeste lui-même peut venir de la page ou de l'origine posée au build, jamais d'une adresse arbitraire (`isTrustedAssetOrigin`) : jusqu'à la PR #334 (2026-10-25) il devait venir de la page, et avec l'origine posée aucune éphéméride ne se chargeait. **Piège payé en lisant le code, pas en production** : le lecteur d'éphémérides EXIGE `Content-Range` et un navigateur ne l'expose pas à une autre origine sans `Access-Control-Expose-Headers` ; le `Caddyfile` le pose maintenant, et un serveur de test qui l'exposait de lui-même aurait caché ce défaut.

**Activé le 2026-10-24** (`ci.yml` pose la variable sur la build de production). Les fichiers sont sur le serveur, le `Caddyfile` redéployé, et la preuve faite contre le VRAI Caddy : plage 206 avec `Content-Range` exposé, CORS limité à Galaxy, 476 fichiers lourds de même taille, une visite `?body=earth` lit 29,7 Mo sur l'origine et 0 sur le site. **Ce qu'il faut refaire à chaque changement d'une texture, d'un modèle ou d'éphémérides** : recopier les fichiers (README du service) AVANT de fusionner ; `scripts/check-asset-origin.mjs` refuse le déploiement si un fichier manque ou change de taille (404 sans CORS sinon, et une texture réécrite sous le même nom servirait l'ancienne en silence). Falsifié : une mauvaise origine nomme les fichiers absents, un octet de plus nomme la texture.

**Deux origines depuis le 2026-10-25.** Les textures et les modèles (~280 Mo) viennent de `VITE_STATIC_ORIGIN`, des ressources statiques Cloudflare (Worker `galaxy-static`, gratuit, publié par `wrangler deploy --assets` depuis un dossier qui reprend `assets/textures` et `assets/models` de `dist/`, plus un `_headers` : CORS `*`, `Cache-Control` des textures). Les éphémérides restent sur la VM : elles se lisent par `Range`, et mesuré le 2026-10-25 ces ressources répondent 200 avec le fichier ENTIER, sans `Content-Range` (`originFor` dans `config/assetOrigin.ts` route par chemin). Mesuré : 7 Mo/s en un flux, ~12 Mo/s à six. Piège payé : un premier Worker servait UN fichier en 500 (`earth_normal_map_8k.jpg`), le même fichier allait bien sur un Worker neuf, d'où un nouveau Worker plutôt qu'un redéploiement ; vérifier chaque fichier par HEAD après un dépôt (`check-asset-origin.mjs`, un 404 passager des minutes suivantes est normal). **À chaque changement d'une texture ou d'un modèle : recopier sur le Worker AVANT de fusionner.**

**Firebase ne reçoit plus ces fichiers (PR #336, 2026-10-25).** `firebase.json` exclut `assets/textures`, `assets/models` et `assets/ephemerides` : le build de production pointe ailleurs, et chaque version retenue gardait 318 Mo qu'elle ne servait plus. `src/config/hostingPayload.test.ts` tient les trois motifs. Conséquence : un `firebase deploy` lancé à la main sans les deux variables d'origine produirait un site sans textures ; seul le déploiement de la CI, qui les pose et vérifie les fichiers avant, est valide.

**Préparation de Cloudflare Pages (2026-10-26).** Le build Pages lance `pnpm build && node scripts/check-asset-origin.mjs && node scripts/prepare-pages.mjs` avec `VITE_ASSET_ORIGIN=https://galaxy-data.adrianguichard.dev` et `VITE_STATIC_ORIGIN=https://galaxy-static.galaxy-3d.workers.dev` ; son dossier de sortie est `dist-pages`. Le script retire du déploiement `assets/kernels`, `assets/ephemerides`, `assets/textures` et `assets/models`, puis produit `_headers` depuis le bloc de sécurité de `firebase.json`. Il échoue si la sortie dépasse 20 000 fichiers, si un fichier dépasse 25 Mio ou si une ligne d'en-tête dépasse 2 000 caractères. Mesure locale : 7 202 fichiers, 331,5 Mio. Pages sert les pages HTML générées à leurs chemins sans extension et l'index à un chemin inconnu ; `/privacy.html` est redirigé vers `/privacy`, que le service worker exclut maintenant de son repli. Le raccordement de `galaxy.adrianguichard.dev` se fait par CNAME chez Porkbun, sans déplacer les serveurs DNS du domaine ni les autres sites. Le CNAME de `galaxy` pointe vers `galaxy-3d-2b3.pages.dev` depuis le 2026-10-26 (`pnpm production:health` : 86 contrôles sains sur 86 sur le vrai domaine). La CI de `main` déploie désormais sur Pages (`wrangler pages deploy dist-pages`, secret `CLOUDFLARE_API_TOKEN`, permission Pages Edit) au lieu de Firebase ; le projet Pages est en envoi direct, donc sans lien Git.

**Un guetteur surveille ces deux hôtes (PR #339, 2026-10-26).** `.github/workflows/origin-health.yml` rejoue chaque jour `scripts/check-asset-origin.mjs` sur les fichiers du dépôt (présence et taille des 476 fichiers) et `scripts/check-origin-range.mjs` (la VM sert un `.bin` par plage, 206 avec `Content-Range` exposé au navigateur). Il ouvre une issue `origin-health` au premier écart et la referme quand tout est revenu. Mesuré le jour de sa création : la VM répond 206, le Worker Cloudflare répond 200 avec le fichier entier, ce qui est la raison pour laquelle les éphémérides ne sont pas sur le Worker.

Non mesuré : le débit de la VM et son allocation de sortie (Oracle). Limite de conception : la VM est un point unique ; si elle tombe, l'app perd ses textures, ce que Firebase ne faisait pas.

## Le fond de loin : l'image du jour (2026-10-23)

Le fond d'arrivée de la Terre est l'édition annuelle de Sentinel-2 (10 m) ; de loin, `ui/surfacePanel.ts` demande à sa place l'image du JOUR de la scène (VIIRS, 250 m, la couche `daily`), tant que le visiteur n'a pas choisi un autre fond que Sentinel-2. Le réglage continue d'afficher « Sentinel-2 » : la règle ne change pas le choix, seulement le jeu de tuiles attaché, et le crédit affiché est celui du jeu attaché.

La règle est `core/farBase.ts` : on passe au jour entre `FAR_BASE_ENTER_RADII` (1,5 rayon de distance au centre) et `FAR_BASE_CEILING_RADII` (1,8), on revient au fond fin sous `FAR_BASE_LEAVE_RADII` (1,3), avec hystérésis sur les deux bords pour ne pas relancer un chargement à chaque oscillation. **Le plafond est un invariant, pas un réglage** : au-dessus, le moteur ne demande aucune tuile (0 à 1,92 rayon, 18 à 1,66), et attacher le jeu du jour ferait lire le fichier de ses jours publiés au démarrage de chaque visiteur ; la première version n'avait pas de plafond et `e2e/earth-visual.spec.ts` (démarrage mobile, aucune requête VIIRS) l'a refusée en CI. **Le seuil de sortie doit rester au-dessus du plancher d'approche de la texture livrée.** Ce plancher suit la finesse de ce qui est PEINT : si le jeu du jour n'arrive pas, il reste à la texture livrée (1,073 rayon mesuré sur 800 px de haut, proportionnel à la hauteur de l'écran). Un premier essai à 1,06 bloquait la caméra à 466 km, repéré par un scénario e2e dont GIBS était coupé.

Mesuré, GPU réel, Mont Blanc : la descente finit toujours à 0,917 km à 60 i/s. À 1,66 rayon, 18 tuiles VIIRS sont demandées et aucune de Sentinel-2 ; sous 1,3 rayon c'est Sentinel-2. **Limite** : la bande où cette règle régit quelque chose est étroite (1,3 à 1,8 rayon), parce que le moteur ne peint que ce que la texture livrée (8k) ne couvre plus ; plus haut, c'est cette texture, non datée, qui s'affiche. Une couche de loin vraiment fraîche demanderait de remplacer cette texture, ce que cette règle ne fait pas. Gardes : `src/core/farBase.test.ts` et le scénario « shows the day's VIIRS from afar » de `e2e/surfaceImageryEarth.spec.ts`, falsifié (règle neutralisée, il rougit).

## Les imageries régionales plus fines que la base (lot 53, pas 4)

Sentinel-2 s'arrête à ~10 m par pixel et la mosaïque Blue Marble de la Terre à
~500 m. Une imagerie NATIONALE va bien plus loin : l'orthophoto de l'IGN (BD ORTHO®, 20 cm), que
la Géoplateforme sert par WMS jusqu'à 0,2986 m par pixel (sa plus petite échelle déclarée,
`MinScaleDenominator` 1 066,36). Un WMS rend N'IMPORTE quelle emprise : l'IGN se demande donc sur
la grille de la base en cours (EPSG:4326, `BBOX={South},{West},{North},{East}`, jetons d'emprise
de `core/tileUrl.ts`), sans Web Mercator, et le relief, aligné sur cette grille, reste juste.

- **La règle** (`core/regionalImagery.ts`) : au-delà du maximum de la base, une tuile se
  SUBDIVISE si elle touche la couverture régionale, et elle est SERVIE par la source régionale si
  elle y est entièrement ; sinon elle montre son morceau de l'image de son ancêtre au niveau
  maximal de la base (`baseCrop`, `offset` et `repeat` de la texture). Exiger une tuile
  entièrement couverte pour la subdiviser laissait Paris à 500 m par pixel : la tuile de 2,25°
  qui le porte touche la baie de Seine (run 38990592821). Le niveau maximal régional se DÉRIVE de
  la finesse publiée et de la grille (`pixelsPerDegree`), la sélection reçoit un maximum PAR
  TUILE (`maxLevelAt`), le bandeau nomme la source de la tuile sous la caméra. Une comparaison
  avant/après n'emploie pas la source régionale : ses deux images doivent rester de la même
  source.
- **Le plancher d'approche avance d'un niveau à la fois** quand la visée est dans une tuile que
  la région sert : un niveau au-delà de celui déjà servi sous la caméra. Calculé pour la base,
  il arrêtait la caméra à 46,9 km au-dessus de Paris, où l'IGN n'était jamais demandée (run
  38985771615, vu en CI seulement) ; calculé pour la finesse MAXIMALE de l'IGN, il la laissait
  descendre à 23 m du sol, où 64 carreaux n'atteignent que le niveau 12 : une bouillie à l'écran.
  Progressif, il s'arrête de lui-même là où le budget de carreaux du palier de qualité ne
  subdivise plus : c'est le budget, et non la source, qui borne la finesse montrée. Mesuré au-dessus
  de Paris : 733 m (15 m par texel) avec 64 carreaux, **183 m (4 m par texel) avec 256**, le budget
  du palier « haut » en rendu matériel depuis le lot 54 (§ « La performance hors octets »).
- **Près du sol, la caméra tourne avec le corps** (`CameraSystem`, `CO_ROTATION_RADII` = 1,1
  rayon, `CameraTarget.getSpinQuaternion`) : à vitesse réelle, le sol de Paris défilait sous elle
  à ~300 m/s, la visée glissait de 1,5° en sept minutes et les tuiles fines ne se posaient jamais.
  Plus haut, rien ne change, on voit la planète tourner.
- **Le plancher se compte depuis l'ellipsoïde** pour un corps sans modèle de forme
  (`CelestialObject.getClearanceRadius`) : l'étendue par défaut (1, la sphère moyenne) l'arrêtait
  sur la sphère là où l'ellipsoïde passe dessous, au-delà de ~35° de latitude, soit 4,9 km
  au-dessus du sol de Paris. Le moteur de surface et la sonde comptent « sous la surface » depuis
  le même sol.
- **La couverture**, mesurée avant d'être écrite : hors de France, à fort grossissement, l'IGN rend
  une image BLANCHE opaque (Berne, Genève), mais sur la côte il couvre aussi la mer proche (le
  Vieux-Port de Marseille et plusieurs kilomètres au large). `pnpm surface:regions`
  (`scripts/generate-regional-coverage.mjs`) retient donc les boîtes de 0,044° (niveau 12 de la
  grille de Sentinel-2) dont le centre est dans le pays et qui ne touchent AUCUN autre pays,
  marge d'1 km comprise, d'après Natural Earth admin-0 1:10m (version épinglée) ; écrit
  `src/config/regionalCoverage.json` (36 344 boîtes pour la France, métropole et outre-mer, en
  plages par ligne, ~10 ko, dans le morceau de la surface). Une tuile de n'importe quelle grille
  est régionale si TOUTES les boîtes qu'elle touche le sont. Une première version exigeait la
  boîte entièrement à terre au niveau 10 : elle ôtait tout le littoral.
- **Ajouter un pays est de la donnée** : sa fiche (`regional: true`, schéma), son fournisseur, sa
  ligne dans `scripts/regional-imagery-targets.json`, après lecture de SA licence. La parité : un
  pays sans imagerie ouverte lue et vérifiée garde Sentinel-2, et ce n'est pas un manque caché.
- **Licence lue à la source** : les conditions de la Géoplateforme renvoient aux métadonnées de la
  donnée, et la fiche ISO de la BD ORTHO® déclare la Licence Ouverte Etalab 2.0 ; prises de vue de
  2021 à 2026 selon le département (tableau de l'IGN du 2026-09-21). Le bandeau crédite l'IGN dès
  qu'elle sert la tuile sous la caméra ; l'hôte `data.geopf.fr` est dans la CSP, la page de
  confidentialité (quatre langues) et le guetteur des sources.
- **La recherche trouve les lieux de la Terre** (même pas) : les 9 328 noms de Natural Earth, dans
  les quatre langues publiées, entrent dans l'index de la recherche universelle, et choisir
  « Paris » tourne la caméra vers Paris. L'index passe de 86 à 169 ko gzip, demandé à la première
  frappe utile seulement.

Gardes : `src/core/regionalImagery.test.ts` (couverture, niveau dérivé, règle, gabarit WMS),
`src/config/surfaceTilesets.test.ts` (jamais une base, niveaux de la fiche dérivés, témoins Paris,
Marseille, Saint-Denis de la Réunion dedans, Genève, Bâle, Monaco, Londres dehors),
`e2e/regionalImagery.spec.ts` (chercher Paris, descendre : les tuiles au-delà de la base partent
vers l'IGN, en France, le bandeau la crédite, la caméra passe sous 30 km et la visée ne glisse
pas ; falsifié trois fois : source régionale non branchée, plancher de la base, co-rotation
coupée).

## Le globe est l'ellipsoïde publié, pas une sphère (ligne 45.3, lot 1, 2026-10-09)

Jusqu'à ce lot, tous les corps étaient des sphères : Saturne avait le même rayon au pôle et à
l'équateur, alors qu'elle est aplatie de 9,8 %. Désormais un globe a les trois demi-axes que publie
le noyau PCK générique de NAIF (`pck00011.tpc`), le même que celui des modèles de rotation.

**D'où viennent les rayons.** Le relevé des faits les lit avec les coefficients de rotation
(`scripts/snapshot-fact-sources.mjs`, section `naifRotation`, champ `radiiKm`), pour les corps de
`scripts/fact-source-targets.json` § `naifRotation`. Seule la section `\begindata` est lue : le
noyau garde en commentaire des valeurs anciennes (Charon à 605 km, Larissa sans second rayon
équatorial) qu'un lecteur naïf prendrait. `config/bodyFigure.ts` les rapporte au rayon de rendu
du corps (celui de sa fiche) ; le globe dessiné a donc exactement les demi-axes publiés, quel que
soit le rayon que la fiche affiche.

**Restent des sphères**, et la raison se lit dans `bodyFigure` : trois rayons égaux (la Lune,
Ganymède, Triton) ou aucun rayon publié (les quatre petites lunes de Pluton, Dimorphos, Menoetius).
Des rayons égaux mais différents du rayon de la fiche ne changent pas la TAILLE d'un corps rond.
**Cérès n'est pas dans la liste lue** : le noyau ne lui donne que des rayons d'avant Dawn
(487,3 × 446 km, Thomas 2005). **Depuis le lot 2 (2026-10-09), son ellipsoïde est AJUSTÉ à son
modèle de terrain livré** : le cuiseur de hauteurs le calcule (`fitOblate`, moindres carrés
linéaires sur 1/r², pondérés par l'aire) et l'écrit dans `src/config/fittedFigures.json`, avec
sa méthode, son produit source et son résidu ; `bodyFigure` le lit quand le noyau ne publie pas de
rayons différents, et `/methodology` le dit en nommant le corps et ses demi-axes. Aplati et non
triaxial, et c'est mesuré : le triaxial n'abaisse le résidu que de 2,01 à 1,93 km rms, et met son
grand axe à 45,9° de longitude, ce que la figure (a au méridien origine) n'exprime pas.

**Le choix qui compte : pousser chaque sommet le long de SA direction**, jamais étirer le maillage
par axe (`core/ellipsoid.ts`). Toute l'application passe d'une latitude à une position par une
direction depuis le centre (`frames.geographicToLocalDirection`, `surfacePointToWorld`, les
carreaux, le point subsolaire, les noms de surface) : c'est une latitude PLANÉTOCENTRIQUE. Un
maillage étiré aurait mis chaque texel à sa latitude « paramétrique », jusqu'à 3° d'écart à 45° sur
Saturne, et décalé carreaux et marqueurs de la texture qu'ils recouvrent. Les normales sont
celles de l'ellipsoïde (son gradient), pas la direction : à 45° sur Saturne l'écart dépasse 5°.

**Ce qui suit la figure** : toutes les couches en forme de globe (surface, nuages, atmosphère,
lumières, couches météo ; l'anneau, plat, non), la géométrie haute résolution, `surfacePointToWorld`,
les carreaux d'imagerie SANS hauteurs, et la sphère de repli d'un corps à modèle de forme (vue
seulement si le maillage n'arrive pas). Un carreau AVEC hauteurs porte déjà le rayon mesuré et
l'ignore ; l'enveloppe abaissée sous le relief suit le plancher MESURÉ par le cuiseur (cf. § «
Relief mesuré », « La sphère livrée descend sous le relief »). Les vignettes de partage aussi (`socialCard.renderSphere`, un
rayon orthographique contre l'ellipsoïde) : une figure ronde y rend la sphère d'avant au bit près.

Gardes : `core/ellipsoid.test.ts` (axes a, b, c du repère local, point sur l'ellipsoïde, normale
perpendiculaire à la surface, latitude planétocentrique conservée), `config/bodyFigure.test.ts`
(façade égale au relevé, rapport pôle/équateur de la géométrie RENDUE de Saturne),
`seo/socialCard.test.ts` (silhouette aplatie dans le rapport publié), `seo/docPages.test.ts` (le
compte et l'aplatissement publiés sur `/methodology` sont ceux du code).

## Imagerie de surface streamée — une mosaïque publiée, posée sur la sphère

Depuis le 2026-09-21 (lot 9, phase 9C), un corps peut déclarer un JEU DE TUILES : une mosaïque
publiée, servie à la demande par un service WMTS, posée sur la sphère existante à l'approche.
Aucune hauteur n'est ajoutée — le relief est la phase suivante, et le plan du lot interdit
d'employer une image de relief comme géométrie.

**Tout vient d'une fiche, et rien d'un nom de corps.** `src/registry/products/tilesets/*.json`
(type `tileset`) porte le gabarit, le jeu de matrices, les niveaux, la finesse publiée, la
campagne d'acquisition, la licence et les fournisseurs STAC. `config/surfaceTilesets.ts` est la
façade d'exécution, sur le modèle de `config/factSources.ts`. Le moteur
(`components/surface/PlanetarySurfaceEngine.ts`) ne connaît aucun corps, et ce n'est plus une
intention : **Mars a été ajoutée le 2026-09-21 par une fiche et rien d'autre** (phase 9E), sans
qu'un fichier de `src/components/surface/`, de `src/core/tile*.ts` ni `src/ui/surfacePanel.ts`
ne change.

**Deux jeux déclarés, et ils ne se ressemblent pas** — c'est ce qui rend la preuve utile :

|                                 | Lune                         | Mars                                        |
| ------------------------------- | ---------------------------- | ------------------------------------------- |
| Mosaïque                        | LRO WAC (LROC, ASU)          | Viking MDIM 2.1 colorisée (USGS, NASA Ames) |
| Campagne                        | novembre 2009 à février 2011 | juin 1976 à août 1980                       |
| Niveaux publiés par Trek        | 0 à 8                        | 0 à 7 (le niveau 8 répond 404, mesuré)      |
| Finesse servie au maximum       | 83 m/px                      | 325 m/px                                    |
| Texture livrée du catalogue     | 8k, 1,33 km/px               | 8k, 2,60 km/px                              |
| Rapport à la texture livrée     | 16x                          | 8x                                          |
| Finesse publiée de la source    | 303 px/degré                 | 256 px/degré                                |
| Niveau maximal vis-à-vis d'elle | l'agrandit de 1,20           | reste à 0,71, donc plus grossier            |
| Plancher d'approche             | 128,0 → 8,0 km               | 249,7 → 31,2 km                             |

La dernière ligne du tableau est ce que le bandeau fait de différent : il n'annonce un
sur-échantillonnage que lorsqu'il y en a un, donc il se tait sur Mars. Et sur un poste, où la
texture servie est la 8k, le premier niveau que le moteur accepte de peindre y est le 5 : le
niveau 4 vaut exactement 8 192 px, comme la texture, et le refus porte sur une ÉGALITÉ. Sur un
téléphone, où la texture servie plafonne à 2k (10,4 km/px), le niveau 4 l'améliore déjà : mesuré
à 390 px, il est peint dès le premier arrêt, à 998,8 km d'altitude.

**Un carreau est un enfant du groupe qui tourne** (`CelestialObject.attachSpinningChild`), à la
même paramétrisation que la couche `surface` : `phi = longitude + π`, `theta = 90° − latitude`,
c'est-à-dire celle de `frames.geographicToLocalDirection`, mesurée au lot 8 contre quatre
épicentres publiés. Une tuile WMTS a sa ligne 0 au NORD et sa colonne 0 à −180° : ces deux
conventions se recouvrent sans conversion. SANS hauteurs, aucun décalage radial n'est appliqué —
`polygonOffset` décale la profondeur écrite, jamais la géométrie, parce qu'un décalage sans mesure
serait une altitude inventée. AVEC des hauteurs (§ suivant), les sommets sont déplacés par des
altitudes MESURÉES et `polygonOffset` est retiré.

**Le niveau servi est celui que l'écran mérite, borné par un budget déclaré par profil de
qualité.** On vise un pixel d'écran par pixel de mosaïque (`core/tilePyramid.ts`), puis on
redescend d'un niveau tant que la couverture dépasse le budget — mais seulement tant que
descendre RÉDUIT vraiment le nombre de carreaux. Une fenêtre de couverture vaut (2n+1)² et n vaut
au minimum 2, donc **25 carreaux est un plancher, jamais un réglage** : un budget inférieur ne
permet aucun niveau. Mesuré à l'écran le 2026-09-21 avec un budget de 24 à 390 px de large : la
Lune était servie à 5,3 km/px au lieu de 83 m/px, soit 540 pixels d'écran par texel, sans que
rien ne le dise.

**Jamais plus grossier que la texture livrée.** Loin du corps, le budget fait retomber le niveau
sous la finesse de la texture du catalogue ; peindre ces carreaux DÉGRADE la vue. Mesuré à
1 541 km d'altitude sur la Lune : niveau 3 servi, 2,67 km/px, contre 1,33 km/px pour la texture 8k.
Le moteur refuse donc de peindre tant que `pyramidWidthPx(niveau) ≤ largeur de la texture servie`
(`CelestialObject.shippedSurfaceWidthPx`). Sur la Lune, c'est ce qui fait que rien n'est peint à
1 541 km ni à 432 km d'altitude, alors que le niveau 6 l'est à 142 km : le seuil est celui où le
budget permet enfin un niveau plus fin que la texture livrée, et il est mesuré, pas choisi.

**Le plancher d'approche suit, une fois un carreau PEINT.** Le § précédent dérive ce plancher de
la finesse de l'image affichée ; l'imagerie streamée devient cette image. La finesse déclarée au
corps est celle du niveau MAXIMAL de la fiche — pas celle du niveau courant — et elle est
verrouillée dès le premier carreau posé, jusqu'au détachement. Les deux règles ont été payées :

- prendre le niveau COURANT crée une boucle de rétroaction. Les carreaux arrivent, le plancher
  descend, la caméra descend, le niveau monte, les carreaux du niveau précédent sont jetés, la
  finesse retombe à zéro, le plancher remonte et repousse la caméra. Mesuré : altitude alternant
  entre 128,0 et 32,0 km à chaque image, et 47 tuiles redemandées par seconde, indéfiniment ;
- l'ouvrir dès l'attachement, sur la foi de la fiche, laisserait un visiteur hors ligne descendre
  seize fois plus bas que ce que son écran peut montrer : à 8 km d'altitude, la texture 8k livrée
  vaut 1 024 pixels d'écran par texel, c'est-à-dire du gris uniforme (relevé de la phase 9B).

Sur la Lune, le plancher passe donc de 128,0 km (texture 8k) à **8,0 km** (niveau 8, 83 m/px), et
`?debug-surface` lit **8,00 px/texel** en bas, exactement comme avant : ce n'est pas la netteté
apparente qui change, c'est l'altitude à laquelle on l'obtient. À altitude égale, la différence
est entière — mesuré à 142 km sur la Lune, 333 m/px contre 1,33 km/px.

**Le bandeau dit ce qui est servi, pas ce qui est espéré.** `ui/surfacePanel.ts` affiche la
mosaïque, la résolution du niveau réellement peint, la campagne d'acquisition, la catégorie
temporelle tirée de `core/temporal.ts`, et le facteur de sur-échantillonnage quand le niveau
dépasse la finesse publiée (le niveau 8 de Trek vaut 364,09 pixels par degré contre 303 publiés,
soit 1,20). Une mosaïque est une MESURE sur l'intervalle de sa campagne : elle est servie telle
quelle quelle que soit la date de la scène, et se classe donc `observed` aussi bien pour une
scène en 1610 que pour une scène en 2050. Le bandeau n'apparaît que si un carreau est peint : une
provenance sans image serait un mensonge. Il se place juste au-dessus du dock du bas d'après la position MESURÉE de
ce dock, et non d'une hauteur recopiée en CSS : sous 768 px le sélecteur Éduc/Explo s'empile en
colonne, et, vu en production à 390 px, il recouvrait la ligne de crédit que les conditions de la
NASA demandent d'afficher.

**Ce que le moteur ne fait pas.** Il ne demande rien au démarrage ni au-dessus de 6 rayons
apparents (mesuré par comptage de requêtes) ; il annule par `AbortController` tout carreau qui
sort du champ ou dont la cible change ; il retient un échec plutôt que de redemander la même
tuile à chaque image ; et il ne remplace jamais la surface du corps, il la recouvre localement
(quand il pose du relief, il descend cette surface SOUS le relief au lieu de l'effacer, § suivant).
Le réglage « imagerie de surface » est actif par défaut et, éteint, n'émet aucune requête.

**Un hôte de tuiles se déclare en quatre endroits**, et `img-src` en fait partie — c'est le mur
exact sur lequel la légende GIBS s'est cassée au lot 8b : `firebase.json` (`connect-src` ET
`img-src`), `LIVE_DATA_SERVICES`, une fiche `tile-source` dans `src/registry/providers/`, et
`public/privacy.html` dans chacune de ses langues (dérivées de `LOCALES` par
`privacyDisclosure.test.ts`). Le service worker sert ces tuiles en CACHE D'ABORD,
contrairement aux données temps réel : une adresse de tuile désigne un niveau, une ligne et une
colonne d'une version PUBLIÉE et figée de la mosaïque, dont les octets ne changent jamais.

**Le piège qui coûte le plus cher, et il est mesuré** : une tuile hors bornes fait répondre Trek
404 SANS en-tête `Access-Control-Allow-Origin`. Le navigateur rapporte alors ce qui ressemble mot
pour mot à un refus CORS, pour un simple calcul de ligne faux. `core/tileUrl.ts` refuse donc avant
d'émettre, en nommant la borne franchie. Second piège, silencieux celui-là : Three.js IGNORE
`Texture.flipY` pour un `ImageBitmap`, l'orientation doit être décidée à la création
(`imageOrientation: 'flipY'`) — sans quoi le carreau affiche le mauvais hémisphère sans aucune
erreur.

### Quels corps peuvent porter un jeu de tuiles, et lequel ne le peut pas (lot 27)

Une tuile est une CALOTTE SPHÉRIQUE attachée comme enfant du `_meshGroup` du corps, dont elle
hérite le pôle IAU et la phase de rotation. La conséquence est une contrainte, et elle s'est
présentée dès le deuxième groupe de corps : **un corps rendu à partir d'un MODÈLE DE FORME publié
ne peut pas recevoir de tuiles sphériques**, puisque l'imagerie se poserait à côté de sa
géométrie réelle. NASA Trek publie pourtant un portail pour Vesta, et sa mosaïque HAMO/LAMO est
la plus fine de son groupe : elle est ÉCARTÉE pour cette seule raison, pas par manque de source.

Le critère est donc lisible sans juger à l'œil : un corps qui livre un fichier dans
`public/assets/models/` est hors du périmètre du streaming d'imagerie tant que le moteur pose des
calottes. Drapper une mosaïque sur un maillage irrégulier est un autre travail, avec sa propre
paramétrisation UV, et ce n'est pas ce que `components/surface/` fait aujourd'hui.

### La Terre, depuis NASA GIBS : une grille exacte à partir de son niveau de référence (lot 48)

La Terre n'avait pas de jeu de tuiles alors que la Lune, Mars, Mercure, Vénus, Cérès, Europe et
Titan en avaient un : son aperçu le plus fin était la texture fixe de 8k. Elle lit désormais
**Blue Marble Next Generation** chez NASA GIBS (`earth-gibs-bluemarble-ng-500m`), au pas de
489 m par pixel au niveau 7.

**La grille de GIBS ne double pas dès le niveau 0**, mesuré dans ses capabilities EPSG:4326 le
2026-10-12 : `2x1, 3x2, 5x3`, puis `10x5, 20x10…`, en tuiles de 512 px. La tuile de niveau 0
couvre 288° et la grille déborde du globe ; seul le niveau 3 tombe juste (10 × 36° = 360°), et la
grille double ensuite. La forme de matrice porte donc un `referenceLevel` (Trek 0, absent ;
GIBS 3) : `colonnes = colonnes de référence × 2^(niveau − référence)`, et aucune tuile n'est
demandée sous la référence (`isWithinMatrix`), le schéma exigeant `minLevel` ≥ référence.
Brancher GIBS sans cela aurait posé l'image au mauvais endroit, sans aucune erreur. **Témoin** :
la tuile (3, 1, 4) couvre 36° O à 0°, 54° N à 18° N, et Gibraltar, les Açores et les Canaries y
tombaient chacun au pixel calculé ; `src/core/tilePyramid.test.ts` tient cette emprise.

**Ce que la mosaïque est** se lit dans les métadonnées de la couche
(`gibs.earthdata.nasa.gov/layer-metadata/v1.0/BlueMarble_NextGeneration.json`) : « Blue Marble
(August 2004) », un seul mois. Le bandeau le date ; neige et végétation sont celles d'août 2004,
quelle que soit la date de la scène.

**Ce qui diffère de Trek, et que les gardes ont appris sans s'affaiblir** : un gabarit en `.jpeg`
et sans jeton `{Style}` (le style est écrit dans le chemin), une couverture du fournisseur
`nasa-gibs` DÉRIVÉE de ses jeux de tuiles (et non de sa durée de service : août 2004 au pas 1,
« depuis août 2004, en cours » depuis la couche datée ci-dessous), et la règle
des quatre endroits d'un hôte de tuiles : **GIBS n'était qu'en `connect-src`** (les couches météo
téléchargent par `fetch`), alors que le moteur charge ses tuiles comme des images. Le serveur de
dev n'applique pas la CSP : les tuiles s'affichaient, et la production les aurait toutes
bloquées en silence. C'est `src/core/gibsLegend.test.ts` qui l'a dit. Le fournisseur remplace la
ligne GIBS écrite à la main de `/sources` ; ses conditions sont lues à la source (« full and open
sharing », aucune limite publiée) avec la phrase d'attribution qu'il demande.

**Vérifié dans un vrai navigateur, contre les vraies tuiles** : à 47 km au-dessus de la
Sardaigne, le sol est celui de Blue Marble, flou parce que 489 m par pixel y sont agrandis
8 fois. C'est la limite de la mosaïque ; une source plus fine est la suite du lot
(`docs/private/TERRE3D_LOT48.md`). Un défaut que j'avais cru voir (la coquille d'atmosphère qui
voilerait l'écran vue de l'intérieur) a été DÉMENTI par un témoin : la même vue avec et sans la
correction avait la même couleur moyenne ; le gris strié des premières captures était l'océan de
Blue Marble, bleu presque noir. Aucun code n'a été livré contre lui.

### La Terre du jour de la scène : une couche DATÉE, et ses trous (lot 48, pas 2)

Sur réglage (« Sol de la Terre au jour de la scène (VIIRS) », section Rendu, éteint par défaut et
non mémorisé, comme le reste du contenu de la scène), la Terre lit
**VIIRS SNPP Corrected Reflectance True Color** (`earth-gibs-viirs-snpp-truecolor-250m`) : une
image par jour depuis le 2015-11-24, au jeu de matrices `250m` (niveaux 3 à 8, 244 m par pixel
servis). La fiche déclare la finesse du CAPTEUR (375 m, la bande rouge I1, lue dans la
description de la couche), donc le bandeau dit qu'au niveau 8 la pyramide l'agrandit de 1,53.

**Une couche datée est une fiche avec une dimension** : `service.time` (le gabarit DescribeDomains
recopié des capacités, et la période `P1D`) va de pair avec un jeton `{Time}` dans le gabarit
(le schéma refuse l'un sans l'autre), et seule une couche datée peut avoir une campagne EN COURS
(fin `null`, au sens STAC). `config/surfaceTilesets.ts` les sépare des mosaïques
(`DATED_SURFACE_TILESETS`), et une couche datée n'est jamais attachée telle quelle :
`tilesetForDay` la fige sur un jour, et `core/tileUrl.ts` refuse un `{Time}` non résolu.

**Les trous sont la raison d'être de ce pas.** La dimension de VIIRS déclarait sept trous le
2026-10-12, et une tuile demandée dans l'un d'eux rend **404 sans en-tête CORS** (mesuré sur
2022-08-01) : dans un navigateur, indiscernable d'un refus CORS, le piège déjà payé avec Trek.
Les jours publiés ne sont PAS recopiés dans la fiche (la couche en gagne un chaque jour, et ses
trous changent) : le client lit la réponse DescribeDomains de la couche (488 octets, CORS `*`),
au plus une fois par heure, et `core/timeDomain.ts::publishedDay` rend le jour de la scène
seulement s'il y figure, jamais le voisin. Tout autre cas, y compris avant la lecture, retombe
sur la mosaïque Blue Marble. La date de la scène est relue toutes les 500 ms, la cadence des
couches météo datées : relue à chaque image, une horloge rapide changerait de jour soixante fois
par seconde.

**Changer de jour ne détache rien.** Le moteur compare les jeux par identité ; sur le même corps,
un autre jeu ouvre une nouvelle GÉNÉRATION de carreaux, et ceux de la précédente restent peints
jusqu'à ce que la nouvelle couvre le champ, comme lors d'un changement de niveau. Détacher aurait
remis la finesse déclarée à zéro, donc fait remonter la caméra à chaque jour. Une seule
génération ancienne est gardée : quand les jours défilent plus vite que le réseau, les carreaux
partiels du jour courant sont jetés, sans quoi chaque jour traversé resterait en mémoire. Le
bandeau décrit ce qui est PEINT, donc l'ancien jour tant que le nouveau n'a aucun carreau.

Ce choix vit dans le morceau chargé à l'approche (`createDatedChooser`), pas dans
`ui/surfacePanel.ts` : il pesait près de 2 ko dans le budget du démarrage.

**Vérifié dans un vrai navigateur, contre les vraies tuiles** (2026-10-12, serveur de dev) :
42 tuiles du 2026-10-10 en 200, la dimension lue une fois, le bandeau daté. Le Sahara y paraît
plus pâle que sous Blue Marble ; la tuile BRUTE de GIBS au même endroit l'est autant (cirrus et
poussière ce jour-là) : c'est le ciel du jour, pas un défaut de rendu.

### Les fonds de rechange de la Terre : un choix, pas une pile (lot 48)

Depuis le 2026-10-12, le réglage « Sol de la Terre » (section Rendu, `#surface-earth-base`) remplace
la case « Terre du jour ». Il choisit UN fond parmi la mosaïque Blue Marble,
Sentinel-2 sans nuages (EOX, § ci-dessous, depuis le 2026-10-13, et fond d'ARRIVÉE depuis le
2026-10-23, § « Le fond d'arrivée de la Terre »), le jour de la scène (VIIRS,
§ ci-dessus), le relief ombré avec bathymétrie et les lumières nocturnes. Un
seul fond est posé sur le globe à la fois, parce que tous recouvrent le même maillage ; les couches
météo restent par-dessus.

- **Un fond de rechange est une fiche** (`src/registry/products/tilesets/`) qui déclare
  `variant`, dans un vocabulaire FERMÉ du schéma (`shaded-relief`, `night-lights`). La mosaïque
  par défaut est la fiche sans variante ni dimension de temps, une seule par corps ;
  `config/surfaceTilesets.test.ts` rougit si deux fiches prennent le même rôle, ce qui les
  écraserait en silence dans la table indexée par corps.
- **Le panneau vit au démarrage et ne lit pas les fiches** : il porte la liste des choix
  (`ui/surfaceChoices.ts`) et leurs libellés en quatre langues, et le même test exige qu'ils
  correspondent exactement aux variantes des fiches. Coût mesuré au démarrage : 663 o.
- **Black Marble est figé sur 2016**, une année que publie la dimension de la couche (elle ne porte
  que 2012 et 2016 ; 2015 rend 404, sans CORS). Le gabarit l'écrit en clair, sans jeton `{Time}` :
  c'est une mosaïque, et son intervalle est l'année entière, période déclarée `P1Y`.
- Rien d'autre que la mosaïque n'est demandé tant qu'on n'en choisit pas un autre, et le choix ne
  persiste pas, comme le reste du contenu de la scène. Un choix qu'un corps ne propose pas retombe
  sur sa mosaïque.

### Sentinel-2 sans nuages d'EOX : 10 m, non commercial, et sur une autre grille (2026-10-13)

Un cinquième fond du réglage « Sol de la Terre » : EOxCloudless 2024 (`earth-eox-s2cloudless-2024`,
fournisseur `eox-cloudless`), à 10 m par pixel, niveaux 5 à 13 de la grille `WGS84` d'EOX, celle que
la documentation d'EOX publie (« zoom levels 0–13 for EPSG:4326 ») ; au-delà, le service ne fait
qu'agrandir. Quatre choses lues à la source le 2026-10-13, qui décident :

- **la licence** : CC BY-NC-SA 4.0 pour les couches de 2018 à 2025, usage non commercial seulement
  (Galaxy est gratuit et éducatif ; un usage payant demanderait une licence d'EOX) ;
- **l'attribution EXACTE**, « displayed legibly and in proximity to the usage » : le crédit du
  bandeau la porte mot pour mot, et `config/surfaceTilesets.test.ts` l'exige du crédit de toute
  fiche dont le fournisseur n'est pas la NASA ;
- **le service** : EOX permet d'employer ses points d'accès WMTS directement dans une application,
  les fournit en l'état, et limite le débit sous forte charge en REDIRIGEANT vers une page. Le
  guetteur des sources l'en distingue par son marqueur ; Blue Marble était le fond par défaut (SUPERSEDED le 2026-10-23 : voir § « Le fond d'arrivée de la Terre ») ;
- **la grille n'est pas celle de GIBS** : c'est celle de Trek (2 × 1 au niveau 0, 256 px). D'où un
  second relief (§ « Le relief de la Terre »), et le plancher compté depuis le sol (§ « Relief
  mesuré »), que les 10 m ont rendu nécessaire.

Le texte des fournisseurs contactés à l'exécution (`tile-source`, `event-source`) ne voyage plus
dans le catalogue du démarrage (plugin `deriveRegistryText`) : seule `/sources` le lit, au build.
Mesuré : 2,7 Ko par langue rendus au démarrage, dont 968 o pour le seul fournisseur EOX ; le build
casse si un module client venait à importer l'une de ces fiches.

### Les éditions annuelles de Sentinel-2 : la Terre de l'année de la scène (lot 50, 2026-10-15)

**SUPERSEDED en partie, le 2026-10-15** : le fond « Sentinel-2 » n'est plus la seule édition 2024
décrite ci-dessus. EOX publie une mosaïque par ANNÉE, chacune sa couche WMTS (`s2cloudless` pour
2016, puis `s2cloudless-AAAA`), et le fond montre désormais l'édition de l'année de la scène :
la dernière dont l'année est au plus celle de la scène, la première avant elle
(`config/surfaceTilesets.ts::editionFor`). Le bandeau dit l'intervalle des données de l'édition
et son attribution exacte ; la date se relit à la cadence des couches datées, et une même année
rend le même objet, donc le moteur ne change de génération qu'au changement d'année.

- **Une fiche par édition, écrite par `pnpm surface:editions`** (`scripts/generate-eox-editions.mjs`),
  jamais à la main. Le champ `edition` du schéma distingue les fiches d'une même variante. Le
  script lit DEUX documents d'EOX et les croise : les capacités WMTS (couches servies, gabarit,
  grille) et la page de licence, qui FAIT FOI parce qu'elle dit ce qu'on doit afficher.
- **La licence change selon l'année** : 2016 en CC BY 4.0, 2018 à 2025 en CC BY-NC-SA 4.0, chaque
  édition avec SA propre attribution (« data 2017 & 2018 » pour 2018, par exemple).
- **Deux désaccords mesurés entre les deux documents**, écrits dans `src/config/eoxEditions.json`
  et non tranchés en silence : la couche 2017 est servie (CC BY 4.0 selon ses capacités) mais la
  page de licence ne la nomme pas, donc elle est ÉCARTÉE ; et l'attribution de 2016 dit « data 2016
  & 2017 » sur la page, « data 2016 » dans les capacités (la page fait foi).
- **Le témoin de changement est le réservoir de Kakhovka**, vidé en juin 2023 : la même tuile
  (niveau 9, ligne 121, colonne 609) montre l'eau de 2016 à 2022 et le lit à nu de 2023 à 2025. Les
  éditions ne sont donc pas une même image recopiée. Mesuré sur les tuiles brutes d'EOX ; toutes
  les années répondent aux niveaux 0, 5, 13 et 14 avec `Access-Control-Allow-Origin: *`.
- Gardes : `config/surfaceTilesets.test.ts` (une fiche par édition nommée, attribution, choix par
  année, phrases publiées confrontées au relevé, chacune falsifiée) et `e2e/surfaceImageryEarth.spec.ts`
  (« follows the scene's year… », falsifié : un choix figé sur la dernière édition affiche l'attribution
  de 2025 en 2022). Vérifié contre le vrai service le 2026-10-15 : tuiles de 2022 puis de 2023
  peintes, bandeau et attribution de chaque année.

### Le rideau avant/après : deux éditions de part et d'autre d'une ligne (lot 50, pas 2, 2026-10-15)

Avec le fond « Sentinel-2 », le réglage « Comparer avec l'année » (`#surface-earth-compare`)
propose les années des éditions. L'année choisie est peinte à GAUCHE d'une ligne verticale,
celle de la scène à DROITE ; le visiteur déplace la ligne à la souris, au doigt ou au clavier.

- **Un moteur, une géométrie, deux images par carreau.** `PlanetarySurfaceEngine.attach` reçoit
  l'édition comparée (même grille exigée, sinon refusée et dite) ; chaque carreau demande les DEUX
  images de sa tuile et ne se montre qu'avec les deux, sans quoi un côté de la ligne afficherait
  l'autre année sans le dire. L'édition comparée fait partie de la génération : la changer ou la
  retirer garde le sol peint jusqu'à la relève, comme un changement de jour. Deux moteurs auraient
  dédoublé la pyramide, le relief et le plancher d'approche.
- **La séparation est dans le shader** (`components/surface/compareMaterial.ts`) : un
  `onBeforeCompile` chaîné en dernier sur le matériau que le corps donne au carreau remplace
  `#include <map_fragment>` par le choix de la carte selon `gl_FragCoord.x`. Les deux années
  reçoivent donc le même éclairage, la même ombre et le même gain d'albédo. Les patchs du corps qui
  ajoutent du code après cet include restent derrière lui (vérifié sur le vrai matériau de la
  Terre, `compareMaterial.test.ts`). L'abscisse est un uniforme PARTAGÉ, en pixels du tampon.
- **Le rideau** (`components/surface/compareCurtain.ts`) est chargé avec le moteur, jamais au
  démarrage. Sa poignée est un `role="slider"` dont la valeur dit les deux années ; la molette y
  zoome comme sur la scène (même renvoi que les étiquettes d'Explo) ; elle est posée au quart de la
  hauteur, parce que la caméra vise le centre ; elle reste entière à l'écran au bout de sa course.
- **Les deux attributions exigées paraissent**, avec une ligne du bandeau qui nomme l'édition
  peinte à gauche et l'intervalle de ses données.
- Coût : deux images par carreau, seulement quand le visiteur l'a demandé. Au démarrage, le seul
  réglage et la liste des années (`src/config/eoxEditionYears.json`, écrite par
  `pnpm surface:editions`).
- **Piège payé** : `.settings-switch` pose `display: flex`, qui écrase l'attribut `hidden` ; le
  choix d'année restait affiché hors du fond Sentinel-2. Règle `.settings-switch[hidden]`.
- Gardes : `PlanetarySurfaceEngine.test.ts` (« le rideau avant/après »), `compareMaterial.test.ts`,
  `e2e/surfaceImageryEarth.spec.ts` (« compares two Sentinel-2 editions… » : mêmes tuiles demandées aux
  deux éditions, deux attributions, clavier, axe, poignée à l'écran ; falsifié sur l'attribution et
  sur la poignée). Vérifié contre le vrai service le 2026-10-15 au-dessus de Kakhovka, à 41 km.

### Les mosaïques que nous cuisons nous-mêmes (lot 66)

Un corps dont la mosaïque n'existe qu'en fichier à télécharger (Pluton : le GeoTIFF de l'USGS, une
bande, `Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif`) n'a pas de service de tuiles à
interroger. `pnpm imagery:bake` le cuit en pyramide JPEG sur la même matrice 2 × 1 que les services
WMTS, et le service de données de Galaxy la sert. Le moteur d'imagerie ne change pas : la fiche
déclare un gabarit RESTful comme les autres, dont l'hôte est `galaxy-data.adrianguichard.dev`.

- **Trois documents, un seul propriétaire par fait.** La recette `scripts/imagery-tile-targets.json`
  (source, taille attendue, niveaux), le manifeste `public/assets/imagery/<id>/manifest.json` écrit
  par le cuiseur (SHA-256 de la source, hachage du répertoire, nombre de tuiles), la fiche
  `src/registry/products/tilesets/`. L'adresse de la fiche NOMME le répertoire haché, et
  `src/config/imageryManifest.test.ts` croise les trois ; la fiche cite le manifeste en
  `describedby`, parce que c'est de lui que son gabarit est recopié.
- **L'orientation se prouve, elle ne se lit pas.** La source de Pluton est centrée sur 180°
  (`CenterLongitude`, mesuré le 2026-10-21 : réduite à 512 × 256, elle corrèle à 0,9964 avec la
  texture livrée après un demi-tour, à 0,8362 sans). Le cuiseur la ROULE d'une demi-largeur, donc
  les tuiles sont à l'orientation de l'application et la fiche ne déclare PAS `centerLongitude`
  (qui les tournerait une seconde fois). Les tuiles recomposées au niveau 3 corrèlent à 0,9966 avec
  la texture livrée, sans décalage.
- **Piège payé** : une image à une bande sort de `sharp` en TROIS canaux dès qu'elle est lue brute.
  La première cuisson sortait une mosaïque brouillée (corrélation −0,33), et le cuiseur ne le voyait
  pas : il lit désormais par `extractChannel(0)` et refuse un tampon qui n'a pas `largeur × hauteur`
  octets.
- **Ordre de livraison** : les tuiles sur le service de données AVANT la fiche, sinon une tuile
  absente répond 404 sans en-tête CORS et se lit comme un refus CORS (cf. `core/tileUrl.ts`). Le
  Caddyfile pose un cache immuable sur `/assets/imagery/*`, ce que le répertoire haché permet.
- **Ce que la fiche ne sait pas** : l'intervalle d'acquisition est l'ENVELOPPE des images dont la
  cible est Pluton dans les index PDS de LORRI et MVIC, pas la liste des images de la mosaïque,
  que l'USGS ne publie pas (« nearly all of the highest-resolution images »).
- **Charon et Triton (lot 67)** passent par le même cuiseur : Charon (12 693 × 6 347, une bande)
  et Triton (14 138 × 7 069, TROIS bandes, d'où `source.channels` dans la recette et le manifeste),
  tous deux au niveau 5 (le plus petit niveau dont la pyramide est au moins aussi large que la
  source). Leurs sources sont déjà centrées sur 0° : aucun demi-tour, vérifié par corrélation
  (niveau 3 recomposé contre texture livrée, décalage 0 : Charon 0,9967, Triton 0,9988). Triton
  porte un témoin d'orientation nommé (Cipango Planum, clair, falsifié) ; Charon n'en porte pas,
  faute de repère indépendant (le choisir sur la texture serait circulaire). La région nord de
  Triton, que Voyager 2 n'a pas vue, est NOIRE dans la source : ce n'est pas un défaut de tuile.
  Les intervalles d'acquisition sont, là aussi, des enveloppes tirées des index PDS.

## Relief mesuré — des hauteurs cuites hors ligne, jamais devinées

Depuis le 2026-09-21 (lot 9, phase 9D), un corps peut déclarer un JEU DE HAUTEURS
(`src/registry/products/heightfields/*.json`, type `heightfield`) : les carreaux d'imagerie sont
alors DÉPLACÉS radialement par des altitudes mesurées, avec une jupe et des normales calculées.
Le relief n'est pas une image : c'est de la donnée, et elle se cite.

**Pourquoi nous les cuisons, au lieu de les streamer comme l'imagerie.** Il n'existe aucune
source de hauteurs tuilée servie avec l'en-tête d'origine croisée qu'un navigateur exige. La
seule couche de NASA Trek qui s'appelle « DEM » est une IMAGE 8 bits : en-tête PNG `bitDepth 8`,
`colorType 4`, une trentaine de gris distincts par tuile et un alpha constant à 255, soit environ
78 m par pas sur la Lune. Mesuré le 2026-09-20, REMESURÉ le 2026-09-21 avant d'écrire la première
ligne du cuiseur. L'employer comme géométrie terrasserait le corps.

`pnpm surface:tiles` (`scripts/bake-surface-height-tiles.mjs`) lit donc un modèle d'élévation
PDS3 publié et écrit nos propres tuiles, dans la MÊME pyramide que l'imagerie. Ses cibles sont de
la donnée (`scripts/surface-height-targets.json`), et trois règles y sont tenues :

- **le quantum vient de l'étiquette PDS** (`SCALING_FACTOR`) et il est RÉÉCRIT, avec l'offset de
  nos tuiles, dans l'en-tête de chacune : `core/heightTile.ts` ne devine rien. Le rayon de
  référence, que l'étiquette donne DEUX fois (`OFFSET` en mètres, `A_AXIS_RADIUS` en kilomètres),
  est lu des deux côtés et confronté, puis déclaré dans le manifeste ;
- **la géométrie déclarée est vérifiée** : lignes et colonnes doivent concorder avec l'emprise et
  la résolution de l'étiquette, sinon la cuisson s'arrête ;
- **rien n'est inventé entre deux échantillons** : rééchantillonnage bilinéaire de la grille
  publiée (registre PIXEL) vers nos tuiles (registre GRILLE), et rien d'autre.

**Un socle global, et des aires NOMMÉES.** Un globe de hauteurs 16 bits pèse 67 Mo au niveau 4 et
1,07 Go au niveau 6, PAR VERSION RETENUE sur un hébergement dont le quota de 10 Go a déjà sauté
une fois (`src/config/hostingPayload.test.ts`). Le jeu lunaire livré est donc un socle global au
niveau 4 (1 333 m/échantillon, depuis `LDEM_64`) plus trois aires cuites aux niveaux 7 et 8
(83 m/échantillon, depuis les fichiers régionaux `LDEM_1024`), chacune cadrée sur une entité du
répertoire de nomenclature de l'UAI : Tycho, Rima Hadley (site d'Apollo 15) et Statio
Tranquillitatis (site d'Apollo 11). 637 tuiles, 84,2 Mo.

|         | Socle global                 | Aires nommées                                  |
| ------- | ---------------------------- | ---------------------------------------------- |
| Niveau  | 4                            | 7 et 8                                         |
| Finesse | 1 333 m/échantillon          | 83 m/échantillon                               |
| Source  | LOLA `LDEM_64` (64 px/degré) | LOLA `LDEM_1024` (1 024 px/degré)              |
| Emprise | le corps entier              | le carré dérivé du diamètre publié de l'entité |

**Ce que la fiche porte, et ce que le manifeste porte.** La fiche déclare l'identité, la mission,
l'instrument, la licence, les fournisseurs et l'intervalle d'acquisition. Tout ce qui se MESURE —
quantum, offset, rayon de référence, couverture, altitudes extrêmes, nombre de tuiles, poids,
répertoire — vit dans `manifest.json`, écrit par le cuiseur et lu à l'approche. C'est la
séparation déjà appliquée à la collection d'éphémérides, et un test confronte les deux.

**Ce que le relief demande, et quand.** Rien au démarrage. Le manifeste (2 Ko, sur notre propre
origine) est lu quand le corps passe sous huit rayons apparents, en même temps que le moteur
lui-même ; les tuiles ne sont demandées qu'avec les carreaux qu'elles déplacent, une tuile de
socle servant jusqu'à 256 carreaux du niveau 8. Le cache en mémoire est borné à 32 tuiles, soit
environ 4 Mo : sans cela, une session qui approche vingt fois le même corps finirait par garder
le socle entier.

**Les adresses sont HACHÉES par le contenu** (`assets/height-tiles/moon/<hachage>/…`), comme les
binaires d'éphémérides : les octets d'une adresse ne changent jamais, donc le cache immuable d'un
an de `/assets/**` leur convient et le service worker les sert en cache d'abord. Seul
`manifest.json` porte un nom stable : il reçoit donc une règle Firebase qui revalide et une règle
« réseau d'abord » dans le service worker, et un test croise les deux — servi depuis un cache, il
désignerait un répertoire supprimé, c'est-à-dire un relief absent sans la moindre erreur.

**La sphère livrée descend sous le relief.** Les altitudes d'un modèle d'élévation sont rapportées
à un rayon de référence, et **61 % de la surface lunaire est SOUS ce rayon** (mesuré sur les tuiles
livrées, pondéré par la surface ; les mers descendent à 2 ou 3 km en dessous et le minimum vaut
9 105 m). Laissée à sa taille, la sphère du catalogue masquerait tous
les fonds. `CelestialObject.setSurfaceShellScale` la met donc au plancher MESURÉ du jeu tant que
des carreaux de relief sont posés, et la rétablit ensuite : elle reste une borne inférieure de la
surface réelle et ne montre rien que la donnée ne porte pas.

**Le plancher se mesure contre le globe RENDU, échantillon par échantillon (ligne 45.3, lot 2,
2026-10-09).** Le cuiseur écrit `figureFloorRatio` au manifeste : le plus petit rapport, sur
TOUS les échantillons cuits, entre le rayon mesuré et celui du globe rendu dans la même direction
(sphère de la fiche, ou ellipsoïde de `bodyFigure`), arrondi PAR DÉFAUT au millionième. Le moteur
l'applique tel quel, et un manifeste sans lui se refuse. L'ancienne règle (minimum des hauteurs
rapporté à une sphère) supposait que le relief et le globe décrivent la même sphère ; sur Cérès,
dont le relief est rapporté à une sphère de 470 km alors que le globe est aplati, elle aurait
rétréci le globe de 8 % au lieu de 1,5 %. Sur la Lune, sphérique, les deux règles coïncident au
millionième, et ses tuiles sont restées identiques à l'octet près (même répertoire haché). Le
manifeste porte aussi la figure que le cuiseur a supposée, et `config/surfaceHeights.test.ts` la
confronte à celle de l'application, parce que le cuiseur, qui ne lit pas de TypeScript, en recopie
la règle.

**Un relief se cuit depuis un RAYON, jamais depuis une hauteur sur un géoïde.** Le relief de Mars
livré jusqu'au 2026-10-09 venait de `MEGT90N000FB`, dont l'étiquette dit « _Topography is the
planetary radius minus the areoid radius_ » : posé sur la sphère de référence de 3 396 km, il
mettait le pôle nord vers 3 394 km, environ 18 km au-dessus du demi-axe polaire publié. Il vient
désormais de `MEGR90N000FB`, le rayon planétaire de la même grille (`OFFSET` = 3 396 000 m), dont
le pôle nord tombe sur le demi-axe polaire du noyau. Deux gardes, falsifiées l'une et l'autre : le
cuiseur REFUSE une étiquette qui définit son échantillon comme un rayon moins un géoïde (la règle
vise la définition, pas le mot : l'étiquette LOLA parle du géoïde pour sa topographie, ses
échantillons restent un rayon) ; et `surfaceHeights.test.ts` exige que le rayon LIVRÉ aux deux
pôles tombe à moins de 10 km du rayon polaire rendu (calottes et bassins réels compris).

**Deux cas de source que Cérès a fait apparaître.** Une ligne extrême sans mesure
(`MISSING_CONSTANT`, le pôle sud de Dawn) reprend la ligne voisine, et le cuiseur le dit ; un trou
ailleurs fait échouer la cuisson. Et une source GLOBALE (0 à 360° Est) ne borne plus la longitude
d'une aire : ramenées à −180..180, ses bornes se confondaient, l'aire sortait vide avec des bornes
infinies, et la lecture qui suivait ne finissait jamais (1 h 40 figée). Une aire sans tuile fait
désormais échouer la cuisson, et une aire qui lit le même fichier que le socle reprend sa grille
en mémoire (l'archive de Dawn refuse les requêtes multi-plages).

**Deux carreaux voisins se touchent par construction.** Les tuiles de hauteurs sont à registre
GRILLE (257 échantillons par côté, soit 256 intervalles), donc le bord d'une tuile EST la première
colonne de sa voisine, et un carreau d'imagerie plus fin lit un sous-rectangle ALIGNÉ de sa tuile
ancêtre, sans interpolation. Un test rejoue ce chemin complet sur les octets livrés et mesure
l'écart entre deux carreaux voisins : moins d'un mètre au sol.

**Trois défauts trouvés à l'écran, aucun à la relecture** (2026-09-21) :

1. **la jupe descendait jusqu'à la sphère abaissée.** C'était l'idée d'origine — ne jamais voir à
   travers — et cela fait des murs de dix kilomètres sous CHAQUE carreau : le bord de chacun se
   dessinait en noir, et le sol ressemblait à un carrelage. La jupe vaut désormais le DÉNIVELÉ du
   carreau, qui borne la seule fissure qu'elle ait à boucher, celle entre deux niveaux voisins ;
2. **`polygonOffset` tirait la jupe vers la caméra**, ce qui redessinait la même ligne en plus
   fin. Un carreau qui porte du relief n'en a plus besoin, puisque la sphère est descendue : le
   décalage est retiré dès qu'il y a des hauteurs ;
3. **la couronne d'un carreau de bord était bornée à sa tuile**, donc la pente y était fausse et
   l'éclairage traçait une ligne à chaque frontière de tuile de socle. Le moteur traverse
   désormais la frontière : les colonnes s'enroulent, les lignes non, et les voisines nécessaires
   sont attendues avant de construire le carreau.

**Confronté à des altitudes publiées, pas seulement à lui-même.** L'équipe LROC publie, pour
Tycho, un plancher « about 4700 m below the rim » et un pic central « 2 km above the crater
floor » (M. Robinson, 29 juin 2011). Mesuré sur les tuiles livrées, avec des définitions écrites
dans le test : **4 502 m** du rempart moyen au plancher médian, et **2 217 m** de pic au-dessus de
ce plancher. L'étiquette de la source publie par ailleurs ses propres extrêmes (−9 125,5 m et
+10 773 m) ; nos tuiles, rééchantillonnées au niveau 4, rendent −9 105,5 et +10 747,5 m.

**Ce que le relief ne fait PAS.** Aucun relief fractal, aucun détail synthétisé sous la résolution
de la source, aucune carte d'ombrage employée comme géométrie (un ombrage fige un Soleil, et la
scène fait bouger le Soleil). **Le plancher d'approche se compte depuis le SOL, dans la direction
de la caméra, depuis le 2026-10-13** : le plus haut de la sphère de rendu, de l'ellipsoïde rendu et
du sol mesuré par le relief sous la visée (`CelestialObject.getClearanceRadius`, reposé à chaque
image par `CameraSystem`, le plan proche aussi). La phrase qui disait « le plancher reste une
altitude au-dessus du rayon de référence, pas au-dessus du sol » est SUPERSEDED ce jour : avec
Sentinel-2 à 10 m, ce plancher tombait à 0,9 km de la sphère de 6 371 km, et la caméra passait
3,2 km SOUS le sol de la Terre (mesuré, puis falsifié par `e2e/surfaceImageryEarth.spec.ts` : −4,083 km
sans la correction). Le maximum avec la sphère est conservateur aux pôles d'un globe aplati
(environ 14 km de plancher en trop sur la Terre), jamais dangereux. `?debug-surface` affiche
l'altitude MESURÉE du sol sous la caméra. Des aires fines sont déclarées sur la Lune, sur Cérès et,
depuis le 2026-10-20, sur Mars (chaque manifeste en liste la couverture). La phrase qui disait
« des aires fines ne sont déclarées que sur la Lune et sur Cérès ; Mars n'a que son socle » est
SUPERSEDED le 2026-10-20 : cinq aires de Mars (Olympus Mons, Elysium Mons, Gale, Arsia Mons, Melas
Chasma) sont cuites depuis MOLA MEGR à 128 pixels par degré (une dalle `megr*hb` par aire, domaine
public NASA, même hôte que le socle), aux niveaux 5 à 7. Une aire n'est qu'une FENÊTRE de plongée :
le cuiseur plafonne sa boîte à environ 4° sur 6° (`areaSpanDeg`) et lit UNE dalle source, donc
Valles Marineris (63° de large, à cheval sur plusieurs dalles) et Hellas n'en ont pas. Le niveau 7
(182 échantillons par degré) dépasse la finesse de la source (128, soit 463 m) : l'imagerie Viking
s'arrête au niveau 7 et le moteur ne prend une tuile de hauteurs que de niveau inférieur ou égal.
`/sources` écrit donc, à côté du pas de la grille servie, celui de la SOURCE quand il est plus
grossier (« Olympus Mons (325 m, source 462 m) ») et se tait sinon (`sourcePitch` dans
`src/seo/sourcesPage.ts`, garde dans `src/seo/docPages.test.ts`).
La phrase qui disait « aucune aire fine ailleurs que sur la Lune, et Mars garde son imagerie sans
relief » est SUPERSEDED le 2026-10-12 : Mars a son socle MEGR, Cérès Occator et Ahuna Mons.

### Le relief de la Terre : ETOPO 2022, l'eau à son niveau, servi par la VM (lot 48, pas 3)

Depuis le 2026-10-12, la Terre a son jeu de hauteurs (`earth-etopo-2022`), cuit par le même
`pnpm surface:tiles` depuis ETOPO 2022 à 60″ (NOAA NCEI, non soumis au droit d'auteur aux
États-Unis, métadonnées ISO lues ce jour). Quatre choses le distinguent des autres corps, et
chacune a été MESURÉE avant d'être écrite.

**La grille est celle de l'imagerie, lue dans ses fiches.** Une tuile d'imagerie désigne sa tuile
de hauteurs par son seul indice (`core/heightPyramid.ts`). La Terre est servie par NASA GIBS,
10 × 5 au niveau 3 ; cuire son relief sur la grille de Trek (2 × 1 au niveau 0) l'aurait posé à côté
de son image, en silence. Le cuiseur lit donc la grille dans les fiches d'imagerie du corps
(`imageryGrid`, et refuse si elles en décrivent deux), l'écrit dans le manifeste (`matrix`, que
les trois autres manifestes portent aussi depuis ce jour, sans qu'un octet de tuile ait changé :
mêmes hachages), et le moteur refuse d'attacher un relief dont la grille n'est pas celle de
l'imagerie (`sameGrid`). Socle global aux niveaux 3 à 6 : l'imagerie GIBS commence au niveau 3, et
au niveau 6 une tuile porte 56,9 échantillons par degré, la finesse de la source (60).

**Des RAYONS, pas des hauteurs au-dessus du géoïde.** ETOPO publie des hauteurs au-dessus d'EGM2008,
en flottants ; le cuiseur ne place que des rayons (règle de la ligne 45.3). Chaque cellule devient
rayon de l'ellipsoïde rendu dans sa direction + ondulation du géoïde, publiée par ETOPO dans un
second GeoTIFF + hauteur. Les deux fichiers n'ont pas le même REGISTRE (`PixelIsArea` attaché au
coin pour la surface, `PixelIsPoint` attaché au centre de la première cellule pour le géoïde,
mêmes centres) : `scripts/geotiff-grid.mjs` lit les balises et refuse toute emprise qui n'est pas
le globe exact, puisqu'un demi-échantillon vaut 926 m et reste plausible à l'œil. Le quantum
(1 m) est le seul nombre de la cuisson qui ne soit pas lu : la source n'en a pas. Négligé, et
écrit : la latitude d'ETOPO est géodésique et l'application la pose comme une direction
(l'imagerie aussi, donc les deux restent l'une sur l'autre).

**L'eau à son niveau (`scripts/earth-water-level.mjs`).** Sous l'eau, ETOPO publie le FOND. Mesuré
étendue par étendue avec le masque d'eau MODIS/SRTM de NASA GIBS : il donne la SURFACE de la
plupart des lacs, plate au mètre (mer Morte, Victoria, Tanganyika, Titicaca), et le fond de
quelques autres (Caspienne, mer Noire, Baïkal, Grands Lacs), qui ne sont donc pas plats. La règle,
dont le manifeste publie les seuils et chaque étendue modifiée avec son niveau :

- l'océan (la plus grande étendue) au zéro d'ETOPO, qui est le géoïde, donc le niveau moyen de la
  mer ;
- un **bras de mer** (rive au niveau de la mer, fond profond) au plus bas de zéro et de la médiane
  de sa rive : les fjords que le masque coupe de l'océan, la mer Noire, et la Caspienne sous le
  niveau de la mer. Le critère de profondeur laisse la dépression du Danakil intacte ;
- un **grand lac** (rive au-dessus de zéro, grand, fond bien sous la rive) à la médiane de sa
  rive, donc un peu au-dessus de l'eau, puisque la rive monte. Il ne prend que les cinq lacs dont
  ETOPO publie le fond, et laisse l'Ob, la Petchora, l'Aral, les réservoirs et les taches « d'eau »
  du masque sur les volcans du Kamtchatka ;
- **le masque a des trous, et ETOPO les révèle** : aucune terre émergée n'est plus basse que la plus
  basse surface d'eau plate publiée (la mer Morte, −427 m, DÉRIVÉE des données en une première
  passe) ; une « terre » plus basse est de l'eau (une cellule à −5 899 m en plein océan Indien, des
  fjords du Groenland). Et une cellule de rive dite « terre » mais plus basse qu'une eau nivelée
  voisine est inondée, sur trois cellules au plus : c'est la garde du lac Supérieur qui a trouvé
  cet anneau, à 52 m sous l'ellipsoïde autour d'eaux à 182 et 194 m.

On ne fait que RELEVER : une cellule plus haute que son niveau garde son altitude.

**Un relief par grille d'imagerie (2026-10-13).** Depuis Sentinel-2 (§ ci-dessus), la Terre est
servie sur DEUX grilles, GIBS et celle de Trek que suit EOX. Chaque cible du cuiseur nomme la fiche
dont elle suit la grille (`gridOf`), le moteur choisit le jeu dont le manifeste porte la grille de
l'imagerie (`config/surfaceHeights.ts::heightsForGrid`), et le second jeu (`earth-etopo-2022-trek`,
niveaux 5 et 6, 10 240 tuiles, 1 353 Mo) vient de la MÊME source et de la MÊME règle de l'eau, le
premier gardant exactement son hachage. Une falsification l'a montré : prendre le jeu au hasard
de l'ordre des fichiers tombait juste par chance (le tiret se trie avant le point).

**Servi par le service de données, pas par Firebase.** 4 250 tuiles, 562 Mo : sur l'hébergeur dont
le quota de stockage a déjà cassé un déploiement (§ « Quota de stockage » de `CLAUDE.md`), ce
serait 562 Mo par version retenue. Le manifeste reste sur le site (`public/assets/height-tiles/
earth/manifest.json`, quelques kilo-octets, lu par les gardes) et déclare `tileOrigin` ; les
tuiles s'écrivent dans `.cache/galaxy-data/`, ignoré par git, et se TÉLÉVERSENT sur la VM sous le
même chemin haché. Le Caddy du service leur donne un cache immuable d'un an (le répertoire porte
le hachage du contenu). `connect-src` autorisait déjà l'hôte.

**Gardé sur les octets livrés, sans les livrer au dépôt.** Le cuiseur copie six tuiles TÉMOINS
dans `src/config/heightWitnesses/`, sous le même chemin haché : les deux pôles, la mer Morte, la
Caspienne, le lac Supérieur, l'Everest. `src/config/surfaceHeights.test.ts` les lit comme des
tuiles servies, et un témoin d'une cuisson périmée ne se trouve plus. Les gardes de l'eau ont été
falsifiées en recuisant avec la règle désarmée ; `e2e/surfaceImageryEarth.spec.ts` tient l'origine, le
répertoire haché et la grille des tuiles DEMANDÉES.

|                                                |                                                                            |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| La recette (sources, niveaux, masque, témoins) | `scripts/surface-height-targets.json`                                      |
| La lecture des balises GeoTIFF                 | `scripts/geotiff-grid.mjs`                                                 |
| La règle de l'eau                              | `scripts/earth-water-level.mjs` (testé : `src/config/earthRelief.test.ts`) |
| Les mesures (grille, géoïde, eau, origine)     | `public/assets/height-tiles/earth/manifest.json`                           |
| Déployer les tuiles                            | `services/galaxy-data/README.md` § « Le relief de la Terre »               |

### La descente regarde l'horizon : une bascule géométrique, et un quadtree de carreaux (lot 48, pas 5)

La caméra suivie orbite autour du CENTRE du corps et le regarde. De loin c'est le bon cadrage ;
près du sol la vue reste verticale, et un relief mesuré vu d'aplomb n'est qu'une carte. Deux
pièces, chacune pure et testée, et un constat mesuré sur captures au-dessus du massif du
Mont-Blanc (scène du 2026-10-10, Sentinel-2, fenêtre de 1 280 x 800).

- **La bascule** (`core/horizonTilt.ts`, appliquée par `CameraSystem` APRÈS `controls.update()`).
  L'horizon est tenu à un tiers du champ vertical au-dessus du centre de l'image : relèvement
  depuis le nadir `90° − acos(R / (R + h)) − fov / 3`, nul tant que le globe ne remplit pas
  l'image (vers 2,2 rayons d'altitude pour 55°), puis continu jusqu'au sol. Seule l'orientation
  change : zoom, glisser, plancher d'approche et permaliens restent ceux du suivi. Le rayon est
  celui du SOL sous la caméra, le même que le plancher. **En Explo seulement** : l'Éducatif est le
  planétarium compressé, dont l'étiquette de cible suppose le corps au centre, et un retour
  d'Explo y pose la caméra à 1,15 rayon. Conséquence assumée en Explo : il n'existe plus de vue
  rapprochée sans ciel (la bascule commence à 3,2 rayons de distance, avant que le globe ne
  remplisse l'image), et deux scénarios e2e mesurent désormais leur affirmation SOUS l'horizon.
- **Le quadtree** (`core/tileSelection.ts`). Le moteur peignait un seul niveau dans une fenêtre
  sous le nadir ; relevée, la caméra voit du sol de quelques kilomètres à quelques centaines, et
  un niveau unique y est soit trop grossier sous les pieds, soit impayable à l'horizon (mesuré à
  50 km : un îlot de relief fin sur une plaine floue et plate). On part du niveau de référence de
  la grille et l'on subdivise, le plus grossi d'abord, tout carreau visible dont un texel couvre
  plus d'un pixel d'écran au point le plus proche, dans le budget du profil. Les feuilles ne se
  recouvrent jamais. Un carreau plus grossier que la texture livrée ne se peint pas mais se
  subdivise. Le moteur répond aux deux questions du module (visible ? grossi de combien ?) dans
  le repère des carreaux eux-mêmes, par une ancre vide accrochée au groupe en rotation : horizon
  compté depuis le sol mesuré plus le plus haut relief du système solaire (22 km), puis champ de
  la caméra. Le carreau SOUS la caméra est toujours retenu, même hors du champ : c'est là que le
  plancher lit le sol.
- **Ce qui reste en place pendant un changement** : un carreau qui n'est plus voulu ne reste que
  s'il couvre du sol voulu et pas encore peint. La règle d'avant (tout garder tant que la
  couverture n'est pas complète) aurait laissé les carreaux s'accumuler, un quadtree bougeant à
  chaque image.
- **Le grossissement d'une couche d'apparence** (`core/dataMagnification.ts`) se lit sur l'axe le
  PLUS grossi : en vue rasante l'autre est comprimé, et le choisir laissait des blocs de nuages
  blancs à l'horizon (300 km). (Précisé le 2026-10-14 : la plus courte des deux dérivées d'écran
  n'était cet axe que s'il est aligné sur l'écran ; c'est désormais la plus petite valeur
  singulière de la jacobienne, cf. § « Les nuages du jour ». **SUPERSEDED le 2026-10-19 pour le
  CALCUL** : les dérivées d'UV sont constantes par triangle du maillage, et à 1 306 km des facettes
  claires aux arêtes nettes dessinaient la couche sur l'océan. Le grossissement se calcule
  maintenant sans elles : taille d'un texel sur la coquille (`π R` sur la hauteur de la carte,
  ou le côté d'est si la carte est plus large que 2:1), divisée par la distance à la caméra et par
  l'angle d'un pixel, lu comme la variation du rayon de vue normalisé. Le côté le plus long d'un
  texel, vu en travers de la visée, n'est pas raccourci par l'inclinaison : c'est le même axe.)
- **Garder la couche au lieu de l'effacer** (réglage « Garder les nuages et la pluie visibles de
  près », Réglages, section rendu, éteint par défaut, persistant, `ssv-keep-appearance`) : le
  facteur ne descend plus à 0 mais à `MAGNIFICATION_KEPT_FLOOR`, un voile. Aucun détail n'est
  inventé. Avec l'interrupteur, le shader des nuages reconstruit en plus l'alpha extrait par une
  B-spline cubique sur 4 x 4 texels (`cubicCloudAlpha`, 16 lectures, dès 1,5 à 3,5 px par texel) :
  c'est la même donnée lissée, les carrés deviennent des formes arrondies (mesuré à 647 km), et
  rien n'est synthétisé. Éteint, ce chemin ne s'exécute pas.

- **Un carreau apparaît en fondu, et la surface dit quand elle a fini** (2026-10-19,
  `core/tileFade.ts`, `SurfaceTile.advanceFade`). Un carreau remplaçait d'un coup la texture de base,
  et sur la Terre les deux n'ont pas la même couleur d'océan (tuile Blue Marble de GIBS
  (2, 5, 20), texture de base (63, 82, 110), lus dans les fichiers) : à 1 306 km, le bleu de l'eau
  perdait 22 % en quelques secondes, par vagues, et tombait à zéro avec l'imagerie coupée
  (`ssv-surface-imagery=0`). Le fondu (400 ms, piloté par le temps, supprimé sous
  `prefers-reduced-motion`) ôte l'à-coup, pas la différence de couleur : le plus grand saut entre
  deux mesures est passé de 16,1 à 8,7. Le matériau n'est transparent que le temps du fondu
  (Three compile un opaque avec `OPAQUE`, alpha forcé à 1). `data-surface-busy` du canvas compte
  les carreaux en vol, en file ou en fondu ; `data-textures-loading` ne les couvrait pas, et
  l'attente de calme des tests (`e2e/mainThread.ts`) lit maintenant les deux.
- **L'océan d'un carreau est ramené à celui de la texture de base** (2026-10-19,
  `core/oceanMatch.ts`, `installOceanMatch`). C'est une RETOUCHE d'une image publiée, donc elle est
  déclarée : le champ optionnel `oceanMatch` de la fiche du jeu de tuiles (`tileSrgb`, `baseSrgb`,
  `measured`, `method`, médianes par canal lues dans les fichiers) et l'imagerie dit dans son
  bandeau de provenance que la couleur de l'océan a été ramenée à celle de la texture de base
  (`SurfaceImageryState.oceanMatched`). L'écart est relevé en lumière linéaire (additif) et ne
  s'applique qu'aux pixels que le masque d'eau de la texture de base (`roughnessMap` de la surface,
  255 = océan) dit océaniques : la terre et la glace gardent la couleur publiée. Sans masque sur le
  corps, ou sans `oceanMatch` dans la fiche, rien n'est retouché. Gardes : `core/oceanMatch.test.ts`
  et `config/oceanMatch.test.ts`, falsifiée (une valeur de `baseSrgb` changée la fait rougir).

Constat, sans correction dans ce pas : à 3 km du sol, le relief d'ETOPO 2022 à 60″ (~1,2 km par
échantillon sur la grille de Sentinel-2) donne des crêtes rondes et molles ; c'est la mesure qui
décidera d'un relief plus fin. Et le ciel reste noir sous la coquille de l'atmosphère, qui n'est
dessinée que de l'extérieur.

### Le ciel de la Terre : une diffusion simple le long de la visée, de l'orbite au sol (lot 48, pas 6)

La couche atmosphère était un liseré de Fresnel, `pow(1 − |n·v|, p)` sur la face arrière d'une
coque à 1,02 rayon : juste au limbe vu de l'orbite, NOIR vu de dessous, où la visée est parallèle
à la normale. Relevée vers l'horizon (pas 5), la descente montrait des Alpes ensoleillées sous un
ciel de nuit.

- **Une seule physique.** `shaders/SkyScatteringShader.ts` intègre, pour chaque pixel de la même
  coque, la lumière du Soleil diffusée une fois vers la caméra (Rayleigh, Mie), atténuée en chemin
  par Rayleigh, Mie et l'ozone (16 échantillons le long de la visée, 6 vers le Soleil depuis
  chacun). Vu de l'orbite c'est le halo ; vu du sol, un ciel bleu plus clair à l'horizon, une bande
  orangée au coucher, et la nuit d'elle-même dans l'ombre de la planète, sans terminateur à régler.
- **Des coefficients dérivés, pas recopiés.** `core/atmosphereScattering.ts` les tire des
  constantes publiées du modèle d'E. Bruneton (`precomputed_atmospheric_scattering`,
  `atmosphere/demo/demo.cc`, 2017, BSD à trois clauses, lues à la source le 2026-10-13) aux
  longueurs d'onde que ce fichier associe au rouge, au vert et au bleu. Un test les confronte à
  un calcul fait à la main depuis ces constantes.
- **Déclaré par la fiche.** `skyScattering` (vocabulaire fermé, `bruneton-2017`) : la Terre le
  déclare. Vénus garde son halo de Fresnel, et c'est une raison et non un oubli : sous 92 bar, la
  diffusion MULTIPLE domine, et un modèle à diffusion simple y serait faux.
- **Chargé à l'approche, jamais au démarrage.** Shader, coefficients et miroir JS pèsent ~7 ko
  (`components/celestial/skyLayer.ts`, un morceau déclaré dans `NON_BOOT_CHUNKS`) : au démarrage
  ils dépassaient le plafond du JavaScript de 7 332 octets. Tout corps démarre avec le halo de
  Fresnel ; EN EXPLO, à moins de 20 rayons d'un corps qui déclare un modèle (`skyApproach.ts`), le
  morceau se charge et REMPLACE le matériau. En Éducatif, jamais : le planétarium compressé place
  la Lune à moins de 20 rayons terrestres, et la regarder chargeait le ciel et recompilait les
  matériaux de la Terre (~7 s de thread sous frein × 6, mesuré ; `e2e/places.spec.ts` rouge trois
  fois sur un EPYC 7763). Mesuré : aucune requête du ciel au démarrage par la vue
  d'ensemble, en Éducatif comme en Explo. Ce qui reste au démarrage (le chargement, l'estompage des
  étoiles, la condition « Explo seulement ») laisse une marge de **3 octets** au plafond, le 2026-10-13 : le prochain ajout au
  démarrage devra alléger ou relever le plafond par écrit. **Allégé le 2026-10-14** : les six
  sondes de débogage (`?debug-solar`, `-geo`, `-earth`, `-terminator`, `-surface`, `-meteo`),
  inertes sans leur drapeau mais importées statiquement, forment désormais un morceau
  `debugProbes` chargé seulement sous un drapeau `debug-…` ; la marge est remontée à
  **12 628 octets** (mesure de `pnpm budget:startup`).
- **Dans le repère de la vue, en km.** En coordonnées monde, la Terre est à 35 unités de
  l'origine pour un rayon de 0,0015 : en flottants 32 bits un fragment n'y est connu qu'à ~16 km
  près, plus que la hauteur d'échelle de l'air (8 km). Le centre du corps et la direction du
  Soleil sont donc passés dans le repère de la vue, calculés en double précision juste avant le
  rendu (`CelestialObject._bindSky`), et le bas de l'air est le NIVEAU DE LA MER sous la caméra
  (l'ellipsoïde dans sa direction) : à 46° N il est 3,6 km sous la sphère moyenne, et une caméra
  à 1 km du sol se serait trouvée « sous terre » pour le modèle.
- **Les étoiles s'effacent sous un ciel de jour.** Elles sont dessinées à un éclat d'affichage
  fixe, et restaient visibles sous un ciel bleu. `AnimationSystem` estompe le champ procédural et
  la Voie lactée du fond selon la luminance du ciel CALCULÉE au zénith de la caméra (un miroir JS
  du shader), rapportée au zénith de jour que le même modèle donne : visibles sous 10⁻⁵, effacées
  au-dessus de 10⁻³, des ordres de grandeur choisis (ciel de jour ~10⁴ cd/m², fin du crépuscule
  civil quelques cd/m²). Les marqueurs de la couche d'instrument (astéroïdes, sondes) restent : ils
  ne sont pas le ciel.

- **Le voile sur le sol : la perspective aérienne** (`components/celestial/aerialPerspective.ts`,
  dans le même morceau). Entre l'œil et un point du sol, l'air diffuse de la lumière vers l'œil et
  atténue celle du sol : `couleur = sol × transmittance + diffusé`, par la MÊME intégrale que le
  ciel (`SCATTER_GLSL`, partagée), arrêtée au point du sol. Par SOMMET (huit échantillons le long
  de la visée, quatre vers le Soleil), sur la radiance linéaire avant la courbe de tons, pour la
  sphère du corps et ses carreaux (ceux posés ensuite aussi : la fabrique du corps est enveloppée
  au chargement du ciel). La géométrie est posée par le SOL, dessiné avant la voûte, sinon le voile
  lirait l'image précédente. Vu au-dessus du Mont-Blanc à 50 km : Léman, Jura et Alpes bleuissant
  avec la distance jusqu'à un horizon fondu dans le ciel ; à 10 km, les crêtes lointaines en plans
  bleus ; à 8 000 km, un voile léger au bord du globe.

Mesuré sur captures, à exposition de jour : au-dessus du Mont-Blanc à 3 km, zénith (34, 61, 91),
mi-hauteur (62, 91, 113), horizon pâle (104, 118, 115), contre une forêt au soleil à (24, 31, 19) ;
au-dessus de l'Everest à 12 km, un ciel plus sombre (l'air est sous la caméra) ; au coucher
(30,5° N, 96° E, Soleil à 1,3°), une bande orangée vers le Soleil. Ce qui manquait alors, la
diffusion multiple, est ajoutée ci-dessous, et le voile sur les nuages après elle.

- **La diffusion multiple, par la table de Hillaire** (2026-10-14, `core/multipleScattering.ts`).
  La diffusion simple est juste en plein jour mais trop sombre au crépuscule, dans l'ombre de la
  planète et vers l'horizon, là où la lumière qui arrive à l'œil a été diffusée plusieurs fois.
  Méthode de S. Hillaire (EGSR 2020, § 5.5) : au-delà du premier ordre la diffusion est supposée
  ISOTROPE, donc sa contribution Ψ ne dépend que de l'altitude et de la hauteur du Soleil. Une
  table de 32 × 32, sol lambertien compris (albédo 0,1, `kGroundAlbedo` de `demo.cc`), est
  calculée une fois par modèle à l'approche (~50 ms sous Node, mesuré) et partagée par le ciel,
  la perspective aérienne et le miroir JS des étoiles. Le shader l'ajoute à chaque échantillon de
  la visée, multipliée par la diffusion locale et la transmittance vers l'œil, SANS ombre.
  **Les 64 directions de l'article ne suffisent pas ici** : confrontée à une référence calculée
  autrement (sphère entière, transmittance marchée vers le Soleil, convergée à 3 % près entre 32
  et 64 directions par côté), une case (8,4 km, Soleil à 16°) sortait 11 % trop basse, et c'est la
  résolution en HAUTEUR qui manquait : 8 azimuts × 16 cosinus tiennent 8 %. Une stratification
  séparée sous et sur l'horizon du point, essayée parce que le bord du disque du sol est une
  discontinuité, n'a rien gagné et a été retirée. La table est en flottants 32 bits lue texel par
  texel, l'interpolation écrite dans le GLSL : le filtrage linéaire d'une texture flottante n'est
  pas garanti sur mobile, et un demi-flottant aurait ramené le crépuscule profond à zéro (valeurs
  de 10⁻¹⁴ à 0,05) tout en tirant 1,4 ko de conversion dans le morceau de Three du démarrage.
  Mesuré au zénith, depuis le sol : +26 % avec le Soleil à 60°, +29 % sur l'horizon, +81 % à
  −4° ; à −8°, la diffusion simple y vaut exactement zéro (tout l'air au-dessus de la caméra, sur
  62 km, est dans l'ombre de la Terre) et seule la diffusion multiple éclaire encore le ciel du
  crépuscule (tenu par `multipleScattering.test.ts`). Vénus garde son halo : l'hypothèse isotrope ne vaut que pour une
  atmosphère optiquement MINCE.
- **Le voile sur les nuages** (2026-10-14, `AERIAL_VERTEX_MAIN_BELOW`). Les nuages sont
  transparents, dessinés après un sol déjà voilé ; en mélange alpha, `nuage × T + diffusé` y est
  EXACT, puisque la part du sol vue à travers le nuage porte déjà le diffusé du trajet entier.
  Mais leur coque est à 1,01 rayon (64 km), un écart contre le z-fighting et non une altitude :
  presque tout l'air est dessous, et un voile arrêté à la coque ne changeait rien (1 à 2 niveaux
  sur 255 vu de 4 235 km, mesuré). L'image ne dit pas la hauteur d'un nuage, donc le segment
  s'arrête au niveau de la mer à la verticale du sommet : une BORNE, juste pour un brouillard, un
  peu forte pour un cirrus. Mesuré au même point de vue : les nuages bleuissent vers le limbe
  comme le sol sous eux, sans liseré. Le matériau du modèle de nuages (`toneMapped: false`)
  n'est pas voilé, et c'est une raison : il écrit des couleurs d'affichage, et le voile est une
  radiance linéaire, que la courbe de tons n'y traiterait pas.

**Précompilation de la perspective aérienne (GAL-RENDER-001C).** Poser la perspective sur le sol et les
nuages fait changer leur clé de programme : à la première approche en Explo, deux à trois programmes
de plus s'éditent sur le fil principal. `components/celestial/aerialPrecompile.ts` les compile avant
`attachSky`, par `compileAsync`, sur des COPIES de matériaux (sans sérialiser `userData`) rangées dans
une scène à part ; les lumières sont celles de la vraie scène et la cible de rendu est celle du
compositeur, parce que la correction des tons et l'espace couleur de la clé en dépendent. Les copies
tiennent le programme dans le cache du moteur : `CelestialObject` les libère après trois images
visibles avec la perspective posée, à l'échec ou à la libération du corps. Sans `compileAsync`, en
session XR, sans contexte de rendu ou si la compilation échoue (délai borné), le ciel est posé comme
avant. La couche nuages garde une `alphaMap` blanche 1 × 1 partagée (`neutralAlphaMap.ts`) au lieu de
la retirer, pour que la variante statique et la variante observée soient le même programme. Les
mesures et leurs limites sont dans le rapport du lot, pas ici.

### ETOPO 15″ sur les grands reliefs : des crêtes nettes là où elles se voient (lot 48, pas 8)

Relevée vers l'horizon (pas 5), la descente montrait à 3 km du Mont-Blanc des crêtes rondes et
molles : ETOPO 2022 à 60″ met un échantillon tous les 1,8 km. ETOPO publie aussi 15″ (463 m), en
288 tuiles de 15° x 15° (surface et géoïde, ~28 Mo chacune).

- **Pourquoi pas le globe d'un coup.** La règle de l'eau (`scripts/earth-water-level.mjs`) tient
  le globe en mémoire : 155 millions de cellules à 60″, déjà au bord des tableaux de JavaScript ;
  à 15″ ce serait 3,7 milliards. Le global demande de la refaire tuile par tuile. Décision de
  l'utilisateur (2026-10-13) : les grands reliefs d'abord.
- **Où, sans liste écrite à la main.** `bakeFine` (`scripts/bake-surface-height-tiles.mjs`) mesure
  sur le socle lu le relief des TERRES (max − min des cellules au-dessus de 0 m, avant conversion en
  rayons, par quart de degré) dans chaque boîte de niveau `boxLevel`, et cuit au niveau fin les
  boîtes au-delà de `minReliefMetres` (4 000 m), ENTIÈREMENT : le moteur ne prend une tuile de
  hauteurs que dans une emprise qui contient la tuile d'imagerie, donc aucune ne manque. Ce seuil
  sépare les grands reliefs mesurés (Himalaya et Karakoram jusqu'à 7 711 m de relief, Pamir, Tian
  Shan, Andes, Alaska, Afrique de l'Est, Caucase, Elbourz, Nouvelle-Guinée, volcans du Mexique,
  Hawaï, Antarctique, les Alpes à 4 105 m) ; un seuil plus bas étendra la couverture (fait, voir
  ci-dessous : les chiffres qui suivent sont ceux du seuil de 4 000 m, SUPERSEDED le 2026-10-14). Grille de
  Sentinel-2 : 70 boîtes de niveau 5 cuites au niveau 7 (1 120 tuiles, 611 m par échantillon) ;
  grille de GIBS : 81 boîtes de niveau 6 cuites au niveau 8 (1 296 tuiles, 15,8″).
- **Le seuil abaissé à 2 000 m, sur mesure (2026-10-14).** Avant de cuire, deux mesures. Le
  COÛT par seuil (boîtes, tuiles de 132 130 octets, paires sources de 15° à télécharger, ~44 Mo la
  paire) : à 2 000 m, 363 boîtes et 767 Mo sur la grille de Sentinel-2, 437 boîtes et 924 Mo sur
  celle de GIBS, 97 paires de plus ; le global (toute boîte avec des terres) ferait 2,55 et 3,7 Go.
  Et le GAIN : l'écart RMS sur les terres entre 15″ et le 60″ interpolé, par boîte, sur les 214
  boîtes entièrement couvertes par les paires déjà téléchargées. Il vaut 54 m (médiane) au-dessus
  de 4 000 m de relief, 38 à 42 m entre 2 000 et 4 000, 16 m entre 1 500 et 2 000, 5 à 9 m en
  dessous : le gain plafonne vers 2 000 m, et sous ce seuil 15″ ne dessine guère plus qu'une
  dizaine de mètres sur des échantillons de 463 m. Décision de l'utilisateur : 2 000 m.
- **Le global n'est PAS cuit, et c'est une mesure défavorable, pas un oubli (2026-10-14).** Sous
  2 000 m de relief, 15″ n'ajoute que 5 à 16 m RMS au 60″ interpolé (mesuré ci-dessus), soit moins
  que l'altitude d'un immeuble, sur des échantillons de 463 m, et la caméra ne descend pas sous
  le kilomètre. Le prix : des tuiles fines de 2,55 et 3,7 Go selon la grille au lieu de 767 et
  924 Mo au seuil de 2 000 m (Sentinel-2, puis GIBS ; mesuré ci-dessus), et réécrire la règle de
  l'eau tuile par tuile, puisqu'elle tient le globe en mémoire (3,7 milliards de cellules à 15″). **Ce qui
  rouvrirait la question** : une descente plus basse que le kilomètre, où une dizaine de mètres
  se verrait, ou un relief de plaine VU faux sur une capture (une falaise, une vallée encaissée
  sous 2 000 m de relief) ; on abaisserait alors le seuil sur mesure, comme au 2026-10-14, plutôt
  que de tout cuire.
  `src/config/surfaceHeights.test.ts` exige que la plus faible boîte cuite tombe juste au-dessus
  du seuil de la recette (un manifeste cuit à l'ancien seuil y échoue à 4 014 m), et un témoin aux
  Pyrénées (Aneto) tient une boîte gagnée par ce seuil. Cuisson mesurée : grille de Sentinel-2,
  363 boîtes, 5 808 tuiles fines, 16 048 tuiles et 2 120,4 Mo en tout ; grille de GIBS, 435
  boîtes, 6 960 tuiles fines, 11 210 tuiles et 1 481,2 Mo. Le manifeste arrondit le relief au
  mètre, donc la plus faible boîte s'y lit 2 000 sur les deux grilles.
- **La même conversion que le socle.** Surface et géoïde à 15″ ont le registre du socle (surface au
  coin, géoïde au centre, mêmes centres, lu par `geoTiffGrid` avec l'emprise ANNONCÉE par le nom de
  la tuile, refusée sinon) ; rayon = ellipsoïde rendu + géoïde + hauteur. L'eau n'est pas
  recalculée : là où le masque dit « eau », c'est la valeur du socle, déjà ramenée à son niveau.
- **Mesuré.** Le sommet de la tuile témoin de l'Everest passe de 7 856 m (60″) à 8 461 m (15″) au
  -dessus de l'ellipsoïde rendu, à 27,988° N, là où il est ; il reste sous sa hauteur
  ellipsoïdale (~8 820 m), la cellule de 15″ moyennant 463 m. Tenu par
  `src/config/surfaceHeights.test.ts`. Vu à 1,5 km au-dessus de Chamonix : arêtes et aiguilles là
  où le 60″ dessinait des dômes.
- **Servi** par le service de données de la VM, comme le socle (`assets/height-tiles/earth*/<hachage>/`,
  2 120,4 Mo pour la grille de Sentinel-2, 1 481,2 Mo pour celle de GIBS au seuil de 2 000 m ; 1,5 Go
  et 733 Mo au seuil de 4 000 m, SUPERSEDED le 2026-10-14), téléversé AVANT le manifeste.

### GLO-30 à 5″ sur les mêmes reliefs : les montagnes à 150 m (lot 53, pas 3)

Sous l'imagerie de Sentinel-2 (10 m par pixel), le relief d'ETOPO 15″ (~460 m) rendait les Alpes
en collines molles. Le **Copernicus DEM GLO-30** (1″, ~30 m, altitudes EGM2008 comme ETOPO) le
remplace aux deux niveaux les plus fins de la grille de Sentinel-2 (8 et 9), sur les MÊMES boîtes
de montagne que l'étage ETOPO 15″ (relief des terres > 2 000 m), ETOPO restant en dessous.

- **Pas de CORS chez la source** : GLO-30 se cuit hors ligne, comme ETOPO. Son tirage est SÉPARÉ
  de la cuisson et REPRENABLE (`pnpm surface:glo30`, `scripts/pull-glo30.mjs`), parce qu'il pèse
  30 à 45 Mo par degré carré en montagne : chaque degré est lu (lecteur de COG flottant sans
  dépendance, `scripts/cog-reader.mjs`), réduit à **5″ par moyenne de surface**, rangé en entiers
  16 bits, puis l'original est jeté. La liste des degrés se DÉRIVE du manifeste livré ; un degré
  tout en mer n'existe pas dans GLO-30 et il est noté (`absent.json`), pas réessayé.
- **5″ et non 1″, mesuré** sur trois degrés témoins : 10 à 13 m RMS de perte contre 1″ (47 à 62 m
  pour les ~20″ d'ETOPO 15″ ainsi rééchantillonné), pour ~12 Go de tuiles au lieu de ~196, quand la
  VM avait 115 Go libres. Le moteur n'emploie une tuile de hauteurs que jusqu'au niveau de
  l'imagerie : la grille de GIBS (imagerie jusqu'au niveau 8, 500 m) n'en tirerait rien, d'où
  Sentinel-2 seulement.
- **Ce qui a été cuit** (2026-10-17) : 12 412 degrés tirés, 2 405 absents ; 3,99 milliards
  d'échantillons de terre lus dans GLO-30, 4,05 % retombés sur ETOPO ; 132 208 tuiles, 17,5 Go,
  envoyées au service de données AVANT la fusion du manifeste qui les nomme. Le niveau 9 donne
  153 m par échantillon.
- **Licence lue à la source** (page COP-DEM du Copernicus Data Space, 2026-10-16) : libre pour le
  grand public, sous réserve de la mention de la donnée modifiée. La fiche du relief la porte
  (`rights: "notice"`, fournisseur Copernicus), le schéma l'exige (`provider` nommant « all rights
  reserved » quand `rights` vaut `notice`), et le bandeau du relief l'affiche.

Gardes : `src/config/glo30Pull.test.ts` (lecteur de COG sur un fichier synthétique compressé avec
prédicteur flottant, réduction par moyenne de surface, plan dérivé du manifeste).

## L'échelle de résolutions d'une texture : jusqu'où on livre, et pourquoi (lot 16)

« Chaque corps a tout ce qu'ont les autres » (règle de parité de l'utilisateur) ne veut **pas**
dire « agrandir jusqu'à 8k ». Livrer des octets qui ne montrent rien coûte au visiteur sans rien
lui apprendre. Une texture livre donc les paliers 1k, 2k, 4k, 8k jusqu'à son **plafond**, qui est
le plus bas de deux plafonds mesurés, tous deux nécessaires.

- **Plafond de provenance.** On ne livre jamais plus large que la source réellement importée,
  dont la largeur est **lue à son étiquette** (`LINE_SAMPLES` d'une étiquette PDS3, `Samples` d'un
  cube ISIS, ou les dimensions du fichier publié), jamais déduite d'un « m/pixel » ni du nom du
  produit. Elle vit dans `review.sourcePixelWidth` de la fiche du produit. `scripts/import-textures.mjs`
  refuse déjà tout agrandissement : le plafond est donc tenu à l'import, et la fiche le publie.
- **Plancher de détail.** Un palier au-dessus de 1k ne se livre que s'il porte du détail que le
  palier du dessous ne porte pas : la variance (pondérée par cos(latitude), parce qu'une
  équirectangulaire sur-échantillonne les pôles) de l'écart entre le fichier et son propre
  aller-retour en demi-résolution doit valoir au moins **0,25 %** de sa variance totale.

Les deux sont nécessaires, et c'est le point le moins évident du lot : **une source large n'est
pas une source fine.** La mosaïque Voyager 2 de Triton fait 14 138 px, donc le plafond de
provenance autorise le 8k — mais ce 8k n'ajoute que 0,15 % de variance, et il est indistinguable à
l'œil de son 4k agrandi. Le fichier n'est pourtant pas un agrandissement : le réimporter depuis la
mosaïque publiée reproduit le fichier livré **octet pour octet**. C'est la SOURCE qui est lisse
(imagerie Voyager, et un remplissage synthétique pour les zones jamais imagées).

Le plancher est une **politique**, pas une grandeur physique, comme
`SMALL_BODY_SNAPSHOT_MAX_AGE_DAYS`. Il est posé dans un écart mesuré, puis **regardé à l'écran**
au rapport 1:1 : Triton 8k (0,15 %), Saturne 2k (0,15 %) et Uranus 2k (0,04 %) sont
indistinguables de leur palier du dessous agrandi ; Triton 4k (0,31 %) est déjà plus net et
Triton 2k (0,44 %) nettement. 0,25 % tombe dans le facteur deux qui sépare les deux groupes.

**Une texture sans source mesurée** (surface illustrative, générée par
`scripts/generate-procedural-textures.mjs`) s'arrête à **2k, déclaré** : ses pixels sont inventés,
il n'y a rien à résoudre, et le plancher de détail ne sait pas l'arbitrer puisqu'un bruit
procédural est haute fréquence par construction : les 24 surfaces illustratives du dépôt
mesurent de 3,2 % à 62,2 % à leur palier 2k, quand Mars, vraie mosaïque, en mesure 2,1 %.

**L'échelle est contiguë et commence toujours à 1k.** Le LOD descend de palier en palier : un trou
au milieu lui ferait demander un fichier absent. Et 1k est le niveau de démarrage — vingt et un
corps n'en avaient aucun avant le lot 16 et chargeaient donc leur 2k à toute distance.

### Qui détient quoi

|                                              |                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------- |
| La règle                                     | `src/core/textureLadder.ts` (pur, testé)                                     |
| Le relevé mesuré, palier par palier          | `src/config/textureLadder.json`, écrit par `pnpm textures:ladder --write`    |
| La largeur de la source, lue à son étiquette | `review.sourcePixelWidth` des fiches `src/registry/products/textures/*.json` |
| L'échelle déclarée au catalogue              | `textureResolutions` (fiches d'entité), `surfaceResolutions` (petits corps)  |
| La confrontation des quatre                  | `src/config/textureLadder.test.ts`                                           |

Le relevé est **volontairement hors de `pnpm verify`** : il décode les 172 JPEG livrés, dont 23 jeux montant à 8k,
ce qui dure des minutes. La porte rapide est le test, qui lit le relevé committé, relit les
dimensions dans l'en-tête SOF de chaque JPEG (quelques kilo-octets, pas un décodage) et vérifie que
les poids relevés sont ceux des fichiers sur disque. Un fichier ajouté, retiré ou redimensionné
sans relancer `pnpm textures:ladder --write` fait rougir la porte.

## La luminosité d'une surface suit son albédo publié (2026-10-07)

**Le défaut.** Deux conventions cohabitaient, et l'ordre des corps à l'écran était faux. Les
mosaïques importées gardaient la luminosité choisie par leur éditeur ; les cartes fabriquées et les
couleurs cuites suivaient `scripts/display-albedo.mjs` (2,6 de luminance par unité d'albédo, réglé
sur la Lune). Mesuré sur les textures livrées : Encelade (albédo 1,0) à une luminance linéaire
moyenne de 0,14, Dioné (0,7) à 0,22, Miranda (0,32) à 0,83. Encelade paraissait six fois plus
sombre que Miranda, l'inverse de la réalité.

**La règle** (`src/core/displayAlbedo.ts`, seul propriétaire) : la luminance linéaire moyenne
affichée d'une surface vaut **0,5 × son albédo géométrique publié**. Elle s'applique au RENDU, par
un gain sur la couleur du matériau, et non aux fichiers : rien n'est réencodé, et un gain supérieur
à 1 ne s'écrête pas sur 8 bits (la compression ACES s'en charge). 0,5 est le plus grand facteur qui
laisse Encelade sous 5 % de valeurs saturées sur sa propre texture (4,4 % ; 14 % à 0,7, 45 % à 1,0).
Le gain vaut `0,5 × albédo / luminance moyenne mesurée de la texture` (pondérée cos latitude, ou
uniforme sur un atlas), et `0,5 / 2,6` pour un modèle à couleur cuite.

- **Les données.** Le relevé des faits lit l'albédo géométrique (fiches de satellites du NSSDCA,
  fiches de corps, SBDB) et la pression de surface des fiches de corps ; `pnpm textures:albedo`
  (`scripts/measure-display-albedo.mjs`) écrit `src/config/displayAlbedo.json`, dont l'application
  n'importe que la carte `gains` (import nommé, les lignes détaillées restent hors du bundle).
  `src/config/displayAlbedo.test.ts` confronte chaque ligne au relevé, à la texture remesurée et à
  la règle ; falsifié (un gain modifié, la constante changée).
- **Publiée sur `/methodology`** (section `brightness`, `src/seo/brightnessSection.ts`), dans les
  quatre langues, LUE dans la même table au build : le facteur, une ligne par corps qui suit la
  règle (albédo exact, source, gain), et les corps hors règle rangés sous leur raison. Une raison
  est un CODE de la table (`exclusion`, liste fermée `DISPLAY_ALBEDO_EXCLUSIONS` de
  `core/displayAlbedo.ts`), traduit par la page ; un code inconnu, une règle inconnue ou une source
  d'albédo sans nom publiable font échouer le build. Garde : `src/seo/docPages.test.ts`, falsifiée
  (une ligne retirée, un gain remplacé, une raison omise).
- **Un seul endroit dans la scène** : `createSurfaceLayerMaterial`, que partagent la sphère, les
  carreaux d'imagerie streamée et le modèle drapé ; plus le matériau d'un modèle à couleur cuite.
  Les vignettes de partage appliquent le même gain (`withDisplayGain`) ; sans compression des
  hautes lumières, elles écrêtent au-delà de 1.
- **Hors de la règle, chacun avec sa raison écrite dans la table** :
  - les corps dont le disque vu est une ATMOSPHÈRE : le catalogue en déclare une (Terre, Vénus),
    la fiche du NSSDCA publie une pression de surface d'au moins 1 mbar (Mars 6,36 mb, les
    géantes « >>1000 bars » ; Pluton, ~13 µbar, et Mercure suivent la règle), ou une citation
    vérifiée par le relevé le dit (Titan, NASA Science). Leur albédo est celui du disque entier,
    nuages et brumes compris, pas celui de la surface que porte la texture ;
  - **Japet** : le NSSDCA publie « 0.05 / 0.5 » et NASA Science « 0.03-0.05 » contre « 0.5-0.6 »
    selon la face. Aucun nombre ne le décrit. **Mesuré le 2026-10-07** (`faceContrast` de
    `core/displayAlbedo.ts` : luminance linéaire moyenne de la fenêtre de 60° de longitude la plus
    claire sur la plus sombre, ±40° de latitude) : la carte livrée (USGS, 803 m) porte **1,99**
    pour un rapport publié de 10. Le générateur écrit les deux albédos et ce contraste dans la
    table, `displayAlbedo.test.ts` le remesure et ÉCHOUE si une carte livrée dépasse la moitié du
    rapport publié (Japet devrait alors rejoindre la règle), et `/methodology` publie les deux
    nombres. **La seule autre carte globale trouvée**, la mosaïque couleur de Schenk (PIA18436,
    2014, 400 m), mesure **29,7** par la même méthode : au-delà de ce que publient les sources
    (10 à 20), et sa légende déclare des couleurs « enhanced » sans rien dire de l'albédo. Elle
    n'est donc pas une carte radiométrique, et le reste est écrit en ces termes sur la page
    (« aucune carte globale trouvée à ce jour ») ;
  - un corps sans albédo dans les sources du relevé (code `noAlbedo`) garderait la luminosité de
    sa source. **Il n'y en a plus depuis le 2026-10-07** : les quatorze qui manquaient ont chacun
    une source primaire LUE. Charon et les quatre petites lunes de Pluton par la fiche de Pluton
    du NSSDCA (libellé « Geometric Albedo » de Charon, tableau « Other Moons of Pluto », section
    `nssdca.plutoSmallMoons` du relevé, en-tête confronté) ; les planètes naines, Itokawa et 67P
    par une déclaration `albedoOf` d'un article du relevé, dont la citation doit être l'une des
    citations VÉRIFIÉES dans le texte publié et contenir le nombre (tel quel ou en pour cent),
    sinon le relevé échoue (falsifié). Quatre réserves écrites à côté de leur citation dans
    `scripts/snapshot-fact-sources.mjs` : Makemake (Brown 2013 dit « albedo », géométrique par
    construction), Orcus (albédo du SYSTÈME avec Vanth, que Spitzer ne sépare pas), Éris (la
    valeur de Sicardy et al. 2011 est une formule absente du texte servi par Nature, lue chez
    Santos-Sanz et al. 2012 qui la leur créditent), 67P (OSIRIS à 649 nm, pas en bande V).
- **Ce que la règle ne corrige pas** : le CONTRASTE interne d'une mosaïque retouchée par son
  éditeur. Un gain unique cale la moyenne et l'ordre des corps, pas l'écart entre deux régions.
- **Mesuré avant de livrer**, même build, textures substituées par interception réseau : la Lune
  pleine passe d'environ 155 à 60 sur 255 au centre du disque, sombre mais lisible ; Encelade d'une
  médiane de 78 à 150.
- **L'éclipse totale de Lune, rattrapée par la CI.** La Lune cinq fois plus sombre rendait son
  disque totalement éclipsé NOIR (garde `e2e/eclipseLanding.spec.ts`, rouge/bleu 1,03 pour un seuil
  de 2,5) : la lumière réfractée, 0,10 du limbe éclairé, est déjà au bord de sa borne mesurée
  (≤ 0,15) et ne pouvait pas compenser. Choix de l'utilisateur : adapter la POSE, comme sur une
  photographie de totalité. `refractedShadowExposure` (`core/eclipse.ts`) multiplie l'éclairage du
  seul corps que la caméra SUIT par l'inverse du niveau de son ombre réfractée, plafonné à 10 :
  limbe et ombre ensemble, donc leur rapport tient ; une ombre neutre (la Lune sur la Terre) n'est
  pas compensée. Une exposition GLOBALE a été essayée d'abord et écartée, mesure à l'appui : le
  disque était bien cuivré, mais la Voie lactée s'éclaircissait aussi et la garde lisait un fond
  bleuté (1,06). Falsifié : sans compensation, 1,03.
  Deux runs de CI l'ont ensuite fait échouer au premier essai, à la même valeur (1,357 puis 1,356,
  sur deux processeurs différents) : un état reproductible, pas un aléa. La cause était plus
  ancienne que la règle : un carreau d'imagerie streamée (LROC) recevait l'atténuation de la sphère
  mais PAS sa teinte cuivrée ni la source de son ombre, et un carreau créé entre deux passes
  d'éclairage (une image sur six) restait en plein jour. Presque noirs dans l'ombre, ces carreaux ne
  se voyaient pas ; compensés, ils sont apparus gris. Corrigé dans `CelestialObject`
  (`_syncOverlayEclipse`), tenu par `src/components/celestial/overlayEclipse.test.ts`, sans
  réseau, falsifié. Et la passe d'éclairage est forcée quand le corps suivi change.

## L'éclairage s'adapte au corps suivi (2026-10-09, ligne 45.7)

**Le défaut.** En Explo, Cérès suivie était presque noire : à 2,77 UA elle reçoit 13 % de
l'éclairement terrestre, son albédo est de 0,09, et la compression ACES écrase les basses lumières
bien plus que linéairement. Mesuré dans un vrai navigateur (date fixée au 2026-10-09, disque cadré
au même rayon apparent) : luminance moyenne du disque **2 sur 255**, 99ᵉ centile 24. Une
adaptation existait, dans `CameraSystem` : l'exposition du rendu multipliée par 1/√éclairement,
bornée à [0,65 ; 4]. Elle avait deux défauts mesurés en plus de sa faiblesse : calculée sur la
position du corps AU CLIC, elle lisait au démarrage en Explo des positions encore comprimées
(Cérès posée ×1,66 au lieu de ×2,77, Mars ×1,23 au lieu de ×1,52), et chaque changement de mode
la remettait à l'exposition de base sans la recalculer.

**La règle** (choix de l'utilisateur : adapter au corps suivi). `subjectLightAdaptation`
(`core/eclipse.ts`) rend 1/éclairement à la distance du corps suivi, et `AnimationSystem` en
multiplie l'éclairage de TOUS les corps à chaque passe Explo : le corps suivi est éclairé comme à
1 UA, comme une caméra qui pose pour la lumière qui tombe sur son sujet. Ce qui reste visible est
donc l'ALBÉDO, que la règle du § précédent rend fidèle. La position du sujet est lue à chaque
passe, dans l'instantané de la passe pour un corps, dans le groupe que suit la caméra pour une
sonde ou un objet interstellaire (`CameraSystem.getTargetWorldPosition`). Rien ne change sans
corps suivi, ni le Soleil suivi, ni en Éducatif, où l'éclairage est déjà uniforme.

**Pourquoi l'éclairage et non l'exposition.** Ce dépôt avait déjà mesuré, pour l'éclipse de Lune,
qu'une exposition globale éclaircit aussi la Voie lactée (§ précédent). Mesuré de nouveau ici sur
`main` : Saturne suivie était posée ×3,09, et le ciel comme les anneaux s'en trouvaient éclaircis,
pendant que le disque restait sombre (moyenne 30 sur 255). En passant par l'éclairage, le ciel, le
Soleil et les lignes d'orbite, qui ne reçoivent pas de lumière, ne bougent plus ; les rapports
entre corps d'un même champ (Saturne et ses lunes) sont gardés, le facteur étant commun. Le
curseur de luminosité porte désormais SEUL l'exposition du rendu, et la caméra n'y écrit plus.
Conséquence visible et assumée : les anneaux de Saturne, que l'exposition ×3 éclaircissait, se
lisent sombres fin 2026, le Soleil les éclairant presque par la tranche.

**Mesuré après** (même protocole, médiane de la partie ÉCLAIRÉE du disque, qui ne dépend pas de la
phase sous laquelle on le voit) : Cérès 34, les troyens Patrocle 36 et Eurybate 39, la Lune 47,
Mercure 48, Vesta 102 ; moyennes du disque Pluton 142, Encelade 138, Saturne 144 (30 avant).
L'ordre suit l'albédo publié, et aucun corps n'est noir. Gardes : `core/eclipse.test.ts` (la règle)
et `components/systems/AnimationSystem.test.ts` (la passe : Cérès suivie éclairée à 1, rapport
Mars/Cérès inchangé, sonde suivie par sa position), falsifiée en retirant le facteur de la passe.

## La caméra garde la face du corps suivi à travers un saut (2026-10-09, ligne 45.9)

**Le défaut.** L'approche d'un corps vise sa face éclairée (`CameraSystem._approachDirection`,
vue 3/4 à environ 35° de phase), puis le suivi garde l'offset caméra → corps FIXE dans le repère
du monde. Pendant que le temps s'écoule, c'est voulu : la caméra reste inertielle. Mais un corps
qui SAUTE le long de son orbite emporte sa face éclairée hors du champ. Mesuré sur un lien
`?body=…&mode=explo` (date fixée, sonde `?debug-eclipse`) : le lien sélectionnait le corps AVANT
le premier calcul des positions, quand chaque corps attend encore sur l'axe +X à sa distance de
catalogue (Mars à (43, 0, 0), azimut exactement 0). L'approche visait donc un Soleil au mauvais
endroit, et le corps rejoignait ensuite sa vraie longitude. Phase à l'arrivée : Cérès 113°, Mars
117°, contre 37° pour les mêmes corps cliqués après le démarrage ; la Lune et Vesta, proches de
l'azimut 0 ce jour-là, 48°. Un lien daté (saut qui attend ses octets) fait pareil : la Terre du
1er mars 1990 s'ouvrait à 158°, 4 % de son disque éclairé.

**La règle.** `OrbitalMechanics.onPositionsJumped` prévient après chaque recalcul À FROID des
positions (le premier, un saut de date, un changement de mode), positions déjà écrites ; jamais
pour l'écoulement continu, même rapide. `CameraSystem.realignAfterPositionJump` tourne alors
l'offset de la rotation qui mène l'ancienne direction corps → Soleil à la nouvelle, ce qui garde
la phase et la distance ; si le saut tombe pendant un vol, il relance l'approche, qui vise alors
le vrai Soleil. La direction de référence est relevée à la sélection et à chaque image de suivi.
Rien pour le Soleil suivi, une session XR ou un suivi suspendu par un changement de mode. Un
changement de mode est radial pour un corps héliocentrique : la rotation y est nulle.

**Conséquence assumée** : un saut de date fait par le visiteur pendant qu'il suit un corps garde
aussi la face qu'il regardait, au lieu de le laisser devant la face nuit six mois plus tard.

**Mesuré après** (démarrage par lien, même protocole) : Cérès 37°, Mars 37°, la Lune 34°, Vesta
33°, Orcus 31°, Patrocle 50° ; lien de 1990, part éclairée du disque : Terre 4 % → 84 %, Cérès
10 % → 75 %, Mars 64 % → 90 %. Gardes : `core/OrbitalMechanics.test.ts` (le signal tombe au
premier calcul et après un saut, jamais pour l'écoulement continu),
`components/systems/CameraSystem.test.ts` (phase gardée après un saut, témoin à 113° sans le
recalage ; vol relancé) et `e2e/explo.spec.ts` (« lands on the day side », Terre 1990 et Cérès),
chacune falsifiée : sans le câblage de `SolarSystemApp`, la garde e2e lit 157,7° et 113,3°.

## L'orientation en longitude d'une texture (2026-10-04)

**Le contrat.** Toute carte livrée a la longitude 0 au CENTRE et l'Est vers la droite : c'est ce
que supposent le drapé d'un modèle (`core/modelUv.ts`, u = 0,5 + atan2(−z, x) / 2π) et la sphère
(`SphereGeometry` met u = 0,5 sur +X), et c'est le cadrage des tuiles Trek, déclarées de −180 à
+180. Une source centrée sur 180° se ROULE d'une demi-largeur à l'import :
`centerLongitude: 180` dans l'entrée de `scripts/import-textures.mjs`, valeur lue dans l'étiquette
de la source et jamais devinée.

**Ce qui l'a imposé.** L'import gardait le cadrage de la source. Sept corps ont donc été livrés
tournés d'un demi-tour : Bennu (étiquette ISIS `CenterLongitude = 180.0`, pic de recalage sur le
modèle à 179°), Cérès, Pluton (son cœur du côté de Charon), Europe, Ganymède, Callisto et Titan.
Chacun a au moins deux preuves indépendantes : l'étiquette, un repère du gazetteer de l'UAI, les
tuiles Trek (corrélation 0,90 à 0,95 après correction), ou le modèle drapé. Bennu a été réimporté
depuis sa source ; les six autres ont été roulés sur leurs paliers livrés (une passe JPEG de plus,
qualité 88, comme l'import), leurs sources pesant plusieurs Go.

**Trois pièges mesurés en route.** L'étiquette ne prédit pas seule : Rhéa est étiquetée
« centre 180 » à l'USGS et sa carte livrée est juste (corrélation 0,999 avec la mosaïque Cassini
du PDS), sa source ayant été recadrée ailleurs. Trek peut déclarer −180..180 et servir autre chose :
sa couche ISS de Titan met Menrva à +180°. Et une mosaïque de référence peut porter son propre
méridien origine : la carte NEAR de 2001 d'Éros est décalée d'environ 78° sur le gazetteer.
**Seule une mesure sur un repère nommé tranche.**

**La garde** est `src/config/textureOrientation.test.ts`, dans `pnpm verify` : des témoins
nommés (un repère nettement clair ou sombre contre le même parallèle à 180°, coordonnées lues au
gazetteer livré) et, pour les corps drapés où il est net, le recalage pente du modèle / variance
de la carte, dont le pic doit tomber à moins de 5° de 0 et sans miroir. Elle a été falsifiée sur
les cartes d'avant la correction : exactement les sept corps rougissent, les autres restent verts.
Les corps sans témoin assez contrasté (Encelade, Dioné, Téthys, Io, Triton, Charon, Déimos,
Mercure) ont été vérifiés le même jour contre une référence indépendante quand elle existait (tuiles
Trek, mosaïques Cassini du PDS), ou sur un repère à l'œil seulement (Io, Triton, Charon, Déimos).

### Les petits corps modélisés : une carte drapée seulement si les DEUX repères concordent (2026-10-04)

Quinze corps portaient un modèle de forme sans texture, peints à leur albédo. Draper une carte
suppose que la carte ET le modèle soient dans le même repère, et c'est la condition qui a trié :

| Corps    | Carte                                                                                              | Carte contre l'UAI                                                                                                                                                              | Modèle contre l'UAI ou contre la carte                                                                                                                                                      | Décision                                                               |
| -------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Éros     | albédos NEAR MSI de Golish et al. (2023), 760/550/450 nm, composés en couleur                      | Psyche à sa longitude, Himeros à son antipode                                                                                                                                   | 25 des 33 grands cratères nommés sont des creux du modèle à 0°, 17 au mieux autrement                                                                                                       | **drapée**                                                             |
| Itokawa  | photomosaïque AMICA de Stooke (PDS)                                                                | grille de la carte (0 aux bords)                                                                                                                                                | recalage sur le modèle : pic à 1°, sans miroir                                                                                                                                              | **drapée**                                                             |
| Ida      | photomosaïque Galileo de Stooke et Nyrtsov (30 % imagé), projetée sur le modèle de Thomas          | 92 % des noms sur des pixels imagés, Afon au méridien                                                                                                                           | modèle en longitudes Est (étiquette `243ida.lbl`), repère de Davies et al. 1996 ; recalage par l'ombrage : pic à 0°, sans miroir ni pôle retourné                                           | **drapée** (2026-10-05)                                                |
| Gaspra   | photomosaïque Galileo de Stooke (35 % imagé), contrôle de position de Thomas                       | 91 % des noms sur des pixels imagés                                                                                                                                             | modèle de Thomas laissé dans le repère de son pôle mesuré (il était tourné dans ses axes principaux, pôle déplacé de 11°) ; recalage par l'ombrage : pic à 0°, sans miroir ni pôle retourné | **drapée** (2026-10-05), **couleur moyenne mesurée** (ci-dessous)      |
| Ryugu    | carte d'albédo à 550 nm FABRIQUÉE depuis les cubes ONC recalés (aucune n'est publiée comme donnée) | plans de latitude et longitude de l'ONC : direction de visée résolue par image, résidu d'émission médian 9,4° (7,7 à 10,9), contre 17 à 18° décalée de 90° ou 180° ou en miroir | 6 des 7 cratères nommés sont des creux du modèle de Watanabe à 0°, 1 à 3 décalés, 2 en miroir                                                                                               | **drapée** (2026-10-05), **albédo seul, couleur moyenne** (ci-dessous) |
| Mathilde | photomosaïque NEAR de Stooke et Pfau (20 % imagé), grille sans étiquettes                          | 83 % des noms sur des pixels imagés                                                                                                                                             | le recalage par l'ombrage ne s'y distingue pas du hasard (R² 0,30 à 0°, jusqu'à 0,42 ailleurs, autant qu'un couple de deux corps différents)                                                | en attente : aucune mesure ne prouve le repère de la carte             |

**Le recalage par l'ombrage (2026-10-05)**, parce que ni les cratères ni la pente n'ont tranché pour
ces trois corps. Le test des creux (le centre d'un cratère nommé plus bas que son pourtour) ne
discrimine pas sur une grille de 2° : Gaspra 13 cratères sur 26 à 0°, jusqu'à 20 ailleurs sans aucun pic, et le
témoin Déimos n'en a que deux de mesurables. La pente contre la variance de la carte, qui a recalé
Itokawa, change de vainqueur selon le seuil du masque. Dans une photomosaïque OMBRÉE, en revanche,
la luminosité d'une région vue sous un même Soleil suit l'orientation des facettes : on ajuste
luminosité ≈ a + b·n par moindres carrés (n normale du modèle, b direction du Soleil fois
l'albédo), et l'on compare le R² sur 720 repères candidats (décalage de longitude, miroir, pôle
retourné). Le niveau du hasard se mesure en posant la carte d'un corps sur le modèle d'un AUTRE :
0,41 à 0,47. Gaspra (0,53) et Ida (0,48) culminent exactement à l'identité, avec une pente
régulière (0,27 à 30°) ; un ombrage lambertien (max(0, n·s), Soleil cherché) rend la même
réponse. Les cartes aplanies (Itokawa, Éros, Vesta, Mimas, Phobos) n'ont pas d'ombrage, et la
mesure n'y dit rien (R² autour de 0,1 partout) : elle ne remplace pas les autres. Elle est tenue
sur les fichiers LIVRÉS par `src/config/textureOrientation.test.ts`, qui échantillonne l'intérieur
des triangles (un sommet par cellule ne suffit pas à un modèle décimé) ; falsifiée par une texture
roulée d'un demi-tour, une texture en miroir, et l'ancien Gaspra tourné dans ses axes principaux
(pic à 248°). Le test des creux qui tenait Ida en attente le 2026-10-04 (11 à 14 cratères sur 21 quelle que
soit l'orientation) était donc une mesure sans pouvoir de décision, pas un désaccord.

**La couleur de Gaspra, et pourquoi elle est MOYENNE (2026-10-05).** Le PDS sert, chez PSI, les
cubes couleur Galileo SSI de Domingue et al. (`galileo.ast-gaspra.color_geom_cubes`) : six
filtres de 404 à 986 nm, étalonnés en réflectance, recalés entre eux, avec les angles d'incidence,
d'émission et de phase calculés sur le modèle de Thomas. Ce ne sont **pas des cartes** : des images
de 150 × 150 pixels vues de la sonde, d'un seul côté, sans longitude ni latitude, et les noyaux de
pointage n'ont jamais été archivés. Poser une couleur VARIABLE sur le modèle demanderait de
reconstruire la géométrie de chaque prise de vue ; la couleur MOYENNE se mesure sans cela, et c'est
elle qui est livrée. `scripts/measure-mean-colour.mjs` la DÉRIVE des cubes (règles d'Éros : rapports
entre bandes gardés, lus comme du RVB linéaire, encodés en sRGB ; seule la chrominance est posée,
sur la luminance de la mosaïque). Trois séries sur six servent : A et F n'ont pas les trois bandes,
et **C est écartée parce que l'archive est fausse** : ses trois premières bandes sont décalées d'un
cran (son « violet » vaut le rouge des séries voisines à 1 % près, son « vert » leur violet), alors
que son étiquette annonce le même ordre. Le script écarte toute série à plus de 10 % de la médiane,
et le dit. Rapports au vert : 1,133 (671 nm) et 0,777 (404 nm), la pente rouge d'un type S.

**Ida reste sans couleur, et la raison est MESURÉE (2026-10-05).** Pour Ida, PSI ne sert pas de
cubes couleur, seulement les images étalonnées de Domingue (`galileo.ast-ida.ssi.cal-images`),
une par filtre, dont une seule série (E) porte rouge, vert et violet. Leur moyenne sur les pixels
éclairés est stable au seuil près (rouge/vert 1,118 à 1,122, violet/vert 0,758 à 0,762), mais la
méthode **échoue à son témoin** : appliquée aux images étalonnées de GASPRA, celles-là mêmes que
ses cubes recalent, elle ne rend pas ce que les cubes disent. Série B, rapports au vert :

| Filtre        | Cube  | Images étalonnées |
| ------------- | ----- | ----------------- |
| violet 404 nm | 0,713 | 0,731             |
| rouge 671 nm  | 1,158 | 1,513             |
| IR 756 nm     | 1,320 | 1,507             |
| IR 889 nm     | 0,996 | 1,393             |
| IR 968 nm     | 0,903 | 1,518             |

Le cube montre le spectre d'un type S, qui monte jusqu'à 756 nm puis creuse la bande à 1 µm ; les
images étalonnées n'ont aucune bande (968 nm égal à 671 nm), et leurs niveaux absolus sont quatre
à cinq fois ceux du cube, alors que la documentation des cubes ne décrit qu'un recalage. Les
séries C, D et E donnent rouge/vert de 1,34 à 1,44 sur les images, contre 1,133 sur les cubes.
C'est donc l'étalonnage des images qui n'est pas fiable pour une COULEUR, et non celui des cubes :
la couleur de Gaspra tient, celle d'Ida ne se dérive pas de cette archive. Transposer à Ida les
facteurs mesurés sur Gaspra rendrait rouge/vert 0,86, un spectre bleu impossible pour un type S :
la correction n'est pas une constante de filtre. Les spectres NIMS d'Ida commencent à 0,7 µm et
n'ont ni vert ni violet. Ce qui rouvrirait la question : des cubes couleur d'Ida publiés, ou un
étalonnage des filtres SSI documenté pour 1993.

**La couleur VARIABLE de Gaspra n'est pas livrée, et la raison est MESURÉE (2026-10-05).** La
moyenne de #115 reste. La tentative a suivi le plan « pose, puis report, puis validation
croisée », sur des sondes hors dépôt ; ce qu'elle a établi vaut d'être gardé.

- **La pose de chaque série se retrouve** depuis les plans d'angles des cubes, par rendu du
  modèle de Thomas et ajustement, sans noyaux SPICE. Ces angles ont été calculés avec une caméra
  en perspective à ~71 km (la phase varie linéairement de 11° sur le corps, alors que Galileo
  était à plus de 1 600 km). Sur les plans à 350 px : recouvrement des silhouettes 0,997,
  émission 1,6 à 2,1°, incidence 1,6 à 1,9°, sur les six séries ; le modèle de Mathilde, témoin,
  plafonne à 0,86, 19° et 30°.
- **Trois défauts de l'archive, au-delà de la série C de #115.** Le fond des cubes couleur vaut
  0,0 et non −1 comme dans les fichiers de géométrie. Les bandes de chaque série restent décalées
  de 0,2 à 0,7 px les unes des autres, dans une direction propre à chaque série, alors que la
  documentation annonce un recalage. Et les images couleur sont décalées de leurs PROPRES plans
  d'angles : 1,5 à 2,0 px pour B à E, 6,5 px pour F, mesuré en maximisant l'accord entre la
  luminosité et l'ombrage de Lommel-Seeliger prédit par ces plans. Les rapports par série
  retrouvent la couleur moyenne de #115 (rouge/vert 1,124 à 1,127, violet/vert 0,769 à 0,777),
  série C comprise une fois ses bandes remises dans l'ordre.
- **Ce qui a décidé.** Après les trois corrections, B, C, D et E s'accordent par blocs de 20°
  (violet/vert : corrélation 0,65 à 0,98 ; rouge/vert : 0,32 à 0,65), et l'accord survit au
  retrait de ce qu'expliquent les angles (2 à 26 % de la variance). Mais ces quatre séries
  voient Gaspra du MÊME point, à 2° de rotation près : un défaut fixe dans l'image tomberait aux
  mêmes endroits. Seule F, 25 minutes plus tard et tournée d'environ 25°, peut trancher. Elle
  varie autant (écart-type 0,025 à 0,028 contre 0,019 à 0,040) et retrouve la même moyenne
  (0,758), mais **pas aux mêmes endroits** : corrélation −0,14 à +0,10 avec chacune des quatre,
  à toutes les échelles. Le motif commun est donc lié au point de vue, pas à la surface.

Ce qui rouvrirait la question : une seconde série couleur COMPLÈTE prise d'un autre point de
vue (A n'a pas de vert, F pas de rouge), ou des noyaux de pointage qui permettraient de recaler
les images brutes sans passer par les plans de l'archive.

**La carte de Ryugu est FABRIQUÉE, et elle est livrée (2026-10-05).** Aucune carte d'albédo de
Ryugu n'est publiée comme donnée, mais PSI sert les cubes ONC à sept filtres, photométriquement
corrigés et recalés, avec pour chacun ses plans de latitude, longitude, incidence et émission
(`hyb2_onc`, collections `data_reflectance_coregistered` et `geometry`). Chaque pixel se reporte
donc par ses PROPRES coordonnées, sans ajuster de pose : `scripts/mosaic-onc-images.mjs`, à 0,25°,
pondéré par cos i · cos e, puis `scripts/compose-albedo-texture.mjs` calé sur l'albédo géométrique
0,045. Ce qui l'a rendue livrable, contrairement à la couleur variable de Gaspra, ce sont des vues
INDÉPENDANTES : Ryugu tourne en 7,6 h, donc trois dates voient chaque lieu sous d'autres angles.
L'albédo s'y reproduit (r 0,79 à 0,84 par blocs de 2°, 0,73 à 0,83 sans la moyenne de chaque
latitude) ; la couleur non (pente 860/480 et UV 390/480 : r 0,01 à 0,24), donc seule sa MOYENNE
est posée (700/550/480 nm : 1,013 / 1 / 0,994). Deux cubes du 2018-06-28 sont écartés (bandes 860
et 950 nm vides, les cinq autres vingt fois trop basses). 87 % de la surface est mesurée ; le
reste (ombres, calottes) est comblé par propagation depuis les bords, sans détail : le `fillHoles`
de l'import, un seul flou, laissait noires les calottes polaires, vu sur la vignette.

Pour les autres, aucune carte n'a été trouvée là où l'on a cherché le 2026-10-04 : le dépôt S3
complet des mosaïques de l'USGS (18 844 clés listées), les cartes de Stooke au PDS (Ida, Gaspra,
Mathilde, Éros, Itokawa, Phobos, Déimos, Amalthée, Hypérion, Épiméthée, Wild 2 seulement) et les
archives SPICE de NAIF. Cela vaut pour Psyché, Apophis, Lutetia [drapée le 2026-10-06 d'une carte
fabriquée, cf. § « L'outil de pose SPICE, versionné »], Šteins, Didymos, Dimorphos,
Donaldjohanson, Arrokoth et Tempel 1. Psyché n'a pas encore été visitée, Apophis n'est connue
que par radar ; pour les autres, une recherche plus large (archives propres à chaque mission)
reste à faire et n'est pas une absence prouvée.

**Les images brutes des corps gris, recensées le 2026-10-05.** Une carte qui n'existe pas peut se
FABRIQUER si l'on a le modèle de forme, des images et de quoi poser chaque image sur le modèle
(noyaux SPICE, ou plans de latitude et longitude livrés avec l'image). Recensement fait sur les
3 863 collections du registre du PDS (l'hôte de chaque étiquette relu), puis par requête directe.
Les deux hôtes de l'Université du Maryland répondent 403 sur leurs `holdings`, y compris aux
adresses exactes que le registre publie (`pdssbn.astro.umd.edu` et
`pds-smallbodies.astro.umd.edu`).

| Corps              | Images                                                         | Hôte                                   | Pose                                                    | Verdict                                                                                         |
| ------------------ | -------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Ryugu              | ONC : I/F étalonnés et réflectances multi-filtres recalées     | PSI (`hyb2_onc`)                       | plans de latitude et longitude par pixel                | **accessible**, carte livrée le 2026-10-05 (ci-dessus)                                          |
| Mathilde           | NEAR MSI : images brutes et étalonnées en I/F                  | PSI (`NEAR_A_MSI_3_EDR_MATHILDE_V1_0`) | noyaux du survol à PSI (`NEAR_A_SPICE_6_MATHILDE_V1_0`) | accessible, mais **aucune pose établie sur le modèle** (2026-10-06, ci-dessous) : rien de livré |
| Lutetia, Šteins    | OSIRIS NAC et WAC, niveaux 2 à 4 (réflectance)                 | PSA de l'ESA                           | noyaux de Rosetta chez NAIF                             | accessible ; licence CC BY-NC 3.0 IGO lue et acceptée le 2026-10-06 (ci-dessous)                |
| Didymos, Dimorphos | DRACO, dont des images étalonnées avec plans géométriques      | UMD seulement                          |                                                         | bloqué (403)                                                                                    |
| Arrokoth           | LORRI, produits dérivés                                        | UMD seulement                          |                                                         | bloqué (403)                                                                                    |
| Donaldjohanson     | aucune image L'LORRI au registre, seulement des spectres LEISA | UMD seulement                          |                                                         | bloqué                                                                                          |
| Tempel 1           | Deep Impact et Stardust-NExT                                   | UMD seulement                          |                                                         | bloqué (403)                                                                                    |
| Psyché, Apophis    | aucune image rapprochée n'existe encore                        |                                        |                                                         | sans objet                                                                                      |

**Mathilde : les images se posent sur le ciel, pas sur le modèle (2026-10-06).** Le plan était
celui de Ryugu, la pose en plus : calculer chaque prise de vue depuis les noyaux, projeter chaque
pixel sur le modèle de Thomas, bâtir la carte, la valider entre vues indépendantes. Rien n'est
livré, et voici ce qui a été mesuré, sur des sondes hors dépôt (`.cache/mathilde-msi/probe/`).

- **Le volume ne donne aucun angle.** `geometry/` ne contient que `geominfo.txt`, qui renvoie au
  volume SPICE ; dans l'index, latitude, longitude, incidence, émission et phase valent `+1.0E32`
  sur les 980 lignes, et les étiquettes portent `"UNK"`. 363 des 534 images du jour du survol
  existent en I/F (l'I/F est réservé aux vues résolues, la radiance aux sources ponctuelles).
- **SPICE place Mathilde, pas son orientation.** Les noyaux (CK des jours 177 et 178, `msi15.ti`,
  `math9749.bsp`, trajectoire de croisière) mettent le corps à quelques milliradians de sa place
  dans l'image ; l'écart se décompose en un biais de pointage constant (0,74 et −0,39 mrad) et une
  erreur de position relative de 37 km, ajustés sur les centroïdes de 220 vues entières : résidu
  de quelques pixels (10 au plus) sur les 214 vues du départ ; les six vues du croissant d'approche
  s'écartent de 43 px, ce qu'explique le décalage de la partie éclairée à phase 136°. Mais
  ni le volume ni le PCK générique de NAIF ne donnent l'orientation de Mathilde (des rayons
  seulement) : la rotation du repère J2000 vers celui du modèle doit être AJUSTÉE. Une seule
  rotation suffit pour tout le survol, Mathilde tournant de 0,4° en 25 minutes.
- **Ce qui a décidé : le modèle d'un AUTRE corps fait aussi bien.** Rendu du modèle avec ombres
  portées et ombrage de Lommel-Seeliger, comparé à huit vues entières (le croissant d'approche à
  phase 136°, le départ à 42-48°), recherche exhaustive puis affinement. Le témoin est le modèle de
  Gaspra, mis à l'échelle, ajusté de la même façon. Sur la luminosité : Mathilde 0,83, Gaspra
  0,85, le miroir de Mathilde 0,81. Sur les contours (laplacien de gaussienne, limbe et bords
  d'ombre), après affinement de dix candidats de chaque côté : Mathilde 0,38, Gaspra 0,43, et le
  résultat ne bouge pas quand on triple la densité du rendu. Le modèle de Mathilde gagne sur le
  croissant d'approche (0,58 contre 0,54) et perd sur le départ (0,32 contre 0,40), les vues où
  domine la grande concavité dans l'ombre, qu'aucune orientation ne reproduit. Toutes ses
  meilleures solutions convergent vers une même rotation (pôle du modèle à environ 3° du pôle
  céleste nord) : une solution stable, mais pas meilleure que celle d'un corps étranger, donc pas
  une pose.
- **Les cratères nommés ne tranchent pas non plus** : 10 des 20 cratères mesurables sont plus
  bas que leur pourtour dans le modèle à l'orientation livrée, 15 sur 22 au mieux sous un décalage
  de longitude, sans pic, ni direct ni en miroir.

**Ce qui a départagé l'outil et le modèle (2026-10-06) : le même outil sur ÉROS.** Mêmes caméra,
noyaux, format d'images et moteur ; images de l'approche du 11 février 2000 (Éros à 2 700 km,
même taille apparente que Mathilde au départ), trois rafales à 80 minutes d'écart, une seule
orientation ajustée et propagée par la seule vitesse de rotation de l'UAI (l'orientation vraie,
lue dans `erosatt_1999304_2001151.bpc`, ne sert qu'à juger). À la pose vraie, le rendu reproduit
les images (contours 0,70 à 0,77, contre 0,22 au hasard). À l'aveugle, l'ajustement la retrouve à
**0,8°** près, et le bon modèle écrase les témoins : Éros 0,76, Gaspra 0,34, Mathilde 0,31, tous
mis à la même taille. L'outil marche ; c'est le modèle de Mathilde qui ne reproduit pas ses images.
**La raison est dans le fichier : 49 % de l'aire du modèle est une sphère de remplissage.** 3 688
des 7 381 rayons valent exactement 26,5 km, pour l'essentiel en une seule grande région, et l'étiquette PDS
ne le dit pas. Les autres grilles de Thomas en cache n'ont rien de tel (Protée 0,4 %, les autres
0 %). Exclure de la comparaison les pixels qui tombent sur cette sphère ne suffit pas : Mathilde
0,60, Gaspra 0,57, et les meilleures solutions de Mathilde dispersées entre des orientations sans
rapport. Conséquence pour l'application : le Mathilde affiché est à moitié une sphère, puisque le
maillage livré vient de ce fichier. C'est désormais DIT : le crédit du modèle (fiche et
`/sources`, quatre langues) et `THIRD_PARTY_NOTICES.md` le déclarent. Et c'est GARDÉ :
`scripts/generate-shape-models.mjs` mesure, pour toute grille, la part d'aire du rayon le plus
fréquent et refuse de produire un maillage au-delà de 2 % tant que la recette ne déclare pas
`placeholderRadiusKm` (une déclaration que la source ne porte plus échoue aussi) ; seul Mathilde
déclenche, les douze autres grilles ressortent identiques à l'octet. `shapeModels.test.ts` exige
que le rayon déclaré figure dans le crédit de chaque langue (falsifié).

Ce qui rouvrirait la question : un modèle de forme de Mathilde complet, ou une forme reconstruite
depuis les images elles-mêmes (stéréophotoclinométrie), ce qui est un chantier en soi.
**Leçon** : la corrélation d'une silhouette éclairée récompense « une tache de la bonne taille »,
et seul un témoin de forme ÉTRANGÈRE le montre ; sans lui, 0,83 se lisait comme un succès.

**L'outil de pose SPICE, versionné (2026-10-06).** La sonde qui a tranché Mathilde est devenue un
script du dépôt : `pnpm pose:spice` (`scripts/spice-pose.mjs`, `scripts/spice-pose/posekit.py`,
`pose.py`), sa recette est une donnée (`scripts/spice-pose-targets.json`). Il retrouve
l'orientation d'un petit corps dans les images d'une mission : SPICE place la sonde, le corps et
la caméra, l'orientation s'AJUSTE (une rotation J2000 vers le repère du modèle, propagée par la
période de rotation LUE dans la fiche), sur la ressemblance des contours (laplacien de gaussienne)
entre l'image et le rendu du modèle avec ombres portées, du grossier (400 pôles × 36 méridiens,
luminosité) au fin (Nelder-Mead sur les contours depuis huit départs distants d'au moins 20°,
choisis avant tout affinement, donc indépendants du parallélisme).

- **Python et spiceypy, pas un lecteur SPK/CK en Node.** La géométrie est ce que la garde juge ;
  un lecteur maison (SPK de types 1, 2 et 13, CK, PCK binaire, chaînes de repères, horloges, temps
  de lumière) serait une seconde source d'erreur, à valider contre la boîte à outils de NAIF, que
  spiceypy est. L'outil tourne hors ligne comme les mosaïques : ni bundle, ni CI. Le lanceur crée
  un environnement aux versions exactes de `requirements.txt` et appelle `python -I`, qui
  n'importe rien du dossier courant (les images téléchargées sont des données).
- **Le modèle est celui qui est LIVRÉ** (le niveau le plus fin de `public/assets/models/{corps}/`,
  ramené pôle sur Z), donc une pose trouvée est celle du maillage sur lequel une carte serait
  drapée. Le pas des points et les tolérances du rendu dérivent du pixel au sol ; l'échelle de la
  caméra vient du champ de vue du noyau d'instrument (`getfov`).
- **La garde, rejouable** : `pnpm pose:spice fetch eros-approach` puis `guard eros-approach`
  (environ 7 min sur 14 processus). Six images de l'approche d'Éros (2000-02-11), orientation
  vraie (`erosatt_1999304_2001151.bpc`) jamais utilisée pour ajuster. Mesuré deux fois : Éros
  retrouvé à **1,28° puis 1,48°** (borne 2°) ; contours 0,77 contre 0,37 pour Gaspra et 0,26 à
  0,28 pour Mathilde, mis au même volume (0,48 et 0,34 à 0,36 du bon modèle, borne 0,8). Les
  départs qui convergent s'accordent à environ 1°, ce qui est la précision de la méthode.
  **Falsifiée** : la même garde avec une caméra en miroir rompt (meilleur Éros à 152°, contours
  0,23, code 1). Sans réseau, `src/config/spicePose.test.ts` confronte la recette à ce qui est
  livré (fiche, période, modèle du corps et des témoins, niveaux lisibles), falsifié par un témoin
  sans modèle.
- **Piège payé** : les processus de travail sous Windows RELISENT le module au démarrage de chaque
  pool ; modifier `posekit.py` pendant une recherche a fait planter une falsification en
  `KeyError`, un code 1 qui ne prouvait rien. On ne touche pas au code pendant qu'il tourne.

**Le contrôle de la sphère de remplissage se fait sur la SOURCE, jamais sur le maillage livré.**
Sur les maillages livrés, Mathilde ne montre que 0,6 % d'aire au rayon dominant : `--principal`
recentre le maillage, et la sphère de 26,5 km n'est plus centrée sur l'origine. Sur les sources
(Mathilde témoin à 49,5 %), tous les corps gris sont sous 1 % : Lutetia 0,9 % (512 triangles, la
résolution seule), Šteins 0,1 %, Tempel 1 0,1 %, Didymos 0,1 %, Dimorphos 0,1 %, Donaldjohanson
0,0 %, Arrokoth 0,0 %, Apophis 0,3 %.

**Le recensement, refait le 2026-10-06.** Les deux hôtes de l'UMD répondent toujours 403 sur
`holdings/` (la racine 200, témoin) : DART, New Horizons, Lucy et Deep Impact restent bloqués, et
le registre (3 863 collections relues) n'a toujours aucune image L'LORRI de Donaldjohanson. Seuls
**Lutetia et Šteins** ont images et noyaux accessibles : OSIRIS à la PSA (niveaux 2 à 4, dont la
réflectance), noyaux de Rosetta chez NAIF (`ro_rl-e_m_a_c-spice-6-v1.0`), avec deux trouvailles :

- **La licence est DÉCLARÉE à la source.** Les conditions des archives scientifiques de l'ESA
  (`cosmos.esa.int/web/esdc/terms-and-conditions`, lues le 2026-10-06) placent leurs données sous
  **CC BY-NC 3.0 IGO**, crédit OSIRIS « ESA, H. Sierks », usage commercial soumis à autorisation
  (`data.licences@esa.int`). L'utilisateur a décidé le même jour de livrer sous cette licence,
  malgré le lien Ko-fi du site. Cela rouvre 67P.
- **L'archive Rosetta porte des DSK OSIRIS de Lutetia** (`ROS_LU_K003` à `K780`, `M002`, `M003` ;
  `K098` pèse 8 Mo) et son PCK (`ROS_LUTETIA_RSOC_V03`) : le modèle livré de Lutetia (DAMIT 282,
  512 triangles) peut être remplacé par celui de la mission, comme Šteins l'a été. **Fait le
  2026-10-06** : `ROS_LU_K098_OSPCLAM_N_V1` (98 280 plaques, modèle de Farnham, jeu NASA PDS
  `RO-A-OSINAC/OSIWAC-5-LUTETIA-SHAPE-V1.0`, distribué sans restriction, donc hors de la question
  de la clause non commerciale), trois niveaux fermés au lieu d'un, rayon équivalent-volume
  49,20 km contre 49 km publiés (0,4 %), `extentRatio` de 1,43 toujours juste.

**Šteins : les noyaux sont ceux que nomment les étiquettes.** L'éphéméride « prédite »
(`2867_STEINS_2004_2016.BSP`) place l'astéroïde à 983 km de Rosetta à 18:38:18 UTC, quand
l'étiquette de l'image dit 802,7 km, et hors du champ. Chaque étiquette OSIRIS liste les noyaux du
pipeline (`SPICE_FILE_NAME`) : avec `ORHO_…_00077`, `ORHR_…T19_00122` et
`ATNR_…_T6_00127`, la distance est 802,7 km. Les produits `EF` et `ID` sont deux fenêtres de la
même pose (512 et 256 px) ; la recette prend `EF`.

**Šteins : aucune pose établie (mesuré).** [SUPERSEDED le 2026-10-06 : mesuré avec des axes de caméra faux ; la pose est trouvée, cf. « La caméra d'OSIRIS, établie par les témoins de l'étiquette ».] À
l'orientation de `ROS_STEINS_V05` (repère `STEINS_FIXED`, celui du DSK livré, vérifié dans le
fichier), aucun des huit arrangements d'axes de la caméra WAC ne reproduit la silhouette : 0,22 au
mieux (lignes −Y, échantillons −X), contre 0,75 pour Éros à sa pose vraie. Pôle gardé et méridien
balayé, le maximum reste 0,27 : ce n'est donc pas le méridien seul, bien que la vitesse du PCK
(1 428,099 °/j, soit 6,0500 h) diffère de la période publiée par Jorda et al. 2012 (6,04681 h).
Le modèle est hors de cause (6,81 × 5,62 × 4,20 km).

**La recherche à l'aveugle tranche dans l'autre sens : AUCUNE orientation ne reproduit ces images.** [SUPERSEDED le 2026-10-06 : mêmes axes faux.]
Sept images, 400 pôles × 36 méridiens puis huit affinements (17 min) : contours 0,215 à 0,275, et
les huit solutions ne convergent pas (jusqu'à 179° l'une de l'autre), là où Éros en fait converger
cinq à 1° près à 0,77. **Rien n'est drapé.**

**La caméra d'OSIRIS, établie par les témoins de l'étiquette, et la pose de Šteins trouvée
(2026-10-06).** Les deux recherches ci-dessus tournaient avec des axes de caméra FAUX. Les
étiquettes OSIRIS portent ce que le pipeline de l'équipe a calculé avec les mêmes noyaux ;
`pnpm pose:spice witness <cible>` le recalcule, sans rien supposer de l'orientation du corps, et
sort en code 1 au-delà de 0,5° :

- **Le point sous la sonde** (`SUB_SPACECRAFT_LATITUDE`/`LONGITUDE`, dans le repère que nomme
  `ROSETTA:COORDINATE_SYSTEM`) : 0,017° au pire sur Šteins, 0,010° sur Lutetia.
- **L'azimut du nord CÉLESTE** (`NORTH_AZIMUTH`), compté dans le repère d'AFFICHAGE que l'étiquette
  déclare : `SAMPLE_DISPLAY_DIRECTION = LEFT` pour la NAC, `RIGHT` pour la WAC. Il ne colle, à
  0,00° près et SANS décalage, qu'avec lignes +X et échantillons +Y (NAC), lignes +X et
  échantillons −Y (WAC). Falsifié : un axe retourné donne 177°.
- **L'échelle** des images corrigées de leur distorsion est carrée et se lit dans l'étiquette
  (`ROSETTA:HORIZONTAL_RESOLUTION` : 99,499 µrad pour la WAC, 18,82 pour la NAC rééchantillonnée
  sur 2 304 px), et non dans le champ de vue de l'IK : `camera.pixelScaleRad` dans la recette.

**Piège payé, et pourquoi il valait d'être écrit.** Un premier témoin supposait un affichage
standard et AJUSTAIT un décalage constant (« 90° de convention », sept images sur sept) : il
validait ainsi des axes tournés de 90°. Ce qui l'a démasqué est une image de Lutetia vue à côté
de son rendu, en miroir, puis les huit transformations des pixels (seule l'anti-transposition
relevait le score, de 0,12 à 0,68). **Un témoin ne s'ajuste pas** : un décalage ajusté absorbe
exactement l'erreur qu'il devait révéler.

**Lutetia, seconde caméra validée.** Six images NAC de la phase 1,9° à 81° (plein cadre de
2 304 px, pixels regroupés par 16 et 32). À la pose du PCK (`ROS_LUTETIA_RSOC_V03`, repère
`ROS_LUTETIA` du DSK livré), contours 0,57 à 0,75 et luminosité 0,92 à 0,98, contre 0,13 à 0,17
et 0,71 à 0,82 au hasard. À l'aveugle, l'outil retrouve cette pose à **1,68°** (six départs sur
huit au même endroit, contours 0,75 à 0,76) : la méthode tient sur une autre caméra et un autre
corps qu'Éros. **C'est désormais une SECONDE GARDE** (`pnpm pose:spice guard lutetia-flyby`, environ
1 h 30), mesurée le 2026-10-06 : Lutetia à 1,68° (borne 2°), témoins Gaspra 0,43 et Mathilde 0,40
du bon modèle (borne 0,8), mis au même volume ; et le même 1,68° qu'à la première recherche,
la méthode est reproductible.

**Šteins : la pose est trouvée, et c'est le PCK qui est faux au survol.** Avec les vrais axes (et
une tolérance de pointage portée à 200 px : le corps prédit tombe à ~130 px de l'observé, la
correction de visée du pipeline n'étant pas dans les noyaux), la recherche converge : six départs
sur huit à 1,4° les uns des autres, contours 0,68 à 0,69, contre 0,16 à 0,30 à la pose du PCK. Le
pôle trouvé est à **5,4°** de celui de `ROS_STEINS_V05` (qui le déclare à ±5°), le méridien à
**138°**. L'écart de vitesse entre le PCK (1 428,099 °/j, soit 6,0500 h) et la période de Jorda
et al. 2012 (6,04681 h), 0,7534 °/j sur 3 170 jours depuis J2000, fait 132° modulo 360 :
cohérent avec la mesure, sans la prouver seul. **Rien n'est encore drapé** : la carte reste à
fabriquer depuis cette pose, et à valider entre l'approche et le départ.

**La carte de Lutetia : recalée, pas encore livrable (2026-10-06).** `pnpm pose:spice map
lutetia-flyby --pose truth --step 0.15` reporte vingt images NAC (`map.images` de la recette) sur
le modèle livré, à la pose du PCK que la recherche a confirmée à 1,68° : chaque point vu et éclairé
prend la réflectance de son pixel (décalage de pointage mesuré par corrélation, de 4 à 268 px),
corrigée de Lommel-Seeliger et ramenée à la médiane de son image. Deux groupes INDÉPENDANTS sont
cartographiés à part : A, l'approche (treize images, phase 0,3 à 18°), et B, l'approche rapprochée
et le départ (sept images, phase 27 à 126°). Mesuré au pas de 0,15° :

- **Le recalage tient** : les formes de A et de B (laplacien de gaussienne) se corrèlent à
  **0,80 au décalage nul**, contre 0,21 au mieux décalées de 1 à 3°. Le géoréférencement est bon à
  mieux qu'une case. Ce témoin n'a de sens qu'à un pas fin : à 1°, il rendait 0,83 contre 0,81, et
  la commande le dit désormais d'elle-même.
- **La radiométrie s'accorde moins** : r 0,55 par blocs de 2° (0,49 sans la moyenne de chaque
  latitude), contre 0,79 à 0,84 pour Ryugu. L'ombrage du relief que le modèle de 98 000 plaques ne
  résout pas change avec la phase, et Lutetia est d'albédo assez uniforme : on compare surtout des
  ombres.
- **Couverture** : 34,8 % de la surface pour A, 35,4 % pour l'ensemble.
- **La « frange sombre » le long du bord de la couverture n'existe pas : c'était mon RENDU de
  contrôle** (2026-10-06). Je regardais la carte étirée entre ses 1ᵉʳ et 99,5ᵉ centiles, ce qui
  rend NOIR un écart de 5 à 10 %. Six variantes ont poursuivi cet artefact (angles limités à 60°,
  rejet des valeurs extrêmes, érosion de la couverture, seuil sur la meilleure vue, échantillonnage
  limité au disque observé, correction photométrique empirique, cette dernière faisant tomber
  l'accord radiométrique à 0,19), jusqu'à ce qu'une MESURE le démente : l'écart de chaque
  échantillon à sa case ne vaut que 0,96 à 65-70° d'émission ou d'incidence contre 1,02 de face, et
  seuls les pixels à moins de 3 px du bord du disque sont nettement plus sombres (0,82), ce que
  l'échantillonnage limité au disque écarte (seule variante gardée). Rendue linéairement, la carte
  tient entre 0,93 et 1,06 de sa médiane pour 99 % des cases, et 0,02 % seulement passent sous 0,8.
- **Ce qui décide vraiment : l'albédo de Lutetia à faible phase est presque UNIFORME** (±4 %).
  Calée sur l'albédo publié de 0,19, la texture ressemblerait au gris uniforme déjà cuit dans le
  modèle, avec de faibles nuances sur 35 % de la surface.

**Lutetia drapée d'une carte par transfert de détail (2026-10-06, choix de l'utilisateur après ce
constat).** Une PHOTOMOSAÏQUE garde le relief que la carte d'albédo n'a pas : l'I/F brut des trois
images de phase 26 à 60° (15:40 à 15:43), dont l'ombrage reste cohérent puisque pendant le survol
le Soleil éclaire la surface sous presque le même angle (Lutetia tourne de 22° en 30 min).
Couverture 28,3 %, recalage des formes contre la carte d'approche, faite d'images indépendantes :
**0,78 au décalage nul**, 0,18 au mieux décalée. Mais elle cuit aussi l'ombrage à GRANDE échelle
de l'éclairage de 2010 (une plage blanche sur les pentes face au Soleil), qui ferait double emploi
avec celui que l'application calcule sur le modèle. La texture livrée (`pnpm pose:spice texture`,
`texture: "detail"`) est donc la carte d'albédo d'approche multipliée par le relief FIN de la
photomosaïque (la mosaïque divisée par sa version floutée sur 1,5°) : les cratères et leurs bords
restent, l'ombrage à grande échelle part ; ce facteur de détail tient entre 0,84 et 1,11 (1ᵉʳ au
99ᵉ centile). Calée sur l'albédo 0,19 (`compose-albedo-texture.mjs`), importée en 1k et 2k
(source de 2 400 px), sous **CC BY-NC 3.0 IGO**, crédit « ESA/Rosetta OSIRIS (ESA, H. Sierks) »,
modification déclarée (fiche de texture, `THIRD_PARTY_NOTICES.md` groupe 2b, crédits de l'aide,
`/sources`). La couleur uniforme cuite dans le modèle est retirée, comme pour tout corps drapé.

**Šteins : pas de carte, par résolution (2026-10-06).** Sa pose est établie, mais la WAC ne le voit
qu'à 0,080 km par pixel au plus près (99,5 µrad × 803 km), et à 0,10-0,14 km à l'approche, pour une
circonférence d'environ 16,5 km : un pixel couvre déjà ~1,75°, soit une carte native d'environ
200 px de tour. Le plus petit niveau de texture livrable fait 1 024 px, et l'échelle des textures
(`core/textureLadder.ts`) refuse tout niveau plus large que sa source : la carte serait un
suréchantillonnage d'un facteur cinq, une interpolation présentée comme une mesure. Écrit avant
tout calcul, et c'est ce qui l'a évité.

Pour la couleur de Ryugu, aucun produit n'avait été trouvé sur DARTS ; PSI sert pourtant la
collection `data_reflectance_coregistered` de l'ONC, multi-filtres et recalée, avec ses plans
géométriques.

**67P : un ATLAS, parce qu'aucune carte ne peut la porter (2026-10-06).** La carte NAC de 67P,
cuite d'abord en équirectangulaire comme celle de Lutetia, était juste (deux journées
indépendantes : recalage des formes 0,57 au décalage nul contre 0,16 décalé) mais inlivrable : sur
le modèle, **13,5 % de la surface partage sa direction vue du centre avec une autre** (le cou, les
surplombs ; Lutetia 0,0 %, Éros 1,1 %, mesuré en comptant, case de 1° par case, les points dont
les rayons s'écartent de plus de 15 % du rayon médian). L'application drape par direction
(`core/modelUv.ts`) : ces deux surfaces y recevaient le même pixel. Décision de l'utilisateur : un
vrai dépliage.

- **L'atlas est fabriqué par la recette**, `"atlas": true` dans `scripts/shape-model-targets.json` :
  après la décimation, `scripts/unwrap-shape-model.mjs` déplie le niveau le plus fin avec xatlas
  (`xatlasjs`, MIT, devDependency, jamais servi ; deux dépliages rendent les mêmes octets), puis
  SIMPLIFIE les deux autres niveaux depuis ce maillage déplié. L'effondrement d'arêtes garde les
  coutures et ne crée aucun sommet : chaque couple (position, coordonnée) d'un niveau grossier
  existe dans le plus fin, et c'est ce que `shapeModels.test.ts` vérifie. **Un seul atlas pour les
  trois niveaux est une obligation** : le modèle et la texture changent de niveau séparément, sur
  un même matériau. Chaque niveau passe la garde de surface FERMÉE (sur la surface soudée), mise en
  commun avec la décimation dans `scripts/shape-glb.mjs`.
- **La PASTILLE** : les îles occupent v ≤ 0,98 (`ATLAS_CHART_TOP`, une valeur, trois lecteurs
  croisés par des tests : le script, `posekit.py`, l'application) ; la bande au-dessus est remplie
  de la moyenne. La sphère qui tient lieu du modèle avant son chargement, ou s'il échoue, lit ce
  seul point : une carte d'atlas plaquée sur une sphère n'aurait aucun sens. La fiche n'affiche pas
  non plus l'atlas en fond d'en-tête (`e2e/modelAtlas.spec.ts`, témoin Lutetia, falsifié).
- **La cuisson dans l'atlas** (`map.projection: "atlas"`, `atlasSize: 2048` dans la recette de
  pose) : chaque point échantillonné sur le modèle porte sa coordonnée, et sa réflectance tombe
  dans SON texel (4,5 m). Les filtres du transfert de détail restent DANS une île
  (`chart_blur`) : une île voisine dans l'image est un autre morceau de la comète. Les marges
  prolongent leur île sur 8 texels, puis la moyenne.
- **Mesuré**, 3 août (A) contre 5-6 août (B) : couverture 64,4 % (53,5 % en équirectangulaire,
  qui perdait les surfaces superposées), recalage des formes **0,66 au décalage nul contre 0,31**
  décalé de 1 à 3°, radiométrie 0,66 par blocs de 2°, photomosaïque contre A 0,85 contre 0,35.
  Calée sur l'albédo 0,065 (Fornasier et al. 2015) par `compose-albedo-texture.mjs --atlas`, sans
  poids en latitude (un texel d'atlas couvre partout à peu près la même aire ;
  `measure-texture-ladder.mjs` suit la même règle, ce qui corrige au passage le profil d'anneau de
  Saturne, qui n'est pas une carte). CC BY-NC 3.0 IGO, crédit « ESA, H. Sierks ».
- **Dix images du 5 août (00 h 19 à 09 h 19) ne portent aucun signal** du noyau (I/F au plus
  4·10⁻⁵, contre 0,016 quand il est dans le champ), alors que leur étiquette le place à 181 km
  avec une pose normale. Cause non établie ; retirées de la recette avec cette raison. Vingt-deux
  images contribuent.
- **Pièges payés.** xatlasjs rend des coordonnées DÉJÀ sur [0, 1] : les diviser par la taille de
  l'atlas tassait tout dans un coin de 0,0004 (attrapé par la lecture des bornes, désormais une
  garde). Re-déplier un maillage déjà déplié double ses coutures : le dépliage part toujours de la
  sortie de la décimation, c'est pourquoi il vit dans `shapes:generate` et nulle part ailleurs. Une
  couleur cuite (`bake-shape-colour.mjs`) réécrit les fichiers SANS leurs coordonnées : le
  générateur refuse un atlas sur un corps qui déclare un albédo cuit.

**Les lunes d'Uranus par Voyager 2 : Miranda d'abord (2026-10-06).** Étude de faisabilité faite
SUR LES INDEX du nœud Ring-Moon du PDS avant tout téléchargement (`*_moon_summary.tab` des
volumes `VGISS_7201` à `7207`) : pour une carte 1k, il faut des images dont le pixel au sol est
au plus la circonférence divisée par 1024. **Miranda** 11 images (0,28 à 1,36 km/px), 32 % vu et
éclairé ; **Ariel** 8, 25 % ; **Titania** 6, 24 % ; **Umbriel et Obéron : aucune** (meilleures
5,2 et 6,1 km/px pour 3,6 et 4,7 demandés), écartées par résolution comme Šteins. Chacune des
trois a deux séries indépendantes. En 1986 le Soleil était presque au-dessus du pôle sud : seul
l'hémisphère sud se cartographie.

- **Images** : `GEOMED` du nœud, calibrées (I/F codé sur 16 bits, `REFLECTANCE_SCALING_FACTOR`)
  et corrigées de la distorsion du vidicon par les réseaux, 1000 × 1000. Lues par
  `read_pds3_detached` (étiquette détachée, `^IMAGE = ("fichier", 2)`).
- **Pointage** : le CK DISCONTINU du nœud (`vg2_ura_version1_type1_iss_sedr.bc`, SEDR, ~100
  pixels bruts annoncés), qui ne porte l'orientation qu'aux instants des prises : il se lit au
  compte d'horloge de FIN de pose de l'étiquette (`camera.discreteCk`), une heure convertie tombant
  4,4 s à côté. Décalage SYSTÉMATIQUE mesuré d'environ (−65, −300) px, rattrapé image par image.
- **Caméra MESURÉE, pas supposée** : échelle des images corrigées 133 000 px/rad (pic de
  corrélation d'une sphère éclairée sur les quatre images où le disque est entier, 0,88 à 0,92) ;
  **SUPERSEDED le 2026-10-07 : 128 000**, mesuré au limbe sur Titania (voir plus bas) ; cette
  corrélation est plate entre 127 000 et 136 000. Carte refaite à 128 000 : formes 0,793 contre
  0,783, radiométrie 0,535 contre 0,530 (0,405 contre 0,390 sans la moyenne des latitudes),
  28,4 % contre 28,2 % ; détail du palier 4k 3,5 % contre 2,6 % ;
  axes lignes +Y, échantillons +X, la seule des huit conventions qui place le Soleil du côté
  éclairé (prédit −156°, observé −167° sur les quatre images ; les autres à 50° et plus).
- **Le corps est une sphère** au rayon de sa fiche (`posekit.load_model`, pour un corps qui ne
  déclare AUCUN modèle ; un modèle déclaré et absent reste une erreur). Noyau de Miranda :
  `ura111.bsp` (même solution que l'éphéméride de Voyager, à 54 m de la version longue de 2,1 Go).
- **Pondération par la résolution** (`map.weightByResolution`) : chaque échantillon pèse aussi
  l'inverse du carré de son pixel au sol. Sans elle, les quatre vues lointaines (1,3 km/px),
  quatre fois plus riches en points, noyaient le détail des huit vues rapprochées (0,3 km/px) et
  la carte sortait floue. Option de recette : les cartes de Lutetia et de 67P ne bougent pas.
- **Mesuré**, 15 h (A) contre 16 h 40 (B), deux points de vue à 200° de longitude l'un de
  l'autre : formes **0,78 au décalage nul contre 0,12** décalées de 1 à 3°, radiométrie 0,53,
  28 % de la surface. **Repère vérifié sur les noms de l'UAI** (le gazetteer livré, en longitudes
  Est) : Arden, Inverness et Elsinore Coronae et Verona Rupes tombent sur leurs formations. Un
  premier témoin chiffré (contraste dans chaque couronne contre son demi-tour) a été ÉCARTÉ : il
  mesurait la résolution des images qui couvrent la zone, pas le terrain.
- Une image (`C2684623`) ne montre que le limbe : toutes ses visées passent les 70° d'émission,
  elle ne rend aucun point, à juste titre. Calée sur l'albédo géométrique visuel 0,32 (NSSDCA) ;
  1,4 % des valeurs saturent (les falaises les plus claires d'une lune claire). Domaine public.

**Ariel, par la même chaîne (2026-10-07).** Recette `ariel-voyager`, six images NAC de
`VGISS_7206` en deux séries indépendantes : 14 h 37 à 14 h 40 (A, phase 32°, 1,5 km/px) et
16 h 09 à 16 h 14 (B, phase 68°, 1,17 km/px). Trois choses ont été MESURÉES, et aucune n'était
celle de Miranda :

- **L'échelle est 128 000 px/rad, pas 133 000.** Le disque d'Ariel déborde du champ sur toutes les
  images : la corrélation d'une sphère éclairée y échange l'échelle contre le décalage (pic à
  110 000, r 0,75). Un cercle ajusté au LIMBE éclairé (RANSAC sur le bord du disque plein,
  versionné depuis : `pnpm pose:spice limb`, ci-dessous) rend 127 000 à 128 600 sur quatre images, insensible au seuil
  de 0,06 à 0,3. Le même ajustement donne 129 500 à 132 500 sur Miranda, triaxiale ; et la
  corrélation qui avait donné 133 000 y est PLATE (r 0,89 à 0,92 de 127 000 à 136 000). Sur Ariel,
  la carte à 128 000 bat celle à 133 000 sur les deux témoins (formes 0,535 contre 0,504,
  radiométrie sans la moyenne des latitudes 0,312 contre 0,243). La carte de Miranda a été refaite
  à 128 000 le 2026-10-07, et ses deux témoins s'améliorent (ci-dessus).
- **La marge sans donnée tirait le pointage** (`map.maskNoData`). Le zéro exact est la marge que
  laisse la correction géométrique (67 lignes en haut et en bas ; le ciel lit un bruit NÉGATIF,
  médiane −13). Comptée comme du ciel, elle décalait le disque tronqué d'environ 40 px : Melusine
  et Gwyn tombaient à côté de leurs cratères dans les images A et JUSTES dans les images B.
  `posekit.masked_xcorr` corrèle sur les seuls pixels valides. Radiométrie A/B 0,47 avant, 0,75
  après. **Option et non défaut, mesuré** : sur Miranda elle rend radiométrie 0,594 contre 0,530 mais
  formes 0,748 contre 0,783, donc pas une meilleure carte ; sans l'option, la carte de Miranda se
  reproduit À L'IDENTIQUE (décalages, comptes et témoins du journal d'origine).
- **Deux images écartées, avec leur raison** : `C2684344` (filtre UV : l'albédo livré est visuel,
  radiométrie 0,47 sans elle contre 0,43) et `C2684537` (aucun limbe dans le champ, seulement le
  terminateur : son décalage saute de (−36, 28) à (40, 168) px selon la méthode, rien ne le fixe).

Résultat : formes **0,484 au décalage nul contre 0,193** au mieux décalées, radiométrie 0,747,
19 % de la surface ; repère vérifié en projetant les cratères nommés DANS les images (Melusine,
Gwyn, Agape, Mab) puis sur la carte (Melusine, cratère clair, sur la tache claire). Pas de 0,1° :
la circonférence divisée par le pixel le plus fin donne 3 108 px. **L'albédo ne se porte pas** :
0,39 (NSSDCA) demande une luminance d'affichage de 1,014, donc 84,6 % de valeurs écrêtées ;
`compose-albedo-texture --max-saturated 1.4` (la saturation de Miranda) la plafonne à 0,791, et
Ariel s'affiche ainsi un peu MOINS clair que Miranda (0,827) alors qu'elle l'est plus. Mesuré à
côté, et laissé tel quel faute de décision : les mosaïques des lunes glacées de Saturne s'affichent
de 0,14 (Encelade) à 0,22 (Dioné), sans lien avec leur albédo ; la convention de `display-albedo.mjs`
ne vaut que pour les textures COMPOSÉES. 1k et 2k (source de 3 600 px). Domaine public.

**Titania, par la même chaîne (2026-10-07).** Recette `titania-voyager`, six images NAC en deux
séries : 09 h 10 à 09 h 15 (A, quatre filtres, phase 34°, 4,6 km/px) et 14 h 17 à 14 h 19 (B,
phase 70°, 3,4 km/px). Le disque y tient ENTIER dans le champ, et c'est là que l'échelle se
tranche : l'ajustement au limbe rend **127 234 à 127 521 px/rad sur les six images**, quand la
corrélation d'une sphère éclairée reste plate (pic entre 130 000 et 133 000). La recette garde les
128 000 d'Ariel, la même caméra, à moins d'un pixel du disque de Titania ; les 133 000 de Miranda
étaient donc 4 % trop forts, et sa carte a été refaite à 128 000. Formes **0,732 au décalage nul contre 0,492** au
mieux décalées (0,118 en moyenne), radiométrie 0,906, 21 % de la surface ; repère vérifié en
projetant les cratères nommés dans les images des deux groupes (Gertrude, Calphurnia, Ursula,
Jessica). Pas de 0,25° : le pixel le plus fin (3,4 km) ne porte que 1 458 px de circonférence,
donc **1k seulement**, et la 2k procédurale livrée jusqu'ici est retirée plutôt qu'agrandie.
Albédo 0,27 (NSSDCA), sous le plafond : 0,14 % de valeurs saturées. Domaine public.

**L'échelle au limbe, versionnée : `pnpm pose:spice limb <cible>` (2026-10-07).** La sonde qui a
tranché l'échelle de la caméra de Voyager est devenue une commande de l'outil, comme la sonde de
pose l'était devenue pour Mathilde. Sur chaque image de la recette (`images` et `map.images`),
`posekit.limb_circle` ajuste un cercle au bord du disque (plus grand objet au-dessus de 0,15 × le
99e centile, fermé et rempli ; bord gardé seulement contre une donnée VALIDE ; RANSAC, puis
moindres carrés sur les points retenus), divisé par le rayon angulaire du corps (rayon de la fiche,
distance des noyaux). Médiane des images dont le bord couvre au moins 90° et 200 points, comparée
à `camera.pixelScaleRad` : code 1 au-delà de 1 % (`--tolerance`), code 2 s'il reste moins de trois
images. Deux défauts payés en l'écrivant : un « cercle » plus grand que l'image est une DROITE, le
bord rectiligne d'un disque tronqué par le cadre, qui l'emportait sur l'arc du limbe (Ariel, deux
images perdues) ; et l'image UV d'Ariel rend 103 840, l'arc du terminateur l'emportant sur un limbe
sombre, ce que la médiane absorbe et que la sortie montre. **Garde** : `limb titania-voyager`,
médiane 127 367 sur six disques entiers, −0,49 % de la recette, TENUE ; **falsifiée** avec une
recette à 133 000 : −4,24 %, ROMPUE, code 1. Ne vaut que pour un corps presque sphérique : Miranda,
triaxiale, rend 129 860 à 132 218.

**Les archives des missions, lues le 2026-10-05** pour les cinq corps NASA, par le registre du PDS
(`pds.nasa.gov/api/search/1`, les 3 863 collections listées puis filtrées, la requête
`lid like … and …` étant refusée par l'API) :

| Corps              | Ce que la mission publie                                                                                                                                                                                                                                               | Servi par                        | Statut               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | -------------------- |
| Tempel 1           | le modèle de forme de Farnham et Thomas (`DIF-C-HRIV/ITS/MRI-5-TEMPEL1-SHAPE-V2.0`), aucune carte                                                                                                                                                                      | —                                | absence prouvée      |
| Donaldjohanson     | des spectres LEISA bruts et étalonnés, aucun produit dérivé ; **aucune collection d'images L'LORRI du survol** au registre (relu le 2026-10-05 : les seules données L'LORRI sont celles de Didymos ; « images L'LORRI brutes » écrit plus tôt le même jour était faux) | —                                | absence prouvée      |
| Didymos, Dimorphos | une table d'albédo RELATIF par facette du modèle SPC (`dart_shapemodel`, `data_derived_*`), sans question de repère                                                                                                                                                    | `pdssbn.astro.umd.edu` seulement | bloqué par la source |
| Arrokoth           | la carte d'albédo de Porter et al. 2024 (deux projections azimutales polaires, une par lobe, ses coordonnées de texture dans l'OBJ du même jeu), et les cartes d'albédo et de réflectance de `nh_derived:arrokoth_geophysics`                                          | `pdssbn.astro.umd.edu` seulement | bloqué par la source |

**Le blocage est mesuré, pas supposé** : les deux hôtes de l'UMD répondent HTTP 403 sur tout
`holdings/`, avec ou sans en-têtes de navigateur, depuis un service distant, et dans le navigateur
de l'utilisateur ; la racine du site répond 200 (témoin). Aucun miroir : PSI n'héberge pas ces
missions, et les copies de livraison de `pds.nasa.gov/data/pds4/releases/sbn/` ne portent que les
étiquettes et les inventaires. **Ce qui rouvrirait la question** : un `holdings/` de nouveau servi.
Didymos et Dimorphos passeraient alors par `bake-shape-colour.mjs` (valeur par facette) ; Arrokoth
demanderait en plus de livrer dans le glb les coordonnées de texture de Porter, puisque son repère
n'admet pas de projection en longitude et latitude.

**Trois outils nés de ce tri.** `scripts/compose-albedo-texture.mjs` compose des albédos
flottants en couleur selon les règles de la couleur cuite (rapports entre bandes gardés, un seul
facteur vers l'albédo publié, convention lue dans `scripts/display-albedo.mjs`, NoData jamais
mélangé), et ne lisse que la chrominance. Les membres d'un zip de 2,57 Go se lisent un à un par
requêtes Range. Et une bande flottante sort de sharp en TROIS copies : on la reprend par
`extractChannel(0)` après avoir vérifié que le fichier n'en porte qu'une.

**Ce qui ne tranche pas pour Éros**, et pourquoi il n'est pas dans la garde d'orientation : ses
cartes sont corrigées à phase nulle, donc sans ombrage, si bien que ni le recalage pente/variance
(qui donnait un miroir à 191°, r = 0,230) ni un témoin de luminosité ne mesurent quoi que ce soit.
Deux repères nommés lus à l'œil et le test des cratères sur le modèle tiennent la décision.

## Modèles de forme : la vraie forme, et la texture du corps drapée dessus

Un corps irrégulier dont un modèle de forme scientifique est publié l'affiche, au lieu d'une
sphère (règle de parité de l'utilisateur, 2026-09-22). La liste des corps qui en ont un fait foi
dans les fiches (`model`) et dans `THIRD_PARTY_NOTICES.md`, qu'un test confronte l'une à l'autre.
La sphère n'est jamais supprimée, seulement masquée : un modèle qui ne se charge pas laisse le
corps affiché.

- **La couleur.** Sans texture, la couleur est cuite par sommet à l'albédo publié
  (`scripts/bake-shape-colour.mjs`, Bennu, Éros, Psyché…). Avec une texture, le modèle est
  **drapé** de cette texture (`core/modelUv.ts`) : coordonnées tirées de la longitude et de la
  latitude de chaque sommet dans le repère du fichier, géométrie dépliée pour la couture à ±180°
  et les pôles, et le **même matériau** que la sphère, donc mêmes niveaux de détail, ombres et
  éclipses. ~30 000 sommets de couleur cuite ne gardent qu'une carte de 256 px ; la texture en
  garde des milliers. Un test confronte les coordonnées à celles de `THREE.SphereGeometry`.
- **Le repère.** Un drapé n'est juste que si le fichier et la carte partagent leur système de
  longitudes. Vérifié par corps : Phobos (le creux local le plus profond du modèle tombe sur le
  cratère Stickney, garde permanente sur le fichier livré, falsifiée en omettant `--z-up`) ;
  Vesta (relief Dawn et mosaïque USGS dans le même système Claudia double prime, texture livrée
  corrélée à 0,971 à l'aperçu USGS sans décalage). Thomas et Stooke comptent les longitudes des
  satellites vers l'**Ouest** (mesuré sur le Phobos de Thomas : Stickney à 50 pour 49,7° O) :
  `decimate-shape-model.mjs --west`, faute de quoi le corps sort en miroir sans erreur.
- **L'orientation.** La scène fait tourner le corps autour de son Y local. Le test exige l'axe de
  plus grande inertie à moins de 10° de Y quand le plus grand moment domine (plus de 3 %), sinon
  Y perpendiculaire au grand axe (corps en cigare comme Halley, presque ronds comme Protée). Les
  corps sans repère de rotation publié utile passent par `--principal` (axes principaux
  d'inertie) : Hypérion (rotation chaotique, grand axe sur le Z du fichier), Halley (« nord » le
  long du grand axe dans son modèle), Protée.
- **La taille.** Le maillage est mis à l'échelle du rayon du catalogue par son rayon
  équivalent-volume. Le test exige l'accord à 3 % ou à l'incertitude publiée ; un écart au-delà
  n'est admis que déclaré (`model.radiusMismatch`) quand les deux sont des grandeurs publiées
  différentes : Halley (diamètre effectif de la SBDB contre volume du modèle de Stooke, 4,58 km
  pour 5,5) et Hygie (diamètre IRAS de la SBDB contre modèle de Vernazza et al. 2020, 216,9 km pour
  203,6).
- **Les niveaux.** Un niveau n'est livré que si la source en contient le détail : les grilles de
  5° (Déimos, Amalthée, Protée, Halley) et les modèles DAMIT (Pallas, Hygie, Psyché) n'ont qu'un
  niveau léger, Hypérion n'a pas de 4k.
- **Les faces** pointent vers l'extérieur (volume signé positif), garde ajoutée quand le lecteur de
  grille a appris à inverser les longitudes.
- **La surface est fermée** (2026-10-04) : chaque arête bordée par exactement deux triangles, de
  sens opposés. Le regroupement de sommets qui produisait les niveaux laissait des trous, des
  arêtes non manifold et des faces retournées sur 38 des 49 niveaux, alors que toutes les sources
  mesurées en avaient zéro ; la scène les dessinait en triangles noirs. La réduction est désormais
  un effondrement d'arêtes (meshoptimizer, outil de build, jamais servi), suivi du retrait des
  « nageoires » (deux triangles sur les mêmes sommets en sens opposés, feuillet sans volume que
  l'effondrement laisse parfois) et d'un contrôle de fermeture : le script REFUSE d'écrire un
  niveau ouvert. Garde dans `shapeModels.test.ts`, sommets soudés par position, falsifiée sur
  l'ancien Éros 1k.
- **La recette est une donnée.** `scripts/shape-model-targets.json` porte, par corps, la source (cache,
  adresse vérifiée ou nom du jeu de données) et les options ; `pnpm shapes:generate` régénère tout.
  Ce qui appartient à la fiche n'y est pas recopié : les niveaux (`model.resolutions`), la cuisson
  (présente si `model.albedo` l'est) et le crédit embarqué dans le glTF (`model.credit.en`, que 19
  fichiers sur 24 remplaçaient par « source à documenter »). Les options n'étaient écrites nulle
  part : elles ont été **dérivées** en produisant chaque combinaison et en la comparant au fichier
  livré (distance moyenne de ses sommets à une version dense du nouveau maillage). La bonne
  coïncide à 0,1-1,7 %, la suivante à 3-17 % ; seule exception, `--z-up` devient sans effet après
  `--principal`. Deux pièges de cette mesure : normaliser par le rayon moyen des SOMMETS la rend
  dépendante de l'échantillonnage (une grille est dense aux pôles), et le pôle d'une grille doit
  être UN point (`cos 90°` vaut 6e-17 en flottant, et la soudure exacte laissait Vesta ouverte).
- **La couleur cuite se moyenne sur l'empreinte d'un sommet.** Prélever un pixel de carte par
  sommet mesurait le bruit de la carte : sur la couleur livrée de Bennu, deux sommets voisins
  étaient décorrélés (−0,02) pour 13,7 % d'écart. Bennu étant drapé de sa texture, cette couleur
  n'était d'ailleurs pas affichée, et elle n'est plus cuite. Éros et Ryugu gardent leur couleur
  mesurée, reportée depuis les fichiers du commit `3a36b12` et moyennée sur l'empreinte de chaque
  nouveau sommet (`bake-shape-colour.mjs --from`), parce que leurs cartes ne se relisaient pas ce
  jour-là ; une carte relue passe par la même moyenne (`lowPass`). [SUPERSEDED pour ces deux corps : la couleur de Ryugu, lue dans une figure, a été retirée le
  2026-10-04 et Éros est drapé de sa texture depuis le même jour ; Ryugu est drapé de sa carte ONC
  depuis le 2026-10-05. Aucun modèle livré ne porte plus de couleur cuite.]

## Halo lumineux — qui brille, et combien

Le palier de qualité `high` ajoute un halo autour des sources de lumière (Soleil, étoiles
ponctuelles, lumières de ville). Les paliers inférieurs n'en ont pas et rendent sans
`EffectComposer`. Deux fichiers : `components/systems/glowSelection.ts` (le contrat) et
`components/systems/GlowPass.ts` (la passe).

**Pourquoi il a été réécrit (2026-09-16).** L'ancien `UnrealBloomPass` donnait des halos
CARRÉS, pour deux raisons indépendantes : il choisissait ses sources par LUMINANCE (tout pixel
au-dessus de 0,85), fond de ciel compris — un JPEG dont les étoiles sont des blocs de compression
8×8, que le fond affiché à 1,4 faisait passer au-dessus du seuil ; et son flou (noyaux de 3 à
11 taps sur 5 mips, remontés en bilinéaire) laissait des plateaux carrés autour de chaque point.
Changer le seuil ou le rayon ne corrigeait ni l'un ni l'autre.

**La sélection est déclarative, par calques Three.js** — jamais par luminance :

- `markGlowSource(objet, gain)` : l'objet émet un halo, d'intensité `gain` (entrée de
  `GLOW_GAINS` dans `config/engine.ts`) ;
- `markGlowOccluder(objet)` : l'objet peut CACHER un halo — surfaces des corps, modèles de
  forme. Sans lui, le Soleil rayonnerait à travers la Lune pendant une éclipse ;
- le fond de ciel n'est sur aucun des deux : il ne brille plus, par construction.

Les calques s'AJOUTENT au calque 0, l'objet reste rendu normalement.

**La passe**, dans l'ordre :

1. **Sélection**, en demi-résolution, fond retiré : les occulteurs en noir (matériau de
   substitution) qui écrivent la profondeur, puis chaque classe d'intensité avec ses propres
   matériaux. Tout l'état touché (fond, calques de la caméra, matériau de substitution, couleur de
   fond, `autoClear`) est restauré à l'identique.
2. **Descente** : 13 taps (5 boîtes pondérées, Jimenez 2014), moyenne de Karis et seuil
   progressif (genou, UE4) au premier niveau seulement.
3. **Remontée** : tente 3×3 ajoutée niveau par niveau. Un halo ainsi construit est rond : il ne
   hérite d'aucune grille.
4. **Composition** : `scène + halo × force / (1 + 4 × luminance de la source)`. Le halo va
   AUTOUR de la source, pas dessus : sans ce facteur, le disque solaire blanchissait.

**Une intensité par source, pas un réglage global.** Mesuré : régler une force unique pour que
les villes retrouvent leur lueur rendait le halo solaire 2,6 fois plus fort. Chaque intensité
distincte reçoit donc son calque de classe (3 à 31). Toutes les classes sont rendues dans la MÊME
cible, par gain croissant ; après chaque classe, tout le tampon est multiplié (mélange
multiplicatif, `SCALE_FRAGMENT`) par `gain courant / gain suivant`, et par le dernier gain à la
fin. La contribution d'une classe subit toutes les remises à l'échelle qui la suivent, dont le
produit vaut exactement son gain — sans cible supplémentaire, et sans redessiner les occulteurs.
Les cibles sont en `HalfFloat` : un facteur > 1 n'y est pas écrêté.

**Réglages mesurés, pas choisis à l'œil** (capture `high`, DPR 2, 2026-09-16T00:00Z) :
énergie moyenne de la face nuit 5,19 avant la réécriture, 5,08 après ; anneau autour du disque
solaire (95–160 px) 10,4 avant, 10,7 après — avec, désormais, des halos ronds et plus aucun carré
dans le ciel.

**Coût** (A/B `perf-fps`, rendu logiciel) : la sélection en pleine résolution coûtait ~15 %
d'images par seconde, d'où la demi-résolution. Les classes d'intensité coûtent ensuite
~0,4 image/s (bureau et CPU bridé), rien en viewport mobile : ce sont les remises à l'échelle en
plein écran, que le rendu logiciel paie en remplissage. Chaque classe au gain différent de 1
ajoute un rendu filtré de la scène et un quad plein écran en demi-résolution.

**Faire briller un nouvel élément** : une entrée dans `GLOW_GAINS`, un appel
`markGlowSource(objet, GLOW_GAINS.xxx)` là où l'objet est créé — et `markGlowOccluder` sur tout
nouvel objet opaque qui doit pouvoir masquer un halo. Rien d'autre : ni seuil à régler, ni passe à
toucher. Deux sources de même gain partagent une classe (29 intensités distinctes au plus).

**Tenu par** `GlowPass.test.ts` : uniformes employés = déclarés = fournis pour les quatre
shaders ; les vraies couches (`buildLayers`) portent le bon marquage et le bon gain ; un faux
renderer vérifie l'ordre des rendus (occulteurs noirs, puis une classe par calque, jamais le
fond), que le produit des remises à l'échelle vaut le gain de chaque classe, et que l'état est
restauré. Chacun falsifié (douze mutations).

## Pages d'atterrissage par corps et vignettes de partage

**Les objets d'instrument ont leur page depuis le 2026-10-03.** Les onze sondes et les trois
interstellaires étaient les seuls objets nommés de l'application sans page ni vignette : une
décision écrite, juste à son époque (§ « Objets d'instrument navigables »), plus depuis.
`src/seo/instrumentLandingPage.ts` les rend par le même `renderLandingPage` que les corps et les
éclipses, dans les quatre langues, à `/{nom}/` : description, faits de lancement ou d'orbite cités
par leur source (`core/bodyFacts.ts`, la règle de la fiche), couverture du fichier Horizons LUE dans
le manifeste, et pour une sonde ce que l'archive du PDS déclare qu'elle embarque, identifiant
compris, ou la raison de son absence (Parker, JWST). Ils n'entrent PAS dans `CELESTIAL_CONFIG` : le
générateur lit `NAVIGABLE_TARGETS`, la table que la fiche lit déjà. **Une seule liste des adresses
qui ont une page**, `LANDING_PAGE_BODIES` (`config/navigable.ts`), lue par le permalien (qui GARDE
donc `/voyager1/` au lieu de le renvoyer à la racine) et confrontée aux pages générées par
`instrumentLandingPage.test.ts`. Le titre dit « trajectoire » et non « orbite » (`title.instrument`,
le même pour l'onglet, tenu par `titleParity.test.ts`). **La vignette ne peint pas de sphère** : un
point de la couleur du marqueur, comme l'application, puisqu'une sphère inventerait une forme que
rien ne publie. Son titre tient désormais dans sa colonne, ce que le nom de ʻOumuamua avait
montré en débordant, vu en REGARDANT la vignette : `cardTitleFit.test.ts` rasterise chaque titre
et exige qu'aucun pixel n'entre dans la marge (falsifié : quatre noms débordaient à 84 px fixes).
La taille reste 84 tant qu'un nom tient, donc aucune vignette de corps n'a changé d'un octet.

L'application est une URL unique : `?body=jupiter` est un paramètre, pas une route. Un moteur de
recherche ne peut donc classer qu'UN sujet pour tout le site alors que le catalogue en contient
une cinquantaine. `src/seo/` produit, au build, une vraie page indexable par corps
(`dist/jupiter/index.html`) plus le sitemap complet et une vignette de partage par corps
(`dist/social/jupiter.jpg`).

**Ce module n'est jamais chargé par l'application.** Il n'est importé que par le plugin
`bodyLandingPages()` de `vite.config.ts`, via `ssrLoadModule`, pour lire EXACTEMENT le même
catalogue que l'app sans copie intermédiaire. Rien de tout cela n'entre dans le bundle client —
c'est vérifiable en cherchant `renderSphere` dans `dist/assets/*.js`.

### Quatre contraintes qui ont dicté la forme

1. **Fichiers statiques, pas routes.** `dist/jupiter/index.html` est servi par l'hébergeur (Cloudflare Pages depuis le 2026-10-26, Firebase avant) avant le
   repli SPA `** → /index.html`. Aucun changement d'hébergement ; en contrepartie une page
   de corps ne peut pas porter `?body=` dans son URL.
2. **Pas de script en ligne.** La CSP est `script-src 'self'` sans `unsafe-inline` : impossible
   d'injecter le corps courant par un `<script>` généré. C'est le CHEMIN qui porte l'information,
   relu par `core/permalink.ts::bodyFromPathname` — d'où `e2e/bodyLanding.spec.ts`, qui vérifie
   ce comportement côté APPLICATION, là où les tests unitaires ne voient que le HTML.

   **Et le chemin est désormais ÉCRIT autant que lu** (`pathnameForBody`). Il ne l'était pas :
   ouvrir `/jupiter/` ciblait Jupiter, mais naviguer ensuite vers Titan écrivait `?body=titan`
   sur ce même chemin — une adresse qui nommait deux corps différents, et un lien partagé qui
   montrait la vignette du mauvais. Chaque sélection remonte maintenant à l'adresse indexable
   du corps par l'API History (`pushState` ou `replaceState`, voir ci-dessous), donc **sans
   rechargement** : vérifié par un marqueur JavaScript qui survit à toute la navigation et par
   zéro document HTML retéléchargé.

   **L'historique du navigateur (GAL-PRODUCT-015).** `ui/permalink.ts` mémorise le corps que décrit
   l'entrée d'historique courante. Choisir un AUTRE corps ajoute une entrée (`pushState`) ; tout
   le reste réécrit l'entrée courante (`replaceState`) : changement de date ou de mode, lecture du
   temps, partage, ouverture d'une formation, même corps choisi une seconde fois. Retour et Suivant
   (`popstate`) restaurent le corps, vue d'ensemble comprise, par la commande de sélection
   habituelle et sans ajouter d'entrée ; ils ne rejouent NI la date NI le mode, qu'un retour
   arrière ne doit pas remonter. Une visite guidée suspend l'écriture de l'adresse : ses vols
   n'ajoutent rien, et sa fin ajoute au plus l'entrée de la vue d'ensemble. Un saut de date qui
   attend ses octets retarde l'écriture jusqu'à son application, qui ajoute alors l'entrée.
   Retour vers une page d'éclipse ne rejoue ni la pause du pic ni le cadrage de l'éclipse : ils
   n'appartiennent qu'à l'OUVERTURE directe de cette page. Un Retour après un changement de langue
   réécrit l'adresse de l'entrée rouverte avec la langue choisie (le chemin décide de la langue au
   rechargement). Un Retour pendant une visite guidée ne change pas le corps suivi : la visite
   garde la caméra, et sa fin écrit l'adresse. Aucune action différée de la caméra (`whenSettled`)
   n'est armée par une restauration, donc aucune ne peut écraser une sélection plus récente.
   Limite connue : deux sélections faites pendant l'attente d'un même saut ne laissent qu'une
   entrée, celle du dernier corps.
   `serializePermalink` omettait déjà `?body=` quand le chemin nomme ce corps, donc l'omission
   se déclenche d'elle-même et l'URL cesse d'affirmer deux fois la même chose.

   Trois points qui ont demandé une décision :

   - **La vue d'ensemble est `/`, pas `/all`.** `/` EST le global : l'URL canonique
     d'`index.html`, et la seule que le sitemap annonce. `/all` répondrait (la réécriture SPA
     sert `index.html` pour tout chemin d'un segment) mais créerait une seconde adresse pour un
     contenu identique. `?body=overview` disparaît de la racine pour la même raison, tout en
     restant écrit depuis une page de corps, où il dit encore quelque chose.
   - **Le slash final n'est pas décoratif.** Les pages sont servies en `/jupiter/` et `/jupiter`
     répond 301 vers elle — mesuré en production. Écrire la forme sans slash ferait payer une
     redirection à chaque rechargement et à chaque partage.
   - **Le TITRE du document doit suivre**, sinon l'adresse et l'onglet disent deux choses
     différentes et un signet porte le mauvais nom. `ui/documentTitle` le remet à jour, localisé,
     et `src/seo/titleParity.test.ts` vérifie que la version anglaise est mot pour mot celle de
     la page statique sur TOUS les corps — sans quoi un rechargement ferait clignoter le titre.
     La divergence française est assumée : la page statique est anglaise par référencement,
     l'interface doit parler la langue du visiteur.

3. **Du contenu réel.** Chaque page porte la description du catalogue et les données mesurées de
   ce corps. Cinquante coquilles identiques seraient du contenu dupliqué, exactement ce que
   l'opération existe pour éviter.
4. **Un repère absent doit CASSER le build.** `replaceBetween`/`replaceAttrAfter` lèvent une
   erreur quand leur ancre a disparu du HTML. Un `replace` qui ne correspond plus est un no-op
   silencieux : il produirait cinquante et une pages portant le titre de l'accueil, sans rien
   pour le signaler. Une évolution de Vite ou d'`index.html` doit casser le build, pas le
   référencement.

### La vignette

`src/seo/socialCard.ts` est pur (pixels et chaînes) ; le décodage/encodage d'image vit dans le
plugin. La sphère est un vrai rendu — projection orthographique de la carte équirectangulaire du
corps, éclairage lambertien en linéaire, bord lissé, assombrissement centre-bord pour une étoile
qui émet au lieu d'être éclairée. Calcul JavaScript pur, sans GPU ni navigateur, donc
DÉTERMINISTE : même entrée, même image, en local comme sur le runner.

**Deux chemins de rendu**, selon ce que le catalogue donne au corps. `renderSphere` projette une
carte équirectangulaire ; `renderShape` rastérise un **modèle de forme** (glTF binaire) en
projection orthographique avec tampon de profondeur. Un petit corps n'a pas de mosaïque publiée —
il n'y en a pas pour Bennu — donc sa vignette sphérique n'était qu'une bille de sa teinte de
repli. Or ce qui l'identifie n'est pas sa couleur mais sa **silhouette**. Les deux chemins
partagent la même direction de lumière et le même ambiant : une vignette qui s'éclairerait
autrement se verrait dans une galerie de partages. Depuis le lot parité, `renderShape` lit aussi
la carte équirectangulaire du corps quand il en a une, pixel par pixel (depuis la PR #109 ;
« triangle par triangle » jusque-là), à la longitude et latitude du point de surface dans le repère
du fichier : Phobos et Vesta gardent leur texture sur leur forme, comme dans l'application. **Sans
texture, la couleur est celle du MATÉRIAU du fichier** (`baseColorFactor`, linéaire, depuis le
2026-10-06), soit la couleur cuite à l'albédo publié que l'application affiche. Jusque-là la
vignette prenait la teinte de repli de la fiche, d'une autre convention (la réflectance brute en
sRGB) : les dix corps à couleur cuite sortaient ~2,6 fois plus sombres que dans l'application, vu
en drapant Lutetia (94 contre 146 sur 255 à albédo égal). Test dans `socialCard.test.ts`, falsifié.

Deux pièges du rendu de forme, tous deux payés une fois :

- **Trier les faces arrière sur le sens de parcours à l'écran est faux ici.** La projection
  retourne l'axe Y, ce qui inverse le signe de l'aire : le tri gardait exactement les faces qui
  tournent le dos, dont la normale pointe à l'opposé de la lumière. La bonne silhouette sortait
  en **noir**, à l'ambiant seul. Le tri se fait sur la normale du MODÈLE (`nz > 0`), énoncé qui
  ne dépend d'aucune convention d'orientation d'écran.
- **Dans la VIGNETTE, l'échelle vient du rayon MAXIMAL, jamais de la boîte englobante** : tout
  le corps doit tenir dans le cadre. `Box3.getBoundingSphere` circonscrit la boîte, donc rend `√3`
  de trop pour un corps rond. Dans la SCÈNE, c'est l'inverse : le modèle est mis à l'échelle par
  son rayon **équivalent-volume**, celui que publient les catalogues. Le rayon maximal y affichait
  Bennu 15 % trop petit et aurait affiché Éros deux fois trop petit (cf. `core/modelFit.ts` et
  `docs/UNIVERSE_CATALOG.md` § Corps irréguliers). La vignette lit le niveau `2k` (chemin dérivé
  par `catalog.modelPath`) et la teinte `fallbackColor`, qui vaut la couleur MOYENNE cuite dans le
  modèle — la vignette reste unie, seule la scène porte les contrastes de surface.

Trois règles à ne pas défaire :

- **Les vignettes ne sont PAS sous `/assets/`**, où `firebase.json` déclare un cache immuable d'un
  an. Leur nom est stable et leur contenu réécrit à chaque build ; un an de cache dessus, c'est
  une vignette périmée qu'on ne peut plus corriger. Servies telles quelles, elles héritent du
  `max-age=3600` par défaut — vérifié en production.
- **`og:image:width`/`height` sont réécrites depuis `CARD_WIDTH`/`CARD_HEIGHT`**, pas laissées en
  dur. Ce sont les deux nombres sur lesquels un réseau social réserve sa place avant d'avoir
  téléchargé l'image.
- **Chaque corps doit avoir une texture de surface OU un `fallbackColor`.** Sans l'un des deux il
  sort en boule grise anonyme — une vignette pire que l'ancienne, parce qu'elle prétend montrer
  ce corps-là. Le repli neutre du code existe pour ne pas casser le build ; c'est un test qui
  empêche de s'en contenter.

Le build échoue si une vignette manque ou sort vide : sinon la page se déploie, la balise pointe
vers un 404, et l'aperçu de partage tombe silencieusement sur rien.

### L'anneau

Un corps dont le catalogue déclare `ring` (Saturne, et elle seule aujourd'hui) est rendu
différemment, parce qu'une Saturne sans anneaux est une boule beige de plus :

- **La vue est inclinée de 20°** (`RING_TILT_DEG`). Sans inclinaison, la carte équirectangulaire
  est projetée sans basculement : le plan équatorial est vu par la tranche et l'anneau sort en
  trait. C'est un CHOIX DE COMPOSITION, pas l'ouverture réelle des anneaux à une date donnée —
  ne pas le relire comme une donnée physique. Le même angle incline le globe ET l'anneau, sinon
  les deux ne décrivent plus le même équateur.
- **Le globe rétrécit, la carte ne s'élargit pas.** L'anneau va à 2,2 rayons : à taille de globe
  égale il passerait sous le texte. `RINGED_SPAN` (540 px) borne le système entier, contre 440
  pour un corps nu, et un test tient la marge avec `TEXT_LEFT`.
- **L'occultation se décide par pixel.** L'anneau est intersecté en tant que plan ; l'arc dont le
  z est supérieur à celui de la surface passe devant, l'autre disparaît derrière. C'est cette
  seule asymétrie qui fait lire l'image en trois dimensions.
- **Les paramètres viennent du catalogue et de la scène 3D**, jamais de valeurs écrites dans la
  vignette : rayons de `config.ring`, opacité et partage diffus/émissif de `createRingMaterial`
  et `_loadRingTexture`, ombre cylindrique du globe reprise du shader de l'anneau. La vignette
  décrit la même représentation que la scène, elle n'en invente pas une seconde.
- **Rendu au double puis réduit.** L'ellipse et sa découpe sur le globe sont des bords
  géométriques francs, très visiblement crénelés sinon. Un corps sans anneau garde le rendu
  direct, ce qui laisse ses octets inchangés — propriété vérifiée par comparaison d'empreintes :
  après l'ajout de l'anneau, une seule des cinquante et une vignettes avait changé.

**Limites connues.** Les octets produits ne sont identiques d'une machine à l'autre que si les
polices le sont —
le runner rend le texte en DejaVu Sans, un poste Windows en Segoe UI. La mise en page et les
chiffres suscrits tiennent dans les deux cas (vérifié à l'écran sur l'artefact déployé), mais ne
pas s'attendre à une comparaison d'empreinte entre local et production.

**Le segment de langue d'un chemin (2026-10-17).** `/fr/moon/` est la page française de la Lune,
et `/fr/eclipse/2026-08-12/` celle de l'éclipse : `core/localePath.ts` ôte le segment de langue
(dérivé de `LOCALE_PATH`) avant que `bodyFromPathname` et `eclipseFromPathname` lisent le reste,
et l'écriture le garde (choisir Titan depuis `/fr/moon/` écrit `/fr/titan/` ; la vue d'ensemble
reste `/`, aucune page `/fr/` n'étant générée). Avant, depuis le lot 20, ces pages démarraient sur
la vue d'ensemble et à la date du jour, sans rien d'anormal à l'écran ; mesuré en production, et
trouvé par le lien « Le voir dans Galaxy » des pages des grands lieux. Gardes :
`src/core/localePath.test.ts` (quatre langues, corps et éclipse ; falsifiée),
`e2e/placeAddress.spec.ts` (`/fr/moon/?place=…`, falsifiée).

## Pages d'éclipse

Une page par éclipse solaire ou lunaire de la fenêtre **fixe** 2024-2035 : 53 pages,
`/eclipse/2026-08-12/`. Même contrat que les pages de corps ci-dessus (fichier statique, pas de
script en ligne, contenu réel, repère absent = build cassé), avec un rendu commun,
`renderLandingPage`. La factorisation a été vérifiée en comparant l'ancien et le nouveau rendu
sur le vrai `dist/index.html` : les pages de corps, autant que de corps, identiques octet pour octet.

Les décisions, validées avant le code :

- **Le chemin porte le JOUR UTC, rien d'autre.** Deux éclipses ne tombent jamais le même jour
  (vérifié sur les 53). Pas le type : astronomy-engine pourrait reclasser une éclipse limite, et
  une URL déjà indexée ne doit pas en dépendre.
- **Fenêtre fixe, pas glissante.** Une fenêtre glissante sortirait chaque éclipse passée du
  sitemap et laisserait son URL indexée en 404.
- **La date du pic n'est écrite nulle part.** Le build parcourt la fenêtre avec
  `findUpcomingAstronomicalEvents` ; l'application recalcule l'éclipse du jour lu dans son chemin
  (`core/eclipsePages.ts::eclipseFromPathname`), par la même fonction. Écart mesuré entre les
  deux : **1 ms au plus** — la recherche itérative ne converge pas au même bit selon son départ.
- **L'adresse reste `/eclipse/…` tant que l'état décrit l'éclipse** (corps cadré, date à moins
  d'une minute du pic, `eclipseStillDescribed`) ; au premier changement elle devient le
  permalien ordinaire, `/jupiter/?mode=educ&date=2026-08-12T17:45:46Z`, qui porte la date réelle. La
  lecture est mise en pause à l'arrivée, comme depuis le panneau d'événements, sinon l'horloge
  ferait sortir l'état de l'éclipse d'elle-même. Le titre de l'onglet suit l'adresse.
- **Le corps cadré** (Terre pour une éclipse solaire, Lune pour une lunaire) vient de
  `eventFocusBody`, désormais dans `core/astronomicalEvents.ts` : panneau et pages appliquent la
  même règle. La vignette de partage est celle de ce corps.

**Service worker, défaut livré puis corrigé** : les deux règles PWA qui protègent les pages de
corps (`globIgnores`, `navigateFallbackDenylist`) étaient écrites pour UN segment de chemin. Les
pages d'éclipse en ont deux : elles étaient précachées (installation hors ligne de 1,1 à 3,1 Mio)
et, chez un visiteur déjà équipé du service worker, remplacées par l'`index.html` en cache — les
balises de tête de l'accueil. Ni les tests, ni l'e2e, ni le build ne l'ont vu ; c'est la ligne
`precache 80 entries` du build qui l'a trahi. Les règles vivent désormais dans
`src/seo/pwaRouting.ts`, et `pwaRouting.test.ts` les confronte à TOUTES les pages générées.

**Piège trouvé en falsifiant** : `Date.parse` accepte `2026-02-31` et le reporte au 3 mars —
jour d'une vraie éclipse totale de Lune. Le seul garde-fou est l'égalité finale entre le jour
réécrit de l'éclipse trouvée et le segment lu ; une vérification par aller-retour ajoutée en plus
était redondante et a été retirée quand sa mutation a survécu.

### Une Lune éclipsée est cuivrée, et se regarde depuis la Terre (2026-09-16)

Jusqu'à cette date, les 26 pages d'éclipse lunaire s'ouvraient sur un **disque noir**. Deux
défauts indépendants, chacun suffisant à lui seul :

1. **L'ombre était neutre.** Dans l'ombre d'un corps qui a une ATMOSPHÈRE, il reste la lumière
   réfractée par cette atmosphère, débarrassée de son bleu. `core/eclipse.ts` la modélise :
   `computeUmbralShadow` (CPU, mode Éducatif) et `eclipseShadowAt` (GPU, Explo) rendent un
   facteur **RVB**, plus un scalaire. L'occulteur réfracte si sa couche `atmosphere` existe
   (`CelestialObject.refractsLight`, lu depuis le catalogue) : la Terre sur la Lune est cuivrée,
   la Lune sur la Terre reste neutre (`MIN_LIGHT_ATTENUATION`).
2. **La caméra regardait la nuit lunaire.** Seule la face tournée vers la Terre est éclairée par
   cette lumière. `eclipseViewFrom` (core/eclipsePages.ts) impose, sans angle explicite dans
   l'adresse, de cadrer la Lune depuis la Terre (`CameraSystem.viewFromBody`, angles calculés par
   `core/viewAngles.ts`, vérifiés par aller-retour contre la conversion de Three.js).

**Teinte : mesurée, pas choisie.** Pixel par pixel sur une photographie NASA de totalité (3 mars
2026, aucun pixel saturé), en LINÉAIRE et normalisée en luminance, par quintile de clarté :
R/V passe de 1,8 au bord de l'ombre à 27 en son cœur. `umbralTint(profondeur)` ajuste ces cinq
points (`UMBRA_TINT_FIT`, source unique : le shader lit les mêmes coefficients). La PROFONDEUR se
prend sur la géométrie (`umbralDepth` : séparation rapportée au rayon angulaire de l'ombre), parce
que la fraction occultée sature à 1 dans toute l'ombre et ne distingue plus le bord du cœur.

**Niveau : choisi, mais borné par la mesure.** Physiquement, la Lune totalement éclipsée vaut
~1/60 000 de la pleine Lune (−0,8 contre −12,7 en magnitude) : rendu à exposition unique, c'est
noir. Sur la seule photographie en UNE exposition montrant le limbe éclairé ET l'ombre (ISS,
7 septembre 2025), le limbe est saturé, donc le rapport y est ≤ 0,15. `UMBRA_REFRACTED_LIGHT` =
0,10, et mesuré à l'écran : 0,091 entre la Lune éclipsée et la même Lune la veille.

**Piège trouvé en falsifiant l'e2e** : sur une éclipse PARTIELLE (2026-08-28), le cadrage par
défaut montre déjà la face éclairée — le test passait sans le cadrage imposé. Sur la totale du
3 mars 2026, rouge/bleu mesure 4,1 avec, 1,5 sans ; c'est cette page que teste
`e2e/eclipseLanding.spec.ts`.

**Corrigé le 2026-10-08 (ligne 45.2) : la pose n'était pas toujours appliquée, et quand elle
l'était, la caméra se trouvait DANS la Terre.** La garde lisait une Lune grise (rouge/bleu 1,36)
une fois sur plusieurs, sur les seuls Xeon de la CI. La sonde `?debug-eclipse` (étendue ce jour :
uniformes liés au programme, date appliquée, exposition, corps devant la caméra) a écarté le
matériau (uniformes identiques et bien liés dans les deux cas) et montré deux défauts :

1. **La pose attendait le vol par un sondage plafonné à 3 s d'horloge murale.** En rendu
   logiciel, l'envoi d'une texture 8k fige une image plusieurs secondes : le plafond expirait
   pendant le vol, la pose s'appliquait, puis l'arrivée du vol l'écrasait (sonde : caméra à la
   distance et dans la direction d'approche par défaut). `CameraSystem.whenSettled` exécute
   désormais l'action à la fin RÉELLE du vol (arrivée, ou annulation par un changement de mode),
   pour la pose d'éclipse comme pour les angles d'un permalien partagé ; le sondage est retiré.
   Mesuré par A/B simultané en CI, garde seule, 36 tirages par copie : 21 échecs sur 180 sans le
   correctif (tous sur Xeon sauf deux), 0 sur 108 avec, dont six machines Xeon.
2. **La pose gardait la distance courante.** En Éducatif la Lune est à 1,76 unité de la Terre,
   de rayon 1, et était cadrée à 2,0 : la caméra était à 0,24 du centre de la Terre, et ce qu'on
   voyait dépendait des coques terrestres dessinées depuis l'intérieur. `viewFromDistance`
   (`core/viewAngles.ts`) la garde à 1,15 rayon de la Terre, là où se tient un observateur.

## Faits sourcés : ce que la fiche et la page d'un corps affichent

**Le libellé suit la grandeur que la source déclare (2026-10-03).** Un champ ne dit pas la même
chose d'un corps à l'autre : `meanTempC` est une moyenne pour la Terre (NSSDCA, « Mean
Temperature »), une moyenne au niveau de 1 bar pour une géante (la même note : « or for the gas
giants at the one bar level »), la température effective pour le Soleil, et une température de
surface pour Encelade et Triton (NASA Science : « the surface temperature is… », « found surface
temperatures of… »). `rotationPeriod` est sidérale pour une planète (« relative to the fixed
background stars ») ou une rotation synchrone, synodique pour un petit corps de la SBDB (« body
rotation period (synodic) », le `desc` de la base, désormais gardé dans le relevé), prise à 16° de
latitude pour le Soleil, et sans adjectif quand l'article source n'en écrit pas (Néréide, Quaoar).
La fiche et les pages publiques écrivaient « température moyenne » et « rotation sidérale » pour
tous. `core/factQuantity.ts` rend la clé du libellé exact depuis la provenance, une règle et deux
lecteurs (`t()` pour la fiche, le dictionnaire de la langue pour les pages). Gardes :
`src/config/factQuantity.test.ts` confronte chaque libellé à la phrase, au champ ou à la citation
de sa source dans le relevé livré (falsifié trois fois : SBDB dite sidérale, la précision de
surface d'Encelade retirée, la température effective du Soleil dite moyenne) ;
`src/ui/bodyInfo.test.ts` le lit sur la fiche rendue.

Rayon, masse, gravité, température moyenne, distance, périodes, rotation, obliquité et nombre de
lunes sont des affirmations scientifiques. Chacune porte une provenance dans le catalogue, à côté
de la valeur que la simulation lit (`realData.sources[champ]`, type `FactProvenance`) :

- **source** : identifiant du registre `src/registry/providers/` (une fiche JSON par fournisseur
  depuis le lot 7 phase 1 ; `src/config/factSources.ts` en reste la façade et dérive
  `FACT_SOURCES`) : fiches NASA NSSDCA, tables
  JPL SSD des satellites, JPL SBDB, Horizons, pages NASA Science, articles et prépublications
  nommées comme telles). Jamais Wikipédia, qui reste seulement le lien « En savoir plus » ;
- **méthode** : `measured` (valeur de la source) ou `derived` (masse = GM/G avec G CODATA 2018,
  gravité = GM/R², rayon = diamètre/2, obliquité depuis le pôle publié, distance et période des
  petits corps depuis leurs éléments Horizons) ; `detail` dit ce que la source mesure exactement
  (rayon équatorial à 1 bar, période de courbe de lumière incomplète…) ;
- **asOf** pour un fait qui évolue (nombre de lunes), **uncertainty** quand la source la publie
  (affichée à partir de 5 % relatifs), **citation** pour la référence d'origine d'une base.

**Une seule règle d'affichage**, `src/core/bodyFacts.ts`, partagée par `ui/bodyInfo.ts` et
`seo/bodyLandingPage.ts` : hors sujet pour le `kind` (étoile : distance, période, lunes ; lune :
lunes) → absent ; déclaré `unknown` → marque « n/a » avec la raison, et cette déclaration prime sur
la valeur de simulation ; valeur sans provenance → jamais publiée, « pas encore sourcée ». Deux
raisons distinctes : aucune valeur publiée unique (une plage, une limite supérieure) ou
`NOT_YET_SOURCED` (Galaxy n'a pas encore rattaché de source). La fiche numérote les sources comme
des notes et les liste dans un bloc repliable ; la page publique omet les champs non affichés et
liste ses sources ; `/sources` compte depuis le catalogue ce qui est affiché, dérivé ou en attente.

**Confrontation aux sources.** `scripts/snapshot-fact-sources.mjs` (`pnpm facts:snapshot`, cache
dans `.cache/fact-sources/`, `--offline`) lit les tables elles-mêmes et écrit
`src/config/factSources.snapshot.json`, importé par les tests seulement. Pour un article, il
vérifie que chaque phrase citée figure MOT POUR MOT dans le texte publié (résumé arXiv, page
d'éditeur lue par curl car Nature sert un défi JavaScript au `fetch` de Node, tableau d'un PDF par
pdftotext). `src/config/factProvenance.test.ts` compare ensuite chaque valeur citée à sa ligne,
refuse une valeur affichable sans provenance, une source hors registre ou orpheline, un fait
évolutif non daté, une provenance sur une valeur non affichée et une citation SBDB différente de
la référence de la base. Pièges trouvés en la construisant : la page NASA Science de Saturne
porte « 274 » dans ses métadonnées et « 293 … as of August 2026 » dans son texte (la phrase datée
fait foi) ; la colonne P de la table JPL des éléments moyens est anomalistique (Io 1,7627 j contre
1,7691 j sidéraux), d'où les périodes lues dans les fiches NSSDCA des satellites ; le GM de la SBDB
pour Itokawa ne correspond pas à la masse publiée que ses propres notes citent.

### L'obliquité d'un satellite se DÉRIVE d'un pôle publié (lot 23)

Aucune table d'agence ne publie l'obliquité d'un satellite. Les fiches NSSDCA la publient pour
onze corps et pour eux seuls (les huit planètes, Pluton, la Lune, et le Soleil, dont les 7,25°
sont l'inclinaison de son équateur sur l'écliptique, pas sur une orbite qu'il n'a pas). Ce qui EST
publié pour une lune, c'est son PÔLE : le rapport du groupe de travail de l'UAI sur les éléments
de rotation, que NASA NAIF livre sous forme lisible par une machine (`pck00011.tpc`, fournisseur
`naif-pck`). L'obliquité s'en dérive, exactement comme elle se dérivait déjà du pôle SBDB pour les
sept astéroïdes dont la base publie un pôle.

Le calcul vit dans `src/core/iauPole.ts`, module pur : **angle entre le moment cinétique de
rotation et la normale de l'orbite**. Le relevé (`pnpm facts:snapshot`) conserve les COEFFICIENTS
du noyau, jamais un pôle calculé, parce qu'un pôle dépend de l'instant. La normale vient de là où
l'orbite du corps est décrite : les éléments écliptiques que sa fiche déclare, ou astronomy-engine
pour les quatre lunes galiléennes, que la fiche ne décrit pas puisque c'est lui qui les place.

**Trois pièges, chacun payé, chacun tenu par `iauPole.test.ts`**, qui confronte les ONZE
obliquités publiées par la NSSDCA à celle qu'on dérive, sans un seul nombre écrit à la main (les
orbites viennent d'astronomy-engine, la valeur attendue du relevé) :

1. **le pôle n'est pas une constante.** Le modèle est un polynôme du temps PLUS une somme de
   termes trigonométriques. Pour la Lune, le premier vaut à lui seul 3,2° : l'ignorer ne donne pas
   un pôle approché, il donne un autre pôle ;
2. **les arguments de ces termes sont linéaires pour six systèmes et QUADRATIQUES pour celui de
   Mars.** Les lire comme des couples quand ce sont des triplets déplaçait le pôle de Mars de 3°
   en déclinaison : 22,98° d'obliquité là où la NSSDCA publie 25,19, et Deimos, dans la foulée, à
   3,5° au lieu de 0,002. Le relevé livre donc chaque argument comme un TABLEAU de coefficients ;
3. **le pôle nord de l'UAI n'est pas la direction du moment cinétique.** Pour un corps en rotation
   rétrograde (Vénus, Uranus, Triton, les lunes d'Uranus), le corps tourne dans le sens horaire
   autour de ce pôle, et c'est son antipode qui porte le moment cinétique. Le signe se lit dans la
   vitesse du méridien d'origine, jamais deviné : sans lui, Uranus rend 82,23° au lieu de 97,77 et
   Triton 179,5 au lieu de 0,5.

Falsifié quatre fois, chacune rouge pour sa raison : signe rétrograde ignoré (Uranus et Vénus),
termes trigonométriques ignorés (Mars et la Lune), arguments de Mars mis à plat et relus par
couples (Mars). Le quatrième cas, tronquer le coefficient quadratique lui-même, reste VERT sur la
fenêtre de la garde : sur vingt ans autour de J2000 ce terme pèse moins que le seuil, et c'est le
PAIRAGE qui compte, pas le degré.

### Une raison de ne pas publier est confrontée à sa source, comme une valeur (lot 23)

« La base des petits corps ne publie pas de température » est une affirmation SUR UNE SOURCE. Non
vérifiée, elle ne vaut pas mieux qu'un chiffre sans provenance, le défaut que les faits sourcés
avaient réglé pour les VALEURS au lot 4. Le relevé porte donc de quoi trancher, et `factProvenance.test.ts` tranche, dans
les deux sens :

- les fiches NSSDCA des satellites déclarent si elles publient une température
  (`publishesTemperature`, calculé sur la SECTION des satellites pour la fiche de Mars, dont la
  planète en a bien une) ; la table JPL des paramètres physiques livre ses INTITULÉS de colonnes ;
  la SBDB livre les NOMS de tous ses paramètres physiques ;
- une raison ne peut pas dire « personne ne publie » d'un chiffre qui est dans un de ces relevés ;
- symétriquement, une obliquité manque EXACTEMENT là où le noyau de NAIF ne publie pas de pôle
  (Hypérion, Néréide et les quatre petites lunes de Pluton, dont la rotation n'a pas d'éléments
  publiés), et une fiche dont le noyau publie un pôle doit afficher une obliquité ;
- quand une page de la NASA publie une PLAGE plutôt qu'une moyenne (Phobos, Rhéa, Éris), la fiche
  écrit une raison qui cite ces mêmes bornes, et le test vérifie chaque borne dans les quatre
  langues ;
- quand une raison cite les nombres d'un article (le limbe elliptique de Haumea, la taille du
  système d'Orcus), ces nombres doivent figurer dans les citations que `facts:snapshot` a
  retrouvées mot pour mot dans l'article.

**Un champ peut porter une valeur ET une raison de ne pas l'afficher, mais seulement trois.** La
scène lit l'obliquité pour orienter un corps, le rayon pour décider d'une approche de surface et
la masse pour le mouvement du parent : `SIMULATION_ONLY_FACTS` (`core/bodyFacts.ts`) les déclare,
et `catalogueCompleteness.test.ts` refuse tout autre champ dans ce cas. Quatre gravités de surface
traînaient ainsi, non publiées et lues par personne.

### Une date de lecture appartient à la RÉPONSE, pas à l'exécution (lot 25)

`factSources.snapshot.json` portait **un seul `retrieved`**, écrit avec `new Date()` à la fin du
relevé. Un cache chaud en héritait : le fichier livré au lot 23 annonçait le 2026-09-28 pour les
huit réponses d'articles lues le 2026-09-20 (six résumés arXiv, la page Nature et le PDF d'Haumea,
soit neuf fichiers de cache datés du 20, le PDF en occupant deux). Ce n'était pas une note interne :
**vingt fiches AFFICHAIENT cette date d'exécution** derrière leur nombre de lunes, dans les quatre
langues et sur les pages par corps.

La règle, et elle tient en une phrase : **une réponse est horodatée quand elle arrive, et plus
personne ne demande l'heure ensuite.**

- **Chaque réponse mise en cache porte sa date** dans un fichier voisin (`<clé>.at`), écrit à
  l'instant où elle arrive. C'est le seul moment où l'heure courante EST la date de lecture.
- **Une entrée déjà en cache sans voisin** est datée de la date d'écriture de son fichier, puis
  FIXÉE à côté d'elle. C'est un relevé, pas une supposition, et il ne coûte aucune requête : c'est
  ce qui a permis de retrouver le 2026-09-20 de ces huit réponses au lieu de le perdre.
- **Tout objet du relevé qui cite une `url` porte un `retrieved`.** `assertEveryUrlDated` refuse
  d'écrire un relevé daté à moitié, et il nomme le chemin fautif.
- **La date d'une SECTION est dérivée de ses réponses**, jamais écrite : `retrieved` est un tableau
  des jours distincts, triés, où cette section a été lue. Une section lue en deux fois en porte
  deux, et `articles` en est un cas réel. Une date unique pour dix sources était le mensonge
  d'origine ; une date unique par section en serait un plus petit.
- **Ce qui s'affiche suit.** Quand une source ne date pas son chiffre, la fiche affiche la date de
  LA RÉPONSE qui le porte : `sbdb[corps].retrieved` pour un nombre de satellites de la SBDB,
  `nasaMoonCounts[planète].retrieved` pour une page de la NASA qui a perdu son « as of ». Quand la
  source date son chiffre, c'est SA date qui gagne (« as of August 2026 »).

**Le cas particulier hors ligne a disparu**, et c'est un signe que la correction est à la bonne
profondeur : le relevé recopiait l'ancien `retrieved` quand il tournait sans réseau, pour ne pas
produire de diff. La date venant maintenant du cache, une régénération sans réseau rend
exactement le même fichier, sans rattrapage.

**Trois familles de gardes, dont une vise la CAUSE** (`src/config/factSourceDates.test.ts`,
mécanisme éprouvé sur un vrai cache temporaire) : un cache chaud garde sa date ; le relevé livré
annonce, section par
section, exactement les dates de ses propres réponses, recalculées depuis elles ; et **le script du
relevé ne lit l'horloge nulle part**, le seul endroit qui en a le droit étant celui qui horodate une
réponse qui arrive. Cette dernière garde compte le CODE et non les commentaires : sans cela elle
accusait l'en-tête du module, qui cite `new Date()` pour expliquer le défaut, et un garde qui
accuse une phrase est un garde qu'on finit par désarmer.

**Et `tsc` tient la porte** : les trois endroits qui lisaient la date globale demandent
désormais celle d'une entrée ou celle de toutes (deux dans `factProvenance.test.ts`, un dans
`vite.config.ts`), donc un relevé à l'ancienne forme ne compile plus. La faute ne peut pas
revenir en silence.

**Et une réponse qu'une source REFUSE de servir se reprend, en le disant.** Par défaut le relevé
échoue, et cela ne change pas : une source muette ne doit pas produire un relevé silencieusement
incomplet. Mais `--carry-over-unavailable` demande explicitement de REPRENDRE du relevé précédent
l'entrée qu'on n'a pas pu relire, avec `retrieved: null` et `carriedOver: true`. La reprise passe par
un `entry(section, clé, lecture)` partagé, et **une seule section l'utilise aujourd'hui**, celle où
le besoin s'est présenté : les autres échouent, drapeau ou pas, tant qu'un deuxième cas réel ne
force pas l'abstraction. Le besoin est
mesuré : le 2026-09-28, quatre fiches du Master Catalog du NSSDCA (Cassini, Rosetta, BepiColombo,
Hayabusa2) ont servi leur page « Errors and Messages » en HTTP 200 pendant plus de sept heures, les
mêmes quatre à chaque tour, quel que soit le client HTTP et par toute autre adresse du site, tandis
que les sept autres répondaient. Leur date de lecture n'existait plus nulle part, le cache ayant été
vidé : elle s'écrit donc ABSENTE plutôt que devinée, ce qui est le contraire de la faute corrigée
ici. Quatre gardes l'encadrent : la liste des reprises est ÉNUMÉRÉE dans le test, une reprise de
plus comme une reprise de moins la fait rougir, une entrée sans date doit se déclarer reprise, et
**aucun fait affiché ne peut tenir sa date d'une reprise**. Cette liste doit se vider dès que la
source répond.

### Les objets d'instrument : deux familles de faits, et une date

Les onze sondes et les trois objets interstellaires portent une fiche comme n'importe quel
corps, mais pas les mêmes grandeurs. `core/bodyFacts.ts` le DÉCLARE au lieu de le déduire de
l'absence de valeur : une sonde a une date de lancement, un lanceur, un site de lancement et une
masse, un interstellaire une excentricité, une périhélie, une première observation et une
magnitude absolue, et aucune des deux familles n'a de
rayon, de gravité, de lune ni d'orbite fermée. `notApplicableFacts` soustrait donc l'ensemble
complet des champs, et la réciproque vaut pour le catalogue. Le piège est dans l'union : la
masse d'une sonde est la MÊME grandeur que celle d'une planète, et la déclarer propre à la
couche instrument l'efface de tout le catalogue — 40 valeurs disparues d'un coup, attrapé par
`factProvenance.test.ts`.

**Un fait peut être une DATE, ou un NOM.** `FactValue` est une union fermée de cinq natures
(trois jusqu'au lot 51, voir « L'atmosphère des géantes » ci-dessous) : nombre, intervalle publié,
maxima par bande de latitude, date de calendrier, nom propre. Encoder une date en nombre aurait rendu la fiche JSON
illisible et laissé `displayedUncertainty` calculer une incertitude relative sur un instant. Les
pages publiques, elles, ne décrivent que des corps du catalogue, dont les faits sont des nombres
ou des intervalles ou des bandes de latitude : elles écartent explicitement les autres natures au
lieu de le supposer.

La troisième nature est arrivée au lot 10 (2026-09-22), et c'était une décision de modèle, pas
une corvée. Le lanceur et le site de lancement ne sont pas des nombres, et le modèle avait été
fermé pour refuser le texte libre. Deux voies s'offraient. Publier une raison de non-publication
aurait été FAUX : le NSSDCA publie ces deux champs. Ouvrir le modèle au texte libre aurait défait
ce que la fermeture protégeait. La nature `name` se tient entre les deux : c'est **la chaîne que
la source écrit, recopiée à l'identique**, jamais traduite ni composée (« Titan IIIE-Centaur »,
« Kourou, French Guiana », y compris dans l'interface française), et `factProvenance.test.ts` la
compare caractère pour caractère au relevé, sans tolérance ni normalisation. Une phrase écrite
par nous ne passerait pas cette garde. Falsifié : un tiret retiré d'un lanceur, un site traduit
en français, tous deux rouges.

**L'atmosphère des géantes : des points, pas un profil (lot 51, 2026-10-15).** Les fiches du
NSSDCA de Jupiter, Saturne, Uranus et Neptune publient un bloc « Atmosphere » de POINTS : la
température à 1 et à 0,1 bar, la masse volumique à 1 bar, la hauteur d'échelle et la masse
molaire moyenne. Le relevé des faits les lit (`atmosphere` de chaque géante dans
`factSources.snapshot.json`), les fiches du registre les portent avec leur source, et la fiche
de l'application comme la page publique les affichent, sur les quatre et sur aucun autre corps
(`src/ui/bodyInfo.test.ts`). Trois décisions :

- **Un intervalle publié reste un intervalle.** La fiche de Neptune écrit « Scale height: 19.1 -
  20.3 km » et « Mean molecular weight: 2.53 - 2.69 ». D'où la quatrième nature de `FactValue`,
  `range`, écrite `[min, max]` dans la fiche JSON : son milieu, ou un milieu « ± demi-largeur »,
  publierait un nombre que la source n'écrit pas. `factProvenance.test.ts` exige les deux bornes
  exactes, et refuse un nombre là où la source publie un intervalle. Falsifié : une borne
  changée, et l'intervalle réduit à son milieu, tous deux rouges.
- **Deux températures à 1 bar, et l'écart se dit.** La table principale du même catalogue
  (« Mean Temperature », « for the gas giants at the one bar level » selon sa note de
  définition) donne une autre valeur que la fiche de chaque géante : 0,85 à 2,15 K d'écart. Les
  deux sont affichées, et la ligne de la fiche porte l'autre valeur et l'écart
  (`core/bodyFacts.ts::oneBarTemperatureGap`, lu par la fiche et par la page). Le choix est celui
  de l'utilisateur (2026-10-15), plutôt que de n'en garder qu'une.
- **Les vents s'écrivent comme la source les publie** (ajoutés le 2026-10-15, forme choisie par
  l'utilisateur) : une seule ligne « Vents », en plage pour Uranus et Neptune (« 0 à 250 m/s »,
  `[0, 250]`) et par bande de latitude pour Jupiter et Saturne (« jusqu'à 150 m/s sous 30° de
  latitude, 40 m/s au-delà », écrit `{belowLatDeg, belowMaxMs, aboveMaxMs}`, cinquième nature de
  `FactValue`, `latitudeBands`). Le relevé exige la MÊME frontière de latitude sur les deux lignes
  de la source et échoue sur toute autre écriture. Garde falsifiée : un maximum et une borne
  changés, la reconnaissance des bandes désarmée.

La page publique ne réécrit pas les décimales de la source : « 27 km » reste 27 et non « 27,0 »,
comme sur la fiche (garde de parité page/fiche, falsifiée).

**Ces six faits sont applicables aux seuls corps qui se DÉCLARENT géante (2026-10-28).** La fiche porte
`atmosphereClass: "gas-giant"` (vocabulaire fermé du schéma d'entité) ; `core/bodyFacts.ts::notApplicableFacts`
range les six champs (`GAS_GIANT_ATMOSPHERE_FACTS`) parmi les faits hors sujet de tout autre corps, et
traite un fond d'étoiles (`kind: skybox`) comme sans aucun fait. Avant cela `pnpm inventory:gaps` les comptait
manquants sur 78 corps sur 102 : la règle les supposait valables partout, alors que la fiche du NSSDCA ne
les publie, « au niveau de 1 bar », que pour les géantes. `src/config/gasGiantAtmosphere.test.ts` tient les
deux bords (un corps qui publie une de ces valeurs doit se déclarer géante ; une géante déclarée doit les
publier toutes), falsifié. SUPERSEDED le 2026-10-28 pour la dernière phrase de ce paragraphe, qui disait que la pression ou la
hauteur d'échelle de Vénus, de la Terre et de Mars étaient « une autre grandeur » sans champs : elles ont maintenant les leurs
(paragraphe suivant). Titan reste sans.

**L'atmosphère AU SOL de Vénus, de la Terre et de Mars (2026-10-28).** Les trois fiches du NSSDCA publient le même bloc défini à
la SURFACE, non au niveau de 1 bar : la fiche déclare `atmosphereClass: "terrestrial"` et la règle est la même que ci-dessus
(`atmosphereFactsOf`, `TERRESTRIAL_ATMOSPHERE_FACTS` dans `core/bodyFacts.ts`). Quatre faits : `surfacePressureBar`, `surfaceDensityKgM3`
(nouveaux) et `scaleHeightKm`, `meanMolecularWeight` (les MÊMES champs que ceux des géantes, la référence changeant avec la classe).
Le relevé les lit dans `nssdca.bodies.<corps>.atmosphere` (`surfaceAtmosphere` de `scripts/snapshot-fact-sources.mjs`), la pression
venant de la lecture de « Surface pressure » déjà faite pour l'albédo affiché. Trois choses que la source dit et que la fiche garde :
l'incertitude de Mars (« ~0.016 +/- 0.006 kg/m3 », portée par `uncertainty`, affichée « ± 38 % » et confrontée au relevé par
`factProvenance.test.ts`), la pression en millibars de Mars (`surfacePressureDisplay` : « 6,36 mbar » sous 1 bar, « 92 bar » au-dessus),
et le « ~ » de la densité de Vénus et de Mars (`surfaceDensityApproximate`, relevé mais non affiché : « 65 kg/m³ » ne prétend pas à
plus de deux chiffres). Pas retenus : les vents (trois formes sans rapport : une plage, une liste par saison, un maximum) et la
variation saisonnière de la pression de Mars (« variable from 4.0 to 8.7 mb »), qui reste dans `surfacePressure.raw` du relevé. La
température moyenne reste celle de la table principale (Mars : -65 °C), la fiche de Mars écrivant par ailleurs « ~214 K (-59 C) »
au sol : non affichée, donc sans contradiction visible. Titan n'a pas de fiche NSSDCA de ce type : SUPERSEDED le 2026-10-28 pour
« à mesurer avant tout chiffre », voir le paragraphe « Titan » plus bas (la sonde Huygens, instrument HASI, PDS).

**La sphère d'une géante est le niveau de 1 bar, et les libellés le disent (lot 51, pas 2).** Le
NSSDCA publie le rayon des quatre géantes comme « Equatorial radius (1 bar level) » et leur
gravité comme « Gravity (mean, 1 bar) », précisions déjà portées par la provenance (`detail`).
La page publique écrivait pourtant « Gravité de surface » pour elles, et la fiche « Rayon » nu :
deux libellés qui prêtaient un sol à un corps qui n'en a pas. `core/factQuantity.ts` étend donc à
ces deux faits la règle de la température et de la rotation (le libellé suit la grandeur que la
source déclare) : « Rayon équatorial à 1 bar » et « Gravité à 1 bar », sur la fiche, la page et
la vignette de partage, sur ces quatre corps et sur eux seuls (`factQuantity.test.ts`, falsifié
en désarmant la règle).

**Le profil mesuré de Jupiter, dans la fiche (lot 51, pas 3, 2026-10-15).** Une seule géante a été
traversée par un instrument : Jupiter, par la sonde de Galileo. `pnpm atmosphere:generate`
(`scripts/generate-atmosphere-profiles.mjs`, `--offline`, `--check`) lit les deux tables réduites
par l'équipe de l'ASI dans le paquet PDS4 `urn:nasa:pds:gp` (DOI lu dans le registre, tables
identiques octet pour octet au volume PDS3 `gp_0001`), colonnes et unités LUES dans les étiquettes
XML (l'entrée écrit sa pression en millibars, la descente en bars), et écrit
`public/assets/atmosphere-profiles/jupiter.json`, chargé à l'ouverture de la fiche par le bloc
`ui/atmosphereBlock.ts` (morceau des blocs de fiche, rien au démarrage). Quatre décisions :

- **Dans la fiche, pas à l'altitude de la caméra.** Le plancher d'approche se dérive de la texture
  (`core/surfaceApproach.ts`) : la caméra s'arrête à 10 533 km au-dessus du niveau de 1 bar de
  Jupiter, et le profil couvre +1 028 à −132 km. Lu « à l'altitude de la caméra », il
  n'afficherait jamais rien. Choix de l'utilisateur.
- **Des échantillons publiés, jamais interpolés** (`core/atmosphereProfile.ts`) : le plus haut,
  le plus proche en pression de 1 mbar, 0,1, 1 et 10 bar, le plus bas. Témoins contre une source
  indépendante, la fiche du NSSDCA : 166 K contre 165 K à 1 bar, 112,6 K contre 112 K à 0,1 bar
  (`src/config/atmosphereProfiles.test.ts`, falsifié en lisant les millibars comme des bars).
- **Local, et en partie ajusté, comme la source le dit.** La latitude est lue dans la table (6,4 à
  6,7°), la tache chaude vient du titre même de l'article cité par le jeu (Seiff et al. 1998), et
  la descente porte la phrase de `asiinfo.txt`, exigée mot pour mot : « not a list of measured
  points, but is derived using the dry adiabat which fits the data ». Ses lignes sont en italique.
- **Les trois autres géantes disent l'absence.** `src/config/atmosphereProfileIndex.json` porte,
  pour chacune, le nombre de collections que le registre du PDS lui rattache au jour de la lecture,
  aucune n'étant un profil de la basse atmosphère (lu à la main) ; la requête a un TÉMOIN, la
  collection de l'ASI sur Jupiter. Un compte qui bouge fait sortir `--check` en code 1, pour
  relire. Le jeu est cité dans le bloc, comme ceux des blocs Missions et Instruments.

**Titan : le profil mesuré par HASI, et une pression de surface (2026-10-28).** La sonde Huygens a traversé
l'atmosphère de Titan le 2005-01-14 et son instrument HASI a laissé des tables réduites au PDS, paquet PDS4
`urn:nasa:pds:hp_hasi` (DOI lu dans le registre). `pnpm atmosphere:generate` les lit comme celles de Galileo
(colonnes et unités LUES dans les étiquettes XML, ici des mètres et des pascals) et écrit
`public/assets/atmosphere-profiles/titan.json` : 911 échantillons d'entrée (1 380 km à 157 km) et 1 816 de descente
(147 km à 3 m), l'altitude comptée depuis le SOL (`altitudeReference: "surface"`, Jupiter la compte depuis le niveau de
1 bar), plus un POINT DE SURFACE écrit à part (`surface`) : la première ligne à altitude 0 de la pression (`PPI`) et de la
température (`TEM`), tables de la phase « sol » de HASI, avec la dispersion des lectures de cette phase, non lissée. Quatre
décisions :

- **La descente n'est pas ajustée.** Le seul profil ajusté est celui de Galileo, et c'est sa phrase de méthode qui le dit :
  `adjustedBelowKm` rend `null` pour un segment sans phrase, et `ProfileRow.adjusted` en dérive (plus du seul `kind`).
- **Local, avec sa latitude lue ailleurs.** HASI n'a pas de colonne de latitude : elle vient de la trajectoire reconstruite
  (paquet `urn:nasa:pds:hp_dtwg`, colonne `LAT`, de −10,3 à −10,2°), citée dans la note du bloc (`latitudeSource`).
- **Un témoin entre deux tables.** Le dernier échantillon de la descente (3 m) et le point de surface viennent de produits
  différents : même pression à 0,2 % et même température à 1 K (`atmosphereProfiles.test.ts`, falsifié en laissant la
  pression en pascals). La requête du registre porte son témoin : elle rend `hp_hasi:data_raw` pour la cible Titan.
- **Un fait, trois raisons.** `atmosphereClass: "terrestrial"` ouvre les quatre faits au sol : seule la pression
  (`surfacePressureBar`, 1,4672 bar, `pds-huygens-hasi`, confrontée au fichier livré) est publiée. La masse volumique
  s'arrête à 3 m au-dessus du sol, HASI ne publie ni hauteur d'échelle ni masse molaire : chacune a sa raison, dans la fiche.
  La température du sol vit dans le bloc, pas dans `meanTempC` : une lecture locale n'est pas une moyenne.

Le choix de l'utilisateur (2026-10-28) : le bloc profil ET les faits au sol, comme pour Jupiter.
Une ligne de l'index (`atmosphereProfileIndex.json`) porte désormais un FOURNISSEUR PAR CORPS (`providers`), lu par
`/sources` (`src/seo/cardBlockSources.ts`).

**Une magnitude porte son incertitude en valeur absolue.** La SBDB publie H = 22,08 ± 0,445 pour
ʻOumuamua. En relatif, cela ferait 2 %, sous le seuil d'affichage de 5 %, donc on le tairait ;
or 0,45 magnitude est un facteur 1,5 sur la brillance. `ABSOLUTE_UNCERTAINTY_FACTS` soustrait la
magnitude à la règle relative, et la fiche écrit « 22,08 (± 0,45) ».

**Aucune valeur n'est écrite deux fois.** La date de lancement vit en tête de fiche de sonde et
son fait ne porte que la provenance ; l'excentricité d'un interstellaire EST son élément
orbital, et la périhélie s'en dérive par q = a(1 − e). `spreadFacts` refuse une valeur répétée
dans un fait dont la valeur vit ailleurs : c'est la garde qui empêche deux vérités pour un même
nombre dans un même fichier.

**Le champ « Mass » du NSSDCA Master Catalog n'a pas le même sens d'une mission à l'autre**, et
c'est le défaut le plus intéressant du lot. Pour OSIRIS-REx il vaut 1528 kg quand la page écrit
« Launch mass including propellant is 1529 kg » ; pour New Horizons 385 kg, soit exactement la
masse sèche (« The 465 kg launch mass includes 80 kg of propellant ») ; pour BepiColombo 365 kg,
que la page attribue au SEUL module de propulsion, la pile du MPO pesant 1229 kg au lancement.
La valeur publiée dit donc ce qu'elle est (`DETAIL.nssdcaFactsInBrief` nomme le champ lu, et la
`citation` porte l'identifiant COSPAR, seul moyen de retrouver la fiche) ; **BepiColombo ne
publie aucune masse**, avec sa raison, parce qu'une ligne « 365 kg » serait fausse pour un
lecteur. Le relevé conserve à côté de chaque valeur les phrases de la page qui parlent d'une
masse au lancement, et le test EXIGE une précision dès que ces phrases existent.

**L'identité de la fiche lue est vérifiée**, comme l'est `Target body name:` côté Horizons : un
identifiant COSPAR faux ne renvoie pas d'erreur, il renvoie une autre mission. Falsifié :
`2011-029A` au lieu de `2011-040A` sort « ORS 1 au lieu de Juno ».

**La magnitude des deux comètes est refusée, avec sa raison, et cette raison est vérifiée.** La
SBDB ne publie pas H pour 2I/Borisov et 3I/ATLAS, mais M1, la magnitude TOTALE de la loi de
brillance cométaire, chevelure comprise : une autre grandeur, qu'on n'affiche pas sous le même
libellé. Le relevé conserve M1 (`cometTotalMagnitude`) précisément pour que le test confronte la
raison à la source dans les deux sens : un objet dont la SBDB publie H doit l'afficher, et une
raison qui cite M1 exige que M1 existe au relevé.

**Ce qui n'est pas publié, délibérément** : la puissance nominale. Le champ « Nominal Power » du
NSSDCA ne dit pas à QUELLE date il vaut, alors que la grandeur varie beaucoup : la puissance d'un
générateur à radio-isotope décroît d'année en année (celle des Voyager a fondu depuis 1977), et
celle d'un panneau solaire dépend de la distance au Soleil. La scène étant datée, un chiffre
unique se lirait comme la puissance à la date affichée, ce qui serait faux ; et 4 fiches sur 11
ne le donnent pas. Ce n'est donc pas un fait applicable, et aucune ligne ne l'annonce. La
rotation de 1I non plus, parce que la scène ne fait tourner aucun de ces objets et qu'on ne
publie pas une période que la simulation ne montre pas.

## Petits corps : un instantané livré, pas un flux

`ssd-api.jpl.nasa.gov` répond **HTTP 200 sans en-tête `Access-Control-Allow-Origin`** (mesuré au
curl avec l'`Origin` du site, quatre fois, le 2026-09-20) : un navigateur jette la réponse, et la
couche des petits corps était **vide en production depuis toujours**, en silence, alors qu'elle
se remplissait en développement derrière un serveur de dev de même origine. Ce n'était pas la
CSP, qui autorisait l'hôte en `connect-src`.

Les quatre requêtes sont donc tirées AU BUILD par `scripts/generate-small-body-dataset.mjs`
(`pnpm smallbodies:generate`), qui écrit `public/assets/small-bodies/dataset.json` **dans la
forme même de l'API** (`fields` + `data` par catégorie) : `parseSbdbRows` la lit sans une ligne
de conversion, et le fichier commité reste comparable à sa source. Conséquences :

- l'application ne contacte plus JPL du tout : l'hôte est retiré de la CSP, de
  `LIVE_DATA_SERVICES` et de `public/privacy.html` dans chacune de ses langues ;
- la donnée est un **instantané daté**, et le panneau le dit (« 6965 objets, JPL Small-Body
  Database, relevé du … »). Une donnée figée qui se présenterait comme vivante serait le défaut,
  pas la correction ;
- le nombre publié est celui que l'APPLICATION obtient, pas le nombre de lignes du fichier :
  `parseSbdbRows` écarte les orbites non elliptiques et les lignes incomplètes, soit 8000 lignes
  pour 6965 orbites. `/sources` passe donc par `parseSmallBodyDataset`, comme le panneau ;
- la couche marche enfin **hors ligne** : le nom du fichier est stable, donc le service worker le
  sert « réseau d'abord, cache en secours », comme les textures ;
- **ce même nom stable lui interdit le cache immuable d'un an** que `firebase.json` applique à
  tout `/assets/**` : sans règle explicite, une régénération n'atteindrait jamais un visiteur
  déjà venu. Le piège est le même que pour les vignettes de partage, et il a failli repasser.
  `src/config/stableAssetCaching.test.ts` croise désormais les familles « réseau d'abord » du
  service worker avec les règles de cache de Firebase : en déclarer une d'un seul côté échoue.

**Un instantané se périme en silence, donc son âge est surveillé** (lot 10, 2026-09-22). Rien ne
change dans l'application quand le relevé vieillit : les orbites sont affinées à chaque nuit
d'observation et de nouveaux objets entrent dans les catégories, sans que la couche le sache.
`core/snapshotAge.ts` déclare un âge maximal, `SMALL_BODY_SNAPSHOT_MAX_AGE_DAYS` (180 jours).
C'est une politique, la cadence de relevé à laquelle on s'engage, et non une grandeur physique :
aucune date de la source ne dit qu'un relevé cesse d'être juste. Deux lecteurs de la même règle :

- le **panneau** le dit au visiteur au-delà de cet âge (« Ce relevé date de 8 mois : les orbites
  affinées depuis, et les objets catalogués depuis, peuvent y manquer »), d'après l'horloge du
  visiteur et non la date de la scène ;
- un **workflow GitHub planifié** (`.github/workflows/data-freshness.yml`, chaque lundi) lance
  `pnpm smallbodies:age`, qui échoue au-delà du même âge ; GitHub notifie alors le propriétaire
  du dépôt, sans que personne ait à y penser.

Écarté : un test daté dans `pnpm verify`. Une porte qui rougit parce que le calendrier a tourné
n'est plus reproductible, et elle bloquerait un déploiement sans rapport. Le contrôle daté vit
donc dans `snapshotAge.test.ts`, éteint sauf si `GALAXY_SNAPSHOT_AGE_CHECK=1`. Limite connue :
GitHub suspend les workflows planifiés d'un dépôt public après 60 jours sans activité, et c'est
alors le panneau qui reste. Falsifié : un relevé daté du 2026-03-20 fait sortir
`pnpm smallbodies:age` en code 1, et un seuil porté à 400 jours fait rougir le scénario e2e.

Mesuré en e2e : la couche PEINT (pixels non transparents comptés sur son canevas) et n'émet
AUCUNE requête vers `jpl.nasa.gov`. Les deux moitiés comptent : la première seule repasserait au
vert si on rebranchait l'API depuis une machine où elle répond, la seconde seule passerait sur
une couche morte.

## Légende d'une couche satellite : la rampe de la NASA, rendue par nous

La légende de la couche « température satellite » était un `<img src>` vers
`gibs.earthdata.nasa.gov/legends/….svg`, que **notre propre CSP** interdit
(`img-src 'self' data: blob:`). Elle n'est jamais apparue en production, et une image bloquée ne
se plaint pas. Le SVG pèse par ailleurs 324 ko et embarque un `<script>`.

GIBS publie le même barème sous forme lisible par une machine
(`/colormaps/v1.3/<couche>.xml`). `scripts/import-gibs-colormap.mjs` (`pnpm gibs:colormap`) en
tire `src/config/gibsColormap.json` — couleurs, bornes, unité, source et date de lecture — et
`core/gibsLegend.ts` en fait un dégradé CSS et deux bornes en degrés Celsius (220 K → 310 K,
soit −53 °C → +37 °C). **Les couleurs restent celles de la NASA** : ce n'est pas une palette de
remplacement. `legendUrl` a été SUPPRIMÉ du modèle de couche plutôt que laissé inutilisé : une
légende distante n'est plus exprimable, ce qui vaut mieux qu'un test qui l'interdirait. Deux
gardes restent, croisées avec `firebase.json` : `img-src` n'autorise aucun hôte tiers, et aucun
module d'interface ne construit une source d'image absolue.

## Modèle temporel : ce qu'une donnée dit du temps

`src/core/temporal.ts` (pur) répond à une question que la scène pose partout : **la donnée
affichée décrit-elle l'instant de la scène, et de quelle nature est-elle ?** Il remplace
`core/dataStatus.ts`, qui ne classait que la météo, sur la seule date — et appelait donc
« observée » une réanalyse ERA5 ou MERRA-2.

**Quatre temps, jamais confondus** : `simulationTime` (l'instant que la scène représente, unique),
`validTime` (l'INTERVALLE que décrit la donnée : un jour pour une tuile VIIRS, un mois pour
MERRA-2, un instant pour une position), `observationTime` / `publicationTime` (quand la mesure a
été prise, quand la source l'a publiée — pas encore portés par `DatedProduct`, aucune catégorie
n'en dépend), et `now`, l'instant RÉEL, seul à séparer ce qui a pu être observé de ce qui ne peut
être que prédit.

**La source déclare une NATURE** (`ProductKind` : `measurement`, `reanalysis`, `analysis`,
`forecastModel`, `ephemeris`, `report`) et `classifyTemporal` en tire une catégorie : `live`,
`observed`, `analysed`, `reported`, `reconstructed`, `predicted`, `extrapolated`, `unavailable`. La
règle, dans cet ordre : hors de la fenêtre où l'écart de la source a été MESURÉ → `extrapolated` ;
scène et donnée au présent, si la source l'autorise (`liveToleranceMs`) → `live` ; intervalle
commençant avant `now` → `observed` pour une mesure, `reported` pour un événement rapporté,
`analysed` pour une analyse, `reconstructed` pour un modèle ; sinon `predicted`, en confiance
réduite au-delà de `reliableHorizonMs`. (Ce paragraphe ne nommait ni `report` ni `reported`
jusqu'au 2026-10-16, alors que le code les portait depuis EONET.)

**`analysis`, ajoutée au lot 53** : un champ SANS LACUNE construit à partir de mesures de
plusieurs capteurs par interpolation statistique, sans modèle physique (une « analyse de niveau
4 », GHRSST MUR). Ni une mesure (entre deux passages, la valeur est estimée), ni un modèle : la
catégorie visible « analysé (mesures interpolées) » le dit, et `/methodology` la décrit avec les
autres, depuis `TEMPORAL_CATEGORIES`.

**Catégorie et exactitude sont deux axes.** Une éphéméride de Jupiter en 2050 et une prévision
météo à 12 jours sont toutes deux « prédites » et n'ont rien de commun : l'écart mesuré s'affiche
à côté, jamais fondu dans l'étiquette. « Mesuré » ne veut pas dire « exact » : les éléments képlériens
d'Hygie sont mesurés sur 1900-2100, à 6e7 km (depuis le lot 11 ils ne servent plus qu'en repli
hors de la couverture de son binaire).

**L'écart à la scène est une donnée à part entière.** `validTime` s'éloigne de `simulationTime`
dès qu'aucune donnée n'existe pour la date demandée : une scène en 2030 reçoit la dernière image
satellite réelle. Le stamp porte alors `offset`, et la surface l'ÉCRIT (« scène au 2030-01-01 »).
C'était le défaut : la tuile ramenée à J-2 s'affichait « observé », `approx: false`, sans rien
dire de l'écart.

**Position d'un corps** : `BodyPositionResolver.resolveSource` nomme la source qui a répondu, par
la MÊME règle que `resolve` (une seule implémentation, `_resolve`, avec un paramètre de sortie
facultatif — la boucle de rendu n'alloue rien). `core/positionProvenance.ts` en tire le produit
daté et l'écart mesuré, lus dans `src/config/horizons-validation-summary.json` (chargé À LA
DEMANDE par `ui/positionProvenance.ts`, morceau séparé : personne ne le télécharge sans ouvrir une
fiche). Un binaire Horizons ou un noyau SPK ne peut pas être « extrapolé » : hors couverture il ne
répond pas, une autre source prend le relais. astronomy-engine et les éléments képlériens, eux,
répondent à toute date : hors des fenêtres mesurées, la fiche dit « extrapolé », et sans aucune
mesure elle le dit partout. Les fenêtres d'un satellite sont RELATIVES à son parent (la Lune :
11 km relatifs, 900 km en héliocentrique) et les deux repères ne se mélangent jamais.

**Aucun réglage global de précision.** Chaque donnée porte son étiquette là où elle s'affiche :
badge du panneau météo, bloc « Position à cette date » de la fiche. La page `/methodology` publie
les catégories en lisant le dictionnaire de l'application, et `docPages.test.ts` refuse qu'une
catégorie manque ou qu'un libellé se replie sur sa clé.

**Rien n'est affiché à la place de rien** : hors de la plage d'un modèle, la couche masque son
overlay (`meteoModelLayer`) et le vent masque ses particules plutôt que de garder la grille d'une
autre date. L'ancienne étiquette « moyenne climatique » a disparu avec cette correction : aucune
climatologie n'était servie.

## Ce que l'application DIT, et où va le focus (lot 19)

Le lot 19 a écouté l'application avec un vrai lecteur d'écran et a relevé treize défauts, tous
sous des tests verts. Le relevé complet, chiffré, vit dans `docs/private/LECTEUR_ECRAN_LOT19.md`.
Ce qui suit est le contrat qui en reste.

### Une seule région live, attachée au document

`src/ui/announcer.ts` possède **l'unique** région `aria-live` de l'application. Trois règles :

1. **Elle est attachée au `<body>`, jamais à un panneau.** Une région live dans un conteneur qui
   porte `hidden` n'annonce rien. C'était le défaut de la région que `ui/offlineData` posait dans
   la section hors ligne : la fin d'un téléchargement lancé puis laissé de côté ne se disait pas.
2. **C'est une FILE, pas une variable.** Une région live ne garde que son dernier état : deux
   messages émis coup sur coup n'en font qu'un, et c'est le premier qui disparaît. Les messages
   sont donc espacés de 1 200 ms. Un canal facultatif regroupe les messages qui se CORRIGENT au
   lieu de s'ajouter, comme le nombre de résultats d'une recherche qui change à chaque lettre.
3. **`polite`, jamais `assertive`.** Rien ici n'est assez urgent pour couper la parole à
   quelqu'un au milieu d'une phrase.

Ce qui est annoncé, et rien d'autre : la fin du chargement (et son échec), le corps choisi, le
changement de date provoqué par un événement, le nombre de résultats d'une recherche, l'état du
hors-ligne. Les étapes intermédiaires d'un chargement ne le sont PAS, délibérément : six étapes
puis soixante-quatre pas de téléchargement rendraient le reste de l'interface inaudible.

### Ouvrir une surface y emmène le focus

`src/ui/surfaceFocus.ts` possède la règle. Une surface contextuelle qui s'ouvre prend le focus
sur son bouton de fermeture ; quand elle se referme, le focus revient à son déclencheur, mais
SEULEMENT s'il était encore à l'intérieur.

Ce n'est pas une préférence de style. Les panneaux sont déclarés après tout le dock dans
`index.html`, donc laisser le focus sur le déclencheur met leur contenu à quinze tabulations.
Et leur écouteur d'Échap est posé sur le panneau : tant que le focus n'y entre pas, Échap ne peut
pas se déclencher. La même correction règle les deux.

Corollaire pour un dialogue qui déclare `aria-modal="true"` : il DOIT retenir le focus
(`trapFocus`). Déclarer le reste de la page inerte sans le tenir est pire que ne rien déclarer,
puisque le lecteur d'écran restreint sa lecture à un contenu que le focus a déjà quitté.

### Un focus qui allait être perdu est adopté

Après une action qui ferme la surface d'où elle partait, le focus retombe sur `document.body` et
la personne au clavier doit repartir du début du document. La fiche d'information ADOPTE ce
focus quand il est orphelin (sur le `body`, ou dans un élément qu'on vient de masquer), et ne le
prend jamais à un élément bien vivant.

### La langue du chrome invisible

Le `<title>` et le `<h1 class="sr-only">` restent ANGLAIS dans `index.html` : le premier est lu
par les robots, le second est en plus l'ancre que `src/seo/bodyLandingPage.ts` remplace.
L'application les remplace par leur version localisée au démarrage, `ui/documentTitle` pour l'un
et `ui/documentChrome` pour l'autre. Les versions anglaises des deux côtés doivent coïncider au
caractère près, sinon un rechargement fait clignoter le texte : `src/seo/titleParity.test.ts` et
`src/seo/headingParity.test.ts` le vérifient.

### Mesurer ce qu'un lecteur d'écran dit vraiment

`scripts/capture-screenreader.mjs` pilote une copie portable de NVDA, muette, et lit son journal.
Le point qui décide de tout : **NVDA pose un crochet clavier au niveau du système, donc les
frappes injectées par CDP lui sont invisibles**. Les touches partent en `SendInput` et CDP ne
sert qu'à observer. Le parseur du journal est pur et testé (`src/core/speechTranscript.ts`) :
une mesure fausse est pire qu'une mesure absente, et le premier parseur écrit pour cette passe
accusait l'application d'un défaut qui était le sien.

Ce banc demande Windows et NVDA : il ne tourne pas en intégration continue. Ce qui y tourne, ce
sont les gardes de `e2e/a11y-screenreader.spec.ts`, qui vérifient les CONDITIONS de ce qui a été
entendu (le focus est là, le nom existe, la région live porte le message), jamais la parole.

## Citer Galaxy : un DOI, écrit à un seul endroit (lot 18)

Depuis la version 0.10.0, Galaxy est archivé sur Zenodo et porte un identifiant pérenne. Ce qui
suit décrit d'où vient ce DOI, pourquoi il n'est écrit qu'une fois, et ce qui empêche ses copies de
diverger.

**Deux DOI, et le choix entre eux n'est pas neutre.** Zenodo en frappe deux à chaque publication :
un **DOI de version**, qui désigne l'état publié ce jour-là, et un **DOI de concept**, qui désigne
l'œuvre et résout toujours vers la version la plus récente. C'est le DOI de concept qui est mis en
avant partout, parce qu'une référence écrite aujourd'hui ne doit pas pourrir à la prochaine
publication ; le DOI de version est déclaré à côté, pour qui veut désigner un état figé.

|                          |                           |
| ------------------------ | ------------------------- |
| DOI de concept           | `10.5281/zenodo.22985614` |
| DOI de la version 0.10.0 | `10.5281/zenodo.22985615` |

**Un seul propriétaire : `CITATION.cff`.** C'est déjà le fichier que GitHub et la plupart des
gestionnaires de références lisent ; il n'y avait donc aucune raison d'inventer une seconde source.
Le DOI y est écrit une fois, et tout le reste le LIT :

- `src/seo/citation.ts` (module PUR, sans E/S) reçoit le TEXTE de `CITATION.cff`, en extrait la
  citation et rend le bloc « Comment citer » ; il ne contient aucun DOI, aucune version, aucune
  date ;
- le plugin de build (`vite.config.ts`) lit le fichier une fois et passe le résultat aux deux
  générateurs de pages, comme il lisait déjà `repository-code` ;
- `/methodology` et `/sources`, dans CHACUNE des quatre langues, affichent ce bloc. Le même module le rend
  pour les quatre documents : deux copies d'un même texte divergent, et celle qu'on oublie est
  celle que le lecteur a sous les yeux ;
- le README est la SEULE copie du dépôt, parce que c'est du Markdown que rien ne construit. Elle
  est donc confrontée à `CITATION.cff` par un test.

**Le module REFUSE un fichier incomplet, bruyamment.** Une page « comment citer » sans DOI serait
exactement le genre de texte publié faux que ce dépôt corrige depuis le lot 3 : `parseCitation`
lève une erreur qui NOMME les champs manquants, et le build s'arrête. Elle refuse aussi une URL
complète écrite à la place du DOI (le cas réel : un lecteur finit par cliquer sur
`https://doi.org/https://doi.org/…`) et une date qui n'est pas ISO.

| Garde                                 | Ce qu'elle tient                                                                                                                                                                                                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/seo/citation.test.ts`            | la lecture du VRAI `CITATION.cff` livré, l'ordre des auteurs, la référence d'une ligne, et six refus (un champ manquant, une URL au lieu d'un DOI, une date non ISO, aucun auteur lisible)                                                                                                      |
| `src/config/citationMetadata.test.ts` | que `package.json`, `CITATION.cff` et le titre de section du `CHANGELOG` disent la MÊME version et la même date ; qu'aucun DOI du README ne soit inconnu de `CITATION.cff` ; que le DOI de concept y domine celui de version ; et qu'un DOI ne soit jamais publié sous une forme non résolvable |
| `src/seo/docPages.test.ts`            | que les QUATRE documents affichent le DOI qu'on leur donne, sous forme résolvable, avec la section titrée dans leur langue                                                                                                                                                                      |

**Un piège payé en écrivant ces gardes, et c'est sa falsification qui l'a dit.** La première
version de « le README cite le même DOI » comptait les occurrences : « au moins deux égales au DOI
de concept ». Or le README en porte trois. En corrompre UNE en laissait deux, donc la garde restait
VERTE pour un badge qui pointait ailleurs. La propriété juste ne compte rien : elle n'admet **aucun
DOI inconnu** de `CITATION.cff`. Un second détail du même ordre : le badge de Zenodo s'écrit
`.../DOI/10.5281/zenodo.NNN.svg`, et ce `.svg` appartient à l'URL de l'image, pas au DOI ; sans le
retirer, la garde refusait son propre badge.

**Ce que la publication a confirmé et qui n'était pas acquis** : Zenodo a reconnu de lui-même la
licence du projet (`polyform-noncommercial-1.0.0`), alors qu'elle ne fait pas partie des choix
courants. Aucune intervention manuelle n'a été nécessaire.

**Ce que ce lot ne fait pas** : il ne touche ni le bundle, ni une texture, ni un binaire. Le module
de citation est du code de BUILD, absent du JavaScript servi (vérifiable comme `renderSphere` :
`grep parseCitation dist/assets/*.js` ne rend rien). Les seuls documents qui changent sont les
quatre pages qui portent désormais le bloc.

## Quatre langues, une seule chargée (lot 20)

Galaxy est servi en **anglais, français, espagnol et portugais du Brésil**. Le contrat tient en une
phrase : _un visiteur télécharge la langue qu'il lit, et rien de plus_. Il se décline en quatre
règles, chacune tenue par une garde.

### 1. Les clés sont dérivées, jamais listées deux fois

`src/i18n/dict-en.ts` porte le dictionnaire anglais **et** exporte `MessageKey`, dérivé de cet
objet. Les trois autres dictionnaires sont typés `Record<MessageKey, string>` : une clé manquante ou
une clé en trop est une erreur de **compilation**, pas un test à écrire. Avant ce lot, `en` et `fr`
avaient le même nombre de clés par chance.

`src/i18n/translationFidelity.test.ts` ajoute ce qu'un type ne peut pas voir : les nombres, les
gabarits `{…}` et les noms propres d'une traduction doivent être ceux de la source, et une valeur
restée identique à l'anglais doit être **déclarée** avec sa raison.

### 2. Le dictionnaire de la langue active arrive par le réseau

L'anglais reste dans le bundle : c'est le repli de `t()`, donc le sortir ferait apparaître des clés
brutes. `i18n/locales.loadDictionary` charge les autres par un `import()` **littéral** — un
spécificateur calculé n'est pas analysable par Vite, qui embarquerait alors les quatre.

`initLocale()` est attendu **avant le premier rendu**, dans `loadApp`. Ce n'est pas une précaution :
le premier texte qu'un visiteur voit est celui du chargeur, et le chargeur ne se retraduit pas, il
disparaît. `e2e/i18n-locales.spec.ts` relève la SÉQUENCE complète des libellés du chargeur et refuse
qu'un seul libellé anglais y apparaisse dans une autre langue.

L'attente ne peut pas vivre au corps du module : `await` de premier niveau est refusé par la cible
de build du projet (`es2020`, Safari 14). Relever cette cible pour une commodité d'écriture
reviendrait à cesser de servir des navigateurs de 2020.

### 3. Le TEXTE DU CATALOGUE est dérivé des fiches, par langue

Les fiches du registre sont importées par `import.meta.glob({ eager: true })` : tout leur contenu
part chez le visiteur. Mesuré au lot 20, les traductions espagnole et portugaise ajoutaient
**50 263 octets payés par tous**, y compris par un anglophone qui ne les lira jamais.

Le greffon `deriveRegistryText` de `vite.config.ts` fait donc deux choses :

- il **retire** les langues autres que l'anglais des fiches servies au navigateur ;
- il **expose** `virtual:registry-text/catalogue-<langue>`, une carte « anglais → traduction »
  construite depuis les mêmes fiches, chargée avec le dictionnaire de la langue par
  `config/catalogueText.ts`, qui la repose EN PLACE sur les objets déjà construits (aucun lecteur ne
  change : la fiche, les étiquettes et les crédits lisent toujours `texte[langue] ?? texte.en`).

`options.ssr` décide : les générateurs de pages et Vitest ont besoin des quatre langues et passent
par la voie SSR, qui n'est pas allégée ; le navigateur, en dev comme en production, reçoit la
version allégée. La voie que les tests e2e exercent est donc bien celle qui est livrée.

La clé de la carte est une **empreinte courte** de la chaîne anglaise (`core/registryText.textKey`,
FNV-1a 32 bits) : indexée par la chaîne entière, la carte pesait 41 342 octets par langue, dont
environ 19 000 d'anglais recopié — un texte que le bundle porte déjà. Deux champs portant le même
anglais partagent la même traduction, ce qui est voulu ; deux traductions différentes pour un même
anglais sont **refusées au build**, en nommant les deux.

`src/registry/registryText.test.ts` prouve la neutralité de la séparation par un **aller-retour** sur
les fiches livrées : alléger puis reposer la carte d'une langue reconstruit exactement le texte de
cette langue.

### 3 bis. Le texte LONG d'une fiche n'arrive qu'à son ouverture (2026-10-04)

Mesuré avant d'ajouter 25 corps au catalogue : l'anglais localisé des 58 fiches pesait **23 896
octets** dans le bundle de démarrage (raisons 10 749, descriptions 7 572, crédits 2 659, liens
Wikipédia 2 360, noms 323), et la carte de chaque autre langue en portait la traduction. Or ce
texte n'est lu que par la fiche (`ui/bodyInfo.ts`). Une fiche comme celle d'Éros coûtait 2,3 Ko
au démarrage, pour une marge de 21 206 octets : le lot ne passait pas.

Les champs de `DEFERRED_TEXT_KEYS` (`core/registryText.ts` : `description`, `reason`, `credit`,
`colourSource`, `wiki`) des registres que lit la fiche (entités, sondes, interstellaires) sont donc
**différés dans les quatre langues, anglais compris** :

- le greffon remplace chaque bloc par `{ deferredText: empreinte }` (drapeau `unsourced` gardé) et
  l'exclut de la carte de démarrage de sa langue ;
- il expose `virtual:registry-text/card-<langue>` pour les quatre langues, que `config/cardText.ts`
  charge à la PREMIÈRE ouverture d'une fiche (l'anglais, repli de chaque bloc, plus la langue
  active) et repose en place ;
- la fiche se rend tout de suite avec ce qu'elle a, puis une seconde fois quand des blocs ont été
  reposés, jamais pour rien, puisque le chargement rend le nombre de blocs touchés ;
- la marque n'a pas de `$` en tête : `registry/load.ts` réserve ce préfixe aux formes de calcul, et
  la première version (`$k`) faisait refuser la fiche du Soleil au démarrage.

Résultat mesuré : démarrage **1 278 794 → 1 234 158 octets**, marge **21 206 → 65 842**, et la
carte de démarrage de chaque autre langue perd environ 23 Ko (5 908 octets pour le portugais). La
marque `deferredText`, répétée sur chaque bloc, coûte 2 320 octets de plus que `$k` : le prix d'un
nom lisible, mesuré.

Gardes : `src/config/catalogueText.test.ts` (chaque texte dans la bonne carte, aucun texte
seulement différé dans une carte de démarrage, falsifié en désactivant l'exclusion : 3 rouges, et
un aller-retour fiche allégée plus cartes égal à la fiche d'origine, dans les trois langues) ;
`e2e/cardText.spec.ts`, la seule garde qui voit cette voie, puisque Vitest et les pages générées
lisent des fiches complètes : description, lien, crédit en espagnol, aucun « undefined », et le
témoin qu'aucune carte de fiche ne part tant qu'aucune fiche ne s'ouvre (falsifié en supprimant le
second rendu : rouge).

En passant, un défaut visible corrigé : le crédit d'un modèle de forme ne choisissait qu'entre
`fr` et `en`, si bien qu'un visiteur espagnol ou portugais le lisait en anglais alors que la fiche
porte sa traduction.

### 3 ter. La PROVENANCE des faits n'arrive qu'avec la fiche (lot 52, 2026-10-15)

Mesuré quand la marge JavaScript n'était plus que de 2 296 octets : les objets `facts` des fiches
pesaient **71 998 octets** dans le morceau d'entrée (recoupés à 1,2 % près par le JSON compact des
fiches), dont **11 535** seulement de valeurs. Source, méthode, citation, incertitude, détail, date
et raison ne sont lus que par la fiche (`core/bodyFacts.ts`, `realData.sources` et `.unknown`).

- le greffon réduit chaque fait du navigateur à sa VALEUR et marque la fiche `factsDeferred`
  (`core/registryText.ts::deferFactProvenance`, appliquée après `stripToEnglish` et
  `deferLongText`, donc une raison reste une empreinte) ;
- il expose `virtual:registry-text/card-facts`, la provenance par corps, que `config/cardFacts.ts`
  charge AVANT le texte de fiche, à sa première ouverture, et que
  `registry/load.ts::hydrateFactProvenance` repose par les règles mêmes du chargement complet
  (`provenanceOf`, `reasonOf`), en s'ajoutant à ce que le code a déjà posé (distance et période
  d'un petit corps) ;
- tant qu'elle n'est pas là, la liste des faits est `aria-busy` et VIDE : sans provenance,
  `bodyFact` rendrait chaque valeur « pas encore sourcée », une affirmation fausse à l'écran.

Résultat mesuré : `SolarSystemApp` **589 588 → 536 242 octets**, marge **2 296 → 55 642** ; le
morceau `card-facts` pèse 63 916 octets hors démarrage. Les 1 447 documents générés sont
identiques. Gardes : `src/config/cardFacts.test.ts` (catalogue, sondes et interstellaires allégés
puis reposés égaux au chargement complet, falsifié en ne reposant plus les raisons : 2 rouges) et
`e2e/cardText.spec.ts` (la provenance ne part qu'à la première ouverture, et un fait porte son
renvoi de source).

### 3 quater. Le relevé des faits ne part au navigateur que par ses rayons (lot 52, B)

`config/bodyFigure.ts` est le seul module livré qui importe `factSources.snapshot.json`, et il
n'y lit que `naifRotation.bodies[corps].radiiKm`. L'élagage de Vite s'arrête à la clé de premier
niveau : la section `naifRotation` partait entière (11 342 octets) pour 1 047 octets de rayons. Le
greffon `clientFactSnapshot` de `vite.config.ts` réduit donc, côté client seulement, le relevé à
ces rayons (`src/build/clientFactSnapshot.ts`) ; tests et pages générées lisent le fichier
entier. Résultat mesuré : `SolarSystemApp` **536 242 → 526 230 octets**, marge **55 642 → 65 654**,
documents générés identiques. Gardes : `src/build/clientFactSnapshot.test.ts`, chaque corps garde
exactement ses rayons (falsifié en oubliant Saturne : rouge) et aucun autre module livré
n'importe le relevé, sans quoi il recevrait un objet amputé (falsifié par un second lecteur :
rouge).

### 3 quinquies. Les phrases des blocs hors démarrage ont leur dictionnaire (lot 52, C)

74 clés du dictionnaire n'étaient lues que par des morceaux chargés à la demande : les blocs de
fiche (`ui/cardBlocks`), la recherche typée (`ui/paletteSearch`) et le rideau avant/après
(`components/surface/compareCurtain`). Elles vivent désormais dans `i18n/dict-card-<langue>.ts`
(`CardMessageKey` dérivé de l'anglais, donc la parité des quatre langues reste tenue par le
compilateur), que `i18n/deferredMessages.ts` pose pour `t()` avec l'anglais de repli ; chaque
chargeur de ces morceaux l'attend avant de rendre, et un changement de langue l'attend ensuite par
`onLocaleLoading`. Les pages générées et les tests lisent les deux dictionnaires réunis
(`i18n/allDictionaries.ts`) ; `translationFidelity.test.ts` lit l'anglais COMPLET, sans quoi ces
phrases sortaient de chacune de ses gardes.

Résultat mesuré : démarrage **−13 226 octets** (entrée −5 972, `dict-fr` −7 254), quatre morceaux
`dict-card-*` de 6 760 à 7 285 octets hors démarrage, documents générés identiques. Gardes :
`src/i18n/deferredMessages.test.ts` (aucun module du démarrage ne lit une de ces clés, falsifié par
un lecteur ajouté : rouge) et `e2e/cardText.spec.ts` (les phrases ne partent qu'à la première
ouverture, la fiche n'affiche aucune clé brute ; falsifié en retirant l'attente du chargeur :
« bi.missions.countAtDate » à l'écran). Ce scénario passe par Jupiter et non par Mars : le panneau
de surface d'un corps à tuiles charge aussi ces phrases, et le test n'aurait alors rien prouvé.

### 3 sexies. La fiche elle-même RESTE au démarrage, et c'est une décision (lot 52, D)

Le code de la fiche (`ui/bodyInfo.ts` 13 068 octets, `core/bodyFacts.ts` 3 027,
`core/factQuantity.ts` 866, `ui/positionProvenance.ts` 692, mesurés dans le morceau d'entrée)
pourrait se charger à la demande : ~17 650 octets. Ce n'est PAS fait, par décision de
l'utilisateur du 2026-10-15, pour une raison mesurée : un visiteur qui arrive par une page de corps
(`/jupiter/`, toutes les pages indexées) ouvre une fiche pendant le démarrage. Pour lui le gain est
nul, la fiche arriverait un aller-retour réseau plus tard, et le budget compterait comme « hors
démarrage » des octets qu'il paie. Il faudrait aussi un mandataire de la fiche pour la navigation,
la boucle de rendu, la capture et les cinq blocs. Ce qui rouvrirait la question : une mesure
montrant que la plupart des visites arrivent par l'accueil.

Après les pistes A, B et C, la famille JavaScript est à **1 221 120 octets** pour un plafond de
1 300 000, soit **78 880 octets de marge** (2 296 au matin du 2026-10-15), sans qu'aucun plafond
ait bougé.

### 4. Le budget compte des groupes EXCLUSIFS

Un visiteur charge **un** dictionnaire et **une** carte de texte. `BOOT_EXCLUSIVE_CHUNK_GROUPS`
(`core/startupBudget.ts`) déclare les deux groupes, et seul le membre le plus **lourd** de chaque
groupe entre dans le total : les additionner surestimerait de deux dictionnaires, les ignorer
sous-estimerait pour trois visiteurs sur quatre. Une cinquième langue ne coûtera donc rien au
démarrage des autres, sauf si son dictionnaire devient le plus lourd.

Résultat mesuré au lot 20 : **1 239 699 octets** pour un plafond de 1 300 000. Le total du budget
compte le plus lourd de chaque groupe ; un visiteur anglophone n'en charge AUCUN, donc il paie
1 239 699 − 24 275 (`catalogue-fr`) − 21 345 (`dict-fr`) = **1 194 079 octets**, soit **31 530 de
moins qu'au lot 19** avec deux langues de plus. Ce calcul se refait à chaque build depuis la sortie
de `node scripts/check-startup-budget.mjs` : ne pas recopier ces nombres, les relire.

### Une adresse par langue

L'anglais reste à la **racine** (`/jupiter/`, `/methodology/`) : ses URL sont indexées depuis le
2026-09-10, et une adresse publiée ne se déplace pas. Les autres langues vivent sous leur segment,
donné par `LOCALE_PATH` — `/fr/jupiter/`, `/es/eclipse/2026-08-12/`, `/pt-br/sources/` (le brésilien
s'écrit en minuscules dans une URL).

Trois contraintes, chacune payée au moins une fois ailleurs :

- **`hreflang` doit être RÉCIPROQUE**, `x-default` compris : chaque page nomme toutes ses sœurs,
  elle-même incluse. Un ensemble non réciproque est purement ignoré par Google, donc le travail
  entier serait décoratif sans qu'aucune erreur ne le dise.
- **Le service worker ne doit pas remplacer ces pages par l'app shell** en cache
  (`seo/pwaRouting.ts`). Une éclipse traduite a **trois** segments, et c'est exactement le motif que
  ce module avait déjà manqué une fois.
- **La vignette de partage est PARTAGÉE par les quatre langues** : `seo/socialCard.ts` peint la
  texture du corps, sans un mot de texte. C'est aussi ce qui garde le relevé d'empreinte à 57
  vignettes, la preuve qu'aucune texture n'a bougé.

Les **libellés de faits d'une page** ne viennent PAS du dictionnaire de l'application, et c'est une
correction mesurée : quatre d'entre eux y sont écrits autrement (une fiche a une colonne étroite, une
page a de la place), si bien que les aligner réécrivait l'anglais indexé de 57 pages et de **34
vignettes**. Ils vivent dans `FACT_LABELS` (`seo/bodyLandingPage.ts`), en quatre langues, et
`seo/localisedPages.test.ts` tient leur anglais au caractère près. Le **titre**, lui, vient bien du
dictionnaire, et `seo/titleParity.test.ts` vérifie dans les quatre langues qu'il est identique à
celui que `ui/documentTitle` écrit pendant la navigation.

Enfin, les **noms de mois** d'une page sont écrits en toutes lettres plutôt que lus dans `Intl` : une
page statique doit rendre le même octet sur n'importe quelle machine, et les données ICU bougent avec
la version du moteur.

**Le chemin décide de la langue de l'application** (lot 56, 2026-10-18). Au démarrage, un segment
de langue (`/fr/moon/`) l'emporte sur la préférence enregistrée et sur le navigateur
(`i18n/locales.localeOfPathname`, lu par `detect()`), sans être enregistré : la préférence reste
celle que le visiteur a choisie. La racine ne déclare rien, l'anglais y étant servi à tous. Et
l'inverse : choisir une langue réécrit le préfixe du chemin (`ui/permalink.ts`, sur
`onLocaleChange`), sans quoi un rechargement relirait l'ancien segment et annulerait ce choix. Avant
ce jour, `/fr/moon/` démarrait en anglais pour un navigateur anglais : trouvé par le premier passage
du guetteur de la production (issue #247). Garde : `e2e/i18n-locales.spec.ts` (« the path declares
the language »), dont les deux moitiés sont falsifiées.

### Ce que ces règles ne couvrent pas

`public/privacy.html` est une page statique du dossier `public/`, hors du générateur, et reste en
deux langues (français et anglais) : un visiteur hispanophone y lit de l'anglais. C'est un texte de
nature juridique, dont la traduction demande une relecture que ce lot n'a pas eue.
**SUPERSEDED (constaté le 2026-10-18)** : la page porte les quatre langues depuis le lot 35, et
`privacyDisclosure.test.ts` en dérive la liste de `LOCALES`. La relecture par des locuteurs natifs
reste due (ligne 22.9, nommée dans les limites de `/methodology`).

Les traductions espagnole et portugaise ont été produites par Claude et **relues par aucun locuteur
natif**. Ce qu'une machine peut vérifier l'est (nombres, unités, noms propres, gabarits, parité des
clés, existence HTTP des liens) ; ce qu'elle ne peut pas — une tournure, un registre de langue, la
lisibilité d'une phrase scientifique — reste dû. **Depuis le 2026-10-09 (ligne 22.9), le lecteur
le voit** : `/methodology` le dit dans ses « Limites connues », en nommant chaque langue de
`UNREVIEWED_TRANSLATIONS` (`i18n/locales.ts`) dans la langue de la page ; une relecture nommée
retire la langue de cette liste, et la phrase suit (`docPages.test.ts`).

## La performance hors octets : mesurée en images, en blocages et en mémoire GPU (lot 54)

Le budget du démarrage compte des OCTETS. Ce qu'un visiteur ressent aussi, et qu'aucun octet ne
dit, c'est le fil principal figé pendant qu'une texture se prépare, une image qui dure trop, et la
mémoire GPU qu'un téléphone n'a pas. Le lot 54 les MESURE avant d'y toucher.

- **La sonde** `?debug-perf` (`src/ui/perfProbe.ts`, dans le morceau des sondes, jamais au
  démarrage ordinaire) publie sur `window.perfProbe` : durées d'image, blocages du fil principal
  (> 50 ms), mémoire GPU ESTIMÉE (ce que l'application téléverse, textures et géométries atteintes
  par la scène, une fois chacune ; WebGL ne publie aucun compte d'octets), appels de dessin d'une
  image entière (`renderer.info` se remet à zéro à chaque `render()`, et le compositeur en fait
  plusieurs), et le chemin de chaque texture du cache.
- **Le registre du pilote** (lot 56, 2026-10-18) : l'estimation ci-dessus ne voit que les
  textures des matériaux, et la cubemap du ciel (~512 Mio, fabriquée par Three.js) lui a échappé.
  Sous `?debug-perf`, `MainSolarSystemApp` attend le morceau des sondes AVANT de construire
  l'application et accroche `ui/gpuLedgerHook.ts` au prototype de `WebGL2RenderingContext` : chaque
  allocation (`texImage2D/3D`, `texStorage2D/3D`, `compressedTexImage2D`, `copyTexImage2D`,
  `generateMipmap`, `renderbufferStorage*`, `bufferData`) et chaque libération (`delete*`) entre
  dans `core/gpuLedger.ts`, pur et testé. La sonde rend ce total en `driver`, attribué texture par
  texture, et le rapproche de l'estimation : sur la Terre en Explo, 36 textures téléversées et
  aucun écart entre les deux comptes, le pilote voyant en plus les cibles de rendu. Ce qu'il ne
  compte pas : le tampon de dessin du canevas et les marges d'alignement du pilote. Garde :
  `e2e/gpuMemory.spec.ts`, un plafond par scène lu dans `core/gpuBudget.ts` (mesuré réseau bloqué,
  en rendu logiciel) et aucune cubemap au-delà de la cubemap vide 1 × 1 de Three.js (24 octets).
  Falsifiée : `scene.background` remis sur les étoiles, la Terre passe de 1 001 à 1 893 Mio.
- **Le script** `scripts/measure-perf.mjs` joue sept scènes DATÉES en deux phases (approche puis
  régime), sur le VRAI GPU (`--use-angle=d3d11` ; sans lui, Chromium piloté rend en logiciel),
  avec un frein CPU (`--cpu`), un profil CPU (`--profile boot|approach|steady`) et un A/B sur le
  MÊME build (`--extra`). Les blocages se comptent DEPUIS LA NAVIGATION, par un observateur
  injecté avant l'application : comptés depuis la sonde, ceux du démarrage manquaient, et le
  meilleur chemin de décodage passait pour une perte.
- **Ce que ces nombres ne sont pas** : à 60 Hz sur une carte de bureau, les images saturent à
  16,6 ms sans frein, et le GPU ne se freine pas. Un nombre d'ici est un plancher de coût, pas
  une promesse pour un téléphone.

**Les textures des corps sont décodées hors du fil principal.** `TextureSystem` chargeait une
`<img>`, décodée au téléversement sur le fil principal ; il passe par `createImageBitmap`, comme
le moteur de surface le faisait déjà pour ses carreaux. Les octets donnés au GPU sont les mêmes
(retournée au décodage puis `flipY = false`, alpha non prémultiplié, conversion de couleur par
défaut) ; Safari avant 17 et Firefox avant 98, qui ignorent ces options, gardent l'ancien chemin
(la règle du chargeur glTF de Three.js). **En rendu matériel seulement** : en rendu LOGICIEL
(SwiftShader, celui de la CI et des machines sans GPU), les fils de décodage concurrencent ceux
qui rastérisent, et deux runs de CI simultanés, à ce seul détail près, ont rendu l'ancien chemin
sain et le nouveau non sain (un shard rouge, des dizaines de réessais). Le moteur de rendu est lu
au premier chargement (`WEBGL_debug_renderer_info`). Mesuré sous frein CPU × 4 : la texture 8k de la Terre
bloque 108 ms au lieu de 966, et l'approche de la Terre en Explo 3,4 s au lieu de 11,6. Le détail
par scène est au journal du lot. `?debug-decode-img` force l'ancien chemin, pour un A/B. Garde :
`e2e/textureDecode.spec.ts` rend la même texture par les deux chemins (le nouveau appelé
explicitement, `decodeTextureOffThread`, puisque la CI rend en logiciel) dans une cible hors écran,
relit les pixels et exige le même résultat (falsifiée : une image non retournée donne un écart de
225 sur 255).

**Les positions du champ des petits corps se calculent avec la DATE, pas à chaque image.**
Résoudre Kepler pour 6 965 orbites à chaque image coûtait 3,0 s sur 10 au fil principal près du
sol de la Terre, sous frein × 4. Les positions sont mises en cache et recalculées quand la date a
bougé de plus de `POSITION_REFRESH_MS` (10 s simulées) ; seule la projection suit la caméra.
L'erreur bornée : 400 km pour un géocroiseur à 40 km/s, moins d'un pixel au-delà de 330 000 km de
la caméra. Garde : `src/ui/smallBodyOverlay.test.ts`.

**Une carte de données arrive au GPU en données, pas en couleur.** L'espace de couleur fixe le
FORMAT de stockage au téléversement (sRGB : le GPU « linéarise » à la lecture). Un palier chargé
après le branchement du moteur de rendu (4k, 8k) était téléversé aussitôt en sRGB, puis déclaré
brut sans être retéléversé : les normales 8k et la carte de déplacement de la Terre étaient lues
comme des couleurs. Mesuré par la sonde (`storedVersusRaw`, la texture telle que le GPU la tient
contre une lecture brute) : écart de 73 sur 255, 0 une fois retéléversées comme déclarées, la
couleur gardant son écart sRGB attendu (témoin). L'espace se fixe donc AVANT le téléversement, par
la clé de la texture (`core/textureColorSpace.ts`), et un changement après coup redemande un
téléversement. Gardes : `src/components/systems/TextureSystem.test.ts` (espace au moment du
téléversement ; nouveau téléversement sur changement), toutes deux falsifiées.

**Une carte en niveaux de gris se téléverse sur un seul canal** (R8, un octet par texel au lieu de
quatre) : le masque spéculaire et la carte de déplacement de la Terre, mesurés EXACTEMENT gris
(R = V = B partout). Le masque 8k passe de 171 à 43 Mio, la Terre en Explo de 864 à 728 Mio de
textures, à pixels égaux (la sonde relit la composante rouge stockée : écart 0). Leurs lecteurs
lisent le ROUGE (rugosité, masque océanique des nuages), le seul canal d'un R8. Les clés vivent dans
`core/textureColorSpace.ts` (`SINGLE_CHANNEL_KEYS`) ; garde `src/config/singleChannelTextures.test.ts` :
tout fichier livré sous ces clés, pour tout corps et à tout palier, doit rester gris (falsifiée :
déclarer la couleur à un canal fait rougir 85 fichiers).

**Le budget de carreaux du moteur de surface vaut 256 en rendu matériel** au palier « haut »
(64 auparavant), et reste 64 en rendu logiciel (`ui/surfacePanel.ts`, `surfaceTileBudget` ; la
détection est partagée avec le décodage, `components/systems/rendererKind.ts`). Mesuré sur la
descente vers Paris : plancher de 733 à 183 m, de 15 à 4 m par texel sous la caméra, pour +64 Mio
de textures et 151 appels de dessin au lieu de 79, à 60 i/s. `?debug-tiles=N` force le budget pour
un A/B sur le même build. Garde : `src/ui/surfaceTileBudget.test.ts` (falsifiée).

**La couverture d'une imagerie régionale se teste par plages, ligne par ligne** (`coversBounds`,
`touchesCoverage`), jamais boîte par boîte : appelée pour chaque nœud de la sélection à chaque
image, la version boîte par boîte coûtait 3,4 s sur 10 près du sol de la Terre. Garde
d'équivalence contre le parcours boîte par boîte sur la vraie couverture.

**Une imagerie régionale peut être une EMPRISE, plusieurs par corps, sans trou (GAL-IMMERSION-003B,
2026-11-20).** Une mosaïque WMTS de NASA Trek est un rectangle de données : la fiche du jeu de
tuiles porte `coverage.bbox` [ouest, sud, est, nord], lu dans les capacités du service, au lieu des
boîtes de `regionalCoverage.json` (`core/regionalImagery.ts`, `BBoxCoverage`). Un corps peut en porter
plusieurs (`REGIONAL_TILESETS` : une liste par corps, `pickRegional` choisit la région qui couvre la
tuile, sinon celle qu'elle touche) ; la garde de `surfaceTilesets.test.ts` exige que les emprises d'un
même corps ne se recouvrent pas. Le niveau d'une région reste DÉRIVÉ de sa finesse publiée
(`regionalMaxLevel`) : une région n'annonce que ce que sa grille porte. Une mosaïque a des trous à
l'INTÉRIEUR de son emprise (mesuré sur une section de CTX d'Olympus Mons : 3 tuiles sur 64 sans pixel opaque) : une tuile
PNG 404 ou dont un pixel n'est pas opaque (`hasHoles`, vérifié une fois au décodage) est remplacée par
l'image de la base, mémorisée (`_unserved`) pour n'être pas redemandée ; un échec réseau (503, coupure)
n'est PAS un manque et se retient comme avant. Les bornes d'acquisition d'une mosaïque sont des
INTERVALLES (ses images les plus anciennes et les plus récentes), jamais une date de prise de vue.
**Le bandeau et le plancher d'approche suivent ce qui est PEINT, jamais la sélection.** Chaque
carreau pose, en même temps que son image, ce qu'il montre vraiment (`_served` : la région qui l'a
servi ou la base, et le niveau de la DONNÉE : un carreau de niveau 13 dont la région a répondu 404
montre un morceau de l'image du niveau 8). `_shownUnder` lit le carreau peint le plus fin sous la
visée, en partant du niveau le plus fin que le jeu et ses régions déclarent et non du niveau voulu (au
dézoom, un carreau fin encore à l'écran faute de remplaçant reste l'image annoncée) : le bandeau nomme cette source et annonce ce niveau, le plancher autorise UN niveau de plus
que le niveau régional peint (contrat progressif) et ne se relâche pas parce que la sélection
subdivise alors que la source fine manque (404, trou, attente, 503). Il ne se referme jamais d'un
coup : un niveau fin qui disparaît un instant est gardé, et la sortie de la couverture le relève
d'un niveau toutes les 600 ms, sans repousser la caméra de seize fois sa hauteur. Une réponse
obsolète (carreau abandonné, corps quitté) ne marque aucun manque ; `_unserved` est borné comme
`_failed`. Sans `OffscreenCanvas`, le détecteur de trous lit un canevas du document ; sans contexte
2D, aucun trou n'est signalé (limite : un trou sera alors peint en noir). Gardes :
`PlanetarySurfaceEngine.provenance.test.ts` (falsifiée ; dézoom, retour après indisponibilité, sortie
de couverture), `e2e/regionalImagery.spec.ts` (sortie de la couverture de l'IGN par navigation de Paris
à Londres, la recherche menant la caméra).
**La sélection mesure la distance au SOL**, pas à la sphère moyenne : sur Olympus Mons (sol à
19,9 km de la sphère) la caméra à 7,5 km du sol se croyait à 27 km et ne subdivisait pas au-delà du
niveau 11. L'altitude est celle du relief posé sous le point de CHAQUE nœud quand sa tuile de hauteurs
est chargée, à défaut celle du sol sous la visée, à défaut aucune (`PlanetarySurfaceEngine.ground.test.ts`).
**Une région PDS cuite par nous (GAL-IMMERSION-003B-PDS-001 et -002, préparée, NON activée, 2026-11-20).** La
mosaïque contrôlée `NAC_ROI_APOLLO11LOA_E004N0235_5M` (PDS, version v1.3, 5 m/px, flottant 32 bits)
est HAUTE et ÉTROITE : 1 043 échantillons (est-ouest) sur 5 734 lignes (nord-sud), soit 5,2 km sur
28,7 km, équirectangulaire planétocentrique sur sphère de 1 737,4 km (jamais « 20 x 100 km »). Elle se cuit par
`node scripts/bake-imagery-tiles.mjs --only moon-lroc-nac-apollo11-5m` (mode `region` du même cuiseur,
code pur dans `scripts/pds-region.mjs`, jamais une seconde chaîne). La géométrie est lue à l'étiquette de
l'IMG, confrontée à ses emprises (écart sous un pixel) ; `sourceCoordinates` est la seule fonction qui relie
géographie et indices du tableau (ligne 0 = nord, échantillon 0 = ouest ; garde
`src/config/pdsRegionGeoreference.test.ts`, falsifiée : transposition, nord inversé, décalage). Un
décalage de longitude d'environ un pixel (5 m) reste possible, l'étiquette ne le tranchant pas.
La réflectance devient 8 bits à 9 500 niveaux par unité : facteur apparié à la moyenne de la WAC v02 sur 18 992
échantillons communs, une continuité visuelle, pas un étalonnage (la corrélation est de 0,21). Le maximum de la
source (0,054) vaut 513 niveaux et est ÉCRÊTÉ à 255 ; la mesure (manifeste, `region.photometry`) donne
0,010 % des échantillons valides écrêtés (579 sur 5,54 millions, le 99,99e centile vaut 256) et 2,09 % à zéro
(réflectance nulle ou négative : bruit et ombre). Les 442 835 échantillons nuls de la source ne sont JAMAIS
encodés : une tuile qui en touche un est omise (404, repli sur la base), les noirs écrits sont donc de
vraies mesures. Seules les tuiles de la grille de la base entièrement valides sont écrites (niveaux 11 à 13,
334 tuiles, 5 063 008 o). Les données PDS sont dans le domaine public (conditions de LROC lues le 2026-11-20),
crédit NASA/GSFC/Arizona State University.

**Hébergée, activation en PR (2026-11-21).** Les 334 objets (hachage `2a218dbaa134`) sont sur le service de
données, vérifiés en volume et en HTTP. La fiche `moon-lroc-nac-apollo11-5m` et son manifeste sont livrés par
la PR d'activation (Draft, non fusionnée au moment de l'écriture : la fonctionnalité n'est pas visible en
production tant qu'elle ne l'est pas). Le bandeau annonce la résolution des carreaux PEINTS (niveau 11 : 10 m
par pixel), pas les 5 m de la source ; la géométrie reste celle du relief LOLA (83 m). Le jeu n'est chargé qu'à
la demande, par tuile, sous la visée dans l'emprise. L'inventaire des objets reste dans
`scripts/pending-publication/moon-lroc-nac-apollo11-5m/objects.json` (contrat de publication et de retour
arrière : `PUBLICATION.md` du même dossier) ; le scénario navigateur déterministe est
`e2e/regionalImageryMoon.spec.ts` (service qui sert, qui n'a rien, qui est en panne). Le plancher d'approche
s'ouvre jusqu'au premier niveau que la région sert sous la visée (une emprise plus étroite que les tuiles des
niveaux qui suivent la base n'en sert aucune avant le niveau 11).

**Aucune imagerie régionale de la Lune ni de Mars n'est livrée (2026-11-20).** Deux candidates ont été
construites sur la chaîne ci-dessus (la NAC d'Apollo 11 et la CTX d'Olympus Mons, hébergées par
NASA Trek) puis RETIRÉES du catalogue : aucune n'a de droits établis. Les conditions LROC déclarent
publiques les données du PDS et protégées celles du site, sans nommer les mosaïques de Trek ; la
CTX d'Olympus Mons est une section préliminaire du Murray Lab, distincte des versions V01 et Beta01
dont le laboratoire accorde l'usage libre « pour tous usages » avec le crédit NASA/JPL/MSSS/The Murray
Lab. Ces deux versions sont servies en tuiles par Esri (`astro.arcgis.com`, 512 px, 5 m au niveau 12,
sans clé), mais la FAQ d'Esri réserve ces services à un logiciel Esri ou à un abonnement et interdit
de les auto-héberger : l'usage par une application tierce n'est pas établi. Côté Lune, la NAC
`NAC_ROI_APOLLO11LOA` est au PDS (IMG de 2,06 Go à 0,52 m/px, version à 5 m de 22,8 Mo) sans service de
tuiles. Le travail est conservé dans la branche `gal-immersion-003b-research-trek`. Le moteur, lui, est
livré et testé avec des sources fictives. Un champ `rights: notice` d'une fiche de jeu de tuiles
exprime une autorisation d'usage explicite qui n'est pas le domaine public (jamais un CC0 ni un
identifiant SPDX inventé). Une imagerie plus fine n'est PAS un éclairage assisté :
l'éclairage de lecture reste un réglage à part. Garde : `PlanetarySurfaceEngine.regional.test.ts`,
`regionalImagery.bbox.test.ts`.

**Le ciel n'est plus une cubemap (2026-10-18).** Posée en `scene.background`, l'image équirectangulaire
des étoiles était convertie par Three.js en une cubemap dont chaque face mesure la HAUTEUR de
l'image : au palier « high », six faces 4096 × 4096 en RGBA8 avec leurs mipmaps, soit environ
512 Mio, en plus de la source 8k (171 Mio) restée référencée. Mesuré par les allocations du pilote
(`texImage2D` sur les six faces), et INVISIBLE à la sonde `?debug-perf`, qui ne compte que les
textures des matériaux : ses 528 Mio pour la Terre en Explo en omettaient plus de la moitié. La
conversion re-téléversait aussi l'image 8k (elle passe la source en `minFilter = Linear` le temps
du rendu, donc une seconde texture GPU) et faisait six rendus 4096² au démarrage. Le ciel est
désormais un triangle couvrant l'écran qui lit l'image directement (`equirectangularSky.ts`, la
même formule `equirectUv` que la conversion) : il ne reste que la source, comptée par la sonde.
Comparé à la production sur quatre visées dont les deux pôles de l'image : écart moyen 0,3/255,
contre 0,13/255 entre deux chargements de la production elle-même (le scintillement). **Un seul
niveau de mipmap pour toute l'image**, calculé du champ de vision et de la hauteur de l'écran
(`skyLod`, `textureLod`) : une première version le laissait déduire des dérivées avec une
anisotropie de 16, et en rendu LOGICIEL chaque image passait de 102 à 293 ms sur la Lune ; deux
descentes de surface ne finissaient plus en CI (runs SIMULTANÉS : `main` sain, la branche non). Avec
le niveau unique : 101 ms (102 en production), et le pire blocage au démarrage en rendu logiciel
tombe de 5,5 s à 1,1 à 1,3 s, la conversion n'ayant plus lieu. Aucun réglage d'échantillonnage n'est
plus changé après le téléversement (filtre et anisotropie posés après retéléversaient toute
l'image, 100 ms). Gardes : `equirectangularSky.test.ts` (aucun module ne pose une image en
`scene.background`, intensité suivie, niveau de mipmap ; falsifiées).

**Les segments d'éphémérides, indexés (2026-10-18).** `_segmentAt` parcourait TOUS les fichiers
chargés pour chaque position demandée, donc pour chaque point de chaque orbite : 162 ms de temps
propre dans un seul recalcul des orbites à l'approche de la Terre (frein × 4), sur un blocage de
632 ms. Un index `segmentOf` → segments, reconstruit quand la table grandit, le remplace ; retiré,
77 tests de `pnpm verify` rougissent (les survols de BepiColombo en tête). Après correction, le
recalcul des orbites ne pèse plus que 93 ms dans le blocage où il apparaît encore.

**Rendre la place en une seconde, et toute (2026-10-18).** « Libérer » la section hors ligne
supprimait les ~230 entrées du magasin une par une, chacune attendue : 22 à 38 s sous frein CPU
× 6 en production, aussi longtemps que le téléchargement, et plus d'une minute sur le coureur de CI
le plus lent (un réessai l'a révélé). Supprimées en parallèle : 1,5 à 1,6 s. Et le magasin se
vidait AVANT les écritures encore en file, qui y retombaient aussitôt : il attend désormais
qu'elles soient rangées (garde falsifiée dans `src/core/ephemerisOffline.test.ts`).

**KTX2 n'est PAS appliqué, et c'est une mesure (2026-10-18).** La Terre en Explo tient 528 Mio de
textures en régime établi, dont **342 Mio pour deux cartes 8k** (couleur et normales, 171 Mio chacune
en RGBA8 avec leurs mipmaps) ; toutes les autres pèsent 11 Mio ou moins. Ces deux cartes n'existent
qu'au palier « high » : `low` et `medium` plafonnent à 2k (`core/qualityTier.ts`), donc un téléphone
ne les charge jamais. Encodées par `ktx create` (KTX-Software 4.4.2) et relues par le transcodeur de
three, contre la source :

| Carte 8k | JPEG livré           | UASTC + zstd                          | ETC1S                                   |
| -------- | -------------------- | ------------------------------------- | --------------------------------------- |
| Couleur  | 3,5 Mo, 171 Mio GPU  | 15,2 Mo (× 4,3), 47,3 dB, ~43 Mio GPU | 2,8 Mo, 34,5 dB (écart jusqu'à 156/255) |
| Normales | 10,7 Mo, 171 Mio GPU | 36,8 Mo (× 3,4), 34,4 dB              | inutilisable                            |

Sur le seul palier où le gain existe, il coûte quatre fois les octets d'une carte couleur ou une
perte visible de près. **Ce qui rouvrirait la question** : un palier « high » servi à une machine
dont la mémoire vidéo manque (mesurée, pas supposée), ou un encodage dont les octets restent proches
du JPEG à qualité égale.

**La carte de normales en deux canaux (RG8) est écartée aussi**, et pour une autre raison : z ne se
reconstruit pas de x et y. Mesuré sur le 8k livré : 11 % des texels s'écartent de 5° ou plus de la
normale reconstruite (au plus 152°), 29 554 pointent vers l'intérieur. La carte ne porte pas des
normales unitaires.

## Une visite guidée est une FICHE, pas du code (lot 21)

Une visite guidée scénarisée (« Naissance d'une éclipse », « La danse des Galiléennes »…) est une
fiche JSON du registre, `src/registry/tours/{id}.json`, plus son identifiant dans
`src/registry/tours/order.json`. **Ajouter une visite ne touche aucune ligne de TypeScript** : c'est
le même patron de donnée que le registre d'entités, les jeux de tuiles et les champs de hauteur,
prouvé ici une quatrième fois.

Les six pièces, dans l'ordre où une fiche les traverse :

| Pièce                                                    | Rôle                                                                                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `src/registry/tours/*.json`                              | la visite : un titre, une suite d'étapes                                                                                               |
| `src/registry/schema/tour.ts`                            | le schéma Zod, SEULE déclaration de la forme ; `tour.schema.json` en est généré par `pnpm schema:generate` et comparé octet pour octet |
| `src/registry/tours/index.ts`                            | l'ordre (`TOUR_ORDER`) et la conversion pure d'une fiche en script ; AUCUN glob                                                        |
| `src/registry/tours/lazy.ts`                             | le chargeur différé : un `import()` par fiche, seul chemin de l'application vers le contenu d'une visite                               |
| `src/registry/tours/all.ts`, `src/config/tourScripts.ts` | la lecture EXHAUSTIVE (glob), build et tests seulement : jamais importée par le démarrage                                              |
| `src/config/tourEvents.ts`                               | la résolution d'un événement (`resolveEventDate`)                                                                                      |
| `src/core/tourEngine.ts`                                 | le séquenceur PUR qui exécute les étapes                                                                                               |
| `src/ui/tourPlayer.ts`                                   | la carte, le sélecteur, le focus, la localisation                                                                                      |

## Les noms de la surface viennent de l'UAI, et arrivent à l'approche

Trente-six corps du catalogue portent des formations nommées, dont 9 087 pour la seule Lune ; le
total se lit dans `src/config/gazetteerIndex.json` (15 920 au 2026-09-30, après le retrait de douze
doublons que l'UAI publie elle-même, cf. ci-dessous). La seule autorité qui nomme une formation planétaire est le _Working Group for
Planetary System Nomenclature_ de l'UAI, et son Gazetteer publie chaque nuit, par corps, un KMZ
qui porte tout ce qu'elle a approuvé. `pnpm gazetteer:generate` le lit ; rien n'est saisi à la
main, et surtout pas une étymologie.

**Trois décisions tiennent ce contrat.**

- **La liste des corps se DÉRIVE** : la page de téléchargement de l'UAI dit lesquels elle couvre,
  et on croise avec `src/registry/entities/`. Ajouter un corps au catalogue amène ses noms ; un
  corps que l'UAI ne couvre pas ne produit pas de fichier vide. C'est la leçon du lot 29.
- **L'index vit dans `src/`, les données dans `public/`**, et ce n'est pas un goût : Vite REFUSE
  qu'un module de l'application importe depuis `public/`. L'application a besoin, AU BUILD, de
  savoir quels corps portent des noms — c'est ce qui lui évite de demander quoi que ce soit au
  démarrage — et pas des formations elles-mêmes. 2 729 octets entrent dans le bundle, 3 174 028 sont
  servis à l'approche, sous 8 rayons apparents, comme les tuiles de surface.
- **L'UAI publie parfois DEUX FOIS la même formation**, sous le même lien de fiche et sans champ
  qui dise laquelle est courante (mesuré le 2026-09-30 : douze identifiants sur Dione, Mars et
  Mercure). Une copie identique est retirée ; une copie DIVERGENTE (Kunisada : deux centres à
  0,16° l'un de l'autre) est tranchée par la FICHE de l'UAI, diamètre puis latitude, et une fiche
  illisible fait échouer le générateur. La longitude de la fiche n'est pas comparée : elle y est
  affichée positive vers l'OUEST. Trouvé par la garde du lot 40.3, qui compte les formations
  observées par identifiant et en voyait une de moins que l'index.
- **La provenance voyage AVEC la donnée**, dans l'index : le registre `src/registry/providers/`
  décrit les sources des FAITS affichés par corps, et sa garde refuse une fiche que rien ne cite.
  La mention de domaine public et la citation sont celles que l'UAI DEMANDE, lues dans sa FAQ.

**LE DÉFAUT QUI NE SE VERRAIT SUR AUCUNE CAPTURE.** L'UAI publie ses KML en longitude **EST de 0 à
360** ; `core/frames.ts` travaille en **EST de −180 à 180**. Les deux sont EST : il n'y a aucun
miroir à appliquer, seulement un repliement, et l'intervalle rendu est semi-ouvert `[-180, 180)`
pour que la couture ne fasse pas dériver un aller-retour de 360°. Un miroir ne déformerait rien et
poserait chaque nom à l'exact opposé de sa formation, sur une sphère qui aurait toujours l'air
juste. `core/gazetteer.test.ts` le croise contre `frames.ts` plutôt que contre un signe deviné.

**Le placement passe par `CelestialObject.surfacePointToWorld`**, donc par la chaîne qui oriente
vraiment la surface à l'instant de la scène — la même que les épicentres de séismes. Reconstruire
la phase autrement redonnerait une longitude indépendante de celle qui est RENDUE.

**Ce que le navigateur a trouvé et que le code ne montrait pas** : une adresse d'actif RELATIVE
résout contre le CHEMIN du corps (`/moon/assets/gazetteer/moon.json`, 404), et le témoin
`data-names` que lit l'e2e gardait la valeur de l'image précédente sur chaque sortie anticipée,
donc il annonçait encore cinq noms après qu'on se soit éloigné.

### Le vocabulaire des étapes est FERMÉ

Une fiche ne porte aucune expression : elle choisit parmi onze formes nommées (neuf jusqu'au 2026-11-27, SUPERSEDED : `inspectCraft` et `setEdition` ajoutées par GAL-TOUR-EXCELLENCE-002), exactement comme les
formes déclarées du registre d'entités (`{"$deg": …}`). C'est cette fermeture qui permet à la
donnée de décrire un comportement sans devenir du code.

| Forme          | Effet                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flyTo`        | vole vers un corps ou une cible navigable, par `PlanetNavigation.selectBody` ; avec `from`, la regarde ensuite DEPUIS un autre corps (lot 57) ; avec `side`, de PROFIL par rapport à un corps (lot 58, § « Les activités pour la classe ») ; `distanceRadii` (1,5 à 60 rayons de la cible, 2026-10-28) pose la distance d'arrivée APRÈS le cadrage (`CameraSystem.viewAtRadii`, même nombre en Éduc et en Explo) |
| `jumpToDate`   | saute à une date déclarée, `{"$date": "…Z"}`                                                                                                                                                                                                                                                                                                                                                                     |
| `jumpToEvent`  | saute à la prochaine occurrence RÉELLE d'un événement, depuis la date courante                                                                                                                                                                                                                                                                                                                                   |
| `setTimeScale` | accélère (ou renverse) le temps, plafonné à ce que le curseur sait représenter                                                                                                                                                                                                                                                                                                                                   |
| `setMode`      | bascule l'échelle, `educ` ou `explo` (lot 35)                                                                                                                                                                                                                                                                                                                                                                    |
| `diveTo`       | plonge sur un lieu NOMMÉ du corps suivi, cadré sur `frameKm` (lot 63, § « La visite qui montre un lieu à deux dates »)                                                                                                                                                                                                                                                                                           |
| `setSurface`   | choisit le fond d'imagerie du sol, un des `SURFACE_CHOICES` ; la visite rend le fond de DÉPART                                                                                                                                                                                                                                                                                                                   |
| `caption`      | une légende localisée ; sans `durationMs` elle attend un geste                                                                                                                                                                                                                                                                                                                                                   |
| `wait`         | laisse la scène tourner                                                                                                                                                                                                                                                                                                                                                                                          |
| `inspectCraft`| ouvre l'inspection 3D de l'engin (son modèle), attend qu'elle soit refermée ; la carte de la visite se retire pendant (GAL-TOUR-EXCELLENCE-002)                                                                                                                                                                                                                                                                   |
| `setEdition`  | pose une observation datée de la surface d'un corps (éditions OPAL), la plus proche de la date de la scène ; rendue au défaut à la fin                                                                                                                                                                                                                                                                            |

**`setMode` est la seule forme ajoutée depuis le lot 21** (SUPERSEDED : `diveTo` et `setSurface` au lot 63, `inspectCraft` et `setEdition` le 2026-11-27), et elle suit le patron de `flyTo` :
l'hôte agit, puis le moteur attend un FAIT (`isMorphing`), jamais une durée. Recopier
`MORPH_DURATION_S` ici l'aurait rendue silencieusement trop courte le jour où elle change, et la
légende suivante se serait affichée sur une scène à mi-chemin, c'est-à-dire sur aucune des deux
échelles. **Une visite RESTITUE ce qu'elle emprunte** : `tourPlayer.finish()` remet le mode du
DÉPART, comme il rend la vitesse demandée, et jamais « éduc » en dur — un utilisateur déjà en
Explo ne doit pas en être sorti par une visite. La preuve qu'une forme n'est pas spéculative est
qu'une fiche s'en serve : « Voyage aux confins » passe en Explo juste avant Sedna, là où la
ceinture cesse d'être une file de points bien rangés.

**Ce qu'une visite rend, et ce qu'elle laisse (décision du 2026-11-12).** Une visite touche deux
sortes d'état, et le contrat les sépare.

- **Les réglages EMPRUNTÉS, que `tourPlayer.finish()` rend** : le mode (celui du DÉPART), le fond
  d'imagerie (celui du DÉPART), la fiche ouverte (refermée, retour à la vue globale) et le
  permalien (suspendu pendant la visite, rendu à la fin).
- **La vitesse, EMPRUNTÉE puis rendue (GAL-PRODUCT-013).** Une visite n'écrit jamais l'horloge :
  elle emprunte la vitesse par `playback.borrowSpeed(scale)` et la rend par `releaseSpeed()`, que
  `MainSolarSystemApp` fournit à `tourPlayer`. `ui/playback` distingue trois vitesses : celle que le
  visiteur a DEMANDÉE (`askedValue`, signe compris, que la visite n'écrit jamais), celle que la
  visite EMPRUNTE (stockée comme une position de curseur, `sliderFromScale`) et celle qui
  s'APPLIQUE (l'une des deux, plafonnée par le lien). L'horloge, la poignée, le libellé et
  l'`aria-valuetext` disent toujours la vitesse appliquée, d'une seule voix, pendant la visite comme
  après. À la fin (normale, « Fermer », Échap) la vitesse demandée avant la visite revient, même
  dans le sens du passé. Un geste du visiteur pendant la visite met fin à l'emprunt et gagne. Une
  visite qui ne change pas la vitesse ne la change pas. Le plafond de débit s'applique à l'emprunt
  comme à la demande, sur la magnitude et en gardant le sens du temps : s'il se relâche, la vitesse
  empruntée (pendant la visite) ou demandée (après) revient. La poignée est arrondie par le curseur
  natif (`step="1"`) : sa position n'est qu'une représentation APPROCHÉE de la vitesse appliquée
  (mesuré à 200 000x : valeur 86, soit un facteur 1,025, et au pire environ 1,2), tandis que le
  libellé, l'ARIA et l'horloge portent la vitesse exacte.
- **La DATE de la simulation, que la visite laisse.** Ce n'est pas un réglage emprunté, c'est
  l'état de la simulation. Une visite qui saute à une date (`jumpToDate`, `jumpToEvent`) laisse la
  date atteinte, que la fin soit normale, le bouton « Fermer » ou la touche Échap : le visiteur
  qui vient de voir l'éclipse la poursuit à sa date. Conséquences voulues : le lien porte cette
  date (`date=`, écrit par `permalink.sync()` à la fin) et rouvert il la retrouve ; l'horloge
  continue à vitesse réelle depuis cette date ; le point à côté de l'horloge passe de « présent »
  à « hors présent » ; le bouton « retour au présent » ramène à aujourd'hui, et le lien le suit.
  Une visite qui accélère le temps avance aussi la date, et la règle est la même.

`e2e/tourDateContract.spec.ts` garde ce contrat avec la visite de l'éclipse : date finale conservée
après la fin normale et après « Fermer », date du lien cohérente avec le champ de date et retrouvée
à la réouverture du lien, retour au présent, mode de départ rendu (la visite de l'éclipse passe
en Explo puis le rend). La vitesse n'y est comparée que sur ce scénario, qui part de 1:1 et que
la visite de l'éclipse ne change pas : la restitution d'une vitesse empruntée est gardée par
`ui/playbackTour.test.ts` (le vrai `ui/playback`, DOM simulé, plafond réglé à la main : sept
transitions du plafond, en avant et en arrière, une visite qui finit pendant un creux du lien, un
geste du visiteur pendant la visite) et `e2e/tourSpeed.spec.ts` (vitesse signée MESURÉE sur la date
de simulation, départ 1:1, en avant et en arrière, fin normale, « Fermer » et Échap, desktop et
390 px, date atteinte conservée).

**La visite qui montre un lieu à deux dates (« Le delta du Nil dans le temps », 2026-10-20).** Deux
formes de plus, `diveTo` et `setSurface`, pour qu'une fiche puisse montrer le MÊME cadrage à deux
dates sans qu'aucun module ne connaisse le Nil. Ce que la mesure a imposé, et qu'un lecteur de la
fiche ne devinerait pas :

- **Le cadrage se dit en km (`frameKm`), pas par le nom.** « Nile Delta » ne porte qu'un niveau de
  zoom d'apparition (Natural Earth), soit environ 1 000 km, trop large pour voir ce qui change. À 150 km on voit le delta entier et AUCUN changement net ; à 40 km autour du
  Caire, le désert à l'ouest de la ville passe de presque vide (2016) à des dizaines de champs ronds
  (2025), mesuré sur les captures des deux éditions, même visée, même altitude.
- **La plongée se REJOUE jusqu'à son cadrage (`DIVE_ATTEMPTS`).** Les bornes d'approche de la caméra
  suivent la finesse de l'imagerie DÉJÀ servie, qui ne s'affine qu'en approchant : la première
  plongée s'arrêtait à 471 km là où la cible en demandait 96. `placeDive.reached()` compare la
  distance obtenue à la distance voulue ; le moteur rejoue, borné.
- **L'attente d'une surface calme est BORNÉE (`SURFACE_SETTLE_TIMEOUT_MS`)** : une visite ne reste
  jamais suspendue au réseau, la légende paraît et le bandeau de provenance dit ce qui est
  affiché. Le moteur laisse d'abord `SURFACE_NOTICE_MS` à la surface pour NOTER un changement
  (elle ne réévalue ses carreaux qu'à l'image suivante, et un compte lu avant vaut zéro sans que
  rien soit arrivé), puis attend `data-surface-busy`. Un saut de date n'attend la surface QUE si la
  visite y a touché : les autres visites ne ralentissent pas.
- **Il faut replonger après chaque saut de date** : la Terre tourne sous une caméra fixe, et la
  visée dérivait de 0,3° (36 km) entre 2016 et 2025 au même instant de la journée.
- **Un saut de date n'est PAS appliqué tant que ses éphémérides ne sont pas arrivées**
  (`OrbitalMechanics.jumpToDate`, décision D3) : le champ de date affiche déjà la cible, mais la
  scène, rotation de la Terre comprise, montre encore l'ANCIENNE date. Une plongée lancée dans
  l'intervalle visait le delta dans l'orientation ancienne, puis, à l'arrivée des octets, la Terre
  sautait de 123° sous la caméra : écran presque NOIR (luminance 3 à 6 sur 255, côté nuit) pendant
  12 à 20 s sur le vrai GPU, la visée à 35,9° N, 154,3° E au lieu de 30,87° N, 31,16° E. Signalé sur
  téléphone (« tout noir »), reproduit le 2026-10-20 par le relevé `?debug-surface`. Le moteur
  attend maintenant `TourRuntimeHost.isDatePending` après `jumpToDate` et `jumpToEvent`, bornée par
  `DATE_SETTLE_TIMEOUT_MS` comme la surface ; mesuré après, la visée reste sur le delta dès la
  première seconde et l'étape 5 arrive à 15 s au lieu d'environ 40. Garde : `tourEngine.test.ts`
  (« ne plonge pas tant que la date demandée attend ses octets », falsifiée).
- **Les deux éditions n'ont pas la même radiométrie** (celle de 2025 est bien plus sombre). La
  légende le DIT et demande de comparer les formes, pas les couleurs.
- **La plongée referme les panneaux** : la fiche du corps, ouverte par le vol, couvrait le centre
  d'un écran de 390 px et cachait l'imagerie.
- Gardes : `src/config/tourSurface.test.ts` (un lieu cité existe, `frameKm` requis sur la Terre, une
  légende ne dit que l'année de la date affichée, pour les visites qui choisissent un fond), et
  `e2e/tourPlayer.spec.ts` (le fond est rendu, la visite va à son bout imagerie coupée).
- Piège de dev : une fiche de visite AJOUTÉE pendant que `pnpm dev` tourne n'entre pas dans la
  carte des traductions (module virtuel mis en cache) ; ses légendes restent en anglais jusqu'au
  redémarrage du serveur. Le build de production est juste.

**L'angle d'une visite est un CORPS, pas trois nombres (lot 57, 2026-10-18).** `flyTo` accepte un
`from` facultatif : une fois le vol fini, et pas avant (l'arrivée du vol écraserait la pose), le
moteur demande à l'hôte de regarder la cible depuis ce corps, par le même
`CameraSystem.viewFromBody` que les pages d'éclipse de Lune. Des angles fixes, lus dans le permalien
de `#share-btn`, ne vaudraient que pour la date où on les a lus ; un corps nommé se recalcule sur les
positions de la scène, donc d'une éclipse à la suivante. Le schéma refuse une cible regardée depuis
elle-même. La fiche qui s'en sert est « Naissance d'une éclipse », et ce qu'elle montrait avant est
la raison de la forme : sa dernière légende annonçait l'ombre de la Lune sur la Terre alors que la
scène restait en Éduc (où l'ombre n'est qu'un assombrissement du globe entier) et que la caméra
était du côté Soleil de la Lune, qui cachait ainsi sa propre ombre. Elle passe désormais en Explo et
regarde la Terre depuis la Lune. **En la vérifiant à l'image, un défaut de rendu est apparu** : les
nuages n'étaient pas dans l'ombre de la Lune (leur matériau n'était pas compilé avec l'ombre par
fragment, et rien ne leur envoyait sa source), et la zone d'ombre de l'éclipse du 2027-02-06 en est
couverte. Mesuré contre un témoin pris un jour sidéral plus tard, même cadrage : rapport de
luminance de 0,90 à 1,14 partout avant, 0,82 à 0,89 dans la zone d'ombre après, rien d'autre ne
bouge (`overlayEclipse.test.ts`, falsifié). L'ombre reste discrète sur une éclipse annulaire, et
c'est une conséquence de `SHADOW_GAMMA` (3,2, un resserrement perceptif pensé pour un observateur au
sol), non d'un défaut : le changer est une décision de rendu, pas un correctif.

**`jumpToEvent` est la forme qui a fait disparaître une exception de code.** Jusqu'au lot 21,
`ui/tourPlayer.ts` préfixait un saut de date à la visite dont l'identifiant valait `eclipse` : une
visite n'était donc pas tout à fait de la donnée, et une deuxième visite voulant sauter à une date
réelle aurait exigé une deuxième exception. La date est désormais résolue à l'exécution, depuis
`core/astronomicalEvents.ts`, dont `ASTRONOMICAL_EVENT_KINDS` est le propriétaire unique des
quatorze formes ; le schéma les cite en les important, jamais en les recopiant. **Une date écrite en
dur dans une fiche deviendrait fausse avec le temps ; une date dérivée ne peut pas.**

Le moteur reste sans astronomie : il passe la forme et le corps à l'hôte
(`TourRuntimeHost.jumpToEvent`), et c'est la façade qui résout (`resolveEventDate`). La fenêtre de
recherche s'ÉLARGIT (400 puis 4 000 jours) au lieu de partir large, parce qu'une opposition de Mars
(780 jours de période synodique) sort d'une fenêtre calquée sur l'éclipse. Aucune occurrence trouvée
rend `null`, et l'étape ne saute pas plutôt que de sauter à côté ; un test résout chaque forme citée
par une fiche depuis dix dates de référence étalées sur une décennie, pour que ce cas reste
théorique.

### Le texte d'une visite suit la voie des quatre langues

> **SUPERSEDED le 2026-11-19 (GAL-TOUR-SCALE-001)** pour ce qui suit : les visites n'empruntent plus
> les cartes de langue du catalogue. Voir § « Les visites à la demande » plus bas ; le paragraphe
> ci-dessous décrit l'état du lot 21.

Les légendes et les titres sont des blocs localisés à QUATRE langues obligatoires, comme partout
dans le registre depuis le lot 20. Ils passent donc par la même dérivation : le navigateur ne reçoit
que l'anglais des fiches, les trois autres langues arrivent dans la carte de leur langue
(§ « Quatre langues, une seule chargée »). Avant ce lot, les neuf légendes et les trois titres des visites étaient
écrits dans `config/tourScripts.ts`, donc **les quatre langues partaient chez tous les visiteurs** :
faire de la visite une donnée l'a allégée au lieu de l'alourdir.

Le prix à payer est nommé : le texte du registre passe par **cinq listes de dossiers tenues à la
main** (le greffon `deriveRegistryText` de `vite.config.ts`, `TEXT_ROOTS` de
`config/catalogueText.ts`, `scripts/localized-fields.mjs`, `src/registry/registryText.test.ts`, et
la découverte de `config/catalogueText.test.ts`), et **aucune n'échoue bruyamment si on l'oublie**.
D'où la garde du lot : `src/config/catalogueText.test.ts` confronte la carte livrée aux fiches du
DISQUE dans les deux sens, en DÉCOUVRANT les dossiers plutôt qu'en les listant. Elle a immédiatement
dénoncé un défaut réel, décrit ci-dessous.

### Le défaut qu'elle a trouvé : `Object.values` d'une `Map` est vide

`hydrateLocalized` traversait tableaux et objets, pas les `Map`. Or `NAVIGABLE_TARGETS` et
`NAVIGABLE_BODIES` sont des `Map` : les **14 objets d'instrument** (11 sondes, 3 interstellaires)
lisaient donc l'ANGLAIS dans les trois autres langues, alors que leur traduction était bel et bien
téléchargée dans la carte. Mesuré le 2026-09-28 : **0 bloc reposé au lieu de 28**. Le défaut est né
avec la dérivation du lot 20 et n'était visible que dans le navigateur, puisqu'en test les fiches ne
sont pas allégées. `core/registryText.ts` traverse maintenant une `Map`, et deux gardes le tiennent
(une unitaire dans `src/registry/registryText.test.ts`, une d'intégration dans
`src/config/catalogueText.test.ts`), chacune falsifiée séparément.

## Les noms de la Terre viennent de Natural Earth (lot 53)

L'UAI ne nomme pas la Terre : le gazetteer donne ses formations à 44 corps et aucune à la Terre,
seul corps majeur qui n'affichait aucun nom. Ses noms viennent de **Natural Earth**, en domaine
public (« No permission is needed to use Natural Earth. Crediting the authors is unnecessary. »,
naturalearthdata.com/about/terms-of-use, lu le 2026-10-16), dont les traductions sont celles de
Wikidata (CC0).

- `pnpm earthnames:generate` lit quatre couches de la version ÉPINGLÉE `v5.1.2` (océans et mers,
  régions physiques, sommets et points cotés, lieux habités), cache daté dans
  `.cache/earth-names/`, `--offline`, `--check`. Il écrit `public/assets/earth-names/earth.json`
  (servi à l'approche de la Terre seulement, comme le fichier d'un corps du gazetteer) et
  `src/config/earthNamesIndex.json` (provenance et comptes, lu par `/sources`).
- **La règle d'affichage est celle de la source** (`core/earthNames.ts`) : Natural Earth publie pour
  chaque nom le niveau de zoom d'une carte web où il paraît (`MIN_ZOOM`, `min_zoom`, `min_label`)
  et, pour un nom trop grand vu de près, celui où il s'efface (`max_label`, la Méditerranée de 2 à
  7,5). La vue est convertie en niveau de zoom par la DÉFINITION d'un niveau, sa résolution à
  l'équateur (40 075 016,686 m sur 256 × 2^z pixels), à partir des mètres par pixel au point de
  la surface le plus proche. Aucune taille n'est inventée pour une ville.
- Le nom d'un polygone se pose sur son pôle d'inaccessibilité (le point intérieur le plus loin de
  son bord), pas sur son centroïde, qui tomberait à terre pour un golfe en croissant.
- La couche est celle des noms de surface (`ui/gazetteerOverlay.ts`), avec son placement par
  `CelestialObject.surfacePointToWorld` et son évitement d'étiquettes, mais le nom est écrit dans
  la LANGUE de l'interface ; le portugais du Brésil lit le portugais de Wikidata (`pt`), la source
  n'ayant pas de variante brésilienne. Le canevas publie `data-drawn`, les noms écrits, parce
  qu'un canevas ne se lit pas et que la langue d'un nom doit se vérifier.
- **Un nom caché par un autre corps n'est pas écrit** (2026-10-16, pour tous les corps) : la Lune
  devant la Terre laissait écrire « Rio de Janeiro » par-dessus elle (capture lue). La couche
  reçoit l'occultation des autres couches 2D (`core/screenOcclusion.ts`, ligne 45.8), la cible
  exclue ; garde dans `e2e/earthNames.spec.ts`, falsifiée.

Gardes : `src/core/earthNames.test.ts` (conversion, règle, langue), `src/config/earthNames.test.ts`
(fichier contre index, témoins Everest, Méditerranée, Himalaya, licence) et `e2e/earthNames.spec.ts`
(rien au démarrage ; à l'approche, des noms en français, falsifié en rendant toujours l'anglais).

## Quelles missions ont étudié ce corps (lot 40)

L'application savait **où** est une sonde à une date (trajectoires Horizons, lot 8) et, depuis le
lot 37, **nommer** une formation. Elle ne savait pas dire ce qui est venu ici, ni quand. Elle le
dit maintenant, sur la fiche de chaque corps : **112 missions distinctes**, dont **48 corps sur 58
en déclarent au moins une**, et les dix autres portent la phrase qui l'explique.

**La source est le registre de contexte du Planetary Data System**, interrogé par
`pnpm missions:generate`, et elle a été choisie après mesure, pas par élimination :

- **il fédère cinq espaces de noms sous une seule API** — `urn:nasa:pds`, mais aussi
  `urn:esa:psa` (BepiColombo, JUICE, Mars Express, Rosetta, Venus Express, ExoMars),
  `urn:jaxa:darts` (Hayabusa2), `urn:isro:isda` (Chandrayaan-1) et `urn:kari:kpds`. La priorité
  ESA du projet est donc servie sans seconde source. **Cette liste est DÉRIVÉE** des identifiants
  livrés : ma version écrite à la main en oubliait deux, et c'est la garde qui l'a dit ;
- **la cible d'une investigation est complète** : Voyager y déclare 55 cibles, dont les cinq
  grandes lunes d'Uranus et les quatre de Neptune ;
- **une seule requête rend tout le registre**, donc le relevé ne dépend pas de 112 disponibilités.

**CE QUE LE BLOC AFFIRME, ET RIEN DE PLUS.** Le PDS déclare des **cibles**, c'est-à-dire ce dont
l'archive d'une mission parle ; ce n'est pas un relevé d'observations. La formulation du bloc le
dit, et il faut qu'elle le dise : le registre déclare « Near Earth Asteroid Scout » sur
**16 Psyché**, alors que cette mission visait un géocroiseur et n'a jamais été contactée après son
lancement. C'est très probablement une erreur de métadonnée du PDS — elle n'est pas corrigée en
silence, parce qu'une correction inventerait un jugement que la source ne porte pas.

### Trois choses que la mesure a trouvées, et qu'aucune relecture n'aurait données

**`pds:Investigation.pds:start_date` N'EST PAS UNE DATE DE LANCEMENT.** Le registre fait commencer
« Voyager » le **1972-07-01**, alors que Voyager 2 a décollé le **1977-08-20** selon notre propre
registre des sondes. C'est le début du **projet**. Nommer ce champ « lancement » aurait publié une
affirmation fausse, et c'est le croisement avec nos `launchDate` qui l'a dit. Le témoin est
permanent : `src/config/missions.test.ts` exige que les deux dates DIFFÈRENT, pour que personne ne
« corrige » un jour l'une vers l'autre en croyant réparer une incohérence.

**DEUX FAÇONS DE NE PAS DÉCLARER UNE FIN, et elles se ressemblent exactement.** **36 des 112
investigations ne déclarent aucune fin** : sur les 113 LIGNES servies, 31 rendent `null` et 6
rendent la sentinelle `3000-01-01`, l'écart d'une unité étant Venus Express, servie en deux lignes
portant chacune une des deux formes. Aucune des deux ne veut dire « toujours en
cours » : Venus Express porte la sentinelle alors que la mission s'est terminée en 2014, et
Venera 4 rend `null` alors qu'elle s'est tue en 1967. Livrer la sentinelle telle quelle aurait
affiché « de 2018 à l'an 3000 » ; en déduire « en cours » aurait affiché une sonde soviétique
encore active. `core/missions.ts` a donc un **quatrième état**, `startedEndUndeclared`, et c'est le
seul qui compte vraiment : l'application ne sait pas, et c'est cela qu'elle dit.

**LE REGISTRE SE CONTREDIT LUI-MÊME SUR UN PRODUIT.**
`urn:esa:psa:context:investigation:mission.venus_express` arrive en **deux lignes**, sous le même
`lidvid` `::1.1`, l'une portant la sentinelle et l'autre `null` ; et `summary.hits` a rendu 113
puis 112 à une heure d'intervalle pour le même contenu. Deux lignes d'un même identifiant sont donc
fusionnées, **mais seulement si elles disent la même chose une fois normalisée** — ce qui est le cas
ici, les deux formes de « pas de fin déclarée » se réécrivant `null`. Un désaccord réel fait
ÉCHOUER le générateur : choisir entre deux versions divergentes serait arbitraire, et l'arbitraire
n'a pas sa place dans un chiffre publié. Le chiffre publié est donc celui des **missions**, pas
celui des lignes.

### L'appariement corps ↔ cible ne se devine pas

Deux règles, et un **accord de classe exigé dans les deux cas** :

- le segment terminal de l'identifiant PDS doit être un corps du catalogue
  (`satellite.jupiter.europa` → `europa`), ou, pour un petit corps, être préfixé de la désignation
  SBDB que `scripts/fact-source-targets.json` DÉCLARE déjà (`16_psyche`, `1p_halley`) ;
- et le `pds:Target.pds:type` publié doit égaler le `targetClass` de la fiche, une fois mis en
  minuscules et l'espace remplacé par un souligné (`Dwarf Planet` → `dwarf_planet`).

Sans ce second accord, « 106 Dione » l'astéroïde s'apparierait à Dione la lune de Saturne. Un
désaccord **échoue**, il ne se saute pas en silence, et la falsification est faite : changer le
`targetClass` de Triton fait sortir le générateur en code 1.

Tout ce qui ne s'apparie pas est **imprimé, groupé par type publié**, et c'est un inventaire à lire :
50 satellites, 17 astéroïdes, 11 comètes et un objet transneptunien que le catalogue n'a pas — 67P,
Arrokoth, Didymos, Lutetia, Gaspra, Mathilde, Steins, les Troyens de Lucy.

### Zéro octet au démarrage, mesuré

|                                                |                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| Index (`src/config/missionIndex.json`)         | morceau séparé, **hors** clôture de démarrage (`NON_BOOT_CHUNKS`) |
| Listes (`public/assets/missions/{corps}.json`) | 48 fichiers, servis à l'ouverture d'une fiche                     |
| Adresse                                        | **ABSOLUE**, parce que le corps est porté par le CHEMIN de l'URL  |

Un corps que l'index donne à zéro ne déclenche **aucune** requête : son fichier n'existe pas, et
demander pour recevoir un 404 serait une requête de trop. L'adresse absolue n'est pas un détail :
`assets/missions/titan.json` résoudrait en `/titan/assets/missions/titan.json`, c'est-à-dire le
défaut exact que le lot 37 a payé dans un vrai navigateur. `e2e/missions.spec.ts` le prouve en
exigeant une réponse **200 sur la liste elle-même**, et la falsification est faite : rendre
l'adresse relative fait rougir deux scénarios.

**UN CORPS À ZÉRO MISSION ET UNE SONDE NE SE RESSEMBLENT PAS, et `config/missions.ts` les
distingue.** La fiche s'ouvre aussi pour une sonde et pour un objet interstellaire
(`config/navigable.ts`), et l'index ne porte que les corps du catalogue. Rendre une liste vide pour
Voyager 1 afficherait « aucune mission ne déclare ce corps », ce qui n'a aucun sens pour une sonde :
une mission n'est pas la CIBLE d'une archive, elle en est l'auteur. `loadMissions` rend donc une
liste (même vide) pour un corps, et `null` quand l'index n'a pas d'entrée — le bloc reste alors
masqué. Falsifié : sans la distinction, le scénario de la sonde rougit.

**AUCUNE LICENCE N'EST REVENDIQUÉE POUR CETTE DONNÉE, et c'est une décision.** L'index avait
d'abord été écrit avec `rights: "public-domain"` pointant la page de citation du PDS. Cette page,
LUE le 2026-09-30, ne dit rien de tel : elle donne des consignes de citation, aux fournisseurs
comme aux réutilisateurs. Les pages de politique du site (`/home/policies/`, `/about/`,
`/home/faq/`) rendent 404, et le lien « Privacy / Copyright » de son pied de page mène à la page de
confidentialité de la NASA, qui ne traite pas de la réutilisation. L'index publie donc ce qu'il
peut POINTER — `citingGuidance` — et la garde `src/config/missions.test.ts` **exige que `rights`
reste absent**, pour qu'une licence devinée ne revienne pas par la porte de derrière.

**Le compte par corps est dans l'inventaire dérivé** (`pnpm inventory:gaps`, colonne `missions`),
avec `aucune` distinct de `HORS INDEX` : zéro mission est une réponse mesurée, une entrée absente
est un générateur qu'on a oublié de relancer. **Et la source est surveillée** comme les autres :
`pnpm sources:health` DÉRIVE l'URL de l'API depuis l'index lui-même, et son marqueur se DÉRIVE à
son tour de la classe que la requête interroge (`pds:Investigation.pds:name` ici,
`pds:Instrument_Host.pds:name` pour le lot 42) — parce que cette API rend **HTTP 200 avec zéro
résultat** quand la requête ne correspond à rien, 60 octets d'apparence parfaitement normale, même
classe de piège que la page d'erreur du NSSDCA servie en 200. Le marqueur était écrit en dur
jusqu'au lot 42, matché sur le seul PRÉFIXE de l'URL : une seconde requête sur une autre classe
aurait donc été déclarée MUETTE alors qu'elle répond, et un guetteur qui crie au loup finit ignoré.

## Ce qu'une sonde embarque, et où elle a servi (lot 42)

Le lot 40 répond « qu'est-ce qui est venu ICI » sur la fiche d'un CORPS, et **il y laisse un trou
qu'il nomme lui-même** : « une mission n'est pas la cible d'une archive, elle en est l'auteur »
(`src/config/missions.ts`), donc le bloc « Missions » reste masqué sur la fiche d'une SONDE, qui
n'avait alors que son nom, sa description et ses quatre faits de lancement. Le même registre de
contexte du PDS déclare pourtant ses INSTRUMENTS. C'est ce que ce lot publie.

**Le chemin des données.** `pnpm instruments:generate` écrit `src/config/instrumentIndex.json` (les
comptes par sonde, importé DYNAMIQUEMENT, hors clôture de démarrage) et
`public/assets/instruments/{sonde}.json` (la liste, servie à l'ouverture d'une fiche). Rien n'est
demandé au démarrage. Les modules : `core/instruments.ts` (pur, ordre et regroupement par porteur),
`config/instruments.ts` (façade), `ui/instrumentsBlock.ts` (le bloc de fiche).

**L'état d'une investigation dans le temps N'EST PAS redéfini.** Une investigation a exactement la
forme d'un `MissionRecord`, et `missionStanding` de `core/missions.ts` répond déjà, avec son
quatrième état pour celles qui ne déclarent aucune fin. Une seconde horloge aurait fait diverger
deux réponses à la même question.

**LA JOINTURE EST DÉCLARÉE, PAS DEVINÉE**, et le champ qui aurait servi de clé ne peut pas en être
une : mesuré le 2026-09-30 sur les 130 porteurs de type « Spacecraft »,
`pds:Instrument_Host.pds:naif_host_id` rend **17 fois un NOMBRE** (Hayabusa2 « -37 »), **86 fois un
MNÉMONIQUE** (Voyager 1 « VG1 »), **26 fois `null`** et **UNE fois la phrase littérale « not
applicable »**. Les cibles vivent donc dans `scripts/pds-archive-targets.json`, jamais dans la fiche
du registre (que le bundle client charge) ni dans le script (un script ne déclare pas ses cibles).
Le générateur CROISE ce qui y est déclaré : le produit doit exister, son type doit être
« Spacecraft », et **quand `naif_host_id` EST numérique il doit être ÉGAL au `identifiers.naif` de la
fiche** — exercé sur donnée réelle par Hayabusa2 et OSIRIS-REx. Le type se LIT et ne se déduit pas
du segment de l'identifiant : `instrument_host:spacecraft.insight` porte « spacecraft. » et le type
publié « Lander », et c'est sur ce produit que la garde a été falsifiée.

**LA JOINTURE EST ASYMÉTRIQUE, ET UN SEUL SENS PERD UNE MISSION.** L'investigation `mission.apex`
(OSIRIS-APEX, l'extension vers Apophis) déclare `spacecraft.orex` parmi ses porteurs, alors que le
produit `spacecraft.orex` ne déclare PAS `mission.apex` parmi ses investigations. Sur nos onze
porteurs c'est le seul désaccord, et il vaut une mission entière : le générateur prend l'**union des
deux sens** et IMPRIME l'asymétrie, parce qu'une contradiction de la source est une information.

**« PHASE » EST LE MAUVAIS MOT, et c'est la mesure qui l'a dit.** Une sonde est citée par une à
trois investigations : New Horizons en a bien trois (la mission, puis KEM1 et KEM2, ses deux
extensions Kuiper) et OSIRIS-REx deux, mais la SECONDE de Voyager 2 est « Comet D/1993 F2
(Shoemaker-Levy 9) Collision into Jupiter », une CAMPAGNE d'observation et non une phase de
Voyager 2. On publie donc « investigations », le mot de la source. Un témoin permanent l'exige.

**UN INSTRUMENT NE PUBLIE AUCUN TYPE**, mesuré sur cinq produits de trois agences : la classe
`pds:Instrument` ne sert que `name`, `description`, `naif_instrument_id` et `serial_number`. Il n'y
a rien à classer, et un type ne sera pas inventé. Le `naif_instrument_id` porte la même plaie que
celui du porteur et n'est publié **que lorsqu'il est numérique**.

**CE QUI N'EST PAS LIVRÉ : la description de chaque instrument.** Elle existe, elle est riche, et
elle n'existe qu'en ANGLAIS. Un nom d'instrument est un nom propre, publié tel quel dans les quatre
langues comme le bloc « Missions » publie « Lucy MIssion » sans le corriger ; un PARAGRAPHE de prose
anglaise sous une interface portugaise serait une régression, et le traduire serait inventer. Le
`lid` cite la fiche du PDS, qui la porte.

**DEUX SONDES SUR ONZE SONT ABSENTES DU REGISTRE, ET ELLES LE DISENT.** Parker Solar Probe et le
JWST : aucune des 113 investigations ne les nomme, et leurs identifiants plausibles rendent HTTP 404
alors que `spacecraft.vg1` rend 200 (témoin). Leur bloc AFFICHE la mesure au lieu de se masquer, ce
qui est une décision : un visiteur qui passe de Cassini à Parker verrait sinon un bloc disparaître
sans savoir pourquoi. Sa note est propre à ce cas, et c'est la relecture du rendu qui l'a exigée :
la note ordinaire promettait « ce que cette sonde embarque » et « l'identifiant sous chaque nom en
est la citation » sous un bloc qui venait de dire que l'archive ne déclare rien. La phrase elle-même
ne NOMME ni ne GENRE rien, « cette mission » serait faux pour le JWST, qui est un observatoire.

**BEPICOLOMBO EST TROIS ENGINS** sous une seule investigation (MPO, MMO, MTM). Un porteur qui ne
déclare AUCUN instrument garde sa place dans le rendu : c'est MMO, et le masquer ferait disparaître
un tiers de la sonde. Le nom du porteur n'est montré que quand la sonde en a plusieurs.

**UNE BOUCLE DE 500 ms, TROUVÉE EN RELISANT LE DIFF COMMITÉ ET MESURÉE.** Quand la réponse est
« rien à montrer », `sync` la redemandait toutes les 500 ms, indéfiniment — donc sur les 58 corps du
catalogue, qui sont le cas commun. Compteur temporaire : **19 appels en 10 s avant, 0 après**, une
seule chose changée entre les deux séries. La même structure vit dans `missionsBlock` depuis le
lot 40, où elle frappe les 11 sondes, et elle est corrigée aux DEUX endroits. La variable ne retient
que le cas VIDE, et c'est un choix : un drapeau « la réponse est arrivée » confronté à `!state`
introduirait un défaut, parce que le retour à la vue globale efface `state` sans rien dire de
l'archive. **Le chemin qui discrimine a demandé trois essais et deux mesures** : `toBeHidden()` est
vrai dès qu'un ANCÊTRE est masqué, et seul le retour à `#orbit-overview` remet le corps courant à
`null` — ouvrir la palette masque la fiche par l'autre mécanisme en gardant `currentBody()`. Sans ce
détour, la variante boguée passe les six scénarios de chaque fichier.

**LES GARDES, ET CE QU'ELLES ONT TROUVÉ.** `src/core/instruments.test.ts`,
`src/config/instruments.test.ts` (sept falsifications, toutes rouges), `e2e/instruments.spec.ts`,
quatre scénarios axe + 390 px sur la fiche d'une SONDE (`e2e/a11y-audit.spec.ts` : les scénarios
existants ouvrent la fiche d'un CORPS, où ce bloc est masqué, donc il n'aurait jamais été audité),
et la colonne `instruments` de `pnpm inventory:gaps`, où `absente (raison ecrite)` est distinct de
`HORS INDEX`. **Deux angles morts d'une garde du lot 40 ont été trouvés et corrigés en passant** :

- **la garde d'adresse absolue ne prouvait rien**, parce qu'elle bootait sur `?body=titan`, donc à
  la racine, où une adresse relative résout au même endroit qu'une absolue. Mesuré : un CORPS garde
  son chemin après le boot (`/titan/?mode=educ…`), une SONDE est normalisée vers la racine
  (`/?body=voyager1`), donc seul le boot par le CHEMIN d'un corps rend ce test falsifiable. Il l'est
  désormais, et il rougit. Corollaire pour ce lot : la même garde ne peut PAS exister pour une
  sonde, et son scénario le dit au lieu de le prétendre (**SUPERSEDED le 2026-10-03** : la sonde a
  sa page et GARDE son chemin, et la garde de `e2e/instruments.spec.ts` rougit désormais avec une
  adresse relative, falsifié) ;
- **`#body-info` est en `overflow-x: hidden`**, donc un texte trop large y est ROGNÉ et la fiche
  rapporte `scrollWidth === clientWidth` comme si tout allait bien : mesuré, un identifiant PDS
  débordant de 70 px laissait la fiche à 286 contre 286. La mesure du débordement est donc ÉLÉMENT
  PAR ÉLÉMENT, les `.sr-only` exclus parce que leur texte dépasse toujours de 179 à 213 px selon la
  langue. Le plus long identifiant rendu mesure **236 px dans une boîte de 250, soit 14 px de
  marge** : la coupure du mot est donc à la limite de porter, et la garde le prouve dès que la
  police s'élargit de plus que cette marge.

## Quels orbiteurs ont observé cette formation (ligne 40.3)

La fiche d'un corps qui porte des noms de l'UAI a un bloc « Formations observées » : pour une
formation nommée, les instruments en orbite dont une empreinte la touche, combien de fois, de quand
à quand, et l'étiquette PDS de la première observation, qui en est la source primaire. Les comptes
(formations observées, produits lus, jeux indisponibles) ne sont pas recopiés ici : ils se lisent
dans `src/config/placeObservationIndex.json`, que `pnpm places:generate` écrit.

**La source est l'Orbital Data Explorer** (PDS Geosciences Node, Washington University). Le
registre PDS4 ne peut pas répondre : son API n'accepte aucune conjonction et ne sert aucune
empreinte imagée (mesuré sur sept corps). L'ODE couvre QUATRE corps, la Lune, Mars, Mercure et
Vénus ; les trente-deux autres corps nommés le disent sur leur fiche, en nommant les corps couverts
LUS dans l'index, au lieu de masquer le bloc.

**La forme est l'inverse d'une requête.** L'ODE exige un jeu (hôte, instrument, type de produit) à
chaque question, donc « qu'est-ce qui a vu Tycho » s'éventaille sur 126 jeux lunaires, et le
pré-calcul formation par formation coûterait des mois. On tire donc les empreintes UNE fois, jeu par
jeu (`pnpm places:pull`, dans `.cache/ode-footprints/`, reprise possible), et on croise hors ligne
(`pnpm places:generate`). La géométrie vit dans `src/core/placeObservation.ts`, avec ses tests ; le
générateur l'importe par `ssrLoadModule` et ne la recopie pas.

**Ce que la mesure a imposé, et qu'il ne faut pas défaire :**

- **Le véhicule est `query=coveragetargz`**, un shapefile dont la table porte identifiant, date et
  étiquette. `results=x` est mono-produit selon le manuel ; `results=m` coûte quatre fois plus et
  sert de REPLI, parce que l'export shapefile de MGS MOC ne répond pas (600 s, pas même vingt
  produits) alors que ses métadonnées portent la géométrie en WKT.
- **Une page porte trois types de formes** : des surfaces (`_ga`), des traces au sol (`_gl`, les
  sondeurs radar) et des points (`_gp`, les spectromètres). Chacun se juge à sa façon : une surface
  contient ou touche, une trace passe à moins d'un rayon, un point tombe dans le disque. Une ligne
  ne CONTIENT rien, et la règle pair-impair lui ferait dire n'importe quoi.
- **Le croisement se fait sur les POLYGONES, jamais sur les bornes** : pour une empreinte qui
  traverse le méridien 0, les bornes de la table sont ambiguës (349° ou 10° de large). Le fichier
  `ga` découpe SOUVENT ces empreintes en plusieurs enregistrements, regroupés par `ODEId`, mais PAS
  toujours : un anneau de la caméra HDTV de Kaguya va de 348° à 353° puis à 5°. Lu tel quel dans le
  plan, ce triangle de 17° couvrait presque toutes les longitudes, « contenait » Copernic et
  l'antipode de Tycho. Un anneau dont un côté saute de plus de 180° (et de moins de 359,5°, un tour
  complet n'étant pas une traversée) est donc DÉROULÉ, et le déroulé n'est retenu que s'il est plus
  étroit que l'original. Trouvé par le contrôle des bornes ci-dessous, pas par une relecture.
- **Les grandes formes sont INDEXÉES** (segments par rangée de latitude et par cellule de 1°), à
  partir de 64 sommets : une carte micro-onde de Chang'e (1 014 sommets, 8 838 formations
  candidates) coûtait 600 ms par produit, soit une cinquantaine d'heures pour la Lune, contre
  20 minutes indexée (1 191 s, mesuré sur le croisement final). L'index ne change pas le test, et une garde compare ses verdicts à ceux du
  parcours complet sur des formes tirées au hasard.
- **Un contrôle INDÉPENDANT tient le croisement** : pour une formation de rayon r, le compte que
  l'ODE rend dans la boîte INSCRITE dans son disque (demi-côté r/√2) est un plancher, celui de la
  boîte qui le CIRCONSCRIT un plafond, pour un imageur sans grille globale. Le mien doit tomber
  entre les deux ; c'est ce contrôle qui a vu le défaut du méridien, dans les deux sens à la fois.
  Après correction, il tient sur sept des huit couples mesurés (Tycho, Copernic, Jezero, Gale ; LROC
  ou HiRISE et CTX, HDTV). Le huitième, HDTV à Tycho, dépasse le plafond de 41 produits sur 3 673
  (1,1 %), et l'écart est LU, pas supposé : ce sont des empreintes dont un côté longe -42,9° de 340°
  à 2° en traversant la couture, à 11 km du centre du cratère, donc dans son disque ; la boîte de
  l'ODE, qui coupe ce même côté, ne les rend pas, signe qu'elle lit ce côté par le long chemin.
- **Un produit qui couvre aussi l'antipode d'une formation ne l'observe pas.** À Tycho, 30 450 des
  37 338 produits que l'ODE rend pour la boîte du cratère rendent le même compte à l'antipode : ce
  sont des grilles globales. La règle est posée PAR PRODUIT, dérivée de sa géométrie, sans liste de
  types exclus. Elle ne vaut que pour une surface : une trace qui passe sur un lieu puis sur son
  antipode les a observés tous les deux.
- **Un type de produit redondant n'est pas tiré**, et la redondance se MESURE : par instrument, un
  type est redondant si au moins vingt de ses images d'une même journée sont toutes déjà dans les
  types gardés. « Le plus gros type par instrument » aurait été faux : THEMIS range IR et VIS, et
  MOC ses deux caméras, sous une même étiquette d'instrument.
- **Le gel de l'ensemble tiré est un jour FINI** : l'ODE lit `maxcreationtime=AAAA-MM-JJ` comme la
  fin de ce jour, et `maxcreationtime` seul est ignoré sans un mot (il faut la paire). Et **le gel
  exclut les produits sans date de création** : tout Viking Orbiter comptait zéro sous le gel. Un
  jeu dont le compte change sous le gel n'est donc pas gelé (`unfrozen.json`), ce qui est sans
  risque pour des missions finies.
- **Un jeu que l'ODE ne sert par aucune route est DÉCLARÉ**, pas tu : le tirage le note dans
  `unavailable.json` avec l'erreur mesurée, et l'index le publie.

**Livraison.** Les observations sont servies en MORCEAUX (`/assets/place-observations/{corps}/{k}.json`,
`k = iauId % shards`, le nombre de morceaux étant dérivé du poids) : une formation demandée ne fait
pas payer le fichier entier de la Lune. L'index est importé dynamiquement (`NON_BOOT_CHUNKS`), les
noms ne sont chargés qu'à l'ouverture du bloc, et rien n'est demandé au démarrage. L'adresse est
ABSOLUE, parce que la Lune garde son chemin (`/moon/`) après le boot ; `e2e/places.spec.ts` le
prouve par le `content-type` du morceau servi.

**Pourquoi un champ et non un clic sur la carte** : les noms du gazetteer sont écrits sur un canvas,
qu'aucun clavier ni lecteur d'écran n'atteint. Un `<input>` relié à une `<datalist>` est natif.

**Ce que ce bloc ne prouve pas** : une empreinte qui TOUCHE une formation n'est pas une image qui la
montre bien (angle, éclairage, résolution). Le bloc dit « observations », au sens de l'ODE, et
cite l'étiquette de chacune pour qu'on aille voir.

**Gardes** : `src/core/placeObservation.test.ts` (géométrie), `src/config/placeObservations.test.ts`
(donnée livrée : index complet, morceaux, identifiants présents au gazetteer, dates, sources https),
`src/config/gazetteer.test.ts` (aucun identifiant UAI en double), `src/config/sourceHealth.test.ts`
(l'ODE rend ses erreurs en HTTP 200 avec `"Status": "ERROR"`), `e2e/places.spec.ts`, et l'audit à
390 px de `e2e/a11y-audit.spec.ts` dans les quatre langues.

## Ce qu'on savait d'un corps à une date (lot 44, ligne 22.10)

Premier pas de la **timeline du SAVOIR**. La fiche de chaque corps porte un bloc « Découverte » :
ce que les sources primaires déclarent de sa découverte, avec la source et la date de lecture de
chaque affirmation ; ce qu'on en savait **à la date de la scène** ; et, pour Mars, Jupiter,
Saturne, Uranus, Neptune et Pluton, **combien de leurs lunes on avait déjà vues**, et la
découverte suivante. La question du réservoir de vision, « que savait-on de Jupiter en 1609, en
1610 », se pose donc en déplaçant l'horloge : zéro lune en 1609, une borne de zéro à quatre en
1610, quatre en 1611.

**CE N'EST PAS UN TRAVAIL DE BIBLIOGRAPHIE, et c'est la mesure qui l'a dit.** Le réservoir de
vision décrivait cette timeline comme une recherche par corps, chaque phrase demandant sa source.
La mesure du 2026-10-01 a trouvé que la découverte est DÉCLARÉE, champ par champ, par trois
sources primaires dont deux étaient déjà des sources du dépôt :

| Source                                                 | Ce qu'elle déclare                                                   | Corps couverts                                                                                                              |
| ------------------------------------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| JPL SSD, _Planetary Satellite Discovery Circumstances_ | année, découvreurs, référence UAI, pour **chaque** satellite reconnu | les 30 lunes du catalogue hors la Lune, et les 460 satellites des six systèmes                                              |
| JPL SBDB, `discovery=1`                                | jour, découvreurs, lieu                                              | les 19 petits corps                                                                                                         |
| JPL SBDB, `sat=1` (pas 2, ci-dessous)                  | année de découverte, référence, confirmation, par satellite          | les petits corps qui ont une lune hors de la table du JPL (sept au 2026-10-02 ; la liste se lit dans `pnpm inventory:gaps`) |
| NSSDCA, fiches planétaires                             | `Discoverer`, `Discovery Date`                                       | Uranus, Neptune, Pluton ; « Prehistoric » pour les cinq planètes visibles à l'œil nu                                        |

Deux affirmations qu'aucune table ne déclare sont **citées mot pour mot** et retrouvées dans la
page servie à chaque génération, sans quoi le générateur échoue : la Lune (JPL, « known to mankind
since ancient times ») et Halley (NASA Science, ci-dessous). Le Soleil et la Terre sont **sans
objet**, raison écrite dans `scripts/discovery-targets.json` : aucune des sources ne leur attribue
de découverte, et la fiche du NSSDCA, qui en déclare une pour chaque autre planète, n'en porte
aucune pour la Terre. Leur bloc ne s'affiche pas ; l'inventaire dérivé, lui, le dit.

### Un corps ne porte pas une date, il porte des AFFIRMATIONS

C'est ce que la mesure a imposé, sur trois cas réels qu'une date unique aurait trahis :

- **une source qui ne donne que l'ANNÉE** (la table du JPL) : une année vaut l'année entière, et
  l'application ne prétend pas savoir quel jour de 1655 Huygens a vu Titan ;
- **une ligne qui porte DEUX années** : Thémisto « 1975, 2000 » (vue, perdue, retrouvée), Janus
  « 1966, 1980 », Épiméthée « 1977, 1980 ». Les deux sont publiées, aucune n'est choisie ;
- **deux sources qui divergent** : Pluton est découverte le **1930-01-23 selon SBDB** et le
  **1930-02-18 selon le NSSDCA**. La fiche montre les deux, et aucune explication n'est écrite de
  mémoire.

Une seule règle les couvre (`core/discovery.ts`, pur et testé) : avant la PREMIÈRE date publiée, le
corps n'était pas encore connu ; après la DERNIÈRE, il l'était ; entre les deux, la réponse dépend
de la source, et la fiche le dit au lieu de trancher. Le compte des lunes suit la même logique et
devient une **borne** (« entre 9 et 10 sur 293 » pour Saturne en 1972, à cause de Janus), jamais un
nombre inventé.

### Quatre choses que la mesure a trouvées

**LA DATE DE MISE À JOUR DE LA PAGE DU JPL MENT.** Elle se dit « last updated 2023-May-23 » et
recense une lune d'Uranus découverte en **2025**. La date publiée est donc celle de LECTURE, qui
appartient à la réponse (lot 25) ; le générateur imprime l'écart, et la garde refuse que cette date
déclarée soit jamais livrée.

**LE MOT « DÉCOUVERTE » D'UNE SOURCE NE VEUT PAS TOUJOURS DIRE DÉCOUVERTE.** SBDB fait découvrir
Halley le **1758-12-25 par Palitzsch**. Publier « découverte en 1758 » serait faux pour tout
lecteur, et le corriger de mémoire est interdit. NASA Science écrit que Halley avait prédit le
**retour** de la comète en 1758, et qu'elle a été rattachée à des observations de plus de deux mille
ans : le générateur exige que l'année citée soit celle de SBDB, puis requalifie cette date en
**retour prédit**. Le champ `first_obs` de SBDB, qui aurait pu servir de témoin interne, n'est que
le début de l'arc de l'orbite ajustée (Cérès : 1995) : inutilisable, et c'est mesuré.

**LE COMPTE DE LA TABLE EST CELUI QUE LA FICHE AFFICHE DÉJÀ.** 115 pour Jupiter, 293 pour Saturne,
29 pour Uranus, exactement les nombres de NASA Science. La garde
`src/config/discovery.test.ts` exige l'égalité : deux nombres différents sur une même fiche
seraient une contradiction visible, et le jour où l'une des sources avance sans l'autre, elle
rougit et oblige à relire les deux.

**CE QUE CE COMPTE NE DIT PAS, et la fiche l'écrit sous lui** : la table ne recense que les
satellites reconnus AUJOURD'HUI. Une lune annoncée puis réfutée n'y figure pas, donc ce n'est pas
ce que l'on CROYAIT à une date, mais ce que l'on avait déjà vu de ce qui est reconnu aujourd'hui.
Une timeline des croyances, réfutations comprises, demanderait une autre source, que rien ne
publie sous forme de table.

### Rien au démarrage, et le lot a fait de la place

|                                                      |                                                                                                                                                                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Index (`src/config/discoveryIndex.json`)             | morceau séparé, **hors** clôture de démarrage (`NON_BOOT_CHUNKS`)                                                                                                                                           |
| Satellites (`public/assets/discovery/{parent}.json`) | 6 fichiers, servis à l'ouverture de la fiche du parent                                                                                                                                                      |
| Adresse                                              | **ABSOLUE**, pour la raison du lot 37 ; `e2e/discovery.spec.ts` boote par le CHEMIN (`/jupiter/`), la seule forme sous laquelle une adresse relative casserait, et rougit si on la rend relative (falsifié) |

**LES QUATRE BLOCS DE FICHE SONT SORTIS DU DÉMARRAGE.** Le lot 43 avait laissé 22 063 octets de
marge au budget JavaScript, et le bloc « Découverte » en coûtait environ huit mille. Or les blocs
Découverte, Missions, Instruments et Formations observées n'agissent pas avant qu'une fiche
existe : ils interrogent `bodyInfo.currentBody()` et restent masqués tant qu'il rend `null`.
`ui/cardBlocks.ts` les regroupe donc en un morceau chargé à la **première** ouverture d'une fiche,
retenté s'il échoue. Le nombre exact se lit dans `pnpm budget:startup`, il ne se recopie pas ici ;
au moment de ce lot, la marge est remontée au-dessus de ce qu'elle était avant lui.

### Les gardes, et leur falsification

- `src/core/discovery.test.ts` : l'année entière, les deux années de Janus, le désaccord de Pluton,
  l'Antiquité qui l'emporte sur un retour prédit, la borne du compte (1609, 1610, 1611, Thémisto).
- `src/config/discovery.test.ts` : chaque corps a des affirmations ou une raison écrite ; chaque
  lune du catalogue est dans la section de son parent ; le compte égale celui de la fiche ; les
  deux années, les deux dates de Pluton et la requalification de Halley restent livrées. **Quatre
  falsifications de la donnée, quatre rouges** : Halley non requalifié, une lune de Jupiter en
  moins, un corps oublié, Pluton arbitré.
- `e2e/discovery.spec.ts` : rien au démarrage, Jupiter en 1609 puis 1611, Titan avant et après
  1655, Pluton entre ses deux dates, Halley, la Terre masquée avec le détour par la vue globale du
  lot 42. **Deux falsifications du produit, deux rouges** : l'adresse relative, et l'horloge de la
  scène ignorée. Une troisième est restée verte, et c'était la falsification qui était mal posée :
  le premier rendu ignorait la date, et la synchronisation suivante, qui compare le jour rendu au
  jour de la scène, le corrigeait aussitôt.
- `e2e/a11y-audit.spec.ts` : Pluton en février 1930 (la seule fiche qui exerce tout le bloc) dans
  les quatre langues, et Neptune pour le découvreur le plus long, à 390 px, axe et débordement
  élément par élément.
- **Lire le rendu a trouvé un défaut** : la date et le découvreur n'étaient séparés que par une
  marge CSS, si bien que le texte de la ligne était « 1930Tombaugh », et c'est ce qu'un lecteur
  d'écran prononce. Un vrai séparateur est inséré, et le scénario de Pluton refuse qu'une année
  touche une lettre.

`pnpm discovery:generate` (`--offline`, `--check`, cache partagé avec le relevé des faits),
`pnpm inventory:gaps` (colonne `decouverte`, où `sans objet (raison ecrite)` est distinct de
`HORS INDEX`), et `pnpm sources:health`, qui DÉRIVE de l'index les adresses de chaque affirmation.

**Aucune licence n'est revendiquée**, pour la raison du lot 40 : la donnée est citée, source et date
de lecture sur chaque ligne de la fiche, et rien n'est affirmé qu'on ne puisse pointer.

### Pas 2 (2026-10-02) : les satellites des corps que la table du JPL n'a pas en section

La table du JPL n'a de section que pour Mars, Jupiter, Saturne, Uranus, Neptune et Pluton. Or la
fiche affiche un nombre de lunes, tiré de SBDB, pour des petits corps qu'elle ne couvre pas (sept au 2026-10-02) : la
fiche d'Ida disait « 1 lune », et le bloc « Découverte » ne pouvait rien en dire à une date. La
liste de ces corps n'est écrite nulle part : elle se DÉRIVE (toute désignation SBDB du catalogue
qui n'a pas déjà sa section au JPL), et `pnpm inventory:gaps` la montre dans sa colonne `lunes`.

**LA LISTE EST LUE DANS LA RÉPONSE MÊME QUI DONNE LE COMPTE DE LA FICHE.** SBDB déclare ses
satellites par `sat=1`. Le générateur pose la MÊME requête que le relevé des faits
(`phys-par=1&sat=1`), donc lit la même réponse, à la même date, dans le même cache : deux
lectures pourraient se contredire, une seule ne le peut pas. La garde l'exige (même date de
lecture, même compte que `confirmedSatellites`).

**Trois mesures ont décidé, chacune une réponse fausse d'apparence juste évitée :**

- **`year` est l'année de DÉCOUVERTE, et la référence en est souvent une autre.** Dactyl est daté
  de 1993 pour une référence de 1994 (Belton et al.), Vanth de 2005 pour une de 2007. Ce que
  `year` désigne a été LU dans la documentation de l'API (« year of discovery ») avant d'être
  affiché, puis PROUVÉ par un TÉMOIN : Pluton est dans les deux sources, et le générateur exige que
  ses cinq satellites y portent les mêmes noms et les mêmes années, sinon il échoue.
- **`confirmed` n'est PAS documenté par l'API.** Le relevé des faits comptait pourtant déjà dessus.
  Le générateur n'accepte que « Y » et « N » et échoue sur toute autre valeur :
  une troisième voudrait dire qu'on ne sait plus ce qu'on compte. Un satellite « N » n'est jamais
  compté, et la note de la fiche le NOMME ; aucun n'existe aujourd'hui parmi les corps du
  catalogue, donc ce chemin est tenu par le générateur et par le typage, pas par un scénario.
- **`iau_name` vaut la chaîne VIDE pour la lune de Makémaké**, pas `null`. Le nom est alors la
  désignation provisoire (« S/2015 (136472) 1 »), comme le fait la table du JPL.

**La parité est une règle du générateur, pas une liste** : tout corps dont la fiche affiche au
moins une lune a la liste de ses satellites, d'un compte ÉGAL au nombre affiché, ou une raison
écrite dans `satellitesNotCovered` de `scripts/discovery-targets.json`. Un écart arrête tout : il
s'écrit, il ne se tranche pas. Seule la Terre porte une raison : aucune des deux listes ne la
couvre, et la Lune n'a pas de date de découverte.

**La note dit quelle liste a été comptée.** « La table du JPL » pour les six systèmes, « la JPL
Small-Body Database » pour un petit corps ; et un compte sur un seul satellite s'écrit au
singulier, défaut trouvé en LISANT le rendu (« 0 sur les 1 », dans les quatre langues). `/sources`
le compte sans code propre à ce pas : chaque liste DÉCLARE sa source dans l'index, et la ligne de
cette source la compte.

**Les gardes, et leur falsification.** Trois falsifications de la donnée (une liste vidée, la
raison de la Terre retirée, une liste retirée de l'index), trois rouges dans `pnpm verify` ; trois
du générateur sur une réponse modifiée (une année de Pluton qui diverge, un `confirmed` inconnu,
un satellite devenu non confirmé), trois échecs qui nomment le corps ; deux du produit (la note
forcée sur la table du JPL, l'adresse rendue relative), deux rouges dans `e2e/discovery.spec.ts`.

### Front des noms (2026-10-02) : les noms que l'UAI avait rendus officiels à une date

Le bloc « Découverte » d'un corps qui porte des noms de l'UAI dit combien de ses noms de surface
étaient OFFICIELS à la date de la scène, la prochaine adoption, et ce que cette date n'est pas.
Pluton n'en a aucun avant le 8 août 2017, puis quatorze : la carte se remplit après New Horizons.

**UNE DATE D'ADOPTION N'EST PAS UNE DATE DE CONNAISSANCE, et c'est la source qui le dit.** La fiche
de Copernicus A au gazetteer porte « Approval Date : 2006 » et cite, pour référence, la liste de
Blagg et Müller de 1935. Et 7 050 des 7 058 noms lunaires de 2006 sont des désignations lettrées,
que la page de la Lune au gazetteer dit reprises d'un catalogue de la NASA de 1982. Compter des
noms « connus » à une date aurait fait d'un enregistrement administratif une découverte. La fiche
compte donc des noms OFFICIELS, le dit dans sa note, et compte les désignations lettrées sur une
ligne à part : ensemble, la Lune passerait d'environ 2 000 noms à plus de 9 000 en une seule année.

**LE « 1ER JANVIER » DU KML EST UNE ANNÉE SEULE, MESURÉ ET NON SUPPOSÉ.** Le KML écrit toujours un
jour (« 2006/01/01 00:00:00 »), mais la fiche de l'UAI n'affiche qu'une année quand ce jour est le
1er janvier, et un jour sinon (Occator : « Jul 03, 2015 »). Lu le 2026-10-02 sur **124 fiches** :
une par couple (corps, année au 1er janvier), les 89 couples, et une fiche datée au jour par corps
qui en a, soit 35. **124 conformes sur 124.** Les fichiers du gazetteer livrés portent donc
« AAAA » ou « AAAA-MM-JJ », et une année que la scène traverse rend une BORNE, comme le compte des
lunes (Mars en 1976 : entre 400 et 783 noms). Une heure autre que minuit arrête le générateur.

**Le compte est fait au générateur**, par corps et par date, dans
`src/config/gazetteerAdoptionIndex.json` (hors clôture de démarrage, `config/nameAdoptions.ts`) :
la fiche de la Lune n'a pas à télécharger ses 9 087 noms pour répondre. Le calcul vit dans
`core/nameAdoption.ts`, pur et testé. La date de lecture publiée (« lu le … ») était écrite en dur
dans le générateur, juste par coïncidence ; elle se DÉRIVE désormais de l'écriture des KMZ en
cache, et c'est la plus ancienne qui est publiée.

**Les gardes, et leur falsification.** `src/config/nameAdoptions.test.ts` recompte l'index depuis
les fichiers livrés et refuse tout « 1er janvier », dans l'index comme dans les fichiers ; deux
falsifications de la donnée (un compte modifié, un « 01-01 » réintroduit dans `pluto.json`), deux
rouges. Deux falsifications du produit (les lettrées fondues dans les noms propres, l'année seule
traitée comme un jour), deux rouges dans `e2e/discovery.spec.ts`. Un KMZ vieilli fait dériver
`--check`. La Lune n'est démarrée qu'à `MOON_SCENE_DATE`, comme l'exige
`src/config/e2eMoonDate.test.ts` ; la borne d'une année seule est donc éprouvée sur Mars.

### Front des croyances (2026-10-02) : ce qu'on a signalé, puis cherché sans le trouver

La fiche de Vénus dit, selon la date de la scène, qu'un possible satellite avait été signalé dès
1645 par F. Fontana, puis plusieurs fois par d'autres observateurs dont G. Cassini, et, à partir
du 15 juin 2009, qu'une recherche n'en a trouvé aucun jusqu'à environ 0,3 km de rayon.

**UNE SEULE SOURCE PRIMAIRE RACONTE L'HISTOIRE ET SA RÉFUTATION, EN TEXTE LISIBLE** : Sheppard et
Trujillo, _A Survey for Satellites of Venus_ (arXiv 0906.2781). Le générateur lit son PDF par
`pdftotext`, avec la méthode et le cache du relevé des faits, et exige que chaque citation y soit
retrouvée MOT POUR MOT, puis que l'année, les noms et le rayon affichés figurent DANS ces
citations. La date de la non-détection est celle du dépôt sur arXiv, LUE sur la page de l'article,
comme ses auteurs et son titre. Trois falsifications du générateur rougissent : une année qui
n'est pas dans sa citation, une citation altérée d'un mot, un rayon absent des citations.

**CE QUE L'ARTICLE NE DIT PAS, LA FICHE NE LE DIT PAS.** Il ne date pas la fin de la croyance ; il
n'y a donc aucun état « on n'y croyait plus ». Les états sont : pas encore signalé, signalé
l'année même (la source ne donne que l'année, la fiche le dit), signalé, puis cherché sans succès
(`core/discovery.ts`, `refutedStanding`).

**TROIS CAS RESTENT DEHORS, AVEC LEUR RAISON MESURÉE** (`scripts/discovery-targets.json`,
`refutedClaims.notCovered`) : Thémis pour Saturne (Pickering, 1905), dont la source primaire
n'existe qu'en image scannée ; les quatre satellites d'Uranus de Herschel (1790 et 1794), dont
l'étude de 2020 n'est servie en texte par aucun de ses accès ; et un satellite de Mercure, pour
lequel aucune source n'a été trouvée. Le jour où l'un d'eux devient lisible, il s'ajoute comme de
la DONNÉE : une entrée dans les cibles, aucune ligne de code.

**Les gardes, et leur falsification.** `src/config/discovery.test.ts` exige une source décrite
pour chaque croyance livrée et une raison écrite pour chaque cas écarté ; deux falsifications de
la donnée, deux rouges. `e2e/discovery.spec.ts` éprouve Vénus en 1600, 1645, 1700 et 2010, par
son CHEMIN ; deux falsifications du produit (la recherche affichée à toute date, l'année même
traitée comme révolue), deux rouges. `/sources` porte l'article, et `pnpm sources:health` le
sonde, son marqueur dérivé de son adresse arXiv.

## Pages `/methodology` et `/sources`

Deux documents, chacun en anglais (`/methodology/`, `/sources/`) et en français
(`/fr/methodology/`, `/fr/sources/`), générés au build et ajoutés au sitemap. Liés depuis les
crédits de l'aide (`data-i18n-href` : le lien suit la langue de l'interface).

- **Documents autonomes, pas des copies d'`index.html`.** On y vient pour lire : même habillage
  que `privacy.html` (`privacy.css` + `docs.css`), aucun script, aucune scène WebGL.
- **Une URL par langue, reliées par `hreflang`**, plutôt qu'une page bilingue masquée par script
  comme `privacy.html`, dont un moteur n'indexe correctement qu'une langue.
- **Aucun nombre écrit à la main.** Le texte explique la méthode ; chaque valeur est lue au build
  dans ce qui fait foi : erreurs mesurées (`horizons-validation-summary.json`), pas et couverture
  des binaires (`manifest.json`), constantes importées du code qui les applique (`OBLIQUITY_RAD`,
  `SQRT_K`, `MIN_SAMPLES_PER_ORBIT_FOR_HERMITE`, `TT_MINUS_UTC`, `INTERSTELLAR_WINDOW_YEARS`),
  crédits de textures (registre `src/registry/products/`, couches livrées), crédits des modèles
  (`ModelConfig`), éléments orbitaux (registres `src/registry/entities/` et `src/registry/interstellar/`, exposés par les façades `config/`), versions et licences
  des dépendances INSTALLÉES, et `THIRD_PARTY_NOTICES.md` rendu intégralement (`markdown.ts`,
  sous-ensemble minimal, tout le reste échappé).

**Les sources des blocs de fiche (ligne 44.1, 2026-10-01).** Les blocs Découverte, Missions,
Instruments et Formations observées, et les noms de surface, lisent chacun un `*Index.json` de
`src/config/`, qui porte déjà sa provenance (éditeur, titre, adresse, date de lecture ou de gel).
`src/seo/cardBlockSources.ts` les lit et `/sources` en publie une ligne par source : ce qu'elle
couvre, COMPTÉ dans l'index, la date de ses données, et les blocs qui l'affichent, nommés par
leur libellé lu dans les dictionnaires, donc tels que la fiche les écrit. La découverte donne une
ligne par source DÉCLARÉE dans son index, et sa date est la plage des dates de lecture de ses
affirmations ; une source qu'aucun corps ne cite fait échouer le build. Une licence n'est publiée
que si l'index la DÉCLARE avec l'endroit où la source l'écrit (le gazetteer seul, aujourd'hui) :
celle du PDS a été retirée au lot 40 faute de texte qui la porte. La table du module est indexée
par nom de fichier, et `cardBlockSources.test.ts` exige qu'elle couvre EXACTEMENT les
`*Index.json` lus sur le disque : un sixième index rougit tant qu'il n'y est pas.

**Le résumé de validation est versionné, le rapport ne l'est pas.** `reports/` est ignoré par
git, donc invisible du build de CI. `pnpm ephemeris:validate` écrit aussi
`src/config/horizons-validation-summary.json` (statistiques sans échantillons, 4 chiffres
significatifs), mais **seulement** pour une mesure complète : `--only`, `--providers`,
`--inject-*`, `--samples` non standard ou `--out` redirigé laissent le fichier intact. Une
falsification ne peut donc pas finir publiée.

Trois refus bruyants plutôt qu'une page fausse :

- `assertPublishableSummary` : moins de 20 lignes « production », ou une ligne sans mesure ;
- `sourcesPages` : une couche de texture que le catalogue charge sans entrée de provenance. Ce
  contrôle a trouvé à sa première exécution `earth/displacement` (ETOPO 2022) absent du bloc
  `imported`, et la normal map de la Terre encore créditée à « NASA Visible Earth » alors
  qu'elle est dérivée d'ETOPO 2022 depuis `8e7b5d5` ;
- `sourcesPages` encore : chaque hôte `connect-src` de la CSP (`firebase.json`) doit être décrit
  dans `LIVE_DATA_SERVICES`, et réciproquement ;
- `docPages.test.ts` : chaque corps positionné du catalogue doit figurer dans le résumé. Ajouter
  un corps oblige donc à relancer la validation, sinon le tableau de précision le tairait.

**Chaque phrase de la page est confrontée au code, pas seulement ses chiffres.** La relecture du
lot 3 contre le code a trouvé cinq affirmations fausses dans la première version, toutes
désormais tenues par un test de `docPages.test.ts` :

- l'ordre des sources : le SPK, quand il est actif, passe AVANT les fichiers Horizons
  (`FallbackPreciseEphemerisProvider(spk, horizons)` dans `SolarSystemApp.ts`) ;
- le mode Éducatif n'est pas « distances seules » : les corps y ont des tailles pédagogiques ;
- la dérive de rotation ne concerne que les lunes presque synchrones, calculée corps par corps
  (`synchronousSpinDrifts`) ; les 18 autres sont verrouillées à 1e-9 ;
- la Terre est dessinée au barycentre Terre-Lune (`positionBody: Body.EMB`), ce que mesure sa
  ligne du tableau (4 823 km en moyenne ; 4 683 depuis que le barycentre vient d'un fichier
  Horizons, lot 12) ;
- « contacté seulement quand la couche est utilisée » était faux : SBDB était interrogé au
  démarrage, et la couche de nuages satellite (active par défaut sur ordinateur) comble ses
  trous avec Open-Meteo. **Depuis le lot 8b, SBDB n'est plus contacté du tout** : les petits
  corps viennent d'un instantané livré (§ « Petits corps : un instantané livré, pas un flux »).
  Le second point, lui, tient toujours.

**Obliquité corrigée, trouvée par cette relecture.** `frames.ts` tournait les vecteurs
d'astronomy-engine de 23,4394°, alors que l'écliptique J2000 des fichiers Horizons et des
éléments est défini par l'obliquité IAU 1976, 84 381,448″ (23,4392911°, écrit dans l'en-tête de
chaque réponse Horizons). Deux sources de la même scène étaient donc dans deux repères décalés
de 0,39″, environ 280 km à 1 UA. Remesuré hors ligne : Vénus 1 451 → 1 428 km, Mars
(astronomy-engine) 2 992 → 2 891, Jupiter 22 990 → 22 820 ; Uranus 111 200 → 112 200, dans le
bruit de VSOP87 et sans effet en production (fichier Horizons).

**Attribution des données météo, manquante avant le lot 3.** Open-Meteo diffuse sous CC BY 4.0 et
demande un lien d'attribution près des données affichées ; ERA5 demande sa citation Copernicus.
Rien de cela n'apparaissait : le badge affichait « Open-Meteo » sans lien ni licence. Ajouté en
pied du panneau météo et dans les crédits de l'aide ; conditions lues à la source le 2026-09-17
(README et « Terms » d'Open-Meteo, page « Historical Weather API », « Data Use Guidance » de NASA
Earthdata). L'usage gratuit d'Open-Meteo est réservé au non commercial ; Galaxy (gratuit, sans
abonnement ni publicité) entre dans leurs exemples d'usage non commercial.

Piège payé : `THIRD_PARTY_NOTICES.md` est en CRLF dans un checkout Windows, et `.` ne franchit
pas le retour chariot (`\r`) en JavaScript. Le retrait du titre de premier niveau était un no-op silencieux ; le
test le rejoue désormais en CRLF.

## Pages des missions (`/missions/`, 2026-10-04)

L'index `/missions/` et une page par mission que le registre de contexte du PDS déclare
(`/missions/cassini-huygens/`), dans les quatre langues, générés au build et ajoutés au sitemap.
Le lot 40 donnait à chaque fiche les missions qui visent son corps ; ces pages sont l'AUTRE sens
du même graphe : ce qu'une mission a visé, et ce que Galaxy en montre. Générateur pur :
`src/seo/missionPages.ts`.

- **Des documents, pas des copies d'`index.html`** (même rendu que `/methodology`,
  `documentPage.ts`). Une mission n'a pas de position que la scène pourrait ouvrir ; la scène est
  à un lien, puisque chaque cible du catalogue renvoie à la page de son corps et chaque sonde
  suivie à la sienne. Conséquence mesurée : **zéro octet** ajouté au démarrage (budget JS
  inchangé), aucune règle de permalien.
- **Le chemin vient de l'identifiant PDS** (segment terminal, `mission.` retiré, `_` réécrit
  `-`) : `bc` pour BepiColombo, `hyb2` pour Hayabusa2. Laids pour certains, mais STABLES, puisque
  c'est l'identifiant logique du produit ; un nom affiché, lui, change. Deux missions qui
  donneraient le même chemin font échouer le générateur.
- **Les données** : `pnpm missions:generate` écrit aussi `src/seo/missionCatalogue.json`
  (dossier jamais livré au client, `src/buildOnly.ts`) : chaque mission, ses cibles telles que
  l'archive les déclare (corps du catalogue, ou nom et type publiés), et sa description. La
  description vient d'une SECONDE requête, pas d'un champ ajouté à la première : changer
  l'adresse aurait changé la clé de cache, donc redaté le bloc « Missions » de la fiche, qui n'a
  pas changé. Les pages publient donc deux dates de lecture, chacune la sienne.
- **Les sondes d'une mission se lisent dans LEUR archive** (`public/assets/instruments/*.json`,
  lot 42), par l'identifiant de l'investigation : aucune table écrite à la main.
- **Les liens retour** : la page d'un corps porte une section « Missions » (le libellé du bloc de
  la fiche, `bi.missions.label`), la page d'une sonde lie ses investigations qui ont une page. Les
  deux dérivent du MÊME catalogue que les pages, donc un lien ne peut pas viser une page absente,
  et `missionPages.test.ts` exige que les missions d'un corps soient exactement celles que sa
  fiche affiche.

Ce que la page affirme, et rien de plus :

- **Le début est celui du PROJET** (mots de la source, `colStart`), jamais un lancement ; une fin
  non déclarée ne veut pas dire « en cours ». Les deux sont écrits sur chaque page.
- **La description est CITÉE en anglais**, `<blockquote lang="en">`, avec sa date de lecture : la
  traduire serait écrire à la place de l'archive. Deux descriptions sur 112 sont des documents
  PDS3 aplatis : le titre souligné de tête est retiré (la page a le sien), et celle d'ExoMars 2016
  s'arrête à la dernière phrase avant un tableau des phases dont les colonnes n'ont pas survécu,
  en le DISANT (`missionDescription`).
- **Les cibles d'étalonnage ne se listent pas** (types publiés `Calibrator` et
  `Calibration Field` : « PLAQUE », « DARK SKY »), mais leur nombre est écrit. Les types de cible
  sont traduits par une liste FERMÉE : un type nouveau fait échouer le build plutôt que de
  s'afficher en anglais sous un titre espagnol.

**Trouvé en REGARDANT l'index rendu, aucun test ne l'aurait dit** : DART ouvrait la liste au
**1000-01-01**, la sentinelle de DÉBUT de l'archive, pendant exact de la fin `3000-01-01` du
lot 40. Une seule mission sur 112, qui ne vise aucun corps du catalogue, donc la fiche ne l'a
jamais montrée. Le catalogue l'écrit `null` (« non déclaré », en fin d'index), et le générateur
REFUSE cette sentinelle sur une mission qui viserait un corps du catalogue, puisque
`core/missions.ts` suppose un vrai début.

Routage du service worker : les missions sont la seconde rubrique à DEUX segments après les
éclipses (`NESTED_SEGMENTS` de `pwaRouting.ts`), donc trois traduites ; `pwaRouting.test.ts`
confronte les deux listes à toutes les pages de mission, falsifié en retirant le segment.

Gardes : `src/seo/missionPages.test.ts` (catalogue contre l'index et les listes par corps
livrés, citation, sentinelle, étalonnage, liens, quatre langues ; règles falsifiées une à une),
`e2e/built-pages.spec.ts` (l'index et la page de Voyager, la plus longue, dans les quatre
langues : axe et 390 px, sur le build).

## Pages des survols (`/flybys/`, 2026-10-12)

L'index `/flybys/` et une page par survol (`/flybys/voyager2-neptune-1989-08-25/`), dans les
quatre langues, générés au build et ajoutés au sitemap. Même rendu que les pages des missions
(`documentPage.ts`) : aucun octet au démarrage. Générateur pur : `src/seo/flybyPages.ts`.

- **La donnée** : `pnpm flybys:generate` (`scripts/generate-flyby-events.mjs`) écrit
  `src/seo/flybyEvents.json` (dossier jamais livré au client). Il part des rencontres que
  `pnpm ephemeris:flybys` DÉTECTE (`src/config/flybyEncounters.json`) et mesure le point le plus
  proche de chacune contre Horizons : ±6 h au pas d'une minute autour du plus proche du plan,
  puis ±90 s au pas d'une seconde. **Le plan ne suffit pas à publier** : il échantillonne toutes
  les 10 min pour juger un segment, et donnait Voyager 2 au plus près de Neptune à 03:43 et
  33 889 km, quand la mesure à la seconde dit 03:55:40 et 29 236 km.
- **Distance au CENTRE du corps**, la Terre à son centre (399) et non au barycentre que la scène
  dessine. Un petit corps qu'Horizons ne sert pas comme centre (Lutetia) se mesure par
  différence des deux vecteurs héliocentriques, et sa page le dit (`measuredFrom`).
- **Ce qui n'a pas de page, dérivé et non listé**, écrit avec sa raison dans `excluded` :
  `departure` (le plan trouve son minimum au premier instant de la rencontre, qui commence donc
  avec la trajectoire), `edge` (minimum au bord de la fenêtre, ou fenêtre hors de la couverture
  d'Horizons : une arrivée que la trajectoire publiée n'atteint pas), `phase` (l'instant tombe
  dans une phase `satelliteOf` que la fiche de la sonde déclare autour de ce corps : Rosetta à
  67P, OSIRIS-REx à Bennu, Juno, Cassini, les deux orbiteurs de Mars, et BepiColombo dans la
  phase qu'il déclare autour de Mercure à partir du 2026-10-13), `bound` (énergie relative
  négative, masse lue au catalogue ; aucune rencontre ne l'atteint aujourd'hui, les phases
  déclarées les couvrant toutes) et `unresolved` (Hayabusa2 à Ryugu, que le plan déclare non
  résolue). Le compte se lit dans le fichier, pas ici.
- **Une prédiction est dite** : un survol postérieur à la date de lecture de SA réponse
  (`scripts/fact-source-cache.mjs`) est marqué comme tel sur l'index et sur sa page.
- **La solution de trajectoire** qu'Horizons cite dans l'en-tête de sa réponse est publiée telle
  quelle : c'est ce qui permet de refaire la mesure.
- **La scène est à un lien** : la page de la sonde à l'instant du passage, en Explo
  (`/voyager2/?mode=explo&date=1989-08-25T03:55:40Z`). L'horloge part alors de cet instant en
  temps réel, comme pour tout permalien daté.
- **Les liens retour** : la page de chaque corps et de chaque sonde porte la liste de ses survols
  (`flybyListsByObject`, fragment rendu par ce module et passé tout fait, puisque les deux
  modules de page sont importés par celui-ci). Les pages de document ont une entrée « Survols »
  dans leur navigation.

**Trouvé par la garde, pas en relisant** : la règle `departure` n'existait pas au premier tirage.
ExoMars TGO « survolait » alors la Terre à 7 127 km le jour de son lancement, le point bas de
l'injection tombant DANS la fenêtre de six heures, donc invisible à la règle du bord. C'est la
comparaison au plan (la mesure fine doit tomber à moins de 30 min de la sienne) qui l'a
trahi : 4 h 19 d'écart.

Routage du service worker : `flybys` est la troisième rubrique à deux segments
(`NESTED_SEGMENTS` de `pwaRouting.ts`), confrontée à toutes les pages par `pwaRouting.test.ts`.

Gardes : `src/seo/flybyPages.test.ts` (toute rencontre du plan est un survol ou une exclusion
nommée ; la mesure fine n'est jamais plus loin que celle du plan ni à plus de 30 min d'elle ;
aucune page dans une phase déclarée ; prédiction exactement après la lecture ; liens retour
exactement deux par survol), `e2e/flybys.spec.ts` (le lien ouvre Voyager 2 en Explo à
l'instant publié), `e2e/built-pages.spec.ts` (l'index et une page de prédiction dans les quatre
langues : axe et 390 px, sur le build). `pnpm flybys:generate --check` sort en code 1 si le
relevé livré a dérivé ; à rejouer après tout `pnpm ephemeris:flybys --write`.

## Pages des mises en orbite (`/orbit-insertions/`, lot 49, 2026-10-14)

L'index `/orbit-insertions/` et une page par mise en orbite
(`/orbit-insertions/juno-jupiter-2016-07-05/`), dans les quatre langues, même rendu et même
routage que les survols (`NESTED_SEGMENTS`). Générateur pur : `src/seo/orbitInsertionPages.ts`,
qui importe de `flybyPages.ts` les noms, les nombres et l'heure au lieu de les recopier.

- **Ce qui est mesuré n'est pas recopié d'un communiqué** : `pnpm orbits:generate`
  (`scripts/generate-orbit-insertions.mjs`) cherche, sur la trajectoire que sert Horizons, le
  PREMIER instant où l'énergie orbitale spécifique de la sonde relative au corps, v²/2 − GM/r,
  devient négative (masse lue au catalogue), au pas d'une heure dans chaque rencontre du plan
  (`src/config/flybyEncounters.json`), puis d'une minute, puis d'une seconde. Écrit
  `src/seo/orbitInsertions.json`.
- **Témoins mesurés avant la première ligne**, contre les dates publiées : Juno passe sous zéro
  à 02:57 TDB le 2016-07-05, dans sa combustion ; Cassini à 02:38 TDB le 2004-07-01, dans la
  sienne ; Mars Express, TGO, OSIRIS-REx (Orbital A, 2018-12-31) et Rosetta (67P, 2014-09-10)
  tombent le jour publié.
- **Deux règles, décidées par une mesure.** Le passage doit avoir lieu DANS la sphère d'influence
  (les fenêtres du plan) : BepiColombo est « liée » à Mercure dès le 2026-10-07 à 314 000 km,
  hors de toute sphère. Et seul le PREMIER compte : autour de Bennu l'énergie change de signe des
  dizaines de fois en 2019, à chaque opération de proximité.
- **Le témoin de chaque page** : la manœuvre la plus proche que `pnpm ephemeris:flybys` a
  DÉTECTÉE sur la même trajectoire par le résidu à deux corps (`impulses`, JD TDB convertis par
  `core/timeScale.ts`), écart signé publié. Mesuré entre 0 et 34 min (Cassini).
- **L'énergie peut SAUTER sous zéro** : une trajectoire modélise une manœuvre comme une
  impulsion, et Rosetta est à 73 % de la libération à sa première seconde liée. Aucune garde ne
  suppose donc un passage « à peine » sous le seuil.
- **La précision publiée est mesurée** : quand la fiche du corps publie l'incertitude de GM
  (Bennu 0,02 %, 67P 0,03 %), l'instant est recalculé aux deux bornes ; il bouge de moins d'une
  seconde, ce qui justifie la seconde, et la page le dit.
- **Ce qui n'a pas de page, avec sa raison, NOMMÉ sur l'index** : `boundAtEntry` (BepiColombo,
  déjà liée en entrant dans la sphère sur la trajectoire publiée : capture balistique),
  `coverage` (Hera, JUICE : la trajectoire publiée s'arrête pendant l'approche, critère r·v < 0
  au dernier échantillon) et `unresolved` (Hayabusa2 à Ryugu, comme pour les survols).
- **Horizons ne sert pas toujours le CENTRE** : Didymos (920065803) rend « Insufficient ephemeris
  data » fin octobre 2026 quand Hera est servie jusqu'au 4 novembre. `horizons-relative.mjs`, le
  module d'accès à Horizons partagé avec les survols, retombe alors sur la différence de deux
  héliocentriques (`fallbackToDifference`, désactivé pour les survols, dont le relevé a été écrit
  sans lui ; `pnpm flybys:generate --offline --check` est resté vert après l'extraction).
- **Les liens retour** : les pages de corps et de sondes portent un fragment `events`, survols
  PUIS mises en orbite, tiré des deux relevés. La recherche universelle les indexe
  (`orbitInsertion`, même geste qu'un survol : la date, Explo, la sonde).

Gardes : `src/seo/orbitInsertionPages.test.ts` (chaque mise en orbite dans une rencontre du
plan ; chaque phase `satelliteOf` déclarée par une fiche a sa mise en orbite ou une raison, JWST
à L2 excepté avec la sienne, et la mesure tombe dans la phase ou au plus deux jours avant son
début écrit ; une manœuvre détectée à moins d'une heure ; vitesse sous la libération ; index qui
nomme chaque écart), `e2e/built-pages.spec.ts` (l'index et la page de Rosetta, quatre langues).
Falsifiées : la manœuvre de Juno retirée, puis l'exclusion de Hayabusa2, rougissent chacune.
`pnpm orbits:generate --check` sort en code 1 sur une dérive ; à rejouer après tout
`pnpm ephemeris:flybys --write`.

## Pages des périhélies (`/perihelia/`, lot 69, 2026-10-22)

L'index `/perihelia/` et une page par périhélie de Parker Solar Probe ou de Solar Orbiter
(`/perihelia/parker-solar-probe-2024-12-24/`), dans les quatre langues, même rendu et même
routage que les survols (`NESTED_SEGMENTS`). Générateur pur : `src/seo/perihelionPages.ts`, qui
importe de `flybyPages.ts` les noms, les nombres et l'heure au lieu de les recopier.

- **Ce qui est mesuré** : `pnpm perihelia:generate` (`scripts/generate-perihelia.mjs`) lit dans
  Horizons la position de la sonde par rapport au centre du Soleil (`CENTER 500@10`, écliptique
  J2000, UT) sur la fenêtre que le manifeste d'éphémérides livre pour elle, à l'heure, puis garde
  chaque minimum LOCAL (le plus petit de `halfWindowDays` jours de chaque côté, valeur écrite dans
  le relevé et lue par les pages) et le relit à la minute puis à la seconde. Écrit
  `src/seo/perihelia.json`. Un minimum au bord de la fenêtre n'est pas listé.
- **La fenêtre est plafonnée** à 400 jours après la date de lecture de la réponse : Horizons sert
  ces trajectoires jusqu'en 2030, et une prédiction à quatre ans n'est pas une information. Un
  périhélie postérieur à sa date de lecture est une PRÉDICTION, publiée comme telle. Le plafond
  vient de la date de lecture portée par le cache, pas de l'horloge : `--offline --check` ne
  dérive pas d'un jour à l'autre.
- **Témoins lus à la source avant d'écrire une ligne** (NASA Science, « NASA's Parker Solar Probe
  Makes History With Closest Pass to Sun » ; NASA Scientific Visualization Studio 14741), le
  2026-10-22 : le 2024-12-24, « 3.8 million miles above the surface of the Sun », « 430,000 miles
  per hour », « 6:53 a.m. ET ». Mesuré : 6 166 860 km d'altitude (3,83 millions de milles), 190,77
  km/s (426 700 mph), et les deux records ÉGALÉS que la NASA date des 2025-03-22 et 2025-06-19 sont
  retrouvés aux mêmes dates, à 0,01 % d'altitude près.
- **Un écart OUVERT, publié et non expliqué** : le minimum de distance au centre tombe à 11:40:57
  UTC, et le SVS donne 11:53 UTC, soit 12 minutes. La distance est si plate au minimum (1,4 km à
  12 minutes) que l'instant du minimum ne se lit que par la précision des positions d'Horizons,
  et le temps de périhélie d'une mission peut se définir sur des éléments osculateurs. La cause
  n'est pas établie ; la garde borne l'écart à 15 minutes.
- **Aucun record n'est proclamé, aucun numéro de mission n'est donné.** La NASA dit que Parker a
  ÉGALÉ son record à chaque passage depuis le 2024-12-24, alors que les distances diffèrent de
  quelques centaines de km (une dérive réelle de l'orbite) : décider ce qui est « égal » est un
  jugement de la mission. Le rang affiché compte les minima de la trajectoire servie à partir du
  premier, et la page dit que ce n'est pas forcément la numérotation de la mission. L'index nomme
  le passage MESURÉ le plus proche et le plus rapide, jamais une prédiction.
- **Altitude** : distance au centre moins le rayon de la fiche du Soleil (695 700 km). Le Soleil
  n'a pas de surface solide, et la page le dit.
- **Les liens retour** : les pages de chaque sonde et du Soleil portent la liste de leurs
  périhélies après leurs autres événements (`perihelionListsByObject`).

Gardes : `src/seo/perihelionPages.test.ts` (les témoins ci-dessus ; les deux records égalés ;
aucun périhélie de Parker plus proche avant le 2024-12-24 ; séparation d'au moins 80 jours,
puisque la plus courte période est de 88 ; chaque minimum dans la fenêtre lue ; relevé vide,
hors d'ordre, à chemin double ou à altitude incohérente refusé ; aucun mot « record » dans les
pages anglaises ; prédiction marquée exactement quand elle suit la date de lecture ; voisins liés
dans les quatre langues), falsifiée deux fois (vitesse fausse de 5 %, record égalé retiré) avant
d'être livrée. `e2e/built-pages.spec.ts` : la famille passe axe et le débordement à 390 px dans
les quatre langues.

## Pages des périjoves de Juno (`/perijoves/`, 2026-10-28)

L'index `/perijoves/` et une page par périjove de Juno (`/perijoves/juno-2023-12-30/`), dans les
quatre langues, même rendu et même routage que les périhélies (`NESTED_SEGMENTS`). Module pur :
`src/seo/perijovePages.ts`, qui importe de `flybyPages.ts` les noms, les nombres et l'heure.

- **Ce qui est mesuré** : `pnpm perijoves:generate` (`scripts/generate-perijoves.mjs`) lit dans
  Horizons la position de Juno par rapport au centre de Jupiter (`CENTER 500@599`) sur la fenêtre
  du fichier `juno--jupiter-2024-10-22`, à l'heure, garde chaque minimum LOCAL (demi-fenêtre
  `halfWindowDays`) et le relit à la minute puis à la seconde. Même plafond de 400 jours après la
  date de lecture, même règle de prédiction, même `--check` (`perihelia-compare.mjs`, paramétré par
  la clé de la liste).
- **La numérotation est celle de la NASA, et elle est CONFRONTÉE** : PJ0 est l'insertion en orbite
  (déjà mesurée par `orbits:generate`), le minimum de bord n'est jamais listé, donc le premier
  minimum listé est PJ1 et le rang vaut le numéro. `scripts/juno-perijove-witnesses.json` porte les
  dates UTC de PJ1 à PJ76 lues le 2026-10-28 dans le tableau de NASA Science « Juno Orbits », et le
  générateur ÉCHOUE si un numéro ne tombe pas à un jour près sur le minimum mesuré (le tableau
  donne des jours). Mesuré : les 76 concordent. Au-delà de PJ76 le tableau s'arrête : la page dit
  que le numéro prolonge la série sans confirmation (`witnessedUpTo`).
- **Pas d'« altitude au-dessus des nuages »** : Jupiter est aplatie et le périjove tombe à haute
  latitude. L'écart publié est la distance au centre moins le rayon ÉQUATORIAL de la fiche
  (71 492 km, niveau 1 bar), signé : PJ73 donne −140 km. PJ1 donne 4 141 km, la NASA dit 4 200 km
  au-dessus des nuages : deux grandeurs voisines, pas la même, et la page le dit.
- **Les liens retour** : les pages de Juno et de Jupiter portent la liste des périjoves
  (`perijoveListsByObject`). La recherche universelle gagne le type `perijove`.

Gardes : `src/seo/perijovePages.test.ts` (témoins PJ1, PJ57, PJ58, PJ76 contre le tableau de la
NASA ; numéros consécutifs ; relevé vide, hors d'ordre ou incohérent refusé ; prédiction marquée
exactement quand elle suit la date de lecture ; voisins liés dans les quatre langues),
`src/config/perijoveCheck.test.ts` (`--check` compare la source, pas le calendrier).
`e2e/built-pages.spec.ts` : la famille passe axe et le débordement à 390 px.

## Pages des grands lieux nommés (lot 55)

L'index `/places/` et une page par grande formation nommée par l'UAI, `/places/moon/mare-imbrium/`,
dans les quatre langues (`src/seo/placePages.ts`, module pur ; le greffon des pages lit les
fichiers).

- **Qu'est-ce qu'un grand lieu : une règle RELATIVE** (`GREAT_PLACE_RATIO` = 0,2) : un diamètre
  publié d'au moins un cinquième du rayon de son corps. Un seuil absolu en kilomètres aurait servi
  les grands corps et laissé les petits à zéro, contre la règle de parité. Mesuré le 2026-10-17 :
  1 720 formations à 0,1 rayon, 854 à 0,2, 583 à 0,3 ; à 0,2, quarante corps ont au moins une page,
  de Deimos à Mars. Un corps dont l'UAI ne publie aucun diamètre assez grand n'a pas de page, et
  l'index le dit avec ses comptes ; aucune taille n'est inventée. Le rayon est celui des fiches
  (`radiusKm`, ou `{"$diameterKm"}` divisé par deux pour un petit corps irrégulier).
- **Ce que la page affirme** : nom, type, diamètre, centre, date d'adoption et raison du nom,
  depuis le gazetteer (`pnpm gazetteer:generate`) ; la définition du type et la raison du nom sont
  CITÉES en anglais (`lang="en"`), mot pour mot, comme les descriptions du PDS sur les pages des
  missions. Les définitions viennent de la page « Descriptor Terms » de l'UAI, lue par
  `pnpm places:terms` (`src/seo/descriptorTerms.json`, date de lecture portée par la réponse) ;
  les 59 termes couvrent tous les types du gazetteer, une garde l'exige.
- **Ce qui l'a observée** : pour les quatre corps de l'Orbital Data Explorer, les instruments dont
  une empreinte TOUCHE la formation (ligne 40.3), y compris des instruments au sol (Arecibo) : la
  page ne dit donc pas « orbiteurs ». 6 016 lignes n'ont aucune date publiée, et la page le dit au
  lieu de la deviner. Ailleurs, les missions qui ont visé le CORPS, dites comme telles.
- **Le lien vers l'application** ouvre la page du corps avec `?place=Mare%20Imbrium` : la caméra
  se tourne vers la formation une fois le vol fini (`ui/lookAtFormation.ts`, partagé avec la
  recherche et chargé à la demande, hors démarrage). C'est une ouverture, pas un état : `place`
  est EFFACÉ à la réécriture de l'adresse (`core/permalink.ts`, il figure dans `PERMALINK_KEYS`
  pour cette raison).
- **Deux défauts vus au rendu, corrigés à la source** : les sources publient des entités HTML
  (« &quot;Sea of Showers.&quot; », « Chang&apos;e »), décodées par le module avant tout
  échappement (`decodeEntities`) ; et le nom affiché d'un corps n'a pas d'article (« Lune »), donc
  aucune phrase ne l'insère en cours de texte (« une formation nommée de Lune » se lisait).

Gardes : `src/seo/placePages.test.ts` (règle au seuil, aucune taille inventée, adresses sans
collision, chaque type défini, une page par lieu et par langue sans gabarit vide, tiret long ni
entité doublement échappée ; falsifiées), `src/core/permalink.test.ts` (`place` lu, borné, effacé à
la réécriture ; falsifiée), `e2e/placeAddress.spec.ts` (l'adresse tourne la caméra vers Mare
Imbrium ; falsifiée), `e2e/built-pages.spec.ts` (l'index et l'océan des Tempêtes, le plus long
tableau d'instruments de la Lune, passent axe et 390 px dans les quatre langues). Le guetteur des
sources surveille désormais le gazetteer de l'UAI et sa page des termes.

## Pages des contacts (`/contacts/`, lot 49, pas 3, 2026-10-15)

L'index `/contacts/` et une page par contact d'une sonde avec un corps
(`/contacts/rosetta-churyumov-gerasimenko-2016-09-30/`), dans les quatre langues, même rendu et
même routage que les survols et les mises en orbite (`NESTED_SEGMENTS`). Générateur pur :
`src/seo/surfaceContactPages.ts`.

- **Deux signatures, lues sur la trajectoire que sert Horizons** par `pnpm contacts:generate`
  (`scripts/generate-surface-contacts.mjs`, même accès à Horizons que les survols et les mises
  en orbite), qui écrit `src/seo/surfaceContacts.json` :
  - **le repos sur un petit corps** : la distance au centre CESSE DE VARIER (vitesse radiale
    sous 2 mm/s pendant au moins trois secondes). La trajectoire porte alors la sonde avec la
    surface qui tourne. `rest` quand le repos dure jusqu'à la fin de la rencontre (Rosetta sur
    67P), `touch` quand la sonde repart (OSIRIS-REx sur Bennu, six secondes) ;
  - **le niveau de 1 bar d'une planète géante**, qui n'a pas de surface solide (`entry`) :
    l'ellipsoïde des rayons du noyau PCK de l'UAI (relevé des faits, `naifRotation`), orienté
    par le pôle de l'UAI à la date (`core/iauPole.ts`). Une géante se reconnaît à ce que la fiche
    du NSSDCA ne publie de sa pression « de surface » qu'une borne.
- **PIÈGE mesuré : Horizons PROLONGE l'arc de Cassini À TRAVERS Saturne**, jusqu'à 23 000 km du
  centre à 11:46 UT. Le minimum de distance n'est donc pas l'événement ; le passage du niveau
  l'est.
- **Les témoins, d'une autre nature que le critère, publiés et gardés** : au repos, la vitesse de
  la sonde ne dépasse pas celle d'un point de l'équateur à cette distance, par la période de
  rotation de la FICHE (`rotationSpeedKmS`) ; au niveau de 1 bar, la vitesse relative à la
  planète en rotation (période et pôle du PCK) est tombée sous le dixième de la plus grande
  atteinte avant (`peak`) : la trajectoire a ralenti dans l'atmosphère, ce n'est pas une chute
  libre qui traverse une sphère.
- **Détection sans liste écrite à la main** : chaque rencontre du plan dont le plus proche passe
  sous deux fois le plus grand rayon du corps (PCK, sinon rayon du catalogue fois l'élongation
  mesurée du modèle de forme) est relue à la minute, puis à la seconde autour du premier repos
  et du plus proche. Les répétitions d'OSIRIS-REx (avril et août 2020) descendent aussi bas et ne
  se posent pas : elles n'ont pas de page. Hayabusa2 à Ryugu, non résolue au plan, est nommée sur
  l'index (`unresolved`).
- **La fin de Cassini entre dans la scène** : son fichier s'arrêtait au 2017-09-14 en affirmant
  que la solution s'arrêtait là, ce qui était faux. La grille est calée sur 10:46 TDB, sa
  dernière minute avant le niveau de 1 bar, et `pnpm ephemeris:flybys` y planifie la plongée. La
  page ouvre la scène UNE MINUTE avant le passage (`sceneAt`), puisque la sonde n'est plus
  dessinée au-delà, et le lien le dit. La recherche des poussées du planificateur ne lit plus
  au-delà du dernier échantillon d'un segment : elle demandait à Horizons une heure qu'il ne
  sert pas.
- **Ce que la page ne dit pas** : ni le nom d'une opération, ni une perte de signal, ni la
  destruction d'une sonde. La trajectoire ne le dit pas.
- **Les liens retour** : le fragment `events` des pages de corps et de sondes liste survols, mises
  en orbite PUIS contacts. La recherche universelle les indexe (`contact`, l'instant de la SCÈNE).

Gardes : `src/seo/surfaceContactPages.test.ts` (les trois formes présentes ; chaque contact
s'ouvre dans une rencontre du plan ET dans le fichier livré ; les deux témoins ; le fichier de la
sonde s'arrête avant le niveau de 1 bar ; liens retour exacts), `e2e/built-pages.spec.ts` (l'index
et la page de Cassini, quatre langues). `pnpm contacts:generate --check` sort en code 1 sur une
dérive ; à rejouer après tout `pnpm ephemeris:flybys --write`.

## Les visites à la demande (GAL-TOUR-SCALE-001, 2026-11-19)

Une visite coûtait environ 3 ko à CHAQUE visiteur (son anglais dans `SolarSystemApp`, ses
traductions dans trois cartes de langue), ouverte ou non. Le coût croissait avec le catalogue. Il
est désormais borné : le démarrage ne porte qu'un catalogue léger, le contenu d'une visite arrive
quand on la choisit.

- **Une fiche reste une fiche** : `src/registry/tours/<id>.json` plus une ligne dans `order.json`,
  schéma et validations inchangés. Ajouter une visite ne touche aucun `.ts`.
- **Le catalogue léger** (`virtual:tour-catalogue`, greffon de `vite.config.ts`, pur dans
  `registry/tours/catalogue.ts`) est DÉRIVÉ des fiches et de `order.json` : identifiant et titre
  dans les quatre langues, rien d'autre. Il vit dans le morceau `tourPlayer`. Un ordre qui oublie,
  répète ou invente une fiche fait échouer le build.
- **Un morceau par visite** (`assets/tour-<id>-<hash>.js`), chargé par `registry/tours/lazy.ts`
  (`import()` par fiche ; un identifiant hors `order.json` rend `null` sans rien demander). Chaque
  morceau porte les QUATRE langues de sa fiche : changer de langue pendant une visite ne télécharge
  rien et ne peut pas rendre une légende périmée. Les visites sont donc exclues de la dérivation du
  texte (`SELF_CONTAINED_REGISTRY_DIRS` dans `config/catalogueText.ts`), et `catalogueText.test.ts`
  vérifie dans les deux sens qu'aucun texte de visite ne fuit dans les cartes.
- **Option B écartée, mesurée** (structure anglaise + texte par langue) : à l'ouverture, 7,9 ko gzip
  contre 12,3 ko pour les sept visites, soit environ 1 ko gzip de moins pour la plus lourde, au prix
  d'un aller-retour réseau de plus par ouverture, de 21 morceaux de plus et d'une bascule de langue
  asynchrone. Le gain ne paie pas la complexité.
- **Le dernier geste gagne** (`core/intentLoader.ts`, pur) : une résolution tardive d'une demande
  remplacée ou annulée (fermeture, autre choix, `dispose`) rend `stale` et ne démarre rien ; un
  refus n'est pas mémorisé (le clic suivant réessaie) et est annoncé (`feature.loadFailed`).
  **Fermer le sélecteur retire sa demande** : le bouton, la croix, Échap et toute autre surface
  masquent le sélecteur ou le popover d'aide, et `ui/tourPlayer` observe ce FAIT (`MutationObserver`
  sur l'attribut `hidden`, sans minuterie) plutôt que chaque chemin ; une demande issue du
  sélecteur est alors annulée et le sélecteur libéré (`aria-busy`, boutons). Un lien direct
  `?tour=` n'a pas été demandé par un clic : la fermeture de l'aide ne l'annule pas. Tenu par
  `e2e/built-tourOnDemand.spec.ts` (fiche retenue côté réseau, trois chemins de fermeture, échec
  tardif, lien direct).
- **Budget** : `tour-` est une famille de morceaux hors démarrage (`NON_BOOT_CHUNK_FAMILIES`) ; le
  profil `tour-link` compte le lecteur ET la plus lourde fiche. `check-startup-budget.mjs` exige
  qu'il existe un morceau `tour-<id>` par entrée de `order.json`, ni plus ni moins, et qu'aucun ne
  soit dans la clôture du démarrage ; `registry/tours/startupGraph.test.ts` le tient depuis la
  source. Plafond inchangé (1 306 000 o).
- **Hors ligne** : Workbox précache tous les `*.js` du build, donc chaque `tour-<id>` y entre sans
  réglage ; `e2e/built-tourOnDemand.spec.ts` le vérifie dans `dist/sw.js` et ouvre une visite
  réseau coupé. Précacher n'est pas exécuter : le précache télécharge les sept fiches (≈ 29 ko) à
  l'installation, le démarrage n'en exécute aucune.
- **Trois choses à ne pas confondre** : (1) ce que le DÉMARRAGE de l'application exécute et
  télécharge (le catalogue léger, dans `tourPlayer`, aucune fiche) ; (2) ce qui est chargé et
  exécuté À LA DEMANDE (une fiche `tour-<id>`, au choix de la visite ou par `?tour=`) ; (3) ce que
  le précache du service worker TÉLÉCHARGE sans l'exécuter (toutes les fiches, à l'installation).
- **Dette conditionnelle, non résolue** : le catalogue léger coûte ≈ 258 o par visite (mesuré,
  10,6 → 36,4 ko pour +100) et reste dans le morceau `tourPlayer` ; le profil `tour-link` dépasserait
  le plafond vers 60 visites. À traiter avant ce volume (titres chargés avec le sélecteur, hors
  `?tour=`), pas avant : le plafond n'est pas relevé.

## Les activités pour la classe (`/activities/`, lot 58, 2026-10-19)

Une activité est une FICHE de registre (`src/registry/activities/{id}.json`, ordre dans
`order.json`, schéma Zod `src/registry/schema/activity.ts` seul propriétaire, JSON Schema généré),
publiée en fiche imprimable dans les quatre langues (`src/seo/activityPages.ts`, module pur).
Seul le build la lit : `registry/activities` est déclaré dans `src/buildOnly.ts`. Ce que l'élève
joue dans la scène est la VISITE que l'activité nomme, ouverte par `?tour=<id>`.

- **Le format est celui de l'ESA, lu à la source** (fiche « teach with space » PR45, « Une année
  sur la Terre », produite avec des bureaux ESERO, lue le 2026-10-18) : en bref (matières, âge,
  difficulté, durée, matériel), objectifs, puis des parties portant chacune un déroulé pour
  l'enseignant, des consignes et des questions pour l'élève. Comme dans le guide de l'ESA, le
  corrigé est À CÔTÉ du déroulé ; la fiche élève n'en porte rien et commence sur une nouvelle
  feuille à l'impression (`public/docs.css`, `@media print`). La page cite cette référence.
- **Un corrigé ne se tape pas.** Ses nombres sont des emplacements (`{tilt}`) remplis par des
  VALEURS déclarées : un fait sourcé d'une fiche de corps (lu dans le catalogue, `axialTilt` en
  degrés, sa source affichée sous le corrigé), ou une mesure de la scène, nommée par la fonction de
  `src/core/activityMeasures.ts` qui la calcule. Ces fonctions passent par le chemin de
  l'application : les dates des équinoxes, solstices et apsides sont celles de
  `findUpcomingAstronomicalEvents` (le panneau des événements, l'étape `jumpToEvent`), le Soleil
  est celui d'astronomy-engine dans la convention de temps de la scène. Chaque réponse nomme au
  moins une valeur comme PREUVE, et les emplacements doivent être les mêmes dans les quatre
  langues : une traduction ne peut pas taire un nombre que les autres affirment.
- **Deux refus, au build comme aux tests** (`src/core/activityValues.ts`) : une mesure est
  calculée pour CHAQUE année du domaine que la fiche annonce (`years`), et une précision déclarée
  qui ne tient pas sur tout le domaine lève (la latitude du cercle polaire mesurée dans la scène
  passe de 66,56 à 66,57° entre 2026 et 2035 : deux décimales ne tenaient pas, c'est la garde qui
  l'a dit à son premier passage) ; une mesure qui déclare `agrees` doit tomber, chaque année, à la
  tolérance déclarée du fait qu'elle illustre. L'inclinaison arrondie de la fiche PR45 (23,5°)
  est un test permanent : la scène la dément.
- **Ce que l'activité demandait à la scène, et qui manquait** : voir la limite du jour et de la
  nuit. La caméra aborde un corps côté Soleil, donc la visite « Les saisons de la Terre » montrait
  une Terre éclairée de face pendant que sa légende demandait d'observer la moitié éclairée.
  `flyTo` prend `side` (`CameraSystem.viewBesideBody`, `core/viewAngles.ts`) : la cible vue à angle
  droit de la direction d'un corps, ce corps à droite, élevée de 25° au-dessus de l'écliptique.
  Ce plan contient la direction de la caméra, donc le terminateur reste une droite verticale ;
  l'élévation, MESURÉE à l'image sur vrai GPU, fait entrer la calotte nord dans le disque (dans le
  plan, les pôles tombaient sur le bord). La visite repose ce profil après chaque saut de date,
  qui fait tourner la direction du Soleil.
- **Le lien vers la scène** est la page de la Terre dans la langue de la fiche, avec `?tour=` : la
  scène démarre dans cette langue et lance la visite, qui remplace la découverte de premier
  passage. `tour` est une ouverture, pas un état : il est lu AVANT `applyInitialState` (qui
  réécrit l'adresse) et effacé tout de suite, sans quoi un rechargement relancerait la visite.
  L'adresse est aussi imprimée en clair dans la fiche élève.

- **Les niveaux de lecture sont des prolongements gradués** (pas 3, choix de l'utilisateur le
  2026-10-19), comme dans la fiche PR45 elle-même (« Les élèves plus âgés peuvent également… ») :
  une question peut porter `level` (`high`, `advanced`), et la fiche l'imprime en tête de la
  question, au corrigé comme sur la fiche élève, par un libellé et non une couleur. Un niveau ne
  duplique aucun fait : il pose une autre question sur les MÊMES valeurs (le prolongement avancé
  des saisons ajoute une seule mesure, le gain de flux au périhélie, `apsisFluxGainPercent`).

- **Une valeur peut lire l'imagerie** (2026-10-20, activité `nile-delta`) : `imageryEdition` donne le mois de début ou de fin d'une édition annuelle de Sentinel-2 (EOX), LU dans la fiche de tuiles de cette édition (`SurfaceTileset.verified`, `config/activityFacts.ts::catalogueEditionReader`), jamais écrit dans la fiche d'activité. Une édition que le catalogue ne sert pas (2017, écartée avec sa raison dans `eoxEditions.json`) fait échouer le build (« n'a pas d'édition »). `years` n'est exigé que par une mesure de scène. L'activité nomme la visite `nile-delta` ; sa dernière partie sépare ce qui est observé (les deux éditions) de ce qui est calculé (l'éclairage) : à une date future l'image reste la dernière édition, et la question `future-image` corrige l'idée d'une photo du futur.

- **Une valeur peut être le rapport d'un même fait de deux corps, ou un diamètre apparent** (2026-10-28, activités `galileans`, `kuiper`, `eclipse`) : `factRatio` (`fact` parmi `orbitPeriodDays`, `radiusKm`, `distanceAU` ; `outer` / `inner` ; `decimals`) lit le fait dans la fiche de chacun des deux corps (`config/activityFacts.ts::catalogueFactReader`, en jours, km et UA comme le catalogue) et divise ; `angularSize` (`body`, `distanceOf`) donne 2·atan(rayon / distance) en degrés, le rayon lu dans la fiche de `body` et la distance moyenne (le demi-grand axe du NSSDCA) dans celle de `distanceOf`. Jamais une valeur recopiée dans l'activité. Un corps avec lui-même est refusé par le schéma ; un fait absent fait échouer le build. La fiche cite la source de CHAQUE fait lu, et dit « dérivée des éléments orbitaux » quand la valeur est dérivée (période d'une planète naine). La note qui introduit les sources dépend de ce que l'activité cite (`years` : mesures de la scène ; une édition d'imagerie : dates relues ; sinon : faits sourcés des fiches), pas du seul repli.

Gardes : `src/config/activities.test.ts` (chaque valeur évaluée sur tout le domaine, chaque
emplacement rempli dans chaque langue, valeurs du jour figées, et quatre falsifications gardées
comme tests : 23,5°, fait absent, précision non tenue, visite inconnue),
`src/registry/schema/activity.schema.test.ts` (copie du JSON Schema, et six refus : réponse sans
preuve, preuve ou emplacement non déclarés, traduction qui tait un nombre, valeur orpheline, accord
avec une valeur absente), `src/seo/activityPages.test.ts`, `src/core/viewAngles.test.ts`,
`src/core/permalink.test.ts`, `e2e/tourPlayer.spec.ts` (`?tour=` lance la visite seule et
l'adresse ne la garde pas ; falsifiée en rappelant la découverte), `e2e/built-pages.spec.ts` (index
et fiche des saisons dans les quatre langues, à l'écran ET imprimées : axe, 390 px, sans habillage
du site, fiche élève sur sa feuille).

## La porte « recherche » (`/research/`, lot 63, pas 3, 2026-10-20)

Une page d'entrée par langue (`src/seo/researchPages.ts`, module pur), sans sous-pages et SANS
nombre : elle dit où vérifier (`/methodology/`, `/sources/`), citer (l'ancre `#citation` de la
méthodologie), parcourir les événements datés (missions, survols, mises en orbite, périhélies, contacts, grands
lieux, activités) et reproduire une vue. L'adresse d'exemple est écrite par `formatPermalinkDate`,
la fonction des liens partagés. Son slug est dans la navigation de tous les documents
(`documentPage.ts`), donc l'empreinte des documents générés bouge d'un coup. Garde :
`src/seo/researchPages.test.ts` (chaque famille citée est liée dans la langue de la page, l'ancre
existe dans `citationSection`, aucun chiffre dans le texte, falsifiée en changeant l'ancre) et
`e2e/built-pages.spec.ts` (axe et 390 px, comme les autres documents).

## Les cibles des missions entrées au catalogue (2026-10-04, vague 1)

Les pages des missions montraient ce que le registre du PDS déclare, et vingt de ses missions ne
visaient aucun corps du catalogue. **23 corps héliocentriques** y sont entrés : quinze astéroïdes
(Lutetia, Gaspra, Mathilde, Šteins, Annefrank, Masursky, Didymos, Dinkinesh, Donaldjohanson, les
cinq Troyens de Lucy, Apophis) et Arrokoth, plus sept comètes (Tempel 1, Borrelly, Wild 2, Hartley 2,
67P, Giacobini-Zinner, Grigg-Skjellerup). Chaque fiche suit la recette de 16 Psyché, sans une ligne
de TypeScript propre au corps : éléments d'Horizons à l'époque 2026-01-01 (barycentriques pour
Arrokoth), binaire Horizons au pas MESURÉ, faits lus à la SBDB, découverte, missions, noms de surface
de l'UAI quand ils existent, page et vignette.

**Ce que la mesure a décidé, corps par corps :**

- **Le pas de chaque binaire** sort de `scripts/measure-ephemeris-step.mjs`, la règle du lot 11
  enfin rejouable (elle avait été mesurée à la main) : 4 jours pour Didymos, Apophis et les comètes,
  8 pour la ceinture principale, 16 ou 32 pour les Troyens, 64 pour Arrokoth. Témoin : rejoué sur
  les cinq corps que le lot 11 a laissés à 4 jours, il retrouve chaque décision.
- **Une comète vise une SOLUTION d'Horizons**, l'apparition la plus proche (`CAP`) : la même requête
  rend `90000030` pour Halley, la solution déjà livrée.
- **Wild 2 était à 22 UA en 1901**, sur l'orbite d'avant sa capture par Jupiter en 1974 : la borne de
  plausibilité, calculée sur l'orbite actuelle, refusait sa position mesurée. Elle accepte désormais
  une distance MESURÉE et déclarée (`measuredMaxDistanceAU`), confrontée au fichier livré.
- **Les vecteurs de référence à ±10 ans** ne mesurent plus les éléments mais la physique pour
  Apophis (sa rencontre de 2029 avec la Terre), les Troyens (leur libration) et les comètes
  (Jupiter, forces non gravitationnelles) : ces lignes sont écartées, avec leur raison, et la ligne à
  l'époque reste pour chacun.
- **Les sentinelles** : le pôle de Didymos s'écrit « 78, -71 degrees » à la SBDB, que le relevé
  découpait en `NaN` (les deux formes se lisent désormais, et c'est bien RA/Dec, vérifié sur la
  source citée) ; DART déclare un début `1000-01-01`, que la fiche de Didymos aurait affiché comme
  l'an 1000 : il devient l'état `startUndeclared` de `core/missions.ts`.
- **Un fait que deux sources contredisent n'est pas publié** : NASA donne à Polymele un satellite
  sans nom, la SBDB n'en compte aucun ; son nombre de lunes porte cette raison.
- **Les rayons de travail** de Patrocle (le diamètre SBDB décrit la paire avec Menoetius) et
  d'Arrokoth (deux lobes, 35 × 20 × 10 km selon NASA Science) sont des valeurs non publiées, comme
  celui de Hauméa : ils servent au rendu et aux écarts en rayons, la fiche n'en affiche aucun.

**Ce qui reste, écrit** : les modèles de forme, que la vague 3 a soldés autant que les sources le
permettaient (ci-dessous) ; chaque manque restant porte sa cause dans `config/shapeModelGaps.ts`.
Les deux satellites sont entrés à la vague 2.

### Vague 2 : Dimorphos et Menoetius, deux satellites de petits corps (2026-10-04)

Les deux premières lunes du catalogue dont le parent est un petit corps. Mêmes règles que les
autres lunes, et chaque écart à ces règles est une MESURE :

- **Le binaire est relatif au PRIMAIRE, pas au barycentre.** Horizons sert Dimorphos par rapport
  à `920065803` (Didymos, solution DART s547) et Menoetius par rapport à `920000617` (Patrocle) :
  c'est la géométrie de la PAIRE qui se voit quand on s'approche. Mesuré contre Horizons, le
  binaire tient à 38 m pour Dimorphos (0,48 rayon au pire) et à 14 km pour Menoetius (0,26).
- **La couverture est BORNÉE**, lue dans les refus d'Horizons : 2000-2030 pour Dimorphos,
  2000-2050 pour Menoetius. Les fichiers commencent au 2000-01-05, premier nœud de la grille
  commune de 4 jours partie de 1900, pour que l'époque des éléments de repli soit celle de toutes
  les autres lunes. Hors de la couverture, le repli képlérien (éléments MOYENS du binaire) garde
  le rayon de l'orbite mais pas la phase de Dimorphos : sa période publiée est à ± 2 min (un tour
  par an), et Scheirich et al. 2024 mesurent une période qui change encore après l'impact. La
  borne de phase de `relativeElements.test.ts` le déclare au lieu de l'élargir pour tous.
- **L'impact de DART coûte un rayon, mesuré** : l'intervalle de 4 jours qui l'enjambe mélange
  deux orbites (période 11 h 55 puis 11 h 23), et l'outil de propagation ancré autour du
  2022-09-26 mesure un écart qui sature à 1,0-1,1 rayon de Dimorphos, contre 0,3 en régime
  ordinaire. [SUPERSEDED le 2026-10-05 : mesuré heure par heure, l'intervalle allait jusqu'à
  346 m, soit 4,3 rayons ; le saut de vitesse est désormais publié et l'intervalle ne fond plus
  les deux orbites, cf. § « La position composée d'un satellite de petit corps ».]
- **La position héliocentrique composée s'écarte davantage, et c'est le PARENT** : le fichier de
  Didymos est la solution au sol (`65803;`, 1900-2100) et celui de Patrocle le barycentre du
  couple (`617;`). Le composé s'écarte donc de 158 km (Dimorphos, comparé au barycentre DART que
  Horizons ne sert que du 2001-01-02 au 2025-07-13) et de 411 km (Menoetius, la distance du
  primaire au barycentre d'un couple presque égal). Le résumé de validation le publie tel quel ;
  `ephemerisStepBudget.test.ts` ne le compte pas comme un refus de pas, par une règle dérivée
  (binaire sous la cible et composé plus de dix fois le binaire). **[SUPERSEDED le 2026-10-05 :
  les deux causes étaient mal nommées et sont corrigées, § « La position composée d'un satellite
  de petit corps » ci-dessous.]**
- **Une couverture de référence que rien ne nomme se SONDE.** Horizons refuse Dimorphos vu du
  Soleil en 2000 par « Insufficient ephemeris data has been loaded », un refus SPICE qui ne nomme
  aucune borne, et que `validate-against-horizons.mjs` prenait pour une panne. Il trouve
  désormais la couverture par dichotomie au jour près, sur des requêtes d'une date mises en cache.

**Les faits, et ce qu'ils ont révélé ailleurs.** La SBDB ne publie rien de physique pour un
satellite. Dimorphos prend sa taille et sa période d'après l'impact sur la page de NASA Science
« Didymos & Dimorphos », Menoetius son orbite dans Grundy et al. 2018 (table 2 du PDF) : deux
sources citées mot pour mot par le relevé des faits. En cherchant la masse de Didymos, il est
apparu que la SBDB publie sa DENSITÉ (2,17, même référence que son diamètre) : sa fiche refusait
une masse « faute de GM » alors qu'elle se dérive. Le relevé lit désormais la densité, la fiche
publie la masse, et une garde refuse toute masse déclarée absente quand densité et diamètre de
la même référence sont publiés (Didymos était le seul cas). La masse du COUPLE de Patrocle est une
valeur de travail non publiée : elle donne le bon μ à la propagation de Menoetius, et la fiche
dit qu'aucune répartition n'est publiée.

**Trois raccords que le registre a demandés.** Le PDS classe Dimorphos « Asteroid » sous un
identifiant `satellite.65803_didymos.dimorphos` : le générateur des missions accepte cette paire
sous ce segment seulement. Les six raisons « le rapport de l'UAI donne l'axe de toutes les autres
lunes » étaient déjà fausses (six lunes sans pôle) : elles disent « la plupart », et les deux
nouvelles lunes portent la même raison, confrontée à leur absence du noyau NAIF. Enfin, sans pôle
publié, l'axe dessiné était celui d'une obliquité nulle : Dimorphos tournait à l'endroit autour de
Didymos qui tourne à l'envers. Les trois corps des deux couples portent maintenant, en valeur de
travail, l'inclinaison de la normale de l'orbite mesurée sur le binaire, puisqu'une rotation
synchrone se fait autour d'elle.

### La position composée d'un satellite de petit corps (2026-10-05)

**Horizons est cohérent avec lui-même, et c'est ce qui a nommé la vraie cause.** Dimorphos vu du
Soleil égale, à 0,00 km aux 26 dates mesurées, le primaire vu du Soleil plus Dimorphos vu du
primaire (Menoetius de même). Tout l'écart du composé venait donc du PARENT, lu sur sa solution
au sol plutôt que sur ce primaire, et la cause n'était ni la même ni celle qu'on avait écrite :

- **Didymos** : la solution au sol (`65803;`) et le primaire de la solution DART (`920065803`)
  sont deux orbites, qui divergent en remontant le temps : 112 km en 2002, 30 km en 2014, 1 à
  2 km en 2022-2024. Le décalage barycentre/primaire, lui, ne fait que ~10 m.
- **Patrocle** : l'écart au primaire (`920000617`) se décompose EXACTEMENT en −0,2202 × Menoetius
  plus une constante lente (47 km en 2005 et 2020, 312 km en 2040), résidu sous 1,7 km sur trois
  décades. C'est le ballant du primaire autour du barycentre du couple, en 4,28 jours, plus un
  écart de solution.

**Ce qui a changé.** Le générateur substitue au parent les vecteurs du PRIMAIRE sur l'intervalle
où Horizons le sert, SONDÉ par dichotomie à chaque génération (`overlayPrimary`) et publié au
manifeste (`primary`) : 2001-01-04 → 2025-07-11 pour Didymos (2001-01-03 → 2025-07-12 depuis
son pas d'un jour, la grille sondée étant plus fine), 2000-01-06 → 2050-11-25 pour
Patrocle. Ailleurs, la solution au sol reste ; le saut aux raccords (85 et 3 km pour Didymos, 496
et 527 km pour Patrocle) est un changement de SOLUTION, que le générateur imprime. Patrocle passe
au pas de 4 jours de Menoetius, sans quoi son ballant ne se retire pas, et c'est le mécanisme de
Pluton qui le retire et le remet (`BodyDynamics.reflex`), avec deux généralisations : les deux
grilles sont ALIGNÉES et non plus identiques (Menoetius commence 9 132 échantillons après
Patrocle, `alignedOffset`), et hors du fichier compagnon le corps s'interpole sans ballant, puisque
sa solution au sol n'en porte pas.

**Le facteur ne vient pas des masses, il est DÉRIVÉ des binaires.** Aucune répartition de la masse
du couple n'est publiée ; le facteur est celui qui rend le primaire LISSE une fois le compagnon
retiré (`core/reflexFactor.ts`, différences d'ordre SIX : à l'ordre deux, la courbure de l'orbite
autour du Soleil, ~26 000 km sur 4 jours, noyait le ballant et rendait −0,45 sans rien réduire,
un nombre faux d'apparence plausible). Les fichiers livrés redonnent −0,22024, le témoin mesuré
d'abord sur Horizons ; Didymos donne −0,009 (Dimorphos pèse ~1 % du couple) sans rien réduire, et
la règle ne le publie pas. `pnpm ephemeris:reflex` l'écrit au manifeste, `--check` le confronte
aux binaires, et `reflexFactor.test.ts` tient l'égalité, falsifiée par un facteur de −0,25.

**Ce que la mesure donne** (`pnpm ephemeris:validate`, la validation compare désormais le parent
au primaire sur l'intervalle publié, et à la solution au sol ailleurs) : Menoetius composé 411 →
11 km au pire (7,6 → 0,2 rayon), Dimorphos composé 158 → 16 km. **Ce qui reste, et pourquoi** :
les 16 km de Dimorphos sont maintenant l'INTERPOLATION de Didymos, un géocroiseur échantillonné
tous les 4 jours ; descendre sous le diamètre de Dimorphos (160 m) demanderait un pas d'environ
un jour sur tout le fichier de Didymos, soit quatre fois ses octets. C'est une décision de budget,
écrite ici et non prise.
[SUPERSEDED le 2026-10-05 : décision prise, ci-dessous.]

**Dimorphos sous son diamètre (2026-10-05), décision de l'utilisateur qui accepte les octets.**
Didymos passe au pas d'un jour (880 992 → 3 523 920 octets). La validation tombe à 34 m en
moyenne, mais une mesure HEURE PAR HEURE autour de l'impact (le tirage de 48 dates ne l'avait
touché qu'une fois, à 328 m) montrait un autre défaut, qui n'était pas Didymos : le fichier
RELATIF de Dimorphos, au pas de 4 jours, fondait une orbite d'avant l'impact et une d'après sur
l'intervalle qui le contient, 44 heures au-dessus du diamètre (346 m au pire). Deux corrections,
et chacune a été mesurée seule :

- **Le saut de vitesse est PUBLIÉ, et lu chez Horizons.** L'en-tête de la cible `120065803` écrit
  « DART impact was on 26-Sep-2022 @ 23:14:24.183 UTC, equivalent to 2022-Sep-26 23:15:33.365
  TDB ». Le générateur y lit l'instant TDB (`readImpulses`, l'entrée ne déclare que la phrase
  qui l'ouvre) et le publie au manifeste (`impulses`) ; une phrase absente ou un instant hors du
  fichier font échouer la génération. Dans l'intervalle qui le contient, l'interpolation
  dynamique propage depuis le SEUL côté de la date (`impulseInInterval`) au lieu de fondre.
- **Dimorphos passe aussi au pas d'un jour** (135 840 → 543 216 octets). Le saut seul ne suffit
  pas : propagé d'un seul côté sur un arc de plusieurs jours, Dimorphos s'écarte encore de 265 m.

Mesuré heure par heure contre Horizons, impact compris : relatif 50 m au pire, composé 101 m.
Toutes les 12 h sur l'intervalle où Didymos est lu sur son primaire (17 903 dates) : composé
89 m au pire hors des cinq secondes intercalaires, où la RÉFÉRENCE elle-même est ambiguë d'une
seconde (15 à 34 km, à la vitesse de Didymos, exactement aux cinq instants de 2001-2025 ; un
piège de mesure, pas de l'application). Le relevé de validation donne 22 m en moyenne et 85 m au
pire, contre 2,54 et 15,85 km. Pour le reste de la couverture de Dimorphos (2000, 2025-2030),
Didymos est sa solution au sol, et l'écart de solution reste celui écrit plus haut.

`src/config/compositeReference.test.ts` tient l'écart sous le diamètre (deux fois le rayon de la
fiche) sur des vecteurs d'Horizons committés (`compositeReferenceVectors.json`, écrits par
`node scripts/capture-composite-reference.mjs`) : le jour de l'impact heure par heure, puis tous
les 60 jours. **Falsifié trois fois** : le saut ignoré par le service rend 220 m le jour de
l'impact ; l'ancien Didymos au pas de 4 jours, 15,2 km ; l'ancien Dimorphos sans saut publié,
351 m.

**Rosetta autour de 67P : le même défaut, chez une sonde (2026-10-06).** Rosetta n'avait aucune
phase `satelliteOf`, alors qu'elle a gravité autour de 67P de 2014 à 2016. La dérivation n'y était
pour rien : les binaires livrés la plaçaient à **888 à 1 907 km** de la comète de juillet 2014 à
septembre 2016 (mesuré au pas de 30 jours), au-delà de la sphère de Hill de 67P (220 à 670 km). La
trajectoire de Rosetta servie par Horizons est relative à la solution de la MISSION pour la
comète (`1000012`, source `rosetta_merged`), et le binaire de 67P était tiré de la solution
générale de la SBDB (`90000703`) : rapportée à `1000012`, Rosetta est à environ 170 km le
2015-07-26. Le remède est celui de Didymos et de Patrocle : `primary` déclare `1000012`, sondé
par dichotomie et servi du JD 2456660,5 au JD 2457752,5 (2014-01-03 au 2016-12-30), avec un saut
de 1 318 et 651 km aux deux raccords. Après régénération, la distance mesurée va de **6 à 378 km**,
le maximum autour du périhélie d'août 2015, et
`pnpm spacecraft:phases` dérive la phase **2014-08-03 au 2016-10-02**. Horizons ne NOMME pas
`1000012` (« (1000012) ») : le primaire déclare son nom attendu (`expectedName` au générateur,
`primaryExpect` dans `scripts/validation-targets.json`), pour que la garde de nom, qui a déjà
attrapé « 699 Hela », reste armée. Et `/sources` cite désormais, à côté de la cible
Horizons de chaque fichier, la solution qui la remplace et son intervalle, lus dans le manifeste :
sans eux, qui redemandait la cible publiée obtenait d'autres vecteurs que le fichier (garde dans
`src/seo/docPages.test.ts`, falsifiée).

### Vague 3 : les modèles de forme des cibles (2026-10-04)

Neuf maillages étaient nommés après les vagues 1 et 2. **Quatre sont livrés**, par le pipeline des
autres corps (`decimate-shape-model.mjs`, puis `bake-shape-colour.mjs` à l'albédo publié, faute de
carte de couleur) : Gaspra et Mathilde (grilles de Thomas au PDS, longitudes ouest), Apophis
(modèle radar préliminaire de Brozović et al. 2018) et Lutetia (DAMIT 282, CC BY 4.0) [SUPERSEDED le 2026-10-06 : Lutetia porte le modèle OSIRIS
de Farnham, cf. § « L'outil de pose SPICE, versionné »]. Les
gardes de `shapeModels.test.ts` ont décidé deux choses : les pôles publiés de Gaspra et de
Mathilde sont à 11° et 30° de leur axe de plus grande inertie, donc ces deux maillages sont
tournés dans leurs axes principaux (`--principal`) [SUPERSEDED le 2026-10-05 pour Gaspra, rendu
à son repère mesuré pour y draper sa carte : § « Les petits corps modélisés »] ; et le rayon
équivalent-volume de Mathilde
(25,6 km) s'écarte de 3,2 % du rayon affiché, un écart déclaré (`radiusMismatch`).

**Cinq ne le sont pas, et chaque raison est une mesure du jour** :

- Didymos, Dimorphos et Arrokoth : leurs jeux sont sur `pdssbn.astro.umd.edu/holdings/`, qui a
  répondu 403 à toute requête ce jour-là (et à plusieurs agents), comme pour les trois comètes de
  la vague 1, alors qu'une page de mission du même hôte répond 200. Didymos et Dimorphos en sont
  sortis à la vague 4, ci-dessous.
- 67P : servi par la PSA, mais le jeu ne déclare aucune licence (lisez-moi, catalogue, guide), la
  PSA ne demande qu'un remerciement pour une publication, et l'avis général du site de l'ESA
  exclut les usages autres qu'éducatifs ou éditoriaux sans licence particulière. Rien n'est
  importé sur une licence supposée. [SUPERSEDED le 2026-10-06 : les conditions des archives
  scientifiques de l'ESA déclarent CC BY-NC 3.0 IGO, et l'utilisateur a accepté de livrer sous
  cette licence ; cf. § « L'outil de pose SPICE, versionné ». 67P est donc rouvert.]
- Leucus : DAMIT publie deux solutions convexes de qualité 1, aux pôles différents, sans taille
  étalonnée. En importer une serait présenter un choix comme une mesure, et son échelle viendrait
  du catalogue, ce qui rendrait la garde du volume tautologique.

### Vague 4 : Didymos, Dimorphos, Arrokoth et Donaldjohanson lus en DSK (2026-10-04)

Les modèles SPC de DART que l'UMD refusait sont aussi servis par l'archive SPICE PDS4 de DART
chez NAIF, en DSK, un format binaire que rien ne lisait ici. `scripts/dsk-to-obj.mjs` le lit sans
dépendance, couche par couche (DAS, DLA, DSK de type 2, indices de `dsk02.inc`) et refuse ce qu'il
ne sait pas lire (autre format binaire que LTL-IEEE, plusieurs segments, autre type). Ce qui l'a
validé : 49 152 plaques pour le fichier de 9 309 mm, exactement 6 × 64² × 2, la grille de la SPC,
puis les gardes de `shapeModels.test.ts` sur les fichiers produits (volume, pôle, faces sortantes).
Les rayons équivalents (0,365 et 0,075 km) sont 6,4 % sous ceux des fiches, un écart publié de part
et d'autre et DÉCLARÉ : Daly et al. 2023 donnent 151 ± 5 m de diamètre équivalent pour Dimorphos.
La couleur cuite est l'albédo du système, 0,15 ± 0,02 (Daly et al. 2023), la SBDB n'en publiant
aucun pour Didymos.

La même source a rendu deux formes de plus : celle d'Arrokoth (Porter et al. 2024, celle que l'UMD
refusait), dans l'archive SPICE de New Horizons, et celle de **Donaldjohanson**, dans l'archive de
Lucy, que la recherche de la vague 1 n'avait pas trouvée (elle était notée « introuvable »). Le
fichier d'Arrokoth est gros-boutiste (« BIG-IEEE ») : le lecteur lit les deux ordres d'octets que
l'en-tête déclare, et le fichier petit-boutiste de Didymos sert de témoin (mêmes octets avant et
après). Leurs écarts de rayon sont déclarés : 3,9 % pour Arrokoth contre un rayon de travail, 23 %
pour Donaldjohanson, dont le diamètre de la SBDB est une mesure thermique d'avant le survol. Les
archives SPICE de Deep Impact, EPOXI, Stardust et DS1 précèdent le format DSK : rien pour les comètes.

### Vague 5 : Tempel 1 et Šteins, dans l'archive SPICE de Rosetta (2026-10-04)

La phrase précédente était vraie et incomplète : la forme de Tempel 1 n'est pas dans l'archive de
la mission qui l'a vue, mais dans celle de **Rosetta** (`ro_rl-e_m_a_c-spice-6-v1.0`, archive PDS3
chez NAIF), où l'ESA SPICE Service l'a convertie en DSK depuis le modèle de Farnham et Thomas que
l'UMD refuse de servir. La même archive porte **Šteins** (Farnham et Jorda, OSIRIS), notée
« introuvable » à la vague 1. Le commentaire de chaque DSK nomme le jeu du PDS d'origine : ce sont
deux jeux de la NASA, distribués sans restriction, ce qui n'est PAS le cas de 67P (jeu de la PSA
sans licence déclarée), même si l'archive de Rosetta en porte aussi des DSK. La décision sur 67P
reste celle de l'utilisateur.

**67P livré le 2026-10-06.** L'utilisateur a tranché : les archives de l'ESA déclarent CC BY-NC
3.0 IGO (§ « L'outil de pose SPICE, versionné »), et le modèle se livre sous cette licence. Source :
`ROS_CG_K097_OSPCLPS_N_V1.BDS` de la même archive, le modèle SPC SHAP5 de Gaskell, Jorda, Capanna,
Hviid et Gutierrez (`RO-C-MULTI-5-67P-SHAPE-V2.0`, environ 97 000 plaques, repère de Cheops), lu
par `dsk-to-obj.mjs`. Choisi parmi les familles de l'archive (SPC de LAM-PSI, MSPCD de LAM, SPG du
DLR, SPC des NAVCAM de l'ESA) parce que c'est le modèle OSIRIS de référence et qu'il porte assez
de plaques pour le 4k. Trois niveaux fermés, sans `--principal`. Rayon équivalent-volume 1,648 km,
à 3,1 % des 1,7 km de la SBDB (diamètre de Sierks et al. 2015) : écart déclaré (`radiusMismatch`).
Couleur uniforme à l'albédo géométrique 0,065 lu à la source (Fornasier et al. 2015, A&A 583, A30,
« 6.5±0.2% at 649 nm »), la SBDB n'en publiant aucun. [SUPERSEDED le 2026-10-06 : 67P porte
désormais un atlas et sa texture OSIRIS, calée sur ce même albédo ; cf. § « 67P : un ATLAS ».]

Rien de neuf dans la chaîne : deux entrées de recette, un bloc `model` par fiche, deux niveaux
(les sources ont 32 040 et 20 480 plaques, sous le budget du 4k). Les gardes ont tout tenu sans
`--principal`. Un seul écart déclaré : le rayon équivalent-volume de Tempel 1, 2,83 km, est celui
que publie le jeu (2,83 ± 0,1), à 5,6 % des 3,0 km de la SBDB (A'Hearn et al. 2005, Deep Impact
seul). Šteins tombe à 1,9 % de sa fiche. Albédos lus à la SBDB : 0,05 et 0,300.

Ce qui reste a été cherché ce jour-là dans les DSK génériques de NAIF (`generic_kernels/dsk/`, qui
renvoient vers l'archive de Rosetta pour Šteins), dans l'archive de Lucy (Donaldjohanson seul) et
dans les collections non-mission du miroir du PSI : aucune comète de plus.

### Une ligne d'orbite n'est payée que si elle est tracée

Une ligne coûte une période ENTIÈRE d'éphéméride. Le démarrage la demandait pour tous les corps,
ligne affichée ou non : Halley seule y coûtait **332 832 octets**, pour une ligne masquée par défaut.
Avec les 23 cibles, la première vue du 2015-06-15 demandait **2 037 696 octets** pour un budget de
1 800 000, et la garde du budget nommait déjà la piste.

La règle « quelles lignes sont tracées au départ » a désormais un propriétaire,
`core/orbitLineDefaults.ts` (les planètes), lu par l'application avant que l'interface existe et par
`ui/defaultDisplay.ts`. `SolarSystemApp` ne demande et ne calcule que les lignes tracées ; la scène
prévient quand une ligne s'allume (`SceneSystem.onOrbitLineShown`), et l'application fait venir sa
période PUIS la trace, en regroupant les allumages d'une même tâche. L'horloge, qui attend les
octets des lignes avant d'avancer, ne compte elle aussi que les lignes tracées.

Gardes : `src/config/startupBudget.test.ts` (la demande EXACTE du démarrage, désormais la règle
par défaut) et `e2e/orbitLinesOnDemand.spec.ts`, qui le voit au réseau : Halley ne demande que sa
position au démarrage, puis plus de 100 Ko quand on allume son orbite. Falsifié en rendant au
démarrage toutes les périodes : 332 832 octets pour Halley, rouge.

## Événements terrestres — séismes USGS et événements rapportés EONET

La Terre porte deux couches d'événements optionnelles, éteintes au départ : les séismes du
catalogue USGS et les événements naturels agrégés par NASA EONET. Elles répondent à la date de
la scène comme les couches météo, mais ce ne sont ni des images ni des grilles : ce sont des
POINTS datés, posés à leurs coordonnées réelles.

**Deux fournisseurs, et pas un de plus.** L'USGS a été écrit d'abord, sans aucune abstraction
(`core/usgsEarthquakes.ts`), EONET ensuite (`core/nasaEonet.ts`). `core/earthEvents.ts` n'existe
que parce que les deux étaient là : il ne porte que ce qu'ils partagent RÉELLEMENT — une clé
tirée de la date, une fenêtre bornée par `now`, des points datés portant chacun son
`DatedProduct`, et un lot qui porte sa traçabilité sous la forme du `SourceCandidate` que le
badge météo sait déjà écrire. Ce qu'ils ne partagent pas est resté chez eux : longueur de
fenêtre, paramètres de requête, forme de la géométrie, taxonomie des catégories, et le fait
qu'un intervalle puisse rester ouvert. Copernicus/STAC et le trafic aérien sont hors de ce lot
(authentification openEO d'un côté, accord écrit exigé de l'autre).

**Un module chargé à la demande, pas au démarrage (GAL-PERF-001B-02).** Au démarrage, seul le
lanceur `ui/earthEventsLauncher.ts` existe : il écoute `#earth-events-trigger` et appelle
l'overlay à chaque image par une référence tardive (sans module monté, c'est un retour immédiat,
aucun canvas ni calcul). Le module `ui/earthEventsModule.ts` (les deux couches de
`core/earthEventLayers.ts`, le canvas `earthEventsOverlay`, le panneau `earthEvents` et le réglage
`eventLabelsToggle`) vient au premier survol, focus ou clic. Le survol et le focus n'importent que
le fichier : rien n'est monté, et aucune requête USGS ou EONET ne part avant qu'une case de couche
soit cochée ; éteindre puis rallumer une couche redemande ses données, volontairement. Le premier
clic ouvre sans second clic, sauf si le visiteur a fait autre chose pendant l'import (autre
surface, début d'une visite, Échap, focus déplacé) : l'intention expire, le module se monte quand
même et le clic suivant ouvre. Deux échecs distincts sont annoncés puis réessayables : l'import
(oublié, redemandé) et le montage, qui est atomique (canvas, réglage, écouteurs et abonnements
sont défaits si une étape lève, et les écouteurs du lanceur ne sont retirés qu'après un montage
réussi). Le canvas est inséré avant celui des sondes, car les canvas d'instruments partagent le
même `z-index` et c'est l'ordre du document qui les départage. Le morceau est précaché par le
service worker : le panneau s'ouvre hors ligne, mais les données des deux services, elles, ne se
chargent pas sans réseau. Les scénarios vivent dans `e2e/earthEventsLauncher.spec.ts` (serveur de
développement) et `e2e/built-earthEventsOffline.spec.ts` (build réel, précache, reprise).

**Le marqueur tombe sur sa VRAIE longitude, et c'est le point technique du lot.** Un épicentre
est posé par `CelestialObject.surfacePointToWorld`, qui compose la translation du corps, le
quaternion du vrai pôle IAU et la rotation propre du `_meshGroup` — celle que
`OrbitalMechanics.syncEarthSurfaceRotation` recale sur la date À CHAQUE IMAGE. Recalculer la
position ailleurs, depuis le rayon et l'axe, donnerait une phase indépendante de celle qui est
RENDUE : les marqueurs glisseraient par rapport aux continents sans rien déformer, donc sans se
voir sur une capture isolée. `core/frames.ts::geographicToLocalDirection` est la réciproque
exacte de `localDirectionToGeographic`, qui servait déjà au point subsolaire.

`e2e/earthEvents.spec.ts` le MESURE, à six dates réparties sur l'année et sur la journée. Pour
quatre épicentres PUBLIÉS par l'USGS (Tōhoku 2011, Maule 2010, Sumatra 2004, San Francisco
1906), `?debug-geo` compare la direction du Soleil vue depuis ce point sur la scène rendue à
celle qu'astronomy-engine calcule pour un observateur aux mêmes coordonnées. Les deux chemins
n'ont en commun que l'éphéméride du Soleil : le premier passe par le graphe de scène, le second
par le temps sidéral. Écart mesuré : 0,002 à 0,006°, résidu attendu (aberration 0,006°,
barycentre Terre-Lune 0,002°, parallaxe 0,002°) ; seuil 0,05°, le même que le point subsolaire.
Falsifié deux fois : 0,1° de longitude injecté, les six dates rougissent ; la phase diurne
ignorée (`_tiltGroup` au lieu de `_meshGroup`), rouge aussi. **Sensibilité assumée** : une
erreur de phase déplace un site de δ·cos(latitude), donc le seuil de 0,05° attrape à partir
d'environ 0,05° de phase, soit 5,6 km au sol à l'équateur, et pas moins.

**Une mesure et un rapport ne portent jamais la même étiquette.** `core/temporal.ts` gagne un
`ProductKind` `report` et une catégorie visible `reported`. Une solution d'origine sismologique
est une mesure d'un instant (`observed`) ; un événement EONET est agrégé depuis des sources
tierces, et EONET demande lui-même que ses emprises ne soient pas tenues pour officielles. Un
événement qu'EONET n'a pas clos (`closed: null`) porte `openEnded` : son intervalle va jusqu'à
`now` et pas au-delà, la liste du panneau écrit « en cours », et aucune date de fin n'est
fabriquée. `validTime.to` garde le dernier relevé CONNU.

**Trois pièges de format, chacun payé en lisant la documentation des services :**

- EONET sans `status=all` ne rend que les événements OUVERTS : une scène en 2011 recevrait les
  incendies d'aujourd'hui et rien de 2011 ;
- la géométrie EONET est une SUITE de relevés datés ; le relevé retenu est le dernier qui
  précède la scène, sinon une tempête serait peinte là où elle a fini ;
- `Number(null)` vaut 0 : une entrée GeoJSON sans instant devenait le 1er janvier 1970 et un
  couple de coordonnées manquant le point (0, 0). D'où `utils/jsonNumber.ts`, trouvé en
  écrivant le test, pas en relisant le code.

**Ce que la couche déclare, et où.** Zoom sémantique (`minEarthRadiusPx`, sous lequel rien
n'est peint : vue depuis Saturne, la Terre fait moins d'un pixel), priorité de dessin et
plafond de marqueurs vivent dans `EarthEventLayer`. Couverture temporelle STAC, cadence
EPNCore, licence SPDX, conditions et date de leur lecture vivent dans la fiche du fournisseur
(`src/registry/providers/`, rôle `event-source`, troisième rôle du registre). Les lignes de
`/sources` sont DÉRIVÉES de ces fiches, pas recopiées, et `docPages.test.ts` croise l'hôte de
chaque fiche avec le `connect-src` de `firebase.json`.

Ces deux fiches vivent dans `providers/events.ts`, que `providers/index.ts` ne réexporte
PAS. L'application importe `index.ts` : avec les fiches dedans, la prose bilingue de leurs
conditions partait dans le bundle de chaque visiteur alors que rien à l'exécution ne les lit —
une couche ne connaît de son fournisseur que son identifiant. Trouvé en cherchant la chaîne
dans le bundle construit, pas en relisant le code ; `providers.test.ts` tient la règle en
lisant la source, et la garde a été falsifiée.

**Une couche éteinte ne demande RIEN.** Le socle daté n'est créé qu'à la première activation et
détruit à l'extinction — différent du panneau météo, qui garde ses couches vivantes en fond.
Un service public interrogé pour un affichage que personne n'a demandé n'est pas un bon voisin.
Mesuré par e2e (comptage de requêtes), et falsifié en démarrant les couches au boot.

**Conditions lues à la source le 2026-09-20.** USGS : « USGS authored or produced data and
information are considered to be in the U.S. Public Domain », avec demande de crédit. NASA
Earthdata : partage plein et ouvert, sans période d'accès exclusif. Les deux crédits sont
AFFICHÉS sous le panneau, pas seulement déclarés — la leçon d'Open-Meteo, dont la mention
CC BY 4.0 n'apparaissait nulle part pendant des mois.

**`public/privacy.html` énumère les services contactés**, et l'ajout de deux hôtes l'a trouvée
incomplète : elle en citait trois quand la CSP en autorisait six. Les deux nouveaux y sont
désormais dans chacune de ses langues, avec la mention qu'ils ne sont interrogés que si la couche est
allumée, et `config/privacyDisclosure.test.ts` croise chaque hôte `connect-src` avec la page.
La comparaison se fait par SUFFIXE : citer « open-meteo.com » décrit honnêtement
`api.open-meteo.com` et `archive-api.open-meteo.com`.

**Pas fait, délibérément** : un marqueur d'événement ne se clique pas (il n'est la cible d'aucune
commande de navigation, contrairement aux sondes), et aucun réglage n'est persisté, donc aucune
clé `STORAGE_KEYS` nouvelle à déclarer.

## La recherche universelle typée (lot 47, 2026-10-12)

La palette (`#body-palette`) ne cherchait que des noms de corps. Elle cherche désormais aussi des
**couches de données** (les couches météo de l'application), des **lieux** (les formations
nommées par l'UAI), des **missions** (le registre du PDS), des **instruments** (ceux qu'une sonde
embarque), des **survols**, des **mises en orbite**, des **périhélies** et des **contacts** (tous mesurés à la seconde) et des **découvertes** (« Herschel » trouve
Uranus, Titania, Obéron, Mimas et Encelade). Chaque
résultat AGIT : la recherche est une navigation, pas un annuaire.

**L'index se DÉRIVE.** `pnpm search:generate` (`scripts/generate-search-index.mjs`) le lit dans
les fichiers déjà livrés (gazetteer, `missionCatalogue.json`, fichiers d'instruments,
`flybyEvents.json`, `orbitInsertions.json`, `perihelia.json`, `surfaceContacts.json`, fichiers de découverte et `discoveryIndex.json`) et écrit `public/assets/search/index.json` ; aucune entrée n'est écrite à la
main. `src/config/searchIndex.test.ts` exige que le fichier livré soit exactement ce que le
générateur rend (falsifié par un octet), et que chaque cible nommée soit sélectionnable. À rejouer
après tout générateur de ces sources ; `--check` sort en code 1 sur une dérive.

**Il ne pèse rien au démarrage, mesuré.** Les seuls noms de surface (16 067 sur 36 corps) font
351 245 o, 79 ko gzip : quinze fois la marge du budget JS du démarrage (5 396 o le 2026-10-12).
L'index est donc un fichier servi (77 ko gzip, noms SEULEMENT : avec latitude, longitude et
diamètre il en pesait 213), et le code de la recherche un morceau à part (`ui/paletteSearch`,
déclaré dans `NON_BOOT_CHUNKS`). Les deux ne sont demandés qu'à la PREMIÈRE frappe d'au moins deux
caractères ; une lettre ne demande rien (`e2e/search.spec.ts`).

**Ce que fait un résultat**, toujours par les commandes que l'application possède déjà :

- **une couche de données** : la Terre, puis la couche cochée PAR SA CASE du panneau météo
  (`WeatherLayersApi.show`), donc avec l'exclusivité, la légende et le badge d'un clic, panneau
  ouvert. Ces couches ne sont pas dans le fichier d'index : elles sont dans l'application, qui
  donne leurs libellés traduits (« wind », « température »). Falsifié : sans l'appel au panneau,
  `e2e/search.spec.ts` rougit.
- **un lieu** : son corps, puis la caméra FACE à la formation une fois le vol fini (sinon le vol
  l'écraserait). La position vient du fichier du gazetteer du corps, que l'application charge déjà
  à l'approche ; la direction va du centre du corps RENDU au point que
  `CelestialObject.surfacePointToWorld` donne, avec la conversion de longitude des noms
  (`iauLongitudeToSceneLongitude`). L'action publie `data-search-focus` sur le canvas (nom,
  distance au centre de l'image, face) : « Tycho » tombe à moins de 0,05 du centre, sur la face
  visible ; visé depuis l'origine de la scène au lieu du centre de la Lune, il tombe à 0,199 et la
  garde rougit (falsifié).
- **une mission** : sa sonde si on la dessine et qu'elle existe à la date affichée ; sinon sa cible
  du catalogue si elle est UNIQUE, dont la fiche liste la mission ; sinon sa page, qui donne toutes
  ses cibles. « Unique » et non « la première », mesuré : la première cible de Cassini-Huygens est
  Masursky, un astéroïde croisé en route, et celle de Juno la Terre. 75 missions ont une cible,
  29 plusieurs, 8 aucune. La sonde d'une mission se DÉRIVE : le fichier d'instruments d'une sonde
  déclare les investigations où elle figure.
- **un instrument** : sa sonde, grisé comme elle quand elle n'existe pas à cette date ;
- **un survol** : la date du point le plus proche, la sonde, en Explo ;
- **une découverte** : le corps, ou son PARENT quand on ne le dessine pas (Pan montre Saturne),
  dont la fiche dit ce qu'on savait à la date de la scène. 515 découvertes : les satellites des
  fichiers de chaque système, puis les corps du catalogue qui n'y sont pas, par leur seule
  revendication DATÉE (jour ou année). « Préhistorique », « antique » et un retour PRÉDIT (Halley,
  1758, que NASA Science requalifie) ne sont pas une découverte à ce jour-là et n'entrent pas.

**Le cœur est pur** (`core/search.ts`) : casse, accents et apostrophes pliés (« ʻOumuamua » se
tape « oumuamua »), tous les mots doivent correspondre, le contexte compris (« copernicus moon »
trouve le cratère lunaire, pas celui de Mars), classement nom exact, début du nom, début d'un mot,
n'importe où, puis le seul contexte, cinq résultats au plus par type, ordre stable. L'index est
préparé PAR LANGUE : « Lune » trouve les formations lunaires en français.

**La palette** garde ses corps tels quels (les boutons `#orbit-{nom}`) et ajoute dessous les
résultats typés, reconstruits à chaque requête. Les flèches traversent les deux ; le compte annoncé
est celui des deux, dit une fois les résultats typés arrivés (annoncer d'abord celui des corps
dirait un nombre faux une seconde plus tôt) ; une réponse plus ancienne arrivée après une plus
récente est ignorée. axe et la largeur de 390 px sont mesurés palette ouverte sur des résultats
typés, ligne par ligne (`e2e/a11y-audit.spec.ts`, falsifié).

**Trouvé en route, corrigé pour tout (règle de parité)** : les dossiers de DONNÉES générées
(`gazetteer`, `missions`, `instruments`, `discovery`, `place-observations`, et l'index) ont des
noms stables, réécrits à chaque régénération, et tombaient sous l'`immutable` d'un an de
`/assets/**` côté Firebase et sous le cache d'abord de 30 jours du service worker. Ils sont
désormais servis en `max-age=3600, must-revalidate` et en réseau d'abord, comme les textures ;
`src/config/stableAssetCaching.test.ts` croise les deux côtés.

**Écrit, pas oublié** : l'imagerie de surface comme couche de données (elle s'active aujourd'hui
d'elle-même à l'approche, par un interrupteur des Réglages). Plan et journal :
`docs/private/RECHERCHE_LOT47.md`.

## Le service de données de Galaxy (lot 46, 2026-10-12)

Les couches météo de MODÈLE (nuages, pluie, vent, température, pression, humidité) lisent
d'abord un service que Galaxy héberge : le modèle **GFS de la NOAA** au pas de 1°, récupéré
une fois par cycle, et la réanalyse **ERA5** depuis 1940, construite une fois par heure
demandée, tous deux servis en fichiers statiques à tous les visiteurs
(`galaxy-data.adrianguichard.dev`, code dans `services/galaxy-data/`, client dans
`src/core/galaxyData.ts`).

**Pourquoi, mesuré.** Chaque navigateur interrogeait Open-Meteo. Son API gratuite permet
600 appels par minute, 5 000 par heure et 10 000 par jour (conditions lues à la source), et
compte par ADRESSE IP. Une grille mondiale à 4° fait 4 140 points ; après UNE grille de vent,
Open-Meteo a répondu 429 « Hourly API request limit exceeded », pour une vingtaine de requêtes
HTTP dans la session. Deux couches dans la même heure, une seule pendant un voyage dans le
temps, ou une classe entière derrière la connexion d'une école épuisaient le quota. **Témoin du
même jour, quota horaire remis à zéro** : des requêtes de 1 000 points espacées de 65 s, deux
passent, la troisième reçoit 429 « Daily API request limit exceeded » ; compter par requête
donnerait une trentaine d'appels pour la journée, très loin de 10 000. Le compte est donc de
l'ordre d'UN APPEL PAR POINT (le compteur n'est pas lisible, l'ordre de grandeur l'est), soit
deux grilles mondiales par visiteur et par jour. Ce n'était
pas un quota à augmenter mais une architecture à corriger : la même grille mondiale, redemandée
par chaque visiteur.

**Ce que fait le service.**

- **La source primaire, sans clé** : NOMADS (`filter_gfs_1p00.pl`) filtre les sept champs
  instantanés dont les couches ont besoin, présents dès l'analyse (f000), mesuré : vent à 10 m
  (u, v), température et humidité à 2 m, pression au niveau de la mer, nébulosité totale, taux
  de précipitation. Environ 600 ko par échéance, une requête.
- **Par INSTANT, la meilleure donnée** : l'analyse d'un cycle quand elle existe, sinon la
  prévision du cycle le plus récent. Le manifeste le dit (`kind`), et le client le traduit dans
  le modèle temporel : une analyse est une donnée reconstruite du passé (`reanalysis`), une
  prévision reste `forecastModel`.
- **La fenêtre** : de dix jours en arrière (analyses, rattrapées au démarrage) à seize jours en
  avant (f000 à f384 au pas de 3 h), l'horizon que le client demandait déjà à Open-Meteo. Plus
  court, les dates de J+7 à J+16 retomberaient sur le quota par visiteur.
- **Le format GXF1** (signature, en-tête JSON, int16 quantifiés) : le décodeur du client est
  testé sur un fichier écrit par l'encodeur Python, donc les deux ne peuvent pas dériver.
- **Rétention bornée et écrite** : instants de la fenêtre, deux cycles au plus par instant
  (un client peut avoir lu le manifeste précédent). Environ 0,9 Mo par instant ; la fenêtre
  pleine pèse **195 Mo, mesuré** sur la VM le 2026-10-12 (estimée sous 300 Mo). Au-delà de la
  fenêtre, une ANALYSE reste tant qu'ERA5T ne la couvre pas (au plus 60 jours), parce que c'est
  elle qui fait le pont avec l'archive.

**L'archive : ERA5 à la demande, de 1940 à environ une semaine avant aujourd'hui.** Un relais
d'Open-Meteo par la VM n'aurait pas suffi : son quota compte environ un appel par point, soit
10 000 pour TOUS les visiteurs et par jour. La source primaire, mesurée le 2026-10-12, est
**ARCO-ERA5**, la copie Zarr publique d'ERA5 par Google, lisible sans clé :

- un morceau est UNE heure, le globe entier, 721 × 1440 à 0,25° en float32 Blosc, 1,8 à 3,3 Mo,
  lu en 1,2 à 1,7 s depuis la VM ;
- latitude de 90 à −90, longitude de 0 à 359,75 : **un point sur quatre retombe exactement sur
  la grille GFS** (181 × 360), donc même format GXF1, même décodeur, mêmes unités ;
- **l'axe du temps compte en heures depuis 1900**, pas depuis 1940. Compté depuis 1940, l'index
  tombait quarante ans plus tard et rendait des températures plausibles à toutes les dates, y
  compris hors couverture ; le témoin qui l'a trahi est une date au-delà de la fin déclarée qui
  répondait 200. Hors couverture, la source rend un 404 franc, jamais un remplissage NaN ;
- deux versions, deux chemins : ERA5 définitif (`era5/`, jusqu'à trois mois de délai) et ERA5T
  préliminaire (`era5t/`, environ une semaine). Une adresse ne sert donc jamais deux contenus, et
  un champ reste immuable ; un champ ERA5T que le définitif couvre est retiré du cache ;
- la couverture se LIT chez la source (attributs du Zarr) à chaque passage de l'ingestion et
  entre au manifeste (`archive`) : le client ne demande jamais un instant que la source n'a pas.

`services/galaxy-data/era5.py` construit un champ MANQUANT (lecture, sous-échantillonnage,
dérivation, quantification), l'écrit, le rend ; un champ déjà construit est un fichier que Caddy
sert sans lui (mesuré : 2,3 s la première fois, 6 ms ensuite). Il est **borné par écrit** :
600 morceaux lus par heure glissante et trois à la fois, au-delà un 503 `no-store` et le client
passe à son repli ; 4 Gio de cache, les plus anciennement écrits partant d'abord (Caddy sert les
lectures sans que ce serveur les voie, donc l'ordre est celui de l'écriture). Trois grandeurs ne
sont pas publiées telles quelles par ERA5 : l'humidité relative se DÉRIVE de la température et du
point de rosée (formule de Magnus, coefficients d'Alduchov et Eskridge 1996), la nébulosité passe
d'une fraction à un pourcentage, et le cumul horaire de précipitation (mètres d'eau de l'heure
qui finit à l'instant) devient des mm/h, l'unité du taux de GFS.

**Témoin de valeur, pas seulement de forme** : à 1990-01-15 12 UTC, la température servie vaut
19,63 °C à (−34°, 151°), 1,36 °C à (64°, −22°) et 6,25 °C à (49°, 2°), contre 19,5, 1,4 et 5,6 °C
pour l'archive ERA5 d'Open-Meteo aux mêmes points. Une heure décalée ou une grille retournée
donnerait des écarts de plusieurs degrés. L'écart de 0,65 °C au troisième point n'est pas
expliqué ; il n'est pas corrigé à l'aveugle.

**Licence** : ERA5 est sous CC BY 4.0 (catalogue du Copernicus Climate Data Store, lu à la
source le 2026-10-12 ; le lien de licence que cite ARCO-ERA5 rend 404). Citation, mention de
Copernicus et nature de la modification sont publiées sur `/sources`.

**Le client, et son repli.** `fetchMeteoGrids` essaie le service AVANT Open-Meteo, dans cet
ordre : l'archive ERA5 si la couverture déclarée contient l'heure la plus proche (réanalyse
horaire, la référence de ce qui s'est passé, donc AVANT une analyse GFS là où les deux
existent), puis GFS (le pont des analyses, puis la prévision). Un champ d'archive qui ne vient
pas (503 du plafond, 404) laisse passer à GFS, puis à Open-Meteo. Il passe aussi à Open-Meteo
quand la variable n'a pas de champ ou que le service ne répond pas ou sert un fichier invalide.
Une panne du manifeste est gardée une minute en mémoire, pour ne pas re-sonder à chaque couche
et à chaque heure. **L'instant servi est celui du CHAMP**, au plus une demi-heure de la scène pour
ERA5 et un demi-pas (1 h 30) pour GFS : le badge affiche cet écart au lieu de le cacher, et
au-delà la donnée n'est pas montrée sous la date de la scène. Le badge nomme « ECMWF ERA5T »
quand la donnée est la version préliminaire.

**Ce qui reste à Open-Meteo, et pourquoi c'est écrit** : le REPLI seulement (service injoignable,
plafond atteint). Aucune date de 1940 à seize jours à venir ne dépend plus d'un quota par
visiteur tant que le service répond.

**Le libellé suit la nature, le badge dit la source.** Les couches s'appelaient « Nuages
(Open-Meteo) » : un libellé qui aurait affirmé une source fausse dès que le service répond. Elles
s'appellent « (modèle) », et le badge nomme ce qui a réellement été servi (« NOAA GFS »,
« Open-Meteo », « ERA5 »). Le panneau météo et les crédits citent la NOAA.

**Ce que le service voit** : l'adresse IP d'un visiteur qui active une couche de modèle, comme
tout serveur web. Aucun journal d'accès n'est tenu, ni par le Caddy partagé de la VM ni par le
Caddy interne (aucune directive `log`, vérifié le 2026-10-12) ; `public/privacy.html` le dit
dans les quatre langues. CORS limité à l'origine de Galaxy et à `localhost`.

**Surveillance** : `pnpm sources:health` sonde le manifeste (adresse DÉRIVÉE de
`GALAXY_DATA_ORIGIN`, jamais recopiée) et le juge muet si sa dernière analyse a plus de 24 h,
s'il ne déclare plus d'archive (la VM ne joint plus ARCO-ERA5) ou si la fin d'ERA5T a plus de
30 jours (la copie publique ne suit plus ; neuf jours de retard mesurés le 2026-10-12). La panne
probable d'un service qu'on héberge n'est pas le silence, c'est une ingestion arrêtée qui laisse
un manifeste répondre, de plus en plus vieux ; une seule sonde, la nôtre, couvre ainsi les deux
sources amont.

**Trouvé en déployant, pas en relisant** : le second passage de l'ingestion a échoué
(`NotADirectoryError`), parce que le dossier `gfs/` porte aussi le manifeste, que le premier
passage n'avait pas encore écrit. Le contrôle hors réseau (`ingest.py --self-test`, joué au
build de l'image) fait désormais DEUX passages complets sur un dossier temporaire ; falsifié, il
reproduit exactement l'erreur vue en production.

Gardes : `src/core/galaxyData.test.ts` (format contre le fichier Python, réindexation de la
grille, direction météo, choix de l'instant et de l'heure d'archive, ERA5 avant GFS, repli au
503 du plafond), `era5.py --self-test` et `ingest.py --self-test` joués au build de l'image
(origine 1900 de l'axe du temps, sous-échantillonnage sur la grille GFS, Magnus, plafond, cache
borné, pont des analyses ; celui-ci falsifié), `src/config/
sourceHealth.test.ts` (manifeste vivant, périmé, étranger, sans archive, archive figée), `e2e/wind.spec.ts` (la couche lit le
service et le dit, sans toucher Open-Meteo ; éteinte, elle ne demande rien),
`src/config/privacyDisclosure.test.ts` (l'hôte est nommé dans la page de confidentialité).

### La couche de vent, rallumée

Coupée du 2026-08-19 au 2026-10-12 (« rendu peu lisible en particules CPU »), elle cachait
quatre défauts de plus que sa lisibilité : hors archive elle demandait toujours
`forecast_days: 1` puis prenait l'heure de la scène, donc une scène à J+3 recevait le vent
d'AUJOURD'HUI ; elle lançait son chargeur au démarrage, éteinte ou non ; elle n'avait ni badge
ni légende ; et elle ajoutait au calme une dérive de 6 km/h, un flux que le modèle ne donnait
pas. Elle passe désormais par le client commun (vitesse et direction dans la même requête), ne
demande rien tant qu'elle est éteinte, porte un badge et une légende tirée de la palette même des
particules (`WIND_PALETTE`), et estompe ses particules au calme au lieu de les pousser. Le palier
de qualité `low` s'en passe, comme de la pluie modélisée : l'advection se calcule sur le CPU.

## Les satellites artificiels (2026-11-03)

Couche optionnelle (case « Satellites en orbite », Réglages, scène), éteinte par défaut et jamais
mémorisée : les stations et les satellites brillants de CelesTrak, dessinés comme des POINTS. Un
satellite mesure de quelques mètres à une centaine de mètres, donc moins qu'un pixel à toute
distance où l'on voit la Terre : couche 2D d'instrument, jamais un mesh, aucune taille de scène
(invariant de réalisme de l'exploration).

**D'où viennent les éléments : le service de données, jamais CelesTrak.** Des éléments moyens
(OMM, format JSON de CelesTrak) ne valent que quelques jours autour de leur époque : un instantané
livré avec le site serait faux en une semaine. CelesTrak répond avec CORS ouvert mais ne met ses
données à jour qu'une fois toutes les 2 heures (lu à la source le 2026-11-03, page des formats GP,
qui décrit aussi des blocages temporaires d'adresse après 50 erreurs HTTP en 2 heures) : un
navigateur par visiteur dépasserait cette limite dès que le trafic grandit. `services/galaxy-data/
satellites.py` (conteneur `galaxy-data-satellites`) lit les groupes `stations` et `visual` toutes
les 3 h et réécrit atomiquement `satellites/elements.json` (173 objets, 63 Ko le 2026-11-03), servi
par le Caddy du service avec `max-age=300`. Une réponse vide, qui n'est pas du JSON ou dont un champ
manque ne remplace jamais l'ancien fichier ; un objet est écrit une fois, sous son premier groupe
(`stations` avant `visual`). L'hôte est déjà dans le `connect-src` : aucune CSP à changer.

**Le calcul.** `ui/satelliteLayer` (morceau paresseux, chargé à la première activation, fichier
demandé UNE fois) lit le fichier par `core/satellites.parseSatelliteFile` (un objet à champ illisible
est écarté et compté, un fichier sans objet lisible lève), propage chaque objet par SGP4
(`satellite.js` **6.0.2, épinglée** : la 7 embarque du WebAssembly à `await` de haut niveau que le
build PWA refuse, « Module format iife does not support top-level await »), passe le vecteur TEME à
l'équateur J2000 par `Rotation_EQD_EQJ` (≈ 0,37° en 2026, soit ~45 km en orbite basse : l'oublier
déplacerait chaque satellite d'autant ; TEME diffère de l'équateur vrai de la date de l'équation des
équinoxes, ≈ 1″, une trentaine de mètres, très sous l'erreur de SGP4), puis `equatorialToScene` et la
règle des sondes en orbite (`core/instrumentPlacement.placeInstrument` avec la Terre pour parent :
vraie position en Explo, règle des lunes en Éducatif, morph interpolé). Les points derrière la Terre
sont masqués par `ScreenOcclusion`. Seules les stations portent leur nom, posé par `LabelSpace`.

**La validité n'est pas extrapolée.** `ELEMENT_VALIDITY_DAYS` (7) de part et d'autre de l'époque :
SGP4 dérive de l'ordre de 1 à 3 km par jour en orbite basse. Hors fenêtre l'objet n'est pas dessiné,
et quand AUCUN objet ne vaut (voyage vers 1900, par exemple), la ligne d'état sous la case le dit au
lieu de laisser une couche vide muette. Si le service ne répond pas, la case se décoche et le dit.
`e2e/satelliteLayer.spec.ts` sert une lecture RÉELLE de CelesTrak (`e2e/satellites.fixture.json`) ;
les tests unitaires confrontent la propagation à des témoins physiques (altitude 380 à 450 km, vitesse
7,55 à 7,75 km/s, latitude bornée par l'inclinaison de l'ISS) et la garde de validité a été falsifiée
(`withinValidity` rendue toujours vraie : deux tests rougissent).

**Limites.** Les satellites ne sont pas cliquables (pas de fiche, pas d'entrée dans la palette) ; 173
objets seulement (groupes `stations` et `visual`) ; la phase d'éclairement par le Soleil n'est pas
modélisée (un satellite dans l'ombre de la Terre est peint comme les autres, tant qu'il n'est pas
masqué par le globe). Coût au démarrage : la case, ses cinq phrases et le crédit en 4 langues sont
dans le démarrage par nature (marge du budget JS : 2 317 o sur 1 305 000 après ce lot).

## La fiche d'un objet du ciel profond (2026-11-03)

La case « Objets du ciel profond » charge `ui/deepSkyLayer` (repères et noms) ; à sa première
activation elle charge aussi `ui/deepSkyCard`, un morceau à part, avec la fiche et sa recherche. La
fiche s'ouvre par un clic (ou un tap) sur un repère, ou par la recherche d'une désignation (« NGC
224 »), d'un numéro Messier (« M 31 ») ou d'un nom d'usage. Elle ne lit que `public/assets/sky/deepsky.json` :
désignation, Messier, constellation, ascension droite et déclinaison J2000, magnitude visuelle,
taille apparente, type OpenNGC traduit ; une valeur absente se dit « non publiée », la distance
n'existe pas dans le catalogue et n'est ni dessinée ni affichée. Sa source est citée avec la date
de lecture et la licence lues dans le fichier.

La sélection compare des DIRECTIONS (`core/skyPick`, partagé avec la fiche des exoplanètes) : le
rayon du clic part de la caméra et les repères sont centrés sur elle. Les phrases vivent dans
`dict-card-*` (hors démarrage). Une surface contextuelle parmi les autres : `deepsky-card` dans le
coordinateur, fermée par Échap ou par l'ouverture d'une autre.

**Le centrage (2026-11-04).** Ouvrir une fiche (ciel profond ou exoplanètes) amène l'objet au centre de l'écran. `OrbitControls` garde la
CIBLE au centre (mesuré le 2026-11-03 : viser un point du ciel plaçait la planète suivie devant lui), donc
on ne vise pas l'objet : `SkyCenteringView` (chargé à la première ouverture d'une fiche par `ui/cardCentering`, partagé par
les deux fiches, et branché tout seul sur la caméra : `CameraSystem` n'a aucun point d'accroche) tourne la visée d'un petit angle autour de
l'axe vertical de l'écran, qui dégage le disque du corps suivi, puis décale la FENÊTRE de projection
(`PerspectiveCamera.setViewOffset`) jusqu'à ce que la direction de l'objet tombe au centre. Le corps reste
en orbite, dans le champ, de côté. Les calculs (angle, tangentes, décalage en pixels, zone libre) sont dans
`core/skyCentering.ts`, testés. Sur téléphone la fiche couvre la largeur en haut : l'objet est centré dans
la zone entre son bord bas et la barre de temps (`freeBandAnchor`), pas sous la fiche. Une rotation, un
zoom ou le choix d'un corps rend la vue d'origine ; un simple CLIC ne la rend pas (OrbitControls émet `start`
dès l'appui : rendre la vue à ce moment-là déplacerait l'objet avant le relâchement et le clic sur l'objet
centré raterait, instantanément avec « réduire les animations » ; on attend un `change` sous le geste).
Sans effet en WebXR. Le canvas publie `data-sky-centered` (`1` quand l'objet est arrivé, `0` sinon, comme
`data-scene-moving`) : les tests attendent cet état plutôt qu'une durée, car le centrage se charge à la
première ouverture et attend la fin d'un vol en cours.

**Un défaut préexistant que le centrage a révélé.** Les repères du ciel sont à 2600 unités de la caméra,
alors que `far` est adaptatif et ne se met à jour qu'au-delà de 5 % (2480 mesuré à Neptune) : un repère à
moins d'environ 17° de l'axe de visée avait une profondeur supérieure à `far` et était COUPÉ, intermittent
selon l'historique de la caméra (0 losange sur 8 lancements iPhone, puis 8 sur 8 après correction). Les
sommets des repères (`DeepSkyMarkers`, `ExoplanetHosts`, `MeteorRadiants`) épinglent donc leur profondeur
au plan lointain (`gl_Position.z = gl_Position.w`), et les noms 2D (`ui/skyLabels`) testent « devant la
caméra » au lieu de `z < 1`. Les étoiles et les figures de constellations de `Starfield` ont la même
projection et reçoivent la même ligne (points : dans le shader ; figures : `onBeforeCompile` sur le
`LineBasicMaterial`, qui remplace `#include <project_vertex>`). `components/celestial/skyMarkerDepth.test.ts`
tient le tout, falsifié, y compris que `ShaderLib.basic` porte encore la chaîne remplacée. Mesuré une seule
fois proprement (iPhone 15 émulé : 409 pixels d'étoiles en plus, 0 en moins) ; les séries suivantes sont
brouillées par de petites différences de pose de la caméra, donc une comparaison d'images de deux builds
n'isole rien sans pose figée. L'effet sur les figures n'est pas mesuré.

## Les pluies de météores (2026-11-03)

Couche optionnelle (case « Pluies de météores », Réglages, scène), éteinte par défaut et jamais
mémorisée : les RADIANTS des pluies annuelles établies de l'IAU Meteor Data Center. Un radiant est
une DIRECTION (le point du ciel d'où les météores semblent venir) : ni distance, ni taille de scène,
ni taux horaire (la source n'en donne pas).

**La source et la règle de choix** (`pnpm meteors:generate`, `scripts/generate-meteors.mjs`). Le
fichier `streamestablisheddata2026.txt` contient plusieurs SOLUTIONS par pluie (776 lignes pour 172
pluies, lu le 2026-11-03, mis à jour par le Centre le 2026-10-23). Une pluie est retenue si au moins
une de ses solutions est dite `annual` (une pluie épisodique ne se dessine pas à date fixe : écartées
`PHO` et `PIS`). Sa solution retenue est celle de plus grand `AdNo` qui porte tout ce qu'il faut pour
la placer ET la dater : début et fin d'activité, longitude solaire moyenne DANS cette fenêtre,
radiant, vitesse géocentrique. La clause « dans la fenêtre » est venue d'une mesure : les Southern
Librids-Lupids portent une moyenne hors de leur propre fenêtre, une solution qui se contredit (la
pluie est écartée et comptée). Résultat : 169 pluies, 13 071 o. **Aucune durée par défaut n'est
inventée** : sans fenêtre d'activité déclarée, une pluie n'est pas dessinée. Le Centre ne publie
aucun texte de licence sur les pages lues ; il demande une citation (Jenniskens et al. 2020, Jopek et
Kanuchova 2017), affichée dans l'aide, `/sources` et les mentions tierces. L'empreinte SHA-256 du
fichier lu est scellée dans le résultat. Le générateur échoue si les TÉMOINS sortent de leur
tolérance : Perséides (λ☉ ≈ 140°, radiant ≈ 48°, +58°), Géminides (≈ 262°, 113°, +32°),
Quadrantides (≈ 283°, 230°, +50°), indépendants de la règle de choix.

**Le calcul** (`core/meteors.ts`, pur ; `components/celestial/MeteorRadiants.ts` ; `ui/meteorLayer.ts`,
morceau paresseux chargé à la première activation, fichier demandé UNE fois). La date de la scène
décide seule : la longitude solaire J2000 est celle d'Astronomy Engine (écliptique VRAI de la date)
moins la précession générale en longitude (IAU 2006, ≈ 0,375° en 2026), parce que la source est en
J2000. Une pluie est active quand cette longitude tombe dans sa fenêtre (passage de 360° à 0° géré).
Son radiant est la position publiée à la longitude moyenne, déplacée de la dérive quotidienne
publiée (°/jour) multipliée par l'écart en jours, BORNÉ à la fenêtre : une dérive linéaire n'est pas
prolongée au-delà de ce que la source décrit. Une dérive absente vaut « le radiant ne bouge pas »,
pas une dérive nulle mesurée. Les radiants inactifs ne sont pas dessinés et leur nom ne s'écrit pas.
Chaque date de l'année a au moins une pluie active (2 à 28, mesuré par pas de 0,5° ; gardé par
`core/meteors.test.ts` : l'état « aucune pluie » n'existe donc pas dans l'interface).

**Mesures et limites.** Le test confronte le fichier à des dates connues (Perséides actives le 12
août et pas en mars, Géminides le 14 décembre, Quadrantides le 3 janvier et pas en juillet), à
l'équinoxe de mars 2026 (14:46 UTC) pour la longitude solaire, et à la dérive (Géminides, une
semaine avant le pic). Les radiants près du pôle dérivent vite en ascension droite (6°/jour mesuré
pour epsilon-Ursae Minorids) : c'est géométrique, pas une erreur. Les radiants ne sont pas
cliquables, n'ont pas de fiche, et la couche ne dit rien du taux d'activité. Coût au démarrage : la
case, deux phrases et le crédit en 4 langues (marge du budget JS : 1 018 o sur 1 305 000 après ce lot).

## Architecture météo

Trois frontières simples (le plan directeur complet avec l'historique des décisions et des
tranches T1–T6 vit hors dépôt, dans la documentation privée du projet) :

- `src/core/` décide la source, la date, le fallback, la grille et la conversion en données
  testables sans DOM ni Three.js.
- `src/ui/` orchestre le cycle date → chargement → cache → badge et expose un `WeatherLayerHandle`
  uniforme au panneau.
- `CelestialObject` et `src/config/layerConfig.ts` possèdent le rendu Three.js, les matériaux, les
  UV, l'alpha et l'éclairage.

Les couches satellite réutilisent `ui/observedTextureLayer.ts`, les couches Open-Meteo
`ui/meteoModelLayer.ts` ; leurs fichiers spécifiques ne contiennent que variable, palette, grille
et configuration. `ui/weatherLayers.ts` ne connaît pas le type de source : il construit le panneau
et applique les groupes exclusifs (déclarés dans `MainSolarSystemApp.ts`) sur les couches qui
partagent un mesh.

Règle produit : une donnée absente, en attente ou hors couverture reste absente à l'écran — aucun
modèle ou remplissage synthétique n'est présenté comme une observation officielle. Chaque couche
porte un statut (`observed`/`analysis`/`forecast`/`forecast_uncertain`/`climatology`/
`unavailable`) affiché dans son badge (la carte de repérage fichier par fichier utile en debug
vit hors dépôt, dans la documentation privée du projet).

### Les nuages du jour : extraire avant d'interpoler, s'effacer quand la donnée est trop grossie (2026-10-13)

La couche nuages (allumée par défaut) n'est pas une carte de nuages : c'est l'image True Color
VIIRS du jour (WMS de GIBS, 2 048 x 1 024 pour le globe, ~20 km par texel), dont le shader
`REAL_CLOUDS_GLSL` (`config/layerConfig.ts`) EXTRAIT les nuages par deux seuils, luminance et
saturation, complétés par les fractions nuageuses MODIS là où l'optique manque. Trois défauts
mesurés sur des captures de la vraie Terre, et leur correction :

- **Un seuil final binarisait l'alpha.** Un `smoothstep( 0.5 - fwidth, 0.5 + fwidth )` voulait
  adoucir les lisières ; de près `fwidth` tend vers 0 et l'alpha devenait 0 ou 1, d'où des taches
  blanches opaques à bords francs (4 235 km). Retiré : l'alpha extrait est déjà continu.
- **Un seuil appliqué après une moyenne dessine la grille.** Le GPU interpolait les COULEURS, puis
  les seuils découpaient ce dégradé selon des contours alignés sur les texels. On extrait donc
  l'alpha aux quatre texels voisins, puis on interpole l'alpha (`bilinearCloudAlpha`), avec les
  dérivées de l'UV continu (`textureGrad`) pour que la mipmap ne saute pas aux frontières. Même
  principe pour les fractions MODIS, codées dans une palette et lues au plus proche : décodées aux
  quatre voisins, puis interpolées (`bilinearCloudFraction`).
- **Une donnée trop grossie n'est plus une image.** À 1 036 km, un texel couvre 14 px d'écran et
  l'on ne voit que la grille, posée sur un sol servi à 10 m. Toute couche d'APPARENCE (nuages,
  pluie, overlays modèle qui portent un terminateur) multiplie donc son alpha final par un facteur
  de grossissement calculé par fragment, en pixels d'écran par texel de SA donnée :
  `core/dataMagnification.ts`, seuils, raison et GLSL à côté de leur miroir testé. Les couches
  d'instrument (température, pression, humidité) n'en ont pas : leur grille est une information.
  La règle couvre d'office la caméra sous la coquille où ces couches sont peintes (1,01 rayon).

**Deux défauts de plus, mesurés le 2026-10-14** sur une descente au-dessus de l'Atlantique (scène
du 2026-10-10), à chaque fois en comparant la capture normale à celle du drapeau
`?debug-clouds-raw` (True Color seule) aux mêmes altitudes :

- **L'océan clair était déclaré « sans observation ».** La disponibilité optique (au-dessous,
  MODIS comble) compare la moyenne de cinq voisins à une fenêtre ; la texture est déclarée sRGB,
  donc le GPU la DÉCODE et le shader lit du linéaire, alors que la fenêtre 0,02 → 0,12 avait été
  pensée en valeurs d'image : elle valait 39 → 97 sur 255, en plein dans l'océan observé. Mesuré
  sur l'image VIIRS servie (moyenne de cinq voisins, comme le shader) : l'absence de donnée tient
  à 0-3 sur 255 (14,2 % du globe), l'océan clair commence vers 24, et entre les deux il n'y a
  presque rien. Sur l'Atlantique de 35° S à 45° N, 17 % de la surface (la plus sombre, hors du
  reflet du Soleil) recevait les cellules MODIS de ~20 km : des plaques marbrées à bords francs, et
  une couture droite le long du reflet. La fenêtre s'écrit désormais en OCTETS sRGB (4 → 20,
  `cloudOpticalAvailability{Low,High}Srgb` dans `config/engine.ts`) et passe par
  `core/srgb.ts` avant d'atteindre le shader ; `core/srgb.test.ts` exige que l'océan le plus sombre
  soit observé et l'absence de donnée non, et rougit avec l'ancienne fenêtre.
- **Le grossissement se lisait mal sur un horizon incliné.** Il prenait la plus courte des deux
  dérivées d'écran de la coordonnée de texel, ce qui ne vaut que si la direction comprimée est
  alignée sur un axe de l'écran. Près d'un horizon incliné de 20°, il lisait 2,4 px par texel là
  où il y en a 4, et la couche restait entière : les bords des nuages y dessinaient la grille en
  escalier (1 587 km). C'est désormais l'inverse de la plus petite valeur SINGULIÈRE de la
  jacobienne (`maxPxPerTexel`, même calcul en GLSL), indépendante de l'orientation de l'écran, ce
  que son test vérifie de 10° à 135°.

Reste, délibérément : un cumulus isolé d'un texel se lit en petit carré vers 3 à 4 px par texel
(4 235 km, avant-plan). C'est la donnée à sa résolution, dans la zone que la règle garde entière ;
une reconstruction plus ronde (B-spline de l'alpha extrait) coûterait seize extractions par
fragment au lieu de quatre.

Ce qui rouvrirait la question : une source de nuages plus fine (les tuiles VIIRS à 250 m du fond
« jour de la scène » en sont une, mais les nuages y sont déjà dans le sol), qui déplacerait le
grossissement auquel la couche s'efface sans changer la règle.

### La température de la mer du jour de la scène (lot 53, pas 2)

La couche « Température de la mer (GHRSST) » montre l'analyse **GHRSST MUR de niveau 4**, servie
par GIBS (`GHRSST_L4_MUR_Sea_Surface_Temperature`), quotidienne depuis le 2002-06-01 (lu dans les
capacités WMTS le 2026-10-16). `core/layerSource.ts::resolveSeaSurfaceTemperatureSources` demande
le jour de la scène, puis recule de trois jours au plus quand l'analyse du jour n'est pas encore
publiée ; une scène future prend la dernière analyse, jamais un jour à venir.

- **Nature `analysis`, catégorie « analysé »** (§ « Modèle temporel ») : ni « observé », ni
  « reconstruit (modèle) », ce que le badge aurait dit faussement dans les deux cas.
- **Le mesh `thermal`, dans le groupe exclusif des températures** (`MainSolarSystemApp.ts`) : une
  seule couche de température à la fois. La terre est transparente dans la source (mesuré sur deux
  tuiles), donc seule la mer est peinte.
- **Mesures qui ont fixé les réglages** (`SEA_SURFACE_TEMPERATURE_SETTINGS`) : l'image entière pèse
  776 610 o à 2 048 px de large (~20 km par pixel ; 2 423 908 o à 4 096), et un jour pas encore
  publié rend une image VIDE de 8 221 o en HTTP 200, d'où le seuil de 50 000 o.
- **La légende est le barème de la NASA, en °C** : `pnpm gibs:colormap` lit désormais TOUTES les
  couches de `core/gibsLegend.ts::GIBS_LEGEND_LAYERS` (seule liste), et l'adresse de chaque palette
  dans les capacités de sa couche, parce que son nom n'est pas celui de la couche
  (`GHRSST_Sea_Surface_Temperature.xml` ; la construire rendait un 404). `colormapBoundsC` lit
  l'unité DÉCLARÉE (K ou °C) et refuse toute autre.

Gardes : `src/core/layerSource.test.ts` (jour, recul, borne basse, scène future),
`src/core/temporal.test.ts` (« analysé », témoin « observé »), `src/core/gibsLegend.test.ts`
(fichier contre liste, unités), `e2e/seaTemperature.spec.ts` (le bon jour demandé, le badge
« analysed », la légende de 0 à 32 °C ; falsifié en déclarant une mesure : « observed »).

## Les préréglages d'affichage (lot 59, 2026-10-19)

Un préréglage règle d'un coup le tableau « Dans la scène » des Réglages (étiquette, objet, orbite
par ligne). C'est une fiche de registre (`src/registry/presets/*.json`, ordre dans `order.json`),
au même contrat que les visites : schéma Zod seul propriétaire (`registry/schema/preset.ts`), JSON
Schema généré (`pnpm schema:generate --only preset`), quatre langues obligatoires, texte allégé à
l'anglais dans le bundle puis réhydraté par langue.

- **Une fiche écrit des écarts, jamais un état complet.** La règle de départ reste
  `ui/defaultDisplay.ts` ; la fonction pure `core/displayPreset.ts::resolvePresetCells` applique,
  dans cet ordre, la règle, l'écart de la catégorie (`kinds`) puis l'écart nommé pour l'objet
  (`bodies`). Une case non nommée garde la règle, donc un corps ajouté au catalogue reçoit le
  comportement du préréglage sans retoucher une fiche. « Par défaut » n'a pas de fiche : c'est la
  règle elle-même.
- **Gardes** : `preset.schema.test.ts` croise les catégories du schéma avec celles que le tableau
  liste (`BODY_GROUPS`) et exige que chaque objet nommé existe au catalogue ; `displayPreset.test.ts`
  couvre la résolution ; `e2e/displayPresets.spec.ts` observe les cases du tableau.
- **`?preset=<id>`** est une OUVERTURE, comme `?tour=` et `?place=` : lue une fois avant que
  l'adresse soit réécrite, jamais réécrite ensuite (`PERMALINK_KEYS` l'efface). Le tableau ne
  persiste rien entre les visites, et le préréglage non plus ; un identifiant inconnu ne change
  rien. Toucher une case après un préréglage affiche « Personnalisé » dans le sélecteur.
- **Hors périmètre au lot 59** (choix de l'utilisateur, 2026-10-19) : les couches (météo de la
  Terre, champ d'astéroïdes et de comètes), le mode et l'échelle. **Les couches sont SUPERSEDED
  par le lot 61 (ci-dessous) ; le mode et l'échelle restent hors périmètre.**

## Un préréglage règle aussi la météo et le champ de petits corps (lot 61, 2026-10-19)

Le lot 59 s'arrêtait au tableau « Dans la scène ». Une fiche de préréglage peut maintenant porter
deux blocs de plus, au même schéma (`registry/schema/preset.ts`, seul propriétaire) :

- **`weather`** : `{ "on": [...], "off": [...] }`, des identifiants de couche météo
  (`PRESET_WEATHER_LAYERS`). **Toute couche non nommée revient à son état de DÉMARRAGE**
  (`WeatherLayerHandle.initial`, qui diffère entre ordinateur et mobile) : choisir un préréglage ne
  dépend pas de celui d'avant, comme une case du tableau revient à la règle. Le schéma refuse une
  couche à la fois allumée et éteinte.
- **`field`** : `{ "neo": false, ... }` sur les quatre catégories du champ
  (`PRESET_FIELD_CATEGORIES`, celles de `SmallBodyCategory`). Une catégorie non nommée reste visible.
  « Classe » et « Vue épurée » l'éteignent en entier.
- **Résolution pure** : `core/displayPreset.ts::resolvePresetWeather` et `resolvePresetField` rendent
  des états ABSOLUS, appliqués par `WeatherLayersApi.apply` et `SmallBodyFiltersPanel.apply`, donc par
  les cases comme un clic (exclusivité des couches incluse). Le sélecteur (`ui/orbitOptions.ts`) ne
  les connaît que par une face étroite, `PresetCompanions`. « Par défaut » remet donc aussi la météo
  et le champ à leur démarrage.
- **« Personnalisé »** : une couche ou une catégorie touchée à la main (`onChange` des deux panneaux)
  y ramène le sélecteur, comme une case du tableau. Poser un préréglage clique ces mêmes cases, mais
  `applyPreset` finit par `setPresetChoice(id)`, qui reprend la main.
- **Le lien partagé suit** : `field=` s'écrit ; contrairement à `layers`, il n'écrit que les catégories
  ÉTEINTES (`-comet,-neo`), parce que le champ démarre entier partout et qu'un lien sans écart reste
  sans paramètre. Même forme de jeton que les couches (`core/viewState.ts`), lu une fois puis oublié
  par l'adresse (`PERMALINK_KEYS`).
- **Nouvelle fiche** : « Météo de la Terre » (`earth-weather` : nuages, précipitations, température).
- **Gardes** : `e2e/displayPresets.spec.ts` confronte les identifiants des fiches aux cases du panneau
  (`data-layer`, `data-category`) et observe l'effet des préréglages, le retour au démarrage et
  « Personnalisé » (falsifié en retirant l'écoute des couches) ; `e2e/sharedViewState.spec.ts` le
  champ dans le lien ; `displayPreset.test.ts` la résolution.
- **Reste hors périmètre** : le mode (Educ ou Explo) et l'échelle. Les visites restaurent le mode
  qu'elles ont trouvé en partant (`tourPlayer.finish()`), donc un préréglage qui l'imposerait devrait
  d'abord dire comment il s'articule avec elles.

## Un lien partagé redonne la même image (lot 60, 2026-10-19)

Le permalien portait le corps, la date, le mode et, sur demande, la caméra. Il ne portait pas ce
qui change l'IMAGE : qui est nommé, dessiné, tracé dans le tableau « Dans la scène », et quelles
couches météo sont allumées. Le bouton Partager les écrit désormais (`ui/share.ts` passe un état
partagé à `PermalinkController.sync`), et l'ouverture du lien les rejoue.

- **`scene`** : les cases du tableau qui diffèrent de la règle de départ, en écarts
  (`l-venus,b+io,o+europa` : colonne l étiquette, b objet, o orbite ; + allumé, - éteint). En
  écarts, parce que cette règle ne dépend pas de l'appareil, qu'un lien reste court et qu'un
  corps ajouté demain garde son défaut. Absent tant que rien n'a changé.
- **`layers`** : l'état ABSOLU de chaque couche (`+clouds,-precip,…`), et non un écart au
  démarrage : les nuages sont allumés sur ordinateur et éteints sur mobile
  (`WeatherLayerHandle.initial`), donc un écart ne redonnerait pas la même image d'un appareil à
  l'autre.
- **Codec pur** : `core/viewState.ts` (jetons validés un à un, jeton invalide écarté sans rien
  inventer, valeur de plus de 4 000 caractères ignorée). Application : `SceneTableHandle.apply`
  (`ui/orbitOptions.ts`, nom ou colonne inconnus ignorés, sélecteur de préréglage sur
  « Personnalisé ») et `WeatherLayersApi.apply` (par les cases, extinctions d'abord, sans ouvrir
  le panneau).
- **Une ouverture, pas un état** : comme `?tour=` et `?preset=`, ces deux paramètres sont lus une
  fois et l'adresse qui suit les oublie (`PERMALINK_KEYS`). Le préréglage s'applique d'abord (c'est
  une base), l'état partagé par-dessus.
- **Ce que le lien NE porte PAS, délibérément** : la langue (un lien n'a pas à imposer la sienne ;
  le chemin `/fr/` le fait déjà quand c'est voulu), la vitesse du temps, les réglages de rendu
  (qualité, exposition, daltonien, unités, qui sont des préférences de l'appareil), et le champ
  d'astéroïdes (SUPERSEDED au lot 61, qui l'écrit en `field`). Et surtout : le lien redonne la même image AVEC L'APPLICATION ET LES DONNÉES
  D'AUJOURD'HUI. Il ne fige ni la version du code ni les sources (choix de l'utilisateur,
  2026-10-19 : le lien complet, sans builds archivés ni fiche de provenance).
- **Gardes** : `core/viewState.test.ts` (aller-retour, ordre stable, jetons invalides, plafond),
  `e2e/sharedViewState.spec.ts` (le bouton écrit les écarts, le lien les rallume, un jeton inconnu
  ne casse rien ; falsifié en retirant l'application du tableau).

## Quel palier de texture, à quelle distance (2026-10-25)

Un palier de largeur W montre au plus W / pi pixels en travers du disque d'un corps ; au-delà, ses
octets sont téléchargés, décodés et téléversés pour rien. Le palier suit donc la TAILLE du disque à
l'écran : `core/textureLod.ts` ramène la distance en rayons à celle qui, au champ de référence de
65 degrés, donnerait le même disque (le zoom optique rétrécit le champ et grossit le disque sans
bouger la caméra), et la table de `config/engine.ts` (8k sous 2,5 rayons, 4k sous 5, 2k sous 10,
1k au-delà) en est lue. Elle était à 10, 20, 40 et 80 : une visite de la Terre chargeait le 8k pour
un disque de 170 pixels.

- **Mesuré** (build par défaut, `?body=earth&mode=explo`, 1280 x 800) : textures de 36,3 Mo à
  12,2 Mo ; à l'arrivée (7 rayons) la sonde `?debug-surface` lit « texture 2048 px, agrandissement
  0,39 px/texel », donc un texel de la 2k couvre moins d'un demi-pixel.
- **Marge** : un quart sur 800 pixels de haut à densité 2 ; à peine tenue sur 1 080 pixels à densité 2
  (4 % sous le besoin). Le relief garde la distance géométrique, pas celle-ci.
- **Gardes** : `core/textureLod.test.ts`, dont deux sur la table (un palier ne manque pas de
  texels à son bord proche, et n'est pas chargé pour un disque que le palier plus grossier couvre
  avec quatre fois de marge ; falsifiées avec l'ancienne table).

## Le repère d'une plongée (GAL-IMMERSION-002)

Une plongée sur un lieu nommé (`ui/placeDive`, au clic sur un nom du gazetteer ou à une étape `diveTo` d'une visite) pose le repère existant `ui/formationMarker` (anneau et nom), au lieu d'un second système de repères : le lieu est celui de la plongée (`surfacePointToWorld`, la chaîne qui oriente la texture et les noms), jamais un objet physique. C'est une couche DOM d'instrument, sans mesh.

- **Projection** : abonnée à la boucle de rendu (`AnimationSystem.onFrame`, après la mise à jour des positions et de la caméra). Dans sa propre `requestAnimationFrame` elle avait une image de retard sur un corps qui avance de 30 km/s : plusieurs degrés de latitude à 170 km d'altitude (mesuré).
- **Cycle de vie** : un seul repère ; remplacé par un autre lieu ; retiré au premier geste sur la caméra, sur Échap, au changement de cible (autre corps, vue globale, fin de visite), après 90 s ; masqué quand le lieu est derrière le limbe ou hors de l'image. Rien ne reste dans le DOM ni dans la boucle.
- **Lieu au centre** : `CameraSystem.holdLevelView` suspend le relevé de la visée vers l'horizon (`_tiltTowardsHorizon`) pendant une plongée ; à 150 km d'altitude ce relevé rejetait le lieu sous le bord de l'écran (la visite Apollo 11 ne montrait pas Statio). Le premier geste le rend en 0,6 s.
- **Téléphone, visite** : la sélection d'un corps par une visite replie la fiche du corps sur ≤ 640 px (`ui/tourPlayer`) ; le corps reste sélectionné, le bouton ⓘ la rouvre, les crédits d'imagerie ne bougent pas.
- Gardes : `e2e/diveMarker.spec.ts`, `e2e/tourPlayer.spec.ts` (« folds the body card »), toutes deux falsifiées.

## La phase de rotation des corps à modèle IAU (GAL-IMMERSION-001)

La rotation propre d'un corps est posée par `CelestialObject.setSurfaceRotation`. Deux voies seulement :

- **Terre** : le temps sidéral (`OrbitalMechanics.syncEarthSurfaceRotation`).
- **Corps de `config/datedRotation.ts`** (Lune, Mars) : le méridien origine du modèle IAU, calculé par `EphemerisService.getPrimeMeridianDirection` (`RotationAxis` d'astronomy-engine : α0, δ0, W, libration lunaire comprise) puis `core/bodyRotation.primeMeridianEquatorial`, à chaque image (`OrbitalMechanics.syncDatedSurfaceRotations`).

Tout autre corps n'intègre que `rotationSpeed · Δt` : bon rythme, phase arbitraire, donc longitudes de lieux non fiables. Ouvrir un corps = l'ajouter à la liste après un témoin de longitude de sa carte (`textureOrientation.test.ts`). Un corps en rotation rétrograde (main gauche autour du pôle IAU) est refusé par `getPrimeMeridianDirection`.

Conventions : date UTC passée à astronomy-engine avec la convention d'échelle de temps de `core/timeScale` ; longitude Est positive, 0 au centre de la carte ; repère de la scène = écliptique J2000 (`frames.ts`) ; le point subsolaire se mesure en repère local du maillage de surface (`worldPointToGeographic`).

Mesure : `node scripts/measure-surface-light.mjs --origin <url>` (hors `verify`) compare la sonde `?debug-light` (`ui/lightProbe.ts`, scène réelle) à une référence indépendante (rotations IAU `Rz·Rx·Rz`, ou `Horizon` pour la Terre). Mesuré le 2026-11-19 (PC, rendu GPU) : avant correction, Lune et Mars avaient un point subsolaire faux de 15,4° (Apollo 11), 63,6°, 107,6°… selon la date ; après, 0,00° en Exploration. En mode Éducatif la distance Soleil compressée fait diverger la direction du Soleil de ≤ 2,6° (Lune) et la face tournée vers la Terre de ≤ 4,2° (Mars) : contrat du mode, non corrigé. La régression est `src/core/datedSurfaceRotation.test.ts` (falsifiée : liste vide, 6 tests rouges).

## L'éclairage de lecture : une aide visuelle, pas de la lumière (GAL-IMMERSION-003A)

Réglage « Reading light » (Réglages, onglet Image), éteint par défaut et jamais mémorisé. Il relève la luminance MINIMALE de la surface pour lire un relief que le Soleil n'éclaire pas ; il ne simule aucune lumière.

- **Mécanisme** (`config/readingLight.ts`) : juste avant `opaque_fragment`, `outgoingLight = max(outgoingLight, √albédo × plancher × forme)`. Un `max`, donc un pixel déjà plus clair n'est pas modifié et, à 0, le rendu est celui du mode naturel. La racine relève les albédos faibles (la Lune) sans effacer la texture. La forme est un éclairage frontal fixe dans le repère de la caméra.
- **Périmètre** : le patch est posé par `createSurfaceMaterial` (sphère de base ET carreaux streamés, un seul uniforme `READING_LIGHT` partagé : l'allumer ne recompile rien). Le Soleil, la Terre (corps à lumières nocturnes), les nuages, atmosphères, anneaux, étoiles et repères n'en portent pas. `CelestialObject.carriesReadingLight()` le dit ; l'indicateur distingue « lumière non naturelle » de « sans effet sur ce corps ».
- **Intact** : date, position du Soleil, rotation, hauteur solaire, terminateur, éclipses, exposition globale. Le plancher est un second terme appliqué après eux.
- **Gardes** : `config/readingLight.test.ts`, `e2e/readingLight.spec.ts`, `e2e/device-readingLight.spec.ts` (Pixel 7 et iPhone 15 émulés, hors `verify`).

## Les étoiles voisines (GAL-UNIVERSE-001, 2026-11-22)

Couche optionnelle (case « Étoiles voisines », Réglages, scène), éteinte par défaut et jamais
mémorisée : les étoiles à 5 parsecs ou moins, chacune avec sa distance réelle. **61 étoiles, 48
repères** : treize systèmes à deux composantes (séparation sous 60″ : Sirius A et B, α Cen A et B,
61 Cyg A et B…) se partagent un repère, car un repère fait 9 pixels ; la fiche liste les composantes.
La documentation, la fiche et les tests disent « étoiles » ou « repères » selon ce qu'ils comptent,
jamais l'un pour l'autre (`core/neighbours.test.ts`). Comme les autres
couches du ciel, un repère est une DIRECTION à l'infini (carré creux de 11 px, profondeur épinglée
au plan lointain comme `ExoplanetHosts`) ; **la distance n'est ni dessinée ni utilisée pour placer
quoi que ce soit**. À 4,25 années-lumière, Proxima serait à 9,4 millions d'unités de scène (1 UA =
35 unités en Exploration), hors de portée de la caméra du Système solaire : l'invariant du produit
(aucune taille ni position de scène inventée) interdit de la mettre « à portée » par une échelle
déformée. La distance est dite par la fiche et par le nom du repère (« Proxima Centauri · 4,2 al »).
La scène stellaire (origine et échelles propres) est livrée par GAL-UNIVERSE-002 : voir
§ « Le voisinage solaire en 3D ». SUPERSEDED 2026-11-22 : « la tranche suivante, pas celle-ci ».

**Les données** (`pnpm neighbours:generate`, `scripts/generate-neighbours.mjs`, 7,9 ko). Les 61
étoiles que HYG v4.4 place à 5 pc ou moins, avec la distance et le mouvement de Gaia DR3 (archive
de l'ESA, service TAP) quand la contrepartie est la MÊME étoile et que sa mesure est sûre : cône de
0,1° autour de la position HYG propagée à 2016, parallaxe cohérente à 20 % avec HYG, mouvement
propre cohérent (10 % du mouvement, au moins 250 mas/an), éclat cohérent (|G − V| ≤ 4), puis
parallaxe à plus de 20 sigmas et RUWE inférieur à 1,4. Les composantes d'un système sont attribuées
dans l'ordre d'éclat (la plus brillante de HYG prend la source Gaia la plus brillante) et une
source n'est jamais adoptée deux fois. Sinon la ligne reste celle de HYG, et la ligne le dit
(`origin`, plus le `source_id` de Gaia) ; une distance de HYG n'a **pas d'incertitude publiée** et la
fiche ne l'invente pas. Mesuré le 2026-11-22 : 35 étoiles par Gaia, 26 par HYG
(aucune contrepartie Gaia sûre pour α Cen A et B ni pour Procyon, trop brillantes ; RUWE de 2,4
à 10,5 pour Sirius et Gliese 65 A et B, doubles trop serrées pour une astrométrie fiable ; Keid,
RUWE 1,9 ; Kruger 60 et Ross 614 n'ont dans Gaia DR3 qu'une solution à deux paramètres, SANS
parallaxe, vérifié le 2026-11-22 par une requête sans filtre de parallaxe).

**Audit des associations (GAL-UNIVERSE-001-QUAL, 2026-11-22), et ce qu'il a corrigé.** Les 35
associations retenues ont été confrontées à l'archive : aucun identifiant adopté deux fois, parallaxes
à moins de 3 % de HYG (GJ 1061 : 16,8 %, HYG a tort, la NASA donne aussi 3,67 pc), mouvements
propres concordants. Trois défauts RÉELS de la première version ont été trouvés et corrigés :
(1) **A et B permutés** pour 61 Cyg, Struve 2398 et Groombridge 34 (la parallaxe seule ne distingue pas
deux composantes à 0,0001 pc : la source la plus proche en parallaxe n'était pas la bonne) ; (2) une
composante faible adoptée pour Keid ; (3) **GJ 3618 manquée** : sa contrepartie (parallaxe 207 mas,
mouvement 346 / 1611 mas/an) était à 0,3° du cône de 0,02°, les positions des étoiles de Gliese
seules étant décalées de plus d'une minute d'arc. Les témoins sont dans
`src/config/neighbourMatching.test.ts`, falsifiés contre l'ancien fichier. Les résidus de position
HYG → Gaia vont de 0,02″ à 61″ sur ces étoiles (positions de Gliese imprécises) : la position
livrée pour une étoile de Gaia est celle de Gaia, jamais celle de HYG.

**Deux défauts de HYG, mesurés, qui justifient la seconde source.** (1) Son mouvement propre est
plafonné à 9 999,99 mas/an : l'étoile de Barnard, à 10 362,39 mas/an dans Gaia, y est à 9 999,99 ;
le générateur refuse une ligne plafonnée sans contrepartie Gaia, et un test vérifie que Barnard
vient de Gaia. (2) Ses parallaxes d'Hipparcos sont plus anciennes : Proxima à 1,2959 pc dans HYG,
1,30197 pc dans Gaia DR3 (parallaxe 768,07 ± 0,05 mas). Le catalogue du ciel déjà livré
(`stars.json`, magnitude ≤ 6,5, qui ne contient ni Proxima ni Barnard) garde ses valeurs HYG ;
elles ne servent qu'à dessiner des étoiles. **Constaté, non corrigé ici** : `exoplanets.json` donne
la position des hôtes à l'époque J2016 de la NASA, que `ExoplanetHosts` traite comme J2000 (écart
d'environ 1′ pour Proxima, 3′ pour Barnard).

**La position.** Gaia date ses positions de J2016,0 ; `core/starCatalogue` part de J2000,0 : la
position Gaia est ramenée à J2000,0 par le mouvement propre publié (rectiligne, exact à mieux que
le milliarcseconde sur 16 ans). Le repère suit le mouvement propre jusqu'à la date de la scène
(`NeighbourMarkers.setYears`, toutes les 500 ms au plus) : Proxima se déplace d'environ 100″
depuis J2000, Barnard de plus de 4′. La distance est 1/parallaxe SANS correction de point zéro
(−0,017 mas pour Gaia DR3 : 0,002 % à 768 mas, sous l'incertitude affichée).

**La fiche** (`ui/neighbourCard`, morceau à part, phrases `nb.*` dans `dict-card-*`). Distance en
années-lumière avec son incertitude quand la source en publie une (le nombre de chiffres s'arrête
où l'incertitude commence), en unités astronomiques (1 pc = 648 000/π UA, définition de l'UAI), « si
la Terre était à 1 cm du Soleil » (Proxima à 2,69 km : le seul rapprochement d'échelle qui ne
déforme rien), temps de trajet de la lumière, mouvement propre total, vitesse radiale avec son sens,
type spectral, magnitude V, position J2000 ; les composantes d'un système indiscernable (séparation
sous 60″ : Sirius A et B, α Cen A et B ; Proxima, à plus de 2° de α Cen, est un autre repère) sont
listées ensemble. La provenance est dite sur la fiche, avec le remerciement exigé par l'ESA verbatim
pour une étoile mesurée par Gaia (aussi dans l'aide et `THIRD_PARTY_NOTICES.md`). La recherche
(champ dans les Réglages sous la case, comme les autres fiches du ciel) retrouve un nom, une
désignation de Gliese ou d'Hipparcos et les alias usuels (« Alpha Centauri », « Epsilon Eridani »).
Retrouver le Système solaire : la scène n'a jamais quitté le corps suivi ; Échap ferme la fiche, et la
fiche centre l'étoile par `ui/cardCentering` comme celles du ciel profond et des exoplanètes.

**Tenu par** `core/neighbours.test.ts` (18 tests : en-tête, tri, provenance et incertitudes,
Barnard hors plafond, distances et UA, 61 étoiles / 48 repères, regroupement falsifié, alias,
mouvement propre), `src/config/neighbourMatching.test.ts` (15 tests : critères d'association, retour
de J2016 à J2000, permutations A/B) et `e2e/neighbourStars.spec.ts` (bureau et téléphone : couche
éteinte sans recherche ni requête, un VRAI clic ou tap sur le repère lu d'après son nom, Proxima avec
sa distance Gaia et le remerciement, α Cen par HYG sans incertitude, trois clics rapides sur la
case avant l'arrivée du fichier, une seule lecture du fichier, quatre langues, changement de langue
couche allumée, axe, aucun débordement). **Défaut préexistant trouvé par le test** : `.exo-search { display: grid }`
l'emportait sur l'attribut `hidden`, donc le champ de recherche des exoplanètes et du ciel profond
restait affiché une fois la couche décochée ; `.exo-search[hidden]` le corrige pour les trois.

**Un défaut partagé, trouvé par le vrai clic.** `ui/skyLabels` mesurait la largeur d'un nom encore en
`display: none` (0) et gardait pour toujours le repli « 9 px par lettre » : « Proxima Centauri · 4,2 al »
était estimé à 225 px pour 177 réels, donc centré 24 px à côté de son repère. Le nom est désormais
affiché avant d'être mesuré (valable pour les constellations, le ciel profond et les météores). Un
clic sur le repère lu d'après son nom ratait avant, passe après (bureau et tactile).

**Limites.** Aucune mesure sur appareil réel. Le champ de recherche vit dans les Réglages, que
l'ouverture d'une fiche referme (une seule surface contextuelle) : pour chercher une seconde étoile
on rouvre les Réglages, comme pour les autres fiches du ciel ; un champ dans la fiche serait plus direct. Les étoiles
sans Gaia (Alpha Centauri : 4,32 al dans HYG) n'ont pas d'incertitude et peuvent différer de
publications plus récentes ; un `--check` du générateur dira quand le fichier dérive.

**Gaia suspendu (GAL-RIGHTS-SAFEGUARD-001, 2026-11-27).** Le fichier ne contient plus que HYG v4.4
(CC BY-SA 4.0) : les valeurs de Gaia DR3 (CC BY-NC 3.0 IGO) ne se partagent pas sous la licence de HYG,
et l'usage non commercial du site est soumis à l'ESA. Interrupteur unique `GAIA_ENABLED` dans
`scripts/generate-neighbours.mjs` (faux) ; `source.gaia` vaut null, chaque ligne `origin: 'hyg-v44'`.
Les tests propres à Gaia sont en attente (`skipIf(!GAIA_ENABLED)`) et repassent tels quels avec
l'interrupteur vrai et le fichier de Gaia (mesuré : 82 tests verts). Ce que HYG seul change, mesuré :
Proxima à 1,2959 pc au lieu de 1,302 et sans incertitude publiée ; GJ 1061 à 4,29 pc au lieu de 3,67
(parallaxe ancienne de Gliese, écart à l'archive des exoplanètes nommé dans `stellarVisit.test.ts`) ;
49 repères au lieu de 48 ; Barnard GARDÉE (liens et visite), son mouvement plafonné par HYG à
9 999,99 mas/an déclaré borne inférieure (`source.neighbours.pmCapMasPerYear`), soit 10,03″/an au lieu
de 10,39 (écart de position inférieur à 10″ en 2026, de 0,6° à 6 000 ans dans la visite). Le chemin
du fichier ne change pas.

## Le voisinage solaire en 3D (GAL-UNIVERSE-002, 2026-11-22)

Une vue À PART de la scène solaire : les 48 repères (61 étoiles) du voisinage à 5 parsecs, à leurs
positions relatives réelles, autour du Soleil. Entrée par le bouton « Voisinage solaire en 3D » des
Réglages (section « scène », indépendant de la couche des étoiles voisines) ou par le bouton « Voir
dans le voisinage solaire » de la fiche d'une étoile (la vue s'ouvre avec cette étoile choisie).

**Une scène, un renderer, une boucle.** `components/stellar/NeighbourhoodScene` est une `THREE.Scene`
à part avec sa propre caméra, rendue par le renderer de l'application : `AnimationSystem` reçoit un
point d'accroche, `setRenderOverride(fn)`. Tant qu'il est posé, la boucle (la même, `setAnimationLoop`
posé une fois) appelle `fn` au lieu de rendre la scène solaire, et passe `delta = 0` à la mise à jour :
la simulation est FIGÉE, donc la date de la scène ne dérive pas (test navigateur : 6 s passées dans la
vue, écart de date au retour sous 4 s, alors que sans gel il dépasserait 6 s) et l'horloge se réancre à la reprise par le mécanisme de la pause
(`OrbitalMechanics.update`, `_prevPaused`). Aucun second moteur, aucun second contexte WebGL.
`AnimationSystem.test.ts` prouve : une seule boucle, un seul rendu par image, delta nul, reprise.
Le chunk `stellarView` (17 ko, plus 3,5 ko de CSS) est importé par `ui/skyLayerToggles` au premier
clic ; **le démarrage ne grossit que de 906 octets** (le bouton, une clé de langue ; marge de budget
26 973 o) et le fichier `neighbours.json` n'est demandé qu'alors (mesuré par un test).

**Le contrat de coordonnées (`core/stellarSpace.ts`, pur, 17 tests).**
- **1 unité = 1 parsec**, le Soleil à l'origine, et rien d'autre : aucun facteur de la scène solaire
  (`ScaleService`, 1 UA = 35 unités) n'intervient, aucune compression de distance.
- Les positions publiées sont équatoriales ICRS/J2000 (α, δ, distance) ; elles sont tournées dans le
  repère GALACTIQUE (IAU 1958, matrice d'Hipparcos de `core/galactic.ts`) : x vers le centre galactique,
  y dans le sens de la rotation, z vers le pôle galactique nord. Le plan galactique est horizontal.
  Pour Three.js (Y en haut, repère direct) : X = x, Y = z, Z = −y (déterminant +1, testé).
- Le mouvement est RECTILIGNE UNIFORME : position J2000 + vitesse × durée, la vitesse venant du mouvement
  propre (mas/an, α déjà × cos δ), de la distance et de la vitesse radiale publiées. **Sans vitesse
  radiale publiée (HYG seul), la composante le long de la ligne de visée est nulle** et la fiche le dit
  quand on déplace le temps (`st.noRadial`) ; les incertitudes de distance de Gaia sont conservées, celles
  de HYG ne sont pas inventées (« non publiée »).
- **Fenêtre de temps bornée à ±10 000 ans** (`STELLAR_MOTION_LIMIT_YEARS`, curseur de la vue et borne
  du calcul) : Barnard, la plus rapide (~90 km/s tangentiels et −110 km/s radiaux, soit ~142 km/s),
  parcourt environ 1,5 pc en 10 000 ans, un tiers du volume. Au-delà, le potentiel galactique, les
  orbites des doubles et surtout les vitesses radiales manquantes dominent : ce serait un tracé, pas une
  position. La vue donne l'année absolue et rappelle la limite. Le curseur compte des années
  depuis la date de la scène, la limite est comptée depuis J2000 : `motionWindow` (`core/stellarSpace.ts`) borne le curseur
  pour que curseur, année affichée et calcul décrivent le même instant (une scène de 2026 s'arrête à +9 900 ans, année 11 927,
  au lieu d'afficher 12 026 pour un calcul resté à 12 000 ; qualifié 2026-11-22).

**Garanties d'exactitude, tenues par des tests.** (1) Chaque étoile est à sa distance publiée du Soleil
(norme de ses trois coordonnées, à 1e-9 pc près) ; (2) **la direction (l, b) de Proxima et de Barnard à
J2016,0 est celle que l'archive Gaia calcule elle-même, à 0,002°** (témoin indépendant : colonnes `l`, `b`
de `gaiadr3.gaia_source`, lues le 2026-11-22) ; (3) le pôle galactique nord de l'IAU tombe sur +z ; (4) la
vitesse spatiale retrouvée par différence de positions est tangentielle 4,74047·μ·d et radiale publiées,
à 2e-4 (constante arrondie) ; (5) Proxima à 4,2465 al, Alpha Centauri à 4,32, Barnard à 5,963 ; (6) de
bout en bout, dans le navigateur, la norme des trois coordonnées affichées pour Proxima est 1,30 pc.
La matrice d'Hipparcos est donnée à 10 décimales : orthonormale à 1e-10, pas à 1e-12.

**Ce qui est SYMBOLIQUE, et dit comme tel** (`st.symbolic`, affiché dans la vue) : les étoiles sont des
points lumineux de taille ÉCRAN constante (10 px), jamais des sphères ni des rayons ; leur couleur suit le
type spectral (indicative) ; les cercles du plan galactique (un par parsec, étiquetés en pc et en al), le
trait de chaque étoile vers ce plan (lecture de la hauteur), le trait Soleil-étoile choisie et l'axe vers
le centre galactique (une DIRECTION : la Galaxie n'est pas à l'échelle) sont des repères d'instrument. Ce
qui est mesuré : les trois coordonnées, la distance, le mouvement.

**Le parcours.** La vue prend tout l'écran : les éléments de la scène solaire (barres d'outils, surfaces,
noms des couches) reçoivent `data-stellar-hidden` et `inert`, et la vue les rétablit à la fermeture, sans
jamais les retirer du DOM : leur état est celui qu'on retrouve. Les contrôles (rotation, déplacement, zoom,
`OrbitControls`) sont sur une SURFACE posée au-dessus du canevas : les écouteurs de la scène solaire
(sélecteur de corps, fiches du ciel) sont sur le canevas et ne reçoivent rien. Un clic ou un tap choisit
l'étoile la plus proche dans 22 px (à égalité de proximité visuelle, la liste offre les voisines : α Cen est
à 0,055 pc, soit 0,18 al, de Proxima) ; la fiche donne distance publiée (± si Gaia), distance à la date, position x, y, z,
type spectral, magnitude, provenance. **Retour** : bouton « Retour au Système solaire » ou Échap ; la
vue retire son rendu EN PREMIER (la boucle reprend la scène solaire), libère sa scène (géométries,
matériaux : testé), ses contrôles, son DOM, puis le focus revient au bouton des Réglages qui y menait.
Sur téléphone, un volet bas porte la fiche, la liste et le temps, et le cadrage (`setViewOffset`, comme
`core/skyCentering` pour les fiches du ciel) place le Soleil au milieu de la zone libre.

**Accessibilité.** Clavier complet : flèches (tourner), + et − (zoom), Origine (recentrer), Échap (retour),
Tab vers la liste des étoiles (des boutons, `aria-pressed`) qui donne le même accès que le clic ; le texte
de la scène (noms 2D) est `aria-hidden`, l'information est dans la liste et la fiche ; `prefers-reduced-motion` :
pas d'amortissement des contrôles ; annonces par l'`aria-live` unique (ouverture, étoile choisie, retour) ;
axe sans violation sur la vue.

**Restauration du DOM et vol de caméra en cours (qualifié 2026-11-22).** Chaque élément masqué mémorise son état `inert`
initial (`ui/stellarMask.ts`) et le retrouve à la fermeture : un élément déjà inerte le reste, les autres redeviennent
interactifs (tests unitaire et navigateur). Les noms 2D se disputent la place par priorité (Soleil, axe, puis étoiles de la plus proche à la plus lointaine, puis
cercles d'échelle) : un repère d'échelle ne masque jamais un nom d'étoile (la campagne complète a montré le contraire sur
polices larges de Linux : « 2 pc · 6,5 al » cachait « Proxima Centauri »).
Ouvrir la vue PENDANT un vol de la caméra solaire : le tween appartient à
`CameraSystem` et avance à l'horloge murale (`tweenGroup.update(performance.now())`), la vue n'y touche pas. Le test navigateur
(`stellarView.spec.ts`, mouvement réel, ouverture constatée `data-scene-moving="1"`) montre que le vol se termine derrière la
vue, que le corps choisi est conservé et qu'au retour la scène est calme et répond à un glissement : aucun défaut reproduit,
`AnimationSystem` inchangé.

**Défauts trouvés par les tests navigateur, corrigés.** La surface plein écran passait AU-DESSUS du bouton
« Retour » (empilement : `z-index` explicites) ; le focus se lisait après la fermeture des Réglages donc
n'était pas rendu ; la liste tombait à 0 px dans le volet du téléphone (`flex-shrink`) ; le volet masquait le
Soleil (cadrage de la zone libre).

**Limites.** 61 étoiles (celles du catalogue à 5 pc : pas de nouveau catalogue) ; pas de vol animé entre la
scène solaire et la vue (SUPERSEDED 2026-11-23 : un recul expliqué, voir § « Le changement d'échelle ») ; pas de WebXR (la vue refuse de s'ouvrir en session VR) ;
pas de lien profond (`?view=`, SUPERSEDED 2026-11-23 : voir § « L'adresse d'une observation du voisinage solaire ») ; aucune mesure sur appareil réel ; le choix d'une étoile très proche d'une
autre peut demander la liste ; les positions du futur lointain des étoiles sans vitesse radiale sont
latérales seulement. Repli si WebGL ne répond pas : un contexte perdu ne laisse pas la vue s'ouvrir,
l'annonce `st.unavailable` le dit, et la fiche texte de chaque étoile (couche « Étoiles voisines »)
donne les distances sans la scène. (Si WebGL est absent dès le départ, l'application elle-même ne démarre pas.)

### Le changement d'échelle entre le Système solaire et le voisinage (GAL-UNIVERSE-003, 2026-11-23)

SUPERSEDED 2026-11-23 : « pas de vol animé entre la scène solaire et la vue (une bascule, pas un voyage) » (limite de
GAL-UNIVERSE-002 ci-dessus). L'ouverture de la vue est maintenant un RECUL de la caméra de 2,6 s, expliqué, et
interruptible. Ce n'est toujours PAS un voyage.

**Contrat scientifique (`core/scaleTransition.ts`, pur, testé).**
- **Un seul repère métrique.** Le Soleil est l'origine des deux scènes. La transition vit entièrement dans la scène stellaire
  (galactique, 1 unité = 1 parsec) : la distance de la caméra au Soleil passe de **70 UA** (`START_DISTANCE_AU`,
  environ 3,4e-4 pc) à la vue d'ensemble (`2,1 × l'étoile la plus lointaine`, ~10 pc), soit plus de quatre ordres de grandeur. La
  scène SOLAIRE n'est jamais interpolée avec la scène stellaire : elles ne partagent ni unité ni contenu, et on ne les mélange pas.
- **Progression géométrique** : `distance = début × (fin / début)^ease(p)`, `ease` cubique (départ et arrivée adoucis). Même
  rapport de distances à chaque instant : c'est ce qui rend lisibles quatre ordres et demi de grandeur. Extrémités EXACTES (testé).
- **Chaque image dit son échelle** : la largeur du champ de vue à la distance du Soleil, `2 d tan(fov / 2) × aspect`, lue en UA
  sous 0,05 pc puis en années-lumière (avec les parsecs), à chaque image (réécrite au plus dix fois par seconde, et seulement si
  le texte change). 1 pc = 648 000 / π UA = 206 264,8 UA (définition exacte de l'IAU), 1 UA = 149 597 870,7 km (IAU 2012).
- **Aucune vitesse de voyage** n'est affichée ni supposée : la vue le dit (`st.stageNote` : « un changement d'échelle, pas un
  voyage : le Soleil reste au centre et seul le champ s'élargit »). La durée de 2,6 s est un choix de lisibilité, pas une donnée.
- **Le pont avec le Système solaire** : des cercles d'1, 10, 100… 100 000 UA (`ECLIPTIC_RINGS_AU`) dans le plan de
  l'ÉCLIPTIQUE, c'est-à-dire des repères d'instrument (pas des orbites), orientés par la rotation réelle
  `solarSceneToStellar` (`core/stellarSpace.ts`) : le plan des planètes est incliné de **60,2°** sur le plan galactique
  (testé), le pôle nord écliptique tombe à l ≈ 96,38°, b ≈ +29,81° (valeur publiée), et la direction du centre galactique sur +X.
- **Le regard est gardé** (`homeDirection`) : le CAP du regard de la caméra solaire (azimut autour de l'axe galactique) donne le
  côté du ciel par lequel on arrive. L'élévation reste celle d'ouverture (un regard rasant le plan galactique rendrait les cercles
  illisibles) et le roulis n'est pas conservé : le haut de l'écran est le nord galactique. Dit ici, pas affiché.
- **Priorité des noms** (`core/stellarLabels.ts`, testé) : Soleil, axe, puis les étoiles de la plus proche à la plus lointaine,
  puis les cercles de parsecs, puis ceux d'UA. Un repère ne masque jamais un nom d'étoile (défaut vu sur les polices larges de
  Linux en CI de GAL-UNIVERSE-002).

**Architecture.** Aucune boucle, aucun renderer, aucune scène de plus : la transition est un état local de
`ui/stellarView.ts` (`transition: { t0 }`), avancé dans le MÊME rendu de remplacement (`AnimationSystem.setRenderOverride`) à
l'horloge murale (`performance.now`, comme les tweens de la caméra solaire). Elle est donc supprimée avec le rendu à la
fermeture : aucun minuteur à défaire, aucune ressource à libérer en plus (les six cercles d'UA sont des géométries de la scène,
libérées avec elle, testé). Pendant la transition : contrôles désactivés, `minDistance` abaissée, plans de découpe suivant
la distance (`fitClipping` : à 70 UA le plan proche de la vue d'ensemble, 0,02 pc, couperait le Soleil).
**Interruptions** : « Passer la transition » (`#stellar-skip`), un geste sur la scène, la molette ou une touche la terminent
(arrivée exacte, sans autre effet : le geste n'est pas rejoué, il ne choisit pas une étoile) ; « Retour » et Échap ferment la
vue sur-le-champ, transition en cours ; le focus d'un bouton qui disparaît revient à « Retour ». **Mouvement réduit** :
arrivée directe, sans animation (le champ affiché dit la même chose). Le retour au Système solaire n'est pas animé : « revenir
immédiatement » prime.
**Contexte solaire** : la transition ne touche pas à la scène solaire (corps suivi, date, caméra, préférences : aucune écriture) ;
`gaze` n'est qu'une LECTURE du regard de la caméra à l'ouverture. L'étoile choisie (entrée par sa fiche) est choisie dès
l'ouverture et gardée.
**Coût** : le démarrage ne grossit que de 118 octets (la lecture du regard), le morceau `stellarView` passe de 17,7 à 20,9 ko
(3 ko de CSS à part), `neighbours.json` reste demandé à la première ouverture. GPU : six cercles de 160 sommets (≈ 11 Ko) et un
matériau de plus, aucune texture ; mémoire GPU réelle NON mesurée.
**Limites** : retour non animé ; l'azimut seul du regard est gardé ; la direction du regard est celle de la caméra, pas celle
d'un corps ; les cercles d'UA sont dans l'écliptique J2000 ; aucune mesure sur appareil réel.


### Combler les coins noirs de fauchée des nuages (GAL-CLOUD-VISUAL-001, 2026-11-23)

**Le défaut, reproduit dans le produit.** Le 2026-11-23, la Terre à la date courante montrait des FENTES rectilignes sans nuage,
verticales, qui coupaient le champ nuageux sur plusieurs milliers de kilomètres (Pacifique, Caraïbes, Amazonie) et s'arrêtaient net
sur le bord des nuages. Elles correspondent une à une aux coins noirs de la source.
- **Pourquoi la source est MODIS ce jour-là.** La chaîne est VIIRS puis MODIS Terra puis MODIS Aqua (`resolveCloudSources`), et la
  première image non vide gagne. Lu sur GIBS le 2026-11-23 : VIIRS SNPP rend une image noire de 3 356 o (à 1 024 x 512) à partir du
  2026-11-03 (80 859 o le 2026-11-02, image partielle, contre 151 516 o le 2026-11-01), alors que MODIS Terra et Aqua publient toujours (150 à 160 ko). La tuile noire est sous
  `minTileBytes`, donc la chaîne retombe sur Terra (journal `[cloud-debug] true-color source` : `MODIS_Terra_CorrectedReflectance_TrueColor:2026-11-21`).
- **Pourquoi MODIS laisse des trous.** Une image « True Color » MODIS du jour est une mosaïque de fauchées orbitales ; entre deux
  fauchées, vers l'équateur, il n'y a aucune donnée (pixel noir). Mappée sur la sphère, chaque coin devient une fente.

**Ce qui était déjà tenu, et qu'on n'a pas retouché.** Le moteur préfère « un vide honnête plutôt qu'une invention étirée » : là où le
satellite n'a pas vu, aucun nuage n'est inventé. Les masques MODIS Cloud Fraction Day et Night, la nuit polaire, les seuils
d'extraction du shader et la couche modélisée (Open-Meteo) sont inchangés. On ne mélange toujours pas observation et modèle.

**La correction : de l'observation réelle d'un autre instrument.** `core/cloudComposite.ts` (pur) et `ui/cloudComplement.ts`
(morceau `cloudComplement`, chargé à la demande) complètent une image MODIS, là où elle n'a aucune donnée, par l'AUTRE instrument
MODIS du même jour et de la même taille (`modisSiblingUrl` : seule la couche de la requête change).
- **Mesuré sur les deux images réelles du 2026-11-21 (2048 x 1024, bande |latitude| ≤ 60°)** : Terra n'a aucune donnée sur 4,43 % des
  pixels, Aqua sur 11,48 %, les deux sur 1,07 %. **76 % des trous de Terra sont donc observés par Aqua.** Dans le produit, le
  comblement a rempli 46 956 pixels (journal `[cloud-debug] complement`), ce qui recoupe la mesure hors ligne.
- **Règle** : un pixel est sans donnée quand son plus grand octet sRGB est au plus `complementNoDataMax` (8 : l'absence de donnée
  tient à 0-3, l'océan observé commence vers 24, cf. `REALTIME_CLOUDS_SETTINGS`). Le trou est agrandi de `complementGrowPx` (2) et le
  complément écarté de son propre bord de `complementGrowPx` : le bord d'une fauchée est une frange sombre de compression, ni noire ni
  observée. Le raccord est adouci sur `complementFeatherPx` (2). Jamais de complément là où il n'a pas observé, fondu compris.
- **Honnêteté** : ce que NI Terra NI Aqua n'ont vu reste sans donnée et le moteur le traite comme avant. Le badge de traçabilité dit
  « MODIS Terra + MODIS Aqua » quand le comblement a eu lieu. Les deux instruments passent à des heures différentes : au raccord, les
  nuages ne sont pas exactement ceux de l'image principale (une observation décalée, pas une erreur de placement).
- **Repli, toujours** : si l'autre instrument est absent, vide, de taille différente, illisible, ou si le comblement échoue, l'image est
  servie SEULE, comme avant ; un échec du complément n'est jamais un échec de la couche. VIIRS (quand il publie) n'est pas complété
  (mesuré sur la date 2026-10-22 : badge « VIIRS », aucun comblement).

**Avant et après, mêmes données NASA, même cadrage** (captures d'écran du poste de développement, non versionnées) : les fentes des Caraïbes et de l'Amazonie ont disparu. Il reste une trace fine dans le Pacifique, là où aucun des
deux instruments n'a vu (la part de 24 % non comblée).

**Coût, mesuré.**
- Démarrage : 1 279 145 o à 1 279 638 o (+493 o, les réglages et le câblage), marge restante 26 362 o ; le morceau `cloudComplement`
  pèse 4 394 o et n'est chargé qu'à la première image de nuages.
- Exécution, une fois par image (fil principal) : 77 ms sans frein, 351 ms sous un frein CPU de 4, 516 ms à 6 (une première version, en
  O(pixels x rayon), coûtait 133, 635 et 980 ms ; les sommes glissantes rendent exactement le même résultat, garde de test contre la
  définition naïve). Le reste est le décodage et la copie des pixels : le comblement n'a pas été déplacé dans un Worker.
- Réseau : une requête GIBS de plus par image MODIS (l'autre instrument), lancée EN PARALLÈLE de la première. `e2e/time-travel-clouds.spec.ts`
  (qui compte les requêtes GIBS) reste vert.
- **Navigateurs sans `OffscreenCanvas`** : mesuré sur le WebKit émulé de l'iPhone 15, il n'existe pas (comme sur les iPhone d'avant
  iOS 16.4) ; un `<canvas>` ordinaire prend le relais (la première version, qui exigeait `OffscreenCanvas`, laissait ces appareils sans
  comblement).

**Preuves.** `core/cloudComposite.test.ts` (comblement, frange, complément écarté de son bord, longitude enroulée, fondu,
entrées jamais modifiées, tailles différentes, équivalence avec la définition naïve) ; `e2e/cloudComplement.spec.ts` (Chromium, GIBS
simulé : comblement et badge, trou commun, Aqua absente, Aqua vide, VIIRS non complété) ; `e2e/device-cloudComplement.spec.ts`
(Pixel 7 et iPhone 15 émulés). **Falsifié deux fois** : en neutralisant le comblement, 6 tests unitaires échouent ; et l'e2e a d'abord
RESTÉ VERT sous cette falsification, parce que le compte `filled` était calculé à part des poids appliqués : un comblement qui
n'avait pas eu lieu se déclarait fait. `filled` compte maintenant les pixels réellement remplacés, et l'e2e échoue sans comblement.

**Limites, dites.** (1) 24 % des trous de Terra restent (les deux instruments n'ont rien vu) et la bande de nuit polaire n'est pas
concernée. (2) Les raccords entre fauchées d'une même image MODIS (nuages pris à des instants différents) sont dans la donnée, on ne
les efface pas. (3) La texture de nuages reste à 2 048 x 1 024 (environ 20 km par pixel à l'équateur) : le grain visible de très près
n'est pas traité ici. (4) Le comblement par le modèle Open-Meteo que `realtimeClouds` active (`syntheticFill`) ne comble pas ces
fentes dans les captures ; sa cause n'a PAS été investiguée. (5) Le coût d'exécution (351 ms sous frein de 4) est un bloc unique sur
le fil principal ; mesuré sur ordinateur freiné, pas sur un vrai téléphone. (6) La position géographique des fentes recoupe celle des
coins de la source à l'œil (longitude des Caraïbes) ; elle n'a pas été mesurée numériquement.

### L'adresse d'une observation du voisinage solaire (GAL-UNIVERSE-004, 2026-11-23)

SUPERSEDED 2026-11-23 : « pas de lien profond (`?view=`) » (limite de GAL-UNIVERSE-002 ci-dessus). Une observation du
voisinage se partage par un lien qui l'ouvre d'une nouvelle session, sur la bonne étoile et au bon moment.

**Le contrat (`core/stellarPermalink.ts`, pur, testé).** Trois clés, et seulement trois :
- `view=neighbourhood` : la vue 3D du voisinage est ouverte. Sans elle, `star` et `t` ne signifient rien et sont ignorés : un lien
  ancien ne rouvre pas la vue.
- `star=<identifiant>` : l'étoile ou le système choisi, identifié par son NOM normalisé (`starSlug` : sans accents, en minuscules,
  apostrophes retirées, le reste en tirets), jamais par son rang dans la liste. Les étoiles du catalogue donnent des identifiants
  tous distincts et bien formés (garde de test, lue dans `public/assets/sky/neighbours.json`). L'adresse d'une étoile compagne
  ouvre le système qui la porte, comme le bouton de la fiche.
- `t=<années>` : le décalage du curseur de temps, en années depuis la date de la scène (`date=`, déjà portée par le permalien
  solaire). Absent = « à la date de la scène » ; un décalage nul n'est pas écrit. Arrondi à l'année à l'écriture, ramené au pas du
  curseur et borné à sa fenêtre à la lecture (`snapYears` : `t=137` tombe sur 100).

**Ce qui n'y est PAS, volontairement** : la caméra, la transition d'ouverture, la langue. Le cadrage dépend de la taille d'écran
et du volet du téléphone, et le regard à l'arrivée vient de la scène solaire : un lien qui le figerait décrirait un état qu'un
autre appareil ne retrouverait pas. Les autres clés (`date`, `mode`, couches) sont celles du permalien solaire, que ce module ne
réécrit jamais.

**Ouvrir depuis un lien.** Le démarrage ne lit qu'une clé (`view`, dans `ui/skyLayerToggles`) : le morceau `stellarView` et le
fichier des étoiles ne se chargent que pour un lien qui les demande. `MainSolarSystemApp` attend un saut de date encore en
attente (un saut peut attendre ses octets, lot 17C) avant d'ouvrir, parce que la vue lit la date de la scène à l'ouverture, et ne
lance pas la découverte de première visite par-dessus.
- **Étoile inconnue ou mal formée** : la vue s'ouvre SANS sélection, le dit (`st.unknownStar`, annonce du lecteur d'écran) et
  retire l'identifiant de l'adresse. Rien n'est ignoré en silence.
- **Fichier des étoiles illisible** : la vue ne s'ouvre pas, le dit (`st.dataUnavailable`) et retire la demande de l'adresse
  (`abandonStellarAddress`), sinon un rechargement la rejouerait. **Contexte WebGL perdu ou session VR** : même retrait de la
  demande, avec `st.unavailable` pour le contexte perdu.
- L'adresse suit ensuite l'observation (étoile choisie, curseur) par `replaceState`, sans ajouter d'entrée.

**L'historique et le retour.** Ouvrir par un geste ajoute UNE entrée (`pushState`) ; un lien (ou le rechargement) arrive déjà sur
l'adresse de la vue et n'en ajoute aucune.
- Fermer (bouton « Retour au Système solaire », Échap) retire l'entrée ajoutée par un `history.back()` ; une vue arrivée par un
  lien n'a pas d'entrée à elle, l'adresse est réécrite. « Suivant » rouvre la même observation, et l'entrée ramenée a alors un
  prédécesseur solaire (fermer la retire de la même façon).
- Le Retour du navigateur ferme la vue (`close(true)` : l'adresse y est déjà).
- **Le piège, mesuré.** Le gestionnaire `popstate` du permalien solaire reselectionne le corps (`selectBody`), ce qui relance
  `CameraSystem.setTarget` et **ramène la distance de la caméra à sa valeur par défaut** (relevé par « Partager » : 0,0350 revient
  à 0,0521442, l'azimut et la polaire sont gardés). Un Retour depuis la vue faisait donc perdre le cadrage du Système solaire.
  Le module chargé à la demande ne peut pas passer devant ce gestionnaire : Chromium appelle les écouteurs d'une même cible dans
  l'ORDRE D'ENREGISTREMENT, quelle que soit la phase (mesuré : un écouteur ajouté plus tard en capture passe après un écouteur
  ordinaire). `ui/permalink.ts` expose donc `claimHistory` : la vue y déclare un propriétaire d'historique que le permalien solaire
  consulte d'abord, et qui répond `true` quand le mouvement ne change que la vue (le permalien solaire n'y touche alors pas).
- **Ce qui est « que la vue » (`solarIdentity`)** : même chemin, même mode, mêmes couches, SANS la date ni le cadrage. La date de
  l'entrée solaire est réécrite à chaque synchronisation du permalien (mesuré : `11:00:00` devenu `11:00:04` ou `11:00:07` entre
  l'ouverture et le retour) ; comparer l'adresse entière faisait échouer la reconnaissance dès qu'une action du Système solaire
  avait eu lieu entre deux passages.

**Coût.** Mesuré par la garde du budget, sur le même build, `main` seul puis ce lot : le démarrage passe de 1 279 145 o à
1 279 728 o (+583 o : la lecture de `view` et l'ouverture dans `ui/skyLayerToggles`, l'attente du saut de date dans `MainSolarSystemApp`, le point d'accroche d'historique ; les phrases des quatre langues sont dans les dictionnaires chargés à la demande), marge restante 26 272 o ; le
morceau `stellarView` passe de 21 243 o à 23 658 o (+2 415 o), chargé à la demande.

**Preuves.** `core/stellarPermalink.test.ts` (lecture, écriture, boucle sans perte, identifiants du catalogue, identité solaire) ;
`e2e/stellarPermalink.spec.ts` (Chromium, bureau et téléphone, quatre langues, mouvement non réduit, axe sur la vue ouverte par un
lien) ; `e2e/device-stellarPermalink.spec.ts` (Pixel 7 et iPhone 15 émulés, hors CI). Le scénario de retour relève la pose de la
caméra solaire par « Partager » avant l'ouverture puis après chaque retour (bouton, Échap, Retour et Suivant du navigateur) et
l'exige identique ; **falsifié** : en faisant répondre `false` au point d'accroche, il échoue avec `0.0521442` au lieu de `0.035`.

**Limites.** Les identifiants viennent des NOMS du catalogue : si une régénération en renomme une, un ancien lien ouvre la vue
sans sélection et le dit (il ne casse pas). Un `t` sans `date=` compte depuis la date de la scène, donc depuis maintenant. Un lien
rechargé sur l'adresse de la vue n'a plus de mémoire de l'entrée précédente : fermer réécrit l'entrée au lieu de la retirer, ce qui
peut laisser deux entrées solaires identiques. Aucune mesure sur appareil réel ; WebXR refuse toujours d'ouvrir la vue. Le test
`e2e/stellarTransition.spec.ts` « accessible while it runs » échoue au hasard sur cette machine (2 fois sur 4, avec ou sans ce
lot ; le bouton « Passer » est déjà masqué au moment du clic, cause probable : l'analyse axe plus longue que la transition de 2,6 s, NON démontrée) ; non corrigé ici.


### Les sources des nuages après l'arrêt de VIIRS SNPP (GAL-CLOUD-SOURCES-002, 2026-11-23)

**Le fait extérieur.** La NOAA a cessé de distribuer VIIRS Suomi NPP le 2026-11-02. Lu dans les capacités WMTS de GIBS le 2026-11-23 : SNPP publie jusqu'au 2026-11-02, NOAA-20 (depuis 2018-01-05) et NOAA-21 (depuis 2023-02-10) publient chaque jour, et MODIS Terra et Aqua aussi. Les trois VIIRS ont la même grille de 250 m et la même projection ; seule la couche de la requête change. Les droits sont ceux de GIBS, déjà déclarés (`registry/providers/nasa-gibs.json`).

**Mesures, sur des images réelles de GIBS** (2048 x 1024, part des pixels sans donnée, bande |latitude| <= 60, un pixel est sans donnée quand son plus grand octet est au plus 8) :
- Du 2026-11-14 au 2026-11-22 : NOAA-21 0,1 à 2,5 %, NOAA-20 0,1 à 4,0 %, Terra 4,7 à 5,5 %, Aqua 5,0 à 12,0 %. Les jours les plus récents (J-1, J-2) sont les moins complets.
- SNPP : 0,02 à 0,03 % sur chacune des 6 dates du 2026-08-15 au 2026-10-01 (3,7 % le 2026-07-20, nuit polaire d'hiver partagée par NOAA-20) ; à partir du 2026-10-03, 7 jours sur 13 mesurés sont dégradés (2,9 % à 49,6 %), alors que NOAA-20 reste à 0,08-0,12 %. Une image SNPP dégradée pèse 80 à 500 ko : la taille ne la distingue pas d'une bonne, d'où une règle sur la DATE (`GIBS_SNPP_LAST_HEALTHY_DATE`).
- La part de ces trous que l'autre satellite observe : NOAA-21 par NOAA-20, 30 à 95 % selon le jour ; Terra par Aqua, 75 à 83 %.
- Les 5 % « sans donnée » d'une date d'hiver (juin) sont la nuit polaire, pas des fentes de fauchée : une mesure sur une date d'été, ou hors des latitudes de nuit, évite de les confondre.

**La chaîne** (`core/layerSource.resolveCloudSources`, la date d'image décide) :
- jusqu'au 2026-10-02 : SNPP, puis NOAA-20, puis NOAA-21 (SNPP reste en tête : c'est la source qu'ont vue jusqu'ici ces dates, et elle y est mesurée saine) ;
- à partir du 2026-10-03 : NOAA-21, NOAA-20, puis SNPP seulement jusqu'à son dernier jour publié (`GIBS_SNPP_LAST_DATE`, aucune requête SNPP ensuite) ;
- toujours à la fin : MODIS Terra puis Aqua, avec le comblement de GAL-CLOUD-VISUAL-001 (inchangé). VIIRS n'est pas complété par un autre VIIRS : le gain mesuré est marginal (0,1 à 2,5 % de trous) pour une requête de plus.
Le badge nomme le satellite (« VIIRS NOAA-21 », « VIIRS SNPP », « MODIS Terra + MODIS Aqua ») et la date réelle de l'image.

**Le message d'erreur de GIBS.** Mesuré le 2026-11-23 : GIBS répond 200 `text/html` avec `getInteger(): Symbol definition error` (167 octets) AU HASARD, sur toutes les couches (de 58 à 75 % des requêtes sur 12 essais par couche à cet instant), et la même requête rejouée réussit (les 36 images du premier relevé ont toutes été obtenues, en 8 essais au plus). Sans traitement, ces 167 octets étaient pris pour une tuile vide et la chaîne passait à la source suivante au hasard. `core/tileContent.fetchImageBlob` les distingue : une réponse qui n'est pas une image est REJOUÉE (4 essais, pause de 250 ms doublée) puis `ServiceMessageError` ; une vraie image légère reste une tuile vide, sans réessai (la donnée n'existe pas). Le même chargement sert toutes les couches de GIBS qui passent par `fetchTileWithContentCheck`. Ce n'est PAS une limite de débit : la déclaration de GIBS (aucune limite) n'est pas contredite, c'est une erreur du serveur.

**Le comblement par le modèle (`syntheticFill`), tranché.** Comportement effectif lu dans le code : le comblement par la carte statique est de force 0 (`cloudStaticPolarFallbackStrength: 0`) ; celui par le modèle Open-Meteo dépend d'une texture qui ne se charge qu'après avoir ouvert « Nuages (modèle) » (`background: false`). Par défaut il était donc sans effet, ce qui explique qu'il ne comblait pas les fentes. Mais `setRealCloudsModelFallbackTexture` l'allumait SANS CONDITION dès que le modèle arrivait après l'image : après un passage par « Nuages (modèle) », la couche étiquetée « observée » montrait des nuages modélisés d'une autre heure dans ses vides. Décision : `realtimeClouds` ne demande plus le comblement, et le secours ne s'allume que si l'image l'a demandé. Le modèle ne se montre plus que dans sa propre couche, étiquetée. Test : `components/celestial/weatherLayerApi.test.ts`, les deux ordres d'arrivée, falsifié.

**Limites, dites.** (1) Des dates sont échantillonnées (environ 35 dates entre 2020 et 2026), pas un archive entier ; une panne d'un jour inconnue d'une source reste possible, la chaîne l'absorbe par la taille ou le message d'erreur, mais pas par la qualité. (2) La frontière 2026-10-02 vient de ces échantillons. (3) Le taux d'erreur du serveur de GIBS est celui d'un instant, il peut changer. (4) L'imagerie de surface « VIIRS du jour » (réglage, tuiles WMTS de SNPP) n'est pas traitée ici : son domaine de dates vient des capacités de GIBS, non vérifié après le 2026-11-02. (5) La résolution reste celle de la requête (2048 px, environ 20 km par pixel à l'équateur) : la grille de GIBS est de 250 m, mais aucune texture plus grande n'est demandée dans ce lot.


### L'inspection 3D d'un engin (GAL-OBJECT-IMMERSION-001, 2026-11-23)

**Ce que voit l'utilisateur.** Sur la fiche d'une sonde qui a un modèle, un bouton « Inspecter en 3D » (aussi visible fiche repliée sur téléphone). Pour l'ISS, un bouton sous la case « Satellites en orbite » (les points de cette couche sont un décor de canvas, sans clic ni clavier). Le modèle s'ouvre plein écran : rotation au glisser ou aux flèches, zoom à la molette, au pincement ou à + et -, Origine remet la vue, Échap ou le bouton ferme. Un volet dit la provenance, l'échelle de présentation, les pièces nommées dans le fichier et, quand l'archive PDS en déclare, les instruments (liste du registre de contexte du PDS, jamais déduite du modèle : le modèle ne dit pas où chaque instrument se trouve). Le « Retour » du navigateur ferme l'inspection au lieu de quitter la page.

**Les distances et les dimensions de la scène astronomique ne bougent pas.** (SUPERSEDED en partie le 2026-12-03 par GAL-SPACECRAFT-EXPLORATION-001 : « aucun engin n'est agrandi dans l'espace » n'est plus vrai de la présence décrite en fin de ce fichier, où le modèle est posé à un rayon de présentation constant et dit à l'écran. Ce qui reste vrai : l'inspection ne touche à rien de la scène.) L'inspection est une AUTRE vue : le modèle est ramené à une sphère englobante de rayon 1 (échelle de présentation, dite à l'écran), et la scène solaire n'est pas touchée (ni sa caméra, ni sa date, ni son état). Mesuré en e2e : l'adresse est identique avant et après.

**Un renderer, une boucle.** Comme la vue du voisinage solaire, l'inspection pose un rendu de remplacement dans `AnimationSystem.setRenderOverride` : `components/craft/CraftScene` possède sa scène et sa caméra, le renderer et la boucle sont ceux de l'application. Les éléments de la scène solaire sont rendus inertes et invisibles (`data-craft-hidden`, `ui/stellarMask`, état initial de chaque `inert` rendu à la fermeture), le focus revient au déclencheur. `ui/permalink.claimHistory` accepte maintenant plusieurs propriétaires de l'historique (la vue stellaire et l'inspection) : chacun répond pour son propre mouvement, et le permalien solaire n'agit que si aucun ne l'a revendiqué.

**Les modèles et leur provenance** (`registry/craft/models.json` et `files.json`, `scripts/import-craft-models.mjs`) :
- Source : le dépôt public `nasa/NASA-3D-Resources`, lu à un commit épinglé, fichiers recopiés tels quels (le fichier servi a la même empreinte SHA-256 que celui de la NASA ; `import-craft-models.mjs --check` refuse toute dérive, et un test le confronte au disque).
- Droits : le README du dépôt dit « free and without copyright » ; la règle de la NASA (NASA Images and Media Usage Guidelines, lue le 2026-11-23) dit que le contenu servant à rendre des modèles 3D n'est généralement pas soumis au droit d'auteur aux États-Unis. « Généralement » : aucune garantie sur un contributeur tiers, et aucun soutien de la NASA n'est suggéré ; l'écran le dit en quatre langues.
- Huit modèles pour neuf engins : ISS (B), JWST (B), Juno (B), Voyager (A, pour Voyager 1 et 2), Cassini-Huygens (A), Parker Solar Probe, Rosetta, OSIRIS-REx. Les seize sondes du registre n'en ont pas toutes : New Horizons (la NASA ne publie que des pièces à imprimer), BepiColombo, Hayabusa2, Solar Orbiter, Juice, Hera, Mars Express et ExoMars TGO n'en ont pas, et leur fiche le DIT (« aucun modèle 3D fiable de cette sonde n'est disponible ici ») au lieu de proposer une forme inventée.
- Fidélité : ce sont des modèles représentatifs. Leurs proportions et leurs détails sont ceux du fichier ; ce projet ne les a pas vérifiés sur des plans d'ingénierie, et l'écran le dit.
- Pièces : seules les pièces dont le nom de noeud est sans ambiguïté sont listées (Parker : plateforme, antenne à grand gain, magnétomètres, antennes de champ électrique, instruments, refroidissement, bras des panneaux ; Cassini : antenne ; Rosetta : antenne, atterrisseur). Un test vérifie que chaque noeud déclaré existe dans le fichier.

**Le décodage Draco et la politique de sécurité.** Les fichiers de la NASA sont compressés en Draco (`KHR_draco_mesh_compression`). Le décodeur de three est servi (`public/assets/draco/<empreinte>/draco_decoder.js`, Apache-2.0, recopie du fichier de three, un test le vérifie) en version JavaScript, jamais WebAssembly : la politique de sécurité du site (`script-src 'self'`) ne déclare pas `wasm-unsafe-eval`. Le serveur de développement ne pose AUCUNE politique : `e2e/built-craftInspector.spec.ts` charge le JWST et l'ISS dans un build servi, avec la politique de `firebase.json` (et un témoin sans elle), et exige un modèle prêt et aucune violation. C'est la seule preuve que le décodeur marche en production ; la version WebAssembly n'a PAS été essayée sous cette politique.

**Chargement différé, mémoire.** Rien au démarrage : `ui/craftInspector` (avec `CraftScene`, `GLTFLoader`, `DRACOLoader`) est un morceau chargé au premier clic, le modèle (0,26 à 2,3 Mo) au même moment, depuis l'origine des gros fichiers (`heavyAssetUrl`). `CraftScene.dispose()` libère géométries, matériaux (y compris les clones faits pour éclairer une pièce), textures, la cible de l'environnement et les Workers du décodeur ; un test le vérifie événement par événement. La mémoire GPU rendue n'a PAS été mesurée sur un appareil.

**Limites, dites.** (1) Les fichiers sont servis par l'origine des gros fichiers (`public/assets/models/`) : tant qu'ils n'y sont pas déployés (`wrangler deploy --assets`, décision du propriétaire), le bouton ouvre l'inspection et l'écran dit que le modèle n'a pas pu être chargé. (2) Les satellites de CelesTrak autres que l'ISS n'ont pas de modèle ni de sélection. (3) Pas de téléphone réel ; les images par seconde de l'inspection ne sont pas mesurées sur matériel. (4) Le JWST a 99 000 triangles et l'ISS 174 000 : le coût sur un petit téléphone n'est pas mesuré.

**Publier les modèles d'engins sur le Worker `galaxy-static` (GAL-OBJECT-IMMERSION-001).** `wrangler deploy --assets <dossier>` REMPLACE tout ce que le Worker sert par le contenu du dossier : déployer seul `public/assets/models/craft/` retirerait les 247 textures et modèles en ligne. `scripts/static-origin-publish.mjs` écarte ce piège sans rien publier : le préflight lit les 247 fichiers existants sur le Worker et exige qu'ils soient identiques octet pour octet (SHA-256) à ceux du dépôt, `--stage <dossier>` assemble le SURENSEMBLE (`assets/textures`, `assets/models` craft compris, `_headers` reproduisant les en-têtes lus sur le Worker) avec son manifeste et écrit la commande, `--verify` relit après publication les huit URL (HTTP, octets, SHA-256, CORS), les en-têtes de deux fichiers existants, puis lance `check-asset-origin`. **Un angle mort mesuré** : ce Worker ne renvoie pas `Content-Length` sur un HEAD, et `check-asset-origin.mjs` tient alors la taille pour égale à celle de la build : il ne voit que la PRÉSENCE d'un fichier sur ce Worker, jamais une dérive de contenu ; le préflight ci-dessus lit les fichiers en entier. Tant que les huit fichiers manquent au Worker, `check-asset-origin` refuse le déploiement de `main` (l'étape précède le déploiement) : publier AVANT de fusionner.

### Choisir un satellite et lire sa fiche (GAL-SATELLITE-SELECTION-001, 2026-11-24)

**Ce que voit l'utilisateur.** Quand la couche « Satellites en orbite » est allumée, un clic ou un tap sur un point ouvre la fiche de CET objet ; un champ « Trouver un satellite » (liste de noms, Entrée) donne le même accès au clavier et au lecteur d'écran, les points du canvas n'ayant ni focus ni nom. La fiche dit l'identité (nom, numéro NORAD, désignation internationale, groupe de CelesTrak), l'orbite tirée des éléments (période, altitudes du périgée et de l'apogée, inclinaison, excentricité), la date de leur époque et leur fenêtre de validité (sept jours de chaque côté), et, tant qu'ils valent, l'altitude, la vitesse et le point survolé du moment. L'objet choisi est cerclé et nommé sur le canvas. Échap, le bouton ou une autre surface contextuelle ferment la fiche ; éteindre la couche aussi.

**Calculé, pas mesuré.** L'altitude, la vitesse et le point survolé viennent de SGP4 (`satellite.js`, `eciToGeodetic`) sur des éléments moyens à une époque : la fiche le dit, avec l'erreur de quelques kilomètres par jour. Période et altitudes du périgée et de l'apogée sont DÉRIVÉES du mouvement moyen (`core/satellites.orbitSummary`, μ de SGP4) et comptées depuis le rayon équatorial de SGP4 : des repères. Hors de la fenêtre de validité l'objet n'est pas dessiné, donc ni cerclé ni cliquable, et la fiche d'un objet déjà ouvert dit « hors de leur validité » au lieu de montrer des nombres (ce dernier comportement n'est PAS couvert par un test automatisé : l'e2e ne déplace pas la date de la scène). « Objet en orbite », et non « satellite » : le groupe « objets les plus brillants » contient des étages de fusée (`SL-3 R/B`) et le fichier ne distingue que ce que CelesTrak y écrit.

**Le clic.** Chaque image la couche garde les positions écran des points peints (trois tableaux typés, sans allocation) ; `claim(x, y)` prend le plus proche dans 14 px (24 px sur un écran tactile, `pointer: coarse`), via `core/satellites.nearestMarker`. Elle est branchée dans le crochet de lieu du sélecteur de corps (`MainSolarSystemApp`), AVANT le mode d'inspection et le lancer de rayon : un point peint par-dessus la Terre prend le clic, la Terre derrière lui n'est pas sélectionnée (e2e : l'adresse garde son chemin).

**L'ISS, et les autres.** Seule l'ISS (NORAD 25544) a un modèle 3D (GAL-OBJECT-IMMERSION-001) : sa fiche porte « Inspecter en 3D ». Tous les autres le disent (« pas de modèle 3D pour cet objet : il reste un point plutôt qu'une forme inventée »), sans bouton. Aucun modèle n'est déduit du nom.

**Coût.** Rien au démarrage hormis le crochet de clic (`claim`, +155 o mesurés) ; la fiche et la recherche sont dans le morceau de la couche, chargé à la première activation. Pixel 7 émulé sur GPU réel : 60 images/s (16,7 ms, p95 16,7-16,8) couche allumée, avec et sans fiche ouverte.

**Limites, dites.** (1) Pas de caméra qui suit l'objet : la fiche s'ouvre sans déplacer la vue. (2) Les points se touchent quand la caméra est loin (à la distance par défaut de la Terre, ils forment un anneau serré) : le plus proche du doigt gagne, zoomer lève l'ambiguïté. (3) Un vrai doigt n'a pas été essayé (émulation). (4) Les noms sont ceux de CelesTrak (anglais, majuscules).


### Marge du démarrage : les maillages des corps irréguliers ne partent plus avant d'être utiles (GAL-ENGINE-HEADROOM-001, 2026-11-24)

SUPERSEDED 2026-11-24 : « les quinze corps irréguliers chargent leur maillage le plus léger dès leur création » (et la ligne « modèles de forme : 828 987 octets, 15 requêtes » du tableau du démarrage de 17E). Ils ne le font plus.

**Le diagnostic.** Le budget JavaScript du démarrage n'avait plus que 23 702 octets de marge, et 2 233 octets au pire cas cumulé. Le chargeur glTF (44 729 o) était dans le démarrage pour une seule raison : chaque corps modélisé demandait son maillage le plus léger à sa création (27 fichiers, 1,9 Mio en vue d'ensemble), vu ou non. Dans la vue d'ensemble du mode Éducatif ces corps sont à 1 846 à 8 960 rayons, soit 0,2 à 1,2 pixel sur une fenêtre de 900 pixels : une sphère suffit.

**La règle** (`core/modelLod`, `CelestialObject._updateModelLOD`) :
- le corps garde sa sphère tant qu'il est à plus de `MODEL_LOAD_DISTANCE` (1 200 rayons : 1,8 pixel ; sa forme ne se lit qu'au-delà de ~8 pixels, soit 270 rayons, donc le maillage a plus de quatre fois la distance pour arriver) ou hors du champ de la caméra (`isNearView`, marge 1,6 en coordonnées d'écran normalisées) ;
- le corps CIBLÉ charge tout de suite (`prepareForApproach`, appelé par `CameraSystem.setTarget`), avant le vol ; le survol, le focus ou les flèches d'une entrée de la palette annoncent le corps pressenti (`CameraSystem.anticipate`), et l'ouverture de la palette chauffe le chargeur ;
- `components/celestial/shapeModelLoader` est l'UNIQUE point de chargement : un seul `import()` du chargeur, une seule instance, deux fichiers en vol au plus, le corps ciblé passe devant. Le cache, la libération (`_disposeShapeModel`) et la mémoire GPU sont ceux d'avant ;
- la sphère d'un corps à modèle est LÉGÈRE (`SHAPE_PROXY_SEGMENTS`, 24 : ~1 100 triangles au lieu de ~8 000). Sans elle, retirer le maillage (~4 000 triangles) AJOUTAIT ~220 000 triangles à la vue d'ensemble : la CI l'a mesuré (1 194 001 triangles contre un plafond de 1 120 000) avant qu'on le corrige. Si un maillage ne vient pas, la sphère ordinaire est rendue au corps (`_restoreFullSphere`).

**Ce qui est mesuré** (Chromium, build servi, 6 démarrages par cas, service worker bloqué) :

| | avant (`main` 0b6a9d23) | après |
|---|---|---|
| JavaScript du démarrage | 1 282 298 o, marge 23 702 o | 1 239 089 o, marge 66 911 o |
| pire cas `worst-case` (premier passage, `?tour=` inconnu, VR : le pire cas de ce document avant ce lot) | 1 303 767 o, marge 2 233 o | 1 260 558 o, marge 45 442 o |
| `worst-case-body` (premier passage, adresse d'un corps modélisé, VR) | 1 292 411 o, marge 13 589 o (calculé : le chargeur était dans le démarrage, aucun profil ne le nommait) | 1 293 931 o, marge 12 069 o (+1 520 o de code) |
| `worst-case-all` (TOUT cumulé, adresse artificielle `?tour=…&body=bennu` comprise) | 1 303 767 o, marge 2 233 o | 1 305 287 o, marge 713 o |
| octets reçus, `/`, 5 s après le chargeur | 12,33 Mio, 220 requêtes, 27 maillages | 10,43 Mio, 192 requêtes, 0 maillage |
| triangles, vue d'ensemble | 973 905 (mesuré le 2026-10-28) | 832 081 |
| triangles, `saturn-explo`, `earth-explo` | 56 913, 349 533 | 51 121, 326 417 |

Le temps jusqu'au masquage du chargeur ne change pas sur un réseau local (3,4 s médiane des deux côtés) : le gain est en octets, en requêtes et en triangles, pas en secondes. Le profil `body-link` (adresse d'un corps modélisé : `/bennu/`, `?body=`) paie le chargeur comme avant ; il est déclaré dans `CONDITIONAL_START_PROFILES` et compté dans deux pires cas (`worst-case-body`, `worst-case-all`), pour que le gain ne se lise pas en l'omettant. **Ce que le gain n'est pas** : tout cumulé (une adresse `?tour=…&body=bennu` sur un appareil VR au premier passage), le démarrage garde le chargeur et la marge est de 713 o, soit 1 520 o de moins qu'avant (le code ajouté). Le gain porte sur chaque démarrage ordinaire : accueil, premier passage, VR, visite (+43,2 Kio de marge, 1,9 Mio de moins en réseau). Mesuré : `/?body=earth&mode=educ` demande 3 maillages au lieu de 27, `/?body=mars&mode=educ` 2.

**Le coût de la première approche** (Bennu depuis la vue d'ensemble, build servi, vol de 1,4 à 1,6 s ; `t` = ms après le clic) :

| | maillage reçu | fin du vol |
|---|---|---|
| clic direct, réseau libre | 262 à 356 | 1 439 à 1 602 |
| clic direct, Fast 3G (1,6 Mb/s, 150 ms) | 1 470 à 1 703 | 1 510 à 1 653 |
| 500 ms de survol puis clic, réseau libre | 226 à 348 (depuis le survol) | |
| 500 ms de survol puis clic, Fast 3G | 771 à 866 (depuis le survol) | 1 500 ms après le clic |

Honnêtement : sur Fast 3G et SANS survol (un tap au doigt n'en a pas), le maillage arrive à peu près à la fin du vol (de 0,04 s avant à 0,05 s après), donc la forme peut apparaître juste à l'arrivée, alors qu'elle était prête dès le démarrage avant ce lot. La contrepartie est de 1,9 Mio de moins à chaque ouverture du site. La sphère légère et la distance de 1 200 rayons gardent ce passage d'une sphère à une forme irrégulière, jamais d'un corps absent.

**Ce qui n'a PAS d'effet, mesuré** : servir le build plutôt que le serveur de développement aux tests e2e ne raccourcit pas leur démarrage (médiane de 3,7 s sur le serveur de développement, 4,4 s sur le build servi).

**Durée de la CI (le travail et ce qui reste ouvert).** `check-ci-health` signalait une « enveloppe presque pleine » à chaque run (24,4 ; 25,1 ; 25,6 ; 26,0 minutes), toujours sur les processeurs les plus lents. Ce qui est mesuré :
- La répartition était DÉJÀ au plus près de l'optimum : onze machines à 23,4 à 23,6 minutes sur l'EPYC 7763 (écart de 0,2 minute). Rééquilibrer ne gagne rien ; la machine « chanceuse » ou non fait tout.
- Le travail a grossi : les durées relevées sur les quatre runs récents donnaient 265,2 minutes de tests pour 257,1 dans le fichier livré, soit 24,2 minutes par machine, au-dessus du seuil de la garde (`e2eShards.test.ts`).
- Ce que ce lot retire, mesuré : le test du repère du ciel profond balayait une grille de clics (341 sur bureau, 120 s en CI) pour retrouver un repère immobile, et essaie d'abord la position que la scène fixe (355 s pour le fichier, 148 s) ; les vérifications des satellites partagent un démarrage (trois scénarios au lieu de quatre, dont celui qui manquait à #570) ; les durées sont relues sur DEUX runs du code final (`pnpm e2e:durations --run A --run B`), car l'outil garde la durée la plus LONGUE de tous les runs fournis et d'anciens échantillons gonflaient le total : 237,9 minutes, soit 21,7 minutes prédites pour la machine la plus chargée sur l'EPYC 7763 (23,5 avant). Sur le Xeon 8370C, le plus lent reçu (facteur 1,17), cela donne 25,4 minutes : la marge n'est PAS acquise sur tous les tirages.
- **Essai non retenu, mesuré : deux workers Playwright par machine en CI.** Machines de 4 cœurs, WebGL logiciel. Run 45335126736 : machines de 10,5 à 20,0 minutes (contre 13,7 à 24,6 à un worker, run 45331908124), mais un scénario lourd (`weatherInspector`) a dépassé ses 120 s et n'est passé qu'au réessai ; run 45337820963, mêmes réglages et budget du scénario relevé : sur un Xeon 8370C, cinq scénarios lourds (quatre de `buildings`, un de `search`) ont échoué après 26,0 minutes. Les scénarios sont écrits pour un worker (temps d'image, « fil principal calme ») ; sous contention les plus lourds basculent. Retiré (deux commits de retour). C'est le seul levier mesuré qui rend la marge suffisante sur TOUS les tirages, et il demande d'abord de rendre robustes les scénarios lourds : décision à prendre, pas à glisser dans ce lot.
- Mesuré, sans effet : servir le build au lieu du serveur de développement aux scénarios (démarrage médian de 3,7 s contre 4,4 s).
- Une durée fixe d'attente n'est pas la cause : les `waitForTimeout` de la suite sommeraient moins de cinq minutes au total.


### Suivre un satellite et voir son orbite (GAL-SATELLITE-TRACKING-001, 2026-11-24)

Depuis la fiche d'un satellite (GAL-SATELLITE-SELECTION-001), « Suivre cet objet » met la caméra dessus et la couche trace son orbite. Tout vit dans le morceau de la couche des satellites (`ui/satelliteLayer`, `core/satelliteTrack`), chargé à la première activation ; le démarrage n'a gagné que deux champs passés à la couche (la scène et le port de la caméra, 23 octets mesurés).

**La caméra.** Un satellite n'a pas de maillage et n'en aura pas (invariant du réalisme d'exploration). Le suivi pose donc une ANCRE comme celle des sondes (`ui/navigableAnchors`) : un `THREE.Group` vide, sans géométrie, enregistré auprès du même `CameraSystem` (`registerTargets`) sous le nom `satellite-track`, puis ciblé par `setTarget`. Un seul moteur de caméra, une seule boucle : rotation, zoom et co-déplacement sont ceux de n'importe quelle cible. L'ancre est replacée à chaque image, avant la caméra du cycle suivant, par la règle même qui peint les points (`placeEntry` : SGP4, rotation TEME vers J2000, `placeInstrument`) : l'objet suivi est donc là où son marqueur est peint, en Éducatif, en Explo et pendant le glissement entre les deux. Cadrage en rayons de la Terre et non en unités de scène (un satellite est un point : c'est l'environnement qui se cadre) : visite à 0,9 rayon, zoom de 73 km (0,0115 rayon) à 6 rayons, les mêmes multiples dans les deux modes, car le rayon de la Terre vaut ~1,5 millième d'unité en Explo ; la première version, calquée sur les sondes (8 unités), mettait la caméra à des milliers de rayons.

**La trace.** Pour l'objet suivi, sinon l'objet choisi : UNE période en avant de la date de la scène (`PATH_SAMPLES` = 120 points), calculée par SGP4 sur les éléments de CelesTrak, dans le repère inertiel (ce n'est PAS une trace au sol). Le trait s'efface avec le temps (le « maintenant » est le plus net) et trois chevrons disent le sens du déplacement. AUCUN passé n'est tracé : une orbite passée ne serait que le même calcul rejoué en arrière. Elle s'arrête là où les éléments cessent de valoir (`pathSampleTimes`, la fiche le dit) et un point derrière la Terre coupe le trait. La fiche dit ce qu'elle est : calculée, non mesurée, une période devant la date, sans passé.

**Le coût.** Une seule trace à la fois, recalculée quand la date a bougé de 1/90 de période (`pathIsStale` : environ une fois par minute à vitesse réelle ; à vitesse accélérée, à chaque image, ce qui reste 121 propagations). Mesuré en Node sur les éléments livrés : 121 propagations = 0,14 ms ; la population entière (173 objets), propagée à chaque image avant ce lot déjà, = 0,13 ms.

**Ce qui arrête le suivi** (`followVerdict`, décidé à chaque image dans cet ordre) : le visiteur a choisi un autre corps (palette, vue d'ensemble, visite : rien n'est fait à la caméra) ; l'objet n'est plus dans le fichier ; ses éléments ne valent plus à la date de la scène ; SGP4 n'a plus de solution. Dans les trois derniers cas la caméra revient sur la Terre et le dit (annonce). Aucune position périmée n'est gardée : l'ancre ne se déplace plus, et la caméra la quitte. Le suivi s'arrête aussi quand la couche est éteinte. Un changement de date COMPATIBLE avec la validité (saut de plusieurs jours, vitesse accélérée) ne l'arrête pas : l'ancre suit la nouvelle position.

**L'accès.** Le bouton de la fiche (`#satellite-card-follow`, `aria-pressed`, désactivé tant qu'il n'y a pas de position SGP4) ; un bandeau (`#satellite-follow-chip`) avec « Arrêter le suivi » reste à l'écran même fiche fermée ; au clavier, Échap sur le bandeau arrête. Le suivi n'écrit PAS dans l'adresse : la page ne se rouvre pas sur un satellite, dont les éléments ne valent que sept jours de chaque côté de leur époque. Quatre langues (`sat.follow*`, `sat.path*`).

**Le budget du démarrage, regagné dans ce lot.** Le suivi ajoute 23 octets au démarrage, ce qui ne laissait que 690 octets de marge au pire cas tout cumulé (`worst-case-all`, 713 avant). Le panneau d'imagerie de surface (`ui/surfacePanel`, 12,8 Kio sortis) ne fait rien tant que la caméra n'est pas à moins de `SURFACE_PANEL_LOAD_RADII` rayons d'un corps (sa propre boucle le dit) : `ui/surfacePanelOnDemand` le monte à l'approche d'un corps, à l'ouverture des réglages ou au choix d'un fond par une visite guidée (le choix est gardé et appliqué à la mise en place). Mesuré : démarrage 1 239 112 → 1 227 728 o (marge 66 888 → 78 272) ; `worst-case-all` 1 305 310 → 1 293 966 o, marge 690 → **12 034 o** (objectif de 10 Kio atteint) ; `worst-case-body` 1 293 954 → 1 282 570 o. Les modules météo n'ont PAS été touchés : les couches de nuages et de pluie sont affichées par défaut et chargent leurs données au démarrage, les différer changerait ce que voit le visiteur à l'ouverture, ce qui n'est pas un gain de marge mais un changement de produit.

### Deux modèles de plus, une CSP vérifiée, une publication additive (GAL-OBJECT-IMMERSION-002, 2026-11-24)

**Ce qui a un modèle, ce qui n'en a pas, et pourquoi.** Les seize sondes et les stations ont été cherchées une à une (lectures du 2026-11-24). Deux modèles ont leurs droits établis par la même règle que les huit de GAL-OBJECT-IMMERSION-001 (contenu de la NASA servant à rendre des modèles 3D : généralement hors droit d'auteur aux États-Unis) : **New Horizons** (3,1 Mo) et l'**ExoMars Trace Gas Orbiter** (5,6 Mo), publiés sur `science.nasa.gov/3d-resources` (crédit : NASA Visualization Technology Applications and Development). Ils ne sont PAS dans le dépôt GitHub : pas de commit à épingler, c'est l'empreinte SHA-256 qui scelle le fichier (`scripts/import-craft-models.mjs` refuse un fichier changé, `files.json` porte la page, le crédit et la date de lecture, le test de registre exige les trois). Le Trace Gas Orbiter est un engin de l'ESA modélisé par la NASA : le droit éventuel de l'ESA sur sa conception n'a pas été évalué, et les mentions le disent. **Sans modèle, avec la raison** : BepiColombo, Juice, Mars Express, Solar Orbiter, Hera (l'offre de l'ESA, Scifleet, est en Blender, FBX et OBJ sans licence énoncée pour eux ; la conversion en GLB serait de toute façon une transformation), Hayabusa2 (aucune publication officielle trouvée) et la station Tiangong (aucune publication officielle, seulement des ventes de tiers). Mir et Gateway ont un modèle de la NASA mais ne sont pas en orbite aujourd'hui : aucune cible dans la couche des satellites. La fiche garde sa phrase explicite (« aucun modèle fiable ») plutôt qu'une forme inventée.

**Les pièces nommées.** Une pièce n'est déclarée que si le nom du noeud est sans ambiguïté ET si la mise en évidence a été regardée à l'écran. Trace Gas Orbiter : panneaux solaires, antenne à grand gain, instruments (groupe du fichier), support de Schiaparelli (nœud sans ambiguïté, non visible sous l'angle par défaut). Écartés après mesure : la « plateforme » (`TGO_BUS` est la RACINE de tout le modèle : la colorer colore tout) et les « articulations » (leurs enfants sont les panneaux) ; New Horizons : aucune, `AO_dish` ne désigne pas le grand réflecteur (la mise en évidence ne colore que le sous-réflecteur). Les modèles d'un seul bloc (ISS, JWST, Juno, Voyager, OSIRIS-REx) n'ont pas de noeuds qui permettent mieux : rien n'est ajouté.

**Défaut trouvé et corrigé : les textures sous la politique de production.** Les textures embarquées (PNG, WebP) passent par un `blob:`. L'`ImageBitmapLoader` que three choisit dans Chromium le lit par `fetch`, donc par `connect-src`, qui ne déclare pas `blob:`. `e2e/built-craftInspector.spec.ts` ne jouait que JWST et l'ISS (sans texture) : mesuré, Parker, Rosetta (livrés dans #569) et New Horizons déclenchaient des violations `connect-src blob` sous la CSP de `firebase.json`. `CraftScene` enregistre un plugin qui impose le `TextureLoader` (balise image, `img-src blob:` autorisé), ce que three utilise déjà dans Safari et Firefox anciens ; la CSP n'est PAS relâchée. Les quatre modèles à textures sont maintenant joués sous la CSP et sans elle (12 scénarios).

**La publication additive.** `scripts/static-origin-publish.mjs` (préflight) dit maintenant, en plus, quels fichiers craft sont à AJOUTER et refuse (code 1) un fichier craft déjà en ligne avec un autre contenu. Mesuré le 2026-11-24 : 247 fichiers existants identiques octet pour octet, 8 modèles craft déjà en ligne identiques, 2 à ajouter (`new-horizons.glb`, `exomars-tgo.glb`, 9,2 Mo) ; `wrangler deploy --dry-run` sur le surensemble lit 349 fichiers et n'envoie rien. La publication elle-même n'est PAS faite : elle attend l'autorisation du propriétaire.

### Le coût de la suite e2e : ce qui a été mesuré, ce qui est réalisable, ce qui ne l'est pas (GAL-CI-EFFICIENCY-001, 2026-11-24)

**Un spec neuf n'est plus deviné.** Sur #572, `satelliteTracking.spec.ts` (384 s ramenées à l'EPYC 7763, 2 scénarios) n'était pas dans `e2e/durations.json` : le répartiteur lui prêtait la MÉDIANE (~140 s), la machine 3/11 a fini à 27,7 min sur un 7763 (27,9 min sur la branche, même machine, même fichier réparti) et `ci:health` a dit « enveloppe presque pleine » alors que ce n'était pas le processeur. Trois changements :
- `src/config/e2eShards.test.ts` EXIGE une durée enregistrée pour chaque spec (`unmeasuredFiles`) : `pnpm verify` refuse un spec sans entrée. Falsifié : sur la branche, avant relecture des durées, la garde nommait `satelliteTracking` et `surfacePanelOnDemand`.
- `pnpm e2e:durations --estimate e2e/x.spec.ts=<secondes>` écrit une ESTIMATION, marquée `estimated` dans `durations.json` (repère : 60 s par scénario ; le 90e centile mesuré est 53 s, la médiane 21 s, mais `satelliteTracking` fait 192 s par scénario : une estimation par nombre de scénarios ne suffit donc pas, elle n'est qu'un plancher jusqu'à la première mesure).
- `pnpm e2e:durations --check --run <id>` compare un run (même un seul : les facteurs de processeur déjà écrits servent) à `durations.json` et nomme les specs sans mesure, ceux qui ne tiennent que sur une estimation, et ceux dont la durée a bougé de plus de 50 % ET 60 s (`staleEntries`, testé). Une relecture (`--run`) conserve l'entrée d'un spec ajouté après les runs lus.
Marche à suivre pour un spec neuf : l'estimer, lancer la CI complète de la branche (`gh workflow run ci.yml --ref <branche>`), relire `pnpm e2e:durations --run <id>` dans la même PR.

**Où va le temps** (run `main` 45382628428 et branche 45377880326, 262,9 min de tests ramenées au 7763) : `surfaceImageryEarth` 13,9 min, `buildings` 12,3, `surfaceImagery` 11,3, `a11y-audit` 8,2, `tourPlayer` 8,0, `formationMarker` 7,4, `earthEventsLauncher` 6,5, `satelliteTracking` 6,3. Les trois fichiers désignés par le CTO n'ont AUCUNE attente fixe (`waitForTimeout`) ; leur temps est du travail réel : `buildings` joue sept villes (96 à 180 s chacune : une descente de caméra par ville, chacune un jeu de tuiles différent), `surfaceImageryEarth` des descentes et des comparaisons d'éditions (150 s pour une seule), `a11y-audit` vingt-deux démarrages de 9 à 29 s. La somme de TOUTES les attentes fixes de la suite est de 292 s, une fois chacune.

**Le démarrage est le poste le plus gros, et il est presque entièrement incompressible.** 491 scénarios `test()` (hors paramétrés), 380 démarrent l'application ; 233 d'entre eux partent de la même adresse qu'un scénario précédent du même fichier. À ~9 à 16 s par démarrage en CI (mesuré : un scénario d'audit qui ne fait que démarrer et analyser dure 11 à 12 s ; en local 3,7 à 4,4 s, le même serveur servi ou en développement, donc le temps est du calcul, pas du réseau), ces 233 démarrages valent au plus **35 à 60 minutes, soit 13 à 24 % de la suite : c'est le plafond théorique de la mutualisation, pas un gain**. Il n'est pas atteignable parce que les scénarios qui partagent une adresse partagent rarement un ÉTAT : `earthEventsLauncher` affirme « rien n'est monté au démarrage » et « un import retenu par une porte » (chaque scénario a besoin d'un démarrage vierge), `stellarView`, `surfacePanelOnDemand` et `modes` vérifient l'ordre des chargements, les scénarios de `buildings` routent chacun un autre jeu de tuiles. Partager une page entre des audits d'accessibilité (`a11y-audit`, dix scénarios de bureau) donnerait au mieux 9 démarrages, ~1,4 à 2,4 min (0,5 à 0,9 %), au prix d'un état à remettre à zéro entre deux analyses d'axe dont le résultat dépend de cet état (panneau ouvert, corps ciblé) : **non fait, le risque de faux verdict dépasse le gain**.

**Verdict sur le critère « au moins 10 % du travail cumulé » : NON ATTEINT, et documenté.** Le travail restant à gagner est dans le calcul de la scène elle-même (une descente de caméra, un démarrage), pas dans les attentes ni la structure des fichiers ; le lever demande de changer ce que les scénarios vérifient. Ce qui a été fait pour la variabilité : la répartition suit les durées mesurées de TOUTES les CPU (facteurs 0,62 à 1,17 de l'EPYC 7763), `pnpm e2e:durations --check` distingue désormais une répartition périmée d'un processeur lent (`ci:health` ne le sait toujours pas : il garde son seuil de 24 min), et une garde interdit le retour du cas #572.

**`stellarPermalink.spec.ts:89` (« retour : bouton, Échap, Retour et Suivant du navigateur »).** Passé au réessai une fois sur le run `main` 45382628428 : après `goForward` puis Échap, `#stellar-view` restait présent 30 s (l'Échap n'a pas fermé la vue). Hypothèse la plus plausible lue dans le code : `stellarView.open` ajoute la vue, calcule `renderField`, et seulement ensuite donne le focus à `#stellar-back` ; l'écouteur d'Échap est sur la vue, donc un Échap envoyé avant le focus ne ferme rien. **Non reproduite** : 6 exécutions du scénario à CPU ralenti ×6 puis 4 à ×16 (CDP `Emulation.setCPUThrottlingRate`), 10 sur 10 vertes. Aucune cause ÉTABLIE, donc AUCUNE modification (la correction évidente, attendre le focus avant Échap, masquerait peut-être un défaut du produit sans l'avoir prouvé). Si le défaut revient, le premier geste est de lire l'état (`document.activeElement`) dans l'échec avant d'attendre quoi que ce soit.

**`stellarPermalink.spec.ts:89` : cause ÉTABLIE et corrigée (GAL-EARTH-ATMOSPHERE-002, 2026-11-27).** Revenu deux fois (runs 45885343865 et 45916089589, sur des branches qui ne touchent pas la vue), toujours au même pas, focus sur `<body>` dans l'instantané de l'échec. La cause n'est pas l'ouverture de la vue (synchrone, elle finit bien par `back.focus()`) mais le bouton **Partager**, que le scénario presse pour lire le cadrage (`solarPose`). En navigateur sans permission, `navigator.clipboard.writeText` refuse de façon ASYNCHRONE, puis le repli (`ui/share.copyToClipboard`) sélectionne un champ temporaire qui prend le focus et le retire : le focus tombait sur `<body>` et n'en revenait pas. Deux défauts se combinaient :
- **Produit** : après un partage par le repli, le clavier ne menait plus nulle part (le focus quitte le bouton pour `<body>`, même sans aucune course). Corrigé : le repli rend le focus à l'élément qui le tenait au moment du repli, qui peut être une surface ouverte entre-temps.
- **Test** : `solarPose` attendait `#share-toast`, mais le toast du partage PRÉCÉDENT reste 2,45 s dans le document ; l'attente pouvait donc rendre la main avant la fin du partage courant (en local, la marge mesurée était d'environ 0,2 s), et le repli tombait après la réouverture par Suivant, prenant le focus de « Retour ». Corrigé : l'ancien toast est marqué, seul le nouveau est attendu (aucun délai, aucun focus déplacé par le test).

**Reproduit de façon déterministe** (refus du presse-papier retardé de 1,5 s, partage, puis Suivant) : avant la correction du produit, focus sur `BODY`, Échap sans effet, vue ouverte (l'échec de la CI à l'identique) ; après, focus sur `#stellar-back`, Échap ferme la vue. **Gardes ajoutées, falsifiées** : le scénario affirme le contrat d'ouverture (`#stellar-back` a le focus) avant Échap (retirer `back.focus()` de `open()` le fait échouer à l'étape 2, message explicite) ; `share.spec.ts` affirme que le repli rend le focus au bouton (retirer la restauration le fait échouer). La première tentative de ce scénario est tracée à la main (`trace-first-attempt.zip`, gardée seulement en cas d'échec : la configuration ne trace que le réessai), avec une sonde passive qui écrit chaque sortie de focus et sa pile à la console de la trace. SUPERSEDED 2026-11-27 : l'hypothèse du paragraphe précédent (« un Échap envoyé avant le focus »).

**Un rouge à heure fixe, trouvé en suivant le run `main` de #574 (45394112985).** `weatherInspector.spec.ts:79` a échoué trois fois sur trois (shard 8/11) : la ligne « Source » de la température affichait « ECMWF ERA5 » là où le test attend « Open-Meteo ». Cause ÉTABLIE et reproduite en local : la scène est épinglée au 2026-11-19 12:00 UTC, et la source d'une donnée météo dépend de son ÂGE par rapport à l'horloge réelle (`core/meteoTimeTravel`, au-delà de 5 jours : l'archive ERA5). Le 2026-11-24 à 12:00 UTC cette date est passée de moins à plus de 5 jours : le fichier est devenu rouge à heure fixe, sans qu'aucun commit y soit pour quelque chose (les runs du matin, avant 12:00 UTC, étaient verts). Correction : la date de la scène est CALCULÉE (la veille à 12:00 UTC, entre un et deux jours : toujours Open-Meteo), jamais écrite. Une première correction, figer l'horloge du navigateur (`page.clock.setFixedTime`), a été essayée puis retirée : elle gèle aussi l'horloge de simulation, et un autre scénario du même fichier (`a click picks the point…`, marqueur à 43 px de sa cible) a passé au réessai dans la campagne de qualification ; la cause n'est pas prouvée, la correction par la date calculée n'a pas ce risque. **Limite** : d'autres specs épinglent une date proche (`permalinks`, `historyScenarios`, `cloudComplementScenarios`) ; ils n'affirment pas de fournisseur de données et sont restés verts, mais la même dérive les concernerait s'ils le faisaient.


### La visite guidée du voisinage solaire (GAL-UNIVERSE-005, 2026-11-24)

Une suite de sept arrêts DANS la vue 3D du voisinage (`ui/stellarView`) : du Soleil aux étoiles les plus remarquables du catalogue, avec ce que les données disent de chacune et la NATURE de chaque information. Elle réutilise la vue, son curseur de temps, sa fiche, son adresse et l'instantané de la NASA Exoplanet Archive ; elle ajoute un morceau chargé à la demande, aucun renderer, aucune boucle.

**Le parcours** (`registry/stellar-visits/neighbours.json`, quatre langues par texte) : 1. le Soleil et l'espace entre les étoiles (l'échelle : tout le Système solaire tient dans un point ; ici une unité vaut un parsec, rien n'est comprimé, contrairement à la vue du Système solaire) ; 2. l'étoile la plus proche ; 3. celle qui bouge le plus vite sur le ciel (le temps est déplacé de 6 000 ans : position CALCULÉE) ; 4. la plus brillante (un système double dont une naine blanche) ; 5 et 6. deux étoiles à planètes cataloguées (epsilon Eridani, tau Ceti) ; 7. la plus rapide selon la ligne de visée (+5 000 ans, et la limite du mouvement rectiligne). Quatre arrêts sur sept choisissent leur étoile par une RÈGLE lue dans les données (`nearest`, `fastestProperMotion`, `brightest`, `fastestRadial`), jamais par un rang.

**Aucun nombre n'est écrit dans un texte.** Les phrases portent des emplacements (`{ly}`, `{pm}`, `{planets}`…) que `core/stellarVisit` remplit depuis `neighbours.json` et `exoplanets.json`. `core/stellarVisit.test.ts` confronte CHAQUE étape aux fichiers livrés : l'étoile existe, ce que le texte suppose (des planètes dans l'archive, un type spectral D, une vitesse radiale) est vrai, tout emplacement employé se remplit, les quatre langues portent les mêmes emplacements, aucun tiret cadratin. Une régénération des données qui rendrait un texte faux fait échouer ce test.

**Ce que dit chaque arrêt, et ce qu'il ne dit pas.** Le panneau liste, pour l'étoile : distance, type spectral, mouvement propre, vitesse radiale, et le nombre de planètes que l'archive liste (jamais plus de ce que l'archive donne). Un bloc « Comment lire cet arrêt » sépare : MESURÉ (position, mouvement, vitesse radiale, type : Gaia DR3 ou HYG), CATALOGUÉ (les planètes de l'archive, avec la date de l'instantané), CALCULÉ (la position à une autre année : mouvement rectiligne, uniquement les arrêts qui déplacent le temps), ILLUSTRATIF (les points sont des symboles, aucune planète, texture ni surface n'est dessinée), INCONNU (le rayon, la masse et l'âge ne sont pas dans les données de la vue). Aucune planète n'est dessinée ; une étoile sans vitesse radiale publiée ne reçoit pas de ligne inventée.

**Un défaut évité de justesse, et sa garde.** La première correspondance entre une étoile voisine et l'archive tolérait 120″ de direction et 10 % de distance : elle ne reconnaissait PAS Barnard (l'archive donne sa position à une époque récente, 161″ plus loin que J2000 à 10,4″ par an) et la visite aurait écrit « planètes listées par l'archive : aucune » alors que l'archive en liste quatre. Elle ne reconnaissait pas non plus GJ 411 (Lalande 21185), dont la distance publiée dans l'archive est de 5,68 pc pour 2,55 pc dans le catalogue. Le rapprochement se fait maintenant par la direction seule, avec une tolérance qui suit le mouvement propre (60″ + 30 ans de mouvement propre), jamais par le nom ni la distance ; `stellarVisit.test.ts` porte un oracle indépendant de neuf couples (étoile, hôte) écrits à la main, et il a été falsifié (tolérance fixée à 120″ : Barnard échoue).

**Interconnexion et sortie.** Entrées : le bouton « Visite guidée » de la vue, le bouton des Réglages (`#stellar-visit-open`), un lien `?view=neighbourhood&visit=neighbours&step=<n>`. L'adresse (`core/stellarPermalink`) a deux clés de plus, `visit` et `step` ; `visit` l'emporte sur `star` et `t` à l'ouverture, puisque la visite fixe l'étoile et le temps de chaque arrêt ; une visite inconnue est dite (`sv.visit.unknown`) et retirée de l'adresse, une étape hors visite est ramenée à la dernière. « Quitter la visite et explorer librement » laisse la vue ouverte et libre (la liste des étoiles revient, l'adresse perd `visit`) et « Reprendre » revient au MÊME arrêt ; « Terminer » défait le panneau et rend le focus à « Retour au Système solaire » ; fermer la vue (bouton, Échap, Retour du navigateur) défait la visite avec elle. Les fiches, le curseur et les contrôles de la vue restent ceux de la vue.

**Cadrage.** La vue gagne `frameOn` : un glissement de caméra de 1,1 s (immédiat sous `prefers-reduced-motion`) vers l'étoile de l'arrêt, à la distance qu'il demande, en gardant l'azimut ; un geste du visiteur l'interrompt. C'est dans la boucle de rendu existante : aucun minuteur, rien à défaire.

**Coût.** Le démarrage ne grossit que de 361 o (le bouton des Réglages et sa phrase) ; `worst-case-all` garde 11 673 o de marge (≥ 10 Kio). Le morceau `stellarVisit` (21 Kio, dont les sept arrêts en quatre langues) n'est chargé qu'à la première visite ; l'archive d'exoplanètes (613 Ko) n'est lue qu'alors, en arrière-plan, et sa panne est DITE (`sv.visit.noArchive`) au lieu de masquer le nombre de planètes. Piège payé : le greffon `deriveRegistryText` de `vite.config.ts` retire du navigateur les langues autres que l'anglais de toute fiche du registre ; les tests Vitest (voie SSR) ne le voyaient pas et la visite n'apparaissait pas dans le navigateur (`parseVisit` refusait la fiche sans ses quatre langues) : `stellar-visits` est exclu comme `tours` et `craft`.

**Preuves.** `e2e/stellarVisit.spec.ts` (Chromium : rien téléchargé avant la demande, les sept arrêts, quitter et reprendre, lien et lien inconnu, clavier seul, axe, français, téléphone), `e2e/device-stellarVisit.spec.ts` (Pixel 7 et iPhone 15 émulés), falsifiés (le temps non déplacé fait échouer le parcours ; la tolérance de 120″ fait échouer le test des données). **NON mesuré** : la fluidité du glissement sur un vrai GPU ; un vrai doigt ; l'exactitude de `exoplanets.json` lui-même (voir ci-dessous).

**Trois divergences de distance entre l'archive et le catalogue des voisines, établies et NON corrigées.** Dans `exoplanets.json`, GJ 411 (Lalande 21185) est à 5,68 pc, GJ 273 (étoile de Luyten) à 5,92 pc et Gl 725 B à 6,84 pc, pour 2,55, 3,79 et 3,52 pc dans le catalogue des voisines (Gaia DR3). **Cause localisée** : le générateur est fidèle, ces valeurs sont celles de la colonne `sy_dist` du CSV brut de l'instantané du 2026-11-03 (`.cache/exoplanets/pscomppars.csv` : 5,675773, 5,921535 et 6,842357 pc) ; l'écart est dans l'archive. **Pourquoi l'archive les publie ainsi n'est PAS établi** (aucune preuve ici de laquelle des deux valeurs est la bonne pour l'usage de l'archive), donc aucune donnée n'est modifiée. Ce que la visite fait : elle affiche toujours la distance du catalogue des voisines, jamais celle de l'archive, et reconnaît l'hôte par sa direction seule (la distance aurait refusé à Lalande 21185 ses deux planètes). `stellarVisit.test.ts` nomme les trois hôtes et fait échouer tout NOUVEL écart de plus de 10 % : un écart inconnu se voit au prochain instantané.

**Rapprochement sans ambiguïté, vérifié.** Chaque hôte de l'archive reconnu l'est par UN SEUL système du catalogue (test d'injectivité sur les 61 étoiles et 4 847 hôtes), et un système qui porte plusieurs hôtes (Struve 2398 A et B : Gl 725 A et B, une planète chacun) les compte une fois chacun. Marge relevée : la plus grande séparation retenue est celle de Barnard (161″ pour une tolérance de 371″) ; la tolérance moyenne d'une étoile peu rapide est de 60 à 100″.


### Explorer un système stellaire (GAL-UNIVERSE-006, 2026-11-25)

Le dernier niveau du parcours d'échelle : Système solaire → voisinage solaire en 3D → **le système d'une étoile**, ses composantes et les orbites de ses planètes cataloguées → retour. Entrée : le bouton « Explorer ce système » de la fiche d'une étoile dans la vue du voisinage (`#stellar-explore`), ou une adresse `?view=neighbourhood&star=<id>&explore=1[&planet=<id>]`. Une scène PILOTÉE PAR LES DONNÉES, aucune scène par étoile : les 48 repères du voisinage s'explorent tous de la même façon.

**Une scène, un renderer, une boucle.** `components/stellar/SystemScene` est une `THREE.Scene` à part, dessinée DANS le rendu de remplacement de la vue du voisinage : `ui/stellarView` prête ce rendu à l'exploration (`ExplorerHost.setRender`) et le reprend à la fermeture. L'exploration (`ui/systemExplorer`, morceau `systemExplorer`, 26,9 Ko plus 1,6 Ko de CSS) pose son DOM dans la vue du voisinage, dont les éléments sont masqués (`.sv-exploring`) mais jamais retirés : la sélection, le curseur de temps et la caméra du voisinage sont ceux qu'on retrouve. Elle reprend les boîtes `sv-*` de la vue (même identité visuelle).

**Les données, sans nouveau fournisseur** (`core/exoplanetSystems.ts`, pur, 24 tests) :
- les **composantes** : le catalogue des voisines (`neighbours.json`, Gaia DR3 ou HYG), groupées comme dans la vue (séparation sous 60″) ;
- les **planètes et l'étoile hôte** : un second instantané, DÉTAILLÉ, de la même table de la NASA Exoplanet Archive (`pnpm exoplanets:systems`, `scripts/generate-exoplanet-systems.mjs`, `public/assets/sky/systems/` (fichiers `00.json` à `31.json`), 32 paquets d'environ 32 Ko répartis par le hachage FNV-1a du nom d'hôte, `bucketOf`) : période, demi-grand axe, excentricité, inclinaison, rayon, masse ET sa nature (`pl_bmassprov` : masse vraie, masse minimale m sin i), type, température, rayon et masse de l'étoile. `exoplanets.json` (couche du ciel, fiche, visite) n'est PAS modifié ; un test confronte les planètes des hôtes du voisinage entre les deux instantanés (identiques le 2026-11-25) ;
- **la nature de chaque valeur** : la table composite comble des trous par un calcul de l'archive, que la colonne `<paramètre>_reflink` signale (« Calculated Value ») ; chaque valeur porte ce drapeau. Mesuré le 2026-11-25 : les 47 planètes à moins de 5,5 pc ont toutes un rayon CALCULÉ (relation masse-rayon), aucun mesuré (test). La vue dit « calculé par l'archive », « dérivé ici » (troisième loi de Kepler quand le demi-grand axe manque et que la période et la masse de l'étoile sont publiées), ou « non publié » ;
- **la correspondance étoile ↔ hôte** est celle de la visite (`core/stellarVisit.archiveMatches`, direction seule, tolérance qui suit le mouvement propre, garde des divergences de distance de #576), départagée entre composantes d'un même système par la plus petite séparation à l'époque de l'archive (`hostsByMember` ; Struve 2398 A et B sont à 12″ et leurs tolérances se recouvrent). Oracle écrit à la main de neuf couples, dont Gl 725 A et Gl 725 B.

**Ce qui est dessiné, et ce qui ne l'est pas.** 1 unité = 1 UA, la primaire à l'origine, le plan XY est le PLAN DU CIEL vu de la Terre (x vers l'ouest, y vers le nord).
- Une composante est à sa position projetée MESURÉE (positions du catalogue × distance ; une seconde d'arc à un parsec vaut une UA par définition) ; la fiche donne la séparation projetée, un minimum, la distance le long de la ligne de visée étant inconnue.
- Une étoile est une sphère à son rayon publié (rayon solaire nominal de l'IAU) quand l'archive le donne, plus un point de taille écran constante (symbolique, dit).
- Une orbite est une BANDE du périastre a(1 − e) à l'apoastre a(1 + e) ; un cercle plein pour une excentricité publiée nulle (souvent fixée à zéro par l'ajustement, la fiche le dit) ; un cercle en tirets pour une excentricité non publiée ; rien pour une planète sans demi-grand axe ni moyen de le dériver (fiche seulement). **Aucune ellipse orientée** : l'argument du périastre (ω) se compte depuis le nœud ascendant, dont la longitude (Ω) n'a aucune colonne dans la table composite (schéma TAP `TAP_SCHEMA.columns` lu le 2026-11-25 : `pl_orbper`, `pl_orbsmax`, `pl_orbeccen`, `pl_orbincl`, `pl_orblper`, `pl_orbtper`, rien pour Ω) ; deux ellipses tournées chacune par son ω seraient donc une disposition relative inventée. Toutes les orbites sont **de face** (inclinaison rarement publiée, jamais avec le nœud).
- **Aucune planète n'est placée sur son orbite**. L'instant du périastre (`pl_orbtper`) est publié pour certaines planètes et donnerait la distance à l'étoile à une date, mais pas la DIRECTION sur une orbite dont l'orientation est inconnue : rien n'est placé. Le nom marque l'orbite, la fiche le dit.
- Comparaison : les orbites des huit planètes du Système solaire à la même échelle, demi-grands axes LUS dans le registre (`realData.distanceAU`, NSSDCA), cercles gris en tirets nommés « (Système solaire) ».
- Un système sans planète cataloguée (Sirius) ou sans orbite représentable est une vue DOCUMENTAIRE : les étoiles, et la phrase « l'archive ne liste aucune planète pour ce système (instantané du …). Cela ne veut pas dire qu'il n'en a pas. »

**Les quatre cas qualifiés, choisis sur les données livrées** (tests unitaires et navigateur) : Proxima Centauri (système proche, deux orbites, l'archive compte trois étoiles là où le catalogue fait de Proxima un repère à part, et le dit) ; l'étoile de Barnard (quatre planètes, quatre bandes) ; Struve 2398 (deux étoiles, une planète chacune, à leur séparation projetée) ; GJ 1002 (demi-grands axes sans excentricité : orbite incomplète, en tirets) ; plus Sirius (deux étoiles, aucune planète : documentaire).

**Le parcours.** Clic ou tap sur une étoile ou une orbite (une bande se choisit en touchant son intérieur) ; liste de boutons (`aria-pressed`) qui donne le même accès ; fiche (paramètres et leur nature) ; tableau de comparaison des planètes (`<details>`) ; « Comment lire cette vue » (mesuré, catalogué, dérivé, illustratif, inconnu) ; sources datées et remerciement exigé par l'archive, verbatim. Arrivée : un recul géométrique de 0,9 s (immédiat sous mouvement réduit) jusqu'au cadrage de l'étoile, ou du système entier quand il a plusieurs étoiles. Clavier : flèches, + et −, Origine (tout le système), Échap (retour au VOISINAGE seulement ; un second Échap ferme la vue). Quatre langues (`sx.*`, `dict-card-*`). Téléphone : volet bas, cadrage dans la zone libre.

**L'adresse et l'historique** (`core/stellarPermalink`, deux clés de plus : `explore=1`, valable seulement avec `star`, et `planet=<id>`). Ouvrir par un geste ajoute UNE entrée ; le Retour du navigateur ramène au voisinage, l'étoile toujours choisie ; Suivant rouvre l'exploration. **Défaut trouvé par le test navigateur et corrigé** : après Suivant, fermer l'exploration réécrivait l'entrée au lieu de la retirer, et fermer ensuite la vue la ROUVRAIT (le Retour qu'elle émettait retombait sur une entrée du voisinage) ; une exploration ramenée par l'historique sait désormais que son entrée a un prédécesseur.

**Coût, mesuré.** Démarrage : +326 octets (la carte des morceaux préchargés) ; `worst-case-all` 1 254 399 o, marge **51 601 o** (objectif 30 Kio). Première exploration : 26,9 Ko de code, 1,6 Ko de CSS, un paquet de 33,6 Ko (Barnard), plus `exoplanets.json` s'il n'a pas déjà été lu par la visite (la correspondance en a besoin). Build servi, GPU de bureau (RTX 5070 Ti, Direct3D 11), 1 280 × 800 : 60 images/s à l'arrêt et en rotation continue (p95 16,8 ms), comme la vue du voisinage ; ouverture en 73 à 122 ms. **Libération** : trois cycles ouverture-fermeture, tampons WebGL vivants 33 → 62 → 33, VAO 27 → 45 → 27, aucune texture créée (compte des appels `create*`/`delete*` du contexte) ; `SystemScene.test.ts` vérifie la libération de chaque géométrie et de chaque matériau, anneaux de comparaison compris.

**Preuves.** `core/exoplanetSystems.test.ts` (paquets, provenance, règles de représentation, Kepler, masses, oracle des hôtes, quatre systèmes) ; `components/stellar/SystemScene.test.ts` (orbites, choix dans une bande, mise en évidence, libération) ; `e2e/systemExplorer.spec.ts` (Chromium : parcours complet depuis les Réglages, rien téléchargé avant la demande, vrai clic sur une orbite, nature des valeurs, comparaison, axe, Retour et Suivant, Échap ; les quatre systèmes et le clavier seul ; téléphone en français sans débordement) ; `e2e/device-systemExplorer.spec.ts` (Pixel 7 et iPhone 15 émulés, tap sur une orbite, hors CI) ; les 85 scénarios existants du voisinage, de son adresse, de sa visite, des étoiles voisines et des exoplanètes, rejoués verts.

**Constaté et corrigé à côté.** La fiche d'un système du ciel (`ui/exoplanetCard`) affichait le rayon des planètes comme une valeur : elle dit maintenant que, pour une planète trouvée par vitesse radiale, il est le plus souvent calculé par l'archive. `exoplanets.json` ne porte pas le drapeau par valeur ; le changer serait une modification de son format, non faite ici.

**Limites.** Seuls les systèmes du voisinage à 5 pc s'explorent (48 repères) : le modèle et la scène prennent n'importe quel hôte de l'archive, mais aucune entrée n'est encore câblée depuis la fiche d'un système du ciel lointain. (SUPERSEDED 2026-11-25 : voir § « Explorer un système depuis le ciel ».) Pas de positions instantanées, pas d'orientation d'orbite, pas d'orbites des étoiles doubles (non publiées dans les données intégrées). Aucune mesure sur téléphone réel ni sur GPU de téléphone. Le type spectral du catalogue et celui de l'archive peuvent différer (Struve 2398 A : K5 dans HYG, M3 dans l'archive) : la fiche montre les deux, chacun avec sa source.

**La CI passe de onze à quatorze machines (même PR, décision du CTO du 2026-11-25).** Un worker par machine, seuils de 24 et 30 min inchangés, chaque spec joué une fois (`e2eShards.test.ts`). Le travail cumulé relevé sur les campagnes `45643597477` et `45625784356` (269,0 min de tests ramenées à l'EPYC 7763, plus aucune estimation dans `e2e/durations.json`) ne tenait plus sur onze : 24,5 min prédites pour le pire shard. Comparé par `scripts/e2e-shard.mjs` : 12 machines donnent 22,5 min (24,1 sur le Xeon 8370C, le plus lent servi), 13 donnent 20,8 (22,3), 14 donnent 19,8 (21,2) ; au-delà, le pire shard est un fichier seul (`surfaceImageryEarth.spec.ts`, 19,8 min). Coût : aucun (runners standard d'un dépôt public, gratuits) ; 16 jobs par run, sous la limite de 20 jobs simultanés du plan Free. Le raisonnement et ses sources sont dans le commentaire de la matrice de `ci.yml`, son propriétaire.

**Le réessai de `e2e/events.spec.ts:12`, cause établie.** Le scénario attendait la date dans le champ puis lisait AUSSITÔT l'adresse. Instrumenté (8 passages, 4 workers, sans réessai) : l'adresse porte la bonne date 0,1 à 0,8 s après le champ, à chaque fois ; la lire tout de suite échouait 3 fois sur 8. Le produit converge, le test attend donc cette condition (`expect.poll`, borne de 15 s, aucune durée fixe) : 8 sur 8 sous la même charge. Falsifié deux fois : une adresse qui n'écrit plus la date (`null`) et une date attendue fausse font échouer le scénario.


### Explorer un système depuis le ciel (GAL-UNIVERSE-007, 2026-11-25)

SUPERSEDED 2026-11-25, dans le § précédent : la limite « aucune entrée n'est encore câblée depuis la fiche d'un système du ciel lointain ». La fiche d'un système de la couche des exoplanètes porte « Explorer ce système » (`#exo-card-explore`), et l'adresse `?view=system&host=<id>[&planet=<id>]` l'ouvre d'une session neuve.

**Une seule architecture d'exploration.** L'exploration est celle de GAL-UNIVERSE-006 : `ui/systemExplorer`, `SystemScene`, le modèle `core/exoplanetSystems`. `ui/systemExplorer` reçoit maintenant l'un de deux sujets : un système du voisinage (`system`), ou l'hôte de l'archive EFFECTIVEMENT choisi dans le ciel (`skyHost` : l'identifiant de la ligne du ciel, et un seul paquet, celui de son nom). `ui/systemView` (morceau `systemView`, 4,3 Ko) n'est que l'ENVELOPPE pour l'entrée depuis le ciel, ce que la vue du voisinage fait déjà pour la sienne : rendu de remplacement de l'application (un renderer, une boucle), scène solaire masquée et inerte (`ui/stellarMask`), adresse, historique (une entrée par geste, Retour et Suivant, `claimHistory`), retour à l'observation d'origine. Au retour, la fiche du MÊME système se rouvre, recentrée par `ui/cardCentering` ; la caméra solaire n'a pas bougé (la simulation est figée pendant le rendu de remplacement).

**Unifier voisinage et ciel.** Un hôte du ciel qui est une étoile voisine (`neighbourSystemOf`, la même règle `hostsByMember` que la visite) s'explore avec ses composantes du catalogue des voisines : eps Eri ouvre « Ran », Gl 725 B ouvre Struve 2398 avec ses deux étoiles. Les autres sont connus de l'archive seule (`buildHostModel`) : une composante, l'hôte, avec la distance (`sy_dist`), le type et les paramètres de l'archive ; aucune vitesse radiale ni incertitude n'est inventée. Les textes de la fiche, de l'aide, de « Comment lire cette vue » et des sources se déclinent pour ce cas (`sx.*Sky`) : ils ne parlent ni du catalogue du voisinage ni de Gaia.

**Ce qui n'est pas inventé.**
- **Systèmes multiples** : l'archive donne le NOMBRE d'étoiles (`sy_snum`), jamais leurs positions ; seul l'hôte est dessiné, et la fiche dit le compte (« L'archive compte 2 étoiles dans ce système »).
- **Circumbinaires** : une planète que l'archive range comme circumbinaire (`cb_flag`) tourne autour d'un COUPLE dont les positions ne sont pas dans les données. La composante porte `circumbinary` ; `SystemScene` ne dessine alors aucune sphère d'étoile au centre de ses orbites (le point reste, symbolique), et la fiche le dit, sans la phrase du rayon dessiné. 43 hôtes du ciel sont dans ce cas (relevé du 2026-11-25).
- **Incomplets** : une planète sans demi-grand axe ni masse d'étoile pour le dériver reste dans la liste, « orbite non dessinée » (8 hôtes du ciel, des microlentilles surtout).
- **Absent de l'instantané détaillé** : les deux instantanés partagent leurs identifiants (même table, noms d'hôte de l'archive) ; lus à des dates différentes, UN hôte du ciel manque au détaillé, Gliese 48, et un test le nomme. Son exploration est documentaire et dit pourquoi. Sur les hôtes communs, plus de 99 % listent exactement les mêmes planètes (test).

**Couverture et découverte.** Tous les hôtes de la couche du ciel s'explorent (4 847 au 2026-11-25), par un clic sur leur anneau ou par la recherche existante (`#exoplanets-search`, un nom d'hôte ouvre la fiche). Rien n'est chargé au démarrage : `exoplanets.json` est celui que la couche a déjà lu (pas relu : `skyArchive`), sinon lu une fois pour une adresse ; un seul paquet de l'instantané détaillé par exploration ; `neighbours.json` (7,9 ko) une fois, pour le rattachement au voisinage. Les identifiants d'hôte (`starSlug`) sont tous distincts sur le fichier du ciel (test). Architectures qualifiées, choisies dans les données livrées : TRAPPIST-1 (sept planètes en transit), HR 8799 (imagerie directe, une excentricité non publiée), Kepler-47 (trois planètes circumbinaires, deux étoiles), KMT-2024-BLG-0404L (microlentille, une orbite non dessinable), eps Eri (étoile voisine choisie dans le ciel), Gliese 48 (absent du détaillé).

**Provenance et pérennité.** `exoplanets:systems` est sondé par le guetteur de dérive (`scripts/check-data-drift.mjs`, workflow `data-drift.yml`) : `--check` relit l'archive sur le runner et compare sans les dates de lecture (`drift-compare.mjs`) ; une dérive ouvre l'issue, jamais un rafraîchissement silencieux. Les deux instantanés sont conservés tels quels.

**Coût, mesuré.** Démarrage : +803 octets (lecture de `view=system`, le câblage de l'entrée dans `ui/skyLayerToggles`) ; `worst-case-all` 1 255 202 o, marge **50 798 o** (objectif 30 Kio). Morceaux à la demande : `systemView` 4,3 Ko, `exoplanetSystems` 4,0 Ko (partagé), `systemExplorer` 24,9 Ko. `spectralColour` est sorti de `NeighbourhoodScene` pour qu'une exploration ouverte depuis le ciel ne télécharge pas la scène du voisinage.

**Preuves.** `core/exoplanetSystems.test.ts` (modèle d'hôte, circumbinaire, absent, microlentille, rattachement au voisinage, cohérence des deux instantanés) ; `core/stellarPermalink.test.ts` (adresse `view=system`, identifiants distincts) ; `SystemScene.test.ts` (aucune sphère pour un couple) ; `e2e/skySystemExplorer.spec.ts` (Chromium : fiche du ciel → exploration → retour à la MÊME fiche, Retour et Suivant, axe ; six architectures par lien, hôte inconnu nettoyé ; téléphone en français sans débordement).

**L'historique, corrigé avant fusion.** Deux défauts de l'enveloppe, trouvés en revue et reproduits par le test avant correction : (1) une exploration ramenée par Suivant perdait le fait que son entrée a un prédécesseur (la fin asynchrone de l'ouverture remettait `pushed` à faux), donc la fermer RÉÉCRIVAIT l'entrée au lieu de la retirer, et Suivant ne ramenait plus rien ; l'ouverture reçoit maintenant ce fait (`historyEntry`), comme l'exploration de la vue du voisinage ; (2) un Retour pendant une ouverture dont les données tardaient ne l'annulait pas : l'exploration s'ouvrait ensuite et réécrivait l'adresse. Chaque ouverture porte un jeton, tout mouvement d'historique l'annule, et une ouverture annulée se défait sans toucher à l'adresse ni rouvrir la fiche. `e2e/skySystemExplorer.spec.ts` (« historique », paquet retenu par une route) falsifié pour chacun. (3) Un Retour puis un Suivant pendant que le premier paquet attend lançaient une seconde ouverture alors que la première tenait encore la vue : son nettoyage tardif retirait le rendu, la classe et les masques de la plus récente (la scène solaire réapparaissait sous l'exploration). Le rendu de remplacement, les masques et `stellar-view-active` ont maintenant UN propriétaire (`holder`) : une ouverture annulée les rend tout de suite (pas d'écran vide durable), son nettoyage tardif ne touche plus qu'à sa racine et à son exploration (libérée par `close()`). Scénario « cycle de vie », réponses libérées dans les deux ordres, falsifié sur l'ancien code (écran vide durable) puis sans les gardes d'autorité (session récente défaite).

**Limites.** Pas de vol animé entre le ciel et l'exploration (une ouverture, comme depuis le voisinage). Les 19 hôtes de l'instantané détaillé absents de l'instantané du ciel (ajoutés à l'archive entre les deux lectures) ne sont pas sélectionnables dans le ciel. Aucune mesure sur téléphone réel.


### La Terre du jour après Suomi NPP, et ce que la descente n'a PAS montré (GAL-EARTH-DETAIL-001, 2026-11-24)

**Le défaut constaté et corrigé : la Terre du jour retombait sur Blue Marble sans le dire.** Le réglage « Sol de la Terre au jour de la scène (VIIRS) » ne lisait que Suomi NPP. La NOAA a cessé de le distribuer le 2026-11-02 (dimension GIBS relue le 2026-11-24 : `…/2026-07-16/2026-11-02/P1D`) ; or GIBS rend 404 sans en-tête CORS pour tout jour absent de la dimension, et le sélecteur de jour ne demande jamais un jour qu'il n'a pas vu publié : pour TOUTE date de la scène à partir du 2026-11-03, le réglage tombait donc sur la mosaïque Blue Marble, sans autre signe que le bandeau. Mesuré le même jour : NOAA-21 (depuis 2023-02-10) et NOAA-20 (depuis 2018-01-05) publient jusqu'au 2026-11-24, même grille de 250 m (niveaux 3 à 8, JPEG), tuiles en 200 avec `Access-Control-Allow-Origin: *`.

**La correction** (`config/surfaceTilesets.ts`, deux fiches de plus : `earth-gibs-viirs-noaa21-truecolor-250m` et `…-noaa20-…`, copies de la fiche SNPP dont seuls la couche, la mission, la date de début et le crédit changent). Une CHAÎNE de couches datées par corps (`DATED_SURFACE_CHAIN`), la même que celle des nuages (`core/layerSource.resolveCloudSources`) : Suomi NPP jusqu'à son dernier jour SAIN mesuré (`GIBS_SNPP_LAST_HEALTHY_DATE`, 2026-10-02 : au-delà il publie des images dégradées), puis NOAA-21, puis NOAA-20 ; un jour que personne ne publie retombe toujours sur la mosaïque. `createDatedChooser` lit UNE dimension par couche et rend la première couche de la chaîne qui publie le jour ; une couche encore en lecture arrête le choix (jamais une image moins bonne qui change à l'arrivée de la meilleure), une lecture ratée est sautée. La fiche SNPP a désormais une fin (2026-11-02) : seule une couche encore publiée peut être « en cours ». Le bandeau nomme le satellite et le jour (« NOAA-21 VIIRS », 20 novembre 2026). Falsifié : réduire la chaîne à sa première couche fait échouer le scénario navigateur.

**Preuves.** `surfaceTilesets.test.ts` (chaîne : relais après l'arrêt, jours sains de SNPP, NOAA-20 pour un trou, couche en lecture, lecture ratée, même grille et mêmes niveaux) ; `e2e/surfaceImageryEarth.spec.ts` (un scénario de plus, NOAA-21 le 2026-11-20 ; les scénarios SNPP passent sur un jour sain, 2026-09-20, et le scénario du trou sert les trois dimensions avec le même trou).

**Ce que la descente continue n'a PAS montré.** Descentes réelles (production, rendu logiciel, `?debug-surface`, 2026-11-20 12:00 UTC) de l'orbite à 4 km sur Paris, de dix hauteurs : aucune discontinuité de couche, aucun trou durable, aucune disparition brutale relevée DANS LES CADRAGES OBTENUS (vue oblique, lecture sur capture réduite, pas une mesure d'image) ; quelques requêtes EOX ont échoué pendant la descente (trois relevées, niveaux 5 à 8), sans cause analysée. **Le ciel de Paris ce jour-là ne portait pas de nuage dans les cadrages obtenus** : la distinction entre défaut de rendu et limite des observations n'a donc PAS été établie sur une région nuageuse, et rien n'est modifié dans la coque des nuages. Ce qui est lu dans le code, sans conclusion visuelle : la coque est à 1,01 rayon (64 km d'altitude de représentation pour des sommets réels de 10 à 12 km, `LAYER_RADIUS_SCALE`, exagération assumée pour la lisibilité depuis l'orbite), la couche est à double face (elle ne disparaît pas quand la caméra passe sous 64 km) et son crépuscule suit l'altitude réelle (`twilightWrapAtAltitude`, 10 km). Un faux défaut évité : la sonde `?debug-surface` affiche `sol −4856 m` à Paris ; ce n'est pas le terrain mais l'ellipsoïde (6 366,1 km à 48,86° de latitude contre 6 371,0 km pour le rayon moyen de référence), et l'altitude négative de la caméra à 1 km est donc de 3,1 km au-dessus du sol.

**Limites, dites.** (1) Aucune région nuageuse, océanique ni urbaine n'a été comparée avant/après aux mêmes cadrages : il n'y a pas de « après » pour la coque des nuages puisqu'elle n'est pas modifiée, et le seul changement visuel (la Terre du jour après le 2026-11-02) ne se voit que sur ce réglage, éteint par défaut. (2) La résolution reste celle des sources : 250 m par pixel servi pour VIIRS (375 m pour le capteur, dit par la fiche), 10 m pour Sentinel-2 annuel d'EOX. (3) Le comblement d'un jour par la couche voisine dans la chaîne (NOAA-21 pour un trou de SNPP) change de satellite d'un jour à l'autre : le bandeau le dit, la teinte peut différer.

### Les nuages réels pendant la descente : ce qui les faisait disparaître, et pourquoi le fond du jour les garde (GAL-EARTH-CLOUD-IMMERSION-001, 2026-11-24)

Ce paragraphe complète le précédent : la descente est maintenant reproduite sur des régions RÉELLEMENT nuageuses. Rien n'est modifié dans la coque des nuages (1,01 rayon, `LAYER_RADIUS_SCALE`) ni dans la règle de grossissement (`core/dataMagnification.ts`).

**Les régions, choisies sur la source.** NOAA-21, 2026-11-20, image mondiale 2 048 × 1 024 de GIBS, couverture mesurée par cellules de 10° (pixels clairs désaturés, sans donnée exclu) puis relue sur imagette. Écartée : le plateau russe (50 à 60° N, 40 à 50° E, 95 % de pixels clairs), où neige et nuages se confondent. Retenues : **Brasília**, 20 à 10° S et 50 à 40° O, 52 % de pixels nuageux, cumulus de convection sur sol vert (continentale) ; **îles Kerguelen**, cellule 50 à 40° S et 60 à 70° E, 92 %, un cyclone de l'Océan Austral (océanique). Dates de scène : 2026-11-20 16:30 UTC (Brasília) et 07:20 UTC (Kerguelen), soit à peu près midi local pour la seconde. Banc : `node scripts/measure-cloud-descent.mjs` (vrai GPU `--use-angle=d3d11`, 1 280 × 800, visites coupées ; une capture, l'altitude de la sonde `?debug-surface` et le réseau par hôte à chaque cran de molette ; `--mode educ|explo`, `--clouds on|off`, `--base daily`) ; les captures vont dans `reports/cloud-descent/` (ignoré par git).

**Le défaut, reproduit (Exploration et Éducatif, deux régions).** Les nuages ne s'effacent pas par accident : deux règles successives les retirent, toutes deux écrites pour de bonnes raisons. (1) La couche « Nuages (NASA) » est UNE image mondiale de 2 048 px, soit 19,7 km par texel sur la coque : elle s'efface entre 3 et 6 pixels d'écran par texel, donc de 5 060 km à 2 530 km de distance (calcul, fenêtre de 800 px, champ de 55°). (2) Sous 1,3 rayon (1 911 km d'altitude) le fond quittait l'image du jour pour la mosaïque annuelle Sentinel-2, sans nuage par construction. Mesuré sur la descente des Kerguelen : cyclone de nuages à 3 189 km, océan uni et plus aucun nuage à 1 264 km, un seul cran de molette plus bas. Sur Brasília, le champ de cumulus à 3 199 km devient un sol sans nuage à 1 274 km. La source n'a pourtant pas ce vide : VIIRS publie les nuages du jour à 250 m par pixel, jusqu'au niveau 8 de la pyramide.

**La coque à 1,01 rayon n'est PAS la cause de ces disparitions** (critère 3). Sa géométrie se calcule : à 64 km d'altitude de représentation pour des sommets réels de 10 à 12 km, un nuage de la coque est décalé de son point de sol de `Δh × tan(z)` (z, angle de visée au sol, approximation plane). Pour l'excès de 54 km d'altitude : 31 km à z = 30°, 54 km à 45°, 93 km à 60°, 200 km à 75°, à comparer au texel de 19,7 km. C'est un décalage géographique réel des nuages de la coque contre le sol près du limbe, visible dans la bande où la coque est affichée (au-dessus de 2 500 km). Il n'explique ni le vide à 1 264 km ni les plaques décrites plus bas : **non corrigé, établi par le calcul seulement, jamais sur une capture** (SUPERSEDED 2026-11-25 : la coque descend désormais de près, § suivant) (aucun repère géographique net n'a été mis en face d'un nuage de la coque). Une coque dont l'altitude suit celle de la caméra serait la représentation multi-échelle à étudier si ce décalage devient une plainte ; elle toucherait l'ombre des nuages, le crépuscule et le plancher de grossissement, d'où un lot à part.

**Ce qui est livré.** Tant que la couche « Nuages (NASA) » est visible et a posé une image observée (`core/cloudsOnScreen`, posé par `ui/realtimeClouds`), le fond du jour (VIIRS, nuages compris, 250 m) reste jusqu'à 1,02 rayon (~127 km d'altitude, où un texel de 244 m vaut 1,5 pixel d'écran), avec entrée à 1,04 (`FAR_BASE_CLOUDS_*` de `core/farBase.ts`, hystérésis). Sentinel-2, sans nuage, reprend dessous. Couche éteinte : rien ne change (1,3 et 1,5). Au passage de ce seuil les tuiles du jour restent sous les nouvelles pendant 2,5 s au plus, puis partent.

**Deux défauts de FOND du moteur de tuiles, trouvés en faisant tenir le fond du jour plus bas, qui valent pour toute bascule.** (a) `attach` ne changeait de jeu sans détacher QUE si le relief était le même. Le relief est cuit sur la grille de l'imagerie : VIIRS (512 px) et Sentinel-2 (256 px) n'ont pas le même, donc la bascule détachait tout, la finesse déclarée au corps retombait à zéro, et le plancher d'approche à celui de la texture livrée. Journal de bascule : r = 1,0118, puis r = 1,0728 (464 km) seize millisecondes plus tard, et la caméra oscillait de part et d'autre (464, 181, 464, 181 km) à chaque cran. C'est la raison d'être de la bascule à 1,3 rayon, très au-dessus de ce plancher, contre laquelle `core/farBase.ts` mettait déjà en garde. `attach` permute désormais le relief sans détacher. (b) Une génération précédente restait en entier tant qu'UNE tuile voulue manquait : avec des tuiles Sentinel-2 lointaines qui ne se posent pas (des échecs du service ont été vus), de grandes plaques blanches de nuages VIIRS restaient posées sur le sol net, mesurées à 19 et 11,7 km au-dessus du Brésil. Une tuile retenue ne reste que si une tuile voulue encore absente ou en fondu la recouvre (emprises en degrés, donc d'une grille à l'autre), et au plus 2,5 s quand la grille change (`STALE_CROSS_GRID_MS`).

**Gardes.** `core/farBase.test.ts` : seuils, hystérésis, sortie au-dessus du plancher de 30 km mesuré sur le jeu du jour, plafond intact. `PlanetarySurfaceEngine.swap.test.ts` : la largeur déclarée ne passe jamais par zéro quand le relief change, une seule tuile absente ne garde que la tuile retenue qui la recouvre, une autre grille est jetée après le délai ; chacun est FALSIFIÉ (moteur d'origine, puis délai supprimé : rouge). Budget de démarrage : 11 594 octets de marge sur `worst-case-all` (plancher 10 240), le code ajouté au démarrage pèse 70 octets et le moteur est un morceau à la demande.

**Mesuré.** Descentes sur GPU réel, production (avant) puis build local (après), même banc. Réseau de la descente de Brasília : tuiles GIBS 23 requêtes et 1,1 Mo contre 112 requêtes et 5,2 Mo, tuiles EOX 627 contre 365 requêtes. Kerguelen : GIBS 30 contre 127 requêtes (1,7 contre 5,2 Mo), EOX 842 contre 714. Soit environ 4 Mo de plus par descente jusqu'au plancher, et moins de Sentinel-2. Aucune erreur de page ni requête en échec dans ces descentes. **Les images par seconde ne tranchent pas** : sur une machine dont le GPU est partagé avec d'autres suites de tests, trois descentes de Brasília par camp, dans les mêmes conditions, ont donné des médianes de 52,5, 60 et 56,9 (avant) contre 17,8, 56,5 et 60 (après), avec des creux de 0,7 à 2,6 i/s dans les deux camps : une dispersion plus grande que l'effet cherché, aucune dégradation reproductible, aucun gain non plus. Planches avant/après : `reports/cloud-descent/comparaisons/` (hors dépôt).

**Limites, dites.** (1) SUPERSEDED 2026-11-25 par le § suivant (nuages régionaux) : sous ~127 km les nuages disparaissent encore : Sentinel-2 est la mosaïque d'une année sans nuage, et le bandeau de source le dit. Étendre la couche nuageuse jusqu'au sol demanderait une couche régionale à 250 m portée par le moteur de tuiles ; les grilles VIIRS et Sentinel-2 diffèrent, il faudrait ou une requête WMS par tuile ou un second moteur, ce que ce lot n'a pas fait. (2) Les nuages du fond du jour sont CUITS dans l'image : blanc de nuage ou de neige (aux Kerguelen la glace est blanche aussi), sans coque ni ombre portée. Le réglage « Garder les nuages et la pluie de près » ne concerne que la coque. (3) Le décalage de la coque est calculé, pas mesuré à l'écran. (4) Le rectangle sombre vu à 3 200 km sur Brasília (tuiles VIIRS plus sombres que la texture livrée, bords en marches d'escalier) est présent avant et après, indépendant de la couche nuages : non traité. (SUPERSEDED 2026-11-26 : cause établie et bord fondu, § « La Terre cohérente de l'orbite au sol ».) (5) Aucun test e2e de rendu n'a été ajouté (rendu logiciel de la CI) ; la logique est tenue par les tests unitaires ci-dessus et les descentes sur GPU réel, et la campagne e2e existante garde l'ancien comportement quand la couche est éteinte ou sans image. (6) Une seule date et deux régions ; ni téléphone, ni autre taille d'écran que 1 280 × 800 : le plancher de la texture livrée monte avec la hauteur d'écran, la sortie à 1,02 reste très au-dessus du plancher de 30 km du jeu du jour, mais ce plancher n'a pas été mesuré sur 4K.

### Les nuages régionaux : la même observation à 250 m, sur le sol fin, et une coque qui descend (GAL-EARTH-CLOUD-REGIONAL-001, 2026-11-25)

SUPERSEDED 2026-11-25, dans le § précédent : la limite (1) (« sous ~127 km les nuages disparaissent encore ») et « La coque à 1,01 rayon n'est PAS la cause » pour la descente rapprochée. Le reste de ce § tient ; le fond du jour jusqu'à 1,02 rayon devient le REPLI, appliqué seulement quand la couche régionale ne sert pas.

**Ce que fait la couche.** Un second moteur de tuiles (`PlanetarySurfaceEngine`, aucun nouveau moteur de rendu) posé sur la coque des nuages par une façade d'hôte (`components/surface/CloudShellHost.ts`) : il ne déclare aucune finesse au corps, donc ne touche jamais au plancher d'approche de la caméra. Il demande la MÊME couche et le MÊME jour que la couche mondiale (`core/cloudsOnScreen.source`, posé par `ui/realtimeClouds` ; `config/surfaceTilesets.ts::cloudTilesetForSource`), à sa résolution native (VIIRS vraies couleurs, 250 m par pixel servi). Une couche sans fiche à 250 m (MODIS, avant VIIRS) la laisse éteinte : c'est alors le repli de #579. Le pilote (`ui/cloudShell.ts`, morceau `cloudShell` hors démarrage) attache le moteur sous 1,8 rayon (sortie à 1,9), le détache au-delà, quand les nuages sont éteints ou quand le panneau de surface se retire. Le canvas publie `data-cloud-shell` (`jour:niveau:peints/voulus`) et compte ses tuiles dans `data-surface-busy`.

**La composition est celle de la couche mondiale, par le même code.** L'alpha est extrait par les fonctions communes (`REAL_CLOUDS_PARS_GLSL`, mêmes seuils, masque d'eau mondial lu par l'emprise de la tuile), puis composé par `composeCloudAlpha`, sortie du corps du shader mondial sans changer une opération (vérifié : à 8 037 km, couche régionale inactive, écart moyen de 0,01 niveau et 0 % de pixels différents contre la capture de #579). Les masques MODIS Aqua de fraction nuageuse (jour, nuit) ne comblent que là où l'image vraies couleurs n'a pas d'observation (entre deux fauchées, la nuit), à LEUR résolution : les uniformes sont les objets mêmes de la couche mondiale, donc la carte mondiale de 2 048 px déjà chargée, environ 20 km par texel, aucune requête de plus. Le passage d'une couche à l'autre suit le grossissement : la régionale prend le complément de ce que la mondiale montre encore, en deux fois plus court (pleine quand la mondiale n'est plus qu'à la moitié). La note de la couche dit tout cela dans les quatre langues (« De près : VIIRS à 250 m, trous comblés par la fraction MODIS Aqua du jour (~20 km, autre passage). Dessinés à une altitude fixée, non mesurée. »).

**La couverture ne régresse pas, mesuré avant de construire.** Mon rapport intermédiaire disait la couche régionale « moins couvrante » : c'était une impression visuelle, fausse. Avec la formule exacte de l'extraction (sRGB vers linéaire, seuils terre et mer) sur l'image que la couche mondiale charge et sur la même région servie à ~270 m (NOAA-21, 2026-11-20) : Kerguelen 73,8 % contre 74,3 %, Brasília 33,8 % contre 38,5 %. En plein jour, la couche mondiale n'utilise d'ailleurs que l'image vraies couleurs : les masques MODIS n'y comblent que les manques d'optique.

**La teinte mesurée.** Le blanc uni de la couche mondiale effaçait la structure des nuages, que le fond du jour de #579 montrait. La couche régionale teint chaque nuage par le minimum des canaux de l'image (le signal même de l'extraction), ramené de 0,72 à 1 : un sommet très blanc reste blanc, un voile plus mince ou ombré au passage du satellite reste plus gris. Aucun bruit, aucun détail ajouté ; sans observation optique (pixel comblé par MODIS), le blanc de la couche mondiale. Cette teinte n'apparaît qu'avec le poids régional.

**La coque descend avec la caméra (`core/cloudShellAltitude.ts`).** À 63,7 km (1,01 rayon) au-dessus de 2 500 km d'altitude de caméra, donc rien ne change vu de l'orbite ; puis, en logarithme de l'altitude, jusqu'à 10 km sous 400 km (l'altitude que le crépuscule des nuages suppose déjà, `twilightWrapAtAltitude`). La coque mondiale et les tuiles régionales descendent ENSEMBLE (`CelestialObject.setCloudShellScale`, groupe des tuiles régionales), ce qui évite tout dédoublement dans le fondu ; la façade suit l'échelle, donc « caméra sous la coque » se juge sur la coque abaissée. Mesuré sur la descente des Kerguelen : coque fixe, les nuages régionaux s'effaçaient à 75 km (la caméra à 11 km de la coque, texel de 250 m au-delà de 6 pixels) ; coque descendante, ils restent visibles et structurés à 1 264, 499, 195 et 75 km. Plus bas, voir « La limite rapprochée » ci-dessous : ce n'est PAS une continuité jusqu'au sol. Ce n'est PAS une hauteur de nuage mesurée (VIIRS vraies couleurs n'en donne pas) : une altitude de représentation, dite comme telle. Le décalage géographique de la coque d'orbite reste celui du § précédent (54 km × tan de l'angle de visée en trop, calculé), désormais ramené à zéro excès de près.

**Le sol reste fin, sans nuages cuits.** Quand la couche régionale sert, le fond du jour (VIIRS, nuages cuits) n'est plus utilisé : il doublait les nuages de la coque entre 1,3 et 1,8 rayon (mesuré sur une descente à pas fins : 49 % de pixels nuageux à 2 343 km, puis 31 % au passage de 1,3 rayon, quand ce fond cédait à Sentinel-2). Le sol est alors la mosaïque Sentinel-2 à toute distance, et sous 127 km comme au-dessus.

**Trois défauts trouvés en chemin, et corrigés.** (a) Un jeu de tuiles neuf à chaque image : `attach` compare les jeux par identité, et toute la génération était relancée (37 tuiles redemandées ~370 fois en 18 s, ~3 000 requêtes et 107 Mo) ; le pilote garde le même objet tant que la source ne change pas (test falsifié). (b) `SurfaceTile` forçait l'opaque à la fin du fondu : juste pour le sol, faux pour une couche transparente, dont les tuiles passaient dans la passe opaque et disparaissaient sous le sol par bandes de niveaux ; le carreau rend désormais au matériau sa transparence d'origine (test falsifié ; inchangé pour le sol, opaque à l'origine). (c) Le double affichage du fond du jour ci-dessus.

**Le rectangle sombre, examiné.** C'est l'emprise des tuiles du sol, plus sombre que la texture livrée, visible avant comme après ce lot et indépendante des nuages. Cause : le recalage de la teinte de l'océan (`oceanMatch`, une retouche déclarée de l'imagerie publiée) n'existe que pour la fiche Blue Marble. Médianes de l'océan dégagé lues dans les fichiers le 2026-11-25 : 16, 28, 52 (sRGB) pour Sentinel-2 2025 (une tuile de l'océan Indien), 20, 24, 32 pour VIIRS NOAA-21 (Kerguelen, 2026-11-22), contre 31, 60, 118 pour la texture livrée. Non corrigé : ce serait une nouvelle retouche de données publiées, à mesurer par édition annuelle, et le jour VIIRS varie. (SUPERSEDED 2026-11-26 : l'océan est ramené, mesuré par édition et sur sept jours de VIIRS, et la cause du rectangle est l'emprise des tuiles, § « La Terre cohérente de l'orbite au sol ».)

**Mesuré (GPU réel, machine partagée, une descente par cas, 1 280 × 800 sauf mention).** Kerguelen et Brasília le 2026-11-20 (Exploration, et Éducatif pour Kerguelen), les deux le 2026-11-16 (seconde date : 69 % et 60 % de couverture extraite dans la source), Kerguelen le 2026-11-22 (6,5 % de couverture, 8,8 % sans donnée), Pixel 7 émulé, 2 560 × 1 440 : toutes les tuiles voulues peintes, 0 requête en échec, 0 erreur de page, au moins 48 i/s (60 le plus souvent). Réseau GIBS par descente : 135 à 164 requêtes, 6,4 à 7,8 Mo (2,6 Mo sur Pixel 7, 4,8 Mo en 2 560 × 1 440), contre 127 requêtes et 5,2 Mo pour #579. Mémoire GPU bornée par le budget : 40 tuiles de 512 × 512 au plus (12 en rendu logiciel), environ 56 Mo de textures avec leurs niveaux de mipmap. Nuages éteints : aucune tuile régionale, coque à son altitude d'orbite. Budget de démarrage : 10 609 octets de marge sur `worst-case-all` (plancher 10 240), le gros du code est dans le morceau `cloudShell`. Le nouveau spec `e2e/cloudShell.spec.ts` (un scénario sur un GIBS simulé, falsifié) : 31 s ici, durée enregistrée 75 s sur EPYC 7763 au facteur mesuré sur `cloudComplement` (48,3 s ici contre 110 s), et le pire shard reste sous l'alerte de 24 minutes (deux scénarios séparés la franchissaient : la CI est pleine).

**La limite rapprochée, mesurée (Kerguelen, 2026-11-20, descente à pas fins, `reports/cloud-descent/N-near`).** 26,9 km et 18,5 km : les nuages se voient vers l'horizon, le champ proche est déjà effacé (un texel de 250 m dépasse 6 pixels d'écran à moins d'environ 17 km de distance, et la règle de grossissement le retire) ; 12,4 km : la couche est encore attachée mais aucun nuage ne se lit plus de près (le blanc de l'image est la glace de Kerguelen, dans le sol Sentinel-2) ; 7,9 km, 4,5 km et 2,1 km, sous la coque de 10 km : plus aucun nuage, la couche régionale est retirée (le moteur ne travaille pas « sous la surface ») et la coque mondiale est effacée par son grossissement. Aucune continuité jusqu'au sol n'est revendiquée : la donnée n'a pas de détail sous 250 m, et une représentation volumétrique serait un autre lot.

**Disponibilité réelle et cycle de vie.** Une source COMPATIBLE (une fiche à 250 m pour la couche et le jour posés, `CloudShell.serves`) n'est pas une couverture DISPONIBLE : le sol fin sans nuages cuits n'est retenu que quand au moins une tuile de cette source est peinte (`CloudShell.ready`), et il le reste pour cette source (pas d'oscillation entre deux fonds). La source est déclarée indisponible jusqu'au prochain changement de source quand AUCUNE tuile n'a été peinte et que, soit `CLOUD_SHELL_FAILURES_BEFORE_UNAVAILABLE` (8) requêtes de tuiles ont échoué sans un seul succès (le pilote observe chaque requête par le point d'injection `fetchTile` du moteur), soit le moteur est resté 15 s sans RIEN en vol (`CLOUD_SHELL_UNAVAILABLE_AFTER_MS`). SUPERSEDED 2026-11-25 (GAL-ENGINE-CAPACITY-002) : la première règle comptait 15 s écoulées tout court, ce qui prenait un chargement LENT pour une panne (des tuiles servies en 20 s déclaraient la source indisponible à 11 s, pour de bon ; `e2e/cloudShell.spec.ts` rouge trois fois sur un runner EPYC 7763, campagne 45541325650), et une vraie panne n'était plus vue une fois l'inactivité seule retenue (les tuiles en échec sont redemandées toutes les 8 s, 349 requêtes en 38 s). Qualifié après correction : tuiles retardées de 20 s, 4 tuiles peintes vers 24 s et la couche reste ; tuiles en échec, couche retirée dès les 8 échecs, de façon stable : la couche se retire, la coque mondiale retrouve son altitude d'orbite, et c'est le repli de #579. À un changement de jour (ou de satellite), les tuiles de l'ancien sont jetées AVANT d'attacher le nouveau : le moteur les aurait gardées sous les nouvelles (même grille), deux jours mêlés sans le dire. La couche se retire quand la cible quitte la Terre, et le panneau de surface la détruit avec lui. Qualifié en vrai navigateur (interception réseau, service worker bloqué, sans quoi il sert les tuiles et contourne l'interception) : tuiles retardées de 6 s, rien de peint pendant 6 s puis 4, 8, 12 tuiles sur 40, sol passé à Sentinel-2 à la première, une seule fois ; tuiles en échec, couche retirée (règle et mesures mises à jour ci-dessus le 2026-11-25) ; la Lune puis la Terre, couche retirée puis rattachée. Une panne du service WMTS frappe AUSSI le repli : le fond du jour de #579 demande les mêmes tuiles VIIRS (même couche, même jour, même grille), et le sol retombe alors sur la texture livrée, exactement ce que ferait #579 seul sous la même panne. Gardes : `ui/cloudShell.test.ts` (prête après une tuile peinte et stable, indisponible après le délai sans oscillation, nouvel essai au jour suivant, ancien jour jeté avant le nouveau, libération et destruction ; chacune falsifiée par mutation du pilote) et `e2e/cloudShell.spec.ts`, dont l'extinction passe par un clic ENVOYÉ (le run 45524808645 a montré `uncheck` dépasser 15 s trois fois sur un runner lent).

**Limites, dites.** (1) Les coutures de fauchée de la donnée restent visibles (deux passages d'exposition différente, la même image dans la couche mondiale) : rien ne les corrige sans mélanger deux heures. (2) Le blanc de neige ou de glace est extrait comme un nuage, comme dans la couche mondiale. (3) Sous la coque (10 km) les nuages s'effacent, et le champ proche dès ~27 km (§ « La limite rapprochée »). (4) Le comblement MODIS est à ~20 km : un trou de fauchée de près se lit flou, ce qui est sa vraie résolution. (5) Une seule mesure par cas, sur une machine dont le GPU est partagé ; ni téléphone réel, ni écran HiDPI réel. (6) La CI e2e est à sa capacité : le prochain spec devra libérer du temps.

### La capacité retrouvée : le lecteur des modèles de forme, deux tests réparés à leur cause (GAL-ENGINE-CAPACITY-002, 2026-11-25)

**Le budget du démarrage.** Mesuré par `pnpm budget:startup`, plafond inchangé (1 306 000 octets) : le pire cas cumulé `worst-case-all` passe de 1 295 391 octets (marge 10 609) à 1 254 073 (marge **51 927**, soit 50,7 Kio, objectif 30 Kio) ; `body-link` de 1 273 882 à 1 232 564 ; `worst-case-body` de 1 283 995 à 1 242 677 ; le démarrage ordinaire de 1 229 153 à 1 229 477 (+324 octets : le chargeur partagé et l'attente du repère ci-dessous). Le gain vient d'UN poste, cherché par les cartes de sources du build et non par un audit : le profil `body-link` (une adresse de corps modélisé) payait le chargeur glTF complet de three, 44 729 octets, pour lire des fichiers qui n'en utilisent presque rien. Relevé sur les 58 modèles de forme livrés : un nœud sans transformation, un maillage, une primitive en triangles, positions et normales en flottants (et des UV pour les trois fichiers de 67P), des indices, un matériau à simples facteurs, aucune extension, aucune texture. `components/celestial/shapeGlb.ts` lit EXACTEMENT ce sous-ensemble (3 087 octets) ; tout ce qui en sort lève `UnsupportedGlb` et `shapeModelLoader` repasse alors par le chargeur complet. `shapeGlb.test.ts` compare, sur chacun des 58 fichiers, la scène produite à celle du chargeur complet (attributs valeur par valeur, indices, matériau, noms) ; falsifié (sans les normales, 58 fichiers rouges). Les modèles de sondes de l'inspecteur 3D (Draco, WebP) sont refusés par le lecteur et gardent le chargeur complet, chargé à la demande hors de tout profil. Première utilisation : 3 Ko à télécharger au lieu de 44,7 Ko, et l'analyse des 58 fichiers en 8,0 à 8,4 ms contre 13,7 à 13,8 ms (Node, trois tours, hors premier tour à froid). Vérifié en vrai navigateur : `/bennu/` affiche la vraie forme, `shapeGlb` est demandé, `GLTFLoader` ne l'est pas, aucune erreur de page.

**Ce qui ne bouge pas, et pourquoi.** Le reste de l'entrée (560 Ko) a été mesuré au même endroit : le plus gros bloc est le registre des entités compilé (70 926 octets, faussement attribué à `i18n/index.ts` par la carte de sources), déjà réduit à environ 850 octets par corps (faits différés, sources retirées) ; viennent ensuite `config/layerConfig.ts` (35 Ko), le dictionnaire anglais (31 Ko), `CelestialObject` (25 Ko), `OrbitControls` (19 Ko). Aucun n'offrait un gain sûr sans refonte, et le profil `tour-link` (+18 829) porte la fiche de visite la plus lourde, qui est de la donnée demandée.

**Le défaut Apollo, cause démontrée et corrigée.** `e2e/tourApollo.spec.ts:151` n'était vert qu'au réessai (campagne 45494955598, `main` 45503262138). L'instantané du run montrait la visite déjà TERMINÉE (carte absente, mode Éducatif restauré) quand le test cherchait « Suivant ». Reproduit sous charge locale (8 passages, 4 workers, sans réessai : 5 échecs sur 8) et instrumenté : à la dernière étape, la légende disait « Statio Tranquillitatis » alors que le repère affichait ENCORE « Mare Tranquillitatis » ; le test, ne trouvant pas « Statio », cliquait et finissait la visite. Chronologie mesurée : la demande du repère partait à 21,946 s, la visite atteignait l'étape suivante 0,6 s plus tard (sous `prefers-reduced-motion`, que Playwright active, la plongée est instantanée), le repère n'était posé que 1,1 à 1,6 s après sa demande (un import asynchrone ralenti par le fil principal chargé). C'était donc un défaut PRODUIT : un nom faux affiché au visiteur. `placeDive.diveToName` attend désormais que le repère demandé soit posé (ou refusé, ou abandonné) : l'étape « plonger vers un lieu » ne se termine qu'une fois son lieu marqué, sans délai fixe. Sous la même charge : 5 échecs sur 8 avant, 0 sur 8 après ; une autre série, plus chargée (5 min au lieu de 2,3), a montré une fois le symptôme d'origine et, une fois chacun, deux autres (légende vide après bascule de l'éclairage, délai de 120 s dépassé), non établis et non corrigés.

**`tourSpeed.spec.ts:226`, cause démontrée et corrigée.** Vert au réessai dans `main` 45533132380 : « 1 s simulée en 2,029 s réelles, taux 0,493 » pour un seuil de 0,5. L'heure se lit à la seconde : sur une fenêtre de ~2 s, la lecture entière se trompe d'une seconde au plus, soit ±50 % en taux, et le seuil tombait sur sa propre borne. La règle à 1:1 compare désormais les SECONDES, à la précision de l'affichage (écart inférieur à 1,25 s) : une horloge arrêtée ou doublée s'écarte de 2 s et échoue toujours ; l'auto-contrôle du spec le prouve sur le relevé réel et sur ces deux cas.

**Le temps e2e.** 262 minutes de tests sur la machine de référence, 23,8 minutes par shard en moyenne : la CI est pleine. Réduire le travail sans supprimer de couverture ni diminuer l'isolation n'a rien offert de significatif : les attentes fixes écrites totalisent ~296 s (une partie dans les specs `device-*`, hors CI), et les plus longues PROUVENT une absence (aucune rafale de requêtes pendant 12 s, dérive de visée sur 20 s) ; les deux attentes de chargement remplaçables (6 et 8 s) pèsent ~0,1 % du total, laissées en place. Le gain réel de temps est la fin de deux réessais récurrents (1 à 2 minutes chacun, sur le shard le plus chargé).

### La Terre cohérente de l'orbite au sol : l'océan des tuiles et le bord de la couverture (GAL-EARTH-VISUAL-COHERENCE-001, 2026-11-26)

**Le rectangle, établi.** Le « rectangle sombre » vu par #580 à 3 200 km sur Brasília est l'EMPRISE des tuiles du sol, pas un défaut des nuages : son contour en escalier est identique nuages allumés (sol Sentinel-2 : un rectangle CLAIR, la mosaïque du cerrado en saison sèche) et nuages éteints (sol VIIRS du jour : un rectangle SOMBRE). Le moteur de tuiles ne couvre qu'une partie du disque visible (quadtree autour de la vue, budget de tuiles) ; autour, c'est la texture globale du corps, et le bord se lit dès que les deux diffèrent. Une première hypothèse (une couture dans les nuages régionaux) a été codée puis RETIRÉE : la mesure l'a réfutée (le rectangle reste identique avec elle). Un gain de couleur global sur les terres a été écarté après mesure : médianes des terres entre 60° S et 60° N, base 71, 84, 32, Sentinel-2 2025 62, 67, 40 (plus sombre en moyenne), mais plus CLAIR sur Brasília ; l'écart est régional et saisonnier, aucun gain unique ne le corrige.

**1. L'océan des tuiles ramené à celui de la base** (même mécanisme que Blue Marble depuis le 2026-10-19, `core/oceanMatch`, réversible, appliqué au rendu, dit par le bandeau : « couleur de l'océan ramenée à celle de la texture de base »). Les trois VIIRS et les neuf éditions Sentinel-2 déclarent maintenant `oceanMatch`, MESURÉ par `scripts/measure-ocean-match.mjs` (lecture seule de GIBS et d'EOX) : médiane par canal des pixels d'eau DÉGAGÉE (masque d'eau de la base, 60° S à 60° N, pixels à 12 octets au plus du pic de l'histogramme du plus grand octet). Une médiane sous un seuil de luminosité fixe glissait avec le seuil (19, 24 puis 31 en rouge pour des seuils de 50, 60, 80) ; centrée sur le pic, elle n'a pas de réglage. VIIRS, médiane des médianes de sept jours d'une année : NOAA-21 19, 22, 35 (le rouge varie de 17 à 26 d'un jour à l'autre), NOAA-20 21, 24, 38, Suomi NPP 25, 31, 46 (jours sains seulement) ; Sentinel-2 15, 28, 50 à 17, 30, 53 selon l'édition. La lecture faite par #580 sur une tuile des Kerguelen (20, 24, 32) recoupe NOAA-21.

**La côte n'est pas bleuie.** Le masque d'eau de la base est à ~20 km par pixel : suffisant à 500 m (Blue Marble), faux sur une côte vue à 10 m. Le décalage n'est appliqué qu'en proportion de la ressemblance du pixel lui-même à l'eau mesurée de la mosaïque (`oceanLikeness`, jumeau testé de la ligne du shader : entier sous 0,05, nul au-delà de 0,13 en distance « racine du linéaire ») : l'eau du large est ramenée, la terre (même une forêt sombre), un lagon, une eau turbide restent ceux que la source a publiés ; la variation d'un jour à l'autre de VIIRS reste entièrement dans la zone ramenée (test sur les sept jours mesurés). Toutes les fiches visent la même couleur de base, relue dans la texture livrée (test).

**2. Le fondu de la frontière extérieure de la couverture** (`core/coverageFeather`, `SurfaceTile`, `PlanetarySurfaceEngine._updateCoverageFeather`). Une tuile ne s'efface que vers un côté, ou un coin, qu'aucune autre tuile VISIBLE ne recouvre, quel que soit son niveau (trois points juste au-delà de chaque côté ; une voisine plus fine qui n'en couvre qu'une partie ne suffit pas). Entre deux tuiles voisines rien ne change : pas de couture, pas de quadrillage. Le fondu court sur toute la largeur de la tuile du bord, donc le centre de l'observation n'est jamais touché. Les poids sont lissés dans le temps (250 ms, immédiat sous mouvement réduit) quand la couverture change (une tuile arrive, un niveau bascule), et la couverture n'est recalculée que si l'ensemble des tuiles visibles change. Seule l'OPACITÉ de la tuile du bord diminue : aucune couleur d'image n'est retouchée, la géométrie, le relief et les bâtiments ne changent pas ; au-delà, c'est la texture globale, une représentation distincte de l'observation datée, que le bandeau ne confond pas avec elle.
- **Activation ciblée** : le champ de fiche `coverageFeather` (schéma Zod, `config/surfaceTilesets`), posé sur les trois VIIRS et les neuf éditions Sentinel-2 de la Terre seulement. Les autres corps, Blue Marble, les orthophotos régionales gardent leur bord net.
- **Les nuages régionaux ne le prennent pas.** Leur jeu est tiré de la même fiche VIIRS ; hérité, le fondu effaçait des carreaux de nuages au milieu de la couverture (voisins d'un autre niveau ou encore invisibles) et découpait le voile en rectangles (mesuré à Lisbonne, 502 km). `cloudTilesetForSource` le retire ; un test le tient.
- **Ordre de rendu.** Un carreau de sol qui fond son bord est transparent : son ordre (1 + niveau) le faisait dessiner APRÈS les carreaux de nuages, qu'il recouvrait par rectangles (même descente). Les carreaux de ces jeux se dessinent avant toute couche posée au-dessus du sol (`niveau − 100`, le plus fin devant).
- **Pas de double affichage des nuages** : la règle de #580 est inchangée (quand la couche régionale sert, le sol est Sentinel-2, sans nuages cuits ; VIIRS du jour seulement quand elle ne sert pas).

**Mesuré** (vrai GPU, poste partagé, `node scripts/measure-cloud-descent.mjs`, même lieu, même date, mêmes paramètres ; « avant » = production, « après » = build local).
- Brasília à 3 200 km : nuages éteints, le rectangle sombre devient un dégradé ; nuages allumés, son bord est adouci, la zone plus claire reste (le contenu de Sentinel-2 en saison sèche diffère réellement de la base : le fondu adoucit un bord, il n'efface pas une différence de contenu). Kerguelen à 1 264 km (Sentinel-2) : l'océan, bleu nuit sous les tuiles avant, est uniforme jusqu'à l'horizon après.
- Lisbonne (côte), Katmandou (montagnes, de nuit à cette date), Paris (ville), Éducatif (Kerguelen), 2 560 × 1 440 (Brasília), Pixel 7 émulé (Brasília, jusqu'à 1 518 km) : aucune requête en échec, aucune erreur de page, le MÊME nombre de requêtes de tuiles avant et après (450 contre 451 à Brasília, 491 et 491 à Paris, 636 et 636 en grand écran, 102 et 102 sur Pixel 7) : le fondu n'ajoute aucune requête. Les images par seconde, à 60 en régime établi des deux côtés, creusent au cran où les tuiles arrivent (vers 8 000 km) de 41 à 54 selon les passages, avant comme après : aucune dégradation reproductible, une dispersion plus grande que l'écart cherché.
- Mémoire GPU : aucune texture, aucun tampon ajouté par tuile (deux uniformes, une variante de programme pour ces jeux). Budget de démarrage : `worst-case-all` marge 50 488 octets (le code est dans le morceau du moteur de tuiles, chargé à l'approche).

**Preuves.** `core/oceanMatch.test.ts` (ressemblance, bornes du shader, sept jours de VIIRS), `config/oceanMatch.test.ts` (douze fiches mesurées et datées, une seule couleur de base), `core/coverageFeather.test.ts` (seule la frontière extérieure, voisines plus fines, pôles, antiméridien, continuité, lissage), `SurfaceTile.test.ts` (activation ciblée, transparence, ordre de rendu), `config/surfaceTilesets.test.ts` (le sol le demande, les nuages régionaux jamais) ; falsifiés (porte côtière retirée, couverture toujours vide).

**Limites.** (1) Le fondu adoucit le bord de l'emprise sans le supprimer : une différence de CONTENU entre la mosaïque et la texture globale (saison, produit) reste visible comme une zone de teinte. La supprimer demande une couverture intégrale du disque visible en plusieurs niveaux (des tuiles grossières au loin, aucune texture globale dans le champ à ces altitudes) : besoins d'une future évolution, non entreprise ici (mémoire GPU et requêtes à mesurer, budget de tuiles à revoir). (2) Les terres ne sont pas harmonisées (écart régional, voir plus haut). (3) Les régions de montagne n'ont été vues que de nuit à la date de référence ; aucun téléphone réel ; mesures de vitesse sur un GPU de bureau partagé.

### Poursuivre l'observation : les relations dérivées, les actions existantes (GAL-OBSERVATION-001, 2026-11-26)

Le bloc « Poursuivre l'observation » de la fiche (`ui/observationBlock.ts`, dans le morceau `cardBlocks`, chargé à la première fiche) propose, depuis le corps ou la sonde montrés, ce que Galaxy sait faire qui les concerne. Aucune relation n'est écrite à la main : `core/observationLinks.ts` (pur, testé sur les fichiers livrés) les LIT.

- **Visite → corps et lieux** : le catalogue léger des visites (`virtual:tour-catalogue`, `registry/tours/catalogue.ts`) porte désormais `bodies` (cibles des `flyTo`, dans l'ordre, sans doublon) et `places` (`diveTo`, rattaché au dernier `flyTo`), lus dans les étapes par `tourReach`. Ajouter une visite reste une fiche et une ligne d'ordre : ses liens apparaissent seuls.
- **Sonde ↔ corps** : l'index de la recherche universelle (`public/assets/search/index.json`), lu par la MÊME requête que la palette (`ui/searchIndexLoader.ts`). Une seule ligne par couple, la preuve la plus forte : mise en orbite, puis contact, puis survol (dates à la seconde, dérivées des éphémérides), puis mission déclarée au registre du PDS, datée par la phase `satelliteOf` quand elle existe.
- **Inspection 3D** : `registry/craft/models.json` (`targets`) ; le bouton appelle l'inspection existante (`CraftOpener`).
- **Événements** : le prochain événement dont le corps de recadrage (`eventFocusBody`) est ce corps, sur la fenêtre du panneau (730 jours), calculé SEULEMENT pour un corps de `EVENT_FOCUS_BODIES` ; libellé partagé avec le panneau (`ui/eventLabel.ts`). Il est gardé tant qu'il est exact : tant que la date de la scène reste dans [instant du calcul, date de l'événement[, aucun autre événement de ce corps ne peut s'intercaler ; hors de cet intervalle (date reculée au curseur, événement atteint ou dépassé par l'horloge) il est recalculé, à la cadence de 500 ms du bloc, jamais à chaque image. Coût mesuré d'un calcul (2026-11-26, PC, un tirage par profil) : 12,8 ms en médiane sur 20 dates sous Node (p90 19,2, max 20,5), 17,8 ms dans Chromium de bureau, 23,4 ms sur Pixel 7 émulé, 32 ms sur iPhone 15 émulé ; horloge à 1 an par seconde : au plus deux calculs par seconde. Le saut vers l'événement reprend les garanties du panneau : lecture figée sur l'instant (`playback.pause`), date annoncée (`a11y.dateChanged`), puis le corps observé.
- **Terre → satellites** (la couche, sa case cochée avec, `SatelliteToggle.show`) ; **Soleil → voisinage solaire** (`StellarAddressOpener.openNeighbourhood`). Étoile → système : déjà porté par la fiche de l'étoile et celle des exoplanètes (GAL-UNIVERSE-006/007).

Chaque action passe par une commande existante (`ui/observationAccess.ts` : sélection partagée, mode, permalien, lecteur de visites, couches). Une sonde est montrée à la date de sa preuve, en Explo. **Retour** : une action qui change la date ou le corps garde le corps, la date et le mode regardés, et le bouton « Revenir à … » les restaure, et il s'offre aussitôt, y compris quand seule la date a changé ; choisir un autre corps ajoute de plus une entrée d'historique (permalien), donc le Retour du navigateur ramène aussi. Sans index (panne), les visites et les couches restent, les sondes disparaissent. Garde : `core/observationLinks.test.ts`, `e2e/observation.spec.ts` (falsifiés : rang des preuves inversé, retour sans la date, retour qui n'apparaît pas quand seule la date change, événement jamais invalidé, saut sans pause) ; au toucher, hors CI, `e2e/device-observation.spec.ts` (Pixel 7 et iPhone 15 émulés, `pnpm test:mobile`).


### Jupiter et Saturne observés : les cartes datées de Hubble OPAL (GAL-CATALOG-EXCELLENCE-001, 2026-11-26)

Les surfaces de Jupiter et de Saturne n'étaient pas des images résolues : des cartes de Solar System Scope classées `illustrative` (l'inventaire dérivé les comptait pourtant « mesure », parce qu'il lit la liste des surfaces fictives et non la nature de la couleur). Elles sont remplacées par les cartes globales du programme **OPAL** de Hubble (MAST, DOI 10.17909/T9G593, CC BY 4.0, attribution « NASA, ESA, A.A. Simon, M.H. Wong » lue dans l'en-tête FITS), composites couleur du producteur, première rotation du cycle 32 : Jupiter le 2025-12-11 (3600 px, livrée en 2k et 1k), Saturne le 2025-08-29 (1800 px, 1k), cinq mois après le passage de la Terre dans le plan des anneaux, ce qui rend l'équateur presque entier.

- **Tout passe par l'importeur existant** (`scripts/import-textures.mjs`) et les fiches du registre ; rien de propre à un corps. Une option GÉNÉRIQUE, `unobserved: 'latitude-band-mean'`, traite les latitudes qu'une carte d'atmosphère ne couvre pas : une ligne à plus de 1 % de pixels noirs est non observée, plus `unobservedMarginDeg` (3) degrés de franges colorées au bord de coupe ; une calotte prend la couleur MOYENNE mesurée des 2 degrés observés qui la bordent, une bande intérieure (l'ombre des anneaux de Saturne) le passage linéaire entre ses deux bords. Aucun détail en longitude n'est créé ; la fiche du registre dit la part remplacée (Jupiter 10,9 %, Saturne 15,7 % des lignes) et porte `filled: true`.
- **Longitudes** : chaque README d'OPAL donne son cadrage, et ils diffèrent (Jupiter et Saturne : Est croissant vers la droite depuis le bord gauche, d'où `centerLongitude: 180` ; Uranus : Est croissant vers la GAUCHE). Le sens de Jupiter est tenu par un témoin morphologique (le sillage turbulent de la Grande Tache rouge, à l'Ouest) ; aucun témoin publié de la longitude System III de la Tache à cette date n'a été trouvé, et la phase de rotation de Jupiter n'est pas datée dans l'application (`config/datedRotation`).
- **La nature de la couleur** : un nouveau terme du vocabulaire fermé, `enhanced` (« couleur accentuée »), pour des bandes visibles rouge, verte et bleue étirées une à une par le producteur. Mesuré sur la bande -45/+45 degrés : Saturne OPAL R/V 0,97, B/V 0,90, contre 1,11 et 0,81 pour l'ancienne carte tirée de Cassini ; « naturel » (« proche de ce que verrait l'œil ») aurait affirmé plus que la donnée.
- **La date** : une atmosphère change, une carte est un INSTANTANÉ. Le champ `observed` (intervalle UTC, lu dans le README) des fiches de texture est recopié pour l'application dans `config/colorNature.ts` (`SURFACE_OBSERVED_BY_BODY`, confronté par `colorNature.test.ts`) ; la fiche du corps l'affiche (« Couleur : couleur accentuée, 11 décembre 2025 », et dans l'infobulle « Atmosphère observée le … : elle change, cette carte montre ce jour-là, pas la date de la scène »).
- **Mesuré** (avant = production, après = branche, même adresse, 1440 × 900) : Jupiter de 1 292 933 à 313 342 octets (paliers 1k à 4k contre 1k et 2k) ; le palier 4k retiré portait 0,49 % de variance au-delà du 2k, du détail de la carte retouchée ; le 2k OPAL en porte 0,64 % au-delà de son 1k (`textures:ladder`). Mémoire graphique au plus près : une texture 2048 × 1024 au lieu de 4096 × 2048. Saturne 37 328 → 32 169 octets. Démarrage : 1 144 octets de plus (la date et le terme dans le dictionnaire statique), marge `worst-case-all` 50 060 octets.
- **Limites** : la correction de limbe du producteur laisse une luminance qui croît vers les pôles (Jupiter : 151 à 70 degrés Nord, 209 à 82 degrés Nord), publiée telle quelle ; une couture verticale de la mosaïque de Saturne reste visible ; Uranus et Neptune restent illustratives : leurs cartes OPAL font 721 px (2 px par degré, déjà suréchantillonnées selon leur README), sous le plus petit palier (1k), et l'importeur n'agrandit jamais.
- **Une édition, un nom ; une publication additive.** Une carte qui CHANGE de contenu ne remplace jamais des octets sous une adresse existante : la fiche du corps déclare l'édition de la couche (`textureEditions`, ici `"surface": "opal_2025a"`), et `catalog.texturePath` la met dans le nom (`jupiter/jupiter_surface__opal_2025a_2k.jpg` ; le double tiret bas ne peut pas apparaître dans un nom de couche). Chaque version du client demande donc les fichiers que ses propres métadonnées décrivent, et les anciens (`jupiter_surface_{1k,2k,4k}.jpg`, `saturn_surface_1k.jpg`) restent servis pour les clients déjà chargés et le retour arrière. `scripts/static-origin-publication.json` déclare la publication : les fichiers NEUFS attendus (`add`, octets et SHA-256) et les fichiers GARDÉS en ligne qui ne sont plus dans l'arbre (`retain`), relus octet pour octet au commit de retour arrière (`rollback.commit`, `ebd08ac5`). `scripts/static-origin-publish.mjs` les lit : le préflight exige les existants et les gardés identiques en ligne (SHA-256) et EXACTEMENT les neufs à ajouter ; l'assemblage écrit les gardés dans le surensemble, rien de ce qui est servi n'en sort ; la vérification lit après publication neufs et gardés (octets, SHA-256, CORS). Garde : `src/config/staticOriginPublication.test.ts` (neufs dans l'arbre et demandés par le catalogue, gardés absents de l'arbre, listes disjointes ; falsifié en retirant l'édition de Jupiter) et `e2e/giantSurfaces.spec.ts` (le client ne demande que les fichiers de l'édition). SUPERSEDED le même jour : « les trois fichiers changent de contenu sous le même nom ».
- **Ce que la fiche dit en clair** : sous la description, « Cette carte est un instantané d'une atmosphère observée le … : elle montre ce jour-là, pas la date de la scène » et, pour une carte complétée (`filled`), « Les latitudes qu'elle ne couvre pas sont complétées par la couleur moyenne mesurée de leurs bords, sans détail inventé » ; le badge le dit aussi en infobulle. Le jour et le drapeau viennent de `SURFACE_OBSERVED_BY_BODY`, confronté aux fiches du registre.


### Les observations de l'atmosphère des géantes : des éditions datées, choisies depuis la fiche (GAL-ATMOSPHERES-001, 2026-11-26)

Les quatre planètes géantes ont désormais chacune **trois observations authentiques et datées** de Hubble (programme OPAL, CC BY 4.0), que le visiteur choisit et compare depuis la fiche du corps : Jupiter 2015a, 2020a, 2025a ; Saturne 2018a, 2022a, 2025a ; Uranus 2015a, 2020a, 2026a ; Neptune 2015a, 2018a, 2026a. L'édition par défaut est la plus récente. Uranus et Neptune quittent leur carte illustrative de Solar System Scope : une observation de 720 px plutôt qu'une illustration de 1 024 px.

- **Une seule mécanique, pilotée par les données.** Chaque édition est une entrée du champ `editions` de la fiche de texture du registre (date de la première rotation lue au README, page et fichier source, largeur, paliers, nature de la couleur, part de la surface complétée, limites). L'édition par défaut reste celle de `textureEditions` du corps, et le haut de la fiche la décrit (`core/surfaceEditions.test.ts` le confronte). Le greffon `deriveRegistryText` en dérive `virtual:surface-edition-catalogue` (`core/surfaceEditions.ts`, pur), qui voyage dans le morceau des blocs de fiche : rien n'est téléchargé au démarrage, ni le catalogue ni une carte d'édition non choisie. Les fichiers suivent `catalog.texturePath` (`{corps}_{couche}__{édition}_{palier}.jpg`) et la publication additive (`scripts/static-origin-publication.json` : 12 neufs ; 6 anciens gardés en ligne, chacun relu à son commit, dont les cartes de Solar System Scope d'Uranus et de Neptune pour les clients antérieurs).
- **L'importeur, générique.** `scripts/import-textures.mjs` gagne, pour les nouvelles éditions seulement (les 2025a déjà publiées sont reproduites à l'octet près) : `partialRows: 'row-mean'` (une latitude partiellement observée garde ses longitudes observées ; les autres prennent la moyenne MESURÉE de cette latitude, légitime pour une atmosphère en bandes ; le masque des pixels manquants est dilaté en latitude ET en longitude contre les franges du bord de coupe), `discordantChannels` (réservé aux cartes d'Uranus et de Neptune : un pixel dont un canal tombe sous 12 ou sous 30 % du plus fort est une frange où un filtre manque ; appliqué à Jupiter, il effaçait la Grande Tache rouge, vu le 2026-11-26 et retiré), `trimInclusiveGrid` (721 x 361 à 2 px par degré, bornes comprises, ramené à 720 x 360 sans rééchantillonnage), `flipLongitude` (Uranus 2026 : l'Est croît vers la gauche selon son README) et `baseTierAtSourceWidth` (le palier de base, toujours livré, à la largeur d'une source plus étroite que 1 024 px, jamais agrandi). Chaque README donne son propre cadrage de longitude, recopié dans la note de l'édition. La part complétée est pondérée par l'aire (cosinus de la latitude) : de 1,5 % (Jupiter 2025a) à 50,6 % (Uranus 2026a, hémisphère Sud dans la nuit polaire) et 48,1 % (Saturne 2018a, Sud caché par les anneaux).
- **Le moteur.** `CelestialObject.setLayerEdition(layer, base, tiers)` change le chemin et les paliers de la couche et charge tout de suite au palier courant par le même `TextureSystem` (cache par chemin complet, carte précédente libérée par `_applyLoadedTexture`). Une génération jette le chargement d'une édition abandonnée, dans `setLayerEdition` comme dans `updateLODTextures`. Le moteur retient la DERNIÈRE carte réellement posée par couche (chemin et paliers, dans les trois chemins de pose : chargement initial, LOD, édition) ; un échec rend CETTE configuration, jamais une demande intermédiaire (une édition A retardée puis abandonnée pour B indisponible ne devient pas la configuration que le LOD suivant chargerait). `appliedTextureBase(layer)` dit ce que la scène MONTRE. Le cadrage n'est pas touché.
- **La dernière intention possède le changement** (protection du cycle de vie, 2026-11-26) : le bloc ne tient plus d'état « appliqué » à part ; le choix actif, le badge, la note et la description sont DÉRIVÉS de `appliedTextureBase` (une demande en vol est seulement cochée, avec son état de chargement) ; quitter la fiche rend l'édition par défaut même quand une demande est encore en vol (sinon elle se poserait fiche fermée) ; l'édition montrée par la scène est publiée à chaque image, fiche ouverte ou fermée, et le bloc se réaligne quand elle change (restauration finie, LOD). Gardes dans `e2e/surfaceEditions.spec.ts` : édition retardée puis fiche quittée (falsifiée : sans annulation de la demande en vol, la scène montre 2015 fiche fermée), A retardée puis B indisponible puis changement de LOD franc (falsifiée : avec le repli sur la demande intermédiaire, trois requêtes de 2015 reviennent après le LOD), fiche quittée puis rouverte pendant la restauration (choix, scène et badge concordent).
- **La fiche** (`ui/surfaceEditionsBlock.ts`, dans `cardBlocks`) : un groupe de boutons radio datés (flèches au clavier, focus itinérant), « Comparer avec … » pour alterner entre deux millésimes, et en clair la source et la part complétée de l'édition affichée, la date de la scène (« rien n'est interpolé entre deux observations, et la phase de rotation de la planète n'est pas datée »), et les limites de la comparaison (couleurs étirées séparément par le producteur, couverture et résolution différentes). Le badge de couleur et la note de surface suivent l'édition affichée. Quitter la fiche rend l'édition par défaut : la scène reste celle que la fiche décrit. Quatre langues ; l'annonce passe par l'unique `announcer`.
- **Mesuré.** Les 12 nouveaux fichiers font 704 716 octets au total, téléchargés seulement à la demande (Jupiter 2015a : 70 458 o en 1k, 211 992 o en 2k ; Uranus et Neptune : 8 à 15 Kio par édition). Uranus par défaut : 8 224 o au lieu de 11 230 ; Neptune : 14 765 au lieu de 21 991. Mémoire graphique : une carte par couche (la précédente libérée), 2 048 x 1 024 au plus. Démarrage : +1 158 octets (la méthode du moteur), marge `worst-case-all` 47 948 octets ; le morceau des blocs de fiche porte le bloc et le catalogue.
- **Gardes.** `core/surfaceEditions.test.ts`, `config/textureLadder.test.ts` (éditions secondaires déclarées, largeur réelle du FICHIER bornée par sa source), `config/assetManifest.test.ts`, `config/staticOriginPublication.test.ts` ; `e2e/surfaceEditions.spec.ts` (choix, fichier demandé, scène qui ne bouge pas, comparaison, clavier, choix rapide avec chargement retardé, ressource refusée, retour à l'édition par défaut, Uranus à 720 px, langues, axe, 390 px ; falsifié : sans le garde de génération, la scène montre 2020, puis 2015 une image, puis 2020, et le test l'enregistre) ; `e2e/device-surfaceEditions.spec.ts` hors CI (Pixel 7, iPhone 15). Le service worker est bloqué dans ce spec : il servirait les textures et contournerait l'interception.
- **Limites.** Les couleurs ne se comparent pas d'une année à l'autre (étirement par observation, filtres parfois différents : Jupiter 2024 et Uranus 2014, non retenus pour cette raison) ; Saturne 2022 garde des arcs clairs du producteur vers -45 degrés ; la phase de rotation des géantes n'est pas datée (`config/datedRotation`), donc la longitude affichée d'une formation n'est pas celle de la date de la scène ; aucune interpolation n'est faite entre deux observations, par construction.


### La continuité du sol : des ancêtres de repli sous les feuilles découvertes (GAL-SURFACE-MULTILOD-001, 2026-11-26)

Le moteur de surface est un quadtree depuis le lot 48 (sol proche fin, horizon grossier, `core/tileSelection.ts`), et il gardait déjà un parent sous ses enfants absents. Ce qui manquait, MESURÉ : une feuille voulue, absente, et qu'aucun carreau posé ne couvre laisse voir la texture globale du corps jusqu'à son arrivée, puis la remplace d'un saut de plusieurs niveaux. Cela arrive dès que la vue découvre du terrain sans parent posé : descente, glissement latéral, remontée.

- **La mesure** (`scripts/measure-surface-continuity.mjs`, réutilisable) : un parcours reproductible (lieu choisi par la recherche, descente à la molette, glissements près du sol, remontée), sur le relevé que le moteur publie sous `?debug-surface` (`window.__surfaceCoverage`, une entrée par passe : carreaux voulus, absents, absents sans RIEN qui les couvre, déficit de finesse en niveaux, carreaux posés, en vol), pondéré par le temps, plus la netteté de l'image (variance du laplacien) toutes les 500 ms et les requêtes. `--query` compare deux comportements sur le MÊME build, `--throttle-kbps` freine le réseau.
- **Le correctif** : `core/tileFallback.ts` (pur, testé) choisit, pour chaque feuille découverte, son ancêtre trois niveaux plus haut (jamais plus grossier que le premier niveau peint : un carreau plus grossier que la texture livrée dégraderait la vue), au plus 24 à la fois. Le moteur les demande AVANT les feuilles, ou les reprend tout de suite parmi les carreaux retenus (sans requête) ; ils se peignent sous les feuilles (ordre de rendu et décalage de profondeur par niveau, déjà en place) et ne restent voulus que tant qu'une feuille qu'ils couvrent manque : posées et franches, les feuilles les rendent inutiles et ils partent (retenus). Aucune nouvelle source, aucun détail inventé : un ancêtre est une image publiée de la même mosaïque.
- **Mesuré** (Chromium, vrai GPU, 1280 x 800, 2 tirages par variante sauf mention ; « trou » = part du temps pondérée des carreaux voulus sans aucune couverture fine) :
  - Terre, Rome, descente : durée avec trou 16,6 s → 9,1 à 9,4 s (−45 %) ; part du trou 51 % → 42 % ; netteté 1 878 à 1 947 → 1 938 à 2 028 ; requêtes +10 % (986 → 1 091) ; carreaux posés au plus 510 à 524 → 513 à 536 ; requêtes simultanées inchangées (6).
  - Terre, glissements près du sol : trou 0,07 % → 0 ; remontée : durée avec trou 2,0 s → 1,4 s, netteté 665 → 705.
  - Terre, réseau freiné à 1,5 Mb/s (un tirage) : glissements, trou 63 % → 1,6 % (28,7 s → 2,9 s) ; remontée 87 % → 17,5 %.
  - Lune, Mare Tranquillitatis : descente 5,0 s → 4,5 s avec trou, netteté 900 → 1 105, plus aucune requête annulée (14 à 18 → 0) ; remontée 38 % → 25 %.
  - Mars, Olympus Mons : descente sans effet net (dans la dispersion), remontée 49 % → 30 %.
- **Mesuré, non retenu** : charger le plus grossier d'abord (plus de trous, 63 %) ; charger d'abord les feuilles sous la caméra puis les ancêtres (trous en plus, netteté égale) ; deux niveaux au lieu de trois (équivalent, un peu moins net à la remontée) ; un plafond de 8 ou 64 au lieu de 24 (aucune différence) ; garder un parent sous un enfant encore en fondu (AUCUNE différence mesurée, retiré : rien ne s'ajoute au moteur partagé sans bénéfice).
- **Réversible** : `?surface-fallback=0` coupe le repli (retour à l'ancien comportement sans redéploiement, et mesure A/B) ; l'option `fallbackLevels` du constructeur le règle pour les essais. Les essais d'un AUTRE mécanisme qui comptent les requêtes à l'unité (`PlanetarySurfaceEngine.test.ts`, `.swap.test.ts`) le coupent ; les autres le gardent. Gardes : `core/tileFallback.test.ts`, `PlanetarySurfaceEngine.fallback.test.ts` (ancêtres demandés d'abord, partis une fois les feuilles franches, rien de plus quand il est coupé ; falsifié : des ancêtres toujours voulus restent dans la scène).
- **Le coût par passe, corrigé le 2026-11-26** : la première version comparait chaque feuille voulue à chaque carreau posé (≈ 6 ms par passe pour 512 feuilles et 500 carreaux sur un PC rapide, autant pour le relevé `?debug-surface`), à chaque passe du moteur ; la CI de `main` a fait rougir `surfaceImageryEarth.spec.ts` sur un processeur plus lent (le scénario active `?debug-surface`). `core/tileFallback.coverageIndex` indexe les carreaux posés et leurs ancêtres (jusqu'au premier niveau peint) : 0,59 ms et 0,45 ms par passe (mesurés), réponses identiques à la comparaison carreau à carreau (essai d'équivalence sur tirages aléatoires, falsifié).
- **Le bandeau compte le sol peint par un ancêtre (2026-11-26)** : ce coût n'était PAS la cause du scénario rouge (même retard une fois corrigé). Un ancêtre de repli posé couvre ses feuilles, donc cesse d'être voulu ; il reste à l'écran (règle « couvre du sol voulu non peint »), mais le bandeau ne comptait que les carreaux VOULUS posés : caché jusqu'à la première feuille, plus de 30 s sur le coureur lent. Les feuilles absentes couvertes par un carreau plus grossier du jeu courant, posé et franc, comptent désormais comme peintes, et le bandeau annonce le niveau réellement montré sous la visée (`_shownUnder`). Mesuré en rendu logiciel, processeur freiné ×3 : bandeau à 7,8 et 11,1 s avec repli contre 11,8 et 14,6 s sans (deux tirages chacun, dispersion large) ; essai du moteur falsifié.
- **Limites** : le premier niveau peint n'a pas d'ancêtre plus fin que la texture globale (c'est elle, la couverture grossière continue) ; le déficit moyen de finesse pendant une descente reste de 2,7 niveaux sur la Terre (les feuilles arrivent au rythme du service) ; la mesure ne vaut pas pour un téléphone réel.

### Le téléphone : petits écrans, paysage, cibles tactiles (GAL-MOBILE-EXCELLENCE-001, 2026-11-26)

Une passe d'ergonomie sur ce qui était MESURÉ défaillant, sans refonte : rien n'a changé sur bureau.

- **Crédits de l'aide** : la grille `.credits-list` est en `auto minmax(0, 1fr)` et ses `dd` coupent n'importe où (`overflow-wrap: anywhere`). Avant, l'adresse insécable de l'archive Gaia (≈ 287 px) élargissait la colonne au-delà d'un écran de 412 px (`device-journeys`, aide et changement de langue rouges sur Pixel 7).
- **Cibles tactiles** (`pointer: coarse` seulement) : les titres dépliables de la fiche, le lien de source d'une découverte et le champ du temps du voisinage font au moins 24 px de haut (WCAG 2.2, 2.5.8 ; mesurés 16 à 21 px avant).
- **Noms d'étoiles du voisinage** : `ui/stellarView.updateLabels` ne pose aucun nom sous les commandes de l'en-tête, la note d'aide ou le volet (translucides : le nom se lisait à travers et brouillait leur texte sur iPhone SE). Les rectangles de ces obstacles sont relus au plus toutes les 250 ms, pas à chaque image.
- **Mesure de `device-readingLight`** : la luminance moyenne de la scène masque aussi `#formation-marker`, une légende passagère (« Olympus Mons · Mars ») qui faussait la comparaison de 5,5 niveaux sur iPhone ; l'assertion (`< 1.5`) est inchangée.
- **Preuves** : `e2e/device-smallScreens.spec.ts` (iPhone SE et Pixel 7 paysage, sur les deux moteurs de `pnpm test:mobile` : cibles de 24 px, aucun nom sous une commande, crédits dans l'écran ; falsifié), suite `device-*` complète hors CI, scénarios du voisinage rejoués sur bureau et téléphone.
- **Limites, écrites** : les liens au fil d'un texte gardent leur hauteur de ligne (exception de 2.5.8) ; en paysage, un nom d'étoile au bord de l'écran peut être coupé ; aucun téléphone réel (BrowserStack non utilisé pour ce lot).

### La traversée de l'atmosphère : les nuages réels jusqu'à leur couche, et le plan proche devant elle (GAL-EARTH-ATMOSPHERE-002, 2026-11-27)

**Ce que la descente montrait (mesuré, `scripts/measure-cloud-descent.mjs`, production, mêmes cadrages).** Aux îles Kerguelen (NOAA-21, 2026-11-20 07:30 UTC, couverture mesurée de 92 %), la caméra passait d'un plafond blanc continu à 41,8 km à un sol entièrement dégagé à 22,5 km, encore AU-DESSUS de la couche de représentation (10 km de près, `core/cloudShellAltitude`). Deux causes, chacune vérifiée :

- **la règle d'effacement** (`core/dataMagnification`, texel de 250 m au-delà de 6 pixels) retirait la couche régionale dès ~27 km ;
- **le plan proche** : la caméra le pose à la moitié de l'altitude AU-DESSUS DU SOL (`followNearPlane`), qui passait derrière la coque des nuages dès ~20 km d'altitude (à 11,2 km : coque à 1,2 km devant la caméra, plan proche à 5,6 km). Les nuages étaient coupés, sans erreur.

**Les corrections.**

- **Nuages de près** (`core/cloudNear`, `components/surface/cloudShellMaterial`) : l'alpha est aussi extrait d'un niveau de mipmap plus grossier de la MÊME tuile, choisi pour qu'un texel effectif tienne dans 3 pixels (au plus 6 niveaux, 16 km pour 250 m ; au-delà, la règle d'effacement reprend). C'est une moyenne de l'observation, jamais un détail ajouté. Gradients explicites (`2^lod / taille`) : multiplier les dérivées d'écran ne choisit pas le niveau voulu en grossissement (le niveau naturel y est négatif, ramené à 0).
- **Porte MODIS** : l'extraction vraies couleurs prend la neige pour un nuage (limite déjà écrite en #580) ; de près, le prolongement posait un voile continu sur l'Himalaya (mesuré à l'Everest). Il n'est montré que là où la fraction nuageuse MODIS du même jour (tests infrarouges) voit un nuage ; sans couverture MODIS, la porte reste ouverte. La couche loin de la caméra n'est pas touchée.
- **Plan proche devant la coque** (`core/surfaceApproach.followNearPlaneWithShell`, `CelestialObject.getNearShellRadius`, `CameraSystem`) : tant que la caméra est au-dessus de la coque des nuages VISIBLE, le plan proche reste à la moitié de la distance qui l'en sépare ; dessous, ou sans couche nuages, la règle du sol inchangée.
- **Désactivable** : `?cloud-near=0` rend la règle d'effacement (A/B sur le même build). La note des nuages (`weather.clouds.note`, quatre langues) dit le lissage de près et l'altitude de représentation non mesurée.

**Mesuré.**

- Descentes avant (production) / après (build local), mêmes cadrages et dates : Kerguelen (océan, côte), Brasília (terre), Lisbonne (côte), Everest (montagne), et la Lune (Montes Alpes, témoin d'un autre corps : identique). La couche reste visible et continue jusqu'à la coque (Kerguelen 22,5 et 11,2 km, Brasília 22,4 et 12,1 km, Lisbonne 25,9 et 14,6 km) ; sous la coque, rien ne change.
- Coût : même build, `?cloud-near=0` contre défaut. Rendu logiciel et processeur freiné ×4 : images par seconde identiques à chaque altitude (0,7 à 1,1 sur la plage des nuages). Pixel 7 émulé, processeur ×4 : 46,7 à 60,6 des deux côtés, sans écart systématique. Même nombre de carreaux (aucune requête en plus), mipmaps déjà générés (aucune mémoire en plus).

**Limites, dites.**

1. **Sous la coque, aucun plafond** : le moteur de tuiles ne sélectionne rien quand la caméra est à l'intérieur de la sphère qu'il sert (`radii <= lowest`). Un plafond nuageux vu par-dessous demanderait une sélection depuis l'intérieur dans le moteur PARTAGÉ : non entrepris. SUPERSEDED 2026-11-28 : servi de l'intérieur par GAL-EARTH-ATMOSPHERE-003 (§ suivant).
2. **Une seule altitude de représentation**, et aucune géométrie volumétrique : la structure interne d'un nuage n'est pas observée, rien ne la prétend.
3. L'extraction est non linéaire : appliquée à une couleur moyennée, une moitié nuage et moitié océan donne un voile partiel, pas la moitié exacte de la couverture.
4. **Neige en montagne** : la porte MODIS en retire une partie, pas tout (MODIS lui-même rapporte une fraction partielle sur la neige) ; mesuré à l'Everest entre 20 et 10 km.
5. **Réseau retardé** (300 ms, 1,5 Mb/s, Brasília) : un carreau proche pas encore arrivé laisse une lacune à bord droit dans la couche, jusqu'à son arrivée (absente avec 8 s d'attente) ; avant, la couche proche n'était pas montrée du tout.
6. Les petits traits sombres au bord lointain de la couche, à l'horizon, existaient déjà en production (mêmes cadrages) : non traités ici.
7. Lumière atmosphérique (AC3) : aucun défaut mesuré dans ces descentes (ciel bleu et brume à l'horizon sous 10 km, `core/atmosphereScattering`), donc aucune modification.

### Le plafond nuageux vu d'en dessous : la coque servie de l'intérieur (GAL-EARTH-ATMOSPHERE-003, 2026-11-28)

SUPERSEDED 2026-11-28, dans le § précédent : la limite (1) « Sous la coque, aucun plafond ». Le reste tient.

**Ce qui manquait (mesuré).** Sous la couche de représentation (10 km de près), le moteur de tuiles détachait tout (`radii <= lowest`) : vu du sol aux îles Kerguelen sous une couverture de 92 % (NOAA-21, 2026-11-20 07:30 UTC, midi local), le ciel restait bleu et vide.

**Trois corrections, dans le moteur partagé et dans la couche des nuages seulement.**

- **Sélection depuis l'intérieur** (`PlanetarySurfaceEngine`, `SurfaceHost.interiorGroundRatio`, facultatif) : une coque posée au-dessus d'un sol rend le rayon de ce sol en rayons de la coque ; le moteur continue de sélectionner tant que la caméra est au-dessus de ce sol, avec l'horizon du SOL vu de l'intérieur (le rayon rasant le sol touche la coque à acos(g/d) + acos(g) du nadir ; pour 10 km de coque il ne diffère de l'horizon extérieur que de quelques pour cent). Sans la déclaration, rien ne change : le sol et tous les autres corps gardent leur règle. Seule la façade des nuages (`CloudShellHost`) la déclare, le sol étant compté sur le plus petit demi-axe de l'ellipsoïde (aux Kerguelen, à 49° S, il passe 3,7 km sous la sphère moyenne : compté sur la sphère, le plafond se retirait à 2 km au-dessus du sol réel, mesuré).
- **Le dessous éclairé** (`cloudShellMaterial.UNDERSIDE_NORMAL_VERTEX_GLSL`) : Three dessine un matériau transparent en double face en DEUX passes, faces arrière puis faces avant, et dans la passe arrière `FLIP_SIDED` retourne la normale dans le shader de sommets. Le plafond vu du sol recevait la seule lumière ambiante, un voile noir sous un ciel bleu (mesuré : N·L du Soleil à 0 en dessous, 0,87 au-dessus, même lieu, même heure ; ciel à 45° de (10, 32, 67) à (2, 8, 23)). Une première correction côté fragment (`#ifdef DOUBLE_SIDED`) était sans effet, ce symbole n'étant pas défini dans ces passes : trouvé en marquant les faces d'une couleur. La normale garde le sens de la face éclairée : le dessous prend l'éclairage du dessus, une APPROXIMATION que la note des nuages dit dans les quatre langues (« Vus d'en dessous, éclairés comme leur sommet : une approximation, leur épaisseur n'est pas observée »).
- **Le plan proche sous la coque** (`core/surfaceApproach.followNearPlaneWithShell`) : la moitié de l'altitude au-dessus du sol pouvait dépasser la distance au plafond (caméra à 9 km, coque à 10 km : plan proche à 4,5 km). Il reste aussi à la moitié de la distance qui sépare la caméra de la coque.

**Ce qui n'est pas fait, délibérément.** Aucun brouillard de traversée ni aucune épaisseur : la donnée (VIIRS vraies couleurs) n'en donne pas. Près de la couche, les nuages les plus proches s'effacent par la règle de grossissement existante, au-dessus comme au-dessous. La couche reste à une seule altitude de représentation (10 km), qui n'est pas une mesure. **En rendu logiciel**, le plafond vu d'en dessous n'est pas servi : un voile transparent plein écran y doublait le temps d'image (Kerguelen, visée à 45° : 412 ms sans, 1 017 ms avec ; au sol 580 contre 1 021), sur un repli déjà à environ une image par seconde (`createCloudShell({ interior })`, posé par `ui/surfacePanel` selon `isSoftwareRenderer`).

**Mesurer.** `?cloud-interior=0` retire le plafond vu d'en dessous (A/B sur le même build). `scripts/measure-cloud-descent.mjs` gagne `--perf` (durées d'image médiane et p95, textures, triangles par cran, sonde `?debug-perf`), `--min-alt`, `--look-up 0,20,45,80` (au plus bas, visée relevée au-dessus du cadrage d'horizon par la sonde `?debug-surface`, `window.__lookUpDeg` → `CameraSystem.skyTiltRad` ; aucun visiteur ne la voit) et `--ascend N` (remontée).

**Mesuré** (vrai GPU, poste partagé, 1 280 × 800, une descente par cas ; « A/B » = même build avec `?cloud-interior=0`) :

- Kerguelen 07:30 (92 %) : le ciel à 45° passe de (10, 32, 67) sans plafond à (191, 189, 186) avec, gris-blanc, les trous de l'observation laissant le ciel bleu ; Kerguelen le 2026-11-22 (couverture faible, 6,5 % dans la source) : nuages épars et ciel bleu ; Brasília (au plancher de 7,6 km), Lisbonne, Everest (sommet à 8,8 km, la coque 1,2 km au-dessus) : nuages épars visibles ; la Lune (Montes Alpes) : identique, aucun carreau de nuages (témoin négatif).
- Franchissement à pas fins (Kerguelen, 20,8 → 4,7 km puis remontée jusqu'à 64 km) : plafond blanc sous la caméra à 12,4 km, sol dégagé et plafond en haut du cadre à 9,3 km, mêmes états à la remontée ; aucune face inversée, aucun trou persistant, 34 à 40 carreaux peints à chaque cran.
- Coût sous la coque, mêmes crans, avec contre sans : Kerguelen médiane 19,1 contre 19,4 ms, p95 23,1 contre 25,2 ; Brasília 17,4 contre 16,8 ms, p95 21,5 contre 20,4 (la dispersion d'un tirage à l'autre est du même ordre) ; Pixel 7 émulé 16,7 contre 16,7 ms. Textures atteintes par la scène : +45 à +80 Mio sur bureau, +47 Mio sur Pixel 7 (les carreaux de nuages, 40 au plus, environ 1,4 Mio chacun avec leurs niveaux de mipmap, et ceux retenus en mémoire). Requêtes GIBS par descente : 170 contre 216 (Kerguelen), 139 contre 137 (Brasília), aucune en échec.
- Mouvement réduit, réseau retardé (300 ms, 1,5 Mb/s) : plafond peint au sol, aucune requête en échec, aucune erreur de page.
- Cycle de vie au sol (script hors dépôt, vrai navigateur, service worker bloqué) : date suivante peinte en 2,7 s ; rafale de trois dates, la dernière gagne ; nuages éteints puis rallumés ; tuiles refusées sur un jour neuf (59 requêtes) : couche retirée, puis rétablie au jour suivant ; la Lune puis la Terre : couche retirée ; aucune erreur de page.
- Budget de démarrage : `worst-case-all` marge 42 823 octets (+423 : le décalage de visée de mesure et la phrase de la note).

**Observé, non traité (hors de ce lot).** (1) Le bord net vu du sol à environ 4° au-dessus de l'horizon aux Kerguelen est le bord de la fauchée VIIRS, visible à 228 km dans la même donnée (limite « coutures de fauchée » déjà écrite). (2) Au coucher du Soleil (15:00 UTC aux Kerguelen), la scène vue du sol est presque noire avec comme sans le plafond (niveau moyen 12,3 contre 11,2) : le ciel calculé ne montre pas de lueur crépusculaire du sol ; à étudier à part. SUPERSEDED 2026-11-28 : cause établie (exposition fixe de jour, le ciel calculé est juste) et corrigée par GAL-EARTH-LIGHTING-001 (§ suivant). (3) La nuit, le plafond n'est pas montré (l'alpha suit le terminateur, comme au-dessus) ; les lignes d'orbite et les noms de planètes, affichés par défaut, se voient aussi depuis le sol. (4) SUPERSEDED le même jour (finalisation) : « aucun geste du visiteur ne relève la visée » ; voir « Regarder le ciel » ci-dessous.

**Regarder le ciel (finalisation produit, 2026-11-28).** Près du sol, un curseur vertical « Viser le ciel » (`ui/skyLook`, morceau `skyLook` chargé par `ui/surfacePanel` la première fois que le cadrage d'horizon devient fort) relève la visée au-dessus du cadrage d'horizon (`CameraSystem.skyTiltRad`, de 0 à 90°), sans déplacer la caméra : rotation, zoom, plongée et glisser restent ceux du suivi. Le bouton « Horizon » rend le cadrage initial. Rien n'est propre à la Terre : la règle (`core/skyLook`) lit le relèvement d'horizon de la dernière image (`CameraSystem.horizonTiltNow`) et montre la commande au-delà de 1,0 rad (57°, soit sous ~207 km sur la Terre, ~56 km sur la Lune pour un champ de 55°), la retire sous 0,95 (hystérésis). Retirée (remontée, vol, mode Éducatif) ou au changement de corps, la visée revient à l'horizon et le focus quitte la commande. Clavier et toucher sont ceux d'un curseur natif (flèches, Début, Fin), libellés et valeur parlée dans les quatre langues (dictionnaires différés). La sonde `?debug-surface` ne pose plus la visée que si `window.__lookUpDeg` est donné. Qualifié en vrai navigateur SANS sonde ni injection (recherche, molette, clavier, pointeur) : Kerguelen sous 92 %, ciel couvert à 45° et à 90° ; Kerguelen le 2026-11-22 (nuages épars) ; Brasília ; la Lune (étoiles, commande présente, aucun nuage) ; Pixel 7 émulé au toucher (français), mouvement réduit (espagnol), portugais du Brésil ; Fin 90°, 45 flèches 45°, un clic ou une tape en haut du curseur 80°, Horizon 0 ; un glisser dans la scène garde la commande ; la remontée la retire (valeur 0) ; la Lune après la Terre aussi ; aucune erreur de page ; axe sans violation (WCAG 2.2 AA) à 1 280 et 390 px, bouton de 24 px. Limite : au plancher d'approche du téléphone (8,8 km au-dessus de la sphère aux Kerguelen, 1,2 km sous la couche), le zénith paraît dégagé, les nuages les plus proches s'effaçant par grossissement ; le plafond se lit en visée oblique. Libération mesurée (textures atteintes par la scène, `?debug-perf`) : au sol 725 textures, 1 169 Mio ; en orbite 69, 348 Mio ; nuages éteints −60 textures, −80 Mio ; sur la Lune 69, 356 Mio. Budget de démarrage : marge `worst-case-all` 42 729 octets. Garde : `core/skyLook.test.ts` (seuils Terre et Lune, hystérésis, bornes ; falsifié).

**Données d'altitude des sommets (AC3, étude seulement).** GIBS, source déjà employée et créditée, publie chaque jour la hauteur du sommet des nuages en PNG à palette : VIIRS NOAA-20 et Suomi NPP à 1 km (`VIIRS_NOAA20_Cloud_Top_Height_Day`), MODIS Aqua et Terra à 2 km, plus la pression et la température du sommet (MODIS), lu dans les capabilities le 2026-11-28. Aucune couche pour NOAA-21, le satellite des vraies couleurs : l'employer mêlerait deux passages (environ 50 minutes d'écart). Faisable plus tard (palette décodée comme `gibsColormap.json`, une altitude par carreau ou par pixel) ; rien n'est intégré ici.

**Preuves.** `PlanetarySurfaceEngine.interior.test.ts` (sans déclaration rien sous la coque ; déclarée, le zénith demandé et rien au-delà de l'horizon du sol ; sous le sol, rien ; au-dessus, sélection identique ; falsifié : porte fermée), `ui/cloudShell.test.ts` (sol sur l'ellipsoïde, `interior: false` ; normale du dessous dans le shader de sommets ; jamais en rendu logiciel ; chacun falsifié), `core/surfaceApproach.test.ts` (plan proche sous la coque, falsifié par l'ancienne règle). Pas de nouveau scénario e2e : la CI est à sa capacité (`cloudShell.spec.ts` mesuré à 144 s), et le parcours a été joué en vrai navigateur ci-dessus.

### Le cycle lumineux vu du sol : l'œil adapté au ciel du lieu (GAL-EARTH-LIGHTING-001, 2026-11-28)

**Le défaut, reproduit.** Aux îles Kerguelen (2026-11-20), vu du sol, le ciel du coucher sortait presque noir : zénith (5, 7, 10) sur 255 avec le Soleil à 0°, (5, 7, 9) à −3° et −6° ; vers le Soleil, (39, 35, 33) au coucher, plus rien à −6°.

**La cause, établie avant de modifier.** Ce n'est ni le modèle ni la diffusion multiple. Le miroir JS du shader (`zenithSkyLuminance`, table de Hillaire comprise) donne au zénith, depuis le niveau de la mer, 0,83 du zénith de référence avec le Soleil à 45°, 0,49 à 15°, 0,29 à 5°, 0,095 au coucher, 1,4·10⁻² à −3°, 3,8·10⁻⁴ à −6°, 1,9·10⁻⁶ à −12°, 2·10⁻⁹ à −18°. **Confronté à une mesure** : converties en cd/m² par la constante solaire lumineuse (133,8 klx, Darula, Kittler et Gueymard 2005), ces valeurs donnent 0,66 cd/m² à −6° et 3,2·10⁻³ à −12°, contre 0,52 et 1,5·10⁻³ pour le zénith du crépuscule mesuré à Paranal (Patat et al. 2006, arXiv astro-ph/0604128, table 1, bande V ; conversion 1,08·10⁵ × 10^(−0,4 m)), un site à 2 635 m dans un air très pur, donc plus sombre ; écart de 25 % et d'un facteur 2, tenu par un test. La cause est l'AFFICHAGE : toute la scène est rendue à UNE exposition, fixée pour le jour (sur ces cadrages, le ciel de midi sort vers 140 à 145 sur 255), sous la courbe ACES qui écrase les basses lumières ; 10 % du jour y sort à quelques niveaux, et le crépuscule à zéro. L'œil réel s'adapte.

**La correction** (`core/skyAdaptation`, posée dans le morceau du ciel `components/celestial/skyLayer`, aucun octet au démarrage). Le facteur de contraste de Ward (1994, « A Contrast-Based Scalefactor for Luminance Display », Graphics Gems IV ; formule lue dans G. Matkovic, thèse TU Wien 1997, § 4.3, éq. 4.16, d'après les seuils de Blackwell) : entre deux niveaux d'adaptation, gain = [(1,219 + L_ref^0,4) / (1,219 + L^0,4)]^2,5.
- L : la luminance du zénith AU NIVEAU DE LA MER sous la caméra pour la hauteur du Soleil du moment, en cd/m² par la constante solaire lumineuse (canal vert pris pour la luminance) ; l'état lumineux du LIEU, pas celui de l'air au-dessus de la caméra (à 30 km de jour, l'œil reste adapté au sol éclairé).
- L_ref : la même luminance avec le Soleil à 45° ; le gain ne descend jamais sous 1, donc **un ciel de jour (Soleil à 45° et plus) est exactement celui d'avant** (mesuré : ×1,01, mêmes valeurs).
- Affaibli linéairement avec l'altitude de la caméra jusqu'à 1 au sommet de l'air (60 km) : vu de l'orbite rien ne change, et la sortie de l'air est continue.
- **Appliqué à la lumière de l'AIR seulement** : un uniforme partagé (`uSunIntensity`) par le ciel et le voile de perspective aérienne. Le sol éclairé, les nuages, les étoiles, la Voie lactée et les lumières des villes ne sont pas relevés : une exposition globale de ×200 à ×600 éclairerait le sol la nuit par la lumière ambiante constante et brûlerait les villes (défaut déjà mesuré ici, « l'éclairage et non l'exposition »). C'est une **approximation d'exposition**, dite comme telle : l'œil réel adapte toute la scène et passe à la vision des bâtonnets sous ~10⁻³ cd/m², que ce modèle ne représente pas.
- Les étoiles gardent leur règle (`starVisibility`, sur la luminance PHYSIQUE, non adaptée) : leur apparition au crépuscule ne bouge pas.
- `?sky-adapt=0` rend l'exposition fixe d'avant (A/B sur le même build). La sonde `?debug-surface` affiche `air (adapt.) ×G` ; pour la mesure seulement, `window.__headingDeg` tourne la visée autour de la verticale (`CameraSystem.skyHeadingRad`).

**Les nuages régionaux reçoivent le voile de l'air** (AC3) : quand le ciel est posé, la prise en charge d'un matériau de carreau de nuages (`adoptOverlayMaterial`) lui ajoute la perspective aérienne en mode `vertex` (l'air entre l'œil et le point du nuage, juste vu d'en dessous comme d'au-dessus ; le mode `below` de la couche mondiale irait au niveau de la mer, faux vu du sol). Ils prennent ainsi devant eux la lumière de l'air adaptée du crépuscule. Aucune épaisseur, altitude réelle ni lumière interne n'est supposée ; de jour l'effet est de 1 à 2 niveaux (production contre branche, Kerguelen, Soleil à 15° et 5°).

**Mesuré** (`node scripts/measure-sky-cycle.mjs`, vrai GPU, 1 280 × 800, temps arrêté, au plus bas de la descente ; ciel = moyenne de la moitié haute du centre de l'image ; « avant » = même build avec `?sky-adapt=0`). Kerguelen, bleu du ciel vers le Soleil puis au zénith :

| Soleil | gain | vers le Soleil | zénith |
|---|---|---|---|
| +45° | ×1,01 | 144 → 144 | 145 → 145 |
| +15° | ×1,57 | 114 → 122 | 93 → 95 |
| +5° | ×2,41 | 74 → 90 | 46 → 53 |
| 0° | ×6,44 | 35 → 58 | 10 → 32 |
| −3° | ×28,6 | 18 → 49 | 9 → 32 |
| −6° | ×213 | 10 → 35 | 9 → 12 |
| −12° | ×568 | 9 → 9 | 9 → 9 |
| −18° | ×661 | 9 → 9 | 9 → 9 |

- Lisbonne (Soleil à +15°, 0°, −6°, −12°) : même profil (zénith du coucher 10 → 39, lueur à −6° 9 → 31). Avec les nuages (Kerguelen, couverture de 92 %) : plafond gris éclairé à +15°, bande orangée sous les nuages au coucher, silhouettes sombres sur une lueur violette et orangée à −3°.
- Orbite, 100 km et la Lune : gain 1, valeurs identiques. Rendu logiciel et mouvement réduit : mêmes gains et même ciel ; Pixel 7 émulé au plancher du téléphone (9,35 km) : gain affaibli par l'altitude (×4,5 au coucher), aucune erreur.
- Coût : aucun. Médiane 16,7 ms des deux côtés, p95 18,1 contre 18,0 ms, textures identiques (1 245 Mio : aucune texture ajoutée ; la luminance d'adaptation est calculée une fois par millième du cosinus du Soleil). Budget de démarrage : marge `worst-case-all` 42 633 octets.
- Continuité : le ciel affiché décroît sans saut ni inversion du jour à la nuit (test) ; l'horizon reste continu entre le voile du sol et le ciel. Les plaques posées au-dessus de l'horizon vues sur une première prise étaient des carreaux grossiers encore en chemin (absentes avec 5 s d'attente) ; le script attend désormais.

**Limites, dites.** (1) À −12°, l'adaptation (×568) laisse voir une mince bande rouge sur l'horizon vers le Soleil, là où un œil voit au mieux une lueur à peine perceptible : l'approximation n'a pas de vision des bâtonnets. (2) Le zénith à −6° reste sombre (9 → 12) : le zénith de jour lui-même est sombre à cette exposition, et la courbe ACES écrase les basses lumières. (3) Le sol au crépuscule n'est éclairé que par le Soleil direct (et la lumière ambiante constante du moteur) : la lumière du ciel sur le sol n'est pas modélisée, et il n'est pas relevé. (4) Le modèle est celui de Bruneton (diffusion simple et multiple de Hillaire) pour une atmosphère moyenne ; aucune turbidité ni aucun aérosol du jour. (5) La sonde de cap n'est pas une commande du visiteur.

**Preuves.** `core/skyAdaptation.test.ts` (formule de Ward lue à la source, jour inchangé, ciel affiché décroissant, zénith confronté à Paranal, bornes, altitude ; falsifié deux fois) ; la régression de la commande « Viser le ciel » de #596 intégrée à `e2e/regionalImagery.spec.ts` (descente sur Paris déjà jouée : commande présente, Fin à 90°, point sous la caméra inchangé, Horizon à 0 ; falsifié : un Horizon sans effet échoue), sans démarrage de plus.

### Le relief mesuré de Mercure et de Vénus (GAL-PLANETARY-RELIEF-001, 2026-11-28)

**Les sources, lues à la source le 2026-11-28.**
- **Mercure** : MNT global de l'USGS, `Mercury_Messenger_USGS_DEM_Global_665m_v2.tif` (fiche Astropedia « Mercury MESSENGER Global DEM 665m ») : réseau de contrôle stéréo de 100 432 images MDIS (Becker et al.), GeoTIFF équirectangulaire projeté en mètres, entiers signés 16 bits sans compression, échelle 0,5 m (métadonnées GDAL), valeur absente −32 768 (aucune présente), sphère de 2 439,4 km, 64 px/degré (665 m), longitudes Est. Le méridien central déclaré (`ProjCenterLongGeoKey`) vaut 180° : la première colonne est à 0° et la grille couvre 0 → 360° Est, comme le dit la fiche. Droits : « Access Constraints : None », « Use Constraints : Please cite authors », produit de l'USGS (domaine public fédéral). 506 Mo, lu en entier.
- **Vénus** : Magellan Global Topographic Data Record, `MGN-V-RDRS-5-GDR-TOPOGRAPHIC-V1.0`, volume MG_3002 du nœud Géosciences du PDS (producteur P. G. Ford, MIT ; altimétrie du 1990-09-15 au 1992-09-14). Les 32 trames SINUSOÏDALES (4 lignes de 8, 1 024 × 1 024, entiers 16 bits non signés, rayon = DN + 6 039 999 m, absent = 0), sphère de 6 051,0 km, 22,755556 px/degré (4 641 m) : exactement le niveau 4 de la pyramide. **Le pas de la grille n'est pas la résolution effective** : l'étiquette du jeu (`gtdrds.lbl`) dit les rayons mesurés « re-sampled … at a resolution of about 5x5 kilometers per pixel » et déclare une résolution d'échantillonnage de 9 282 m (`SAMPLING_PARAMETER_RESOLUTION`), le double du pas ; le titre de la fiche, donc le bandeau du relief et `/sources`, porte les deux. La projection sinusoïdale couvre tout le globe, pôles compris (la Mercator s'arrête à ±85°). Équations de `label/dsmap.lbl` : LINE = SPECLINE − LAT·SCALE + 0,5 et SAMPLE = PROJSAMP + (LON − PROJ_LON)·SCALE·cos(LAT) + 0,5, SCALE = rayon / MAP_SCALE. Droits : produits de la NASA, domaine public.

**Le cuiseur, étendu sans toucher aux chemins existants** (`scripts/height-sources.mjs`, branché dans `bake-surface-height-tiles.mjs`).
- Un lecteur de GeoTIFF projeté équirectangulaire (emprise, méridien central, sphère, échelle et valeur absente lus dans les balises ; une emprise qui n'est pas le globe, une autre projection ou un décalage GDAL non nul sont refusés).
- Un lecteur des trames du GTDR : chaque étiquette est vérifiée (projection, type, sphère, MAP_SCALE contre MAP_RESOLUTION) et chaque trame doit porter les décalages de SA position dans la mosaïque ; réassemblage puis reprojection bilinéaire sur la grille équirectangulaire de même résolution.
- **Les trous se comblent et se déclarent** : 2,59 % de l'aire de Vénus n'a pas d'altimétrie (surtout au-delà de 60° de latitude). Une pyramide « push-pull » tend une surface lisse entre les bords mesurés (moyenne des échantillons mesurés voisins, aucun détail ajouté). La part comblée, pondérée par l'aire, est écrite dans le manifeste (`coverage[].filled`), lue par l'application et dite par le bandeau du relief dans les quatre langues (« 2,6 % de la surface sans mesure, comblés par interpolation »). Mercure n'a aucun trou.
- **Aires régionales tirées de la source du socle** (`fromBase`) et **aire entière** (`fullExtent`) : le plafond historique d'une aire (2° x 3°, fait pour les cratères de la Lune et de Mars) est gardé pour tous ; une aire qui le déclare prend son diamètre UAI entier. Une aire qui franchit l'antiméridien se coupe en deux emprises du même nom (Caloris Planitia : 135…180° et −180…−168,75°) ; en une seule, son emprise devenait la bande de −180° à 180° et l'application y aurait cherché des tuiles jamais cuites (vu au premier essai, corrigé avant toute cuisson).

**Ce qui est cuit.** Mercure : socle global au niveau 4 (512 tuiles), aires nommées d'après le répertoire de l'UAI au niveau 5 (Caloris Planitia, 1 500 km, entière ; Beethoven, entière ; Discovery Rupes, entière, et niveau 6) et au niveau 6 (Rachmaninoff, Kuiper) : 689 tuiles, 91,0 Mo, altitudes −5 381 à +4 480,5 m au-dessus de la sphère de 2 439,4 km. Vénus : socle global au niveau 4, la résolution native (512 tuiles, 67,7 Mo), altitudes −2 985 à +11 399 m au-dessus de 6 051,0 km ; aucune aire plus fine (la source n'a rien de plus fin). Aucune exagération verticale.

**Témoins indépendants, sur les octets cuits** (`config/surfaceHeights.test.ts`).
- Mercure : extrêmes publiés lors de la diffusion du modèle (JHU APL, 2016 : environ +4,48 km juste au sud de l'équateur, −5,38 km dans Rachmaninoff) ; le cuit donne −5 381 et +4 480,5 m, et le point le plus bas de l'aire fine est à l'intérieur de Rachmaninoff (UAI 14653).
- Vénus : le point le plus haut du globe cuit est dans le disque de Maxwell Montes (UAI 3766 : 65,2° N, 3,3° E, 797 km), à 10,6 km au-dessus du rayon moyen de 6 051,8 km ; le sommet local de Maat Mons tombe dans son disque (UAI 3550 : 0,5° N, 194,6° E). La convention des longitudes Est est ainsi confirmée par deux formations.
- Les règles communes à tout relief livré passent sur les deux jeux : rayon aux pôles près du rayon polaire rendu, globe supposé par le cuiseur identique à celui que l'application dessine, tuiles et poids conformes au manifeste.

**Ce que voit le visiteur, mesuré** (`node scripts/measure-cloud-descent.mjs`, qui relève désormais la hauteur au-dessus du sol mesuré et le niveau de relief servi ; vrai GPU ; « avant » = production).
- Vénus (Maxwell Montes) : relief global dès ~3 300 km ; le plancher d'approche suit le sol mesuré (6,2 km au-dessus du sommet de Maxwell, contre une sphère plate à 7 km avant). Mercure : relief global dès ~1 300 km, puis aires fines (niveaux 5 et 6) dès ~450 km au-dessus de Rachmaninoff et de Discovery Rupes. Jamais de traversée du terrain (hauteur au-dessus du sol toujours positive), aucune erreur de page, la commande « Viser le ciel » et la remontée inchangées.
- L'effet visuel est MODESTE, et c'est la physique : au plancher d'approche (~22 km au-dessus de Mercure, fixé par la finesse de l'imagerie MDIS), l'horizon est à ~330 km, où 2 km de relief sous-tendent ~0,35°. Mesuré à Discovery Rupes : l'horizon monte de 1 à 4 pixels. À Vénus, le relief à 4,6 km par pixel est doux et l'imagerie radar domine l'image.
- Coût (Maxwell, au plancher, même cadrage) : durée d'image 16,7 ms en médiane et 18,0 en p95 des deux côtés, textures identiques, géométrie 13,6 → 16,6 Mio et triangles 74 513 → 184 593 (les carreaux portent le relief). Pixel 7 émulé, réseau retardé et rendu logiciel (157 ms par image au plancher) : relief servi, aucune erreur.

**Cohérence.** Mercure reste sans atmosphère. Vénus distingue trois choses : l'IMAGERIE radar de Magellan (`colorNature: radar`, jamais une photographie visible), le RELIEF mesuré par l'altimètre (ce lot) et ses parties COMBLÉES (déclarées) ; aucune atmosphère vénusienne n'est simulée. La phase de rotation de Mercure et de Vénus n'est pas datée dans l'application (`config/datedRotation`) : l'éclairage d'un lieu à une date n'est pas celui de la réalité (Rachmaninoff était de nuit à la date des captures).

**Publication.** 1 203 fichiers neufs (Mercure 690, Vénus 513 avec leurs manifestes), 158,7 Mo, sous `public/assets/height-tiles/{mercury,venus}/` comme la Lune, Mars et Cérès, servis par Pages (de ~7 760 à ~8 960 fichiers pour un plafond de 20 000 ; 132 Ko au plus par fichier). Publication additive : aucun fichier existant n'est modifié ; empreintes SHA-256 de chaque fichier relevées avant publication.

### Les grandes expéditions spatiales (GAL-TOUR-EXCELLENCE-002, 2026-11-27)

Quatre visites nouvelles, des fiches de `src/registry/tours/` chargées à la demande comme les autres (§ « Les visites à la demande ») : **Voyager 2, les quatre géantes** (`voyager2-giants`), **Cassini-Huygens, treize ans à Saturne** (`cassini-saturn-titan`), **Juno à Jupiter, par les pôles** (`juno-jupiter`), **OSIRIS-REx, un échantillon de Bennu** (`osiris-rex-bennu`). Quatre langues, rangées après New Horizons dans `order.json`.

**La sélection (AC1), confrontée au catalogue.** Les cinq missions proposées ont toutes une trajectoire Horizons et un modèle 3D de la NASA. Retenues : celles où la scène peut montrer quelque chose de PROPRE à la mission en plus des instants calculés (le relevé des survols, des mises en orbite, des contacts et des périjoves, `src/seo/*.json`) : la carte de Triton par Voyager 2, la mosaïque infrarouge de Titan et la fin de Cassini, les périjoves de Juno et les cartes OPAL datées de Jupiter, la mosaïque OCAMS et le modèle de forme de Bennu avec le contact de six secondes. **Non retenue, Rosetta à 67P** : le gazetteer de l'UAI ne porte aucun nom sur la comète (les noms de régions sont ceux de l'ESA, pas de l'UAI), donc aucune plongée sur un lieu nommé, et l'activité de la comète n'est pas représentable. La visite se serait réduite à deux instants calculés (mise en orbite, repos du 2016-09-30) autour d'une forme. Aucune visite existante n'est dupliquée (New Horizons à Pluton reste la seule sur Pluton).

**Deux formes d'étape ajoutées, génériques** (le vocabulaire passe de neuf à onze, § « Le vocabulaire des étapes est FERMÉ »), chacune servant plusieurs visites :
- `inspectCraft` (les quatre visites) ouvre l'inspection 3D de GAL-OBJECT-IMMERSION-001, par le même `openCraft` que le bouton d'une fiche ; la fiche nomme la SONDE, l'hôte prend le modèle par `craftModelFor`. La carte de la visite porte `aria-live`, que l'inspection ne masque pas (elle épargne les régions vivantes, comme la vue stellaire) : la visite retire donc sa carte et lui laisse le clavier (Échap ferme l'INSPECTION, les flèches la font tourner), puis la rend, focus sur « Pause ». `CraftOpener` résout désormais `true` quand la vue est OUVERTE : une première version scrutait `#craft-view` toutes les 50 ms et ratait une inspection ouverte puis fermée entre deux lectures (trouvé par l'e2e, la visite restait 30 s sans carte).
- `setEdition` (Juno : Jupiter 2015 ; Cassini : Saturne 2018 ; Voyager : Uranus et Neptune 2015) pose une observation datée de GAL-ATMOSPHERES-001 par `CelestialObject.setLayerEdition`, le catalogue `virtual:surface-edition-catalogue` chargé à la première étape. Elle existe pour ne pas présenter la carte la plus récente comme contemporaine d'une mission ancienne : la règle, tenue par `tourExpeditions.test.ts`, est l'édition la PLUS PROCHE de la date de la scène, et la légende suivante dit son jour. La fiche ouverte par le vol la décrit (mesuré : « 2015 » pendant la visite, l'édition par défaut après). Le bloc des éditions rend déjà le défaut quand la fiche quitte le corps, au bureau comme à 390 px, pour une édition POSÉE. SUPERSEDED le même jour (finalisation) : « retirer la restauration propre à la visite ne change pas l'état final » ne vaut que pour une édition posée ; pour une édition encore EN VOL à la fermeture, la restauration de la visite est la seule garde (falsifié : sans elle, la carte de 2015 arrive après la fermeture et se pose).

**Correction du lecteur, petite et générique** : `render()` ne traitait pas `setMode` ; pendant le glissement d'échelle animé, « Suivant » restait actif sur une légende vide (vu par l'e2e en mouvement non réduit, sur toute visite qui commence par `setMode`).

**L'exactitude (AC4).**
- Chaque instant, distance et vitesse des légendes est lu dans le relevé qui le porte et confronté par `src/config/tourExpeditions.test.ts` dans les quatre langues (motif numérique tolérant aux séparateurs) : survols de Voyager 1 et 2, mises en orbite de Cassini, Juno, OSIRIS-REx, contacts de Cassini (niveau de 1 bar, scène une minute avant comme la page du contact) et d'OSIRIS-REx (224 m du centre, six secondes), périjoves 1 et 66 et les intervalles 53,2 et 32,7 jours calculés sur la liste, diamètre de Bennu, latitude de Hokioi, distance de 120 km entre Shangri La (gazetteer) et le site de Huygens (ESA), recalculée.
- **Une caméra « depuis la sonde » n'est posée que sur un segment du manifeste CENTRÉ sur le corps et couvrant l'instant** (le service y propage à deux corps autour du corps entre deux états Horizons). La mise en orbite de Cassini n'en a pas : elle tombe pendant la combustion de 96 minutes, et la visite cadre Saturne sans prétendre à la place de la sonde. Quand la sonde était plus près que la borne de 1,5 rayon, la légende le dit (test).
- Les faits d'opération ne viennent pas de la trajectoire et sont NOMMÉS comme tels, lus aux sources le 2026-11-27 : NASA (Juno : combustion de 35 min, fin confirmée sur Terre à 03:53 UTC, PJ0 = mise en orbite ; Cassini : passage entre les anneaux F et G et combustion de 96 min, 22 orbites du Grand Final, perte de contact vers 10:31 UTC à Saturne, dernier signal 83 min plus tard ; OSIRIS-REx : poussée de huit secondes, record du plus petit objet mis en orbite, site Nightingale dans le cratère Hokioi, capsule larguée à environ 102 000 km et posée dans l'Utah à 14:52 UTC ; Voyager 2 : lancement le 20 août 1977, alignement tous les 175 ans environ, seul engin à Uranus et Neptune, Grande Tache sombre disparue des images de Hubble en 1994) et ESA (Huygens : descente de 2 h 28, site à 10,3° S, 192,3° O, premier atterrissage dans le Système solaire extérieur, sol comparé à du sable humide semé de galets de glace). Une heure de contact d'OSIRIS-REx avancée par la presse (18:08 EDT) n'a pas été confirmée à la source : elle n'est pas citée.
- **Vu sur les captures, corrigé** : au plus près, Uranus et Neptune ne montraient presque que leur face de nuit (Voyager 2 y passait au-dessus), et la carte dont parlait la légende ne se voyait pas. Chaque arrêt est désormais en deux temps : le plus près depuis la direction de la sonde, puis la planète vue depuis la direction de la Terre, d'où Hubble l'observe (`from: "earth"`, un corps nommé, pas un angle), avec la carte datée. Et Shangri La (Titan) et Hokioi (Bennu) tombaient côté nuit : la phase de rotation de Titan, Bennu et Triton n'est pas datée (`config/datedRotation` ne porte que la Lune et Mars), donc la lumière sur le lieu n'est pas celle de la date. La légende qui suit chaque plongée sur un tel corps le dit, dans les quatre langues (règle de `tourExpeditions.test.ts`, falsifiée). La règle « depuis la sonde » ne vise que les SONDES du registre : la Terre a son propre fichier héliocentrique.
- Ce qui est représenté est dit : les nuages des géantes sont des cartes de Hubble datées (jamais de l'époque de Voyager ni de Juno), Titan, Bennu et Triton portent des surfaces de la mission elle-même (Cassini ISS infrarouge 702 m, OCAMS en niveaux de gris, mosaïque Voyager 2 en fausses couleurs), et le modèle 3D est représentatif, à une échelle de présentation.

**Qualifié** : `e2e/tourExpeditions.spec.ts`, chaque expédition jouée en entier au bureau (inspection ouverte, fermée par Échap sans fermer la visite, carte rendue avec le focus sur « Pause », mode de départ rendu, adresse sans `tour`), Juno avec pause, reprise et Échap en pleine visite (mode et édition rendus), OSIRIS-REx et Juno à 390 px, Voyager en mouvement non réduit. Falsifiés : sans le garde du clavier pendant l'inspection, Échap ferme aussi la visite et la carte ne revient pas ; un chiffre, une édition ou un segment changé dans une fiche font échouer `tourExpeditions.test.ts`.

**Finalisation (revue du CTO, 2026-11-27) : l'observation qui manque, la fermeture pendant un chargement.**
- **Un échec est DIT.** Si l'observation demandée ne se pose pas (texture refusée, catalogue indisponible), la carte de la visite affiche, à côté de la légende qui suit, que l'observation du jour demandé n'a pas pu être chargée, que la carte du jour qui reste à l'écran est affichée, et que la légende décrit donc une observation qui n'est pas montrée (`tours.edition.unavailable`, quatre langues, dans les dictionnaires principaux pour ne dépendre d'aucun autre téléchargement ; une forme sans date quand le catalogue lui-même manque). La carte restante est lue sur le moteur (`appliedTextureBase`), comme la fiche. La visite continue ; le signalement s'efface au vol suivant.
- **Le catalogue est protégé** : son import refusé est intercepté (journal, signalement), jamais une promesse rejetée non traitée.
- **Fermer pendant un chargement rend la main tout de suite.** Le moteur attendait la promesse de l'hôte : une observation retenue par le réseau gardait la visite ouverte jusqu'à son arrivée. `setEdition` et l'ouverture d'`inspectCraft` courent désormais contre l'annulation (`untilSettledOrCancelled`, `core/tourEngine`) ; l'hôte, qui capture la visite qui demande, n'applique rien d'une réponse caduque, et la fin de visite redemande l'édition par défaut pour toute demande encore en vol (le moteur ne pose que la dernière).
- **La sortie est garantie** : une étape qui lève termine la visite comme une fin normale (mode, vitesse, édition rendus), au lieu de la laisser ouverte.
- **Gardes falsifiées** : `tourEngine.test.ts` (fermeture pendant une édition qui ne répond pas : rend la main ; sans la course, 30 s d'attente), `e2e/tourExpeditions.spec.ts` (observation refusée : signalement dans la carte, la fiche et la scène gardent 2025, la visite va au bout ; observation retenue 8 s puis Échap : carte fermée en moins de 3 s, aucune image de 2015 ensuite ; catalogue refusé : signalement, visite au bout). Chacune des quatre gardes retirée fait échouer son scénario. Un `.catch` explicite sur la promesse abandonnée a été essayé puis retiré : `Promise.race` y est déjà abonné, le retirer ne change rien (mesuré).
- **Durée e2e mesurée** : 453 s ramenées à l'EPYC 7763 (campagne 45969792168, contre 800 s estimées), relue par `pnpm e2e:durations` sur les deux runs de référence et cette campagne ; plus aucune estimation dans le fichier ; 14 machines de 21,5 à 21,7 min ramenées, seuils inchangés.

**Coût mesuré.** Rien au démarrage : fiches, lecteur et catalogue des éditions restent à la demande. Marge `worst-case-all` **45 065 o** (47 079 avant, plancher 30 Kio) : le profil `?tour=` compte la fiche la plus lourde de la famille, désormais Voyager 2. Le catalogue des éditions, lu par deux morceaux hors démarrage (fiche et lecteur), devient un morceau partagé : le module virtuel s'appelle désormais `virtual:surface-edition-catalogue` (SUPERSEDED 2026-11-27 : `virtual:surface-editions`), parce que le morceau `_virtual_surface-editions` ressemblait à un nom haché pour la garde de `startupBudget.test.ts` (huit caractères après le dernier tiret), et il est classé hors démarrage. `e2e/tourExpeditions.spec.ts` était pesé à 800 s par estimation (SUPERSEDED : 453 s mesurées, voir la finalisation ci-dessus).

**Limites** : le réseau extérieur est coupé en e2e, donc le modèle 3D n'y est pas chargé (le parcours de l'inspection est prouvé, pas le rendu du modèle, déjà couvert par `built-craftInspector`) ; la direction « depuis la sonde » vient de la propagation entre états d'Horizons, son écart à la position vraie n'est pas mesuré ici ; Huygens et la capsule d'OSIRIS-REx ne sont pas dessinées ; le temps de la scène continue de courir pendant une légende (vitesse 1), comme dans les autres visites ; pas de téléphone réel.

### La vitesse mesurée après une visite : un affichage en retard, une date retenue, une horloge qui perdait du temps (GAL-CI-RELIABILITY-001, 2026-11-29)

**Le témoin.** Run 46194455956 de `main` (Xeon 8370C) : `e2e/tourSpeed.spec.ts`, scénario Kuiper, vert au réessai seulement. 28 304 s simulées en 2,412 s réelles, soit 11 734,7 s/s pour une borne basse de 11 880. La trace du réessai réussi montre des images d'environ 400 ms, un `evaluate` à environ 800 ms et 23 503 s/s.

**Mesuré** sur un poste Windows (Chromium sans tête, rendu logiciel, serveur de dev), après la visite Kuiper, curseur à 80 (23 685 s/s demandés, libellé 6,6 h/s), l'horloge interne lue dans le même appel que l'affichage :

| Condition | Taux lu sur l'affichage à 2 s d'écart | Horloge interne |
| --- | --- | --- |
| processeur freiné × 6 (images d'environ 125 ms) | 19 922 à 26 790 | 23 231 à 23 457, aucune retenue |
| fil occupé 350 ms par image (images d'environ 430 ms), sans retenue | 18 831 à 28 632 | 23 662 à 23 700 |
| processeur freiné × 20 ou images de 430 ms, avec retenues | jusqu'à 0 | réellement ralentie ou arrêtée |

Trois mécanismes distincts :

1. **Erreur de mesure.** `ui/timePanel` réécrit l'heure toutes les 250 ms à partir de la dernière image : la valeur lue a l'âge de cette image (0,43 ou 0,86 s à 430 ms par image). Deux lectures d'âges différents faussent le taux d'une image ou plus sur une fenêtre de 2 s. Sans retenue, le pire relevé observé s'écartait de 31 % (frein × 20), sans franchir la borne des 50 %.
2. **Date retenue, comportement voulu.** En lecture rapide sous charge, des fenêtres d'éphémérides arrivent après le moment où la date en a besoin et l'horloge attend (lot 17, D3). Dans les reproductions où la vitesse n'était pas plafonnée, un relevé hors bornes tombait toujours sur une fenêtre contenant une retenue (2 sur 20 au frein × 20, 2 sur 34 à 430 ms par image).
3. **Défaut produit, corrigé.** `SimulationClock.setTimeScale` ré-ancrait l'horloge sur la date de la DERNIÈRE image et jetait le temps écoulé depuis. `ui/playback` réaffirme la vitesse chaque fois que le plafond de débit bouge, jusqu'à plusieurs fois par seconde en lecture : à × 6 l'horloge tournait 1,3 à 2,2 % trop lentement (185 ré-ancrages pendant les relevés, environ 10 ms perdues chacun), davantage à × 20 (des dizaines de millisecondes par ré-ancrage). Après correction, 23 676 à 23 691 s/s.

**Attribution du témoin.** Son premier passage n'est pas tracé : la part de chaque mécanisme dans CE relevé n'est pas établie. Le défaut 3 vaut quelques pour cent et le retard d'affichage seul n'a pas atteint la borne ; la combinaison d'une retenue et du retard d'affichage est la cause la plus probable.

**Corrections.**
- Produit : `setTimeScale` ancre sur l'instant simulé COURANT (le temps écoulé compte à l'ancienne vitesse) ; la date n'avance toujours qu'à la synchronisation d'une image, la seule que la garde D3 vérifie ; la reprise après une pause passe par `holdAt`. Gardes dans `core/SimulationClock.test.ts` et `core/ephemerisClockGate.test.ts`, vues échouer sur l'ancien code.
- Mesure (`e2e/tourSpeed.spec.ts`) : chaque valeur est relevée au moment de son écriture et datée par le début de l'image qui l'a produite ; seules les images postérieures à l'appel comptent ; huit intervalles au moins et 2 s ; la vitesse est la MÉDIANE des intervalles, et aucun intervalle ne peut aller à contresens. Les bornes (la moitié et une fois et demie la vitesse demandée, 1,25 s d'écart à 1:1) et le nombre de réessais sont inchangés ; le délai de garde passe de 20 à 45 s (neuf réécritures sur des images de plusieurs secondes).

**Contre-épreuves.** Sur le même banc, la nouvelle mesure rend 23 673 à 23 702 s/s sur 30 fenêtres à × 6, et 23 681 à 23 691 sur les 13 fenêtres non plafonnées à 430 ms par image, dont 7 contenant 2 à 6 retenues. Six défauts injectés dans le module servi, libellés restés justes (vitesse trop faible, trop forte, de signe inversé, vitesse de la visite conservée, 1:1 en dur, horloge arrêtée), font chacun échouer les deux scénarios essayés. Dans le vrai spec, trois scénarios de bureau répétés quatre fois sous 350 ms ajoutées par image passent 12 fois sur 12 avec l'ancienne mesure comme avec la nouvelle : cette série ne les départage pas, seul le banc le fait.

**Limite assumée.** La médiane ne voit pas une horloge retenue moins de la moitié des intervalles : la garde D3 est tenue ailleurs (`ephemerisClockGate.test.ts`), et ce spec juge la vitesse restituée.

**Observé, non corrigé.** Sous charge prolongée en émulation (430 ms par image, après quelques minutes de lecture), le plafond de débit a ramené la vitesse jusqu'à 1:1, le libellé le disant. `core/transferRate` compte le temps pendant lequel une requête reste ouverte, attente du fil principal comprise : un appareil lent peut passer pour un lien lent. Ni la production ni un appareil réel n'ont été mesurés.

**SUPERSEDED 2026-12-01 pour le paragraphe « Observé, non corrigé » ci-dessus** : la cause est établie et corrigée, voir la suite.

### Le débit est celui du lien, pas celui du fil principal (GAL-CI-RELIABILITY-001, 2026-12-01)

**Le témoin.** Run 46301045894 (campagne de #601) : `satelliteTracking.spec.ts:154` vert au réessai seulement. Le saut de date vers le 9 novembre n'était pas appliqué après 20 s, et le suivi du satellite ne s'arrête qu'une fois la date appliquée. Un saut de date demande 80 requêtes de 119 octets (9 504 octets en tout).

**Mesuré** (`scripts/measure-date-jump.mjs`, hors `verify` ; Chromium sans tête, rendu logiciel, serveur de dev sur la boucle locale). Pour chaque requête d'éphémérides : l'appel à `fetch`, la fin du transfert vue par le navigateur (Resource Timing), la résolution de `fetch` et celle de `arrayBuffer()` côté JavaScript.

| Quatre durées d'un saut, images de 1,4 s | Valeur |
| --- | --- |
| Transfert par le lien (union des 80 requêtes) | 59 ms, médiane 4 ms par requête |
| Attente du fil principal entre la fin du transfert et la lecture | 4 535 ms par requête (trois images) |
| Temps occupé tel que `core/transferRate` le comptait | 63 603 ms |
| Saut appliqué | 65 s (72 à 74 s relevés sur un autre poste) |

Aucun traitement de données n'y entre : le coût est l'attente d'un fil occupé, répétée sur chaque vague. Deux mécanismes distincts, séparés par l'instrumentation de `mapWithByteBudget` (retirée ensuite) :

1. **Le débit comptait l'attente du fil principal comme du lien (défaut, corrigé).** `TransferRateMeter` mesurait de `fetch` jusqu'à la reprise du fil. Sur un appareil lent, un débit de 162 Kio/s devenait 0 à 2 Kio/s, le pool retombait sur six requêtes, la lecture accélérée était plafonnée « par votre connexion » sur un lien rapide, et un lien réellement lent passait inaperçu après un démarrage rapide (voir E et F ci-dessous). Le frein d'âge de `mapWithByteBudget` (une requête en vol depuis plus de `2 × IN_FLIGHT_SECONDS` interdit d'élargir) est resté tel quel : il se déclenche quand la réponse a l'âge d'une image lente, ce qui reste prudent.
2. **Un débit non mesurable laisse le pool au plancher (comportement voulu, NON modifié).** À la fin du démarrage sur une boucle locale, 593 328 octets avaient occupé 65 ms de lien, sous `MIN_BUSY_MS_FOR_RATE` (120 ms) : `bytesPerSecond` vaut `null`, `allowance` vaut `null` 74 fois sur 74, six requêtes en vol, 80 requêtes en 14 vagues. C'est la protection « un lien inconnu reste au plancher ». La relever (par exemple en lisant `octets / max(temps, 120 ms)`) supposerait un débit que rien ne prouve, un démarrage servi par le cache du navigateur donnant le même relevé : le choix est laissé. Conséquence mesurée : un premier saut après un démarrage dont le temps occupé tombe sous ce seuil attend 14 vagues, et c'est un état bimodal (pic de 6 ou de 64 en vol selon que le démarrage a occupé plus ou moins de 120 ms).

**Correction.** `core/transferRate` ne compte plus que la durée où le lien était occupé : `record(début, fin, octets)` réunit des périodes (une union, pas une somme) et `core/networkTiming` donne la FIN DU TRANSFERT (`responseEnd` de Resource Timing, même horloge que `performance.now()`), lue par un `PerformanceObserver` (le tampon de 250 entrées de la page serait saturé par les textures). Seules les adresses annoncées sont gardées, une entrée n'est réclamée qu'une fois, et sans entrée (navigateur sans Resource Timing, test) la fin reste l'instant de lecture : la mesure d'avant, jamais un débit inventé. Rien d'autre ne bouge : plancher, plafond, budget d'octets, frein d'âge, garde D3.

**Avant / après**, même banc, même build, tâche par tâche (millisecondes ; l'application d'un saut compte au moins trois images, donc l'écart ne peut pas aller sous cela) :

| Condition | Avant | Après |
| --- | --- | --- |
| A. lien 4 Mio/s, fil occupé 430 ms par image, 4 sauts | 24 309 (pic 6) ; 10 278 ; 10 667 ; 9 083 | 7 263 ; 6 184 ; 4 416 ; 5 487 |
| B. lien 24 Kio/s, fil libre, 2 sauts | 8 113 ; 10 332 | 8 616 ; 11 838 (aucun écart, le lien est réellement lent : 8 066 ms de transfert) |
| C. lien 24 Kio/s et fil occupé 430 ms, 2 sauts | 23 962 (pic 6) ; 12 426 | 11 062 ; 9 363 |
| D. lecture au maximum, lien 4 Mio/s, fil occupé 430 ms, 42 s | date retenue 26 s, puis plafonnée à 2 mois/s « par votre connexion » : 29 mai 2029 | 1 an/s, jamais plafonnée : 4 novembre 2044 |
| E. lecture au maximum, lien 24 Kio/s, fil libre, 40 s | libellé « 1 an/s » non plafonné, date immobile | plafond affiché (de 2,3 mois/s à 2 sem/s, « limité par votre connexion »), date immobile |
| F. lecture, lien 24 Kio/s et fil occupé 430 ms | idem E | idem E |

Les premiers sauts de A et de C (pic 6 contre 64) relèvent du mécanisme 2 (seuil de 120 ms franchi ou non par le démarrage de cette exécution), pas de la correction : seuls les sauts suivants comparent. Sur B le lien est réellement lent : transfert et temps occupé coïncident (8 066 et 8 340 ms), la correction n'y change rien, ce qui est le résultat voulu. E et F : avant la correction le curseur promettait un an par seconde sur un lien à 24 Kio/s ; après, il le dit. Dans les deux versions la date affichée n'a pas bougé en 40 s sur ce lien (non élucidé, hors de ce lot).

**Le test satellite.** `e2e/satelliteTracking.spec.ts` posait la date puis attendait 20 s l'arrêt du suivi. Le suivi s'arrête à l'image qui suit l'application de la date, et l'application attend ses fenêtres : 5 s à 130 ms par image, 65 s à 1,5 s par image (mesuré, au plancher de six requêtes). `setDate` attend donc l'ÉTAT (`ui/permalink` n'écrit `?date=` qu'une fois le saut appliqué), avec une borne de 90 s (1,4 fois le pire mesuré) ; les 20 s qui suivent jugent l'arrêt lui-même. Les réessais et les bornes de comportement ne changent pas.

**Contre-épreuves.** `core/transferRate.test.ts` : quatorze vagues de six requêtes dont le lien sert chacune en 10 ms et dont la lecture arrive 4,5 s plus tard rendent plus de 4 Mo/s en comptant le transfert et moins de 15 Ko/s en comptant la lecture ; un lien de 24 Kio/s reste à 24 Kio/s. `core/playbackCeiling.test.ts` : le service, avec une source de fins de transfert injectée, rend le débit du transfert (2 ms par requête) et non celui de la lecture (10 ms) ; le test échoue quand `_transferEnd` rend l'instant de lecture. `core/networkTiming.test.ts` : appariement, réclamation, refus d'une réponse opaque.

**Limites, dites.** Le banc est un poste de développement sur la boucle locale ; ni la production, ni un téléphone réel ne sont mesurés. Resource Timing donne `startTime` et `responseEnd` à une ressource d'une autre origine sans `Timing-Allow-Origin` (seuls les détails sont mis à zéro) : c'est le cas de l'origine des éphémérides, d'après la spécification, mais le banc, en même origine, ne le vérifie pas. Le suivi du débit retombe sur l'ancienne mesure quand une entrée manque. Coût en octets de démarrage : la marge de `worst-case-all` passe de 42 537 à 40 790 octets (plancher du superviseur : 30 Kio).

### Les mondes glacés : le relief d'Encelade, de Pluton et de Charon, et la mosaïque d'Encelade (GAL-ICY-WORLDS-001, 2026-12-01)

**Les sources, lues à la source le 2026-12-01.**
- **Encelade** : MNT global de Schenk et McKinnon (2024, Icarus 408, 115827), fiche USGS Astropedia « Enceladus Cassini Global DEM 200m Schenk » (publié le 2024-08-12 ; « Access Constraints : None », « Use Constraints : Please cite authors »). Réseau de contrôle photogrammétrique de plus de 500 images Cassini ISS et près de 100 MNT stéréo ; pas d'échantillonnage de 400 m environ, précision verticale de 25 à 100 m selon le lieu (la fiche). GeoTIFF flottant 32 bits non compressé de 129 613 723 octets, 8 049 x 4 025, équirectangulaire, méridien central 180° (la première colonne est à 0°), longitudes Est, pas de 200 m (22,3577 px/degré publiés). **Les hauteurs sont des KILOMÈTRES** (l'étiquette ne dit pas l'unité ; −2,73 à +2,34 km, relief de 449 m rms : des mètres donneraient un relief de 0,45 m, absurde pour une précision annoncée de 25 à 100 m, et le cuiseur refuse toute unité dont le rms sort de 100 m à 5 km) **au-dessus de l'ellipsoïde triaxial 256,2 x 251,4 x 248,6 km** (Thomas et al. 2016, repris par la fiche), pas d'une sphère : l'étiquette ne parle que de la sphère de 256,2 km de la PROJECTION.
- **Mosaïque d'Encelade** associée : même fiche, « Enceladus Cassini Global Mosaic 100m Schenk » : GeoTIFF flottant 32 bits de 518 340 175 octets, 16 098 x 8 049, 100 m. La date d'acquisition de la fiche (1999-2000) est un remplissage évident (Cassini n'était pas à Saturne) : la fiche d'Encelade déclare l'intervalle de la phase orbitale de Cassini, 2004-07-01 à 2017-09-15 (même règle que Mercure pour MESSENGER), et le dit.
- **Pluton et Charon** : collection PDS4 `nh_derived:plutosystem_geophysics` (DOI 10.26007/qc8b-6p65, nœud des petits corps du PDS, Université du Maryland), MNT `nh_pluto_dtm` (1 238 825 088 octets, 24 888 x 12 444) et `nh_charon_dtm` (322 249 884 octets, 12 693 x 6 347), flottants 32 bits petit-boutistes, valeur absente 0xFF7FFFFB, pas de 300 m. Le serveur se connecte mal (échecs de connexion de 21 s avant repli : `curl -4`, reprise de téléchargement).

**Les pièges, mesurés sur les octets, pas lus dans les étiquettes.**
1. **Encelade : une hauteur relative à un ellipsoïde n'est pas un rayon.** Le cuiseur ne place que des rayons : chaque échantillon devient (rayon de l'ellipsoïde dans sa direction + hauteur) − 252,1 km (`icy-sources.triaxialRadiusM`). La référence est CONFRONTÉE aux octets (`ellipsoidResidual`) : un MNT réellement relatif à cet ellipsoïde n'a aucune composante à trois axes, et le résidu mesuré sur (x², y², z²) est de **9,7 / −26,8 / 46,1 m** (une référence sphérique laisserait les 8 km de l'aplatissement) ; le cuiseur échoue au-delà de 150 m. L'axe a est vers 0° Est, b vers 90° Est, c vers le pôle, comme le noyau PCK. Le remplissage de la grille (première ligne et première colonne, 12 073 échantillons) est vérifié entièrement absent et rien d'autre ne l'est, puis retiré ; la grille utile (8 048 x 4 024) est traitée comme le globe, à 0,034° de l'emprise déclarée.
2. **Pluton : l'étiquette se contredit sur l'unité.** Son texte libre dit « elevations in kilometers » et, dans la même phrase, qu'une valeur de 1 est un rayon de 1 188 301 m ; la structure dit `<unit>m</unit>` ; ses statistiques déclarées (−4 100,8452 et +6 490,8198) tranchent, et le lecteur les CONFRONTE aux octets au mètre près (et exige l'unité de la structure). Charon ne déclare pas de statistiques : l'unité repose sur sa structure et sur son texte, qui dit « meters ».
3. **Charon est centré à 0°, Pluton à 180°.** La mosaïque d'imagerie de Charon l'est aussi (`centerLongitude: 0`) ; leur grille de 12 693 colonnes est un pixel plus large que le globe (360,027°) : traitée comme le globe, comme le fait le cuiseur d'imagerie, donc le relief et l'image ont EXACTEMENT la même grille ; l'écart à la géométrie vraie (au plus une demi-cellule, 140 m) est celui de l'imagerie déjà livrée, et il est écrit au manifeste (`gridMismatchDeg`).
4. **Une grille globale n'est pas une couverture complète.** Le MNT de Pluton n'est mesuré que sur **45,2 %** de la surface (pondéré par l'aire), celui de Charon sur **44,3 %** ; le reste de la grille est la valeur absente (la fiche annonce « environ 30 % de chaque objet » : la mesure en trouve plus). Charon : mesuré à 100 % de 60° à 90° de latitude et à 0 % sous −45° ; centré sur le méridien 0°. Sur les 73 formations nommées de Pluton, **9 sont dans une zone sans mesure** (Harrington Regio, Chandrayaan Linea, Sharaf Regio, Yutu Linea, Simonelli, Luna Linea…) ; les 15 de Charon sont mesurées.

**Ce que le cuiseur fait de l'absence** (`scripts/icy-sources.mjs`, branché dans `bake-surface-height-tiles.mjs`, chemins existants intacts) : il n'invente rien. Les échantillons sans mesure valent la **sphère de référence** (relief nul, ni altitude ni détail) ; une **transition** de 20 km (`fadeKm`, déclarée) ramène la dernière valeur mesurée vers elle par `0,5 (1 + cos(π d / L))` appliqué à la surface lisse tendue depuis le bord mesuré (`fillMissingLean`, la même pyramide « push-pull » que celle de Vénus, en mémoire proportionnée : un tableau de 300 millions d'échantillons ne se recopie pas ; un test confronte les deux), la distance étant une transformée par chanfrein dont le pas est-ouest se rétrécit avec cos(latitude) ; il n'y a donc pas de falaise inventée au bord de la couverture. Trois états (mesuré, bord, sans mesure) sont écrits au manifeste (`coverage[].measurement` : parts pondérées par l'aire, largeur de transition, extrêmes MESURÉS et un masque de couverture de cellules de 1°, 2 bits chacune, 21,6 Ko en base64). Le masque est conservateur dans les deux sens : une cellule n'est « mesurée » que si TOUS ses échantillons le sont, « sans mesure » que si AUCUN ne l'est ni ne touche la transition. Pluton : 45,2 % mesuré, 0,9 % de transition, 53,9 % sans mesure ; Charon : 44,3 %, 1,7 %, 54,0 %.

**Ce qui est cuit, et pourquoi à ce niveau** (volume mesuré AVANT cuisson massive, grille de l'imagerie du corps).
- **Encelade** : le socle global au niveau 4 (22,76 px/degré) EST la grille native du MNT (22,36) : un niveau plus fin n'ajouterait que de l'interpolation. 512 tuiles, 67,65 Mo (43,0 Mo compressés, estimation gzip 6). Aucune aire : tout le globe est mesuré à la même grille, les formations nommées (Baghdad, Damascus, Cairo, Alexandria Sulcus…) y sont déjà.
- **Pluton** : socle au niveau 4 (912 m par échantillon, 3 fois plus grossier que le MNT) et niveau 5 (456 m) ou 6 (228 m, la grille native étant à 69 px/degré, 1,3 fois sur-échantillonné) sur quatre formations nommées : Sputnik Planitia (entière, niveau 5), Hillary Montes et Piccard Mons (niveaux 5 et 6), Tartarus Dorsa (niveau 5). 1 036 tuiles, 136,9 Mo (73,8 Mo compressés). Altitudes −4 100 à +6 474 m au-dessus de 1 188,3 km.
- **Charon** : socle au niveau 4 (465 m, la grille native est à 300 m) et niveau 5 (232 m) sur Mandjet Chasma, Argo Chasma, Butler Mons, Clarke Montes et Dorothy. 758 tuiles, 100,2 Mo (41,6 Mo compressés). Altitudes −14 132 à +6 910 m au-dessus de 606 km. **« Serenity Chasma » n'est pas un nom de l'UAI** (absent du répertoire : les chasmata de Charon sont Mandjet, Caleuche et Argo) : Mandjet Chasma, la fosse équatoriale, la porte. Caleuche Chasma (point le plus bas du MNT) n'a pas d'aire fine : à 72° N, 400 km de diamètre, sa boîte couvrirait environ 150° de longitude.
- Quantum de 1 m (la précision verticale de la source est de 25 à 300 m). Des aires qui se recouvrent (Sputnik Planitia et Hillary Montes) cuisaient la même tuile deux fois : le manifeste comptait 1 121 tuiles et 148,1 Mo pour 1 036 fichiers ; une tuile est désormais une entrée (la dernière cuisson l'emporte, comme le fichier écrit en dernier).
- **Hébergement** : les tuiles vont sur le service de données (`tiles.origin`, comme la Terre) et pas dans Git ni dans les 20 000 fichiers de Pages ; le manifeste (27 Ko pour Pluton) reste dans `public/`, les **témoins** (22 tuiles, 2,9 Mo) sont copiés dans `src/config/heightWitnesses/` pour que `pnpm verify` lise les vrais octets servis.

**Témoins indépendants, sur les octets livrés** (`src/config/icyWorlds.test.ts`, falsifié : un masque lu de bas en haut fait échouer quatre tests).
- Encelade : les deux pôles sur le demi-axe polaire (248,6 km, à 3,5 km) ; Baghdad Sulcus et Damascus Sulcus dans une dépression sous l'ellipsoïde (moyennes de −408 et −455 m : le terrain polaire sud est un creux) ; la référence ellipsoïdale déclarée avec son résidu.
- Pluton : les extrêmes sont ceux de l'étiquette PDS ; le point bas (−4 100,8 m) tombe dans le disque de Piccard Mons et le sommet (+6 490,8 m) dans celui d'Elcano Montes (gazetteer UAI) ; la tuile de Sputnik Planitia est sous la sphère au médian (−1 053 m) ; Coughlin (cratère) est un creux de plus de 1 km sous sa couronne ; le masque met la mesure à 178,7° Est et rien à 0° ni au pôle sud ; une longitude décalée d'un demi-tour est refusée.
- Charon : le point bas (−14 133 m) est dans Caleuche Chasma ; Revati et Pirx sont des creux (−1,8 et −1,3 km), Kubrick Mons et Clarke Montes des bosses (+2,4 et +0,7 km) ; le masque met la mesure à 38,7° Est (Butler Mons) et rien à 180°.
- Les zones sans mesure sont la sphère de référence EXACTEMENT (minimum et maximum de la tuile à 0).

**Les six reliefs déjà livrés ne sont pas touchés** : aucun manifeste, aucune tuile, aucune fiche de la Lune, de Mars, de Cérès, de la Terre, de Mercure et de Vénus n'a changé (le cuiseur n'a pas été relancé sur eux ; `pnpm verify` joue leurs témoins).

**L'alignement de l'imagerie d'Encelade, mesuré, et le remplacement de la mosaïque.** Le MNT de 2024 et la mosaïque Trek de 110 m servie jusqu'ici viennent de deux réseaux de contrôle. Corrélation croisée normalisée (fenêtres de 96 px à 196 m, ± 32 px) : entre les deux mosaïques, 143 fenêtres sur 234 corrèlent à plus de 0,35 (jusqu'à 0,85) et le décalage VARIE avec le lieu, de −28 à +11 lignes et de −25 à +20 colonnes de 196 m (10e au 90e centile : −14 à +5 et −9 à +13), médiane −7 lignes et +5 colonnes (1,4 et 1,0 km), écart absolu médian de 5 pixels : un gauchissement lisse de l'ordre de 3 km. Contre le MNT (laplacien du MNT contre chaque mosaïque, fenêtres à NCC > 0,22) : la mosaïque de 2024 est à **1 ligne et 1 colonne** (0,2 km, écart absolu médian de 1 pixel, 25 fenêtres), la mosaïque Trek à **8 lignes et −5 colonnes** (1,6 et 1,0 km, écart absolu médian de 8 et 5 pixels, 19 fenêtres). Poser le relief sur l'ancienne imagerie aurait donc désaligné chaque trait de 1,6 km en médiane, jusqu'à 3 km. Le bénéfice et l'alignement sont établis : **la mosaïque de 2024 remplace celle de Trek** (fiche `enceladus-cassini-schenk-mosaic-100m`, la fiche Trek est retirée ; Trek ne sert plus Encelade). 2 730 tuiles JPEG, 28,4 Mo, niveau 5 (16 384 colonnes, 44,7 px/degré publiés), cuites par `pnpm imagery:bake` : la source flottante est convertie en 8 bits par un ÉTIREMENT LINÉAIRE entre les percentiles 0,5 et 99,5 (7 531,2 et 13 517,1, écrits au manifeste d'imagerie), la première et la dernière ligne (remplissage, vérifiées) retirées, 0 réservé à l'absence de donnée ; le gain d'affichage est remesuré (`measure-tile-gain`, qui lit désormais une mosaïque non téléversée dans `.cache/galaxy-data`) : 1,758 contre 3,295 (l'image de 2024 est plus claire). Le gain de résolution est de 10 % (110 → 100 m) : c'est l'ALIGNEMENT, pas la finesse, qui justifie le remplacement.

**Ce que dit le bandeau, et la distance d'approche.**
- Le bandeau du relief dit, pour un relief partiel, les trois parts du globe (« 45,2 % de la surface mesurée, 0,9 % interpolés sur 20 km au bord de la zone mesurée, 53,9 % sans mesure (sphère de référence, aucun relief) ») et, sous la visée, l'état du sol (`data-coverage`) : « aucune mesure sous la visée : le sol dessiné est la sphère de référence, pas une surface mesurée » ou « bord de la zone mesurée : relief interpolé vers la sphère de référence ». Quatre langues, et `/sources` (`partialCoverage`). Le masque est décodé et validé à la lecture (`core/heightCoverageMask`) : un masque tronqué ou à l'état inconnu fait refuser le manifeste, comme un manifeste à moitié lu.
- **Défaut trouvé à la première plongée et corrigé, générique** : le bandeau nommait « aire nommée Sputnik Planitia » sous Burney, parce que l'emprise cuite est un RECTANGLE (95° de large pour Sputnik) qui déborde la formation, et le plus fin des carreaux du champ l'emportait. Le nom n'est plus donné que sous la visée DANS le disque publié de la formation (centre et diamètre de l'UAI, élargi de 25 %, plancher d'un demi-degré d'arc : `core/heightPyramid.areaNameUnder`), et l'aire la plus fine SOUS la visée prime sur celle du champ. Les relevés de la Lune, de Mars et de Cérès (`e2e/surfaceImagery.spec.ts`) passent.
- **Distance minimale d'approche : inchangée, et c'est mesuré.** Le plancher est fixé par la finesse de l'IMAGERIE (8 pixels d'écran par texel au maximum), pas par celle du relief : 21,88 km d'altitude sur Pluton (texel de 228 m), 22,32 km sur Charon (232 m), 5,361 km sur Encelade (97 m, 16 384 colonnes pour les deux mosaïques d'Encelade, d'où le même plancher). Au plancher, un échantillon de relief de Pluton (456 m) couvre 16 pixels d'écran : la surface est lisse entre eux (interpolation bilinéaire du moteur), jamais plus détaillée que la source. Descendre plus bas montrerait l'image agrandie.
- **Visites existantes : aucune n'est modifiée.** « New Horizons à Pluton » vole à 11,5 à 43 rayons : 6,5 km de relief y sous-tendent 0,03° au plus, et le vocabulaire fermé des étapes n'a pas de cible « lieu » (un `flyTo` vise un corps). Étendre ce vocabulaire pour une plongée sur Sputnik Planitia serait une autre décision (les plongées existent déjà par la recherche, le gazetteer et la fiche des lieux, qui trouvent les nouveaux reliefs sans changement). Aucune visite redondante n'est créée.

**Mesuré** (`node scripts/measure-icy-dive.mjs`, vrai GPU, 1 280 x 800, une plongée du globe au plancher ; « avant » = relief refusé par le réseau).
- Durée d'image médiane et p95 : Encelade (Baghdad Sulcus, 5,4 km) 16,6 et 17,9 ms contre 16,8 et 18,0 ; Charon (Mandjet Chasma, 22,3 km) 16,7 et 17,7 contre 16,7 et 18,1 ; Pluton (Burney, 21,9 km) 16,7 et 18,2 contre 16,8 et 18,3. Le coût est la GÉOMÉTRIE : 13,8 → 30,6 Mio et 37 649 → 410 385 triangles (Encelade), 12,6 → 16,6 Mio et 37 137 → 122 129 (Charon), 13,2 → 26,0 Mio et 44 049 → 248 849 (Pluton) ; textures identiques ; tuiles lues pendant la plongée : 242 (32,0 Mo), 126 (16,6 Mo), 167 (22,1 Mo).
- Pixel 7 émulé (GPU) sur Burney : 16,7 et 17,9 ms, 146 tuiles (19,3 Mo). Pixel 7 émulé, rendu LOGICIEL et tuiles retardées (300 ms, 1,5 Mb/s) : 35,3 et 36,7 ms, relief servi, aucune erreur. Charon, GPU, tuiles retardées : 16,7 et 18,0 ms, 87 tuiles. Rendu logiciel de bureau sur Charon : relief servi (niveau 5), aucune erreur.
- Aucune erreur de page sur les plongées avec relief (les essais « avant » comptent les 404 voulus). Sur Simonelli (sans mesure), à 390 px : le sol est à 0 m de la sphère de référence (`sol 0 m`), le relief servi est celui du socle (niveau 4, 911 m).
- Le retard réseau est mis DANS le gestionnaire du script : l'émulation réseau du protocole de débogage fait planter l'onglet (« Target crashed ») quand les réponses sont servies par `route.fulfill`, avec ou sans relief, mesuré le 2026-12-01.
- Budget de démarrage : marge `worst-case-all` **39 946 o** (plancher 30 Kio) ; 45 065 o au dernier relevé de ce document ; la différence est attribuée aux trois fiches embarquées (le registre est lu en entier au démarrage), sans mesure qui l'isole.

**Publication (aucun envoi sans GO).** Paquet ADDITIF, aucun fichier existant modifié, répertoires hachés par le contenu : `reports/icy/publication.json` (tailles et SHA-256 de chaque fichier, de chaque manifeste, estimation gzip). 5 036 fichiers, 333,1 Mo (186,5 Mo compressés ; les JPEG de la mosaïque ne se compressent pas) : `assets/height-tiles/enceladus/470cb7280d26` (512), `assets/height-tiles/pluto/ef3e847a7225` (1 036), `assets/height-tiles/charon/0ef818d21f30` (758) et `assets/imagery/enceladus-cassini-schenk-mosaic-100m/fc902f9a5592` (2 730), à copier sous la racine du volume du service de données avec la procédure de `services/galaxy-data/README.md`, AVANT de pousser les manifestes (`public/assets/height-tiles/{enceladus,pluto,charon}/manifest.json`, `public/assets/imagery/enceladus-cassini-schenk-mosaic-100m/manifest.json`) et les fiches : un manifeste qui nomme des tuiles absentes rendrait des 404 sans CORS. Les manifestes et les fiches ne sont donc PAS dans les commits poussés.

**Limites, dites.** Les dates d'acquisition des trois MNT sont celles de la phase de la mission (Encelade : Cassini à Saturne ; Pluton et Charon : celles des mosaïques d'imagerie de même grille) : les étiquettes n'en portent pas. Le relief de Pluton et de Charon n'est pas daté et l'éclairage d'un lieu à une date n'est pas celui de la réalité (la phase de rotation n'est pas datée pour ces corps : Sputnik Planitia est de nuit à toutes les dates essayées, Burney de jour à la date des captures). Les droits d'Encelade ne sont PAS déclarés domaine public : les métadonnées Astropedia des deux produits Schenk et McKinnon 2024 disent « Access Constraints : None » et « Use Constraints : Please cite authors », et le LPI confirme la libre utilisation des cartes avec attribution. Les deux fiches portent donc `rights: notice` et un fournisseur `licensor` (Schenk et McKinnon, LPI/USRA), avec le MNT/ISS de NASA/JPL-Caltech/SSI et l'USGS (Astropedia) cités ; aucune licence CC0 formelle n'est déclarée, parce qu'aucune n'est attestée. Pluton et Charon gardent la citation PDS4 (DOI 10.26007/qc8b-6p65) : aucune mention de restriction dans les étiquettes des deux modèles ni dans celle de la collection (lu le 2026-12-02). **Publié et vérifié (2026-12-02).** Les quatre jeux de tuiles (5 036 fichiers, 333 Mo) ont été téléversés AVANT les manifestes, relus à distance un par un (taille et SHA-256 identiques à `reports/icy/publication.json`, CORS, types MIME, témoin 404), sans supprimer aucun fichier existant. Campagne complète de la branche : un premier passage avait un shard rouge, un test de cette mission (`e2e/surfaceImagery.spec.ts`) qui attendait encore l'URL WMTS de la mosaïque Trek remplacée ; corrigé, la campagne suivante est saine (14 shards, aucun réessai), de même que la CI de `main`. En production : 98 contrôles sur 98 sains ; plongées sur Sputnik Planitia (mesuré, niveau 5), Simonelli (SANS mesure, niveau 4, le bandeau le dit), Mandjet Chasma de Charon (mesuré, niveau 5) et Baghdad Sulcus (niveau 4), aucune erreur de page, l'altitude s'arrête au plancher d'approche (21,88 km, 22,32 km, 5,36 km). Les reliefs de Mercure, Vénus, Mars et de la Lune se posent toujours (niveaux 6, 4, 7 et 8, hauteur au-dessus du sol positive). Limites : la sonde `?debug-surface` ne donne pas la hauteur au-dessus du sol sur ces trois corps (la traversée du terrain y est donc exclue par le plancher d'approche et les mesures locales, pas relue en production) ; le crédit d'Encelade répète les noms que l'imagerie et le relief ont en commun (même assemblage que les autres corps, non modifié) ; téléphone réel NON vérifié.

### Le laboratoire scientifique : trois expériences sur le catalogue (GAL-SCIENCE-LAB-001, 2026-12-02)

Une surface de la couche d'instruments, ouverte depuis la barre du haut (`#lab-trigger`) ou depuis la fiche d'un corps (boutons `#lab-compare` et `#lab-orbit` du bloc `ui/labBlock`). Elle LIT le catalogue et la scène, ne commande rien d'autre que la sélection partagée (`planetNav.selectBody`, bouton « Montrer dans la scène »).

**Trois couches, une frontière.** Le calcul est dans `src/core/lab*.ts` (maths pures, sans DOM, testées) : `labFacts` (enveloppe des grandeurs), `labGravityModel`, `labScaleModel`, `labOrbitModel`, `labUnits`. L'état interactif et la présentation sont dans `src/ui/lab*.ts` : `labPanel` (coque, onglets, sélecteur de mondes partagé), `labShared` (composants communs : `figure`, `assumptions`, `createBodyPicker`), une vue par expérience (`labGravityView`, `labScaleView`, `labOrbitView`) et `labExperiments`, le REGISTRE. Il n'y a ni second catalogue ni second moteur orbital : les faits viennent de `bodyFact` (provenance `measured`, `derived`, `illustrative`, raisons d'indisponibilité), les unités de `core/units`, les positions de `OrbitalMechanics` (`heliocentricAU`, `simulationDate`, `positionSourceOf`, par un `Pick` de lecture : le type interdit déjà d'écrire l'horloge).

**Ajouter une expérience = une entrée de `EXPERIMENTS`** (identifiant, sélecteur de mondes ou `null`, mondes par défaut, `load: () => import(...)`), ses phrases `lab.*` dans les quatre dictionnaires différés `dict-card-*`, et ses morceaux dans `NON_BOOT_CHUNKS` (`core/startupBudget.ts`). Le laboratoire est PRÉPARÉ pour d'autres modules (topographie, climatologie, mécanique orbitale approfondie, habitabilité, phénomènes lumineux) ; aucun n'est implémenté.

**Chargement.** Seul `ui/labLauncher` est dans le démarrage (préchargement au survol ou au focus, intention qui expire, échec annoncé par `announceLoadFailure('lab')`). Coque, registre, vues et modèles sont des morceaux différés, les phrases des dictionnaires différés (`deferredMessages.test.ts` liste les lecteurs autorisés). Mesuré le 2026-12-02 sur le même arbre, avec et sans le câblage : **+1 372 o** au démarrage (1 239 764 → 1 241 136 o), marge `worst-case-all` 39 857 → 38 485 o (plancher 30 Kio). Morceaux bruts : `labPanel` 9,99 ko (+ 8,89 ko de CSS), `labGravityView` 7,35, `labScaleView` 9,14, `labOrbitView` 6,65, modèles 2,35 + 0,81 + 0,72 ; aucune dépendance ajoutée, aucun accès au stockage local (rien à déclarer dans `privacy.html`), pas de WebGL ni de canvas : tout est DOM et SVG, donc le rendu logiciel ne change rien à ce que le laboratoire coûte.

**Nature de chaque grandeur, écrite en toutes lettres.** `Mesuré` (publiée avec sa source), `Déduit` (calculée par le registre, par exemple g = GM/R²) ou `Calculé par le laboratoire` (jamais présenté comme mesuré). La teinte ne porte jamais seule l'information. Une valeur absente, non sourcée, illustrative ou inapplicable reste indisponible AVEC sa raison : une gravité déclarée inconnue n'est jamais reconstruite depuis GM/R² (Éros garde masse et rayon, mais poids et chute sont dits impossibles à calculer). L'éligibilité se décide sur les faits, jamais sur le nom.

**Gravité.** Masse du monde, gravité de référence, poids d'un objet de masse réglable (masse et poids distingués dans le texte et la vue), vitesse de libération (si masse et rayon sont publiés), chute idéalisée. Hypothèses affichées : pas de frottement, g constant, corps sphérique. La chute est jugée valide tant que la variation de g sur la hauteur reste sous 2 % (`FALL_VALIDITY_FRACTION`, Δg ≈ 2h/R) ; au-delà le résultat reste affiché mais marqué hors validité. Convention des géantes : la gravité de référence est celle de la surface à 1 bar, dite telle quelle. L'animation a sa propre boucle `requestAnimationFrame`, arrêtée à la fermeture et au changement d'expérience ; sous `prefers-reduced-motion` elle saute à l'état final.

**Échelles.** Disques à une échelle commune (rien n'est agrandi ; le zoom change l'échelle de TOUS les corps ensemble, un monde qui ne tient plus est dit hors cadre, un monde sous le pixel est repéré par un marqueur), rapports de diamètre toujours, rapport de volume seulement quand la convention de rayon le justifie (volumétrique ou publiée), distances au Soleil et à la Terre datées par la date de la scène avec la source de la position, temps de lumière (c = 299 792,458 km/s), axe linéaire ou logarithmique, ce dernier annoncé par un badge visible.

**Orbites.** Io, Europe, Ganymède, orbites circulaires coplanaires à vitesse constante (déclaré : ce n'est pas une éphéméride). Période de chaque lune tirée du catalogue. Rapports de périodes et périodes synodiques ; angle de Laplace φ = λ1 − 3λ2 + 2λ3. **Le rapport de périodes n'est pas la libration de l'angle de résonance** : les périodes publiées à quatre chiffres donnent un résidu n1 − 3n2 + 2n3 de l'ordre de leur arrondi, donc φ dérive dans le modèle ; un second jeu « résonance exacte » ajuste la période de Ganymède pour annuler ce terme (7,1546 j au lieu de 7,155, dans l'arrondi publié) et φ reste à 180°. Le modèle ne peut PAS montrer la libration réelle de φ autour de 180° (une dynamique que des cercles à vitesse constante ne portent pas), et le texte le dit ; aucune amplitude n'est publiée par le laboratoire. L'horloge du laboratoire est la sienne : lecture, pause, pas d'un jour, vitesse de 0,1 à 100 j/s, remise à zéro, sans jamais écrire l'horloge de la scène.

**Qualification.** `core/labModels.test.ts` et `labUnits.test.ts` (références calculées à la main : vitesse de libération de la Terre 11,19 km/s, chute de 10 m en 1,4272 s sur Terre et 3,514 s sur la Lune, 70 kg pèsent 113,4 N sur la Lune, temps de lumière 499 s et 1,28 s, facteurs d'unités) ; **dix mutations** du code de calcul (facteur de 1 000 oublié, racine oubliée, poids m/g, facteur 2 de la libération, temps de lumière inversé, volume au carré, mouvement moyen faux, combinaison de Laplace fausse, lbf inversé, valeur illustrative admise comme mesurée) sont toutes détectées. `ui/labScene.test.ts` interdit à `ui/lab*.ts` tout appel qui écrirait l'horloge, la caméra ou le mode (falsifié). `e2e/scienceLab.spec.ts` (12 scénarios) : rien chargé au démarrage ; ouverture, comparaison, réactivité (masse, zoom, axe), grandeur indisponible, scène intacte (vitesse, chemin, titre ; avec un témoin qui prouve que la sonde VOIT un changement), changement d'expérience, entrée depuis la fiche, une seule surface à la fois, animation réelle puis boucle arrêtée à la fermeture (falsifié : 11 → 21 images après fermeture sans l'arrêt), unités impériales, et pour chacune des quatre langues axe (WCAG 2 A/AA) et débordement à 390 px élément par élément sur les trois expériences. Cette dernière garde a trouvé trois défauts réels de 2 px (marge native du curseur, `border` hors `box-sizing` sur les SVG, colonne de grille de 11 rem), corrigés. Sur le build de production, les mêmes scénarios (hors l'assertion propre au serveur de développement sur les noms de morceaux) passent, et `e2e/built-pwaPrecache.spec.ts` prouve les huit fichiers du laboratoire précachés.

**Coût du laboratoire actif.** Frein CPU ×4, rendu logiciel, trois séries : images de la scène à 100 ms (p50) sans laboratoire, 100 à 117 ms avec la gravité ouverte, 100 à 117 ms avec l'orbite en lecture à 100 j/s : l'écart ne dépasse pas un pas de 16,7 ms et ne dérive pas.

**Limites.** Téléphone réel NON vérifié ; l'émulation mobile est un viewport de 390 px dans Chromium, pas Pixel 7 ni iPhone 15 émulés avec GPU ; les textes des quatre langues ont été relus dans les captures en anglais seulement (les autres sont tenus par les gardes de fidélité, de nombres et de gabarits) ; le modèle orbital ne couvre que le trio galiléen de la résonance de Laplace.

## La continuité d'une surface (GAL-SURFACE-CONTINUITY-002, 2026-12-02)

Principe : garder la meilleure représentation effectivement posée jusqu'à ce que son remplaçant soit prêt et voulu, sans rétention illimitée. Deux chemins, un défaut de même nature dans chacun : une décision prise sur ce qui est DEMANDÉ ou DISPONIBLE EN THÉORIE, et non sur ce qui est posé.

**Texture de base** (`CelestialObject.updateLODTextures`, politique pure `core/lodTexturePolicy.ts`). Quatre défauts reproduits avant correction par `components/celestial/CelestialObject.lod.test.ts` (vrai `TextureSystem`, requêtes résolues dans l'ordre voulu par le test) :
- **Course** : le chargement initial (palier 1k, lancé à la création) arrivait après le LOD et remplaçait le palier fin. Il ne remplace plus jamais un palier plus fin (`acceptLoadedTier`, origine `initial`).
- **Échec définitif** : le palier était marqué « fait » avant le chargement, donc un échec passager ne se rejouait pas tant que la caméra restait dans le palier. Il n'est posé qu'une fois toutes les couches arrivées et posées ; un échec se retient avec le retard de `core/tileRetry.ts` (8 s, doublé à chaque échec consécutif, plafonné à 60 s) ; une couche en échec n'arrête plus les autres.
- **Oscillation** : un recul d'un cheveu au-dessus d'un seuil libérait (dispose) le palier fin. La descente d'un palier exige `TIER_DOWNGRADE_MARGIN` (1,25) de distance au-delà du seuil (`keepFinerTier`) ; la montée n'a pas de marge.
- **Descente obsolète** : un palier plus grossier demandé en reculant, arrivé quand la caméra est revenue, remplaçait le palier fin. `_applyLoadedTexture` compare à ce que la caméra veut MAINTENANT (distance lue avant le garde `_lodPending`) et jette la texture sinon.
`TextureSystem.resolveLayerQuality` donne le palier d'une couche sans rien charger ; `CelestialObject` suit le palier posé par couche (`_appliedQuality`) et saute une couche déjà posée au palier voulu.
- **Transition multicouche partielle (finalisation)** : une descente posée sur la première couche, puis les suivantes jetées par un retour de caméra, laissait `_lastLODQuality` au palier fin et une couche au palier grossier ; si le retour restait à moins du seuil de distance du recul, le garde de distance rendait la main et la couche restait grossière. Reproduit (`CelestialObject.lod.test.ts`, 5e test, échoue avant, passe après) ; le garde exige maintenant aussi que chaque couche au palier connu soit au palier que servirait la caméra (`_layersAtWantedTier`). Le palier nominal `null` : le délai de reprise comparait `''` à `null` et ne retenait donc jamais l'échec ; rendu cohérent, mais non atteignable avec le catalogue (0 corps texturé sur 83 sans couche `surface`).

**Moteur de tuiles** (`PlanetarySurfaceEngine`, test `PlanetarySurfaceEngine.continuity.test.ts`) :
- La vue sans carreau à peindre (plus grossière que la texture livrée) ou trop loin RETIENT les carreaux posés (`_suspend`), au lieu de tout détruire (`_clear`, qui reste pour « sous la surface »). Les retenus restent bornés comme les autres : 45 s (`RETAIN_MS`), 64 Mio (`RETAIN_BYTES`) et quatre fois le budget de carreaux. Les comptes d'échecs sont gardés.
- Hystérésis : une fois en service, le moteur ne sort qu'au-delà de `TILE_ENGINE_EXIT_RADII` (7,2 rayons, sous l'arrivée minimale) ; l'entrée reste à `TILE_ENGINE_ENTER_RADII` (6), un corps jamais approché ne demande rien.
- Les tuiles de hauteurs en échec sont redemandées après le même retard qui double ; avant, une seule erreur passagère privait la zone de relief jusqu'à la sortie du corps. L'échec est compté UNE fois par requête, à la création de la promesse partagée (`_heightTile`), et non par consommateur : avec cinq consommateurs d'une même tuile le compte passait à cinq et le retard de 8 s au plafond de 60 s (test concurrent, échoue avant, passe après).
- **Où la rétention joue, et où elle ne joue pas** : le panneau (`ui/surfacePanel`) détache le moteur au-delà de `SURFACE_PANEL_LOAD_RADII` (8 rayons) et `detach` libère tout aussitôt. La rétention ne couvre donc que la bande entre la frontière de sortie (7,2 rayons) et 8 rayons, plus les carreaux masqués d'un instant (fondus). Elle ne peut rien pour un va-et-vient qui dépasse 8 rayons.

**Mesuré** (`scripts/measure-surface-oscillation.mjs`, builds de production servis par `vite preview`, vrai GPU, 1280 x 800, date fixe, un tirage de trois cycles par cas, A/B sur le même script, `main` puis la branche) : requêtes redemandées lors d'un jitter de molette de part et d'autre de la frontière du palier de texture, Terre à Rome 24 → 0, Lune 6 → 0. Un cycle complet de descente (1,15 à 11 rayons et retour) ne change PAS : Terre 1 475 → 1 478, Lune 518 → 518, Mars 450 → 446 redemandes sur trois cycles. **Cause corrigée à la finalisation** : la première lecture l'attribuait au plafond de rétention ; la vraie cause est que cette station (11 rayons) dépasse les 8 rayons où le panneau détache le moteur, ce qui libère tout (voir « Où la rétention joue »). Le budget n'a pas été relevé. Netteté de l'image à la station proche (variance du laplacien) inchangée (0,96 à 1,03 de la référence, identique avant et après), temps de retour au calme du même ordre (bruit entre tirages). Les trois autres défauts de texture (course, échec, descente obsolète) ne se reproduisent pas sur un réseau sain : ils sont tenus par les tests, pas par cette mesure.

**Rétention mesurée dans le navigateur** (`scripts/measure-surface-retention.mjs`, build de production, vrai GPU, Terre à Rome, 3 cycles, le HEAD de la PR). Trois sources, jamais confondues : l'ESTIMATION du cache (`window.__surfaceRetained`, `?debug-surface`, un enregistrement par exemplaire du moteur, car la coque de nuages en a un second ; nombre de carreaux et octets RGBA avec mipmaps), le PILOTE (registre d'allocations de `?debug-perf`, `core/gpuLedger.ts` : les octets que l'application a demandés à WebGL et n'a pas libérés, PAS la mémoire vidéo physique, que le navigateur ne donne pas par page) et le tas JS après ramasse-miettes forcé. Par cycle, à 7,6 rayons (dans la bande) : 154 à 173 carreaux retenus, soit 51 à 58 Mio estimés (sous le plafond de 64 Mio) ; le pilote tient 57 Mio de textures de plus que le plancher (382,2 contre 325,2 Mio et 222 contre 51 textures vivantes), l'estimation et le pilote concordent à 4 % près. Après 50 s dans la bande (rétention de 45 s) : 0 carreau, pilote revenu au plancher (325,2 Mio, 51 à 59 textures) à chacun des trois cycles, sans dérive ; 173, 169 et 173 libérations « retained-expired » au journal de libération (une par carreau retenu). Au-delà de 8 rayons : libération immédiate (209 à 219 textures vivantes à 52 à 60). Tas JS 27,9 à 29,6 Mio au plancher, au plus 1,7 Mio de dérive sur les trois cycles : trop peu de cycles pour distinguer une dérive du bruit, et non conclu. Retour à 1,15 rayon après un court séjour dans la bande : 143 à 186 requêtes de textures et de carreaux ; après expiration ou détachement : 459 à 478. La rétention ne fait donc pas disparaître les requêtes du retour (la texture de base remonte d'un palier), elle en retire environ les deux tiers. Le budget n'a pas été relevé.

**Course de la texture de base dans le rendu réel** (`scripts/measure-base-texture-race.mjs`, scénario réseau contrôlé : le chargement initial de la couche de surface est retardé de 25 s, les tuiles streamées sont refusées, A/B `main` contre la branche sur Pluton, corps à chargement différé, et la Terre). **Non reproduite** : sur la Terre, le chargeur attend le 1k (masqué à 26 s, après sa réponse) ; sur Pluton, le LOD demande lui aussi le palier 1k de loin (même adresse, donc retardé), son garde `_lodPending` retient alors toute demande plus fine : le 8k n'est demandé qu'une fois le 1k arrivé, 25 s plus tard, et rien ne recule. Même résultat (netteté constante, ordre 1k puis 8k) sur `main` et sur la branche. La course reste donc tenue par le test déterministe, pas par un rendu réel, et le défaut vu par l'utilisateur n'est PAS reproduit. Constat annexe, antérieur au lot et non modifié : une requête de LOD lente retient les suivantes (palier fin demandé seulement après son arrivée).

**Budget de démarrage** : +1 882 o (1 241 136 → 1 243 018 o), marge `worst-case-all` 38 485 → 36 603 o (plancher 30 Kio), plafond inchangé.

**Couverture** : la politique de base vaut pour tout corps à textures (`CelestialObject`). Le moteur de tuiles vaut pour tout jeu de `src/registry/products/tilesets` (Terre, Lune, Mars, Mercure, Vénus, Cérès, Vesta, Callisto, Ganymède depuis GAL-SURFACE-COVERAGE-002, Europe, Dione, Encelade, Titan, Triton, Pluton, Charon) et pour la coque de nuages (`CloudShellHost`). A/B réel sur la Terre, la Lune et Mars seulement ; les autres corps ne sont pas mesurés.

**Limites** : la rétention ne joue que dans la bande de 7,2 à 8 rayons (voir « Où la rétention joue ») ; le modèle de forme (`_updateModelLOD`) et les textures d'anneau n'ont pas été touchés ; la sortie vers la bande garde jusqu'à 64 Mio de textures de carreaux masqués pendant 45 s (57,7 Mio mesurés au plus) ; téléphone réel non vérifié.


## La présence d'un engin dans la scène astronomique (GAL-SPACECRAFT-EXPLORATION-001, 2026-12-03)

**Ce que voit l'utilisateur.** Sur la fiche d'une sonde qui a un modèle (et sur celle de l'ISS, sous « Satellites en orbite »), un bouton « Approcher dans la scène » : la caméra vole jusqu'à l'engin, son modèle 3D est posé à sa POSITION RÉELLE (Horizons ; SGP4 pour l'ISS) et la caméra le suit comme toute cible. Un bandeau (`#craft-presence-chip`) dit ce qui est vrai (position réelle ; taille agrandie et orientation illustratives, pas des mesures) et garde à portée trois gestes : masquer le modèle (le repère revient, réversible), un éclairage de lecture nommé « non physique » (désactivé par défaut), quitter (retour à la vue générale, Échap dans le bandeau). Une sonde sans modèle garde son repère et sa fiche le dit (« aucun modèle 3D fiable »), sans bouton ni bandeau. Aucun engin n'entre dans `CELESTIAL_CONFIG`.

**Trois grandeurs à ne jamais confondre** (`core/craftPresence.ts`, maths pures testées). (1) La POSITION astronomique : celle de l'ancre de `ui/navigableAnchors` ou du suivi de `satelliteLayer`, jamais déplacée par le cadrage. (2) Les DIMENSIONS PHYSIQUES : aucune n'est publiée dans le registre (`extent` absent) ; elles ne sont JAMAIS déduites de la boîte englobante d'un fichier glTF. (3) L'ÉCHELLE DE PRÉSENTATION : sphère englobante d'un rayon CONSTANT de 1 km (`CRAFT_PRESENTATION_RADIUS_KM`, 2,34e-7 unité de scène), identique pour tous les engins, les deux modes et toutes les distances. C'est un agrandissement dit à l'écran, qui ne décrit aucune taille réelle ; masquer le modèle le défait. L'orientation est celle des axes de l'écliptique de la scène : illustrative, jamais de la télémétrie d'attitude.

**Chargement et cycle de vie.** Le fichier ne se charge que sous 2 000 rayons de présentation (en deçà, le modèle mesurerait moins d'un pixel) ou sur la commande « Approcher » ; jamais au démarrage. `components/craft/craftLoader` est le service partagé avec l'inspection (`CraftScene`) : même décodeur Draco JavaScript (la CSP n'a pas `wasm-unsafe-eval`). Il ne dépend plus du `FileLoader` de three, qui n'a pas de signal d'annulation : le fichier est lu par `fetch` avec un `AbortController`, puis décodé par `GLTFLoader.parseAsync`. `components/craft/CraftPresenceController` (sans DOM, testé avec des doubles) tient les états `idle`, `pending`, `loading`, `shown`, `failed`, `unavailable` ; `ui/craftPresence` est la vue. La disponibilité est celle que l'ancre MESURE (la source a répondu à la date de la scène) : hors couverture (date, phase de mission), le modèle est retiré et le bandeau dit « sans position à cette date », aucune position périmée n'est montrée ; au retour dans la couverture il revient. Disponibilité d'un modèle et disponibilité astronomique sont deux choses distinctes. Changer de cible, retourner à la vue générale, arrêter le suivi de l'ISS ou fermer termine la session : modèle libéré, repère rendu, cadrage de la caméra restitué.

**Caméra.** Le cadrage emprunte le contrat existant de `CameraSystem` (`getFrameRadius`, `getClearanceRadius`, `getApproachFloorFactor`, et `getMaxDistance` ajouté, facultatif) : aucun second moteur de caméra, de rendu ou de suivi. Arrivée à 4 rayons, plancher à 1,15 rayon, zoom arrière conservé à celui du repère. Le repère 2D cède au modèle quand celui-ci atteint 10 px de diamètre et ne revient que sous 6 px (hystérésis, `data-suppressed` sur le canevas). **Défaut trouvé en mesurant et corrigé** : les ancres des engins sont posées par les rappels de fin d'image, donc après `CameraSystem.update`, et la caméra suivait leur position de l'image précédente ; un engin à 14 km/s avance de 230 m par image, le quart d'un modèle d'un kilomètre regardé à quatre rayons, qui tremblait (New Horizons : 11 891 pixels changés d'une prise à la suivante, caméra immobile). `CameraSystem.resyncTarget()`, appelé par le contrôleur à chaque image de session, recolle caméra et cible du même écart : 169 à 424 pixels (le bord crénelé d'un modèle qui tourne lentement) et des prises à zéro. Mesures : `scripts/measure-craft-presence.mjs`.

**Ce qui est VRAIMENT annulé** (`craftLoader`, `core/loadGate`). `abort()` fait quatre choses, et une cinquième qu'il ne fait pas. (1) LOGIQUE, immédiate : la promesse rejette avec `AbortedCraftLoad`, qui n'est jamais confondu avec un échec (le bandeau reste muet). (2) TÉLÉCHARGEMENT : réellement interrompu (`AbortController`). (3) DÉCODAGE Draco : réellement interrompu, `DRACOLoader.dispose()` termine ses workers ; le décodeur est créé par chargement et terminé à son terme ou à son abandon. **Défaut de three 0.176, trouvé en garde finale et reproduit** : `dispose()` termine les workers SANS régler les promesses des tâches interrompues, donc `parseAsync` restait suspendu, le `finally` de `work()` ne s'exécutait jamais et la place de `core/loadGate` n'était jamais rendue ; deux annulations pendant un décodage saturaient les deux places et plus aucun modèle ne se chargeait (mesuré en navigateur : places occupées 1 puis 2, troisième modèle sans réponse après 30 s). `CancellableDracoLoader` (`craftLoader`) rejette les tâches en attente au `dispose()` avec `AbortedCraftLoad` et termine tout worker créé après lui (annulation pendant le chargement du décodeur) ; après correction : places occupées 0 puis 0, troisième modèle chargé en 87 ms, workers créés = workers terminés, aucun rejet non traité (`scripts/qualify-craft-abort.mjs`). (4) RÉSULTAT tardif : un modèle qui arrive après l'annulation est libéré (`disposeCraftObject`) sans jamais être posé. (5) PAS interrompu : le décodage des textures embarquées, fait par le navigateur sur un `blob:` ; il va à son terme puis est ignoré, et la place du chargement annulé n'est rendue qu'après lui (`createBusyTracker`, lectures comptées par `countingTextureLoader`, filet de `TEXTURE_SETTLE_CAP_MS` = 20 s pour qu'une porte ne reste jamais fermée). Il est borné : au plus `MAX_CONCURRENT_LOADS` (2) chargements à la fois, les suivants attendent un jeton et un chargement annulé en attente ne démarre jamais. Mesuré : un changement de cible pendant un chargement laisse un chargement en vol, zéro à la fin, aucun modèle posé ; le plafond de deux est tenu par `core/loadGate.test.ts` et par le test d'intégration du chargeur (`components/craft/craftLoader.test.ts` : vrais `GLTFLoader` et `DRACOLoader`, faux `Worker` et réseau ; deux annulations en plein décodage puis un troisième chargement, rafale de huit, annulation pendant le chargement du décodeur, résultat tardif sans rejet non traité), falsifié en remplaçant `CancellableDracoLoader` par le `DRACOLoader` d'origine (3 tests sur 4 échouent) puis en retirant la garde du worker tardif.

**Une commande périmée ne reprend jamais la caméra** (`core/staleGuard`). « Approcher » passe par un `import()` dynamique (`MainSolarSystemApp`, `satelliteLayer`) : la commande est datée à son départ, et à l'arrivée du module elle n'agit que si aucune sélection de l'utilisateur ne l'a invalidée entre-temps et si la cible de la caméra est toujours la sienne. Reproduit puis corrigé en navigateur (module retardé par `page.route`, sélection d'un autre corps pendant l'attente : la caméra ne bouge pas) ; falsifié.

**Identité du satellite suivi** (`ui/satelliteLayer`). Tous les satellites suivis partagent l'ancre `satellite-track`. Défaut trouvé : `startFollow()` n'ôtait pas le sujet de l'ISS quand on passait directement à un autre satellite, et la disponibilité du sujet ne vérifiait pas l'identité, donc le modèle de l'ISS pouvait représenter un autre satellite. Corrigé : le sujet est retiré AVANT de changer de cible, sa disponibilité exige `followId === ISS_NORAD_ID`, et la commande « Approcher » de l'ISS est gardée comme ci-dessus. Parcours ISS, autre satellite, ISS : cadrage et repères d'origine, jamais le modèle de l'ISS sur un autre satellite (`e2e/craftPresence.spec.ts`, falsifié).

**Continuité, rétention, libération** (`core/craftPresence`, `CraftPresenceController`). Le repère 2D cède au modèle à 10 px et ne revient que sous 6 px ; le modèle n'est caché qu'à 1,1 fois la distance d'apparition (`CRAFT_HIDE_MARGIN`), donc aucun clignotement à la frontière. Un modèle chargé est RETENU 30 s (`CRAFT_RETAIN_MS`) quand la caméra s'éloigne au-delà de 4 000 rayons (`CRAFT_RELEASE_RADII`, le double du seuil de chargement, une hystérésis), puis libéré ; une intention explicite (« Approcher ») le garde 60 s (`CRAFT_INTENT_MS`). Rien n'est retenu sans limite et aucun plafond n'a été relevé. Un engin au rayon de présentation propre se branche sur `PresenceSubject.presentationRadiusKm` (par cible, facultatif, 1 km par défaut) sans rechercher de dimension.

**Éducatif.** La présence est suspendue en mode Éducatif : les distances y sont comprimées, un engin de 1 km n'y a pas de sens, et à des millions de rayons le bandeau aurait annoncé un modèle qui n'est pas affiché. « Approcher » laisse place à une phrase (`craft.approachNeedsExplo`, quatre langues) et le retour en Explo restitue la présence.

**Éclairage.** Le Soleil de la scène (PointLight, sans décroissance) éclaire le modèle ; l'éclipse de la scène atténue sa couleur par un scalaire par engin. L'éclairage de lecture (émissif 0,14) est une aide visuelle, nommée non physique, éteinte par défaut, jamais confondue avec la lumière du Soleil.

**Couverture** (matrice vérifiée en navigateur réel, chaque ligne approchée, quittée, recommencée) : orbite planétaire (Juno), héliocentrique (Voyager 1, New Horizons), mission historique (Cassini à une date de 2012), point de Lagrange (JWST), satellite terrestre (ISS par la couche SGP4). Les modèles sont ceux du registre `craft/` (dix fichiers, onze cibles : ISS, JWST, Juno, Voyager 1 et 2, Cassini-Huygens, Parker, Rosetta, OSIRIS-REx, New Horizons, ExoMars TGO). Une sonde est jointe à son modèle par `craftModelFor`, jamais par son nom.

**Matrice des seize sondes et de l'ISS** (`scripts/qualify-craft-matrix.mjs`, rapport `reports/craft-journey/matrix.json`, hors dépôt). Quatre colonnes distinctes. ENREGISTRÉ : dix sondes ont un modèle au registre (Voyager 1 et 2, Parker, JWST, New Horizons, Cassini, Juno, Rosetta, OSIRIS-REx, ExoMars TGO), plus l'ISS ; six n'en ont pas (BepiColombo, Hayabusa2, Solar Orbiter, Juice, Hera, Mars Express). SERVI EN PRODUCTION : les dix fichiers du registre (neuf par la matrice des sondes, celui de l'ISS par un relevé à part) sont servis par l'origine des gros fichiers avec la taille et le SHA-256 du registre, et le décodeur Draco par l'origine de l'application, identique octet pour octet (relevé le 2026-12-03). CHARGÉ : approchées dans un navigateur réel à la date du milieu de leur couverture, les dix sondes à modèle chargent leur fichier une seule fois (une requête sur `/craft/`), arrivent à 4 rayons. QUALIFIÉ : à 4 rayons et au plancher de zoom (1,15 rayon), la gigue du centre de l'engin à l'écran est au plus de 0,006 px (seuil 0,1 px), la sortie rend le bandeau à `idle` et ne laisse aucune géométrie de plus que la variance de la ligne de base (une géométrie, mesurée sans « Approcher »). Les six sondes sans modèle sont qualifiées par l'absence : pas de bouton, la note « aucun modèle 3D fiable », le repère gardé, aucune session. L'ISS est qualifiée par le parcours ci-dessous.

**Parcours immersif** (`scripts/qualify-craft-journey.mjs`, Voyager 1 pour la précision à grande distance, ISS pour les changements de suivi). Rotation autour de l'engin (65 955 pixels changés pour l'ISS), zoom avant jusqu'au plancher de 1,15 rayon (gigue 0 px pour l'ISS, 0,003 px pour Voyager 1 à environ 160 UA), zoom arrière jusqu'à l'environnement avec retour du repère (l'ISS : repère encore affiché à 283 rayons, cédé au modèle à 107 rayons), continuité repère et modèle dans les deux sens, suivi en mouvement et à vitesse accélérée (curseur à 70 sur 100, environ mille fois le temps réel : distance gardée à 4 rayons, gigue du centre 0 px), transition Éducatif puis Explo, changement de cible pendant un chargement (un chargement en vol, zéro à la fin, aucun modèle posé), retour à un corps planétaire (géométries au niveau de la ligne de base). Le plancher de 1,15 rayon est numériquement fiable partout où il a été mesuré : aucune borne n'a eu à être adaptée.

**Sous la CSP de production** (`e2e/built-craftInspector.spec.ts`, build servi par `vite preview` avec la politique de `firebase.json`) : New Horizons (textures PNG embarquées), Parker (textures WebP) et JWST sont approchés dans la scène, modèle posé, aucune violation ; témoin sans CSP ; falsifié en retirant `blob:` de `img-src` (le test échoue).

**Quatre langues** (`scripts/qualify-craft-i18n.mjs`, à 1 280 et 390 px, captures relues en pt-BR à 390 px et en français en Éducatif à 390 px) : bouton, bandeau, boutons du bandeau et phrase d'Éducatif relevés en en, fr, es et pt-BR, aucun débordement (élément par élément et document), aucun tiret cadratin.

**Performance** (Chromium, vrai GPU, trois cycles « approcher, quitter » ; PC, pas un téléphone). Le registre du pilote (`?debug-perf`) compte les octets DEMANDÉS à WebGL, pas la VRAM : il retombe à la même valeur après chaque départ (Juno : 393,2 Mio, 176 géométries, identique aux cycles 1, 2 et 3), le modèle de Juno pèse environ 2,4 Mio demandés et 24 géométries pendant qu’il est affiché, rendus à la sortie. L'écart avec la mesure d'avant l'approche (286 Mio) est celui du vol jusqu'à l'engin (textures des corps voisins), pas du modèle ; il ne croît pas d'un cycle à l'autre. Une requête de fichier par cycle. Image : p50 16,6 ms avant et pendant, p95 18 ms. Sous frein CPU x4 et lien de 1 500 Kio/s : « Approcher » à modèle posé en 269 à 639 ms, image p95 19,6 à 33,8 ms. En rendu logiciel (SwiftShader), modèle posé en 559 ms, image p95 178 ms : plancher de régression, pas un chiffre matériel. Tas JavaScript 23 à 45 Mio, sans dérive mesurée sur trois cycles (lecture non déterministe, le ramasse-miettes décide). Mémoire physique du processus de rendu : non accessible depuis la page, non mesurée. **Démarrage** : `craftPresence` et `craftLoader` sont classés hors démarrage (`NON_BOOT_CHUNKS`) ; le coût au démarrage est de 1 953 o (marge `worst-case-all` 36 361 → 34 408 o pour un plancher de 30 Kio, plafond inchangé ; `loadGate` et `staleGuard` sont dans les morceaux hors démarrage, le surcoût vient des gardes des commandes « Approcher »).

**Coût du rendu logiciel et stabilité des scénarios ISS (GAL-CI-CRAFT-STABILITY-001, 2026-12-03).** La CI de `main` (run 47178225311) avait rougi sur deux scénarios ISS de `e2e/craftPresence.spec.ts` au shard 11/14 (EPYC 7763, rendu logiciel) : chaque action de Playwright y durait plusieurs secondes DÈS LE DÉPART (clic 5 à 8 s, saisie 3,7 s, attente du modèle 40 s), puis un clic a dépassé les 15 s de `actionTimeout`. Cause établie par `scripts/measure-iss-presence-load.mjs` (SwiftShader, frein CPU x4, mêmes conditions avant et pendant) : le modèle de l'ISS (174 440 triangles, 19 matériaux) ajoute un coût de rendu PERMANENT en rendu logiciel, proportionnel au nombre de pixels. En 1280 x 720 la latence d'une action passe de 0,66 à 0,88 s (Terre, puis satellite suivi sans modèle) à 2,8 à 4,4 s modèle posé, et le 95e centile d'image de 150 à 200 ms à 0,9 à 1,1 s ; en 640 x 360 elle reste de 0,46 à 0,49 s pour une image de 50 à 67 ms. Sur un vrai GPU le coût est négligeable (image médiane de 16,6 ms avant et pendant, mesure plus haut). Ce n'est donc pas une régression du produit sur le matériel réel, mais le rendu logiciel n'a pas de mode dégradé propre à cette couche : un visiteur sans accélération matérielle verrait le modèle de l'ISS à quelques images par seconde. Aucune correction produit n'a été tentée (aucun palier de détail par taille à l'écran n'existe pour les modèles d'engins) ; c'est une réserve, à cadrer si le rendu logiciel devient une cible. Correction du BANC, sans affaiblir une assertion : les trois scénarios satellites tournent dans une fenêtre de 640 x 360 (`ISS_VIEWPORT`), et leurs clics physiques passent par `clickWhenInteractive` (le fil doit répondre avant d'agir). Mesuré en rendu logiciel sur le même poste, avant puis après : scénario « suivre, approcher, arrêter » 15 s puis 3,8 s, scénario « ISS puis un autre satellite » 27 s puis 10,7 s. NON reproduit : l'échec lui-même (le frein CPU de DevTools ne ralentit pas le processus de rendu logiciel, et 16 coeurs locaux ne valent pas un runner de 4 vCPU) ; la preuve du correctif est donc le coût mesuré, puis la campagne de branche.

**Limites.** Téléphone réel et lecteur d'écran réel non vérifiés ; les dimensions physiques des engins ne sont pas publiées, donc aucun repère de taille réelle n'est offert ; une qualification mémoire prolongée (plus de trois cycles) n'a pas été faite ; le décodage des textures embarquées n'est pas interruptible (voir plus haut), seulement borné ; la matrice a été jouée à une date par sonde (le milieu de sa couverture), pas sur toute la couverture ; la gigue à l'écran a été mesurée avec un rendu GPU de bureau, pas sur un appareil lent. Deux phrases publiées devenues fausses ont été corrigées en quatre langues (`craft.scale`, `sat.model.iss`).


## La couverture des objets : satellites à modèle, Wild 2, dimensions documentées (GAL-OBJECT-COVERAGE-001, 2026-12-03)

- **Satellites à modèle = une table.** `CRAFT_SATELLITES` (`config/craftModels.ts`) dit quels objets de la couche des satellites ont un modèle (numéro NORAD, cible du registre, clés des deux phrases). `ui/satelliteLayer` (un bouton d'accès par ligne, l'ISS gardant son identifiant historique), `ui/satelliteCard` (inspection, « Approcher », note) et `ui/craftInspector` la lisent : ajouter un satellite à modèle = un fichier glTF importé (`scripts/import-craft-models.mjs`), une fiche de `src/registry/craft/models.json`, une ligne de la table et ses phrases `craft.*`/`sat.model.*` dans les quatre `dict-card-*`. `craft.test.ts` confronte la table au registre (un modèle de satellite sans ligne resterait inaccessible, une ligne sans modèle servirait un bouton mort). Hubble (version A), Terra et Aqua (version B) ont été ajoutés ainsi ; la version B de Hubble est écartée pour son poids (nombre de triangles lu dans `files.json`).
- **Défaut trouvé en jouant le scénario** : la note de modèle de la fiche d'un satellite restait celle du précédent tant que le régime Explo/Éducatif ne changeait pas (le texte était repeint sur le seul régime). Corrigé (`paintedBase`), couvert par `e2e/craftPresence.spec.ts` (Hubble, Aqua, Terra).
- **Dimensions documentées** (`CraftDimension`, champ facultatif `dimensions` d'une fiche de modèle) : valeur en mètres, libellé en quatre langues, source nommée, URL et date de lecture ; JAMAIS tirée du volume du fichier glTF, et dite distincte de l'échelle de présentation. Posées, chacune lue à sa page le 2026-12-03 : Hubble (longueur, diamètre), l'ISS (longueur de bout en bout), Webb (miroir primaire, DEUX côtés du pare-soleil, jamais fondus en un rayon englobant), Aqua (plus grande dimension repliée et déployée, lue dans la fiche technique officielle d'Aqua archivée, car la page vivante ne répond plus), Juno (corps, envergure avec panneaux). Terra : aucune source officielle atteignable, non posée ; Cassini, Voyager, Parker, OSIRIS-REx, New Horizons, Rosetta, ExoMars : pas de dimension sous la forme attendue sur les pages NASA essayées, non posées. Garde : `craft.test.ts` (grandeur, quatre langues, source lue à une date).
- **Réouverture des petits corps du SBN** : l'accès à `pdssbn.astro.umd.edu/holdings/` répond de nouveau, avec un témoin 404 réel. `scripts/decimate-shape-model.mjs` lit les variantes de tables de plaques par `scripts/pds-plate-table.mjs` (`parseCountedPlateTable`, PDS3 et PDS4, `--metres-flagged`, `--planetocentric`), module à part pour être testé : `src/config/pdsPlateTable.test.ts` (unités, latitude et longitude, indexation à partir de 1, drapeaux, décompte annoncé, falsifié).
- **Wild 2** (SDU NAVCAM, `wild2_cart_full.tab`) : les parts sont DISTINGUÉES, jamais confondues. Sommets : 6 432 vus, 2 329 de remplissage ellipsoïdal, sur 8 761 (drapeau de sommet 0 ou 1). Plaques : 12 364 toutes vues, 4 338 toutes ellipsoïdales, 816 de jonction (drapeau de plaque 0, 1 ou 2), soit 48,0 %, 40,5 % et 11,5 % de l'AIRE. Le PDS dit « environ la moitié » éclairée et vue. Le crédit et la notice disent chaque grandeur sous son nom ; le modèle est montré dans le repère des axes de l'ellipsoïde, sans rotation.
- **Hartley 2** (livré) : le rayon du catalogue était celui de la SBDB (Lamy et al. 2004, 0,8 km), 38 % au-dessus du rayon de volume équivalent du modèle, donc hors de la garde de 25 %. Autorisation ciblée de réviser cette donnée de référence, après lecture de la source : rayon de la sphère de volume équivalent **0,58 ± 0,018 km** (PDS `DIF-C-HRIV/MRI-5-HARTLEY2-SHAPE-V1.0`, Farnham et Thomas 2013, fournisseur `farnham-thomas-2013-hartley2`, citation lue dans la page par `facts:snapshot`). L'ancienne provenance reste dans la note de la fiche. La garde de 25 % n'est PAS touchée : le modèle donne 0,578 km, soit 0,3 % d'écart. Modèle : grille latitude-longitude tous les 2 degrés (`--planetocentric`), sommets contraints par des points de contrôle de l'ordre de 10 m, par le limbe (environ 30 m) ou non contraints (30 à 40 m, drapeaux 1 à 3 du fichier), affiché dans le repère de ses axes principaux (`--principal`, l'axe Y est l'axe de plus grande inertie à moins de 10 degrés). La rotation de Hartley 2 est en état complexe (hors axe principal, Belton et al. 2013) : le modèle est donc STATIQUE, son orientation n'est pas une attitude mesurée et ne se présente pas comme telle. L'albédo cuit, 0,028 (Lisse et al. 2009, Spitzer), est une autre lecture que celle (0,045) d'un résumé d'article non lisible à la source : seule la valeur lue est employée. Le résumé de validation `horizons-validation-summary.json` recopie le rayon du catalogue : ses cinq lignes de Hartley 2 sont alignées (les mesures de position n'ont pas bougé).
- **Qualification des satellites à modèle** : l'identité du modèle (`PresenceDebug.modelTarget`) est contrôlée pendant les chargements et à chaque bascule directe entre Hubble, Aqua, Terra et l'ISS (`e2e/craftPresence.spec.ts`), et l'INSPECTION de chaque modèle texturé (Hubble, Terra, Aqua) est jouée sous la CSP de production (`e2e/built-craftInspector.spec.ts`, un seul démarrage ; la présence dans la scène sous la CSP reste tenue par l'ISS et JWST). Coût payé : trois tests complets, avec la présence, portaient l'étape « pages générées » de 8,6 à 13,5 min sur `main` à plus de 15 min, le garde-fou, trois fois de suite sur la branche (runs 47224500366 de justesse, 47229012470 et 47233457549 en dépassement) ; le test des pages ne se juge pas à la durée locale (vrai GPU, 14 s) mais à celle du rendu logiciel de la CI.
- **Surfaces (axe C), ce qui a été examiné** : (1) paliers de texture : sur 16 produits dont la source est plus large que le palier livré (`import-textures.mjs`, `textureLadder.json`, mesure du 2026-11-26), chacun est soit à la plus haute marche que sa source porte sans suréchantillonner (Ariel, Ida, Jupiter, Saturne, Itokawa, Miranda, Cérès) ou à 8k (Bennu, Charon, Dioné, Encelade, Phobos, Vesta), soit sous le plancher de détail de 0,25 % de `DETAIL_FLOOR` : Titan (4k à 0,24 % de variance de plus que le 2k, et les tuiles VIMS de 8 192 px doivent rester plus fines que la base), Triton (8k à 0,15 %), Gaspra (4k à 0,11 %, mesure écrite dans la recette). Les fiches dont `lineage.maxQuality` est plus bas que les fichiers livrés (Encelade, Rhéa, Io) portent une métadonnée périmée : les fichiers 8k existent, lus sur le disque (corrigé le 2026-12-04 pour les six fiches concernées, et tenu par `textureLineageQuality.test.ts`) ; (2) tuiles streamées : `scripts/surface-tileset-absences.json` dit la raison de chaque absence ; Io, Téthys, Rhéa, Japet ne sont pas plus fins que la texture livrée (pyramide Trek au niveau 4, 8 192 px, relue le 2026-12-03 pour Io) ; (3) **SUPERSEDED le 2026-12-04 : intégré par GAL-SURFACE-COVERAGE-002 (section plus bas), l'intervalle étant dérivé des index du PDS ; texte d'origine : candidat non intégré, Ganymède, couche USGS 1 km** : `Ganymede_Voyager_GalileoSSI_global_mosaic_1km` existe chez Trek (capacités lues le 2026-12-03, HTTP 200, `application/xml`, CORS `*`, 6 niveaux, 16 384 px, tuiles de 256 px), du domaine public USGS : c'est une AUTRE couche que la mosaïque DLR de 359 m dont `surface-tileset-absences.json` écrit qu'elle attend une décision de licence. Il manque un seul maillon, mesuré : l'intervalle d'acquisition (enveloppe des images de cible Ganymède dans les index PDS de Voyager et de Galileo SSI, comme pour Callisto), que la page USGS ne donne pas ; (4) **candidat non intégré, albédo d'Arrokoth** (Porter et al. 2024, PDS, `albedo_arrokoth4_fp36h2_masked1`, FITS 600 x 1200, deux projections azimutales polaires sud, une par lobe) : 84,3 % des pixels de la carte valent la même constante (0,038650, valeur par défaut des zones non vues), l'échelle est celle du modèle photométrique de Hapke du papier (0,017 à 0,08), non celle du p_V publié (0,21), et la cuisson devrait être refaite sur le modèle du dépôt, ce qui REMPLACE un fichier publié (interdit par le protocole de publication additive sans décision) ; décision demandée.
- **Publication préparée, NON publiée** : `scripts/static-origin-publication.json` accepte désormais des niveaux de modèles de forme (en plus des textures) ; `staticOriginPublication.test.ts` exige qu'ils soient demandés par le catalogue (`catalog.modelPath`), nommés `assets/models/<corps>/<corps>_shape_<niveau>.glb`, et que les modèles d'engins n'y soient JAMAIS (leur source est `src/registry/craft/files.json`). Le préflight du 2026-12-03 sur le Worker réel : 244 fichiers existants identiques octet pour octet, 6 gardés identiques, 10 engins sur 13 déjà en ligne, EXACTEMENT sept fichiers à ajouter (trois engins, quatre niveaux de modèle de forme), aucun écart.
- **Non fait** : les six modèles d'engins ESA/JAXA (BepiColombo, Hayabusa2, Solar Orbiter, JUICE, Hera, Mars Express) restent sans source de redistribution établie ; l'état se lit dans `shapeModelGaps.ts` et `CRAFT_MODELS`, pas ici.

## Capacité et intelligence adaptative du moteur (GAL-ENGINE-ADAPTIVE-001, 2026-12-04)

Six critères, un seul lot : la marge du démarrage, les modèles d'engins selon la taille apparente et le matériel, la robustesse d'un fichier 3D qui réclame hors de lui-même, le coût des scénarios en rendu logiciel, la CI des pages générées, et le fait que tout cela passe par les registres existants (aucun second moteur).

**1. Démarrage : les couches météo de modèle ne partent plus avec l'application** (`ui/lazyWeatherLayer`, `ui/modelWeatherSpecs`, `ui/modelWeatherLayers`). Le centre de coût était le socle des six couches de modèle (nuages, pluie, vent, température, pression, humidité) : grille, client Open-Meteo, palette, inspection, rendu des particules, pour des couches TOUTES éteintes au démarrage (19 309 o de marge récupérés net, voir plus bas). Le panneau (`ui/weatherLayers`) itère des `WeatherLayerHandle` sans connaître leur nature : un handle MANDATAIRE se fait passer pour la couche réelle (identifiant, libellé, note, éteinte au départ) puis lui délègue tout dès le premier `setVisible(true)`, qui charge le morceau `modelWeatherLayers` une seule fois. Contrat : une couche non chargée n'est pas visible, donc l'inspection répond `inactive` (même forme que `readScalar`/`readWind`) et le diagnostic `idle` avec la famille de la couche (`vector` pour le vent) ; un clic annulé pendant le chargement ne montre rien à l'arrivée ; un échec est ANNONCÉ (`announceLoadFailure('weather-model')`) et se retente au clic suivant ; `dispose()` est DÉFINITIF et idempotent (finalisation du lot) : un chargement en route qui se résout ensuite voit son handle libéré aussitôt (jamais rattaché, aucun callback, jamais visible), un rejet tardif ne prévient personne (ni état, ni annonce), plus rien ne redémarre ou ne s'abonne ; l'indicateur `weather.loading` du panneau couvre l'attente. La légende n'existe qu'une fois la couche arrivée : `WeatherLayerHandle.onReady` (facultatif) dit au panneau de la poser, sans reconstruire les lignes (reconstruire ferait perdre le focus de la case cochée). La table `MODEL_WEATHER_SPECS` DOUBLE ce que chaque `setup*Layer` déclare ; `ui/lazyWeatherLayer.test.ts` la confronte au handle réel de chacune (identifiant, libellé, note, éteinte, inspectable, famille, variable et unité de la lecture) et a été falsifié (une clé de note altérée fait échouer la couche concernée ; retirer la garde `pending` fait charger deux fois). Ajouter une couche de modèle : une entrée de la table, une entrée de `SETUPS`.
  - **Mesuré** (`pnpm budget:startup`, même build, mêmes profils) : marge de `worst-case-all` 33 043 o avant, 52 260 o après (plancher du superviseur 30 Kio, objectif du lot 50 Kio = 51 200 o ; l'écart de 158 o entre Windows et Linux laisse environ 900 o au-dessus de l'objectif). Tous les profils gagnent le même écart (19 309 o, le morceau d'entrée est commun) : `first-visit` 74 012 o, `tour-link` 51 717 o, `worst-case` 55 347 o. Trois morceaux nouveaux, classés hors démarrage dans `NON_BOOT_CHUNKS` avec leur raison : `modelWeatherLayers`, `datedDataLayer` (le socle des données datées n'est plus lu que par des morceaux hors démarrage), `providerNames` (133 o, partagé). En navigateur réel, service worker bloqué, trois passages (`scripts/measure-startup-bytes.mjs`, builds servis par `vite preview`) : JavaScript servi jusqu'au chargeur masqué 390 221 o avant, 383 315 o après (14 requêtes dans les deux cas) ; le délai du chargeur (4,5 à 4,8 s avant, 4,3 à 4,7 s après) se recouvre : la dispersion est plus grande que l'écart, aucun gain de temps n'est revendiqué.
  - **Ce qui a été examiné et NON fait.** (a) Une cible de build moderne (es2022, Chrome 100, Safari 15) ferait gagner 13 466 o au morceau d'entrée (576 029 o contre 562 563 o, essai jeté) mais relèverait le plancher de navigateurs que le projet déclare (Safari 14, § « Le dictionnaire de la langue active arrive par le réseau ») : décision de produit, pas de ce lot. (b) Les phrases ne lisent presque plus rien à déplacer : les clés du dictionnaire anglais lues seulement par des morceaux différés ne pèsent que 49 o (`lab.open`, `surface.close`). (c) La couche des noms de surface (`gazetteerOverlay` et ses voisins, environ 19 Kio) et la couche des interstellaires (15 Kio) sont des candidats nets et restent disponibles si la marge redescend ; la première est active par défaut et dessine à l'approche, la différer demande une façade de dessin, ce qu'on n'a pas eu à payer.

**2. Modèles d'engins : rétention, profil matériel, taille apparente** (`core/craftRetention`, `core/craftPresence`, `CraftPresenceController`, `ui/craftPresence`). Avant ce lot un modèle appartenait à UNE session et était libéré à la seconde où la caméra changeait de cible : passer de Hubble à Aqua puis revenir retéléchargeait et redécodait Hubble (Draco, sans WebAssembly). On reprend le PRINCIPE de GAL-SURFACE-CONTINUITY-002 (retenir plutôt que détruire, borné en durée et en octets), sans abstraction commune : un carreau et un maillage n'ont ni la même identité ni le même coût.
  - **Trois bornes, jamais de rétention illimitée** : une durée (`ttlMs`), un nombre d'entrées et une ESTIMATION d'octets (`estimateCraftBytes` : octets de géométrie et de textures décodées ; PAS une mesure de VRAM, le registre `?debug-perf` compte les octets demandés à WebGL). Profil (`craftBudgetFor`, la règle des carreaux de surface : le matériel étroit reçoit un budget plus étroit, jamais une scène différente) : standard 2 modèles, 96 Mio, 30 s ; mobile 1 modèle, 32 Mio, 20 s ; rendu logiciel 1 modèle, 32 Mio, 15 s. Sans session, la rétention expire quand même au tick.
  - **La distance de chargement suit la taille apparente** (`loadRadiiFor`) : `viewportHeight / (tan(fov/2) x minLoadPx)`, plafonnée à la distance historique `CRAFT_LOAD_RADII` (2 000 rayons) : la fenêtre, le champ de vision (zoom optique) et le profil la rapprochent, jamais ne l'éloignent. `minLoadPx` : 0,5 standard, 2 mobile, 3 rendu logiciel (un modèle de 100 000 triangles coûte même minuscule). L'hystérésis de 1,1 de `modelVisible` est inchangée.
  - **Défaut trouvé en mesurant, corrigé** : à une place, A, B, A rechargeait A. Ranger B (le plus récent) chassait A (le plus ancien) une image avant la reprise de A. `CraftRetention.protect(id)` exempte de la limite de nombre et d'octets (jamais de la durée) le modèle de la cible ANNONCÉE ; le contrôleur le pose à chaque tick avant de ranger celui qu'on quitte. Falsifié : sans l'appel, le test de profil étroit échoue.
  - **Un changement de cible ne laisse rien** : le modèle quitté est retiré de la scène avant d'être rangé (plus de parent), un chargement en route est annulé (`AbortController`, workers Draco), un modèle repris reçoit de nouveau l'atténuation d'éclipse de son nouvel emplacement. Dispose libère aussi ce qui est retenu.
  - **Mesuré dans un navigateur réel** (`scripts/measure-craft-switching.mjs`, JWST puis Juno, A/B/A/B, deux builds servis, vrai GPU, 1 000 x 700 ; le profil mesuré (`snapshot().budget`) était celui du mobile, une place) : requêtes `.glb` 4 avant, 3 après (le retour sur JWST n'en fait aucune, Juno en refait une : une place) ; délai du clic au modèle posé au retour 199 ms avant, 48 ms après ; textures vivantes en fin de parcours 57 avant, 48 après ; octets demandés à WebGL 188,1 Mio avant, 162,5 Mio après ; tas JS sans écart net (dispersion supérieure) ; aucune erreur. Le profil standard (deux places) est tenu par les tests unitaires (`CraftPresenceController.test.ts`, `craftRetention.test.ts`), pas mesuré ici.
  - **Pas de fondu progressif.** Non fait, volontairement : un fondu exigerait des matériaux transparents sur tout le modèle (tri de profondeur, coût de remplissage sur des maillages de 100 000 triangles, rendu logiciel en tête) pour un gain visuel qu'un passage du repère 2D au modèle, déjà adouci par l'hystérésis 10/6 px, n'a pas montré nécessaire. Réserve conservée.

**3. Terra : un GLB qui réclamait des textures que personne ne publie** (`scripts/glb-dependencies.mjs`, `scripts/craft-standalone.mjs`, `e2e/modelLoadFailures.ts`). Le fichier de la NASA (`Terra.glb`, octet pour octet celui du dépôt `nasa/NASA-3D-Resources` et de `science.nasa.gov`) référence deux images EXTERNES, `..\Terra.fbm\Side_Panels_TERRA.tga` et `solarpanels.tga`, qui ne sont publiées nulle part : le navigateur les demandait au Worker (404) et la console portait `GLTFLoader: Couldn't load texture`. Les textures d'origine n'existent ni dans ces deux sources ni ailleurs (recherchées) : aucune n'est fabriquée.
  - **Validateur générique** (`glbDependencies`, pur) : images et tampons dont l'`uri` n'est pas `data:` sont des dépendances externes ; un GLB est autonome sans elles. `dropExternalTextures` retire les images externes, les textures qui n'avaient QUE ces images pour source et les références des matériaux (indices recalculés), recopie le reste ; un tampon externe est refusé. Testé (`glbDependencies.test.ts`, 10 tests) contre un GLB synthétique et contre tous les fichiers du registre : chaque fichier servi est autonome.
  - **Fichier dérivé versionné** : `public/assets/models/craft/terra-standalone.glb` (2 150 284 o, SHA-256 `35c73fda2c75…d04c`), l'original `terra.glb` (2 150 600 o, `8794857595f7…`) reste dans l'arbre, les deux empreintes sont distinctes et déclarées dans `files.json` (bloc `standalone`, images retirées, nombre de triangles inchangé 117 120). `craft-standalone.mjs --check` vérifie la reproductibilité. La fiche de l'engin dit la provenance (`craft.derived`, quatre langues) : les panneaux solaires gardent la couleur de base et l'émissif que le matériau déclare, sans motif.
  - **Qualification** : `trackModelLoadFailures` (console et réponses 404 sur les modèles) est branché dans `e2e/built-craftInspector.spec.ts` (Hubble, Terra, Aqua sous la CSP de production et en témoin) et dans `craftInspector.spec.ts` ; falsifié sur l'ancien build (quatre échecs listés), vert sur le nouveau.
  - **Publication PRÉPARÉE, NON lancée** : `static-origin-publish.mjs` (préflight : 244 sur 244 identiques en ligne, un seul fichier à ajouter, `terra-standalone.glb`) et `--stage` (surensemble de 281 fichiers hors dépôt). Le propriétaire lance la commande qu'il imprime, puis `--verify`. Sans cette publication, l'URL du modèle de Terra répond 404 en production (le navigateur a déjà son repli : pas de modèle) : la publication précède la fusion.

**4. CI des pages générées** (`playwright.pages.config.ts`, `e2e/built-*.spec.ts`). L'étape durait 12,6 min pour un garde-fou de 15. En rendu logiciel le coût d'une image est celui de ses PIXELS (ISS : 0,46 s l'action en 640 x 360, 2,8 à 4,4 s en 1 280 x 720, run 47200723319). Deux leviers, sans retirer une assertion ni toucher un seuil : (a) `built-craftInspector` passe en 640 x 360 et ne rejoue le TÉMOIN sans CSP qu'une fois par MÉCANISME (décodeur Draco, textures PNG en `blob:`, chargement annulable dans la scène, couche des satellites) au lieu d'une fois par modèle : 20 scénarios deviennent 14, la politique de sécurité reste jouée sur CHAQUE modèle ; (b) `built-tourOnDemand`, `built-lazyLaunchers`, `built-earthEventsOffline`, `built-astronomicalEventsOffline` passent en 800 x 450 (au-dessus du point de rupture mobile de 768 px : à 640 px un scénario ne se terminait plus, la mise en page change). Mesuré en rendu logiciel local : `built-craftInspector` entier en 48,9 s ; `built-tourOnDemand` et `built-lazyLaunchers` ensemble 123 s avant (1 280 x 720), 73 s après (800 x 450) ; les quatre fichiers à 800 x 450 en 85 s. Mesuré en CI (un échantillon de chaque côté, le processeur varie de l'un à l'autre) : l'étape « Check the generated pages in a browser » 12,6 min sur `main` (run 47278951900), 9,6 min sur la branche (run 47297095955, tentative 1, aucun réessai) ; le job `verify` entier 18,0 min contre 15,1 min. L'objectif de 10 min est tenu avec 0,4 min de marge : à surveiller sur les prochains runs de `main`. Deux défauts réels ont rougi la première campagne de branche (47293041045) et ont été corrigés : un fichier `.d.mts` hors du format (le glob de `format:check` couvre `.mts`, pas celui que j'utilisais en local), et deux scénarios e2e écrits pour l'ancien comportement (`units.spec.ts` lisait la légende de couches qui n'en ont plus avant leur premier clic ; le scénario « ISS puis un autre satellite » attendait une libération immédiate du modèle quitté, donc dépendait de la durée de rétention : il vérifie maintenant l'identité du modèle et attend l'expiration).

**5. Extensibilité.** Un futur objet profite du lot par les registres existants : un engin ajouté à `src/registry/craft/` reçoit gratuitement la rétention, le profil, la distance de chargement et la validation des dépendances (`glbDependencies.test.ts` refuse un fichier servi qui réclame hors de lui-même) ; une couche météo de modèle est une entrée de table. Aucun moteur parallèle, aucun gestionnaire de ressources concurrent : `CraftRetention` ne connaît pas ce qu'est un modèle (il rend les valeurs évincées, l'appelant les libère).

**Limites.** Téléphone réel non vérifié ; la qualification mémoire prolongée n'a pas été faite ; le profil standard de la rétention n'est pas mesuré en navigateur ; l'octet estimé de rétention n'est PAS la VRAM ; les textures d'origine de Terra restent introuvables (publication des panneaux sans motif) ; l'attente d'une couche météo au premier clic est un chargement de plus, non mesuré sur réseau lent.

## L'extension des surfaces : Ganymède en tuiles, métadonnées de texture rendues justes (GAL-SURFACE-COVERAGE-002, 2026-12-04)

**Ce qui est intégré.** Une seule couche nouvelle, Ganymède (`src/registry/products/tilesets/ganymede-voyager-galileossi-global-1km.json`), par le même mécanisme que Callisto : une fiche, une ligne dans `e2e/surfaceImagery.spec.ts`, le gain de luminosité mesuré (`src/config/tileGain.json`), et, depuis la finalisation, la qualification déclarative décrite plus bas (le premier lot n'écrivait aucun `.ts` de produit ; aucun moteur, aucune ressource sur nos origines : les tuiles viennent de `trek.nasa.gov`, déjà déclaré dans la page de confidentialité et le fournisseur `nasa-trek`). Aucune publication n'est donc à préparer pour ce lot, et rien d'existant n'est remplacé.

**La source et son gain, mesurés.** `Ganymede_Voyager_GalileoSSI_global_mosaic_1km` (USGS Astrogeology, domaine public, Becker et al. 2001) : capacités Trek lues le 2026-12-04 (HTTP 200, `application/xml`, CORS `*`), 6 niveaux, matrice 2 x 1 de tuiles de 256 px, niveau maximal 5 soit 16 384 px. La grille native de l'USGS est de 16 539 colonnes (1 000 m par pixel, cylindrique simple, 8 270 lignes ; `publishedPixelsPerDegree` 45,94), donc la pyramide Trek n'est pas sur-échantillonnée de façon notable. La texture livrée est CUITE DEPUIS LE MÊME GeoTIFF (`lineage.downloadUrl` de `ganymede-surface`) à 8 192 px : le gain est un facteur 2 d'échantillonnage (2,02 puis 1,01 km par pixel au niveau le plus fin), PAS une autre source, et la garde de `surfaceTilesets.test.ts` (« plus fin que la texture livrée ») le tient. Ce que cela vaut à l'écran : sur Tros (11,1 degrés de latitude, 27,3 degrés de longitude ouest), le recadrage du même terrain côte à côte (`reports/surface-coverage-002/ganymede-tros-before-after.png`, hors dépôt) montre les mêmes formes aux mêmes endroits, avec des bords un peu plus nets : la netteté d'une mosaïque de Voyager et de Galileo à 1 km ne dépasse pas ce que ses images portent. **Résolution effective, dite honnêtement** : la source décrit des images d'entrée de 20 km par pixel (comblement de lacunes) à environ 400 m par pixel (page du produit) ou 180 m par pixel (méthode des auteurs), choisies pour leurs angles. La couche ne publie PAS de masque de couverture : on ne peut donc pas dire quelle part de la surface est comblée à 20 km, et l'application n'invente aucun détail ; une région mal couverte est floue, jamais fabriquée. La mosaïque DLR de 359 m (Kersten et al. 2021) n'est PAS substituée : sa licence reste à décider (`scripts/surface-tileset-absences.json` ne garde plus Ganymède parce qu'un jeu existe, mais la décision de licence du produit DLR est inchangée).

**Orientation et projection, mesurées.** Les tuiles sont centrées sur 0 degré, Est vers la droite, comme la texture livrée. Mesure : le niveau 3 recomposé (128 tuiles, aucune absente) corrélé à `ganymede_surface_2k.jpg` sur tous les décalages de longitude, avec et sans miroir : pic à décalage 0 sans miroir, corrélation 0,9989 ; 0,0407 à 180 degrés ; l'écart suivant est à 1,4 degré (0,914). Le repère nommé reste tenu par `textureOrientation.test.ts` (Tros, clair, sur la texture livrée). Le produit est publié en longitude positive vers l'ouest sur 0 à 360 (étiquette USGS) ; Trek le sert en -180 à 180 et la mesure ci-dessus tranche la convention effective.

**L'intervalle d'acquisition : démontré ou enveloppe.** Ce que l'on DÉMONTRE : la source nomme Voyager 1, Voyager 2 et Galileo SSI comme entrées. Ce que l'on ne peut PAS démontrer : quelles images, donc quelles dates. La fiche porte donc l'ENVELOPPE CONSERVATIVE des images candidates dont la cible est Ganymède dans les index du PDS : `[1979-01-04T23:55:46Z, 2001-05-25T01:49:40Z]`. `scripts/derive-acquisition-envelope.mjs` (module pur `scripts/acquisition-envelope.mjs`, `src/config/acquisitionEnvelope.test.ts`) la dérive des `imgindex.tab` de `vg1_vg2-j-iss-2-edr-v3.0` (16 volumes : VG_0006 à 0008 et VG_0013 à 0025 ; VG_0009 à 0012 sont la partie Neptune de la même série, comptés sur la liste de l'Imaging Node, d'où `--expect-voyager 16`) et de `go-j_jsa-ssi-2-redr-v1.0` (7 volumes, `--expect-galileo 7`). Lignes d'index de cible Ganymède : 1 293 de Voyager 1 (du 1979-01-04 au 1979-03-15), 508 de Voyager 2 (du 1979-05-01 au 1979-07-13), 315 de Galileo (du 1996-06-03 au 2001-05-25). **Témoins** : la même méthode rend, pour Callisto, EXACTEMENT les bornes de la fiche existante (début 1979-01-05T08:09:22Z, fin 2001-10-10T12:25:11Z) et, pour Io, le début déjà écrit au lot 64 (1979-01-10T08:37:23Z). Le début est celui d'une image d'approche lointaine de Voyager 1, bien avant la rencontre : c'est une borne extérieure, pas la date de la rencontre. Index téléchargés dans `.cache/surface-cov2/` (ignoré), non commités.

**Le bandeau dit la nature des dates et de la résolution (finalisation CTO, 2026-12-04).** La distinction entre enveloppe conservative et période démontrée n'existait que dans ce document : le bandeau de `ui/surfacePanel` disait « images de X à Y » pour toute mosaïque. Deux champs DÉCLARATIFS et facultatifs de la fiche de tuiles (`src/registry/schema/product.ts`, JSON Schema régénéré) : `acquired.basis` (`candidate-envelope` : les bornes sont celles des images CANDIDATES des index d'archive, pas les dates des images de la mosaïque) et `effectiveResolution` (`varies-gap-filled` : la finesse affichée est celle de la grille d'échantillonnage, le détail réel dépend des images d'entrée et des lacunes sont comblées par des images plus grossières). Absents, ils ne changent RIEN : `core/imageryProvenance.acquiredPhrase` (pur) retombe mot pour mot sur les phrases d'avant (couche datée, un mois, intervalle), et la garde `src/core/imageryProvenance.test.ts` exige que Ganymède soit la SEULE fiche à les déclarer. Phrases `surface.imagery.acquiredCandidates` et `surface.imagery.sampledNotObserved` dans les quatre dictionnaires (« images candidates des index du PDS, de X à Y (pas les dates exactes des images de cette mosaïque) » ; « grille d'échantillonnage, pas le détail des observations : les lacunes sont comblées par des images plus grossières »), sans tiret cadratin ; le bandeau publie `data-acquired-basis` et `data-effective-resolution`. `e2e/surfaceImagery.spec.ts` joue la phrase sur Ganymède, vérifie que Callisto garde la sienne et qu'aucun élément du bandeau ne déborde à 390 px ; falsifié (fiche sans `basis`, choix de phrase neutralisé). **Non touchés, par consigne** : Callisto, Dione, Encelade, Pluton, Charon, Triton portent aussi des enveloppes d'images candidates (même méthode) sans le déclarer ; leur bandeau garde « images de X à Y ». À déclarer dans un lot qui rouvre ces fiches. Coût : marge `worst-case-all` 52 145 → 51 569 o (clés des dictionnaires), plancher 30 Kio.

**Défaut de métadonnée trouvé et corrigé.** Six fiches de texture (Encelade, Rhéa, Io, Europe, Ganymède : `maxQuality` à 1k ou 2k ; Japet : 1k) déclaraient moins que ce qui est livré (8k, et 4k pour Japet). Le champ est déclaratif, rien ne le lisait, donc rien ne le voyait périmer. Les valeurs sont corrigées, les mentions « aperçu JPEG officiel » d'Encelade, Rhéa et Japet (périmées depuis le lot 16) et le « 2 km par pixel » de Ganymède aussi, et `src/config/textureLineageQuality.test.ts` confronte désormais `lineage.maxQuality` au palier le plus fin présent sur le disque pour TOUTE fiche livrée (falsifiée : un disque réduit à 2k fait échouer la fiche qui déclare 8k). Il remplace une correction à la main de trois valeurs par une garde.

**Ce qui n'est PAS intégré, et pourquoi (relu le 2026-12-04).**
- **Phobos** : la raison écrite était fausse sur un point. La mosaïque de 40 px par degré n'est pas purement Viking : l'USGS dit que Stooke (2011) y réunit les images haute résolution de Viking ET les meilleures images d'autres engins (Mars Express, exemple cité : près de 40 degrés nord et 220 ouest, où Viking n'avait que des vues très obliques), sans les lister ; la plage de contenu déclarée (1975 à 2009) est à l'année et dite « condition au sol ». Une enveloppe d'instants serait inventée, pas dérivée. `surface-tileset-absences.json` est corrigé (kind inchangé, `verified` 2026-12-04).
- **Arrokoth** : l'albédo de Porter et al. 2024 reste non intégré, sur deux constats. La source n'est pas atteignable aujourd'hui (le 2026-12-04, `pdssbn.astro.umd.edu/holdings/` n'établit pas la connexion en 40 s, et `sbnarchive.psi.edu/pds4/` répond 403), donc rien ne peut être confronté ; et les blocages de conception déjà écrits restent entiers : 84,3 % des pixels sont la constante des zones non vues, l'échelle est celle d'un modèle de Hapke et non le p_V publié, et il faudrait livrer les coordonnées de texture de Porter (deux projections polaires, une par lobe) dans un NOUVEAU glTF au nom distinct, le catalogue pointant dessus, ce qui reste réversible mais exige la source. À rouvrir quand `holdings/` répond.
- **Mars, couche CTX de 5 m** (Murray Lab, 5,7 téraoctets, domaine public) : aucune couche de tuiles Trek n'a été trouvée ; l'intégrer demanderait de CUIRE des régions et de les héberger (publication, donc GO), ce qui n'est pas un ajout d'une fiche. Candidat, pas un manque de ce lot. **SUPERSEDED 2026-12-04 : quatre régions cuites par GAL-REGIONAL-EXPLORATION-001 (voir § plus bas).**
- **Imagerie régionale complémentaire** (autres sites d'Apollo en LROC NAC, sur le modèle d'Apollo 11) : chaque site se cuit (`imagery:bake`), se téléverse sur le service de données et passe un préflight : publication, donc GO propriétaire, non engagée. **SUPERSEDED 2026-12-04 : cinq sites cuits et publication préparée par GAL-REGIONAL-EXPLORATION-001 (voir § plus bas), toujours non publiés.**
- **Mimas** (DLR) : licence inchangée, aucune information nouvelle, non rouvert. **Io, Téthys, Rhéa, Japet** : pyramide Trek non plus fine que la texture livrée, inchangés.

**Qualification (Chromium réel, vrai GPU, PC ; pas un téléphone).** `e2e/surfaceImagery.spec.ts` « paints ganymede from its tile set record alone » vert (Callisto aussi). Parcours `scripts/measure-surface-continuity.mjs --body ganymede --place Tros` (descente, déplacement près du sol, remontée), tuiles réelles de Trek, comparé au même parcours sur Callisto (Valhalla), même famille de mosaïque : Ganymède 26 tuiles posées à la descente et 29 à la fin, 0 requête en échec, trou moyen de la descente 47,0 % pendant 13,6 s (Callisto 39,1 % pendant 15,9 s : l'ordre de grandeur est le même, ce trou est le temps de chargement avant que la couverture fine arrive, la texture de base reste visible dessous), déplacement près du sol 3,2 % (Callisto 0 %), netteté 590 à 615 (Callisto 697 à 737). Sous un lien freiné à 1 500 Ko/s : 42 tuiles posées, 0 échec, trou de descente 49,1 % pendant 20,4 s. À 400 Ko/s le script a expiré sur ses propres attentes (pas une erreur du produit, non analysé plus loin). Va-et-vient `scripts/measure-surface-oscillation.mjs --body ganymede --mode far --cycles 3` (le rayon de Ganymède, 2 631,2 km, est ajouté à la table du script) : 0 requête en échec, 1 requête répétée par cycle, netteté retrouvée à 0,97, retour à une scène calme en 0,7 à 7,7 s. Chaque cycle redemande environ 107 tuiles parce que ce mode sort du moteur (au-delà de 7,2 rayons) : c'est la limite déjà connue de la rétention, inchangée, pas une régression.

**Poids.** Échantillon de 24 tuiles PNG de 256 px (réseau réel, 2026-12-04) : 22,9 Kio en moyenne au niveau 5 (médiane 24,3 Kio, maximum 36,6 Kio) et 34,5 Kio au niveau 4 ; une descente jusqu'au sol charge 26 à 42 tuiles, soit de l'ordre de 0,6 à 1 Mo, sans rien ajouter au démarrage ni au poids de nos origines. Le coût de décodage et de mémoire par tuile est celui de toute tuile de 256 px du moteur (aucun palier plus lourd).

**Limites.** Téléphone réel non vérifié ; qualification mémoire prolongée non faite ; les quatre langues ne portent rien de nouveau (le crédit est celui de Trek, déjà publié, et le titre du produit vient de la source) ; l'effet visuel est un gain d'échantillonnage de 2, pas un détail nouveau ; le comblement de lacunes à 20 km de la source n'est pas cartographié.

## Neuf régions d'imagerie à haute résolution : Apollo 12 à 17 (LROC NAC) et quatre régions de Mars (CTX) (GAL-REGIONAL-EXPLORATION-001, 2026-12-04)

**Ce qui est livré, et ce qui ne l'est PAS.** Neuf jeux régionaux cuits, leurs fiches, leurs manifestes, deux visites, un paquet de publication. **Publication (GO du propriétaire, 2026-12-04)** : les 43 164 tuiles (373 352 502 octets) ont été téléversées dans neuf répertoires hachés NOUVEAUX du volume `galaxy-data` et vérifiées sur l'origine réelle (200, `image/jpeg`, taille et SHA-256, CORS, cache immuable, témoin 404 par région) ; les 19 446 fichiers antérieurs de `assets/imagery/` sont inchangés (liste chemin et taille identique). La VM avait 88 Go libres (194 Go, 55 %). **Un défaut trouvé PAR cette vérification réelle** : l'appelant de production de `check-production.mjs` (`bakedTilesets`) ne recopiait que `bbox` et `levels` de la région, pas `probes` ; Apollo 14 et 16 étaient donc sondées à la tuile du centre, absente (HTTP 404, 123 contrôles sains sur 125). Le test d'alors passait `region` entier à `bakedTileProbes` et masquait le défaut ; corrigé, et un test passe maintenant par `bakedTilesets` (falsifié : 1 échec sans le correctif ; 125 sur 125 avec). La fusion de la PR active les fiches. Ordre : téléversement, vérification de l'origine, fusion (`scripts/pending-publication/regional-exploration-001/PUBLICATION.md`).

**Les jeux.** Lune, LROC NAC 5 m (mosaïques contrôlées du PDS, domaine public, crédit NASA/GSFC/Arizona State University) : Apollo 12, 14, 15, 16, 17, par la même chaîne PDS3 que la NAC d'Apollo 11 (`readRegionSource`, `bakeRegion`), Apollo 11 non touchée. Mars, mosaïque CTX du Murray Lab V01 (usage libre de la V01 pour tout usage, crédit « NASA/JPL/MSSS/The Murray Lab » exigé, `license: other`, `rights: notice`) : Jezero, Gale, Olympus Mons, Melas Chasma. Jamais la mosaïque mondiale de 5,7 To : une FENÊTRE d'un seul quad (zip de 1,8 à 1,9 Go, lu en flux par `scripts/ctx-zip.mjs` sans extraction, fenêtre alignée sur la grille du niveau 10), cuite en niveaux 9 à 13 (Mars) ou 9 à 12 (Lune). Les fiches sont DÉRIVÉES de la recette (`scripts/imagery-tile-targets.json`, bloc `fiche`) et du manifeste par `scripts/generate-regional-fiches.mjs` (`--check` ; `src/config/regionalSources.test.ts` confronte la fiche livrée à celle que la recette produit).

**Résolution mesurée, source contre servi.** CTX natif 5 à 8 m par pixel selon les images (intervalle lu à la carte des raccords du quad, `scripts/ctx-seam-images.mjs`) ; pyramide cuite à 11 855 pixels par degré (5,0 m), servie au niveau 13 (11 651 pixels par degré, soit 98,3 % : `REGIONAL_SHORTFALL_TOLERANCE = 0,95`, `regionalServedLevel` dans `core/regionalImagery.ts`, la fiche peut déclarer UN niveau sous le niveau dérivé, jamais au-dessus). NAC : sources de 0,9 à 1,4 m par pixel, cuites à 5 m, servies au niveau 12 (96,05 %). Gain mesuré dans le navigateur au plus profond atteint : Lune 83 m par pixel (WAC, niveau 8) vers 5 m (16,6 fois) ; Mars 325 m par pixel (Viking, niveau 7, gardé par la fiche de base) vers 5 m (65 fois). La résolution de l'IMAGE n'est pas celle du RELIEF : sous les neuf régions le relief est celui de la grille existante (Lune : 83 m par échantillon à Rima Hadley et 1,3 km ailleurs, soit 17 à 260 fois plus grossier que l'image ; Mars : 326 m à Gale, Olympus et Melas, 2,6 km à Jezero). `scripts/measure-region-relief.mjs` recale image et relief (corrélation haut-passe, décalage nul en tous les cas mesurables : l'image n'est pas décalée), et dit « non mesurable » quand la grille est trop petite (Apollo 14).

**Raccords, trous, orientation.** Une tuile n'est écrite que si TOUS ses échantillons sont valides : les tuiles du bord et celles d'un trou de la source ne sont pas servies, le moteur montre alors la base (404 = repli, test e2e). Conséquence VISIBLE et dite : la base est en couleur traitée (Viking) et la CTX en gris, donc le passage de l'une à l'autre est un saut de teinte (`pair-gale`) ; l'appariement de ton (`scripts/region-tone-match.mjs`) donne une CONTINUITÉ de luminosité, pas un étalonnage radiométrique (corrélations basses ou négatives avec la base à éclairage différent, dites au manifeste) ; Apollo 14 est une bande étroite à trous. Les longitudes 0 à 360 du PDS sont ramenées dans ]-180, 180] (`normalizeLongitude`). Repères nommés vérifiés : `src/config/regionalLandmarks.test.ts` confronte le gazetteer de l'UAI aux tuiles cuites (Surveyor, Cone, St George, North Ray, Camelot, Jezero, Aeolis Mons, Hera Patera, Melas Mensa : la tuile du plus fin niveau qui contient le repère existe, la pyramide du repère n'a pas de trou ; falsifié : un décalage de 0,3 degré de longitude fait échouer 5 régions sur 9).

**Les dates.** Une image CTX ou NAC n'est JAMAIS présentée comme contemporaine de la date simulée : le bandeau dit l'intervalle des images (Lune : un jour de 2012 par site, Apollo 14 de juillet 2009 à juillet 2012 ; Mars : de 2006 à 2018 selon la région, 24 à 66 images par fenêtre) et « observed » ; les ombres sont celles du jour de l'image. Les fiches régionales ne déclarent pas `acquired.basis` : leur intervalle est DÉMONTRÉ image par image (garde de `imageryProvenance.test.ts`).

**Enveloppes d'images candidates (AC4).** Callisto, Dione, Pluton, Charon et Triton déclarent `acquired.basis: candidate-envelope` (bornes lues aux index PDS de Voyager, Galileo SSI et New Horizons, lots 64, 66, 67 et GAL-SURFACE-COVERAGE-002 pour Callisto) ; `effectiveResolution` reste réservée à Ganymède, seule à porter une preuve écrite de résolution variable (le test de Ganymède est adapté : liste qualifiée, pas unicité). Encelade n'y est PAS : sa fiche porte la phase orbitale de Cassini (2004-07-01 à 2017-09-15), une borne de mission et non une enveloppe d'images. Aucune date n'a changé sans preuve. Deux scénarios de `e2e/surfaceImagery.spec.ts` supposaient Callisto et Charon SANS nature déclarée (la première CI de branche les a rougis, run 47409644586) : ils disent maintenant l'enveloppe de candidates ; le cas « un mois nommé une fois » d'une période démontrée est tenu par le scénario d'Apollo 17.

**Sondes de production.** Une région n'a pas toujours la tuile de son centre aux niveaux extrêmes (Apollo 14 et 16 : mesuré) : `scripts/region-probes.mjs` choisit, parmi les tuiles ÉCRITES, celle dont le centre est le plus proche du centre de la région, au plus petit et au plus grand niveau écrits, et la consigne au manifeste (`region.probes`) ; `scripts/check-production.mjs` la lit (sans elle, l'ancien centre : Apollo 11 est cuite avant et inchangée). Un test (`regionProbes.test.ts`) confronte chaque manifeste à son inventaire.

**Accès.** Aucun nouveau mécanisme : les repères sont dans le gazetteer, donc dans la recherche et le permalien `?place=` ; deux visites en données seulement (`moon-apollo-sites`, `mars-ctx-regions`, quatre langues, `diveTo` vers des noms du gazetteer, légendes qui disent résolution source contre servie, intervalle, absence d'engins dessinés, relief plus grossier). Moteur : aucun moteur parallèle, `PlanetarySurfaceEngine` seul (continuité, transitions, rétention et repli inchangés).

**Qualification (Chromium réel, vrai GPU, PC ; PAS un téléphone).** `scripts/measure-region-journey.mjs` sert les VRAIS octets cuits à l'adresse de production par interception (rien de publié) et laisse la base venir de Trek : approche en 14 crans, glissement, remontée jusqu'à la disparition du bandeau, redescente, changement de cible rapide. Les neuf régions : niveau final 12 (Lune) ou 13 (Mars), tous les carreaux voulus posés (mesure finale 350/350 à 512/512 pour la Lune, 437/444 à 466/472 pour Mars), 60 images par seconde (minimum 59,4), tas JS au plus 69 Mio, démarrage 2,6 à 3,2 s ; poids de région téléchargé par parcours de 1,3 à 7,9 Mio (109 à 795 requêtes, 0 à 10 réponses 404 par région, ce sont les bords). Remontée : le bandeau disparaît en 6 à 7 crans (sept régions ; Apollo 12 et 14 ont été mesurées avec l'ordre précédent du banc, non comparable), 0 requête de région ensuite. Réseau dégradé (800 kbit/s, 250 ms par tuile) : mêmes niveaux atteints (Apollo 15 et Gale), 60 images par seconde. Mobile émulé (Pixel 7, processeur ralenti 4 fois, 40 crans) : Olympus atteint le niveau 13 avec 49 carreaux (profil mobile borné), Apollo 17 s'arrête au niveau 10 (21 m par pixel) dans les 40 crans, 57,6 images par seconde au minimum ; ce n'est pas un chiffre de téléphone (GPU du PC). Garde de rétention non démontrée ici : Playwright coupe le cache HTTP quand il intercepte, donc la redescente redemande ses tuiles (73 à 313 requêtes) ; en production l'en-tête est `immutable`. Comparaisons avant/après (même pose, même date, service sans tuile contre service sain) : `reports/region-journey/pair-{gale,jezero,olympus,melas}.png` (hors dépôt), dates choisies où le site est éclairé (balayage `--scan`). Tests e2e : `e2e/regionalExploration{Moon,Mars}.spec.ts` (banc `e2e/regionalRegion.ts`, générique : tout est lu de la fiche et de l'inventaire) : Apollo 17 et Gale servis puis base reprise, Apollo 15 et Melas Mensa en 404, Apollo 12 en 503, la NAC ou la CTX jamais annoncée, un échec retenu (au plus 3 demandes par tuile) ; 5 verts en local. Gardes falsifiées : tolérance 1 au lieu de 0,95 (3 échecs), lecture de colonne décalée d'un pixel dans `ctx-zip` (2 échecs), repère décalé (5 échecs).

**Poids et publication.** 9 régions, 43 164 objets, 373 352 502 octets (356 Mio) : Apollo 12 11,1 Mo, 14 5,8, 15 35,4, 16 8,4, 17 18,1 ; Jezero 31,0, Gale 23,3, Olympus 124,5, Melas 115,8 (fenêtre élargie à 3,2 degrés pour couvrir Melas Mensa). Un seul paquet additif (`scripts/regional-publication-bundle.mjs`, `bundle.json`, `--check`, `--local` relit les 43 164 octets contre les SHA-256, `--origin` vérifie l'origine, `--tar` fabrique l'archive relative), répertoires hachés immuables, rien remplacé ni supprimé, retour arrière = revert de la PR. Rien ne change au démarrage (marge `worst-case-all` 51 318 o pour 51 569 o avant : le code ajouté est dans le moteur de surface déjà chargé à la demande).

**Limites, dites.** Téléphone réel et mémoire prolongée NON vérifiés ; l'origine de production n'a servi aucun de ces octets (preuve par interception) ; aucun véhicule, équipement ni trace n'est dessiné (les sources ne les montrent pas à 5 m) ; la NAC à pleine résolution (0,5 à 1,5 m) et les autres régions de Mars ne sont pas intégrées (pas de GO, poids) ; le tas JS mesuré n'est pas la VRAM ; la comparaison avant/après de Jezero est sombre (éclairage à 12 h UTC, aucune heure du jour n'est brillante pour ce site dans le balayage) ; Apollo 16 écrête le très clair (0,16 % des échantillons), Apollo 14 a 1 % de zéros.

## Les missions se visitent : événements de mission, approche d'un engin, trois visites (GAL-MISSION-EXPLORATION-002, 2026-12-05)

**Deux étapes de plus dans le vocabulaire des visites** (`src/registry/schema/tour.ts`, moteur `core/tourEngine.ts`).
`jumpToMissionEvent {craft, event, body?, occurrence?, pj?}` NOMME un événement des cinq relevés dérivés d'Horizons (survols, mises en
orbite, contacts, périhélies, périjoves) ; la visite n'en recopie jamais la date. Le module pur `core/missionEvents.ts` construit l'index
(trié par instant, rang par sonde, nature et corps ; un contact porte `sceneAt`, pas `at`) et le résout : `ok`, `absent` ou
`ambiguous`, jamais « le plus proche ». Le greffon de `vite.config.ts` (`virtual:mission-events`) lit les relevés de `src/seo/` au build
(le dossier reste hors du bundle) ; le lecteur importe l'index à la première étape de ce genre (morceau `_virtual_mission-events`, hors
démarrage). Règles du schéma : un corps pour un survol, une mise en orbite et un contact, aucun pour un périhélie et un périjove, `pj`
seulement pour un périjove, vitesse 1:1 posée avant un saut. Le moteur applique la date, attend qu'elle soit posée et VÉRIFIE que la scène
la porte (tolérance `MISSION_DATE_TOLERANCE_MS`) ; sinon la visite s'arrête SUR l'étape : la carte dit pourquoi (`tours.event.*`), reste
ouverte, annonce par `aria-live`, et sa fermeture rend le contexte. `approachCraft {craft}` (Éducatif refusé par le schéma : il faut
`setMode explo` avant) passe par la commande « Approcher » de la fiche (`startApproach` de `MainSolarSystemApp`, UNE route vers
`CraftPresenceController`, jeton `createStaleGuard`) et attend un état terminal borné de la présence ; une issue sans modèle affiché est
DITE dans la carte (`tours.craft.notShown`), jamais une légende qui décrit un modèle absent. Une demande tardive d'une visite fermée ne
reprend ni la caméra ni l'horloge. Chaque approche est suivie d'une légende qui dit « échelle de présentation » et « orientation
illustrative » dans les quatre langues (garde `config/missionTours.test.ts`).

**Les visites** : `rosetta-67p` (Lutetia ; arrivée du 6 août 2014, date de l'ESA, SANS heure, scène à 12:00 UTC et dit ; mise en orbite
calculée du 10 septembre ; largage de Philae à 08:35 UTC avec l'impulsion de la trajectoire à moins d'une minute et 22,6 km relus dans le
binaire ; contact final de l'ORBITEUR, pas de Philae), `parker-venus-sun` (premier et dernier survol de Vénus, 1er et 22e périhélie,
chaque survol suivi d'un périhélie plus proche, angles du Soleil calculés), `exomars-tgo-mars` (l'instant calculé tombe dans la
combustion de 13:05 à 15:24 GMT de l'ESA, avant sa fin), `juno-jupiter` enrichie (sauts par événement, PJ73 = minimum de distance au
centre de toute la liste). Philae et Schiaparelli n'ont NI trajectoire NI modèle : jamais cibles, la fiche de Rosetta ne porte qu'une
pièce étiquetée « Lander (Philae) ». Faits de l'ESA relus sur ses pages le 2026-12-04 (arrivée, déploiement, atterrissage confirmé à
16:03 GMT, 28 min 20 s de délai de signal ; combustion de TGO et largage de Schiaparelli, page du 19 octobre 2016) ; les heures de
l'ESA sur le largage sont des heures PRÉVUES (page de la science), le communiqué donne la confirmation à Terre.

**Le premier niveau écrit d'une région cuite** (`RegionalSource.firstLevel`, `core/regionalImagery.servedByRegion`). Cause du 404 de Gale :
la fiche annonçait `minLevel` 8 (niveau suivant la base) et le manifeste n'écrit que 9 à 13 ; une tuile du niveau 8 entièrement dans
l'emprise était demandée et n'existait pas. `minLevel` des fiches cuites est désormais le premier niveau de `region.levels` du manifeste
(`scripts/generate-regional-fiches.mjs`, le champ a quitté la recette ; Apollo 11, fiche à la main : 9 devient 11) et le moteur ne sert la
région qu'à partir de ce niveau (dessous : la base, aucune requête). Identité des ressources inchangée (même répertoire haché, mêmes
tuiles). Gardes : `imageryManifest.test.ts` (fiche = niveaux écrits, contigus), `regionalImagery.test.ts` (falsifiée), e2e Gale qui exige
des niveaux d'au moins `minLevel`.

**La remontée jugée à l'arrêt** (`e2e/regionalRegion.ts::ascendSettled`, verdict pur `e2e/ascentJudge.ts` testé par
`config/e2eRegionalAscent.test.ts`). L'ancien sondage jugeait le bandeau après chaque cran sans attendre la scène ; sur processeur lent il
pouvait ne jamais voir l'état de la base (run 47427079117, Gale, 300 s puis réussite au réessai). L'hypothèse n'est PAS prouvée sur ce run ;
la remontée ne dépend plus d'elle : un cran, l'arrêt de la scène, la lecture. Verdict : la base a repris, la région n'est plus annoncée
ensuite, aucune requête régionale après la reprise. Appliquée à Gale, Apollo 17 et Apollo 11.

**Un défaut produit trouvé par la suite complète** : avec 17 visites la liste de l'aide dépasse une fenêtre de 720 px et les trois
dernières étaient inatteignables (`.stour-picker` sans défilement) ; `max-height` et `overflow-y` à partir de 641 px (un second
défilement imbriqué interceptait les clics à 390 px, mesuré).

**Mesures et limites.** Marge `worst-case-all` : 51 318 puis 45 728 o (plancher 30 Kio) ; le lecteur et le moteur portent le coût, les trois
fiches sont des morceaux à la demande. Durées e2e rafraîchies du run 47433036655 (`regionalExploration` Mars 111 s, Lune 165 s) ; le
spec `tourMissionEvents` est ESTIMÉ à 90 s (mesuré 15 s local). Non vérifié : téléphone réel, textes fr/es/pt-BR relus sur captures
(débordement à 390 px mesuré sur les premières légendes des quatre visites en quatre langues), qualification mémoire prolongée.

## L'extension des visites de mission (GAL-MISSION-COVERAGE-003, 2026-12-05)

Données seules : aucun moteur, aucun schéma, aucune clé de dictionnaire touchés. Quatre visites existantes (Cassini, OSIRIS-REx, New Horizons,
Voyager 2) NOMMENT leurs événements (`jumpToMissionEvent`) au lieu de dater : même instant, test qui interdit une date écrite à moins de
`MISSION_DATE_TOLERANCE_MS` d'un événement des relevés ; une approche (`approachCraft`) suivie de la légende « échelle de présentation, orientation
illustrative » a été ajoutée à chacune. Les dates racontées qui ne sont pas un événement (Huygens, les instants avant et après le plus près de
New Horizons) restent des dates. Cinq visites neuves : Voyager 1 (modèle Voyager, un seul pour les deux sondes), Solar Orbiter, BepiColombo,
JUICE, Hayabusa2 (aucun modèle publié : ni approche ni inspection, la légende finale le dit, `missionTours.test.ts` le garde).

Provenance, lue dans les relevés (`src/seo/*.json`, lus le 2026-11-13) : un événement postérieur à cette date est dit « Prédit, pas observé » ; un
événement antérieur mais non confronté à un compte rendu de l'agence (deuxième survol de la Terre par JUICE) est dit « calculé, non confirmé ici ».
Aucune mise en orbite n'est montrée pour BepiColombo (Mercure) ni JUICE (Jupiter) : le relevé n'en porte pas. Hayabusa2 : le relevé exclut la
rencontre de Ryugu (« unresolved »), la visite ne date ni l'arrivée ni le prélèvement. Les légendes sont GÉNÉRÉES par un script jetable à partir
des relevés (nombres, instants), puis confrontées aux mêmes fichiers par les tests ; le rayon de Mercure cité est celui du catalogue (2 439,7 km).

Mesures : e2e `tourExpeditions` + `tourPlayer` (46 tests) verts en local ; marge `worst-case-all` 45 024 o (la fiche de visite la plus lourde
fixe la ligne `tour-link`). Durées e2e rafraîchies du run 47461576948, 14 shards conservés, aucun spec e2e ajouté. NON vérifié : téléphone réel,
textes fr/es/pt-BR relus sur captures, rendu des approches (Cassini, OSIRIS-REx, New Horizons, Voyager) sur vrai GPU et en rendu logiciel.

## La navigation et les visites en immersion (GAL-IMMERSIVE-EXPLORATION-003, 2026-12-05)

Ce que la VR de Galaxy permet, ce qu'elle ne permet pas, et comment cela a été qualifié. **Rien n'a été vu dans un casque ni tenu avec une manette réelle** : la qualification est faite en WebXR ÉMULÉ (IWER, paquet npm `iwer`, qui n'est PAS une dépendance du dépôt), sur un poste. Elle prouve le câblage, pas le confort ni la latence d'un appareil.

### Ce qui existait, vérifié dans le code
La téléportation en Explo existe : elle est dans `ui/webxr.ts` (le commentaire de `ui/webxrSelection.ts` qui citait une fonction `teleportToBody` était périmé, corrigé). Elle avait trois défauts : un saut sec sans transition, aucune borne d'approche (un cadrage de donnée trop serré posait le visiteur sous la surface), et surtout une impasse : **en Explo les tailles sont vraies, Mars fait 0,0008 unité de rayon vu du Soleil, donc il ne se vise pas au rayon** ; sans autre commande, un visiteur en VR ne pouvait rejoindre aucun corps lointain. L'entrée en session le plaçait à l'origine de la scène (le Soleil en Explo), pas devant le corps suivi au bureau.

### Ce qui est livré
- **Maths pures** `core/xrTeleport.ts` (testées, falsifiées) : `arrivalDistance` / `planTeleport` (distance de cadrage du corps, jamais sous `MIN_APPROACH_RADII` = 1,5 rayon), `fadeOpacity` (`FADE_DURATION_S` = 0,28 s), `TeleportHistory` (8 crans). `core/xrPanelText.ts` coupe un texte pour le panneau.
- **Déplacement discret seulement** : le joueur saute, jamais de mouvement continu imposé, jamais de prise de contrôle de l'orientation de la tête. Un fondu noir court (`ui/webxrComfort.ts`, sphère à face arrière autour de la tête) masque le saut, qui a lieu AU PLUS NOIR ; la position du corps est lue à cet instant (à grande vitesse du temps elle a bougé pendant le fondu). Un ordre reçu pendant un fondu passe ensuite (le dernier gagne).
- **Menu des destinations** (`ui/webxrMenu.ts`) : étoile, planètes et Lune, tirés du catalogue (jamais recopiés), ouvert et fermé par la PRISE de la main gauche, pointé au rayon, gâchette = `planetNav.selectBody` puis saut. C'est l'équivalent de la palette de corps : aucune taille minimale, aucun mandataire, l'invariant de réalisme d'Explo est intact. Phrases `webxr.*` dans `dict-card-*` (4 langues, hors démarrage).
- **Retour** : la prise de la main droite revient d'un cran (historique des positions quittées). **Entrée en session** : le joueur arrive devant le corps que le bureau suivait, sans fondu ni historique.
- **Visites en immersion** : le lecteur (`ui/tourPlayer`, DOM, invisible dans un casque) publie sa vue par `ui/xrTourBridge` (objet sans dépendance, partagé avec `ui/webxr`) ; la légende devient un panneau posé devant le visiteur au changement de légende (ancré au monde, pas à la tête), la GÂCHETTE GAUCHE est « suivant » quand la visite attend un geste (sinon c'est une sélection), la PRISE GAUCHE ferme la visite. `flyTo` en immersion est un saut discret devant le corps (le vol de caméra n'existe pas en stéréo ; `isFlying` n'attend plus la caméra). Le vocabulaire fermé des visites n'a reçu AUCUNE étape.
- **Engins : NON proposés en immersion, dit.** `approachCraft` (pilote la caméra de bureau, sans effet en stéréo) et `inspectCraft` (vue DOM, sans fin possible dans un casque) sont passés avec la phrase `webxr.tour.craftSkipped` sur le panneau ; la visite continue. Aucune compatibilité n'est annoncée pour ces interactions : elles n'ont pas été qualifiées en immersion. Réserve : une visite ne peut pas être LANCÉE depuis le casque (le sélecteur est du DOM) ; elle se lance avant l'entrée ou par `?tour=`.
- **Écran classique** : le bandeau de présence d'un engin et la carte de visite se recouvraient dès 1280 px (constat de GAL-MISSION-COVERAGE-003). `craftPresence.css` pose le bandeau AU-DESSUS de la carte pendant une visite (`:root[data-tour='on']`, hauteur publiée `--stour-clear`), à toute largeur ; `tourPlayer` republie cette hauteur au redimensionnement. Gardé par `e2e/tourMissionEvents.spec.ts` (rectangles à 1280, 1024 et 800 px).

### Les requêtes de Vénus en production : classées, rien à corriger
7 à 10 requêtes `net::ERR_ABORTED` vers `trek.nasa.gov` (mosaïque Magellan) pendant une descente. Mesure en production (Chromium, vrai GPU, zoom avant puis arrière) : 51 à 82 tuiles 200, **aucune réponse 4xx/5xx, aucune erreur console**, des annulations qui arrivent aussi au chargement et en zoom avant seul. C'est l'annulation normale du moteur de tuiles (`AbortController` quand une tuile n'est plus nécessaire). Ni indisponibilité distante ni défaut du moteur : aucun code modifié.

### Qualification (hors `verify`, hors CI)
`scripts/qualify-xr-emulated.mjs` (28 contrôles, vrai GPU et rendu logiciel) : entrée, menu, saut devant Mars à 9 rayons (plancher 1,5), retour, sortie XR pendant un fondu, visite (légende, gâchette gauche, vol Pluton puis Éris, prise gauche), entrée devant Jupiter, étape d'engin passée et dite. `scripts/measure-immersive-resources.mjs` : cycles entrée, saut, retour, sortie. **Trois grandeurs distinctes** : tas JavaScript (DevTools après ramasse-miettes), mémoire ESTIMÉE (textures et géométries atteintes par la scène, `window.perfProbe`) et octets DEMANDÉS à WebGL (registre du pilote). **La VRAM réelle n'est PAS mesurée** (Chromium ne l'expose pas). Sur 5 cycles : tas 22,5 Mo au départ, 27,9 après le premier (chargement des morceaux), 29,5 après le cinquième (+0,1 Mo par cycle) ; textures 70 et géométries 180 constantes ; registre du pilote 185,1 puis 187,6 Mo (+2,5 Mo une fois, puis +4 Ko par cycle). Entrée 35 à 48 ms, saut 300 à 460 ms (dont 280 ms de fondu), sortie 3 à 27 ms ; image 16,7 ms au rythme de l'émulateur, identique au bureau. Pièges : IWER refuse d'écraser le `navigator.xr` natif de Chromium sans `installRuntime({ forceInstall: true })` ; ses boutons s'appellent `trigger` et `squeeze` ; `page.waitForFunction` en `raf` plante la page en session émulée (`polling: 150`) ; la main d'un geste vient de `event.data.handedness` (l'événement `connected` passe avant l'écoute) ; la manette émulée vit dans l'espace de référence, un point monde lui vaut `monde - décalage du joueur`.

### Budget et CI
Le code VR reste derrière la détection `immersive-vr` (morceaux `webxr` et `xrTourBridge`, classés hors démarrage). Marge `worst-case-all` : 45 024 -> 37 953 o (plancher 30 720). Durées e2e actualisées depuis le run 47473294298 (126 fichiers, 331,4 min sur EPYC 7763) : plan à 14 shards 23,8 min au pire, 15 shards 22,2, 16 shards 21,7. Ce lot n'ajoute aucun fichier e2e (une assertion dans un test existant) : 14 shards conservés, aucun changement de coût.

### Limites
Aucun casque, aucune manette, aucune main réels ; le suivi des mains n'est pas lu ; confort, latence et rendu stéréo non vérifiés (l'émulation est mono) ; la VRAM n'est pas mesurée ; textes fr/es/pt-BR du panneau et du menu non relus sur capture dans un casque ; le banc final a passé 28 contrôles sur 28 au vrai GPU ET en rendu logiciel (SwiftShader, délais portés à 90 s), la mesure de ressources au vrai GPU seulement.

### Finalisation du lot (2026-12-05) : cycle de vie, annulations, lisibilité

- **Cycle de vie d'une session.** `ui/webxr` porte une identité de session (`sessionId`, incrémentée à l'entrée ET à la sortie) et une remise à zéro unique (`resetSessionState`) : intentions, fondu, historique, état « saut en attente », abonnements. Les écouteurs `squeezestart` sont retirés à la fin de la session (les objets `getController(i)` de three survivent d'une session à l'autre : sans retrait, chaque session ajoutait une action par geste). Les phrases différées se chargent UNE fois ; un chargement qui finit après la sortie ne crée aucun abonnement, un rejet est journalisé. Banc : quatre sessions successives, un geste = une action (falsifié : sans le retrait, 2, 4, 6, 8 actions).
- **Intégrité de l'historique.** Un retour n'est accepté que s'il y a une place (`TeleportHistory.peek`) ET si aucun fondu n'est en cours ; le dépilage a lieu au plus noir, comme l'empilage. Trois retours à 30 ms : un seul accepté.
- **Demandes de visite périmées.** `xrTourBridge` porte une identité de visite (`epoch`, changée à la fermeture ou au remplacement). Une demande de placement l'emporte ; si la visite est close ou remplacée avant le plus noir, le saut est jeté. L'état `settling` retient la légende : elle n'est montrée qu'APRÈS le saut appliqué (ordre mesuré par la trace de `?debug-xr`).
- **Ce que l'immersion reproduit ou non.** `distanceRadii` est reproduite (la demande porte les rayons). `from`, `side`, la plongée (`diveTo`) et un objet sans corps dans la scène (une sonde) NE le sont PAS : le joueur ne s'y rend pas, et le pied de la légende le dit dans la langue du visiteur (`webxr.tour.viewSkipped`, `diveSkipped`, `placeSkipped`, `craftSkipped`). `approachCraft` et `inspectCraft` restent non proposées en immersion.
- **Légendes complètes.** La troncature à huit lignes est supprimée : `paginateCaption` découpe en pages (capacité 12 lignes, plancher 3 lignes de texte), la gâchette gauche tourne les pages avant de passer à l'étape. Un test confronte toutes les légendes du catalogue dans les quatre langues au pied le plus lourd.
- **Ressources** (6 cycles, GPU réel) : tas JS 22,6 puis 28,8 à 29,7 Mo (plateau), textures 70 et géométries 180 constantes, octets demandés à WebGL +2,5 Mo au cycle 2 puis +0,004 Mo par cycle. La VRAM réelle n'est pas mesurée. Marge `worst-case-all` inchangée : 37 953 o.
