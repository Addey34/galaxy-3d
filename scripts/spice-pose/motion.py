"""
Le MOUVEMENT d'un corps qui culbute (Hypérion, 2026-12-28) : ses photos, prises à des mois d'écart, reliées par la mécanique.

`tumbler.py` donne à chaque photo sa propre orientation. Entre deux passages de la sonde, personne n'a regardé. Mais un corps rigide
que sa planète tire par sa forme allongée obéit aux équations d'Euler : sa vitesse à un instant fixe tout le reste. On cherche donc UNE
trajectoire qui passe par toutes les photos d'une longue période. Trois sortes de mesures la tiennent :

  1. les PAIRES : deux photos qui voient le même sol, et la rotation qui fait tomber l'une sur l'autre, cherchée sur la carte ;
  2. les CONTOURS de chaque photo, sur le modèle de forme éclairé par le vrai Soleil : ils sont moins fins mais ne dérivent pas ;
  3. la répartition de masse, cinq nombres communs à toutes les périodes : trois angles des axes principaux et deux rapports de moments.
     Elle part de celle d'un corps homogène de la forme livrée et ne s'en éloigne que si les photos l'exigent.

Saturne et Titan sont pris en compte, à leurs places d'Horizons. Titan change l'orientation d'un à deux degrés en neuf mois.

Le témoin : retirer un passage entier de l'ajustement, prédire l'orientation du corps ce jour-là, et la comparer à ses photos
(`--witness`). Au hasard, l'écart vaudrait 126 degrés en moyenne. La durée où l'orientation est donnée s'arrête là où des tirages
des mêmes mesures ne s'accordent plus à `toleranceDeg` près, et jamais plus de `marginDays` au-delà des photos : le mouvement est
chaotique, l'erreur finit toujours par grandir, et ces tirages ne voient pas ce que le modèle ignore (les autres lunes).

Un passage de quelques heures ne donne PAS la vitesse : août et septembre 2011 se relient aussi bien à 4,9 qu'à 5,6 fois la rotation
synchrone, et c'est novembre 2010 qui a tranché. Les passages isolés (2015, 2016) servent donc à la carte, pas au mouvement.

La trajectoire de départ est celle de `scripts/tumbler-motion.json`, affinée à chaque passage de la commande. Elle a été trouvée en
l'allongeant d'un passage à la fois : des milliers de départs tirés dans l'incertitude, les meilleurs ajustés, et la même recherche
vers des cibles fausses, qui échoue (coût 5 à 20 fois plus grand).
"""
import base64
import datetime
import json
import math
import os
import time
import urllib.parse
import urllib.request

import numpy as np
import scipy.fft as sf
from scipy.interpolate import CubicHermiteSpline
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation

import posekit as pk
import tumbler as tb

MOTION = os.path.join(pk.ROOT, "scripts", "tumbler-motion.json")
EPOCH = datetime.datetime(2000, 1, 1, 12, tzinfo=datetime.timezone.utc)
turned = lambda v: Rotation.from_rotvec(np.radians(v)).as_matrix()


def utc(days):
    """Jours TDB depuis J2000 -> instant UTC. 64,184 s avant 2006, puis une seconde intercalaire en 2006, 2009, 2012, 2015."""
    late = 64.184 + sum(days > (datetime.datetime(y, m, 1, tzinfo=datetime.timezone.utc) - EPOCH).days for y, m in ((2006, 1), (2009, 1), (2012, 7), (2015, 7)))
    return EPOCH + datetime.timedelta(days=days, seconds=-late)


def tdb(iso):
    guess = (datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")) - EPOCH).total_seconds() / 86400
    return guess + (EPOCH + datetime.timedelta(days=guess) - utc(guess)).total_seconds() / 86400


# --- la mécanique ------------------------------------------------------------------------------


class Sky:
    """Ce qui tire sur le corps : sa planète, et la grosse lune voisine, chacune à sa place d'Horizons."""

    def __init__(self, t):
        m = t["tumbling"]["motion"]
        path = tb.cache(t, "sky.json")
        if not os.path.exists(path):
            json.dump({c: [self._ask(c, m["center"], s) for s in m["spans"]] for c in (t["naifBody"], *m["pulls"])}, open(path, "w"))
        rows = json.load(open(path))
        track = lambda c: [(r[0][0], r[-1][0], CubicHermiteSpline(*(np.array(r)[:, k] for k in (0, slice(1, 4), slice(4, 7))))) for r in rows[c]]
        self.body, self.others = track(t["naifBody"]), [(gm * 86400**2, track(c)) for c, gm in m["pulls"].items()]
        self.gm, self.kept = m["centerGm"] * 86400**2, {}

    @staticmethod
    def _ask(code, center, span):
        """Jour, position (km) et vitesse (km/jour) autour de la planète, équateur J2000, toutes les six heures."""
        q = dict(format="text", COMMAND=f"'{code}'", OBJ_DATA="NO", MAKE_EPHEM="YES", EPHEM_TYPE="VECTORS", CENTER=f"'500@{center}'", REF_PLANE="FRAME", REF_SYSTEM="ICRF",
                 VEC_TABLE="2", OUT_UNITS="KM-D", CSV_FORMAT="YES", START_TIME=span[0], STOP_TIME=span[1], STEP_SIZE="6h")
        text = urllib.request.urlopen("https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(q), timeout=60).read().decode()
        assert f"({code})" in text[:4000], f"Horizons n'a pas rendu {code} : {text[:300]}"
        lines = text[text.index("$$SOE") + 5:text.index("$$EOE")].strip().splitlines()
        return [[float(c[0]) - 2451545, *(float(v) for v in c[2:8])] for c in (line.split(",") for line in lines)]

    @staticmethod
    def _at(track, day):
        for start, end, spline in track:
            if start <= day <= end:
                return spline(day)
        raise ValueError(f"jour {day} hors des positions demandées")

    def pulls(self, day):
        """Direction et force de marée de chaque astre, vu du corps."""
        here, out = self._at(self.body, day), []
        for gm, v in [(self.gm, -here)] + [(gm, self._at(track, day) - here) for gm, track in self.others]:
            r = np.linalg.norm(v)
            out.append((v / r, 3 * gm / r**3))
        return out

    def steps(self, a, b, h):
        key = round(a, 9), round(b, 9)
        if key not in self.kept:
            n = max(1, math.ceil(abs(b - a) / h))
            d = (b - a) / n
            self.kept[key] = n, d, [self.pulls(a + i * d / 2) for i in range(2 * n + 1)]
        return self.kept[key]


def slope(Y, pulls, A, B):
    """Équations d'Euler dans les axes principaux (C = 1), pour N trajectoires à la fois. Y : quaternion J2000 -> axes, vitesse."""
    x, y, z, s, a, b, c = Y
    p, q, r = b * c, c * a, a * b
    for (u, v, w), k in pulls:
        i = (1 - 2 * (y * y + z * z)) * u + 2 * (x * y - z * s) * v + 2 * (x * z + y * s) * w
        j = 2 * (x * y + z * s) * u + (1 - 2 * (x * x + z * z)) * v + 2 * (y * z - x * s) * w
        l = 2 * (x * z - y * s) * u + 2 * (y * z + x * s) * v + (1 - 2 * (x * x + y * y)) * w
        p, q, r = p - k * j * l, q - k * l * i, r - k * i * j
    return np.array([0.5 * (-s * a - b * z + c * y), 0.5 * (-s * b - c * x + a * z), 0.5 * (-s * c - a * y + b * x), 0.5 * (a * x + b * y + c * z),
                     (B - 1) * p / A, (1 - A) * q / B, (A - B) * r])


def run(sky, X, start, days, h=0.1):
    """X (12, N) : quaternion et vitesse au jour `start`, axes principaux dans le modèle, deux rapports de moments. Rend l'orientation
    J2000 -> modèle à chaque jour demandé, (jours, N, 4)."""
    back, out = Rotation.from_rotvec(X[7:10].T).inv(), [None] * len(days)
    forward = sorted((i for i, d in enumerate(days) if d >= start), key=lambda i: days[i])
    behind = sorted((i for i, d in enumerate(days) if d < start), key=lambda i: -days[i])
    for order in (forward, behind):
        Y, day = X[:7], start
        for i in order:
            if days[i] != day:
                n, d, g = sky.steps(day, days[i], h)
                for k in range(n):
                    a = slope(Y, g[2 * k], X[10], X[11])
                    b = slope(Y + d / 2 * a, g[2 * k + 1], X[10], X[11])
                    c = slope(Y + d / 2 * b, g[2 * k + 1], X[10], X[11])
                    Y = Y + d / 6 * (a + 2 * b + 2 * c + slope(Y + d * c, g[2 * k + 2], X[10], X[11]))
                Y = np.concatenate([Y[:4] / np.sqrt((Y[:4] ** 2).sum(0)), Y[4:]])
                day = days[i]
            out[i] = (back * Rotation.from_quat(Y[:4].T)).as_quat()
    return np.array(out)


def homogeneous(mesh):
    """Les moments d'un corps plein de cette forme, sur leurs axes, rapportés au plus grand : somme sur les tétraèdres du modèle."""
    T = mesh.pos[mesh.tri]
    v = np.einsum("ij,ij->i", T[:, 0], np.cross(T[:, 1], T[:, 2])) / 6
    s = T.sum(1)
    mid = (v[:, None] * s / 4).sum(0) / v.sum()
    second = (np.einsum("i,ij,ik->jk", v, s, s) + np.einsum("i,inj,ink->jk", v, T, T)) / 20 / v.sum() - np.outer(mid, mid)
    w, axes = np.linalg.eigh(np.trace(second) * np.eye(3) - second)
    # Les axes les plus proches de ceux du modèle, sans les échanger ni les retourner.
    order = [int(np.argmax(np.abs(axes[k]))) for k in range(3)]
    assert sorted(order) == [0, 1, 2], "axes principaux trop loin de ceux du modèle"
    R = (axes[:, order] * np.sign(np.diag(axes[:, order]))).T
    return np.r_[Rotation.from_matrix(R).as_rotvec(), w[order][:2] / w[order][2]]


# --- les paires : la rotation qui fait tomber le sol d'une photo sur celui d'une autre ---------------------


CELL, HALF, FFT = 0.5, 56.0, 360
SIDE = np.radians(np.linspace(-HALF, HALF, int(2 * HALF / CELL) + 1))
_LO, _LA = np.meshgrid(SIDE, SIDE[::-1])
LOCAL = np.stack([np.cos(_LA) * np.cos(_LO), np.cos(_LA) * np.sin(_LO), np.sin(_LA)], -1)


def patch(chart, Q):
    """Le morceau de carte vu dans un repère local, ses taches seules, et là où il existe."""
    p = LOCAL @ Q.T
    row = (90 - np.degrees(np.arcsin(np.clip(p[..., 2], -1, 1)))) / tb.STEP - 0.5
    col = ((np.degrees(np.arctan2(p[..., 1], p[..., 0])) + 180) / tb.STEP - 0.5) % tb.NX
    v = map_coordinates(chart, [row, col], order=0, mode="nearest")
    m = v > 0
    f = lambda s: gaussian_filter(np.where(m, v, 0), s / CELL) / np.maximum(gaussian_filter(m.astype(float), s / CELL), 0.05)
    return np.where(m, np.clip(f(0.7) / np.maximum(f(4.5), 1e-6) - 1, -0.5, 0.5), 0), m.astype(float)


def slide(a, ma, b, mb, few=1500):
    """Corrélation normalisée à masques, en multiples du bruit, pour tous les décalages de b."""
    F = lambda v: sf.rfft2(v.astype(np.float32), (FFT, FFT))
    I = lambda v: sf.irfft2(v, (FFT, FFT))
    A, Ma, A2 = F(a * ma), F(ma), F(a * a * ma)
    B, Mb, B2 = (np.conj(F(v)) for v in (b * mb, mb, b * b * mb))
    n = np.maximum(I(Ma * Mb), 1e-3)
    sa, sb = I(A * Mb), I(Ma * B)
    r = (I(A * B) - sa * sb / n) / np.sqrt(np.maximum(I(A2 * Mb) - sa**2 / n, 1e-9) * np.maximum(I(Ma * B2) - sb**2 / n, 1e-9))
    return np.where(n > few, r, 0) * np.sqrt(n / (4 * np.pi * (0.7 / CELL) ** 2))


def _pair(job):
    """(ressemblance, la meilleure AILLEURS, rotation) de la carte de la photo i vers celle de la photo j."""
    vi, vj = (pk.fill_small_gaps(np.load(path).astype(float), 5) for path in job)
    w = tb.AREA * ((vi > 0) & (vj > 0))
    lat, lon = tb.LAT[:, None], tb.LON[None]
    x = np.array([(w * np.cos(lat) * np.cos(lon)).sum(), (w * np.cos(lat) * np.sin(lon)).sum(), (w * np.sin(lat)).sum()])
    x /= np.linalg.norm(x)
    y = np.cross([0, 0, 1.0], x)
    y /= np.linalg.norm(y)
    Q, T = np.stack([x, y, np.cross(x, y)], 1), np.eye(3)
    a, ma = patch(vj, Q)
    wide = np.r_[0:int(14 / CELL) + 1, FFT - int(14 / CELL):FFT]
    for level, turns in enumerate((np.arange(-14, 14.1, 2.0), np.arange(-1.5, 1.6, 0.75), np.arange(-0.5, 0.6, 0.25))):
        near, tries = wide if level == 0 else np.r_[0:7, FFT - 6:FFT], []
        for turn in turns:
            z = slide(a, ma, *patch(vi, T.T @ Q @ turned([turn, 0, 0]).T))
            i, j = np.unravel_index(z[np.ix_(near, near)].argmax(), (len(near), len(near)))
            tries.append((z[near[i], near[j]], turn, near[i], near[j], z))
        s, turn, i, j, z = max(tries, key=lambda r: r[0])
        if s <= 0:
            return None
        if level == 0:
            rival = 0.0
            away = lambda at: np.minimum(abs(wide - at), FFT - abs(wide - at)) >= 7
            for _, other, _, _, zz in tries:
                field = zz[np.ix_(wide, wide)]
                rival = max(rival, float((field if abs(other - turn) >= 5 else field * (away(i)[:, None] | away(j)[None])).max()))
        fine = []
        for at, (l, m, h) in ((i, (z[(i - 1) % FFT, j], z[i, j], z[(i + 1) % FFT, j])), (j, (z[i, (j - 1) % FFT], z[i, j], z[i, (j + 1) % FFT]))):
            bend = l - 2 * m + h
            fine.append(((at + FFT // 2) % FFT - FFT // 2 + (0.5 * (l - h) / bend if bend < 0 else 0)) * CELL)
        # Une ligne vers le bas est une latitude qui baisse, une colonne va vers l'est.
        T = Q @ turned([0, fine[0], fine[1]]) @ turned([turn, 0, 0]) @ Q.T @ T
    return round(float(s), 2), round(rival, 2), T.tolist()


def drawn(ex, names, poses):
    """La visée de chaque photo, et ce qu'elle montre du sol, à ces orientations."""
    aim = {tb.short(name): shift for name, shift in ex.map(tb._aim, [(names[n], poses[n]) for n in poses])}
    return aim, {tb.short(name): s for name, s in ex.map(tb._sample, [(names[n], poses[n], aim[n]) for n in poses])}


# Ce que deux photos doivent voir en commun pour qu'on lise leur paire, en part de la surface. Mesuré le 2026-12-28 : sous 9 % une paire
# se trompe de 4 degrés, au-dessus de 20 % de 1,5. Le seuil bas ne change pas la trajectoire (0,5 degré entre 3 et 5 %).
SHARED = 0.05


def pairs(t, ex, names, poses, shared=SHARED):
    """Toutes les paires de photos qui voient assez de sol en commun, et ce que chacune mesure."""
    path, seen = lambda n: tb.cache(t, "charts", f"photo-{n}.npy"), {}
    for n, s in drawn(ex, names, poses)[1].items():
        np.save(path(n), s["v"])
        seen[n] = s["v"] > 0
    ids = list(poses)
    jobs = [(i, j) for k, i in enumerate(ids) for j in ids[k + 1:] if (tb.AREA * (seen[i] & seen[j])).sum() > shared * tb.AREA.sum()]
    out = []
    for (i, j), r in zip(jobs, ex.map(_pair, [(path(i), path(j)) for i, j in jobs], chunksize=6)):
        # Une paire ne compte que si sa ressemblance dépasse nettement la meilleure trouvée à une AUTRE place.
        if r and r[0] >= 5 and r[0] > 1.25 * r[1]:
            # Un même sol, vu par i dans la direction s du ciel, l'est par j dans la direction R s : c'est ce que la paire mesure,
            # quelles que soient les orientations supposées. Écrite dans le repère du corps, elle les supposerait justes.
            out.append(dict(i=i, j=j, z=r[0], R=np.array(poses[j]).T @ np.array(r[2]) @ np.array(poses[i])))
    return out


# --- les contours --------------------------------------------------------------------------


def _outline(job):
    """La photo placée par ses seuls contours, et de combien il faut tourner autour de chaque axe pour y perdre 2 %."""
    name, B0 = job
    eye, B0 = tb._eye(name, 110), np.array(B0)
    f = lambda v: eye.look(turned(v) @ B0, craters=False)[1]
    best, at = f(np.zeros(3)), np.zeros(3)
    for s in np.vstack([np.zeros(3), 5 * np.eye(3), -5 * np.eye(3)]):
        m = minimize(lambda v: -f(v), s, method="Nelder-Mead", options=dict(initial_simplex=np.vstack([s, s + 2 * np.eye(3)]), xatol=0.05, fatol=1e-4, maxiter=60))
        if -m.fun > best:
            best, at = -m.fun, m.x
    bend = [max(1e-5, best - (f(at + d) + f(at - d)) / 2) for d in 1.5 * np.eye(3)]
    return name, (turned(at) @ B0).tolist(), [float(np.clip(1.5 * math.sqrt(0.02 * best / b), 1.2, 6)) for b in bend]


# --- l'ajustement ---------------------------------------------------------------------------


class Fit:
    """Toutes les photos, tenues par leurs paires et leurs contours. Les photos d'un ARC partagent une trajectoire ; celles d'un
    passage à trois photos ou plus, un mouvement à lui ; les autres sont libres. La masse est commune."""

    def __init__(self, sky, when, poses, edges, outlines, arcs, plain):
        self.sky, self.ids, self.plain = sky, sorted(when, key=when.get), plain
        at = {n: k for k, n in enumerate(self.ids)}
        self.old = Rotation.from_matrix(np.array([poses[n] for n in self.ids]))
        edges = [e for e in edges if e["i"] in at and e["j"] in at]
        self.i, self.j = (np.array([at[e[k]] for e in edges]) for k in "ij")
        self.R = Rotation.from_matrix(np.array([e["R"] for e in edges]))
        self.near = np.array([abs(when[e["i"]] - when[e["j"]]) < 1 for e in edges])
        self.give = np.radians(np.clip(7 / np.array([e["z"] for e in edges]), 0.45, 2)) / np.where(self.near, 0.6, 1)
        self.edge = Rotation.from_matrix(np.array([outlines[n]["B"] for n in self.ids]))
        self.width = np.radians(np.array([outlines[n]["width"] for n in self.ids])) / 0.5
        self.mass = np.array(arcs[0]["X"][7:12]) if arcs else plain
        self.parts, self.size, used = [], 5, set()

        def add(kind, start, x0, mine):
            self.parts.append(dict(kind=kind, start=start, x0=np.array(x0), days=[when[n] for n in mine], who=[at[n] for n in mine], at=self.size))
            self.size += 3 if kind == "photo" else 6
            used.update(mine)

        for arc in arcs:
            mine = [n for n in self.ids if within(arc, when[n])]
            add("arc", arc["start"], arc["X"], mine)
        for group in passes(when):
            rest = [n for n in group if n not in used]
            if len(rest) > 2:
                U, mid = Rotation.from_rotvec(self.mass[:3]), rest[len(rest) // 2]
                q = Rotation.from_matrix(np.array([poses[n] for n in rest]))
                w = -(q[1:] * q[:-1].inv()).as_rotvec().sum(0) / (when[rest[-1]] - when[rest[0]])
                add("pass", when[mid], np.r_[(U * Rotation.from_matrix(np.array(poses[mid]))).as_quat(), U.apply(w), self.mass], rest)
            else:
                for n in rest:
                    add("photo", None, Rotation.from_matrix(np.array(poses[n])).as_quat(), [n])

    def state(self, part, x):
        y = x[part["at"]:part["at"] + 6]
        X = np.empty((12, y.shape[1]))
        X[:4] = (Rotation.from_rotvec(y[:3].T) * Rotation.from_quat(part["x0"][:4])).as_quat().T
        X[4:7] = part["x0"][4:7, None] + y[3:]
        X[7:12] = self.mass[:, None] + x[:5]
        X[11] = np.minimum(X[11], 0.999)
        return X

    def turns(self, part, x):
        if part["kind"] == "photo":
            return (Rotation.from_rotvec(x[part["at"]:part["at"] + 3].T) * Rotation.from_quat(part["x0"])).as_quat()[None]
        return run(self.sky, self.state(part, x), part["start"], part["days"])

    def gather(self, turns):
        Q = np.empty((len(self.ids), 4))
        for part, q in zip(self.parts, turns):
            Q[part["who"]] = q
        return Rotation.from_quat(Q)

    def rest(self, B, bare=False):
        pair, edge = (self.R * (B[self.j].inv() * B[self.i]).inv()).as_rotvec(), (self.edge * B.inv()).as_rotvec()
        return (pair, edge) if bare else np.r_[pair / self.give[:, None], edge / self.width]

    def prior(self, x):
        return np.r_[(self.mass[:3] + x[:3] - self.plain[:3]) / np.radians(8), (self.mass[3:] + x[3:5] - self.plain[3:]) / 0.02]

    def solve(self, scales, rounds=9, rng=None):
        """Moindres carrés robustes. `rng` : les mesures retirées au sort avec remise, pour savoir ce que le résultat leur doit."""
        n, x, pull = len(self.i), np.zeros(self.size), 1 / np.r_[np.full(3, np.radians(8)), 0.02, 0.02]
        count = np.r_[np.bincount(rng.integers(0, n, n), minlength=n) if rng else np.ones(n), np.ones(len(self.ids))]
        cost = lambda R, x, s: s**2 * (count * np.log1p((R**2).sum(1) / s**2)).sum() + (self.prior(x) ** 2).sum()
        now = [self.turns(p, x[:, None])[:, 0] for p in self.parts]
        R, eps = self.rest(self.gather(now)), 2e-6
        for s in scales:
            damp, c = 1e-3, cost(R, x, s)
            for _ in range(rounds):
                J = np.zeros((R.size, self.size))
                for k, part in enumerate(self.parts):
                    photo = part["kind"] == "photo"
                    cols = ([] if photo else list(range(5))) + list(range(part["at"], part["at"] + (3 if photo else 6)))
                    Z = np.repeat(x[:, None], len(cols), 1)
                    Z[cols, range(len(cols))] += eps
                    q = self.turns(part, Z)
                    for m, col in enumerate(cols):
                        J[:, col] += ((self.rest(self.gather([*now[:k], q[:, m], *now[k + 1:]])) - R) / eps).ravel()
                w = np.repeat(count / (1 + (R**2).sum(1) / s**2), 3)
                A, g = J.T @ (J * w[:, None]), J.T @ (w * R.ravel())
                A[range(5), range(5)] += pull**2
                g[:5] += self.prior(x) * pull
                tries = damp * 8.0 ** np.arange(-1, 5)
                step = np.stack([-np.linalg.solve(A + d * np.diag(np.diag(A)), g) for d in tries], 1)
                q = [self.turns(p, x[:, None] + step) for p in self.parts]
                all_ = [cost(self.rest(self.gather([v[:, k] for v in q])), x + step[:, k], s) for k in range(len(tries))]
                k = int(np.argmin(all_))
                gain = c - all_[k]
                if gain <= 0:
                    damp *= 64
                    continue
                x, now, c, damp = x + step[:, k], [v[:, k] for v in q], all_[k], max(tries[k] / 2, 1e-9)
                R = self.rest(self.gather(now))
                if gain < 2e-4 * c:
                    break
        self.x, self.B = x, self.gather(now)
        return self

    def poses(self):
        return dict(zip(self.ids, self.B.as_matrix().tolist()))

    def arcs(self, arcs):
        mine = [p for p in self.parts if p["kind"] == "arc"]
        return [dict(a, X=self.state(p, self.x[:, None])[:, 0].tolist()) for a, p in zip(arcs, mine)]

    def told(self):
        pair, edge = (np.degrees(np.linalg.norm(v, axis=1)) for v in self.rest(self.B, bare=True))
        far = pair[~self.near]
        return f"{len(pair)} paires, écart médian {np.median(far):.2f} deg entre passages ({(far < 2.5).mean():.0%} sous 2,5), contours {np.median(edge):.1f} deg"


def passes(when):
    out, last = [], None
    for n in sorted(when, key=when.get):
        if last is None or when[n] - last > 1:
            out.append([])
        out[-1].append(n)
        last = when[n]
    return out


def within(arc, day):
    return arc["from"] <= day <= arc["to"]


def apart(a, b):
    return np.degrees((a * b.inv()).magnitude())


# --- la commande ----------------------------------------------------------------------------


def _hold(job):
    """Un passage retiré, les arcs refaits sans lui, et l'écart de la prédiction à ses photos."""
    args, arcs, group, own = job
    sky, when, poses, edges, outlines, plain = args
    f = Fit(sky, {n: d for n, d in when.items() if n not in group}, poses, edges, outlines, arcs, plain).solve((3.0, 1.5))
    arc = next(a for a in f.arcs(arcs) if within(a, when[group[0]]))
    q = Rotation.from_quat(run(sky, np.array(arc["X"])[:, None], arc["start"], [when[n] for n in group])[:, 0])
    return group[0], when[group[0]], [round(float(v), 1) for v in apart(q, Rotation.from_matrix(np.array([own[n] for n in group])))]


def _variant(job):
    (sky, when, poses, edges, outlines, plain), arcs, seed = job
    return Fit(sky, when, poses, edges, outlines, arcs, plain).solve((1.5,), rng=np.random.default_rng(seed)).arcs(arcs)


def pack(Q):
    """Quaternions x y z w sur seize bits : 0,003 degré."""
    return base64.b64encode(np.round(Q * 32767).astype("<i2").tobytes()).decode()


def cmd_motion(t, a):
    m, names = t["tumbling"]["motion"], {tb.short(n): n for n in t["images"]}
    book, t0 = json.load(open(tb.POSES))[t["id"]], time.time()
    known = json.load(open(MOTION))[t["id"]]
    poses = {n: pk.bmat(*p["pose"]).tolist() for n, p in book["photos"].items() if n not in m["leave"]}
    arcs = [dict(k, X=[*k["turn"], *np.radians(k["spinDegPerDay"]), *np.radians(known["axesDeg"]), *known["moments"]], start=tdb(k["at"]), **{"from": tdb(a0), "to": tdb(b0)}) for k, (a0, b0) in zip(known["arcs"], m["arcs"])]
    say = lambda text: print(f"{time.time() - t0:5.0f} s  {text}", flush=True)
    sky, plain = Sky(t), homogeneous(pk.load_model(t["body"]))
    say(f"corps homogène : axes à {np.degrees(np.linalg.norm(plain[:3])):.1f} deg de ceux du modèle, moments {plain[3]:.3f} et {plain[4]:.3f} fois le plus grand")
    from concurrent.futures import ProcessPoolExecutor

    with tb.pool(t, a.jobs) as ex:
        when = {n: et / 86400 for n, et in ex.map(tb._when, [names[n] for n in poses])}
        path = tb.cache(t, "outlines.json")
        if a.scratch or not os.path.exists(path):
            json.dump({tb.short(n): dict(B=B, width=w) for n, B, w in ex.map(_outline, [(names[n], B) for n, B in poses.items()])}, open(path, "w"))
        outlines = json.load(open(path))
        # `--rounds 0` : la trajectoire écrite, telle quelle ; les photos d'un arc y sont remises avant de mesurer les paires.
        for arc in arcs if not a.rounds else []:
            mine = [n for n in when if within(arc, when[n])]
            q = run(sky, np.array(arc["X"])[:, None], arc["start"], [when[n] for n in mine])[:, 0]
            poses |= dict(zip(mine, Rotation.from_quat(q).as_matrix().tolist()))
        edges = [] if a.rounds else pairs(t, ex, names, poses, a.shared)
        for k in range(a.rounds):
            edges = pairs(t, ex, names, poses, a.shared)
            f = Fit(sky, when, poses, edges, outlines, arcs, plain).solve((3.0, 1.5))
            poses, arcs = f.poses(), f.arcs(arcs)
            say(f"tour {k + 1}, une trajectoire par période : {f.told()}")
        # Chaque photo à SA place, passage par passage, sans rien devoir aux trajectoires : c'est ce qui les juge.
        own = Fit(sky, when, poses, edges, outlines, [], plain).solve((3.0, 1.5))
        say(f"un mouvement par passage : {own.told()}")
        # Pour dessiner la carte, les photos d'un arc prennent les orientations de la TRAJECTOIRE, et les passages isolés se posent sur
        # elles. Laissés libres, deux familles de passages qui ne se voient que par leurs bords se collaient de travers : 4,7 degrés
        # d'écart moyen aux silhouettes, 3,3 ainsi (2026-12-28).
        held = {n: dict(B=poses[n], width=[0.1] * 3) for n in when if any(within(arc, when[n]) for arc in arcs)}
        kept = Fit(sky, when, poses, edges, {**outlines, **held}, [], plain).solve((3.0, 1.5)).poses()
        own, args = own.poses(), (sky, when, poses, edges, outlines, plain)
        sky.kept = {}
        off = {}
        for arc in arcs:
            mine = [n for n in when if within(arc, when[n])]
            q = run(sky, np.array(arc["X"])[:, None], arc["start"], [when[n] for n in mine])[:, 0]
            off |= dict(zip(mine, apart(Rotation.from_quat(q), Rotation.from_matrix(np.array([own[n] for n in mine])))))
        say(f"écart des trajectoires aux photos : médian {np.median(list(off.values())):.1f} deg, au pire {max(off.values()):.1f}")
        with ProcessPoolExecutor(min(6, a.jobs)) as calc:
            if a.witness:
                groups = [g for g in passes(when) if any(within(x, when[g[0]]) for x in arcs)]
                for name, day, gap in calc.map(_hold, [(args, arcs, g, own) for g in groups]):
                    say(f"  {utc(day):%Y-%m-%d} retiré puis prédit : à {gap} deg de ses photos")
                return
            others = list(calc.map(_variant, [(args, arcs, seed) for seed in range(1, 7)]))
        out, spans = [], []
        for k, arc in enumerate(arcs):
            # Jusqu'où les tirages s'accordent, de part et d'autre des photos.
            span = next(s for s in sky.body if s[0] <= arc["start"] <= s[1])
            ours = [d for d in when.values() if within(arc, d)]
            days = np.arange(span[0], span[1], 1.0)
            Q = [Rotation.from_quat(run(sky, np.array(v[k]["X"])[:, None], v[k]["start"], days)[:, 0]) for v in [arcs] + others]
            spread = np.sqrt(np.mean([apart(q, Q[0]) ** 2 for q in Q[1:]], axis=0))
            good = (spread <= m["toleranceDeg"]) & (days >= min(ours) - m["marginDays"]) & (days <= max(ours) + m["marginDays"])
            first, last = np.searchsorted(days, min(ours)), np.searchsorted(days, max(ours))
            assert good[first:last].all(), f"les tirages ne s'accordent pas entre les photos : {spread[first:last].max():.1f} deg"
            while first > 0 and good[first - 1]:
                first -= 1
            while last < len(days) - 1 and good[last + 1]:
                last += 1
            step = m["stepHours"] / 24
            start = tdb(f"{utc(days[first] + 1):%Y-%m-%dT00:00:00Z}")
            grid = start + step * np.arange(int((days[last] - start) / step) + 1)
            Q = run(sky, np.array(arc["X"])[:, None], arc["start"], grid)[:, 0]
            spans.append(dict(**{"from": f"{utc(grid[0]):%Y-%m-%dT%H:%M:%SZ}"}, q=pack(Q)))
            rate = np.degrees(np.linalg.norm(arc["X"][4:7]))
            say(f"période {k + 1} : du {utc(grid[0]):%Y-%m-%d} au {utc(grid[-1]):%Y-%m-%d}, {len(grid)} orientations, tirages à {spread[first:last + 1].max():.1f} deg au pire, vitesse {rate:.1f} deg par jour au départ")
            out.append(dict(at=f"{utc(arc['start']):%Y-%m-%dT%H:%M:%S.%fZ}", turn=arc["X"][:4], spinDegPerDay=np.degrees(arc["X"][4:7]).tolist(),
                            photos=[f"{utc(d):%Y-%m-%d}" for d in (min(ours), max(ours))], spreadDeg=round(float(spread[first:last + 1].max()), 1)))
        aim, samples = drawn(ex, names, kept)
        pile, jobs = tb.Pile(samples), []
        for g in passes(when):
            path = tb.cache(t, "charts", f"without-{g[0]}.npy")
            np.save(path, pile.mean(g).astype(np.float32))
            jobs += [(names[n], kept[n], -1, path) for n in g]
        score = {tb.short(r["name"]): r["score"] for r in ex.map(tb._judge, jobs)}
        views = dict(ex.map(_view, [(names[n], kept[n]) for n in kept]))
    say(f"cratères : médiane {np.median(list(score.values())):.1f} fois le bruit sur la carte des autres passages")
    book["photos"] = {n: dict(pose=[round(float(x), 3) for x in tb.angles(np.array(kept[n]))], shiftPx=aim[n], craters=score[n], **views[n], **({"offMotionDeg": round(float(off[n]), 1)} if n in off else {})) for n in sorted(kept)}
    book["left"] = sorted(set(names) - set(kept))
    everything = json.load(open(tb.POSES))
    everything[t["id"]] = book
    X = arcs[0]["X"]
    motion = json.load(open(MOTION))
    motion[t["id"]] = dict(axesDeg=np.degrees(X[7:10]).tolist(), moments=X[10:12], arcs=out)
    for path, value in ((tb.POSES, everything), (MOTION, motion)):
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(value, indent=2) + "\n")
    with open(os.path.join(pk.ROOT, "src", "config", t["body"] + "Tumble.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(dict(stepHours=m["stepHours"], passes=spans), indent=2) + "\n")


def _view(job):
    """D'où la sonde regardait : instant, distance, et direction de la sonde vue du corps, équateur J2000 puis lieu du modèle."""
    name, B = job
    cam, g, _ = tb._frame(name)
    d = -g["p"] / g["d"]
    x = np.array(B) @ d
    return tb.short(name), dict(at=f"{utc(g['et'] / 86400):%Y-%m-%dT%H:%M:%SZ}", km=round(g["d"]), probe=[round(float(v), 6) for v in d],
                                below=[round(math.degrees(math.asin(x[2])), 1), round(math.degrees(math.atan2(x[1], x[0])) % 360, 1)])
