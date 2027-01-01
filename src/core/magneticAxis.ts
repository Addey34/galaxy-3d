/**
 * DE QUEL CÔTÉ PENCHE UN AXE MAGNÉTIQUE, à une date donnée (lot 43). Pur.
 *
 * Les nuages des géantes dérivent : leur image n'est pas datée (`config/datedRotation`), et l'axe dessiné avec elle n'avait de juste que son
 * angle. Le champ, lui, tourne avec l'intérieur, dont la durée du jour est publiée : Jupiter par l'UAI, Uranus par Hubble. L'axe se calcule
 * donc sans passer par l'image.
 */
import { type Body, RotationAxis } from 'astronomy-engine';
import type * as THREE from 'three';
import './timeScale';
import { equatorialToScene } from './frames';
import { primeMeridianEquatorial } from './bodyRotation';

const J2000_MS = Date.UTC(2000, 0, 1, 12);

/**
 * L'angle W d'un monde dont le jour a été remesuré depuis le rapport de l'UAI : même départ en l'an 2000, autre vitesse. C'est ainsi que
 * Lamy et al. (2025) définissent les nouvelles longitudes d'Uranus (`W = W0 + W1 d`, W1 seul change).
 */
export interface RemeasuredDay {
  /** La vitesse de l'UAI et la nouvelle, en degrés par jour, négatives pour un monde qui tourne à l'envers de son nord. */
  readonly iauRate: number;
  readonly rate: number;
}

/** Longitude et latitude EST d'un corps vers une direction de la scène (vecteur unité). */
export function bodyDirectionToScene(
  body: Body,
  [latDeg, lonDeg]: readonly [number, number],
  date: Date,
  day?: RemeasuredDay
): THREE.Vector3 {
  const axis = RotationAxis(body, date);
  const days = (date.getTime() - J2000_MS) / 86_400_000;
  const w = axis.spin + (day ? (day.rate - day.iauRate) * days : 0);
  const meridian = primeMeridianEquatorial(axis.ra * 15, axis.dec, w);
  const m = equatorialToScene(meridian.x, meridian.y, meridian.z).normalize();
  const north = equatorialToScene(
    axis.north.x,
    axis.north.y,
    axis.north.z
  ).normalize();
  const east = north.clone().cross(m);
  const [lat, lon] = [latDeg, lonDeg].map((a) => (a * Math.PI) / 180) as [
    number,
    number,
  ];
  return m
    .multiplyScalar(Math.cos(lat) * Math.cos(lon))
    .addScaledVector(east, Math.cos(lat) * Math.sin(lon))
    .addScaledVector(north, Math.sin(lat));
}
