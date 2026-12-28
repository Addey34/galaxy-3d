/**
 * UN CORPS QUI CULBUTE, AUX DATES OÙ ON SAIT COMMENT IL ÉTAIT TOURNÉ (Hypérion, 2026-12-28).
 *
 * Le modèle de l'UAI décrit un corps par un axe fixe et un angle qui grandit. Une lune qui culbute n'a ni l'un ni l'autre : son
 * orientation se donne instant par instant. Une table la porte pour chaque période où la mécanique relie les photos d'une sonde
 * (`scripts/spice-pose/motion.py`), au pas de quelques heures, et deux instants voisins se joignent par la rotation la plus courte.
 *
 * Hors de ces périodes, personne ne sait : le mouvement est chaotique. Le corps continue alors à tourner au rythme et autour de
 * l'axe du bord le plus proche. Le rythme est vraisemblable, la face montrée est arbitraire : `measured` le dit.
 *
 * Module pur, chargé à la demande avec sa table : il n'est pas dans le démarrage.
 */
import { Quaternion, Vector3 } from 'three';
import { equatorialToScene } from './frames';

export interface TumblePass {
  /** Premier instant de la table, UTC. */
  readonly from: string;
  /** Orientations J2000 équatorial → corps, un quaternion x y z w par pas : entiers de seize bits, petit-boutistes, en base 64. */
  readonly q: string;
}

export interface TumbleTable {
  readonly stepHours: number;
  readonly passes: readonly TumblePass[];
}

export interface TumbleState {
  /** Le nord de la carte et son méridien origine, dans le repère de la scène. */
  readonly north: Vector3;
  readonly meridian: Vector3;
  /** Faux : hors de toute période, la face montrée est arbitraire. */
  readonly measured: boolean;
}

interface Pass {
  readonly start: number;
  readonly end: number;
  readonly turns: readonly Quaternion[];
}

const HOUR_MS = 3_600_000;

const unpack = (text: string): Quaternion[] => {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const at = (i: number): number => view.getInt16(2 * i, true);
  return Array.from({ length: bytes.length / 8 }, (_, k) =>
    new Quaternion(
      at(4 * k),
      at(4 * k + 1),
      at(4 * k + 2),
      at(4 * k + 3)
    ).normalize()
  );
};

export interface Tumble {
  (dateMs: number): TumbleState;
  /** Les périodes où l'orientation est connue, UTC. */
  readonly periods: readonly { readonly from: string; readonly to: string }[];
}

export function createTumble(table: TumbleTable): Tumble {
  const step = table.stepHours * HOUR_MS;
  const passes: Pass[] = table.passes.map(({ from, q }) => {
    const turns = unpack(q);
    const start = Date.parse(from);
    return { start, end: start + (turns.length - 1) * step, turns };
  });

  /** Dans la table : entre deux pas. Au-delà d'un bord : le dernier pas répété, soit un axe et un rythme constants. */
  const turnAt = ({ start, end, turns }: Pass, ms: number): Quaternion => {
    const inside = Math.min(end - 1, Math.max(start, ms));
    const k = Math.floor((inside - start) / step);
    const [a, b] = [turns[k]!, turns[k + 1]!];
    if (ms >= start && ms <= end)
      return a.clone().slerp(b, (ms - start) / step - k);
    const turn = b.clone().multiply(a.clone().invert());
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    const half = Math.acos(Math.min(1, turn.w));
    const axis = new Vector3(turn.x, turn.y, turn.z).normalize();
    const steps = (ms - (start + k * step)) / step;
    return new Quaternion()
      .setFromAxisAngle(axis, (2 * half * steps) % (2 * Math.PI))
      .multiply(a);
  };

  const apart = ({ start, end }: Pass, ms: number): number =>
    Math.max(start - ms, ms - end, 0);

  const at = (ms: number): TumbleState => {
    const near = passes.reduce((best, pass) =>
      apart(pass, ms) < apart(best, ms) ? pass : best
    );
    const toSpace = turnAt(near, ms).invert();
    const inScene = (v: Vector3): Vector3 => {
      const { x, y, z } = v.applyQuaternion(toSpace);
      return equatorialToScene(x, y, z).normalize();
    };
    return {
      north: inScene(new Vector3(0, 0, 1)),
      meridian: inScene(new Vector3(1, 0, 0)),
      measured: apart(near, ms) === 0,
    };
  };
  const iso = (ms: number): string => new Date(ms).toISOString();
  return Object.assign(at, {
    periods: passes.map(({ start, end }) => ({
      from: iso(start),
      to: iso(end),
    })),
  });
}
