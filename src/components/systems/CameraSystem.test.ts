import { Group as TweenGroup } from '@tweenjs/tween.js';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CameraSystem } from './CameraSystem';

function bodyAt(x: number): {
  group: THREE.Group;
  cameraDistance: { educ: number; explo: number };
} {
  const group = new THREE.Group();
  group.position.set(x, 0, 0);
  group.userData['radius'] = 1;
  return {
    group,
    cameraDistance: { educ: 5, explo: 0.01 },
  };
}

describe('CameraSystem target flights', () => {
  it('replaces an active flight instead of stacking competing tweens', () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera();
    cameraSystem.camera.position.set(0, 10, 10);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', {
      earth: bodyAt(35),
      mars: bodyAt(53),
    });

    cameraSystem.setTarget('earth');
    expect(cameraSystem.tweenGroup.getAll()).toHaveLength(2);

    cameraSystem.setTarget('mars');
    expect(cameraSystem.targetName).toBe('mars');
    expect(cameraSystem.tweenGroup.getAll()).toHaveLength(2);
  });
  // L'exposition n'est plus adaptée ici (ligne 45.7) : elle reste celle de l'utilisateur, et
  // l'adaptation au corps suivi passe par l'éclairage (`AnimationSystem.test.ts`).
  it('adapts the FOV for a distant true-scale target and leaves the exposure alone', () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(0, 10, 10);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();

    Reflect.set(cameraSystem, '_scaleMode', 'explo');
    Reflect.set(cameraSystem, 'celestialBodies', {
      neptune: bodyAt(1050),
    });

    cameraSystem.setTarget('neptune');

    expect(cameraSystem.camera.fov).toBe(55);
    expect(cameraSystem.renderer.toneMappingExposure).toBe(1);
  });

  it('recule à la vue d’ensemble devant une cible sans place, au lieu de se poser dans le Soleil', () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(0, 10, 10);
    const controls = {
      target: new THREE.Vector3(),
      enabled: true,
      maxDistance: 0,
      update: () => {},
    };
    cameraSystem.controls = controls as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    let nowhere = true;
    const probe = {
      ...bodyAt(0),
      cameraDistance: { educ: 8, explo: 8 },
      isNowhere: () => nowhere,
    };
    Reflect.set(cameraSystem, 'celestialBodies', { probe });
    const distance = (): number =>
      (Reflect.get(cameraSystem, 'cameraOffset') as THREE.Vector3).length();

    cameraSystem.setTarget('probe');
    expect(distance()).toBeGreaterThan(200);
    // La borne de zoom suit, sinon elle ramènerait la caméra.
    expect(controls.maxDistance).toBeGreaterThanOrEqual(distance());

    nowhere = false;
    cameraSystem.setTarget('probe');
    expect(distance()).toBeLessThan(20);
  });

  it('lit la position du corps suivi À L’INSTANT, pas celle du clic', () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(0, 10, 10);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    const ceres = bodyAt(58);
    Reflect.set(cameraSystem, 'celestialBodies', { ceres });
    const out = new THREE.Vector3();
    expect(cameraSystem.getTargetWorldPosition(out)).toBe(false);

    cameraSystem.setTarget('ceres');
    // Le morph Éduc → Explo déplace le corps APRÈS le clic (√2,77 × 35 → 2,77 × 35).
    ceres.group.position.x = 97;
    expect(cameraSystem.getTargetWorldPosition(out)).toBe(true);
    expect(out.x).toBe(97);
  });

  it('keeps the current camera framing during a scale-mode transition', () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(7, 11, 13);
    cameraSystem.controls = {
      target: new THREE.Vector3(2, 3, 5),
      enabled: true,
      minDistance: 0,
      maxDistance: 100,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, '_scaleMode', 'educ');
    Reflect.set(cameraSystem, 'currentTarget', {
      name: 'earth',
      group: bodyAt(35).group,
      distance: 5,
    });

    const position = cameraSystem.camera.position.clone();
    const target = cameraSystem.controls.target.clone();
    cameraSystem.transitionScaleMode('explo');

    expect(cameraSystem.camera.position.equals(position)).toBe(true);
    expect(cameraSystem.controls.target.equals(target)).toBe(true);
    expect(cameraSystem.camera.fov).toBe(65);
    expect(cameraSystem.targetName).toBe('earth');
    const targetBody = (
      Reflect.get(cameraSystem, 'currentTarget') as { group: THREE.Group }
    ).group;
    targetBody.position.x = 40;
    cameraSystem.update(0);
    expect(cameraSystem.controls.target.x).toBeCloseTo(40);
    expect(cameraSystem.camera.position.x).toBeCloseTo(45);
    expect(cameraSystem.tweenGroup.getAll()).toHaveLength(0);
  });

  /** Un monde suivi dont le rayon affiché glisse d'une échelle à l'autre, caméra à `radii` de lui. */
  function morphing(from: 'educ' | 'explo', radii: number) {
    const sizes = { educ: 2, explo: 0.004 };
    const body = bodyAt(35);
    let rendered = sizes[from];
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(55);
    cameraSystem.camera.position.set(35 + radii * rendered, 0, 0);
    // Les vraies bornes d'OrbitControls : c'est elles qui repoussaient la caméra.
    const controls = {
      target: new THREE.Vector3(35, 0, 0),
      enabled: true,
      minDistance: 0,
      maxDistance: 1e6,
      update: () => {
        const offset = cameraSystem.camera.position
          .clone()
          .sub(controls.target);
        cameraSystem.camera.position
          .copy(controls.target)
          .add(offset.clampLength(controls.minDistance, controls.maxDistance));
      },
    };
    cameraSystem.controls = controls as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, '_scaleMode', from);
    Reflect.set(cameraSystem, 'celestialBodies', {
      mars: {
        group: body.group,
        cameraDistance: { educ: 8, explo: 0.016 },
        renderedRadius: () => rendered,
        getFrameRadius: (mode: 'educ' | 'explo') => sizes[mode],
      },
    });
    Reflect.set(cameraSystem, 'currentTarget', {
      name: 'mars',
      group: body.group,
      distance: 0,
    });
    const to = from === 'educ' ? 'explo' : 'educ';
    return {
      cameraSystem,
      /** Joue le glissement, et rend la distance en rayons à chaque image. */
      play(steps = 10): number[] {
        cameraSystem.transitionScaleMode(to);
        const seen: number[] = [];
        for (let i = 1; i <= steps; i++) {
          rendered = sizes[from] + ((sizes[to] - sizes[from]) * i) / steps;
          body.group.position.x = 35 + i;
          cameraSystem.update(0);
          seen.push(
            cameraSystem.camera.position.distanceTo(body.group.position) /
              rendered
          );
        }
        return seen;
      },
    };
  }

  it.each(['educ', 'explo'] as const)(
    'garde la taille du monde suivi à l’écran en quittant %s, à chaque image',
    (from) => {
      for (const radii of [1.3, 4, 40])
        for (const seen of morphing(from, radii).play())
          expect(seen, `${radii} rayons`).toBeCloseTo(radii, 6);
      // Sans mouvement (réglage « réduire les animations »), le glissement tient en une image.
      expect(morphing(from, 4).play(1)[0]).toBeCloseTo(4, 6);
    }
  );

  it('finit au cadrage d’arrivée quand le changement de mode interrompt un vol encore loin', () => {
    const { cameraSystem, play } = morphing('explo', 5_000);
    Reflect.set(cameraSystem, 'isAnimating', true);
    const seen = play();
    // 8 unités pour un rayon de 2 : quatre rayons, et on s'en approche sans à-coup.
    expect(seen.at(-1)).toBeCloseTo(4, 6);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
  });

  it('garde un zoom fait pendant le changement de mode', () => {
    const { cameraSystem, play } = morphing('explo', 4);
    let frame = 0;
    const update = cameraSystem.controls.update.bind(cameraSystem.controls);
    cameraSystem.controls.update = (delta) => {
      if (++frame === 5) {
        const { position } = cameraSystem.camera;
        position.sub(cameraSystem.controls.target).multiplyScalar(2);
        position.add(cameraSystem.controls.target);
        cameraSystem.controls.maxDistance = 1e6;
      }
      return update(delta);
    };
    expect(play().at(-1)).toBeCloseTo(8, 6);
  });
});
it('clamps optical FOV in Educational mode too', () => {
  const cameraSystem = new CameraSystem();
  cameraSystem.camera = new THREE.PerspectiveCamera(55);

  cameraSystem.setOpticalFov(1);
  expect(cameraSystem.opticalFov).toBe(8);
  expect(cameraSystem.camera.fov).toBe(8);

  cameraSystem.setOpticalFov(90);
  expect(cameraSystem.opticalFov).toBe(55);
  expect(cameraSystem.camera.fov).toBe(55);
});

/**
 * APPROCHER UN ASTÉROÏDE DE 500 M EN EXPLO. Le plancher de zoom valait 85 km (350 rayons de
 * Bennu) et le near 4 km : les modèles de forme n'étaient qu'un point. Ce qui doit tenir, et
 * qui casserait en silence : on peut descendre à 1,15 rayon, et à cette distance le near reste
 * DEVANT la surface — sinon le corps est coupé sans la moindre erreur.
 */
describe('Explo : approche des corps sous-kilométriques', () => {
  const AU = 35;
  const KM = AU / 149_597_870.7;

  /**
   * `meanKm` = rayon moyen du catalogue, `extentRatio` = débordement mesuré sur le maillage.
   * Les DEUX doivent différer ici : sinon le test ne distingue pas lequel des deux la caméra
   * lit, et une régression qui revient au rayon moyen passerait inaperçue.
   */
  function followAt(
    meanKm: number,
    extentRatio: number,
    distanceRadii: number
  ) {
    const mean = meanKm * KM;
    const r = mean * extentRatio;
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    const body = new THREE.Group();
    body.position.set(1.13 * AU, 0, 0);
    body.userData['radius'] = mean;
    cameraSystem.controls = {
      target: body.position.clone(),
      minDistance: 0,
      maxDistance: 1,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    Reflect.set(cameraSystem, '_scaleMode', 'explo');
    // Le corps expose son rayon de DÉGAGEMENT comme en production : c'est lui que la caméra
    // doit lire, pas `userData.radius` (le rayon moyen, celui qui la laissait entrer dans le
    // maillage d'Éros ou d'Ida).
    Reflect.set(cameraSystem, 'celestialBodies', {
      x: {
        group: body,
        getFrameRadius: () => mean,
        getClearanceRadius: () => r,
      },
    });
    Reflect.set(cameraSystem, 'currentTarget', {
      name: 'x',
      group: body,
      distance: 0,
    });
    (
      cameraSystem as unknown as { _applyTargetZoomBounds(r: number): void }
    )._applyTargetZoomBounds(r);
    cameraSystem.camera.position
      .copy(body.position)
      .add(new THREE.Vector3(0, 0, r * distanceRadii));
    (
      cameraSystem as unknown as { _updateClipPlanes(): void }
    )._updateClipPlanes();
    return { cameraSystem, r };
  }

  // Rayon moyen du catalogue ET débordement mesuré sur le fichier livré : approcher « à 1,15
  // rayon MOYEN » mettait l'objectif dans le maillage d'Éros ou d'Ida, qui dépassent le double.
  it.each([
    ['Itokawa', 0.165, 1.93],
    ['Bennu', 0.242, 1.18],
    ['Ryugu', 0.448, 1.18],
  ] as const)(
    '%s : zoom jusqu’à la surface, sans la couper',
    (_name, meanKm, ratio) => {
      const { cameraSystem, r } = followAt(meanKm, ratio, 1.15);
      expect(cameraSystem.controls.minDistance).toBeLessThanOrEqual(r * 1.1501);
      // Au plus près, la surface la plus proche est à 0,15 rayon : le near doit être devant.
      expect(cameraSystem.camera.near).toBeLessThan(r * 0.15);
    }
  );

  it('ne change rien pour une planète : le plancher relatif n’y mord jamais', () => {
    // La Terre au plus près : near = (d − r) / 2, exactement l'ancien calcul.
    const { cameraSystem, r } = followAt(6371, 1, 1.15);
    expect(cameraSystem.camera.near).toBeCloseTo(r * 0.075, 12);
  });

  it('reste devant la coque des nuages quand la caméra est au-dessus (GAL-EARTH-ATMOSPHERE-002)', () => {
    // La Terre à 11,2 km de la sphère, coque à 10 km : le near du sol (moitié de l'altitude) passait
    // DERRIÈRE la coque, à 1,2 km devant la caméra, et les nuages disparaissaient sous ~20 km.
    const { cameraSystem, r } = followAt(6371, 1, 1 + 11.2 / 6371);
    const shell = r * (1 + 10 / 6371);
    const groundNear = cameraSystem.camera.near;
    const bodies = Reflect.get(cameraSystem, 'celestialBodies') as Record<
      string,
      Record<string, unknown>
    >;
    bodies['x']!['getNearShellRadius'] = () => shell;
    (
      cameraSystem as unknown as { _updateClipPlanes(): void }
    )._updateClipPlanes();
    const gap = r * (1 + 11.2 / 6371) - shell;
    expect(groundNear).toBeGreaterThan(gap);
    expect(cameraSystem.camera.near).toBeLessThan(gap);
    // Sans coque visible, l'ancienne règle, à l'identique.
    bodies['x']!['getNearShellRadius'] = () => null;
    (
      cameraSystem as unknown as { _updateClipPlanes(): void }
    )._updateClipPlanes();
    expect(cameraSystem.camera.near).toBe(groundNear);
  });
});

/**
 * Le CÂBLAGE, pas seulement le calcul : `setTarget` doit borner le zoom sur le rayon de
 * DÉGAGEMENT du corps. Passer le rayon moyen laisse la caméra entrer dans un corps irrégulier,
 * et aucun test de géométrie ne le verrait — c'est ici que ça se joue.
 */
it('borne le zoom sur le rayon de dégagement, pas sur le rayon moyen', () => {
  const cameraSystem = new CameraSystem();
  cameraSystem.camera = new THREE.PerspectiveCamera(65);
  cameraSystem.camera.position.set(0, 0, 10);
  cameraSystem.controls = {
    target: new THREE.Vector3(),
    enabled: true,
    minDistance: 0,
    maxDistance: 1000,
    update: () => {},
  } as unknown as CameraSystem['controls'];
  cameraSystem.renderer = {
    toneMappingExposure: 1,
    xr: { isPresenting: false },
  } as unknown as CameraSystem['renderer'];
  cameraSystem.tweenGroup = new TweenGroup();
  Reflect.set(cameraSystem, '_scaleMode', 'explo');
  const body = bodyAt(35);
  const mean = 0.001;
  const clearance = mean * 2.1; // Éros : son maillage déborde du double de son rayon moyen.
  Reflect.set(cameraSystem, 'celestialBodies', {
    eros: {
      ...body,
      getFrameRadius: () => mean,
      getClearanceRadius: () => clearance,
    },
  });

  cameraSystem.setTarget('eros');

  expect(cameraSystem.controls.minDistance).toBeCloseTo(clearance * 1.15, 9);
});

describe('CameraSystem.whenSettled (ligne 45.2)', () => {
  function flyingSystem(): CameraSystem {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(0, 10, 10);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      minDistance: 0,
      maxDistance: 1000,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', {
      earth: bodyAt(35),
      mars: bodyAt(53),
    });
    return cameraSystem;
  }
  const finishFlights = (cameraSystem: CameraSystem): void => {
    cameraSystem.tweenGroup.update(performance.now() + 60_000);
  };

  it('agit tout de suite quand aucun vol ne peut réécrire la caméra', () => {
    const cameraSystem = flyingSystem();
    let calls = 0;
    cameraSystem.whenSettled(() => calls++);
    expect(calls).toBe(1);
  });

  it('attend la fin RÉELLE du vol, quel que soit le temps écoulé, et la pose posée tient', () => {
    const cameraSystem = flyingSystem();
    cameraSystem.setTarget('earth');
    const pose = new THREE.Vector3(35, 0, 3);
    let calls = 0;
    cameraSystem.whenSettled(() => {
      calls++;
      cameraSystem.camera.position.copy(pose);
    });
    // Une image figée de plusieurs secondes ne suffit pas : seul l'achèvement du vol compte.
    expect(calls).toBe(0);
    finishFlights(cameraSystem);
    expect(calls).toBe(1);
    expect(cameraSystem.isFlying).toBe(false);
    finishFlights(cameraSystem);
    expect(cameraSystem.camera.position.distanceTo(pose)).toBe(0);
  });

  it('un vol remplacé ne libère rien : l’action attend la fin du suivant', () => {
    const cameraSystem = flyingSystem();
    cameraSystem.setTarget('earth');
    let calls = 0;
    cameraSystem.whenSettled(() => calls++);
    cameraSystem.setTarget('mars');
    expect(calls).toBe(0);
    finishFlights(cameraSystem);
    expect(calls).toBe(1);
  });

  it('un vol annulé par un changement de mode libère l’action', () => {
    const cameraSystem = flyingSystem();
    cameraSystem.setTarget('earth');
    let calls = 0;
    cameraSystem.whenSettled(() => calls++);
    cameraSystem.transitionScaleMode('explo');
    expect(calls).toBe(1);
  });
});

describe('CameraSystem.realignAfterPositionJump (ligne 45.9)', () => {
  function following(body: { group: THREE.Group }): CameraSystem {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', { ceres: body });
    cameraSystem.setTarget('ceres');
    cameraSystem.tweenGroup.update(performance.now() + 60_000); // arrivée
    return cameraSystem;
  }
  /** Angle Soleil-corps-caméra : 0° = face éclairée pleine, 180° = face nuit. */
  const phaseDeg = (cameraSystem: CameraSystem, body: THREE.Group): number => {
    const toCamera = cameraSystem.camera.position.clone().sub(body.position);
    const toSun = body.position.clone().negate();
    return THREE.MathUtils.radToDeg(toCamera.angleTo(toSun));
  };

  it('garde la face vue quand le corps saute le long de son orbite', () => {
    const body = bodyAt(58);
    const cameraSystem = following(body);
    const before = phaseDeg(cameraSystem, body.group);
    expect(before).toBeLessThan(60);

    // Le saut : le corps passe de l'axe +X à −86° (le démarrage par lien mesuré). Ordre réel
    // d'une image : `OrbitalMechanics.update` (positions, puis le signal), PUIS le suivi.
    const jump = (target: THREE.Group): void => {
      const angle = THREE.MathUtils.degToRad(-86);
      target.position.set(93 * Math.cos(angle), 0, 93 * Math.sin(angle));
    };
    jump(body.group);
    cameraSystem.realignAfterPositionJump();
    cameraSystem.update(0);
    expect(phaseDeg(cameraSystem, body.group)).toBeCloseTo(before, 6);
    expect(cameraSystem.controls.target.distanceTo(body.group.position)).toBe(
      0
    );

    // Témoin : sans le signal, le suivi seul translate, et la face nuit arrive (113°).
    const witness = bodyAt(58);
    const unaligned = following(witness);
    jump(witness.group);
    unaligned.update(0);
    expect(phaseDeg(unaligned, witness.group)).toBeGreaterThan(90);
  });

  it('arrive du côté éclairé d’un anneau dense, au-dessus comme au-dessous', () => {
    for (const side of [1, -1]) {
      const normal = new THREE.Vector3(0.2, 0.95 * side, 0.1).normalize();
      const body = {
        ...bodyAt(58),
        getLitRingNormal: () => normal,
      } as ReturnType<typeof bodyAt>;
      const cameraSystem = following(body);
      const toCamera = cameraSystem.camera.position
        .clone()
        .sub(body.group.position);
      expect(toCamera.dot(normal), `côté ${side}`).toBeGreaterThan(0);
      expect(phaseDeg(cameraSystem, body.group)).toBeLessThan(60);
    }
    // Témoin : sans anneau, l'arrivée reste au-dessus du plan de l'écliptique.
    const plain = bodyAt(58);
    expect(following(plain).camera.position.y).toBeGreaterThan(0);
  });

  it('retrouve la face éclairée des anneaux après un saut, sauf si on regardait l’autre', () => {
    const pole = new THREE.Vector3(0.45, 0.89, 0).normalize();
    /** Hauteur de la caméra au-dessus de la face éclairée, en sinus. */
    const litHeight = (cameraSystem: CameraSystem, body: THREE.Group) => {
      const side = Math.sign(-body.position.dot(pole));
      return (
        cameraSystem.camera.position
          .clone()
          .sub(body.position)
          .normalize()
          .dot(pole) * side
      );
    };
    const saturn = () => {
      const body = bodyAt(58);
      return Object.assign(body, {
        getLitRingNormal: () =>
          pole
            .clone()
            .multiplyScalar(Math.sign(-body.group.position.dot(pole))),
      });
    };
    for (let degrees = 10; degrees < 360; degrees += 10) {
      if (degrees === 90 || degrees === 270) continue; // équinoxe : pas de face éclairée
      const body = saturn();
      const cameraSystem = following(body);
      expect(litHeight(cameraSystem, body.group)).toBeGreaterThan(0.1);
      const angle = THREE.MathUtils.degToRad(degrees);
      body.group.position.set(93 * Math.cos(angle), 0, 93 * Math.sin(angle));
      cameraSystem.realignAfterPositionJump();
      expect(
        litHeight(cameraSystem, body.group),
        `saut de ${degrees}°`
      ).toBeGreaterThan(0.1);
      expect(phaseDeg(cameraSystem, body.group)).toBeLessThan(60);
      // Que les positions arrivent avant ou après la caméra, la vue est la même.
      const settled = following(body);
      expect(
        cameraSystem.camera.position.distanceTo(settled.camera.position),
        `vue après un saut de ${degrees}°`
      ).toBeLessThan(1e-4);
    }
    // La caméra posée exprès du côté sombre y reste.
    const body = saturn();
    const cameraSystem = following(body);
    const side = Math.sign(-body.group.position.dot(pole));
    cameraSystem.camera.position
      .copy(body.group.position)
      .addScaledVector(pole, -6 * side);
    body.group.position.set(58 * Math.cos(0.2), 0, 58 * Math.sin(0.2));
    cameraSystem.realignAfterPositionJump();
    expect(litHeight(cameraSystem, body.group)).toBeLessThan(-0.5);
  });

  it('relance l’approche si le saut tombe pendant le vol', () => {
    const body = bodyAt(58);
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.camera.position.set(0, 160, 220);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', { ceres: body });
    cameraSystem.setTarget('ceres');
    body.group.position.set(0, 0, -93);
    cameraSystem.realignAfterPositionJump();
    cameraSystem.tweenGroup.update(performance.now() + 60_000);
    expect(phaseDeg(cameraSystem, body.group)).toBeLessThan(60);
  });
});

describe('CameraSystem : une lune choisie n’arrive pas cachée par sa planète', () => {
  it('écarte la caméra de la planète, au vol comme après un saut de date', () => {
    const planet = {
      ...bodyAt(182),
      getFrameRadius: () => 4,
    };
    const moon = {
      ...bodyAt(-4.2),
      cameraDistance: { educ: 0.5, explo: 0.01 },
      getFrameRadius: () => 0.06,
    };
    moon.group.userData['radius'] = 0.06;
    // Comme dans la scène : la lune est dans le groupe d'orbite de sa planète.
    planet.group.add(new THREE.Group().add(moon.group));
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', { planet, moon });

    const fromPlanet = (): number =>
      cameraSystem.camera.position.distanceTo(planet.group.position);
    // Entre le Soleil et sa planète, la lune se voit du côté du Soleil, planète derrière : rien à corriger.
    cameraSystem.setTarget('moon');
    cameraSystem.tweenGroup.update(performance.now() + 60_000);
    expect(fromPlanet()).toBeGreaterThan(4);

    // Le saut l'amène de l'autre côté : la même vue tomberait dans la planète.
    planet.group.position.set(0, 0, 182);
    moon.group.position.set(0, 0, 4.2);
    cameraSystem.realignAfterPositionJump();
    expect(fromPlanet()).toBeGreaterThan(4);

    cameraSystem.setTarget('moon');
    cameraSystem.tweenGroup.update(performance.now() + 120_000);
    expect(fromPlanet()).toBeGreaterThan(4);
    const moonAt = moon.group.getWorldPosition(new THREE.Vector3());
    expect(cameraSystem.camera.position.distanceTo(moonAt)).toBeCloseTo(0.5, 6);
  });
});

describe('CameraSystem : une planète ne traverse pas la caméra qui suit sa lune', () => {
  const setup = () => {
    const planet = { ...bodyAt(182), getFrameRadius: () => 1 };
    const moon = {
      ...bodyAt(0),
      cameraDistance: { educ: 2, explo: 0.01 },
      getFrameRadius: () => 0.27,
    };
    moon.group.userData['radius'] = 0.27;
    planet.group.add(moon.group);
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera(65);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    cameraSystem.renderer = {
      toneMappingExposure: 1,
      xr: { isPresenting: false },
    } as unknown as CameraSystem['renderer'];
    cameraSystem.tweenGroup = new TweenGroup();
    Reflect.set(cameraSystem, 'celestialBodies', { planet, moon });
    const place = (angle: number): void => {
      moon.group.position
        .set(Math.cos(angle), 0, Math.sin(angle))
        .multiplyScalar(2.24);
    };
    place(Math.PI);
    cameraSystem.setTarget('moon');
    cameraSystem.tweenGroup.update(performance.now() + 60_000);
    const offset = (): THREE.Vector3 =>
      cameraSystem.camera.position
        .clone()
        .sub(moon.group.getWorldPosition(new THREE.Vector3()));
    const turn = (from: number, to: number, step: number): number => {
      let closest = Infinity;
      for (let a = from; a < to; a += step) {
        place(a);
        cameraSystem.update(1 / 60);
        closest = Math.min(
          closest,
          cameraSystem.camera.position.distanceTo(planet.group.position)
        );
      }
      return closest;
    };
    cameraSystem.update(1 / 60);
    return { cameraSystem, moon, offset, turn, place };
  };

  it('la contourne pendant un tour entier, puis rend la vue demandée', () => {
    const { offset, turn } = setup();
    const asked = offset();
    expect(asked.length()).toBeCloseTo(2, 6);
    // Un tour en dix secondes : la planète passait à travers la caméra.
    expect(turn(Math.PI, 3 * Math.PI, 0.01)).toBeGreaterThan(1);
    expect(offset().distanceTo(asked)).toBeLessThan(1e-6);
  });

  it('un geste pendant le passage devient la vue demandée ; un zoom, non', () => {
    const { cameraSystem, moon, offset, turn, place } = setup();
    const asked = offset();
    // On s'arrête quand la planète gêne.
    let angle = Math.PI;
    while (offset().angleTo(asked) < 0.1 && angle < 3 * Math.PI) {
      turn(angle, angle + 0.005, 0.01);
      angle += 0.01;
    }
    expect(offset().angleTo(asked)).toBeGreaterThan(0.1);
    const at = moon.group.getWorldPosition(new THREE.Vector3());
    // Recul à la molette : la direction demandée reste celle d'avant.
    const back = offset().setLength(1.9);
    cameraSystem.camera.position.copy(at).add(back);
    turn(angle, 3 * Math.PI, 0.01);
    expect(offset().angleTo(asked)).toBeLessThan(1e-6);
    expect(offset().length()).toBeCloseTo(1.9, 6);
    // Glisser : la nouvelle direction est gardée.
    place(angle);
    cameraSystem.update(1 / 60);
    cameraSystem.update(1 / 60);
    const dragged = new THREE.Vector3(0, 1.9, 0);
    cameraSystem.camera.position
      .copy(moon.group.getWorldPosition(at))
      .add(dragged);
    cameraSystem.update(1 / 60);
    turn(angle, angle + 2 * Math.PI, 0.01);
    expect(offset().distanceTo(dragged)).toBeLessThan(1e-6);
  });

  it('ne se bat pas contre une planète qui tourne trop vite', () => {
    const { offset, turn } = setup();
    const asked = offset();
    turn(Math.PI, 5 * Math.PI, 0.3);
    expect(offset().distanceTo(asked)).toBeLessThan(1e-6);
  });
});

describe('CameraSystem.viewFromBody : la référence peut être une sonde (GAL-TOUR-004)', () => {
  /**
   * Une sonde n'est pas dans `celestialBodies` mais dans les cibles externes. La visite de la
   * rencontre de Pluton demande « Pluton vu depuis New Horizons » : sans cette résolution, la
   * pose ne faisait rien, en silence, et la caméra restait où le vol l'avait laissée.
   */
  const setup = () => {
    const cameraSystem = new CameraSystem();
    cameraSystem.camera = new THREE.PerspectiveCamera();
    cameraSystem.camera.position.set(0, 0, 5);
    cameraSystem.controls = {
      target: new THREE.Vector3(),
      enabled: true,
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
      minDistance: 0,
      maxDistance: 1e9,
      getDistance: () => 3,
      update: () => {},
    } as unknown as CameraSystem['controls'];
    Reflect.set(cameraSystem, 'celestialBodies', { pluto: bodyAt(0) });
    const probe = new THREE.Group();
    probe.position.set(10, 0, 0);
    probe.userData['radius'] = 0.5;
    cameraSystem.registerTargets({ 'new-horizons': { group: probe } });
    return cameraSystem;
  };

  it('pose la caméra du côté de la sonde, à la distance courante', () => {
    const cameraSystem = setup();
    cameraSystem.viewFromBody('new-horizons');
    const position = cameraSystem.camera.position;
    expect(position.length()).toBeCloseTo(3, 6);
    expect(position.x / position.length()).toBeCloseTo(1, 6);
  });

  it('ne fait rien pour une référence inconnue', () => {
    const cameraSystem = setup();
    cameraSystem.viewFromBody('inconnue');
    expect(cameraSystem.camera.position.toArray()).toEqual([0, 0, 5]);
  });

  it('viewBesideBody accepte aussi une sonde : la caméra passe à angle droit de sa direction', () => {
    const cameraSystem = setup();
    cameraSystem.viewBesideBody('new-horizons');
    const position = cameraSystem.camera.position;
    expect(position.length()).toBeCloseTo(3, 6);
    // De profil : la caméra n'est plus du côté de la sonde (x) et a bougé de sa pose d'origine.
    expect(Math.abs(position.x / position.length())).toBeLessThan(0.5);
    expect(position.toArray()).not.toEqual([0, 0, 5]);
    cameraSystem.camera.position.set(0, 0, 5);
    cameraSystem.viewBesideBody('inconnue');
    expect(cameraSystem.camera.position.toArray()).toEqual([0, 0, 5]);
  });
});

describe('le nord en haut près d’un sol (lot 88)', () => {
  /** Un monde d'un rayon, couché comme Uranus, et la vraie commande d'orbite. */
  function above(latitudeDeg: number, distance: number) {
    const noop = (): void => {};
    const canvas = {
      addEventListener: noop,
      removeEventListener: noop,
      getRootNode: () => ({
        addEventListener: noop,
        removeEventListener: noop,
      }),
      style: {},
      clientHeight: 800,
      clientWidth: 1280,
    } as unknown as HTMLCanvasElement;
    const spin = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      1.7
    );
    const body = {
      ...bodyAt(35),
      getSpinQuaternion: (q: THREE.Quaternion) => q.copy(spin),
    };
    const system = new CameraSystem();
    system.init(
      new THREE.PerspectiveCamera(65),
      { domElement: canvas, xr: { isPresenting: false } } as never,
      { uranus: body } as never
    );
    Reflect.set(system, 'currentTarget', { name: 'uranus', group: body.group });
    const latitude = THREE.MathUtils.degToRad(latitudeDeg);
    const place = new THREE.Vector3(Math.cos(latitude), Math.sin(latitude), 0);
    system.controls.minDistance = 0;
    system.controls.target.copy(body.group.position);
    system.camera.position
      .copy(place.applyQuaternion(spin))
      .multiplyScalar(distance)
      .add(body.group.position);
    const pole = new THREE.Vector3(0, 1, 0).applyQuaternion(spin);
    const settle = (): void => {
      for (let i = 0; i < 90; i++) system.update(1 / 30);
      system.camera.updateMatrixWorld();
    };
    /** L'angle, à l'écran, entre le haut et le nord du monde. */
    const lean = (): number => {
      const north = pole
        .clone()
        .transformDirection(system.camera.matrixWorldInverse);
      return THREE.MathUtils.radToDeg(Math.atan2(north.x, north.y));
    };
    return { system, settle, lean };
  }

  it('redresse le monde de près, et le laisse pencher de loin', () => {
    const near = above(40, 1.4);
    const before = near.system.camera.position.clone();
    const angles = near.system.getViewAngles()!;
    near.settle();
    expect(Math.abs(near.lean())).toBeLessThan(0.01);
    // Ni la place de la caméra ni les angles des liens partagés ne changent.
    expect(near.system.camera.position.distanceTo(before)).toBeLessThan(1e-9);
    expect(near.system.getViewAngles()!.azimuthDeg).toBeCloseTo(
      angles.azimuthDeg,
      6
    );
    expect(near.system.getViewAngles()!.polarDeg).toBeCloseTo(
      angles.polarDeg,
      6
    );
    const far = above(40, 4);
    far.settle();
    expect(Math.abs(far.lean())).toBeGreaterThan(20);
    expect(far.system.camera.up.toArray()).toEqual([0, 1, 0]);
    // Une plongée vers un lieu lit une carte, même de haut.
    far.system.readMap();
    far.settle();
    expect(Math.abs(far.lean())).toBeLessThan(0.01);
  });

  it('un glissé de côté suit le parallèle, d’autant de chemin à toute latitude', () => {
    const moved = [0, 60].map((latitude) => {
      const { system, settle, lean } = above(latitude, 1.4);
      settle();
      const before = system.camera.position.clone();
      (
        system.controls as unknown as { _rotateLeft(angle: number): void }
      )._rotateLeft(0.02);
      settle();
      expect(Math.abs(lean())).toBeLessThan(0.01);
      return system.camera.position.distanceTo(before);
    });
    expect(moved[0]).toBeGreaterThan(0);
    expect(moved[1]! / moved[0]!).toBeCloseTo(1, 2);
  });
});
