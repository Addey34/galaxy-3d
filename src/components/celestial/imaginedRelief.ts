/**
 * LE RELIEF IMAGINÉ D'UN MONDE JAMAIS CARTOGRAPHIÉ, posé à la DEMANDE du visiteur (2026-12-26). D'office, ces mondes portent la
 * teinte unie de leur couleur mesurée (`core/measuredColour.ts`) ; la fiche propose l'image d'un graphiste, dite imaginée.
 *
 * De l'image, seuls restent le clair et le sombre : la teinte est la mesure partout, et la luminance moyenne du dessin est
 * ramenée à 1 (`config/imaginedRelief.json`, mesurée sur le fichier livré). Le monde garde donc sa couleur et sa clarté
 * publiées ; le bleu et le rouge peints par le graphiste sur Makémaké ne paraissent pas.
 */
import * as THREE from 'three';

import { IMAGINED_RELIEF_QUALITY, imaginedReliefPath } from '@/config/catalog';
import means from '@/config/imaginedRelief.json';

/** Ce que `CelestialObject.plainSurface` rend : le matériau de la teinte unie et le chargeur de textures. */
export interface PlainSurface {
  readonly material: THREE.MeshStandardMaterial;
  readonly textures: {
    loadTexture(path: string, quality: string): Promise<THREE.Texture>;
    releaseCachedTexture(texture: THREE.Texture): void;
  };
}

const MEANS: Readonly<Record<string, number>> = means;

/** Après la lecture de l'image : la teinte du matériau, multipliée par la seule luminance du dessin. */
const RELIEF_GLSL = `#include <map_fragment>
#ifdef USE_MAP
  diffuseColor.rgb = diffuse * dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
#endif`;

type Compile = Pick<
  THREE.MeshStandardMaterial,
  'onBeforeCompile' | 'customProgramCacheKey'
>;

/** Un seul relief à la fois : celui du monde dont la fiche est ouverte. */
export class ImaginedRelief {
  private _wanted: string | null = null;
  private _shown: {
    readonly body: string;
    readonly surface: PlainSurface;
    readonly tint: THREE.Color;
    readonly texture: THREE.Texture;
    readonly compile: Compile;
  } | null = null;

  /** Le corps dont le relief imaginé est à l'écran, ou `null`. */
  get body(): string | null {
    return this._shown?.body ?? null;
  }

  /** Vrai une fois le relief posé ; faux si l'image manque, ou si le visiteur a changé d'avis pendant le chargement. */
  async show(body: string, surface: PlainSurface): Promise<boolean> {
    const mean = MEANS[body];
    if (!mean) return false;
    if (this._shown?.body === body) return true;
    this.clear();
    this._wanted = body;
    let texture: THREE.Texture;
    try {
      texture = await surface.textures.loadTexture(
        imaginedReliefPath(body),
        IMAGINED_RELIEF_QUALITY
      );
    } catch {
      if (this._wanted === body) this._wanted = null;
      return false;
    }
    if (this._wanted !== body) {
      surface.textures.releaseCachedTexture(texture);
      return false;
    }
    // Deux demandes du même corps partagent un chargement : la première arrivée l'a déjà posé.
    if (this._shown) return true;
    const { material } = surface;
    const { onBeforeCompile, customProgramCacheKey } = material;
    this._shown = {
      body,
      surface,
      tint: material.color.clone(),
      texture,
      compile: { onBeforeCompile, customProgramCacheKey },
    };
    texture.wrapS = THREE.RepeatWrapping;
    material.map = texture;
    material.color.multiplyScalar(1 / mean);
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        RELIEF_GLSL
      );
    };
    material.customProgramCacheKey = () =>
      `${customProgramCacheKey.call(material)}|imagined-relief`;
    material.needsUpdate = true;
    return true;
  }

  /** Rend la teinte mesurée, et abandonne un chargement en vol. */
  clear(): void {
    this._wanted = null;
    const shown = this._shown;
    if (!shown) return;
    this._shown = null;
    const { material, textures } = shown.surface;
    material.map = null;
    material.color.copy(shown.tint);
    Object.assign(material, shown.compile);
    material.needsUpdate = true;
    textures.releaseCachedTexture(shown.texture);
  }
}
