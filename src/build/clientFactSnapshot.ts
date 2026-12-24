/**
 * LE RELEVÉ DES FAITS TEL QUE LE NAVIGATEUR LE REÇOIT : les seuls rayons publiés (lot 52, B).
 *
 * `src/config/factSources.snapshot.json` (163 483 octets) n'a qu'un lecteur dans l'application,
 * `config/bodyFigure.ts`, qui n'y lit que `naifRotation.bodies[corps].radiiKm`. L'élagage de Vite
 * s'arrête à la clé de premier niveau : il embarquait donc toute la section `naifRotation`
 * (11 342 octets mesurés : identifiants NAIF, systèmes, coefficients de rotation) pour 1 047
 * octets de rayons. Le greffon `clientFactSnapshot` de `vite.config.ts` remplace, côté client
 * seulement, le relevé par ce que rend cette fonction ; les tests et les pages générées lisent
 * toujours le fichier entier.
 *
 * Deux gardes la tiennent (`clientFactSnapshot.test.ts`) : chaque corps garde EXACTEMENT ses
 * rayons, et aucun autre module livré n'importe le relevé, sans quoi il recevrait un objet
 * amputé sans le savoir.
 */
import { PUBLISHED_ROTATION_BODIES } from '../config/publishedRotationBodies';

type Entry = {
  readonly radiiKm?: readonly number[] | null;
  readonly system?: number | null;
  readonly rotation?: Readonly<Record<string, unknown>> | null;
};
type ClientEntry = {
  radiiKm?: number[];
  system?: number | null;
  rotation?: Record<string, unknown>;
};

export function clientFactSnapshot(snapshot: {
  naifRotation: {
    systems?: Record<string, unknown>;
    bodies: Record<string, Entry>;
  };
}): {
  naifRotation: {
    systems: Record<string, unknown>;
    bodies: Record<string, ClientEntry>;
  };
} {
  const bodies: Record<string, ClientEntry> = {};
  for (const [name, entry] of Object.entries(snapshot.naifRotation.bodies))
    if (Array.isArray(entry.radiiKm))
      bodies[name] = { radiiKm: [...entry.radiiKm] };
  // Les modèles de rotation que la scène applique (`config/datedRotation.ts`), et les arguments de leurs systèmes.
  const systems: Record<string, unknown> = {};
  for (const name of PUBLISHED_ROTATION_BODIES) {
    const { system, rotation } = snapshot.naifRotation.bodies[name] ?? {};
    if (!rotation) throw new Error(`relevé : aucun modèle pour ${name}`);
    const kept = Object.entries(rotation).filter(([, value]) => value !== null);
    bodies[name] = {
      ...bodies[name],
      system: system ?? null,
      rotation: Object.fromEntries(kept),
    };
    const angles = snapshot.naifRotation.systems?.[String(system)];
    if (angles) systems[String(system)] = angles;
  }
  return { naifRotation: { systems, bodies } };
}
