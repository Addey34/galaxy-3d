"""
Ligne de commande de l'outil de pose (cf. `posekit.py` pour la méthode). Lancé par
`node scripts/spice-pose.mjs`, qui prépare l'environnement Python ; jamais à la main.

  fetch  <cible>                  noyaux et images dans .cache/spice-pose/<cible>/
  search <cible> [--model corps]  recherche à l'aveugle ; écart à la vérité si la recette en a une
  guard  <cible>                  la GARDE : le bon modèle à moins de maxErrorDeg de la vérité, et
                                  chaque témoin sous maxWitnessRatio de son score ; code 1 sinon
  truth  <cible>                  score des contours à l'orientation vraie, contre des tirages au hasard
  limb   <cible>                  ÉCHELLE de la caméra mesurée au limbe, contre `pixelScaleRad` ;
                                  code 1 au-delà de --tolerance pour cent
  spin   <corps>                  la rotation MESURÉE d'un noyau qui accélère (`spins` de la recette),
                                  écrite dans scripts/measured-spin.json
  align  <cible qui culbute>      une orientation par photo, tirée de ses cratères, dans scripts/tumbler-poses.json ;
                                  --scratch refait tout sans les poses publiées et dit l'écart (cf. `tumbler.py`)
  motion <cible qui culbute>      ses photos reliées par la mécanique : une trajectoire par longue période, l'orientation de chaque
                                  photo, et la table que l'application lit ; --witness prédit chaque passage sans ses photos
                                  (cf. `motion.py`)
  stereo <cible survolée>         le relief par stéréo : la forme (.cache/shapes/), les visées ajustées et les témoins dans
                                  scripts/stereo-shapes.json (cf. `stereo.py`)
  moon   <cible>                  la place d'une lune sur les photos de la sonde qui l'a découverte, écrit scripts/moon-sightings.json
                                  (cf. `moon.py`)
  map    <cible qui culbute>      sa carte, et le témoin de deux lots de photos indépendants
  fetch | scale | map  <cible à `plate`>  la même chose depuis la planche publiée d'un article (cf. `plate.py`)
"""
import argparse
import math
import json
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# Un seul fil d'algèbre par processus : dix processus qui en ouvrent seize chacun vont plusieurs fois moins vite.
for threads in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(threads, "1")
import numpy as np  # noqa: E402
from scipy.ndimage import shift as subpixel  # noqa: E402

import moon  # noqa: E402
import motion  # noqa: E402
import plate  # noqa: E402
import posekit as pk  # noqa: E402
import stereo  # noqa: E402
import tumbler  # noqa: E402

RECIPE = os.path.join(pk.ROOT, "scripts", "spice-pose-targets.json")


def target(name, recipe=RECIPE):
    t = json.load(open(recipe, encoding="utf-8"))["targets"][name]
    t["id"] = name
    return t


def rotation_rate(body):
    """Degrés par jour, depuis la période de la fiche (heures), ou depuis la rotation mesurée d'un noyau qui accélère."""
    measured = json.load(open(os.path.join(pk.ROOT, "scripts", "measured-spin.json"), encoding="utf-8"))
    if body in measured:
        # Les images de la recette sont du début du séjour, là où la rotation uniforme est juste.
        return measured[body]["uniform"]["pmRateDegPerDay"]
    f = json.load(open(os.path.join(pk.ROOT, "src", "registry", "entities", body + ".json"), encoding="utf-8"))

    def find(o):
        if isinstance(o, dict):
            if "rotationPeriod" in o and isinstance(o["rotationPeriod"], dict) and "value" in o["rotationPeriod"]:
                return o["rotationPeriod"]["value"]
            for v in o.values():
                r = find(v)
                if r is not None:
                    return r
        return None

    hours = find(f)
    if not hours and f.get("facts", {}).get("rotationPeriod", {}).get("detail") == "synchronousRotation":
        # Rotation synchrone (les lunes d'Uranus) : la période est celle de l'orbite.
        hours = f["facts"]["orbitPeriodDays"]["value"] * 24
    if not hours:
        # Une lune dont la fiche écrit sa période dans `rotationSpeed` (Nix, Hydre) : en heures, ou en jours.
        turn = (f.get("config", {}).get("rotationSpeed") or {}).get("$rotationHours")
        hours = turn["$days"] * 24 if isinstance(turn, dict) else turn
    if not hours:
        raise ValueError(f"{body} : pas de période de rotation dans la fiche")
    return 360 * 24 / hours


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "galaxy-spice-pose"})
    with urllib.request.urlopen(req, timeout=300) as r:
        data = r.read()
    if data[:15].lower().startswith(b"<!doctype html") or data[:6].lower() == b"<html>":
        raise RuntimeError(f"{url} : page HTML au lieu d'un fichier")
    open(path + ".part", "wb").write(data)
    os.replace(path + ".part", path)
    print(f"  téléchargé {url}")


def cmd_fetch(t, _):
    for k in t["kernels"]:
        # Une entrée peut être une adresse complète : les noyaux de Voyager viennent de trois
        # hôtes (NAIF générique, NAIF Voyager, nœud Ring-Moon du PDS).
        url = k if k.startswith("https://") else t["kernelBase"] + k
        download(url, os.path.join(pk.kernel_dir(t), os.path.basename(k)))
    for n in dict.fromkeys(t["images"] + t.get("map", {}).get("images", []) + t.get("stereo", {}).get("images", [])):
        for suf in (t["imageSuffix"], t.get("labelSuffix")) if t.get("labelSuffix") else (t["imageSuffix"],):
            download(t["imageBase"] + n + suf, os.path.join(pk.image_dir(t), n + suf))
    print("noyaux et images en cache")


def scorers(t, model_body, sp):
    cam, geo, imgs = pk.geometry(sp, t)
    own = pk.load_model(t["body"])
    radius, _ = own.volume_radius()
    mesh = own if model_body == t["body"] else pk.load_model(model_body, radius)
    s = t["search"]
    rate = rotation_rate(t["body"])
    mk = lambda b, sig: pk.Scorer(mesh, cam, geo, imgs, tuple(b), sig, rate, tuple(s["maxShiftPx"]))
    return mk(s["coarseBin"], s["coarseSigma"]), mk(s["fineBin"], s["fineSigma"]), geo


def run_search(t, model, poles, jobs):
    import spiceypy as sp

    t0 = time.time()
    coarse, fine, geo = scorers(t, model, sp)
    print(f"{t['id']} / modèle {model} : {len(geo)} images, pixel fin {fine.scene.pixel_km:.3f} km, "
          f"{len(fine.scene.P)} points ; rotation {coarse.rate:.3f} °/j", flush=True)
    res = pk.blind_search(coarse, fine, poles=poles, jobs=jobs, log=lambda m: print(m, flush=True))
    truth = geo[0].get("truth")
    for r in res:
        if truth is not None:
            r["errorDeg"] = pk.angle_between(pk.bmat(*r["x"]), truth)
    best = res[0]
    msg = f"MEILLEUR {model} : contours {best['score']:.4f}"
    if truth is not None:
        msg += f", écart à la vérité {best['errorDeg']:.2f}°"
    print(msg + f" ({time.time() - t0:.0f} s)", flush=True)
    out = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], f"search_{model}.json")
    json.dump(dict(model=model, results=res), open(out, "w"), indent=1)
    return best


def cmd_search(t, a):
    run_search(t, a.model or t["body"], a.poles, a.jobs)


def cmd_guard(t, a):
    g = t["guard"]
    own = run_search(t, t["body"], a.poles, a.jobs)
    witnesses = {w: run_search(t, w, a.poles, a.jobs)["score"] for w in g["witnesses"]}
    ok = own["errorDeg"] <= g["maxErrorDeg"]
    print(f"\n{t['body']} : écart {own['errorDeg']:.2f}° (borne {g['maxErrorDeg']}°), contours {own['score']:.4f}")
    for w, s in witnesses.items():
        ratio = s / own["score"]
        good = ratio <= g["maxWitnessRatio"]
        ok &= good
        print(f"  témoin {w} : {s:.4f}, soit {ratio:.2f} du bon modèle (borne {g['maxWitnessRatio']}) {'' if good else 'ÉCHEC'}")
    print("GARDE TENUE" if ok else "GARDE ROMPUE")
    sys.exit(0 if ok else 1)


def cmd_truth(t, a):
    import spiceypy as sp

    _, fine, geo = scorers(t, a.model or t["body"], sp)
    T = geo[0]["truth"]
    print("vérité : contours", fine.score(T).round(3), "luminosité", fine.score(T, edge=False).round(3))
    rng = np.random.default_rng(0)
    for _ in range(5):
        q = rng.normal(size=4)
        q /= np.linalg.norm(q)
        w, x, y, z = q
        R = np.array([
            [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
            [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
            [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
        ])
        print(f"hasard : contours {fine.score(R).mean():.3f}, luminosité {fine.score(R, edge=False).mean():.3f}")


def cmd_witness(t, _):
    """Les témoins d'étiquette, AVANT toute recherche (2026-10-06). Une étiquette OSIRIS porte ce
    que le pipeline de l'équipe a calculé avec les mêmes noyaux : le point sous la sonde dans le
    repère qu'elle nomme, et l'azimut du nord CÉLESTE, compté dans le repère d'AFFICHAGE qu'elle
    déclare (`LINE_DISPLAY_DIRECTION`, `SAMPLE_DISPLAY_DIRECTION` : la NAC affiche ses échantillons
    vers la GAUCHE, la WAC vers la droite). Les recalculer valide la géométrie et la caméra (axes,
    rotation autour de la visée) sans rien supposer de l'orientation du corps. Code 1 si un écart
    dépasse 0,5°.

    Piège payé le 2026-10-06 : un premier témoin supposait un affichage standard et AJUSTAIT un
    décalage constant (« 90° de convention ») ; il validait ainsi des axes tournés de 90°, et la
    pose vraie de Lutetia ne reproduisait pas ses images. Un témoin ne s'ajuste pas."""
    import math
    import spiceypy as sp

    cam, geo, _ = pk.geometry(sp, t)
    _, frame, _, _, _ = sp.getfov(sp.bods2c(t["camera"]["instrument"]), 10)
    worst = 0.0
    for g in geo:
        _, _, lbl = pk.load_frame(t, g["name"])
        need = ("SUB_SPACECRAFT_LATITUDE", "SUB_SPACECRAFT_LONGITUDE", "NORTH_AZIMUTH", "ROSETTA:COORDINATE_SYSTEM")
        if not all(k in lbl for k in need):
            raise SystemExit(f"{g['name']} : étiquette sans témoins ({', '.join(k for k in need if k not in lbl)})")
        num = lambda k: float(lbl[k].split()[0])
        body_frame = lbl["ROSETTA:COORDINATE_SYSTEM"]
        lt = g["d"] / 299792.458
        p, _ = sp.spkpos(t["spacecraft"], g["et"], body_frame, "LT+S", t["naifBody"])
        _, lon, lat = sp.reclat(np.array(p))
        dlat = math.degrees(lat) - num("SUB_SPACECRAFT_LATITUDE")
        dlon = (math.degrees(lon) - num("SUB_SPACECRAFT_LONGITUDE") + 180) % 360 - 180
        down = cam.line_axis if lbl.get("LINE_DISPLAY_DIRECTION", "DOWN") == "DOWN" else -cam.line_axis
        right = cam.sample_axis if lbl.get("SAMPLE_DISPLAY_DIRECTION", "RIGHT") == "RIGHT" else -cam.sample_axis
        z = np.array(sp.pxform("J2000", frame, g["et"])) @ np.array([0, 0, 1.0])
        az = math.degrees(math.atan2(z @ down, z @ right)) % 360
        daz = (az - num("NORTH_AZIMUTH") + 180) % 360 - 180
        worst = max(worst, abs(dlat), abs(dlon * math.cos(lat)), abs(daz))
        print(f"{g['name']} : sous la sonde {dlat:+.3f}° / {dlon:+.3f}° ({body_frame}), nord {daz:+.2f}°")
    print(f"écart maximal {worst:.3f}° : " + ("TÉMOINS TENUS" if worst <= 0.5 else "TÉMOINS ROMPUS"))
    sys.exit(0 if worst <= 0.5 else 1)


def cmd_limb(t, a):
    """L'ÉCHELLE de la caméra, mesurée au limbe (2026-10-07) : sur chaque image de la recette, un
    cercle ajusté au bord du disque (`posekit.limb_circle`), divisé par le rayon angulaire du corps
    (rayon de la fiche, distance des noyaux). Médiane des images dont le bord est assez long
    (`--min-arc` degrés, 200 points), comparée à `camera.pixelScaleRad` ; code 1 au-delà de
    `--tolerance` pour cent, ou s'il reste moins de trois images. Ne vaut que pour un corps
    presque SPHÉRIQUE : Miranda, triaxiale, rend 129 500 à 132 500 pour une caméra à ~127 400.
    Mesure qui a tranché l'échelle des images Voyager corrigées : Titania, disque entier sur six
    images, 127 234 à 127 521 px/rad, quand la corrélation restait plate."""
    import spiceypy as sp

    names = list(dict.fromkeys(t["images"] + t.get("map", {}).get("images", [])))
    cam, geo, imgs = pk.geometry(sp, dict(t, images=names))
    radius, _ = pk.load_model(t["body"]).volume_radius()
    declared = 1 / t["camera"]["pixelScaleRad"]
    kept = []
    for g, image in zip(geo, imgs):
        c = pk.limb_circle(image)
        if c is None:
            print(f"{g['name']} : aucun disque, écartée")
            continue
        scale = c["radius"] / math.asin(radius / g["d"])
        ok = c["arcDeg"] >= a.min_arc and c["points"] >= 200
        print(f"{g['name']} : rayon {c['radius']:.1f} px sur {c['arcDeg']:.0f}° ({c['points']} points), "
              f"{scale:.0f} px/rad" + ("" if ok else " ; bord trop court, écartée"))
        if ok:
            kept.append(scale)
    if len(kept) < 3:
        print(f"MESURE IMPOSSIBLE : {len(kept)} image(s) au bord assez long")
        sys.exit(2)
    med = float(np.median(kept))
    dev = 100 * (med / declared - 1)
    print()
    print(f"médiane {med:.0f} px/rad sur {len(kept)} images ({min(kept):.0f} à {max(kept):.0f}), "
          f"recette {declared:.0f}, écart {dev:+.2f} % (borne {a.tolerance} %)")
    print("ÉCHELLE TENUE" if abs(dev) <= a.tolerance else "ÉCHELLE ROMPUE")
    sys.exit(0 if abs(dev) <= a.tolerance else 1)


def cmd_map(t, a):
    """Carte d'albédo relatif depuis les images `mapImages` de la recette, à la pose `--pose`
    (`truth` : le repère de vérité ; `search` : le meilleur résultat de `search`). Deux groupes
    séparés par `mapSplitPhase` (degrés) sont cartographiés À PART et comparés par blocs de 2° :
    on ne livre que si deux vues indépendantes s'accordent. Écrit des TIFF flottants (NoData 0)."""
    import spiceypy as sp
    from PIL import Image

    m = t["map"]
    sub = dict(t, images=m["images"])
    cam, geo, imgs = pk.geometry(sp, sub)
    mesh = pk.load_model(t["body"])
    radius, _ = mesh.volume_radius()
    atlas = m.get("projection") == "atlas"
    if atlas:
        # Carte dans l'ATLAS du modèle (2026-10-06) : chaque point de surface a son texel, même
        # là où plusieurs surfaces partagent une direction (le cou de 67P).
        size = m["atlasSize"]
        labels, charts, texel_area = pk.atlas_charts(mesh, size)
        texel_km = math.sqrt(texel_area)
        grids = {k: pk.AtlasGrid(size) for k in ("all", "A", "B", "mosaic")}
        spacing = texel_km / 2
        P, N, UV = mesh.sample(spacing, with_uv=True)
        cells = grids["all"].cells(UV)
        print(f"{len(P)} points au pas de {spacing:.4f} km, atlas de {size} x {size}, {charts} îles, texel de {texel_km * 1000:.1f} m", flush=True)
    else:
        grids = {k: pk.MapGrid(a.step) for k in ("all", "A", "B", "mosaic")}
        # `pointsPerCell` : un œuf allongé étire ses cases loin de l'axe, deux points par côté y laissent du pointillé (Nix).
        spacing = math.radians(a.step) * radius / m.get("pointsPerCell", 2)
        P, N = mesh.sample(spacing)
        print(f"{len(P)} points au pas de {spacing:.3f} km, carte de {grids['all'].nx} x {grids['all'].ny}", flush=True)
    def add(grid, lat, lon, idx, value, weight):
        if atlas:
            grid.add_cells(cells[idx], value, weight)
        else:
            grid.add(lat, lon, value, weight)
    if a.pose == "search":
        res = json.load(open(os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"], f"search_{t['body']}.json")))
        B0 = pk.bmat(*res["results"][0]["x"])
        _, g0, _ = pk.geometry(sp, t)
        et0, rate = g0[0]["et"], rotation_rate(t["body"])
        pose_at = lambda g: pk.rz_deg(rate * (g["et"] - et0) / 86400) @ B0
    else:
        pose_at = lambda g: g["truth"]
    scene = pk.make_scene(mesh, min(g["d"] for g in geo) / cam.ks * 4)
    name_order, sharp = m.get("mosaicOrder"), {}
    whole, full = cam, scene
    known = stereo.pointings(t["id"])
    for g, image in zip(geo, imgs):
        B = pose_at(g)
        cam, scene, bins, zoomed, reach = whole, full, (4, 4), 1, t["search"]["maxShiftPx"]
        if "pixelKm" in m:
            cam, g, image, zoomed = pk.close_up(whole, g, image, np.abs(mesh.pos).max(), m["pixelKm"], m.get("closeUpMarginPx", 24))
            scene, bins, reach = pk.make_scene(mesh, g["d"] / cam.ks, 3), (1, 1), [v * zoomed for v in reach]
        if g["name"] in known:
            # Une visée ajustée avec toutes les autres (`stereo`) vaut mieux que celle d'un contour seul : sa part entière déplace la
            # lecture, sa fraction de pixel la photo.
            shift = tuple(round(v) for v in known[g["name"]])
            image = subpixel(image, [w - v for w, v in zip(shift, known[g["name"]])], order=1)
        else:
            shift = pk.pointing_shift(scene, cam, B, g, image, bins, tuple(reach), m.get("maskNoData", False))
        lat, lon, refl, w, iof, idx = pk.reflectance_samples(
            P, N, cam, B, g, image, shift, max_angle=m.get("maxAngle", 70.0), spacing=spacing,
            limb_px=round(m.get("limbPx", 0) * zoomed), fill_shadows=name_order is not None,
        )
        shift = tuple(round(float(v) / zoomed, 2) for v in shift)
        if len(refl) < 100:
            print(f"{g['name']} : {len(refl)} points, écartée", flush=True)
            continue
        refl = refl / np.median(refl)  # la phase change d'une image à l'autre : relatif à l'image
        if m.get("weightByResolution"):
            # Une image 4 fois plus fine pèse 16 fois plus (2026-10-06, Miranda) : sans cela, les
            # vues lointaines, quatre fois plus nombreuses en points, noyaient le détail des vues
            # rapprochées dans la moyenne. Pixel au sol pris à la distance du centre.
            w = w / (g["d"] / whole.ks) ** 2
        # Une ombre ou un bord rasant que le modèle ne résout pas sort à presque zéro, et la
        # division par Lommel-Seeliger le gonfle : franges noires vues sur Lutetia (2026-10-06).
        if name_order is not None and g["name"] in name_order:
            # Dans la mosaïque recalée, une ombre portée est du sol vu : l'écarter laissait une autre vue la remplacer par une tache
            # claire à bord franc.
            seen = (refl > 0.1) & (refl < 2.0)
            sharp[g["name"]] = (lat[seen], lon[seen], iof[seen] / np.median(iof), w[seen] ** m.get("weightPower", 1))
        keep = (refl > 0.5) & (refl < 2.0)
        lat, lon, refl, w, iof, idx = lat[keep], lon[keep], refl[keep], w[keep], iof[keep], idx[keep]
        phase = math.degrees(math.acos(np.clip((-g["p"] / g["d"]) @ (g["sun"] / np.linalg.norm(g["sun"])), -1, 1)))
        # Deux groupes INDÉPENDANTS : par phase (un survol : approche, puis départ), ou par date
        # quand toutes les images ont la même phase (67P, été 2014 : deux journées distinctes).
        if "splitTime" in m:
            group = "A" if g["et"] < sp.str2et(m["splitTime"]) else "B"
        else:
            group = "A" if phase < m["splitPhase"] else "B"
        add(grids["all"], lat, lon, idx, refl, w)
        add(grids[group], lat, lon, idx, refl, w)
        # PHOTOMOSAÏQUE : l'I/F brut, ombrage du relief compris, des images de phase intermédiaire
        # (`mosaicPhase`). Pendant un survol le Soleil éclaire la surface sous presque le même angle
        # (Lutetia tourne de 22° en 30 min) : l'ombrage reste cohérent d'une image à l'autre.
        lo, hi = m.get("mosaicPhase", [None, None])
        if name_order is None and lo is not None and lo <= phase <= hi:
            add(grids["mosaic"], lat, lon, idx, iof / np.median(iof), w)
        print(f"{g['name']} : phase {phase:5.1f}°, groupe {group}, {len(refl)} points, décalage {shift}", flush=True)
    for name in name_order or []:
        # MOSAÏQUE RECALÉE (`map.mosaicOrder`) : chaque vue, dans l'ordre de la recette, glisse localement sur ce qui est déjà posé.
        lat, lon, value, weight = sharp[name]
        own = pk.MapGrid(a.step)
        own.add(lat, lon, value, weight)
        base = grids["mosaic"].mean()
        if (base > 0).any():
            field, r0, r1, n = pk.local_offsets(pk.fill_small_gaps(base), pk.fill_small_gaps(own.mean()), a.step)
            if field is None:
                print(f"{name} : aucun bloc commun, écartée de la mosaïque")
                continue
            i = np.clip(((90 - lat) / a.step).astype(int), 0, own.ny - 1)
            j = np.clip(((lon + 180) / a.step).astype(int), 0, own.nx - 1)
            shift_km = math.radians(a.step) * radius * np.hypot(field[0][i, j], field[1][i, j] * np.cos(np.radians(lat)))
            print(f"{name} : {n} blocs, ressemblance {r0:.2f} puis {r1:.2f} recalée, glissement médian {1000 * np.median(shift_km):.0f} m")
            lat, lon = np.clip(lat - field[0][i, j] * a.step, -89.99, 89.99), lon + field[1][i, j] * a.step
            both = own.mean() > 0
            both &= base > 0
            # Même clarté que ce qui est déjà posé, sinon la limite d'une vue se lit comme un bord du sol.
            value = value * np.median(base[both]) / np.median(own.mean()[both])
        grids["mosaic"].add(lat, lon, value, weight)
    out = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"])
    maps = {k: v.mean() for k, v in grids.items()}
    for k, v in maps.items():
        Image.fromarray(v.astype(np.float32), mode="F").save(os.path.join(out, f"map_{k}.tif"))
    if atlas:
        # Dans l'atlas, un texel couvre partout à peu près la même aire (xatlas l'égalise) : la
        # couverture est la part des texels d'île qui ont une mesure. Les distances sont en texels,
        # l'équivalent de 2° et de 1 à 3° de grand cercle sur le rayon équivalent.
        area = (labels > 0).astype(float)
        px_per_deg = math.radians(1) * radius / texel_km
        block, step_unit, shifts = 2.0 * px_per_deg, 1.0, tuple(round(d * px_per_deg) for d in (1, 2, 3))
    else:
        lat_c = 90 - (np.arange(grids["all"].ny) + 0.5) * a.step
        area = np.cos(np.radians(lat_c))[:, None] * np.ones((1, grids["all"].nx))
        block, step_unit, shifts = 2.0, a.step, (1, 2, 3)
    cov = lambda v: float((area * (v > 0)).sum() / area.sum())
    print(f"couverture : tout {cov(maps['all']):.1%}, A {cov(maps['A']):.1%}, B {cov(maps['B']):.1%}")
    agree = pk.block_agreement(pk.fill_small_gaps(maps["A"]), pk.fill_small_gaps(maps["B"]), block, step_unit)
    print(f"accord radiométrique A/B par blocs de 2° : {agree['blocks']} blocs communs, r {agree['r']:.3f}, sans la moyenne de chaque latitude {agree['r_lat']:.3f}")
    reg = pk.shape_registration(maps["A"], maps["B"], step_unit, shifts)
    print(f"recalage des formes A/B : r {reg['at_zero']:.3f} au décalage nul, {reg['max_shifted']:.3f} au mieux décalé de 1 à 3° (moyenne {reg['mean_shifted']:.3f})")
    if not atlas and a.step > 0.25:
        # Mesuré le 2026-10-06 : au pas de 1°, un décalage de 1° ne vaut qu'une case, sous la largeur
        # du filtre, et le témoin rendait 0,83 au décalage nul contre 0,81 décalé.
        print("  témoin de recalage NON SIGNIFICATIF à ce pas : le relancer à 0,25° ou moins")
    if (maps["mosaic"] > 0).any():
        mreg = pk.shape_registration(maps["mosaic"], maps["A"], step_unit, shifts)
        print(f"photomosaïque : couverture {cov(maps['mosaic']):.1%}, recalage des formes contre A r {mreg['at_zero']:.3f} au décalage nul, {mreg['max_shifted']:.3f} au mieux décalée")
    write_texture(t, out, a.step)
    json.dump(dict(coverage={k: cov(v) for k, v in maps.items()}, agreement=agree, registration=reg, step=a.step, pose=a.pose,
                   **({"atlasSize": m["atlasSize"], "texelKm": texel_km} if atlas else {})),
              open(os.path.join(out, "map_report.json"), "w"), indent=1)


def write_texture(t, out, step):
    """`map_texture.tif` depuis les cartes sauvées : `texture: "detail"` transfère le relief fin de
    la photomosaïque sur la carte d'albédo A ; sinon la carte du groupe `textureGroup`, comblée."""
    from PIL import Image

    m = t["map"]
    load = lambda k: np.array(Image.open(os.path.join(out, f"map_{k}.tif"))).astype(float)
    if m.get("projection") == "atlas":
        # Mêmes réglages que la carte équirectangulaire, convertis en texels sur le rayon équivalent.
        mesh = pk.load_model(t["body"])
        radius, _ = mesh.volume_radius()
        labels, _, texel_area = pk.atlas_charts(mesh, m["atlasSize"])
        px_per_deg = math.radians(1) * radius / math.sqrt(texel_area)
        tex = pk.atlas_texture(load("A"), load("mosaic"), labels, 1.5 * px_per_deg, 2.0 * px_per_deg)
    elif m.get("texture") == "detail":
        mosaic = load("mosaic")
        if "minIslandDeg" in m:
            mosaic = pk.drop_islands(mosaic, step, m["minIslandDeg"])
        # `detailBase: "flat"` : les photos seules. Un modèle de forme grossier imprime ses creux dans l'albédo (un anneau clair sur
        # Protée, absent des photos).
        flat = m.get("detailBase") == "flat"
        base = np.where(mosaic > 0, 1.0, 0) if flat else load(m.get("detailBase", "A"))
        tex = pk.detail_texture(base, mosaic, step, m.get("detailSigmaDeg", 1.5), edge_deg=m.get("detailEdgeDeg", 0))
    else:
        tex = pk.texture_fill(load(m.get("textureGroup", "A")), round(2.0 / step))
    if m.get("smoothDeg"):
        tex = pk.ground_smooth(tex, step, m["smoothDeg"])
    Image.fromarray(tex.astype(np.float32), mode="F").save(os.path.join(out, "map_texture.tif"))
    print(f"texture écrite : {os.path.join(out, 'map_texture.tif')} ({tex.shape[1]} x {tex.shape[0]})")


def fit_spin(days, drift, tolerance):
    """La dérive en peu de nœuds [jour, degrés, degrés par jour], reliés par une cubique d'Hermite.

    Moindres carrés sur la valeur et la pente à chaque nœud ; un nœud s'ajoute au milieu de l'intervalle
    où l'écart est le plus grand, jusqu'à la tolérance."""
    knots = [days[0], days[-1]]
    while True:
        k = np.array(knots)
        n = len(k)
        i = np.clip(np.searchsorted(k, days, side="right") - 1, 0, n - 2)
        h = k[i + 1] - k[i]
        s = (days - k[i]) / h
        rows = np.arange(len(days))
        A = np.zeros((len(days), 2 * n))
        A[rows, 2 * i] = 2 * s**3 - 3 * s**2 + 1
        A[rows, 2 * i + 1] = (s**3 - 2 * s**2 + s) * h
        A[rows, 2 * i + 2] = -2 * s**3 + 3 * s**2
        A[rows, 2 * i + 3] = (s**3 - s**2) * h
        x = np.linalg.lstsq(A, drift, rcond=None)[0]
        error = np.abs(A @ x - drift)
        if error.max() < tolerance:
            return [[float(round(k[j], 1)), float(round(x[2 * j], 2)), float(round(x[2 * j + 1], 4))] for j in range(n)]
        if n > 40:
            raise RuntimeError("40 nœuds ne suffisent pas : le mouvement n'est pas lisse")
        worst = min(max(int(np.searchsorted(k, days[error.argmax()], side="right")), 1), n - 1)
        knots = sorted(knots + [round((k[worst - 1] + k[worst]) / 2, 1)])


def cmd_spin(t, _):
    """L'attitude reconstruite d'un noyau (fichiers CK), réduite à sa dérive sur la rotation uniforme publiée.

    Les fichiers se recouvrent et le plus récent l'emporte, l'ordre de la recette : c'est la règle de SPICE."""
    import hashlib

    import spiceypy as sp

    for k in t["kernels"]:
        download(t["kernelBase"] + k if not k.startswith("https://") else k, os.path.join(pk.kernel_dir(t), os.path.basename(k)))
    pk.furnish(sp, t)
    u = t["uniform"]

    def uniform(day):
        return np.array(sp.eul2m(math.radians((u["pmDeg"] + u["pmRateDegPerDay"] * day) % 360), math.radians(90 - u["poleDecDeg"]), math.radians(90 + u["poleRaDeg"]), 3, 1, 3))

    def drift_at(day):
        # L'angle dont le méridien origine mesuré devance celui du modèle uniforme.
        v = np.array(sp.pxform("J2000", t["frame"], day * 86400)) @ uniform(day)[0]
        return -math.degrees(math.atan2(v[1], v[0]))

    start, end = (sp.str2et(t[k]) / 86400 for k in ("from", "to"))
    days = np.append(np.arange(start, end, 0.25), end)
    drift = np.degrees(np.unwrap(np.radians([drift_at(d) for d in days])))
    # Le pas de lecture ne doit pas laisser passer un demi-tour : la dérive n'aurait plus de sens.
    if np.abs(np.diff(drift)).max() > 45:
        raise RuntimeError("dérive trop rapide pour le pas de lecture")
    knots = fit_spin(days, drift, t["toleranceDeg"])
    witnesses = []
    for at in t["witnesses"]:
        et = sp.str2et(at)
        m = np.array(sp.pxform("J2000", t["frame"], et))
        w, colat, ra90 = sp.m2eul(m, 3, 1, 3)
        witnesses.append({"at": at + "Z", "poleRaDeg": round(math.degrees(ra90) - 90, 3) % 360, "poleDecDeg": round(90 - math.degrees(colat), 3), "pmDeg": round(math.degrees(w) % 360, 3)})
    path = os.path.join(pk.ROOT, "scripts", "measured-spin.json")
    out = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    sha = lambda k: hashlib.sha256(open(os.path.join(pk.kernel_dir(t), k), "rb").read()).hexdigest()
    out[t["id"]] = {
        "$comment": "Écrit par `pnpm pose:spice spin " + t["id"] + "`, jamais à la main. `knots` : jours depuis J2000, degrés d'avance sur la rotation uniforme publiée, degrés par jour. `witnesses` : l'orientation LUE dans les fichiers, que les nœuds ne connaissent pas.",
        "kernelBase": t["kernelBase"],
        "attitude": {k: sha(os.path.basename(k)) for k in t["kernels"] if k.lower().endswith(".bc")},
        "frame": t["frame"],
        "from": t["from"] + "Z",
        "to": t["to"] + "Z",
        "uniform": u,
        "toleranceDeg": t["toleranceDeg"],
        "knots": knots,
        "witnesses": witnesses,
    }
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{t['id']} : {len(knots)} nœuds, dérive finale {drift[-1]:.1f} degrés, tolérance {t['toleranceDeg']}")


def cmd_texture(t, a):
    """Reconstruit la texture depuis les cartes d'une précédente commande `map`, sans reprojeter."""
    out = os.path.join(pk.ROOT, ".cache", "spice-pose", t["id"])
    step = json.load(open(os.path.join(out, "map_report.json")))["step"]
    write_texture(t, out, step)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["fetch", "search", "guard", "truth", "witness", "map", "texture", "limb", "spin", "align", "motion", "scale", "stereo", "moon"])
    p.add_argument("target")
    p.add_argument("--model")
    p.add_argument("--poles", type=int, default=400)
    p.add_argument("--pose", choices=["truth", "search"], default="truth")
    p.add_argument("--step", type=float, default=0.25, help="pas de la carte, degrés")
    p.add_argument("--recipe", default=RECIPE, help="autre recette, pour falsifier une garde")
    p.add_argument("--tolerance", type=float, default=1.0, help="limb : écart toléré, pour cent")
    p.add_argument("--min-arc", type=float, default=90.0, help="limb : arc de bord minimal, degrés")
    p.add_argument("--rounds", type=int, default=2, help="align, motion : tours de recalage (motion 0 : garde la trajectoire écrite)")
    p.add_argument("--scratch", action="store_true", help="align : repart des seules photos et juge les poses publiées")
    p.add_argument("--shared", type=float, default=motion.SHARED, help="motion : part de la surface que deux photos doivent avoir en commun")
    p.add_argument("--witness", action="store_true", help="motion : prédit chaque passage sans ses photos, n'écrit rien")
    p.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 2))
    a = p.parse_args()
    if a.command == "spin":
        t = json.load(open(a.recipe, encoding="utf-8"))["spins"][a.target]
        cmd_spin({**t, "id": a.target}, a)
        return
    t = target(a.target, a.recipe)
    if "plate" in t:
        {"fetch": plate.cmd_fetch, "scale": plate.cmd_scale, "map": plate.cmd_map}[a.command](t, a)
        return
    if "tumbling" in t and a.command in ("align", "motion", "map"):
        {"align": tumbler.cmd_align, "motion": motion.cmd_motion, "map": tumbler.cmd_map}[a.command](t, a)
        return
    {"fetch": cmd_fetch, "search": cmd_search, "guard": cmd_guard, "truth": cmd_truth, "witness": cmd_witness, "map": cmd_map, "texture": cmd_texture, "limb": cmd_limb, "stereo": stereo.cmd_stereo, "moon": moon.cmd_moon}[a.command](t, a)


if __name__ == "__main__":
    main()
