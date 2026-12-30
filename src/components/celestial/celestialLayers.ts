/**
 * Construction des couches visuelles d'un corps céleste (surface · nuages · atmosphère ·
 * lumières nocturnes · anneau). Extrait de CelestialObject : ajouter un type de couche se
 * fait ici, pas dans la classe qui n'orchestre que le cycle de vie (tilt, rotation, LOD).
 */
import { bodyFigure } from '@/config/bodyFigure';
import type { Figure } from '@/core/ellipsoid';
import * as THREE from 'three';
import {
  configureShadows,
  createCloudsMaterial,
  createPrecipMaterial,
  createRingMaterial,
  createSphereGeometry,
  SHAPE_PROXY_SEGMENTS,
  createSurfaceMaterial,
  createThermalMaterial,
  RING_SEGMENTS,
} from '@/config/layerConfig';
import { GLOW_GAINS, RENDER_SETTINGS, SHADER_SETTINGS } from '@/config/engine';
import * as NightLightsShader from '@/shaders/NightLightsShader';
import * as AtmosphereShader from '@/shaders/AtmosphereShader';
import type { CelestialBodyConfig } from '@/types';
import {
  markGlowOccluder,
  markGlowSource,
} from '@/components/systems/glowSelection';
import { displayGain } from '@/config/displayAlbedo';

/**
 * Crée toutes les couches applicables selon la config et les renvoie indexées par nom.
 * La couche `ring` est remplie à part (voir CelestialObject._loadRing).
 */
/**
 * L'ellipsoïde publié du corps (ligne 45.3), rapporté à son rayon de rendu, ou `null` pour une
 * sphère. Toutes les couches EN FORME DE GLOBE le prennent (surface, nuages, atmosphère, lumières,
 * couches météo) ; l'anneau, plat, non.
 */
export function layerFigure(
  config: CelestialBodyConfig,
  name: string
): Figure | null {
  return bodyFigure(name, config.realData?.radiusKm);
}

export function buildLayers(
  config: CelestialBodyConfig,
  name: string
): Map<string, THREE.Mesh> {
  const layers = new Map<string, THREE.Mesh>();
  const textures = config.textures ?? {};
  if (textures.surface || config.fallbackColor !== undefined)
    layers.set('surface', createSurfaceLayer(config, name));
  // Couche température de surface (MERRA-2) : réservée aux corps « type Terre » (lumières
  // nocturnes). Superposée AU-DESSUS des nuages (couche d'information). Texture fournie à
  // l'exécution par ui/thermalLayer (hors LOD).
  if (textures.lights) layers.set('thermal', createThermalLayer(config, name));
  if (textures.clouds) layers.set('clouds', createCloudsLayer(config, name));
  // Couche pluie IMERG : réservée aux corps « type Terre » (présence de lumières
  // nocturnes = Terre). La texture (frame de précipitation) est fournie à l'exécution
  // par ui/precipLayer, pas via config.textures → le LOD ne la touche pas.
  if (textures.lights) layers.set('precip', createPrecipLayer(config, name));
  // Une atmosphère est une capacité visuelle, pas une texture obligatoire : le shader
  // Fresnel peut être alimenté uniquement par atmosphereColor. Cela permet à la Terre
  // de conserver une atmosphère même lorsqu'aucun asset bitmap dédié n'est nécessaire.
  if (textures.atmosphere || config.atmosphereColor !== undefined)
    layers.set('atmosphere', createAtmosphereLayer(config, name));
  if (textures.lights) layers.set('lights', createLightsLayer(config, name));
  if (config.ring) layers.set('ring', createRingLayer(config, name));
  return layers;
}

/**
 * Matériau de la couche `surface` d'un corps.
 *
 * Exporté parce qu'un carreau d'imagerie streamée (lot 9, phase 9C) se pose SUR cette surface
 * et doit s'éclairer exactement comme elle : même largeur de terminateur, même ombre d'éclipse,
 * même spéculaire. Deux appels séparés à `createSurfaceMaterial` auraient fini par diverger,
 * et la couture se serait vue au terminateur, précisément là où ce dépôt a déjà payé quatre
 * défauts.
 */
export function createSurfaceLayerMaterial(
  config: CelestialBodyConfig,
  name: string
): THREE.MeshBasicMaterial | THREE.MeshStandardMaterial {
  const isSun = name === 'sun';
  const isMoon = name === 'moon';
  // Clair de Lune activé pour les corps à lumières nocturnes (Terre) : sa face
  // nuit peut être partiellement éclairée par la Lune (réflecteur).
  const hasNightLights = Boolean(config.textures?.lights);
  const material = createSurfaceMaterial(
    isSun,
    config.textures?.surface ? undefined : config.fallbackColor,
    hasNightLights,
    hasNightLights,
    // Ombre d'éclipse par fragment : Terre (via clair de Lune) ET Lune (éclipse lunaire,
    // ombre de la Terre) — la seule autre paire occulteur/occulté assez rapprochée pour que
    // le proxy pleine-sphère se voie en gros plan. Cf. config/layerConfig.ts.
    hasNightLights || isMoon,
    // Atmosphère = même signal que la couche atmosphère plus bas (atmosphereColor ou
    // texture dédiée) : le catalogue reste la source unique de vérité, pas un test de nom.
    // Elle pilote la largeur du crépuscule sur la surface (cf. TERMINATOR_WRAP_ATMOSPHERE).
    Boolean(config.textures?.atmosphere) ||
      config.atmosphereColor !== undefined,
    // Couleur du ciel de ce corps : le bandeau crépusculaire en hérite (cf. layerConfig).
    config.atmosphereColor
  );
  // LA LUMINOSITÉ SUIT L'ALBÉDO PUBLIÉ (2026-10-07, `core/displayAlbedo.ts`) : la couleur du
  // matériau multiplie la texture. Le carreau d'imagerie streamée et le modèle drapé partagent ce
  // matériau, donc ce gain : un seul endroit, aucune couture de luminosité entre eux.
  // Une teinte unie suit la même règle (2026-12-26) quand un albédo est publié ; sinon son gain vaut 1. Pas la sphère
  // d'attente d'un modèle à couleur CUITE : le gain de son corps est celui de la cuisson, que porte le modèle seul.
  const bakedModel =
    !config.textures?.surface && config.model?.albedo !== undefined;
  if (!isSun && !bakedModel) material.color.multiplyScalar(displayGain(name));
  return material;
}

function createSurfaceLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const isSun = name === 'sun';
  const material = createSurfaceLayerMaterial(config, name);
  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'surface',
      config.model ? SHAPE_PROXY_SEGMENTS : undefined,
      layerFigure(config, name)
    ),
    material
  );
  mesh.name = `${name}_surface`;
  if (RENDER_SETTINGS.shadowMap.enabled && !isSun)
    configureShadows(mesh, true, true);
  // Une étoile rayonne ; toute autre surface peut cacher un halo (le Soleil derrière la
  // Lune, une étoile derrière une planète). Décidé sur `kind`, jamais sur le nom.
  if (config.kind === 'star') markGlowSource(mesh, GLOW_GAINS.star);
  else markGlowOccluder(mesh);
  return mesh;
}

function createCloudsLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'clouds',
      undefined,
      layerFigure(config, name)
    ),
    createCloudsMaterial()
  );
  mesh.name = `${name}_clouds`;
  if (RENDER_SETTINGS.shadowMap.enabled) configureShadows(mesh, false, true);
  return mesh;
}

/**
 * Rang de dessin des cartes de donnée posées sur la Terre. Les carreaux de nuages régionaux valent 1 + leur
 * niveau : à 4, l'ancien rang, ils recouvraient la carte de température dès l'approche.
 */
export const DATA_OVERLAY_ORDER = 40;

function createThermalLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'thermal',
      undefined,
      layerFigure(config, name)
    ),
    createThermalMaterial()
  );
  mesh.name = `${name}_thermal`;
  // AU-DESSUS de la surface (0), des nuages (0), de la pluie (2) et des carreaux de nuages régionaux
  // (1 + leur niveau). La température est une couche d'INFORMATION superposée qui doit rester lisible
  // quand active (sinon les nuages réels l'étouffent). Transparent, pas d'ombre.
  mesh.renderOrder = DATA_OVERLAY_ORDER;
  mesh.visible = false; // activée à la demande (toggle du panneau météo)
  return mesh;
}

function createPrecipLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'precip',
      undefined,
      layerFigure(config, name)
    ),
    createPrecipMaterial()
  );
  mesh.name = `${name}_precip`;
  // renderOrder au-dessus des nuages (0) : la pluie, transparente (depthWrite:false),
  // doit se composer PAR-DESSUS les nuages, sinon le tri des transparents peut la
  // rendre sous eux et la rendre invisible.
  mesh.renderOrder = 2;
  // Pas d'ombre : couche d'information transparente.
  return mesh;
}

function createAtmosphereLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const settings = SHADER_SETTINGS.atmosphere;
  const color = config.atmosphereColor ?? settings.defaultColor;
  // Le halo de Fresnel pour tous. Un corps qui déclare un modèle de diffusion (`skyScattering`)
  // le voit remplacé par un ciel calculé à l'approche (`skyLayer.ts`), jamais au démarrage.
  const material = new THREE.ShaderMaterial({
    vertexShader: AtmosphereShader.vertexShader,
    fragmentShader: AtmosphereShader.fragmentShader,
    uniforms: AtmosphereShader.createUniforms(color, settings),
    transparent: true,
    blending: THREE.AdditiveBlending,
    // BackSide : on ne voit que la face arrière de la sphère → un anneau de halo
    // au limbe. depthWrite off (couche additive), depthTest on pour être occulté
    // par les corps devant.
    side: THREE.BackSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'atmosphere',
      undefined,
      layerFigure(config, name)
    ),
    material
  );
  mesh.name = `${name}_atmosphere`;
  mesh.renderOrder = 2;
  return mesh;
}

function createLightsLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const settings = SHADER_SETTINGS.nightLights;
  const uniforms = NightLightsShader.createUniforms(settings);
  uniforms.sunPosition.value = new THREE.Vector3(0, 0, 0);

  const material = new THREE.ShaderMaterial({
    vertexShader: NightLightsShader.vertexShader,
    fragmentShader: NightLightsShader.fragmentShader,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    // depthTest ACTIVÉ : sans lui, les lumières de ville (AdditiveBlending) se
    // rendent par-dessus tout et « traversent » les corps qui passent devant la
    // Terre. Le test de profondeur les masque correctement derrière un occulteur ;
    // le léger sur-rayon (LAYER_RADIUS_SCALE.lights) + renderOrder les gardent
    // au-dessus de leur propre surface sans z-fighting.
    depthTest: true,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(
    createSphereGeometry(
      config.radius,
      'lights',
      undefined,
      layerFigure(config, name)
    ),
    material
  );
  mesh.name = `${name}_lights`;
  // Les villes rayonnent : c'est leur halo qui, arrondi par GlowPass, remplace les boîtes.
  markGlowSource(mesh, GLOW_GAINS.cityLights);
  mesh.renderOrder = 1;
  return mesh;
}

function createRingLayer(
  config: CelestialBodyConfig,
  name: string
): THREE.Mesh {
  const ring = config.ring!;
  const inner = config.radius * ring.innerRadius;
  const outer = config.radius * ring.outerRadius;

  const geometry = new THREE.RingGeometry(inner, outer, RING_SEGMENTS);
  correctRingUVs(geometry, inner, outer);

  const mesh = new THREE.Mesh(geometry, createRingMaterial());
  mesh.name = `${name}_ring`;
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function correctRingUVs(
  geometry: THREE.RingGeometry,
  innerRadius: number,
  outerRadius: number
): void {
  const pos = geometry.attributes['position'] as THREE.BufferAttribute;
  const uv = geometry.attributes['uv'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const dist = Math.sqrt(pos.getX(i) ** 2 + pos.getY(i) ** 2);
    const u = (dist - innerRadius) / (outerRadius - innerRadius);
    uv.setXY(i, u, uv.getY(i));
  }
}
