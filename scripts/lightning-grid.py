"""LECTURE DE FLASHMAP (lot 68), appelée par `generate-lightning.mjs` : les éclairs de chaque mois, moyennés sur les années du relevé.

Écrit douze grilles de 360 x 720 nombres (éclairs par km2 dans le mois, du sud au nord, depuis -180 degrés), et le compte de chaque année.
Les latitudes et longitudes du fichier sont celles du COIN sud-ouest de la case : calé sur un autre relevé, tout autre décalage est moins bon.
"""
import json
import sys

import h5py
import numpy as np

source, out = sys.argv[1], sys.argv[2]
with h5py.File(source) as f:
    lat = f["lat"][:].astype(float) + 0.25
    lon = f["lon"][:].astype(float) + 0.25
    count = np.nan_to_num(f["CG_flash_count"][:]).astype(float)
    in_cloud = np.nan_to_num(f["IC_flash_count"][:]).astype(float)
    count += in_cloud
    first = int(np.datetime64(int(f["time"][0]), "D").astype("datetime64[Y]").astype(int)) + 1970
if count.shape[0] % 12 or lat[0] != -89.75 or lon[0] != -179.75:
    raise SystemExit("relevé inattendu")
years = count.shape[0] // 12
area = (np.radians(0.5) * 6371.0) ** 2 * np.cos(np.radians(lat))[:, None]
months = count.reshape(years, 12, len(lat), len(lon)).mean(0) / area
months.astype("<f4").tofile(out)
print(json.dumps({"first": first, "years": count.reshape(years, -1).sum(1).tolist(), "inCloud": float(in_cloud.sum() / count.sum())}))
