/** Les anneaux dessinés depuis des mesures : profil d'opacité et albédo, pour la scène ET pour les vignettes de partage. */
import saturnProfile from '@/config/ringProfileSaturn.json';
import { ringAlbedos } from '@/config/ringPhotometry';
import { decodeProfile, type RingProfile } from '@/core/denseRing';

export interface MeasuredRing {
  readonly profile: RingProfile;
  /** Albédo linéaire (rouge, vert, bleu) à un rayon en km. */
  readonly albedoAt: ReturnType<typeof ringAlbedos>;
}

const FILES = { saturn: saturnProfile };

export function measuredRing(id: string): MeasuredRing {
  if (!(id in FILES)) throw new Error(`profil d'anneau inconnu : ${id}`);
  const profile = decodeProfile(FILES[id as keyof typeof FILES]);
  return { profile, albedoAt: ringAlbedos(profile) };
}
