/**
 * LA LUNE COMME CENTRE D'UN SEGMENT DE SONDE (LRO, Danuri, GRAIL, 2026-12-29).
 *
 * Un segment (`HorizonsBodyManifest.segmentOf`) donne la sonde relativement au corps autour duquel elle tourne, et ce corps se lit dans
 * son propre fichier. La Lune n'en a pas : elle vient d'astronomy-engine, relativement à la Terre. Deux siècles de Lune au pas utile
 * pèseraient quatorze mégaoctets pour refaire ce que l'application calcule déjà. Le segment s'ajoute donc à la Lune DESSINÉE, la même
 * au kilomètre près que celle que l'on voit : c'est l'altitude au-dessus d'elle qui se voit.
 *
 * LA TERRE DESSINÉE EST AU BARYCENTRE TERRE-LUNE (`positionBody` de sa fiche, cible 3 de son fichier), à quelque 4 700 km de son vrai
 * centre. La Lune se compte donc depuis CE point, comme `OrbitalMechanics` la dessine. Ajoutée à la Terre depuis le vrai centre
 * (`GeoMoon` seul, corrigé le 2026-12-30), elle tombait 1/82 trop loin, et LRO à 4 700 km de la Lune que l'on voit.
 */
import { GeoEmbState, GeoMoon } from 'astronomy-engine';
// Convention d'échelle de temps (ΔT) installée dans astronomy-engine : cf. timeScale.ts.
import './timeScale';
import type * as THREE from 'three';
import { equatorialToScene } from './frames';

/** Un corps qui sert de centre sans avoir de fichier : son parent, et sa position relative (UA, repère de la scène). */
export interface UnfiledCentre {
  parent: string;
  relativeAU: (date: Date) => THREE.Vector3;
}

export const UNFILED_CENTRES: Readonly<Record<string, UnfiledCentre>> = {
  moon: {
    parent: 'earth',
    relativeAU: (date) => {
      const moon = GeoMoon(date);
      const barycentre = GeoEmbState(date);
      return equatorialToScene(
        moon.x - barycentre.x,
        moon.y - barycentre.y,
        moon.z - barycentre.z
      );
    },
  },
};
