"""
Lit les bâtiments d'un shapefile pour UNE boîte et les écrit en GeoJSON (lot 7, 2026-12-30).

Appelé par `scripts/bake-building-tiles.mjs` (source `shapefile`), jamais à la main :

    uv run --with duckdb python scripts/shapefile-buildings.py --shp X.shp --srs EPSG:3857 \
        --bbox=-79.45,43.62,-79.33,43.70 --height AVG_HEIGHT --method HEIGHT_SRC --out sortie.json

La projection est celle de la recette : DuckDB lit la géométrie dans ses unités et la rend en longitude,
latitude. Aucune hauteur n'est calculée ici.
"""
import argparse
import json

import duckdb

parser = argparse.ArgumentParser()
for name in ("shp", "srs", "bbox", "height", "method", "out"):
    parser.add_argument(f"--{name}", required=True)
args = parser.parse_args()
x0, y0, x1, y1 = (float(v) for v in args.bbox.split(","))
for field in (args.height, args.method):
    if not field.isidentifier():
        raise SystemExit(f"nom de champ refusé : {field}")

db = duckdb.connect()
db.execute("INSTALL spatial; LOAD spatial")
rows = db.execute(
    f"""
    WITH b AS (
      SELECT {args.height} AS h, {args.method} AS m, ST_Force2D(ST_Transform(geom, ?, 'OGC:CRS84', always_xy := true)) AS g
      FROM ST_Read(?)
    )
    SELECT h, m, ST_AsGeoJSON(g) FROM b
    WHERE ST_Intersects(g, ST_MakeEnvelope(?, ?, ?, ?))
    """,
    [args.srs, args.shp, x0, y0, x1, y1],
).fetchall()
features = [
    {"type": "Feature", "geometry": json.loads(g), "properties": {args.height: h, args.method: m}}
    for h, m, g in rows
]
with open(args.out, "w", encoding="utf-8") as handle:
    json.dump({"type": "FeatureCollection", "features": features}, handle)
print(f"  shapefile : {len(features)} bâtiments dans la boîte")
