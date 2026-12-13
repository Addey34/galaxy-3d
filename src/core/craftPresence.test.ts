import { describe, expect, it } from 'vitest';
import {
  AU_KM,
  CRAFT_FRAMING,
  CRAFT_LOAD_RADII,
  CRAFT_PRESENTATION_RADIUS,
  CRAFT_PRESENTATION_RADIUS_KM,
  CRAFT_ZOOM_OUT_DISTANCE,
  MARKER_HANDOVER_PX,
  apparentDiameterPx,
  centeredFreeSize,
  markerStaysVisible,
  presentationScale,
  presenceState,
  scaleStatement,
  shouldLoadModel,
} from './craftPresence';
import { SQRT_K } from './ScaleService';
import { AU_KM as SATELLITES_AU_KM } from './satellites';

describe('craftPresence : echelle de presentation', () => {
  it('l unite astronomique recopiee est celle du module des satellites', () => {
    expect(AU_KM).toBe(SATELLITES_AU_KM);
  });

  it('le rayon de presentation vaut un kilometre a la vraie echelle de la scene', () => {
    expect(CRAFT_PRESENTATION_RADIUS_KM).toBe(1);
    expect(CRAFT_PRESENTATION_RADIUS).toBeCloseTo((1 / AU_KM) * SQRT_K, 18);
    // Un kilometre est ~2,3e-7 unite : sous le plancher d'approche des corps, au-dessus de celui de la camera.
    expect(CRAFT_PRESENTATION_RADIUS).toBeGreaterThan(1e-9 * 100);
    expect(CRAFT_PRESENTATION_RADIUS).toBeLessThan(1e-5);
  });

  it('ramene toute sphere englobante au meme rayon, quelle que soit l unite du fichier', () => {
    for (const bounding of [0.3, 1, 45, 1500]) {
      expect(bounding * presentationScale(bounding)).toBeCloseTo(
        CRAFT_PRESENTATION_RADIUS,
        18
      );
    }
    // Un fichier degenere ne divise pas par zero.
    expect(Number.isFinite(presentationScale(0))).toBe(true);
  });

  it('ne deduit jamais une dimension reelle du fichier : sans extent, aucun facteur n est dit', () => {
    expect(scaleStatement(null)).toEqual({ kind: 'undocumented' });
    expect(scaleStatement(undefined)).toEqual({ kind: 'undocumented' });
    expect(scaleStatement({ radiusM: 0, source: 'x' })).toEqual({
      kind: 'undocumented',
    });
  });

  it('avec une dimension documentee, le facteur vient d elle et porte sa source', () => {
    const s = scaleStatement({ radiusM: 55, source: 'NASA ISS fact sheet' });
    expect(s.kind).toBe('documented');
    if (s.kind === 'documented') {
      expect(s.factor).toBeCloseTo(1000 / 55, 10);
      expect(s.source).toBe('NASA ISS fact sheet');
    }
  });
});

describe('craftPresence : transition repere / modele', () => {
  it('le diametre apparent decroit comme l inverse de la distance', () => {
    const near = apparentDiameterPx(1, 4, 45, 900);
    const far = apparentDiameterPx(1, 40, 45, 900);
    expect(near / far).toBeCloseTo(10, 6);
    // ~2 170 rayons pour 1 pixel de diametre : la borne de chargement (2 000) tient.
    expect(apparentDiameterPx(1, 2000, 45, 900)).toBeCloseTo(1.09, 1);
    expect(apparentDiameterPx(1, 0, 45, 900)).toBe(0);
  });

  it('le repere reste peint tant que le modele n est pas la, jamais ni l un ni l autre', () => {
    expect(markerStaysVisible(true, false, 500)).toBe(true);
    expect(markerStaysVisible(false, false, 500)).toBe(true);
  });

  it('hysterese : pas de clignotement autour du seuil', () => {
    const { hide, show } = MARKER_HANDOVER_PX;
    expect(show).toBeLessThan(hide);
    const mid = (hide + show) / 2;
    // Entre les deux seuils l etat precedent est conserve.
    expect(markerStaysVisible(true, true, mid)).toBe(true);
    expect(markerStaysVisible(false, true, mid)).toBe(false);
    expect(markerStaysVisible(true, true, hide + 1)).toBe(false);
    expect(markerStaysVisible(false, true, show - 1)).toBe(true);
  });
});

describe('craftPresence : chargement', () => {
  it('charge sous la borne ou sur intention, jamais plus loin', () => {
    const limit = CRAFT_PRESENTATION_RADIUS * CRAFT_LOAD_RADII;
    expect(shouldLoadModel(limit * 0.99, false)).toBe(true);
    expect(shouldLoadModel(limit * 1.01, false)).toBe(false);
    expect(shouldLoadModel(8, false)).toBe(false);
    expect(shouldLoadModel(8, true)).toBe(true);
  });
});

describe('craftPresence : etats', () => {
  const base = {
    targeted: true,
    available: true,
    wantLoad: false,
    loaded: false,
    failed: false,
    hiddenByVisitor: false,
  };
  it('aucun engin cible : repos', () => {
    expect(presenceState({ ...base, targeted: false, loaded: true })).toBe(
      'idle'
    );
  });
  it('hors couverture : aucun modele, meme charge (jamais une position perimee)', () => {
    expect(presenceState({ ...base, available: false, loaded: true })).toBe(
      'unavailable'
    );
  });
  it('cycle normal', () => {
    expect(presenceState(base)).toBe('pending');
    expect(presenceState({ ...base, wantLoad: true })).toBe('loading');
    expect(presenceState({ ...base, wantLoad: true, loaded: true })).toBe(
      'shown'
    );
  });
  it('un echec laisse le repere seul ; masquer le modele est reversible', () => {
    expect(presenceState({ ...base, wantLoad: true, failed: true })).toBe(
      'failed'
    );
    expect(
      presenceState({
        ...base,
        wantLoad: true,
        loaded: true,
        hiddenByVisitor: true,
      })
    ).toBe('pending');
  });
});

describe('craftPresence : cadrage', () => {
  it('le zoom arriere garde la portee d avant la presence', () => {
    // 0,5 unite x 60 : le modele n enleve rien de l environnement visible.
    expect(CRAFT_ZOOM_OUT_DISTANCE).toBe(0.5 * 60);
    expect(CRAFT_FRAMING.maxDistance).toBe(CRAFT_ZOOM_OUT_DISTANCE);
    expect(CRAFT_FRAMING.frameRadius).toBe(CRAFT_PRESENTATION_RADIUS);
    expect(CRAFT_FRAMING.clearanceRadius).toBe(CRAFT_PRESENTATION_RADIUS);
  });
});

describe('la zone libre autour de la visée (la fiche recouvre une part de la fenêtre)', () => {
  it('sans obstacle : la fenêtre entière', () => {
    expect(centeredFreeSize(1280, 720, [])).toEqual({
      width: 1280,
      height: 720,
    });
  });

  it('la fiche à droite en bureau rogne la largeur, centrée sur la visée', () => {
    const free = centeredFreeSize(1280, 720, [
      { left: 960, top: 0, right: 1280, bottom: 720 },
    ]);
    // De la visée (640) au bord de la fiche (960) : 320 px de chaque côté.
    expect(free).toEqual({ width: 640, height: 720 });
  });

  it('la feuille basse d un téléphone rogne la hauteur', () => {
    const free = centeredFreeSize(390, 844, [
      { left: 0, top: 600, right: 390, bottom: 844 },
    ]);
    expect(free).toEqual({ width: 390, height: 356 });
  });

  it('un obstacle qui couvre la visée, ou qui ne laisserait presque rien, est ignoré', () => {
    expect(
      centeredFreeSize(1280, 720, [
        { left: 500, top: 200, right: 800, bottom: 500 },
      ])
    ).toEqual({ width: 1280, height: 720 });
    expect(
      centeredFreeSize(1280, 720, [
        { left: 700, top: 0, right: 1280, bottom: 720 },
      ])
    ).toEqual({ width: 1280, height: 720 });
  });

  it('un rectangle vide ou hors fenêtre ne change rien', () => {
    expect(
      centeredFreeSize(1280, 720, [
        { left: 0, top: 0, right: 0, bottom: 0 },
        { left: 2000, top: 0, right: 2400, bottom: 720 },
      ])
    ).toEqual({ width: 1280, height: 720 });
  });
});
