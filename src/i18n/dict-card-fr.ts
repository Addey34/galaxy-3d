/** Les phrases des blocs hors démarrage, cf. `./dict-card-en.ts` (lot 52, piste C). */
import type { CardMessageKey } from './dict-card-en';

export const cardFr: Record<CardMessageKey, string> = {
  // ── Les taches du Soleil (lot 29, 2026-12-31) ──
  // ── L’intérieur des mondes (lot 35) ──
  'frontiers.centre': 'Le Soleil et toutes ses planètes',
  'frontiers.close': 'Fermer',
  'frontiers.ask': 'Choisissez ce que vous voulez voir.',
  'frontiers.shock': 'Choc terminal, vers {au} UA',
  'frontiers.heliopause': 'Héliopause, vers {au} UA',
  'frontiers.oortInner': 'Bord intérieur supposé, {au} UA',
  'frontiers.oortOuter': 'Nuage d’Oort supposé, {au} UA',
  'frontiers.point.earth': '{point}, Terre',
  'frontiers.point.jupiter': '{point}, Jupiter',
  'frontiers.view.earthPoints': 'Autour de la Terre',
  'frontiers.about.earthPoints':
    'À cinq endroits, les points de Lagrange, l’attraction du Soleil et celle de la Terre laissent un petit objet nous accompagner. Voici L1 et L2, à 1,5 million de km environ. Des observatoires du Soleil restent près du premier, James Webb près du second, en tournant toujours autour.',
  'frontiers.view.jupiterPoints': 'Autour de Jupiter',
  'frontiers.about.jupiterPoints':
    'L4 a un sixième d’orbite d’avance sur Jupiter, L5 un sixième de retard. On y reste sans effort : des milliers d’astéroïdes, les troyens, se sont rassemblés autour des deux.',
  'frontiers.view.heliosphere': 'La bulle du Soleil',
  'frontiers.about.heliosphere':
    'Le Soleil souffle un vent de particules qui creuse une bulle parmi les étoiles. Il freine au choc terminal et s’arrête à l’héliopause. Seules les deux Voyager ont traversé, aux quatre points montrés. La bulle est dessinée ronde à leur distance, car sa vraie forme est inconnue.',
  'frontiers.view.oort': 'Le nuage d’Oort',
  'frontiers.about.oort':
    'Personne ne l’a jamais vu. Des comètes venues de très loin, de toutes les directions, font penser à un immense réservoir de corps glacés. Ses bords sont des estimations : il commencerait entre 2 000 et 5 000 fois la distance Terre-Soleil et finirait entre 10 000 et 100 000. On dessine les limites les plus larges.',
  'shield.title': 'Boucliers magnétiques',
  'shield.button': 'Voir son bouclier magnétique',
  'shield.edge': 'Bord à {distance}',
  'shield.squeezed': 'Serré, {distance}',
  'shield.relaxed': 'Relâché, {distance}',
  'shield.wind': 'Vent du Soleil',
  'shield.spinAxis': 'Axe de rotation',
  'shield.magneticAxis': 'Axe magnétique',
  'shield.oneAxis': 'Rotation et magnétisme, même axe',
  'shield.note.own':
    'Distances comptées depuis le centre de la planète. La forme a été mesurée sur place. La queue continue bien au-delà du dessin.',
  'shield.note.borrowed':
    'Distances comptées depuis le centre de la planète. Seul le bord côté Soleil a été mesuré : la forme de la queue est celle qu’on a mesurée autour de la Terre. Elle continue bien au-delà du dessin.',
  'frontiers.about.mercuryShield':
    'Le champ magnétique de Mercure n’a qu’un centième de la force du nôtre. Il arrête tout de même le vent du Soleil, à 1 100 km du sol en moyenne. Les deux contours montrent le bouclier par vent fort et par vent plus faible.',
  'frontiers.about.earthShield':
    'Le vent du Soleil bute sur le champ magnétique de la Terre à environ 65 000 km, dix fois le rayon de la planète, puis l’étire en une longue queue de l’autre côté. Le bord bouge sans cesse : en janvier 1997, une tempête solaire l’a repoussé plus près que les satellites géostationnaires, qui tournent à 42 000 km. La Lune, elle, est six fois plus loin que le bord.',
  'frontiers.about.jupiterShield':
    'Selon la force du vent, le bord se tient le plus souvent vers 4,5 ou vers 6,6 millions de km : ce sont les deux contours. Le Soleil entier y passerait trois fois. Les quatre grandes lunes restent à l’abri, et la queue s’étire jusqu’à l’orbite de Saturne.',
  'frontiers.about.saturnShield':
    'Le bord se tient le plus souvent vers 1,3 ou vers 1,6 million de km. Titan tourne juste derrière et passe 95 % de son temps à l’abri. Le 1er décembre 2013, une tempête solaire a repoussé le bord plus près que Titan : la sonde Cassini l’a trouvé dehors, en plein vent.',
  'frontiers.about.uranusShield':
    'Un seul engin y est passé : Voyager 2, en janvier 1986, a trouvé le bord à 460 000 km. L’axe magnétique penche de 59° sur l’axe de rotation et ne passe même pas par le centre : le bouclier se tord à chaque tour. En 2025, en suivant ses aurores, Hubble a mesuré la durée de son jour mille fois mieux qu’avant : le dessin montre donc de quel côté l’axe penche à la date de la scène.',
  'frontiers.about.neptuneShield':
    'Un seul engin ici aussi : Voyager 2, le 25 août 1989, a repéré le bord vers 660 000 km. L’axe magnétique penche de 47° sur l’axe de rotation, et passe loin du centre. Le dessin respecte cet angle, pas le côté où il penche à une date donnée. Triton tourne bien à l’abri.',
  'samples.label': 'Morceaux rapportés sur Terre',
  'samples.totals':
    '{crews} missions avec des astronautes ont rapporté {crewKg} kg en tout, {robots} robots {robotKg} kg.',
  'samples.scale':
    'Les barres sont à l’échelle. Les plus petites récoltes sont trop minces pour se voir.',
  'samples.back': 'De retour sur Terre le {day}.',
  'samples.fallen.label': 'Tombés sur Terre tout seuls',
  'samples.fallen.moon':
    'Des chocs d’astéroïdes ont arraché des pierres à la Lune, et certaines sont tombées chez nous. En janvier 2024, la NASA en comptait presque {known} différentes, plus de {mass} kg en tout : plus que ce que les astronautes ont rapporté. Personne n’en a encore vu tomber une.',
  'samples.fallen.mars':
    'Aucune mission n’a encore rapporté de morceau de Mars. Mais des chocs d’astéroïdes en ont envoyé jusqu’à nous : la NASA en comptait {known} en 2017. On en a vu tomber {count} : {falls}.',
  'samples.fallen.vesta':
    'Toute une famille de météorites vient sans doute de Vesta. Le catalogue du Muséum de Londres en compte {listed} pierres jusqu’en juin 2002, dont {fell} vues en train de tomber.',
  'samples.place': 'Voir le lieu',
  'samples.under': 'moins d’un milligramme',
  'samples.grains': 'plus de {count} grains',
  'samples.pieces': 'plus de {count} morceaux de ses plaques',
  'samples.how.astronauts': 'Ramassés sur place par deux astronautes.',
  'samples.how.drill': 'Un robot a percé le sol.',
  'samples.how.deepDrill': 'Un robot a percé jusqu’à environ 2 mètres.',
  'samples.how.armAndDrill':
    'Un robot a ramassé des roches et de la poussière.',
  'samples.how.farSide':
    'Les premiers morceaux jamais pris sur la face cachée, par un robot.',
  'samples.how.wafers':
    'Pendant 28 mois, des plaques très pures ont attrapé des atomes soufflés par le Soleil. La capsule s’est écrasée au retour, mais on a pu récupérer les plaques, en morceaux.',
  'samples.how.aerogel':
    'La sonde a traversé la poussière qui entoure la comète et l’a attrapée dans de l’aérogel, un solide plein de trous minuscules.',
  'samples.how.bump':
    'L’appareil de prélèvement n’a pas fonctionné. Ces grains semblent être entrés quand la sonde a heurté le sol.',
  'samples.how.twoTouches':
    'La sonde a touché le sol deux fois, en février et en juillet 2019.',
  'samples.how.touch':
    'La sonde a touché le sol du bout de son bras, sans se poser.',
  'samples.kept.houston':
    'Gardés à Houston, au centre spatial Johnson de la NASA.',
  'samples.kept.sagamihara':
    'Gardés à Sagamihara, au Japon, par l’agence spatiale JAXA. La NASA en a reçu une partie.',
  'samples.kept.beijing':
    'Gardés à Pékin, aux Observatoires astronomiques nationaux.',
  'samples.kept.unfound':
    'L’Union soviétique en a échangé une petite partie avec la NASA. Nous n’avons trouvé aucune page ouverte qui dise où est le reste aujourd’hui.',
  'interior.label': 'L’intérieur, en coupe',
  'interior.read': 'lu le {day}',
  'interior.scale':
    'Dessiné à l’échelle, de la surface en haut au centre en bas. Les couleurs sont choisies. Un trait en pointillés marque l’incertitude publiée.',
  'interior.range': '{from} à {to}{unit}',
  'interior.max': 'au plus {amount}',
  'interior.thickness': 'épaisseur : {amount}',
  'interior.radius': 'rayon : {amount}',
  'interior.percent': 'rayon : {percent} % du total, soit {amount}',
  'interior.deducedThickness':
    'épaisseur déduite des autres couches : environ {amount}',
  'interior.deducedRadius':
    'rayon déduit des autres couches : environ {amount}',
  'interior.unmeasured':
    'Pas de coupe : nous n’avons trouvé aucune mesure publiée de la taille de ses couches.',
  'interior.basis.waves':
    'Mesuré d’après les vibrations du Soleil, vues à sa surface.',
  'interior.basis.quakes':
    'Mesuré surtout grâce aux séismes, dont les ondes traversent ses couches.',
  'interior.basis.spin':
    'Calculé d’après sa masse et sa façon de tourner sur elle-même.',
  'interior.basis.gravity':
    'Calculé pour retrouver sa pesanteur, mesurée par des sondes. D’autres empilements restent possibles.',
  'interior.basis.rings':
    'Calculé d’après les ondes que Saturne soulève dans ses anneaux, et d’après sa pesanteur.',
  'interior.basis.tides':
    'Calculé d’après la façon dont Saturne déforme cette lune à chaque tour, mesurée par Cassini.',
  'interior.basis.orbit':
    'Calculé d’après la lente dérive de son orbite, suivie dans les données de Cassini.',
  'interior.layer.convective': 'Zone qui bouillonne',
  'interior.layer.radiative': 'Zone que la lumière traverse lentement',
  'interior.layer.fusion': 'Cœur, où naît l’énergie',
  'interior.layer.crust': 'Croûte de roche',
  'interior.layer.mantle': 'Manteau de roche',
  'interior.layer.rock': 'Roche : croûte et manteau',
  'interior.layer.moltenRock': 'Roche fondue',
  'interior.layer.liquidCore': 'Noyau de fer liquide',
  'interior.layer.solidCore': 'Noyau de fer solide',
  'interior.layer.metalCore': 'Noyau de métal',
  'interior.layer.hydrogen': 'Hydrogène et hélium',
  'interior.layer.diluteCore':
    'Cœur étalé : éléments lourds mêlés à l’hydrogène',
  'interior.layer.waterRich': 'Fluide riche en eau',
  'interior.layer.carbonNitrogen': 'Fluide de carbone, d’azote et d’hydrogène',
  'interior.layer.rockCore': 'Cœur de roche',
  'interior.layer.iceOcean': 'Glace, et sans doute un océan dessous',
  'interior.layer.ice': 'Glace',
  'interior.layer.ocean': 'Océan d’eau liquide',
  'interior.layer.iceThenRock':
    'Glace sous pression, puis roche : limite non mesurée',
  'interior.layer.iceRock': 'Glace et roche mêlées',
  'interior.layer.rockMetalCore': 'Cœur de roche et de métal',
  'interior.layer.pressureIce': 'Glace sous pression',
  'interior.layer.oceanThenRock': 'Océan, puis roche : limite non mesurée',
  'interior.layer.iceSaltCrust':
    'Croûte de glace, de sels et de minéraux hydratés',
  'interior.layer.hydratedRock': 'Roche hydratée, comme de l’argile',
  'interior.note.venus': 'Une estimation grossière, disent ses auteurs.',
  'interior.note.mars': 'Le noyau solide n’a été annoncé qu’en 2025.',
  'interior.note.jupiter':
    'Le cœur n’a pas de bord net. D’autres calculs de la même étude le trouvent bien plus petit.',
  'interior.note.saturn':
    'Le cœur n’a pas de bord net : sa roche et sa glace se raréfient peu à peu vers le haut.',
  'interior.note.iceGiants':
    'Un modèle parmi d’autres : Voyager 2 est la seule sonde passée près d’Uranus et de Neptune.',
  'interior.note.io':
    'La taille du noyau dépend de sa composition, inconnue. En 2025, les mesures de Juno ont écarté un océan de magma proche de la surface.',
  'interior.note.europa':
    'La pesanteur ne dit pas où finit la glace et où commence l’océan.',
  'interior.note.ganymede':
    'Les épaisseurs de la glace et de l’océan sont des estimations.',
  'interior.note.callisto':
    'Les mêmes données admettent aussi une Callisto sans couches, glace et roche mêlées jusqu’au centre.',
  'interior.note.titan':
    'On a longtemps prêté à Titan un océan sous sa glace. Cette étude de 2025, qui reprend les mesures de Cassini, l’écarte au profit d’une glace proche de fondre.',
  'interior.note.dione':
    'Une étude plus récente admet bien des solutions, et préfère une glace plus épaisse sur un océan plus mince.',
  'interior.note.mimas':
    'Un océan jeune : sans doute moins de 25 millions d’années, selon cette étude.',
  'interior.note.ceres':
    'Les mesures de la sonde Dawn ne vont pas plus bas que 100 km environ.',
  'shadow.label': 'Les ombres de ses lunes',
  'shadow.now': 'Ombre sur la planète à cette date : {moons}.',
  'shadow.none': 'Aucune ombre de lune sur la planète à cette date.',
  'shadow.delay':
    'De la Terre, on voit cette scène {minutes} min plus tard : le temps que sa lumière arrive.',
  'shadow.next': 'La prochaine ombre',
  'shadow.nothing':
    'Aucune dans les {days} jours qui suivent : ses lunes passent au-dessus ou au-dessous de la ligne qui va au Soleil.',
  'shadow.look': 'Se placer face à l’ombre',
  'shadow.three': 'Trois ombres à la fois : {day}',
  'shadow.titan': 'L’ombre de Titan : {day}',
  'shadow.note':
    'Chaque ombre est calculée à sa vraie place et à sa vraie taille, d’après les positions mesurées. Son bord flou est l’endroit où la lune ne cache qu’une partie du Soleil.',
  'comet.tail.short':
    'La comète est à {au} UA du Soleil. Rien ne dépasse de sa chevelure, large d’environ {length}.',
  'comet.tail.published':
    'Longueur calée sur un relevé : {length} au moins, le {day}.',
  'comet.tail.noGas':
    'En ivoire, la poussière : chaque grain suit l’orbite calculée que lui laisse la poussée de la lumière. La queue de gaz a été cherchée depuis la Terre sans jamais être vue : elle n’est pas dessinée. L’éclat et les couleurs sont choisis pour qu’on les voie.',
  'comet.tail.label': 'Ses queues à cette date',
  'comet.tail.now':
    'La comète est à {au} UA du Soleil. Longueur de queue : environ {length}.',
  'comet.tail.far':
    'La comète est à {au} UA du Soleil : au-delà de 3 UA, l’eau de son noyau reste gelée et Galaxy ne dessine pas de queue.',
  'comet.tail.unknown':
    'Sa position à cette date n’est pas encore lue, ou n’est pas publiée.',
  'comet.tail.millions': '{count} millions de {unit}',
  'comet.tail.observed':
    'Longueur calée sur un relevé : {deg}° dans le ciel, le {day}.',
  'comet.tail.estimated':
    'Longueur estimée d’après l’éclat que publie le JPL. Elle peut être très sous-estimée.',
  'comet.tail.whole': 'Reculer pour les voir entières',
  'comet.tail.earth': 'Les voir du côté de la Terre',
  'comet.tail.near': 'Au plus près du Soleil : {day}',
  'comet.tail.seen': 'Le jour du relevé : {day}',
  'comet.tail.show': 'Montrer les queues et la chevelure',
  'comet.tail.note':
    'En ivoire, la poussière : chaque grain suit l’orbite calculée que lui laisse la poussée de la lumière. En bleu, le gaz, emporté par un vent solaire pris à 400 km/s. Direction et courbure sont calculées ; l’éclat et les couleurs sont choisis pour qu’on les voie.',
  'mars.dust.label': 'La poussière dans l’air à cette date',
  'mars.dust.reading': 'Lecture du relevé…',
  'mars.dust.failed': 'Le relevé est illisible pour l’instant.',
  'mars.dust.outside':
    'Le relevé va du {from} au {to} : en dehors, Galaxy ne dessine aucune poussière.',
  'mars.dust.level.clear':
    '{day} : un ciel clair. En moyenne sur la planète, la poussière arrête ou détourne {share} % de la lumière du Soleil venue d’aplomb.',
  'mars.dust.level.hazy':
    '{day} : un ciel voilé. En moyenne sur la planète, la poussière arrête ou détourne {share} % de la lumière du Soleil venue d’aplomb.',
  'mars.dust.level.storm':
    '{day} : beaucoup de poussière. En moyenne sur la planète, elle arrête ou détourne {share} % de la lumière du Soleil venue d’aplomb.',
  'mars.dust.level.hidden':
    '{day} : une tempête sur toute la planète. En moyenne, la poussière arrête ou détourne {share} % de la lumière du Soleil venue d’aplomb.',
  'mars.dust.unseen':
    'La sonde n’a rien relevé ces jours-là : cette carte vient du modèle informatique seul.',
  'mars.dust.face': 'Voir la face éclairée',
  'mars.dust.year':
    'Année martienne {year}, du {from} au {to}. Jour le plus chargé : {peak}.',
  'mars.dust.below': 'Voir une tempête depuis le sol',
  'mars.dust.show': 'Montrer la poussière',
  'mars.dust.days': 'Des jours à voir',
  'mars.dust.day.before': 'avant la tempête',
  'mars.dust.day.opportunity': 'le dernier message du rover Opportunity',
  'mars.dust.day.peak': 'le plus fort de la tempête',
  'mars.dust.day.after': 'la poussière est retombée',
  'mars.dust.day.storm2007': 'l’autre grande tempête, en 2007',
  'mars.dust.note':
    'Une carte par jour martien, reconstituée par un modèle informatique nourri des relevés d’une sonde en orbite. Chaque point couvre environ 300 km, donc les nuages les plus épais sont adoucis : au sol, l’air peut être plus sombre. Tout près de la surface, le voile s’efface. Sa couleur est notre choix.',
  'sun.flares.reading': 'Lecture de la liste des éruptions…',
  'sun.flares.failed':
    'La liste des éruptions ne peut pas être lue pour le moment.',
  'sun.flares.label': 'Les éruptions fortes à cette date',
  'sun.flares.count':
    '{day} : {count} éruption(s) forte(s), la plus forte {best}. Choisissez-en une pour la voir à son heure.',
  'sun.flares.many':
    '{day} : {count} éruptions fortes, la plus forte {best}. Voici les {listed} plus fortes.',
  'sun.flares.none': '{day} : aucune éruption forte.',
  'sun.flares.before': 'Cette liste commence le {day}.',
  'sun.flares.after': 'Cette liste s’arrête le {day}.',
  'sun.flares.show': 'Les marquer sur le Soleil',
  'sun.flares.best': 'Les plus fortes depuis 1995',
  'sun.flares.atLeast': 'au moins {size}',
  'sun.flares.at': '{size}, à son maximum le {day} à {time} UTC.',
  'sun.flares.saturated':
    'Trop forte pour le satellite, qui n’a pu mesurer qu’un minimum.',
  'sun.flares.lasted': 'Elle a duré {minutes} minutes.',
  'sun.flares.place.ground': 'Sa place a été vue depuis le sol, au degré près.',
  'sun.flares.place.group':
    'Sa place exacte n’a pas été relevée : le repère est sur son groupe de taches, NOAA {region}.',
  'sun.flares.place.satellite':
    'Sa place vient du satellite, à 6 degrés près environ.',
  'sun.flares.place.none':
    'Personne n’a relevé à quel endroit du Soleil elle a eu lieu.',
  'sun.flares.note':
    'Une éruption est une bouffée soudaine de lumière, surtout des rayons X. Une X est dix fois plus forte qu’une M, et une X2 deux fois plus qu’une X1. L’heure est celle de son arrivée à la Terre, 8 minutes environ après qu’elle a eu lieu. Avec les anciens satellites, les classes publiées étaient trop basses de près d’un tiers : elles sont corrigées ici, et une éruption célèbre peut donc porter un nombre plus grand que dans les livres. Le repère dit la force, pas la taille.',
  'sun.spots.label': 'Les taches à cette date',
  'sun.spots.reading': 'Lecture du relevé…',
  'sun.spots.failed':
    'Le relevé des taches ne peut pas être lu pour le moment.',
  'sun.spots.count':
    'Relevé du {day}. Groupes de taches sur la face tournée vers la Terre : {count}.',
  'sun.spots.none':
    'Relevé du {day} : aucune tache sur la face tournée vers la Terre.',
  'sun.spots.noRecord':
    'Personne n’a relevé les taches le {day}, ou ce relevé n’est pas dans Galaxy.',
  'sun.spots.before': 'Les relevés quotidiens commencent le {day}.',
  'sun.spots.future': 'Personne ne connaît les taches d’un jour à venir.',
  'sun.spots.unnamed': 'un groupe sans numéro',
  'sun.spots.largest':
    'Le plus grand : {name}. La face de la Terre y tiendrait {earths} fois.',
  'sun.spots.face': 'Voir cette face',
  'sun.spots.look': 'Aller au plus grand',
  'sun.spots.show': 'Lumière visible, avec les taches mesurées',
  'sun.spots.days': 'Des jours à voir',
  'sun.spots.day.largest': 'le plus grand groupe jamais relevé',
  'sun.spots.day.quebec': 'la tempête qui a coupé le courant au Québec',
  'sun.spots.day.halloween': 'les tempêtes d’Halloween',
  'sun.spots.day.aurora2024': 'les aurores de mai 2024',
  'sun.spots.day.none': 'un Soleil sans tache',
  'sun.spots.note':
    'La position et l’aire sont mesurées, une fois par jour, depuis la Terre : la face cachée du Soleil n’a pas été vue. Chaque groupe est dessiné comme une seule tache ronde, car sa forme n’est pas dans le relevé. En lumière visible le Soleil est uni, plus sombre au bord ; sa teinte orangée est un choix d’affichage, il est blanc. Décocher rend l’image du graphiste.',
  // ── Position à cette date (2026-12-26) : l'écart mesuré, sorti du démarrage avec son bloc ──
  'position.error':
    'Écart moyen mesuré à JPL Horizons : {distance} ({from}–{to})',
  'position.error.none': 'Écart à JPL Horizons non mesuré à cette date',
  'position.error.published':
    'Écart moyen aux positions de {article} : {distance} ({from} à {to})',
  'position.error.publishedOutside':
    'Orbite ajustée aux positions de {article} ({from} à {to}) : écart non mesuré à cette date',
  'position.error.eclipses':
    'Placée par ses éclipses ({article}) : à {distance} près à ce moment-là',
  'position.error.eclipsesOutside':
    'Placée par ses éclipses de novembre {from} ({article}) ; chaque année d’écart ajoute environ un huitième de tour d’incertitude',
  'position.error.photos':
    'Placée d’après {photos} photos de {article} du {day} : à {distance} près ce jour-là',
  'position.error.photosOutside':
    'Placée d’après {photos} photos de {article} du {day}. Sa place à une autre date n’est pas connue : celle-ci n’est qu’une possibilité',
  'position.offset':
    'Soit {times} fois son diamètre : à cette date, le corps est dessiné hors de sa place réelle.',
  'position.yearBeforeEra': '{year} av. J.-C.',
  // ── Reçues du dictionnaire du démarrage (GAL-PRODUCT-MATURITY-002) ──
  // Libellés et précisions de la provenance (la fiche ne les affiche qu'avec les faits), puis les
  // phrases des bâtiments 3D, des éclipses des pages statiques et deux unités.
  'stat.radius': 'Rayon',
  'stat.meanDistanceSun': 'Distance moyenne (Soleil)',
  'stat.meanDistanceFrom': 'Distance moyenne ({parent})',
  'stat.mass': 'Masse',
  'stat.gravity': 'Gravité',
  'stat.meanTemperature': 'Température moyenne',
  'stat.siderealRotation': 'Rotation sidérale',
  'stat.meanTemperature1Bar': 'Température moyenne à 1 bar',
  'stat.effectiveTemperature': 'Température effective',
  'stat.surfaceTemperature': 'Température de surface',
  'stat.siderealRotationAt16': 'Rotation sidérale (latitude 16°)',
  'stat.synodicRotation': 'Rotation synodique',
  'stat.rotationPeriod': 'Période de rotation',
  'stat.year': 'Année',
  'stat.orbit': 'Orbite',
  'stat.knownMoons': 'Lunes connues',
  'stat.axialTilt': 'Inclinaison axiale',
  'stat.radius1Bar': 'Rayon équatorial à 1 bar',
  'stat.gravity1Bar': 'Gravité à 1 bar',
  'stat.temperature1Bar': 'Température à 1 bar',
  'stat.temperature01Bar': 'Température à 0,1 bar',
  'stat.density1Bar': 'Masse volumique à 1 bar',
  'stat.surfacePressure': 'Pression à la surface',
  'stat.surfaceDensity': 'Masse volumique à la surface',
  'stat.scaleHeight': 'Hauteur d’échelle',
  'stat.meanMolecularWeight': 'Masse molaire moyenne',
  'stat.winds': 'Vents',
  'stat.windBands': 'jusqu’à {below} sous {lat}° de latitude, {above} au-delà',
  'stat.range': '{min} à {max}',
  'stat.temperature1BarGap':
    'la table principale du même catalogue donne {value}, à {gap} K d’écart',
  'stat.launchDate': 'Date de lancement',
  'stat.launchVehicle': 'Lanceur',
  'stat.launchSite': 'Site de lancement',
  'stat.absoluteMagnitude': 'Magnitude absolue',
  'stat.eccentricity': 'Excentricité',
  'stat.perihelion': 'Distance de périhélie',
  'stat.firstObservation': 'Première observation',
  'stat.unknown': 'Donnée non publiée',
  'stat.unsourced': 'Pas encore sourcée',
  'stat.unknown.value': 'n.d.',
  'fact.method.measured': 'valeur mesurée',
  'fact.method.derived': 'valeur dérivée',
  'fact.method.illustrative': 'valeur illustrative',
  'fact.asOf': 'en {date}',
  'fact.methods.measured': 'Valeurs mesurées',
  'fact.methods.derived': 'Valeurs dérivées',
  'fact.methods.illustrative': 'Valeurs illustratives',
  'fact.accessed': 'consultée le {date}',
  'fact.kind.preprint': 'prépublication',
  // ── Précisions de provenance (lot 35) ──
  // Ce que la source mesure exactement quand le libellé de la fiche est plus large, et la
  // raison d'une valeur non sourcée. Ces textes vivaient inlinés en QUATRE langues dans
  // `config/factSources.ts`, donc dans la clôture statique : 6 676 octets de source, 2 828
  // octets gzippés, payés par un visiteur qui n'en lit qu'un quart. Ici, chaque langue ne
  // voyage qu'avec son propre dictionnaire.
  'detail.equatorialRadius1Bar':
    'rayon équatorial au niveau de pression de 1 bar',
  'detail.meanGravity1Bar': 'gravité moyenne au niveau de pression de 1 bar',
  'detail.equatorialGravity': 'gravité à l’équateur',
  'detail.hemisphereAverage':
    'moyenne entre l’hémisphère éclairé et l’hémisphère obscur, qui ne représente aucune région de la surface',
  'detail.temperature1Bar':
    'température moyenne au niveau de pression de 1 bar',
  'detail.effectiveTemperature':
    'température effective, 5772 K, convertie en °C',
  'detail.solarRotationAt16Degrees':
    'période adoptée à 16° de latitude : le Soleil tourne plus vite à l’équateur qu’aux pôles',
  'detail.obliquityToEcliptic': 'obliquité par rapport à l’écliptique',
  'detail.synchronousRotation':
    'rotation synchrone : égale à la période orbitale',
  'detail.surfaceTemperature':
    'température de surface telle que la source l’écrit, pas une moyenne',
  'detail.massFromGM': 'masse = GM / G, avec G de CODATA 2018',
  'detail.gravityFromGM': 'g = GM / R², pour une sphère sans rotation',
  'detail.radiusFromDiameter': 'moitié du diamètre publié',
  'detail.radiusFromVolumeDiameter':
    'moitié du diamètre équivalent en volume publié (valeur d’avant l’impact, donnée comme inchangée par l’impact)',
  'detail.equatorialRadiusFromDiameter': 'moitié du diamètre équatorial publié',
  'detail.volumetricRadiusFromDiameter':
    'moitié du diamètre équivalent en volume publié',
  'detail.radiusFromShapeModel':
    'rayon d’une sphère de même volume que le modèle de forme publié',
  'detail.volumetricRadius': 'rayon d’une sphère de même volume',
  'detail.radiusFromBrightness': 'estimé d’après son éclat',
  'detail.itokawaPublishedMass':
    'masse publiée citée dans les notes de la base ; le GM de 2,1e-9 km³/s² de la base ne lui correspond pas',
  'detail.gravityFromSystemMass':
    'g = G·M / R² avec la masse du système, pour une sphère sans rotation',
  'detail.massFromDensity': 'masse = densité publiée × volume du rayon publié',
  'detail.gravityFromMass': 'g = G·M / R², pour une sphère sans rotation',
  'detail.systemMass': 'masse du système entier, satellite compris',
  'detail.faceNotTracked':
    'pas connue assez finement pour dire quelle face il montre des années après la mesure : celle que vous voyez aujourd’hui est arbitraire',
  'detail.massFromMoonOrbit':
    'masse du système entier, tirée de la distance et de la période publiées de sa lune (troisième loi de Kepler)',
  'detail.massWithoutMoon':
    'masse du système entier, divisée par 1 + le rapport des deux masses (lune sur corps principal)',
  'detail.obliquityFromPole':
    'angle entre le pôle de rotation publié et la normale à l’orbite',
  'detail.osculatingSemiMajorAxis':
    'demi-grand axe osculateur à l’époque des éléments',
  'detail.keplerPeriod':
    'troisième loi de Kepler appliquée au demi-grand axe osculateur',
  'detail.partialLightcurve':
    'période de courbe de lumière que la source signale comme fondée sur une couverture incomplète',
  'detail.confirmedSatellites':
    'nombre de satellites confirmés listés par la base',
  'detail.nssdcaFactsInBrief':
    'masse telle que listée dans les « Facts in Brief » du catalogue pour cette sonde',
  'detail.firstObservationUsed':
    'première observation retenue par la solution d’orbite publiée',
  'detail.osculatingEccentricity':
    'excentricité osculatrice de la solution d’orbite publiée ; au-dessus de 1 l’orbite est ouverte et l’objet quitte le Système solaire',
  'detail.absoluteMagnitudeH':
    'magnitude absolue H : l’éclat qu’aurait l’objet à 1 UA du Soleil et de l’observateur, sous un angle de phase nul',
  'detail.perihelionFromElements':
    'q = a (1 − e), d’après les éléments osculateurs publiés',
  'detail.afterDartImpact':
    'la période après l’impact de DART du 26 septembre 2022 (11 h 55 min avant)',
  'detail.separationAfterDartImpact':
    'la distance moyenne des deux centres juste après l’impact de DART (1,189 km avant)',
  'detail.radiusFromTwoLobes':
    'rayon d’une boule du même volume que ses deux lobes (212 et 234 m de diamètre)',
  'detail.massSharedByVolume':
    'part de la masse mesurée pour les deux corps réunis, répartie selon leur volume (même densité supposée)',
  'detail.orbitRefitted':
    'orbite ajustée par Galaxy aux positions que publie l’article',
  'detail.siderealPeriodFromEphemeris':
    'calculée depuis les positions que publie l’article',
  'fact.notYetSourced':
    'Galaxy n’a pas encore rattaché cette valeur à une source primaire (agence spatiale, UAI, article publié) : elle n’est donc pas affichée.',
  'eclipse.name.solar.total': 'Éclipse totale de Soleil',
  'eclipse.name.solar.annular': 'Éclipse annulaire de Soleil',
  'eclipse.name.solar.partial': 'Éclipse partielle de Soleil',
  'eclipse.name.lunar.total': 'Éclipse totale de Lune',
  'eclipse.name.lunar.partial': 'Éclipse partielle de Lune',
  'eclipse.name.lunar.penumbral': 'Éclipse de Lune par la pénombre',
  'surface.buildings.headline':
    "Bâtiments 3D : {count}. La couleur de la hauteur dit d'où elle vient. Les toits sont dessinés plats.",
  'surface.buildings.origin.measured': 'mesurée',
  'surface.buildings.origin.interpolated': 'interpolée',
  'surface.buildings.origin.derivedFromFloors': 'déduite des étages',
  'surface.buildings.origin.unspecified': 'non précisée',
  'surface.buildings.origin.absent': 'absente : dalle plate',
  'unit.hours': 'heures',
  'unit.days': 'jours',

  'search.group.dataset': 'Couches de données',
  'search.group.place': 'Lieux',
  'search.group.mission': 'Missions',
  'search.group.instrument': 'Instruments',
  'search.group.discovery': 'Découvertes',
  'search.group.flyby': 'Survols',
  'search.group.orbitInsertion': 'Mises en orbite',
  'search.group.perihelion': 'Périhélies',
  'search.group.perijove': 'Périjoves',
  'deep.card.designation': 'Désignation',
  'deep.card.messier': 'Messier',
  'deep.card.constellation': 'Constellation',
  'deep.card.ra': 'Ascension droite (J2000)',
  'deep.card.dec': 'Déclinaison (J2000)',
  'deep.card.vmag': 'Magnitude visuelle',
  'deep.card.size': 'Taille apparente',
  'deep.card.sizeCompare': 'Comparé à la Lune',
  'deep.card.sizeMoons':
    'Environ {v} fois le diamètre apparent moyen de la Lune (31,1 minutes d’arc) Comparaison angulaire seulement : le catalogue ne donne pas de distance, aucune taille physique n’est donc montrée.',
  'deep.card.unknown': 'non publiée',
  'deep.card.source':
    'OpenNGC, lu le {date}, licence {license}. Seule la direction de l’objet est placée sur le ciel : le catalogue ne donne aucune distance exploitable, donc aucune n’est dessinée ni affichée.',
  'deep.card.opened': 'Objet du ciel profond {name}',
  'deep.unit.arcmin': '{v} minutes d’arc',
  'deep.search.label': 'Chercher un objet du ciel profond',
  'deep.search.placeholder': 'M 31, NGC 224, Andromède',
  'deep.type.G': 'Galaxie',
  'deep.type.OCl': 'Amas ouvert',
  'deep.type.ClN': 'Amas avec nébulosité',
  'deep.type.GCl': 'Amas globulaire',
  'deep.type.Neb': 'Nébuleuse',
  'deep.type.HII': 'Région H II',
  'deep.type.PN': 'Nébuleuse planétaire',
  'deep.type.RfN': 'Nébuleuse par réflexion',
  'deep.type.SNR': 'Rémanent de supernova',
  'nb.card.kind': 'Étoile proche du Soleil',
  'nb.card.members': 'Étoiles de ce système',
  'nb.card.distance': 'Distance au Soleil',
  'nb.card.distanceValue': '{ly} années-lumière',
  'nb.card.distanceError': '{ly} ± {err} années-lumière',
  'nb.card.au': 'En unités astronomiques',
  'nb.card.auValue': '{au} UA',
  'nb.card.scale': 'Si la Terre était à 1 cm du Soleil',
  'nb.card.scaleValue': 'à {km} km',
  'nb.card.light': 'Sa lumière met',
  'nb.card.lightValue': '{years} ans à nous parvenir',
  'nb.card.motion': 'Mouvement propre',
  'nb.card.motionValue': '{v} secondes d’arc par an',
  'nb.card.rv': 'Vitesse radiale',
  'nb.card.rvApproaching': '{v} km/s, elle se rapproche',
  'nb.card.rvReceding': '{v} km/s, elle s’éloigne',
  'nb.card.spectral': 'Type spectral',
  'nb.card.vmag': 'Magnitude visuelle',
  'nb.card.unknown': 'non publiée',
  'nb.card.origin.gaia': 'Distance et mouvement : Gaia DR3, source {id}.',
  'nb.card.origin.hyg':
    'Distance et mouvement : HYG v4.4 (Hipparcos et Gliese) ; aucune incertitude n’est publiée.',
  'nb.card.hint':
    'Le repère montre la direction réelle de l’étoile. L’étoile n’est pas dessinée à sa distance : la scène s’arrête au Système solaire.',
  'nb.card.source':
    'Source : HYG v4.4 ({license}). Les positions sont celles de J2000,0 ; le repère suit le mouvement propre jusqu’à la date de la scène.',
  'nb.card.opened': 'Étoile voisine {name}',
  'nb.unit.ly': 'al',
  'nb.search.label': 'Trouver une étoile voisine',
  'nb.search.placeholder': 'Proxima, Sirius, étoile de Barnard',
  'st.title': 'Voisinage solaire en 3D',
  'ladder.label': 'Échelles de l’Univers',
  'ladder.neighbourhood': 'Voisinage solaire (5 pc)',
  'ladder.reading.neighbourhood':
    'Montré ici : {radius} autour du Soleil. La lumière met {years} ans à traverser ce rayon : un temps de propagation, pas un voyage. Environ {ratio} fois le rayon de l’orbite de la planète la plus lointaine.',
  'ladder.reading':
    'Rayon montré : {radius}. La lumière met {years} ans à le traverser : un temps de propagation, pas un voyage. {ratio} fois le rayon de l’échelle précédente.',
  'ladder.continue': 'Continuer : espace profond proche',
  'sx.branch':
    'Une branche des échelles : un seul système planétaire, dessiné à sa propre échelle.',
  'st.back': 'Retour au Système solaire',
  'st.reset': 'Recentrer la vue',
  'st.open': 'Voir dans le voisinage solaire',
  'st.scale':
    '1 unité = 1 parsec = 3,26 années-lumière. Un cercle par parsec autour du Soleil, dans le plan galactique.',
  'st.ring': '{pc} pc · {ly} al',
  'st.sun': 'Soleil',
  'st.centre': 'Centre galactique (direction)',
  'st.symbolic':
    'Les points sont des symboles de taille constante : la taille réelle d’une étoile n’est pas dessinée. La couleur suit le type spectral.',
  'st.frame':
    'Repère galactique : x vers le centre galactique, z vers le pôle galactique nord. Les positions sont celles de la date de la scène, déplacées en ligne droite depuis les valeurs du catalogue à J2000.',
  'st.help':
    'Glisser pour tourner, molette ou pincement pour zoomer, clic droit ou deux doigts pour déplacer. Clavier : les flèches tournent, plus et moins zooment, Origine recentre, Échap revient.',
  'st.list': 'Étoiles du voisinage',
  'st.listItem': '{name}, {ly} années-lumière',
  'st.selected': 'Étoile choisie',
  'st.noSelection':
    'Choisissez une étoile pour voir sa distance et sa position.',
  'st.distSun': 'Distance au Soleil (publiée)',
  'st.distAtDate': 'Distance au Soleil à cette date',
  'st.position': 'Coordonnées (x, y, z)',
  'st.positionValue': '{x} ; {y} ; {z} pc',
  'st.timeLabel': 'Années depuis la date de la scène',
  'st.timeNow': 'La date de la scène',
  'st.timeValue': '{years} ans, année {year}',
  'st.timeLimit':
    'Mouvement rectiligne, limité à 10 000 ans de part et d’autre de J2000 : au-delà l’approximation n’est pas défendable.',
  'st.noRadial':
    'Aucune vitesse radiale n’est publiée pour cette étoile : son rapprochement ou son éloignement du Soleil n’est pas pris en compte.',
  'st.opened':
    'Voisinage solaire en 3D. {n} systèmes d’étoiles autour du Soleil.',
  'st.closed': 'Retour au Système solaire.',
  'st.selectedAnnounce': '{name}, à {ly} années-lumière du Soleil.',
  'st.unavailable':
    'La vue 3D n’est pas disponible : le contexte graphique ne répond pas.',
  'st.unknownStar':
    'Le lien désigne une étoile qui ne figure pas parmi les étoiles voisines. La vue est ouverte sans étoile choisie.',
  'st.dataUnavailable':
    'La vue 3D n’est pas disponible : le fichier des étoiles voisines n’a pas pu être lu.',
  'st.fieldAu': 'Largeur du champ au niveau du Soleil : {au} UA',
  'st.fieldLy': 'Largeur du champ au niveau du Soleil : {ly} al ({pc} pc)',
  'st.ringAu': '{au} UA',
  'st.stageAu':
    'Dans le Système solaire : l’unité est l’unité astronomique (UA), la distance moyenne Terre-Soleil, {km} millions de km. Cercles orangés : 1, 10, 100… UA, dans le plan des planètes.',
  'st.stageLy':
    'Entre les étoiles : l’unité est l’année-lumière (1 parsec = {ly} années-lumière = {au} UA). Cercles bleus : un par parsec, dans le plan galactique.',
  'st.stageNote':
    'Un changement d’échelle, pas un voyage : le Soleil reste au centre et seul le champ s’élargit, dans un repère galactique unique. Aucune vitesse n’est supposée.',
  'st.skip': 'Passer la transition',
  'sv.visit.start': 'Visite guidée',
  'sv.visit.region': 'Visite guidée des voisines du Soleil',
  'sv.visit.progress': 'Étape {n} sur {total}',
  'sv.visit.prev': 'Étape précédente',
  'sv.visit.next': 'Étape suivante',
  'sv.visit.finish': 'Terminer la visite',
  'sv.visit.leave': 'Quitter la visite et explorer librement',
  'sv.visit.resume': 'Reprendre la visite (étape {n} sur {total})',
  'sv.visit.end': 'Mettre fin à la visite',
  'sv.visit.paused':
    'La visite est en pause. Les étoiles, le curseur de temps et la caméra sont à vous.',
  'sv.visit.data': 'Cette étoile dans les données',
  'sv.visit.fact.pm': 'Mouvement propre',
  'sv.visit.fact.pmValue': '{pm} mas/an',
  'sv.visit.fact.rv': 'Vitesse radiale',
  'sv.visit.fact.rvValue': '{rv} km/s',
  'sv.visit.fact.planets': 'Planètes listées par l’archive',
  'sv.visit.fact.none': 'aucune',
  'sv.visit.reading': 'Comment lire cette étape',
  'sv.visit.reading.measured':
    'Mesuré : la position, le mouvement propre, la vitesse radiale et le type spectral (Gaia DR3, ou HYG là où Gaia n’est pas sûr).',
  'sv.visit.reading.catalogued':
    'Catalogué : les planètes de la NASA Exoplanet Archive (instantané du {date}), avec le statut que l’archive leur donne.',
  'sv.visit.reading.calculated':
    'Calculé : la position à une autre année, d’après un mouvement rectiligne. Ce n’est pas une mesure.',
  'sv.visit.reading.illustrative':
    'Illustratif : les points sont des symboles. Aucune planète, texture ni surface n’est dessinée.',
  'sv.visit.reading.unknown':
    'Inconnu ici : le rayon, la masse et l’âge de ces étoiles ne sont pas dans les données de cette vue.',
  'sv.visit.approaching': 's’approche du Soleil',
  'sv.visit.receding': 's’éloigne du Soleil',
  'sv.visit.unknown':
    'Cette visite guidée n’existe pas : la vue s’ouvre sans elle.',
  'sv.visit.opened':
    'Visite guidée commencée. Étape {n} sur {total} : {title}.',
  'sv.visit.stop': 'Étape {n} sur {total} : {title}.',
  'sv.visit.left': 'Visite en pause. Vous pouvez explorer librement.',
  'sv.visit.finished': 'Visite terminée. Vous pouvez continuer à explorer.',
  'sv.visit.noArchive':
    'L’archive d’exoplanètes n’a pas pu être lue : le nombre de planètes n’est pas affiché.',
  'sv.visit.archive.none':
    'La NASA Exoplanet Archive ne liste aucune planète pour cette étoile.',
  'sv.visit.archive.one':
    'La NASA Exoplanet Archive liste {n} planète pour cette étoile, avec le statut que l’archive lui donne.',
  'sv.visit.archive.many':
    'La NASA Exoplanet Archive liste {n} planètes pour cette étoile, avec le statut que l’archive leur donne.',
  'sv.visit.archive.loading':
    'Le nombre de planètes de la NASA Exoplanet Archive est encore en cours de chargement.',
  'sv.visit.archive.unavailable':
    'La NASA Exoplanet Archive n’a pas pu être lue : aucun nombre de planètes n’est donné ici, et un nombre absent ne veut pas dire zéro planète.',
  'st.transitionStart':
    'Changement d’échelle : du Système solaire, en unités astronomiques, au voisinage, en années-lumière.',
  'exo.card.unknown': 'non publiée',
  'exo.card.period': 'Période orbitale',
  'exo.card.viewPlanet': 'Voir {name} dans son système',
  'lab.follow': 'Poursuivre avec une visite guidée',
  'exo.card.radius': 'Rayon',
  'exo.card.axis': 'Demi-grand axe',
  'exo.card.year': 'Découverte',
  'exo.card.method': 'Méthode',
  'exo.card.planets.one': '{count} planète connue',
  'exo.card.planets.other': '{count} planètes connues',
  'exo.card.distance': 'à {ly} années-lumière',
  'exo.card.distanceUnknown': 'Distance non publiée',
  'exo.card.source':
    'NASA Exoplanet Archive, relevé du {date}. Les planètes ne sont pas dessinées : seule leur étoile hôte est placée sur le ciel. Pour une planète trouvée par vitesse radiale, le rayon est le plus souvent calculé par l’archive à partir de la masse, pas mesuré.',
  'exo.card.opened': 'Système {name}, {count} planètes connues',
  'exo.unit.days': '{v} jours',
  'exo.unit.earthRadii': '{v} rayons terrestres',
  'exo.unit.au': '{v} UA',
  'exo.search.label': 'Chercher un système planétaire',
  'exo.search.placeholder': 'Nom de l’étoile hôte',
  'exo.method.transit': 'Transit',
  'exo.method.radialVelocity': 'Vitesse radiale',
  'exo.method.imaging': 'Imagerie directe',
  'exo.method.microlensing': 'Microlentille',
  'exo.method.transitTiming': 'Variations des temps de transit',
  'exo.method.eclipseTiming': 'Variations des temps d’éclipse',
  'exo.method.orbitalBrightness': 'Modulation orbitale de luminosité',
  'exo.method.pulsarTiming': 'Chronométrage de pulsar',
  'exo.method.pulsationTiming': 'Variations des temps de pulsation',
  'exo.method.astrometry': 'Astrométrie',
  'exo.method.diskKinematics': 'Cinématique du disque',
  'search.group.contact': 'Contacts',
  'search.missionPage': 'page de la mission',
  'search.group.tour': 'Visites guidées',
  'search.group.lab': 'Expériences du laboratoire',
  'search.group.view': 'Vues',
  'search.detail.tour': 'visite guidée',
  'search.detail.lab': 'expérience du laboratoire',
  'search.detail.view': 'vue',
  'search.view.neighbourhood': 'Voisinage solaire',
  'search.view.neighbourhood.words':
    'étoiles proches exoplanètes systèmes voisinage stellaire',
  'surface.compare.slider': 'Rideau avant/après',
  'surface.compare.valuetext':
    '{before} à gauche de la ligne, {after} à droite, ligne à {percent} % de la largeur',
  'bi.discovery.according': '{source}, lu le {date}',
  'bi.discovery.prehistoric': 'Depuis la préhistoire',
  'bi.discovery.ancient': 'Depuis l’Antiquité',
  'bi.discovery.ancientObservations':
    'Observations anciennes remontant à plus de deux mille ans',
  'bi.discovery.predictedReturn': 'Retour prédit, observé le {date}',
  'bi.discovery.notYetKnown':
    'À la date de la scène, ce corps n’était pas encore connu.',
  'bi.discovery.known': 'À la date de la scène, ce corps était déjà connu.',
  'bi.discovery.onTheDay': 'La date de la scène est le jour de sa découverte.',
  'bi.discovery.withinYear':
    'La date de la scène tombe dans l’année de sa découverte, dont la source ne donne pas le jour.',
  'bi.discovery.withinDates':
    'La date de la scène tombe entre les dates publiées : la réponse dépend de la source.',
  'bi.discovery.moonsKnown':
    'Lunes déjà vues à cette date : {count} sur les {total} que recense aujourd’hui le JPL',
  'bi.discovery.moonsKnownRange':
    'Lunes déjà vues à cette date : entre {min} et {max} sur les {total} que recense aujourd’hui le JPL',
  'bi.discovery.moonsKnownOne':
    'Lunes déjà vues à cette date : {count} sur la seule que recense aujourd’hui le JPL',
  'bi.discovery.moonsKnownRangeOne':
    'Lunes déjà vues à cette date : entre {min} et {max} sur la seule que recense aujourd’hui le JPL',
  'bi.discovery.moonsNext': 'Découverte suivante : {year} ({names})',
  'bi.discovery.moonsMore': '{names} et {count} autres',
  'bi.discovery.moonsNote':
    'Ce compte ne retient que les lunes que la table du JPL recense aujourd’hui, lue le {date} : une lune annoncée puis réfutée n’y figure pas, donc ce n’est pas ce que l’on croyait à l’époque.',
  'bi.discovery.moonsNoteSbdb':
    'Ce compte ne retient que les satellites que la JPL Small-Body Database confirme aujourd’hui, lue le {date} : un satellite annoncé puis réfuté n’y figure pas, donc ce n’est pas ce que l’on croyait à l’époque.',
  'bi.discovery.moonsUnconfirmed':
    'Non comptés, parce que la base les dit non confirmés : {names}.',
  'bi.discovery.names':
    'Noms de surface que l’UAI avait rendus officiels à cette date : {count} sur {total}',
  'bi.discovery.namesRange':
    'Noms de surface que l’UAI avait rendus officiels à cette date : entre {min} et {max} sur {total}',
  'bi.discovery.lettered':
    'Désignations lettrées comme « Copernicus A » rendues officielles à cette date : {count} sur {total}',
  'bi.discovery.letteredRange':
    'Désignations lettrées comme « Copernicus A » rendues officielles à cette date : entre {min} et {max} sur {total}',
  'bi.discovery.namesNext': 'Adoption suivante : {date}, {count} de plus',
  'bi.discovery.namesNote':
    'Dates d’adoption du Gazetteer of Planetary Nomenclature de l’UAI, lu le {date} : la date à laquelle un nom est devenu officiel, pas celle où la formation a été vue ou nommée pour la première fois.',
  'bi.discovery.refutedThatYear':
    'En {year}, l’année de la scène, {who} signale un possible satellite de ce corps ; la source ne donne pas le jour.',
  'bi.discovery.refutedReported':
    'À cette date, un possible satellite de ce corps avait déjà été signalé : dès {year} par {who}, puis plusieurs fois par d’autres observateurs, dont {others}.',
  'bi.discovery.refutedSearched':
    'Une recherche déposée le {date} n’en a trouvé aucun, jusqu’à environ {radius} de rayon.',
  'bi.atmosphere.label': 'Profil mesuré (sonde Galileo)',
  'bi.atmosphere.labelNone': 'Profil mesuré de l’atmosphère',
  'bi.atmosphere.labelTitan': 'Profil mesuré (sonde Huygens)',
  'bi.atmosphere.altitudeSurface': 'Au-dessus du sol',
  'bi.atmosphere.ground': 'Sol',
  'bi.atmosphere.localTitan':
    'Un seul lieu de Titan, latitude {min}° à {max}°, traversé le {date} en descente. La dernière ligne est la première lecture au niveau du sol ; les lectures suivantes vont de {low} à {high} K.',
  'bi.atmosphere.site': 'Latitude lue dans : {title}, DOI {doi}.',
  'bi.atmosphere.altitude': 'Au-dessus de 1 bar',
  'bi.atmosphere.pressure': 'Pression',
  'bi.atmosphere.temperature': 'Température',
  'bi.atmosphere.local':
    'Un seul point du globe, latitude {min}° à {max}°, traversé le {date}. L’article de l’équipe le situe au bord d’une tache chaude à 5 µm de la bande équatoriale nord.',
  'bi.atmosphere.adjusted':
    'À partir de {altitude}, l’équipe a ajusté l’adiabatique sèche aux données : ces lignes ne sont pas des points mesurés.',
  'bi.atmosphere.citation':
    '{authors} ({year}), {title}, NASA Planetary Data System, DOI {doi}. {reference} Lu le {date}.',
  'bi.atmosphere.absent':
    'Aucun profil de température et de pression de la basse atmosphère n’est publié en données au Planetary Data System de la NASA pour cette planète : {count} collections lues le {date}, aucune n’en est un.',
  'bi.missions.countAtDate': '{count}, dont {active} à cette date',
  'bi.missions.countAllAtDate': '{count}, toutes à cette date',
  'bi.missions.none':
    'Aucune mission de cette archive ne déclare ce corps parmi ses cibles.',
  'bi.missions.span': 'du {from} au {to}',
  'bi.missions.spanUndeclared': 'dates non déclarées',
  'bi.missions.spanEndOnly': 'jusqu’au {to}, début non déclaré',
  'bi.missions.spanOpen': 'depuis le {from}, fin non déclarée',
  'bi.missions.atDate': 'avait commencé à la date de la scène',
  'bi.missions.note':
    'Ce que l’archive du PDS déclare pour chaque mission : l’intervalle de ses données et les corps qu’elle prend pour cibles, lu le {date}. Une cible déclarée n’est pas un relevé d’observations, et le début est celui du projet, pas le lancement.',
  'bi.instruments.investigations': 'Investigations où elle figure',
  'bi.instruments.hostEmpty': '(aucun instrument déclaré)',
  'bi.instruments.absent':
    'L’archive du PDS ne déclare ici aucune investigation, et donc aucun instrument.',
  'bi.instruments.absentNote': 'Lu dans l’archive du PDS le {date}.',
  'bi.instruments.pageNote':
    'Noms des instruments : {publisher}, page lue le {date}. L’archive du PDS ne connaît pas cet engin. À lire :',
  'bi.instruments.note':
    'Ce que l’archive du PDS déclare que cette sonde embarque, lu le {date}. Chaque nom est celui que l’archive publie, et l’identifiant sous lui en est la citation.',
  'place.marker.hint':
    'Vue tournée vers ce lieu. Approchez-vous pour voir les noms de la surface.',
  'place.marker.announce':
    '{place}, {body} : la vue est tournée vers ce lieu. Approchez-vous pour voir les noms de la surface.',
  'bi.places.count':
    '{observed} observées sur {evaluated} évaluées dans le jeu ODE publié.',
  'bi.places.countNamed': '{named} nommées dans le catalogue UAI.',
  'bi.places.search': 'Formation nommée',
  'bi.places.hint':
    'Saisissez le nom d’une formation pour voir quels orbiteurs l’ont observée.',
  'bi.places.unknown': 'Aucune formation de ce corps ne porte ce nom.',
  'bi.places.none':
    'Aucune empreinte publiée par l’Orbital Data Explorer ne touche cette formation.',
  'bi.places.notEvaluated':
    'Cette formation n’a pas été évaluée dans le jeu de données ODE actuellement publié.',
  'bi.places.unavailable':
    'Les observations de cette formation n’ont pas pu être chargées.',
  'bi.places.observations': 'Observations : {count}, {span}',
  'bi.places.observationsUndated': 'Observations : {count}, dates non publiées',
  'bi.places.firstLabel': 'Première observation (étiquette PDS)',
  'bi.places.announce': '{name}, instruments : {count}',
  'bi.places.uncovered':
    'Les empreintes des observations n’ont été trouvées, dans l’Orbital Data Explorer de la NASA, que pour ces corps : {bodies}. Aucun service public d’empreintes n’a été trouvé pour ce corps.',
  'bi.cities.label': 'Villes en 3D',
  'bi.cities.hint':
    'Villes dont les bâtiments sont dessinés en 3D quand on s’approche. Choisissez-en une pour y plonger.',
  'bi.cities.go': 'Plonger sur {city}',
  'bi.cities.diving': 'Plongée sur {city}',
  'bi.notable.label': 'Lieux remarquables',
  'bi.notable.hint':
    'Des lieux nommés par l’UAI qui valent le détour. Choisissez-en un pour y plonger ; la note dit pourquoi, et d’où elle vient.',
  'bi.notable.go': 'Plonger sur {place}',
  'bi.notable.diving': 'Plongée sur {place}',
  'bi.notable.sources': 'Références',
  'bi.notable.iau': 'Fiche UAI',
  'bi.cities.night':
    'Il fait nuit à cet endroit, à la date affichée : seule la lueur de la ville éclaire le sol.',
  'bi.notable.night':
    'Il fait nuit à cet endroit, à la date affichée : le sol reste noir.',
  'bi.notable.morning': 'Aller au prochain matin ici',
  'bi.notable.polar':
    'En cette saison, le Soleil ne monte presque pas à cet endroit : le sol reste sombre.',
  'bi.landing.label': 'Sites d’atterrissage',
  'bi.walk.show': 'Voir les pas des astronautes',
  'bi.walk.state':
    '{people}, {day}. Chaque trait relie les endroits où l’un d’eux s’est tenu, retrouvés sur les photos, les films et les paroles de la mission. Revenez à ce jour-là et accélérez l’horloge : ils marchent.',
  'bi.walk.drove':
    'Le trait vert est la route de leur voiture ; quand ils sont à bord, leur propre trait s’interrompt.',
  'bi.walk.untimed': 'Les heures de {people} ce jour-là ne sont pas publiées.',
  'bi.walk.before': 'À cette date, personne n’a encore marché ici.',
  'bi.route.show': 'Voir sa route',
  'bi.route.state':
    'Au {day} : {distance} parcourus en {sols} jours martiens. Tracé :',
  'bi.route.partial':
    'Sa dernière position publiée ; il a roulé plus loin ensuite.',
  'bi.route.before': 'À cette date, {rover} n’est pas encore arrivé sur Mars.',
  'bi.landing.hint':
    'Où les engins se sont posés, dans l’ordre des dates. Choisissez-en un pour y plonger. L’engin lui-même n’est pas dessiné.',
  'bi.landing.image':
    'À cet endroit, l’image du sol descend à {metres} m par pixel. Le bandeau de la source donne sa date, qui n’est pas celle de l’atterrissage.',
  'bi.landing.noImage':
    'Pas d’image fine en ce point précis : c’est la carte générale de ce monde que vous voyez.',
  'bi.impact.label': 'Points d’impact',
  'bi.impact.hint':
    'Ce qui est tombé sur la Lune, là où on l’a retrouvé : étages de fusée écrasés exprès, sondes en fin de mission, atterrissages manqués. LRO en a photographié les traces, sauf pour LCROSS, tombé dans une ombre où aucun appareil ne voit. Dans l’ordre des dates.',
  'bi.impact.image':
    'À cet endroit, l’image du sol descend à {metres} m par pixel. Le bandeau de la source donne sa date, qui n’est pas celle de l’impact.',
  'bi.impact.hintOther':
    'Ce qui est tombé sur ce monde, dans l’ordre des dates. L’engin lui-même n’est pas dessiné.',
  'bi.landing.within':
    'La source le situe à {km} km près : l’engin est quelque part dans ce cercle.',
  'bi.landing.noMargin':
    'La source ne donne pas de marge d’erreur pour cette position.',
  'bi.landing.position': 'Position',
  'bi.cities.name.lyon-bdtopo': 'Lyon',
  'bi.cities.name.marseille-bdtopo': 'Marseille',
  'bi.cities.name.toulouse-bdtopo': 'Toulouse',
  'bi.cities.name.nice-bdtopo': 'Nice',
  'bi.cities.name.bordeaux-bdtopo': 'Bordeaux',
  'bi.cities.name.lille-bdtopo': 'Lille',
  'bi.cities.name.nantes-bdtopo': 'Nantes',
  'bi.cities.name.strasbourg-bdtopo': 'Strasbourg',
  'bi.cities.name.montpellier-bdtopo': 'Montpellier',
  'bi.cities.name.rennes-bdtopo': 'Rennes',
  'bi.cities.name.grenoble-bdtopo': 'Grenoble',
  'bi.cities.name.toulon-bdtopo': 'Toulon',
  'bi.cities.name.dijon-bdtopo': 'Dijon',
  'bi.cities.name.angers-bdtopo': 'Angers',
  'bi.cities.name.reims-bdtopo': 'Reims',
  'bi.cities.name.nimes-bdtopo': 'Nîmes',
  'bi.cities.name.saintetienne-bdtopo': 'Saint-Étienne',
  'bi.cities.name.newyork-opendata': 'New York',
  'bi.cities.name.london-overture': 'Londres',
  'bi.cities.name.amsterdam-3dbag': 'Amsterdam',
  'bi.cities.name.rotterdam-3dbag': 'Rotterdam',
  'bi.cities.name.denhaag-3dbag': 'La Haye',
  'bi.cities.name.utrecht-3dbag': 'Utrecht',
  'bi.cities.name.eindhoven-3dbag': 'Eindhoven',
  'bi.cities.name.chicago-overture': 'Chicago',
  'bi.cities.name.singapore-overture': 'Singapour',
  'bi.cities.name.sydney-overture': 'Sydney',
  'bi.cities.name.tokyo-plateau': 'Tokyo',
  'bi.cities.name.osaka-plateau': 'Osaka',
  'bi.cities.name.kyoto-plateau': 'Kyoto',
  'bi.cities.name.vienna-fmzk': 'Vienne',
  'bi.cities.name.munich-lod2': 'Munich',
  'bi.cities.name.cologne-lod2': 'Cologne',
  'bi.cities.name.sanfrancisco-datasf': 'San Francisco',
  'bi.cities.name.boston-bpda': 'Boston',
  'bi.cities.name.toronto-massing': 'Toronto',
  'bi.cities.name.buenosaires-tejido': 'Buenos Aires',
  'bi.cities.name.melbourne-footprints': 'Melbourne',
  'bi.cities.name.losangeles-overture': 'Los Angeles',
  'bi.cities.name.miami-overture': 'Miami',
  'bi.cities.name.seattle-overture': 'Seattle',
  'bi.cities.name.lasvegas-overture': 'Las Vegas',
  'bi.cities.name.saopaulo-overture': 'São Paulo',
  'bi.cities.name.warsaw-overture': 'Varsovie',
  'bi.cities.name.stockholm-overture': 'Stockholm',
  'bi.cities.name.prague-overture': 'Prague',
  'bi.cities.name.oslo-overture': 'Oslo',
  'bi.cities.name.paris-bdtopo': 'Paris',
  'bi.cities.name.berlin-lod2': 'Berlin',
  'bi.cities.name.nairobi-overture': 'Nairobi',
  'bi.places.note':
    'Empreintes lues dans l’Orbital Data Explorer de la NASA (PDS Geosciences Node), produits créés jusqu’au {date}. Un produit dont l’empreinte couvre aussi l’antipode de la formation, comme une carte globale, n’est pas compté.',
  'inspect.title': 'Météo en un point',
  'inspect.hint.pick':
    'Cliquez ou touchez le globe, ou saisissez des coordonnées, pour lire les couches actives.',
  'inspect.hint.noLayers':
    'Aucune couche inspectable n’est active. Activez une couche de modèle (température, pression, humidité, pluie, nuages ou vent) dans le panneau météo. L’inspecteur n’en active jamais une pour vous.',
  'inspect.hint.images':
    'Les couches satellite et NASA GIBS sont des images : elles ne sont pas lues ici.',
  'inspect.lat': 'Latitude',
  'inspect.lon': 'Longitude',
  'inspect.go': 'Lire ce point',
  'inspect.center': 'Utiliser le centre de la vue',
  'inspect.offGlobe': 'Le centre de la vue n’est pas sur le globe.',
  'inspect.badCoords':
    'Saisissez une latitude de −90 à 90 et une longitude de −180 à 180.',
  'inspect.details': 'Source et date',
  'inspect.expand': 'Afficher la carte complète',
  'inspect.collapse': 'Réduire',
  'inspect.about': 'À propos de ces valeurs',
  'inspect.summary': 'Lectures en ce point',
  'inspect.caveat':
    'Les valeurs sont interpolées depuis une grille de modèle. Ce n’est pas une mesure à cet endroit précis.',
  'inspect.selected': 'Point choisi : {lat}, {lon}.',
  'inspect.var.temperature': 'Température (2 m)',
  'inspect.var.pressure': 'Pression au niveau de la mer',
  'inspect.var.humidity': 'Humidité relative',
  'inspect.var.precipitation': 'Précipitations',
  'inspect.var.cloudCover': 'Couverture nuageuse (modèle)',
  'inspect.var.wind': 'Vent (10 m)',
  'inspect.msg.missing': 'Aucune valeur dans le modèle en ce point.',
  'inspect.msg.outOfCoverage': 'Hors de la couverture de la grille.',
  'inspect.msg.stale':
    'Périmé : la grille chargée décrit une autre heure, aucune valeur n’est donc affichée.',
  'inspect.msg.staleError':
    'La mise à jour a échoué. La grille chargée décrit une autre heure, aucune valeur n’est donc affichée.',
  'inspect.msg.updating': 'Mise à jour pour la nouvelle date…',
  'inspect.msg.outOfRange': 'Cette date est hors de la plage du modèle.',
  'inspect.msg.error': 'Les données n’ont pas pu être chargées.',
  'inspect.msg.loading': 'Chargement…',
  'inspect.wind.calm': 'Calme : pas de direction significative',
  'inspect.wind.from': 'Provenance : {dir} · {deg}°',
  'inspect.dir.N': 'N',
  'inspect.dir.NE': 'NE',
  'inspect.dir.E': 'E',
  'inspect.dir.SE': 'SE',
  'inspect.dir.S': 'S',
  'inspect.dir.SW': 'SO',
  'inspect.dir.W': 'O',
  'inspect.dir.NW': 'NO',
  'inspect.precip.rate': 'Taux instantané (GFS)',
  'inspect.precip.accumulation': 'Cumul sur l’heure précédente',
  'inspect.precip.none': 'Aucune précipitation',
  'inspect.meta.source': 'Source',
  'inspect.meta.nature': 'Nature',
  'inspect.meta.effective': 'Valable pour',
  'inspect.meta.requested': 'Heure demandée',
  'inspect.meta.offset': '{h} h par rapport à l’heure demandée',
  'inspect.meta.grid': 'Grille',
  'inspect.meta.gridValue': 'grille de {step}°, interpolée',
  'craft.approach': 'Approcher dans la scène',
  'craft.approachNeedsExplo':
    'Approcher dans la scène demande le mode Explo (distances vraies).',
  'craft.presence.shown':
    '{name} : modèle posé à la position réelle. Taille agrandie et orientation illustratives, ce ne sont pas des mesures.',
  'craft.presence.loading': 'Chargement du modèle de {name}…',
  'craft.presence.failed':
    'Le modèle de {name} n’a pas pu être chargé : seul son repère est affiché.',
  'craft.presence.unavailable':
    '{name} n’a pas de position à cette date : aucun modèle n’est affiché.',
  'craft.presence.hidden':
    'Modèle de {name} masqué : seul son repère est affiché.',
  'craft.presence.pending':
    '{name} : un modèle 3D existe mais il est trop petit pour être vu d’ici.',
  'craft.presence.retry': 'Réessayer',
  'craft.presence.suspended':
    '{name} : le modèle 3D n’existe qu’à l’échelle vraie. Passez en mode Exploration pour le voir.',
  'craft.presence.goExplo': 'Passer en Exploration',
  'craft.presence.noModel':
    '{name} : position réelle, repère seul. Galaxy n’en a pas de modèle 3D fiable, donc aucun n’est dessiné.',
  'craft.presence.hide': 'Masquer le modèle',
  'craft.presence.show': 'Afficher le modèle',
  'craft.presence.fill': 'Éclairage de lecture (non physique)',
  'craft.presence.leave': 'Retour à la vue d’ensemble',
  'webxr.menu.title': 'Destinations',
  'webxr.menu.hint':
    'Visez, puis gâchette ou pincement · Fermer : prise gauche',
  'webxr.tour.next':
    'Gâchette gauche : suivant · Prise gauche : fermer la visite',
  'webxr.tour.wait': 'La visite continue d’elle-même',
  'webxr.tour.craftSkipped': 'Approche et inspection d’un engin : pas en VR.',
  'webxr.tour.viewSkipped': 'Point de vue demandé : non reproduit en VR.',
  'webxr.tour.diveSkipped': 'Plongée sur un lieu : non montrée en VR.',
  'webxr.tour.placeSkipped': 'Objet non atteignable en VR : vous restez ici.',
  'webxr.tour.more':
    'Gâchette gauche : la suite · Prise gauche : fermer la visite',
  'craft.presence.announceShown': 'Modèle de {name} affiché dans la scène',
  'craft.button': 'Inspecter en 3D',
  'craft.issButton': 'Inspecter l’ISS en 3D',
  'craft.hubbleButton': 'Inspecter Hubble en 3D',
  'craft.aquaButton': 'Inspecter le satellite Aqua en 3D',
  'craft.terraButton': 'Inspecter le satellite Terra en 3D',
  'craft.noModel':
    'Aucun modèle 3D fiable de cette sonde n’est disponible ici : rien n’est dessiné plutôt qu’une forme inventée.',
  'craft.title': '{name} : inspection en 3D',
  'craft.close': 'Fermer l’inspection',
  'craft.reset': 'Réinitialiser la vue',
  'craft.loading': 'Chargement du modèle 3D…',
  'craft.failed':
    'Le modèle 3D n’a pas pu être chargé. La scène est inchangée.',
  'craft.unavailable':
    'L’inspection en 3D n’est pas disponible : le contexte graphique ne répond pas.',
  'craft.help':
    'Glissez ou utilisez les flèches pour tourner le modèle. Molette, pincement ou touches + et - pour zoomer. Origine réinitialise la vue, Échap la ferme.',
  'craft.scale':
    'Échelle de présentation : l’engin est montré agrandi ici pour pouvoir être inspecté. Dans la scène astronomique, il est aussi montré à une taille agrandie fixe, à sa position réelle ; aucune des deux tailles n’est sa taille réelle.',
  'craft.fidelity':
    'Modèle représentatif de la collection 3D Resources de la NASA. Ses proportions et ses détails sont ceux du fichier : ce projet ne les a pas vérifiés sur des plans d’ingénierie.',
  'craft.rights':
    'La NASA indique que les contenus servant à rendre des modèles 3D ne sont généralement pas soumis au droit d’auteur aux États-Unis (NASA Images and Media Usage Guidelines, lu le 2026-11-23). Aucun soutien de la NASA n’est suggéré.',
  'craft.parts': 'Pièces nommées dans le fichier',
  'craft.partsNone':
    'Ce modèle est un seul bloc : son fichier ne nomme pas de pièces séparées.',
  'craft.instruments': 'Instruments déclarés dans l’archive PDS',
  'craft.instrumentsNoteFrom':
    'Source de la liste : {publisher}. Le modèle 3D ne dit pas où se trouve chaque instrument.',
  'craft.instrumentsNote':
    'La liste vient du registre de contexte du PDS, pas du modèle 3D : le modèle ne dit pas où se trouve chaque instrument.',
  'craft.provenance': 'Provenance',
  'craft.source': 'Fichier source',
  'craft.credit': 'Crédit : {credit}',
  'craft.file': '{kb} ko, {tris} triangles, SHA-256 {hash}…',
  'craft.derived':
    'Fichier servi dérivé du fichier de la NASA (SHA-256 {hash}…) : {count} références de textures que la NASA ne publie pas ont été retirées. Rien n’a été ajouté ni inventé.',
  'craft.omitted':
    'Présentation : {count} pièces du fichier de la NASA, flottant à l’écart de l’engin ({tris} triangles), ne sont pas affichées. Le fichier servi n’est pas modifié.',
  'craft.dimensionsNote':
    'Dimensions documentées, lues à la source nommée : elles ne sont pas mesurées sur le modèle, qui est montré à une autre échelle, agrandie.',
  'craft.dimension': '{label} : {value} m, source :',
  'craft.opened': 'Inspection de {name} en 3D.',
  'craft.closed': 'Retour à la vue précédente.',
  'craft.partOn': '{part} mise en évidence.',
  'craft.partOff': 'Mise en évidence retirée.',
  'sat.kind': 'Objet en orbite',
  'sat.group.stations': 'Groupe : stations spatiales',
  'sat.group.visual': 'Groupe : objets les plus brillants',
  'sat.unknown': 'non publié',
  'sat.norad': 'Numéro de catalogue NORAD',
  'sat.designator': 'Désignation internationale (COSPAR)',
  'sat.period': 'Période orbitale',
  'sat.minutes': '{n} min',
  'sat.altitudes': 'Altitude, du périgée à l’apogée',
  'sat.altitudesValue': '{perigee} à {apogee} km',
  'sat.inclination': 'Inclinaison',
  'sat.eccentricity': 'Excentricité',
  'sat.epoch': 'Époque des éléments',
  'sat.validity': 'Éléments valables',
  'sat.validityValue': 'du {from} au {to}',
  'sat.altitude': 'Altitude maintenant (SGP4)',
  'sat.km': '{n} km',
  'sat.speed': 'Vitesse maintenant (SGP4)',
  'sat.kmPerS': '{n} km/s',
  'sat.over': 'Au-dessus de (SGP4)',
  'sat.outside':
    'À la date de la scène, ces éléments sont hors de leur validité : l’objet n’est pas dessiné plutôt que dessiné au mauvais endroit.',
  'sat.model.iss':
    'L’ISS a un modèle 3D (NASA 3D Resources). On peut l’inspecter ou s’en approcher dans la scène : il est montré à une taille agrandie fixe, à sa position calculée.',
  'sat.model.hubble':
    'Le télescope spatial Hubble a un modèle 3D (NASA 3D Resources). On peut l’inspecter ou s’en approcher dans la scène : il est montré à une taille agrandie fixe, à sa position calculée.',
  'sat.model.aqua':
    'Le satellite Aqua (système d’observation de la Terre de la NASA) a un modèle 3D (NASA 3D Resources). On peut l’inspecter ou s’en approcher dans la scène : il est montré à une taille agrandie fixe, à sa position calculée.',
  'sat.model.terra':
    'Le satellite Terra (système d’observation de la Terre de la NASA) a un modèle 3D (NASA 3D Resources). On peut l’inspecter ou s’en approcher dans la scène : il est montré à une taille agrandie fixe, à sa position calculée.',
  'sat.model.none':
    'Pas de modèle 3D pour cet objet : il reste un point plutôt qu’une forme inventée.',
  'sat.source':
    'Éléments de CelesTrak (18th Space Defense Squadron), lus le {date} UTC par le service de données de Galaxy et propagés par SGP4. L’erreur croît de quelques kilomètres par jour autour de l’époque. Altitude, vitesse et position sont calculées, pas mesurées.',
  'sat.opened': '{name} : fiche du satellite ouverte.',
  'sat.search.label': 'Trouver un satellite',
  'sat.search.placeholder': 'Saisir un nom, par exemple ISS',
  'sat.follow': 'Suivre cet objet',
  'sat.unfollow': 'Arrêter le suivi',
  'sat.following':
    "{name} : la caméra suit l'objet. Tournez, zoomez ou arrêtez le suivi à tout moment.",
  'sat.followChip': 'Suivi de {name}',
  'sat.followEnded': '{name} : suivi arrêté.',
  'sat.followEndedOutside':
    '{name} : suivi arrêté, les éléments ne sont plus valables à cette date.',
  'sat.followEndedNoSolution':
    "{name} : suivi arrêté, SGP4 n'a pas de position pour cette date.",
  'sat.path':
    "Trace de l'orbite : une période en avant de la date de la scène, calculée par SGP4 à partir des éléments. Elle n'est pas mesurée, et aucune trace du passé n'est dessinée. Les flèches montrent le sens du déplacement.",
  'sat.pathTruncated':
    "La trace s'arrête là où les éléments cessent d'être valables.",
  'sx.open': 'Explorer ce système',
  'sx.unavailable': "L'exploration du système n'a pas pu être chargée.",
  'sx.title': 'Le système {name}',
  'sx.back': 'Retour au voisinage',
  'sx.reset': 'Tout le système',
  'sx.compare': 'Comparer au Système solaire',
  'sx.scale':
    'Une unité vaut une unité astronomique (la distance Terre-Soleil). Les orbites sont dessinées de face.',
  'sx.field': 'Champ de vue : {au} UA de large',
  'sx.help':
    'Glisser pour tourner, molette ou pincement pour zoomer, toucher une étoile ou une orbite. Clavier : flèches pour tourner, + et - pour zoomer, Origine pour tout le système, Échap pour revenir au voisinage. La liste donne le même accès.',
  'sx.list': 'Dans ce système',
  'sx.listStar': '{name} (étoile)',
  'sx.listPlanet': '{name} (planète)',
  'sx.listPlanetNoOrbit': '{name} (planète, orbite non dessinée)',
  'sx.opened':
    'Système {name} ouvert : {stars} étoiles au catalogue, {planets} planètes cataloguées.',
  'sx.selected': '{name} choisie',
  'sx.closed': 'Retour au voisinage solaire.',
  'sx.archiveUnavailable':
    "L'archive des planètes n'a pas pu être lue : seules les étoiles sont montrées.",
  'sx.doc.noPlanets':
    "Aucune orbite à dessiner : l'archive ne liste aucune planète pour ce système (instantané du {date}). Cela ne veut pas dire qu'il n'en a pas.",
  'sx.doc.noAxis':
    "Aucune orbite à dessiner : ses planètes n'ont ni demi-grand axe ni masse d'étoile pour en dériver un. Leurs données sont dans la liste.",
  'sx.missingHosts':
    "Reconnus dans la couche du ciel mais absents de l'instantané détaillé : {hosts}.",
  'sx.star.separation': 'Séparation projetée avec {name}',
  'sx.star.separationValue':
    '{au} UA (dérivée des positions du catalogue : un minimum, la distance le long de la ligne de visée est inconnue)',
  'sx.star.teff': 'Température effective',
  'sx.star.radius': 'Rayon',
  'sx.star.mass': 'Masse',
  'sx.star.noHost':
    "Aucune planète de l'archive n'est attribuée à cette étoile.",
  'sx.star.hostOf':
    'NASA Exoplanet Archive : hôte « {host} », {count} planètes cataloguées dessinées ou listées ici.',
  'sx.star.trueSize':
    "L'étoile est dessinée à son rayon publié ; son point garde une taille constante à l'écran pour la retrouver de loin.",
  'sx.star.archiveStars':
    "L'archive compte {n} étoiles dans ce système ; le catalogue du voisinage en regroupe {m} ici (une compagne à plus d'une minute d'arc a son propre repère).",
  'sx.planet.star': 'Étoile hôte',
  'sx.planet.eccentricity': 'Excentricité',
  'sx.planet.eccZero': "0 (publiée ; souvent fixée à zéro par l'ajustement)",
  'sx.planet.eccUnknown':
    "non publiée : l'orbite est un cercle en tirets à son demi-grand axe",
  'sx.planet.range': "Distance à l'étoile",
  'sx.planet.rangeValue': 'de {q} à {Q} UA',
  'sx.planet.inclination': 'Inclinaison',
  'sx.planet.mass': 'Masse',
  'sx.planet.noOrbit':
    "Ni demi-grand axe ni masse d'étoile pour en dériver un : l'orbite n'est pas dessinée.",
  'sx.planet.position':
    "La position de la planète sur son orbite n'est pas connue : son nom marque l'orbite, pas la planète.",
  'sx.planet.radiusCalculated':
    "Son rayon n'a pas été mesuré : l'archive le calcule à partir de la masse.",
  'sx.planet.controversial': "L'archive signale cette planète comme contestée.",
  'sx.planet.circumbinary':
    "L'archive la classe comme circumbinaire (en orbite autour de deux étoiles).",
  'sx.tag.calculated': "valeur calculée par l'archive",
  'sx.tag.zoneInput': 'donnée d’entrée calculée par l’archive',
  'sx.tag.derived': 'valeur dérivée ici, troisième loi de Kepler',
  'sx.tag.minimum': 'masse minimale, m sin i',
  'sx.tag.trueMass': 'masse',
  'sx.unit.kelvin': '{v} K',
  'sx.unit.solarRadii': '{v} rayons solaires',
  'sx.unit.solarMasses': '{v} masses solaires',
  'sx.unit.earthMasses': '{v} masses terrestres',
  'sx.unit.degrees': '{v}°',
  'sx.table.title': 'Comparer les planètes',
  'sx.table.planet': 'Planète',
  'sx.table.caption':
    'Période en jours, demi-grand axe en UA, masse en masses terrestres, rayon en rayons terrestres. † calculé par l’archive ; ‡ dérivé ici (troisième loi de Kepler) ; ≥ masse minimale (m sin i) ; un tiret : non publié.',
  'sx.compare.note':
    'Cercles gris en tirets : les orbites des planètes du Système solaire à la même échelle (demi-grands axes, NSSDCA), centrées sur {name}.',
  'sx.compare.ring': '{name} (Système solaire)',
  'sx.hz': 'Zone habitable (calculée)',
  'sx.hz.note':
    'Bandes vertes : la zone habitable calculée ici (Kopparapu et al. 2014, modèle climatique d’une planète semblable à la Terre), dessinée autour de {name}. Pâle : limites optimistes (Mars ancienne à Vénus récente) ; marquée : limites conservatrices. C’est une plage de modèle, pas une mesure ni un verdict d’habitabilité. La luminosité est elle-même dérivée du rayon et de la température de l’étoile. Seule l’étoile hôte est comptée : la lumière d’une étoile compagne est ignorée. Une planète dans la zone n’est pas pour autant habitable.',
  'sx.hz.zone': 'Zone habitable (calculée)',
  'sx.hz.zoneValue': '{a} à {b} UA conservatrice ; {c} à {d} UA optimiste',
  'sx.hz.unavailable':
    'Non calculée : l’archive ne publie pas le rayon et la température de cette étoile, ou la température sort de 2600 à 7200 K (validité du modèle).',
  'sx.hz.insolation': 'Lumière reçue (calculée)',
  'sx.hz.insolationValue':
    '{v} fois celle de la Terre, au demi-grand axe ; moyenne sur une orbite {m} fois',
  'sx.hz.place': 'Par rapport à la zone habitable',
  'sx.hz.insolationAxis':
    '{v} fois celle de la Terre, au demi-grand axe (excentricité non publiée : pas de moyenne sur l’orbite)',
  'sx.hz.placeValue':
    '{p} ; jugé au demi-grand axe, une orbite excentrique peut sortir de la zone',
  'sx.hz.circumbinary':
    'Non calculée : ces planètes tournent autour d’un couple d’étoiles, ce que ce modèle à une étoile ne couvre pas.',
  'sx.hz.place.tooHot': 'plus près que la limite interne optimiste',
  'sx.hz.place.optimisticInner':
    'dans la zone optimiste, en deçà de la conservatrice',
  'sx.hz.place.conservative': 'dans la zone conservatrice',
  'sx.hz.place.optimisticOuter':
    'dans la zone optimiste, au-delà de la conservatrice',
  'sx.hz.place.tooCold': 'plus loin que la limite externe optimiste',
  'sx.res.near': 'proche de {p}:{q} (écart de {d} %)',
  'sx.res.label': 'Rapport de période',
  'sx.res.in': '{r} avec la planète intérieure suivante ({name})',
  'sx.res.out': '{r} avec la planète extérieure suivante ({name})',
  'sx.res.note':
    'Les rapports de périodes n’utilisent que des périodes orbitales publiées. « Proche de » veut dire à moins de 1 % d’un rapport de petits entiers, ce qui n’est pas une résonance : il faudrait l’angle résonant, qui exige des longitudes orbitales que cette archive ne donne pas ici. Un rapport tiré au hasard tombe aussi près d’une de ces fractions dans environ {v} % des cas, si les rapports étaient tirés log-uniformément entre 1,05 et 6. Cela illustre la proximité sous cette hypothèse ; ce n’est ni une probabilité astrophysique ni une probabilité de résonance.',
  'sx.read.title': 'Comment lire cette vue',
  'sx.read.measured':
    'Mesuré : la position, la distance et le mouvement des étoiles (Gaia DR3 ou HYG), et la séparation projetée entre deux étoiles du système.',
  'sx.read.catalogued':
    "Catalogué : les planètes et leurs orbites, de la NASA Exoplanet Archive (instantané du {date}). Chaque valeur dit quand l'archive l'a calculée au lieu de la tirer d'une publication.",
  'sx.read.derived':
    "Dérivé ici : un demi-grand axe calculé à partir de la période et de la masse de l'étoile (troisième loi de Kepler), signalé comme tel.",
  'sx.read.illustrative':
    "Illustratif : les orbites sont dessinées de face car leur orientation sur le ciel n'est pas publiée (le nœud jamais, l'inclinaison rarement) ; une bande va de la plus petite à la plus grande distance à l'étoile ; un cercle en tirets signifie une excentricité non publiée ; les couleurs ne servent qu'à distinguer les orbites.",
  'sx.read.unknown':
    "Inconnu : la position de chaque planète sur son orbite, l'inclinaison des orbites, la distance entre les étoiles le long de la ligne de visée. Rien n'est dessiné pour cela.",
  'sx.sources':
    'Étoiles : catalogue du voisinage (Gaia DR3 ou HYG). Planètes et étoile hôte : NASA Exoplanet Archive, table pscomppars, instantané du {date}.',
  'sx.sourcesStars': 'Étoiles : catalogue du voisinage (Gaia DR3 ou HYG).',
  'sx.star.spectral': 'Type spectral (catalogue du voisinage)',
  'sx.star.spectralArchive': 'Type spectral (archive)',
  'sx.backSky': 'Retour au ciel',
  'sx.closedSky': 'Retour au ciel.',
  'sx.unknownHost':
    "Ce système planétaire n'est pas dans le catalogue du ciel : l'exploration ne s'ouvre pas.",
  'sx.star.distanceArchive': 'Distance au Soleil (archive)',
  'sx.star.originArchive':
    "Étoile connue de la seule NASA Exoplanet Archive (elle n'est pas dans le catalogue du voisinage) : ses autres étoiles, s'il y en a, ne sont pas placées, car l'archive en donne le nombre, pas les positions.",
  'sx.star.circumbinary':
    "Au moins une planète tourne ici autour d'un COUPLE d'étoiles (circumbinaire dans l'archive) : son orbite est dessinée autour du centre du système, et aucune étoile seule n'y est dessinée, car les positions des deux étoiles ne sont pas dans les données.",
  'sx.star.archiveStarsSky': "L'archive compte {n} étoiles dans ce système.",
  'sx.helpSky':
    'Glisser pour tourner, molette ou pincement pour zoomer, toucher une étoile ou une orbite. Clavier : flèches pour tourner, + et - pour zoomer, Origine pour tout le système, Échap pour revenir au ciel. La liste donne le même accès.',
  'sx.read.measuredSky':
    "Publié : la distance du système et les paramètres de son étoile hôte, tels que l'archive les donne.",
  'sx.sourcesSky':
    'Étoile et planètes : NASA Exoplanet Archive, table pscomppars, instantané du {date}.',
  'obs.label': 'Poursuivre l’observation',
  'obs.tour': 'Visite guidée : {title}',
  'obs.tourPlace': 'Visite guidée : {title} ({place})',
  'obs.orbit': '{probe}, en orbite dès le {date}',
  'obs.contact': '{probe}, au contact du corps le {date}',
  'obs.flyby': '{probe}, survol le {date}',
  'obs.mission': '{probe}, mission déclarée pour ce corps',
  'obs.missionFrom': '{probe}, auprès de ce corps dès le {date}',
  'obs.bodyOrbit': '{body} : mise en orbite le {date}',
  'obs.bodyContact': '{body} : contact le {date}',
  'obs.bodyFlyby': '{body} : plus courte distance le {date}',
  'obs.bodyMission': '{body} : cible de la mission',
  'obs.bodyMissionFrom': '{body} : auprès de ce corps dès le {date}',
  'obs.seen': 'Voir le côté photographié par la sonde, éclairé comme le {date}',
  'obs.seenFrom': 'La voir comme {probe} le {date}',
  'obs.inspect': 'Inspecter {probe} en 3D',
  'obs.event': 'Prochain événement : {event}, le {date}',
  'earthEvents.fireballs.label': 'Boules de feu (NASA/JPL)',
  'earthEvents.fireballs.note':
    'Les plus gros météores vus par les capteurs du gouvernement américain pendant les {days} jours qui précèdent la date de la scène. Le cercle grandit avec l’énergie, en kilotonnes de TNT (kt). La liste n’est pas complète, et la NASA n’a pas vérifié chaque événement. La masse est calculée d’après l’énergie et la vitesse.',
  'earthEvents.fireballs.altitude': 'éclat à {altitude} d’altitude',
  'earthEvents.fireballs.speed': '{speed} km/s',
  'earthEvents.fireballs.mass': 'environ {mass} t',
  'earthEvents.meteorites.label': 'Météorites (Muséum de Londres)',
  'earthEvents.meteorites.note':
    'Les pierres du ciel qu’on a vues tomber puis retrouvées, depuis l’an 861, les plus lourdes découvertes par hasard (une tonne ou plus), et celles de la Lune et de Mars. Seules celles connues à la date de la scène sont dessinées : remontez le temps, et la carte se vide. Le cercle grandit avec le poids. Le catalogue s’arrête en juin 2002.',
  'earthEvents.meteorites.search': 'Chercher une météorite par son nom',
  'earthEvents.meteorites.stone': 'pierre',
  'earthEvents.meteorites.iron': 'fer',
  'earthEvents.meteorites.mixed': 'pierre et fer',
  'earthEvents.meteorites.seen': 'vue en train de tomber',
  'earthEvents.meteorites.found': 'trouvée',
  'earthEvents.meteorites.moon': 'venue de la Lune',
  'earthEvents.meteorites.mars': 'venue de Mars',
  'earthEvents.meteorites.vesta': 'venue sans doute de Vesta',
  'earthEvents.meteorites.unweighed': 'poids non publié',
  'earthEvents.cyclones.label': 'Ouragans, typhons, cyclones',
  'earthEvents.cyclones.note':
    'Un seul phénomène, trois noms : il change avec l’océan. D’abord ceux de la date affichée, puis les plus forts depuis 2000. Leur route rougit avec le vent, sur la même échelle américaine partout.',
  'earthEvents.cyclones.none':
    'Aucune tempête de cette force à cette date. Les plus fortes depuis 2000 :',
  'earthEvents.cyclones.search': 'Chercher une tempête par son nom',
  'earthEvents.cyclones.unnamed': 'Sans nom',
  'earthEvents.cyclones.hurricane': 'ouragan de catégorie {category}',
  'earthEvents.cyclones.typhoon': 'typhon de catégorie {category}',
  'earthEvents.cyclones.cyclone': 'cyclone de catégorie {category}',
  'earthEvents.cyclones.wind': 'vent jusqu’à {wind}',
  'earthEvents.cyclones.land': 'jusqu’à {wind} au-dessus d’une terre',
  'earthEvents.cyclones.days': '{days} jours de vie',
  'earthEvents.cyclones.provisional': 'relevé provisoire',
  'earthEvents.craters.label': 'Cratères d’impact',
  'earthEvents.craters.note':
    'Les 200 cratères dont on a prouvé qu’ils sont l’œuvre d’un rocher venu de l’espace. De loin, un repère ; de près, le cercle a la taille publiée du cratère, même quand rien ne se voit au sol. Leur âge va de quelques années à deux milliards d’années : ils sont donc dessinés à toute date. La plupart sont usés ou enterrés.',
  'earthEvents.craters.search': 'Chercher un cratère par son nom',
  'earthEvents.craters.range': '{low} à {high}',
  'earthEvents.craters.years': '{count} ans',
  'earthEvents.craters.manyYears': '{count} d’années',
  'earthEvents.craters.about': 'environ {age}',
  'earthEvents.craters.under': 'au plus {age}',
  'earthEvents.craters.over': 'au moins {age}',
  'earthEvents.craters.between': 'entre {low} et {age}',
  'earthEvents.craters.doubtful': '(à confirmer)',
  'earthEvents.craters.crystalline': 'dans une roche dure comme le granite',
  'earthEvents.craters.sedimentary':
    'dans une roche en couches comme le calcaire',
  'earthEvents.craters.mixed':
    'dans des roches en couches et la roche dure en dessous',
  'earthEvents.craters.coarse': 'lieu publié à deux kilomètres près',
  'earthEvents.craters.ice': 'dans la glace',
  'obs.route': 'Voir la route suivie sur Mars',
  'obs.satellites': 'Montrer les satellites en orbite',
  'obs.neighbourhood': 'Partir vers le voisinage solaire',
  'obs.back': 'Revenir à {body}, {date}',
  'obs.note':
    'Chaque lien vient d’une mesure ou d’un registre livrés avec Galaxy.',
  'ed.title': 'Observations de l’atmosphère',
  'ed.info':
    'Hubble (OPAL), observée le {date}, d’après une carte source de {px} px de large ; {share} de la surface est complétée par des couleurs moyennes mesurées, sans détail inventé.',
  'ed.scene':
    'Date de la scène : {date}. Rien n’est interpolé entre deux observations, et la phase de rotation de la planète n’est pas datée : les longitudes de ses formations ne sont pas celles de la scène.',
  'ed.limits':
    'Comparer des observations : les couleurs de toutes sont calculées de la même façon, depuis les mesures de Hubble. La couverture et la résolution diffèrent : une partie de ce qui change peut venir de là, pas de la planète.',
  'ed.compare': 'Comparer avec le {date}',
  'ed.loading': 'Chargement de l’observation du {date}…',
  'ed.unavailable':
    'L’observation du {date} n’a pas pu être chargée : celle du {shown} reste affichée.',
  'ed.announce': 'Observation du {date} affichée',
  // D'où viennent la forme et l'axe d'Hauméa et de Quaoar (`ui/shapeOriginBlock`).
  'bi.shapeOrigin':
    'Ce monde est passé devant une étoile le {date} : son axe et son anneau ont été mesurés cette nuit-là. Sa forme est celle qui s’accorde le mieux avec l’ombre vue alors et avec les variations de son éclat. Le sens de sa rotation n’est pas connu : Galaxy le fait tourner dans le sens de ses lunes.',
  'bi.shapeOrigin.assumed':
    'La forme de cette lune a été mesurée grâce à une étoile qu’elle a cachée le {date} et aux variations de son éclat. Son axe de rotation est supposé être celui d’Hauméa, comme cette mesure le suggère, et la face qu’elle montre à une date donnée n’est pas connue.',
  'bi.shapeOrigin.locked':
    'La forme de cette lune a été mesurée grâce à une étoile qu’elle a cachée le {date} et aux variations de son éclat. Cet éclat suit son orbite : comme notre Lune, elle montre toujours la même face au monde dont elle fait le tour, et c’est ainsi qu’elle est dessinée. Son axe est supposé perpendiculaire à son orbite.',
  'bi.shapeOrigin.twins':
    'La forme de ces deux astéroïdes a été mesurée grâce à une étoile qu’ils ont cachée tous les deux le {date} et aux variations de leur éclat. Celui-ci mesure {size} km. Ils tournent l’un autour de l’autre en se montrant toujours la même face, chacun pointant sa grande longueur vers l’autre, et c’est ainsi qu’ils sont dessinés. Un grand creux, possible au sud de Menoetius, n’est pas dessiné.',
  'bi.shapeOrigin.imaged':
    'New Horizons a photographié cette lune de loin en juillet 2015 : quelques images, trop peu pour en faire la carte. Elle est dessinée en œuf de {size} km, la taille mesurée, sur l’axe mesuré, connu à 10 degrés près environ. La durée de son jour n’est pas connue assez finement pour dire quelle face elle montre aujourd’hui : celle que vous voyez est arbitraire.',
  'bi.shapeOrigin.twoLobes':
    'Les images montrent deux lobes collés, qui ne sont pas dessinés.',
  'bi.shapeOrigin.closeUp':
    'Galileo a photographié cette lune le {date}. Elle est dessinée en œuf de {size} km, la taille que publie la NASA, son grand axe tourné vers Ida. C’est une supposition : la photo la plus proche le permet, sans le prouver. Ses cratères ne sont pas dessinés.',
  'bi.shapeOrigin.lobes':
    'Deux corps qui se touchent, de {near} et {far} m, dessinés aux dimensions que l’équipe de la mission a lues sur les photos prises par Lucy le {date}, à 10 % près. L’endroit où ils se touchent était dans l’ombre : on ne connaît pas l’épaisseur du col. Comme notre Lune, elle montre toujours le même côté au monde dont elle fait le tour.',
  'bi.shapeOrigin.top':
    'Du côté que Lucy a vu le {date}, le relief est réel : Galaxy l’a mesuré en comparant 27 de ses photos, prises sous des angles différents, comme le font nos deux yeux. Ailleurs, le sol est la toupie lisse que l’équipe de la mission a publiée. La durée de son jour n’est pas connue assez finement pour dire quelle face il montre aujourd’hui : loin de cette date, celle que vous voyez est arbitraire.',
  'bi.shapeOrigin.lightCurve':
    'Aucune sonde n’a encore vu ce monde. Sa forme est un œuf de {size} km, tiré des variations de son éclat et des étoiles qu’il a cachées. Son axe et la durée de son jour sont connus assez finement pour dire quelle face il montre à une date donnée. Ses creux et ses bosses sont inconnus, donc pas dessinés : Lucy les photographiera.',
  'bi.shapeOrigin.lostPhase':
    'La forme de ce monde vient de 37 étoiles qu’il a cachées entre 2011 et 2025 et des variations de son éclat : un œuf qui tourne en un peu moins de 18 heures. Cette durée n’est pas connue assez finement pour dire quelle face il montre aujourd’hui : celle que vous voyez est arbitraire. Un globe simplement aplati, qui tournerait deux fois plus vite, reste possible.',
  'bi.shapeOrigin.ringed':
    'Des étoiles que ce monde a cachées ont donné sa taille et la place de ses anneaux. Il est dessiné en œuf de {size} km, la forme qui s’accorde le mieux avec ces passages, et son axe est supposé être celui de ses anneaux. Le sens de sa rotation et la face qu’il montre à une date donnée ne sont pas connus.',
  'bi.shapeOrigin.changingRings':
    'Ses anneaux changent d’une observation à l’autre : ceux-ci sont les valeurs moyennes publiées jusqu’en 2023. Ils sont très minces et sombres, et cette aide d’instrument les éclaircit pour qu’on puisse les voir. Leur clarté n’a pas été mesurée : elle est supposée la même que celle de son sol.',
  'bi.shapeOrigin.severalRings':
    'Ses anneaux sont très étroits et très sombres, et l’image les montre ainsi. Cette aide d’instrument les éclaircit pour qu’on puisse les voir.',
  'bi.shapeOrigin.assisted': 'Éclaircir l’anneau ({gain} fois)',
  'bi.shapeOrigin.ring':
    'Son anneau renvoie très peu de lumière, et l’image le montre aussi sombre qu’il l’est. Cette aide d’instrument l’éclaircit pour qu’on puisse le voir.',
  'bi.shapeOrigin.assistedRings': 'Éclaircir les anneaux ({gain} fois)',
  'bi.shapeOrigin.faintRings':
    'Vus de face, ses deux anneaux arrêtent moins de 1 % de la lumière qui les traverse, et l’image les montre ainsi : presque invisibles. Cette aide d’instrument les éclaircit. La clarté de leur poussière n’a pas été mesurée : elle est supposée aussi sombre que le sol de Quaoar. Une partie de l’anneau extérieur est bien plus dense, mais on ne sait ni où elle se trouve aujourd’hui ni quelle est sa longueur : elle n’est pas dessinée.',
  'bi.shapeOrigin.arcs':
    'Ses anneaux sont si fins et si sombres que Voyager 2 a dû les regarder à contre-jour pour bien les voir, et l’image les montre ainsi : invisibles. Cette aide d’instrument les éclaircit. Leur éclat est celui que le télescope Webb a mesuré en lumière infrarouge en 2022. Deux arcs plus denses de l’anneau extérieur, Fraternité et Égalité, sont placés d’après leur mouvement, suivi depuis 1989 ; deux autres, Liberté et Courage, avaient disparu en 2009 et ne sont pas dessinés.',
  // Un monde absent à la date de la scène (`ui/lifespanBlock`).
  'life.over':
    '{body} n’existe plus à la date de la scène. Galaxy montre ce monde jusqu’au {date}.',
  'life.notYet':
    '{body} n’existe pas encore à la date de la scène. Galaxy montre ce monde à partir du {date}.',
  'life.go': 'Aller au {date}',
  // Un corps qui culbute (`ui/tumbleBlock`).
  'tb.title': 'Son orientation',
  'tb.period': 'du {from} au {to}',
  'tb.known':
    'À cette date, {body} montre sa vraie face, à moins de dix degrés près : Galaxy a calculé son mouvement à partir des photos de Cassini et de l’attraction de Saturne et de Titan.',
  'tb.unknown':
    '{body} culbute de façon chaotique : son orientation à cette date n’est pas connue, et la face affichée est arbitraire. Galaxy connaît sa vraie orientation {periods}.',
  // Couleur mesurée ou relief imaginé (`ui/imaginedReliefBlock`).
  'im.title': 'Aspect du sol',
  'im.measured': 'Couleur mesurée',
  'im.imagined': 'Relief imaginé',
  'im.loading': 'Chargement du relief imaginé…',
  'im.unavailable':
    'Le relief imaginé n’a pas pu être chargé : la teinte unie reste affichée.',
  'im.note':
    'Ce relief est imaginé : aucune sonde n’a vu ce sol de près. Seules sa couleur et sa clarté moyennes sont mesurées, depuis la Terre.',
  'im.credit':
    'Dessin : Solar System Scope (CC BY 4.0), couleur réglée par Galaxy sur les mesures.',
  // Un monde dont seule la clarté est mesurée, et dont l'image est générée par Galaxy.
  'im.brightness': 'Clarté mesurée',
  'im.note.generated':
    'Ce relief est imaginé : il ne vient d’aucune photo. Seule la clarté moyenne de ce sol est mesurée.',
  'im.credit.generated': 'Image générée par Galaxy.',
  'im.announce.brightness': 'Clarté mesurée affichée',
  'im.announce.measured': 'Couleur mesurée affichée',
  'im.announce.imagined': 'Relief imaginé affiché',
  'sky.look.label': 'Viser le ciel',
  'sky.look.value': 'relevée de {deg}°',
  'sky.look.reset': 'Horizon',
  'sky.look.resetHint': 'Revenir à l’horizon',
  'sky.look.hint':
    'Relever la visée vers le ciel (flèches du clavier) ; la caméra ne se déplace pas.',
  // ── laboratoire scientifique (GAL-SCIENCE-LAB-001), généré par labtext.py ──
  'lab.title': 'Laboratoire scientifique',
  'lab.close': 'Fermer le laboratoire',
  'lab.tablist': 'Expériences',
  'lab.exp.gravity': 'Gravité',
  'lab.exp.gravity.blurb':
    'Peser, lâcher et lancer le même objet sur différents mondes.',
  'lab.exp.scale': 'Échelles',
  'lab.exp.scale.blurb':
    'Placer des mondes côte à côte à une échelle commune et chronométrer la lumière entre eux.',
  'lab.exp.orbit': 'Orbites',
  'lab.exp.orbit.blurb':
    'Faire tourner Io, Europe et Ganymède et voir ce que leurs périodes impliquent.',
  'lab.bodies.label': 'Mondes à comparer',
  'lab.bodies.add': 'Ajouter un monde',
  'lab.bodies.addNone': 'Ajouter un monde…',
  'lab.bodies.remove': 'Retirer {name}',
  'lab.bodies.max': 'Jusqu’à {max} mondes à la fois.',
  'lab.bodies.open': 'Montrer {name} dans la scène',
  'lab.bodies.group.planet': 'Planètes',
  'lab.bodies.group.moon': 'Lunes',
  'lab.bodies.group.other': 'Autres mondes',
  'lab.bodies.group.star': 'Étoile',
  'lab.nature.measured': 'Mesuré',
  'lab.nature.derived': 'Déduit par le catalogue',
  'lab.nature.calculated': 'Calculé par le laboratoire',
  'lab.source': 'Source : {source}',
  'lab.unavailable.absent': 'Indisponible pour ce monde',
  'lab.unavailable.declaredUnknown': 'Non publié : {reason}',
  'lab.unavailable.unsourced': 'Pas encore sourcé',
  'lab.unavailable.illustrative':
    'Seule une valeur d’illustration existe : elle n’est pas utilisée',
  'lab.unavailable.missingInput': 'Calcul impossible : {missing} indisponible',
  'lab.field.massKg': 'masse',
  'lab.field.radiusKm': 'rayon',
  'lab.field.gravity': 'gravité de référence',
  'lab.assumptions': 'Hypothèses et limites',
  'lab.sceneKept':
    'La scène reste comme vous l’avez laissée : le laboratoire ne change jamais sa date, sa vitesse ni sa caméra.',
  'lab.opened': 'Laboratoire ouvert : {experiment}',
  'lab.card.button': 'Comparer dans le laboratoire',
  'lab.card.note':
    'Poids, vitesse de libération, taille et temps de lumière face aux autres mondes.',
  'lab.card.unavailable':
    'Le rayon de ce monde n’est pas publié : il ne peut pas entrer dans les expériences de gravité et d’échelles.',
  'lab.loading': 'Chargement de l’expérience…',
  'lab.loadFailed': 'Cette expérience n’a pas pu être chargée. Réessayez.',
  'lab.g.objectMass': 'Masse de l’objet',
  'lab.g.height': 'Hauteur de chute',
  'lab.g.speed': 'Vitesse de l’animation',
  'lab.g.speed.slow': 'Ralenti ×0,25',
  'lab.g.speed.real': 'Temps réel',
  'lab.g.speed.fast': 'Accéléré ×4',
  'lab.g.drop': 'Lâcher',
  'lab.g.reset': 'Remettre en haut',
  'lab.g.massVsWeight':
    'La masse est la quantité de matière de l’objet : elle est la même partout. Le poids est la force que la gravité exerce sur cette masse : il change d’un monde à l’autre.',
  'lab.g.mass': 'Masse du monde',
  'lab.g.gravity': 'Gravité de référence',
  'lab.g.gravity1Bar': 'Gravité au niveau de 1 bar',
  'lab.g.weight': 'Poids de l’objet',
  'lab.g.weightRatio': '{ratio} × son poids sur la Terre',
  'lab.g.escape': 'Vitesse de libération',
  'lab.g.fall': 'Durée de chute',
  'lab.g.impact': 'Vitesse à l’arrivée',
  'lab.g.oneBarNote':
    'Une planète géante n’a pas de surface solide. Son niveau de référence est celui de 1 bar, et une chute y est une expérience de pensée.',
  'lab.g.outOfValidity':
    'Au-delà de la gravité constante : g varie de {pct} sur cette hauteur, la chute n’est qu’indicative.',
  'lab.g.noFall': 'Pas de chute : la gravité de référence est indisponible.',
  'lab.g.assume1':
    'Aucune résistance de l’air : sur un monde donné, tous les objets tombent pareil.',
  'lab.g.assume2':
    'Gravité constante sur la chute, valable tant que g varie de moins de 2 % (hauteur sous 1 % du rayon). Au-delà, le résultat est signalé.',
  'lab.g.assume3':
    'La vitesse de libération suppose un monde sphérique, sans rotation ni atmosphère. Elle est calculée depuis la masse et le rayon publiés, pas mesurée.',
  'lab.g.assume4':
    'Les poids utilisent la gravité de référence publiée. Quand elle ne l’est pas, le poids reste indisponible au lieu d’être reconstruit depuis la masse et le rayon.',
  'lab.g.chart': 'Objets en chute à la gravité de chaque monde choisi',
  'lab.g.fallSummary': '{name} : {time} pour {height}',
  'lab.g.timer': '{time} s',
  'lab.s.reference': 'Comparer à',
  'lab.s.zoom': 'Zoom',
  'lab.s.zoom.fit': 'Ajuster au plus grand',
  'lab.s.zoom.on': 'Zoom sur {name}',
  'lab.s.sameScale':
    'Chaque monde est dessiné à la même échelle et rien n’est agrandi. Le zoom change l’échelle de tous les mondes ensemble : les rapports de taille restent vrais.',
  'lab.s.scaleBar': 'Barre d’échelle : {length}',
  'lab.s.locator': '{name} : repère, pas à l’échelle',
  'lab.s.offFrame': '{name} dépasse le cadre',
  'lab.s.radius': 'Rayon',
  'lab.s.conv.equatorial1Bar':
    'Rayon équatorial au niveau de 1 bar (pas de surface solide)',
  'lab.s.conv.equatorial': 'Rayon équatorial (moitié du diamètre équatorial)',
  'lab.s.conv.volumetric': 'Rayon de même volume',
  'lab.s.conv.halfDiameter': 'Moitié d’un diamètre publié',
  'lab.s.conv.published': 'Rayon publié, convention non précisée',
  'lab.s.diameterRatio': 'Diamètre ×{ratio}',
  'lab.s.volumeRatio': 'Volume ×{ratio}',
  'lab.s.volumeUnavailable':
    'Rapport de volume non montré : ce rayon ne donne pas le volume du monde.',
  'lab.s.ratioSame': 'Référence',
  'lab.s.distances': 'Distances et lumière',
  'lab.s.axis': 'Axe',
  'lab.s.axis.linear': 'Linéaire',
  'lab.s.axis.log': 'Logarithmique',
  'lab.s.logBadge':
    'Axe logarithmique : chaque graduation vaut dix fois la précédente',
  'lab.s.linearBadge': 'Axe linéaire',
  'lab.s.date':
    'Distances au Soleil et à la Terre à la date de la scène, {date}.',
  'lab.s.position': 'Positions issues de {source}.',
  'lab.s.refresh': 'Relire la date de la scène',
  'lab.s.fromSun': 'Depuis le Soleil',
  'lab.s.fromEarth': 'Depuis la Terre',
  'lab.s.fromParent': 'Depuis {parent}, distance orbitale moyenne',
  'lab.s.moonNote':
    'Une lune est placée par sa distance moyenne publiée à sa planète, qui ne dépend pas de la date.',
  'lab.s.noDistance': 'Pas de distance : le Soleil est l’origine',
  'lab.s.positionMissing': 'Position indisponible à cette date',
  'lab.s.light': 'La lumière met {time}',
  'lab.s.timeS': '{v} s',
  'lab.s.timeMin': '{v} min',
  'lab.s.timeMS': '{m} min {s} s',
  'lab.s.timeHM': '{h} h {m} min',
  'lab.s.assume1':
    'Les rayons sont ceux qui sont publiés, chacun avec sa convention (affichée). Un rayon n’est pas toujours un rayon moyen : un monde aplati est plus large à l’équateur.',
  'lab.s.assume2':
    'Les rapports de volume ne sont montrés que si les deux rayons sont de même volume ou publiés sans qualification, et traitent le monde comme une sphère.',
  'lab.s.assume3':
    'Le temps de lumière est la distance divisée par la vitesse de la lumière, 299 792,458 km/s. Une distance qui dépend de la date est lue sur les positions de la scène à cette date.',
  'lab.s.assume4':
    'L’axe logarithmique n’est qu’une aide de lecture pour des distances étalées sur plusieurs ordres de grandeur. Les nombres à côté ne sont jamais logarithmiques.',
  'lab.s.chartSizes': 'Mondes dessinés à une échelle commune',
  'lab.s.chartDistances': 'Distances au Soleil',
  'lab.o.intro':
    'Io, Europe et Ganymède tournent autour de Jupiter avec des périodes voisines de 1 : 2 : 4. Faites tourner leurs orbites et voyez ce que cela donne.',
  'lab.o.model':
    'Modèle idéalisé : orbites circulaires et coplanaires à vitesse constante, avec les périodes publiées. Ce n’est pas une éphéméride et il ne prédit pas où sont les lunes à une date réelle.',
  'lab.o.clock':
    'Cette expérience a sa propre horloge : la date et la vitesse de la scène ne bougent pas.',
  'lab.o.chart':
    'Vue de dessus des orbites d’Io, d’Europe et de Ganymède autour de Jupiter',
  'lab.o.markers':
    'Les rayons d’orbite et la taille de Jupiter sont à l’échelle. Les repères des lunes ne le sont pas.',
  'lab.o.period': 'Période',
  'lab.o.days': '{v} jours',
  'lab.o.ratios': 'Rapports de périodes',
  'lab.o.ratio21': 'Europe / Io : {v}',
  'lab.o.ratio32': 'Ganymède / Europe : {v}',
  'lab.o.ratioNote':
    'Les deux sont voisins de 2, mais un rapport voisin de 1 : 2 : 4 n’est pas la résonance elle-même.',
  'lab.o.set': 'Périodes utilisées',
  'lab.o.set.published': 'Publiées, quatre chiffres',
  'lab.o.set.exact': 'Résonance exacte',
  'lab.o.set.exactNote':
    'La période de Ganymède est résolue pour que n₁ − 3n₂ + 2n₃ soit exactement nul : {period} jours au lieu de {published}, un écart dans l’arrondi de la valeur publiée.',
  'lab.o.set.publishedNote':
    'Les périodes publiées ont quatre chiffres : n₁ − 3n₂ + 2n₃ n’est nul qu’à l’arrondi près ({residual} ± {bound} degrés par jour). Toute dérive de φ ci-dessous est cet arrondi, pas de la physique.',
  'lab.o.angle': 'Angle résonant φ = λ₁ − 3λ₂ + 2λ₃',
  'lab.o.angleValue': '{v} °',
  'lab.o.stays':
    'φ reste à 180 degrés : les trois lunes ne sont jamais alignées ensemble.',
  'lab.o.drifts': 'Dans ce modèle φ dérive de {rate} degrés par an.',
  'lab.o.libration':
    'En réalité φ libre : il oscille autour de 180 degrés parce que les lunes s’attirent. Un modèle circulaire à périodes fixes n’a pas cette attraction : il montre la commensurabilité 1 : 2 : 4, jamais la libration.',
  'lab.o.synodic':
    'Io et Europe s’alignent tous les {days} jours ; Europe et Ganymède tous les {days2} jours.',
  'lab.o.play': 'Lecture',
  'lab.o.pause': 'Pause',
  'lab.o.step': 'Avancer d’un jour',
  'lab.o.reset': 'Remise à zéro',
  'lab.o.speed': 'Vitesse : {v} jours par seconde',
  'lab.o.elapsed': 'Écoulé dans le modèle : {days} jours',
  'lab.o.trace': 'φ sur les {days} derniers jours',
  'lab.o.traceAlt': 'Courbe de l’angle résonant φ en fonction du temps',
  'lab.o.assume1':
    'Les longitudes moyennes avancent de 360 degrés divisés par la période publiée. Les rayons d’orbite sont les distances moyennes publiées.',
  'lab.o.assume2':
    'Les phases de départ sont didactiques (Io et Europe en conjonction, Ganymède à 90 degrés, donc φ part de 180 degrés). Ce ne sont pas les positions des lunes un jour réel.',
  'lab.o.assume3':
    'Pour les positions à une date réelle, utilisez la scène elle-même : ses éphémérides couvrent les dates que la scène indique.',
  // ── lumière, énergie stellaire (GAL-SCIENCE-LAB-002) ──
  'lab.exp.light': 'Lumière et éclipses',
  'lab.exp.light.blurb':
    'Déplacez la Lune autour de la Terre et regardez la phase, l’alignement et l’ombre changer ensemble. Écartez l’orbite de l’écliptique et voyez pourquoi les éclipses sont rares.',
  'lab.exp.energy': 'Énergie stellaire et habitabilité',
  'lab.exp.energy.blurb':
    'Changez d’étoile, la distance d’une planète et son albédo, et voyez le flux qu’elle reçoit, sa température d’équilibre et sa place par rapport à la zone habitable.',
  'lab.nature.reference': 'Constante de référence publiée',
  'lab.nature.scenario': 'Scénario hypothétique',
  'lab.nature.archiveCalculated': 'Calculé par l’archive',
  'lab.follow.activity': 'Fiche de classe (imprimable)',
  'lab.l.intro':
    'Trois sphères et deux angles : où se trouve la Lune sur son orbite autour de la Terre (son élongation par rapport au Soleil), et à quelle distance elle est du nœud où son orbite coupe l’écliptique. La phase, l’alignement et l’ombre découlent de ces deux angles et de deux distances.',
  'lab.l.model':
    'Un modèle géométrique vu du centre de la Terre. Ce n’est pas une éphéméride : il ne prédit aucune éclipse à aucune date. Les deux angles sont libres ici ; dans le ciel réel ils avancent avec le temps.',
  'lab.l.presets': 'Partir de',
  'lab.l.preset.solarAtNode': 'Nouvelle Lune sur le nœud',
  'lab.l.preset.solarOffNode': 'Nouvelle Lune loin du nœud',
  'lab.l.preset.lunarAtNode': 'Pleine Lune sur le nœud',
  'lab.l.preset.lunarOffNode': 'Pleine Lune loin du nœud',
  'lab.l.preset.firstQuarter': 'Premier quartier',
  'lab.l.controlsNote':
    'Le curseur fin déplace la Lune de quelques degrés de part et d’autre de l’élongation réglée plus haut : c’est l’échelle où se jouent les éclipses.',
  'lab.l.ctl.phase': 'Élongation de la Lune par rapport au Soleil : {v} °',
  'lab.l.ctl.fine': 'Réglage fin : {v} °',
  'lab.l.ctl.node': 'Distance au nœud le long de l’orbite : {v} °',
  'lab.l.ctl.moonDistance': 'Distance Terre-Lune : {v}',
  'lab.l.ctl.sunDistance': 'Distance Terre-Soleil : {v}',
  'lab.l.sun': 'Soleil',
  'lab.l.earth': 'Terre',
  'lab.l.moon': 'Lune',
  'lab.l.sunSide': 'Soleil, très loin à gauche',
  'lab.l.ecliptic': 'Écliptique',
  'lab.l.umbra': 'Ombre',
  'lab.l.penumbra': 'Pénombre',
  'lab.l.topAlt':
    'Vue de dessus de l’écliptique : le Soleil loin à gauche, la Terre au centre et la Lune sur son orbite.',
  'lab.l.topCap':
    'Vue de dessus de l’écliptique. Les angles sont vrais ; les distances ne sont pas à l’échelle (le Soleil est presque 400 fois plus loin que la Lune).',
  'lab.l.sideAlt':
    'Vue par la tranche de l’écliptique : l’orbite inclinée de la Lune coupe la ligne de l’écliptique en deux nœuds.',
  'lab.l.sideCap':
    'Vue par la tranche, l’inclinaison de l’orbite est à l’échelle. Les losanges sont les deux nœuds.',
  'lab.l.phaseAlt': 'La Lune vue de la Terre : {phase}, éclairée à {v} %.',
  'lab.l.phaseCap': '{phase} : {v} % du disque est éclairé.',
  'lab.l.skySunAlt':
    'Le ciel autour du Soleil, vu du centre de la Terre : le disque du Soleil et celui de la Lune à leurs tailles relatives réelles.',
  'lab.l.skySunCap':
    'Le Soleil et la Lune à leurs tailles relatives réelles. Résultat : {kind}, {v} % de la surface du Soleil cachée.',
  'lab.l.skyFar':
    'La Lune est à {v} ° du Soleil, hors de ce cadre : la flèche indique sa direction.',
  'lab.l.skyShadowAlt':
    'La Lune traversant l’ombre de la Terre : l’ombre (cœur sombre) et la pénombre (frange extérieure).',
  'lab.l.skyShadowCap':
    'La Lune et l’ombre de la Terre à leurs tailles relatives réelles. Résultat : {kind}, {v} % de la surface de la Lune dans l’ombre.',
  'lab.l.nodeBarAlt':
    'Bandes de distance au nœud dans lesquelles une éclipse peut avoir lieu, avec un repère à la distance actuelle de la Lune.',
  'lab.l.rare.row.solarGeo': 'Soleil, du centre de la Terre',
  'lab.l.rare.row.solarEarth': 'Soleil, partielle quelque part sur Terre',
  'lab.l.rare.row.lunar': 'Lune, ombre atteinte',
  'lab.l.h.phase': 'Phase',
  'lab.l.h.geometry': 'Géométrie',
  'lab.l.h.solar': 'Éclipse de Soleil',
  'lab.l.h.lunar': 'Éclipse de Lune',
  'lab.l.h.catalogue': 'Du catalogue',
  'lab.l.h.reference': 'Constantes publiées',
  'lab.l.h.rarity': 'Pourquoi les éclipses sont rares',
  'lab.l.f.illuminated': 'Part du disque éclairée',
  'lab.l.f.illuminatedNote':
    'La partie éclairée du disque vue de la Terre. Ce n’est pas la partie cachée par une éclipse : ce sont deux grandeurs différentes.',
  'lab.l.f.phaseName': 'Phase',
  'lab.l.f.phaseAngle': 'Angle de phase',
  'lab.l.f.phaseAngleNote':
    'L’angle Soleil-Lune-Terre, au sommet de la Lune. Ce n’est pas exactement 180 ° moins l’élongation, parce que le Soleil n’est pas infiniment loin.',
  'lab.l.f.separation': 'Séparation Soleil-Lune dans le ciel',
  'lab.l.f.separationNote':
    'L’angle entre les centres des deux disques : cos séparation = cos latitude × cos élongation.',
  'lab.l.f.latitude': 'Hauteur de la Lune au-dessus de l’écliptique',
  'lab.l.f.latitudeNote':
    'sin latitude = sin i × sin (distance au nœud), avec i = {i} °, l’inclinaison de l’orbite.',
  'lab.l.f.sunDiameter': 'Diamètre apparent du Soleil',
  'lab.l.f.moonDiameter': 'Diamètre apparent de la Lune',
  'lab.l.f.sizeRatio':
    'Rapport des diamètres Lune / Soleil : {v}. Au-dessus de 1, la Lune peut cacher entièrement le Soleil.',
  'lab.l.f.solarKind': 'Type',
  'lab.l.f.obscuration': 'Part de la surface du Soleil cachée',
  'lab.l.f.obscurationNote':
    'Un disque uniforme, sans assombrissement du bord ni couronne : c’est une surface, pas une mesure de la lumière qui arrive au sol.',
  'lab.l.f.magnitude': 'Magnitude',
  'lab.l.f.magnitudeNote':
    'Part du diamètre du Soleil couverte : le nombre que donnent les tables d’éclipses. Pour une éclipse centrale, c’est le rapport des diamètres Lune / Soleil.',
  'lab.l.f.lunarKind': 'Type',
  'lab.l.f.axis': 'Distance à l’axe de l’ombre',
  'lab.l.f.axisNote':
    'L’angle entre le centre de la Lune et le point opposé au Soleil.',
  'lab.l.f.umbralCoverage': 'Part de la surface de la Lune dans l’ombre',
  'lab.l.f.umbralMagnitude': 'Magnitude de l’ombre',
  'lab.l.f.umbralMagnitudeNote':
    'Part du diamètre de la Lune dans l’ombre, négative avant que la Lune y entre. La Terre est une sphère parfaite sans atmosphère : l’ombre réelle paraît un peu plus large.',
  'lab.l.f.sunRadius': 'Rayon du Soleil',
  'lab.l.f.earthRadius': 'Rayon de la Terre',
  'lab.l.f.moonRadius': 'Rayon de la Lune',
  'lab.l.f.moonMean': 'Distance Terre-Lune moyenne',
  'lab.l.f.inclination': 'Inclinaison de l’orbite lunaire sur l’écliptique',
  'lab.l.f.moonRange': 'Périgée et apogée moyens',
  'lab.l.f.sunRange': 'Périhélie et aphélie de la Terre',
  'lab.l.f.rangeValue': '{p} à {a}',
  'lab.l.f.referenceNote':
    'Fiche de la NASA (NSSDCA) ; cette valeur n’est pas dans le catalogue.',
  'lab.l.rare.intro':
    'Une éclipse exige que la Lune soit près d’un nœud à la nouvelle ou à la pleine Lune. Les bandes montrent à quelle distance d’un nœud la Lune doit être pour chaque sorte d’éclipse ; le repère est l’endroit où vous l’avez placée.',
  'lab.l.rare.line':
    '{label} : la latitude de la Lune doit rester sous {limit} °, donc à moins de {window} ° d’un nœud. Si la position de la Lune sur son orbite était tirée au hasard, {share} % des alignements donneraient une éclipse (environ {year} par an).',
  'lab.l.rare.flat':
    'Avec un mois de {synodic} jours, il y a {n} alignements de chaque sorte par an. Si l’orbite était dans l’écliptique, sans inclinaison, chacun donnerait une éclipse.',
  'lab.l.rare.model':
    'C’est une proportion sous une hypothèse de modèle (une position tirée au hasard sur l’orbite), pas un décompte d’éclipses réelles ni un calendrier.',
  'lab.l.pct': '{v} %',
  'lab.l.announce':
    'Phase : {phase}. Éclipse de Soleil : {solar}. Éclipse de Lune : {lunar}.',
  'lab.l.kind.solar.none': 'pas d’éclipse',
  'lab.l.kind.solar.partial': 'partielle',
  'lab.l.kind.solar.annular': 'annulaire',
  'lab.l.kind.solar.total': 'totale',
  'lab.l.kind.lunar.none': 'pas d’éclipse',
  'lab.l.kind.lunar.penumbral': 'pénombrale seulement',
  'lab.l.kind.lunar.partial': 'partielle',
  'lab.l.kind.lunar.total': 'totale',
  'lab.l.phase.new': 'Nouvelle Lune',
  'lab.l.phase.waxingCrescent': 'Premier croissant',
  'lab.l.phase.firstQuarter': 'Premier quartier',
  'lab.l.phase.waxingGibbous': 'Gibbeuse croissante',
  'lab.l.phase.full': 'Pleine Lune',
  'lab.l.phase.waningGibbous': 'Gibbeuse décroissante',
  'lab.l.phase.lastQuarter': 'Dernier quartier',
  'lab.l.phase.waningCrescent': 'Dernier croissant',
  'lab.l.assume1':
    'L’observateur est au centre de la Terre : la parallaxe d’un lieu de la surface est ignorée, sauf dans la limite « éclipse partielle quelque part sur Terre ».',
  'lab.l.assume2':
    'Des sphères et des disques de luminosité uniforme : ni assombrissement du bord, ni couronne, ni atmosphère ou aplatissement de la Terre. L’ombre est le cône géométrique.',
  'lab.l.assume3':
    'Les deux angles sont libres. Dans le ciel réel ils avancent avec le temps et le nœud lui-même dérive : le modèle ne dit jamais quand une éclipse a lieu.',
  'lab.l.assume4':
    'La phase suit la seule géométrie (la part éclairée du disque). La courbe qui assombrit la scène pendant une éclipse est un choix perceptuel du rendu, pas une mesure de lumière.',
  'lab.l.assume5':
    'L’inclinaison de l’orbite et le périgée et l’apogée moyens viennent de la fiche de la Lune de la NASA (NSSDCA) ; les rayons et les distances moyennes viennent du catalogue.',
  'lab.l.assume6':
    'Rien ici n’est une mesure publiée d’éclipse : les résultats sont calculés par le laboratoire à partir des réglages ci-dessus.',
  'lab.e.intro':
    'Une étoile envoie la même puissance à travers des sphères toujours plus grandes : le flux baisse comme le carré de la distance. Une planète en réfléchit une part (son albédo de Bond) et rayonne le reste : le bilan donne une température d’équilibre.',
  'lab.e.model':
    'Un bilan radiatif sans atmosphère, sans effet de serre et sans météo. La planète que vous réglez est un scénario hypothétique, dessiné en losange pointillé ; les objets publiés sont des disques pleins.',
  'lab.e.star': 'Étoile',
  'lab.e.star.sun': 'Soleil (catalogue)',
  'lab.e.star.custom': 'Étoile libre (scénario hypothétique)',
  'lab.e.star.archive': 'Étoiles réelles (NASA Exoplanet Archive)',
  'lab.e.archiveLoading':
    'Lecture de l’étoile dans l’instantané de la NASA Exoplanet Archive…',
  'lab.e.archiveFailed':
    'L’instantané de la NASA Exoplanet Archive n’a pas pu être lu : cette étoile est indisponible et rien n’est supposé à sa place.',
  'lab.e.starMissing':
    'Cette étoile n’a ni température ni rayon publiés : aucune luminosité n’est calculée.',
  'lab.e.ctl.teff': 'Température effective : {v} K',
  'lab.e.ctl.radius': 'Rayon : {v} rayons solaires',
  'lab.e.ctl.distance': 'Distance de la planète : {v}',
  'lab.e.ctl.albedo': 'Albédo de Bond : {v}',
  'lab.e.ctl.emissivity': 'Émissivité infrarouge : {v}',
  'lab.e.redist': 'Répartition de la chaleur',
  'lab.e.redist.uniform': 'Uniforme sur toute la sphère',
  'lab.e.redist.dayside': 'Face éclairée seule (aucun transport vers la nuit)',
  'lab.e.redist.substellar':
    'Point sub-stellaire (Soleil au zénith, point le plus chaud)',
  'lab.e.albedoNote':
    'L’albédo de Bond est la part de toute la puissance reçue, sur toutes les longueurs d’onde et tous les angles de phase, que la planète renvoie. Ce n’est pas l’albédo géométrique (l’éclat à pleine phase par rapport à un disque blanc plat), un autre nombre qui n’a pas sa place dans ce bilan.',
  'lab.e.axisAlt':
    'Axe des distances de 0,01 à 50 unités astronomiques avec les bandes de la zone habitable, les planètes publiées et le repère du scénario.',
  'lab.e.axisCap':
    'Échelle logarithmique. Bandes vertes : zone habitable, conservatrice (trait plein) et optimiste (pointillé). Disques pleins : planètes publiées. Losange pointillé : votre planète hypothétique. Ligne bleue en pointillé : là où la température d’équilibre vaut 273 K (point de congélation de l’eau) pour votre albédo.',
  'lab.e.hz': 'zone habitable',
  'lab.e.scenarioMark': 'scénario',
  'lab.e.auUnit': 'UA',
  'lab.e.au': '{v} UA',
  'lab.e.fluxAlt':
    'Flux reçu en fonction de la distance, les deux en échelle logarithmique, avec les bandes de la zone habitable et le flux de la Terre comme ligne de référence.',
  'lab.e.fluxCap':
    'Flux en unités du flux que reçoit la Terre, selon la distance, les deux en échelle logarithmique : une droite de pente −2, la loi en inverse du carré.',
  'lab.e.earthRef': 'Terre = 1',
  'lab.e.spreadAlt':
    'La même lumière à travers une fenêtre à la distance d, 2d et 3d couvre 1, 4 et 9 fenêtres.',
  'lab.e.spread.d': '{k} × la distance',
  'lab.e.spread.f': '{a} × la surface, flux × {f}',
  'lab.e.spreadCap':
    'Doublez la distance et la même énergie se répartit sur quatre fois la surface : le flux tombe au quart.',
  'lab.e.h.star': 'Étoile',
  'lab.e.h.planet': 'Planète hypothétique',
  'lab.e.h.zone': 'Zone habitable',
  'lab.e.h.earth': 'La Terre, comme vérification',
  'lab.e.h.bodies': 'Planètes',
  'lab.e.f.teff': 'Température effective',
  'lab.e.f.radius': 'Rayon',
  'lab.e.f.luminosity': 'Luminosité',
  'lab.e.f.luminosityNote':
    'Stefan-Boltzmann : L = R² (T / T☉)⁴, avec les valeurs solaires nominales.',
  'lab.e.f.flux': 'Flux reçu',
  'lab.e.f.fluxNote':
    'Soit {v} fois le flux de la Terre, avec {s0} W/m² pour référence.',
  'lab.e.f.fluxEarth': 'Flux relatif à la Terre',
  'lab.e.earthFlux': '{v} × Terre',
  'lab.e.f.teq': 'Température d’équilibre',
  'lab.e.f.teqNote':
    'La surface qui rayonne vaut {r} fois la section qui absorbe. Ce n’est pas une température de surface.',
  'lab.e.f.place': 'Position par rapport à la zone habitable',
  'lab.e.f.placeNote':
    'Être dans la zone n’est pas un verdict d’habitabilité : la zone suppose une planète de masse terrestre avec une atmosphère semblable à celle de la Terre.',
  'lab.e.place.tooHot': 'Plus près que le bord interne optimiste',
  'lab.e.place.optimisticInner':
    'Entre les bords internes optimiste et conservateur',
  'lab.e.place.conservative': 'Dans la zone conservatrice',
  'lab.e.place.optimisticOuter':
    'Entre les bords externes conservateur et optimiste',
  'lab.e.place.tooCold': 'Au-delà du bord externe optimiste',
  'lab.e.place.unknown': 'Aucune zone calculée pour cette étoile',
  'lab.e.f.conservative': 'Zone conservatrice',
  'lab.e.f.optimistic': 'Zone optimiste',
  'lab.e.range': '{a} à {b}',
  'lab.e.f.edgeTemps': 'Température d’équilibre aux bords : {a} et {b}.',
  'lab.e.zoneNote':
    'Bords d’après Kopparapu et al. (2014). La température d’équilibre diffère d’un bord à l’autre et d’une étoile à l’autre : la zone n’est pas une bande entre deux températures.',
  'lab.e.zoneOutOfDomain':
    'La zone habitable n’est pas calculée : la température {teff} K est hors de l’intervalle {min} à {max} K où Kopparapu et al. (2014) est valable.',
  'lab.e.zoneMissing':
    'La zone habitable ne peut pas être calculée pour cette étoile.',
  'lab.e.kelvin': '{v} K',
  'lab.e.kelvinPlus': '{k} K ({c} {unit})',
  'lab.e.lsun': '{v} L☉',
  'lab.e.rsun': '{v} R☉',
  'lab.e.wm2': '{v} W/m²',
  'lab.e.f.earthTeq': 'Température d’équilibre de la Terre',
  'lab.e.f.earthTeqNote':
    'Albédo de Bond {a} (fiche de la NASA), répartition uniforme. La même fiche imprime {nasa} K pour la température de corps noir, une valeur qui correspond à un albédo de {b}, pas à celui imprimé à côté.',
  'lab.e.f.earthMeasured': 'Température moyenne de surface de la Terre',
  'lab.e.f.earthMeasuredNote':
    'Mesurée (catalogue). L’écart avec la température d’équilibre n’est pas un calcul de l’effet de serre : il montre seulement qu’une température d’équilibre n’est pas une température de surface.',
  'lab.e.bodiesSunNote':
    'Le même albédo et la même répartition de la chaleur que plus haut sont appliqués à chaque planète. Leurs vrais albédos de Bond ne sont pas dans le catalogue : ces températures d’équilibre sont des scénarios, pas des prévisions pour chaque planète.',
  'lab.e.f.distance': 'Distance à l’étoile',
  'lab.e.f.measuredMean': 'Température moyenne mesurée',
  'lab.e.f.teqScenario': 'Température d’équilibre (scénario)',
  'lab.e.f.teqScenarioNote':
    'Avec votre albédo et votre répartition, pas ceux de la planète.',
  'lab.e.f.meanFlux': 'Flux moyen sur l’orbite',
  'lab.e.eccUnknown':
    'L’excentricité n’est pas publiée : aucune orbite circulaire n’est supposée, donc aucun flux moyen n’est donné.',
  'lab.e.noAxis': 'Le demi-grand axe n’est pas publié pour cette planète.',
  'lab.e.archiveCalc': 'Calculée par l’archive',
  'lab.e.archivePublished': 'Valeur publiée',
  'lab.e.multiStar':
    'Le système compte {n} étoiles ; le flux ne compte que l’étoile hôte.',
  'lab.e.source': 'NASA Exoplanet Archive, instantané lu le {date}. {citation}',
  'lab.e.announce':
    'Flux {flux} fois celui de la Terre, température d’équilibre {teq} K, {place}.',
  'lab.e.assume1':
    'Température d’équilibre : la planète absorbe (1 − A) du flux sur sa section et rayonne comme un corps gris sur la surface qui rayonne, sans atmosphère ni effet de serre.',
  'lab.e.assume2':
    'Ce n’est pas une température de surface : par ce même calcul la Terre est à {teq} K à l’équilibre et à {measured} K mesurés.',
  'lab.e.assume2b':
    'Ce n’est pas une température de surface : par ce même calcul la Terre est à {teq} K à l’équilibre ; sa température de surface mesurée n’est pas disponible ici.',
  'lab.e.assume3':
    'La zone habitable est l’intervalle où une planète de masse terrestre à atmosphère de N₂, CO₂ et H₂O pourrait garder de l’eau liquide (Kopparapu et al. 2014, valable de 2600 à 7200 K). Une planète qui s’y trouve n’est pas déclarée habitable.',
  'lab.e.assume4':
    'La loi en inverse du carré vaut pour une source ponctuelle vue de loin. L’orbite de la planète est prise circulaire à sa distance, sauf si une excentricité est publiée.',
  'lab.e.assume5':
    'Une étoile libre prend n’importe quelle température et n’importe quel rayon, même des combinaisons qu’aucune étoile réelle n’a : c’est un scénario hypothétique, dessiné avec un trait pointillé. Les étoiles réelles viennent de l’instantané de la NASA Exoplanet Archive, lu seulement quand vous en choisissez une.',
  'lab.e.assume6':
    'Constantes de référence : l’irradiance solaire nominale (résolution B3 de l’UAI 2015) et la constante de Stefan-Boltzmann (CODATA 2018). Elles ne sont pas dans le catalogue.',
  // ── fin du laboratoire ──
  // ── transit et phase (GAL-TRANSIT-PHASE-001) ──
  'tr.nominal':
    'Calcul nominal : une incertitude manque dans l’archive, les temps ci-dessous n’en portent donc aucune et ne se lisent pas comme des prédictions.',
  'tr.frameOrigin':
    'Le temps n’est pas barycentrique (« {frame} ») : il n’est pas ramené au barycentre. Cet écart est couvert par le plancher systématique, une approximation, pas une conversion exacte.',
  'tr.consistencyCircular':
    'orbite supposée circulaire, excentricité non publiée',
  'tr.geo.unknown':
    'La phase n’est pas connue à cette date : la planète n’est pas dessinée.',
  'tr.geo.conj':
    'Cette planète n’est pas détectée en transit : aucune géométrie de transit n’est dessinée.',
  'tr.geo.impossible':
    'Le paramètre d’impact publié vaut au moins 1 plus le rapport des rayons : avec ces valeurs la planète ne passe jamais devant l’étoile, elles contredisent donc un transit détecté. Rien n’est dessiné.',
  'tr.lc.conj':
    'Pas de courbe de lumière : aucun transit n’est détecté pour cette planète.',
  'tr.lc.impossible':
    'Pas de courbe de lumière : la géométrie publiée ne donne aucun transit.',
  'tr.lc.grazing':
    'Transit rasant : une partie seulement de la planète passe devant l’étoile, le carré du rapport des rayons surestimerait donc la profondeur. C’est ici une borne haute ; une profondeur publiée est préférée quand il y en a une.',
  'tr.geoMixed':
    'Les paramètres géométriques viennent de publications différentes ({names}) : leurs valeurs peuvent ne pas être cohérentes entre elles.',
  'tr.src': 'source',
  'tr.btn.prev.conj': 'Conjonction précédente',
  'tr.btn.ref.conj': 'Conjonction de référence',
  'tr.btn.next.conj': 'Conjonction suivante',
  'tr.nearest.conj': 'Conjonctions les plus proches (vues de la Terre)',
  'tr.kind.reference.conj': 'Conjonction de référence (T0)',
  'tr.kind.calculated.conj': 'Conjonction calculée, passée',
  'tr.kind.predicted.conj': 'Conjonction prédite, future',
  'tr.phaseKnown.conj':
    '{v} (0 = conjonction), ±{i} si T0 et la période sont indépendants, au plus ±{b}',
  'tr.t0.conj': 'Temps de conjonction de référence (T0)',
  'tr.title': 'Transit et phase (calculés)',
  'tr.intro':
    'Calculé à partir de l’éphéméride publiée dans la NASA Exoplanet Archive. Galaxy ne détient aucune observation de transit individuelle. La phase place la planète dans le TEMPS le long de son orbite ; l’orientation de l’orbite dans le ciel n’est pas publiée, aucune position 3D n’est donc montrée.',
  'tr.t0': 'Milieu de transit de référence (T0)',
  'tr.t0Value': 'JJ {jd} ({frame}), ±{s}',
  'tr.t0NoErr': 'JJ {jd} ({frame}), incertitude non publiée',
  'tr.period': 'Période utilisée',
  'tr.periodValue': '{p} jours, ±{s}',
  'tr.periodNoErr': '{p} jours, incertitude non publiée',
  'tr.source': 'Source de T0 et de la période',
  'tr.frameAssumed':
    'L’archive ne donne que « {frame} » : l’échelle de temps ou l’origine est supposée, et un plancher systématique de {s} est ajouté à l’incertitude.',
  'tr.conjunction':
    'L’archive ne classe pas cette planète comme détectée en transit : le temps ci-dessus est un temps de conjonction déduit d’un ajustement, et la planète peut ne pas transiter du tout.',
  'tr.duration': 'Durée du transit (premier au dernier contact)',
  'tr.durationValue': '{v} heures',
  'tr.depth': 'Profondeur du transit',
  'tr.depthValue': '{v} % de la lumière de l’étoile',
  'tr.ratio': 'Rapport des rayons planète / étoile',
  'tr.impact': 'Paramètre d’impact',
  'tr.calc': '(calculé par l’archive)',
  'tr.consistency': 'Durée impliquée par la géométrie publiée',
  'tr.consistencyValue': '{v} heures ({d} % d’écart avec la durée publiée)',
  'tr.consistencyWarn':
    'La durée publiée et la géométrie publiée diffèrent de plus de 25 % : elles viennent probablement de publications différentes, ou l’orbite est mal contrainte. Le modèle ci-dessous utilise la durée publiée.',
  'tr.refuse.noT0':
    'Aucun temps de transit de référence n’est publié pour cette planète : aucune phase ne peut être calculée.',
  'tr.refuse.noPeriod':
    'Aucune période orbitale n’est publiée : aucune phase ne peut être calculée.',
  'tr.refuse.noFrame':
    'L’archive ne dit pas dans quel référentiel de temps ce temps est donné (BJD, JD, UTC, TDB) : la phase n’est pas calculée.',
  'tr.refuse.mixed':
    'Le temps de référence vient de {a} et la période de {b}, deux publications différentes. Les mêler ignore la corrélation de leurs erreurs et peut décaler un transit lointain de plusieurs fois son incertitude annoncée : non calculé.',
  'tr.unknownRef': 'une publication non identifiée',
  'tr.when': 'Date et heure (UTC)',
  'tr.btn.ref': 'Transit de référence',
  'tr.btn.prev': 'Transit précédent',
  'tr.btn.next': 'Transit suivant',
  'tr.btn.now': 'Maintenant',
  'tr.phase': 'Phase',
  'tr.phaseKnown':
    '{v} (0 = milieu du transit), ±{i} si T0 et la période sont indépendants, au plus ±{b}',
  'tr.phaseUnknown':
    'Non connue à cette date : l’incertitude peut atteindre {b} % de l’orbite, au-dessus du seuil de 5 % ({n} périodes depuis T0). La planète n’est pas dessinée.',
  'tr.phaseNoSigma':
    'Phase nominale {v}, incertitude inconnue : l’archive ne publie pas d’incertitude pour T0 ou la période, aucune ne peut donc être propagée. Ce n’est pas une prédiction et elle n’est pas dessinée.',
  'tr.nearest': 'Transits les plus proches (vus de la Terre)',
  'tr.kind.reference': 'Référence (T0)',
  'tr.kind.calculated': 'Calculé, passé',
  'tr.kind.predicted': 'Prédit, futur',
  'tr.eventKnown': '{kind} : {date} UTC, ±{i} à ±{b}',
  'tr.eventRef': '{kind} : {date} UTC, ±{i}',
  'tr.eventNoSigma': '{kind} : {date} UTC, incertitude non calculable',
  'tr.uncNote':
    'L’incertitude croît avec le nombre de périodes depuis T0. Le premier chiffre suppose T0 et la période indépendants ; le second suppose la pire corrélation. L’archive ne publie pas leur covariance. Les incertitudes publiées sont souvent optimistes : dans un échantillon de 7 554 paires de publications de 5 143 planètes, en supposant tous les temps en BJD_TDB, 7 à 10 % des prédictions tombaient au-delà de trois fois l’incertitude combinée. Cela décrit cet échantillon et ces hypothèses, pas une garantie pour une planète donnée.',
  'tr.unit.sec': '{v} s',
  'tr.unit.min': '{v} min',
  'tr.unit.hour': '{v} h',
  'tr.unit.day': '{v} j',
  'tr.geo.title': 'Géométrie du transit (modèle)',
  'tr.geo.alt':
    'Vue de face de l’étoile avec la trajectoire de la planète devant elle',
  'tr.geo.note':
    'Vu de la Terre. La planète est à l’échelle (rapport des rayons {k}). Le côté de l’étoile qu’elle traverse est arbitraire : le signe du paramètre d’impact n’est pas publié. Vitesse constante devant le disque.',
  'tr.geo.tiny':
    'La planète fait moins de 2 pixels ici : elle est cerclée pour être repérée, pas agrandie.',
  'tr.geo.out': 'À cette date la planète n’est pas devant l’étoile.',
  'tr.geo.in': 'La planète traverse l’étoile.',
  'tr.geo.none':
    'Paramètre d’impact non publié : la trajectoire devant l’étoile n’est pas tracée.',
  'tr.lc.title': 'Courbe de lumière simplifiée (modèle, pas une mesure)',
  'tr.lc.alt':
    'Courbe de lumière modèle : l’étoile s’assombrit de {d} % pendant {h} heures autour du milieu du transit',
  'tr.lc.note':
    'Trapèze construit à partir de la profondeur, de la durée, du rapport des rayons et du paramètre d’impact publiés. Sans assombrissement centre-bord, sans bruit, sans variabilité de l’étoile.',
  'tr.lc.box':
    'Paramètre d’impact ou rapport des rayons non publié : le creux est tracé en boîte, sans entrée ni sortie.',
  'tr.lc.depthMismatch':
    'La profondeur publiée et le carré du rapport des rayons diffèrent de plus d’un facteur 2 ; la profondeur publiée est tracée.',
  'tr.lc.none':
    'Pas de courbe de lumière : la durée, ou à la fois la profondeur et le rapport des rayons, ne sont pas publiées.',
  'tr.lc.axisX': 'heures depuis le milieu du transit',
  'tr.lc.axisY': 'flux relatif',
  // ── anneau de poussière (GAL-DUST-RINGS-001) ──
  'bi.ring.label': 'Anneau principal : comment il est dessiné',
  'bi.ring.hint':
    'L’anneau principal est un voile de grains de poussière. Galaxy le dessine comme la lumière que ces grains diffusent vers vous, d’après un modèle publié ajusté sur des images de Voyager et de Galileo (Brooks et al. 2004). La poussière renvoie l’essentiel de sa lumière vers l’avant : l’anneau n’est donc visible, ou presque, que lorsqu’on regarde vers le Soleil à travers lui, et il reste toujours très faible.',
  'bi.ring.now':
    'Maintenant : angle de diffusion {theta}° (0° = droit vers le Soleil), anneau vu à {open}° au-dessus de son plan, luminosité I/F d’environ {iof} (1 = une surface blanche au Soleil). {regime}.',
  'bi.ring.nowOutside':
    'Maintenant : angle de diffusion {theta}°. {regime} : l’anneau n’est pas dessiné.',
  'bi.ring.regime.constrained':
    'Dans les angles mesurés par Voyager et Galileo (1,4 à 6,2°)',
  'bi.ring.regime.model':
    'Dans la table du modèle (0,3 à 30°) mais hors des angles mesurés',
  'bi.ring.regime.outside': 'Hors de la table du modèle (0,3 à 30°)',
  'bi.ring.missing':
    'Non dessinés : le halo, les anneaux gossamer et l’extension de Thébé (aucune distribution de tailles n’a été ajustée pour eux, et celle de l’anneau principal ne s’y appliquerait pas), la structure radiale de l’anneau principal et son épaisseur. Le modèle ne contient que la poussière, et sa table s’arrête à 30° de diffusion.',
  'bi.ring.assisted': 'Vue assistée (luminosité ×{gain})',
  'bi.ring.assistedNote':
    'Une aide d’instrument, pas ce que montreraient un œil ou une caméra à l’exposition normale : elle multiplie la luminosité de l’anneau pour qu’on puisse le voir. La dépendance à l’angle de visée reste celle qui est mesurée. Elle est coupée à chaque ouverture de cette fiche.',
  'bi.ring.centre':
    'Le relevé ci-dessus est pris en direction du centre de la planète ; l’image, elle, est calculée en chaque point de l’anneau, avec l’angle réel en ce point.',
  'bi.ring.sources': 'Sources',

  // ---- GAL-EXOPLANET-PERMALINK-001 : l'instant du panneau de transit dans l'adresse
  'tr.addr.refused':
    'La date et l’heure du lien n’ont pas été appliquées : cette planète n’a pas d’éphéméride propagable, aucun instant n’est donc retenu pour elle.',
  // Entrée d'une visite guidée depuis le casque (GAL-XR-TOUR-ENTRY-001), ajoutées en fin de fichier.
  'webxr.time.row': 'Le temps ›',
  'webxr.time.title': 'Le temps',
  'webxr.time.faster': 'Plus vite',
  'webxr.time.slower': 'Moins vite, puis vers le passé',
  'webxr.time.realtime': 'Temps réel',
  'webxr.time.paused': 'En pause',
  'webxr.menu.return': 'Revenir à l’endroit précédent',
  'webxr.menu.closeTour': 'Fermer la visite',
  'webxr.menu.tours': 'Visites guidées ›',
  'webxr.menu.toursTitle': 'Visites guidées',
  'webxr.menu.toursHint': 'Gâchette : lancer · (partiel) : étapes omises',
  'webxr.menu.next': 'Autres visites ›',
  'webxr.menu.prev': '‹ Visites précédentes',
  'webxr.menu.back': 'Retour aux destinations',
  'webxr.menu.partial': '(partiel)',
  'ds.title': 'Espace profond : du ciel aux distances',
  'ds.back': 'Retour au Système solaire',
  'ds.backSky': 'Voir dans le ciel',
  'ds.reset': 'Recentrer la vue',
  'ds.level.near': 'Amas proches (0,5 kpc)',
  'ds.level.galaxy': 'La Voie lactée (15 kpc)',
  'ds.level.group': 'Le Groupe local (1 Mpc)',
  'ds.level.virgo': 'Amas de la Vierge (20 Mpc)',
  'ds.level.announce': 'Échelle : {name}',
  'ds.list': 'Objets dont une distance est publiée',
  'ds.listItem': '{name} · {distance}',
  'ds.selected': 'Objet choisi',
  'ds.noSelection': 'Choisissez un objet dans la liste ou sur la scène.',
  'ds.field':
    'Largeur du champ au niveau du Soleil : {value} ({ly} années-lumière)',
  'ds.symbolic':
    'Symboles : les points ont une taille d’écran constante, jamais une taille réelle. Les cercles bleus sont des repères de distance dans le plan galactique. Le cercle pâle autour d’un objet est le grand axe du catalogue converti en longueur à sa distance, vu de face depuis le Soleil. Il convertit un angle : ce n’est ni la forme ni la vraie taille de l’objet. Le segment doré le long de la ligne de visée est l’incertitude publiée sur la distance.',
  'ds.frame':
    'Repère : le Soleil à l’origine, axes galactiques (x vers le centre galactique), une unité de scène vaut un kiloparsec. La scène du Système solaire n’est pas mise à l’échelle dans cette vue.',
  'ds.help':
    'Glisser pour tourner, molette ou + et - pour zoomer, flèches pour tourner, Échap pour revenir.',
  'ds.sun': 'Soleil',
  'ds.centre': 'Centre galactique · {distance}',
  'ds.ring': '{value} {unit}',
  'ds.card.direction': 'Direction galactique',
  'ds.card.directionValue': 'l = {l}°, b = {b}°',
  'ds.card.apparent': 'Taille apparente (catalogue)',
  'ds.card.apparentValue': '{arcmin} minutes d’arc, environ {moons} Lunes',
  'ds.card.distance': 'Distance',
  'ds.card.distanceValue': '{distance} {err} ({ly} années-lumière)',
  'ds.card.nature': 'Nature de la distance',
  'ds.card.method': 'Méthode',
  'ds.card.applies': 'S’applique à',
  'ds.card.extent': 'Étendue convertie',
  'ds.card.extentNote':
    'Grand axe du catalogue × distance. Une conversion d’angle, pas la vraie taille du système.',
  'ds.card.depth': 'Profondeur le long de la ligne de visée',
  'ds.card.depthValue':
    'jusqu’à {value} {unit} ; la distance donnée est celle du centre',
  'ds.card.errUnspecified':
    'La source donne ce ± sans dire s’il s’agit d’une erreur ou d’une dispersion.',
  'ds.card.reference': 'Référence',
  'ds.card.referenceValue': '{authors} ({year}), doi:{doi}',
  'ds.card.read':
    'Valeur lue dans l’article cité le {date}. Aucun catalogue n’est redistribué.',
  'ds.card.skyOnly':
    'Le catalogue du ciel ne donne qu’une direction et un angle. Cet objet a une distance publiée : il est donc placé dans l’espace.',
  'ds.nature.geometric':
    'Géométrique (une mesure directe, sans luminosité supposée)',
  'ds.nature.standard-candle':
    'Chandelle étalon (luminosité calibrée sur une distance géométrique)',
  'ds.nature.combined': 'Combinaison de plusieurs méthodes',
  'ds.method.vlba-parallax':
    'Parallaxe mesurée avec un réseau de radiotélescopes',
  'ds.method.gaia-mean-parallax':
    'Parallaxe moyenne des membres de l’amas (Gaia DR2)',
  'ds.method.multi-method-mean':
    'Moyenne de parallaxes, de cinématique, de sous-naines, de comptages d’étoiles et de la littérature',
  'ds.method.eclipsing-binaries': 'Étoiles binaires à éclipses',
  'ds.method.cepheids': 'Étoiles variables Céphéides',
  'ds.method.stellar-orbit': 'Orbite d’une étoile autour du trou noir central',
  'ds.method.hst-parallax': 'Parallaxe mesurée par le télescope Hubble',
  'ds.method.red-giant-tip': 'Sommet de la branche des géantes rouges',
  'ds.method.blue-supergiants':
    'Supergéantes bleues (éclat déduit de leur spectre)',
  'ds.method.surface-brightness-fluctuations':
    'Fluctuations de brillance de surface',
  'ds.method.maser-disc':
    'Orbites d’un disque de masers autour du trou noir central',
  'ds.of.central-star': 'l’étoile centrale',
  'ds.of.pulsar': 'le pulsar au centre',
  'ds.arm.three-kpc': 'Bras de 3 kpc',
  'ds.arm.norma': 'Bras de la Règle',
  'ds.arm.scutum-centaurus': 'Bras Écu-Centaure',
  'ds.arm.sagittarius-carina': 'Bras Sagittaire-Carène',
  'ds.arm.local': 'Bras local (Orion)',
  'ds.arm.perseus': 'Bras de Persée',
  'ds.arm.outer': 'Bras extérieur',
  'ds.arms.note':
    'Bras spiraux : lignes ajustées par les auteurs sur les distances mesurées par radio de {stars} jeunes étoiles massives, avec le centre à {centre} kpc. La bande est leur dispersion (un écart-type). Seule la portion où des étoiles ont été mesurées est dessinée : la face opposée de la Galaxie reste vide faute de mesures, pas faute de bras.',
  'ds.of.young-stars': 'les jeunes étoiles de l’amas',
  'ds.of.members': 'les membres de l’amas',
  'ds.of.cluster': 'l’amas',
  'ds.of.galaxy': 'la galaxie',
  'ds.of.galaxy-centre': 'le centre de la galaxie',
  'ds.of.sgra': 'le trou noir central',
  'ds.opened': 'Vue de l’espace profond ouverte',
  'ds.selectedAnnounce': '{name}, {distance}',
  'ds.unknownObject':
    'Cet objet n’a pas de distance publiée ici : la vue s’ouvre sans sélection.',
  'ds.dataUnavailable':
    'Le catalogue du ciel profond est illisible : la vue reste fermée.',
  'ds.unavailable':
    'La vue de l’espace profond ne peut pas s’ouvrir : le contexte graphique est perdu.',
  'ds.visit.start': 'Parcours guidé : du ciel à une longueur',
  'ds.visit.progress': 'Étape {n} sur {total}',
  'ds.visit.prev': 'Précédent',
  'ds.visit.next': 'Suivant',
  'ds.visit.leave': 'Quitter le parcours',
  'ds.visit.resume': 'Reprendre le parcours',
  'ds.visit.paused': 'Le parcours est en pause : la vue est libre.',
  'ds.visit.kinds': 'Ce qu’est chaque information',
  'ds.visit.kind.catalogued':
    'Catalogué : la direction et la taille apparente (OpenNGC).',
  'ds.visit.kind.measured':
    'Mesuré : la distance et son incertitude, d’après l’article cité.',
  'ds.visit.kind.computed':
    'Calculé : la longueur que couvre un angle à cette distance.',
  'ds.visit.kind.illustrative':
    'Illustratif : les points, cercles et traits de la scène.',
  'ds.visit.s.direction.title': 'Partir du ciel : une direction et un angle',
  'ds.visit.s.direction.body':
    'Dans le ciel, {name} s’étend sur {arcmin} minutes d’arc, environ {moons} Lunes. C’est un angle, rien de plus : le même angle peut être celui d’un petit objet proche ou d’un grand objet lointain. Le trait blanc est sa direction vue du Soleil.',
  'ds.visit.s.distance.title': 'Ajouter une distance',
  'ds.visit.s.distance.body':
    'La distance publiée de {name} est {distance} {err}, soit {ly} années-lumière. Le segment doré est cette incertitude. Une direction et une distance placent ensemble l’objet dans l’espace.',
  'ds.visit.s.length.title': 'Transformer l’angle en longueur',
  'ds.visit.s.length.body':
    '{arcmin} minutes d’arc à {distance} couvrent {extent}. C’est le grand axe du catalogue converti en longueur, dessiné par le cercle pâle vu de face. Ce n’est pas la vraie taille de l’objet, dont le bord dépend de la façon de le mesurer.',
  'ds.visit.s.clusters.title': 'Deux amas globulaires',
  'ds.visit.s.clusters.body':
    '{name} paraît large de {arcmin} minutes d’arc, {name2} de {arcmin2}. Leurs distances, {distance} et {distance2}, changent la comparaison : converties, cela fait {extent} contre {extent2}. La distance d’un amas est ici une combinaison de plusieurs méthodes.',
  'ds.visit.s.galaxies.title':
    'Plus grand dans le ciel n’est pas plus grand dans l’espace',
  'ds.visit.s.galaxies.body':
    '{name} paraît plus grand dans le ciel ({arcmin} minutes d’arc contre {arcmin2} pour {name2}) mais il est {nearerBy} fois plus proche. Converti, cela fait {extent} contre {extent2} : la taille apparente est un angle, et l’angle dépend de la distance.',
  'ds.visit.s.recap.title': 'Quatre sortes d’informations',
  'ds.visit.s.recap.body':
    'Une direction et un angle viennent d’un catalogue du ciel. Une distance vient d’une mesure, avec son incertitude et sa nature : ici {name} est à {distance}. Une longueur se calcule avec les deux. Les points et les cercles ne sont dessinés que pour aider à les lire.',
  'deep.card.openSpace': 'Voir dans l’espace',
  'deep.card.frame': 'Cadrer dans le champ de vue',
  'deep.card.unframe': 'Rétablir le champ de vue',
  'deep.card.framed': 'Champ de vue réglé à {fov} degrés pour cadrer l’objet',
  'deep.card.unframed': 'Champ de vue rétabli',
  'deep.card.distanceSource':
    'Distance : {ref}, lue le {date}. Le catalogue lui-même n’en a aucune.',
  'measure.title': 'Mesurer le relief',
  'measure.trigger': 'Mesurer le relief',
  'measure.trigger.note':
    'Choisissez deux points sur la surface et lisez la distance, le profil d’altitude et les pentes, d’après les données d’altitude publiées.',
  'measure.hint.pickA':
    'Cliquez sur la surface pour placer le point A, ou saisissez des coordonnées ci-dessous.',
  'measure.hint.pickB': 'Cliquez maintenant sur le point B.',
  'measure.hint.restart': 'Un nouveau clic repart d’un nouveau point A.',
  'measure.noSource':
    'Le relief de ce corps n’est pas chargé. Approchez-vous de sa surface (à environ huit rayons) avec l’imagerie de surface activée.',
  'measure.approach': 'Se rapprocher',
  'measure.pointA': 'Point A',
  'measure.pointB': 'Point B',
  'measure.coords': 'Saisir des coordonnées',
  'measure.apply': 'Mesurer entre ces points',
  'measure.undo': 'Retirer le dernier point',
  'measure.clear': 'Effacer',
  'measure.busy': 'Lecture des données d’altitude…',
  'measure.error.samePoint': 'Les deux points sont confondus.',
  'measure.error.antipodal':
    'Les deux points sont opposés : le plus court chemin n’est pas défini. Déplacez l’un d’eux.',
  'measure.error.noRelief': 'Aucune donnée d’altitude ne couvre ces points.',
  'measure.error.read':
    'Les données d’altitude n’ont pas pu être lues. Réessayez.',
  'measure.row.distance': 'Distance sur la surface de référence',
  'measure.row.distance.form':
    'Le corps est aplati de {pct} % : la figure du corps est utilisée, le long du grand cercle entre les points.',
  'measure.row.straight': 'Ligne droite à travers l’espace',
  'measure.row.profile': 'Longueur le long du relief',
  'measure.row.delta': 'Différence d’altitude (B moins A)',
  'measure.row.delta.detail': 'A : {a}, B : {b}',
  'measure.row.min': 'Point le plus bas',
  'measure.row.max': 'Point le plus haut',
  'measure.row.at': 'à {distance} de A',
  'measure.row.slopeNet': 'Pente moyenne, de A à B',
  'measure.row.slopeMax': 'Pente la plus raide',
  'measure.row.slopeMax.detail': 'entre des échantillons espacés de {baseline}',
  'measure.unavailable': 'indisponible',
  'measure.why.gaps': 'Une partie du profil n’a pas de mesure.',
  'measure.why.endpoint': 'L’un des deux points n’a pas de mesure.',
  'measure.why.none': 'Aucun point du profil n’a de mesure.',
  'measure.why.underResolved':
    'Les points sont plus proches que la résolution.',
  'measure.res.native': 'Données sources : une valeur tous les {value}',
  'measure.res.nativeUnknown': 'Données sources : résolution non déclarée',
  'measure.res.served': 'Grille servie : un nœud tous les {value}',
  'measure.res.quantum': 'Pas des valeurs stockées : {value}',
  'measure.res.effective':
    'Résolution effective : {value} (échantillons du profil tous les {step})',
  'measure.ref.sphere':
    'Les hauteurs sont comptées au-dessus d’une sphère de référence de rayon {radius}, celle par rapport à laquelle les données sont publiées. Ce n’est pas un niveau de la mer.',
  'measure.ref.ellipsoid':
    'Les hauteurs sont comptées au-dessus de l’ellipsoïde de référence du corps ({axes} km). Ce n’est ni un niveau de la mer ni un géoïde.',
  'measure.ref.relative':
    'La source ne rattache ces hauteurs à aucun niveau global : chaque aire de relief est posée sur sa propre médiane. Les hauteurs se comparent dans une même aire, jamais entre deux.',
  'measure.ref.geoid':
    'Les données contiennent aussi l’ondulation du géoïde ({low} à {high}) : au niveau de la mer, une hauteur lit cette valeur, pas zéro.',
  'measure.cov.transition':
    '{count} échantillons sont dans une transition vers la surface de référence : interpolés, non mesurés.',
  'measure.cov.none':
    '{count} échantillons n’ont aucune mesure : aucune hauteur n’est donnée pour eux.',
  'measure.cov.unavailable': '{count} échantillons n’ont pas pu être lus.',
  'measure.limit.underResolved':
    'Les deux points sont plus proches que la résolution : leurs hauteurs sont données, pas de pente.',
  'measure.limit.levelReduced':
    'Un long profil : le niveau de détail le plus fin n’a pas été lu, pour borner le nombre de requêtes, donc la résolution est plus grossière que la meilleure disponible.',
  'measure.limit.budget':
    'Points non lus : {count} sur {total}. Les {max} requêtes de données qu’une mesure peut faire étaient déjà dépensées, aucune hauteur n’est donnée pour eux.',
  'measure.limit.filled':
    'Environ {pct} % de ce produit est comblé là où rien n’a été mesuré. Les cellules comblées ne sont pas localisées : un point peut en faire partie.',
  'measure.exaggeration': 'Échelle verticale exagérée {factor} fois',
  'measure.section.resolution': 'Résolution',
  'measure.section.reference': 'Référence des hauteurs',
  'measure.section.limits': 'À savoir',
  'measure.chart.label':
    'Profil d’altitude, long de {distance}, du point A au point B. Utilisez les flèches gauche et droite pour le parcourir.',
  'measure.chart.cursor': '{distance} depuis A : {height} ({coords})',
  'measure.chart.cursor.none': '{distance} depuis A : aucune mesure ({coords})',
  'measure.table.summary': 'Valeurs le long du profil',
  'measure.table.distance': 'Distance depuis A',
  'measure.table.height': 'Hauteur',
  'measure.table.nature': 'Nature',
  'measure.nature.measured': 'mesuré',
  'measure.nature.transition': 'transition',
  'measure.nature.none': 'aucune mesure',
  'measure.nature.unavailable': 'indisponible',
  'measure.source': 'Données d’altitude : {title}',
  'measure.credit': 'Crédit : {credit}',
  'measure.announce.point': 'Point {which} placé en {coords}.',
  'measure.announce.result':
    'Distance {distance}, différence d’altitude {delta}.',
  'measure.announce.cleared': 'Mesure effacée.',
  // ── l'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002) ──
  'lab.exp.trip': 'Partir vers une autre planète',
  'lab.exp.trip.blurb':
    'Quand partir vers Mars, combien de temps dure le voyage, à quelle vitesse s’élancer.',
  'lab.trip.intro':
    'Un engin ne va pas tout droit vers une planète. Il part d’un seul élan, puis glisse autour du Soleil jusqu’à croiser la planète, qui a bougé entre-temps. On ne peut partir que lorsque les deux planètes sont bien placées.',
  'lab.trip.from': 'Partir de',
  'lab.trip.to': 'Aller vers',
  'lab.trip.probe': 'Ou refaire le trajet d’une vraie sonde',
  'lab.trip.probe.none': 'Aucune',
  'lab.trip.windows': 'Les bons jours pour partir',
  'lab.trip.wait':
    '{from} et {to} se retrouvent placées de la même façon tous les {n} mois environ. Un bon jour manqué, et il faut attendre le suivant.',
  'lab.trip.answer':
    'Départ le {depart}, arrivée le {arrive} : {days} de voyage.',
  'lab.trip.days': '{n} jours',
  'lab.trip.years': '{n} ans',
  'lab.trip.boost':
    'Depuis une orbite à {km} km de haut, il faut ajouter {v} km/s.',
  'lab.trip.best': 'C’est le jour le moins coûteux de cette rencontre.',
  'lab.trip.more':
    'C’est {p} % de vitesse de plus à combler que le meilleur jour.',
  'lab.trip.never':
    'C’est {x} fois la vitesse à combler le meilleur jour : aucune fusée d’aujourd’hui n’y suffit.',
  'lab.trip.real.same':
    'C’est le vrai jour du départ de {name}, et le jour même que ce calcul préfère.',
  'lab.trip.real.after':
    'C’est le vrai jour du départ de {name}, {n} jours après le jour que ce calcul préfère.',
  'lab.trip.real.before':
    'C’est le vrai jour du départ de {name}, {n} jours avant le jour que ce calcul préfère.',
  'lab.trip.play': 'Jouer le voyage',
  'lab.trip.voyage': '{date}, jour {n} du voyage',
  'lab.trip.mapNote':
    'Vu de dessus. Les orbites et la route sont à l’échelle, les planètes sont dessinées bien plus grosses.',
  'lab.trip.mapAlt':
    'La route autour du Soleil, vue de dessus. Départ : {from}. Arrivée : {to}. Durée : {days}.',
  'lab.trip.mark.depart': '{world}, départ',
  'lab.trip.mark.arrive': '{world}, arrivée',
  'lab.trip.chartTitle': 'Vitesse à combler selon le jour du départ, en km/s',
  'lab.trip.chartNote':
    'Les creux sont les bons jours. La courbe s’arrête là où il faudrait plus de {x} fois la vitesse du meilleur jour.',
  'lab.trip.chartAlt':
    'Courbe de la vitesse à combler pour chaque jour de départ. Creux : {dates}.',
  'lab.trip.tip': '{date} : {v} km/s',
  'lab.trip.departure': 'Départ : {date}',
  'lab.trip.earlier': 'Dates d’avant',
  'lab.trip.later': 'Dates d’après',
  'lab.trip.backTitle': 'Et le retour ?',
  'lab.trip.searching': 'Recherche du retour…',
  'lab.trip.back':
    'Il faut que les planètes soient de nouveau bien placées : {wait} d’attente sur place ({world}), départ le {depart}, retour le {arrive}. L’expédition entière : {total}.',
  'lab.trip.a.coast':
    'Un seul élan au départ, puis la seule attraction du Soleil. Les vraies sondes corrigent leur route quelques fois en chemin.',
  'lab.trip.a.flyby':
    'Aucune aide d’une autre planète en chemin. Passer près de Vénus ou de Jupiter peut épargner beaucoup de vitesse : Cassini et Galileo l’ont fait. C’est pourquoi Uranus et Neptune ne sont pas proposées ici.',
  'lab.trip.a.cost':
    'La vitesse à combler est l’écart avec la première planète au départ, plus l’écart avec la seconde à l’arrivée. Le meilleur jour est celui où cette somme est la plus petite ; une vraie mission pèse aussi la saison, le lieu d’arrivée et la fusée.',
  'lab.trip.a.landing':
    'Décoller du sol et se poser ne sont pas comptés : seulement le voyage, une fois en orbite.',
  'lab.trip.a.sizes':
    'Les positions des planètes sont les vraies, jour par jour ; les dates d’arrivée des vraies sondes sont celles de leurs fiches dans Galaxy.',
  // ── devant le Soleil (lot 65) ──
  'lab.exp.transit': 'Devant le Soleil',
  'lab.exp.transit.blurb':
    'Une planète traverse parfois le disque du Soleil. Rejouez n’importe quel passage de 1600 à 2200, depuis le lieu de votre choix.',
  'lab.card.transits': 'Devant le Soleil',
  'transit.safety':
    'Ne regardez jamais le vrai Soleil sans un filtre fait pour cela, même une seconde : il brûle l’œil sans faire mal. Ici, aucun danger.',
  'transit.which': 'Quel passage',
  'transit.group.earth': 'La Terre vue de Mars',
  'transit.theEarth': 'La Terre',
  'transit.from': 'Vu depuis',
  'transit.centre': 'Le centre de la Terre',
  'transit.compare': 'Comparer avec',
  'transit.compare.none': 'Aucun autre lieu',
  'transit.places.history': 'Lieux qui ont une histoire',
  'transit.places.cities': 'Villes',
  'transit.place.tahiti': 'Tahiti, pointe Vénus',
  'transit.place.vardo': 'Vardø, nord de la Norvège',
  'transit.place.hoole': 'Much Hoole, Angleterre',
  'transit.place.paris': 'Paris',
  'transit.north': 'Nord',
  'transit.skyTop': 'haut du ciel',
  'transit.nowAt': '{place}, le {day}, {time} à l’heure du lieu.',
  'transit.nowCentre': 'Le {day}, {time}, comme vu du centre de la Terre.',
  'transit.nowMars': 'Le {day}, {time}, vu de Mars.',
  'transit.sunUp': 'Le Soleil est à {deg}° au-dessus de l’horizon.',
  'transit.sunLow': 'Le Soleil touche l’horizon.',
  'transit.sunDown': 'Le Soleil est sous l’horizon : on ne voit rien.',
  'transit.where.on': '{planet} est devant le Soleil.',
  'transit.where.edge': '{planet} est à cheval sur le bord.',
  'transit.where.off': '{planet} est à côté du Soleil.',
  'transit.play': 'Jouer le passage',
  'transit.time': 'Heure : {time}',
  'transit.steps': 'Étape par étape',
  'transit.step.first': 'la planète touche le bord',
  'transit.step.second': 'elle est tout entière sur le Soleil',
  'transit.step.middle': 'le milieu',
  'transit.step.third': 'elle touche l’autre bord',
  'transit.step.fourth': 'elle a quitté le Soleil',
  'transit.step.night': 'Soleil sous l’horizon',
  'transit.span': '{m} min {s} s',
  'transit.spanH': '{h} h {m} min {s} s',
  'transit.spanOne': 'D’un bord à l’autre : {span}.',
  'transit.spanBoth':
    'D’un bord à l’autre : {span} depuis {place}, {span2} depuis {other}. Les deux lieux ne voient pas la planète au même endroit du Soleil.',
  'transit.missed':
    'D’ici, la planète passe juste à côté du Soleil sans le toucher.',
  'transit.story.1631m':
    'Le premier passage que quelqu’un ait vu. Kepler l’avait prédit, mais il était mort l’année d’avant. À Paris, Pierre Gassendi regardait.',
  'transit.story.1631v':
    'Un mois après Mercure, Gassendi a cherché Vénus et n’a rien vu : à Paris, le Soleil n’était pas levé. Choisissez Paris pour vérifier.',
  'transit.story.1639':
    'Un jeune Anglais, Jeremiah Horrocks, avait calculé ce passage un mois plus tôt. Son ami William Crabtree et lui semblent être les deux seules personnes à l’avoir vu. Regardez depuis Much Hoole : le Soleil s’y couche en plein passage.',
  'transit.story.1761':
    'Des savants ont traversé le monde pour le chronométrer. Edmond Halley avait expliqué pourquoi : deux lieux éloignés ne voient pas Vénus traverser le Soleil dans le même temps, et l’écart donne la distance du Soleil.',
  'transit.story.1769':
    'James Cook a navigué jusqu’à Tahiti pour ces six heures. « Pas un nuage de toute la journée », écrit-il. Au même moment, Maximilian Hell regardait depuis le nord de la Norvège, sous le Soleil de minuit.',
  'transit.story.2012':
    'La dernière fois que Vénus a traversé le Soleil. La prochaine sera en décembre 2117 : presque personne parmi les vivants de 2012 ne la verra.',
  'transit.story.earth':
    'Vue de Mars, c’est la Terre qui traverse le Soleil, et parfois la Lune à côté d’elle, quatre fois moins large. Personne ne l’a encore vu.',
  'transit.story.past':
    '{planet} a traversé le Soleil le {day}. Choisissez un lieu pour savoir si le Soleil y était levé.',
  'transit.story.ahead':
    '{planet} traversera le Soleil le {day}. Choisissez un lieu pour savoir si on l’y verra.',
  'transit.method.title': 'Mesurer la distance du Soleil, comme en 1769',
  'transit.method.intro':
    'Vénus a mis plus de temps à traverser le Soleil vue de Norvège que vue de Tahiti. Plus le Soleil est proche, plus cet écart est grand. Déplacez le curseur jusqu’à ce que le calcul donne ce que les observateurs ont mesuré.',
  'transit.method.slider': 'Si le Soleil était à {n} millions de km',
  'transit.method.col.what': 'Temps de plus en Norvège',
  'transit.method.col.measured': 'Mesuré en 1769',
  'transit.method.col.computed': 'À cette distance',
  'transit.method.whole': 'D’un bord à l’autre',
  'transit.method.inside': 'Vénus tout entière sur le Soleil',
  'transit.method.tooNear':
    'Les écarts calculés sont trop grands : le Soleil doit être plus loin.',
  'transit.method.tooFar':
    'Les écarts calculés sont trop petits : le Soleil doit être plus près.',
  'transit.method.between':
    'Un écart est trop grand, l’autre trop petit : la réponse est dans ces parages.',
  'transit.method.hit':
    '{n} millions de km : c’est ce que donne la mesure « {what} ».',
  'transit.method.note':
    'Les deux mesures ne sont pas d’accord : environ {a} et {b} millions de km. La vraie distance, {real} millions de km, est entre les deux. Le bord de Vénus semble coller au bord du Soleil, et personne ne savait à quel instant arrêter la pendule. En réunissant plusieurs lieux, les astronomes de l’époque ont trouvé de 150 à 156 millions de km.',
  'transit.a.times':
    'Les heures sont calculées, avec la place des planètes que donne le JPL de la NASA. Elles retrouvent les listes de la NASA à moins de deux minutes près jusqu’en 2060.',
  'transit.a.future':
    'Après 2060, l’heure peut être fausse de plusieurs minutes : personne ne sait prévoir exactement le ralentissement de la rotation de la Terre.',
  'transit.a.size':
    'La planète est dessinée à sa vraie taille. Mercure n’est qu’un point : un cercle aide à le trouver.',
  'transit.a.spots':
    'Les taches du Soleil sont celles comptées ce jour-là, à partir de 1874. Avant, et pour l’avenir, le disque reste nu.',
  'transit.a.air':
    'L’image ne montre ni les nuages, ni l’air qui aplatit le Soleil près de l’horizon.',
  'transit.sources':
    'Sources : positions de JPL Horizons ; listes des passages de la',
  'transit.sources1769': 'Durées de 1769 :',
  // ── fin devant le Soleil ──
  'lab.exp.sky': 'Le ciel d’un lieu',
  'lab.exp.sky.blurb':
    'Tenez-vous au sol d’un monde et levez les yeux : ce qu’il y a dans le ciel, où, et quand le Soleil se lève.',
  'lab.sky.intro':
    'Choisissez un monde et un lieu, puis faites glisser la vue pour tourner la tête. Tout est à sa vraie place et à sa vraie taille.',
  'lab.sky.world': 'Monde',
  'lab.sky.place': 'Lieu',
  'lab.sky.custom': 'Un autre endroit…',
  'lab.sky.lat': 'Latitude',
  'lab.sky.lon': 'Longitude',
  'lab.sky.time': 'Heure, sur une journée du lieu',
  'lab.sky.now': 'Date de la scène',
  'lab.sky.toRise': 'Lever du Soleil',
  'lab.sky.toSet': 'Coucher du Soleil',
  'lab.sky.at':
    '{time}. Heure solaire du lieu : {hour} h {minute}, midi quand le Soleil est au plus haut.',
  'lab.sky.direction': 'Vous regardez vers {wind}',
  'lab.sky.height': 'Lever les yeux : {deg}',
  'lab.sky.rise': 'Lever du Soleil :',
  'lab.sky.set': 'Coucher du Soleil :',
  'lab.sky.sunAt': '{time}, vers {wind}',
  'lab.sky.noRise':
    'Le Soleil ne se lève pas de toute cette journée : c’est la nuit polaire.',
  'lab.sky.noSet':
    'Le Soleil ne se couche pas de toute cette journée : c’est le jour polaire.',
  'lab.sky.dayHours': 'D’un midi au suivant : {v} heures.',
  'lab.sky.dayDays': 'D’un midi au suivant : {v} jours terrestres.',
  'lab.sky.up': 'Au-dessus de l’horizon',
  'lab.sky.down': 'Sous l’horizon',
  'lab.sky.none': 'Seulement les étoiles.',
  'lab.sky.where': 'à {deg} de haut, vers {wind}',
  'lab.sky.moons': '{v} fois plus large que notre pleine Lune',
  'lab.sky.drowned': 'invisible en plein jour',
  'lab.sky.chart': 'Le ciel vers {wind}. Au-dessus de l’horizon : {list}.',
  'lab.sky.air.none':
    'Presque pas d’air ici : le ciel est noir même en plein jour.',
  'lab.sky.air.clear':
    'Le jour, l’air éclairé par le Soleil cache les étoiles.',
  'lab.sky.air.dust':
    'Le jour, la poussière de l’air rend le ciel ocre et cache les étoiles.',
  'lab.sky.air.veiled':
    'Depuis ce sol, la brume ou les nuages cachent tout : on ne verrait jamais ces astres. La vue montre le ciel sans eux.',
  'lab.sky.assume1':
    'Le sol est supposé plat et nu : ni colline, ni bord de cratère, ni immeuble.',
  'lab.sky.assume2':
    'Le Soleil se lève quand son bord supérieur passe l’horizon. Sur la Terre, l’air le relève, et la règle habituelle des almanachs est appliquée ; ailleurs, cet effet n’est pas compté.',
  'lab.sky.assume3':
    'Les disques ont leur vraie largeur. Les étoiles et les planètes lointaines sont des points : ils sont grossis pour être visibles. Les anneaux de Saturne ne sont pas dessinés.',
  'lab.sky.assume4':
    'Seul ce que l’œil nu pourrait voir est cité. L’éclat est calculé d’après la part de lumière que renvoie chaque monde.',
  'lab.sky.eight.title': 'Le huit du Soleil',
  'lab.sky.eight.intro':
    'Regardez le Soleil chaque jour à la même heure de la montre : en un an, il dessine un huit dans le ciel. Sur Mars, il dessine une goutte.',
  'lab.sky.eight.day': 'Part de l’année écoulée depuis la date montrée',
  'lab.sky.eight.hour': 'Heure de la montre',
  'lab.sky.eight.high': '{day} : le Soleil est à {deg} de haut,',
  'lab.sky.eight.under': '{day} : le Soleil est sous l’horizon ({deg}),',
  'lab.sky.eight.ahead': 'en avance de {minutes} min sur la montre.',
  'lab.sky.eight.behind': 'en retard de {minutes} min sur la montre.',
  'lab.sky.eight.onTime': 'à l’heure de la montre.',
  'lab.sky.eight.range':
    'Sur l’année : jusqu’à {ahead} min d’avance, jusqu’à {behind} min de retard, et {tall} entre le plus haut et le plus bas.',
  'lab.sky.eight.chart':
    'Les places du Soleil dans le ciel de {world}, chaque jour de l’année à la même heure',
  'lab.sky.eight.spring': 'printemps',
  'lab.sky.eight.summer': 'été',
  'lab.sky.eight.autumn': 'automne',
  'lab.sky.eight.winter': 'hiver',
  'lab.sky.eight.why':
    'Deux causes. L’axe de la planète est penché : le Soleil monte en été et descend en hiver, et cela seul dessine un huit régulier. L’orbite est ovale : la planète va plus vite quand elle est près du Soleil. Celle de la Terre est presque ronde, et une boucle est seulement plus grande que l’autre. Celle de Mars est bien plus ovale : la petite boucle disparaît.',
  'lab.sky.eight.limits':
    'Les deux ciels sont à la même latitude et à la même échelle. La montre n’a ici ni fuseau ni heure d’été : midi est le milieu du jour moyen du lieu. Les minutes de Mars sont celles de son propre jour, partagé en 24 heures. Le Soleil est dessiné plus gros qu’il n’est.',
  'lab.sky.mars.title': 'Une tempête de poussière vue du sol',
  'lab.sky.mars.intro':
    'Trois rovers ont photographié le Soleil, jour après jour, pour mesurer la poussière au-dessus d’eux. Voici le même endroit à la même heure, en fin d’après-midi, face au Soleil : à gauche un jour clair, à droite le jour que vous choisissez. À l’épaisseur 1, 37 % de la lumière venue d’aplomb passe sans toucher un grain.',
  'lab.sky.mars.rover': 'Mesuré par',
  'lab.sky.mars.slider': 'Jour',
  'lab.sky.mars.worst': 'Le jour mesuré le plus épais',
  'lab.sky.mars.last': 'Le jour du 10,8',
  'lab.sky.mars.day': '{day} (jour {sol} de la mission).',
  'lab.sky.mars.thick': 'Épaisseur {tau}.',
  'lab.sky.mars.said':
    'Épaisseur {tau}, donnée par l’équipe du rover ; l’archive s’arrête cinq jours plus tôt.',
  'lab.sky.mars.share': 'Part du Soleil direct qui atteint le sol : {share}.',
  'lab.sky.mars.under': 'moins de {v}',
  'lab.sky.mars.energy':
    'Ce que les panneaux d’Opportunity produisaient encore, juin 2018',
  'lab.sky.mars.power': '{day} : épaisseur {tau}, {v} wattheures',
  'lab.sky.mars.here': 'Le {day}, {rover} a mesuré ici une épaisseur de {tau}.',
  'lab.sky.mars.limits':
    'L’épaisseur est mesurée, en lumière proche infrarouge. La part de Soleil direct s’en déduit. L’obscurité du ciel est calculée, pour des grains qui renvoient 94 % de la lumière reçue, et l’ocre est une couleur choisie.',
  'lab.sky.mars.panels':
    'Les épaisseurs données au jour le jour par l’équipe ne sont pas tout à fait celles de l’archive, recalculées en décembre 2018. Les panneaux ont perdu plus que le ciel : la poussière s’y déposait aussi.',
  'lab.sky.mars.sources': 'Mesures et énergie :',
  'lab.sky.mars.read': 'Lu le {date}.',
  'lab.sky.mars.failed': 'Les mesures des rovers n’ont pas pu être chargées.',
  'lab.sky.here': 'Voir le ciel d’ici',
  'lab.sky.wind.n': 'le nord',
  'lab.sky.wind.ne': 'le nord-est',
  'lab.sky.wind.e': 'l’est',
  'lab.sky.wind.se': 'le sud-est',
  'lab.sky.wind.s': 'le sud',
  'lab.sky.wind.sw': 'le sud-ouest',
  'lab.sky.wind.w': 'l’ouest',
  'lab.sky.wind.nw': 'le nord-ouest',
  'lab.sky.short.n': 'N',
  'lab.sky.short.ne': 'NE',
  'lab.sky.short.e': 'E',
  'lab.sky.short.se': 'SE',
  'lab.sky.short.s': 'S',
  'lab.sky.short.sw': 'SO',
  'lab.sky.short.w': 'O',
  'lab.sky.short.nw': 'NO',
  'lab.exp.atmosphere': 'Profils atmosphériques',
  'lab.exp.atmosphere.blurb':
    'Suivez la pression et la température mesurées par la sonde Galileo dans Jupiter et par la sonde Huygens dans Titan, un échantillon publié après l’autre, puis comparez les deux à pression égale.',
  'lab.a.worlds': 'Monde montré',
  'lab.a.compare': 'Comparer à pression égale',
  'lab.a.loading': 'Lecture du profil…',
  'lab.a.unavailable': 'Aucun profil mesuré n’est disponible pour ce monde.',
  'lab.a.loadFailed':
    'Le profil n’a pas pu être lu. Choisissez de nouveau le monde pour réessayer.',
  'lab.a.chartLabel':
    'Schéma du profil de {body} : la température à gauche, {other} à droite, et une colonne schématique le long de l’axe vertical. L’échantillon {n} sur {total} est sélectionné.',
  'lab.a.word.pressure': 'la pression',
  'lab.a.word.altitude': 'l’altitude',
  'lab.a.axis': 'Axe vertical',
  'lab.a.axis.altitude': 'Altitude',
  'lab.a.axis.pressure': 'Pression (logarithmique)',
  'lab.a.view': 'Partie montrée',
  'lab.a.view.all': 'Profil entier',
  'lab.a.view.lower': 'Partie basse',
  'lab.a.columnNote':
    'La colonne est un schéma. Sa hauteur suit l’axe vertical et sa couleur suit la température mesurée, de l’échantillon le plus froid au plus chaud sur une échelle logarithmique. Sa largeur ne signifie rien et rien n’y est à l’échelle.',
  'lab.a.legend.range':
    'Couleur : de {cold} (échantillon le plus froid) à {hot} (le plus chaud)',
  'lab.a.legend.solid': 'Trait plein : échantillons publiés',
  'lab.a.legend.dashed':
    'Trait pointillé : ajusté à un modèle, non mesuré point par point',
  'lab.a.legend.gap': 'Bande hachurée : aucun échantillon publié',
  'lab.a.refLine.bar1': 'Niveau de 1 bar',
  'lab.a.refLine.ground': 'Sol',
  'lab.a.sampleOf': 'Échantillon {n} sur {total}',
  'lab.a.position': 'Position dans le profil',
  'lab.a.positionValue': 'Échantillon {n} sur {total}, {altitude}, {pressure}',
  'lab.a.step.prev': 'Échantillon au-dessus',
  'lab.a.step.next': 'Échantillon en dessous',
  'lab.a.play': 'Lire la descente',
  'lab.a.pause': 'Pause',
  'lab.a.replay': 'Relire depuis le haut',
  'lab.a.playNote':
    'La lecture descend le long du schéma à vitesse d’affichage constante, {seconds} s de haut en bas. Elle ne dit rien du temps qu’a mis la sonde : aucun instant n’est publié ici pour chaque échantillon.',
  'lab.a.noMotion':
    'La lecture est désactivée car votre système demande moins de mouvement. Le curseur, les flèches du clavier et les repères font le même travail.',
  'lab.a.altitude.bar1': 'Altitude depuis le niveau de 1 bar',
  'lab.a.altitude.ground': 'Hauteur au-dessus du sol',
  'lab.a.nature': 'Nature de la valeur',
  'lab.a.nature.entry':
    'Profil de l’entrée, réduit par l’équipe de l’instrument',
  'lab.a.nature.fitted': 'Ajusté à l’adiabatique sèche, pas un point mesuré',
  'lab.a.nature.descent': 'Mesuré pendant la descente',
  'lab.a.nature.surface': 'Mesuré au sol',
  'lab.a.published': 'Un échantillon publié, jamais une interpolation.',
  'lab.a.gapNote':
    'Aucun échantillon n’est publié entre {upper} et {lower} : le profil de l’entrée s’arrête et celui de la descente commence. Les courbes sont interrompues à cet endroit.',
  'lab.a.landmarks': 'Repères',
  'lab.a.mark.top': 'Haut du profil',
  'lab.a.mark.pressure': 'Au plus près de {pressure}',
  'lab.a.mark.coldest': 'Échantillon le plus froid',
  'lab.a.mark.bottom': 'Bas du profil',
  'lab.a.mark.surface': 'Sol',
  'lab.a.markNote':
    'L’échantillon le plus froid est un point de ce profil unique. On ne lui donne pas le nom d’une couche de l’atmosphère.',
  'lab.a.table': 'Échantillons autour de la sélection',
  'lab.a.tableCaption':
    'Échantillons publiés autour de celui qui est sélectionné. Choisissez une ligne pour la sélectionner.',
  'lab.a.col.n': 'N°',
  'lab.a.col.nature': 'Nature',
  'lab.a.row.select': 'Sélectionner l’échantillon {n}',
  'lab.a.assume.local':
    'Un profil est une sonde, en un lieu, un jour : ce n’est pas une moyenne de son monde.',
  'lab.a.assume.refs':
    'Jupiter n’a pas de surface solide : ses altitudes se comptent depuis le niveau où la pression vaut 1 bar. Celles de Titan se comptent depuis le sol. Les deux zéros ne sont pas le même endroit.',
  'lab.a.assume.fitted':
    'Sur Jupiter, sous {altitude}, les lignes sont ajustées à l’adiabatique sèche par l’équipe : la source dit que ce n’est pas une liste de points mesurés.',
  'lab.a.assume.titan':
    'Sur Titan, la descente est mesurée : rien n’y est ajusté.',
  'lab.a.assume.colour':
    'Les couleurs montrent la température des échantillons sur une échelle logarithmique, du plus froid au plus chaud du profil. La colonne est un schéma.',
  'lab.a.assume.time':
    'La position verticale et la lecture ne portent ni instant ni trajectoire de la sonde.',
  'lab.a.assume.layers':
    'Aucune couche de l’atmosphère n’est nommée ici : une limite de couche est un résultat de l’analyse de l’équipe de l’instrument, que ces échantillons ne montrent pas à eux seuls.',
  'lab.a.sourceTitle': 'D’où viennent les échantillons',
  'lab.a.src.segment': '{kind} : {product}',
  'lab.a.src.surface': 'Lecture au sol : {product}',
  'lab.a.cmp.intro':
    'Les deux profils sont lus à la même pression. La pression veut dire la même chose sur les deux mondes ; l’altitude, non.',
  'lab.a.cmp.range':
    'Les deux profils couvrent les pressions de {low} à {high}.',
  'lab.a.cmp.slider': 'Pression',
  'lab.a.cmp.go': 'Aller à {pressure}',
  'lab.a.cmp.offset':
    'Échantillon publié le plus proche, à {offset} en pression',
  'lab.a.cmp.gap':
    'Aucun échantillon publié à cette pression : le profil n’en a aucun entre {upper} et {lower}.',
  'lab.a.cmp.outside': 'Cette pression est hors du profil.',
  'lab.a.cmp.altNote':
    'Les altitudes ne sont pas comparées : celles de Jupiter se comptent depuis le niveau de 1 bar, celles de Titan depuis le sol.',
  'lab.a.cmp.chartLabel':
    'Température en fonction de la pression pour Jupiter et pour Titan, sur un même axe de pression.',
  'lab.a.announce':
    'Échantillon {n} sur {total} : {altitude}, {pressure}, {temperature}.',
  'lab.a.announce.cmp': 'À {pressure} : {first} ; {second}.',
  'lab.a.announce.cmpSample': '{name}, {altitude}, {temperature}',
  'lab.a.announce.cmpNone': '{name}, aucun échantillon publié',
  'lab.card.atmosphere': 'Explorer le profil atmosphérique',
  'journal.title': 'Journal de mission',
  'journal.openButton': 'Journal de mission',
  'journal.close': 'Fermer le journal de mission',
  'journal.subject': 'Sonde ou monde',
  'journal.group.crafts': 'Sondes',
  'journal.group.worlds': 'Mondes',
  'journal.filters': "Natures d'événements affichées",
  'journal.kind.launch': 'Lancement',
  'journal.kind.flyby': 'Survol',
  'journal.kind.orbit-insertion': 'Mise en orbite',
  'journal.kind.surface-contact': 'Contact',
  'journal.kind.perihelion': 'Périhélie',
  'journal.kind.perijove': 'Périjove',
  'journal.kind.observation': 'Observation',
  'journal.title.launch': '{craft} : lancement',
  'journal.title.flyby': '{craft} : survol ({body})',
  'journal.title.orbit': '{craft} : mise en orbite ({body})',
  'journal.title.contact.rest': '{craft} : repos à la surface ({body})',
  'journal.title.contact.entry': '{craft} : niveau 1 bar ({body})',
  'journal.title.contact.touch': '{craft} : contact bref ({body})',
  'journal.title.contact.impact': '{craft} : impact ({body})',
  'journal.title.contact.ground': '{craft} : chute au sol ({body})',
  'journal.title.perihelion': '{craft} : au plus près du Soleil',
  'journal.title.perijove': '{craft} : périjove PJ{pj}',
  'journal.title.probe': '{probe} : atmosphère ({body})',
  'journal.probe.galileo-probe': 'La sonde atmosphérique Galileo',
  'journal.probe.huygens': 'La sonde Huygens',
  'journal.obsType.tileset': 'Imagerie : {body}',
  'journal.obsType.heightfield': 'Relief : {body}',
  'journal.obsType.texture': 'Carte de surface : {body}',
  'journal.obsType.profile': 'Atmosphère : {body}',
  'surface.relief.acquiredCandidates':
    'hauteurs tirées d’images : images candidates des index du PDS, de {from} à {to} (pas les dates exactes des images utilisées)',
  'journal.period.mission':
    'bornes de la phase de mission, de {from} à {to} (pas les dates des images de ce produit)',
  'journal.periodShort.candidate-envelope': 'Images candidates, {from} à {to}',
  'journal.periodShort.mission-phase': 'Phase de mission, {from} à {to}',
  'journal.boundsNotScene':
    'Ces bornes ne sont ni la date d’une observation ni celle de la scène.',
  'journal.mixedShort': 'Dates couvrant plusieurs missions',
  'journal.obsMixed':
    'Ce produit mêle plusieurs missions, ses dates ne sont donc pas celles de cette seule sonde : {period}.',
  'journal.undatedShort': 'Date non publiée',
  'journal.since': 'Depuis le {from}',
  'journal.range': 'Du {from} au {to}',
  'journal.computed': 'calculé ici',
  'journal.minutes': '{n} min',
  'journal.fact.distance': 'Distance au centre ({body})',
  'journal.fact.radii': 'En rayons du monde ({body})',
  'journal.fact.altitudeEquator': 'Altitude au-dessus du rayon équatorial',
  'journal.fact.altitudeSun': 'Altitude au-dessus du rayon solaire',
  'journal.fact.speed': 'Vitesse relative ({body})',
  'journal.fact.sunlight':
    'Lumière du Soleil, comparée à la distance de la Terre',
  'journal.fact.light': "Temps de trajet de la lumière jusqu'à la Terre",
  'journal.fact.instrument': 'Instrument',
  'journal.fact.measured': 'Mesuré',
  'journal.fact.recordInstrument': 'Instrument nommé par le produit',
  'journal.fact.archive': "Instruments correspondants de l'archive",
  'journal.discs':
    'Diamètre apparent depuis la sonde ({body}) : {angle}°. La Lune depuis la Terre ce jour-là : {moon}°. Les deux disques sont à la même échelle.',
  'journal.action.scene': 'Voir ce moment dans la scène',
  'journal.action.card': 'Fiche : {body}',
  'journal.action.profile': 'Ouvrir le profil atmosphérique',
  'journal.action.measure': 'Mesurer le relief : {body}',
  'journal.action.imagery': 'Regarder : {body}',
  'journal.action.tour': 'Visite guidée : {title}',
  'journal.scene.outside':
    'Cet instant sort de la trajectoire dont Galaxy dispose : la scène ne peut pas le montrer.',
  'journal.probeCarried':
    '{probe} voyageait avec {craft} et a mesuré avec son propre instrument. Ces valeurs ne viennent pas des instruments de l’orbiteur.',
  'journal.doi': 'Données : doi:{doi}',
  'journal.archiveUnavailable':
    'Le relevé d’archive de cette sonde n’est pas disponible ici.',
  'journal.obsUndated': 'La fiche publiée ne donne aucune date d’observation.',
  'journal.obsNotScene':
    'Ce sont les dates de l’observation, pas la date de la scène.',
  'journal.attribution':
    'Le lien vient de la fiche du produit, qui nomme cette mission et cet instrument. Il ne dit pas quelle image couvre un point donné.',
  'journal.sceneInstant':
    'Dans la scène, l’horloge est réglée sur {instant}, et non sur l’instant ci-dessus.',
  'journal.predicted':
    'Prédit : calculé d’après la solution de trajectoire « {solution} » lue le {date}. Non observé.',
  'journal.derived':
    'Calculé d’après la solution de trajectoire « {solution} » lue le {date}.',
  'journal.entryNote':
    'C’est l’instant où la trajectoire servie franchit le niveau 1 bar. Elle continue en dessous, et ce n’est pas une mesure.',
  'journal.launchSource':
    'Date de lancement du catalogue des sondes de Galaxy.',
  'journal.list': 'Toutes les entrées',
  'journal.excluded':
    '{craft}, {kind} ({body}) : aucune date donnée, {reason}.',
  'journal.reason.boundAtEntry':
    'la sonde est déjà liée en entrant dans la sphère d’influence',
  'journal.reason.companion':
    'la sonde accompagne ce corps sans être liée par sa gravité',
  'journal.reason.coverage': 'la trajectoire publiée s’arrête avant',
  'journal.reason.passing': 'elle n’y est liée que quelques jours',
  'journal.reason.forecast':
    'la trajectoire servie a été écrite avant l’atterrissage',
  'journal.reason.unresolved': 'la trajectoire servie ne le résout pas',
  'journal.instruments': 'Instruments et investigations',
  'journal.noObservations':
    'Galaxy ne détient aucun produit d’observation relié à l’un de ces instruments.',
  'journal.position': '{index} sur {count}',
  'journal.timeline': 'Frise des entrées',
  'journal.prev': 'Entrée précédente',
  'journal.next': 'Entrée suivante',
  'journal.summary.craft':
    '{count} entrées, de la plus ancienne à la plus récente.',
  'journal.summary.body':
    '{count} entrées sur ce monde, de la plus ancienne à la plus récente.',
  'journal.noEvents':
    'Les relevés de Galaxy ne contiennent aucun événement documenté pour cette sonde.',
  'journal.noTrajectory':
    'Galaxy n’a pas de trajectoire utilisable pour cette sonde : c’est une lecture documentaire.',
  'journal.sources':
    'Les événements viennent des relevés dérivés de Galaxy (survols, mises en orbite, contacts, périhélies, périjoves) ; les observations, de ses fiches de produits et profils atmosphériques.',
  'journal.back': 'Revenir au journal',
  // les tsunamis et les grands séismes
  'tsunamis.label': 'Tsunamis et grands séismes',
  'tsunamis.lead':
    'Quand le fond de la mer bouge d’un coup, toute l’eau au-dessus se soulève, et une vague part dans toutes les directions. Au large, elle va aussi vite qu’un avion, et personne ne la remarque. Près des côtes, elle ralentit et monte.',
  'tsunamis.pick': 'Choisir ce qu’on regarde',
  'tsunamis.none': 'Rien',
  'tsunamis.group.tsunami': 'Un tsunami, heure par heure',
  'tsunamis.group.quake': 'Un grand séisme',
  'tsunamis.group.all': 'Tous à la fois',
  'tsunamis.view.lisbon-1755': 'Lisbonne, 1755',
  'tsunamis.view.krakatoa-1883': 'Krakatoa, 1883',
  'tsunamis.view.sanriku-1896': 'Sanriku, Japon, 1896',
  'tsunamis.view.aleutians-1946': 'Îles Aléoutiennes, 1946',
  'tsunamis.view.lituya-1958': 'Baie de Lituya, Alaska, 1958',
  'tsunamis.view.chile-1960': 'Chili, 1960',
  'tsunamis.view.alaska-1964': 'Alaska, 1964',
  'tsunamis.view.sumatra-2004': 'Océan Indien, 2004',
  'tsunamis.view.japan-2011': 'Japon, 2011',
  'tsunamis.view.tonga-2022': 'Tonga, 2022',
  'tsunamis.view.kamchatka-2025': 'Kamtchatka, Russie, 2025',
  'tsunamis.view.antioch-115': 'Antioche, an 115',
  'tsunamis.view.shaanxi-1556': 'Shaanxi, Chine, 1556',
  'tsunamis.view.san-francisco-1906': 'San Francisco, 1906',
  'tsunamis.view.tokyo-1923': 'Tokyo, 1923',
  'tsunamis.view.tangshan-1976': 'Tangshan, Chine, 1976',
  'tsunamis.view.sichuan-2008': 'Sichuan, Chine, 2008',
  'tsunamis.view.haiti-2010': 'Haïti, 2010',
  'tsunamis.view.turkey-2023': 'Turquie et Syrie, 2023',
  'tsunamis.view.tsunamis': 'Tous les tsunamis connus',
  'tsunamis.view.quakes': 'Les grands séismes',
  'tsunamis.story.lisbon-1755':
    'Un séisme au large du Portugal. La vague a touché l’Espagne, le Maroc, l’Angleterre, et même les Antilles.',
  'tsunamis.story.krakatoa-1883':
    'Le volcan a explosé et s’est effondré dans la mer. L’explosion a aussi lancé une onde dans l’air : très loin de là, elle a fait bouger la mer avant l’arrivée de la vague.',
  'tsunamis.story.sanriku-1896':
    'La vague a noyé la côte nord-est du Japon, puis a traversé le Pacifique jusqu’à Hawaï.',
  'tsunamis.story.aleutians-1946':
    'La vague est partie d’Alaska, mais c’est à Hawaï, des heures plus tard, qu’elle a tué le plus.',
  'tsunamis.story.lituya-1958':
    'Le séisme a fait tomber des rochers dans une baie fermée. L’eau est montée sur la pente d’en face et a arraché les arbres. On n’a jamais mesuré de vague plus haute.',
  'tsunamis.story.chile-1960':
    'Le plus fort séisme jamais mesuré. La vague a mis 15 heures pour atteindre Hawaï, et 22 pour le Japon.',
  'tsunamis.story.alaska-1964':
    'Le deuxième plus fort séisme jamais mesuré. Le fond de la mer a bougé sur 800 km environ : la vague est partie de toute cette longueur.',
  'tsunamis.story.sumatra-2004':
    'Le tsunami le plus meurtrier de l’histoire. Le fond de la mer a bougé sur 1 200 km environ, vers le nord : la vague est partie de toute cette longueur.',
  'tsunamis.story.japan-2011':
    'Plus de 500 000 personnes ont dû quitter leur maison, et une centrale nucléaire a été dévastée. La vague a été mesurée tout autour du Pacifique.',
  'tsunamis.story.tonga-2022':
    'Un volcan a explosé sous la mer. L’explosion a lancé dans l’air une onde à la vitesse du son : au loin, elle a soulevé de petites vagues avant l’arrivée du tsunami. Certaines heures relevées devancent donc la ligne.',
  'tsunamis.story.kamchatka-2025':
    'L’un des plus forts séismes jamais mesurés, mais très peu de morts. La vague s’est vue jusqu’au Chili.',
  'tsunamis.story.old':
    'À l’époque, personne ne savait mesurer un séisme. La force et le nombre de morts viennent de vieux récits : ils sont peu sûrs.',
  'tsunamis.story.tsunamis':
    '{count} tsunamis, ceux que la NOAA juge probables ou certains ; le plus ancien a plus de 3 600 ans. Environ deux sur trois entourent le Pacifique, et plus de huit sur dix viennent d’un séisme.',
  'tsunamis.story.quakes':
    '{count} séismes : ceux de magnitude 8 ou plus, et ceux qui ont tué 10 000 personnes ou plus. Les plus meurtriers ne sont pas toujours les plus forts : tout dépend des villes et des maisons.',
  'tsunamis.fact.magnitude': 'magnitude {size}',
  'tsunamis.fact.highest': 'eau jusqu’à {height}',
  'tsunamis.fact.deaths': '{count} morts',
  'tsunamis.state':
    '{delay} après le départ : {done} des {all} endroits sont atteints.',
  'tsunamis.state.before': 'La vague n’est pas encore partie.',
  'tsunamis.run': 'Faire courir la vague, une heure par seconde',
  'tsunamis.stop': 'Arrêter la vague',
  'tsunamis.hours': 'Heures relevées, et hauteur de l’eau',
  'tsunamis.height.under': 'moins de {height}',
  'tsunamis.height.over': '{height} ou plus',
  'tsunamis.cause.quake': 'séisme',
  'tsunamis.cause.volcano': 'volcan',
  'tsunamis.cause.slide': 'glissement de terrain',
  'tsunamis.cause.other': 'autre, ou inconnue',
  'tsunamis.key.deadly': '{count} morts ou plus',
  'tsunamis.key.strong': 'magnitude 8 ou plus, moins de morts',
  'tsunamis.note.front':
    'La ligne blanche est calculée par Galaxy avec la seule profondeur de la mer : plus c’est profond, plus la vague va vite. Un point gris attend la vague. Son heure est celle qu’on a relevée si elle existe, sinon celle du calcul.',
  'tsunamis.note.fit':
    'Vérifié sur {gauges} marégraphes atteints en moins de dix heures : la moitié des heures calculées tombent à moins de {minutes} minutes des vraies.',
  'tsunamis.note.bay':
    'La baie est trop petite pour que Galaxy y calcule la route de la vague : seules les hauteurs relevées sur les rives sont montrées.',
  'tsunamis.note.names':
    'Chaque point réunit les mesures prises à 25 km à la ronde environ, et montre la plus haute. Les noms des lieux sont ceux de la NOAA.',
  'tsunamis.note.all':
    'Plus le point est gros, plus l’eau est montée haut. Plus on remonte le temps, plus il en manque : personne ne les a notés.',
  'tsunamis.note.quakes': 'Plus le point est gros, plus le séisme est fort.',
  // fin des tsunamis
  // la foudre (lot 68)
  'lightning.label.earth': 'Où tombe la foudre',
  'lightning.label.jupiter': 'La foudre de Jupiter',
  'lightning.lead.earth':
    'Chaque seconde, environ {count} éclairs s’allument sur la Terre, de jour comme de nuit. La plupart au-dessus des terres, près de l’équateur, là où le Soleil chauffe le plus le sol.',
  'lightning.lead.jupiter':
    'Jupiter aussi a des éclairs. La sonde Juno les a entendus à la radio pendant ses {flybys} premiers passages tout près de la planète, du {from} au {to} : {whistlers} sifflements et {sferics} craquements. Sur Terre, la foudre tombe surtout près de l’équateur. Sur Jupiter, c’est près des pôles.',
  'lightning.when': 'Quelle carte',
  'lightning.when.year': 'Toute l’année',
  'lightning.when.scene': 'Le mois de la scène',
  'lightning.run': 'Faire défiler les douze mois',
  'lightning.stop': 'Arrêter',
  'lightning.season':
    'Au mois montré, {month}, {share} % de la foudre est dans la moitié nord de la Terre. La foudre suit l’été.',
  'lightning.where': 'Aller à un endroit',
  'lightning.where.most': 'Là où ça tombe le plus',
  'lightning.where.city': 'Villes',
  'lightning.place':
    '{place} : environ {count} éclairs par an dans un carré de 10 km de côté.',
  'lightning.place.first':
    'Aucun autre endroit de la Terre n’en reçoit autant. La nuit, le vent des montagnes rencontre l’air chaud et humide du lac, et l’orage naît.',
  'lightning.place.times': 'C’est {times} fois moins que « {first} ».',
  'lightning.place.month': 'Le mois le plus chargé : {month}.',
  'lightning.year':
    'Éclairs dans un carré de 10 km de côté, mois par mois : {list}.',
  'lightning.legend.year': 'Éclairs en un an, dans un carré de 10 km de côté',
  'lightning.legend.month':
    'Éclairs dans ce mois, dans un carré de 10 km de côté',
  'lightning.legend.from': '{count} ou plus',
  'lightning.sferic': 'Un craquement venait de là',
  'lightning.whistler': 'Un sifflement montait de là',
  'lightning.note.earth':
    'La carte est une moyenne de {first} à {last}. Elle vient d’antennes posées au sol, qui entendent le craquement radio de chaque éclair. Elles en manquent : {heard} par seconde, contre {seen} pour les satellites. Les petites étincelles ne sont pas de vrais éclairs relevés : Galaxy les tire au hasard, là où la carte le dit, au vrai rythme de la Terre.',
  'lightning.note.jupiter':
    'Chaque marque est le milieu d’une très grande zone : l’éclair était quelque part autour. Galaxy a lu les marques sur la carte imprimée dans l’article. Là où elles se recouvrent, une seule peut en valoir plusieurs. Là où il n’y en a pas, Juno n’est peut-être pas passée assez près.',
  'lightning.safety':
    'Si vous entendez le tonnerre, la foudre peut déjà vous atteindre. Aucun endroit n’est sûr dehors : rentrez à l’abri.',
  // fin de la foudre
  // ── les grandes éruptions (lot 69) ──
  'launches.label': 'D’où partent les fusées',
  'launches.reading': 'Lecture de la liste des lancements.',
  'launches.failed':
    'La liste des lancements n’a pas pu être lue. Fermez et rouvrez pour réessayer.',
  'launches.lead':
    'Depuis {year}, {total} fusées ont essayé de mettre quelque chose en orbite, ou de l’envoyer plus loin encore. Elles sont parties de {sites} endroits.',
  'launches.show': 'Les montrer sur le globe',
  'launches.key.total': 'Tous les lancements depuis {year}',
  'launches.key.year': 'Ceux de l’année montrée',
  'launches.pick': 'Aller à une base',
  'launches.pick.none': 'Aucune',
  'launches.option': '{site} ({country}) : {total}',
  'launches.sea': 'En mer',
  'launches.plate': '{year} : {count} lancements',
  'launches.slider': 'Année',
  'launches.year': 'Lancements en {year} : {count}.',
  'launches.chart':
    'Les lancements année par année. Le plus : {count}, en {year}.',
  'launches.chart.site':
    '{site}, année par année. Le plus : {count}, en {year}.',
  'launches.play': 'Dérouler les années',
  'launches.pause': 'Pause',
  'launches.fact.count': 'Lancements : {total}, dont {failed} ratés.',
  'launches.fact.first': 'Premier succès : {day}, avec une fusée {rocket}.',
  'launches.fact.none': 'Aucun n’a encore réussi.',
  'launches.fact.speed':
    'Comme la Terre tourne, le sol avance ici vers l’est à {speed} : un élan pour une fusée qui part de ce côté.',
  'launches.story.baikonur':
    'Le premier satellite, Spoutnik, est parti d’ici le 4 octobre 1957. La première personne dans l’espace, Youri Gagarine, aussi, le 12 avril 1961, du même pas de tir.',
  'launches.story.canaveral':
    'Apollo 11 est parti d’ici pour la Lune le 16 juillet 1969, avec trois personnes à bord. Le centre spatial Kennedy, juste à côté, est compté avec.',
  'launches.story.plesetsk':
    'Aucun autre endroit n’a vu autant de départs : {total}. L’année la plus chargée, il y en a eu {count}, plus d’un par semaine.',
  'launches.story.vandenberg':
    'D’ici, la plupart des fusées partent vers le sud, au-dessus de l’océan, pour mettre des satellites sur un chemin qui passe au-dessus des pôles.',
  'launches.story.kourou':
    'La base de l’Europe, tout près de l’équateur. La première fusée Ariane est partie d’ici le 24 décembre 1979, et le télescope James Webb le 25 décembre 2021.',
  'launches.story.jiuquan':
    'Le premier satellite chinois est parti d’ici le 24 avril 1970, et la première personne envoyée dans l’espace par la Chine, Yang Liwei, le 15 octobre 2003.',
  'launches.story.sriharikota':
    'Une île de la côte est de l’Inde. Chandrayaan-1, la première sonde indienne vers la Lune, est partie d’ici le 22 octobre 2008.',
  'launches.story.mahia':
    'Une seule sorte de fusée part d’ici, l’Electron. La base appartient à la société qui la fabrique, Rocket Lab.',
  'launches.story.starbase':
    'C’est d’ici que part le Starship. Le catalogue ne compte pas ses trois premiers vols, qui ne visaient pas l’orbite.',
  'launches.story.sea-launch':
    'Pas de terre ici : les fusées partaient d’une plateforme flottant sur le Pacifique, en plein sur l’équateur, là où la Terre tourne le plus vite.',
  'launches.story.san-marco':
    'Deux plateformes italiennes posées dans la mer, au large du Kenya. Neuf satellites en sont partis entre 1967 et 1988.',
  'launches.story.hammaguir':
    'Dans le Sahara, en Algérie. La France a mis d’ici son premier satellite en orbite, le 26 novembre 1965. C’était le troisième pays à le faire avec sa propre fusée, après l’Union soviétique et les États-Unis.',
  'launches.story.woomera':
    'Un désert du sud de l’Australie. WRESAT, le premier satellite du pays, est parti d’ici le 29 novembre 1967.',
  'launches.note':
    'Compte arrêté au {last}, échecs compris. Ne sont pas comptées les fusées qui ne visaient pas l’orbite, ni celles qui ont explosé avant de quitter le sol. Une fusée lâchée par un avion est comptée là d’où l’avion a décollé. En mer, la place est approximative.',
  'sea.label': 'La mer qui monte et qui descend',
  'sea.reading': 'Lecture de la carte des fonds marins.',
  'sea.failed':
    'La carte des fonds marins n’a pas pu être lue. Fermez et rouvrez pour réessayer.',
  'sea.lead':
    'Il y a {years} ans, tant d’eau était prise dans les glaces posées sur la terre que la mer était {height} plus bas. Déplacez la mer et regardez les côtes changer. Le trait clair est la côte d’aujourd’hui.',
  'sea.slider': 'Niveau de la mer',
  'sea.today': 'La mer d’aujourd’hui',
  'sea.lower': 'Mer {height} plus bas',
  'sea.higher': 'Mer {height} plus haut',
  'sea.now': 'Aujourd’hui',
  'sea.ago': 'Il y a {years} ans',
  'sea.melted': 'Si toute la glace fondait',
  'sea.state.today': 'La mer est à son niveau d’aujourd’hui.',
  'sea.state.lower': '{level} : la terre ferme gagne {land} millions de km².',
  'sea.state.higher':
    '{level} : {land} millions de km² de terres sont sous l’eau.',
  'sea.pick': 'Aller à un endroit',
  'sea.pick.none': 'Aucun',
  'sea.place.channel': 'La Manche et la mer du Nord',
  'sea.place.bering': 'De l’Asie à l’Alaska',
  'sea.place.sahul': 'L’Australie et la Nouvelle-Guinée',
  'sea.place.sunda': 'L’Indonésie',
  'sea.place.provence': 'La grotte Cosquer, près de Marseille',
  'sea.place.florida': 'La Floride',
  'sea.place.lowlands': 'Les Pays-Bas et le Danemark',
  'sea.place.bengal': 'Le Bangladesh',
  'sea.place.antarctica': 'L’Antarctique',
  'sea.story.channel':
    'La Manche était à sec, et une grande partie de la mer du Nord aussi. Plus tard, quand la glace a commencé à fondre, des gens ont chassé et vécu dans des villages là où les bateaux pêchent aujourd’hui.',
  'sea.story.bering':
    'Une plaine d’herbe, toute plate, reliait l’Asie à l’Alaska. Elle faisait 1 600 km du nord au sud : on pouvait la traverser à pied sans jamais voir la mer.',
  'sea.story.sahul':
    'L’Australie et la Nouvelle-Guinée ne faisaient qu’une seule terre, appelée Sahul. Des gens y vivaient déjà : une partie de leur pays est aujourd’hui sous la mer.',
  'sea.story.sunda':
    'Bornéo, Java et Sumatra n’étaient pas des îles : c’était le bout de l’Asie. La mer peu profonde qui les sépare était une terre.',
  'sea.story.provence':
    'L’entrée de cette grotte peinte est aujourd’hui à {entrance} sous la mer. Quand on y a dessiné des animaux, dont des phoques et des grands pingouins, le rivage était à 6 à 10 km de là.',
  'sea.story.florida':
    'Avec toute la glace fondue, la Floride a disparu, et la mer remonte loin dans la vallée du Mississippi.',
  'sea.story.lowlands':
    'Avec toute la glace fondue, les Pays-Bas et presque tout le Danemark sont sous l’eau, et le nord de l’Allemagne aussi.',
  'sea.story.bengal':
    'Avec toute la glace fondue, la mer couvre presque tout le Bangladesh, un pays bâti par la boue de grands fleuves.',
  'sea.story.antarctica':
    'Sans sa glace, l’Antarctique serait une terre plus petite, entourée d’îles. En vrai, le sol, libéré de ce poids, remonterait lentement.',
  'sea.history': '800 000 ans de mer',
  'sea.history.text':
    'La mer descend quand de grandes glaces s’étendent, et remonte quand elles fondent. C’est arrivé bien des fois en {years} ans. Au plus bas, elle était {height} sous le niveau d’aujourd’hui.',
  'sea.time': 'Remonter le temps',
  'sea.play': 'Dérouler le temps',
  'sea.pause': 'Pause',
  'sea.note':
    'C’est une carte simple : elle garde les fonds et les côtes d’aujourd’hui. En vrai, le poids de la glace avait enfoncé le sol, qui remonte encore. Une case fait 9 km : un détroit étroit peut manquer. La courbe est bonne à {spread} près environ. Les grandes glaces ne sont dessinées que pour le dernier âge glaciaire et seulement au nord ; celles du Groenland et de l’Antarctique ne partent qu’au dernier cran. Depuis 1880, la mer est montée de {since} à {until} cm.',
  'eruptions.label': 'Les grandes éruptions',
  'eruptions.lead':
    'Un volcan peut lancer sa cendre plus haut que les avions. Choisissez une éruption : vous allez au volcan, ce jour-là, et la cendre monte à sa vraie hauteur.',
  'eruptions.pick': 'Choisir ce qu’on regarde',
  'eruptions.none': 'Rien',
  'eruptions.view.all': 'Tous les volcans à la fois',
  'eruptions.view.santorini': 'Santorin',
  'eruptions.view.vesuvius-79': 'Vésuve, 79',
  'eruptions.view.tambora-1815': 'Tambora, 1815',
  'eruptions.view.krakatoa-1883': 'Krakatoa, 1883',
  'eruptions.view.pelee-1902': 'Montagne Pelée, 1902',
  'eruptions.view.katmai-1912': 'Novarupta, 1912',
  'eruptions.view.st-helens-1980': 'Mont Saint Helens, 1980',
  'eruptions.view.ruiz-1985': 'Nevado del Ruiz, 1985',
  'eruptions.view.pinatubo-1991': 'Pinatubo, 1991',
  'eruptions.view.eyjafjallajokull-2010': 'Eyjafjallajökull, 2010',
  'eruptions.view.tonga-2022': 'Hunga Tonga, 2022',
  'eruptions.story.all':
    'Les {volcanoes} volcans de la liste des éruptions marquantes de la NOAA. {near} d’entre eux sont à moins de {km} km d’un bord où deux plaques de la croûte terrestre se rapprochent. Autour du Pacifique, ils dessinent la ceinture de feu.',
  'eruptions.story.santorini':
    'À l’âge du bronze, cette île grecque a explosé. Le milieu du volcan s’est effondré, et la mer a rempli le trou : c’est la baie ronde qu’on voit aujourd’hui.',
  'eruptions.story.vesuvius-79':
    'Environ 3 m de cendre et de pierres légères sont tombés sur Pompéi. Puis des nuages brûlants ont dévalé les pentes. Les villes romaines de Pompéi et d’Herculanum sont restées enfouies pendant des siècles.',
  'eruptions.story.tambora-1815':
    'La plus grande éruption jamais racontée par des témoins. Son voile a caché une part du Soleil au monde entier. À l’été 1816, il a neigé en Nouvelle-Angleterre, et des pluies froides ont gâché les récoltes d’Europe. La faim a tué plus de monde que le volcan.',
  'eruptions.story.krakatoa-1883':
    'L’île s’est détruite elle-même. Ce sont surtout les vagues soulevées qui ont tué : vous pouvez les suivre dans « Tsunamis et grands séismes ».',
  'eruptions.story.pelee-1902':
    'Un nuage brûlant de gaz et de cendre a dévalé la pente et détruit la ville de Saint-Pierre, en Martinique. Aucun volcan n’a tué plus de monde au 20e siècle.',
  'eruptions.story.katmai-1912':
    'La plus grande éruption du 20e siècle a duré presque trois jours, dans un coin presque vide de l’Alaska.',
  'eruptions.story.st-helens-1980':
    'Un séisme a fait glisser tout un côté de la montagne : le plus grand glissement de terrain jamais relevé. Le volcan, ouvert d’un coup, a explosé de côté. Regardez son cratère : il lui manque un bord.',
  'eruptions.story.ruiz-1985':
    'Une éruption modeste, sur une montagne couverte de neige et de glace. La glace a fondu, et des fleuves de boue ont descendu les vallées jusqu’à la ville d’Armero.',
  'eruptions.story.pinatubo-1991':
    'Les scientifiques l’ont vue venir, et les habitants sont partis à temps : au moins 5 000 vies sauvées. Son voile a refroidi la Terre d’environ un demi-degré jusqu’en 1993.',
  'eruptions.story.eyjafjallajokull-2010':
    'Un petit nuage à côté des autres, mais le vent l’a poussé vers l’Europe. Une grande partie du ciel du nord de l’Europe a été fermée aux avions.',
  'eruptions.story.tonga-2022':
    'Le plus haut nuage de volcan jamais mesuré par des satellites. Le volcan est sous la mer : l’eau changée en vapeur d’un seul coup a aidé à pousser le nuage jusqu’à la troisième couche de l’air.',
  'eruptions.when.santorini': 'Il y a environ 3 600 ans',
  'eruptions.when.vesuvius': 'L’an 79',
  'eruptions.fact.vei': 'force {vei} sur 8',
  'eruptions.fact.deaths': '{count} morts',
  'eruptions.fact.deathsAbout': 'environ {count} morts',
  'eruptions.side': 'Voir la cendre de côté (mode Exploration)',
  'eruptions.everest': 'Everest',
  'eruptions.plume.over': 'au moins {height}',
  'eruptions.key.deadly': 'une éruption y a tué {count} personnes ou plus',
  'eruptions.key.other': 'les autres',
  'eruptions.key.edge': 'deux plaques se rapprochent',
  'eruptions.heights': 'Jusqu’où la cendre est montée',
  'eruptions.note.all':
    'Plus le point est gros, plus la plus forte éruption du volcan l’a été. La liste garde les éruptions marquantes : des morts, des dégâts, un tsunami ou une grande force. Les morts d’un séisme ou d’une vague venus avec l’éruption sont comptés aussi.',
  'eruptions.note.plume':
    'Seule la hauteur du nuage est mesurée ; sa forme et sa largeur sont dessinées. Le sol est celui d’aujourd’hui. Pour les éruptions anciennes, les scientifiques retrouvent la hauteur grâce aux pierres retombées.',
  'eruptions.note.none':
    'Aucune page que nous avons pu lire ne donne la hauteur de ce nuage : il n’est pas dessiné. Le sol est celui d’aujourd’hui.',
  // ── les jets des mondes glacés (lot 66) ──
  'icejets.label.enceladus': 'Geysers',
  'icejets.label.triton': 'Geysers vus en 1989',
  'icejets.label.europa': 'Des geysers ? On ne sait pas',
  'icejets.lead.enceladus':
    '{count} geysers de glace et de vapeur, placés un par un grâce aux photos de la sonde Cassini. Presque tous sortent de quatre longues fissures, les rayures de tigre. Ils viennent sans doute de la mer cachée sous la glace.',
  'icejets.lead.triton':
    'En 1989, la sonde Voyager 2 a vu deux panaches sombres sur Triton. L’un montait tout droit jusqu’à {height} environ, puis le vent l’emportait. La sonde a vu aussi environ 120 traînées sombres sur le sol, peut-être laissées par d’autres panaches.',
  'icejets.lead.europa':
    'Europe a-t-elle des geysers ? On ne sait pas. Le télescope Hubble a cru en voir plusieurs fois, à la limite de ce qu’il sait mesurer. Voici deux de ces endroits.',
  'icejets.legend.enceladus':
    'Un trait de lumière par geyser ; sa source est quelque part dans le cercle. Cercle en pointillé : un geyser vu peu de temps. Les traits font {height} de haut et sont droits : c’est un choix de dessin. Le vrai nuage monte bien plus haut, et beaucoup de jets penchent.',
  'icejets.legend.triton':
    'Un trait sombre monte à la vraie hauteur, et la traînée part vers l’ouest. C’est petit : approchez-vous pour le voir.',
  'icejets.legend.europa':
    'Un point d’interrogation montre chaque endroit soupçonné. Galaxy n’y dessine aucun jet.',
  'icejets.orbit':
    'À la date affichée, Encelade est à {now} de Saturne. Cette distance va de {near} à {far}.',
  'icejets.orbit.now':
    'Elle est au plus loin : les fissures crachent environ quatre fois plus de glace qu’ailleurs sur son orbite.',
  'icejets.orbit.wait':
    'Elle sera au plus loin dans {hours} h : les fissures crachent alors environ quatre fois plus de glace qu’ailleurs sur son orbite.',
  'icejets.peak': 'Aller au moment le plus fort',
  'icejets.pick': 'Choisir un endroit',
  'icejets.none': 'Aucun',
  'icejets.place.damascus': 'Rayure Damascus',
  'icejets.place.baghdad': 'Rayure Baghdad',
  'icejets.place.cairo': 'Rayure Cairo',
  'icejets.place.alexandria': 'Rayure Alexandria',
  'icejets.place.mahilani': 'Mahilani',
  'icejets.place.hili': 'Hili',
  'icejets.place.hubble-2012': 'Soupçonné en 2012',
  'icejets.place.hubble-2014': 'Soupçonné en 2014 et 2016',
  'icejets.story.stripe': '{count} des {all} geysers sont sur cette rayure.',
  'icejets.story.mahilani':
    'Un panache confirmé par Voyager 2. Sa traînée s’étirait sur plus de {trail} vers l’ouest.',
  'icejets.story.hili':
    'L’autre panache confirmé par Voyager 2. Il avait lui aussi une traînée vers l’ouest.',
  'icejets.story.hubble-2012':
    'En 2012, Hubble a vu une faible lueur au-dessus du sud d’Europe, entre 55 et 75° sud. Ses découvreurs étaient sûrs à 99,9 % d’y voir de la vapeur d’eau. En 2026, ils ont refait leur calcul avec quatorze ans d’observations : moins de 90 %. Pour eux, ce n’est plus une preuve.',
  'icejets.story.hubble-2014':
    'En mars 2014, puis en février 2016, Hubble a vu une tache sombre au même endroit, au bord d’Europe qui passait devant Jupiter. Si c’était un jet, il faisait environ {low}, puis {high} de haut. La nuit, le sol y est aussi un peu plus chaud qu’ailleurs.',
  'icejets.margin.enceladus':
    'Galaxy a lu ces places sur la carte de la NASA, puis a calé cette carte sur sa propre image d’Encelade, à {width} près environ.',
  'icejets.margin.triton':
    'Aucune sonde n’y est retournée depuis : on ne sait pas si ces panaches jaillissent encore.',
  'icejets.margin.europa':
    'En 1997, la sonde Galileo a peut-être traversé un jet : ses instruments ont senti un bref sursaut du champ magnétique. Le télescope Webb, lui, n’a rien vu. La sonde Europa Clipper cherchera de près à partir de 2030.',
  // ── fin des jets ──
  'devils.label': 'Les tourbillons de poussière',
  'devils.lead':
    'Comme sur Terre, l’air chauffé par le sol monte en tournant, et la poussière le rend visible. Sur Mars, un tel tourbillon peut monter à 20 km.',
  'devils.pick': 'Montrer un tourbillon',
  'devils.none': 'Aucun',
  'devils.group.close': 'Vus de près',
  'devils.group.wind': 'Poussés par le vent, le plus rapide d’abord',
  'devils.group.map': 'Sur toute la planète',
  'devils.view.giant': 'Le géant d’Amazonis',
  'devils.view.serpent': 'Le serpent',
  'devils.view.ridge': 'Celui de la crête',
  'devils.view.pair': 'Celui qui en avale un autre',
  'devils.view.sound': 'Celui qu’on a entendu',
  'devils.view.wind': '{day}, {speed}',
  'devils.view.all': 'Tous, par saison',
  'devils.view.spring': 'Printemps au nord, automne au sud',
  'devils.view.summer': 'Été au nord, hiver au sud',
  'devils.view.autumn': 'Automne au nord, printemps au sud',
  'devils.view.winter': 'Hiver au nord, été au sud',
  'devils.over': 'plus de {height}',
  'devils.hour': '{speed} : son chemin en une heure',
  'devils.enlarged': 'dessiné agrandi',
  'devils.note.enlarged':
    'La carte du sol est ici trop floue pour descendre tout près : ce tourbillon est dessiné agrandi. Sa forme et sa rotation sont dessinées aussi.',
  'devils.everest': 'Everest',
  'devils.eiffel': 'Tour Eiffel',
  'devils.amazonis': 'Amazonis : {share} d’entre eux',
  'devils.time': '{hours} h {minutes}',
  'devils.fact.hour': '{time} au Soleil du lieu',
  'devils.fact.tall': 'hauteur : {height}',
  'devils.fact.wide': 'largeur : {width}',
  'devils.fact.wind': '{speed} {way}',
  'devils.way.n': 'vers le nord',
  'devils.way.ne': 'vers le nord-est',
  'devils.way.e': 'vers l’est',
  'devils.way.se': 'vers le sud-est',
  'devils.way.s': 'vers le sud',
  'devils.way.sw': 'vers le sud-ouest',
  'devils.way.w': 'vers l’ouest',
  'devils.way.nw': 'vers le nord-ouest',
  'devils.side': 'Le voir de côté, à sa vraie hauteur',
  'devils.story.giant':
    'Une colonne de poussière haute comme plus de deux Everest, photographiée depuis l’orbite par la caméra HiRISE, dans la plaine d’Amazonis.',
  'devils.story.serpent':
    'Une brise d’ouest le courbe à mi-hauteur, et son ombre ondule sur le sol comme un serpent. C’est la longueur de cette ombre qui donne sa hauteur.',
  'devils.story.ridge':
    'Le robot Perseverance l’a filmé de loin. Seul le bas tient dans l’image : c’est son ombre qui a donné le reste de sa hauteur.',
  'devils.story.pair':
    'Le robot Perseverance a filmé ce grand tourbillon pendant qu’il en avalait un petit, large de 5 m.',
  'devils.story.sound':
    'Il est passé juste sur le robot Perseverance pendant que son micro était allumé. C’est le premier tourbillon entendu sur Mars : le vent, puis des grains de poussière qui frappent le robot.',
  'devils.story.fastest':
    'Le plus rapide de l’étude : {speed}. Mais l’air de Mars est si mince que ce vent ne vous pousserait pas plus fort qu’un vent de {felt} sur Terre.',
  'devils.story.wind':
    'Le vent poussait celui-ci à {speed}. Des sondes l’ont vu bouger entre deux images prises à quelques secondes d’écart : c’est ainsi qu’on a mesuré le vent.',
  'devils.story.all':
    '{seen} tourbillons vus depuis l’orbite entre {from} et {to}. {share} sont dans la plaine d’Amazonis, où les points s’empilent : on en distingue {read} sur la carte publiée.',
  'devils.story.spring':
    'C’est le printemps au nord : la plaine d’Amazonis se remplit de tourbillons.',
  'devils.story.summer':
    'C’est l’été au nord, et la plupart des tourbillons sont de ce côté.',
  'devils.story.autumn':
    'C’est l’automne au nord et le printemps au sud : les tourbillons ont changé de côté.',
  'devils.story.winter':
    'C’est l’été au sud : les tourbillons dessinent une ceinture autour de la planète, surtout entre 50 et 60 degrés sud.',
  'devils.note.column':
    'La hauteur est la vraie ; la forme et la rotation sont dessinées.',
  'devils.note.thin':
    'La hauteur est la vraie ; la forme et la rotation sont dessinées, et la colonne est élargie pour qu’on la voie.',
  'devils.note.away': 'Il est posé à la place du robot, qui en était à {away}.',
  'devils.note.hour':
    'La source ne dit pas l’heure : la scène montre le début de l’après-midi là-bas.',
  'devils.note.wind':
    'La flèche est le chemin qu’il ferait en une heure à cette vitesse. Un tourbillon ne dure pas toujours aussi longtemps.',
  'devils.note.map':
    'Chaque point a été lu sur la carte de l’étude. Les sondes ne regardent pas tous les endroits autant : un vide ne prouve pas qu’il n’y en a pas.',
  'devils.hours':
    'Ils vivent le jour : on en voit de {first} à {last}, surtout entre {from} et {to}, quand le Soleil est haut.',
  'redspot.label': 'La Grande Tache rouge rétrécit',
  'redspot.lead':
    'La Grande Tache rouge est une tempête géante. Autrefois, trois Terres y tenaient côte à côte. Aujourd’hui, une seule y tient à peine.',
  'redspot.show': 'Montrer sa taille sur Jupiter',
  'redspot.late1800s': 'Avant 1900',
  'redspot.now': '{year} : {width} de large, soit {count} fois la Terre.',
  'redspot.note':
    'Les quatre premières largeurs sont publiées par la NASA. Galaxy a mesuré les trois dernières sur les cartes de Hubble qu’il montre, à 500 km (300 miles) près. La planète est tournée pour que la Tache soit au soleil. Pour une année sans carte, la largeur d’alors est dessinée sur la carte la plus récente. Personne ne sait si la tempête cessera de rétrécir ou disparaîtra.',
  'belt.label': 'La ceinture d’astéroïdes et ses trous',
  'belt.lead':
    'Entre Mars et Jupiter, plus d’un million d’astéroïdes tournent autour du Soleil. De loin, Jupiter y a creusé des vides.',
  'belt.show': 'Montrer les astéroïdes',
  'belt.scenes': 'Quoi regarder',
  'belt.scene.cloud': 'La ceinture telle qu’elle est',
  'belt.scene.gaps': 'Les mêmes astéroïdes, rangés',
  'belt.scene.side': 'Vue de côté',
  'belt.scene.hildas': 'Le triangle des Hilda',
  'belt.scene.trojans': 'Les deux essaims de Jupiter',
  'belt.story.cloud':
    '{count} astéroïdes, chacun à sa vraie place ce jour-là. Vus ainsi, aucun trou. Et presque rien que du vide : d’un astéroïde à son voisin, environ 3 millions de km (2 millions de milles).',
  'belt.story.gaps':
    'Chaque astéroïde est maintenant posé à sa distance moyenne au Soleil, et les vides apparaissent. À « 3 pour 1 », il ferait exactement trois tours pendant que Jupiter en fait un. Jupiter le tirerait toujours aux mêmes endroits, jusqu’à changer son chemin.',
  'belt.story.side':
    'La ceinture n’est pas un anneau plat : elle est épaisse, comme un pneu. Beaucoup d’astéroïdes montent au-dessus des planètes, puis plongent en dessous.',
  'belt.story.hildas':
    'En orange, {hildas} Hilda : trois tours pendant que Jupiter en fait deux. Ici, la même horlogerie les protège : quand ils s’éloignent du Soleil, Jupiter est toujours ailleurs. Ensemble, ils dessinent un triangle qui tourne avec Jupiter.',
  'belt.story.trojans':
    'En bleu, les Troyens partagent le chemin de Jupiter : {ahead} devant elle, {behind} derrière. Ils l’accompagnent tout autour du Soleil sans jamais la rattraper.',
  'belt.run': 'Laisser passer douze ans',
  'belt.gap': '{laps} pour {of}',
  'belt.ahead': 'Devant Jupiter',
  'belt.behind': 'Derrière Jupiter',
  'belt.outside': 'Montrée de {from} à {to} seulement',
  'belt.kind.belt': '{count} dans la ceinture et autour',
  'belt.kind.hilda': '{count} Hilda',
  'belt.kind.trojan': '{count} Troyens',
  'belt.note':
    'Seuls les {count} plus brillants sont dessinés, plus gros que 3 à 6 km (2 à 4 milles) selon qu’ils sont clairs ou sombres ; on en connaît {known} en tout. Leur place vient d’orbites simples, justes à {drift} degrés près de {from} à {to} : hors de ces années, rien n’est dessiné. Tous les points ont la même taille ; à leur vraie taille, on ne les verrait pas.',
  'forest.label': 'Les forêts qui disparaissent, et pourquoi',
  'forest.lead':
    'Depuis {year}, des satellites repèrent chaque bout de forêt qui disparaît. En voici la carte, avec une couleur par cause. Perdre des arbres n’est pas toujours perdre la forêt : ici elle repousse, là jamais.',
  'forest.show': 'Montrer la carte sur le globe',
  'forest.only': 'Causes montrées',
  'forest.all': 'Toutes',
  'forest.group.farms': 'Champs et pâturages qui restent',
  'forest.group.fire': 'Feu',
  'forest.group.logging': 'Coupe de bois',
  'forest.group.shifting': 'Petits champs, vite abandonnés',
  'forest.group.built': 'Mines, villes et routes',
  'forest.group.nature': 'Tempêtes, crues, insectes',
  'forest.cause.farms': 'champs ou pâturages',
  'forest.cause.mines': 'mines ou énergie',
  'forest.cause.shifting': 'petits champs, vite abandonnés',
  'forest.cause.logging': 'coupe de bois',
  'forest.cause.fire': 'feu',
  'forest.cause.towns': 'villes ou routes',
  'forest.cause.nature': 'tempêtes, crues ou insectes',
  'forest.now': '{who}, de {first} à {last} : {area} d’arbres perdus',
  'forest.area.metric': '{area} km²',
  'forest.area.imperial': '{area} milles carrés',
  'forest.none': '{who} : pas de forêt comptée ici',
  'forest.few': 'moins de {percent}',
  'forest.touch': 'Touchez un pays pour voir ce qu’il a perdu, et pourquoi.',
  'forest.here': 'Cause principale à l’endroit touché : {cause}.',
  'forest.here.none': 'Aucune perte repérée juste à l’endroit touché.',
  'forest.place.world': 'Le monde',
  'forest.place.amazon': 'Le Brésil, défriché pour les champs',
  'forest.place.indonesia': 'L’Indonésie, devenue plantations',
  'forest.place.congo': 'Le Congo, au bord des routes',
  'forest.place.sweden': 'La Suède, coupée et replantée',
  'forest.place.siberia': 'La Sibérie en feu',
  'forest.place.gold': 'Le Pérou, pour l’or',
  'forest.story.world':
    'Environ un tiers des arbres perdus ne repousseront pas : surtout des champs et des pâturages ont pris leur place. Le reste peut repousser, parfois après des dizaines d’années.',
  'forest.story.amazon':
    'En rose, la forêt grignotée par le sud pour faire des champs et des pâturages. Plus au nord, son cœur tient encore debout. En 2025, le Brésil a perdu bien moins de forêt ancienne que l’année d’avant.',
  'forest.story.indonesia':
    'Des champs et des plantations ont remplacé la forêt, à Sumatra et à Bornéo. Sur cette carte, les palmiers à huile et les hévéas comptent comme des cultures, pas comme une forêt.',
  'forest.story.congo':
    'Ces fils verts suivent les routes et les rivières. Des familles ouvrent un petit champ, le cultivent quelques années, puis laissent revenir la forêt et vont un peu plus loin. Mais il y a de plus en plus de monde à nourrir, et la vieille forêt est entamée aussi.',
  'forest.story.sweden':
    'Presque tout est bleu : on coupe le bois pour le papier et les planches, puis la forêt est replantée ou repousse seule. La carte montre une perte, mais la forêt reste.',
  'forest.story.siberia':
    'D’immenses incendies, loin de toute ville. Ces forêts ont toujours brûlé, puis repoussé, mais la chaleur et la sécheresse rendent les feux plus fréquents et plus violents.',
  'forest.story.gold':
    'En blanc, la cicatrice laissée par les chercheurs d’or au bord des rivières, dans la région de Madre de Dios : près d’un tiers des arbres perdus là-bas.',
  'forest.note':
    'La carte va de {first} à {last}. Chaque point prend la couleur de sa cause principale, trouvée par un ordinateur entraîné sur des endroits vérifiés à l’œil. Les satellites voient de mieux en mieux : les années récentes ne se comparent pas tout à fait aux premières. Les arbres qui repoussent ne sont pas comptés.',
  'ozone.label': 'Le trou dans la couche d’ozone',
  'ozone.lead':
    'Très haut au-dessus de nous, un gaz arrête la plupart des rayons dangereux du Soleil : l’ozone. Rassemblé au niveau du sol, il ne ferait qu’une couche de {thickness}. Chaque printemps depuis les années 1980, une grande part disparaît au-dessus de l’Antarctique.',
  'ozone.show': 'Montrer l’ozone sur le globe',
  'ozone.legend': 'Moins de {thickness}, entouré de blanc : c’est le trou.',
  'ozone.views': 'Voir',
  'ozone.view.before': '{year}, avant le trou',
  'ozone.view.alarm': '{year}, l’alerte',
  'ozone.view.record': '{year}, le plus grand jamais vu',
  'ozone.view.split': '{year}, le trou se coupe en deux',
  'ozone.view.small': '{year}, un trou étonnamment petit',
  'ozone.view.now': '{year}, le dernier',
  'ozone.view.other': 'Une autre année',
  'ozone.story.before':
    'La couche est plus mince au-dessus du pôle qu’autour, mais elle couvre encore tout.',
  'ozone.story.alarm':
    'Trois scientifiques britanniques publient ce qu’ils mesurent depuis le sol, en Antarctique : chaque printemps, l’ozone s’en va. On trouve bientôt la cause : les gaz des réfrigérateurs et des bombes aérosols, qui montent jusque là-haut et le détruisent.',
  'ozone.story.record':
    'Ce jour-là, le trou était presque aussi grand que l’Afrique. Aucun n’a été plus grand depuis.',
  'ozone.story.split':
    'Des vents et une chaleur inhabituels, très haut dans l’air, étirent le trou et le coupent en deux : on n’avait jamais vu cela. D’une année à l’autre, sa taille change beaucoup, avec le temps qu’il fait là-haut.',
  'ozone.story.small':
    'Il a fait étonnamment doux au-dessus de l’Antarctique cette année-là, et l’ozone n’est détruit que par grand froid. Un coup de chance du temps, pas encore une guérison : l’année suivante, le trou était de nouveau grand.',
  'ozone.story.now':
    'Le trou est encore large, mais il est moins profond qu’il y a vingt ans. En 1987, des pays ont décidé d’arrêter de fabriquer les gaz qui le creusent, et tous les pays du monde ont fini par signer. Ces gaz mettent des dizaines d’années à quitter l’air : on attend la fin du trou vers 2066.',
  'ozone.now': '{date} : {area}',
  'ozone.unknown': 'pas de mesure',
  'ozone.chart': 'Taille du trou, année par année',
  'ozone.touch':
    'Touchez le globe pour savoir combien d’ozone il y a au-dessus d’un endroit.',
  'ozone.here':
    'Au-dessus de l’endroit touché : {thickness} d’ozone ({dobson} unités Dobson).',
  'ozone.here.unknown': 'Pas de mesure au-dessus de l’endroit touché.',
  'ozone.wmo': 'Organisation météorologique mondiale',
  'ozone.note':
    'Chaque carte est la moyenne du 7 septembre au 13 octobre, le printemps au sud, quand le trou est le plus grand. Les satellites qui mesurent l’ozone ont besoin de la lumière du Soleil : sur la carte d’un seul jour, le cœur de la nuit polaire reste vide. En 1995, aucun satellite ne mesurait.',
  'crowd.label': 'La foule autour de la Terre',
  'crowd.lead':
    'Satellites, morceaux de fusées, débris : voyez tout ce qui tourne autour de la Terre, mois après mois depuis Spoutnik, en 1957.',
  'crowd.show': 'Montrer les objets autour du globe',
  'crowd.scenes': 'Voir',
  'crowd.slider': 'Mois',
  'crowd.now': '{date} : {count} objets',
  'crowd.kind.satellite': 'Satellites, en service ou morts : {count}',
  'crowd.kind.part': 'Étages de fusée et pièces larguées : {count}',
  'crowd.kind.debris': 'Débris d’objets cassés : {count}',
  'crowd.scene.today': 'Tout ce qui est là-haut aujourd’hui',
  'crowd.scene.sputnik': '1957, Spoutnik tout seul',
  'crowd.scene.ring': 'L’anneau immobile',
  'crowd.scene.fengyun': '2007, un satellite abattu',
  'crowd.scene.collision': '2009, deux satellites se percutent',
  'crowd.scene.cosmos': '2021, des débris qui retombent',
  'crowd.scene.starlink': 'Les satellites Starlink',
  'crowd.story.today':
    'Plus de quatre objets sur cinq restent à moins de 2 000 km (1 200 miles) de haut.',
  'crowd.story.sputnik':
    'Deux objets pour commencer : Spoutnik, et l’étage de la fusée qui l’a porté. Lancez la lecture pour voir arriver les autres.',
  'crowd.story.ring':
    'À 35 786 km (22 236 miles) au-dessus de l’équateur, un satellite fait le tour en un jour, comme le sol en dessous : vu d’ici, il ne bouge pas. Les antennes de télévision visent cet anneau.',
  'crowd.story.fengyun':
    'En blanc, les morceaux d’un satellite météo chinois, détruit par la Chine en janvier 2007 pour essayer une arme. Encore en orbite ce mois-là : {count}.',
  'crowd.story.collision':
    'En blanc, les morceaux de deux satellites, un américain et un russe, qui se sont percutés le 10 février 2009 : le premier accident de ce genre. Encore en orbite ce mois-là : {count}.',
  'crowd.story.cosmos':
    'En blanc, les morceaux d’un vieux satellite, détruit par la Russie en novembre 2021 pour essayer une arme. Ils étaient bas, là où un peu d’air freine encore : ils sont retombés l’un après l’autre. Encore en orbite ce mois-là : {count}.',
  'crowd.story.starlink':
    'En blanc, les satellites d’un seul réseau, Starlink, qui transporte internet. En orbite ce mois-là : {count}. Aujourd’hui, c’est plus d’un satellite sur deux.',
  'crowd.moon':
    'En mode Éducatif, la Lune est dessinée trop près : en vrai, elle est neuf fois plus loin que cet anneau.',
  'crowd.note':
    'Chaque point est bien plus gros que l’objet qu’il marque. Les hauteurs et les inclinaisons sont vraies, mais ce sont celles du début de chaque vie : depuis, des objets sont montés, d’autres descendus. La place le long du trajet n’est pas dans le catalogue : elle est tirée au hasard. Tout bouge {haste} fois plus vite qu’en vrai. Il n’y a ici que les objets assez gros pour être suivis depuis le sol. L’ESA estime qu’il y a plus de 1,2 million de morceaux de plus de 1 cm (0,4 pouce).',
  'lights.label': 'Les lumières de la nuit depuis 1992',
  'lights.lead':
    'Vues de l’espace, les lumières des villes dessinent la nuit une carte des humains. Des satellites les regardent depuis 1992. Des pays s’allument, d’autres s’éteignent.',
  'lights.show': 'Montrer les lumières sur le globe',
  'lights.slider': 'Années',
  'lights.period': '{first}-{last}',
  'lights.compare': 'Montrer ce qui a changé',
  'lights.change': '{before} → {after}',
  'lights.change.lit': 'plus éclairé qu’avant',
  'lights.change.out': 'plus sombre qu’avant',
  'lights.change.same': 'éclairé, sans grand changement',
  'lights.world': 'Le monde',
  'lights.now': '{who}, {period} : {change}',
  'lights.start': 'c’est le point de départ.',
  'lights.times': '{count} fois la lumière de {before}.',
  'lights.more': '{percent} de lumière en plus qu’en {before}.',
  'lights.less': '{percent} de lumière en moins qu’en {before}.',
  'lights.same': 'à peu près autant de lumière qu’en {before}.',
  'lights.few': 'trop peu de lumière au départ pour comparer.',
  'lights.touch': 'Touchez un pays pour voir comment sa lumière a changé.',
  'lights.places': 'Où regarder',
  'lights.place.world': 'Le monde',
  'lights.place.china': 'La Chine s’allume',
  'lights.place.india': 'L’Inde reçoit l’électricité',
  'lights.place.koreas': 'Les deux Corées',
  'lights.place.syria': 'La Syrie en guerre',
  'lights.place.ukraine': 'L’Ukraine en guerre',
  'lights.place.france': 'La France éteint',
  'lights.note':
    'Chaque carte est la moyenne de plusieurs années, par carrés de 9 km (6 miles) de côté. Deux familles de satellites se sont relayées, et des chercheurs les ont raccordées. Les équipes ne sont pas d’accord sur la vitesse à laquelle le monde s’éclaire : une autre trouve au moins 49 % de lumière en plus entre 1992 et 2017, là où ce relevé trouve environ deux fois plus de lumière. Ces satellites ne voient pas la lumière bleue des lampes LED. Les feux de forêt et les torches de gaz brillent aussi. La Crimée n’est comptée dans aucun pays.',
  'ocean.label': 'Vider les océans',
  'ocean.lead':
    'Qu’y a-t-il sous la mer ? Retirez le bouchon : l’eau descend, et des montagnes, des vallées et des fosses apparaissent.',
  'ocean.show': 'Montrer le fond des mers',
  'ocean.drain': 'Vider les océans',
  'ocean.fill': 'Les remplir',
  'ocean.slider': 'Baisser la mer',
  'ocean.level': 'Mer {height} plus bas',
  'ocean.level.today': 'La mer d’aujourd’hui',
  'ocean.now.full': 'Les océans sont pleins.',
  'ocean.now': '{level}. Fond à sec : {dry}. Eau qui reste : {left}.',
  'ocean.trace': 'presque rien',
  'ocean.scale': 'Profondeur du fond',
  'ocean.places': 'Ce qui apparaît',
  'ocean.choose': 'Choisir un endroit',
  'ocean.place.world': 'Les bords des continents',
  'ocean.place.atlantic': 'Les montagnes de l’Atlantique',
  'ocean.place.mediterranean': 'La Méditerranée à sec',
  'ocean.place.zealandia': 'Zealandia, le continent noyé',
  'ocean.place.hawaii': 'Hawaï, plus haut que l’Everest',
  'ocean.place.mariana': 'La fosse des Mariannes, la plus profonde',
  'ocean.named.atlantic': 'Dorsale atlantique',
  'ocean.touch': 'Touchez la mer : quelle profondeur à cet endroit ?',
  'ocean.land': 'Ici, c’est la terre. Touchez la mer.',
  'ocean.depth': 'Ici, la mer fait environ {depth} de profondeur.',
  'ocean.towers': 'C’est {count} tours Eiffel l’une sur l’autre.',
  'ocean.note':
    'La mer baisse partout à la fois, comme si chaque creux avait son bouchon. Les pentes paraissent neuf fois plus raides qu’en vrai, sinon elles ne se verraient pas. Un carré de la carte fait environ 9 km (6 miles) : les petites îles et les vallées étroites n’y sont pas.',
  'rain.label': 'Une goutte de pluie jusqu’à la mer',
  'rain.lead':
    'Une goutte de pluie descend, de ruisseau en fleuve. Touchez une terre pour voir où elle va.',
  'rain.show': 'Montrer où va la pluie',
  'rain.ocean.closed': 'Sans sortie : l’eau s’évapore',
  'rain.ocean.atlantic': 'Vers l’océan Atlantique',
  'rain.ocean.pacific': 'Vers l’océan Pacifique',
  'rain.ocean.indian': 'Vers l’océan Indien',
  'rain.ocean.arctic': 'Vers l’océan Arctique',
  'rain.place': 'Faire pleuvoir sur',
  'rain.choose': 'Choisir un endroit',
  'rain.place.alps': 'Les Alpes suisses : quatre gouttes, quatre mers',
  'rain.place.montana': 'Le Montana, États-Unis : trois gouttes, trois océans',
  'rain.place.itasca': 'Le lac Itasca, où naît le Mississippi',
  'rain.place.amazon': 'Le Pérou, où naît l’Amazone',
  'rain.place.moscow': 'Moscou, loin de tout océan',
  'rain.by': 'Rivières et fleuves : {rivers}.',
  'rain.ends': 'Arrivée : {sea}, après environ {length}.',
  'rain.stays':
    'Elle s’arrête après environ {length}, dans un creux sans sortie.',
  'rain.replay': 'Faire pleuvoir encore',
  'rain.note':
    'La région plus claire est toute la terre dont l’eau finit au même endroit. La carte suit la forme du sol par carrés d’environ 9 km (6 miles) : les petits ruisseaux, les barrages et les canaux n’y sont pas.',
  'people.label': 'La Terre se remplit',
  'people.lead':
    'Chaque point est un million de personnes. Regardez-les apparaître, d’il y a 12 000 ans à aujourd’hui.',
  'people.show': 'Montrer les points',
  'people.time': 'Époque',
  'people.play': 'Faire défiler les siècles',
  'people.now': '{when}, sur toute la Terre : {people}',
  'people.now.americas': '{when}, dans les Amériques : {people}',
  'people.ago': 'Il y a {years} ans',
  'people.year': 'An {year}',
  'people.nobody': 'presque personne',
  'people.half': 'Montrer la moitié de l’humanité',
  'people.half.text':
    'La moitié des humains vit dans un seul cercle, à moins de {km} de son centre.',
  'people.around':
    'Touchez le globe, ou choisissez : combien vivaient à moins de {km} ?',
  'people.choose': 'Choisir un endroit',
  'people.place.cairo': 'Le Caire, sur le Nil',
  'people.place.dhaka': 'Dacca, Bangladesh',
  'people.place.mexico': 'Mexico',
  'people.place.paris': 'Paris, France',
  'people.place.tokyo': 'Tokyo, Japon',
  'people.place.lagos': 'Lagos, Nigeria',
  'people.note':
    'Personne ne comptait les gens il y a si longtemps. Avant les premiers recensements, des chercheurs ont calculé ces nombres : assez sûrs pour une grande région, beaucoup moins pour un seul endroit.',
  'travellers.label': 'Les grands voyageurs',
  'travellers.lead':
    'Dix animaux ont porté une petite balise qui disait où ils étaient, jour après jour. Suivez leurs voyages sur le globe.',
  'travellers.show': 'Montrer les animaux',
  'travellers.pick': 'Suivre',
  'travellers.all': 'Les dix, au fil de l’année',
  'travellers.time': 'Jour',
  'travellers.play': 'Lancer le voyage',
  'travellers.name.gull-atlantic': 'La mouette de l’Atlantique',
  'travellers.name.gull-pacific': 'La mouette du Pacifique',
  'travellers.name.godwit': 'La barge rousse',
  'travellers.name.whale': 'La baleine à bosse',
  'travellers.name.turtle': 'La tortue verte',
  'travellers.name.penguin': 'Le jeune manchot empereur',
  'travellers.name.stork': 'La jeune cigogne',
  'travellers.name.osprey': 'Le balbuzard pêcheur',
  'travellers.name.cuckoo': 'Le jeune coucou',
  'travellers.name.zebra': 'Le zèbre',
  'travellers.story.all':
    'Ils n’ont pas tous voyagé la même année : ici, chacun est montré au même jour de son année à lui. Il y en a de tous les côtés : tournez le globe, et touchez un animal pour le suivre.',
  'travellers.story.gull-atlantic':
    'Cette mouette de Sabine niche sur un îlot de l’Arctique canadien et passe l’hiver au large de l’Afrique du Sud, à {far}. Sur le même îlot, d’autres vont au Pérou. Des savants ont même suivi un couple qui se séparait ainsi, deux ans de suite, et se retrouvait au nid.',
  'travellers.story.gull-pacific':
    'Même îlot, même été, même espèce, mais un autre océan : cette mouette passe l’hiver au large du Pérou, puis revient au nid en juin, après au moins {path} de route.',
  'travellers.story.godwit':
    'De l’Alaska à la Nouvelle-Zélande, 11 000 kilomètres (6 800 miles) sans se poser : neuf jours de vol. La barge ne peut pas se reposer sur l’eau. Elle vit sur sa graisse, et peut doubler son poids avant de partir.',
  'travellers.story.whale':
    'Elle quitte les côtes chaudes de l’Australie pour l’Antarctique, où se trouve le krill : au moins {path}. En route, les baleines de ce groupe s’arrêtent parfois jusqu’à 35 jours pour manger. La chasse les avait presque fait disparaître.',
  'travellers.story.turtle':
    'Elle a pondu sur une île au milieu de l’océan Indien, puis a nagé jusqu’à la côte du Mozambique, à {far}. Les tortues s’orientent en pleine mer, mais leur carte est grossière : certaines dépassent l’île qu’elles visent et doivent la chercher.',
  'travellers.story.penguin':
    'Il vient de quitter la colonie où il est né, au bord de l’Antarctique. Il passe toute sa première année en mer, jusqu’à {far} de chez lui, et nage au moins {path}.',
  'travellers.story.stork':
    'Née cette année-là en Allemagne, elle suit les adultes jusqu’en Afrique. Ils contournent la Méditerranée : les cigognes planent sur l’air chaud qui monte, et il n’y en a presque pas au-dessus de la mer.',
  'travellers.story.osprey':
    'Il quitte son nid près de New York, passe l’hiver au Brésil, à {far}, et revient au printemps à moins de 10 kilomètres (6 miles) de son départ. Ces oiseaux retrouvent le même nid année après année.',
  'travellers.story.cuckoo':
    'Un coucou ne rencontre jamais ses parents : d’autres oiseaux l’élèvent. Avant son premier voyage, des savants ont emmené celui-ci 1 800 kilomètres (1 100 miles) plus à l’est. Seul, il a quand même trouvé la route de l’Afrique.',
  'travellers.story.zebra':
    'Au Botswana, cette femelle suit la pluie et l’herbe, puis revient. De 1968 à 2004, des clôtures ont coupé cette route. Quand elles ont disparu, les zèbres l’ont reprise.',
  'travellers.note':
    'Le trait relie une position par jour, parfois moins. Les places des deux mouettes et de la barge, lues sur la lumière du jour, peuvent se tromper d’environ 200 kilomètres (120 miles).',
  'gravity.label': 'Plus lourd ici, plus léger là',
  'gravity.lead.moon':
    'La Lune n’attire pas partout pareil : sous ses mers rondes, des masses cachées tirent plus fort. Réglez une balance pour la Lune : elle marque {weight} en moyenne. Voici ce qu’elle marque ailleurs.',
  'gravity.lead.mars':
    'Mars n’attire pas partout pareil. Réglez une balance pour Mars : elle marque {weight} en moyenne. Voici ce qu’elle marque ailleurs : les volcans géants alourdissent, le grand canyon allège.',
  'gravity.show': 'Montrer où l’on pèse plus ou moins lourd',
  'gravity.whole.mars': 'Mars tout entière',
  'gravity.more': 'La balance marque {weight} : {gap} de plus que la moyenne.',
  'gravity.less': 'La balance marque {weight} : {gap} de moins que la moyenne.',
  'gravity.plate': '{place} : {weight}',
  'gravity.place.serenity': 'Mer de la Sérénité',
  'gravity.place.crises': 'Mer des Crises',
  'gravity.place.orientale': 'Mer Orientale',
  'gravity.place.olympus': 'Olympus Mons, le volcan géant',
  'gravity.place.valles': 'Valles Marineris, le grand canyon',
  'gravity.place.isidis': 'La plaine d’Isidis',
  'gravity.story.serenity':
    'Une des cinq grandes masses cachées de la face tournée vers nous. Toutes les cinq sont sous des mers rondes, visibles de la Terre avec des jumelles.',
  'gravity.story.crises':
    'Un sol tout plat, et pourtant on y pèse bien plus lourd que dans l’anneau qui l’entoure : toute la masse est au milieu.',
  'gravity.story.orientale':
    'Une cible : lourd au milieu, léger tout autour, lourd de nouveau plus loin. Un choc géant a creusé ce trou, et la roche dense des profondeurs est montée vers la surface.',
  'gravity.story.olympus':
    'La plus forte attraction de Mars : la montagne est si grosse qu’elle vous attire. Mais tout en haut, si loin du centre de Mars, on pèse quand même moins.',
  'gravity.story.valles':
    'Ici, il manque de la roche : un canyon long de 4 000 kilomètres (2 500 miles). Moins de roche sous les pieds, moins de poids.',
  'gravity.story.isidis':
    'Pas de montagne ici, seulement une large plaine, dans un vieux bassin d’impact. La masse est cachée dessous, comme sous les mers de la Lune.',
  'gravity.note.moon':
    'Mesuré en {first} par deux petites sondes qui volaient l’une derrière l’autre. Les valeurs comparent les lieux à la même altitude.',
  'gravity.note.mars':
    'Mesuré de {first} à {last} en suivant trois engins autour de Mars. Les valeurs comparent les lieux à la même altitude.',
  'drift.label': 'Une bouteille à la mer',
  'drift.lead':
    'Touchez la mer : 200 bouteilles partent de là. Chacune avance par bonds de dix jours, et chaque bond est un trajet qu’une vraie bouée a fait dans ces eaux.',
  'drift.show': 'Montrer les bouteilles',
  'drift.pick': 'Les lancer de',
  'drift.pick.none': 'Choisissez un endroit, ou touchez la mer',
  'drift.time': 'Temps passé en mer',
  'drift.play': 'Les laisser dériver',
  'drift.now': 'Bouteilles échouées après {time} : {count} sur {all}.',
  'drift.plate': '{time} : {count} sur {all} échouées',
  'drift.country': '{country} : {count}',
  'drift.arrived': '{country}, après {time}',
  'drift.coast': 'Une côte perdue',
  'drift.far':
    'Le trait blanc suit la première à finir un grand voyage : {country}, après {time}.',
  'drift.none': 'En dix ans, aucune ne s’échoue loin d’ici.',
  'drift.nowhere': 'Une terre, ou une eau qu’aucune bouée n’a traversée',
  'drift.place.florida': 'Miami, en Floride',
  'drift.place.ducks': 'Les canards perdus, au nord du Pacifique',
  'drift.place.paula': 'La bouteille de 1886, au large de l’Australie',
  'drift.place.patch': 'La plaque de déchets du Pacifique',
  'drift.story.florida':
    'Une fillette de Floride a lancé une bouteille entre Miami et les Bahamas. Deux ans plus tard, quelqu’un l’a ramassée sur une plage de Normandie.',
  'drift.story.ducks':
    'En janvier 1992, un cargo a perdu ici 28 800 jouets de bain : des canards, des tortues, des castors et des grenouilles. On a trouvé les premiers en Alaska en novembre.',
  'drift.story.paula':
    'Le 12 juin 1886, un voilier allemand a jeté ici une bouteille pour étudier les courants. On l’a retrouvée dans le sable d’Australie près de 132 ans plus tard. La plupart des nôtres partent vers l’Afrique.',
  'drift.story.patch':
    'Ici, les courants tournent en un grand cercle et retiennent ce qui flotte : les déchets s’y rassemblent. Après dix ans, la plupart des bouteilles sont encore en mer.',
  'drift.note':
    'Les bonds viennent de {buoys} bouées suivies depuis {first}. Nos bouteilles ne coulent jamais ; une vraie peut se remplir ou se casser.',
  'compass.label': 'Le pôle Nord qui se promène',
  'compass.lead':
    'Une boussole ne montre pas le pôle Nord. Elle suit le champ magnétique de la Terre, et lui ne tient pas en place. Touchez le globe pour y poser une boussole.',
  'compass.show': 'Montrer les boussoles et le chemin du pôle',
  'compass.pole.north': 'pôle Nord',
  'compass.pole.south': 'pôle Sud',
  'compass.pole.now':
    '{year} : le pôle magnétique est à {away} du pôle Nord, et il a avancé de {speed} en un an.',
  'compass.pole.first':
    '{year} : le pôle magnétique est à {away} du pôle Nord.',
  'compass.speed': '{year} : {km} en un an',
  'compass.plate': '{year} : {text}',
  'compass.true': 'plein nord',
  'compass.east': '{angle}° à l’est du vrai nord',
  'compass.west': '{angle}° à l’ouest du vrai nord',
  'compass.unknown': 'boussole inconnue avant {first}',
  'compass.points': 'La boussole pointe {where}.',
  'compass.walk':
    'Marchez {walk} droit sur l’aiguille : vous arrivez à {miss} de votre but.',
  'compass.pick.none': 'Tout le chemin du pôle',
  'compass.place.greenwich': 'Greenwich, à Londres',
  'compass.place.fairbanks': 'Fairbanks, en Alaska',
  'compass.place.resolute': 'Resolute, au nord du Canada',
  'compass.story.greenwich':
    'En septembre 2019, pour la première fois depuis environ 360 ans, la boussole a montré ici le vrai nord. Elle n’a fait que passer : elle glisse maintenant vers l’est.',
  'compass.story.fairbanks':
    'Le numéro peint sur une piste d’avion est son cap à la boussole, en dizaines de degrés. En 2009, la piste 1 de cet aéroport est devenue la piste 2. Elle n’avait pas bougé ; la boussole, si.',
  'compass.story.resolute':
    'Le pôle magnétique est passé à côté de cette île. En 1900, une boussole y montrait presque le sud ; aujourd’hui, elle a de nouveau presque raison. Si près du pôle, la force qui tourne l’aiguille est très faible.',
  'compass.chart': '{place} : l’est en haut, l’ouest en bas',
  'compass.cause':
    'Ce champ naît loin sous nos pieds, dans du fer liquide qui tourbillonne autour du cœur de la Terre. Au sud, le pôle magnétique est en pleine mer, à {away} du pôle Sud.',
  'compass.note':
    'Le chemin vient de modèles, pas d’une visite chaque année. Les boussoles se calculent à partir de {first} ; des roches aimantées ou une tempête solaire peuvent encore dévier une vraie boussole.',
  'seaice.label': 'La banquise depuis 1979',
  'seaice.lead':
    'Autour des pôles, la mer elle-même gèle. Les satellites dessinent sa glace chaque mois depuis {first}.',
  'seaice.show': 'Montrer la glace du mois',
  'seaice.pole': 'Pôle',
  'seaice.pole.north': 'L’Arctique',
  'seaice.pole.south': 'L’Antarctique',
  'seaice.month': 'Mois',
  'seaice.plate': '{month} : {extent}',
  'seaice.unknown': 'pas de mesure',
  'seaice.extent.metric.one': '{extent} million de km²',
  'seaice.extent.imperial.one': '{extent} million de milles carrés',
  'seaice.extent.metric': '{extent} millions de km²',
  'seaice.extent.imperial': '{extent} millions de milles carrés',
  'seaice.play.years': 'Chaque mois de {month}, année après année',
  'seaice.play.months': 'Les douze mois d’une année',
  'seaice.chart': '{pole} en {month}, une barre par an',
  'seaice.change.less':
    'De {from} à {to}, la glace de ce mois couvre {share} de moins que de {first} à {last}.',
  'seaice.change.more':
    'De {from} à {to}, la glace de ce mois couvre {share} de plus que de {first} à {last}.',
  'seaice.change.same':
    'De {from} à {to}, la glace de ce mois couvre autant que de {first} à {last}.',
  'seaice.story.north':
    'Un océan, et des terres tout autour. La glace claire renvoie plus de la moitié de la lumière du Soleil ; l’eau sombre, 6 % seulement. Moins de glace, c’est donc plus de chaleur gardée.',
  'seaice.story.south':
    'Un continent, et l’océan tout autour : presque toute la glace fond chaque été et revient chaque hiver. Elle a longtemps tenu, jusqu’à un record en 2014 ; les étés où il en reste le moins sont tous venus depuis 2017.',
  'seaice.note':
    'Le trait orange est le bord de la glace en {first}, le même mois. Une case de 25 km compte dès que la glace couvre 15 % de son eau ; le nombre est la moyenne des jours du mois. La banquise flotte déjà : quand elle fond, la mer ne monte pas.',
  'warming.label': 'La Terre se réchauffe',
  'warming.lead':
    'Chaque couleur dit de combien une année a été plus chaude ou plus froide que la moyenne de {from} à {to}, à cet endroit. Montrez la carte, puis touchez le globe pour lire n’importe quel endroit.',
  'warming.show': 'Montrer la carte de l’année',
  'warming.pick.none': 'Le globe entier',
  'warming.place.arctic': 'L’Arctique, au Svalbard',
  'warming.place.cold-spot': 'La tache froide de l’Atlantique',
  'warming.place.el-nino': 'Le Pacifique d’El Niño',
  'warming.plate': '{year} : {heat}',
  'warming.unknown': 'pas assez de mesures',
  'warming.year.part': '{year}, jusqu’à {month}',
  'warming.story.arctic':
    'Nulle part la Terre ne se réchauffe aussi vite que dans l’Arctique. L’une des grandes raisons : la banquise claire renvoyait la lumière du Soleil vers l’espace ; l’eau sombre qui la remplace garde la chaleur.',
  'warming.story.cold-spot':
    'L’un des rares endroits qui se sont refroidis. Les scientifiques soupçonnent les grands courants qui amènent ici l’eau chaude : ils faibliraient. L’air y joue aussi son rôle.',
  'warming.story.el-nino':
    'Toutes les quelques années, les alizés faiblissent et l’eau chaude revient vers l’Amérique : c’est El Niño. Les plus hautes barres rouges sont ses années.',
  'warming.change.warmer':
    'De {from} à {to}, il a fait {heat} de plus que de {first} à {last}.',
  'warming.change.colder':
    'De {from} à {to}, il a fait {heat} de moins que de {first} à {last}.',
  'warming.change.unknown':
    'Personne ne mesurait ici en {from} : on ne peut pas dire de combien cela a changé depuis.',
  'warming.note':
    'Une valeur couvre environ 200 km, et loin des stations météo elle est complétée par les plus proches, jusqu’à 1 200 km. Là où il n’y en a pas, la carte laisse la Terre nue. En mer, c’est la température de l’eau.',
  'moonheat.label': 'Le chaud et le froid',
  'moonheat.lead':
    'Aucun air n’adoucit rien : près de l’équateur, le sol passe de {high} à midi à {low} avant l’aube. Montrez la carte, puis touchez la Lune pour lire n’importe quel endroit.',
  'moonheat.show': 'Montrer la température du sol',
  'moonheat.pick': 'Aller à un endroit',
  'moonheat.pick.none': 'La Lune entière',
  'moonheat.noon': 'Sous le Soleil',
  'moonheat.plate': '{place} : {heat}',
  'moonheat.place.apollo-11': 'Apollo 11',
  'moonheat.place.pit': 'Le puits de la Tranquillité',
  'moonheat.place.tycho': 'Tycho',
  'moonheat.place.chang-e-4': 'Chang’e 4, sur la face cachée',
  'moonheat.place.hermite': 'Hermite, près du pôle Nord',
  'moonheat.place.haworth': 'Haworth, près du pôle Sud',
  'moonheat.place.touched': 'L’endroit touché',
  'moonheat.story.apollo-11':
    'Les deux premiers humains sur la Lune se sont posés ici tôt dans le matin lunaire, bien avant la chaleur de midi.',
  'moonheat.story.pit':
    'Un trou profond d’environ 100 m. Au fond, à l’ombre, il fait toujours environ {pit}, selon la NASA : un jour, un abri. Il est trop petit pour cette carte, qui montre le sol autour.',
  'moonheat.story.tycho':
    'Un cratère jeune, plein de rochers. La roche garde mieux la chaleur du jour que la poussière : juste avant l’aube, ce sol a {more} de plus que la moyenne de sa latitude.',
  'moonheat.story.chang-e-4':
    'La face cachée n’est pas une face noire : on ne la voit jamais depuis la Terre, mais le Soleil la chauffe tout autant.',
  'moonheat.story.hermite':
    'En 2009, au fond de ce cratère, la sonde LRO a mesuré {record}. La NASA y voit la température la plus basse mesurée jusque-là dans tout le Système solaire.',
  'moonheat.story.haworth':
    'Le fond de ce cratère est sans doute à l’ombre depuis plus de 3 milliards d’années. La glace qui y tombe y reste : c’est l’un des meilleurs endroits où chercher de l’eau.',
  'moonheat.now': '{heat} en ce moment : il est {time} là-bas.',
  'moonheat.range':
    'En une journée lunaire : de {low} à {high}. La ligne en pointillés est à {zero}.',
  'moonheat.axis.midnight': 'minuit',
  'moonheat.axis.noon': 'midi',
  'moonheat.go.noon': 'Aller à midi là-bas',
  'moonheat.go.dawn': 'Aller à la fin de la nuit là-bas',
  'moonheat.note':
    'Une journée lunaire dure 29 de nos jours et demi ; on la partage en 24 heures. Ce sont des moyennes de mesures de {from} à {to}, à quelques degrés près, moins précises au lever et au coucher du Soleil. Un creux plus étroit que 15 km se fond dans ce qui l’entoure, et les éclipses ne sont pas montrées.',
  'newcraters.label': 'Cratères neufs',
  'newcraters.lead':
    '{count} trous repérés en comparant des photos prises depuis l’orbite : sur la première, le sol est intact ; sur la suivante, un caillou est tombé. D’après les secousses senties par la sonde InSight, il se creuse chaque année, sur toute la planète, {least} à {most} trous de plus de {width} de large.',
  'newcraters.legend':
    'Plus le point est gros, plus le trou est large. En bleu : on y a vu de la glace, à coup sûr ou peut-être. Cercle vide : un cratère à voir de près.',
  'newcraters.pick': 'Choisir un cratère',
  'newcraters.none': 'Aucun',
  'newcraters.group.close': 'À voir de près',
  'newcraters.group.largest': 'Les plus larges',
  'newcraters.group.dated': 'Les mieux datés',
  'newcraters.group.ice': 'Avec de la glace',
  'newcraters.name': '{width}, près de {near}',
  'newcraters.name.december-2021': 'Cratère du 24 décembre 2021',
  'newcraters.name.march-2012': 'Cratère de mars 2012',
  'newcraters.width': 'Il mesure environ {width} de large.',
  'newcraters.cluster':
    'La pierre s’est cassée en l’air et a creusé plusieurs trous. Entière, elle en aurait fait un seul de {width} de large.',
  'newcraters.between': 'Photo sans le cratère : {from}. Photo avec : {to}.',
  'newcraters.undated':
    'Ses dates ne sont pas sûres : le catalogue cite ici des photos d’un autre endroit.',
  'newcraters.ice.yes': 'On y a vu de la glace.',
  'newcraters.ice.maybe': 'On y voit peut-être de la glace.',
  'newcraters.small':
    'Il est trop petit pour la carte du globe : on n’en voit que la région.',
  'newcraters.story.december-2021':
    'Une pierre de {small} à {big} est tombée ici le 24 décembre 2021. La sonde InSight, au loin, a senti le sol trembler. Le trou fait {width} de large et {depth} de profondeur. Des débris ont volé jusqu’à {far}. De tout près, les points clairs autour sont des blocs de glace.',
  'newcraters.story.march-2012':
    'L’appareil qui surveille la météo de Mars a vu apparaître une tache sombre d’environ {stain}, entre le 27 et le 28 mars 2012. Au milieu, des photos prises de plus près ont montré ce trou, {width} au plus large, et une nuée de petits.',
  'newcraters.margin':
    'Le catalogue donne le centre de la photo, jusqu’à deux kilomètres du trou. La place des {count} cratères à voir de près a été lue sur leur image.',
  'flashes.label': 'Éclairs d’impact',
  'flashes.lead':
    'Quand un caillou de l’espace frappe la nuit de la Lune, l’éclair se voit depuis la Terre. La NASA en a filmé {nasa} de 2005 à 2020, et l’observatoire d’Athènes {athens} autres de 2019 à 2023. Hors des pluies d’étoiles filantes, il tombe environ {rate} cailloux par heure sur toute la Lune.',
  'flashes.legend':
    'Point : un éclair ; plus il a duré, plus le point est gros. Bleu : il tombait pendant une pluie d’étoiles filantes qui a un nom. Cercle : un cratère neuf, photographié. Éclat blanc : l’éclair du moment, gardé allumé deux minutes.',
  'flashes.pick': 'Choisir un éclair ou un cratère',
  'flashes.none': 'Aucun',
  'flashes.jump': 'Aller à l’instant de l’éclair',
  'flashes.group.craters': 'Cratères neufs, en photo',
  'flashes.group.longest': 'Les éclairs les plus longs',
  'flashes.group.others': 'Sans pluie nommée',
  'flashes.crater.march-2013': 'Cratère du 17 mars 2013',
  'flashes.crater.september-2013': 'Cratère du 11 septembre 2013',
  'flashes.lasted': 'L’éclair a duré {seconds} s, près du cratère {near}.',
  'flashes.during': 'C’était pendant une pluie d’étoiles filantes : {shower}.',
  'flashes.during.unsure':
    'Il vient peut-être d’une pluie d’étoiles filantes, {shower} : la NASA n’en est pas sûre.',
  'flashes.stone':
    'Le caillou pesait entre {least} et {most} et a creusé un trou de {small} à {large} de large. L’écart est grand parce qu’on ne sait pas bien quelle part de l’énergie devient lumière.',
  'flashes.by.nasa': 'Filmé par la NASA.',
  'flashes.by.athens': 'Filmé par l’observatoire d’Athènes.',
  'flashes.by.spain': 'Filmé depuis l’Espagne.',
  'flashes.story.march-2013':
    'Le 17 mars 2013, un caillou d’environ {mass} a frappé ici. L’éclair a duré {seconds} s : le plus brillant que la NASA avait alors enregistré. Une sonde en orbite, LRO, a ensuite retrouvé le cratère, large de {width}. La tache sombre et les rayons clairs sont du sol projeté par le choc.',
  'flashes.story.september-2013':
    'Le 11 septembre 2013, des télescopes ont vu ici, depuis l’Espagne, un éclair de {seconds} s. Le caillou pesait peut-être {mass}. La sonde LRO a retrouvé le cratère, large de {width}, avec ses rayons sombres.',
  'flashes.story.mcgetchin':
    'Ce cratère est né entre avril et mai 2024. Les listes de Galaxy n’ont aucun éclair pour lui : la sonde LRO l’a trouvé en comparant des photos. Il fait {width} de large et {depth} de profondeur.',
  'flashes.margin':
    'Athènes place ses éclairs à {athens} près. La liste de la NASA avait mis celui du 17 mars 2013 à {missed} du cratère retrouvé ensuite.',
  'flashes.shower.GEM': 'les Géminides',
  'flashes.shower.TAU': 'les Taurides',
  'flashes.shower.ORI': 'les Orionides',
  'flashes.shower.LYR': 'les Lyrides',
  'flashes.shower.LEO': 'les Léonides',
  'flashes.shower.SDA': 'les Delta Aquarides du Sud',
  'flashes.shower.QUA': 'les Quadrantides',
  'flashes.shower.VIR': 'les Virginides',
  'flashes.shower.ETA': 'les Êta Aquarides',
  'flashes.shower.ELY': 'les Êta Lyrides',
  'flashes.shower.PER': 'les Perséides',
  'flashes.shower.JBO': 'les Bootides de juin',
  'flashes.shower.AUR': 'les Aurigides',
  'volcanoes.label': 'Volcans actifs',
  'volcanoes.lead':
    'Galileo, Juno et les grands télescopes de la Terre ont trouvé ici {count} sources de chaleur volcanique. Ensemble, elles dégagent {total} gigawatts : {times} fois toute l’électricité que le monde a demandée en {year}.',
  'volcanoes.legend':
    'Plus le point est gros, plus la source est puissante : un cran de plus chaque fois que la puissance est multipliée par dix. Ce sont des repères : Galaxy ne dessine pas la lave.',
  'volcanoes.pick': 'Choisir un volcan',
  'volcanoes.strongest': 'Les plus puissants',
  'volcanoes.named': 'Les autres qui ont un nom',
  'volcanoes.unnamed': 'Sans nom',
  'volcanoes.unnamed.at': 'Sans nom, {lat}, {lon}',
  'volcanoes.centre': '{name}, centre éruptif',
  'volcanoes.power': 'Puissance : {power} GW.',
  'volcanoes.loki':
    'Elle monte et descend entre environ {from} et {to} ; c’est sa moyenne.',
  'volcanoes.world':
    'C’est {times} fois toute l’électricité que le monde a demandée en {year}.',
  'volcanoes.weakest':
    'Autant que les {count} sources les plus faibles réunies.',
  'volcanoes.heat':
    'Température moyenne : {temperature}, sur la surface d’un disque de {width} de large. Cette moyenne compte la croûte refroidie autant que la lave. La nuit, le sol de Io descend vers {night}.',
  'volcanoes.cold': 'Sa température n’est pas publiée.',
  'volcanoes.seen.juno':
    'Découverte par la sonde Juno ; la puissance est la plus forte qu’elle ait relevée.',
  'volcanoes.seen.telescope':
    'Découverte par les grands télescopes Keck et Gemini, depuis la Terre.',
  'volcanoes.margin':
    'Ces relevés ont des années d’écart, jusqu’en 2023 : un volcan a pu faiblir ou se réveiller depuis.',
  'quakes.label': 'Séismes',
  'quakes.show': 'Les montrer sur le globe',
  'quakes.pick': 'Choisir une secousse',
  'quakes.none': 'Aucune',
  'quakes.jump': 'Aller à ce jour',
  'quakes.reading': 'Lecture du relevé…',
  'quakes.failed':
    'Le relevé n’a pas pu être lu. Fermez puis rouvrez ce bloc pour réessayer.',
  'quakes.hours': '{hours} h {minutes} min',
  'quakes.minutes': '{minutes} minutes',
  'quakes.lasted': 'Les instruments l’ont sentie pendant {time}.',
  'quakes.missed':
    'L’atterrisseur l’avait placée à {distance} de là : c’est le rond vide.',
  'quakes.doubtful': 'La source hésite avec un autre lieu, loin de celui-ci.',
  'quakes.name.nest': 'Foyer {id}, à {depth} de profondeur',
  'quakes.name.sized': '{day}, magnitude {magnitude}',
  'quakes.nest':
    'Il est à {depth} sous le sol, à {error} près. {count} secousses ont été notées à ce même endroit.',
  'quakes.nest.assumed':
    'Sa profondeur n’a pas pu être mesurée : la source la suppose de {depth}, à {error} près. {count} secousses ont été notées à ce même endroit.',
  'quakes.nest.place': 'Son lieu est connu à {error} près.',
  'quakes.story.shallow': 'La Lune a tremblé ici le {day}.',
  'quakes.story.crash':
    'Cet engin a été lâché exprès sur la Lune le {day}, pour la faire trembler.',
  'quakes.story.quake': 'Mars a tremblé ici le {day}.',
  'quakes.story.impact':
    'Une pierre est tombée du ciel ici le {day}, et une sonde a photographié le cratère.',
  'quakes.size.moon':
    'Magnitude {magnitude} dans la source, environ un de plus sur l’échelle de Richter.',
  'quakes.size.mars': 'Magnitude {magnitude}.',
  'quakes.family.quake': 'Séismes',
  'quakes.family.impact': 'Pierres tombées, cratère photographié',
  'quakes.family.shallow': 'Peu profonds',
  'quakes.family.crash': 'Engins lâchés exprès',
  'quakes.family.nest': 'En profondeur, les plus actifs d’abord',
  'quakes.moon.lead':
    'De {from} à {to}, les instruments posés par les équipages d’Apollo ont noté {all} secousses. {deep} venaient des profondeurs, {impacts} de pierres tombées du ciel et {shallow} de séismes peu profonds. Les {others} autres sont d’une nature incertaine ou différente.',
  'quakes.moon.place':
    'Celles-ci ont un lieu connu : {shallow} séismes peu profonds, {nests} foyers profonds qui tremblent encore et encore, et {crashes} engins lâchés exprès.',
  'quakes.moon.legend':
    'Orange : séismes peu profonds, dessinés au sol. Violet : en profondeur, dessiné à sa vraie profondeur, au bout d’un trait qui part du sol. Croix blanche : engin lâché exprès. Triangle vert : les instruments. Seule la face tournée vers vous est dessinée.',
  'quakes.moon.margin':
    'Ces lieux sont approximatifs. La source prévient que les séismes peu profonds ne sont pas connus au degré près, soit {degree} au sol. Leur profondeur non plus n’a pas pu être mesurée : elle la suppose de {depth}.',
  'quakes.mars.lead':
    'De {from} à {to}, l’atterrisseur InSight a noté {all} secousses : {quakes} séismes, et {crackles} craquements très brefs. Avec un seul instrument, on sait rarement d’où elles viennent : {placed} ont un lieu.',
  'quakes.mars.place':
    '{near} des {of} séismes qui ont un lieu viennent de la même région, à moins de {distance} de {region}, un pays de failles.',
  'quakes.mars.legend':
    'Orange : les séismes. Bleu : les pierres tombées dont on a photographié le cratère ; le rond vide est l’endroit où l’atterrisseur les avait placées. Triangle vert : l’atterrisseur. Seule la face tournée vers vous est dessinée.',
  'quakes.mars.margin':
    'Le lieu des séismes est approximatif. Deux fois, une sonde a photographié le cratère d’une chute lointaine : l’atterrisseur l’avait placée à {least} et à {most} de là.',
  'stones.title': 'D’où venaient ces pierres',
  'stones.close': 'Fermer les chemins des pierres',
  'stones.pick': 'Choisir une pierre',
  'stones.all': 'Toutes ensemble',
  'stones.lead':
    'Des caméras, des radars et une fois un télescope ont mesuré la chute de ces pierres, assez bien pour calculer le chemin qu’elles suivaient autour du Soleil.',
  'stones.open': 'Voir leurs chemins',
  'stones.about.all':
    'Les chemins de {count} pierres avant qu’elles ne touchent la Terre. {reach} d’entre elles allaient jusqu’à la ceinture d’astéroïdes, entre Mars et Jupiter ; les autres restaient plus près du Soleil.',
  'stones.about.one':
    '{name}, {country}, {date}. Son chemin allait de {near} à {far} UA du Soleil (1 UA : la distance de la Terre au Soleil). Un tour durait {years} ans.',
  'stones.margin':
    'Le point le plus loin est connu à {margin} UA près : c’est le trait épais.',
  'stones.inner': 'Elle n’allait pas jusqu’à la ceinture d’astéroïdes.',
  'stones.day': 'Aller au jour de sa chute',
  'stones.note':
    'Le trait est le chemin calculé tel qu’il était avant que la Terre n’attire la pierre ; en pointillé, la partie sous le plan de l’orbite de la Terre. La pierre elle-même n’est pas dessinée. Une liste de 2025 compte {known} chutes ainsi mesurées ; celles-ci ont toutes été calculées de la même façon.',
  'stones.more': 'Comment on le sait',
  'stones.belt': 'ceinture d’astéroïdes',
  'stones.belt.source': 'ceinture d’astéroïdes : JPL',
  'stones.far': 'au plus loin : {au} UA',
  'stones.meet': 'la Terre, {date}',
  'journal.back.dismiss': 'Oublier le retour',
  'ancient.label': 'La Terre d’autrefois',
  'ancient.reading': 'Chargement des cartes…',
  'ancient.failed':
    'Les cartes ne sont pas arrivées. Fermez et rouvrez cette partie pour réessayer.',
  'ancient.lead':
    'Les continents bougent, de quelques centimètres par an. En des millions d’années, ils se rencontrent, se soudent et se déchirent. Déplacez le curseur pour remonter le temps.',
  'ancient.show': 'Montrer cet âge sur le globe',
  'ancient.slider': 'Combien de temps en arrière',
  'ancient.today': 'aujourd’hui',
  'ancient.age': 'il y a {age} millions d’années',
  'ancient.state':
    '{age} : {period}. {land} % du globe est hors de l’eau ({now} % aujourd’hui).',
  'ancient.state.now': '{age} : {period}. {land} % du globe est hors de l’eau.',
  'ancient.between': 'entre {a} et {b}',
  'ancient.play': 'Dérouler le temps jusqu’à aujourd’hui',
  'ancient.pause': 'Pause',
  'ancient.city.pick': 'Suivre une ville d’aujourd’hui',
  'ancient.city.none': 'Aucune ville',
  'ancient.city': '{city}, {age} : {then}, {ground}. Aujourd’hui : {today}.',
  'ancient.city.now': '{city} aujourd’hui : {today}.',
  'ancient.city.unborn':
    '{city} : ce sol n’existait pas encore. Il s’est formé il y a environ {born} millions d’années.',
  'ancient.city.unknown': '{city} : on ne sait pas où était ce sol.',
  'ancient.north': '{deg}° nord',
  'ancient.south': '{deg}° sud',
  'ancient.equator': 'sur l’équateur',
  'ancient.ground.land': 'sur la terre ferme',
  'ancient.ground.mountain': 'en montagne',
  'ancient.ground.sea': 'sous la mer',
  'ancient.ground.deep': 'sous un océan profond',
  'ancient.moments': 'Des moments à voir',
  'ancient.moment': '{age} : {what}',
  'ancient.moment.540':
    'presque tous les grands groupes d’animaux apparaissent, en 40 millions d’années environ.',
  'ancient.moment.375':
    'les premières forêts, et les premiers animaux à quatre pattes.',
  'ancient.moment.305':
    'les continents se rassemblent. D’immenses forêts marécageuses deviendront du charbon.',
  'ancient.moment.255':
    'la Pangée, une seule terre qui va d’un pôle à l’autre. Peu après vient la plus grande extinction de toutes.',
  'ancient.moment.200': 'la Pangée commence à se déchirer.',
  'ancient.moment.150':
    'l’Atlantique s’ouvre. C’est le temps du brachiosaure et de l’archéoptéryx, un des premiers oiseaux connus.',
  'ancient.moment.90':
    'la mer est haute. Elle coupe l’Amérique du Nord en deux, et l’Europe est un semis d’îles.',
  'ancient.moment.65':
    'un astéroïde vient de frapper le Mexique. Les dinosaures ont disparu, sauf les oiseaux.',
  'ancient.moment.45':
    'l’Inde, venue du sud, heurte l’Asie. L’Himalaya commence à se lever.',
  'ancient.note':
    'Ces cartes sont des reconstitutions, pas des photos. Les roches disent où il y avait la mer, un désert ou une montagne ; le magnétisme figé en elles dit à quelle distance de l’équateur elles se sont formées. Plus on remonte, moins c’est sûr : aux âges les plus anciens, les géologues connaissent mieux la latitude d’une terre que sa longitude. Les couleurs montrent la hauteur, pas les plantes. Les villes sont celles d’aujourd’hui, pour se repérer.',
  'ancient.land.africa': 'Afrique',
  'ancient.land.south-america': 'Amérique du Sud',
  'ancient.land.north-america': 'Amérique du Nord',
  'ancient.land.antarctica': 'Antarctique',
  'ancient.land.australia': 'Australie',
  'ancient.land.india': 'Inde',
  'ancient.land.europe': 'Europe',
  'ancient.land.siberia': 'Sibérie',
  'ancient.land.china': 'Chine',
  'ancient.land.arabia': 'Arabie',
  'ancient.land.greenland': 'Groenland',
  'ancient.period.cambrian': 'Cambrien',
  'ancient.period.ordovician': 'Ordovicien',
  'ancient.period.silurian': 'Silurien',
  'ancient.period.devonian': 'Dévonien',
  'ancient.period.carboniferous': 'Carbonifère',
  'ancient.period.permian': 'Permien',
  'ancient.period.triassic': 'Trias',
  'ancient.period.jurassic': 'Jurassique',
  'ancient.period.cretaceous': 'Crétacé',
  'ancient.period.paleogene': 'Paléogène',
  'ancient.period.neogene': 'Néogène',
  'ancient.period.quaternary': 'Quaternaire',
  'plates.label': 'Les plaques d’aujourd’hui',
  'plates.show': 'Dessiner leurs bords sur le globe',
  'plates.kind.apart': 'Les plaques s’écartent',
  'plates.kind.slide': 'Elles glissent l’une contre l’autre',
  'plates.kind.close':
    'Elles se rapprochent : l’une plonge sous l’autre, ou elles se plissent',
  'plates.pick': 'Aller voir un bord',
  'plates.none': 'Choisir un lieu',
  'plates.place.iceland': 'Islande',
  'plates.place.east-africa': 'Vallée du Rift, Éthiopie',
  'plates.place.east-pacific': 'Fond du Pacifique, près de l’île de Pâques',
  'plates.place.california': 'Faille de San Andreas, Californie',
  'plates.place.istanbul': 'Istanbul',
  'plates.place.new-zealand': 'Faille alpine, Nouvelle-Zélande',
  'plates.place.himalaya': 'Himalaya',
  'plates.place.japan': 'Fosse du Japon',
  'plates.place.chile': 'Côte du Chili',
  'plates.place.tonga': 'Fosse des Tonga',
  'plates.story.iceland':
    'L’Islande est à cheval sur deux plaques, l’Amérique du Nord et l’Eurasie.',
  'plates.story.east-africa':
    'L’Afrique de l’Est se détache du reste du continent. Un nouvel océan s’ouvrira peut-être ici.',
  'plates.story.east-pacific':
    'Le fond du Pacifique se fabrique ici, avec la lave qui comble l’écart, et c’est un des endroits les plus rapides de la Terre.',
  'plates.story.california':
    'Los Angeles est sur la plaque du Pacifique, San Francisco sur celle de l’Amérique du Nord.',
  'plates.story.istanbul':
    'La grande faille du nord de la Turquie passe juste au sud de la ville, sous la mer.',
  'plates.story.new-zealand':
    'Cette faille longe les Alpes du Sud et coupe l’île du Sud en deux.',
  'plates.story.himalaya':
    'L’Inde pousse toujours contre l’Asie, et l’Himalaya monte encore.',
  'plates.story.japan':
    'Le fond du Pacifique plonge sous le Japon. Le grand séisme de mars 2011 a eu lieu le long de ce bord.',
  'plates.story.chile':
    'Le fond de l’océan plonge sous l’Amérique du Sud. Le plus fort séisme jamais mesuré, de magnitude 9,5, a eu lieu le long de ce bord en 1960.',
  'plates.story.tonga':
    'Nulle part ailleurs le fond de l’océan ne plonge plus vite qu’ici.',
  'plates.speed.apart': 'Les deux plaques s’écartent de {speed} par an.',
  'plates.speed.slide':
    'Les deux côtés glissent l’un contre l’autre de {speed} par an.',
  'plates.speed.close': 'Les deux plaques se rapprochent de {speed} par an.',
  'plates.note':
    'Les bords et les vitesses viennent d’un modèle de 2003 qui rassemble les mesures. Sur terre, un bord est souvent une large bande de failles plutôt qu’une ligne nette.',
};
