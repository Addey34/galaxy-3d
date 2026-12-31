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
  freeWindow,
  lensShiftFor,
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

describe('la zone libre : ce que ni la fiche ni le bandeau ne recouvrent', () => {
  const rect = (left: number, top: number, right: number, bottom: number) => ({
    left,
    top,
    right,
    bottom,
  });

  it('sans obstacle : la fenêtre entière', () => {
    expect(freeWindow(1280, 720, [])).toEqual(rect(0, 0, 1280, 720));
  });

  it('la fiche à droite en bureau : tout ce qui est à sa gauche', () => {
    expect(freeWindow(1280, 720, [rect(960, 0, 1280, 720)])).toEqual(
      rect(0, 0, 960, 720)
    );
  });

  it('la carte en haut et le bandeau en bas d un téléphone : la bande la plus grande entre ou autour', () => {
    const free = freeWindow(412, 915, [
      rect(0, 52, 412, 306),
      rect(0, 513, 340, 703),
    ]);
    // Sous le bandeau (212 px) ou entre les deux (207 px) : le plus grand morceau, jamais un recouvrement.
    expect(free.bottom - free.top).toBeGreaterThanOrEqual(207);
    for (const o of [rect(0, 52, 412, 306), rect(0, 513, 340, 703)])
      expect(free.top >= o.bottom || free.bottom <= o.top).toBe(true);
  });

  it('téléphone, bandeau posé sur la barre du bas : la place est entre la fiche et lui, jamais derrière la barre', () => {
    // Rectangles mesurés à 390 x 844 et 360 x 640, dans l'ordre où `ui/craftPresence` les donne.
    const large = freeWindow(390, 844, [
      { left: 46, top: 52, right: 334, bottom: 307 },
      { left: 8, top: 757, right: 382, bottom: 836 },
      { left: 340, top: 8, right: 382, bottom: 528 },
      { left: 16, top: 591, right: 318, bottom: 752 },
    ]);
    expect(large).toEqual({ left: 0, top: 307, right: 340, bottom: 591 });
    const small = freeWindow(360, 640, [
      { left: 16, top: 52, right: 304, bottom: 307 },
      { left: 8, top: 553, right: 352, bottom: 632 },
      { left: 310, top: 8, right: 352, bottom: 528 },
      { left: 16, top: 387, right: 288, bottom: 548 },
    ]);
    expect(small).toEqual({ left: 0, top: 307, right: 310, bottom: 387 });
  });

  it('pendant une visite sur un petit téléphone, l’engin tient au-dessus du bandeau, pas derrière la carte', () => {
    // Rectangles mesurés le 2026-12-24 à 360 x 640 : la carte de la visite, puis le bandeau de présence.
    for (const [card, chip] of [
      [rect(12, 409, 348, 621), rect(16, 215, 288, 397)],
      [rect(12, 348, 348, 621), rect(16, 154, 288, 336)],
    ] as const) {
      expect(freeWindow(360, 640, [card, chip])).toEqual(
        rect(0, 0, 360, chip.top)
      );
      // Sans la carte, la règle choisissait la place qu'elle occupe : c'était le défaut.
      expect(freeWindow(360, 640, [chip]).top).toBe(chip.bottom);
    }
  });

  it('un obstacle qui ne laisserait presque rien est ignoré, un rectangle vide ou hors fenêtre ne change rien', () => {
    expect(freeWindow(1280, 720, [rect(100, 0, 1280, 720)])).toEqual(
      rect(0, 0, 1280, 720)
    );
    expect(
      freeWindow(1280, 720, [rect(0, 0, 0, 0), rect(2000, 0, 2400, 720)])
    ).toEqual(rect(0, 0, 1280, 720));
  });

  it('l objectif décentré ramène le centre de la fenêtre au centre de la zone libre', () => {
    expect(lensShiftFor(rect(0, 0, 960, 720), 1280, 720)).toEqual({
      x: -160,
      y: 0,
    });
    expect(lensShiftFor(rect(0, 0, 1280, 720), 1280, 720)).toEqual({
      x: 0,
      y: 0,
    });
    expect(lensShiftFor(rect(0, 703, 412, 915), 412, 915)).toEqual({
      x: 0,
      y: 351.5,
    });
  });
});
