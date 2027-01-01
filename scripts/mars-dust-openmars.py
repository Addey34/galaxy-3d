"""LA POUSSIÈRE DANS L'AIR DE MARS, JOUR PAR JOUR (lot 52, 2027-01-01) : OpenMARS réduit à ce que l'application dessine.

OpenMARS (Holmes, Lewis et Patel, The Open University, CC BY 4.0, https://doi.org/10.21954/ou.rd.24573205) est une
RÉANALYSE : les relevés de l'instrument Mars Climate Sounder (sonde MRO) donnés à un modèle de l'atmosphère, qui comble
entre eux. Douze cartes par jour martien, mailles de 5 degrés, de la fin de l'année martienne 27 au début de la 36.

Le dépôt pèse 73 Go ; on n'y lit QUE la poussière (`dustcol`), par plages d'octets, environ 5 Mo par fichier de 407 Mo.
Chaque jour martien devient une carte moyenne de 72 x 36 octets, en racine carrée (fin près de zéro, plafond MAX_TAU).

La date : la source compte des jours martiens depuis le début de l'année 24. Le décalage avec le jour martien de Greenwich
est retrouvé en comparant la longitude solaire qu'elle donne à celle de l'algorithme d'Allison et McEwen (2000) ;
l'écart doit rester sous MAX_LS_ERROR partout, sinon le script échoue.

Écrit public/assets/mars-dust/ (un fichier par tranche de SOLS_PER_FILE jours, et dust.json). Cache .cache/mars-dust/.

  python -m venv .cache/tide/venv && .cache/tide/venv/Scripts/python -m pip install h5py numpy
  .cache/tide/venv/Scripts/python scripts/mars-dust-openmars.py [--check]
"""
import base64
import hashlib
import io
import json
import os
import sys
import time
import urllib.request
from datetime import date
from pathlib import Path

import h5py
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "mars-dust"
OUT = ROOT / "public" / "assets" / "mars-dust"
ARTICLE = 24573205
API = f"https://api.figshare.com/v2/articles/{ARTICLE}"
HEADERS = {"User-Agent": "small-body-catalogue/1.0"}
COLUMNS, ROWS = 72, 36
SOLS_PER_FILE = 60
# Au-delà, le voile est déjà opaque : trois mailles sur dix mille dépassent, et l'octet reste fin pour un ciel calme.
MAX_TAU = 12
MAX_LS_ERROR = 0.1
SOL_DAYS = 1.0274912517
MSD_EPOCH = 2405522.0028779


class Remote(io.RawIOBase):
    """Un fichier distant lu par blocs, gardés en mémoire : HDF5 saute sans cesse d'un endroit à l'autre."""

    BLOCK = 1 << 18

    def __init__(self, url, size):
        self.url, self.size, self.at, self.blocks = url, size, 0, {}

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = [offset, self.at + offset, self.size + offset][whence]
        return self.at

    def _fetch(self, first, last):
        for attempt in range(6):
            try:
                request = urllib.request.Request(self.url, headers={**HEADERS, "Range": f"bytes={first}-{last - 1}"})
                with urllib.request.urlopen(request, timeout=90) as answer:
                    if answer.status != 206:
                        raise OSError(f"le serveur ne sert plus de plage ({answer.status})")
                    data = answer.read()
                if len(data) != last - first:
                    raise OSError("plage tronquée")
                return data
            except OSError:
                if attempt == 5:
                    raise
                time.sleep(3 * (attempt + 1))

    def readinto(self, buffer):
        count = min(len(buffer), self.size - self.at)
        if count <= 0:
            return 0
        low, high = self.at // self.BLOCK, (self.at + count - 1) // self.BLOCK
        missing = [i for i in range(low, high + 1) if i not in self.blocks]
        if missing:
            first = missing[0] * self.BLOCK
            data = self._fetch(first, min((missing[-1] + 1) * self.BLOCK, self.size))
            for i in range(missing[0], missing[-1] + 1):
                self.blocks[i] = data[i * self.BLOCK - first : (i + 1) * self.BLOCK - first]
        block = b"".join(self.blocks[i] for i in range(low, high + 1))
        start = self.at - low * self.BLOCK
        buffer[:count] = block[start : start + count]
        self.at += count
        return count


def read_json(url, name):
    path = CACHE / name
    if not path.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=60) as answer:
            content = json.load(answer)
        path.write_text(json.dumps({"read": str(date.today()), "content": content}), "utf8")
    return json.loads(path.read_text("utf8"))


def fetch():
    """Le dépôt et la poussière de chacun de ses fichiers, un .npz par fichier."""
    CACHE.mkdir(parents=True, exist_ok=True)
    answer = read_json(API, "article.json")
    article = {**answer["content"], "read": answer["read"]}
    files = read_json(f"{API}/files?page_size=300", "files.json")["content"]
    if article["license"]["name"] != "CC BY 4.0":
        raise SystemExit(f"la licence a changé : {article['license']['name']}")
    maps = sorted((f for f in files if f["name"].startswith("openmars_my")), key=lambda f: f["name"])
    for i, file in enumerate(maps):
        path = CACHE / (file["name"][:-3] + ".npz")
        if path.exists():
            continue
        with h5py.File(Remote(file["download_url"], file["size"]), "r") as source:
            part = path.with_suffix(".part.npz")
            np.savez(part, **{k: source[v][:] for k, v in
                              {"dust": "dustcol", "time": "time", "Ls": "Ls", "MY": "MY", "lat": "lat", "lon": "lon"}.items()})
            os.replace(part, path)
        print(f"{i + 1}/{len(maps)} {file['name']}", flush=True)
        time.sleep(1)
    coverage = CACHE / "MCS_ret_coverage.nc"
    if not coverage.exists():
        url = next(f["download_url"] for f in files if f["name"] == coverage.name)
        with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=60) as answer:
            coverage.write_bytes(answer.read())
    return article, [CACHE / (f["name"][:-3] + ".npz") for f in maps]


def solar_longitude(jd):
    """Allison et McEwen (2000), https://www.giss.nasa.gov/tools/mars24/help/algorithm.html : 0,01 degré."""
    d = jd - 2451545.0
    rad = np.pi / 180
    mean = 19.3871 + 0.52402073 * d
    planets = sum(a * np.cos((0.985626 * d / t + p) * rad) for a, t, p in [
        (0.0071, 2.2353, 49.409), (0.0057, 2.7543, 168.173), (0.0039, 1.1177, 191.837), (0.0037, 15.7866, 21.736),
        (0.0021, 2.1354, 15.704), (0.0020, 2.4694, 95.528), (0.0018, 32.8493, 49.095)])
    return (270.3871 + 0.524038496 * d + (10.691 + 3e-7 * d) * np.sin(mean * rad) + 0.623 * np.sin(2 * mean * rad)
            + 0.05 * np.sin(3 * mean * rad) + 0.005 * np.sin(4 * mean * rad) + 0.0005 * np.sin(5 * mean * rad)
            + planets) % 360


def julian(sols, offset):
    return (sols + offset) * SOL_DAYS + MSD_EPOCH


def sol_offset(sols, longitude):
    """Jour martien de Greenwich du jour 0 de la source, au centième."""
    def error(offset):
        return (longitude - solar_longitude(julian(sols, offset)) + 180) % 360 - 180
    tries = np.arange(44268, 44273, 0.01)
    best = float(tries[int(np.argmin([np.mean(error(k) ** 2) for k in tries]))])
    worst = float(np.max(np.abs(error(best))))
    if worst > MAX_LS_ERROR:
        raise SystemExit(f"dates incohérentes : {worst:.3f} degré de longitude solaire")
    print(f"jour 0 = jour martien {best:.2f}, pire écart de longitude solaire {worst:.3f} degré")
    return round(best, 2)


def encode(tau):
    return np.round(np.sqrt(np.clip(tau, 0, MAX_TAU) / MAX_TAU) * 255).astype(np.uint8)


def iso(jd):
    """Une date julienne en temps terrestre, rendue en UTC à la minute (69 s d'écart, constant à une seconde près)."""
    stamp = np.datetime64("2000-01-01T12:00:00") + np.round((jd - 2451545.0) * 86400 - 69).astype("timedelta64[s]")
    return str(stamp.astype("datetime64[m]")) + "Z"


def main():
    article, paths = fetch()
    parts = [np.load(p) for p in paths]
    order = np.argsort([float(p["time"][0]) for p in parts])
    parts = [parts[i] for i in order]
    time_ = np.concatenate([p["time"] for p in parts]).astype(float)
    longitude = np.concatenate([p["Ls"] for p in parts]).astype(float)
    year = np.concatenate([p["MY"] for p in parts])
    dust = np.concatenate([p["dust"] for p in parts])
    lat, lon = parts[0]["lat"], parts[0]["lon"]
    if dust.shape[1:] != (ROWS, COLUMNS) or not (lat[0] > lat[-1] and abs(lon[0] + 180) < 1e-3):
        raise SystemExit("la grille d'OpenMARS a changé")
    if np.max(np.abs(np.diff(time_) - 1 / 12)) > 0.01:
        raise SystemExit("il manque des heures dans la série")
    offset = sol_offset(time_, longitude)

    # Un jour martien = ses douze cartes, de minuit à minuit au méridien 0 ; un jour incomplet, aux deux bouts, est laissé.
    sol = np.floor(time_ + 1e-3).astype(int)
    sols, counts = np.unique(sol, return_counts=True)
    sols = sols[counts == 12]
    if len(sols) != sols[-1] - sols[0] + 1:
        raise SystemExit("des jours incomplets au milieu de la série")
    with h5py.File(CACHE / "MCS_ret_coverage.nc", "r") as source:
        seen_at, seen = source["time"][:].astype(float), source["MCS_dust_column"][:].sum(1)
    observed = np.interp(sols + 0.5, seen_at, seen)
    # Avant le premier relevé de l'instrument (septembre 2006), la source n'est que le modèle : rien n'en est livré.
    first_seen = int(np.argmax(observed >= 1))
    sols, observed = sols[first_seen:], observed[first_seen:]
    begin = int(np.argmax(sol == sols[0]))
    daily = dust[begin : begin + 12 * len(sols)].reshape(len(sols), 12, ROWS, COLUMNS).mean(1)
    weight = np.cos(np.radians(lat))[:, None] * np.ones(COLUMNS)
    mean = (daily * weight).sum((1, 2)) / weight.sum()
    ls_day = longitude[begin + 6 :: 12][: len(sols)]
    year_day = year[begin + 6 :: 12][: len(sols)]

    # Un air calme : la moitié la plus claire des jours de la saison sans tempête, la planète entière.
    calm = float(np.median(mean[(ls_day > 20) & (ls_day < 130)]))

    gaps, start = [], None
    for s, n in zip([*sols, sols[-1] + 1], [*observed, 1]):
        if n < 1 and start is None:
            start = int(s)
        elif n >= 1 and start is not None:
            gaps.append([start, int(s) - 1])
            start = None

    coded = encode(daily)
    files, blobs = [], {}
    for first in range(0, len(sols), SOLS_PER_FILE):
        data = coded[first : first + SOLS_PER_FILE].tobytes()
        name = f"dust-{int(sols[first])}.bin"
        blobs[name] = data
        files.append({"sol": int(sols[first]), "sha256": hashlib.sha256(data).hexdigest()[:16]})
    years = []
    for y in np.unique(year_day):
        i = int(np.argmax(year_day == y))
        if ls_day[i] < 1:
            years.append([int(y), int(sols[i])])
    peak = int(np.argmax(mean))
    meta = {
        "generatedBy": "scripts/mars-dust-openmars.py",
        "source": f"https://doi.org/{article['doi']}",
        "licence": "CC BY 4.0",
        "asOf": article["read"],
        "columns": COLUMNS,
        "rows": ROWS,
        "maxTau": MAX_TAU,
        "calm": round(calm, 3),
        # Milieu du jour 0 de la source, en date julienne (temps terrestre) : le jour n est centré sur noonJd + n * solDays.
        "noonJd": round(float(julian(0.5, offset)), 5),
        "solDays": SOL_DAYS,
        "firstSol": int(sols[0]),
        "sols": len(sols),
        "first": iso(julian(sols[0], offset)),
        "last": iso(julian(sols[-1] + 1, offset)),
        "solsPerFile": SOLS_PER_FILE,
        "years": years,
        "unobserved": gaps,
        "mean": base64.b64encode(encode(mean).tobytes()).decode(),
        "files": files,
    }
    text = json.dumps(meta, indent=1) + "\n"
    share = float((daily > MAX_TAU).mean())
    print(f"{len(sols)} jours martiens du {meta['first']} au {meta['last']}, {sum(map(len, blobs.values()))} octets")
    print(f"air calme {calm:.3f}, le plus chargé {mean[peak]:.2f} le {iso(julian(sols[peak] + 0.5, offset))}, "
          f"{share:.2e} des mailles au-dessus de {MAX_TAU}, jours sans relevé : {gaps}")
    if "--check" in sys.argv:
        same = (OUT / "dust.json").exists() and (OUT / "dust.json").read_text("utf8") == text and all(
            (OUT / n).exists() and (OUT / n).read_bytes() == b for n, b in blobs.items())
        print("poussière de Mars à jour" if same else "dérive de la poussière de Mars")
        sys.exit(0 if same else 1)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in blobs.items():
        (OUT / name).write_bytes(data)
    (OUT / "dust.json").write_text(text, "utf8", newline="\n")


main()
