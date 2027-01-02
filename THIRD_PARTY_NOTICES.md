# Third-party notices

The application source code is distributed under the PolyForm Noncommercial License 1.0.0;
see [`LICENSE.md`](LICENSE.md). The following components are not relicensed by that file.

## Planet textures and social imagery

The visual assets under `public/assets/textures/` are third-party or derived assets and must
retain their original attribution and usage terms. They fall into four groups; the machine-readable
provenance (source URL, resolution, licence) is in one file per texture layer under
[`src/registry/products/textures/`](src/registry/products/textures/).

1. **Public domain: USGS Astrogeology / NASA-JPL / ESA spacecraft mosaics, NASA and NOAA Earth data.** Derived from
   official global mosaics, no copyright restriction. Bodies: `io`, `europa`, `ganymede`,
   `callisto`, `titan`, `enceladus`, `rhea`, `iapetus`, `triton`, `charon`, `phobos`, `deimos`,
   `vesta`, `pluto`, `tethys`, `dione`, `ceres`, `bennu`, `mimas`, `miranda`, `ariel`, `titania`, `umbriel`, `oberon`, `tempel-1`, `hartley-2`, `steins`, `arrokoth`, `phoebe` (USGS Astrogeology Cassini/Voyager global mosaics, 293m
   and 154m/pixel respectively),
   `earth` (surface, clouds, night lights and land/ocean mask from NASA Earth Observatory /
   Visible Earth Blue Marble and Black Marble; relief normal and height maps derived from the
   NOAA NCEI ETOPO 2022 global relief model). `ceres` joined this group in lot 16, leaving the
   illustrative group below: it carried a procedural surface although the published Dawn
   Framing Camera mosaic exists. `bennu` had no surface texture at all before lot 16 and now
   carries the OSIRIS-REx OCAMS global mosaic (Golish et al. 2021), draped on its OLA shape
   model. `mimas` left the generated group below on 2026-10-04: the Cassini ISS global mosaic of
   Roatsch et al. (DLR) is archived by NASA PDS (`CO-S-ISSNA/ISSWA-5-MIDR-V1.0`, volume
   `coiss_3006`) and was read there, label included; the earlier search had only looked at the
   USGS catalogue. `eros` (since 2026-10-04) carries a colour map composed from the NEAR MSI
   global albedo mosaics at 760, 550 and 450 nm of Golish et al. (2023), served by USGS
   Astrogeology, draped on its shape model. `miranda` left the generated group below on
   2026-10-06: no mosaic of it is published, but the Voyager 2 narrow-angle images, calibrated and
   corrected for the vidicon's distortion, are (NASA PDS Ring-Moon Systems Node, `VGISS_7206`).
   This project projected eleven of them onto the moon in its IAU frame, checked on the IAU
   feature names; only the southern hemisphere, lit in 1986, is measured, the rest is the measured
   mean grey. `ariel` and `titania` followed on 2026-10-07 by the same method, from six images
   each of the same volume, then `umbriel` (six images) and `oberon` (five) on 2026-12-25.
   Attribution is courteous but not legally required.

   `tempel-1` and `hartley-2` (since 2026-12-26) carry the photomosaics that T. L. Farnham and P. C.
   Thomas published with their shape models (`DIF-C-HRIV/ITS/MRI-5-TEMPEL1-SHAPE-V2.0`: NASA Deep Impact
   and Stardust-NExT images; `DIF-C-HRIV/MRI-5-HARTLEY2-SHAPE-V1.0`: NASA Deep Impact images; NASA PDS
   Small Bodies Node). `arrokoth` (same day) carries the albedo map of S. Porter et al. (2024), NASA New
   Horizons LORRI (`urn:nasa:pds:nh_derived:arrokoth_shapemodel_porter2024`), resampled into the texture
   atlas of its model. It also carries its MEAN colour, measured on the New Horizons MVIC colour cube
   (`urn:nasa:pds:nh_derived:arrokoth_composition`, scan CA05). What the probes never saw is one flat tone,
   the mean of what they saw.

   `phoebe` (since 2026-12-29) carries the global map the Cassini imaging team published in December 2005
   (NASA/JPL/Space Science Institute, PIA07775), without its title and graduations, with the large-scale
   shading of the flyby removed. The share Cassini did not photograph is one flat tone, the mean of the rest.

   `donaldjohanson` (since 2026-12-26) has no published map: this project projected seventeen images of NASA Lucy's
   L'LORRI camera (Weaver et al. 2025, `urn:nasa:pds:lucy.llorri:data_donaldjohanson_partially_processed`,
   NASA PDS) onto its shape model, in the mission's own body frame. About a third of its surface was seen;
   the rest is the mean tone.

   `dinkinesh` (same day) has no published map either: this project projected eleven images of the same camera
   (`urn:nasa:pds:lucy.llorri:data_dinkinesh_partially_processed`, NASA PDS) onto the relief it measured
   itself from twenty-seven of them (see the shape models below). A little under half of its surface was seen;
   the rest is the mean tone.

   `hyperion` (2026-12-28) has no published map either: this project projected fifty-two calibrated images of
   the Cassini narrow-angle camera (`COISS_2xxx`, NASA/JPL/Space Science Institute, NASA PDS Ring-Moon Systems
   Node) onto its shape model, measuring the orientation of the tumbling moon on each image. The uniform tint
   comes from three colour filters of the same camera.

   `proteus` (2026-12-28) has no published map: this project projected four Voyager 2 narrow-angle images
   (`VGISS_8207`, NASA/JPL, NASA PDS Ring-Moon Systems Node) onto its shape model (below), in the IAU body frame.
   Only one of them is sharp. 50 % of the ground was seen; the rest is the mean tone.

   `nix` and `hydra` (2026-12-28) have no published map either: this project projected eleven and six images of
   the New Horizons LORRI camera (`NHPELO_2001`, NASA/Johns Hopkins APL/SwRI, NASA PDS Ring-Moon Systems Node)
   onto their shape models (below), in the mission's own body frame. 39 % and 30 % of their ground was seen; the
   rest is the mean tone.

   **Exception within this group: `itokawa` (since 2026-10-04) and `gaspra` (since 2026-10-05)**
   carry the global photomosaics of the Stooke Small Bodies Maps V2.0 (JAXA Hayabusa AMICA images for
   Itokawa, NASA Galileo SSI images for Gaspra, reprojected by P. Stooke), archived by NASA PDS.
   **`ida`, `deimos` and `steins` (since 2026-12-26)** carry those of version 3.0 (NASA Galileo SSI
   images for Ida, Viking Orbiter and Mars Reconnaissance Orbiter images for Deimos, ESA Rosetta OSIRIS
   images for Šteins). **`amalthea` (same day)** carries the shaded relief of that collection, a drawing
   made by P. Stooke from Voyager images and not a photograph; this project added its red tint. These maps "are in the public domain but should not be used without
   proper credit being given": the required citation is "Stooke, P., Stooke Small Bodies Maps
   V2.0. MULTI-SA-MULTI-6-STOOKEMAPS-V2.0. NASA Planetary Data System, 2012." and, for version 3.0,
   "Stooke, P., Stooke Small Bodies Maps V3.0. MULTI-SA-MULTI-6-STOOKEMAPS-V3.0. NASA Planetary Data
   System, 2015." Both are given in full on the `/sources` page, and the app's credits name Philip
   Stooke / NASA PDS for these bodies.
   Gaspra's map also carries, since 2026-10-05, its MEAN colour measured on the Galileo SSI
   colour cubes of Domingue et al. (`galileo.ast-gaspra.color_geom_cubes`, NASA PDS, public
   domain), at 671, 559 and 404 nm: only the chroma is applied, on the mosaic's own luminance.

2. **CC BY 4.0: Solar System Scope, and ISAS/JAXA for `ryugu`.** Requires attribution; compatible with non-commercial and
   donation-supported use. Bodies (surface / cloud / normal / spec / lights / ring layers, incl.
   8k variants): `mercury`, `venus`, `mars`, `moon`, `sun`,
   `stars` (`uranus` and `neptune` surfaces: Hubble OPAL since 2026-11-26, GAL-ATMOSPHERES-001; their
   former files stay served for earlier clients). Keep the "Solar System Scope (CC BY 4.0)" credit in the app. SUPERSEDED
   2026-11-26: the `jupiter` and `saturn` SURFACES are no longer Solar System Scope (see the Hubble OPAL
   entry below). **Note: `earth` is
   NASA and NOAA public domain (group 1 above), not Solar System Scope**, despite otherwise sharing this
   provider with the rest of the planet set. Since 2026-12-25 the app no longer uses the Solar System
   Scope picture of Saturn's rings (`saturn/saturn_ring_1k.jpg` and `_2k.jpg`, which stay served for
   earlier clients): the rings are computed, see "Saturn's rings" below.

   **Saturn's rings (since 2026-12-25): measurements, no picture.** `src/config/ringProfileSaturn.json` is
   the transmission derived from the Voyager 2 photopolarimeter occultation of Delta Scorpii, 10 km
   profile, volume VG_2801 of the NASA PDS Ring-Moon Systems Node. `src/config/ringPhotometry.ts` holds
   brightness values averaged from tables 1 to 3 of Salo and French (2010),
   DOI 10.1016/j.icarus.2010.07.002, Hubble observations.

   **`jupiter` and `saturn` surfaces (since 2026-11-26): Hubble OPAL, CC BY 4.0.** Global colour maps of
   the Outer Planet Atmospheres Legacy program (NASA/ESA Hubble Space Telescope, WFC3/UVIS), high-level
   science products of MAST, DOI 10.17909/T9G593, licence and attribution read in the FITS header on
   2026-11-26 (`LICENSE = 'CC BY 4.0'`, `LIC_ATTR = 'NASA, ESA, A.A. Simon, M.H. Wong'`). Files: since
   2026-12-25, the producer's calibrated maps, one FITS file per filter (F631N, F502N, F395N for Jupiter and Saturn;
   F657N, F547M, F467M for Uranus and Neptune), turned into natural colour by this project
   (`scripts/generate-giant-colours.mjs`); before that date, the producer's colour composites, which stay
   served for earlier clients. Between the filters, the colour follows the full-disk albedo spectra of
   E. Karkoschka (European Southern Observatory, July 1995), NASA PDS data set
   ESO-J/S/N/U-SPECTROPHOTOMETER-4-V2.0. Jupiter
   rotation 2025a (2025-12-11) and Saturn rotation 2025a (2025-08-29). Since GAL-ATMOSPHERES-001
   (2026-11-26), several dated EDITIONS per giant, each listed with its source file, date and completed
   share in the `editions` of its texture record: Jupiter 2015a, 2020a, 2025a; Saturn 2018a, 2022a, 2025a;
   Uranus 2015a, 2020a, 2026a; Neptune 2015a, 2018a, 2026a (Uranus and Neptune at their native 720 px,
   the producer's 721 x 361 inclusive grid trimmed of its duplicated last column and row, no
   resampling). Partly observed latitudes keep their observed longitudes; the missing ones (and colour
   fringes where a filter is missing, for Uranus and Neptune) take the measured mean colour of that latitude. Modified by this project:
   rolled half a turn to the app's longitude framing, resized (Jupiter 2k and 1k, Saturn 1k), and the
   latitudes the maps do not cover (polar caps, the band hidden by Saturn's rings, 3 degrees of edge
   fringes) replaced by the measured mean colour of the bordering observed latitudes. The credit
   "Hubble OPAL, NASA, ESA, A.A. Simon, M.H. Wong (CC BY 4.0)" is shown in the app's help credits and
   on /sources. The program asks publications to cite Simon et al. 2015 and Wong et al. 2020 (as listed on the MAST page)
   and the DOI.

   **`ryugu` (new map since 2026-12-31)** is composed by this project from three maps published in 2026 by the
   Lunar and Planetary Exploration Data Analysis group of JAXA ("Global Base Map Images of Ryugu (JADE2)",
   `jlpeda.jaxa.jp/en/product/archive/detail_02/`, files served by ISAS's archive DARTS under `pub/hayabusa2/map_product/`):
   the v-band normal albedo map (Yokota et al. 2021, doi:10.3847/PSJ/ac14ba) and two photomosaics of the Hayabusa2 ONC.
   Licence: Government of Japan Standard Terms of Use 2.0, declared compatible with CC BY 4.0 (ISAS Data Policy, read
   2026-10-05 and 2026-12-31). **Data credit: ISAS/JAXA.** **Modification (stated as required)**: the albedo map is
   multiplied by the fine detail of the two photomosaics, each divided by its own blurred version, so that the boulders stay and the
   lighting of the day goes (`scripts/compose-ryugu-map.mjs`); that detail fades out between 62 and 72 degrees of latitude, where the
   mosaics are stretched; the result is scaled to the published geometric albedo 0.045 (Sugita et al. 2019) and given the MEAN
   colour of the 700, 550 and 480 nm bands, measured on the ONC seven-filter cubes (doi:10.17597/isas.darts/hyb2-00200).

2b. **CC BY-NC 3.0 IGO: ESA, for `lutetia` and `churyumov-gerasimenko` (since 2026-10-06).** The ESA Space Science Archives,
   which serve the Rosetta OSIRIS images through the Planetary Science Archive, distribute their
   data under CC BY-NC 3.0 IGO (`cosmos.esa.int/web/esdc/terms-and-conditions`, read 2026-10-06):
   attribution required with the mission credit line, **non-commercial use only**, commercial use
   subject to ESA's authorisation (`data.licences@esa.int`). The project owner decided on
   2026-10-06 to ship under these terms, the site carrying only a voluntary donation link.
   **Data credit: ESA/Rosetta OSIRIS (ESA, H. Sierks).** `lutetia` carries a map made by this
   project, none being published as a data product: twenty NAC reflectance frames of the
   2010-07-10 flyby (`RO-A-OSINAC-4-AST2-LUTETIA-REFLECT-V2.0`) projected onto the shape model at
   the PCK pose that the project's pose tool recovered blind to 1.68°. **Modification (stated as
   required)**: the albedo of the thirteen approach frames (phase 0.3 to 18°) multiplied by the
   fine relief of a photomosaic of the frames at phase 26 to 60°, scaled to the published geometric
   albedo 0.19 (Sierks et al. 2011); the 65 % of the surface OSIRIS never saw is the measured mean
   grey, with no detail added.
   `churyumov-gerasimenko` (comet 67P) carries a texture made the same way, but as an ATLAS of
   its shape model rather than a map: 13.5 % of its surface shares its direction from the centre
   with another part (the neck, the overhangs), so no latitude/longitude map can hold it. Twenty-two
   NAC reflectance frames of 3 and 5-6 August 2014 (`RO-C-OSINAC-4-PRL-67P-M06-REFLECT-V2.0`),
   projected into the atlas at the comet's attitude from its CK kernel. **Modification (stated as
   required)**: the albedo of the 3 August frames multiplied by the fine relief of a photomosaic of
   all frames, scaled to the published geometric albedo 0.065 (Fornasier et al. 2015); the 36 % of
   the surface these frames never saw is the measured mean grey, with no detail added.

   **`pallas` (since 2026-12-28), CC BY 4.0.** No probe has visited it and no map is published: this project
   projected eleven ESO VLT/SPHERE images onto its shape model (below). The images are those of figure B.2 of
   Vernazza, P. et al. 2021, *Astronomy & Astrophysics* 654, A56, https://doi.org/10.1051/0004-6361/202141781,
   published under **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). **Modification**: lighting removed,
   reprojected into a map, averaged, scaled to the published albedo; the 8 % never shown well are the mean tone.

3. **Confirmed licence, explicitly illustrative.** The licence and source are known and recorded,
   but the map itself is not a validated scientific global mosaic (either no spacecraft imaged the
   body, or, for `halley`, flyby images were never assembled into one): `eris`,
   `haumea`, `makemake` (CC BY 4.0, Solar System Scope, illustrative per their provenance files;
   shown only when the visitor asks for the imagined relief. **Modification**: the three colour
   channels are scaled at display time to the body's measured colour and albedo),
   `halley` (public domain, Philip Stooke / NASA PDS Giotto/Vega, credited).
   The app's own credits list (`index.html`) already discloses these as illustrative, not
   scientific maps. No action required beyond keeping that disclosure current.

4. **Generated: original, no third-party rights.** Procedurally generated textures
   (`scripts/generate-procedural-textures.mjs`: seeded fractal noise, synthetic craters/basins/
   ice-patches parameterized from each body's real published data, no external image involved)
   for bodies that have never been imaged well enough for a global mosaic to exist. Since 2026-12-28 they are
   shown only when the visitor asks for the imagined relief; the ground is otherwise one flat tone:
   `styx`, `kerberos` (imaged by
   New Horizons, but at too low a resolution for a map; see each body's provenance file for the specific
   coverage limit), plus `hygiea` (2026-08-27: replaced its previous asset, whose
   community-sourced licence was unconfirmed and likely CC BY-NC-SA, incompatible with
   commercial use, with this generated one). Fully covered by this project's own `LICENSE.md`;
   no attribution, no third-party licence, and no commercial restriction beyond the project's own
   license terms.

The social preview image is a project asset and should be replaced only with material whose
redistribution rights are known.

Before adding or replacing an asset, record its source, license and attribution in
its file under `src/registry/products/textures/` (and here if it introduces a new licence class). Do not assume that the
PolyForm license covers images, textures or fonts.

## 3D shape models

Every model below is shipped as **levels of detail**, `public/assets/models/{body}/{body}_shape_{1k,2k,4k}.glb`,
all produced from the original scientific product by `scripts/generate-shape-models.mjs`. Its
recipe, `scripts/shape-model-targets.json`, holds each body's source and options and the triangle
budget of each level; each file's own triangle count is in the file. A level is only shipped if the
source holds enough detail for it: Ida has no 4k level. A model whose content changes takes a new name,
`{body}_shape__{edition}_{level}.glb`, and the file it replaces stays served (Arrokoth, 2026-12-26). The app loads the lightest level first and
a finer one only when the camera comes close, capped by the graphics quality tier.

**How every level is reduced** (since 2026-10-04): edge collapse with the meshoptimizer library
(MIT licence, a build-time tool, never shipped to the browser), then a check that the result is a
closed surface (every edge shared by exactly two triangles, in opposite directions); the script
refuses to write a level that is not. No geometry is invented: the script prints the shape
statistics before and after. The earlier method, vertex clustering, left holes, folded and flipped
faces on 38 of the 49 shipped levels. Each file's glTF `asset.copyright` carries the model's
credit, as shown in the app's info card.

`public/assets/models/bennu/bennu_shape_{1k,2k,4k}.glb`: asteroid (101955) Bennu.

- **Source**: the OSIRIS-REx SPICE archive at NAIF, a NASA PDS archive
  (`naif.jpl.nasa.gov/pub/naif/pds/pds4/orex/orex_spice/spice_kernels/dsk/`):
  `bennu_g_00880mm_alt_obj_0000n00000_v020.bds`, the OLA v20 global shape model at 88 cm
  (3,145,728 plates). Until 2026-10-04 the same v20 model came from a NASA/Goddard Scientific
  Visualization Studio export (<https://svs.gsfc.nasa.gov/5069>), which that page no longer serves.
- **Data credit**: NASA / University of Arizona / CSA / York University / MDA, from the
  OSIRIS-REx laser altimeter (OLA). Distributed by NASA PDS without restriction.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. The app drapes Bennu's own texture on it (below), so the model carries no colour.

Every model's volume-equivalent radius is checked against the published mean radius, and its
orientation by `src/config/shapeModels.test.ts`: the maximum-inertia axis within 10° of +Y when the
largest moment clearly dominates, otherwise +Y perpendicular to the body's long axis. Every level
must also have its faces pointing outwards and be a closed surface.

`public/assets/models/eros/eros_shape_{1k,2k,4k}.glb`: asteroid (433) Eros.

- **Source**: NASA PDS Small Bodies Node, `NEAR-A-MSI-5-EROSSHAPE-V1.0` (q = 128).
- **Data credit**: NASA / JHU-APL NEAR Shoemaker, Multi-Spectral Imager; shape model by
  R. Gaskell. Public domain (NASA-funded archive product, no restriction).
- **Modification**: decimated for the web. Since 2026-10-04 it carries no baked colour: the app
  drapes Eros's colour texture on it (group 1 of the texture notices above).

`public/assets/models/itokawa/itokawa_shape_{1k,2k,4k}.glb`: asteroid (25143) Itokawa.

- **Source**: NASA PDS Small Bodies Node, `HAY-A-AMICA-5-ITOKAWASHAPE-V1.0` (q = 128).
- **Data credit**: JAXA Hayabusa AMICA images; shape model by R. Gaskell (PSI). Distributed by
  NASA PDS without restriction.
- **Modification**: decimated for the web. Since 2026-10-04 it carries no baked colour: the app
  drapes Stooke's AMICA photomosaic on it (group 1 of the texture notices above).

`public/assets/models/ryugu/ryugu_shape_{1k,2k,4k}.glb`: asteroid (162173) Ryugu.

- **Source**: JAXA DARTS, Hayabusa2 SfM shape model `SHAPE_SFM_200k_v20180804`
  (Watanabe et al. 2019, *Science* 364).
- **Data credit**: **ISAS/JAXA**. The ISAS data policy allows use, including commercial use,
  provided the source is credited and **modifications are stated**.
- **Modification (stated as required)**: decimated for the web and re-oriented so that the
  rotation pole lies on +Y. Since 2026-10-05 the app drapes the ONC albedo map on it (group 2 of
  the texture notices above).

`public/assets/models/ida/ida_shape_{1k,2k}.glb`: asteroid (243) Ida. No 4k level: the 2° source grid holds ~32,400 triangles of real information, and a 60,000-triangle level would interpolate, not measure.

- **Source**: NASA PDS Small Bodies Node, `EAR-A-5-DDR-SHAPE-MODELS-V2.1`.
- **Data credit**: NASA Galileo Solid-State Imaging; shape model by P. Thomas et al. (1996).
  Public domain.
- **Modification**: converted from a latitude/longitude radius grid to a triangle mesh, then
  decimated for the web. Since 2026-10-05 it is draped with Stooke's Galileo photomosaic (group 1
  of the texture notices above), which was projected on this same model.

**Skipped on purpose, not forgotten** (read 2026-10-04; the list lives in
`src/config/shapeModelGaps.ts`): 67P/Churyumov-Gerasimenko's dataset at the ESA Planetary Science
Archive (`RO-C-MULTI-5-67P-SHAPE-V2.0`) states no licence in its readme, catalogue or user guide;
the archive asks only for an acknowledgement in publications, and ESA's website notice excludes
uses other than educational, editorial or informational ones without a specific licence. It was
not imported on an assumed licence. (Superseded on 2026-10-06: the ESA Space Science Archives'
terms state CC BY-NC 3.0 IGO, and the model is now shipped, below.) Tempel 1, Wild 2 and Hartley 2 have published models whose
host (`pdssbn.astro.umd.edu/holdings/`) answered HTTP 403 to every request that day (it has served them
again since 2026-12-03, and Wild 2 and Hartley 2 are shipped, below), and their
missions' SPICE archives at NAIF predate the DSK format (Didymos, Dimorphos and Arrokoth, on the
same host, were read from NAIF instead, below, and so was Tempel 1 from the Rosetta SPICE
archive). (11351) Leucus has two convex DAMIT solutions with different poles
and no calibrated size: importing one would present a choice as a measurement.

### Mission targets (2026-10-04)

Same pipeline. A body without a surface texture carries a uniform colour at its published geometric
albedo (`scripts/bake-shape-colour.mjs`, no map); its entry says so. Gaspra (since 2026-10-05), Arrokoth,
Tempel 1, Šteins and Hartley 2 (since 2026-12-26) carry a published map instead (group 1 of the texture
notices above).

`public/assets/models/gaspra/gaspra_shape_{1k,2k}.glb`: asteroid (951) Gaspra. No 4k
level: the 2° source grid holds about 32,400 triangles of real information.

- **Source**: NASA PDS Small Bodies Node, `urn:nasa:pds:ast-sat.thomas.shape-models`
  (`951gaspra.tab`).
- **Data credit**: NASA Galileo Solid-State Imaging; shape model by P. Thomas et al. (1994,
  *Icarus* 107, 25). Public domain.
- **Modification**: west longitudes (as the label states) converted to east, the grid meshed and
  decimated. It stays in the frame of its published pole, which lies 11° from the axis of greatest
  inertia computed at uniform density: Stooke's Galileo photomosaic, draped on it since
  2026-10-05, was projected in that frame. Until that date it was rotated into its principal axes
  and carried a uniform colour at its albedo.

`public/assets/models/nix/nix_shape_{1k,2k}.glb` and `public/assets/models/hydra/hydra_shape_{1k,2k}.glb`:
Nix and Hydra, moons of Pluto (2026-12-28).

- **Source**: S. Porter (2021), *Shape Model of Nix* (<https://doi.org/10.6084/m9.figshare.12779948.v1>) and
  *Shape Model of Hydra* (<https://doi.org/10.6084/m9.figshare.12779975.v1>), figshare, deposited by their author.
- **Licence**: Creative Commons Attribution 4.0 (CC BY 4.0), as registered with DataCite for both DOIs.
- **Data credit**: NASA/Johns Hopkins APL/SwRI New Horizons LORRI; shape models by Simon Porter.
- **Modification (stated as required)**: decimated for the web and rotated so that the pole lies on +Y. The file
  of Nix is written at twice the size its author gives (96.8 km for a published 48.4 km): it is halved.

`public/assets/models/mathilde/mathilde_shape_{1k,2k}.glb`: asteroid (253) Mathilde, from a
3° grid of about 14,400 triangles.

- **Source**: NASA PDS Small Bodies Node, `urn:nasa:pds:ast-sat.thomas.shape-models`
  (`253mathilde.tab`).
- **Data credit**: NASA/JHU-APL NEAR Multi-Spectral Imager; shape model by P. Thomas et al. (1999,
  *Icarus* 140, 17). Public domain.
- **Modification**: west longitudes converted to east, the grid meshed and decimated, then rotated
  into its principal axes of inertia, since its published pole lies 30° from the axis of greatest
  inertia. Uniform colour at albedo 0.0436 (IRAS, JPL SBDB).
- **Limit of the source**: 3,688 of the 7,381 radii of `253mathilde.tab` are exactly 26.5 km,
  about half of the surface by area: in that part the file is a sphere, not a measured shape, and
  its label does not say so. The mesh keeps it as published. Measured on 2026-10-06.

`public/assets/models/apophis/apophis_shape_1k.glb`: asteroid (99942) Apophis, the
full model.

- **Source**: NASA PDS Small Bodies Node, `urn:nasa:pds:gbo.ast-apophis.jpl.radar.shape_model`
  (`apophis_v233s7.obj`), the preliminary model B of Brozović et al. (2018, *Icarus* 300, 115).
- **Data credit**: NASA JPL Goldstone and Arecibo Observatory radar. Distributed by NASA PDS
  without restriction.
- **Modification**: pole brought onto +Y, nothing decimated. Uniform colour at albedo 0.35
  (Brozović et al. 2018, JPL SBDB). Apophis tumbles (Pravec et al. 2014); the app turns the model
  about its axis of greatest inertia at a single period.

`public/assets/models/lutetia/lutetia_shape_{1k,2k,4k}.glb`: asteroid (21) Lutetia (OSIRIS model
since 2026-10-06; until then DAMIT model 282, 512 facets, from ground-based data).

- **Source**: the Rosetta SPICE archive at NAIF (`ROS_LU_K098_OSPCLAM_N_V1.BDS`), made from the
  plate model of T. L. Farnham (2013), NASA PDS `RO-A-OSINAC/OSIWAC-5-LUTETIA-SHAPE-V1.0`.
- **Data credit**: ESA Rosetta OSIRIS images. Distributed by NASA PDS without restriction.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. Draped since 2026-10-06 with its OSIRIS map (texture group 2b above); until then a
  uniform colour at albedo 0.19 (Sierks et al. 2011, JPL SBDB).

`public/assets/models/didymos/didymos_shape_{1k,2k,4k}.glb` and
`public/assets/models/dimorphos/dimorphos_shape_{1k,2k,4k}.glb`: asteroid (65803) Didymos and its
moon Dimorphos.

- **Source**: the DART SPICE archive at NAIF, a NASA PDS archive
  (`naif.jpl.nasa.gov/pub/naif/pds/pds4/dart/dart_spice/spice_kernels/dsk/`):
  `didymos_g_04657mm_spc_0000n00000_v003.bds` and `dimorphos_g_00972mm_spc_0000n00000_v004.bds`,
  the SPC models also archived as `urn:nasa:pds:dart_shapemodel`, whose host refused access.
- **Data credit**: NASA/JHU-APL DART, DRACO images, stereophotoclinometry (SPC) shape models.
  Distributed by NASA PDS without restriction.
- **Modification**: read from DSK type 2 to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. Uniform colour at the geometric albedo of the system, 0.15 (Daly et al. 2023,
  *Nature* 616, 443).

`public/assets/models/arrokoth/arrokoth_shape__atlas_{1k,2k}.glb`: (486958) Arrokoth, from a
40,960-facet model.

- **Source**: NASA PDS Small Bodies Node, `urn:nasa:pds:nh_derived:arrokoth_shapemodel_porter2024`
  (`arrokoth_porter_2024_v01.obj`), the model of S. Porter et al. (2024), with the texture coordinates of
  their albedo map. The files shipped until 2026-12-26, still served, were read from the same model in
  the New Horizons SPICE archive at NAIF (`nh-j_p_ss-spice-6-v1.0`, `mu69_porter_2024_v01.bds`).
- **Data credit**: NASA/JHU-APL/SwRI New Horizons LORRI. Distributed by NASA PDS without restriction.
- **Modification**: pole brought onto +Y, decimated, unwrapped into a texture atlas
  (`scripts/unwrap-shape-model.mjs`) that carries the published albedo map
  (`scripts/bake-source-atlas.mjs`). Its brightness is set to the albedo 0.21 of Hofgartner et al.
  (2021), *Icarus*.

`public/assets/models/dinkinesh/dinkinesh_shape_{1k,2k}.glb`: (152830) Dinkinesh (2026-12-29).

- **Source**: made by this project (`scripts/spice-pose/stereo.py`), because the mission publishes no shape
  model. Relief measured by stereo on twenty-seven images of NASA Lucy's L'LORRI camera
  (`urn:nasa:pds:lucy.llorri:data_dinkinesh_partially_processed`, NASA PDS). Where Lucy saw nothing, the
  smooth figure whose equation Levison et al. (2024) publish (*Nature* 629, 1015).
- **Data credit**: NASA/Johns Hopkins APL/SwRI Lucy L'LORRI. Distributed by NASA PDS without restriction.
- **Checks**: two sets of images with none in common give the same relief; the figures are in
  `scripts/stereo-shapes.json`. It is not the mission team's model.

`public/assets/models/donaldjohanson/donaldjohanson_shape_{1k,2k,4k}.glb`: (52246) Donaldjohanson.

- **Source**: the Lucy SPICE archive at NAIF, a NASA PDS archive
  (`lucy_spice/spice_kernels/dsk/lcy_donj_k548_iso20m_v10.bds`), a shape model made by the DLR
  team by stereophotogrammetry and contour fitting.
- **Data credit**: NASA/SwRI Lucy L'LORRI. Distributed by NASA PDS without restriction.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. Its surface is the map described in group 1 of the textures.

`public/assets/models/tempel-1/tempel-1_shape_{1k,2k}.glb`: comet 9P/Tempel 1.

- **Source**: the Rosetta SPICE archive at NAIF, a NASA PDS archive
  (`ro_rl-e_m_a_c-spice-6-v1.0`, `TEMPEL1_9P_K032_THO_V01.BDS`), made from the plate model of
  T. L. Farnham and P. C. Thomas (2013), NASA PDS `DIF-C-HRIV/ITS/MRI-5-TEMPEL1-SHAPE-V2.0`, whose
  Small Bodies Node host refused access at the time.
- **Data credit**: NASA Deep Impact and Stardust-NExT images (Thomas et al. 2013, *Icarus* 222,
  453). Distributed by NASA PDS without restriction.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. Draped since 2026-12-26 with the photomosaic published with that plate model, at albedo
  0.05 (JPL SBDB).

`public/assets/models/steins/steins_shape_{1k,2k}.glb`: asteroid (2867) Šteins.

- **Source**: the same Rosetta SPICE archive at NAIF (`ROS_ST_K020_OSPCLAM_N_V1.BDS`), made from
  the plate model of T. L. Farnham and L. Jorda (2013), NASA PDS
  `RO-A-OSINAC/OSIWAC-5-STEINS-SHAPE-V1.0`.
- **Data credit**: ESA Rosetta OSIRIS images. Distributed by NASA PDS without restriction.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated. Draped since 2026-12-26 with Stooke's Rosetta photomosaic, turned by 201° from its own prime
  meridian to the one of this model, at albedo 0.300 (NEOWISE, JPL SBDB).

`public/assets/models/churyumov-gerasimenko/churyumov-gerasimenko_shape_{1k,2k,4k}.glb`: comet
67P/Churyumov-Gerasimenko (added 2026-10-06).

- **Source**: the same Rosetta SPICE archive at NAIF (`ROS_CG_K097_OSPCLPS_N_V1.BDS`), made from
  the SPC SHAP5 plate model of R. Gaskell, L. Jorda, C. Capanna, S. Hviid and P. Gutierrez,
  `RO-C-MULTI-5-67P-SHAPE-V2.0` (NASA PDS and ESA PSA, 2017), about 97,000 plates.
- **Licence**: the ESA Space Science Archives distribute their data under **CC BY-NC 3.0 IGO**
  (`cosmos.esa.int/web/esdc/terms-and-conditions`, read 2026-10-06), with the credit line
  « ESA, H. Sierks » for OSIRIS; commercial use needs ESA's authorisation. This data set is
  served by both archives, and the app follows the ESA terms. The data set declares no licence
  of its own, which kept the model out until the archive terms were read.
- **Data credit**: ESA Rosetta OSIRIS images, ESA, H. Sierks.
- **Modification**: read from DSK to OBJ by `scripts/dsk-to-obj.mjs`, pole brought onto +Y,
  decimated, then unwrapped into a texture atlas (`scripts/unwrap-shape-model.mjs`, xatlas, MIT)
  shared by its three levels. It carries the OSIRIS texture of group 2b of the texture notices
  above (until 2026-10-06, a uniform colour at geometric albedo 0.065).

`public/assets/models/wild-2/wild-2_shape_{1k,2k}.glb`: comet 81P/Wild 2.

- **Source**: NASA PDS Small Bodies Node, `SDU-C-NAVCAM-5-WILD2-SHAPE-MODEL-V2.1`
  (`WILD2_CART_FULL.TAB`, read on 2026-12-03 from `pdssbn.astro.umd.edu/holdings/`), the plate
  model of the Stardust navigation-camera images (Kirk et al., LPSC 36, 2005, #2244).
- **Data credit**: NASA Stardust. Distributed by NASA PDS without restriction.
- **What is measured and what is not**: the table flags each vertex and each plate, and the
  shares below are counts of the full table, before decimation, never to be read as one another.
  Vertices: 6 432 of 8 761 (73.4 %) come from observations, 2 329 (26.6 %) from the best-fitting
  triaxial ellipsoid (1.350 x 2.002 x 2.607 km) that fills the part of the nucleus that was not
  lit and seen. Plates: 12 364 (70.6 %, 48.0 % of the surface area) are built wholly from observed
  vertices, 4 338 (24.8 %, 40.5 % of the area) wholly from the ellipsoid, and 816 (4.7 %, 11.5 % of
  the area) join the two. The PDS description states separately that about 50 % of the total
  surface was illuminated and observed. The credit shown with the model says all of this.
- **Modification**: coordinates read in metres and converted to kilometres by
  `scripts/decimate-shape-model.mjs` (`--metres-flagged`), pole brought onto +Y, decimated.
  Uniform colour at the geometric albedo 0.03 +/- 0.015 of Brownlee et al. (2004), *Science* 304,
  1764 (the JPL SBDB publishes none).

`public/assets/models/hartley-2/hartley-2_shape_{1k,2k}.glb`: comet 103P/Hartley 2.

- **Source**: NASA PDS Small Bodies Node, `DIF-C-HRIV/MRI-5-HARTLEY2-SHAPE-V1.0`
  (`hartley2_2012_plan.tab`, read on 2026-12-03 from `pdssbn.astro.umd.edu/holdings/`), the plate
  model of the Deep Impact flyby images of 4 November 2010 (Farnham and Thomas, 2013; Thomas et al.,
  *Icarus* 222, 550, 2013).
- **Data credit**: NASA EPOXI. Distributed by NASA PDS without restriction.
- **What is measured and what is not**: the table is a latitude-longitude grid every 2 degrees and
  flags each vertex by its constraint: 7 431 of 16 022 vertices (46.4 %) lie in regions fixed by
  stereo control points (about 10 m), 4 745 (29.6 %) are constrained by the limb only (about
  30 m) and 3 846 (24.0 %) are not closely constrained (30 to 40 m). These are shares of
  vertices, not of area, and none of them is an ellipsoid fill. The comet is in a complex,
  non-principal-axis rotation (Belton et al., *Icarus* 222, 595, 2013): no orientation shown is
  its attitude at a displayed date.
- **Modification**: coordinates read as latitude, longitude (degrees, east) and radius (km) and
  converted to Cartesian by `scripts/decimate-shape-model.mjs` (`--planetocentric`), brought onto
  its principal axes of inertia with the greatest on +Y (`--principal`), decimated. The radius
  of the volume-equivalent sphere, 0.58 +/- 0.018 km, is the PDS value the catalogue now cites.
  Draped since 2026-12-26 with the photomosaic of the same dataset, turned with the model onto its
  principal axes, at the geometric albedo 0.028 +/- 0.009 of Lisse et al. (2009), *PASP*
  (arXiv:0906.4733), a Spitzer measurement made before the flyby (the JPL SBDB publishes none).

### Moons, a comet and main-belt asteroids (parity pass, 2026-09-22)

Same pipeline. Where a body already has a real surface texture, the model carries no baked colour:
the app **drapes the body's own texture** on it (`src/core/modelUv.ts`), so the texture credit
below in this file applies unchanged. Longitudes are read as each source label states them: the
Thomas and Stooke satellite models count longitudes **west**, which was checked on Thomas's Phobos
(the Stickney crater falls at 50 for a published 49.7° W) and converted to east before meshing.

`public/assets/models/phobos/phobos_shape_{1k,2k,4k}.glb`: Phobos.

- **Source**: NASA PDS Small Bodies Node, *Gaskell Phobos Shape Model V1.0* (q = 512,
  doi:10.26033/xzv5-bw95).
- **Data credit**: Viking Orbiter 1 and Phobos 2 images; shape model by R. W. Gaskell. Distributed by NASA PDS without restriction.
- **Modification**: decimated for the web. Its deepest local depression lies at the published
  position of the Stickney crater, which a test holds on the shipped file.

`public/assets/models/mimas/mimas_shape_{1k,2k,4k}.glb`: Mimas.

- **Source**: NASA PDS Small Bodies Node, *Gaskell Mimas Shape Model V2.0*
  (`CO-SA-ISSNA-5-MIMASSHAPE-V2.0`, q = 128).
- **Data credit**: Cassini ISS narrow-angle and Voyager 1 images; shape model by R. W. Gaskell.
  Distributed by NASA PDS without restriction.
- **Modification**: decimated for the web, pole turned from Z to Y. Mimas is the least irregular
  body in this list, and it is here on a measurement rather than on a name: its largest extent
  exceeds its smallest by 9.1%, above the 5% below which a textured sphere is both more faithful
  and cheaper.

`public/assets/models/deimos/deimos_shape_1k.glb`: Deimos.

- **Source**: NASA PDS Small Bodies Node, `EAR-A-5-DDR-SHAPE-MODELS-V2.1` (P. C. Thomas).
- **Data credit**: Viking Orbiter images; shape model by P. C. Thomas. Distributed by NASA PDS without restriction.
- **Modification**: 5° latitude/longitude grid converted to a mesh, longitudes turned from west to
  east. One level only: the grid holds no more.

`public/assets/models/amalthea/amalthea_shape_1k.glb` and
`public/assets/models/proteus/proteus_shape_1k.glb`: Amalthea and Proteus.

- **Source**: NASA PDS Small Bodies Node, `EAR-A-5-DDR-STOOKE-SHAPE-MODELS-V2.0` (P. Stooke).
- **Data credit**: Voyager 1 and 2 images (Amalthea), Voyager 2 images (Proteus); shape models by
  P. Stooke. Distributed by NASA PDS without restriction.
- **Modification**: 5° grids converted to meshes, longitudes turned from west to east. Proteus,
  nearly round and without a usable rotation frame in its source, is also rotated into its
  principal axes of inertia.

`public/assets/models/hyperion/hyperion_shape_{1k,2k}.glb`: Hyperion.

- **Source**: NASA PDS, *Saturn Small Moon Shape Models V1.0* (P. Thomas, J. Joseph and T. Ansty,
  2018, doi:10.26033/ewy3-jy61).
- **Data credit**: Cassini ISS images. Distributed by NASA PDS without restriction.
- **Modification**: rotated into its principal axes of inertia (Hyperion rotates chaotically, and
  its file's Z axis is its long axis), then decimated. No 4k level: the source has 29,268 facets.

`public/assets/models/halley/halley_shape_1k.glb`: comet 1P/Halley.

- **Source**: NASA PDS Small Bodies Node, `EAR-A-5-DDR-STOOKE-SHAPE-MODELS-V2.0`.
- **Data credit**: Giotto and Vega images; shape model by P. Stooke, with pointing by A. Abergel,
  as the label asks both to be credited. Its author calls the model extremely uncertain (500 to
  1,000 m). Distributed by NASA PDS without restriction.
- **Modification**: 5° grid converted to a mesh and rotated into its principal axes of inertia
  (the model's "north" runs along the long axis).

`public/assets/models/vesta/vesta_shape_{1k,2k,4k}.glb`: asteroid (4) Vesta.

- **Source**: NASA PDS, `DAWN-A-FC2-5-VESTADTMSPG-V1.0` (Preusker, Scholten, Matz, Roatsch,
  Jaumann, Raymond and Russell, DLR, 2016).
- **Data credit**: Dawn Framing Camera. Distributed by NASA PDS without restriction.
- **Modification**: the global 64 pixel-per-degree terrain model resampled to a 0.5° grid, then
  meshed and decimated. Same Claudia double-prime longitude system as the USGS mosaic the shipped
  texture comes from.

`public/assets/models/pallas/pallas_shape_1k.glb`, `public/assets/models/hygiea/hygiea_shape_1k.glb`
and `public/assets/models/psyche/psyche_shape_1k.glb`: asteroids
(2) Pallas, (10) Hygiea and (16) Psyche.

- **Source**: DAMIT, Database of Asteroid Models from Inversion Techniques (Charles University,
  Prague), models 4395, 4392 and 1806. **Licence: CC BY 4.0**, with the attribution displayed in
  the app's info card.
- **Data credit**: Pallas, Marsset et al. 2020, *Nature Astronomy* 4, 569 (ESO VLT/SPHERE);
  Hygiea, Vernazza et al. 2020, *Nature Astronomy* 4, 136 (ESO VLT/SPHERE); Psyche,
  Viikinkoski et al. 2018, *A&A* 619, L3.
- **Modification**: converted to glTF at their full resolution, with the pole brought onto +Y;
  nothing decimated, since each holds fewer triangles than the lightest level's budget. Psyche,
  which has no texture, carries a uniform colour at its published albedo, 0.1203 (IRAS, JPL SBDB).

`public/assets/models/juno-asteroid/juno-asteroid_shape_1k.glb`, `public/assets/models/kleopatra/kleopatra_shape_1k.glb`,
`public/assets/models/sylvia/sylvia_shape_1k.glb`, `public/assets/models/eugenia/eugenia_shape_1k.glb`,
`public/assets/models/hektor/hektor_shape_1k.glb`, `public/assets/models/phaethon/phaethon_shape_1k.glb` and
`public/assets/models/geographos/geographos_shape_1k.glb`, `public/assets/models/kalliope/kalliope_shape_1k.glb`
and `public/assets/models/camilla/camilla_shape_1k.glb`: asteroids (3) Juno, (216) Kleopatra,
(87) Sylvia, (45) Eugenia, (624) Hektor, (3200) Phaethon, (1620) Geographos, (22) Kalliope and (107) Camilla.

- **Source**: DAMIT (Charles University, Prague), models 786, 1826, 719, 1812, 232, 4394, 270, 16282 and 1813.
  **Licence: CC BY 4.0**, with the attribution displayed in the app's info card.
- **Data credit**: Juno, Viikinkoski et al. 2015, *A&A* 581, L3; Kleopatra, Sylvia, Eugenia and Camilla,
  Hanuš et al. 2017, *A&A* 601, A114; Hektor, Kaasalainen et al. 2002, *A&A* 383, L19; Phaethon,
  Hanuš et al. 2018, *A&A* 620, L8; Geographos, Ďurech et al. 2008, *A&A* 489, L25;
  Kalliope, Brož et al. 2023, *A&A* 676, A60.
- **Modification**: converted to glTF at their full resolution, with the pole brought onto +Y;
  nothing decimated. Geographos, which DAMIT publishes without a size, is scaled to its published
  mean diameter. Each carries a uniform colour at its published albedo.

`public/assets/models/toutatis/toutatis_shape_1k.glb`: asteroid (4179) Toutatis.

- **Source**: NASA/JPL, asteroid radar research, `toutatis.obj`
  (<https://echo.jpl.nasa.gov/asteroids/shapes/toutatis.obj>). Courtesy NASA/JPL-Caltech. The file carries
  no notice of its own; the [use policy](https://www.jpl.nasa.gov/jpl-image-use-policy) of JPL public web
  sites, written for images and video, allows any use without prior permission.
- **Data credit**: R. S. Hudson and S. J. Ostro 1995, *Science* 270, 84, from radar observations at
  Goldstone and Arecibo.
- **Modification**: converted to glTF at its full resolution, with its long axis, the one it rolls
  around, brought onto +Y. It carries a uniform colour at its published albedo.

`public/assets/models/astraea/astraea_shape_1k.glb`,
`public/assets/models/hebe/hebe_shape_1k.glb`,
`public/assets/models/iris/iris_shape_1k.glb`,
`public/assets/models/flora/flora_shape_1k.glb`,
`public/assets/models/metis-asteroid/metis-asteroid_shape_1k.glb`,
`public/assets/models/eunomia/eunomia_shape_1k.glb`,
`public/assets/models/themis/themis_shape_1k.glb`,
`public/assets/models/daphne/daphne_shape_1k.glb`,
`public/assets/models/europa-asteroid/europa-asteroid_shape_1k.glb`,
`public/assets/models/davida/davida_shape_1k.glb`,
`public/assets/models/interamnia/interamnia_shape_1k.glb` and
`public/assets/models/apollo/apollo_shape_1k.glb`: asteroids (5) Astraea, (6) Hebe,
(7) Iris, (8) Flora, (9) Metis, (15) Eunomia, (24) Themis, (41) Daphne, (52) Europa, (511) Davida,
(704) Interamnia and (1862) Apollo.

- **Source**: DAMIT (Charles University, Prague), models 1816, 5925, 1854, 5928, 5927, 5910, 5916, 1793,
  463, 5921, 4393 and 273. **Licence: CC BY 4.0**, with the attribution displayed in the app's info card.
- **Data credit**: Astraea and Europa, Hanuš et al. 2017, *A&A* 601, A114; Iris, Viikinkoski et al. 2017,
  *A&A* 607, A117; Hebe, Flora, Metis, Eunomia, Themis and Davida, Vernazza et al. 2021, *A&A* 654, A56;
  Daphne, Carry et al. 2019, *A&A* 623, A132; Interamnia, Hanuš et al. 2020, *A&A* 633, A65; Apollo,
  Ďurech et al. 2008, *A&A* 488, 345.
- **Modification**: converted to glTF at their full resolution, with the pole brought onto +Y;
  nothing decimated. Apollo, which DAMIT publishes without a size, is scaled to its published mean
  diameter. Each carries a uniform colour at its published albedo.

`public/assets/models/golevka/golevka_shape_1k.glb` and `public/assets/models/moshup/moshup_shape_1k.glb`:
asteroids (6489) Golevka and (66391) Moshup.

- **Source**: NASA/JPL, asteroid radar research, `golevka.obj` and `kw4a.obj`
  (<https://echo.jpl.nasa.gov/asteroids/shapes/>). Courtesy NASA/JPL-Caltech. The files carry no notice of
  their own; the [use policy](https://www.jpl.nasa.gov/jpl-image-use-policy) of JPL public web sites, written
  for images and video, allows any use without prior permission.
- **Data credit**: Golevka, R. S. Hudson et al. 2000, *Icarus* 148, 37; Moshup, S. J. Ostro et al. 2006,
  *Science* 314, 1276, from radar observations at Goldstone and Arecibo.
- **Modification**: converted to glTF at their full resolution, with the pole brought onto +Y; nothing
  decimated. Each carries a uniform colour at its published albedo.

`public/assets/models/justitia/justitia_shape_1k.glb` and `public/assets/models/chimaera/chimaera_shape_1k.glb`:
asteroids (269) Justitia and (623) Chimaera.

- **Source**: DAMIT (Charles University, Prague), models 4966 and 13874. **Licence: CC BY 4.0**, with the
  attribution displayed in the app's info card.
- **Data credit**: Justitia, Marciniak et al. 2025, *Planetary Science Journal* 6, 60; Chimaera, J. Ďurech and
  J. Hanuš 2023, *A&A* 675, A24.
- **Modification**: converted to glTF at their full resolution, with the pole brought onto +Y; nothing
  decimated. Chimaera, which DAMIT publishes without a size, is scaled to its published mean diameter. Each
  carries a uniform colour at its published albedo.

`public/assets/models/1950-da/1950-da_shape_1k.glb`: asteroid (29075) 1950 DA.

- **Source**: NASA/JPL, asteroid radar research, `1950DA_RetrogradeModel.wf`
  (<https://echo.jpl.nasa.gov/asteroids/shapes/>). Courtesy NASA/JPL-Caltech. The file carries no notice of
  its own; the [use policy](https://www.jpl.nasa.gov/jpl-image-use-policy) of JPL public web sites, written
  for images and video, allows any use without prior permission.
- **Data credit**: M. W. Busch et al. 2007, *Icarus* 190, 608, from radar observations at Goldstone and
  Arecibo. They publish two possible shapes; Galaxy shows the retrograde one.
- **Modification**: converted to glTF at its full resolution, with the pole brought onto +Y; nothing
  decimated. It carries a uniform colour at its published albedo.

**Surface colour baked into the models** (`scripts/bake-shape-colour.mjs`, per-vertex colour, no
texture shipped). Mean brightness = the published geometric albedo converted to the app's display
convention measured on the Moon texture; contrasts and colour ratios come from mission maps:

- Psyche (albedo 0.1203, IRAS): the colour is uniform at the published albedo; nothing is
  painted in. Ryugu was in the same case from 2026-10-04 to 2026-10-05 and is now draped with the
  ONC albedo map (group 2 of the texture notices above). Before 2026-10-04 its model carried a
  colour sampled from a JAXA figure (an RGBA image of a colour-coded albedo map, not a data
  product) and read with the wrong pixel stride: it bore no relation to the surface and was
  removed. Ida carried a uniform colour too until 2026-10-05; it is now draped with Stooke's
  Galileo photomosaic.
- Eros (until 2026-10-04) carried colour baked from the NEAR MSI albedo mosaics; it now carries a
  texture made from the same mosaics, so its model has no baked colour. Bodies that have a real surface texture carry no baked colour: the app drapes the
  texture on the model instead.

The source maps (hundreds of MB each) are not redistributed; only the sampled colours are.

A mesh may not enter this repository without a source and a credit: `ModelConfig.credit` is
required by the type, and a test rejects an empty or unattributed one. Note that "NASA-published"
is not by itself a guarantee of scientific content: the only small-body mesh in the
`nasa/NASA-3D-Resources` repository is a decorative sphere, not a shape model. Measure before
trusting a file (see `docs/UNIVERSE_CATALOG.md` § "Corps irreguliers").

## Ephemerides and external data

The binary ephemerides under `public/assets/ephemerides/` are generated from NASA/JPL Horizons.
The source metadata and generation range are recorded in `manifest.json`; regenerated files must
preserve that provenance.

The optional small-body layer reads `public/assets/small-bodies/dataset.json`, a dated snapshot
of four category queries to the public JPL Small-Body Database, taken at build time by
`scripts/generate-small-body-dataset.mjs`. It IS bundled as application data, and the layer
names its source and the date of the snapshot. The application makes no request to that service
at runtime: it answers a browser without the cross-origin header a browser needs to accept the
reply, so the layer was empty in production for as long as it queried the service directly.

**The sky** (`public/assets/sky/`). The stars come from the HYG database v4.4
(<https://codeberg.org/astronexus/hyg>, Hipparcos, Yale Bright Star and Gliese catalogues),
licensed under CC BY-SA 4.0 (<https://creativecommons.org/licenses/by-sa/4.0/>), read on
2026-11-03. `stars.json` is an adaptation (a selection down to magnitude 6.5, hours converted to
degrees, values rounded) and is shared under the same licence by `scripts/generate-star-catalogue.mjs`.
The constellation figures come from d3-celestial by Olaf Frohn
(<https://github.com/ofrohn/d3-celestial>), file `data/constellations.lines.json` at commit
`d2e20e104b86429d90ac8227a5b021262b45d75a` and names from `data/constellations.json` at commit
`b56735c22935b7bde41a944a74e0f780ca0c6dfa`, redistributed here as lists of star indices by
`scripts/generate-constellations.mjs`, under its BSD 3-Clause licence, reproduced as that licence
requires:

> Copyright (c) 2015, Olaf Frohn
> All rights reserved.
>
> Redistribution and use in source and binary forms, with or without modification, are permitted
> provided that the following conditions are met:
>
> 1. Redistributions of source code must retain the above copyright notice, this list of
>    conditions and the following disclaimer.
>
> 2. Redistributions in binary form must reproduce the above copyright notice, this list of
>    conditions and the following disclaimer in the documentation and/or other materials provided
>    with the distribution.
>
> 3. Neither the name of the copyright holder nor the names of its contributors may be used to
>    endorse or promote products derived from this software without specific prior written
>    permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR
> IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND
> FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
> CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
> CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
> SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
> THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR
> OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
> POSSIBILITY OF SUCH DAMAGE.

**Exoplanets** (`public/assets/sky/exoplanets.json`). A dated snapshot of the NASA Exoplanet
Archive, table `pscomppars` (<https://exoplanetarchive.ipac.caltech.edu/>), taken by
`scripts/generate-exoplanets.mjs`; the archive changes every day, and the file names its date.
As the archive asks (<https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html>, read on
2026-11-03):

> This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.

The archive also asks to cite Christiansen et al. (2025), published in the Planetary Science
Journal, as its reference paper.

**Deep sky** (`public/assets/sky/deepsky.json`). A selection from OpenNGC by Mattia Verga
(<https://github.com/mattiaverga/OpenNGC>), file `database_files/NGC.csv` at commit
`be3cd6c5498806a2fbb2f7e0452ef802dbb02be0`, licensed under CC BY-SA 4.0
(<https://creativecommons.org/licenses/by-sa/4.0/>, `.reuse/dep5` of that commit, read on
2026-11-03). `deepsky.json` is an adaptation (the Messier objects and the objects of catalogued V
magnitude 10 or brighter, coordinates converted to degrees, values rounded) and is shared under the
same licence by `scripts/generate-deepsky.mjs`. As OpenNGC asks in its README, for the data it
merges:

> This research has made use of the NASA/IPAC Extragalactic Database (NED) which is operated by the
> Jet Propulsion Laboratory, California Institute of Technology, under contract with the National
> Aeronautics and Space Administration.
>
> We acknowledge the usage of the HyperLeda database (http://leda.univ-lyon1.fr)
>
> This research has made use of the SIMBAD database, operated at CDS, Strasbourg, France

It also lists the HEASARC tables (messier, mwsc, lbn, plnebulae, lmcextobj and smcclustrs) and
Harold Corwin's NGC/IC Positions and Notes (<http://haroldcorwin.net/ngcic/index.html>).

**Meteorites** (`public/assets/meteorites/catalogue.json`). A selection from the Catalogue of
Meteorites of the Natural History Museum, London, by Monica Grady
(<https://data.nhm.ac.uk/dataset/metcat>), published under Creative Commons Attribution Share-Alike
(CC BY-SA, <https://opendefinition.org/licenses/cc-by-sa/>, read on 2027-01-01). `catalogue.json` is
an adaptation (the meteorites seen falling, those of one tonne or more, those from the Moon and
Mars; months as numbers, weights in grams, coordinates to three decimals) made by
`scripts/generate-meteorites.mjs`, and is shared under the same licence.

**Orbits of observed meteorite falls** (`public/assets/meteorites/orbits.json`). Adapted from the tables of
M. Granvik and P. Brown, "Identification of meteorite source regions in the Solar System" (2018)
(<https://arxiv.org/abs/1804.07229>), published under Creative Commons Attribution 4.0
(CC BY 4.0, <https://creativecommons.org/licenses/by/4.0/>, read on 2027-01-01). Changes made by
`scripts/generate-stone-orbits.mjs`: three tables merged, accents restored in the names, the position on the
orbit at the time of the fall computed. Dates and countries are checked against P. Shober (2025)
(<https://arxiv.org/abs/2508.08409>, CC BY 4.0).

**Moonquakes** (`public/assets/quakes/moon.json`). Apollo Passive Seismic Experiment Expanded Event Catalog, NASA
Planetary Data System, Geosciences Node
(<https://pds-geosciences.wustl.edu/missions/apollo/seismic_event_catalog.htm>, read on 2027-01-01), public
domain. Changes made by `scripts/generate-quakes.mjs`: counts by type, five tables joined, durations computed.

**Marsquakes** (`public/assets/quakes/mars.json`). InSight Marsquake Service (2023). Mars Seismic Catalogue,
InSight Mission; V14 2023-04-01. ETHZ, IPGP, JPL, ICL, Univ. Bristol. <https://doi.org/10.12686/a21> (read on
2027-01-01). The catalogue declares no licence and asks for this citation. Only the date, place and magnitude of
the located events and the counts by type are kept.

**Dust above three Mars rovers** (`public/assets/mars-sky/rovers.json`). Spirit and Opportunity: Pancam
atmospheric opacity, volume `MERAO_1xxx`, NASA Planetary Data System, Geosciences Node
(<https://pds-geosciences.wustl.edu/mer/mer1_mer2-m-pancam-5-atmos-opacity-v1/merao_1xxx/>), public domain.
Curiosity: M. Lemmon, "Mars Science Laboratory aerosol optical depths", Mendeley Data, version 3, 2024
(<https://doi.org/10.17632/tbh3pg39xc.3>), CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>). Read on
2027-01-01. Changes made by `scripts/generate-mars-sky.mjs`: one value per Martian day, the median of that day's
measurements; images without a measurement left out. The four energy figures of June 2018 are those the
Opportunity team gave to The Planetary Society
(<https://www.planetary.org/articles/06-mer-update-planet-encircling-dust-cloud>).

**Volcanoes of Io** (`public/assets/io-volcanoes/sources.json`). Adapted from Table A1 of A. G. Davies, J. E. Perry,
D. A. Williams, G. J. Veeder and D. M. Nelson, "New Global Map of Io's Volcanic Thermal Emission and Discovery of
Hemispherical Dichotomies", The Planetary Science Journal 5, 121 (2024), <https://doi.org/10.3847/PSJ/ad4346>,
CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>), read on 2027-01-01. Changes made by
`scripts/generate-io-volcanoes.mjs`: longitudes turned eastward, abbreviated names written in full, map numbers
left out, sorted by power. World electricity demand in 2025: Ember, Global Electricity Review 2026
(<https://ember-energy.org/latest-insights/global-electricity-review-2026/>), CC BY 4.0.

**The Earth of long ago** (`public/assets/ancient-earth/maps/`, `public/assets/ancient-earth/ancient.json`). Adapted from
C. R. Scotese and N. Wright, PALEOMAP Paleodigital Elevation Models (PaleoDEMS) for the Phanerozoic, 2018,
<https://doi.org/10.5281/zenodo.5460860>, CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>), and from the plate
model of C. R. Scotese, PALEOMAP PaleoAtlas for GPlates, <https://doi.org/10.5281/zenodo.10596610>, CC BY 4.0. Changes made
by `scripts/generate-ancient-earth.mjs`: the heights are coloured, shaded and reduced to 2048 x 1024 pixels; the motion of
the pieces of crust that carry the listed cities is sampled every five million years. City names: Natural Earth, public
domain.

**Plate boundaries** (`public/assets/ancient-earth/plates.json`). Hugo Ahlenius, Nordpil and Peter Bird, World tectonic plates
and boundaries, <https://github.com/fraxen/tectonicplates>, Open Data Commons Attribution License 1.0
(<https://opendatacommons.org/licenses/by/1-0/>), after P. Bird, An updated digital model of plate boundaries, 2003,
<https://doi.org/10.1029/2001GC000252>. Changes: the seven kinds of boundary are grouped in three, the coordinates are
rounded to a hundredth of a degree, the speeds to a millimetre a year.

**Impact flashes on the Moon** (`public/assets/moon-flashes/flashes.json`). Two lists, read on 2027-01-01. NASA Meteoroid
Environment Office, Lunar Impact Monitoring
(<https://www.nasa.gov/meteoroid-environment-office/lunar-impact-monitoring/lunar-impacts/>), public domain. NELIOTA,
adapted from A. Liakos et al., Astronomy & Astrophysics 687, A14 (2024),
<https://doi.org/10.1051/0004-6361/202449542>, CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>). Changes made
by `scripts/generate-moon-flashes.mjs`: only the validated flashes of NELIOTA are kept, with the range of their masses
and crater sizes; the nearest named crater is added. The three new craters, their photographs and the height of their
ground are products of the Lunar Reconnaissance Orbiter Camera (NASA/GSFC/Arizona State University), public domain.

**Transits across the Sun** (`src/config/sunTransits.json`). Positions of Venus, Mercury, the Earth and the Sun asked of
NASA/JPL Horizons (<https://ssd.jpl.nasa.gov/horizons/>) on 2027-01-01 by `scripts/generate-sun-transits.mjs`, which keeps
only their difference with the Astronomy Engine library. The dates and contact times are checked against the transit
catalogues of Fred Espenak (NASA/GSFC). The durations measured in 1769 are facts cited from P. P. Aspaas and L. Kontler
(2020), <https://doi.org/10.1163/9789004416833>, and W. Orchiston (2005), <https://doi.org/10.1017/S1743921305001262>.

**Night lights since 1992** (`public/assets/night-lights/`). Chiovelli, G., Michalopoulos, S., Papaioannou, E., Regan, T., *Harmonized Nighttime Lights, 1992-2025*, Zenodo, https://doi.org/10.5281/zenodo.20558766, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see also *Illuminating the Global South*, The Economic Journal, 2026, https://doi.org/10.1093/ej/ueaf134. Changes made by Galaxy: averaged over three or four years, reduced to 5 arc minutes, coded on one byte, summed by country (Natural Earth, public domain).

**The sea floor** (`public/assets/ocean-floor/`). ETOPO1 Global Relief Model, ice surface, NOAA National Centers for Environmental Information,
public domain, <https://doi.org/10.7289/V5C8276M>. Changes made by `scripts/generate-ocean-floor.mjs`: one point every 5 arc minutes, depth
stored as its square root, hill shading computed with slopes exaggerated nine times, dry area and remaining water computed.

**Where rivers flow** (`public/assets/rivers/`, adapted database under ODbL v1.0, see its `NOTICE.txt`). MERIT Hydro IHU (D. Eilander et al.), derived from
MERIT Hydro (D. Yamazaki et al.), <https://zenodo.org/records/7936280>, offered under CC BY-NC 4.0 or the Open Database License v1.0 and used here
under the ODbL, <https://opendatacommons.org/licenses/odbl/1-0/>. Changes made by `scripts/generate-rivers.mjs`: flow directions recoded, water
stopped at the shore of the Caspian Sea, outlets of large rivers rounded to a quarter of a cell, names of rivers and seas joined from Natural
Earth (public domain).

**People through time** (`public/assets/population/`). HYDE 3.3, History Database of the Global Environment (Klein Goldewijk et al., Utrecht
University and PBL), CC BY, <https://doi.org/10.24416/UU01-94FNH0>, read from the unmodified copy published by the authors of pastclim,
<https://zenodo.org/records/23208896>. Changes made by `scripts/generate-population.mjs`: one dot per million people, population summed over
half-degree cells for eleven dates, half-humanity circle computed.

**Animal journeys** (`public/assets/travellers/`). Movebank Data Repository, <https://datarepository.movebank.org/>. Two tracks under CC BY 4.0:
bar-tailed godwit, <https://doi.org/10.5441/001/1.327>, and emperor penguin, <https://doi.org/10.5441/001/1.sg2s0f7q_2>. The others are CC0:
Sabine's gulls 10.5441/001/1.c745vb70, humpback whale 10.5441/001/1.294, green turtle 10.5441/001/1.313, white stork 10.5441/001/1.hn1bd23k,
osprey 10.5441/001/1.sv6335t3, common cuckoo 10.5441/001/1.vk36vq82, plains zebra 10.5441/001/1.f3550b4f. Changes made by
`scripts/generate-travellers.mjs`: one animal kept per study, one position a day, impossible jumps removed.

**Gravity of the Moon and of Mars** (`public/assets/gravity/`). Free-air gravity anomaly maps from the NASA Planetary Data System, Geosciences
Node: GRAIL, GRGM660PRIM truncated to degree 320 (Lemoine et al., 2013), <https://pds-geosciences.wustl.edu/missions/grail/>; Mars, GMM-3
truncated to degree 100 (Genova et al., 2016), <https://pgda.gsfc.nasa.gov/products/57>. Public domain. Changes made by
`scripts/generate-gravity.mjs`: averaged over half-degree cells, repacked as one byte per cell.

**Ocean drift** (`public/assets/drift/`). Lumpkin, Rick; Centurioni, Luca (2019). Global Drifter Program quality-controlled 6-hour interpolated
data from ocean surface drifting buoys (one position every five days, since 1979). NOAA National Centers for Environmental Information. Dataset.
<https://doi.org/10.25921/7ntx-z961>. Accessed 2 January 2027. CC BY 4.0. This study used data collected and made freely available by the NOAA
Global Drifter Program (https://www.aoml.noaa.gov/phod/gdp/) accessed from https://erddap.aoml.noaa.gov/gdp/erddap/index.html. Changes made by
`scripts/generate-drift.mjs`: tracks cut into ten-day displacements, sampled by one-degree cell. Coasts and countries: Natural Earth v5.1.2,
public domain.

**Magnetic poles and compasses** (`public/assets/magnetic/`). Yearly positions of the two magnetic poles since 1590, NOAA National Centers for
Environmental Information, <https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles>; International Geomagnetic Reference Field, 14th
generation (IGRF-14), International Association of Geomagnetism and Aeronomy, coefficients served by NOAA,
<https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field>. Both free to use. Changes made by
`scripts/generate-magnetic-pole.mjs`: positions and coefficients repacked as JSON.

**The asteroid belt and its gaps** (`public/assets/belt-gaps/`). NASA/JPL Small-Body Database Query API, <https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html>, courtesy NASA/JPL-Caltech. Read 2027-01-02. Changes made by `scripts/generate-belt-gaps.mjs`: orbits of magnitude 15 or brighter between 1.9 and 5.5 AU, brought to one date, rounded to 16 bits and sorted in four groups.

**Trees lost since 2001, by cause** (`public/assets/forest-loss/`). Michelle Sims et al., "Global drivers of forest loss at 1 km resolution" v1.3, World Resources Institute and Google DeepMind, <https://doi.org/10.5281/zenodo.19485190>, CC BY 4.0; paper: <https://doi.org/10.1088/1748-9326/add606>. Areas by country: "Tree Cover Loss by Dominant Driver", Global Forest Watch (Hansen et al. 2013, Sims et al. 2025), processed by Our World in Data, <https://ourworldindata.org/grapher/tree-cover-loss-by-dominant-driver>, CC BY 4.0. Read 2027-01-02. Changes made by `scripts/generate-forest-loss.mjs`: each cell of 5 (or 8) squares a side keeps its most common cause and the share of squares touched; areas rounded to square kilometers and grouped in six causes.

**Ozone over the Earth since 1979** (`public/assets/ozone-hole/`). NASA Ozone Watch, NASA Goddard Space Flight Center (<https://ozonewatch.gsfc.nasa.gov>): "public data whose release is authorized by NASA" (`data/README.txt`, read 2027-01-02). Changes made by `scripts/generate-ozone-hole.mjs`: the daily maps from September 7 to October 13 are averaged year by year on a grid of 2 by 1 degrees, in steps of two Dobson units.

**Sea ice at the two poles** (`public/assets/sea-ice/`). Sea Ice Index, Version 4 (G02135), National Snow and Ice Data Center, Boulder, Colorado USA,
<https://doi.org/10.7265/a98x-0f50>, dataset accessed 2027-01-02. Work of the United States government
(<https://catalog.data.gov/dataset/sea-ice-index-version-4>). Changes made by `scripts/generate-sea-ice.mjs`: the monthly extent maps are packed as one
bit per cell, and the ice is extended by two cells over land so that a finer coastline can cut it.

**Surface temperature of the Earth since 1880** (`public/assets/warming/`). GISTEMP Team, 2026: GISS Surface Temperature Analysis (GISTEMP), version 4,
NASA Goddard Institute for Space Studies, dataset accessed 2027-01-02 at <https://data.giss.nasa.gov/gistemp/>. N. Lenssen et al., "A NASA GISTEMPv4
observational uncertainty ensemble", J. Geophys. Res. Atmos., 2024, <https://doi.org/10.1029/2023JD040179>. Work of the United States government, public
domain. Changes made by `scripts/generate-warming.mjs`: the months are averaged by year and rounded to a tenth of a degree.

**Moon surface temperatures** (`public/assets/moon-heat/`). Lunar Reconnaissance Orbiter Diviner Lunar Radiometer Experiment, Global Cumulative
Products (GCP), NASA Planetary Data System, Geosciences Node, <https://pds-geosciences.wustl.edu/missions/lro/diviner.htm>, public domain. Described in
J.-P. Williams et al., "The global surface temperatures of the Moon as measured by the Diviner Lunar Radiometer Experiment", Icarus, 2017,
<https://doi.org/10.1016/j.icarus.2016.08.012>. Changes made by `scripts/generate-moon-heat.mjs`: only the bolometric temperature is kept, as the mean
day of each latitude plus the difference of each cell every two lunar hours.

**Mars dust devils** (`public/assets/dust-devils/`). V. T. Bickel, M. Almeida, M. Read, A. Schriever, D. Tirsch, E. Hauber, K. Gwinner, N. Thomas, T. Roatsch,
"Dust devil migration patterns reveal strong near-surface winds across Mars", Science Advances, 2025, <https://doi.org/10.1126/sciadv.adw5170>,
Creative Commons Attribution (CC BY). Changes made by `scripts/generate-dust-devils.mjs`: the dots of figure 1C were read on the image (those that
can be told apart), and the values printed on figures S10 to S12 were copied, the direction being read from the arrows. N. Murdoch et al., "The sound
of a Martian dust devil", Nature Communications, 2022, <https://doi.org/10.1038/s41467-022-35100-z>, CC BY 4.0. Heights of the others: NASA/JPL-Caltech
(public domain). No image is shipped.

**Rocket launches** (`public/assets/launches/`) **and everything in orbit since 1957** (`public/assets/orbit-crowd/`, satellite catalogue reduced by Galaxy to one month, one orbit and one kind per object). Data from GCAT (J. McDowell, planet4589.org/space/gcat): Jonathan C. McDowell, 2020, General
Catalog of Artificial Space Objects, <https://planet4589.org/space/gcat>, released under the Creative Commons CC-BY licence. Changes made by
`scripts/generate-launches.mjs`: only launches aimed at orbit or deep space are kept, without pad explosions and aborts; they are counted by
year and by place, the successive names of one place being grouped and its position taken at the middle of the pads used. Edition of 2027-01-01.

**Sea level** (`public/assets/sea-level/`). Relief with and without the ice: NOAA National Geophysical Data Center, ETOPO1 1 Arc-Minute
Global Relief Model, <https://doi.org/10.7289/V5C8276M>, public domain. History of the level: R. M. Spratt and L. E. Lisiecki (2016), A Late
Pleistocene sea level stack, Climate of the Past 12, 1079-1092, <https://doi.org/10.5194/cp-12-1079-2016>, file served by NOAA Paleoclimatology.
Ice sheets of the last Ice Age: C. L. Batchelor et al. (2019), The configuration of Northern Hemisphere ice sheets through the Quaternary,
Nature Communications 10, 3713, <https://doi.org/10.1038/s41467-019-11601-2>, CC BY 4.0
(<https://creativecommons.org/licenses/by/4.0/>). Changes made by `scripts/generate-sea-level.mjs`: one point in five of the relief is kept and
turned into the level at which the sea reaches it; the history is rounded to the metre and set to zero for the last 5,000 years; the ice is read
from the colours of figure 3a and laid on a grid of latitudes and longitudes. Read on 2027-01-01.

**Volcanic eruptions** (`public/assets/eruptions/`). National Geophysical Data Center / World Data Service, NCEI/WDS Global
Significant Volcanic Eruptions Database, NOAA National Centers for Environmental Information,
<https://doi.org/10.7289/V5JW8BSH>, public domain, read on 2027-01-01. Changes made by `scripts/generate-eruptions.mjs`: one
entry per volcano (its strongest and its deadliest eruption); heights of the ash and revised numbers of dead cited from the
pages of USGS, NASA, the National Park Service and Oregon State University, and from two open-access articles (CC BY 4.0). The
edges of the plates are those of Bird (2003), already credited.

**Lightning** (`public/assets/lightning/`). Earth: Y. Qu et al. (2026), FLASHMAP, <https://doi.org/10.5281/zenodo.18925362>,
derived from the GLD360 and NLDN networks of Vaisala, read on 2027-01-01. The record and the file are published under
CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>); its README names CC BY-SA 4.0 instead, so the files Galaxy derives
from it (`earth.json`, `earth-NN.bin`) are offered under CC BY-SA 4.0 (<https://creativecommons.org/licenses/by-sa/4.0/>),
which satisfies both. Changes made by `scripts/generate-lightning.mjs`: flashes to
the ground and inside clouds added together, averaged month by month over the years, divided by the area, and rounded to
one byte on a logarithmic scale. Jupiter: M. Imai et al. (2019), Nature Communications 10, 2751, figure 3,
<https://doi.org/10.1038/s41467-019-10708-w>, CC BY 4.0; changes: the places of the marks read from the image, the image
itself not reproduced. The rate seen by satellites and the other facts are cited from NASA, NOAA and the University of
Alabama in Huntsville.

**Tsunamis and great earthquakes** (`public/assets/tsunamis/`). NOAA National Centers for Environmental Information / World
Data Service: NCEI/WDS Global Historical Tsunami Database, <https://doi.org/10.7289/V5PN93H7>, and NCEI/WDS Global
Significant Earthquake Database, <https://doi.org/10.7289/V5TD9V7K>; C. Amante and B. W. Eakins, ETOPO1 1 Arc-Minute
Global Relief Model, <https://doi.org/10.7289/V5C8276M>, read through the ERDDAP server of NOAA. United States
Government works, public domain, read on 2027-01-01. Changes made by `scripts/generate-tsunamis.mjs`: doubtful rows left
out, nearby measurements grouped, travel times and outlines of the coasts computed by Galaxy from ETOPO1, and the toll of
San Francisco in 1906 taken from the USGS
(<https://earthquake.usgs.gov/earthquakes/events/1906calif/18april/casualties.php>).

**Geysers of icy worlds** (`public/assets/ice-jets/jets.json`). The places of the geysers of Enceladus are read by
`scripts/generate-ice-jets.mjs` on the NASA map PIA17188, "Surveyor's Map of Enceladus' Geyser Basin"
(NASA/JPL-Caltech/Space Science Institute), <https://science.nasa.gov/resource/surveyors-map-of-enceladus-geyser-basin/>,
on 2027-01-01, then fitted to the mosaic Galaxy shows; the map itself is not shipped. Facts quoted from open papers:
H. Sharma et al. (2023), <https://arxiv.org/abs/2305.13489>, CC BY 4.0; J. D. Hofgartner et al. (2022),
<https://arxiv.org/abs/2112.04627>, CC BY 4.0; M. A. McGrath and W. B. Sparks (2017), <https://arxiv.org/abs/1711.03628>.

**New craters on Mars** (`public/assets/mars-new-craters/craters.json`). Adapted from "New Craters on Mars: An Updated
Catalog" by I. J. Daubar et al. (2022), <https://doi.org/10.5281/zenodo.6604912>, CC BY 4.0
(<https://creativecommons.org/licenses/by/4.0/>), read on 2027-01-01. Changes made by
`scripts/generate-mars-new-craters.mjs`: rounded values, one latitude corrected, no dates for five rows that name images
of another place, the nearest named feature added, and for four craters the position read on the image. The crater of 24
December 2021 is added from NASA pages. The photographs are HiRISE orthoimages (NASA/JPL-Caltech/University of Arizona)
converted by USGS Astrogeology, CC0. The number of craters per year is from G. Zenhäusern et al., Nature Astronomy
(2024), <https://doi.org/10.1038/s41550-024-02301-z>, CC BY 4.0.

**Solar flares** (`public/assets/sun/flares.json`). Derived from the GOES Flare Report (E. Lucas and J. Machol, NOAA
National Centers for Environmental Information), read on 2027-01-01: "These data may be redistributed and used without
restriction." Changes made by `scripts/generate-solar-flares.mjs`: classes M and X only, places turned into Carrington
longitudes, and the place of the sunspot group when the flare itself has none.

**Tropical cyclones** (`public/assets/cyclones/tracks.json`). Derived from the International Best Track Archive for
Climate Stewardship (IBTrACS), version v04r01, NOAA National Centers for Environmental Information
(<https://doi.org/10.25921/82ty-9e16>), public domain, read on 2027-01-01. Requested citations: Gahtan, J., K. R. Knapp,
C. J. Schreck, H. J. Diamond, J. P. Kossin, M. C. Kruk (2024); Knapp, K. R., M. C. Kruk, D. H. Levinson, H. J. Diamond,
C. J. Neumann (2010), Bulletin of the American Meteorological Society 91, 363-376 (<https://doi.org/10.1175/2009BAMS2755.1>).
Changes made by `scripts/generate-cyclones.mjs`: values of the American services only, storms of hurricane force since
2000, one point every six hours, short gaps filled in a straight line.

**Impact craters** (`public/assets/craters/earth.json`). Adapted from Table 1 of M. Schmieder and
D. A. Kring, "Earth's Impact Events Through Geologic Time: A List of Recommended Ages for Terrestrial
Impact Structures and Deposits", Astrobiology 20, 91-141 (2020)
(<https://doi.org/10.1089/ast.2019.2085>), published under Creative Commons Attribution 4.0
(CC BY 4.0, <https://creativecommons.org/licenses/by/4.0/>, read on 2027-01-01). Changes made by
`scripts/generate-impact-craters.mjs`: ages split into bounds, names shortened, positions checked
against the NASA Johnson Space Center copy of the Earth Impact Database and Wikidata (CC0), and
replaced by the Wikidata position or a documented one when the lists agree.

**Nearby stars** (`public/assets/sky/neighbours.json`). The stars that the HYG database v4.4
(see above, CC BY-SA 4.0) places at 5 parsecs or less, 61 of them, with the values of HYG only
(`scripts/generate-neighbours.mjs`). The file is an adaptation of HYG and is shared under the same
licence (CC BY-SA 4.0). HYG caps proper motions at 9,999.99 mas/yr: for Barnard's Star the value is
a lower bound, and the file says so (`pmCapMasPerYear`).

Earlier versions of this file (from 2026-11-22 to the date of this change) also carried the
distance and proper motion of Gaia DR3 for 35 stars and were described here as an adaptation of both
shared under the licence of HYG. That description was wrong for the Gaia values: they remain under
the licence of their source, CC BY-NC 3.0 IGO (ESA,
<https://www.cosmos.esa.int/web/esdc/terms-and-conditions>), with the acknowledgement requested by
ESA for Gaia DR3 (Gaia Collaboration, *Astronomy & Astrophysics* 674, 2023,
<https://doi.org/10.1051/0004-6361/202243940>). The Gaia values are no longer published.

**Earth weather layers** are fetched at runtime and are not bundled either:

- NASA GIBS (EOSDIS): VIIRS and MODIS cloud imagery, IMERG precipitation, MERRA-2 surface air
  temperature. NASA EOSDIS data carry no restriction on use; NASA is acknowledged as the source.
- Open-Meteo (<https://open-meteo.com/>): model weather data licensed under CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>). The values are resampled into map textures.
  The free API is used under Open-Meteo's non-commercial terms. The attribution is shown in the
  weather panel and in the app's credits.
- ERA5 through the Open-Meteo Historical Weather API: Hersbach, H. et al. (2023), *ERA5 hourly
  data on single levels from 1940 to present*, ECMWF, doi:10.24381/cds.adbb2d47. Generated using
  Copernicus Climate Change Service information.

**Tides** (`public/assets/tides/eot20.bin`). An adaptation of EOT20, a global empirical ocean tide
model by Hart-Davis, Dettmering, Sulzbach, Thomas, Schwatke and Seitz (2021), DGFI-TUM, published on
SEANOE (<https://doi.org/10.17882/79489>), licensed under CC BY 4.0
(<https://creativecommons.org/licenses/by/4.0/>, read on 2026-12-30); reference paper: Earth System
Science Data 13, 3869-3884 (<https://doi.org/10.5194/essd-13-3869-2021>). Changes made by
`scripts/tides-eot20.py`: eight of the seventeen constituents, averaged on half-degree cells between
66 degrees south and north, values rounded to one byte, and a few estuary points with implausible
solar constituents left out.

**Sunspots** (`public/assets/sun/`). Two United States government records, in the public domain. From
1874 to 1995: the daily photographic record of the Royal Observatory, Greenwich (until 1976) and then of
the US Air Force and NOAA, put in one format by NASA, Marshall Space Flight Center
(<https://solarscience.msfc.nasa.gov/greenwch.shtml>). Since 1996: the daily *Solar Region Summary* of the
NOAA Space Weather Prediction Center (<https://www.swpc.noaa.gov/products/solar-region-summary>; terms:
<https://www.weather.gov/disclaimer>). Read on 2026-12-31. Changes made by
`scripts/generate-sun-spots.mjs`: one file per decade, positions rounded to a tenth of a degree, and the
time of some days corrected by half a day where the published longitudes require it. Galaxy is not
affiliated with NASA or NOAA.

**Dust in the air of Mars** (`public/assets/mars-dust/`). Adapted from J. Holmes, S. Lewis and M. Patel,
"OpenMARS MY28-35 standard database", The Open University
(<https://doi.org/10.21954/ou.rd.24573205>), published under Creative Commons Attribution 4.0
(CC BY 4.0, <https://creativecommons.org/licenses/by/4.0/>, read on 2027-01-01). Changes made by
`scripts/mars-dust-openmars.py`: only the visible column dust optical depth is kept, averaged over each
Martian day and rounded to one byte; the days before the first reading of the instrument are left out.

**Meteor showers.** The radiants come from the IAU Meteor Data Center, established meteor showers
(<https://www.ta3.sk/IAUC22DB/MDC2022/index.php>, file `streamestablisheddata2026.txt`, last
updated by the Data Center on 2026-10-23, read on 2026-11-03; SHA-256 sealed in
`public/assets/sky/meteors.json`). The pages read state no licence text. The file asks to cite
Jenniskens, P., Jopek, T.J., Janches, D., Hajdukova, M., Kokhirova, G.I., Rudawska, R. (2020),
Planetary and Space Science 182, 104821, and Jopek, T.J., Kanuchova, Z. (2017), Planetary and
Space Science 143, 3-6, which the app's help window does. `public/assets/sky/meteors.json` is an
adaptation (one solution kept per shower, units unchanged).

**Satellites** are fetched at runtime and are not bundled. The orbital elements are the GP data
(OMM format) of CelesTrak (<https://celestrak.org/>, Dr. T.S. Kelso), which CelesTrak builds from
the data of the 18th Space Defense Squadron distributed by Space-Track. The pages of CelesTrak read
on 2026-11-03 state no licence text; the source is credited in the app's help window. CelesTrak
updates its data once every 2 hours and asks not to read it more often, so Galaxy's own data service
(`services/galaxy-data/satellites.py`) reads it every 3 hours and serves the same file to every
visitor. Positions are computed by `satellite.js` 6.0.2 (<https://github.com/shashwatak/satellite-js>,
MIT licence, Copyright (C) 2013 Shashwat Kandadai, UCSC Jack Baskin School of Engineering), an
implementation of the SGP4 model.

Orbital elements in the entity registry (`src/registry/entities/`) and interstellar registry (`src/registry/interstellar/`) (including
1I/ʻOumuamua, 2I/Borisov and 3I/ATLAS) are derived from the live NASA/JPL Horizons API at a
stated epoch by the scripts in `scripts/`; they are data values, not copied from a third-party
compilation.

**Reference photographs used for calibration only, not redistributed**: the copper tint of the
Earth's shadow during a lunar eclipse was measured on NASA/Michael DeMocker's photograph of the
total lunar eclipse of 3 March 2026 and on ISS image ISS073-E-611649 (7 September 2025). Only
derived numbers (colour ratios) enter the code; no image is shipped.

## JavaScript dependencies

Dependencies listed in `package.json` and resolved by `pnpm-lock.yaml` retain their own licenses.
Their licenses are not replaced by the project license. Review dependency notices before creating a
redistribution bundle.

## Spacecraft 3D models and the Draco decoder

- **Spacecraft models** under `public/assets/models/craft/` from the GitHub repository (every entry of
  `files.json` that names no other `repository`): NASA 3D Resources, repository `nasa/NASA-3D-Resources`
  at a pinned commit, copied byte for byte. The repository README states the assets are "free and without
  copyright", and NASA's Images and Media Usage Guidelines (read on 2026-11-23) say content used to render
  3D models is generally not subject to copyright in the United States. No endorsement by NASA is implied.
  Source address, SHA-256 and size of each file: [`src/registry/craft/files.json`](src/registry/craft/files.json).
- **Three more spacecraft models** (New Horizons, ExoMars Trace Gas Orbiter, MarCO), same folder: published by NASA on
  `science.nasa.gov/3d-resources` (pages `science.nasa.gov/resource/new-horizons-3d-model/`,
  `.../trace-gas-orbiter-3d-model/` and `.../marco-3d-model/`, credit "NASA Visualization Technology Applications and Development (VTAD)"),
  files read on 2026-11-24 (MarCO: 2026-12-31) and copied byte for byte; they are not in the GitHub repository, so no commit pins them
  and their SHA-256 does (`scripts/import-craft-models.mjs` refuses a changed file). Same NASA usage rule as above.
  The Trace Gas Orbiter is a European Space Agency mission: the model is NASA's visualisation of it, and this
  project has not assessed any right ESA may hold in the spacecraft's design.
- **No model for the other probes or stations**: for BepiColombo, Juice, Mars Express, Solar Orbiter, Hera,
  Hayabusa2 and the Tiangong station no model with redistribution rights established was found (searched on
  2026-11-24: ESA's Scifleet offers Blender, FBX and OBJ files with no licence stated for them; no official release was found for JAXA's Hayabusa2 or CMSA's
  Tiangong; third-party sale listings are not redistributable). The card says so rather than showing an
  invented shape.
- **Draco decoder** `public/assets/draco/<hash>/draco_decoder.js`: the JavaScript build of Google Draco shipped with
  three.js (`three/examples/jsm/libs/draco/gltf`), Apache License 2.0, copied unchanged. The licence text is
  distributed next to it, as Apache License section 4(a) requires:
  `public/assets/draco/<hash>/LICENSE` is the `LICENSE` file of `google/draco` copied byte for byte
  (commit `2225d05ba6ce1a8d161d0b85146fa784bf3d78e9`, read on 2026-11-24). It also carries Draco's notices
  for files of its documentation site, which are not part of the decoder.
