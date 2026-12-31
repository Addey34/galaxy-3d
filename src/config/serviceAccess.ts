/**
 * COMMENT CHAQUE SERVICE EXTERNE EST BRANCHÉ (lot 46, 2026-10-12), décidé UNE fois par service.
 *
 * Le lot 46 est né d'une API branchée dans le navigateur alors qu'elle comptait son quota par
 * adresse IP : chaque visiteur redemandait la même grille mondiale, et l'épuisait. La règle qui
 * en sort vaut pour toute API à venir. Un service que le navigateur peut joindre (la directive
 * `connect-src` de la CSP, `firebase.json`) est d'une de ces formes, et d'aucune autre :
 *
 *   - `public-tiles` : fait pour servir le public en masse (tuiles, images, flux d'événements),
 *     sans clé et sans quota par point. Joint DIRECTEMENT par le navigateur.
 *   - `own-service` : notre propre service, qui récupère une source une fois et la sert à tous.
 *   - `quota-fallback` : un calcul à la demande, à quota par adresse IP. Jamais la voie
 *     principale : seulement le repli quand notre service ne couvre pas ou ne répond pas, et la
 *     raison est écrite.
 *   - `analytics` : pas une source de données.
 *
 * Une clé d'API n'est JAMAIS dans le navigateur : un service à clé passe par `own-service`.
 * `serviceAccess.test.ts` exige que les hôtes de la CSP et ceux de cette table soient les mêmes,
 * donc brancher une API sans la classer fait échouer `pnpm verify`.
 */
export type ServiceAccess =
  'public-tiles' | 'own-service' | 'quota-fallback' | 'analytics';

export const SERVICE_ACCESS: Readonly<
  Record<string, { access: ServiceAccess; why: string }>
> = {
  'galaxy-data.adrianguichard.dev': {
    access: 'own-service',
    why: 'Le modèle GFS de la NOAA, récupéré une fois par cycle, l’archive ERA5 construite une fois par heure demandée (lot 46), le relief de la Terre (lot 48) et les éléments orbitaux des satellites de CelesTrak, relus toutes les 3 h, servis à tous.',
  },
  'galaxy-static.galaxy-3d.workers.dev': {
    access: 'own-service',
    why: 'Les textures et les modèles de forme de Galaxy (fichiers statiques que nous publions, sans tiers), servis par Cloudflare depuis le 2026-10-25 parce que le transfert mensuel de Firebase Hosting avait coupé le site.',
  },
  'gibs.earthdata.nasa.gov': {
    access: 'public-tiles',
    why: 'Service de tuiles et d’images de la NASA (EOSDIS), conçu pour la diffusion publique, sans clé.',
  },
  'trek.nasa.gov': {
    access: 'public-tiles',
    why: 'Tuiles WMTS de surface des Treks de la NASA, sans clé, demandées seulement à l’approche.',
  },
  'tiles.maps.eox.at': {
    access: 'public-tiles',
    why: 'Tuiles WMTS Sentinel-2 d’EOX, sans clé, usage direct permis par EOX, demandées seulement si ce fond est choisi et à l’approche ; débit limité par EOX sous forte charge (lot 48).',
  },
  'data.geopf.fr': {
    access: 'public-tiles',
    why: 'WMS de la Géoplateforme de l’IGN (orthophotos BD ORTHO®), sans clé, Licence Ouverte Etalab ; demandé seulement à l’approche du sol en France, au-delà du niveau le plus fin de l’imagerie de base (lot 53).',
  },
  'basemap.nationalmap.gov': {
    access: 'public-tiles',
    why: 'Fond de photographies aériennes de The National Map (USGS), sans clé, domaine public, carreaux en cache ; demandé seulement à l’approche du sol aux États-Unis, au-delà du niveau le plus fin de l’imagerie de base (lot 7, 2026-12-30).',
  },
  'earthquake.usgs.gov': {
    access: 'public-tiles',
    why: 'Flux GeoJSON public de l’USGS, une requête par fenêtre de temps, seulement si la couche est active.',
  },
  'eonet.gsfc.nasa.gov': {
    access: 'public-tiles',
    why: 'Flux public d’événements de la NASA (EONET), seulement si la couche est active.',
  },
  'services.swpc.noaa.gov': {
    access: 'public-tiles',
    why: 'Dernière prévision publique des aurores de la NOAA (SWPC), sans clé, une lecture toutes les cinq minutes, seulement si la couche est active et la scène proche du présent ; et le relevé des taches solaires des trente derniers jours, lu une fois, sur la fiche du Soleil, si la scène est plus récente que les fichiers livrés.',
  },
  'api.open-meteo.com': {
    access: 'quota-fallback',
    why: 'Repli des couches de modèle quand le service de données ne répond pas : quota par IP.',
  },
  'archive-api.open-meteo.com': {
    access: 'quota-fallback',
    why: 'Repli de l’archive ERA5 quand le service ne répond pas ou a atteint son plafond horaire ; quota par IP.',
  },
  'cloudflareinsights.com': {
    access: 'analytics',
    why: 'Comptage de visites sans cookie, décrit dans la politique de confidentialité.',
  },
};
