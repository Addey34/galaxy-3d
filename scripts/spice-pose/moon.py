"""
La PLACE d'une lune qu'aucun catalogue ne sert, mesurée sur les photos de la sonde qui l'a découverte (Dactyle, 2026-12-29).

  node scripts/spice-pose.mjs moon ida-galileo

Galileo a photographié Ida et Dactyle ensemble pendant trois heures, le 28 août 1993. Personne ne les a revues ainsi depuis.

  1. Sur chaque photo, Ida donne le CENTRE : son modèle de forme, tourné comme à cet instant et éclairé par le vrai Soleil, est posé là où
     il s'accorde le mieux à l'image. L'orientation de la caméra vient du noyau reconstitué de la mission.
  2. Dactyle est la petite tache restante. Son ÉCLAT est le témoin : ramené à la même distance, il doit rester le même d'une photo à
     l'autre. Une photo qui laisse plusieurs candidates est écartée, jamais tranchée.
  3. Une ellipse passe par toutes les lignes de visée. Sa forme dépend de la masse d'Ida, que Dactyle ne fixe pas : une seule est
     dessinée, celle de la masse que donne la fiche d'Ida.

Écrit `scripts/moon-sightings.json` : les lignes de visée, l'ellipse, et ce que d'autres masses donneraient.
"""
import json
import math
import os
import urllib.request
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import spiceypy as sp
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import least_squares
from scipy.signal import fftconvolve

import posekit as pk

OUT = os.path.join(pk.ROOT, "scripts", "moon-sightings.json")
C_KM_S = 299792.458
OPUS = "https://opus.pds-rings.seti.org/api/"
W = {}


def fetch(url, path):
    if not os.path.exists(path):
        q = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(q, timeout=90) as r:
            data = r.read()
        with open(path + ".part", "wb") as f:
            f.write(data)
        os.replace(path + ".part", path)
    return path


def prepare(t):
    """Noyaux et photos de la cible, en cache ; rend le dossier et la liste (nom, heure de début, pose en secondes)."""
    d = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"])
    os.makedirs(d, exist_ok=True)
    for k in t["kernels"]:
        fetch(k if k.startswith("http") else t["kernelBase"] + k, os.path.join(d, os.path.basename(k)))
    q = f"{t['opusQuery']}&limit=500"
    rows = json.load(open(fetch(f"{OPUS}data.json?{q}&cols=opusid,time1,observationduration", os.path.join(d, "list.json"))))["page"]
    urls = {i["opus_id"]: i["url"] for i in json.load(open(fetch(f"{OPUS}images/full.json?{q}", os.path.join(d, "images.json"))))["data"]}
    lo, hi = t["window"]
    # La photo la plus proche ne montre que la lune : elle ne sert qu'à `close_up`.
    near = [r for r in rows if r[1][11:19] == t.get("closeUp", {}).get("at")]
    rows = [r for r in rows if lo <= r[1][:19] <= hi]
    for r in [*rows, *near]:
        fetch(urls[r[0]], os.path.join(d, r[0] + ".jpg"))
    return d, rows, near


def start(t, d):
    for k in t["kernels"]:
        sp.furnsh(os.path.join(d, os.path.basename(k)))
    m = pk.load_model(t["body"])
    m = m[0] if isinstance(m, tuple) else m
    v = m.pos[m.tri]
    n = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    k = [(i / 6, j / 6) for i in range(7) for j in range(7 - i)]
    W.update(t=t, d=d, p=np.concatenate([v[:, 0] * (1 - a - b) + v[:, 1] * a + v[:, 2] * b for a, b in k]), n=np.concatenate([n] * len(k)))


def scene(et):
    """La sonde vue du corps (J2000, km), le repère de la CARTE livrée, et la direction du Soleil, à l'heure où la lumière est partie."""
    t = W["t"]
    sc = sp.spkgeo(int(t["spacecraft"]), et, "J2000", int(t["naifBody"]))[0][:3]
    left = et - np.linalg.norm(sc) / C_KM_S
    r = t["mapRotation"]
    sun = sp.spkgeo(10, left, "J2000", int(t["naifBody"]))[0][:3]
    return sc, pk.bmat(r["ra"], r["dec"], (r["w0"] + r["rate"] * left / 86400) % 360), sun / np.linalg.norm(sun)


def camera(et, sc):
    """Axes de l'image (droite, bas, visée) : visée sur le corps, roulis de la plate-forme reconstituée par la mission."""
    t = W["t"]
    c, _ = sp.ckgp(int(t["camera"]["platform"]), sp.sce2c(int(t["spacecraft"]), et), sp.sctiks(int(t["spacecraft"]), "0:20:0"), "J2000")
    z = -sc / np.linalg.norm(sc)
    x = c[0] - (c[0] @ z) * z
    x /= np.linalg.norm(x)
    return np.array([x, np.cross(z, x), z])


def lit(sc, body, sun, axes, half):
    q = (W["p"] @ body - sc) @ axes.T
    k = W["t"]["camera"]["focalPx"]
    ix, iy = (np.round(q[:, i] / q[:, 2] * k).astype(int) + half for i in (0, 1))
    ok = (ix >= 0) & (ix < 2 * half) & (iy >= 0) & (iy < 2 * half)
    far = np.argsort(-q[ok, 2])
    im = np.zeros((2 * half, 2 * half))
    im[iy[ok][far], ix[ok][far]] = np.minimum(1, 2 * np.maximum(0, (W["n"][ok][far] @ body) @ sun))
    return im


def peak(a, m):
    """Où poser `m` sur `a`, à la fraction de pixel, et la ressemblance obtenue."""
    c = fftconvolve(a, m[::-1, ::-1] / math.sqrt((m**2).sum()), mode="same")
    y, x = np.unravel_index(c.argmax(), c.shape)
    s = c[y, x] / math.sqrt((a**2).sum() + 1e-9)
    if not (0 < y < a.shape[0] - 1 and 0 < x < a.shape[1] - 1):
        return s, float(x), float(y)
    f = lambda u, v, w: 0.5 * (u - w) / (u - 2 * v + w)
    return s, x + f(c[y, x - 1], c[y, x], c[y, x + 1]), y + f(c[y - 1, x], c[y, x], c[y + 1, x])


def sight(row):
    """Une photo : la direction de la lune vue de la sonde, ou la raison de l'écarter."""
    t, (name, at, seconds) = W["t"], row
    et = sp.str2et(at) + float(seconds) / 2
    a = np.asarray(Image.open(os.path.join(W["d"], name + ".jpg")).convert("L")).astype(float)
    a -= np.median(a, axis=1, keepdims=True)
    sc, body, sun = scene(et)
    axes = camera(et, sc)
    k = t["camera"]["focalPx"]
    km = np.linalg.norm(sc) / k
    ida = np.clip(a, 0, 60)
    ida[a < 10] = 0
    s, x0, y0 = peak(ida, lit(sc, body, sun, axes, int(37.5 / km) + 15))
    if s < t["minMatch"]:
        return name, at, f"corps mal reconnu ({s:.2f})"
    lab, _ = nd.label(a > 10)
    found = []
    for i, o in enumerate(nd.find_objects(lab), 1):
        h, w = (q.stop - q.start for q in o)
        spot = np.where(lab[o] == i, a[o], 0)
        if not (2 <= min(h, w) and max(h, w) <= min(26, 2.2 * min(h, w) + 1) and (spot > 0).sum() >= 4):
            continue
        y, x = nd.center_of_mass(spot)
        off = np.array([x + o[1].start - x0, y + o[0].start - y0])
        if t["reachKm"][0] < np.linalg.norm(off) * km < t["reachKm"][1] and t["glow"][0] < spot.sum() * km * km < t["glow"][1]:
            found.append((off, spot.sum() * km * km))
    if len(found) != 1:
        return name, at, f"{len(found)} candidates"
    off, glow = found[0]
    ray = np.array([off[0] / k, off[1] / k, 1.0]) @ axes
    return name, sp.et2utc(et, "ISOC", 3) + "Z", dict(sc=sc, ray=ray / np.linalg.norm(ray), km=km, glow=glow, match=s, et=et)


def orbit(shots, gm, t0):
    """La position et la vitesse à `t0` (J2000, km, km/s) dont l'orbite passe au plus près des lignes de visée, et leurs incertitudes."""

    def gaps(x, scaled=True):
        out = []
        for s in shots:
            left = s["et"] - np.linalg.norm(s["sc"]) / C_KM_S
            d = np.array(sp.prop2b(gm, [*(x[:3] * 100), *(x[3:] * 0.01)], left - t0)[:3]) - s["sc"]
            miss = np.cross(d, s["ray"])
            out.append(miss / (math.hypot(0.35 * s["km"], 0.35) if scaled else 1))
        return np.array(out)

    s = shots[-1]
    near = s["sc"] + s["ray"] * -(s["sc"] @ s["ray"])
    best = None
    for depth in (-60, 0, 60):
        for v in np.array(np.meshgrid([-0.4, 0.4], [-0.4, 0.4], [0])).T.reshape(-1, 3):
            r = least_squares(lambda x: gaps(x).ravel(), [*((near + depth * s["ray"]) / 100), *v])
            if best is None or r.cost < best.cost:
                best = r
    cov = np.linalg.inv(best.jac.T @ best.jac)
    return best.x[:3] * 100, best.x[3:] * 0.01, 2 * best.cost, np.linalg.norm(gaps(best.x, False), axis=1), 100 * math.sqrt(np.trace(cov[:3, :3]))


def egg(axes, radii, view, sun, half, km):
    """L'œuf aux demi-axes `radii` portés par les lignes de `axes`, vu selon `view` (droite, bas, visée) et éclairé (Lommel-Seeliger)."""
    q = axes.T @ np.diag(1 / np.array(radii) ** 2) @ axes
    g = (np.arange(2 * half) - half) * km
    u, v = np.meshgrid(g, g)
    o = u[..., None] * view[0] + v[..., None] * view[1]
    z = view[2]
    a, b, c = z @ q @ z, 2 * (o @ q @ z), np.einsum("...i,ij,...j", o, q, o) - 1
    root = b**2 - 4 * a * c
    n = (o + ((-b - np.sqrt(np.maximum(root, 0))) / (2 * a))[..., None] * z) @ q
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    day, seen = np.maximum(n @ sun, 0), np.maximum(-(n @ z), 0)
    return np.where(root > 0, 2 * day / (day + seen + 1e-6), 0)


def close_up(t, d, row, state, gm, t0):
    """La photo la plus proche contre l'œuf publié : tourné vers le corps central, tourné autrement sur le même axe, puis n'importe comment."""
    c = t["closeUp"]
    name, at, seconds = row
    et = sp.str2et(at) + float(seconds) / 2
    sc, _, sun = scene(et)
    here = np.array(sp.prop2b(gm, state, et - np.linalg.norm(sc) / C_KM_S - t0))
    p, normal = here[:3], np.cross(here[:3], here[3:])
    axes = camera(et, sc)
    z = (p - sc) / np.linalg.norm(p - sc)
    x = axes[0] - (axes[0] @ z) * z
    x /= np.linalg.norm(x)
    view = np.array([x, np.cross(z, x), z])
    a = np.asarray(Image.open(os.path.join(d, name + ".jpg")).convert("L")).astype(float)
    a -= np.median(a, axis=1, keepdims=True)
    y, x = (int(q.mean()) for q in np.nonzero(a > 60))
    shot = np.maximum(a[y - 24 : y + 24, x - 24 : x + 24], 0)
    km = np.linalg.norm(sc - p) / t["camera"]["focalPx"]
    match = lambda m: peak(shot, egg(m, c["radiiKm"], view, sun, 24, km))[0]
    n, long = normal / np.linalg.norm(normal), -p / np.linalg.norm(p)
    side = np.cross(n, long)
    turn = lambda w: np.array([math.cos(w) * long + math.sin(w) * side, math.cos(w) * side - math.sin(w) * long, n])
    turns = {w: match(turn(math.radians(w))) for w in range(-90, 90, 5)}
    best = max(turns, key=turns.get)
    rng = np.random.default_rng(1993)
    others = np.array([match(np.linalg.qr(rng.normal(size=(3, 3)))[0]) for _ in range(1500)])
    print(f"photo de {c['at']}, {np.linalg.norm(sc - p):.0f} km : grand axe vers le corps {turns[0]:.3f}, au mieux {turns[best]:.3f} à {best}°, au pire {min(turns.values()):.3f} ; au hasard : médiane {np.median(others):.3f}, au mieux {others.max():.3f}, {100 * (others > turns[0]).mean():.1f} % font mieux")
    return {"at": at[:19] + "Z", "match": round(float(turns[0]), 3), "bestTurnDeg": best, "bestMatch": round(float(turns[best]), 3), "worstMatch": round(float(min(turns.values())), 3), "randomMedian": round(float(np.median(others)), 3), "randomBetterPercent": round(100 * float((others > turns[0]).mean()), 1)}


def cmd_moon(t, a):
    d, rows, near = prepare(t)
    with ProcessPoolExecutor(5, initializer=start, initargs=(t, d)) as pool:
        seen = list(pool.map(sight, rows))
    start(t, d)
    out = [s for s in seen if isinstance(s[2], str)]
    shots = [dict(s[2], id=s[0], at=s[1]) for s in seen if not isinstance(s[2], str)]
    glow = np.array([s["glow"] for s in shots])
    print(f"{len(shots)} photos sur {len(rows)}, éclat constant à {100 * glow.std() / glow.mean():.0f} % près ; écartées : {', '.join(f'{s[1][11:19]} {s[2]}' for s in out)}")
    t0 = sp.str2et(t["epoch"])
    ecl = sp.pxform("J2000", "ECLIPJ2000", 0)
    spin = -(pk.bmat(t["mapRotation"]["ra"], t["mapRotation"]["dec"], 0)[2])

    def describe(gm, use=shots):
        r, v, chi, miss, sigma = orbit(use, gm, t0)
        e = sp.oscelt([*(ecl @ r), *(ecl @ v)], 0, gm)
        h = np.cross(r, v)
        axis = e[0] / (1 - e[1]) if e[1] < 1 else None
        return dict(r=r, v=v, chi=chi, miss=miss, sigma=sigma, e=e, a=axis, tilt=math.degrees(math.acos(h @ spin / np.linalg.norm(h))))

    ours = describe(t["gmKm3S2"])
    for gm in [t["gmKm3S2"], *t["otherGm"]]:
        o = describe(gm)
        day = 2 * math.pi * math.sqrt(o["a"] ** 3 / gm) / 86400 if o["a"] else math.inf
        print(f"GM {gm:.5f} : à {np.linalg.norm(o['r']):.1f} km ± {o['sigma']:.1f}, {1000 * np.linalg.norm(o['v']):.2f} m/s, e {o['e'][1]:.3f}, tour en {day:.2f} j, inclinée de {o['tilt']:.0f}° ; khi-deux {o['chi']:.0f}, écart aux visées {o['miss'].mean():.2f} km ; place à {np.linalg.norm(o['r'] - ours['r']):.1f} km de la nôtre")
    halves = [describe(t["gmKm3S2"], shots[i::2]) for i in (0, 1)]
    print(f"témoin : une photo sur deux, puis les autres : {np.linalg.norm(halves[0]['r'] - halves[1]['r']):.1f} km d'écart")
    e, gm = ours["e"], t["gmKm3S2"]
    face = {"closeUp": close_up(t, d, near[0], [*ours["r"], *ours["v"]], gm, t0)} if near else {}
    data = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}
    data[t["moon"]] = {
        "$comment": f"Écrit par `node scripts/spice-pose.mjs moon {t['id']}` (`scripts/spice-pose/moon.py`). `probeKm` : la sonde vue du corps ; `toward` : la direction de la lune vue de la sonde ; repère J2000 équatorial.",
        "gmKm3S2": gm,
        "elements": {
            "semiMajorAxisKm": round(ours["a"], 3),
            "eccentricity": round(e[1], 6),
            "inclinationDeg": round(math.degrees(e[2]), 4),
            "ascendingNodeDeg": round(math.degrees(e[3]), 4),
            "argPericentreDeg": round(math.degrees(e[4]), 4),
            "meanAnomalyDeg": round(math.degrees(e[5]), 4),
            "epoch": t["epoch"] + ".000Z",
            "periodDays": round(2 * math.pi * math.sqrt(ours["a"] ** 3 / gm) / 86400, 6),
        },
        "atEpoch": {"distanceKm": round(float(np.linalg.norm(ours["r"])), 1), "speedMS": round(1000 * float(np.linalg.norm(ours["v"])), 2), "sigmaKm": round(ours["sigma"], 1), "gapKm": round(float(ours["miss"].mean()), 2), "halvesKm": round(float(np.linalg.norm(halves[0]["r"] - halves[1]["r"])), 1), "tiltToSpinDeg": round(ours["tilt"], 1)},
        **face,
        "sightings": [{"id": s["id"], "at": s["at"], "probeKm": [round(float(x), 2) for x in s["sc"]], "toward": [round(float(x), 8) for x in s["ray"]]} for s in shots],
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("écrit", os.path.relpath(OUT, pk.ROOT))
