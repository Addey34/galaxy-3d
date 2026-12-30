"""LES MARÉES DU GLOBE (lot 7, 2026-12-30) : EOT20 réduit à ce que l'application dessine.

EOT20 (DGFI-TUM, CC BY 4.0, https://doi.org/10.17882/79489) publie dix-sept ondes au 1/8 de degré, 2,3 Go. On en
garde huit, qui font l'essentiel de la marée, moyennées en cases de 0,5 degré, en COMPLEXE : moyenner des phases
donnerait un sens de propagation inventé. Au-delà de 66 degrés le modèle n'est plus EOT20 mais FES2014b, qu'il
emprunte ; on s'arrête donc à 66.

Chaque valeur tient dans un octet signé, en racine carrée : fin près de zéro (0,3 mm), grossier en haut (3,5 cm à
un mètre). Écrit public/assets/tides/eot20.bin et src/config/tideModel.json.

  python -m venv .cache/tide/venv && .cache/tide/venv/Scripts/python -m pip install h5py numpy
  .cache/tide/venv/Scripts/python scripts/tides-eot20.py [--check]
"""
import hashlib
import io
import json
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path

import h5py
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "tide"
INNER = CACHE / "ocean_tides.zip"
OUT = ROOT / "public" / "assets" / "tides" / "eot20.bin"
META = ROOT / "src" / "config" / "tideModel.json"
URL = "https://www.seanoe.org/data/00683/79489/data/85762.zip"
WAVES = ["M2", "S2", "N2", "K2", "K1", "O1", "P1", "Q1"]
STEP = 0.5
MAX_LAT = 66
# Part de mer sous laquelle une case est de la terre.
WET_SHARE = 0.25


class Remote(io.RawIOBase):
    """Le zip distant lu par morceaux : on n'en prend que la marée océanique, pas la charge."""

    def __init__(self, url):
        self.url, self.at = url, 0
        with self._open(0, 0) as answer:
            self.size = int(answer.headers["Content-Range"].split("/")[1])

    def _open(self, first, last):
        headers = {"User-Agent": "tide-catalogue/1.0", "Range": f"bytes={first}-{last}"}
        return urllib.request.urlopen(urllib.request.Request(self.url, headers=headers), timeout=120)

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = [offset, self.at + offset, self.size + offset][whence]
        return self.at

    def readinto(self, buffer):
        if self.at >= self.size:
            return 0
        with self._open(self.at, min(self.size, self.at + len(buffer)) - 1) as answer:
            data = answer.read()
        buffer[: len(data)] = data
        self.at += len(data)
        return len(data)


def fetch():
    CACHE.mkdir(parents=True, exist_ok=True)
    if INNER.exists():
        return
    print("lecture de la marée océanique (1,2 Go)…")
    part = INNER.with_suffix(".part")
    with zipfile.ZipFile(io.BufferedReader(Remote(URL), 1 << 24)) as outer:
        with outer.open("ocean_tides.zip") as source, open(part, "wb") as target:
            shutil.copyfileobj(source, target, 1 << 22)
    part.rename(INNER)


def read(wave):
    with zipfile.ZipFile(INNER) as archive:
        blob = io.BytesIO(archive.read(f"ocean_tides/{wave}_ocean_eot20.nc"))
    with h5py.File(blob) as file:
        return file["lat"][:], file["amplitude"][:], np.radians(file["phase"][:])


def implausible():
    """Les points où deux ondes solaires dépassent ce que la mer connaît.

    EOT20 donne 31 m d'onde S2 dans le Saint-Laurent et à l'embouchure de l'Amazone, et 11 m de P1 : des estuaires mal
    résolus. Dans le potentiel de marée, S2 vaut 0,47 fois M2 et P1 0,33 fois K1 ; nulle mer connue ne dépasse 2 m de
    S2 (canal de Bristol). Ces points comptent comme de la terre.
    """
    _, m2, _ = read("M2")
    _, s2, _ = read("S2")
    _, k1, _ = read("K1")
    _, p1, _ = read("P1")
    with np.errstate(invalid="ignore"):
        bad = (s2 > 200) | ((s2 > 50) & (s2 > 2 * m2)) | ((p1 > 15) & (p1 > k1))
    return bad


def coarse(wave, bad):
    """Les composantes cos et sin de l'onde, en mètres, par case de STEP degrés, du nord au sud."""
    lat, amplitude, phase = read(wave)
    wet = np.isfinite(amplitude) & np.isfinite(phase) & (amplitude > 0) & ~bad
    field = np.where(wet, amplitude / 100 * np.exp(1j * phase), 0)
    n = round(STEP * 8)
    rows = round(2 * MAX_LAT / STEP)
    south = int(np.argmin(np.abs(lat + MAX_LAT)))
    # Chaque case prend ses points de bord à bord : la dernière colonne (360°) est la première.
    sums = np.zeros((rows, round(360 / STEP)), complex)
    counts = np.zeros(sums.shape)
    for dy in range(n + 1):
        ys = south + np.arange(rows) * n + dy
        for dx in range(n + 1):
            xs = np.arange(sums.shape[1]) * n + dx
            sums += field[np.ix_(ys, xs)]
            counts += wet[np.ix_(ys, xs)]
    share = counts / (n + 1) ** 2
    mean = np.where(share >= WET_SHARE, sums / np.maximum(counts, 1), np.nan)
    return mean[::-1]


def main():
    fetch()
    bad = implausible()
    print(f"{int(bad.sum())} points écartés")
    fields = [coarse(wave, bad) for wave in WAVES]
    land = np.any([np.isnan(f) for f in fields], axis=0)
    # L'application range ses cartes de −180° à +180° ; EOT20 part de Greenwich.
    half = land.shape[1] // 2
    land = np.roll(land, half, axis=1)
    parts = [np.packbits(~land).tobytes()]
    waves = []
    worst = 0
    for name, field in zip(WAVES, fields):
        values = np.roll(field, half, axis=1)[~land]
        top = float(np.ceil(np.max(np.abs([values.real, values.imag])) * 1000) / 1000)
        for component in (values.real, values.imag):
            coded = np.round(np.sign(component) * np.sqrt(np.abs(component) / top) * 127).astype(np.int8)
            back = np.sign(coded) * (coded / 127.0) ** 2 * top
            worst = max(worst, float(np.sqrt(np.mean((back - component) ** 2))))
            parts.append(coded.tobytes())
        waves.append({"name": name, "maxMetres": top})
    data = b"".join(parts)
    meta = {
        "generatedBy": "scripts/tides-eot20.py",
        "source": "https://doi.org/10.17882/79489",
        "file": "assets/tides/eot20.bin",
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "columns": int(land.shape[1]),
        "rows": int(land.shape[0]),
        "maxLatitude": MAX_LAT,
        "wetCells": int((~land).sum()),
        "waves": waves,
    }
    text = json.dumps(meta, indent=2) + "\n"
    print(f"{len(data)} octets, {meta['wetCells']} cases de mer, pire arrondi quadratique {worst * 1000:.1f} mm")
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_bytes() == data and META.read_text("utf8") == text
        print("marées à jour" if same else "dérive des marées")
        sys.exit(0 if same else 1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(data)
    META.write_text(text, "utf8", newline="\n")


main()
