"""LES RELIEFS DE LA TERRE D'AUTREFOIS, SORTIS DE LEUR ARCHIVE (lot 63) : appelé par `generate-ancient-earth.mjs`, jamais seul.

Les PaleoDEM de Scotese et Wright (2018, CC BY 4.0, Zenodo 5460860) sont 109 fichiers netCDF de 1801 x 3601 points, tous les 0,1 degré.
Écrit sur la sortie standard, pour chaque âge demandé : 1800 x 3600 entiers de 16 bits, du nord au sud, de -180 à 180 degrés ; chaque
maille est la moyenne de ses quatre coins.
"""
import io
import re
import sys
import zipfile

import h5py
import numpy as np

archive = zipfile.ZipFile(sys.argv[1])
by_age = {
    found.group(1): name
    for name in archive.namelist()
    if not name.startswith("__") and (found := re.search(r"_(\d+)Ma\.nc$", name))
}
for age in sys.argv[2:]:
    with h5py.File(io.BytesIO(archive.read(by_age[age]))) as grid:
        heights = grid["z"][()]
        latitude, longitude = grid["latitude"][()], grid["longitude"][()]
    if heights.shape != (1801, 3601) or round(longitude[0]) != -180 or np.isnan(heights).any():
        raise SystemExit(f"grille inattendue à {age} millions d'années")
    if latitude[0] < latitude[-1]:
        heights = heights[::-1]
    cells = (heights[:-1, :-1] + heights[1:, :-1] + heights[:-1, 1:] + heights[1:, 1:]) / 4
    sys.stdout.buffer.write(np.round(cells).astype("<i2").tobytes())
