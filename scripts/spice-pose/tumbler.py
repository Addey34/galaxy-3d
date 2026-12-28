"""
Carte d'un corps qui CULBUTE (Hypérion, 2026-12-28) : aucun noyau ne dit comment il était tourné, et une photo ne renseigne pas
sur la suivante. Chaque photo reçoit donc sa propre orientation, tirée de ce qu'elle montre.

  1. La forme livrée, éclairée par le vrai Soleil, est confrontée aux contours d'une photo par passage, sous toutes les
     orientations (`posekit.blind_search`). Il en sort quelques candidates : un corps allongé se ressemble quand on le retourne,
     et la bonne n'est pas toujours en tête.
  2. `align` : la carte grandit photo par photo. Une photo entre quand une de ses candidates fait tomber ses CRATÈRES sur ceux de
     la carte déjà faite ET ses contours sur ceux de la forme. Puis chaque PASSAGE est recalé sur la carte faite par les autres
     (des photos du même jour se confirmaient entre elles, tournées de cinq degrés ensemble), et l'ensemble sur la forme. Les
     poses sont écrites dans `scripts/tumbler-poses.json`.
  3. `map` : la carte est lue À L'ENVERS (pour chaque case, le point du modèle, puis la photo à cet endroit), sans trou près des
     pôles. La clarté à grande échelle vient de toutes les photos, le détail de la plus fine à chaque endroit.

Le jugement par les cratères ignore l'ombrage du modèle (2026-12-28). Une première version comparait la photo au modèle éclairé ET
habillé de la carte : les contours et les grandes ombres suffisaient à donner 0,6 à une orientation fausse, et trois passages sur
sept étaient posés sans preuve. Des cratères seuls ne suffisent pas non plus : une orientation aux contours faux a atteint 7,9 fois
le bruit. Une fois tout réglé, une photo vaut 13 fois le bruit (médiane) sur la carte des autres passages.

Le témoin : deux lots de photos prises à des années d'écart, sous une autre lumière, doivent montrer les mêmes cratères aux
mêmes endroits, et ne plus se ressembler dès qu'on décale l'un des deux de quelques degrés. Trois angles par photo ne suffisent pas
à faire coïncider des centaines de cratères : il faut que ce soit le même sol.
"""
import json
import math
import os
import time

import numpy as np
from scipy.ndimage import binary_erosion, binary_fill_holes, binary_opening, distance_transform_edt, gaussian_filter
from scipy.ndimage import gaussian_laplace, map_coordinates, median_filter, uniform_filter
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation

import posekit as pk

NX, NY = 2048, 1024
STEP = 360 / NX
MAX_SLIP = 2.5  # degrés de grand cercle
POSES = os.path.join(pk.ROOT, "scripts", "tumbler-poses.json")
LAT = np.radians(90 - (np.arange(NY) + 0.5) * STEP)
LON = np.radians(-180 + (np.arange(NX) + 0.5) * STEP)
COS = np.maximum(np.cos(LAT), 0.03)
AREA = np.cos(LAT)[:, None] * np.ones((1, NX))
W = {}  # propre à chaque processus : modèle, cases, échantillon dense


def cache(t, *parts):
    path = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


def short(name):
    """`COISS_2014/data/…/N1506351439_1_CALIB` : le numéro de la photo suffit à la nommer."""
    return os.path.basename(name).split("_")[0]


# --- la carte, case par case ------------------------------------------------


def cells(mesh):
    """Pour chaque case, le point du modèle le plus LOIN du centre dans cette direction, et sa normale lissée."""
    cl, sl = np.cos(LAT), np.sin(LAT)
    best, normal = np.zeros((NY, NX)), np.zeros((NY, NX, 3))
    V, Q = mesh.pos, mesh.nor
    r = np.linalg.norm(V, axis=1)
    vla, vlo = np.degrees(np.arcsin(V[:, 2] / r)), np.degrees(np.arctan2(V[:, 1], V[:, 0]))
    for t in mesh.tri:
        la, lo = vla[t], vlo[t]
        i0, i1 = int((90 - la.max()) / STEP) - 2, int((90 - la.min()) / STEP) + 3
        if np.abs(la).max() > 84:
            i0, i1 = (0, i1) if la[0] > 0 else (i0, NY)
            js = np.arange(NX)
        else:
            if np.ptp(lo) > 180:
                lo = np.where(lo < 0, lo + 360, lo)
            js = np.arange(int((lo.min() + 180) / STEP) - 2, int((lo.max() + 180) / STEP) + 3) % NX
        rows = np.arange(max(0, i0), min(NY, i1))
        c, s = cl[rows][:, None], sl[rows][:, None]
        d = np.stack([c * np.cos(LON[js]), c * np.sin(LON[js]), s * np.ones(len(js))], -1)
        a, b, e = V[t]
        e1, e2 = b - a, e - a
        p = np.cross(d, e2)
        det = p @ e1
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        u = -(p @ a) * inv
        q = np.cross(-a, e1)
        v = (d @ q) * inv
        far = float(e2 @ q) * inv
        hit = ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (far > 0)
        ii, jj = np.nonzero(hit)
        better = far[ii, jj] > best[rows[ii], js[jj]]
        ii, jj = ii[better], jj[better]
        best[rows[ii], js[jj]] = far[ii, jj]
        w1, w2 = u[ii, jj][:, None], v[ii, jj][:, None]
        normal[rows[ii], js[jj]] = (1 - w1 - w2) * Q[t[0]] + w1 * Q[t[1]] + w2 * Q[t[2]]
    d = np.stack([cl[:, None] * np.cos(LON), cl[:, None] * np.sin(LON), sl[:, None] * np.ones(NX)], -1)
    N = normal.reshape(-1, 3)
    return (d * best[..., None]).reshape(-1, 3), N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def sample(P, N, dense, spacing, cam, B, g, image, shift, max_angle=74.0, limb_px=3):
    """Réflectance sans l'ombrage du modèle (Lommel-Seeliger) et poids, par case ; 0 : la photo ne montre pas cette case."""
    Pd, Nd = dense
    sb = B @ g["sun"]
    sb /= np.linalg.norm(sb)
    lit = pk.shadow_mask(np.concatenate([Pd, P]), np.concatenate([Nd, N]), sb, 1.6 * spacing)[len(Pd):]
    M = g["R"] @ B.T
    Xd, X = Pd @ M.T + g["R"] @ g["p"], P @ M.T + g["R"] @ g["p"]
    on = lambda X, axis, k: k * (X @ axis) / (X @ cam.boresight)
    px = g["d"] / cam.kl
    cell = max(2.0, 2.2 * spacing / px)
    ld, sd = on(Xd, cam.line_axis, cam.kl), on(Xd, cam.sample_axis, cam.ks)
    l, s = on(X, cam.line_axis, cam.kl), on(X, cam.sample_axis, cam.ks)
    l0, s0 = min(ld.min(), l.min()) - 1, min(sd.min(), s.min()) - 1
    w = int((max(sd.max(), s.max()) - s0) / cell) + 2
    key = lambda l, s: ((l - l0) / cell).astype(np.int64) * w + ((s - s0) / cell).astype(np.int64)
    kd, k = key(ld, sd), key(l, s)
    front = np.full(max(kd.max(), k.max()) + 1, np.inf)
    np.minimum.at(front, kd, Xd @ cam.boresight)
    mu = -((N @ M.T) * X).sum(1) / np.linalg.norm(X, axis=1)
    mu0 = N @ sb
    c = math.cos(math.radians(max_angle))
    seen = ((X @ cam.boresight) <= front[k] + 2.2 * cell * px + 0.8) & (mu > c) & (mu0 > c) & lit
    li, sa = cam.lines / 2 + l + shift[0] - 0.5, cam.samples / 2 + s + shift[1] - 0.5
    seen &= (li > 2) & (li < cam.lines - 3) & (sa > 2) & (sa < cam.samples - 3)
    disc = binary_erosion(binary_fill_holes(image > 0.12 * np.percentile(image, 99)), iterations=limb_px)
    idx = np.nonzero(seen)[0]
    idx = idx[disc[np.round(li[idx]).astype(int), np.round(sa[idx]).astype(int)]]
    value = map_coordinates(image, [li[idx], sa[idx]], order=1)
    refl, weight = np.zeros(len(P)), np.zeros(len(P))
    refl[idx] = np.maximum(value, 1e-6) * (mu0[idx] + mu[idx]) / mu0[idx]
    weight[idx] = mu0[idx] * mu[idx] / px**2
    return refl.reshape(NY, NX), weight.reshape(NY, NX)


class Pile:
    """La réunion de plusieurs photos, chacune ramenée à la clarté des autres ; on peut en retirer une."""

    def __init__(self, samples, power=1.5):
        self.s, self.power, self.gain = samples, power, {}
        self.num, self.den, self.count = np.zeros((NY, NX)), np.zeros((NY, NX)), np.zeros((NY, NX), int)
        todo = sorted(samples, key=lambda n: samples[n]["px"])
        while todo:
            cur = self.mean()
            share = [((cur > 0) & (samples[n]["v"] > 0)).sum() for n in todo]
            n = todo.pop(int(np.argmax(share)) if self.gain else 0)
            both = (cur > 0) & (samples[n]["v"] > 0)
            self.gain[n] = float(np.median(cur[both] / samples[n]["v"][both])) if both.sum() > 800 else 1.0
            v, w = self._part(n)
            self.num += v * w
            self.den += w
            self.count += w > 0

    def _part(self, n):
        v = self.s[n]["v"].astype(float)
        return self.gain[n] * v, np.where(v > 0, self.s[n]["w"].astype(float) ** self.power, 0)

    def mean(self, without=()):
        num, den, count = self.num, self.den, self.count
        for n in without:
            v, w = self._part(n)
            num, den, count = num - v * w, den - w, count - (w > 0)
        return np.where((count > 0) & (den > 0), num / np.maximum(den, 1e-30), 0)


# --- les cratères d'une photo contre ceux de la carte -------------------------


class Eye:
    """Une photo prête à être confrontée à une orientation : par les contours de la forme, et par les cratères de la carte."""

    def __init__(self, mesh, cam, g, image, across=130):
        px = g["d"] / cam.kl
        size = 2 * np.linalg.norm(mesh.pos, axis=1).max()
        self.b = max(1, int(round(size / px / across)))
        self.g, self.cam = g, cam
        # Un regroupement entier ne tombe pas juste : les échelles du filtre gardent la même taille au sol.
        k = size / (px * self.b) / across
        self.fine, self.wide = 0.9 * k, 5 * k
        o = pk.binimg(image, (self.b, self.b))
        disc = binary_erosion(binary_fill_holes(o > 0.12 * np.percentile(o, 99.5)), iterations=2)
        self.reach = max(3, 60 // self.b)
        ys, xs = np.nonzero(disc)
        m = self.reach + 6
        self.box = slice(max(0, ys.min() - m), ys.max() + m), slice(max(0, xs.min() - m), xs.max() + m)
        o, self.disc = o[self.box], disc[self.box].astype(float)
        self.relief = self._relief(o, disc[self.box])
        self.edges = np.conj(np.fft.rfft2(gaussian_laplace(o / np.percentile(o, 99.7), 1.4), [2 * n for n in o.shape]))
        self.scene = pk.make_scene(mesh, px * self.b, 2.2)

    def _relief(self, a, m):
        """Ce qui est plus petit qu'un grand cratère : l'image divisée par sa version floue, là où elle existe."""
        f = lambda s: gaussian_filter(np.where(m, a, 0), s) / np.maximum(gaussian_filter(m.astype(float), s), 1e-3)
        return np.where(m, np.clip(f(self.fine) / np.maximum(f(self.wide), 1e-6) - 1, -0.6, 0.6), 0)

    def wear(self, chart):
        P = self.scene.P
        i = ((90 - np.degrees(np.arcsin(P[:, 2] / np.linalg.norm(P, axis=1)))) / STEP).astype(int)
        j = ((np.degrees(np.arctan2(P[:, 1], P[:, 0])) + 180) / STEP).astype(int)
        self.tone = chart[np.clip(i, 0, NY - 1), np.clip(j, 0, NX - 1)]
        return self

    def look(self, B, craters=True):
        """(cratères, contours, cases communes, visée) : les contours fixent la visée, les cratères sont jugés à une case près."""
        sb = B @ self.g["sun"]
        sb /= np.linalg.norm(sb)
        k, idx, mu, H, Wd = pk.project(self.scene, self.cam, B, self.g, (self.b, self.b))
        mu0 = np.clip(self.scene.N[idx] @ sb, 0, 1)
        count = np.bincount(k, minlength=H * Wd)
        on = lambda w: np.bincount(k, weights=w, minlength=H * Wd).reshape(H, Wd)[self.box]
        n = count.reshape(H, Wd)[self.box]
        shaded = gaussian_laplace(on(mu0 / (mu0 + np.clip(mu, 0, 1) + 1e-9)) / np.maximum(n, 1), 1.4)
        h, w = shaded.shape
        c = np.fft.irfft2(np.conj(np.fft.rfft2(shaded, (2 * h, 2 * w)) * self.edges), (2 * h, 2 * w))
        q = self.reach
        c = np.roll(np.roll(c, q, 0), q, 1)[: 2 * q + 1, : 2 * q + 1]
        i, j = np.unravel_index(np.argmax(c), c.shape)
        limb = float(c[i, j] / np.sqrt((shaded**2).sum() * (np.abs(self.edges) ** 2).sum() / (2 * h * w) + 1e-12))
        i, j = i - q, j - q
        if not craters:
            return 0.0, limb, 0, (i, j)
        t = self.tone[idx]
        known = (t > 0) & (mu0 > 0.25) & (mu > 0.3)
        kn = on(known.astype(float))
        mask = binary_erosion(kn / np.maximum(n, 1) > 0.7)
        if mask.sum() < 350:
            return 0.0, limb, 0, (i, j)
        tone = self._relief(on(t * known) / np.maximum(kn, 1), mask)
        best = 0.0, limb, 0, (i, j)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                O, K = (np.roll(a, (-i - di, -j - dj), (0, 1)) for a in (self.relief, self.disc))
                m = mask * K
                common = float(m.sum())
                if common < 350:
                    continue
                r = float((O * tone * m).sum()) / math.sqrt((O * O * m).sum() * (tone * tone * m).sum() + 1e-12)
                # En multiples du bruit : une ressemblance de hasard vaut un sur racine du nombre de taches indépendantes.
                z = r * math.sqrt(common / (4 * math.pi * self.fine**2))
                if z > best[0]:
                    best = z, limb, int(common), (i + di, j + dj)
        return best

    def fit(self, B0, step, turns=70):
        turn = lambda v: Rotation.from_rotvec(np.radians(v)).as_matrix() @ B0
        start = np.vstack([np.zeros(3), step * np.eye(3)]) - step / 4
        m = minimize(lambda v: -self.look(turn(v))[0], np.zeros(3), method="Nelder-Mead",
                     options=dict(initial_simplex=start, xatol=0.03, fatol=5e-3, maxiter=turns))
        return turn(m.x)


# --- le travail d'un processus --------------------------------------------------


def _start(t):
    mesh = pk.load_model(t["body"])
    spacing = 0.8 * mesh.volume_radius()[0] / 135
    W.update(t=t, mesh=mesh, cells=cells(mesh), spacing=spacing, dense=mesh.sample(spacing), frames={}, eyes={})


def _frame(name):
    if name not in W["frames"]:
        import spiceypy as sp

        cam, geo, imgs = pk.geometry(sp, dict(W["t"], images=[name]))
        sp.kclear()
        W["frames"][name] = cam, geo[0], median_filter(imgs[0], 3)
    return W["frames"][name]


def _eye(name, across):
    key = name, across
    if key not in W["eyes"]:
        # Une photo prête pèse des dizaines de mégaoctets : chaque processus n'en garde que les douze dernières.
        while len(W["eyes"]) >= 12:
            W["eyes"].pop(next(iter(W["eyes"])))
        cam, g, image = _frame(name)
        W["eyes"][key] = Eye(W["mesh"], cam, g, image, across)
    return W["eyes"][key]


def _chart(turn, chart):
    """La carte du tour, lue une fois par processus : huit mégaoctets par tâche coûteraient plus que le calcul."""
    if W.get("chart", (None,))[0] != (turn, chart):
        W["chart"] = (turn, chart), pk.fill_small_gaps(np.load(chart).astype(float), 5)
    return W["chart"][1]


def _enter(job):
    """Une orientation candidate d'une photo, affinée sur la carte : `across` cases en travers du corps, au pas de `step` degrés."""
    name, B0, turn, path, across, step = job
    eye = _eye(name, across).wear(_chart(turn, path))
    B = eye.fit(np.array(B0), step)
    z, limb, common, _ = eye.look(B)
    return dict(name=name, B=B.tolist(), score=round(z, 2), limb=round(limb, 3), common=common)


def turn_of(blocks):
    """La rotation du corps qui explique au mieux des glissements locaux mesurés sur la carte : moindres carrés sur la sphère, en
    écartant ce qui n'y obéit pas (la vraie surface s'écarte du modèle lisse). En degrés, avec le reste médian."""
    y, x, dy, dx, w = np.array(blocks, float).T
    la, lo = np.radians(90 - (y + 0.5) * STEP), np.radians((x + 0.5) * STEP - 180)
    p = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], 1)
    north = np.stack([-np.sin(la) * np.cos(lo), -np.sin(la) * np.sin(lo), np.cos(la)], 1)
    east = np.stack([-np.sin(lo), np.cos(lo), np.zeros_like(lo)], 1)
    d = np.radians(STEP) * (-dy[:, None] * north + (dx * np.cos(la))[:, None] * east)
    w = w * np.cos(la)
    for _ in range(6):
        turn = np.linalg.solve(np.einsum("i,ijk->jk", w, np.eye(3) - p[:, :, None] * p[:, None, :]), (w[:, None] * np.cross(p, d)).sum(0))
        rest = np.linalg.norm(d - np.cross(turn, p), axis=1)
        w = np.array(blocks, float)[:, 4] * np.cos(la) / (1 + (rest / (1.5 * np.median(rest) + 1e-9)) ** 2)
    return np.degrees(turn), float(np.degrees(np.median(rest)))


def _settle(job):
    """De combien tourner une photo, ou tout un passage, pour que ses taches tombent sur celles des autres passages."""
    label, chart, turn, path = job
    blocks = []
    pk.local_offsets(_chart(turn, path), pk.fill_small_gaps(chart.astype(float), 5), STEP, window_deg=7, reach_deg=3, every_deg=3, min_r=0.45, blocks=blocks)
    if len(blocks) < 40:
        return label, np.zeros(3), 0.0, len(blocks)
    return (label, *turn_of(blocks), len(blocks))


def _judge(job):
    """Ce que vaut une photo sur la carte des autres passages, là où elle est, sans rien chercher."""
    name, B, turn, path = job
    z, limb, common, _ = _eye(name, 230).wear(_chart(turn, path)).look(np.array(B))
    return dict(name=name, score=round(z, 2), limb=round(limb, 3), common=common)


def _block(job):
    """Les photos d'un même passage, tournées ENSEMBLE sur la carte faite sans elles. Sans cela deux photos prises à dix minutes
    d'écart se donnent raison : celles d'août 2011 tenaient ainsi à 5 degrés de leur place, à vingt fois le bruit (2026-12-28)."""
    names, Bs, turn, path = job
    turned = lambda v: Rotation.from_rotvec(np.radians(v)).as_matrix()
    chart, Bs, total = _chart(turn, path), [np.array(B) for B in Bs], np.zeros(3)
    for across, step, few in ((70, 5.0, 4), (130, 1.5, 3), (230, 0.7, 2)):
        pick = sorted({round(k) for k in np.linspace(0, len(names) - 1, few)})
        eyes = [(_eye(names[k], across).wear(chart), turned(total) @ Bs[k]) for k in pick]
        cost = lambda v: -sum(e.look(turned(v) @ B)[0] for e, B in eyes)
        start = np.vstack([np.zeros(3), step * np.eye(3)]) - step / 4
        m = minimize(cost, np.zeros(3), method="Nelder-Mead", options=dict(initial_simplex=start, xatol=0.05, fatol=2e-2, maxiter=45))
        if m.fun < min(cost(np.zeros(3)), -1e-6):
            total = Rotation.from_matrix(turned(m.x) @ turned(total)).as_rotvec(degrees=True)
    out, gain = [], 0.0
    for name, B in zip(names, Bs):
        eye = _eye(name, 230).wear(chart)
        z, limb, common, _ = eye.look(turned(total) @ B)
        gain += (z - eye.look(B)[0]) / len(names)
        out.append(dict(name=name, B=(turned(total) @ B).tolist(), score=round(z, 2), limb=round(limb, 3), common=common))
    return out, round(float(np.linalg.norm(total)), 2), round(gain, 1)


def _limb(job):
    name, B = job
    return _eye(name, 130).look(np.array(B), craters=False)[1]


def _aim(job):
    """La visée au dixième de pixel, par les contours au plus fin."""
    name, B = job
    cam, g, image = _frame(name)
    size = 2 * np.linalg.norm(W["mesh"].pos, axis=1).max() / (g["d"] / cam.kl)
    eye = _eye(name, min(420, size))
    i, j = eye.look(np.array(B), craters=False)[3]
    return name, [int(i * eye.b), int(j * eye.b)]


def _sample(job):
    name, B, shift = job
    cam, g, image = _frame(name)
    v, w = sample(*W["cells"], W["dense"], W["spacing"], cam, np.array(B), g, image, shift)
    if (v > 0).sum() > 500:
        v = v / np.median(v[v > 0])
    phase = math.degrees(math.acos(np.clip((-g["p"] / g["d"]) @ (g["sun"] / np.linalg.norm(g["sun"])), -1, 1)))
    return name, dict(v=v.astype(np.float32), w=w.astype(np.float32), phase=phase, px=g["d"] / cam.kl, et=g["et"])


# --- les commandes ----------------------------------------------------------------


def blind(t, name, jobs):
    """Les orientations que les contours d'UNE photo permettent, gardées en cache ; la bonne en est, pas toujours la première."""
    import spiceypy as sp

    path = cache(t, "blind", f"{short(name)}.json")
    if os.path.exists(path):
        return json.load(open(path))
    t0 = time.time()
    mesh = pk.load_model(t["body"])
    cam, geo, imgs = pk.geometry(sp, dict(t, images=[name]))
    imgs = [median_filter(imgs[0], 3)]
    size = 2 * np.linalg.norm(mesh.pos, axis=1).max() / (geo[0]["d"] / cam.kl)
    coarse, fine = max(1, round(size / 28)), max(1, round(size / 110))
    reach = (max(60, 8 * fine),) * 2
    scorer = lambda b, sigma: pk.Scorer(mesh, cam, geo, imgs, (b, b), sigma, 0.0, reach, 3)
    found = pk.blind_search(scorer(coarse, 1), scorer(fine, 1.5), poles=300, wstep=12, keep=8, jobs=jobs, log=lambda s: None)
    out = [dict(score=round(r["score"], 4), B=pk.bmat(*r["x"]).tolist()) for r in found]
    json.dump(out, open(path, "w"), indent=1)
    print(f"  {short(name)} : contours {[round(r['score'], 2) for r in out]}, {time.time() - t0:.0f} s", flush=True)
    return out


def coverage(v):
    return float((AREA * (v > 0)).sum() / AREA.sum())


def pool(t, jobs):
    from concurrent.futures import ProcessPoolExecutor

    # Un seul fil d'algèbre par processus : dix processus qui en ouvrent seize chacun vont dix fois moins vite.
    for v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[v] = "1"
    return ProcessPoolExecutor(min(10, jobs), initializer=_start, initargs=(t,))


def _when(name):
    return short(name), _frame(name)[1]["et"]


def cmd_align(t, a):
    s = t["tumbling"]
    names = {short(n): n for n in t["images"]}
    known = json.load(open(POSES))[t["id"]]["photos"] if os.path.exists(POSES) and not a.scratch else {}
    poses = {n: dict(B=pk.bmat(*known[n]["pose"]).tolist()) for n in names if n in known}
    seeds = {n: [c["B"] for c in blind(t, names[n], a.jobs)] for n in s["seeds"] if n not in poses}
    if not poses:
        # Rien de connu : la première graine porte la carte de départ, à sa meilleure orientation de contours.
        poses[s["seeds"][0]] = dict(B=seeds[s["seeds"][0]][0])
    t0, samples = time.time(), {}
    with pool(t, a.jobs) as ex:
        when = dict(ex.map(_when, names.values()))

        def draw(which):
            which = list(which)
            for name, shift in ex.map(_aim, [(names[n], poses[n]["B"]) for n in which]):
                poses[short(name)]["shiftPx"] = shift
            for name, out in ex.map(_sample, [(names[n], poses[n]["B"], poses[n]["shiftPx"]) for n in which]):
                samples[short(name)] = out

        def save(chart, label):
            path = cache(t, "charts", f"{label}.npy")
            np.save(path, chart.astype(np.float32))
            return path

        def candidates(n):
            """La pose de la photo voisine dans le temps, tournée d'autant que le corps a pu tourner ; sinon, la recherche à l'aveugle."""
            near = min(poses, key=lambda m: abs(when[m] - when[n]))
            days = (when[n] - when[near]) / 86400
            if abs(days) > 0.6:
                return seeds.get(n, [])
            turns = (0, 1, -1) if abs(days) * s["spinDegPerDay"] > 4 else (0,)
            axis = np.radians(s["spinDegPerDay"] * days) * np.array(s["spinAxis"], float)
            return [(Rotation.from_rotvec(k * axis).as_matrix() @ np.array(poses[near]["B"])).tolist() for k in turns]

        def anchor():
            """L'ensemble des photos, d'un bloc, sur la forme : les contours de toutes, sous une seule rotation commune."""
            turn = lambda v: Rotation.from_rotvec(np.radians(v)).as_matrix()
            cost = lambda v: -sum(ex.map(_limb, [(names[n], (turn(v) @ np.array(poses[n]["B"])).tolist()) for n in poses], chunksize=3))
            m = minimize(cost, np.zeros(3), method="Nelder-Mead", options=dict(initial_simplex=np.vstack([np.zeros(3), 2 * np.eye(3)]), xatol=0.05, fatol=1e-3, maxiter=60))
            for n in poses:
                poses[n]["B"] = (turn(m.x) @ np.array(poses[n]["B"])).tolist()
            print(f"  l'ensemble tourne de {np.linalg.norm(m.x):.2f} deg pour suivre la forme, contours moyens {-m.fun / len(poses):.3f}", flush=True)
            draw(poses)

        draw(poses)
        turn = 0
        while True:
            waiting = {n: c for n in names if n not in poses and (c := candidates(n))}
            if not waiting:
                break
            turn += 1
            pile = Pile(samples).mean()
            path = save(pile, "all")
            # Toutes les candidates au plus grossier, puis les meilleures seulement, de plus en plus fin.
            pool_of = {n: [dict(name=names[n], B=B) for B in c] for n, c in waiting.items()}
            for across, step, keep in ((70, 5.0, 4), (130, 1.5, 3), (230, 0.7, 1)):
                jobs = [(r["name"], r["B"], turn, path, across, step) for rs in pool_of.values() for r in rs]
                pool_of = {n: [] for n in waiting}
                for r in ex.map(_enter, jobs):
                    pool_of[short(r["name"])].append(r)
                if keep == 1:
                    # Une ressemblance de cratères sous un mauvais contour a déjà valu 7,9 : les deux preuves sont exigées ensemble.
                    for n, rs in pool_of.items():
                        limb = max(r["limb"] for r in rs)
                        pool_of[n] = [r for r in rs if r["limb"] > 0.7 * limb]
                pool_of = {n: sorted(rs, key=lambda r: -r["score"])[:keep] for n, rs in pool_of.items()}
            tried = {n: rs[0] for n, rs in pool_of.items()}
            entered = [n for n, r in tried.items() if r["score"] >= s["enterScore"]]
            print(f"carte de {len(samples)} photos, {coverage(pile):.1%} de la surface, {time.time() - t0:.0f} s : "
                  + ", ".join(f"{n} {r['score']}{' ENTRE' if n in entered else ''}" for n, r in sorted(tried.items())), flush=True)
            if not entered:
                break
            for n in entered:
                poses[n] = tried[n]
            draw(entered)
            with open(cache(t, "growing.json"), "w") as f:
                json.dump({n: dict(B=p["B"], shiftPx=p["shiftPx"], score=p.get("score")) for n, p in poses.items()}, f)
        passes, last = [], None
        for n in sorted(poses, key=lambda n: when[n]):
            if last is None or when[n] - last > 86400:
                passes.append([])
            passes[-1].append(n)
            last = when[n]

        def blocks(turn):
            """Les petits écarts d'un coup ; les grands UN PAR UN, celui qui y gagne le plus d'abord, puis la carte est refaite. Corrigés
            ensemble, août 2011 et mai 2015 ont fait chacun le chemin de l'autre et se sont croisés (2026-12-28)."""
            todo = passes
            while todo:
                turn, pile, wide = turn + 0.01, Pile(samples), []
                jobs = [([names[n] for n in p], [poses[n]["B"] for n in p], turn, save(pile.mean(p), f"without-{p[0]}")) for p in todo]
                found = sorted(zip(todo, ex.map(_block, jobs)), key=lambda f: -f[1][2])
                print("  chaque passage sur la carte des autres : " + ", ".join(f"{p[0]} {deg} deg ({gain:+})" for p, (_, deg, gain) in found), flush=True)
                moved = []
                for p, (out, deg, gain) in found:
                    if gain < 0.3:
                        continue
                    if deg > 1.5 and wide:
                        wide.append(p)
                        continue
                    if deg > 1.5:
                        wide.append(p)
                    for r in out:
                        poses[short(r["name"])] = r
                    moved += p
                draw(moved)
                todo = wide[1:]

        turn += 1
        blocks(turn)
        anchor()
        def settle(groups, turn, others):
            """Les derniers écarts, sous le degré : mesurés d'un coup sur des centaines de taches, au lieu d'être cherchés."""
            pile, part = Pile(samples), {g[0]: Pile({n: samples[n] for n in g}).mean() for g in groups}
            jobs = [(g[0], part[g[0]].astype(np.float32), turn, save(pile.mean(others(g)), f"without-{g[0]}")) for g in groups]
            told = []
            for g, (_, v, rest, blocks) in zip(groups, ex.map(_settle, jobs)):
                for n in g:
                    poses[n]["B"] = (Rotation.from_rotvec(np.radians(v)).as_matrix() @ np.array(poses[n]["B"])).tolist()
                told.append((float(np.linalg.norm(v)), rest, blocks, g[0]))
            draw(poses)
            print(f"  {len(groups)} rotations mesurées, {time.time() - t0:.0f} s : " + ", ".join(f"{n} {d:.2f} deg ({b} taches, reste {r:.2f})" for d, r, b, n in told), flush=True)

        for k in range(a.rounds):
            turn += 1
            settle([p for p in passes], turn, lambda g: g)
            turn += 1
            settle([[n] for n in poses], turn, lambda g: g)
        turn += 1
        settle([p for p in passes], turn, lambda g: g)
        for r in ex.map(_judge, [(names[p[k]], poses[p[k]]["B"], turn, cache(t, "charts", f"without-{p[0]}.npy")) for p in passes for k in range(len(p))]):
            poses[short(r["name"])] |= r
        scores = {n: {k: r[k] for k in ("score", "limb", "common")} for n, r in poses.items()}
        anchor()
    photos = {}
    for n in sorted(poses):
        r = scores[n]
        print(f"  {n} : cratères {r['score']} fois le bruit sur la carte des AUTRES passages, contours {r['limb']}, {r['common']} cases communes")
        photos[n] = dict(pose=[round(float(x), 3) for x in angles(np.array(poses[n]["B"]))], shiftPx=poses[n]["shiftPx"], craters=r["score"])
    out = json.load(open(POSES)) if os.path.exists(POSES) else {}
    if a.scratch and t["id"] in out:
        # Refaire tout à zéro sert à JUGER les poses publiées : les deux jeux sont comparés, le fichier n'est pas touché.
        gaps = {n: round(pk.angle_between(pk.bmat(*p["pose"]), np.array(poses[n]["B"])), 2) for n, p in out[t["id"]]["photos"].items() if n in poses}
        print("écart aux poses publiées, en degrés :", gaps)
        return
    out[t["id"]] = dict(body=t["body"], photos=photos, left=sorted(set(names) - set(poses)))
    with open(POSES, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(out, indent=2) + "\n")


def angles(B):
    """L'inverse de `posekit.bmat` : ascension droite et déclinaison du pôle, angle du méridien, en degrés."""
    pole = B[2]
    ra, dec = math.degrees(math.atan2(pole[1], pole[0])) % 360, math.degrees(math.asin(np.clip(pole[2], -1, 1)))
    turn = B @ pk.bmat(ra, dec, 0).T
    return ra, dec, math.degrees(math.atan2(turn[0, 1], turn[0, 0])) % 360


def _blur(a, deg):
    """Un flou de `deg` degrés sur la SPHÈRE : sa largeur en longitude grandit vers les pôles."""
    out, s, pad = np.zeros_like(a), deg / STEP, int(3.2 * deg / STEP) + 2
    for y in range(0, NY, 32):
        y1, lo = min(NY, y + 32), max(0, y - pad)
        band = a[lo:min(NY, y1 + pad)]
        out[y:y1] = gaussian_filter(band, (s, min(s / COS[(y + y1) // 2], NX / 5)), mode=("nearest", "wrap"))[y - lo:y1 - lo]
    return out


def _inside(ok):
    """La distance au bord de ce qui est vu, en degrés."""
    d = distance_transform_edt(np.hstack([ok] * 3))[:, NX:2 * NX]
    return d * STEP * np.minimum(1, COS[:, None] * 1.5)


def _offsets(job):
    """De combien une photo glisse localement sur la carte des autres : le modèle est lisse, deux points de vue ne s'y superposent
    pas. En degrés de grand cercle, jamais plus de `MAX_SLIP`."""
    n, v, others = job
    ok = (v > 0.12) & (v < 2.6)
    field, r0, r1, blocks = pk.local_offsets(others, np.where(ok, v, 0), STEP, window_deg=7, reach_deg=3, every_deg=4, min_r=0.45)
    if field is None or blocks < 40:
        return n, None, f"{blocks} blocs communs, laissée où sa pose la met"
    size = np.hypot(field[0], field[1] * COS[:, None]) * STEP
    held = np.minimum(1, MAX_SLIP / np.maximum(size, 1e-6))
    told = f"{blocks} blocs, ressemblance {r0:.2f} puis {r1:.2f}, glissement médian {np.median(size[ok]):.2f} deg"
    return n, [(f * held).astype(np.float32) for f in field], told


def _slide(s, field):
    """La photo, glissée ; sans les ombres et les bords que le modèle ne résout pas."""
    v, w = s["v"].astype(float), s["w"].astype(float)
    ok = (v > 0.12) & (v < 2.6)
    # Une paroi raide n'est vue que par points, un pixel sur deux passant derrière l'autre : ce semis n'est pas du sol vu.
    ok = binary_opening(ok & (uniform_filter(ok.astype(float), 7, mode=("nearest", "wrap")) > 0.72), iterations=2)
    if field is not None:
        yy, xx = np.mgrid[0:NY, 0:NX]
        where = [np.clip(yy - field[0], 0, NY - 1), xx - field[1] + NX]
        at = lambda a: map_coordinates(np.hstack([a] * 3), where, order=1)
        v, w, ok = at(np.where(ok, v, 0)), at(w), at(ok.astype(float)) > 0.98
    return dict(s, v=np.where(ok, v, 0).astype(np.float32), w=np.where(ok, w, 0).astype(np.float32))


def _parts(job):
    """Une photo prête à entrer dans la carte : sa clarté à grande échelle, son détail, et ce qu'elle vaut à chaque endroit."""
    n, s, field = job
    s = _slide(s, field)
    v, w, ok = s["v"].astype(float), s["w"].astype(float), s["v"] > 0
    low = _blur(v, 3) / np.maximum(_blur(ok.astype(float), 3), 1e-4)
    feather = np.clip(_inside(ok) / 4, 0, 1)
    shade = np.clip(np.sqrt(np.maximum(w, 0)) * s["px"], 0, 1)
    rank = s["px"] * (1 + max(0, s["phase"] - 25) / 45)
    sharp = np.where(ok, (feather * shade**1.5 / rank) ** 5, 0)
    broad = np.where(ok, feather * shade**2 * math.exp(-s["phase"] / 30), 0)
    return [a.astype(np.float32) for a in (np.where(ok, v / np.maximum(low, 1e-3), 0), sharp, low, broad, feather * shade)]


def compose(ex, samples, log=lambda m: None):
    """La carte : clarté à grande échelle de toutes les photos, détail de la plus fine à chaque endroit."""
    fields = dict.fromkeys(samples)
    for turn in range(2):
        pile = Pile({n: _slide(s, fields[n]) for n, s in samples.items()})
        for n, field, told in ex.map(_offsets, [(n, samples[n]["v"], pile.mean([n])) for n in samples]):
            fields[n] = field
            if turn == 1:
                log(f"{n} : {samples[n]['px']:.2f} km par pixel, phase {samples[n]['phase']:.0f}, {told}")
    order = sorted(samples, key=lambda n: samples[n]["px"])
    num, den, lnum, lden, sure = (np.zeros((NY, NX)) for _ in range(5))
    for det, sharp, low, broad, firm in ex.map(_parts, [(n, samples[n], fields[n]) for n in order]):
        num += det.astype(float) * sharp
        den += sharp
        sure = np.maximum(sure, firm)
        cur = np.where(lden > 0, lnum / np.maximum(lden, 1e-30), 0)
        both = (cur > 0) & (broad > 0.05)
        gain = float(np.median(cur[both] / low[both])) if both.sum() > 1500 else 1.0
        lnum += gain * low.astype(float) * broad
        lden += broad
    seen = (den > 1e-12) & (lden > 0)
    detail, low = np.where(seen, num / np.maximum(den, 1e-30), 1), np.where(seen, lnum / np.maximum(lden, 1e-30), 0)
    # Vue seulement en rasant, ou au bord d'une photo : la clarté de son voisinage, sans le faux relief des coutures.
    sure = np.where(seen, np.clip(sure / 0.35, 0, 1), 0)
    sure = np.minimum(sure, _blur(sure, 0.4)) * seen
    near = sum(k * _blur(low * sure, d) for d, k in ((1.5, 1), (6, 1e-3))) / np.maximum(sum(k * _blur(sure, d) for d, k in ((1.5, 1), (6, 1e-3))), 1e-9)
    log(f"vu seulement en rasant : {(AREA * (seen & (sure < 0.5))).sum() / AREA.sum():.1%} de la surface")
    return 1 + (detail - 1) * sure, np.where(seen, sure * low + (1 - sure) * near, 0), seen


def _place(job):
    """Un point relevé sur une photo, en latitude et longitude du modèle livré : le point du modèle le plus proche de l'œil à ce pixel."""
    label, name, pose, shift, line, sample = job
    cam, g, _ = _frame(name)
    P, N = W["dense"]
    M = g["R"] @ pk.bmat(*pose).T
    X = P @ M.T + g["R"] @ g["p"]
    ahead = X @ cam.boresight
    far = np.hypot(cam.lines / 2 + cam.kl * (X @ cam.line_axis) / ahead + shift[0] - line, cam.samples / 2 + cam.ks * (X @ cam.sample_axis) / ahead + shift[1] - sample)
    far[((N @ M.T) * X).sum(1) >= 0] = np.inf
    near = np.nonzero(far < far.min() + 1.5)[0]
    p = P[near[np.argmin(ahead[near])]]
    return label, dict(lat=round(math.degrees(math.asin(p[2] / np.linalg.norm(p))), 1), lon=round(math.degrees(math.atan2(p[1], p[0])) % 360, 1))


def likeness(a, b, shift=(0, 0)):
    """Deux cartes ont-elles les mêmes taches AU MÊME ENDROIT ? Corrélation de ce qui mesure de 0,6 à 4 degrés, là où les deux
    voient le sol ; `shift` décale la seconde, en degrés."""
    (x, mx), (y, my) = a, b
    n = [round(d / STEP) for d in shift]
    y, m = np.roll(y, n, (0, 1)), mx & np.roll(my, n, (0, 1))
    w = m * AREA
    x, y = x - (x * w).sum() / w.sum(), y - (y * w).sum() / w.sum()
    return float((x * y * w).sum() / np.sqrt((x * x * w).sum() * (y * y * w).sum()))


def _spots(chart):
    ok = chart > 0
    f = lambda deg: _blur(np.where(ok, chart, 0), deg) / np.maximum(_blur(ok.astype(float), deg), 1e-3)
    return np.where(ok, np.clip(f(0.6) / np.maximum(f(4), 1e-6) - 1, -0.6, 0.6), 0), _inside(ok) > 2


def cmd_map(t, a):
    from PIL import Image

    names = {short(n): n for n in t["images"]}
    poses = json.load(open(POSES))[t["id"]]["photos"]
    with pool(t, a.jobs) as ex:
        # Un passage dont AUCUNE photo ne se confirme sur la carte des autres n'est pas dessiné : sa place n'est pas prouvée. Celui
        # qu'une trajectoire relie aux autres (`motion.py`) l'est : elle retrouve son orientation sans ses photos.
        when = dict(ex.map(_when, [names[n] for n in poses]))
        best = {n: max(q["craters"] for m, q in poses.items() if abs(when[m] - when[n]) < 5 * 86400) for n in poses}
        out = sorted(n for n, p in poses.items() if best[n] < t["tumbling"]["mapScore"] and "offMotionDeg" not in p)
        print(f"passages non confirmés, laissés de côté : {', '.join(out) or 'aucun'}")
        poses = {n: p for n, p in poses.items() if n not in out}
        jobs = [(names[n], pk.bmat(*p["pose"]).tolist(), p["shiftPx"]) for n, p in poses.items()]
        samples = {short(n): s for n, s in ex.map(_sample, jobs)}
        detail, low, seen = compose(ex, samples, lambda m: print(m, flush=True))
        named = t["tumbling"].get("names", {}).get("places", {})
        places = dict(ex.map(_place, [(k, names[q["photo"]], poses[q["photo"]]["pose"], poses[q["photo"]]["shiftPx"], q["line"], q["sample"]) for k, q in named.items()]))
        # Le témoin : deux lots de passages pris à des années d'écart, sans aucun glissement local, à leur place puis décalés.
        group = lambda g: {n: s for n, s in samples.items() if any(n.startswith(p) for p in t["tumbling"]["witness"][g])}
        A, B = (_spots(Pile(group(g)).mean()) for g in ("A", "B"))
    if places:
        out = json.load(open(POSES))
        out[t["id"]]["places"] = places
        with open(POSES, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(out, indent=2) + "\n")
        print("noms officiels sur le modèle :", places)
    share = float((AREA * seen).sum() / AREA.sum())
    mean = float((AREA * low)[seen].sum() / AREA[seen].sum())
    # Jamais vu : au gris moyen de ce qui l'est, raccordé en quatre degrés, sans détail inventé.
    d, (iy, ix) = distance_transform_edt(np.hstack([~seen] * 3), return_indices=True)
    fade = np.clip(1 - d[:, NX:2 * NX] * STEP * np.minimum(1, COS[:, None] * 1.5) / 4, 0, 1)
    near = np.hstack([low] * 3)[iy, ix][:, NX:2 * NX]
    base = np.where(seen, low, fade * near + (1 - fade) * mean)
    texture = base * (1 + (np.clip(detail, 0.15, 2.2) - 1) * np.where(seen, np.clip(_inside(seen) / 2.5, 0, 1), 0))
    Image.fromarray(texture.astype(np.float32), mode="F").save(cache(t, "map_texture.tif"))
    common = float((AREA * (A[1] & B[1])).sum() / AREA.sum())
    here, away = likeness(A, B), max(likeness(A, B, d) for d in ((0, 6), (0, -6), (6, 0), (-6, 0), (0, 12), (0, -12)))
    print(f"surface vue : {share:.1%}, {len(samples)} photos")
    print(f"témoin : deux lots de passages indépendants, {common:.1%} de la surface en commun, ressemblance {here:.2f} en place, "
          f"{away:.2f} au mieux décalés de 6 ou 12 degrés")
    json.dump(dict(seen=share, photos=len(samples), witness=dict(common=common, inPlace=here, shifted=away)), open(cache(t, "map_report.json"), "w"), indent=1)
