/**
 * Texture d'anneau PROCÉDURALE (prototype prep GAL-PLANETARY-RINGS-001) : charge à la demande
 * (import dynamique depuis `CelestialObject._loadRingTexture`), donc hors démarrage.
 * Le profil est généré depuis `config/ringStructures` ; aucune image n'est livrée.
 */
import * as THREE from 'three';
import { buildOpacityProfile, profileToRgba } from '@/core/ringProfile';
import { RING_STRUCTURES, type RingStructure } from '@/config/ringStructures';

/** Texels radiaux : 2 km par texel sur le disque d'Uranus, 3 km sur celui de Neptune. */
export const RING_PROFILE_SAMPLES = 8192;

export function ringStructureOf(id: string): RingStructure {
  const structure = RING_STRUCTURES[id];
  if (!structure) throw new Error(`anneau procédural inconnu : ${id}`);
  return structure;
}

/** Rayons interne/externe du disque en rayons planétaires (ce que `config.ring` attend). */
export function ringRadiiInPlanetRadii(structure: RingStructure): {
  innerRadius: number;
  outerRadius: number;
} {
  return {
    innerRadius: structure.span.innerKm / structure.planetRadiusKm,
    outerRadius: structure.span.outerKm / structure.planetRadiusKm,
  };
}

export function createProceduralRingTexture(id: string): {
  alphaMap: THREE.DataTexture;
  reflectance: number;
} {
  const structure = ringStructureOf(id);
  const opacity = buildOpacityProfile(
    structure.bands,
    structure.span,
    RING_PROFILE_SAMPLES
  );
  const texture = new THREE.DataTexture(
    profileToRgba(opacity),
    RING_PROFILE_SAMPLES,
    1,
    THREE.RGBAFormat
  );
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return { alphaMap: texture, reflectance: structure.reflectance };
}
