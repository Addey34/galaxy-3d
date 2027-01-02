# Galaxy : plateforme scientifique 3D, de la Terre à l'espace profond

**🌍 [Démo en ligne → galaxy.adrianguichard.dev](https://galaxy.adrianguichard.dev/)** · **[Que peut-on explorer, et par où commencer ?](https://galaxy.adrianguichard.dev/fr/explore/)**

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.22985614.svg)](https://doi.org/10.5281/zenodo.22985614)

Plateforme scientifique interactive en temps réel, développée en TypeScript avec Three.js : la Terre et ses phénomènes, le système solaire et ses missions, les surfaces, le voisinage des étoiles proches et les exoplanètes, avec des visites scénarisées et un laboratoire (tableau « Ce que Galaxy couvre aujourd'hui » plus bas). Le cœur reste le système solaire, en deux modes d'affichage : **Éducatif** (distances compressées en √, tout visible d'un coup) et **Exploration** (vraie échelle astronomique). Les positions viennent de fichiers NASA/JPL Horizons, d'astronomy-engine et d'éléments képlériens, chacune mesurée contre Horizons : méthode et précision sur [/methodology](https://galaxy.adrianguichard.dev/methodology/). Le mode Exploration est actif avec l'expérience « Voyage spatial » : suivi caméra, distances réelles, temps-lumière et marqueurs projetés.

## Ce que Galaxy couvre aujourd'hui

Galaxy est une plateforme scientifique interactive qui couvre plusieurs échelles, de la Terre au voisinage des étoiles proches, puis à l'espace profond (amas, nébuleuses, galaxies proches). Ce tableau dit où en est chaque famille. Aucun nombre n'y est recopié : les inventaires vivent dans le catalogue (`src/registry/`), dans la page [/sources](https://galaxy.adrianguichard.dev/sources/) générée au build et dans `pnpm inventory:gaps`, qui dérive les manques corps par corps.

| Famille | Ce qui est livré | Réserves dites |
| --- | --- | --- |
| Terre et phénomènes terrestres | Couches météo datées (nuages, précipitations, vent, température, pression, humidité, végétation, neige, banquise, feux), marées calculées pour la date de la scène, aurores prévues par la NOAA pour le moment présent, ombres du relief et des immeubles à l'heure de la scène, séismes USGS, événements EONET, boules de feu du CNEOS, ouragans et typhons de la NOAA, météorites du Muséum de Londres et cratères d'impact en option, relief et imagerie à l'approche | Les couches de modèle ne sont pas des mesures : chaque couche affiche sa source, sa date réelle et son statut |
| Système solaire et missions | Planètes, lunes, planètes naines et petits corps positionnés par NASA/JPL Horizons, sondes et trajectoires, objets interstellaires | Une sonde absente du registre PDS le dit au lieu de masquer le bloc ; la précision mesurée de chaque corps est sur [/methodology](https://galaxy.adrianguichard.dev/methodology/) |
| Surfaces et objets scientifiques | Imagerie streamée, relief mesuré, mesure du relief entre deux points (distance, profil d'altitude, pentes), régions à haute résolution, modèles de forme, noms de l'UAI, fiches sourcées | Tous les corps n'ont pas tout : le manque est écrit avec sa raison ; quand la source ne date pas ses images, le bandeau dit des bornes (phase de mission, images candidates), pas des dates d'observation |
| Journal de mission | Depuis la fiche d'un monde ou d'une sonde : les moments datés et les observations de ses missions, montrés dans la scène, avec retour au contexte de départ | Une sonde sans relevé le dit |
| Voisinage stellaire | Étoiles proches du catalogue HYG v4.4 en vue 3D, avec une visite guidée du voisinage | Le voisinage livré ne s'appuie pas sur Gaia : une version séparée par licence est préparée mais n'est pas active, et le volume stellaire à 100 pc n'est pas livré |
| Espace profond | Des objets du ciel profond (amas ouverts et globulaires, nébuleuses, Nuage de Magellan, galaxies jusqu'à l'amas de la Vierge) placés dans l'espace à quatre échelles (0,5 kpc, 15 kpc, 1 Mpc, 20 Mpc), à partir d'une distance PUBLIÉE par un article cité, avec son incertitude, sa nature et sa méthode ; les bras spiraux de la Voie lactée là où des étoiles ont été mesurées ; un parcours guidé du ciel à la longueur | Un objet sans distance publiée reste une direction ; la longueur affichée est la conversion d'un angle, jamais la forme ni la vraie taille ; aucune morphologie n'est inventée d'après une photographie ; Galaxy n'importe aucune donnée de Gaia dans cet espace : les distances viennent d'articles cités, et certains de ces articles s'appuient eux-mêmes sur Gaia (la méthode et la référence de chaque distance sont dites) |
| Exoplanètes | Systèmes de l'archive NASA Exoplanet Archive (instantané daté), zone habitable, rapports de périodes, transits et phases | Rien n'est dessiné d'après une image : ce sont des entrées de catalogue ; un rayon calculé n'est jamais dit mesuré |
| Visites scénarisées | Des visites de données (corps, missions, lunes, géantes de glace) qui pilotent caméra et temps, dans les quatre langues ; la liste est dans `src/registry/tours/order.json` | Les visites de mission sans modèle 3D ne proposent ni approche ni inspection |
| Laboratoire et activités | Des expériences interactives (gravité, échelles, orbites, lumière et éclipses, énergie stellaire et habitabilité, profils atmosphériques de Jupiter et de Titan, ciel d'un lieu, trajets vers une autre planète, passages devant le Soleil) et des activités pour la classe liées à une visite | Les textes en français, espagnol et portugais du Brésil n'ont pas tous été relus sur captures |
| Immersion (WebXR) | Navigation, menu des destinations, visites et vitesse du temps en session immersive, à la manette ou à la main | Qualifié seulement dans un casque ÉMULÉ ; casque, manettes, mains et confort réels non vérifiés |

Tout se trouve par la recherche (`/`) : corps, lieux, missions, survols, mais aussi les visites, les expériences du laboratoire et la vue du voisinage solaire.

## Aperçu

- Positions réelles : fichiers NASA/JPL Horizons embarqués (planètes, planètes naines, lunes, astéroïdes, comète de Halley et sondes), astronomy-engine et éléments képlériens ; la source et l'erreur mesurée de chaque corps sont publiées sur [/methodology](https://galaxy.adrianguichard.dev/methodology/)
- Time travel : naviguer librement dans le temps passé et futur ; l'écart des positions à JPL
  Horizons est mesuré de 9998 av. J.-C. à l'an 9999, et avant le 15 octobre 1582 la date s'affiche
  et se saisit dans le calendrier julien, celui des historiens
- Planètes multi-couches : surface PBR, nuages, atmosphère, lueurs nocturnes (shader GLSL)
- Halo lumineux rond autour du Soleil, des étoiles et des lumières de ville (qualité haute), chaque source déclarée avec sa propre intensité
- LOD automatique : résolution de texture adaptée à la distance caméra (1k → 8k)
- Pages d'éclipse 2024–2035 : l'application s'ouvre au maximum de chaque éclipse ; la Lune éclipsée est cuivrée, teinte mesurée sur des photographies NASA
- Modèles de forme scientifiques de Bennu, Éros, Itokawa, Ryugu et Ida, à leur vraie couleur de surface, en niveaux de détail chargés selon la distance, approchables à la vraie échelle en Exploration
- Imagerie de surface streamée à l'approche des corps qui ont une mosaïque, et relief mesuré sur ceux qui ont un modèle d'altitude publié : le sol est déplacé par les altitudes mesurées, et deux points se comparent (distance, profil, pentes) ; les jeux et leurs sources sont sur [/sources](https://galaxy.adrianguichard.dev/sources/)
- Objets interstellaires 1I/ʻOumuamua, 2I/Borisov et 3I/ATLAS sur leur vraie trajectoire hyperbolique (affichage en option)
- Missions spatiales positionnées par NASA/JPL Horizons (Voyager, New Horizons, Juno, Parker Solar Probe…, liste dans `src/config/spacecraft.ts`) ; en mode Éducatif, une sonde en orbite autour d'un corps est écartée de lui comme le sont ses lunes
- Événements terrestres en option : séismes du catalogue USGS et événements naturels rapportés par NASA EONET, ouragans, typhons et cyclones depuis 2000 avec leur route et leur vent mesuré (relevé de la NOAA livré avec l'application), boules de feu vues par les capteurs américains depuis 1988 (relevé du CNEOS livré avec l'application), météorites connues à la date de la scène (catalogue du Muséum de Londres), cratères d'impact prouvés de la Terre, dessinés à leur vraie taille de près, posés sur la Terre à la date de la scène ; un clic dans la liste emmène à l'événement ; chaque événement porte sa nature (mesure ou rapport), et un événement sans fin déclarée est dit « en cours »
- HUD Exploration avec cible suivie, distance UA/km, temps-lumière et labels de corps
- Responsive mobile avec qualité adaptative

Permaliens partageables, événements astronomiques, zoom optique et visite guidée au premier
démarrage complètent les contrôles de navigation, de temps et les deux modes d'échelle.

## Fonctionnalités d'exploration

- **Permalien** : rouvrir une sélection, un mode et une date depuis une URL.
- **Événements** : consulter les prochaines phases lunaires et éclipses.
- **Zoom optique** : ajuster le champ de vision en Exploration sans modifier la physique.
- **Visite guidée** : parcourir les commandes au clavier ou à la souris au premier démarrage.
- **Visites scénarisées** : des leçons qui pilotent la caméra et le temps, avec leurs légendes
  (éclipse, Galiléennes, ceinture de Kuiper, saisons, delta du Nil, rencontre de New Horizons avec
  Pluton, Valles Marineris et Olympus Mons ; la liste et l'ordre sont dans
  `src/registry/tours/order.json`). Chacune est un fichier de données : en ajouter une ne demande
  pas de programmer. Les dates à venir sont calculées, donc elles ne vieillissent pas ; une date
  passée (la rencontre de Pluton, le 14 juillet 2015) est celle d'un événement daté.
- **Noms de la surface** : à l'approche d'un corps, les formations que l'Union astronomique
  internationale a nommées apparaissent à leur place, avec leur type et leur diamètre. Rien n'est
  téléchargé tant qu'on n'approche pas.
- **Missions** : la fiche d'un corps dit quelles missions l'archive du Planetary Data System
  déclare pour lui, avec l'intervalle de chacune, et marque celles qui avaient commencé à la date
  de la scène. Une fin non déclarée est dite comme telle, jamais comme « en cours ».
- **Instruments** : la fiche d'une sonde dit ce que le même registre déclare qu'elle embarque, et
  les investigations où elle figure. Une sonde que l'archive ne connaît pas (Parker Solar Probe, le
  JWST) le dit au lieu de masquer le bloc.
- **Formations observées** : pour la Lune, Mars, Mercure et Vénus, la fiche dit quels instruments
  en orbite ont observé une formation nommée, combien de fois et de quand à quand, d'après les
  empreintes de l'Orbital Data Explorer. Les autres corps nommés disent que ce service ne les
  couvre pas.
- **Poussière de Mars** : de 2006 à 2021, le globe se voile à la date de la scène comme la réanalyse
  OpenMARS le dit, jour martien par jour martien ; hors de ces dates, la fiche le dit et rien n'est
  dessiné.
- **Pierres filmées** : la fiche de la Terre dessine le chemin que suivaient autour du Soleil des
  météorites dont la chute a été mesurée, avec la marge publiée du point le plus loin.
- **Une tempête de Mars vue du sol** : dans « Le ciel d'un lieu », deux jours côte à côte à l'endroit d'un rover,
  avec l'épaisseur de l'air qu'il a mesurée en photographiant le Soleil.
- **Volcans de Io** : ses 343 sources de chaleur sur son globe, avec la puissance et la température de chacune.
- **Éclairs d'impact** : la fiche de la Lune montre les cailloux vus frapper sa nuit depuis la Terre, et mène à trois
  cratères neufs, photographiés depuis l'orbite.
- **Devant le Soleil** : le laboratoire rejoue chaque passage de Mercure et de Vénus de 1600 à 2200 depuis le lieu de son
  choix, celui de la Terre vue de Mars, et refait la mesure de 1769 qui a donné la distance du Soleil.
- **Tsunamis et grands séismes** : la fiche de la Terre fait courir la vague de onze tsunamis, une heure par seconde, et
  chaque côte s'allume à l'heure où l'eau est arrivée ; plus tous les tsunamis connus et les grands séismes.
- **La ceinture d'astéroïdes et ses trous** : 76 003 astéroïdes à leur place autour du Soleil ; rangés par distance moyenne, ils laissent voir les vides creusés par Jupiter, puis le triangle des Hilda et les deux essaims de Troyens, et douze ans qui passent.
- **Le nord en haut** : en approchant d'un sol, l'image se redresse comme une carte ; de loin, on voit toujours chaque monde pencher sur son orbite.
- **Les forêts qui disparaissent, et pourquoi** : les arbres perdus depuis 2001, une couleur par cause (champs, feu, coupe de bois, petits champs, mines et villes, nature), sept endroits racontés, et ce que le pays touché a perdu chaque année.
- **Le trou dans la couche d'ozone** : l'ozone au-dessus du pôle Sud, année par année depuis 1979, le plus grand trou jamais vu, celui qui s'est coupé en deux, et pourquoi il finira par se refermer.
- **La foule autour de la Terre** : tout ce qui est en orbite, mois par mois depuis Spoutnik, l'anneau géostationnaire, et les trois grandes casses (2007, 2009, 2021) dont on suit les morceaux.
- **Les lumières de la nuit depuis 1992** : onze cartes, ce qui s'est allumé et ce qui s'est éteint (la Chine, l'Inde, la Syrie, l'Ukraine, la France), et la lumière du pays qu'on touche.
- **La Grande Tache rouge rétrécit** : trois Terres y tenaient au XIXe siècle, une seule aujourd'hui ; on le voit sur les cartes de Hubble de 2015, 2020 et 2025.
- **Vider les océans** : baissez la mer jusqu'au fond des fosses, et voyez apparaître les montagnes et les vallées qu'elle cache.
- **Une goutte de pluie jusqu'à la mer** : touchez une terre, et suivez l'eau de ruisseau en fleuve jusqu'à l'océan où elle finit.
- **La Terre se remplit** : un point par million de personnes, d'il y a 12 000 ans à aujourd'hui, et combien vivaient à moins de 100 km de l'endroit touché.
- **Les grands voyageurs** : dix animaux suivis par une balise, de la mouette de Sabine au zèbre, chacun sur son vrai chemin, jour par jour.
- **Plus lourd ici, plus léger là** : la carte des endroits où la Lune et Mars attirent plus fort, et ce que marquerait la balance à l'endroit touché.
- **Une bouteille à la mer** : on touche la mer, 200 bouteilles partent de là et dérivent comme les vraies bouées de la NOAA ; on voit où elles s'échouent, et après combien de temps.
- **Le pôle Nord qui se promène** : le chemin du pôle magnétique depuis 1590, et la boussole de n'importe quel endroit du globe, année par année depuis 1900.
- **La banquise depuis 1979** : la glace de mer mois par mois, aux deux pôles, avec le bord qu'elle avait en 1979 et les années qui défilent.
- **La Terre se réchauffe** : de combien chaque endroit a été plus chaud ou plus froid que d'habitude, année par année depuis 1880 ; toucher
  le globe donne l'histoire de l'endroit.
- **Le chaud et le froid de la Lune** : la température du sol mesurée par la sonde LRO, à l'heure de la scène, sur tout le globe ; toucher la
  Lune donne celle de l'endroit, et sa journée de minuit à minuit.
- **Tourbillons de poussière de Mars** : la fiche de Mars montre ceux vus depuis l'orbite, saison par saison, le vent qui les pousse, et cinq
  d'entre eux de côté, à leur vraie hauteur, jusqu'au géant de 20 km.
- **D'où partent les fusées** : la fiche de la Terre montre toutes les bases de lancement depuis 1957, année par année, de Baïkonour à
  Kourou, avec le premier départ réussi de chacune et l'élan que son sol donne à une fusée.
- **Niveau de la mer** : la fiche de la Terre fait descendre la mer de 130 m ou monter de 70 m ; on voit la Manche à sec, l'Asie et
  l'Alaska se toucher, la Floride disparaître, et 800 000 ans de mer qui monte et qui descend.
- **Grandes éruptions** : la fiche de la Terre montre onze éruptions, du Vésuve à Hunga Tonga, avec leur cendre dessinée à sa vraie
  hauteur à côté de l'Everest, et tous les volcans de la ceinture de feu du Pacifique.
- **Foudre** : la fiche de la Terre montre où tombent les éclairs, sur l'année ou mois par mois, avec des étincelles au rythme
  réel de la planète ; celle de Jupiter montre d'où venaient les éclairs entendus par la sonde Juno.
- **Geysers des mondes glacés** : la fiche d'Encelade dresse un trait de lumière sur chacun des 100 geysers placés grâce à
  Cassini, plus vif quand la lune est loin de Saturne ; Triton montre ses deux panaches, Europe ses points d'interrogation.
- **Cratères neufs de Mars** : la fiche de Mars place les trous nés entre deux photos prises depuis l'orbite, avec leurs
  dates et leur largeur ; cinq se voient de près, dont celui du 24 décembre 2021.
- **La Terre d'autrefois** : la fiche de la Terre remonte 540 millions d'années, la Pangée comprise, suit une ville
  d'aujourd'hui d'un âge à l'autre, et dessine les bords des plaques avec leur vitesse.
- **Séismes** : les fiches de la Lune et de Mars montrent sur le globe les secousses dont le lieu est
  publié, les foyers profonds à leur profondeur, et l'erreur de l'instrument quand une photo l'a révélée.
- **Découverte** : la fiche dit ce que les sources primaires déclarent de la découverte d'un corps
  (table des satellites du JPL, Small-Body Database, fiches du NSSDCA), chaque affirmation avec sa
  source et sa date de lecture, et ce qu'on en savait à la date de la scène. Pour un corps qui a
  des lunes, la Terre exceptée, elle compte celles qu'on avait déjà vues à cette date : remonter en
  1609 n'en laisse aucune à Jupiter, 1611 en montre quatre ; la liste vient de la table du JPL, ou
  de la Small-Body Database pour un petit corps qu'elle ne couvre pas (Ida, Éris, Hauméa...).
  Elle dit aussi combien de noms de surface l'UAI avait rendus officiels à cette date, avec la
  prochaine adoption : une date d'adoption, que la fiche distingue d'une découverte, et les
  désignations lettrées de la Lune (« Copernicus A ») comptées à part. Et ce qu'on a cru voir
  sans le retrouver, quand une source primaire le raconte en texte : le satellite de Vénus signalé
  dès 1645, puis cherché en vain par une recherche publiée en 2009. Quand deux sources divergent, comme pour Pluton, les deux
  sont montrées.
- **Réglages d'affichage** : une surface en six sections. Un tableau par objet, groupé comme la
  recherche, avec trois colonnes (étiquette, objet, orbite) ; le champ d'astéroïdes et de
  comètes ; le rendu (luminosité, qualité, imagerie de surface) ; l'accessibilité et les unités ;
  la vue ; et les données hors ligne, qui disent ce que cet appareil détient déjà et le préparent
  sur demande. Au premier chargement : le Soleil, les huit planètes et la Lune nommés, les orbites des
  planètes, et les sondes comme les objets interstellaires en option. La trajectoire d'un objet
  interstellaire est la colonne « orbite » de sa ligne (une hyperbole ne se referme pas, et trois
  courbes ouvertes encombraient la vue d'ensemble).

## Stack

| Lib                                                          | Version | Rôle                                       |
| ------------------------------------------------------------ | ------- | ------------------------------------------ |
| [Three.js](https://threejs.org/)                             | 0.176   | Rendu WebGL 3D                             |
| [astronomy-engine](https://github.com/cosinekitty/astronomy) | 2.1.19  | Éphéméride : positions planétaires réelles |
| [@tweenjs/tween.js](https://github.com/tweenjs/tween.js/)    | 25.0    | Animations caméra fluides                  |
| [Vite](https://vitejs.dev/)                                  | 6.3     | Bundler + dev server                       |
| TypeScript                                                   | 6.0     | Typage strict                              |

## Installation

```bash
# Cloner le dépôt
git clone https://github.com/Addey34/galaxy-3d.git
cd galaxy-3d

# Installer les dépendances (pnpm recommandé)
pnpm install

# Lancer le serveur de développement
pnpm dev
```

Ouvrir [http://localhost:5173](http://localhost:5173) dans le navigateur.

## Commandes

```bash
pnpm dev        # Serveur de dev avec hot reload
pnpm build      # tsc --noEmit (vérification de types) puis build de production → dist/
pnpm preview    # Servir le build de production localement
pnpm typecheck  # tsc --noEmit seul : vérification stricte des types, sans build
pnpm test       # vitest run : tests unitaires des modules mathématiques purs
pnpm test:e2e   # playwright test : tests navigateur sur le port dédié 5273
pnpm ephemeris:generate # régénérer les vecteurs précis depuis NASA/JPL Horizons
pnpm textures:resize    # generate missing derived texture resolutions
pnpm format     # Formater les fichiers TypeScript/CSS avec Prettier
pnpm format:check # Vérifier le formatage sans réécrire
pnpm lint       # eslint . (flat config) ; pnpm lint:fix pour corriger
pnpm verify     # tsc --noEmit && eslint . && format:check && vitest run (gate local rapide)
pnpm verify:all # verify + build + test:e2e (validation exhaustive)
pnpm budget:startup # après un build : ce que le démarrage exécute de JavaScript, confronté à son plafond
pnpm budget:measure # le démarrage mesuré par famille dans un vrai navigateur (la méthode derrière les nombres)
```

## Textures

Les textures sont incluses dans le dépôt, sous `public/assets/textures/`, organisées par corps céleste :

```
public/assets/textures/
├── stars/
│   └── stars_surface_8k.jpg       (+ _4k, _2k, _1k)
├── sun/
│   └── sun_surface_4k.jpg         (+ _2k, _1k)
├── earth/
│   ├── earth_surface_8k.jpg       (+ _4k, _2k, _1k)
│   ├── earth_normal_map_8k.jpg
│   ├── earth_clouds_8k.jpg
│   ├── earth_spec_8k.jpg
│   └── earth_lights_8k.jpg        (lueurs nocturnes)
├── mars/
│   └── mars_surface_8k.jpg        (+ _4k, _2k, _1k)
├── venus/
│   ├── venus_surface_8k.jpg       (+ _4k, _2k, _1k)
│   └── venus_atmosphere_4k.jpg    (+ _2k, _1k)
├── saturn/
│   └── saturn_surface__opal_2025a_natural_1k.jpg   (une observation datée par fichier ; les anneaux sont calculés)
├── callisto/
│   └── callisto_surface_8k.jpg    (+ _4k, _2k, _1k)
└── …                              (un dossier par corps du catalogue)
```

Pattern de nom : `{corps}/{corps}_{couche}_{résolution}.jpg` (snake_case).
Le chemin est **dérivé de la clé du corps** (`src/config/catalog.ts` → `texturePath`) : aucun
chemin n'est écrit à la main dans le catalogue. Couches : `surface`, `clouds`, `atmosphere`,
`lights`, `normal_map`, `spec`, `ring`. Résolutions : `1k`, `2k`, `4k`, `8k` (la plus haute
selon le corps ; voir `src/config/engine.ts` pour les seuils de LOD).

**Jusqu'où un corps monte n'est pas un choix libre** : il livre les paliers que sa source
publiée porte réellement, et un palier ne se livre que s'il montre ce que le palier du
dessous ne montre pas. La règle est dans `src/core/textureLadder.ts`, le relevé mesuré dans
`src/config/textureLadder.json` (`pnpm textures:ladder`), et le contrat complet dans
`docs/ARCHITECTURE.md` § « L'échelle de résolutions d'une texture ». Un corps servi en 2k
n'est donc pas un corps négligé, c'est un corps dont la carte publiée s'arrête là.

## Fonctionnalités

### Modes d'affichage

| Mode                      | Distances                | Tailles        | Positions                               |
| ------------------------- | ------------------------ | -------------- | --------------------------------------- |
| **Éducatif** (`educ`)     | Compressées (`√AU × 35`) | Visuelles      | Angle réel, rayon visuellement comprimé |
| **Exploration** (`explo`) | Réelles (`AU × 35`)      | Physiques (km) | Vecteurs réels à l'échelle linéaire     |

Les lignes d'orbite sont disponibles dans les deux modes, pour tous les corps et après chaque
changement de date. Elles servent de repère global. Les deux modes utilisent le même vecteur
astronomique instantané ; seule la transformation d'échelle diffère.

Basculer avec les boutons **Éduc. / Explo.** dans l'interface. En Exploration, la caméra cible la Terre par défaut ; le HUD « Voyage spatial » affiche la cible, sa distance réelle et son temps-lumière. Les marqueurs projetés permettent de repérer les autres corps.

Le mode Exploration respecte strictement les rayons, distances et tailles angulaires physiques.
Un corps lointain peut donc être invisible à l'œil nu : les labels sont des instruments de
navigation, pas un agrandissement du rendu. Un éventuel zoom optique devra modifier le champ de
vision de la caméra, jamais l'échelle des objets.

### Contrôle du temps

- **Play / Pause** : figer la simulation
- **Curseur de vitesse** : bidirectionnel et exponentiel, centre = temps réel 1:1, chaque moitié
  allant jusqu'à une année de simulation par seconde réelle ; vers la gauche, le temps recule.
  (Cette ligne annonçait « Réel / 1h/s / 3h/s / 6h/s » jusqu'au 2026-09-30 : ces quatre vitesses
  discrètes n'existent plus, et le plafond réel est 1 461 fois plus grand que le dernier des
  quatre. Le nombre n'est pas recopié ici, il vit dans `src/ui/speedSlider.ts`.)
- **Champ date** : cliquer ou faire défiler la molette pour changer de jour
- **Champ heure** : idem pour naviguer heure par heure
- **Aujourd'hui** : revenir au présent
- Le point **LIVE** (vert) s'allume quand la simulation est à ±5 min du temps réel

### Navigation caméra

- **Clic + drag** : orbiter autour du point cible
- **Scroll** : zoom
- **Recherche de corps** : ouvrir la palette et choisir un objet pour voler vers lui. (Cette
  ligne disait « Boutons de planète » : la barre de navigation horizontale a été remplacée par
  cette palette, qui liste aussi les sondes et les objets interstellaires.)

### Couches visuelles (Terre)

1. **Surface** : `MeshStandardMaterial` PBR avec normal map et specular map
2. **Nuages** : sphère transparente légèrement plus grande (×1.01), rotation indépendante
3. **Lueurs nocturnes** : shader GLSL custom, les lumières de villes apparaissent uniquement côté nuit

## Architecture

```
src/
├── MainSolarSystemApp.ts     # Racine de composition : démarre l'app et les modules UI
├── SolarSystemApp.ts         # Façade : coordonne l'initialisation dans l'ordre
├── types.ts                  # Interfaces TypeScript partagées
│
├── core/
│   ├── EphemerisService.ts   # Wrapper astronomy-engine → positions en UA (prend des enums Body)
│   ├── frames.ts             # ⓟ Repères : équatorial J2000 → écliptique → Three.js
│   ├── kepler.ts             # ⓟ Éléments orbitaux → position écliptique (ellipse et hyperbole)
│   ├── twoBodyPropagation.ts # ⓟ Propagation d'un état (position + vitesse) sur sa conique
│   ├── SimulationClock.ts    # Horloge simulée avec time travel et vitesse variable
│   ├── ScaleService.ts       # Conversion UA → unités Three.js (modes educ/explo)
│   ├── eclipse.ts            # ⓟ Occultation et ombre portée (cuivrée derrière une atmosphère)
│   ├── overlayScale.ts       # ⓟ Échelle des couches 2D pendant la transition Éduc ↔ Explo
│   ├── labelSpace.ts         # ⓟ Place occupée commune à toutes les couches de libellés
│   ├── viewAngles.ts         # ⓟ Angles de caméra pour regarder une cible depuis une direction
│   └── OrbitalMechanics.ts   # Pilote les positions planétaires chaque frame
│   #  ⓟ = module pur sans état, testé unitairement (*.test.ts)
│
├── components/
│   ├── systems/
│   │   ├── AnimationSystem.ts  # Boucle requestAnimationFrame, frustum culling, LOD
│   │   ├── CameraSystem.ts     # OrbitControls + suivi de cible + tweens
│   │   ├── SceneSystem.ts      # Scène Three.js, renderer, hiérarchie des corps
│   │   ├── GlowPass.ts         # Halo lumineux (qualité haute) : sélection, flou par mips, composition
│   │   ├── glowSelection.ts    # Qui brille et combien : markGlowSource / markGlowOccluder
│   │   ├── LightingSystem.ts   # AmbientLight + PointLight solaire
│   │   └── TextureSystem.ts    # Cache singleton + LOD textures
│   └── celestial/
│       ├── CelestialObject.ts        # Une planète (meshes, couches, shader, LOD textures)
│       ├── CelestialObjectFactory.ts # Crée tous les corps depuis la config
│       └── Starfield.ts              # Skybox étoilée
│
├── config/
│   ├── bodies.ts      # CELESTIAL_CONFIG : dérivé du registre (code seul, plus de donnée)
│   ├── engine.ts      # Réglages moteur : rendu, perf/LOD, caméra, éclairage, shaders, textures
│   #  (imports via l'alias @/ → src/ ; ex. @/config/engine, @/core/frames)
│   ├── catalog.ts     # Itération/résolution du catalogue (forEachBody, flattenBodies)
│   └── layerConfig.ts # Géométries et matériaux Three.js
│
│   # Le catalogue lui-même est de la donnée : une fiche JSON par corps dans
│   # src/registry/entities/ (ordre dans order.json), reconstruit par src/registry/load.ts.
│
├── ui/
│   ├── planetNav.ts, modeSwitcher.ts # Navigation et modes
│   ├── playback.ts, timePanel.ts      # Lecture et voyage temporel
│   ├── exploHud.ts                    # HUD et labels « Voyage spatial »
│   ├── spacecraftOverlay.ts, interstellarOverlay.ts, smallBodyOverlay.ts
│   │                                  # Couches instrument 2D (sondes, 1I/2I/3I, petits corps)
│   ├── bodyInfo.ts                    # Fiche documentaire, crédit du modèle de forme inclus
│   └── loader.ts, fullscreen.ts       # Contrôles transverses
│
├── shaders/
│   └── NightLightsShader.ts  # GLSL vertex + fragment shader pour les lueurs nocturnes
│
└── utils/
    ├── Logger.ts      # Logs colorés (silencieux en production sauf erreurs)
    └── FPSCounter.ts  # Compteur FPS overlay
```

### Séquence de démarrage

```
index.html
  └── MainSolarSystemApp.ts (racine de composition async)
        ├── SolarSystemApp.init(progressCallback)
              ├── TextureSystem.preloadCriticalTextures()   0 → 40%
              ├── SceneSystem.init()                        45%
              ├── LightingSystem.setup()                    60%
              ├── CelestialObjectFactory.createAll()        75%
              ├── SceneSystem.setupCelestialBodies()        85%
              ├── CameraSystem.init()
              ├── EphemerisService + SimulationClock
              ├── OrbitalMechanics (hook onOrbitsChanged)
              ├── _recomputeOrbits()                        95%
        │     └── AnimationSystem.run()
        │                 → boucle infinie
        └── setup*Controls() + ExploHud
```

### Flux par frame

```
requestAnimationFrame
  ├── tweenGroup.update()              Animations caméra
  ├── OrbitalMechanics.update()
  │     ├── SimulationClock.syncToRealTime()
  │     └── EphemerisService → body.group.position  (positions Kepler)
  ├── Frustum culling (une passe pour tous les objets)
  ├── CelestialObject.update() × N
  │     ├── Rotation du mesh + nuages
  │     └── Shader uniforms (position du soleil)
  ├── CameraSystem.update()            Suivi de la planète cible
  ├── ExploHud.update()                HUD + labels projetés (si Explo)
  └── renderer.render(scene, camera)
```

### Système d'échelle

```
Mode Éducatif   : position = √(distanceAU) × 35   (compression visuelle)
Mode Exploration : position = distanceAU × 35      (vraie proportionnalité)

Pour un satellite parent-relative, le mode Éducatif applique en plus un facteur commun
au groupe de satellites afin de garder chaque lune hors du parent tout en conservant
l’ordre de distance réel. Le mode Exploration n’applique aucun facteur visuel.

Terre (1 AU) → 35 unités dans les deux modes (point de calibration commun)
```

### Conversion de coordonnées (EphemerisService)

```
astronomy-engine retourne des vecteurs en équatorial J2000 (UA)
         ↓
Rotation de l'obliquité J2000 ε = 84 381,448″ (IAU 1976, celle qui définit
l'écliptique des fichiers Horizons ; `OBLIQUITY_RAD` dans src/core/frames.ts)
         ↓
Écliptique (x, y, z) → Three.js, plan XZ = écliptique, +Y = nord écliptique
  ex = X
  ey =  Y × cos(ε) + Z × sin(ε)
  ez = -Y × sin(ε) + Z × cos(ε)   (≈ 0 pour les planètes)
  Three.X = ex,  Three.Y = ez,  Three.Z = -ey   (rotation propre, pas un miroir)
```

## Ajouter un corps céleste

Le catalogue est le registre `src/registry/entities/` (une fiche JSON par corps, ordre dans
`order.json`) : `src/registry/load.ts` en dérive le `CelestialConfig` que lit toute
l'application, et boutons de navigation, préchargement des textures, éphéméride et hiérarchie de
scène s'en dérivent automatiquement. La marche à suivre complète (fiche, formes déclarées, faits
sourcés, régénération des artefacts) vit dans [`CONTRIBUTING.md`](CONTRIBUTING.md) ; corps
d'épreuve livré : 16 Psyché, ajoutée sans toucher une ligne de TypeScript.

### Éphémérides précises Horizons

Les fichiers binaires de `public/assets/ephemerides/` contiennent des états JPL en écliptique
J2000 (positions en UA, vitesses en UA/jour), héliocentriques pour les planètes, les planètes
naines, les astéroïdes, la comète de Halley et les sondes, relatifs à leur corps parent pour les lunes (Charon et les petites lunes
de Pluton compris). Centre, pas et couverture de
chaque fichier sont déclarés dans `manifest.json` et publiés sur
[/sources](https://galaxy.adrianguichard.dev/sources/).

`HorizonsEphemerisService` choisit son interpolation selon ce que le pas résout : une cubique de
Hermite à partir de `MIN_SAMPLES_PER_ORBIT_FOR_HERMITE` échantillons par révolution, sinon les
deux états qui encadrent la date sont propagés le long de leur conique puis fondus, ce qui garde
les échantillons exacts comme ancres. Hors couverture, ou si une valeur échoue au test de
plausibilité, les planètes retombent sur astronomy-engine, les lunes et petits corps sur leurs
éléments képlériens, et une sonde n'est simplement pas dessinée. Le contrat complet est dans `docs/ARCHITECTURE.md` § « Position d'un corps ».

SpkKernel lit les kernels DAF/SPK en types 2 et 3 (Chebyshev), SpkWorkerEphemerisProvider convertit le J2000 equatorial en repere Galaxy, et SpkKernelWorkerClient deplace le chargement et le parsing hors du thread principal ; avec une URL configuree, le Worker lit d abord les tables DAF puis les segments requis par HTTP Range. L'application utilise les fichiers Horizons par défaut ; quand un noyau SPK est configuré, il passe AVANT eux.

Pour activer le chemin SPK optionnel, definir `VITE_SPK_KERNEL_URL` vers un kernel same-origin avant le demarrage Vite. Le provider Worker se charge en tache de fond, utilise les vitesses pour une extrapolation courte et revient a Horizons ou Kepler en cas de manque.

Le mode de publication du gros kernel SAT441 et sa vérification HTTP Range sont détaillés dans [`docs/SPK_DEPLOYMENT.md`](docs/SPK_DEPLOYMENT.md).

Pour actualiser les solutions orbitales après une mise à jour JPL :

```bash
pnpm ephemeris:generate
```

Le moteur depend du contrat PreciseEphemerisProvider : Horizons reste la source embarquee par defaut ; quand le SPK est configure, FallbackPreciseEphemerisProvider interroge d abord le provider Worker et retombe sur Horizons pour tout corps ou toute date qu il ne couvre pas encore.

## Configuration

Réglages moteur dans `src/config/engine.ts`, catalogue des corps dans `src/registry/entities/` (fiches JSON, assemblées par `src/registry/load.ts` en le `CelestialConfig` que `src/config/bodies.ts` expose) :

| Constante                                   | Fichier     | Rôle                                             |
| ------------------------------------------- | ----------- | ------------------------------------------------ |
| `APP_SETTINGS.performance.targetFPS`        | engine      | FPS cible (défaut 60)                            |
| `APP_SETTINGS.performance.textureQuality`   | engine      | Seuils de distance LOD par qualité               |
| `LIGHTING_SETTINGS`                         | engine      | Intensité lumière ambiante et solaire            |
| `SHADER_SETTINGS.nightLights`               | engine      | Intensité / seuil / douceur des lueurs nocturnes |
| `CAMERA_SETTINGS.defaultBodyDistance`       | engine      | Distance caméra fallback                         |
| `CELESTIAL_CONFIG.bodies[*].cameraDistance` | bodies      | Distance de visite par corps `{ educ, explo }`   |
| `MAX_SIMULATION_SCALE`                      | ui/speedSlider | Vitesse maximale du curseur : un an simulé par seconde réelle (`31 557 600`), sur un curseur exponentiel bidirectionnel dont le centre est le temps réel. Corrigé le 2026-09-26 : cette ligne annonçait une liste de vitesses discrètes `[1, 3600, 10800, 21600]`, SUPERSEDED depuis le 2026-09-23 |

## Dépendances de développement

- **TypeScript strict** (`tsconfig.json`) : Vite sert/compile le TS via esbuild (pas de vérification de types en dev) ; `pnpm typecheck` ou `pnpm build` (qui lance `tsc --noEmit`) valide réellement les types
- **Vitest** : tests unitaires des modules mathématiques purs (`src/**/*.test.ts`) ; `pnpm verify` = types + lint + formatage + tests
- **ESLint** : `eslint.config.js` (flat config, typescript-eslint recommended non-type-checked) ; `pnpm lint` / `pnpm lint:fix`, intégré à `pnpm verify`
- **Prettier** : règles dans `.prettierrc`, commandes `pnpm format` et `pnpm format:check` ; l'arbre entier est conforme
- **Playwright** : suite de scénarios navigateur dans `e2e/` (boot, navigation, i18n, accessibilité, WebXR, météo, etc. ; voir `pnpm exec playwright test --list` pour le compte à jour) ; le serveur Vite de test utilise le port réservé 5273
- Aucun seuil de couverture configuré

## Qualité et limites actuelles

- `pnpm verify` passe (types + lint + formatage + tests unitaires) ; voir `pnpm test` pour le compte à jour, ces chiffres évoluent trop souvent pour rester figés ici ;
- `pnpm build` passe : `three`, `astronomy-engine` et `tween` sont séparés du chunk applicatif. Les poids ne sont pas recopiés ici, ils sont MESURÉS par une garde : `pnpm budget:startup` imprime ce que le démarrage exécute de JavaScript, morceau par morceau, et le confronte à son plafond (corrigé le 2026-09-26 : cette ligne annonçait 107 kB gzippés pour 166, et 345 kB bruts pour 551 458 octets).
- Le mode Exploration est actif. Les vols caméra concurrents sont annulés et la cible suivie reste centrée, y compris à vitesse accélérée.
- `IS_MOBILE` reste figé pour les réglages créés à l'initialisation (anticrénelage, ombres, textures) ; seul le plafond de pixel ratio est recalculé au resize.
- `frame: 'parentRelative'` calcule `helio(corps) − helio(parent)`. La Lune, Io et Europe viennent d'Astronomy Engine, mesuré plus précis que leurs fichiers ; les autres satellites viennent des binaires NASA/JPL Horizons livrés (`relativeEphemeris.kind: 'horizonsParentRelative'`), avec un repli képlérien. Le noyau SPK SAT441 est un chemin OPTIONNEL (`VITE_SPK_KERNEL_URL`) qui prime sur ces binaires seulement quand il est configuré : cf. `docs/ARCHITECTURE.md` § « Position d'un corps ». Corrigé le 2026-09-28 : cette ligne présentait SAT441 comme la source des lunes saturniennes livrées.
- `.gitattributes` normalise les fichiers texte en LF ; `pnpm format:check` passe sur tout l'arbre.

## Direction de développement

En résumé : d'abord rendre le projet visible (déploiement public, CI, SEO) et instructif
(fiches d'information par corps, interface et contenu en quatre langues, transition animée
Éducatif→Exploration), ensuite
donner des raisons de revenir, enfin en faire une référence.

Les trois étapes sont livrées : permaliens, événements astronomiques, zoom optique FOV, visite
guidée, lunes majeures sur éphémérides réelles, mode hors-ligne (PWA ; les positions précises se
préparent à la demande, par le réglage « Utilisation hors ligne »), tours guidés scriptés,
missions spatiales, filtres de petits corps, mode capture, WebXR, une page indexable par corps
avec sa propre vignette de partage, une page par éclipse de 2024 à 2035, et les trois objets interstellaires connus (1I/ʻOumuamua,
2I/Borisov, 3I/ATLAS) sur leur vraie trajectoire hyperbolique. Ce qui reste demande du matériel ou un humain : confirmer le
vol libre WebXR sur un vrai casque, une passe lecteur d'écran (NVDA/VoiceOver) et une mesure FPS
sur GPU physique.

## Documentation technique

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) : frontières, cycle de vie et invariants
- [`docs/TESTING.md`](docs/TESTING.md) : stratégie et commandes de validation
- [docs/UNIVERSE_CATALOG.md](docs/UNIVERSE_CATALOG.md) - catalogue, assets et feuille de route de l'univers
- [`docs/PERMALINK_GALLERY.md`](docs/PERMALINK_GALLERY.md) : vues remarquables partageables par URL
- [`CONTRIBUTING.md`](CONTRIBUTING.md) : règles de contribution, ajout d'un corps, workflow de PR

## Contribuer

Voir [`CONTRIBUTING.md`](CONTRIBUTING.md), en particulier la marche à suivre pour ajouter un
corps céleste (catalogue + textures + vérification), le workflow de PR et les gabarits d'issues
(`.github/ISSUE_TEMPLATE/`).

## Déploiement

Le site public est servi sur [galaxy.adrianguichard.dev](https://galaxy.adrianguichard.dev/) par **Cloudflare Pages** (projet `galaxy-3d`, déploiement direct). Depuis le 2026-10-26 le site ne passe plus par Firebase Hosting : son quota gratuit de transfert avait coupé le site. Les textures et les modèles sont servis par un Worker Cloudflare (`galaxy-static`), les éphémérides par le service de données `galaxy-data` (voir `services/galaxy-data/README.md`). Chaque push sur `main` est vérifié par la CI GitHub (`pnpm verify`, audit des dépendances, build) puis déployé automatiquement sur Pages.

Le build émet, en plus du bundle, une page statique indexable par corps (`dist/jupiter/index.html`),
une page par éclipse solaire ou lunaire de 2024 à 2035 (`dist/eclipse/2026-08-12/index.html`, qui
ouvre l'application au pic de l'éclipse), les pages `/methodology` et `/sources` en anglais et en français, le sitemap complet et une vignette de partage par corps
(`dist/social/jupiter.jpg`, rendue depuis la texture déjà versionnée du corps). Tout cela est dérivé du catalogue et régénéré à chaque
build : rien n'est committé. Voir `docs/ARCHITECTURE.md` § « Pages d'atterrissage par corps ».

Le déploiement se fait par la CI. Pour le rejouer à la main, il faut les deux origines des gros fichiers :

```bash
VITE_ASSET_ORIGIN=https://galaxy-data.adrianguichard.dev \nVITE_STATIC_ORIGIN=https://galaxy-static.galaxy-3d.workers.dev pnpm build
node scripts/check-asset-origin.mjs
node scripts/prepare-pages.mjs
npx wrangler pages deploy dist-pages --project-name galaxy-3d --branch main
```

## Comment citer

Galaxy est archivé sur Zenodo et porte un identifiant pérenne. Le DOI ci-dessous est le **DOI de
concept** : il désigne l'œuvre et résout toujours vers la version la plus récente, de sorte qu'une
référence écrite aujourd'hui ne pourrira pas à la prochaine publication.

**[10.5281/zenodo.22985614](https://doi.org/10.5281/zenodo.22985614)**

> Guichard, A. (2026). Galaxy: 3D Solar System (version 0.10.0) [Software]. Zenodo.
> https://doi.org/10.5281/zenodo.22985614

Le DOI n'est écrit qu'à un seul endroit du dépôt, [`CITATION.cff`](CITATION.cff), que GitHub et la
plupart des gestionnaires de références lisent directement ; les pages
[/methodology](https://galaxy.adrianguichard.dev/methodology/) et
[/sources](https://galaxy.adrianguichard.dev/sources/) le LISENT au lieu de le répéter, et un test
(`src/config/citationMetadata.test.ts`) confronte la valeur ci-dessus à ce fichier. Le DOI de la
version 0.10.0 elle-même, si l'on veut désigner cet état précis plutôt que l'œuvre, est
[10.5281/zenodo.22985615](https://doi.org/10.5281/zenodo.22985615).

## Licence

Code sous **PolyForm Noncommercial License 1.0.0** : consultation, étude et usage
non commercial autorisés ; l'usage commercial est réservé à l'auteur. Voir
[`LICENSE.md`](LICENSE.md). Les textures, modèles de forme, éphémérides et données météo restent
soumis à leurs licences d'origine (notamment NASA, USGS, NOAA, JAXA, Solar System Scope en
CC BY 4.0, Open-Meteo en CC BY 4.0, ERA5 / Copernicus), de même que les événements
terrestres (catalogue USGS dans le domaine public des États-Unis, NASA EONET). Le détail
fait foi dans
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) et, corps par corps, sur
[/sources](https://galaxy.adrianguichard.dev/sources/).

## Catalogue de l'univers

Le catalogue (`src/registry/entities/`, fiche JSON par corps) couvre le Soleil, les planètes, leurs
principales lunes, des planètes naines, des astéroïdes et des comètes. La liste ne se recopie
pas ici : elle périmerait. Chaque corps a sa page (`/{corps}/`), et
[/sources](https://galaxy.adrianguichard.dev/sources/) donne, lu dans le dépôt au build, la
provenance de chaque texture et modèle, la source de position de chaque corps et son erreur
mesurée. Les textures suivent le schéma `public/assets/textures/{body}/{body}_{layer}_{quality}.jpg`
(snake_case, chemin dérivé de la clé du corps) ; le repli coloré reste disponible si un asset
manque au chargement. Les provenances sont tracées dans `src/registry/products/textures/`
(une fiche par couche).
Bennu, Éros, Itokawa, Ryugu et Ida portent leur vrai modèle de forme de mission, décimé pour le
web, à l'échelle de leur volume réel.
Les trois objets interstellaires (1I/ʻOumuamua, 2I/Borisov, 3I/ATLAS) sont traces en couche
instrument 2D, en Educatif comme en Exploration, sur leur trajectoire hyperbolique : elements
JPL Horizons a l'epoque de chaque solution (`pnpm ephemeris:interstellar`), positions verifiees
contre les vecteurs Horizons sur ±20 ans autour du perihelie.

La feuille de route complete distingue :

- les lunes et petits corps du Systeme solaire ;
- les ceintures, populations, missions et trajectoires artificielles ;
- les etoiles proches et les systemes exoplanetaires ;
- les nebuleuses, amas, galaxies et vues cosmologiques.

Les spheres naturelles utilisent les geometries Three.js et des couches texturees. Les modeles
GLB, les missions et le ciel profond attendent un contrat de referentiel, licence, LOD,
proprietaire GPU et fallback. Voir docs/UNIVERSE_CATALOG.md avant tout nouvel asset.

## Audit des textures

`pnpm textures:audit` verifie que chaque texture declaree dans le catalogue possede ses LOD sur disque et controle les dimensions/projections JPEG avec Sharp. Une resolution 8k generee par upscale n'est jamais consideree comme une source native : le catalogue est plafonne a la meilleure resolution reelle disponible.

Les avertissements de largeur non canonique sont conserves volontairement pour les sources historiques (par exemple Halley 3674 px et le bump lunaire 4000 px) ; ils signalent une approximation documentee, pas une texture manquante.
