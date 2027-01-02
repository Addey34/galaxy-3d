"""Appelé par `generate-population.mjs` : HYDE 3.3 (NetCDF, 5 minutes d'arc) ramené au quart de degré, du sud au nord, pour les années demandées."""
import json
import sys

import h5py
import numpy as np

source, target, years = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
with h5py.File(source, "r") as file:
    known = [int(round(float(day) / 365)) + 1 for day in file["time"][:]]
    lat, lon, people = file["lat"][:], file["lon"][:], file["population"]
    if not (lat[0] > 89 and lon[0] < -179 and people.shape[1:] == (2160, 4320)):
        sys.exit("grille inattendue")
    with open(target, "wb") as out:
        totals = []
        for year in years:
            grid = people[known.index(year)].astype("f8")
            grid[grid < 0] = 0
            small = grid.reshape(720, 3, 1440, 3).sum(axis=(1, 3))[::-1]
            totals.append(float(small.sum()))
            out.write(small.astype("<f4").tobytes())
print(json.dumps(totals))
