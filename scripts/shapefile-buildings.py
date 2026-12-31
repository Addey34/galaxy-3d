"""
Lit les bâtiments d'un shapefile pour UNE boîte et les écrit en GeoJSON (lot 7, 2026-12-30).

Appelé par `scripts/bake-building-tiles.mjs` (source `shapefile`), jamais à la main :

    uv run --with duckdb python scripts/shapefile-buildings.py --shp X.shp --srs EPSG:3857 \
        --bbox=-79.45,43.62,-79.33,43.70 --height AVG_HEIGHT --method HEIGHT_SRC --out sortie.json

La projection est celle de la recette : DuckDB lit la géométrie dans ses unités et la rend en longitude,
latitude. Aucune hauteur n'est calculée ici.

`--merge` (Buenos Aires) réunit les morceaux d'une même parcelle qui ont la même hauteur : la source découpe chaque immeuble en éclats,
et une tuile pesait trois fois la plus lourde des autres villes. Les restes sous `--min-area` m² sont écartés, les contours simplifiés
à `--simplify` degrés.
"""
import argparse
import json

import duckdb

parser = argparse.ArgumentParser()
for name in ("shp", "srs", "bbox", "height", "method", "out"):
    parser.add_argument(f"--{name}", required=True)
parser.add_argument("--merge")
parser.add_argument("--min-area", type=float, default=0)
parser.add_argument("--simplify", type=float, default=0)
args = parser.parse_args()
x0, y0, x1, y1 = (float(v) for v in args.bbox.split(","))
for field in filter(None, (args.height, args.method, args.merge)):
    if not field.isidentifier():
        raise SystemExit(f"nom de champ refusé : {field}")

db = duckdb.connect()
db.execute("INSTALL spatial; LOAD spatial")
# Une parcelle inconnue ne se réunit à aucune autre : chacun de ses morceaux reste seul.
key = f"coalesce({args.merge}, 'seul-' || row_number() OVER ())" if args.merge else "row_number() OVER ()"
db.execute(
    f"""
    CREATE TABLE b AS SELECT * FROM (
      SELECT {key} AS k, {args.height} AS h, {args.method} AS m, ST_Force2D(ST_Transform(geom, ?, 'OGC:CRS84', always_xy := true)) AS g
      FROM ST_Read(?)
    ) WHERE ST_Intersects(g, ST_MakeEnvelope(?, ?, ?, ?))
    """,
    [args.srs, args.shp, x0, y0, x1, y1],
)
if args.merge:
    metres = "ST_Area(g) * 111320 * 111320 * cos(radians(ST_Y(ST_Centroid(g))))"
    db.execute(
        f"""
        CREATE TABLE merged AS
        WITH u AS (SELECT h, m, unnest(ST_Dump(ST_Union_Agg(ST_MakeValid(g)))).geom AS g FROM b GROUP BY k, h, m)
        SELECT h, m, ST_SimplifyPreserveTopology(g, ?) AS g FROM u
        WHERE ST_GeometryType(g) = 'POLYGON' AND {metres} >= ?
        """,
        [args.simplify, args.min_area],
    )
rows = db.execute(f"SELECT h, m, ST_AsGeoJSON(g) FROM {'merged' if args.merge else 'b'}").fetchall()
features = [
    {"type": "Feature", "geometry": json.loads(g), "properties": {args.height: h, args.method: m}}
    for h, m, g in rows
]
with open(args.out, "w", encoding="utf-8") as handle:
    json.dump({"type": "FeatureCollection", "features": features}, handle)
print(f"  shapefile : {len(features)} bâtiments dans la boîte")
