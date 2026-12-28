"""
Carte d'un corps depuis une PLANCHE PUBLIÉE (Pallas, 2026-12-28) : aucune sonde n'y est allée, aucun noyau ne décrit la caméra,
mais un article montre, datées, des photos prises de la Terre. La géométrie se calcule entièrement : la direction de la Terre et
celle du Soleil viennent d'Horizons à l'heure imprimée sous chaque photo, l'orientation du corps de l'axe et de la phase que la
scène applique (`naifRotation.bodies` du relevé), et la forme du modèle livré. Rien n'est ajusté sur le sol photographié, sauf
l'échelle de la planche, une seule pour toutes les photos, et la place de chaque disque dans sa case.

  fetch : le PDF (empreinte exigée) et la géométrie, dans `.cache/spice-pose/<cible>/`
  scale : l'échelle de la planche, balayée et jugée par les contours ; code 1 si la recette en porte une autre. L'accord du sol
          entre deux lots de photos ne la mesure pas : il monte sans fin avec elle
  map   : la carte ; code 1 si deux lots de photos sans image commune ne montrent pas le même sol, à sa place et nulle part ailleurs

Une photo ne porte que sa clarté RELATIVE. Quand l'axe est couché, chaque époque ne voit qu'un hémisphère et rien ne relie les
deux : chacun est ramené à une moyenne de 1, et la carte ne dit pas si l'un est plus clair que l'autre (`group`). Vu d'au-dessus d'un
pôle, un anneau clair et un reste d'assombrissement au bord du disque se confondent aussi : `level_rings` retire cette part.
"""
import datetime
import hashlib
import json
import math
import os
import re
import urllib.parse
import urllib.request
import zlib

import numpy as np
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter, label, map_coordinates, shift
from scipy.spatial import cKDTree

import posekit as pk

STEP = 0.5
NY, NX = round(180 / STEP), round(360 / STEP)
LAT, LON = np.meshgrid(np.radians(90 - (np.arange(NY) + 0.5) * STEP), np.radians(-180 + (np.arange(NX) + 0.5) * STEP), indexing="ij")
AREA = np.cos(LAT)
MAS = math.radians(1 / 3_600_000)
TT_MINUS_UTC = 69.184  # secondes, constant depuis 2017
FLOOR = 0.32  # cosinus : au-delà de 71 degrés, une photo floue ne renseigne plus
RIM_PX = 5  # la déconvolution éclaircit ou creuse le bord du disque
SHIFTS = (-30, -20, -10, 10, 20, 30, 90, 180)


def cached(t, name):
    return os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], name)


# --- la planche et la géométrie ---------------------------------------------


def plate_image(t):
    """La planche, lue dans son objet PDF (un tableau RVB compressé sans perte) : la clarté de chaque pixel."""
    p = t["plate"]
    data = open(cached(t, "plate.pdf"), "rb").read()
    if hashlib.sha256(data).hexdigest() != p["sha256"]:
        raise RuntimeError(f"{p['url']} : le fichier a changé d'empreinte")
    found = re.search(rb"[\r\n]%d 0 obj(.{0,600}?)stream\r?\n" % p["object"], data, re.S)
    size = int(re.search(rb"/Length (\d+)", found.group(1)).group(1))
    width, height = p["size"]
    rgb = np.frombuffer(zlib.decompress(data[found.end() : found.end() + size]), np.uint8).reshape(height, width, 3)
    return rgb.astype(float) @ np.array([0.299, 0.587, 0.114])


def disks(t):
    """Une photo par case, le fond, la date et la barre d'échelle retirés."""
    p = t["plate"]
    sheet, n, out = plate_image(t), p["tilePx"], []
    for photo in p["photos"]:
        y, x = p["top"][photo["row"]], p["left"] + n * photo["column"]
        tile = sheet[y : y + n, x : x + n]
        parts, _ = label(tile > 30)
        sizes = np.bincount(parts.ravel())
        sizes[0] = 0
        out.append(np.where(binary_fill_holes(parts == sizes.argmax()), tile, 0))
    return out


def horizons(command, center, dates, correction):
    query = {
        "format": "json", "COMMAND": f"'{command}'", "OBJ_DATA": "'NO'", "EPHEM_TYPE": "'VECTORS'", "CENTER": f"'{center}'",
        "TLIST": "'" + " ".join(f"{d:.8f}" for d in dates) + "'", "TLIST_TYPE": "'JD'", "TIME_TYPE": "'TDB'", "VEC_TABLE": "'1'",
        "VEC_CORR": f"'{correction}'", "REF_PLANE": "'FRAME'", "OUT_UNITS": "'KM-S'", "CSV_FORMAT": "'YES'",
    }  # fmt: skip
    url = "https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(query)
    text = json.load(urllib.request.urlopen(url, timeout=60))["result"]
    name = re.search(r"Target body name:\s*(.*?)\s{2,}", text).group(1)
    rows = [line.split(",") for line in text[text.index("$$SOE") + 5 : text.index("$$EOE")].strip().splitlines()]
    return name, [np.array([float(v) for v in r[2:5]]) for r in sorted(rows, key=lambda r: float(r[0]))]


def cmd_fetch(t, _):
    p = t["plate"]
    path = cached(t, "plate.pdf")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path):
        request = urllib.request.Request(p["url"], headers={"User-Agent": "galaxy-spice-pose"})
        data = urllib.request.urlopen(request, timeout=300).read()
        if hashlib.sha256(data).hexdigest() != p["sha256"]:
            raise RuntimeError(f"{p['url']} : empreinte inattendue")
        open(path, "wb").write(data)
    epoch = datetime.datetime(2000, 1, 1, 12)
    middle = [
        2451545 + ((datetime.datetime.fromisoformat(x["at"]) - epoch).total_seconds() + p["exposureSeconds"] / 2 + TT_MINUS_UTC) / 86400
        for x in p["photos"]
    ]
    order = np.argsort(middle)
    # Horizons rend ses lignes par date croissante : on demande et on range dans cet ordre.
    name, seen = horizons(p["horizons"], "500@399", [middle[i] for i in order], "LT+S")
    if not name.startswith(p["expectedName"]):
        raise RuntimeError(f"Horizons répond « {name} » pour {p['horizons']}")
    left = [middle[i] - np.linalg.norm(v) / 299792.458 / 86400 for i, v in zip(order, seen)]
    _, helio = horizons(p["horizons"], "500@10", left, "NONE")
    rows = [None] * len(middle)
    for i, v, when, h in zip(order, seen, left, helio):
        rows[i] = {"at": p["photos"][i]["at"], "jdTdbLeft": when, "fromEarthKm": v.tolist(), "toSunKm": (-h).tolist()}
    json.dump(rows, open(cached(t, "geometry.json"), "w"), indent=1)
    print(f"{name} : {len(rows)} photos, planche et géométrie en cache")


# --- le corps ----------------------------------------------------------------


class Ground:
    """La forme livrée : un nuage dense pour la silhouette et les faces cachées, un point par case de la carte."""

    def __init__(self, t):
        snapshot = json.load(open(os.path.join(pk.ROOT, "src", "config", "factSources.snapshot.json"), encoding="utf-8"))
        self.rotation = snapshot["naifRotation"]["bodies"][t["body"]]["rotation"]
        pos, normals, triangles, _, uv = pk.read_glb(pk.shipped_model(t["body"]))
        mesh = pk.Mesh(pos, normals, triangles, t["body"], uv)
        self.points, self.normals = mesh.scaled(t["radiusKm"]).sample(2.5)
        radius = np.linalg.norm(self.points, axis=1)
        u = np.stack([AREA * np.cos(LON), AREA * np.sin(LON), np.sin(LAT)], -1).reshape(-1, 3)
        _, near = cKDTree(self.points / radius[:, None]).query(u, k=12)
        self.cells = u * radius[near].mean(1)[:, None]
        n = self.normals[near].mean(1)
        self.cell_normals = n / np.linalg.norm(n, axis=1, keepdims=True)

    def view(self, g, turn=0):
        """Observateur, Soleil, est et nord du ciel, dans le repère du corps à l'instant où la lumière l'a quitté."""
        r = self.rotation
        b = pk.bmat(r["poleRaDeg"][0], r["poleDecDeg"][0], r["pmDeg"] + r["pmRateDegPerDay"] * (g["jdTdbLeft"] - 2451545) + turn)
        p, sun = np.array(g["fromEarthKm"]), np.array(g["toSunKm"])
        away = p / np.linalg.norm(p)
        east = np.cross([0, 0, 1], away)
        east /= np.linalg.norm(east)
        return -(b @ away), b @ sun / np.linalg.norm(sun), b @ east, b @ np.cross(away, east), np.linalg.norm(p)


def outline(ground, view, km, n):
    """La silhouette éclairée du modèle, nord en haut et est à gauche."""
    eye, sun, east, north, _ = view
    lit = (ground.normals @ eye > 0) & (ground.normals @ sun > 0.02)
    p = ground.points[lit]
    span = [[-n / 2, n / 2]] * 2
    count = np.histogram2d(-(p @ north) / km, -(p @ east) / km, bins=n, range=span)[0]
    solid = binary_fill_holes(gaussian_filter(count, 1) > 0.15 * np.median(count[count > 0]))
    return gaussian_filter(solid.astype(float), 1.5)


def place(model, photo):
    """Décalage au dixième de pixel de la photo sur le modèle, et ressemblance des deux silhouettes."""
    seen = gaussian_filter((photo > 45).astype(float), 1.5)
    f = np.fft.fft2(seen - seen.mean()) * np.conj(np.fft.fft2(model - model.mean()))
    c = np.fft.fftshift(np.fft.ifft2(f).real) / (seen.size * seen.std() * model.std())
    i, j = np.unravel_index(c.argmax(), c.shape)
    peak = lambda a, b, d: (a - d) / (2 * (a - 2 * b + d))
    n = len(photo) // 2
    return i - n + peak(c[i - 1, j], c[i, j], c[i + 1, j]), j - n + peak(c[i, j - 1], c[i, j], c[i, j + 1]), c[i, j]


def law(mu, mu0):
    """Moitié Lambert, moitié Lommel-Seeliger : la seule des lois essayées qui rend les disques unis du centre au bord."""
    mu, mu0 = np.clip(mu, 0, 1), np.clip(mu0, 0, 1)
    return 0.5 * mu0 + mu0 / np.maximum(mu0 + mu, 1e-3)


def shaded(ground, view, km, n, blur):
    """Le modèle éclairé, d'une seule teinte, avec le flou de la photo : sans lui, chaque arête du modèle s'imprime dans la carte."""
    eye, sun, east, north, _ = view
    mu, depth = ground.normals @ eye, ground.points @ eye
    i, j = (np.clip(np.floor(-(ground.points @ axis) / km + n / 2).astype(int), 0, n - 1) for axis in (north, east))
    front = np.full((n, n), -np.inf)
    np.maximum.at(front, (i, j), depth)
    k = (mu > 0) & (depth > front[i, j] - 14)
    total, count = np.zeros((n, n)), np.zeros((n, n))
    np.add.at(total, (i[k], j[k]), law(mu[k], ground.normals[k] @ sun))
    np.add.at(count, (i[k], j[k]), 1)
    return gaussian_filter(total / np.maximum(count, 1), blur)


def project(ground, view, photo, scale_mas, blur):
    """Une photo lue case par case : clarté du sol débarrassée de l'éclairage, poids, et accord des contours."""
    n = len(photo)
    eye, sun, east, north, distance = view
    km = scale_mas * MAS * distance
    dy, dx, fit = place(outline(ground, view, km, n), photo)
    pixel = lambda p: (-(p @ north) / km + n / 2, -(p @ east) / km + n / 2)
    index = lambda p: tuple(np.clip(np.floor(v).astype(int), 0, n - 1) for v in pixel(p))
    depth = np.full((n, n), -np.inf)
    np.maximum.at(depth, index(ground.points), ground.points @ eye)
    y, x = pixel(ground.cells)
    at = [y - 0.5 + dy, x - 0.5 + dx]
    mu, mu0 = ground.cell_normals @ eye, ground.cell_normals @ sun
    rim = map_coordinates(distance_transform_edt(photo > 45), at, order=1)
    seen = (ground.cells @ eye > depth[index(ground.cells)] - 14) & (mu > FLOOR) & (mu0 > FLOOR) & (rim > RIM_PX)
    light = map_coordinates(shaded(ground, view, km, n, blur), [y - 0.5, x - 0.5], order=1)
    value = np.where(seen, map_coordinates(photo, at, order=1) / np.maximum(light, 1e-2), 0)
    weight = np.where(seen, np.clip(np.minimum(mu, mu0) - FLOOR, 0, 1) ** 1.5 * np.clip((rim - RIM_PX) / 8, 0, 1), 0)
    return value.reshape(NY, NX), weight.reshape(NY, NX), fit


def brightest(ground, view, photo, scale_mas, blur):
    """Le point le plus clair d'une photo, éclairage ôté, en km au nord et à l'est du centre : `pallasMap.test.ts` l'y attend."""
    n = len(photo)
    km = scale_mas * MAS * view[4]
    dy, dx, _ = place(outline(ground, view, km, n), photo)
    ratio = photo / np.maximum(shift(shaded(ground, view, km, n, blur), (dy, dx), order=1), 0.2)
    rim = distance_transform_edt(photo > 45)
    flat = np.where(rim > 7, ratio, np.median(ratio[rim > 7]))
    fine = np.where(rim > 9, gaussian_filter(flat, 2) - gaussian_filter(flat, 14), -1)
    i, j = np.unravel_index(fine.argmax(), fine.shape)
    return -(i + 0.5 - n / 2 - dy) * km, -(j + 0.5 - n / 2 - dx) * km


# --- la carte ----------------------------------------------------------------


def blend(values, weights):
    """Un gain par photo, tiré des recouvrements, puis la moyenne pondérée ramenée à 1."""
    gain = np.array([1 / np.median(v[w > 0]) for v, w in zip(values, weights)])
    total = weights.sum(0)
    for _ in range(25):
        mean = (values * gain[:, None, None] * weights).sum(0) / np.maximum(total, 1e-9)
        for i, (v, w) in enumerate(zip(values, weights)):
            rest = total - w
            both = (w > 1e-4) & (rest > 1e-4)
            if both.any():
                others = (mean * total - v * gain[i] * w)[both] / rest[both]
                gain[i] *= np.median(others / (v[both] * gain[i])) ** 0.7
    mean = (values * gain[:, None, None] * weights).sum(0) / np.maximum(total, 1e-9)
    known = total > 0
    return np.where(known, mean / ((mean * AREA)[known].sum() / AREA[known].sum()), 0), total


def level_rings(m, w):
    """Ôte la pente de clarté entre le pôle et l'équateur (un arc de parabole) : rien ne dit si elle est au sol ou à l'optique."""
    known = w > 0
    x = np.abs(np.sin(LAT))
    basis = np.stack([np.ones_like(x), x, x * x], -1)
    weight = np.sqrt(AREA[known])[:, None]
    slope, *_ = np.linalg.lstsq(basis[known] * weight, m[known] * weight[:, 0], rcond=None)
    return np.where(known, m / (basis @ slope), 0)


def relief(m, w):
    """Le détail plus fin que 12 degrés : la clarté d'ensemble se ressemble d'elle-même."""
    s, known = 12 / STEP, w > 0
    wide = lambda a: gaussian_filter(a, s, mode=("nearest", "wrap"))
    return np.where(known, m - wide(np.where(known, m, 0)) / np.maximum(wide(known.astype(float)), 1e-3), 0)


def likeness(a, wa, b, wb, turn=0):
    b, wb = (np.roll(v, round(turn / STEP), 1) for v in (b, wb))
    k = (wa > 1e-3) & (wb > 1e-3)
    w = AREA[k]
    # Vu d'au-dessus d'un pôle, un reste d'assombrissement au bord dessine des ANNEAUX, qui se ressemblent même tournés : chaque
    # latitude est jugée contre sa propre moyenne.
    level = lambda v: (np.where(k, v, 0).sum(1) / np.maximum(k.sum(1), 1))[:, None]
    x, y = ((v - level(v))[k] for v in (a, b))
    return float((x * y * w).sum() / math.sqrt((x * x * w).sum() * (y * y * w).sum()))


def halves(values, weights):
    """Une photo sur deux contre les autres : le même sol, à sa place, et plus rien dès qu'on tourne."""
    (a, wa), (b, wb) = (blend(values[i::2], weights[i::2]) for i in (0, 1))
    a, b = relief(a, wa), relief(b, wb)
    return likeness(a, wa, b, wb), {s: likeness(a, wa, b, wb, s) for s in SHIFTS}


def load(t):
    geometry = json.load(open(cached(t, "geometry.json")))
    if [g["at"] for g in geometry] != [p["at"] for p in t["plate"]["photos"]]:
        raise RuntimeError("la géométrie en cache n'est pas celle de la recette : relancer fetch")
    groups = [p["group"] for p in t["plate"]["photos"]]
    return Ground(t), geometry, disks(t), groups


def cmd_scale(t, _):
    ground, geometry, photos, _ = load(t)
    views = [ground.view(g) for g in geometry]
    fits = {}
    for scale in np.arange(3.52, 3.77, 0.02):
        silhouettes = [outline(ground, v, scale * MAS * v[4], len(p)) for v, p in zip(views, photos)]
        fits[round(float(scale), 2)] = float(np.mean([place(m, p)[2] for m, p in zip(silhouettes, photos)]))
    for scale, fit in fits.items():
        print(f"{scale:.2f} mas/px  contours {fit:.4f}")
    best = max(fits, key=fits.get)
    print(f"meilleure échelle {best} ; recette {t['plate']['scaleMas']}")
    if abs(best - t["plate"]["scaleMas"]) > 0.021 or best in (min(fits), max(fits)):
        raise SystemExit(1)


def cmd_map(t, _):
    from PIL import Image

    ground, geometry, photos, groups = load(t)
    parts = [project(ground, ground.view(g), p, t["plate"]["scaleMas"], t["plate"]["blurPx"]) for g, p in zip(geometry, photos)]
    total, weight, ok = np.zeros((NY, NX)), np.zeros((NY, NX)), True
    for g, p, photo in zip(geometry, parts, photos):
        north, east = brightest(ground, ground.view(g), photo, t["plate"]["scaleMas"], t["plate"]["blurPx"])
        seen = (AREA * (p[1] > 0)).sum() / AREA.sum()
        print(f"{g['at']}  contours {p[2]:.4f}  vu {seen:.0%}  point le plus clair N {north:.0f} E {east:.0f} km")
    for name in dict.fromkeys(groups):
        values, weights = (np.array([p[k] for p, h in zip(parts, groups) if h == name]) for k in (0, 1))
        m, w = blend(values, weights)
        total += level_rings(m, w) * w
        weight += w
        here, turned = halves(values, weights)
        ok &= here >= 0.2 and max(turned.values()) <= 0.6 * here
        print(f"{name} : deux lots de photos se ressemblent à {here:.2f} en place, au mieux {max(turned.values()):.2f} tournés", turned if not ok else "")
    known = weight > 0
    m = np.where(known, total / np.maximum(weight, 1e-9), 1)
    # Le sol jamais bien vu reste à la teinte moyenne ; les photos s'y fondent sur `edgeDeg`.
    m = 1 + (m - 1) * np.clip(distance_transform_edt(known) * STEP / t["plate"]["edgeDeg"], 0, 1)
    print(f"vu : {(AREA * known).sum() / AREA.sum():.1%} ; contraste {math.sqrt(((m - 1) ** 2 * AREA).sum() / AREA.sum()):.3f}")
    Image.fromarray(m.astype(np.float32), mode="F").save(cached(t, "map_texture.tif"))
    Image.fromarray(np.where(known, 255, 0).astype(np.uint8)).save(cached(t, "map_seen.png"))
    if not ok:
        print("REFUSÉ : les deux lots ne montrent pas le même sol")
        raise SystemExit(1)
