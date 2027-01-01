/** Où est le centre du Soleil vu de la Terre : ce que les générateurs des taches et des éruptions partagent. */
import { Body, GeoVector, MakeTime, RotationAxis } from 'astronomy-engine';

const DEG = Math.PI / 180;

/** Longitude de Carrington du centre du disque vu de la Terre (degrés), par le modèle de l'UAI. */
export function centralLongitude(ms) {
  const time = MakeTime(new Date(ms));
  const seen = GeoVector(Body.Sun, time, true);
  const axis = RotationAxis(Body.Sun, time.AddDays(-499 / 86_400));
  const ra = axis.ra * 15 * DEG;
  const dec = axis.dec * DEG;
  const earth = [-seen.x, -seen.y, -seen.z];
  const pole = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const node = [-Math.sin(ra), Math.cos(ra), 0];
  const east = [
    pole[1] * node[2] - pole[2] * node[1],
    pole[2] * node[0] - pole[0] * node[2],
    pole[0] * node[1] - pole[1] * node[0],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const longitude =
    Math.atan2(dot(earth, east), dot(earth, node)) / DEG - axis.spin;
  return ((longitude % 360) + 360) % 360;
}
