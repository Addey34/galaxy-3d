"""
Le RELIEF d'un corps survolé, tiré des photos de la sonde par stéréo (Dinkinesh, 2026-12-28). L'article de Levison et al. (2024) a son
modèle de forme, mais n'en publie que l'équation d'une toupie lisse. Les photos, elles, sont publiques.

  node scripts/spice-pose.mjs stereo dinkinesh-lucy

  1. `tie` : des milliers de détails du sol sont suivis d'une photo à l'autre, puis toutes les visées et tous ces points sont ajustés
     ENSEMBLE, à un dixième de pixel.
  2. `dense` : pour chaque case, la hauteur où les photos se ressemblent le plus (balayage de hauteurs, coût lissé dans quatre
     directions). Du grossier au fin.
  3. `bridge` : ces deux étapes se font à part pour les photos d'avant et d'après le moment où la sonde a le Soleil dans le dos, puis les
     deux moitiés sont posées l'une sur l'autre. Suivies d'un seul tenant, elles gardaient quatorze mètres de décalage, que deux lots de
     photos ne montraient pas (ils le partageaient) ; c'est la carte du sol qui l'a vu.
  4. `centred` : la place du centre du corps, que la stéréo ne mesure pas, vient de tous les bords éclairés.
  5. `surface` : une plaque mince passe par ce relief, par les BORDS éclairés des photos là où la stéréo ne voit pas, et revient à la
     toupie publiée là où aucune photo ne dit rien.

Les témoins, imprimés et écrits dans `scripts/stereo-shapes.json` :
  - deux lots de photos sans aucune en commun (une sur deux), visées comprises, donnent le même relief ;
  - les silhouettes, que les étapes 1 à 3 n'ont jamais regardées et dont la 4 ne tire que trois nombres, tombent mieux sur ce relief que sur la toupie ;
  - les ombres des photos ressemblent au relief éclairé par le vrai Soleil, et pas à la toupie.

Surface : un rayon par direction, r(latitude, longitude), en kilomètres, pôle sur +Z, longitudes Est de 0 à 360.
"""
import json
import math
import os
import time
import warnings
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import scipy.sparse as sps
from scipy.ndimage import binary_erosion, gaussian_filter, label, map_coordinates, uniform_filter
from scipy.optimize import least_squares, minimize
from scipy.sparse.linalg import cg, lsmr

import posekit as pk

SHAPES = os.path.join(pk.ROOT, "scripts", "stereo-shapes.json")
STEP = 0.5
LAT = np.radians(np.arange(-90 + STEP / 2, 90, STEP))
LON = np.radians(np.arange(STEP / 2, 360, STEP))
NY, NX = len(LAT), len(LON)
U = np.stack([np.cos(LAT)[:, None] * np.cos(LON)[None], np.cos(LAT)[:, None] * np.sin(LON)[None],
              np.repeat(np.sin(LAT)[:, None], NX, 1)], -1)
AREA = np.repeat(np.cos(LAT)[:, None], NX, 1)
WRAP = ("nearest", "wrap")

# Suivi des détails : demi-côté du morceau de sol et de la recherche (pixels), lissage des photos, un point toutes les n cases, angle
# le plus grand entre deux visées, pas d'échantillonnage, puis lissage du relief provisoire (cases).
TIES = [(18, 15, 2.5, 12, 20, 3, 10), (14, 8, 1.5, 9, 24, 2, 8), (10, 4, 0.8, 7, 30, 1, 6), (8, 3, 0.6, 6, 33, 1, 5)]
# Balayage : portée et pas des hauteurs (m), fenêtre (cases), lissage des photos (px) et du relief (cases), angles entre les visées, coûts
# d'un changement de hauteur d'un pas ou de plusieurs entre deux cases voisines.
SWEEPS = [
    (40, 4, 19, 1.5, 2.5, (5, 26), 0.04, 0.35),
    (24, 2.5, 15, 1, 2, (6, 32), 0.03, 0.3),
    (14, 1.5, 13, 0.7, 1.5, (8, 36), 0.03, 0.25),
    (8, 0.8, 11, 0.4, 1, (8, 38), 0.025, 0.2),
    (5, 0.5, 9, 0, 0.8, (8, 38), 0.02, 0.2),
]
STIFFNESS = 4.0  # de la plaque ; les ombres des photos jugent pareil de 1 à 10, moins bien en dessous
PULL = 2e-4  # rappel vers la toupie, qui ne compte que loin de toute mesure
D = {}  # propre à chaque processus


# --- la surface ---------------------------------------------------------------


def published(body):
    """La figure publiée (toupie ou ellipsoïde), un rayon par latitude."""
    s = pk.article_shape(body)
    a, _, c = s["radiiKm"]
    n = s.get("polarExponent", 2)
    lo, hi = np.zeros(NY), np.full(NY, 2 * max(a, c))
    for _ in range(50):
        m = (lo + hi) / 2
        inside = (m * np.cos(LAT) / a) ** 2 + np.abs(m * np.sin(LAT) / c) ** n < 1
        lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
    return np.repeat(lo[:, None], NX, 1)


def soft(a, s):
    return gaussian_filter(a, s, mode=WRAP)


def normals(r):
    P = U * r[..., None]
    east = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    north = np.empty_like(P)
    north[1:-1], north[0], north[-1] = P[2:] - P[:-2], P[1] - P[0], P[-1] - P[-2]
    n = np.cross(east, north)
    return P, n / np.linalg.norm(n, axis=-1, keepdims=True)


def read(grid, Q, order=1):
    """Une grille relue dans la direction des points Q."""
    n = np.linalg.norm(Q, axis=-1)
    y = (np.degrees(np.arcsin(np.clip(Q[..., 2] / n, -1, 1))) + 90) / STEP - 0.5
    x = np.degrees(np.arctan2(Q[..., 1], Q[..., 0])) % 360 / STEP - 0.5
    wide = np.concatenate([grid[:, -2:], grid, grid[:, :2]], 1).astype(float)
    return map_coordinates(wide, [y, x + 2], order=order, mode="nearest"), n


def moved(r, T, u=U):
    """La même surface rapportée à un centre déplacé de T (km) : le long de chaque direction `u`, le point qui est dessus."""
    rho = read(r, u)[0]
    for _ in range(6):
        on, n = read(r, u * rho[..., None] + T)
        rho += on - n
    return rho


def centring(X, area, top):
    """Le déplacement qui pose la figure publiée au mieux sur les points vus : la stéréo mesure une forme, pas la place de son centre."""
    w = np.sqrt(area / area.sum())

    def left(T):
        P = X - T
        n = np.linalg.norm(P, axis=1)
        return (n - np.interp(np.arcsin(P[:, 2] / n), LAT, top[:, 0])) * 1000 * w

    return least_squares(left, np.zeros(3), x_scale=0.01).x


# --- les photos ---------------------------------------------------------------


def survey(t):
    """Photos, géométrie, et visées calées sur la figure publiée ; gardées dans le cache de la cible."""
    path = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], "stereo.npz")
    names = t["stereo"]["images"]
    turn = pk.article_shape(t["body"])["rotation"]["pmDeg"]
    if os.path.exists(path):
        kept = dict(np.load(path))
        if list(kept["name"]) == names and kept.get("turn") == turn:
            return kept
    import spiceypy as sp

    cam, geo, images = pk.geometry(sp, dict(t, images=names))
    mesh = pk.article_mesh(t["body"])
    shift = [pk.pointing_shift(pk.make_scene(mesh, g["d"] / cam.kl), cam, g["truth"], g, a, (1, 1), tuple(t["search"]["maxShiftPx"]), True)
             for g, a in zip(geo, images)]
    np.savez(path, name=names, turn=turn, im=np.array(images, np.float32), p=[g["p"] for g in geo], R=[g["R"] for g in geo], B=[g["truth"] for g in geo],
             sun=[g["truth"] @ g["sun"] / np.linalg.norm(g["sun"]) for g in geo], d=[g["d"] for g in geo], shift=np.array(shift, float),
             k=[cam.kl, cam.ks], size=[cam.lines, cam.samples], ax=[cam.line_axis, cam.sample_axis, cam.boresight], top=published(t["body"]))
    return dict(np.load(path))


def place(D, i, P):
    """Ligne, échantillon et profondeur des points P (repère du corps, km) sur la photo i, visée comprise."""
    q = (D["p"][i] + P @ D["B"][i]) @ D["R"][i].T
    z = q @ D["ax"][2]
    return (D["size"][0] / 2 + D["k"][0] * (q @ D["ax"][0]) / z + D["shift"][i][0] - 0.5,
            D["size"][1] / 2 + D["k"][1] * (q @ D["ax"][1]) / z + D["shift"][i][1] - 0.5, z)


def eye(D, i):
    return -(D["B"][i] @ D["p"][i])


def angle(D, i, j):
    a, b = eye(D, i), eye(D, j)
    return math.degrees(math.acos(np.clip(a @ b / np.linalg.norm(a) / np.linalg.norm(b), -1, 1)))


def pixel_m(D, i):
    return D["d"][i] / D["k"][0] * 1000


def shifted(D, T):
    """Déplacer le centre du corps de T revient à déplacer chaque visée d'autant."""
    still = dict(D, shift=np.zeros_like(D["shift"]))
    return D["shift"] + np.array([np.array(place(still, i, T)[:2]) - np.array(place(still, i, np.zeros(3))[:2]) for i in range(len(D["name"]))])


def seen(D, i, r, least=0.35):
    """Les cases que la photo i voit : éclairées, pas trop de biais, sans rien devant."""
    P = U * r[..., None]
    N = normals(soft(r, 4))[1]
    l, s, z = place(D, i, P)
    v = eye(D, i) - P
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    H, W = D["size"]
    inside = (l > 3) & (l < H - 4) & (s > 3) & (s < W - 4)
    # Tampon de profondeur par carrés de trois pixels.
    b, w = 3, int(W) // 3 + 1
    cell = np.clip((l / b).astype(int), 0, int(H) // b) * w + np.clip((s / b).astype(int), 0, w - 1)
    front = np.full((int(H) // b + 1) * w, np.inf)
    np.minimum.at(front, cell.ravel(), z.ravel())
    data = map_coordinates((D["im"][i] != 0).astype(np.float32), [l, s], order=1) > 0.99
    return inside & ((N * v).sum(-1) > least) & (N @ D["sun"][i] > 0.06) & (z <= front[cell] + 0.03) & data


def ortho(D, i, r):
    l, s, _ = place(D, i, U * r[..., None])
    return map_coordinates(D["im"][i], [l, s], order=1, mode="constant")


# --- 1. les détails suivis, et toutes les visées ensemble ------------------------


def start(path, shift, images=None):
    D.clear()
    D.update(np.load(path), shift=np.array(shift))
    if images:
        D["im"] = np.load(images)
    D["seen"] = {}


def follow(job):
    """Les détails de la photo i retrouvés sur ses voisines : un petit morceau du plan du sol, projeté sur chacune, y cherche sa place."""
    i, r, near, half, search, blur, every, _, st, _ = job
    images = {k: gaussian_filter(D["im"][k], blur) for k in [i, *near]}
    for j in near:
        D["seen"][j] = seen(D, j, r, 0.4)
    visible = seen(D, i, r, 0.45)
    P, N = U * r[..., None], normals(soft(r, 3))[1]
    L, S, _ = place(D, i, P)
    grid = np.stack([g.ravel() for g in np.meshgrid(np.arange(-half, half + 1, st), np.arange(-half, half + 1, st), indexing="ij")]).astype(float)
    m = search + 2 * st
    steps = np.arange(-m, m + 1, st)
    DL, DS = (g.ravel()[:, None] for g in np.meshgrid(steps, steps, indexing="ij"))
    lines, samples = D["size"]
    out = []
    for y in range(4, NY, every):
        for x in range(4, NX, max(1, int(every / np.cos(LAT[y])))):
            if not visible[y, x]:
                continue
            c, n, l0, s0 = P[y, x], N[y, x], L[y, x], S[y, x]
            e1 = np.cross(n, [0, 0, 1.0])
            e1 /= np.linalg.norm(e1)
            e2 = np.cross(n, e1)
            q = np.array([place(D, i, c + 0.002 * e)[:2] for e in (e1, e2)]) - [l0, s0]
            if abs(np.linalg.det(q)) < 4e-9:
                continue
            w = np.linalg.solve(q.T / 0.002, grid)
            X = c + (e1[:, None] * w[0] + e2[:, None] * w[1]).T
            a = map_coordinates(images[i], [l0 + grid[0], s0 + grid[1]], order=1)
            if a.min() <= 0 or a.std() / a.mean() < 0.035:
                continue
            a = (a - a.mean()) / a.std()
            found = []
            for j in near:
                if not D["seen"][j][y, x]:
                    continue
                l, s, _ = place(D, j, X)
                if l.min() < m + 2 or l.max() > lines - 3 - m or s.min() < m + 2 or s.max() > samples - 3 - m:
                    continue
                b = map_coordinates(images[j], [l[None] + DL, s[None] + DS], order=1)
                C = ((b - b.mean(1, keepdims=True)) / np.maximum(b.std(1, keepdims=True), 1e-6) @ a / len(a)).reshape(len(steps), -1)
                k = np.unravel_index(C.argmax(), C.shape)
                if C[k] < 0.85 or min(k) < 1 or max(k) > len(steps) - 2:
                    continue
                peak = lambda u, v, z: st * 0.5 * (u - z) / (u - 2 * v + z)
                lc, sc, _ = place(D, j, c)
                found.append((j, float(lc + steps[k[0]] + peak(C[k[0] - 1, k[1]], C[k], C[k[0] + 1, k[1]])),
                              float(sc + steps[k[1]] + peak(C[k[0], k[1] - 1], C[k], C[k[0], k[1] + 1]))))
            if len(found) >= 2:
                out.append((c.tolist(), [(i, float(l0), float(s0)), *found]))
    return out


def adjust(D, tracks):
    """Moindres carrés robustes sur les points du sol (trois coordonnées) et les visées (deux pixels par photo), ensemble."""
    n = len(D["name"])
    X = np.array([c for c, _ in tracks])
    X0, s0 = X.copy(), D["shift"].copy()
    I = np.array([(k, o[0]) for k, (_, obs) in enumerate(tracks) for o in obs])
    O = np.array([o[1:] for _, obs in tracks for o in obs])
    row = np.arange(len(I))
    for _ in range(12):
        told, J = np.zeros((len(I), 2)), np.zeros((len(I), 2, 3))
        for i in np.unique(I[:, 1]):
            q = I[:, 1] == i
            P = X[I[q, 0]]
            told[q] = np.array(place(D, i, P)[:2]).T
            for k in range(3):
                J[q, :, k] = (np.array(place(D, i, P + 1e-4 * np.eye(3)[k])[:2]).T - told[q]) / 1e-4
        gap = O - told
        e = np.linalg.norm(gap, axis=1)
        w = 1 / np.sqrt(1 + (e / (1.5 * max(1.4826 * np.median(e), 0.1))) ** 2)
        rows, cols, vals = [], [], []
        for c in range(2):
            for k in range(3):
                rows.append(2 * row + c), cols.append(3 * I[:, 0] + k), vals.append(J[:, c, k] * w)
            rows.append(2 * row + c), cols.append(3 * len(X) + 2 * I[:, 1] + c), vals.append(w)
        size = 3 * len(X) + 2 * n
        A = sps.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (2 * len(I), size))
        # Le corps entier peut glisser sans qu'aucune photo ne le voie : le centre des points reste où il est. Et un rappel très faible
        # (200 m, 50 pixels) : quelques fausses ressemblances ont une fois envoyé tout le corps à quatorze kilomètres.
        fixed = sps.csr_matrix((np.full(3 * len(X), 3e4 / len(X)), (np.tile(np.arange(3), len(X)), np.arange(3 * len(X)))), (3, size))
        weak = sps.diags(np.r_[np.full(3 * len(X), 5.0), np.full(2 * n, 0.02)])
        b = np.r_[(gap * w[:, None]).ravel(), np.zeros(3), 5 * (X0 - X).ravel(), 0.02 * (s0 - D["shift"]).ravel()]
        x = lsmr(sps.vstack([A, fixed, weak]).tocsr(), b, atol=1e-10, btol=1e-10, maxiter=3000)[0]
        X = X + x[: 3 * len(X)].reshape(-1, 3)
        move = x[3 * len(X):].reshape(n, 2)
        D["shift"] = D["shift"] + move
        if np.abs(move).max() < 1e-3:
            break
    return X, e


def provisional(X, top, sigma):
    """Une surface passable depuis les points suivis, pour projeter les morceaux du tour suivant."""
    n = np.linalg.norm(X, axis=1)
    y = np.clip(((np.degrees(np.arcsin(X[:, 2] / n)) + 90) / STEP).astype(int), 0, NY - 1)
    x = (np.degrees(np.arctan2(X[:, 1], X[:, 0])) % 360 / STEP).astype(int) % NX
    h = n - top[y, x]
    q = np.abs(h) < 0.3 * top.min()
    total, count = np.zeros((NY, NX)), np.zeros((NY, NX))
    np.add.at(total, (y[q], x[q]), h[q]), np.add.at(count, (y[q], x[q]), 1)
    dense = soft(count, sigma)
    return top + soft(total, sigma) / np.maximum(dense, 1e-4) * np.clip(dense / 2e-3, 0, 1)


def tie(D, path, ids, jobs, say):
    r = D["top"]
    for plan in TIES:
        near = {i: [j for j in ids if j != i and angle(D, i, j) < plan[4]] for i in ids}
        with ProcessPoolExecutor(jobs, initializer=start, initargs=(path, D["shift"])) as ex:
            tracks = sum(ex.map(follow, [(i, r, near[i], *plan) for i in ids]), [])
        X, e = adjust(D, tracks)
        r = provisional(X, D["top"], plan[-1])
        say(f"{len(X)} détails suivis, {sum(len(o) for _, o in tracks)} lectures, reste médian {np.median(e):.2f} pixel")
    T = centring(X, np.ones(len(X)), D["top"])
    D["shift"] = shifted(D, T)
    return moved(r, T), dict(points=len(X), readings=len(e), residualPx=round(float(np.median(e)), 3))


# --- 2. le relief dense ---------------------------------------------------------


def likeness(a, b, m, w):
    """Ressemblance de deux cartes dans une fenêtre glissante, sur les seules cases vues des deux."""
    f = lambda x: uniform_filter(x, w, mode=WRAP)
    m = m.astype(np.float32)
    n = f(m)
    k = np.maximum(n, 1e-6)
    a, b = a * m, b * m
    A, B = f(a) / k, f(b) / k
    va, vb = f(a * a) / k - A * A, f(b * b) / k - B * B
    c = (f(a * b) / k - A * B) / np.sqrt(np.maximum(va * vb, 1e-12))
    return np.where((n > 0.6) & (va > 1e-7) & (vb > 1e-7), np.clip(c, -1, 1), np.nan)


def level(job):
    """Une hauteur essayée partout : la moyenne de la meilleure moitié des paires (une ombre ou un rocher en cache toujours quelques-unes)."""
    r, h, V, pairs, w = job
    O = {}
    for i in V:
        o = ortho(D, i, r + h)
        O[i] = (np.where(V[i], o, 0) / max(np.percentile(o[V[i]], 95), 1e-9) if V[i].any() else np.zeros_like(o)).astype(np.float32)
    C = np.full((len(pairs), NY, NX), np.nan, np.float32)
    for k, (i, j) in enumerate(pairs):
        m = V[i] & V[j]
        if m.sum() > 400:
            C[k] = likeness(O[i], O[j], m, w)
    n = np.isfinite(C).sum(0)
    C = np.sort(np.where(np.isfinite(C), C, -9), 0)[::-1]
    keep = np.maximum((n + 1) // 2, 1)
    total = np.take_along_axis(np.cumsum(np.where(C > -9, C, 0), 0), (keep - 1)[None], 0)[0]
    return np.where(n >= 2, total / keep, np.nan).astype(np.float32)


def smoothed(cost, p1, p2):
    """Coût cumulé dans quatre directions, tour complet en longitude : une case isolée ne choisit pas sa hauteur seule."""

    def run(c):
        out = np.empty_like(c)
        q = out[0] = c[0]
        for k in range(1, len(c)):
            low = q.min(0)
            up = np.pad(q, ((1, 1), (0, 0)), constant_values=1e9)
            q = out[k] = c[k] + np.minimum(np.minimum(q, np.minimum(up[2:], up[:-2]) + p1), low + p2) - low
        return out

    a = cost.transpose(1, 0, 2)
    total = run(a).transpose(1, 0, 2) + run(a[::-1])[::-1].transpose(1, 0, 2)
    a = np.concatenate([cost, cost], 2).transpose(2, 0, 1)
    return total + run(a)[NX:].transpose(1, 2, 0) + run(a[::-1])[::-1][:NX].transpose(1, 2, 0)


def dense(D, path, ids, r, jobs, say):
    raw, top = D["im"], D["top"]
    h = r - top
    scratch = f"{path[:-4]}-{ids[0]}-{len(ids)}.npy"
    for reach, step, w, blur, spread, span, p1, p2 in SWEEPS:
        D["im"] = np.array([gaussian_filter(a, blur) if blur else a for a in raw], np.float32) * (raw != 0)
        np.save(scratch, D["im"])
        r = top + h
        V = {i: seen(D, i, r) for i in ids}
        pairs = [(i, j) for a, i in enumerate(ids) for j in ids[a + 1:] if span[0] < angle(D, i, j) < span[1]]
        heights = np.arange(-reach, reach + 0.1, step) / 1000
        with ProcessPoolExecutor(jobs, initializer=start, initargs=(path, D["shift"], scratch)) as ex:
            C = np.stack(list(ex.map(level, [(r, v, V, pairs, w) for v in heights])))
        known = np.isfinite(C).all(0)
        T = smoothed(np.where(known, 1 - np.nan_to_num(C), 0.6).astype(np.float32), p1, p2)
        k = T.argmin(0)
        q = np.clip(k, 1, len(heights) - 2)
        at = lambda d: np.take_along_axis(T, (q + d)[None], 0)[0]
        bend = at(-1) - 2 * at(0) + at(1)
        part = np.where(bend > 1e-6, 0.5 * (at(-1) - at(1)) / np.maximum(bend, 1e-6), 0)
        best = np.where(known, np.take_along_axis(np.nan_to_num(C), k[None], 0)[0], 0)
        known &= best > 0.5
        h = h + np.where(known, np.interp(q + np.clip(part, -0.5, 0.5), np.arange(len(heights)), heights), 0)
        # Lissé sur les seules cases mesurées, et éteint vers la toupie au-delà.
        weight = known * AREA
        reach_of = soft(weight, spread)
        h = np.where(reach_of > 1e-3, soft(h * weight, spread) / np.maximum(reach_of, 1e-6), 0) * np.clip(soft(known.astype(float), 8) * 2, 0, 1)
        say(f"pas de {step} m, {len(pairs)} paires : {(known * AREA).sum() / AREA.sum():.0%} de la surface, ressemblance médiane {np.median(best[known]):.2f}")
    D["im"] = raw
    os.remove(scratch)
    T = centring((U * (top + h)[..., None])[known], AREA[known], top)
    D["shift"] = shifted(D, T)
    r = moved(top + h, T)
    turn = U * r[..., None] + T
    return r, read(known.astype(float), turn, 0)[0] > 0.5, read(best, turn)[0]


# --- 3. les deux moitiés du survol, l'une sur l'autre ------------------------------


def pair_map(job):
    """Une photo d'avant et une d'après, posées sur le même relief : leur ressemblance pour chaque déplacement de la seconde (pixels)."""
    a, b, r, good, reach = job
    m = seen(D, a, r, 0.4) & seen(D, b, r, 0.4) & good
    inner = binary_erosion(m, iterations=4)
    if share(inner) < 0.02:
        return None
    around = np.maximum(soft(m.astype(float), 10), 1e-3)
    flat = lambda o: (soft(np.where(m, o, 0), 1.2) / np.maximum(soft(np.where(m, o, 0), 10) / around, 1e-6))[inner]
    A = flat(ortho(D, a, r))
    l, s, _ = place(D, b, U * r[..., None])
    steps = np.arange(-reach, reach + 1)
    return b, share(inner), np.array([[np.corrcoef(A, flat(map_coordinates(D["im"][b], [l + x, s + y], order=1)))[0, 1] for y in steps] for x in steps])


def bridge(D, path, before, after, one, two, jobs, say):
    """Remet les photos d'après sur celles d'avant. Soleil dans le dos, les ombres disparaissent et aucun détail ne se suit d'un groupe à
    l'autre : chacun est juste, mais le corps y est à une place différente. Ce déplacement (trois nombres) est mesuré deux fois, par la
    FORME des deux reliefs puis par l'ASPECT du sol sur des paires de photos. Le sol le règle dans les directions qu'il voit, la forme
    dans la dernière, celle du regard. Rend aussi les deux reliefs réunis."""
    (r1, k1, _), (r2, k2, _) = one, two
    k1, k2 = binary_erosion(k1, iterations=3), binary_erosion(k2, iterations=3)
    late = np.isin(np.arange(len(D["name"])), after)[:, None]
    m = k1 & k2
    u, base, w = U[m][::5], r1[m][::5], np.sqrt(AREA[m][::5] / AREA[m][::5].sum())
    left = lambda T: (base - moved(r2, np.asarray(T) / 1000, u)) * 1000 * w
    shape = least_squares(left, np.zeros(3), diff_step=0.1, x_scale=10).x
    own = dict(D, shift=np.where(late, shifted(D, shape / 1000), D["shift"]))

    def joined(T):
        r = moved(r2, T / 1000)
        k = read(k2.astype(float), U * r[..., None] + T / 1000, 0)[0] > 0.5
        a, b = soft(k1.astype(float), 3) * k1, soft(k.astype(float), 3) * k
        return np.where(a + b > 0, (a * r1 + b * r) / np.maximum(a + b, 1e-9), r1), k1 | k

    r, good = joined(shape)
    phase = [math.degrees(math.acos(np.clip(eye(D, i) @ D["sun"][i] / np.linalg.norm(eye(D, i)), -1, 1))) for i in range(len(late))]
    pairs = [(a, b) for a in before for b in after if phase[a] > 20 and phase[b] > 12 and angle(D, a, b) < 85]
    reach = 10
    with ProcessPoolExecutor(jobs, initializer=start, initargs=(path, own["shift"])) as ex:
        maps = [q for q in ex.map(pair_map, [(a, b, r, good, reach) for a, b in pairs[:: max(1, round(len(pairs) / 24))]]) if q]
    slopes = {b: np.stack([(shifted(own, 1e-3 * e) - own["shift"])[b] for e in np.eye(3)], 1) for b, _, _ in maps}
    weights = [part for _, part, _ in maps]
    like = lambda T: float(np.average([map_coordinates(C, (slopes[b] @ T + reach)[:, None], order=2, mode="nearest")[0] for b, _, C in maps], weights=weights))
    g = np.arange(-18, 19, 3.0)
    first = np.array(max(((x, y, z) for x in g for y in g for z in g), key=lambda T: like(np.array(T))))
    ground = minimize(lambda T: -like(T), first, method="Nelder-Mead",
                      options=dict(xatol=0.05, fatol=1e-6, initial_simplex=first + np.r_[np.zeros((1, 3)), 2 * np.eye(3)])).x
    I = 2 * np.eye(3)
    bend = [[like(ground + a + b) - like(ground + a - b) - like(ground - a + b) + like(ground - a - b) for a in I] for b in I]
    firm, axes = np.linalg.eigh(-np.array(bend))
    clear = axes[:, firm > 0.1 * firm.max()]
    sight = axes[:, firm <= 0.1 * firm.max()]
    seen_part = clear @ (clear.T @ ground)
    along = least_squares(lambda x: left(shape + seen_part + sight @ x), np.zeros(sight.shape[1]), diff_step=0.1, x_scale=10).x if sight.size else np.zeros(0)
    T = shape + seen_part + sight @ along
    D["shift"] = np.where(late, shifted(D, T / 1000), D["shift"])
    fit = lambda T: round(float(np.sqrt((left(T) ** 2).sum())), 1)
    told = dict(shapeM=[round(float(v), 1) for v in shape], shapeGapM=[fit(np.zeros(3)), fit(shape)], pairs=len(maps),
                groundFromShapeM=round(float(np.linalg.norm(seen_part)), 1), usedM=[round(float(v), 1) for v in T],
                likeness=[round(like(v), 2) for v in (-shape, np.zeros(3), T - shape)])
    say(f"après sur avant : {json.dumps(told)}")
    return told, joined(T)[0]


# --- 4. le centre du corps ----------------------------------------------------------


def recut(D, moved_to, i, edge):
    """Le bord mesuré autour d'un centre, relu autour d'un autre : un rayon par degré."""
    px, a = pixel_m(D, i), np.radians(np.arange(360))
    old, new = (np.array(place(d, i, np.zeros(3))[:2]) for d in (D, moved_to))
    ok = np.isfinite(edge)
    q = old + edge[ok, None] / px * np.stack([np.cos(a), np.sin(a)], 1)[ok] - new
    at = np.degrees(np.arctan2(q[:, 1], q[:, 0])) % 360
    out = np.interp(np.arange(360), *(v[np.argsort(at)] for v in (at, np.hypot(*q.T) * px)), period=360)
    out[np.abs((np.arange(360)[:, None] - at + 180) % 360 - 180).min(1) > 1.5] = np.nan
    return out


def centred(D, r, known, best):
    """Remet le centre du corps à sa place. La stéréo mesure une forme, pas où en est le centre ; les hauteurs d'un seul côté le placent
    mal du nord au sud. La figure publiée est donc posée sur tous les bords éclairés de toutes les photos."""
    ids = list(range(len(D["name"])))
    lit = {i: edges(D, i) for i in ids}

    def gaps(T):
        there = dict(D, shift=shifted(D, np.asarray(T) / 1000))
        return np.concatenate([g for _, g, _ in edge_gaps(there, D["top"], ids, {i: recut(D, there, i, lit[i]) for i in ids})])

    T = least_squares(lambda T: np.nan_to_num(gaps(T)) / 10, np.zeros(3), diff_step=0.15, x_scale=10, loss="soft_l1", max_nfev=12).x
    told = dict(movedM=[round(float(v), 1) for v in T], edgesM=[round(rms(gaps(v)), 1) for v in (np.zeros(3), T)])
    D["shift"] = shifted(D, T / 1000)
    there = moved(r, T / 1000)
    P = U * there[..., None] + T / 1000
    return told, (there, read(known.astype(float), P, 0)[0] > 0.5, read(best, P)[0])


# --- 5. les bords, et la plaque qui passe par tout ---------------------------------


def edges(D, i):
    """Le bord éclairé de la photo i, un rayon (m) par degré autour du centre : là où l'éclat tombe à la moitié du sol voisin."""
    im = D["im"][i]
    l0, s0, _ = place(D, i, np.zeros(3))
    px = pixel_m(D, i)
    big = 1000 * D["top"].max()
    R = np.arange(0, 1.45 * big / px, 0.25)
    dark = im[im != 0]
    sky = np.median(dark[dark < np.percentile(dark, 40)])
    out = np.full(360, np.nan)
    for deg in range(360):
        l, s = l0 + R * math.cos(math.radians(deg)), s0 + R * math.sin(math.radians(deg))
        v = map_coordinates(im, [l, s], order=1) - sky
        v[(l < 2) | (l > D["size"][0] - 3) | (s < 2) | (s > D["size"][1] - 3)] = np.nan
        if np.isnan(v[R * px > 0.62 * big]).any():
            continue
        lit = np.nonzero(v > 0.3 * np.nanpercentile(v, 95))[0]
        if not len(lit):
            continue
        k = lit[-1]
        half = 0.5 * np.median(v[max(0, k - 24):max(1, k - 6)])
        if half < 0.15 * np.nanpercentile(v, 95):
            continue
        j = np.nonzero(v[max(0, k - 24):] > half)[0][-1] + max(0, k - 24)
        if j + 1 < len(v) and v[j] > v[j + 1]:
            out[deg] = (R[j] + 0.25 * (v[j] - half) / (v[j] - v[j + 1])) * px
    return out


def outline(D, i, P, N):
    """Le même bord sur la surface : dans chaque direction, la case la plus lointaine et son éclairement."""
    l, s, _ = place(D, i, P)
    l0, s0, _ = place(D, i, np.zeros(3))
    dl, ds = (l - l0).ravel(), (s - s0).ravel()
    far = np.hypot(dl, ds) * pixel_m(D, i)
    deg = (np.degrees(np.arctan2(ds, dl)) % 360 + 0.5).astype(int) % 360
    order = np.argsort(far)
    best = np.full(360, -1)
    best[deg[order]] = order
    return far[best], (N @ D["sun"][i]).ravel()[best], np.unravel_index(best, (NY, NX))


def edge_gaps(D, r, ids, seen_edges):
    """Bord photographié moins bord de la surface, en mètres, et la case qui le porte ; NaN sans bord éclairé."""
    P, N = U * r[..., None], normals(soft(r, 2))[1]
    for i in ids:
        far, lit, cell = outline(D, i, P, N)
        gap = np.where(lit > 0.12, seen_edges[i] - far, np.nan)
        gap[np.abs(gap) > 0.22 * 1000 * D["top"].max()] = np.nan
        yield i, gap, cell


def rms(x):
    x = np.asarray(x)
    return float(np.sqrt(np.nanmean(x * x)))


F = 2  # la plaque est calculée sur une grille d'un degré
PY, PX = NY // F, NX // F
PLAT = LAT.reshape(-1, F).mean(1)


def block(a):
    return a.reshape(PY, F, PX, F).sum((1, 3))


def grown(h):
    q = np.pad(np.concatenate([h[:, -1:], h, h[:, :1]], 1), ((1, 1), (0, 0)), mode="edge")
    y, x = np.meshgrid((np.arange(NY) + 0.5) / F + 0.5, (np.arange(NX) + 0.5) / F + 0.5, indexing="ij")
    return map_coordinates(q, [y, x], order=1)


def curvature():
    """La courbure d'une carte de hauteurs, chaque rangée polaire rejoignant l'autre côté du pôle."""
    y, x = (g.ravel() for g in np.meshgrid(np.arange(PY), np.arange(PX), indexing="ij"))

    def at(y, x):
        over = (y < 0) | (y >= PY)
        return np.where(y < 0, -1 - y, np.where(y >= PY, 2 * PY - 1 - y, y)) * PX + np.where(over, x + PX // 2, x) % PX

    c = np.maximum(np.cos(PLAT)[y], 0.05)
    east, lean = 1 / c**2, -np.tan(PLAT[y]) * math.radians(F * STEP) / 2
    here = np.arange(PY * PX)
    cols = np.concatenate([at(y, x + 1), at(y, x - 1), at(y + 1, x), at(y - 1, x), here])
    vals = np.concatenate([east, east, 1 + lean, 1 - lean, -(2 * east + 2)])
    return sps.diags(np.sqrt(c)) @ sps.csr_matrix((vals, (np.tile(here, 5), cols)))


def plate(bend, height, weight):
    A = sps.diags(weight.ravel() + PULL * np.repeat(np.cos(PLAT), PX)) + STIFFNESS * bend
    x, _ = cg(A.tocsr(), (weight * height).ravel(), rtol=1e-6, maxiter=4000, M=sps.diags(1 / A.diagonal()))
    return x.reshape(PY, PX)


def calm(gap, half=4):
    """Médiane glissante le long du contour : un rocher ou une lecture ratée n'y plante pas une aiguille."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return np.where(np.isfinite(gap), np.nanmedian(np.stack([np.roll(gap, k) for k in range(-half, half + 1)]), 0), np.nan)


def surface(D, ids, r, known, best, trust, seen_edges):
    """La surface finale : relief dense pesé par l'accord des deux lots, bords des photos, puis la figure publiée."""
    top = D["top"]
    safe = binary_erosion(known, iterations=4) & (trust > 0.08)
    parts, _ = label(safe)
    safe = (parts > 0) & (np.bincount(parts.ravel())[parts] > 1500)
    w = np.where(safe, trust * np.clip((best - 0.6) / 0.4, 0.05, 1) ** 2, 0) * AREA
    ws = block(w) / F**2
    hs = block(w * (r - top) * 1000) / np.maximum(block(w), 1e-9)
    L = curvature()
    bend = L.T @ L
    g = plate(bend, hs, ws)
    for _ in range(12):
        num, den = np.zeros((PY, PX)), np.zeros((PY, PX))
        for i, gap, (y, x) in edge_gaps(D, top + grown(g) / 1000, ids, seen_edges):
            # Le seuil de clarté met tout un bord quelques mètres trop loin ou trop près : la part que la stéréo connaît le mesure.
            both = np.isfinite(gap) & safe[y, x]
            gap = calm(gap - (np.median(gap[both]) if both.sum() > 25 else 0))
            q = np.isfinite(gap)
            y, x, gap = y[q], x[q], gap[q]
            # Rien ne dépasse d'une silhouette photographiée : un point du modèle au-delà du bord pèse davantage qu'un creux.
            pull = np.where(gap < -2, 0.4, np.where(safe[y, x], 0.05, 0.15)) * min(1, 2.2 / pixel_m(D, i))
            np.add.at(num, (y // F, x // F), pull * (g[y // F, x // F] + gap)), np.add.at(den, (y // F, x // F), pull)
        g = plate(bend, (ws * hs + num) / np.maximum(ws + den, 1e-9), ws + den)
    return top + grown(g) / 1000, safe


# --- les témoins -------------------------------------------------------------------


def share(m):
    return float((m * AREA).sum() / AREA.sum())


def halves(one, two, top):
    """Deux reliefs tirés de photos différentes : leur écart sur la surface commune, et leur ressemblance, en place puis décalée."""
    (r1, k1, _), (r2, k2, _) = one, two
    k1, k2 = binary_erosion(k1, iterations=4), binary_erosion(k2, iterations=4)
    m = k1 & k2
    gap = r1 - r2
    gap = (gap - U @ np.linalg.lstsq(U[m], gap[m], rcond=None)[0]) * 1000
    like = lambda s: float(np.corrcoef(np.roll(r1 - top, s, 1)[np.roll(k1, s, 1) & k2], (r2 - top)[np.roll(k1, s, 1) & k2])[0, 1])
    far = max(like(int(s / STEP)) for s in (-24, 24))
    return np.where(m, 1 / (1 + (gap / 8) ** 2) ** 2, 0.15), dict(
        share=round(share(m), 3), medianGapM=round(float(np.median(np.abs(gap[m]))), 1), rmsGapM=round(rms(gap[m]), 1),
        reliefM=round(rms((r1 - top)[m]) * 1000, 1), likeness=round(like(0), 3), likenessShifted24Deg=round(far, 3))


def shadows(D, ids, r, known):
    """Le relief éclairé par le vrai Soleil ressemble-t-il aux photos ? Ressemblance moyenne, grandes variations de clarté retirées."""
    P, N = normals(r)
    out = []
    for i in ids:
        m = seen(D, i, r) & known
        v = eye(D, i) - P
        mu = np.clip((N * v).sum(-1) / np.linalg.norm(v, axis=-1), 0.02, 1)
        mu0 = np.clip(N @ D["sun"][i], 0, 1)
        flat = lambda a: np.where(m, a, 0) / np.maximum(soft(np.where(m, a, 0), 16) / np.maximum(soft(m.astype(float), 16), 1e-3), 1e-6)
        inner = binary_erosion(m, iterations=6)
        out.append(np.corrcoef(flat(soft(ortho(D, i, r), 1.5))[inner], flat(mu0 / (mu0 + mu))[inner])[0, 1])
    return round(float(np.mean(out)), 2)


def silhouettes(D, ids, r, seen_edges, inside=None):
    """Écart quadratique (m) entre les bords photographiés et ceux de la surface, partout ou sur les seules cases de `inside`."""
    return round(rms(np.concatenate([gap if inside is None else gap[inside[y, x]] for _, gap, (y, x) in edge_gaps(D, r, ids, seen_edges)])), 1)


def pointings(target):
    """Les visées que `stereo` a ajustées pour cette cible, ou rien."""
    if not os.path.exists(SHAPES):
        return {}
    with open(SHAPES, encoding="utf-8") as f:
        return {name: tuple(s) for name, s in json.load(f).get(target, {}).get("shift", {}).items()}


def cmd_stereo(t, a):
    t0 = time.time()
    D = survey(t)
    path = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], "stereo.npz")
    top, names = D["top"], [str(n) for n in D["name"]]
    every, split = list(range(len(names))), names.index(t["stereo"]["after"])
    lots = {"toutes les photos": every, "une sur deux": every[::2], "les autres": every[1::2]}
    got = {}
    for lot, ids in lots.items():
        say = lambda text: print(f"{lot}, {time.time() - t0:.0f} s : {text}", flush=True)
        own = dict(D)
        half, sides = {}, [[i for i in ids if (i >= split) == late] for late in (False, True)]
        for side, some in zip(("avant", "après"), sides):
            at = dict(own)
            tell = lambda text: say(f"{side}, {text}")
            r, half[side, "ties"] = tie(at, path, some, a.jobs, tell)
            half[side] = dense(at, path, some, r, a.jobs, tell)
            own["shift"] = np.where(np.isin(np.arange(len(names)), some)[:, None], at["shift"], own["shift"])
        joint, r = bridge(own, path, *sides, half["avant"], half["après"], a.jobs, say)
        got[lot] = (own, dict(before=half["avant", "ties"], after=half["après", "ties"]), joint, dense(own, path, ids, r, a.jobs, say))
    own, ties, joint, (r, known, best) = got["toutes les photos"]
    trust, two = halves(got["une sur deux"][3], got["les autres"][3], top)
    centre, (r, known, best) = centred(own, r, known, best)
    lit = {i: edges(own, i) for i in every}
    core = binary_erosion(known, iterations=6)
    alone = dict(reliefM=silhouettes(own, every, r, lit, core), publishedM=silhouettes(own, every, top, lit, core))
    final, safe = surface(own, every, r, known, best, trust, lit)
    size = lambda s: round(2000 * float(((s**3 * AREA).sum() / AREA.sum()) ** (1 / 3)))
    report = {
        "$comment": "Écrit par pnpm pose:spice stereo : visées ajustées (lignes et échantillons, en pixels de la photo) et témoins du relief.",
        "ties": ties,
        "bridge": {"allPhotos": joint, "twoSets": [got[lot][2] for lot in ("une sur deux", "les autres")]},
        "centre": centre,
        "stereoShare": round(share(safe), 2),
        "twoSets": two,
        "silhouettesNotUsed": alone,
        "silhouettesM": dict(relief=silhouettes(own, every, final, lit), published=silhouettes(own, every, top, lit)),
        "shadows": dict(relief=shadows(own, every, final, safe), published=shadows(own, every, top, safe)),
        "meanDiameterM": dict(relief=size(final), published=size(top)),
        "reliefM": [round(float(v) * 1000) for v in ((final - top).min(), (final - top).max())],
        "shift": {n: [round(float(v), 2) for v in s] for n, s in zip(names, own["shift"])},
    }
    print(json.dumps({k: v for k, v in report.items() if k not in ("$comment", "shift")}, ensure_ascii=False, indent=1))
    kept = json.load(open(SHAPES, encoding="utf-8")) if os.path.exists(SHAPES) else {}
    kept[t["id"]] = report
    with open(SHAPES, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(kept, ensure_ascii=False, indent=2) + "\n")
    # Grille d'un degré, latitude, longitude Est, rayon : la même que les formes du PDS, lue par `decimate-shape-model.mjs`.
    out = os.path.join(pk.ROOT, t["stereo"]["shape"])
    os.makedirs(os.path.dirname(out), exist_ok=True)
    la, lo = np.meshgrid(np.radians(np.arange(-90, 91)), np.radians(np.arange(0, 361)), indexing="ij")
    Q = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)
    grid = read(final, Q)[0]
    grid[0], grid[-1] = grid[0, :-1].mean(), grid[-1, :-1].mean()
    with open(out, "w", encoding="ascii", newline="\n") as f:
        for y in range(181):
            for x in range(361):
                f.write(f"{y - 90:d} {x:d} {grid[y, x]:.6f}\n")
    np.savez(os.path.join(os.path.dirname(path), "stereo-surface.npz"), r=final, known=safe, best=best, shift=own["shift"])
    print(f"forme écrite : {t['stereo']['shape']} ({time.time() - t0:.0f} s)")
