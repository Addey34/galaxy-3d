/**
 * LA LUNE COMME CENTRE D'UN SEGMENT DE SONDE (LRO, Danuri, GRAIL, 2026-12-29).
 *
 * Un segment (`HorizonsBodyManifest.segmentOf`) donne la sonde relativement au corps autour duquel elle tourne, et ce corps se lit dans
 * son propre fichier. La Lune n'en a pas : elle vient d'astronomy-engine, relativement à la Terre. Deux siècles de Lune au pas utile
 * pèseraient quatorze mégaoctets pour refaire ce que l'application calcule déjà. Le segment s'ajoute donc à la Lune DESSINÉE, la même
 * au kilomètre près que celle que l'on voit : c'est l'altitude au-dessus d'elle qui se voit.
 */
import { GeoMoon } from 'astronomy-engine';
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
      const { x, y, z } = GeoMoon(date);
      return equatorialToScene(x, y, z);
    },
  },
};
