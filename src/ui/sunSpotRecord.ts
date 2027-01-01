/** LE RELEVÉ DES TACHES D'UN JOUR, lu pour lui seul (lot 65) : le bloc « Taches » de la fiche, lui, suit la date de la scène. */
import {
  decadeOf,
  parseSpotFile,
  spotDayAt,
  type SpotDay,
  type SpotManifest,
} from '@/core/sunSpots';

const DATA = '/assets/sun';
const read = async (path: string): Promise<Response> => {
  const response = await fetch(`${DATA}/${path}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${path}`);
  return response;
};

/** Le relevé le plus proche de cet instant, ou `null` quand personne n'a compté les taches ce jour-là. */
export async function spotsAt(ms: number): Promise<SpotDay | null> {
  const date = new Date(ms);
  // Avant 1874 il n'y a pas de relevé, et l'index ne sert à rien.
  if (date.getUTCFullYear() < 1874 || ms > Date.now()) return null;
  const manifest = (await (await read('spots.json')).json()) as SpotManifest;
  const decade = decadeOf(date);
  if (!manifest.files.some((file) => file.decade === decade)) return null;
  const file = await (await read(`spots-${decade}.bin`)).arrayBuffer();
  return spotDayAt(parseSpotFile(file, Date.parse(manifest.epoch)), ms);
}
