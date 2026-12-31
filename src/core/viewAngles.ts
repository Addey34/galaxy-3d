import * as THREE from 'three';

/**
 * Angles de caméra (convention `OrbitControls` / `Vector3.setFromSphericalCoords`) pour
 * regarder une cible DEPUIS une direction donnée : `direction` va de la cible vers l'endroit
 * où l'on veut placer la caméra.
 *
 * Sert aux pages d'éclipse de Lune. Une Lune éclipsée ne montre sa couleur que sur la face
 * tournée vers la Terre : c'est elle qui est face au Soleil, donc la seule qu'éclaire la
 * lumière réfractée par l'atmosphère terrestre (cf. `core/eclipse.ts`). Cadrée depuis
 * n'importe où ailleurs, la page s'ouvrait sur un disque noir — la nuit lunaire, pas l'ombre.
 */
export function viewAnglesFromDirection(direction: THREE.Vector3): {
  azimuthDeg: number;
  polarDeg: number;
} | null {
  if (direction.lengthSq() === 0) return null;
  const unit = direction.clone().normalize();
  return {
    // `setFromSphericalCoords` pose x = sinφ·sinθ et z = sinφ·cosθ : θ = atan2(x, z).
    azimuthDeg: THREE.MathUtils.radToDeg(Math.atan2(unit.x, unit.z)),
    // φ est mesuré depuis +Y, d'où l'arc cosinus de la composante verticale.
    polarDeg: THREE.MathUtils.radToDeg(
      Math.acos(THREE.MathUtils.clamp(unit.y, -1, 1))
    ),
  };
}

/**
 * Marge, en rayons du corps de référence, laissée entre la caméra et sa surface. Elle couvre
 * ses coques (atmosphère, nuages), un peu plus grandes que le globe.
 */
export const VIEW_FROM_CLEARANCE = 1.15;

/**
 * La distance à la cible quand on la regarde DEPUIS un autre corps : la distance courante,
 * sauf si elle placerait la caméra DANS ce corps (ligne 45.2, 2026-10-08).
 *
 * Défaut MESURÉ par la sonde d'éclipse : en Éducatif la Lune est à 2,24 unités de la Terre,
 * dont le rayon vaut 1, et la caméra cadrait la Lune à 2,0 : elle se trouvait à 0,24 du centre
 * de la Terre. Ce qu'on voyait alors dépendait des coques terrestres dessinées depuis
 * l'intérieur, et la garde de la Lune cuivrée lisait une fois sur plusieurs un disque gris
 * (rouge/bleu 1,36). Un observateur réel se tient à la SURFACE de la Terre, pas en son centre.
 *
 * `separation` est la distance de la cible au corps de référence, `referenceRadius` son rayon
 * à l'échelle affichée. Si la cible touche presque ce corps, on garde la distance courante.
 */
export function viewFromDistance(
  current: number,
  separation: number,
  referenceRadius: number
): number {
  const room = separation - referenceRadius * VIEW_FROM_CLEARANCE;
  if (!(room > 0)) return current;
  return Math.min(current, room);
}

/**
 * La direction d'où regarder une lune SANS que sa planète passe devant, ni que la caméra tombe dedans (2026-12-26).
 *
 * En Éducatif les planètes sont grossies et leurs lunes rapprochées : la vue d'arrivée, prise du côté du Soleil, mettait la caméra
 * DANS Jupiter plus d'une fois sur trois pour Amalthée (la planète disparaissait, vue de l'intérieur), et derrière Dinkinesh une
 * fois sur seize pour Selam (la lune choisie était cachée). La direction demandée est rendue telle quelle quand rien ne gêne ;
 * sinon on s'écarte de la planète juste assez pour voir le disque entier, en gardant un côté éclairé.
 *
 * `toPrimary` va de la lune à sa planète, `toSun` de la lune au Soleil ; `distance` est celle de la caméra à la lune, et les rayons
 * sont ceux de l'échelle affichée.
 */
export function clearOfPrimary(view: {
  direction: THREE.Vector3;
  toPrimary: THREE.Vector3;
  toSun: THREE.Vector3;
  distance: number;
  primaryRadius: number;
  radius: number;
}): THREE.Vector3 {
  const { distance, primaryRadius, radius } = view;
  const asked = view.direction.clone();
  const separation = view.toPrimary.length();
  if (!(separation > 0) || !(distance > 0)) return asked;
  const axis = view.toPrimary.clone().divideScalar(separation);

  // Le point de la visée le plus proche du centre de la planète : entre la lune et la caméra, ou la caméra elle-même.
  const direction = asked.clone().normalize();
  const along = separation * direction.dot(axis);
  if (along <= 0) return asked;
  const reach = Math.min(along, distance);
  const gap = Math.sqrt(separation ** 2 + reach ** 2 - 2 * reach * along);
  // Une planète qui passe devant cache dès qu'elle mord sur le disque ; derrière la caméra, il suffit de ne pas être dedans.
  const skin = primaryRadius * PRIMARY_SKIN;
  const needed = along < distance ? skin + radius : skin;
  // Le suivi (`outsidePrimary`) prend la suite à l'image d'après : ce qu'il écarterait l'est dès l'arrivée, sans à-coup.
  if (
    gap >= needed &&
    !outsidePrimary(
      direction.clone().multiplyScalar(distance),
      view.toPrimary,
      primaryRadius,
      radius
    )
  )
    return asked;

  // L'angle à garder avec la planète pour passer à `keep` de son centre.
  const keep = Math.min(skin + 1.2 * radius, PRIMARY_REACH * separation);
  const angle =
    distance ** 2 > separation ** 2 - keep ** 2
      ? Math.asin(keep / separation)
      : Math.acos(
          (separation ** 2 + distance ** 2 - keep ** 2) /
            (2 * separation * distance)
        );
  const sun = view.toSun.clone().normalize();
  const nearest = asideOf(direction, axis, angle);
  return nearest.dot(sun) >= 0.4 ? nearest : asideOf(sun, axis, angle);
}

/**
 * La distance d'où regarder un engin pour voir AUSSI l'astre dont il fait le tour, `separation` étant leur écart (2026-12-31). Le demi-champ
 * d'Explo (55 degrés en tout) couvre 0,52 fois cette distance : à deux fois et demie, l'astre tient dans l'image où qu'il soit autour.
 * Avant, la caméra arrivait à 34 millions de kilomètres de tout engin, et l'orbite de Juno comme celle de LRO n'y étaient qu'un point.
 */
export const ORBIT_VIEW_SEPARATIONS = 2.5;

/** Les coques d'une planète (atmosphère, nuages) dépassent un peu de son globe, et cachent les étoiles du côté de la nuit. */
const PRIMARY_SKIN = 1.05;
/** Une lune posée sur sa planète grossie ne laisse pas plus que cette part de leur distance. */
const PRIMARY_REACH = 0.98;
/** Recul, en rayons de la planète, sur lequel la vue passe de « à la surface » à « la lune entière au-dessus de l'horizon ». */
const HORIZON_RAMP = 0.15;

/** La direction à `angle` de `axis`, du côté de `from`. */
function asideOf(
  from: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number
): THREE.Vector3 {
  const side = from.clone().addScaledVector(axis, -from.dot(axis));
  if (side.lengthSq() < 1e-9)
    side.crossVectors(axis, new THREE.Vector3(0, 1, 0));
  if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
  return side
    .normalize()
    .multiplyScalar(Math.sin(angle))
    .addScaledVector(axis, Math.cos(angle));
}

/**
 * Une planète est SOLIDE pour la caméra qui suit sa lune (2026-12-26) : la direction (unitaire) qui la contourne, ou `null` si rien
 * ne gêne. Appelée à chaque image, alors que `clearOfPrimary` ne sert qu'à l'arrivée : temps accéléré, la Terre traversait la caméra
 * un dixième du mois, et Saturne plus du tiers de chaque tour de Mimas.
 *
 * La réponse est CONTINUE avec la place de la planète comme avec le zoom, sinon la vue sauterait. Au plus près de la planète, l'angle
 * laisse la caméra à la surface ; un peu plus loin, où l'horizon mordrait sur la lune, il grandit jusqu'à montrer son disque entier ;
 * une fois la caméra passée derrière la planète il s'efface : une lune qui se cache est alors un vrai spectacle, pas un défaut.
 */
export function outsidePrimary(
  offset: THREE.Vector3,
  toPrimary: THREE.Vector3,
  primaryRadius: number,
  radius: number
): THREE.Vector3 | null {
  const distance = offset.length();
  const separation = toPrimary.length();
  const reach = PRIMARY_REACH * separation;
  const keep = Math.min(primaryRadius * PRIMARY_SKIN, reach);
  if (
    !(keep > 0) ||
    distance <= separation - keep ||
    distance >= separation + 2 * keep
  )
    return null;
  const touching = Math.acos(
    Math.min(
      1,
      (separation ** 2 + distance ** 2 - keep ** 2) /
        (2 * separation * distance)
    )
  );
  const whole = Math.min(primaryRadius * PRIMARY_SKIN + radius, reach);
  const horizon = Math.sqrt(separation ** 2 - whole ** 2);
  const unit = (x: number): number => Math.min(1, Math.max(0, x));
  const share =
    unit((distance - horizon) / (HORIZON_RAMP * primaryRadius)) *
    unit((separation + 2 * keep - distance) / keep);
  const angle =
    touching + share * Math.max(0, Math.asin(whole / separation) - touching);
  // La marge évite de reprendre à l'infini une vue déjà posée sur la limite.
  const facing = offset.dot(toPrimary) / (separation * distance);
  if (facing <= Math.cos(angle) + 1e-9) return null;
  return asideOf(
    offset.clone().divideScalar(distance),
    toPrimary.clone().divideScalar(separation),
    angle
  );
}

/**
 * Élévation du profil au-dessus de l'écliptique, côté nord, en degrés (lot 58).
 *
 * MESURÉE à l'image sur la visite des saisons (vrai GPU, 2026-10-18) : à 0°, dans le plan même
 * de l'écliptique, les deux pôles tombent sur le bord du disque, et la légende « le pôle nord
 * reste éclairé tout le jour » ne se voit pas. En s'élevant dans le plan perpendiculaire au
 * Soleil, la limite du jour et de la nuit reste une droite verticale (ce plan contient la
 * direction de la caméra), et la calotte nord entre dans le disque.
 */
export const PROFILE_ELEVATION_DEG = 25;

/**
 * La direction d'où regarder une cible de PROFIL par rapport à un corps de référence (lot 58) :
 * à angle droit de la direction de ce corps, élevée de `PROFILE_ELEVATION_DEG` au-dessus du plan
 * horizontal de la scène, qui est l'écliptique (`core/frames.ts`). `toReference` va de la cible
 * vers ce corps.
 *
 * C'est la figure 3 de la fiche « Une année sur la Terre » de l'ESA (PR45) : la Terre vue de
 * côté, le Soleil d'un côté, la limite du jour et de la nuit VERTICALE au milieu du disque, et
 * l'axe penché vers le Soleil ou à l'opposé selon la saison. Vue depuis le Soleil, la même Terre
 * est un disque plein éclairé dont le terminateur se perd au bord.
 *
 * Le sens est fixé par `toReference × (0, 1, 0)`. La caméra regardant la cible avec +Y pour
 * haut, sa droite est alors la composante horizontale de `toReference` : le corps de référence
 * est TOUJOURS à droite, et une visite qui saute de saison en saison garde le même cadrage.
 * `null` si le corps est à la verticale de la cible (aucun profil défini).
 */
export function profileDirection(
  toReference: THREE.Vector3
): THREE.Vector3 | null {
  const side = new THREE.Vector3().crossVectors(
    toReference,
    new THREE.Vector3(0, 1, 0)
  );
  if (side.lengthSq() < 1e-12 * Math.max(toReference.lengthSq(), 1e-300))
    return null;
  const elevation = THREE.MathUtils.degToRad(PROFILE_ELEVATION_DEG);
  return side
    .normalize()
    .multiplyScalar(Math.cos(elevation))
    .add(new THREE.Vector3(0, Math.sin(elevation), 0));
}
