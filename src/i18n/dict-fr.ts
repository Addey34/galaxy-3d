/**
 * DICTIONNAIRE FRANÇAIS. Chargé à la demande (cf. `./locales`).
 *
 * Le type force la parité avec l'anglais : toute clé de `MessageKey` est obligatoire, et une
 * clé inconnue est refusée. Pour ajouter une entrée, commencer par `./dict-en`.
 */
import type { MessageKey } from './dict-en';

export const fr: Record<MessageKey, string> = {
  // ── Écran de chargement ──
  'title.body': '{name} en 3D : position et orbite en direct',
  'title.articleOrbit': '{name} en 3D : orbite et chiffres clés',
  'title.instrument': '{name} en 3D : position et trajectoire réelles',
  'title.eclipse.solar.total': 'Éclipse totale de Soleil du {date} en 3D',
  'title.eclipse.solar.annular': 'Éclipse annulaire de Soleil du {date} en 3D',
  'title.eclipse.solar.partial': 'Éclipse partielle de Soleil du {date} en 3D',
  'title.eclipse.lunar.total': 'Éclipse totale de Lune du {date} en 3D',
  'title.eclipse.lunar.partial': 'Éclipse partielle de Lune du {date} en 3D',
  'title.eclipse.lunar.penumbral':
    'Éclipse de Lune par la pénombre du {date} en 3D',
  'title.overview': 'Galaxy : système solaire 3D interactif en temps réel',
  'loader.init': 'Initialisation…',
  'loader.core': 'Chargement des composants…',
  'loader.scene': 'Construction de la scène…',
  'loader.lighting': 'Mise en place de l’éclairage…',
  'loader.bodies': 'Création des corps célestes…',
  'loader.finalize': 'Finalisation…',
  'loader.starting': 'Démarrage…',
  'loader.loadingBody': 'Chargement de {body}…',
  'loader.creatingBody': 'Création de {body}...',
  'loader.ephemerides': 'Données éphémérides chargées',
  'loader.ready': 'Prêt au lancement',
  'loader.stage.core': 'Moteur',
  'loader.stage.data': 'Données',
  'loader.stage.scene': 'Scène',
  'loader.stage.bodies': 'Corps',
  'loader.stage.orbit': 'Orbites',
  'loader.stage.ready': 'Prêt',
  'loader.texturesDone': 'Textures chargées',
  // ── Accessibilité : ce que SEUL un lecteur d'écran entend (lot 19) ──
  // Voir le bloc anglais pour la raison de chaque clé.
  'a11y.pageHeading':
    'Galaxy : système solaire 3D interactif en temps réel. Explorez les planètes, les lunes et les planètes naines',
  'a11y.scene': 'Système solaire, vue 3D interactive',
  'a11y.navigation': 'Navigation entre les corps',
  'a11y.loading': 'Chargement du système solaire, veuillez patienter.',
  'a11y.loadingProgress': 'Progression du chargement',
  'a11y.ready': 'Système solaire chargé et prêt.',
  'a11y.loadFailed': 'Le système solaire n’a pas pu être chargé.',
  'a11y.bodySelected': '{name} sélectionné. Fiche d’information ouverte.',
  'a11y.dateChanged': 'Date réglée sur {date}.',
  'a11y.searchResults': '{count} résultats correspondent.',
  'a11y.searchResultsOne': 'Un résultat correspond.',
  'a11y.searchResultsNone': 'Aucun résultat ne correspond.',
  'a11y.placeDive': 'Plongée sur {place}, {body}.',
  'a11y.paletteResults': 'Résultats de la recherche',
  'a11y.tourPlayer': 'Visite guidée en cours',
  'error.title': 'Erreur de l’application',
  'error.retry': 'Réessayer',
  'error.contextLost': 'Reconnexion de la vue 3D…',
  'error.contextLostTimeout':
    'La vue 3D n’a pas pu se reconnecter. Rechargez la page.',

  // ── Éphémérides manquantes (lot 15) ──
  'ephemeris.notice.title': 'Précision réduite',
  'ephemeris.notice.partial':
    'Éphémérides précises reçues : {loaded} sur {declared}. Les autres corps sont placés par une source moins précise, nommée dans leur fiche.',
  'ephemeris.notice.none':
    'Aucune éphéméride précise n’a pu être chargée. Tous les corps sont placés par une source moins précise, nommée dans leur fiche.',
  'ephemeris.notice.spacecraft':
    'Sondes laissées sans aucune position : {count}.',
  'ephemeris.notice.retry': 'Charger les fichiers manquants',
  'ephemeris.notice.retrying': 'Chargement des fichiers manquants…',
  'ephemeris.notice.recovered': 'Toutes les éphémérides sont chargées.',
  'ephemeris.notice.dismiss': 'Fermer ce message',
  'ephemeris.notice.aria': 'Chargement des éphémérides',

  // ── Navigation ──
  'nav.overview': 'Vue globale',
  'nav.bodies': 'Corps',
  'nav.search': 'Rechercher corps, lieux, missions, instruments et survols',
  'dock.tools.aria': 'Outils',
  'speed.aria': 'Vitesse de simulation',
  'speed.tick.year': 'an',
  'speed.tick.day': 'j',
  'speed.limited': 'limité par votre connexion',
  'ephemeris.notice.waitingTitle': 'La date attend ses données',
  'ephemeris.notice.waiting':
    'Votre connexion est plus lente que la vitesse de lecture demandée. Rien de faux n’est affiché : la date avance au rythme des octets.',
  'offline.hint':
    'Téléchargez les fichiers d’éphémérides pour que l’application place les corps à n’importe quelle date sans réseau. Une petite lune ou une sonde absente de la scène au départ est comprise dès que vous l’avez ouverte. Rien n’est téléchargé tant que vous ne le demandez pas.',
  'offline.reading': 'Lecture de ce que cet appareil tient déjà…',
  'offline.unavailable':
    'Ce navigateur ne garde aucun stockage pour l’application : le hors-ligne ne peut pas être préparé ici.',
  'offline.noManifest':
    'L’index des éphémérides n’est pas arrivé : il n’y a encore rien à préparer.',
  'offline.partial':
    'Cet appareil tient {files} des {total} fichiers. Préparer le reste télécharge environ {size} Mo.',
  'offline.ready':
    'Les {files} fichiers sont sur cet appareil ({size} Mo). Les dates fonctionnent sans réseau.',
  'offline.prepare': 'Préparer le hors-ligne',
  'offline.cancel': 'Arrêter le téléchargement',
  'offline.progress': 'Téléchargement : {done} fichiers sur {total}.',
  'offline.started': 'Préparation du hors-ligne lancée.',
  'offline.forget': 'Libérer {size} Mo',
  'nav.searchPlaceholder': 'Un corps, un cratère, une mission…',
  'nav.noMatch': 'Aucun résultat',
  'nav.paletteAria':
    'Rechercher et sélectionner un corps, un lieu, une mission, un instrument ou un survol',
  'nav.group.star': 'Étoile',
  'nav.group.planet': 'Planètes',
  'nav.group.moon': 'Lunes',
  'nav.group.moonOther': 'Lunes d’autres mondes',
  'nav.showMore': 'Afficher {count} de plus',
  'nav.group.dwarf': 'Planètes naines',
  'nav.group.other': 'Petits corps',
  'nav.group.spacecraft': 'Sondes',
  'nav.group.interstellar': 'Objets interstellaires',
  'nav.kind.moon': 'lune',
  'nav.kind.dwarf': 'naine',
  'nav.unavailable': 'Aucune position à cette date',
  'nav.kind.spacecraft': 'sonde',
  'nav.kind.interstellar': 'interstellaire',
  'surface.close': 'Fermer',
  'bi.trigger.aria': 'Informations du corps',
  'settings.trigger.aria': "Réglages d'affichage",
  'time.expand': 'Réglages du temps',
  'events.title': 'Événements astronomiques',
  'events.open': 'Événements astronomiques',
  'lab.open': 'Laboratoire scientifique',
  'events.close': 'Fermer les événements astronomiques',
  'events.empty': 'Aucun événement à venir',
  'events.newMoon': 'Nouvelle Lune',
  'events.firstQuarter': 'Premier quartier',
  'events.fullMoon': 'Pleine Lune',
  'events.thirdQuarter': 'Dernier quartier',
  'events.solarEclipse': 'Éclipse solaire',
  'events.lunarEclipse': 'Éclipse lunaire',
  'events.marchEquinox': 'Équinoxe de mars',
  'events.juneSolstice': 'Solstice de juin',
  'events.septemberEquinox': 'Équinoxe de septembre',
  'events.decemberSolstice': 'Solstice de décembre',
  'events.perihelion': 'Périhélie (Terre au plus près du Soleil)',
  'events.aphelion': 'Aphélie (Terre au plus loin du Soleil)',
  'events.opposition': 'Opposition (au plus près, visible toute la nuit)',
  'events.conjunction': 'Conjonction inférieure (passe entre Terre et Soleil)',
  'events.kind.penumbral': 'pénombrale',
  'events.kind.partial': 'partielle',
  'events.kind.annular': 'annulaire',
  'events.kind.total': 'totale',
  'events.tip.peak': 'Pic visible près de {lat}, {lon}',
  'events.tip.obscuration': '{percent} obscurci au maximum',
  'events.tip.goto': 'Cliquer pour voyager à cette date',
  'events.source': 'Dates calculées avec Astronomy Engine, en UTC.',

  // ── Bascule de mode ──
  'mode.group': 'Mode d’affichage',
  'mode.educ': 'Éduc.',
  'mode.explo': 'Explo.',
  'mode.educ.title': 'Vue éducative, orbites circulaires',
  'mode.explo.title': 'Mode exploration, vraie échelle',
  'zoom.optical': 'Zoom optique (FOV)',

  // ── Qualité graphique (perf adaptative) ──
  'quality.heading': 'Qualité graphique',
  'quality.auto': 'Auto',
  'quality.auto.hint': 'Adapté à cet appareil',
  'quality.low': 'Basse',
  'quality.low.hint': 'La plus fluide sur GPU faible',
  'quality.medium': 'Moyenne',
  'quality.medium.hint': 'Équilibrée',
  'quality.high': 'Élevée',
  'quality.high.hint': 'Plus beau rendu',
  'quality.reloadNote': 'Certaines options s’appliquent au rechargement.',

  // ── Lecture / temps ──
  'playback.playpause': 'Lecture / Pause',
  'playback.play': 'Reprendre la simulation',
  'playback.pause': 'Mettre la simulation en pause',
  'time.group': 'Contrôles temporels',
  'time.historicGroup': 'Date dans le calendrier julien',
  'time.histDay': 'Jour',
  'time.histMonth': 'Mois',
  'time.histYear': 'Année',
  'time.histEra': 'Ère',
  'time.eraAD': 'apr. J.-C.',
  'time.eraBC': 'av. J.-C.',
  'time.julianCalendar': 'calendrier julien',
  'time.today': 'Revenir à maintenant',
  'time.wheelTime': 'Molette : ±1 h  ·  Clic : choisir l’heure',
  'time.wheelDate': 'Molette : ±1 jour  ·  Clic : choisir la date',

  // ── Aide & crédits ──
  'help.btn.title': 'Aide, astuces et crédits',
  'help.btn.aria': 'Aide, astuces et crédits',
  'feedback.btn.title': 'Suggestions et signalements',
  'feedback.btn.aria': 'Suggestions et signalements',
  'kofi.btn.title': "M'offrir un café",
  'kofi.btn.aria': 'Soutenir ce projet sur Ko-fi',
  'share.btn.title': 'Partager cette vue',
  'share.btn.aria': 'Partager cette vue',
  'share.copied': 'Lien copié',
  'share.failed': 'Échec de la copie',
  'capture.btn.title': 'Capturer cette vue',
  'capture.btn.aria': 'Capturer cette vue',
  'capture.success': 'Image téléchargée',
  'capture.failed': 'Échec de la capture',
  'feature.loadFailed':
    'Cette fonction n’a pas pu être chargée. Vérifiez votre connexion et réessayez.',
  'feature.loadFailedAgain':
    'Cette fonction n’a toujours pas pu être chargée. Rechargez la page, puis réessayez.',
  'feature.reload': 'Recharger',
  'webxr.btn.enter.title': 'Entrer en VR',
  'webxr.btn.enter.aria': 'Entrer en réalité virtuelle',
  'webxr.btn.exit.title': 'Quitter la VR',
  'webxr.btn.exit.aria': 'Quitter la réalité virtuelle',
  'help.dialog.aria': 'Aide et crédits',
  'help.title': 'Aide, astuces et crédits',
  'help.tip.drag.key': 'Glisser',
  'help.tip.drag.text': 'pivoter la vue',
  'help.tip.zoom.key': 'Molette · pincer',
  'help.tip.zoom.text': 'zoomer / dézoomer',
  'help.tip.click.key': 'Cliquer un corps',
  'help.tip.click.text': 'ou son label pour y voyager',
  'help.tip.mode.key': 'Éduc · Explo',
  'help.tip.mode.text': 'vue compressée ou voyage à vraie échelle',
  'help.tip.time.key': 'Horloge · date',
  'help.tip.time.text': 'molette pour voyager dans le temps, tap pour choisir',
  'credits.textures': 'Textures',
  'credits.textures.list':
    'USGS Astrogeology / NASA-JPL (domaine public) · Solar System Scope (CC BY 4.0) · Jupiter, Saturne, Uranus, Neptune : Hubble OPAL, NASA, ESA, A.A. Simon, M.H. Wong (CC BY 4.0) · NOAA ETOPO 2022 · Sentinel-2 cloudless, EOX IT Services GmbH (CC BY-NC-SA 4.0 ; l’édition 2016 en CC BY 4.0) · IGN BD ORTHO® (Etalab 2.0) · Halley, Itokawa, Gaspra, Ida, Déimos, Šteins : Philip Stooke / NASA PDS · Ryugu : ISAS/JAXA Hayabusa2 ONC (modifiée) · Lutetia, 67P : ESA/Rosetta OSIRIS, ESA, H. Sierks (CC BY-NC 3.0 IGO, modifiées).',
  'credits.worlds': 'Lune, Mars et Io : séismes, impacts, poussière, volcans',
  'credits.ancient': 'La Terre d’autrefois, et ses plaques',
  'credits.fictional': 'Surfaces fictives',
  'credits.fictional.list':
    'Sans carte de son sol, un corps est montré d’une teinte unie ; un relief imaginé n’apparaît que si vous le demandez. D’autres portent une image illustrative, pas une carte scientifique : la fiche du corps le signale, et Sources les énumère.',
  'weather.attribution.prefix': 'Données météo :',
  'weather.citations.summary': 'Citations des données',
  'weather.citations.clouds': 'Nuages (imagerie en couleurs vraies)',
  'weather.citations.precip': 'Pluie',
  'weather.citations.thermal': 'Température de l’air',
  'weather.citations.sea': 'Température de la mer',
  'weather.citations.precipNote':
    'L’imagerie de 30 minutes part du passage préliminaire (Early) et lui substitue le passage final (Final) dès qu’il existe. L’imagerie quotidienne est un produit sur mesure, sans DOI propre.',
  'weather.citations.policy': 'Politique d’utilisation des données de la NASA',
  'weather.attribution.modified': 'rééchantillonnées en textures de carte',
  'credits.models': 'Modèles de forme 3D',
  'credits.models.list':
    'NASA PDS : NEAR (Éros), Hayabusa (Itokawa), Galileo (Ida, Gaspra) · ISAS/JAXA : Hayabusa2 (Ryugu) · NASA/Goddard SVS : OSIRIS-REx (Bennu)',
  'credits.sky': 'Ciel',
  'credits.sky.list':
    'Étoiles : base HYG v4.4 (catalogues Hipparcos, Yale Bright Star et Gliese), sélection jusqu’à la magnitude 6,5 et conversion d’unités,',
  'credits.exoplanets': 'Exoplanètes',
  'credits.deepsky': 'Ciel profond',
  'credits.neighbours': 'Étoiles voisines',
  'credits.meteors': 'Pluies de météores',
  'credits.satellites': 'Satellites',
  'credits.data': 'Données',
  'credits.privacy': 'Confidentialité',
  'credits.methodology': 'Méthodologie',
  'credits.methodology.href': '/fr/methodology/',
  'credits.sources': 'Sources',
  'credits.sources.href': '/fr/sources/',
  'lang.label': 'Langue',
  'lang.changed': 'Langue de l’interface : {language}.',
  // ── Visite guidée (première visite) ──
  'tour.start': 'Lancer la visite rapide',
  'tour.previous': 'Précédent',
  'tour.next': 'Suivant',
  'tour.finish': 'Terminer',
  'tour.close': 'Fermer la visite',
  'tour.progress': 'Étape {current} sur {total}',
  'tour.step.navigation.title': '1. Naviguer',
  'tour.step.navigation.text':
    'Utilisez le bouton de recherche pour choisir un astre, ou faites glisser la scène.',
  'tour.step.mode.title': '2. Choisir une vue',
  'tour.step.mode.text':
    'Éducatif simplifie les distances quand Exploration montre l’échelle réelle.',
  'tour.step.time.title': '3. Changer le temps',
  'tour.step.time.text':
    'Utilisez la date et la vitesse pour voyager dans le temps.',
  'tour.step.expand.title': '4. Déplier l’horloge',
  'tour.step.expand.text':
    'Cliquez sur l’horloge pour déplier les réglages avancés de date et de vitesse.',
  'tour.step.info.title': '5. Inspecter une cible',
  'tour.step.info.text':
    'La fiche s’ouvre quand vous choisissez un astre. Le bouton d’information permet de la masquer ou de la rouvrir.',
  'tour.step.settings.title': '6. Régler l’affichage',
  'tour.step.settings.text':
    'Ouvrez les réglages d’affichage pour montrer ou masquer les étiquettes, les objets et les orbites, groupe par groupe ou objet par objet.',
  'tour.step.weather.title': '7. Explorer la météo',
  'tour.step.weather.text':
    'Ouvrez les couches météo pour voir les nuages, la pluie, le vent et les données de surface sur Terre.',
  'tour.step.events.title': '8. Observer le ciel',
  'tour.step.events.text':
    'Consultez les prochains événements astronomiques et choisissez en un pour plus de détails.',
  'tour.step.share.title': '9. Partager une vue',
  'tour.step.share.text':
    'Réglez une vue, puis partagez son lien. Celui qui l’ouvre retrouve exactement la même scène.',
  'tour.step.capture.title': '10. Prendre une image',
  'tour.step.capture.text':
    'Masque tous les contrôles et enregistre la vue en image, avec la date et le corps inscrits dessus.',
  'tour.step.feedback.title': '11. Donner son avis',
  'tour.step.feedback.text':
    'Signalez un problème ou proposez une idée. Les suggestions sont publiques, et vous pouvez voter pour celles des autres.',
  'tour.step.help.title': '12. Retrouver l’aide',
  'tour.step.help.text': "Consultez la page d'aide pour plus d'informations.",

  // ── Tours guidés scénarisés ──
  'tours.start': 'Visites guidées',
  'tours.pause': 'Pause',
  'tours.resume': 'Reprendre',
  'tours.next': 'Suivant',
  'tours.close': 'Fermer',
  'tours.progress': 'Étape {current} sur {total}',
  'tours.outline': 'Visite « {title} », {count} parties : {beats}',
  'tours.status.flyingTo': 'Vol vers {body}…',
  'tours.status.jumping': 'Saut dans le temps…',
  'tours.status.speeding': 'Accélération du temps…',
  'tours.edition.unavailable':
    'L’observation du {date} n’a pas pu être chargée : la carte du {shown} reste affichée, et la légende décrit donc une observation qui n’est pas montrée.',
  'tours.edition.unavailableGeneric':
    'L’observation datée n’a pas pu être chargée : la carte affichée n’est pas celle que décrit la légende.',
  'tours.event.unavailable':
    'Cette visite a besoin d’un événement de mission que les données ne donnent pas sans ambiguïté : elle s’arrête ici plutôt que de montrer une autre date.',
  'tours.event.loadFailed':
    'Les données de mission n’ont pas pu être chargées : la visite s’arrête ici plutôt que de décrire une date qu’elle n’a pas montrée.',
  'tours.event.notApplied':
    'La date de l’événement n’a pas pu être appliquée (les données d’éphémérides ne sont pas arrivées à temps) : la visite s’arrête ici plutôt que de décrire une scène qu’elle ne montre pas.',
  'tours.craft.notShown':
    'Le modèle 3D de {name} n’est pas affiché ici (il ne s’est pas chargé, ou l’engin n’a pas de position calculée à cette date). La légende qui suit décrit ce que montre le modèle quand il est affiché.',

  // ── Nudge visite guidée (premier passage en Explo) ──
  'exploNudge.text':
    'Essayez une visite guidée pour découvrir le meilleur du mode Exploration.',
  'exploNudge.action': 'Me montrer',
  'exploNudge.dismiss': 'Fermer',

  // ── Badge d'échelle permanent (vue d'ensemble Explo, aucune cible) ──
  'exploScale.fact.earth':
    'La lumière du Soleil met environ 8 minutes à atteindre la Terre.',
  'exploScale.fact.jupiter':
    'La lumière du Soleil met environ 43 minutes à atteindre Jupiter.',
  'exploScale.fact.neptune':
    'La lumière du Soleil met environ 4 heures à atteindre Neptune.',
  'exploScale.fact.voyager':
    'Voyager 1, la sonde la plus lointaine de l’humanité, est déjà à plus de 24 milliards de km de la Terre.',

  // ── Surface « Réglages d'affichage » (cf. le bloc anglais) ──
  'settings.title': 'Réglages d’affichage',
  'settings.tab.scene': 'Scène',
  'settings.tab.image': 'Image',
  'settings.tab.reading': 'Lecture',
  'settings.tab.data': 'Données',
  'settings.tabs.aria': 'Sections des réglages d’affichage',
  'settings.section.scene': 'Dans la scène',
  'settings.section.rendering': 'Rendu',
  'settings.section.layers': 'Couches',
  'settings.section.reading': 'Accessibilité et unités',
  'settings.section.view': 'Vue',
  'settings.section.offline': 'Utilisation hors ligne',
  'settings.labelsToggle': 'Afficher toutes les étiquettes',
  'settings.bodiesToggle': 'Afficher tous les objets',
  'settings.orbitsToggle': 'Afficher toutes les orbites et trajectoires',
  'settings.tableHint':
    'L’en-tête règle toute la colonne, une ligne de groupe tout son groupe, une ligne un seul objet. Les sondes et les objets interstellaires sont masqués au départ.',
  'settings.preset.label': 'Préréglage',
  'settings.preset.default': 'Par défaut',
  'settings.preset.custom': 'Personnalisé',
  'settings.tableCaption': 'Ce que montre la scène, objet par objet',
  'settings.col.bodyName': 'Objet',
  'settings.col.names': 'Étiquette',
  'settings.col.bodies': 'Objet',
  'settings.col.orbits': 'Orbite',
  'settings.row.name.aria': 'Afficher l’étiquette de {name}',
  'settings.row.body.aria': 'Afficher {name}',
  'settings.row.orbit.aria': 'Afficher l’orbite de {name}',
  'settings.row.trajectory.aria': 'Afficher la trajectoire de {name}',
  'settings.group.name.aria': 'Afficher toutes les étiquettes : {group}',
  'settings.group.body.aria': 'Afficher tous les objets : {group}',
  'settings.group.orbit.aria': 'Afficher toutes les orbites : {group}',
  'settings.exposure': 'Luminosité (exposition)',
  'settings.readingLight': 'Éclairage de lecture (observation assistée)',
  'settings.readingLight.hint':
    "Relève la luminosité minimale des surfaces pour lire le relief là où le Soleil n'éclaire pas. Non physique : lumière du Soleil, date et terminateur inchangés.",
  'settings.readingLight.level': "Niveau de l'éclairage de lecture",
  'readingLight.badge': 'Éclairage de lecture actif : lumière non naturelle',
  'readingLight.badge.none':
    'Éclairage de lecture actif : sans effet sur ce corps',
  'readingLight.on': 'Éclairage de lecture activé',
  'readingLight.off': 'Éclairage de lecture désactivé',
  'settings.colorblind': 'Couleurs d’orbite adaptées au daltonisme',
  'settings.gazetteer': 'Noms de la surface',
  'settings.eventLabels': 'Étiquettes des événements',
  'settings.constellations': 'Figures des constellations',
  'settings.exoplanets': 'Étoiles à exoplanètes',
  'settings.deepsky': 'Objets du ciel profond',
  'settings.neighbours': 'Étoiles voisines',
  'settings.stellar': 'Voisinage solaire en 3D',
  'settings.stellarVisit': 'Visite guidée du voisinage',
  'settings.deepSpace': 'Espace profond : distances des amas et galaxies',
  'settings.meteors': 'Pluies de météores',
  'settings.meteors.active':
    '{count} pluie(s) de météores active(s) à cette date, radiants de l’IAU Meteor Data Center.',
  'settings.satellites': 'Satellites en orbite',
  'settings.roverRoutes': 'Routes des rovers, pas d’Apollo',
  'settings.frontiers': 'Frontières du Système solaire',
  'settings.satellites.loading': 'Chargement des éléments orbitaux…',
  'settings.satellites.valid':
    '{count} satellites aux éléments valides, lus chez CelesTrak le {date} UTC. Les éléments ne servent qu’autour de leur époque.',
  'settings.satellites.outside':
    'Aucun satellite affiché : cette date est hors de la validité des éléments orbitaux actuels.',
  'settings.satellites.unavailable':
    'Éléments orbitaux indisponibles pour le moment.',
  'settings.keepAppearance': 'Garder les nuages et la pluie visibles de près',
  'settings.surfaceEarthBase': 'Sol de la Terre',
  'settings.surfaceEarthBase.mosaic': 'Mosaïque Blue Marble (2004)',
  'settings.surfaceEarthBase.sentinel-2':
    'Sentinel-2 sans nuages, l’année de la scène (10 m)',
  'settings.surfaceEarthBase.daily': 'Le jour de la scène (VIIRS)',
  'settings.surfaceEarthBase.shaded-relief': 'Relief ombré et bathymétrie',
  'settings.surfaceEarthBase.night-lights':
    'Lumières nocturnes (Black Marble 2016)',
  'settings.surfaceImagery': 'Streamer l’imagerie de surface haute résolution',
  'surface.imagery.headline': '{title} à {resolution}/pixel',
  'surface.imagery.day': 'image du {day}',
  'surface.imagery.acquired': 'images de {from} à {to}',
  'surface.imagery.acquiredOneMonth': 'images de {month}',
  'surface.imagery.acquiredCandidates':
    'images candidates des index du PDS, de {from} à {to} (pas les dates exactes des images de cette mosaïque)',
  'surface.imagery.sampledNotObserved':
    'grille d’échantillonnage, pas le détail des observations : les lacunes sont comblées par des images plus grossières',
  'surface.imagery.oversampled':
    'affichée {factor} fois plus grande que la mosaïque publiée ({published} px/degré)',
  'surface.imagery.details': 'Détails',
  'surface.imagery.hideDetails': 'Masquer les détails',
  'surface.imagery.also': 'Aussi à l’écran : {title} · {period}',
  'surface.imagery.oceanMatched':
    "couleur de l'océan ramenée à celle de la texture de base",
  'surface.imagery.tintFromBase':
    'photo grise, teintée à la couleur de la carte générale',
  'surface.imagery.gapsShowBase':
    "là où l'image est sans donnée, la texture de base apparaît",
  'surface.relief.headline': 'Relief {title} à {resolution}/pixel',
  'surface.relief.area': 'aire nommée {name}',
  'surface.relief.acquired': 'hauteurs mesurées entre {from} et {to}',
  'surface.relief.filled':
    '{percent} % de la surface sans mesure, comblés par interpolation',
  'surface.relief.coverage':
    '{measured} % de la surface mesurée, {edge} % interpolés sur {km} km au plus, au bord de la zone mesurée, {none} % sans mesure (surface de référence, aucun relief)',
  'surface.relief.here.none':
    'aucune mesure sous la visée : le sol dessiné est la surface de référence, pas une surface mesurée',
  'surface.relief.here.edge':
    'bord de la zone mesurée : relief interpolé vers la surface de référence',
  'settings.surfaceCompare': 'Comparer avec l’année',
  'settings.surfaceCompare.none': 'Aucune comparaison',
  'settings.weatherLink': 'Couches météo de la Terre…',
  'settings.surfaceBody': 'Imagerie de surface de ce corps',
  'settings.surfaceBody.auto': 'Automatique',
  'settings.surfaceBody.falseColour': 'Fausses couleurs (composition du sol)',
  'settings.surfaceBody.off': 'Masquée',
  'surface.compare.badge':
    'à gauche de la ligne : {title}, images de {from} à {to}',
  'settings.units': 'Unités impériales (mi, ft, lb, mph, °F)',

  // ── Champ d'astéroïdes et de comètes, section des Réglages ──
  'smallBodies.title': 'Champ d’astéroïdes et de comètes',
  'smallBodies.exploOnly':
    'Dessiné en mode Exploration, un point par orbite connue.',
  'smallBodies.mainBelt': 'Ceinture principale',
  'smallBodies.neo': 'Géocroiseurs',
  'smallBodies.comet': 'Comètes',
  'smallBodies.tno': 'Objets transneptuniens',
  'smallBodies.source':
    '{count} objets, JPL Small-Body Database, relevé du {date}.',
  'smallBodies.sourceStale':
    '{count} objets, JPL Small-Body Database, relevé du {date}. Ce relevé date de {months} mois : les orbites affinées depuis, et les objets catalogués depuis, peuvent y manquer.',

  // ── Couches météo ──
  'weather.title': 'Couches météo',
  'weather.group.sky': 'Nuages, pluie et vent',
  'weather.group.air': 'Température, pression et humidité',
  'weather.group.ground': 'Terres, mers et feux',
  'weather.group.space': 'Météo de l’espace',
  'weather.trigger.aria': 'Couches météo',
  'weather.inspect.toggle': 'Inspecter un point',
  'weather.inspect.hint':
    'Lire la météo des couches actives en un point du globe.',
  'weather.dialog.aria': 'Couches météo',
  'weather.clouds': 'Nuages (NASA)',
  'weather.cloudsModel': 'Nuages (modèle)',
  'weather.precip': 'Pluie (NASA IMERG)',
  'weather.precipModel': 'Pluie (modèle)',
  'weather.wind': 'Vent (modèle)',
  'weather.thermal': 'Température MERRA-2',
  'weather.seaTemperature': 'Température de la mer (GHRSST)',
  'weather.thermalModel': 'Température (modèle)',
  'weather.clouds.note':
    "Couverture nuageuse réelle, imagerie satellite NASA (image du jour). De près : VIIRS à 250 m, trous comblés par la fraction MODIS Aqua du jour (~20 km, autre passage). Très près, lissés à ce que l'écran peut en montrer (une moyenne de l'image, aucun détail ajouté). Dessinés à une altitude fixée, non mesurée. Vus d'en dessous, éclairés comme leur sommet : une approximation, leur épaisseur n'est pas observée.",
  'weather.cloudsModel.note':
    'Couverture nuageuse modélisée : mondiale sans trou, gère passé et prévision ; à choisir pour le moment présent et le voyage dans le temps.',
  'weather.precip.note':
    'Pluie observée NASA IMERG V07 : son masque alpha natif est conservé ; aucune extrapolation polaire.',
  'weather.precip.legendLo': 'Faible',
  'weather.precip.legendHi': 'Intense',
  'weather.precipModel.note':
    'Pluie modélisée : mondiale sans trou, passé + prévision. Les zones sèches restent transparentes.',
  'weather.thermalModel.note':
    "Température de l'air à 2 m modélisée : mondiale sans trou, passé + prévision.",
  'weather.pressureModel': 'Pression (modèle)',
  'weather.pressureModel.note':
    'Pression au niveau de la mer affichée en carte de couleurs (hPa).',
  'weather.humidityModel': 'Humidité (modèle)',
  'weather.humidityModel.note':
    'Humidité relative à 2 m modélisée, en pourcentage.',
  'weather.humidityModel.lo': '0 %',
  'weather.humidityModel.hi': '100 %',
  'weather.source.prefix': 'Source :',
  'weather.source.approx': 'date la plus proche',
  'weather.loading': 'Chargement…',
  // Couche des événements terrestres (voir ui/earthEvents.ts).
  'earthEvents.title': 'Événements terrestres',
  'earthEvents.dialog.aria': 'Événements terrestres',
  'earthEvents.trigger.aria': 'Événements terrestres',
  'earthEvents.quakes.label': 'Séismes (USGS)',
  'earthEvents.quakes.note':
    'Solutions d’origine de magnitude {magnitude} et plus sur les {days} jours qui précèdent la date de la scène, mesurées par les réseaux de sismomètres. Aucun séisme n’existe au futur : une scène plus tardive reçoit la dernière fenêtre réelle, et l’écart est écrit ci-dessous.',
  'earthEvents.natural.label': 'Événements naturels (NASA EONET)',
  'earthEvents.natural.note':
    'Événements rapportés (incendies, volcans, tempêtes, inondations, glaces, entre autres) sur les {days} jours qui précèdent la date de la scène. EONET déclare que ses métadonnées sont destinées à la visualisation et à l’information générale seulement, et ne doivent pas être tenues pour officielles quant à l’emprise spatiale ou temporelle : ce sont des rapports, pas des mesures.',
  'earthEvents.empty': 'Aucun événement sur cette fenêtre.',
  'earthEvents.ongoing': 'en cours',
  'earthEvents.loading': 'Chargement…',
  'earthEvents.attribution.prefix': 'Données d’événements :',
  // Catégorie temporelle d'une donnée affichée (voir core/temporal.ts).
  'time.category.live': 'en direct',
  'time.category.observed': 'observé',
  'time.category.analysed': 'analysé (mesures interpolées)',
  'time.category.reported': 'rapporté',
  'time.category.reconstructed': 'reconstruit (modèle)',
  'time.category.predicted': 'prédit',
  'time.category.extrapolated': 'extrapolé',
  'time.category.unavailable': 'indisponible',
  'time.confidence.reduced': 'confiance réduite',
  'time.offset.scene': 'scène au {date}',
  // Provenance de la position d'un corps (voir core/positionProvenance.ts).
  'bi.position.label': 'Position à cette date',
  'position.source.horizons': 'éphéméride JPL Horizons (précalculée)',
  'position.source.spk': 'noyau SPK du JPL',
  'position.source.astronomy-engine': 'Astronomy Engine',
  'position.source.kepler': 'éléments orbitaux képlériens',
  'weather.wind.note':
    'Vent modélisé à 10 m du sol : la couleur et le mouvement suivent sa vitesse, et l’air calme montre peu de flux.',
  'weather.thermal.note':
    'Température de l’air près du sol (MERRA-2 mensuel) :',
  'weather.seaTemperature.note':
    'Température de surface de la mer (analyse quotidienne GHRSST MUR, construite à partir de plusieurs satellites) :',
  'weather.vegetation': 'Végétation du mois (NASA)',
  'weather.vegetation.lo': 'Peu ou pas',
  'weather.vegetation.hi': 'Dense',
  'weather.vegetation.note':
    'À quel point le sol est vert vu de l’espace (indice de végétation NDVI), en moyenne sur le mois. Couleurs de la NASA. Suivez une année pour voir les saisons traverser le globe.',
  'weather.snow': 'Neige du mois (NASA)',
  'weather.snow.note':
    'Part du sol couverte de neige, en moyenne sur le mois, d’après des observations quotidiennes faites de jour et par ciel clair : rien là où le Soleil ne se lève pas. Valeur de la NASA, peinte en blanc par Galaxy.',
  'weather.seaIce': 'Banquise du jour (GHRSST)',
  'weather.seaIce.note':
    'Part de la mer couverte de glace, analyse quotidienne construite à partir de mesures de satellites. Valeur de la NASA, peinte en bleu pâle par Galaxy.',
  'weather.tides': 'Marées (calculées)',
  'weather.tides.note':
    'Hauteur de la marée par rapport au niveau moyen de la mer, calculée pour l’heure de la scène à partir du modèle EOT20, tiré de mesures de satellites. Bleu : mer haute ; ocre : mer basse. Accélérez le temps : les ondes tournent autour de points où la mer ne bouge presque pas. Ni vent, ni pression, ni détail des ports : ne pas s’en servir pour naviguer.',
  'weather.fires': 'Feux du jour (NASA)',
  'weather.fires.note':
    'Points chauds détectés par satellite dans la journée, de jour et de nuit : incendies et brûlis, mais aussi volcans et torchères de gaz. Chaque point est dessiné bien plus grand que le feu lui-même.',
  'weather.citations.vegetation': 'Végétation',
  'weather.citations.snow': 'Neige',
  'weather.citations.seaIce': 'Banquise',
  'weather.citations.tides': 'Marées',
  'weather.citations.fires': 'Feux',
  'weather.aurora': 'Aurores du moment (NOAA)',
  'weather.aurora.note':
    'Où l’aurore est prévue à une échéance de 30 à 90 minutes (modèle OVATION de la NOAA). Elle n’existe que pour le présent : une scène à une autre date n’en montre pas. Visible de nuit seulement. Galaxy dessine les couleurs à leurs hauteurs habituelles, vert dès 120 km, rouge au-dessus de 300 km, et n’invente aucun rideau.',
  'weather.citations.aurora': 'Aurores',

  // ── Divers ──
  'fullscreen.title': 'Plein écran',

  // ── Fiche d'info (bodyInfo) ──
  'bi.more': 'En savoir plus (Wikipédia)',
  'bi.modelCredit': 'Modèle de forme 3D',
  'bi.colourCredit': 'Couleur de surface',
  'bi.creditLine': '{label} : {value}',
  'bi.expand': 'Afficher tous les détails',
  'bi.collapse': 'Afficher moins',
  'bi.live.label': 'Distance depuis vous',
  'bi.color': 'Couleur : {nature}',
  'bi.surfaceNote':
    "Cette carte est un instantané d'une atmosphère observée le {date} : elle montre ce jour-là, pas la date de la scène.",
  'bi.surfaceNote.seen':
    'Environ {share} de cette surface vient d’images de {probe}, prises autour de son passage du {date}.',
  'bi.surfaceNote.seenLong':
    'Environ {share} de cette surface vient d’images de {probe}.',
  'bi.surfaceNote.fromEarth':
    'Environ {share} de cette surface vient de photos prises depuis la Terre par le {probe}, un très grand télescope au Chili. Le reste, une bande près de l’équateur qu’elles ne montrent jamais bien, est d’une teinte unie, sans détail inventé.',
  'bi.surfaceNote.rest':
    'Le reste, surtout dans la nuit ou hors de vue, est d’une teinte unie, sans détail inventé.',
  'bi.surfaceNote.restEdges':
    'Le reste, des ombres et les pôles, est complété à partir de ses bords, sans détail inventé.',
  'bi.surfaceNote.halfShape':
    '{probe} n’a vu qu’un côté de ce monde, lors de son passage du {date}. La partie lisse n’est pas une forme mesurée : le modèle publié y met une sphère.',
  'bi.surfaceNote.plain':
    'Galaxy n’a pas de carte de ce sol : il est montré d’une teinte unie, sans détail inventé.',
  'bi.surfaceNote.measured':
    'Galaxy n’a pas de carte de ce sol : il est montré dans la couleur mesurée depuis la Terre, d’une teinte unie, sans détail inventé.',
  'bi.surfaceNote.filled':
    "Les latitudes qu'elle ne couvre pas sont complétées par la couleur moyenne mesurée de leurs bords, sans détail inventé.",
  'bi.color.dated': 'Couleur : {nature}, {date}',
  'bi.color.observedHint':
    'Atmosphère observée le {date} : elle change, cette carte montre ce jour-là, pas la date de la scène.',
  'bi.color.natural': 'naturelle',
  'bi.color.natural.hint':
    'Couleurs en lumière visible, proches de ce que verrait l’œil.',
  'bi.color.colorized': 'teintée',
  'bi.color.colorized.hint':
    'Une carte en gris teintée avec une couleur mesurée à part : la teinte est réelle, son détail fin ne l’est pas.',
  'bi.color.monochrome': 'niveaux de gris',
  'bi.color.monochrome.hint':
    'Une image à une seule bande : cette surface est montrée en nuances de gris, pas en couleur.',
  'bi.color.infrared': 'proche infrarouge',
  'bi.color.infrared.hint':
    'Image prise en lumière proche infrarouge : les couleurs ne sont pas celles que verrait l’œil.',
  'bi.color.radar': 'imagerie radar',
  'bi.color.radar.hint':
    'Réflectivité radar : les nuages cachent la surface en lumière visible, il n’y a donc pas de couleur à montrer.',
  'bi.color.false-color': 'fausses couleurs',
  'bi.color.false-color.hint':
    'Couleurs attribuées à des bandes qui ne sont pas le rouge, le vert et le bleu visibles : ce ne sont pas celles que verrait l’œil.',
  'bi.color.generated': 'générée',
  'bi.color.generated.hint':
    'Texture produite par ce projet, sans image de cette surface.',
  'bi.color.illustrative': 'représentative',
  'bi.color.illustrative.hint':
    'Un rendu représentatif ou retouché, pas une image résolue de la surface.',
  'bi.fictional': 'Surface fictive',
  'bi.fictional.drawn': 'Surface dessinée',
  'bi.fictional.hint.imaged':
    'Des sondes ont photographié ce corps, mais Galaxy n’en a pas de carte scientifique : la texture est illustrative.',
  'bi.fictional.hint.drawn':
    'Relief dessiné par un cartographe d’après les images de Voyager : les cratères sont réels, leur ombrage est dessiné et la teinte rouge est approchée.',
  // Missions déclarées sur un corps (voir core/missions.ts et config/missions.ts).
  // Cf. dict-en pour la raison de « ce corps ».
  'bi.discovery.label': 'Découverte',
  'bi.missions.label': 'Missions',
  // Cf. dict-en pour la raison du mot « investigations ».
  'bi.instruments.label': 'Instruments',
  'bi.places.label': 'Formations observées',
  'bi.sources': 'Sources',
  'bi.source': 'source',
  'subtitle.star': 'Étoile du Système solaire',
  'subtitle.moon': 'Satellite naturel',
  'subtitle.dwarf': 'Planète naine',
  'subtitle.asteroid': 'Astéroïde',
  'subtitle.comet': 'Comète',
  'subtitle.spacecraft': 'Sonde spatiale',
  'subtitle.interstellar': 'Objet interstellaire',
  'subtitle.planet': 'Planète',
  'subtitle.planetOrdinal': '{ordinal} planète depuis le Soleil',

  // ── Unités & suffixes (fiche) ──
  'unit.light': 'lumière',
  'unit.day.short': 'j',
  'unit.hour.short': 'h',
  'unit.minute.short': 'min',
  'unit.second.short': 's',
  'unit.year.short': 'ans',
  'unit.au': 'UA',
  'unit.million': 'M',
  'unit.billion': 'Md',
  'help.shortcut.space.key': 'Espace',
  'help.shortcut.space.text': 'lecture / pause du temps',
  'help.shortcut.search.key': '/',
  'help.shortcut.search.text': 'chercher un corps',
  'help.shortcut.today.key': 'T',
  'help.shortcut.today.text': 'retour au présent',
  'help.shortcut.fullscreen.key': 'F',
  'help.shortcut.fullscreen.text': 'plein écran',
  'help.shortcut.mode.key': 'M',
  'help.shortcut.mode.text': 'passer d’Educ à Explo',
  'help.shortcut.help.key': '?',
  'help.shortcut.help.text': 'afficher cette aide',
  'help.explore': 'Découvrir Galaxy',
  'help.explore.href': '/fr/explore/',
};
