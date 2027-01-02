/**
 * DICTIONNAIRE ANGLAIS DES BLOCS HORS DÉMARRAGE (lot 52, piste C) : les phrases que seuls lisent
 * les blocs de fiche (`ui/cardBlocks`), la recherche typée (`ui/paletteSearch`) et le rideau
 * avant/après (`components/surface/compareCurtain`). Elles pesaient 6 712 octets du démarrage en
 * anglais, et autant dans le dictionnaire de la langue active.
 *
 * Chargé par `./deferredMessages.ts` avec ces morceaux, puis lu par `t()` comme le reste.
 * `CardMessageKey` est dérivé de CET objet : une clé manquante dans une autre langue est une
 * erreur de compilation, comme pour `dict-en.ts`.
 */

export const cardEn = {
  // ── Les taches du Soleil (lot 29, 2026-12-31) ──
  // ── L’intérieur des mondes (lot 35) ──
  'frontiers.centre': 'The Sun and all its planets',
  'frontiers.close': 'Close',
  'frontiers.ask': 'Choose what to look at.',
  'frontiers.shock': 'Termination shock, around {au} AU',
  'frontiers.heliopause': 'Heliopause, around {au} AU',
  'frontiers.oortInner': 'Assumed inner edge, {au} AU',
  'frontiers.oortOuter': 'Assumed Oort cloud, {au} AU',
  'frontiers.point.earth': '{point}, Earth',
  'frontiers.point.jupiter': '{point}, Jupiter',
  'frontiers.view.earthPoints': 'Points near Earth',
  'frontiers.about.earthPoints':
    'At five places, called Lagrange points, the pull of the Sun and of the Earth lets a small object keep pace with us. Here are L1 and L2, about 1.5 million km away. Solar observatories stay near the first, James Webb near the second, always circling around it.',
  'frontiers.view.jupiterPoints': 'Points near Jupiter',
  'frontiers.about.jupiterPoints':
    'L4 travels one sixth of an orbit ahead of Jupiter, L5 one sixth behind. Things stay there on their own: thousands of asteroids, the Trojans, have gathered around both.',
  'frontiers.view.heliosphere': 'The Sun’s bubble',
  'frontiers.about.heliosphere':
    'The Sun blows a wind of particles that carves a bubble among the stars. It brakes at the termination shock and stops at the heliopause. Only the two Voyagers have been through, at the four points shown. The bubble is drawn round at their distance, because its true shape is unknown.',
  'frontiers.view.oort': 'The Oort cloud',
  'frontiers.about.oort':
    'Nobody has ever seen it. Comets that come from very far, from every direction, suggest a huge reservoir of icy bodies. Its edges are estimates: it would begin between 2,000 and 5,000 times the Earth-Sun distance and end between 10,000 and 100,000. The widest limits are drawn.',
  'shield.title': 'Magnetic shields',
  'shield.button': 'See its magnetic shield',
  'shield.edge': 'Edge at {distance}',
  'shield.squeezed': 'Squeezed, {distance}',
  'shield.relaxed': 'Relaxed, {distance}',
  'shield.wind': 'Solar wind',
  'shield.spinAxis': 'Rotation axis',
  'shield.magneticAxis': 'Magnetic axis',
  'shield.oneAxis': 'Rotation and magnetism, same axis',
  'shield.note.own':
    'Distances are counted from the centre of the planet. The shape was measured on the spot. The tail goes on well beyond the drawing.',
  'shield.note.borrowed':
    'Distances are counted from the centre of the planet. Only the edge facing the Sun was measured: the shape of the tail is the one measured around the Earth. It goes on well beyond the drawing.',
  'frontiers.about.mercuryShield':
    'Mercury’s magnetic field is only one hundredth as strong as ours. It still stops the solar wind, 1,100 km above the ground on average. The two outlines show the shield in strong wind and in weaker wind.',
  'frontiers.about.earthShield':
    'The solar wind runs into the Earth’s magnetic field about 65,000 km away, ten times the radius of the planet, then stretches it into a long tail on the other side. The edge never stops moving: in January 1997, a solar storm pushed it closer than the geostationary satellites, which orbit at 42,000 km. The Moon is six times farther than the edge.',
  'frontiers.about.jupiterShield':
    'Depending on how hard the wind blows, the edge is most often near 4.5 or near 6.6 million km: these are the two outlines. The whole Sun would fit in there three times. The four large moons stay sheltered, and the tail stretches as far as the orbit of Saturn.',
  'frontiers.about.saturnShield':
    'The edge is most often near 1.3 or near 1.6 million km. Titan orbits just behind it and spends 95% of its time sheltered. On 1 December 2013, a solar storm pushed the edge closer than Titan: the Cassini probe found the moon outside, in the full wind.',
  'frontiers.about.uranusShield':
    'Only one spacecraft has been there: Voyager 2, in January 1986, found the edge at 460,000 km. The magnetic axis is tilted by 59° from the rotation axis and does not even pass through the centre: the shield twists with every turn. In 2025, by following its auroras, Hubble measured the length of its day a thousand times better than before: the drawing therefore shows which side the axis leans to on the date of the scene.',
  'frontiers.about.neptuneShield':
    'Only one spacecraft here too: Voyager 2, on 25 August 1989, spotted the edge near 660,000 km. The magnetic axis is tilted by 47° from the rotation axis, and passes far from the centre. The drawing keeps this angle, not the side it leans to on a given date. Triton orbits well inside.',
  'samples.label': 'Pieces brought back to Earth',
  'samples.totals':
    '{crews} missions with astronauts brought back {crewKg} kg in all, {robots} robots {robotKg} kg.',
  'samples.scale':
    'The bars are to scale. The smallest loads are too thin to see.',
  'samples.back': 'Back on Earth on {day}.',
  'samples.fallen.label': 'Fallen to Earth on their own',
  'samples.fallen.moon':
    'Asteroid impacts knocked stones off the Moon, and some of them fell here. In January 2024, NASA counted nearly {known} different ones, more than {mass} kg in all: more than the astronauts brought back. Nobody has yet seen one fall.',
  'samples.fallen.mars':
    'No mission has brought back a piece of Mars yet. But asteroid impacts sent some all the way to us: NASA counted {known} in 2017. {count} were seen falling: {falls}.',
  'samples.fallen.vesta':
    'A whole family of meteorites probably comes from Vesta. The catalogue of the Natural History Museum in London lists {listed} stones of it up to June 2002, {fell} of them seen falling.',
  'samples.place': 'See the place',
  'samples.under': 'less than a milligram',
  'samples.grains': 'more than {count} grains',
  'samples.pieces': 'more than {count} pieces of its plates',
  'samples.how.astronauts': 'Gathered on the ground by two astronauts.',
  'samples.how.drill': 'A robot drilled into the ground.',
  'samples.how.deepDrill': 'A robot drilled about 2 metres down.',
  'samples.how.armAndDrill': 'A robot gathered rock and soil.',
  'samples.how.farSide':
    'The first pieces ever taken from the far side, by a robot.',
  'samples.how.wafers':
    'For 28 months, very pure plates caught atoms blown out by the Sun. The capsule crashed on its return, but the plates could be recovered, in pieces.',
  'samples.how.aerogel':
    'The probe flew through the dust around the comet and caught it in aerogel, a solid full of tiny holes.',
  'samples.how.bump':
    'The collecting device did not work. These grains seem to have got in when the probe hit the ground.',
  'samples.how.twoTouches':
    'The probe touched the ground twice, in February and July 2019.',
  'samples.how.touch':
    'The probe touched the ground at the end of its arm, without landing.',
  'samples.kept.houston': 'Kept in Houston, at NASA’s Johnson Space Center.',
  'samples.kept.sagamihara':
    'Kept in Sagamihara, Japan, by the space agency JAXA. NASA received a part.',
  'samples.kept.beijing':
    'Kept in Beijing, at the National Astronomical Observatories.',
  'samples.kept.unfound':
    'The Soviet Union exchanged a small part with NASA. We found no open page that says where the rest is today.',
  'interior.label': 'Inside, in cross-section',
  'interior.read': 'read on {day}',
  'interior.scale':
    'Drawn to scale, from the surface at the top to the centre at the bottom. The colours are chosen. A dashed line marks the published uncertainty.',
  'interior.range': '{from} to {to}{unit}',
  'interior.max': 'at most {amount}',
  'interior.thickness': 'thickness: {amount}',
  'interior.radius': 'radius: {amount}',
  'interior.percent': 'radius: {percent}% of the whole, or {amount}',
  'interior.deducedThickness':
    'thickness worked out from the other layers: about {amount}',
  'interior.deducedRadius':
    'radius worked out from the other layers: about {amount}',
  'interior.unmeasured':
    'No cross-section: we found no published measurement of the size of its layers.',
  'interior.basis.waves':
    'Measured from the vibrations of the Sun, seen on its surface.',
  'interior.basis.quakes':
    'Measured mostly from quakes, whose waves cross its layers.',
  'interior.basis.spin': 'Calculated from its mass and from the way it spins.',
  'interior.basis.gravity':
    'Calculated to match its gravity, measured by spacecraft. Other arrangements of layers remain possible.',
  'interior.basis.rings':
    'Calculated from the waves Saturn raises in its own rings, and from its gravity.',
  'interior.basis.tides':
    'Calculated from the way Saturn deforms it at each orbit, measured by Cassini.',
  'interior.basis.orbit':
    'Calculated from the slow drift of its orbit, tracked in Cassini’s data.',
  'interior.layer.convective': 'Zone that churns like boiling water',
  'interior.layer.radiative': 'Zone that light crosses slowly',
  'interior.layer.fusion': 'Core, where the energy is made',
  'interior.layer.crust': 'Rock crust',
  'interior.layer.mantle': 'Rock mantle',
  'interior.layer.rock': 'Rock: crust and mantle',
  'interior.layer.moltenRock': 'Molten rock',
  'interior.layer.liquidCore': 'Liquid iron core',
  'interior.layer.solidCore': 'Solid iron core',
  'interior.layer.metalCore': 'Metal core',
  'interior.layer.hydrogen': 'Hydrogen and helium',
  'interior.layer.diluteCore':
    'Spread-out core: heavy elements mixed with hydrogen',
  'interior.layer.waterRich': 'Fluid rich in water',
  'interior.layer.carbonNitrogen': 'Fluid of carbon, nitrogen and hydrogen',
  'interior.layer.rockCore': 'Rock core',
  'interior.layer.iceOcean': 'Ice, and probably an ocean beneath it',
  'interior.layer.ice': 'Ice',
  'interior.layer.ocean': 'Ocean of liquid water',
  'interior.layer.iceThenRock':
    'Ice under pressure, then rock: boundary not measured',
  'interior.layer.iceRock': 'Ice and rock mixed together',
  'interior.layer.rockMetalCore': 'Core of rock and metal',
  'interior.layer.pressureIce': 'Ice under pressure',
  'interior.layer.oceanThenRock': 'Ocean, then rock: boundary not measured',
  'interior.layer.iceSaltCrust': 'Crust of ice, salts and hydrated minerals',
  'interior.layer.hydratedRock': 'Hydrated rock, like clay',
  'interior.note.venus': 'Its authors call this a rough estimate.',
  'interior.note.mars': 'The solid core was only announced in 2025.',
  'interior.note.jupiter':
    'The core has no sharp edge. Other calculations in the same study find it much smaller.',
  'interior.note.saturn':
    'The core has no sharp edge: its rock and ice thin out little by little upwards.',
  'interior.note.iceGiants':
    'One model among several: Voyager 2 is the only spacecraft that has flown past Uranus and Neptune.',
  'interior.note.io':
    'The size of the core depends on what it is made of, which is unknown. In 2025, Juno’s measurements ruled out an ocean of magma close to the surface.',
  'interior.note.europa':
    'Gravity does not tell where the ice stops and where the ocean begins.',
  'interior.note.ganymede':
    'The thicknesses of the ice and of the ocean are estimates.',
  'interior.note.callisto':
    'The same data also allow a Callisto without layers, ice and rock mixed down to the centre.',
  'interior.note.titan':
    'Titan was long thought to hide an ocean under its ice. This 2025 study, which goes back to Cassini’s measurements, rules it out in favour of ice close to melting.',
  'interior.note.dione':
    'A later study accepts many arrangements, and prefers thicker ice over a thinner ocean.',
  'interior.note.mimas':
    'A young ocean: probably less than 25 million years old, according to this study.',
  'interior.note.ceres':
    'Dawn’s measurements do not reach deeper than about 100 km.',
  'shadow.label': 'Its moons’ shadows',
  'shadow.now': 'Shadow on the planet on this date: {moons}.',
  'shadow.none': 'No moon’s shadow is on the planet on this date.',
  'shadow.delay':
    'From Earth, this scene is seen {minutes} min later: the time its light takes to arrive.',
  'shadow.next': 'The next shadow',
  'shadow.nothing':
    'None in the {days} days that follow: its moons pass above or below the line that runs to the Sun.',
  'shadow.look': 'Face the shadow',
  'shadow.three': 'Three shadows at once: {day}',
  'shadow.titan': 'Titan’s shadow: {day}',
  'shadow.note':
    'Each shadow is computed at its true place and true size, from the measured positions. Its soft edge is where the moon hides only part of the Sun.',
  'comet.tail.short':
    'The comet is {au} AU from the Sun. Nothing reaches out of its coma, about {length} wide.',
  'comet.tail.published':
    'Length set from an observation: at least {length} on {day}.',
  'comet.tail.noGas':
    'In ivory, the dust: each grain follows the computed orbit that the push of sunlight leaves it. The gas tail was looked for from the Earth and never seen, so it is not drawn. Brightness and colours are chosen so that they can be seen.',
  'comet.tail.label': 'Its tails on this date',
  'comet.tail.now':
    'The comet is {au} AU from the Sun. Tail length: about {length}.',
  'comet.tail.far':
    'The comet is {au} AU from the Sun: beyond 3 AU the water in its nucleus stays frozen, and Galaxy draws no tail.',
  'comet.tail.unknown':
    'Its position on this date has not been read yet, or is not published.',
  'comet.tail.millions': '{count} million {unit}',
  'comet.tail.observed':
    'Length set from an observation: {deg}° across the sky on {day}.',
  'comet.tail.estimated':
    'Length estimated from the brightness published by JPL. It may be far too short.',
  'comet.tail.whole': 'Step back to see them whole',
  'comet.tail.earth': 'See them from the Earth’s side',
  'comet.tail.near': 'Closest to the Sun: {day}',
  'comet.tail.seen': 'The day of the observation: {day}',
  'comet.tail.show': 'Show the tails and the coma',
  'comet.tail.note':
    'In ivory, the dust: each grain follows the computed orbit that the push of sunlight leaves it. In blue, the gas, carried by a solar wind taken at 400 km/s. Direction and curvature are computed; brightness and colours are chosen so that they can be seen.',
  'mars.dust.label': 'Dust in the air at this date',
  'mars.dust.reading': 'Reading the record…',
  'mars.dust.failed': 'The record cannot be read right now.',
  'mars.dust.outside':
    'The record runs from {from} to {to}: outside it, Galaxy draws no dust.',
  'mars.dust.level.clear':
    '{day}: a clear sky. On average over the planet, dust stops or deflects {share}% of the sunlight coming straight down.',
  'mars.dust.level.hazy':
    '{day}: a hazy sky. On average over the planet, dust stops or deflects {share}% of the sunlight coming straight down.',
  'mars.dust.level.storm':
    '{day}: a great deal of dust. On average over the planet, it stops or deflects {share}% of the sunlight coming straight down.',
  'mars.dust.level.hidden':
    '{day}: a planet-wide storm. On average, dust stops or deflects {share}% of the sunlight coming straight down.',
  'mars.dust.unseen':
    'The probe recorded nothing on those days: this map comes from the computer model alone.',
  'mars.dust.face': 'See the sunlit side',
  'mars.dust.year':
    'Martian year {year}, from {from} to {to}. Dustiest day: {peak}.',
  'mars.dust.below': 'See a storm from the ground',
  'mars.dust.show': 'Show the dust',
  'mars.dust.days': 'Days worth seeing',
  'mars.dust.day.before': 'before the storm',
  'mars.dust.day.opportunity': 'the Opportunity rover’s last message',
  'mars.dust.day.peak': 'the height of the storm',
  'mars.dust.day.after': 'the dust has settled',
  'mars.dust.day.storm2007': 'the other great storm, in 2007',
  'mars.dust.note':
    'One map per Martian day, rebuilt by a computer model fed with the readings of a probe in orbit. Each point covers about 300 km, so the thickest clouds are smoothed: on the ground, the air can be darker. Close to the surface the veil fades out. Its colour is our choice.',
  'sun.flares.reading': 'Reading the list of flares…',
  'sun.flares.failed': 'The list of flares cannot be read at the moment.',
  'sun.flares.label': 'Strong flares on this date',
  'sun.flares.count':
    '{day}: {count} strong flare(s), the strongest {best}. Choose one to see it at its hour.',
  'sun.flares.many':
    '{day}: {count} strong flares, the strongest {best}. Here are the {listed} strongest.',
  'sun.flares.none': '{day}: no strong flare.',
  'sun.flares.before': 'This list starts on {day}.',
  'sun.flares.after': 'This list stops on {day}.',
  'sun.flares.show': 'Mark them on the Sun',
  'sun.flares.best': 'The strongest since 1995',
  'sun.flares.atLeast': 'at least {size}',
  'sun.flares.at': '{size}, at its peak on {day} at {time} UTC.',
  'sun.flares.saturated':
    'Too strong for the satellite, which could only measure a minimum.',
  'sun.flares.lasted': 'It lasted {minutes} minutes.',
  'sun.flares.place.ground':
    'Its place was seen from the ground, to the nearest degree.',
  'sun.flares.place.group':
    'Its exact place was not recorded: the mark is on its group of spots, NOAA {region}.',
  'sun.flares.place.satellite':
    'Its place comes from the satellite, to about 6 degrees.',
  'sun.flares.place.none': 'Nobody recorded where on the Sun it happened.',
  'sun.flares.note':
    'A flare is a sudden burst of light, mostly X-rays. An X is ten times stronger than an M, and an X2 is twice as strong as an X1. The hour is that of its arrival at the Earth, about 8 minutes after it happened. With the older satellites, the published classes were too low by nearly a third: here they are corrected, so a famous flare can have a higher number than in the books. The mark tells the strength, not the size.',
  'sun.spots.label': 'Sunspots at this date',
  'sun.spots.reading': 'Reading the record…',
  'sun.spots.failed': 'The sunspot record cannot be read right now.',
  'sun.spots.count':
    'Record of {day}. Groups of spots on the side facing Earth: {count}.',
  'sun.spots.none': 'Record of {day}: no spot on the side facing Earth.',
  'sun.spots.noRecord':
    'Nobody recorded the spots on {day}, or that record is not in Galaxy.',
  'sun.spots.before': 'The daily records start on {day}.',
  'sun.spots.future': 'Nobody knows the spots of a day yet to come.',
  'sun.spots.unnamed': 'an unnumbered group',
  'sun.spots.largest':
    'The largest: {name}. The face of the Earth would fit in it {earths} times.',
  'sun.spots.face': 'See this side',
  'sun.spots.look': 'Go to the largest',
  'sun.spots.show': 'Visible light, with the measured spots',
  'sun.spots.days': 'Days to see',
  'sun.spots.day.largest': 'the largest ever recorded',
  'sun.spots.day.quebec': 'the storm that cut the power in Quebec',
  'sun.spots.day.halloween': 'the Halloween storms',
  'sun.spots.day.aurora2024': 'the auroras of May 2024',
  'sun.spots.day.none': 'a Sun without a spot',
  'sun.spots.note':
    'Position and area are measured, once a day, from Earth: the far side of the Sun was not seen. Each group is drawn as one round spot, because its shape is not in the record. In visible light the Sun is plain and darker at its edge; its orange tint is a display choice, it is white. Untick to get the artist’s image back.',
  // ── Position à cette date (2026-12-26) : l'écart mesuré, sorti du démarrage avec son bloc ──
  'position.error':
    'Mean measured gap to JPL Horizons: {distance} ({from}–{to})',
  'position.error.none': 'Gap to JPL Horizons not measured at this date',
  'position.error.published':
    'Mean gap to the positions of {article}: {distance} ({from} to {to})',
  'position.error.publishedOutside':
    'Orbit fitted to the positions of {article} ({from} to {to}): gap not measured at this date',
  'position.error.eclipses':
    'Placed by its eclipses ({article}): to within {distance} at that time',
  'position.error.eclipsesOutside':
    'Placed by its eclipses of November {from} ({article}); each year away from them adds about an eighth of a turn of uncertainty',
  'position.error.photos':
    'Placed on {photos} pictures {article} took on {day}: to within {distance} that day',
  'position.error.photosOutside':
    'Placed on {photos} pictures {article} took on {day}. Its place at any other date is not known: this one is only a possibility',
  'position.offset':
    'That is {times} times its diameter: at this date, the body is drawn away from its true place.',
  'position.yearBeforeEra': '{year} BC',
  // ── Reçues du dictionnaire du démarrage (GAL-PRODUCT-MATURITY-002) ──
  // Libellés et précisions de la provenance (la fiche ne les affiche qu'avec les faits), puis les
  // phrases des bâtiments 3D, des éclipses des pages statiques et deux unités.
  'stat.radius': 'Radius',
  'stat.meanDistanceSun': 'Mean distance (Sun)',
  'stat.meanDistanceFrom': 'Mean distance ({parent})',
  'stat.mass': 'Mass',
  'stat.gravity': 'Gravity',
  'stat.meanTemperature': 'Mean temperature',
  'stat.siderealRotation': 'Sidereal rotation',
  'stat.meanTemperature1Bar': 'Mean temperature at 1 bar',
  'stat.effectiveTemperature': 'Effective temperature',
  'stat.surfaceTemperature': 'Surface temperature',
  'stat.siderealRotationAt16': 'Sidereal rotation (latitude 16°)',
  'stat.synodicRotation': 'Synodic rotation',
  'stat.rotationPeriod': 'Rotation period',
  'stat.year': 'Year',
  'stat.orbit': 'Orbit',
  'stat.knownMoons': 'Known moons',
  'stat.axialTilt': 'Axial tilt',
  'stat.radius1Bar': 'Equatorial radius at 1 bar',
  'stat.gravity1Bar': 'Gravity at 1 bar',
  'stat.temperature1Bar': 'Temperature at 1 bar',
  'stat.temperature01Bar': 'Temperature at 0.1 bar',
  'stat.density1Bar': 'Density at 1 bar',
  'stat.surfacePressure': 'Surface pressure',
  'stat.surfaceDensity': 'Surface density',
  'stat.scaleHeight': 'Scale height',
  'stat.meanMolecularWeight': 'Mean molecular weight',
  'stat.winds': 'Winds',
  'stat.windBands': 'up to {below} below {lat}° latitude, {above} beyond',
  'stat.range': '{min} to {max}',
  'stat.temperature1BarGap':
    'the main table of the same catalogue gives {value}, {gap} K apart',
  'stat.launchDate': 'Launch date',
  'stat.launchVehicle': 'Launch vehicle',
  'stat.launchSite': 'Launch site',
  'stat.absoluteMagnitude': 'Absolute magnitude',
  'stat.eccentricity': 'Eccentricity',
  'stat.perihelion': 'Perihelion distance',
  'stat.firstObservation': 'First observation',
  'stat.unknown': 'No published value',
  'stat.unsourced': 'Not yet sourced',
  'stat.unknown.value': 'n/a',
  'fact.method.measured': 'measured value',
  'fact.method.derived': 'derived value',
  'fact.method.illustrative': 'illustrative value',
  'fact.asOf': 'as of {date}',
  'fact.methods.measured': 'Measured values',
  'fact.methods.derived': 'Derived values',
  'fact.methods.illustrative': 'Illustrative values',
  'fact.accessed': 'read {date}',
  'fact.kind.preprint': 'preprint',
  // ── Précisions de provenance (lot 35) ──
  // Ce que la source mesure exactement quand le libellé de la fiche est plus large, et la
  // raison d'une valeur non sourcée. Ces textes vivaient inlinés en QUATRE langues dans
  // `config/factSources.ts`, donc dans la clôture statique : 6 676 octets de source, 2 828
  // octets gzippés, payés par un visiteur qui n'en lit qu'un quart. Ici, chaque langue ne
  // voyage qu'avec son propre dictionnaire.
  'detail.equatorialRadius1Bar':
    'equatorial radius at the 1-bar pressure level',
  'detail.meanGravity1Bar': 'mean gravity at the 1-bar pressure level',
  'detail.equatorialGravity': 'gravity at the equator',
  'detail.hemisphereAverage':
    'average over the sunlit and dark hemispheres, which represents no region of the surface',
  'detail.temperature1Bar': 'mean temperature at the 1-bar pressure level',
  'detail.effectiveTemperature':
    'effective temperature, 5772 K, converted to °C',
  'detail.solarRotationAt16Degrees':
    'adopted period at 16° latitude: the Sun rotates faster at its equator than near its poles',
  'detail.obliquityToEcliptic': 'obliquity to the ecliptic',
  'detail.synchronousRotation':
    'synchronous rotation: equal to the orbital period',
  'detail.surfaceTemperature':
    'surface temperature as the source states it, not an average',
  'detail.massFromGM': 'mass = GM / G, with G from CODATA 2018',
  'detail.gravityFromGM': 'g = GM / R², for a sphere without rotation',
  'detail.radiusFromDiameter': 'half the published diameter',
  'detail.radiusFromVolumeDiameter':
    'half the published volume-equivalent diameter (the pre-impact value, assumed unchanged by the impact)',
  'detail.equatorialRadiusFromDiameter':
    'half the published equatorial diameter',
  'detail.volumetricRadiusFromDiameter':
    'half the published volume-equivalent diameter',
  'detail.radiusFromShapeModel':
    'radius of a sphere with the same volume as the published shape model',
  'detail.volumetricRadius': 'radius of a sphere of the same volume',
  'detail.radiusFromBrightness': 'estimated from its brightness',
  'detail.itokawaPublishedMass':
    'published mass quoted in the database notes; the database GM of 2.1e-9 km³/s² does not match it',
  'detail.gravityFromSystemMass':
    'g = G·M / R² with the system mass, for a sphere without rotation',
  'detail.massFromDensity':
    'mass = published density × volume of the published radius',
  'detail.gravityFromMass': 'g = G·M / R², for a sphere without rotation',
  'detail.systemMass': 'mass of the whole system, satellite included',
  'detail.faceNotTracked':
    'not known finely enough to say which face it shows years after the measurement: the one you see today is arbitrary',
  'detail.massFromMoonOrbit':
    'mass of the whole system, from the published distance and period of its moon (Kepler’s third law)',
  'detail.massWithoutMoon':
    'mass of the whole system divided by 1 + the ratio of the two masses (moon to main body)',
  'detail.obliquityFromPole':
    'angle between the published spin pole and the orbit normal',
  'detail.osculatingSemiMajorAxis':
    'osculating semi-major axis at the epoch of the elements',
  'detail.keplerPeriod':
    'Kepler’s third law applied to the osculating semi-major axis',
  'detail.partialLightcurve':
    'lightcurve period that the source flags as based on less than full coverage',
  'detail.confirmedSatellites':
    'number of confirmed satellites listed by the database',
  'detail.nssdcaFactsInBrief':
    'mass as listed in the catalogue’s “Facts in Brief” for this spacecraft',
  'detail.firstObservationUsed':
    'first observation used by the published orbit solution',
  'detail.osculatingEccentricity':
    'osculating eccentricity of the published orbit solution; above 1, the orbit is open and the object leaves the Solar System',
  'detail.absoluteMagnitudeH':
    'absolute magnitude H: the brightness the object would have 1 AU from both the Sun and the observer, at zero phase angle',
  'detail.perihelionFromElements':
    'q = a (1 − e), from the published osculating elements',
  'detail.afterDartImpact':
    'the period after the DART impact of 26 September 2022 (11 h 55 min before)',
  'detail.separationAfterDartImpact':
    'the mean distance between the two centres just after the DART impact (1.189 km before)',
  'detail.radiusFromTwoLobes':
    'radius of a ball with the same volume as its two lobes (212 and 234 m in diameter)',
  'detail.massSharedByVolume':
    'share of the mass measured for the pair, split by volume (same density assumed)',
  'detail.orbitRefitted':
    'orbit fitted by Galaxy to the positions the article publishes',
  'detail.siderealPeriodFromEphemeris':
    'computed from the positions the article publishes',
  'fact.notYetSourced':
    'Galaxy has not yet traced this value to a primary source (space agency, IAU, peer-reviewed article), so it is not shown.',
  // Le NOM d'une éclipse sans sa date : les pages statiques par langue en ont besoin
  // (`seo/eclipseLandingPage`), et le déduire du titre en coupant « of … » ne marchait
  // qu'en anglais.
  'eclipse.name.solar.total': 'Total solar eclipse',
  'eclipse.name.solar.annular': 'Annular solar eclipse',
  'eclipse.name.solar.partial': 'Partial solar eclipse',
  'eclipse.name.lunar.total': 'Total lunar eclipse',
  'eclipse.name.lunar.partial': 'Partial lunar eclipse',
  'eclipse.name.lunar.penumbral': 'Penumbral lunar eclipse',
  'surface.buildings.headline':
    '3D buildings: {count}. Height colour shows where it comes from. Roofs are drawn flat.',
  'surface.buildings.origin.measured': 'measured',
  'surface.buildings.origin.interpolated': 'interpolated',
  'surface.buildings.origin.derivedFromFloors': 'derived from floors',
  'surface.buildings.origin.unspecified': 'not specified',
  'surface.buildings.origin.absent': 'absent: flat slab',
  // Unites en toutes lettres : les pages statiques par corps les emploient depuis le lot 20,
  // ou elles etaient ecrites en dur en anglais.
  'unit.hours': 'hours',
  'unit.days': 'days',

  'search.group.dataset': 'Data layers',
  'search.group.place': 'Places',
  'search.group.mission': 'Missions',
  'search.group.instrument': 'Instruments',
  'search.group.discovery': 'Discoveries',
  'search.group.flyby': 'Flybys',
  'search.group.orbitInsertion': 'Orbit insertions',
  'search.group.perihelion': 'Perihelia',
  'search.group.perijove': 'Perijoves',
  'deep.card.designation': 'Designation',
  'deep.card.messier': 'Messier',
  'deep.card.constellation': 'Constellation',
  'deep.card.ra': 'Right ascension (J2000)',
  'deep.card.dec': 'Declination (J2000)',
  'deep.card.vmag': 'Visual magnitude',
  'deep.card.size': 'Apparent size',
  'deep.card.sizeCompare': 'Compared with the Moon',
  'deep.card.sizeMoons':
    'About {v} times the mean apparent diameter of the Moon (31.1 arcminutes) Angular comparison only: the catalogue gives no distance, so no physical size is shown.',
  'deep.card.unknown': 'not published',
  'deep.card.source':
    'OpenNGC, read on {date}, licence {license}. Only the direction of the object is placed on the sky: the catalogue gives no usable distance, so none is drawn or shown.',
  'deep.card.opened': 'Deep-sky object {name}',
  'deep.unit.arcmin': '{v} arcminutes',
  'deep.search.label': 'Find a deep-sky object',
  'deep.search.placeholder': 'M 31, NGC 224, Andromeda',
  'deep.type.G': 'External galaxy',
  'deep.type.OCl': 'Open cluster',
  'deep.type.ClN': 'Cluster with nebulosity',
  'deep.type.GCl': 'Globular cluster',
  'deep.type.Neb': 'Nebula',
  'deep.type.HII': 'HII region',
  'deep.type.PN': 'Planetary nebula',
  'deep.type.RfN': 'Reflection nebula',
  'deep.type.SNR': 'Supernova remnant',
  'nb.card.kind': 'Star near the Sun',
  'nb.card.members': 'Stars in this system',
  'nb.card.distance': 'Distance from the Sun',
  'nb.card.distanceValue': '{ly} light-years',
  'nb.card.distanceError': '{ly} ± {err} light-years',
  'nb.card.au': 'In astronomical units',
  'nb.card.auValue': '{au} AU',
  'nb.card.scale': 'If Earth were 1 cm from the Sun',
  'nb.card.scaleValue': '{km} km away',
  'nb.card.light': 'Its light takes',
  'nb.card.lightValue': '{years} years to reach us',
  'nb.card.motion': 'Proper motion',
  'nb.card.motionValue': '{v} arcseconds per year',
  'nb.card.rv': 'Radial velocity',
  'nb.card.rvApproaching': '{v} km/s, approaching',
  'nb.card.rvReceding': '{v} km/s, receding',
  'nb.card.spectral': 'Spectral type',
  'nb.card.vmag': 'Visual magnitude',
  'nb.card.unknown': 'not published',
  'nb.card.origin.gaia': 'Distance and motion: Gaia DR3, source {id}.',
  'nb.card.origin.hyg':
    'Distance and motion: HYG v4.4 (Hipparcos and Gliese); no uncertainty is published.',
  'nb.card.hint':
    'The marker shows the real direction of the star. The star itself is not drawn at its distance: the scene stops at the Solar System.',
  'nb.card.source':
    'Source: HYG v4.4 ({license}). Positions are those of J2000.0; the marker follows the proper motion to the date of the scene.',
  'nb.card.opened': 'Nearby star {name}',
  'nb.unit.ly': 'ly',
  'nb.search.label': 'Find a nearby star',
  'nb.search.placeholder': 'Proxima, Sirius, Barnard',
  'st.title': 'Solar neighbourhood in 3D',
  'ladder.label': 'Scales of the Universe',
  'ladder.neighbourhood': 'Solar neighbourhood (5 pc)',
  'ladder.reading.neighbourhood':
    'Shown here: {radius} around the Sun. Light takes {years} years to cross that radius: a propagation time, not a journey. About {ratio} times the radius of the outermost planet’s orbit.',
  'ladder.reading':
    'Radius shown: {radius}. Light takes {years} years to cross it: a propagation time, not a journey. {ratio} times the radius of the previous scale.',
  'ladder.continue': 'Continue: nearby deep space',
  'sx.branch':
    'A side branch of the scales: one planetary system, drawn at its own scale.',
  'st.back': 'Back to the Solar System',
  'st.reset': 'Reset the view',
  'st.open': 'See in the solar neighbourhood',
  'st.scale':
    '1 unit = 1 parsec = 3.26 light-years. One circle per parsec around the Sun, in the galactic plane.',
  'st.ring': '{pc} pc · {ly} ly',
  'st.sun': 'Sun',
  'st.centre': 'Galactic centre (direction)',
  'st.symbolic':
    'Points are symbols of a constant size: the real size of a star is not drawn. The colour follows the spectral type.',
  'st.frame':
    'Galactic frame: x toward the galactic centre, z toward the north galactic pole. Positions are those of the scene date, moved in a straight line from the J2000 catalogue values.',
  'st.help':
    'Drag to rotate, scroll or pinch to zoom, right-drag or two fingers to move. Keyboard: arrow keys rotate, plus and minus zoom, Home resets, Escape goes back.',
  'st.list': 'Stars of the neighbourhood',
  'st.listItem': '{name}, {ly} light-years',
  'st.selected': 'Selected star',
  'st.noSelection': 'Select a star to see its distance and its position.',
  'st.distSun': 'Distance from the Sun (published)',
  'st.distAtDate': 'Distance from the Sun at this date',
  'st.position': 'Position (x, y, z)',
  'st.positionValue': '{x}, {y}, {z} pc',
  'st.timeLabel': 'Years from the scene date',
  'st.timeNow': 'The scene date',
  'st.timeValue': '{years} years, year {year}',
  'st.timeLimit':
    'Straight-line motion, limited to 10,000 years either side of J2000: beyond that the approximation is not defensible.',
  'st.noRadial':
    'No radial velocity is published for this star: its motion toward or away from the Sun is not included.',
  'st.opened': 'Solar neighbourhood in 3D. {n} star systems around the Sun.',
  'st.closed': 'Back to the Solar System.',
  'st.selectedAnnounce': '{name}, {ly} light-years from the Sun.',
  'st.unavailable':
    'The 3D view is not available: the graphics context is not responding.',
  'st.unknownStar':
    'The link names a star that is not among the nearby stars. The view is open with no star selected.',
  'st.dataUnavailable':
    'The 3D view is not available: the file of nearby stars could not be read.',
  'st.fieldAu': 'Field width at the Sun: {au} AU',
  'st.fieldLy': 'Field width at the Sun: {ly} ly ({pc} pc)',
  'st.ringAu': '{au} AU',
  'st.stageAu':
    'Inside the Solar System: the unit is the astronomical unit (AU), the mean Earth–Sun distance, {km} million km. Orange circles: 1, 10, 100… AU, in the plane of the planets.',
  'st.stageLy':
    'Between the stars: the unit is the light-year (1 parsec = {ly} light-years = {au} AU). Blue circles: one per parsec, in the galactic plane.',
  'st.stageNote':
    'A change of scale, not a journey: the Sun stays at the centre and only the field widens, in a single galactic frame. No speed is implied.',
  'st.skip': 'Skip the transition',
  'sv.visit.start': 'Guided visit',
  'sv.visit.region': 'Guided visit of the Sun’s neighbours',
  'sv.visit.progress': 'Stop {n} of {total}',
  'sv.visit.prev': 'Previous stop',
  'sv.visit.next': 'Next stop',
  'sv.visit.finish': 'Finish the visit',
  'sv.visit.leave': 'Leave the visit and explore freely',
  'sv.visit.resume': 'Resume the visit (stop {n} of {total})',
  'sv.visit.end': 'End the visit',
  'sv.visit.paused':
    'The visit is paused. The stars, the time slider and the camera are yours.',
  'sv.visit.data': 'This star in the data',
  'sv.visit.fact.pm': 'Proper motion',
  'sv.visit.fact.pmValue': '{pm} mas/yr',
  'sv.visit.fact.rv': 'Radial velocity',
  'sv.visit.fact.rvValue': '{rv} km/s',
  'sv.visit.fact.planets': 'Planets listed by the archive',
  'sv.visit.fact.none': 'none',
  'sv.visit.reading': 'How to read this stop',
  'sv.visit.reading.measured':
    'Measured: position, proper motion, radial velocity and spectral type (Gaia DR3, or HYG where Gaia is unsure).',
  'sv.visit.reading.catalogued':
    'Catalogued: the planets of the NASA Exoplanet Archive (snapshot of {date}), with the status the archive gives them.',
  'sv.visit.reading.calculated':
    'Calculated: the position at another year, from a straight-line motion. It is not a measurement.',
  'sv.visit.reading.illustrative':
    'Illustrative: the dots are symbols. No planet, texture or surface is drawn.',
  'sv.visit.reading.unknown':
    'Unknown here: the radius, mass and age of these stars are not in this view’s data.',
  'sv.visit.approaching': 'is approaching the Sun',
  'sv.visit.receding': 'is moving away from the Sun',
  'sv.visit.unknown':
    'That guided visit does not exist: the view opens without it.',
  'sv.visit.opened': 'Guided visit started. Stop {n} of {total}: {title}.',
  'sv.visit.stop': 'Stop {n} of {total}: {title}.',
  'sv.visit.left': 'Visit paused. You can explore freely.',
  'sv.visit.finished': 'Visit finished. You can keep exploring.',
  'sv.visit.noArchive':
    'The exoplanet archive could not be read: planet counts are not shown.',
  'sv.visit.archive.none':
    'The NASA Exoplanet Archive lists no planet for this star.',
  'sv.visit.archive.one':
    'The NASA Exoplanet Archive lists {n} planet for this star, with the status the archive gives it.',
  'sv.visit.archive.many':
    'The NASA Exoplanet Archive lists {n} planets for this star, with the status the archive gives them.',
  'sv.visit.archive.loading':
    'The planet count from the NASA Exoplanet Archive is still loading.',
  'sv.visit.archive.unavailable':
    'The NASA Exoplanet Archive could not be read: no planet count is given here, and a missing count does not mean zero planets.',
  'st.transitionStart':
    'Changing scale: from the Solar System, in astronomical units, to the neighbourhood, in light-years.',
  'exo.card.unknown': 'not published',
  'exo.card.period': 'Orbital period',
  'exo.card.viewPlanet': 'View {name} in its system',
  'lab.follow': 'Continue with a guided tour',
  'exo.card.radius': 'Radius',
  'exo.card.axis': 'Semi-major axis',
  'exo.card.year': 'Discovered',
  'exo.card.method': 'Method',
  'exo.card.planets.one': '{count} known planet',
  'exo.card.planets.other': '{count} known planets',
  'exo.card.distance': '{ly} light-years away',
  'exo.card.distanceUnknown': 'Distance not published',
  'exo.card.source':
    'NASA Exoplanet Archive, read on {date}. The planets are not drawn: only their host star is placed on the sky. For a planet found by radial velocity, the radius is usually calculated by the archive from the mass, not measured.',
  'exo.card.opened': 'System {name}, {count} known planets',
  'exo.unit.days': '{v} days',
  'exo.unit.earthRadii': '{v} Earth radii',
  'exo.unit.au': '{v} AU',
  'exo.search.label': 'Find a planetary system',
  'exo.search.placeholder': 'Host star name',
  'exo.method.transit': 'Transit',
  'exo.method.radialVelocity': 'Radial velocity',
  'exo.method.imaging': 'Direct imaging',
  'exo.method.microlensing': 'Microlensing',
  'exo.method.transitTiming': 'Transit timing variations',
  'exo.method.eclipseTiming': 'Eclipse timing variations',
  'exo.method.orbitalBrightness': 'Orbital brightness modulation',
  'exo.method.pulsarTiming': 'Pulsar timing',
  'exo.method.pulsationTiming': 'Pulsation timing variations',
  'exo.method.astrometry': 'Astrometry',
  'exo.method.diskKinematics': 'Disk kinematics',
  'search.group.contact': 'Contacts',
  'search.missionPage': 'mission page',
  'search.group.tour': 'Guided tours',
  'search.group.lab': 'Lab experiments',
  'search.group.view': 'Views',
  'search.detail.tour': 'guided tour',
  'search.detail.lab': 'lab experiment',
  'search.detail.view': 'view',
  'search.view.neighbourhood': 'Solar neighbourhood',
  'search.view.neighbourhood.words':
    'nearby stars exoplanets systems stellar neighbours',
  'surface.compare.slider': 'Before and after curtain',
  'surface.compare.valuetext':
    '{before} left of the line, {after} right of it, line at {percent} % of the width',
  // LE BLOC « DÉCOUVERTE » (lot 44, ligne 22.10). Aucune phrase ne genre le corps : « this body »
  // et non un pronom, parce que la Lune, Titan et Pluton n'ont pas le même genre en français.
  'bi.discovery.according': '{source}, read on {date}',
  'bi.discovery.prehistoric': 'Since prehistoric times',
  'bi.discovery.ancient': 'Since ancient times',
  'bi.discovery.ancientObservations':
    'Ancient observations going back more than two thousand years',
  'bi.discovery.predictedReturn': 'Predicted return, observed on {date}',
  'bi.discovery.notYetKnown':
    'At the date of the scene, this body was not yet known.',
  'bi.discovery.known':
    'At the date of the scene, this body was already known.',
  'bi.discovery.onTheDay': 'The date of the scene is the day of its discovery.',
  'bi.discovery.withinYear':
    'The date of the scene falls in the year of its discovery, and the source does not give the day.',
  'bi.discovery.withinDates':
    'The date of the scene falls between the published dates: the answer depends on the source.',
  'bi.discovery.moonsKnown':
    'Moons already seen at this date: {count} of the {total} the JPL lists today',
  'bi.discovery.moonsKnownRange':
    'Moons already seen at this date: between {min} and {max} of the {total} the JPL lists today',
  'bi.discovery.moonsKnownOne':
    'Moons already seen at this date: {count} of the only one the JPL lists today',
  'bi.discovery.moonsKnownRangeOne':
    'Moons already seen at this date: between {min} and {max} of the only one the JPL lists today',
  'bi.discovery.moonsNext': 'Next discovery: {year} ({names})',
  'bi.discovery.moonsMore': '{names} and {count} more',
  'bi.discovery.moonsNote':
    'This count only includes the moons the JPL table lists today, read on {date}: a moon announced then refuted is not in it, so this is not what was believed at the time.',
  'bi.discovery.moonsNoteSbdb':
    'This count only includes the satellites the JPL Small-Body Database confirms today, read on {date}: a satellite announced then refuted is not in it, so this is not what was believed at the time.',
  'bi.discovery.moonsUnconfirmed':
    'Not counted, because the database lists them as unconfirmed: {names}.',
  'bi.discovery.names':
    'Surface names the IAU had made official at this date: {count} of {total}',
  'bi.discovery.namesRange':
    'Surface names the IAU had made official at this date: between {min} and {max} of {total}',
  'bi.discovery.lettered':
    'Lettered designations such as “Copernicus A” made official at this date: {count} of {total}',
  'bi.discovery.letteredRange':
    'Lettered designations such as “Copernicus A” made official at this date: between {min} and {max} of {total}',
  'bi.discovery.namesNext': 'Next adoption: {date}, {count} more',
  'bi.discovery.namesNote':
    'Adoption dates from the IAU Gazetteer of Planetary Nomenclature, read on {date}: the date a name became official, not the date the feature was first seen or named.',
  'bi.discovery.refutedThatYear':
    'In {year}, the year of the scene, {who} reports a possible satellite of this body; the source does not give the day.',
  'bi.discovery.refutedReported':
    'At this date, a possible satellite of this body had already been reported: from {year} by {who}, then several more times by other observers, including {others}.',
  'bi.discovery.refutedSearched':
    'A survey submitted on {date} found none, down to about {radius} in radius.',
  'bi.atmosphere.label': 'Measured profile (Galileo probe)',
  'bi.atmosphere.labelNone': 'Measured atmospheric profile',
  'bi.atmosphere.labelTitan': 'Measured profile (Huygens probe)',
  'bi.atmosphere.altitudeSurface': 'Above the ground',
  'bi.atmosphere.ground': 'Ground',
  'bi.atmosphere.localTitan':
    'A single place on Titan, latitude {min}° to {max}°, descended on {date}. The last row is the first reading at ground level; the readings that followed range from {low} to {high} K.',
  'bi.atmosphere.site': 'Latitude read from: {title}, DOI {doi}.',
  'bi.atmosphere.altitude': 'Above 1 bar',
  'bi.atmosphere.pressure': 'Pressure',
  'bi.atmosphere.temperature': 'Temperature',
  'bi.atmosphere.local':
    'One point of the globe, latitude {min}° to {max}°, entered on {date}. The team’s article places it near the edge of a 5-µm hot spot in the north equatorial belt.',
  'bi.atmosphere.adjusted':
    'From {altitude} down, the team fitted the dry adiabat to the data: those rows are not measured points.',
  'bi.atmosphere.citation':
    '{authors} ({year}), {title}, NASA Planetary Data System, DOI {doi}. {reference} Read on {date}.',
  'bi.atmosphere.absent':
    'No temperature and pressure profile of the lower atmosphere is published as data in the NASA Planetary Data System for this planet: {count} collections read on {date}, none of them one.',
  // Missions déclarées sur un corps (voir core/missions.ts et config/missions.ts). Le choix des
  // mots est l'honnêteté de ce bloc : le PDS déclare des CIBLES, ce qui n'est pas un relevé
  // d'observations, et son `start_date` est le début du PROJET et non un lancement (Voyager y
  // commence en 1972, cinq ans avant le décollage de Voyager 1).
  'bi.missions.countAtDate': '{count}, of which {active} at this date',
  'bi.missions.countAllAtDate': '{count}, all at this date',
  'bi.missions.none':
    'No mission in this archive declares this body as a target.',
  'bi.missions.span': '{from} to {to}',
  'bi.missions.spanUndeclared': 'dates not declared',
  'bi.missions.spanEndOnly': 'until {to}, start not declared',
  'bi.missions.spanOpen': 'from {from}, end not declared',
  'bi.missions.atDate': 'had begun at the date of the scene',
  'bi.missions.note':
    'What the PDS archive declares for each mission: the interval of its data and the bodies it takes as targets, read on {date}. A declared target is not a record of observation, and the start is the start of the project, not the launch.',
  // LE BLOC « INSTRUMENTS » D'UNE SONDE (lot 42). « Investigations » et non « phases » : mesuré
  // le 2026-09-30, la SECONDE investigation de Voyager 2 est la campagne d'observation de la
  // collision de Shoemaker-Levy 9 sur Jupiter, qui n'est pas une phase de Voyager 2.
  'bi.instruments.investigations': 'Investigations it appears in',
  'bi.instruments.hostEmpty': '(no instrument declared)',
  // NE NOMME NI NE GENRE RIEN, et c'est voulu : « this mission » serait faux pour le JWST, qui est
  // un observatoire, et un pronom français forcerait un genre que les deux sondes concernées ne
  // partagent pas (« la sonde » Parker, « le télescope » Webb). La phrase dit ce qui est MESURÉ.
  'bi.instruments.absent':
    'The PDS archive declares no investigation here, and therefore no instrument.',
  'bi.instruments.absentNote': 'Read in the PDS archive on {date}.',
  'bi.instruments.pageNote':
    'Instrument names: {publisher}, page read on {date}. The PDS archive does not hold this spacecraft. To read:',
  'bi.instruments.note':
    'What the PDS archive declares this spacecraft carries, read on {date}. Each name is the one the archive publishes, and the identifier below it is its citation.',
  'place.marker.hint':
    'View turned toward this place. Move closer to see names on the surface.',
  'place.marker.announce':
    '{place}, {body}: the view is turned toward this place. Move closer to see names on the surface.',
  'bi.places.count':
    '{observed} observed of {evaluated} evaluated in the published ODE dataset.',
  'bi.places.countNamed': '{named} named in the IAU catalogue.',
  'bi.places.search': 'Named formation',
  'bi.places.hint':
    'Type the name of a formation to see which orbiters imaged it.',
  'bi.places.unknown': 'No formation of this body has that name.',
  'bi.places.none':
    'No footprint published by the Orbital Data Explorer touches this formation.',
  'bi.places.notEvaluated':
    'This formation was not evaluated in the ODE dataset currently published.',
  'bi.places.unavailable':
    'The observations of this formation could not be loaded.',
  'bi.places.observations': 'Observations: {count}, {span}',
  'bi.places.observationsUndated': 'Observations: {count}, dates not published',
  'bi.places.firstLabel': 'First observation (PDS label)',
  'bi.places.announce': '{name}, instruments: {count}',
  'bi.places.uncovered':
    'Footprints of individual observations were found, in NASA’s Orbital Data Explorer, only for these bodies: {bodies}. No public footprint service was found for this body.',
  'bi.cities.label': '3D cities',
  'bi.cities.hint':
    'Cities whose buildings are drawn in 3D when you come close. Pick one to fly down to it.',
  'bi.cities.go': 'Fly down to {city}',
  'bi.cities.diving': 'Flying down to {city}',
  'bi.notable.label': 'Notable places',
  'bi.notable.hint':
    'Places named by the IAU that are worth the trip. Choose one to fly down; the note says why, and where it comes from.',
  'bi.notable.go': 'Fly to {place}',
  'bi.notable.diving': 'Flying to {place}',
  'bi.notable.sources': 'Sources',
  'bi.notable.iau': 'IAU record',
  'bi.cities.night':
    'It is night here at the date shown: the ground is lit by the glow of the city alone.',
  'bi.notable.night':
    'It is night here at the date shown, so the ground stays dark.',
  'bi.notable.morning': 'Go to the next morning here',
  'bi.notable.polar':
    'At this season the Sun barely rises here, so the ground stays dark.',
  'bi.landing.label': 'Landing sites',
  'bi.walk.show': 'See the astronauts’ steps',
  'bi.walk.state':
    '{people}, {day}. Each line joins the places where one of them stood, found on the photos, the films and the words of the mission. Go back to that day and speed up the clock: they walk.',
  'bi.walk.drove':
    'The green line is the road of their car; when they ride in it, their own line stops.',
  'bi.walk.untimed': 'The times of {people} that day are not published.',
  'bi.walk.before': 'On this date, nobody has walked here yet.',
  'bi.route.show': 'See its route',
  'bi.route.state':
    'On {day}: {distance} travelled in {sols} Martian days. Route:',
  'bi.route.partial':
    'Its last published position; it drove farther afterwards.',
  'bi.route.before': 'On this date, {rover} has not reached Mars yet.',
  'bi.landing.hint':
    'Where spacecraft came down, in date order. Pick one to fly to it. The craft itself is not drawn.',
  'bi.landing.image':
    'Here the ground image goes down to {metres} m per pixel. The source banner gives its date, which is not the landing date.',
  'bi.landing.noImage':
    'No fine image at this exact point: you are looking at the general map of this world.',
  'bi.impact.label': 'Impact points',
  'bi.impact.hint':
    'What fell on the Moon, where it has since been located: rocket stages crashed on purpose, probes at the end of their mission, landings that failed. LRO photographed their marks, except LCROSS, which fell into a shadow no camera can see into. In date order.',
  'bi.impact.image':
    'Here the ground image goes down to {metres} m per pixel. The source banner gives its date, which is not the date of the impact.',
  'bi.impact.hintOther':
    'What came down on this world, in date order. The craft itself is not drawn.',
  'bi.landing.within':
    'The source places it to within {km} km: the craft is somewhere in that circle.',
  'bi.landing.noMargin':
    'The source gives no margin of error for this position.',
  'bi.landing.position': 'Position',
  'bi.cities.name.lyon-bdtopo': 'Lyon',
  'bi.cities.name.marseille-bdtopo': 'Marseille',
  'bi.cities.name.toulouse-bdtopo': 'Toulouse',
  'bi.cities.name.nice-bdtopo': 'Nice',
  'bi.cities.name.bordeaux-bdtopo': 'Bordeaux',
  'bi.cities.name.lille-bdtopo': 'Lille',
  'bi.cities.name.nantes-bdtopo': 'Nantes',
  'bi.cities.name.strasbourg-bdtopo': 'Strasbourg',
  'bi.cities.name.montpellier-bdtopo': 'Montpellier',
  'bi.cities.name.rennes-bdtopo': 'Rennes',
  'bi.cities.name.grenoble-bdtopo': 'Grenoble',
  'bi.cities.name.toulon-bdtopo': 'Toulon',
  'bi.cities.name.dijon-bdtopo': 'Dijon',
  'bi.cities.name.angers-bdtopo': 'Angers',
  'bi.cities.name.reims-bdtopo': 'Reims',
  'bi.cities.name.nimes-bdtopo': 'Nîmes',
  'bi.cities.name.saintetienne-bdtopo': 'Saint-Étienne',
  'bi.cities.name.newyork-opendata': 'New York',
  'bi.cities.name.london-overture': 'London',
  'bi.cities.name.amsterdam-3dbag': 'Amsterdam',
  'bi.cities.name.rotterdam-3dbag': 'Rotterdam',
  'bi.cities.name.denhaag-3dbag': 'The Hague',
  'bi.cities.name.utrecht-3dbag': 'Utrecht',
  'bi.cities.name.eindhoven-3dbag': 'Eindhoven',
  'bi.cities.name.chicago-overture': 'Chicago',
  'bi.cities.name.singapore-overture': 'Singapore',
  'bi.cities.name.sydney-overture': 'Sydney',
  'bi.cities.name.tokyo-plateau': 'Tokyo',
  'bi.cities.name.osaka-plateau': 'Osaka',
  'bi.cities.name.kyoto-plateau': 'Kyoto',
  'bi.cities.name.vienna-fmzk': 'Vienna',
  'bi.cities.name.munich-lod2': 'Munich',
  'bi.cities.name.cologne-lod2': 'Cologne',
  'bi.cities.name.sanfrancisco-datasf': 'San Francisco',
  'bi.cities.name.boston-bpda': 'Boston',
  'bi.cities.name.toronto-massing': 'Toronto',
  'bi.cities.name.buenosaires-tejido': 'Buenos Aires',
  'bi.cities.name.melbourne-footprints': 'Melbourne',
  'bi.cities.name.losangeles-overture': 'Los Angeles',
  'bi.cities.name.miami-overture': 'Miami',
  'bi.cities.name.seattle-overture': 'Seattle',
  'bi.cities.name.lasvegas-overture': 'Las Vegas',
  'bi.cities.name.saopaulo-overture': 'São Paulo',
  'bi.cities.name.warsaw-overture': 'Warsaw',
  'bi.cities.name.stockholm-overture': 'Stockholm',
  'bi.cities.name.prague-overture': 'Prague',
  'bi.cities.name.oslo-overture': 'Oslo',
  'bi.cities.name.paris-bdtopo': 'Paris',
  'bi.cities.name.berlin-lod2': 'Berlin',
  'bi.cities.name.nairobi-overture': 'Nairobi',
  'bi.places.note':
    'Footprints read in NASA’s Orbital Data Explorer (PDS Geosciences Node), products created up to {date}. A product whose footprint also covers the antipode of the formation, such as a global map, is not counted.',
  'inspect.title': 'Weather at a point',
  'inspect.hint.pick':
    'Click or tap the globe, or enter coordinates, to read the layers that are on.',
  'inspect.hint.noLayers':
    'No inspectable layer is on. Turn on a model layer (temperature, pressure, humidity, rain, clouds or wind) in the weather panel. The inspector never turns one on for you.',
  'inspect.hint.images':
    'Satellite and NASA GIBS layers are images: they are not read here.',
  'inspect.lat': 'Latitude',
  'inspect.lon': 'Longitude',
  'inspect.go': 'Read this point',
  'inspect.center': 'Use the center of the view',
  'inspect.offGlobe': 'The center of the view is not on the globe.',
  'inspect.badCoords':
    'Enter a latitude from −90 to 90 and a longitude from −180 to 180.',
  'inspect.details': 'Source and date',
  'inspect.expand': 'Show the full card',
  'inspect.collapse': 'Show less',
  'inspect.about': 'About these values',
  'inspect.summary': 'Readings at this point',
  'inspect.caveat':
    'Values are interpolated from a model grid. They are not a measurement at this exact spot.',
  'inspect.selected': 'Point selected: {lat}, {lon}.',
  'inspect.var.temperature': 'Temperature (2 m)',
  'inspect.var.pressure': 'Sea-level pressure',
  'inspect.var.humidity': 'Relative humidity',
  'inspect.var.precipitation': 'Precipitation',
  'inspect.var.cloudCover': 'Cloud cover (model)',
  'inspect.var.wind': 'Wind (10 m)',
  'inspect.msg.missing': 'No value in the model at this point.',
  'inspect.msg.outOfCoverage': 'Outside the coverage of the grid.',
  'inspect.msg.stale':
    'Out of date: the loaded grid is for another time, so no value is shown.',
  'inspect.msg.staleError':
    'The update failed. The loaded grid is for another time, so no value is shown.',
  'inspect.msg.updating': 'Updating for the new date…',
  'inspect.msg.outOfRange': 'This date is outside the range of the model.',
  'inspect.msg.error': 'The data could not be loaded.',
  'inspect.msg.loading': 'Loading…',
  'inspect.wind.calm': 'Calm: no meaningful direction',
  'inspect.wind.from': 'Coming from: {dir} · {deg}°',
  'inspect.dir.N': 'N',
  'inspect.dir.NE': 'NE',
  'inspect.dir.E': 'E',
  'inspect.dir.SE': 'SE',
  'inspect.dir.S': 'S',
  'inspect.dir.SW': 'SW',
  'inspect.dir.W': 'W',
  'inspect.dir.NW': 'NW',
  'inspect.precip.rate': 'Instantaneous rate (GFS)',
  'inspect.precip.accumulation': 'Accumulated over the previous hour',
  'inspect.precip.none': 'No precipitation',
  'inspect.meta.source': 'Source',
  'inspect.meta.nature': 'Nature',
  'inspect.meta.effective': 'Valid for',
  'inspect.meta.requested': 'Requested hour',
  'inspect.meta.offset': '{h} h from the requested hour',
  'inspect.meta.grid': 'Grid',
  'inspect.meta.gridValue': '{step}° grid, interpolated',
  'craft.approach': 'Approach in the scene',
  'craft.approachNeedsExplo':
    'Approaching in the scene needs Explo mode (true distances).',
  'craft.presence.shown':
    '{name}: model placed at the real position. Enlarged size and illustrative orientation, not measurements.',
  'craft.presence.loading': 'Loading the model of {name}…',
  'craft.presence.failed':
    'The model of {name} could not be loaded: only its marker is shown.',
  'craft.presence.unavailable':
    '{name} has no position at this date: no model is shown.',
  'craft.presence.hidden': 'Model of {name} hidden: only its marker is shown.',
  'craft.presence.pending':
    '{name}: a 3D model is available but too small to see from here.',
  'craft.presence.retry': 'Try again',
  'craft.presence.suspended':
    '{name}: the 3D model only exists at true scale. Switch to Exploration mode to see it.',
  'craft.presence.goExplo': 'Switch to Exploration',
  'craft.presence.noModel':
    '{name}: real position, marker only. Galaxy has no reliable 3D model of it, so none is drawn.',
  'craft.presence.hide': 'Hide the model',
  'craft.presence.show': 'Show the model',
  'craft.presence.fill': 'Reading light (not physical)',
  'craft.presence.leave': 'Back to the overview',
  'webxr.menu.title': 'Destinations',
  'webxr.menu.hint': 'Aim, then trigger or pinch · Close: left grip',
  'webxr.tour.next': 'Left trigger: next · Left grip: close the tour',
  'webxr.tour.wait': 'Wait for the tour to continue',
  'webxr.tour.craftSkipped': 'Craft approach and inspection: not in VR.',
  'webxr.tour.viewSkipped': 'Requested viewpoint: not reproduced in VR.',
  'webxr.tour.diveSkipped': 'Dive to a place: not shown in VR.',
  'webxr.tour.placeSkipped': 'Object not reachable in VR: you stay here.',
  'webxr.tour.more': 'Left trigger: more · Left grip: close the tour',
  'craft.presence.announceShown': 'Model of {name} shown in the scene',
  'craft.button': 'Inspect in 3D',
  'craft.issButton': 'Inspect the ISS in 3D',
  'craft.hubbleButton': 'Inspect Hubble in 3D',
  'craft.aquaButton': 'Inspect the Aqua satellite in 3D',
  'craft.terraButton': 'Inspect the Terra satellite in 3D',
  'craft.noModel':
    'No reliable 3D model of this probe is available here: nothing is drawn rather than an invented shape.',
  'craft.title': '{name}: 3D inspection',
  'craft.close': 'Close the inspection',
  'craft.reset': 'Reset the view',
  'craft.loading': 'Loading the 3D model…',
  'craft.failed': 'The 3D model could not be loaded. The scene is unchanged.',
  'craft.unavailable':
    'The 3D inspection is not available: the graphics context is not responding.',
  'craft.help':
    'Drag or use the arrow keys to turn the model. Scroll, pinch, or use + and - to zoom. Home resets the view, Escape closes it.',
  'craft.scale':
    'Presentation scale: the craft is shown enlarged here so it can be inspected. In the astronomical scene it is also shown at a fixed enlarged size, at its real position; neither size is its real size.',
  'craft.fidelity':
    'Representative model from NASA’s 3D Resources collection. Its proportions and details are those of the file: this project has not checked them against engineering drawings.',
  'craft.rights':
    'NASA states that content used to render 3D models is generally not subject to copyright in the United States (NASA Images and Media Usage Guidelines, read on 2026-11-23). No endorsement by NASA is implied.',
  'craft.parts': 'Parts named in the file',
  'craft.partsNone':
    'This model is a single block: its file does not name separate parts.',
  'craft.instruments': 'Instruments declared in the PDS archive',
  'craft.instrumentsNoteFrom':
    'Source of the list: {publisher}. The 3D model does not say where each instrument sits.',
  'craft.instrumentsNote':
    'The list comes from the PDS context registry, not from the 3D model: the model does not say where each instrument sits.',
  'craft.provenance': 'Provenance',
  'craft.source': 'Source file',
  'craft.credit': 'Credit: {credit}',
  'craft.file': '{kb} KB, {tris} triangles, SHA-256 {hash}…',
  'craft.derived':
    'Served file derived from the NASA file (SHA-256 {hash}…): {count} texture references that NASA does not publish were removed. Nothing was added or invented.',
  'craft.omitted':
    'Presentation: {count} pieces of the NASA file, floating apart from the craft ({tris} triangles), are not shown. The served file itself is unchanged.',
  'craft.dimensionsNote':
    'Documented dimensions, read from the source named: not measured on the model, which is shown at a different, enlarged scale.',
  'craft.dimension': '{label}: {value} m, source:',
  'craft.opened': 'Inspecting {name} in 3D.',
  'craft.closed': 'Back to the previous view.',
  'craft.partOn': '{part} highlighted.',
  'craft.partOff': 'Highlight removed.',
  'sat.kind': 'Object in orbit',
  'sat.group.stations': 'Group: space stations',
  'sat.group.visual': 'Group: brightest objects',
  'sat.unknown': 'not published',
  'sat.norad': 'NORAD catalogue number',
  'sat.designator': 'International designator (COSPAR)',
  'sat.period': 'Orbital period',
  'sat.minutes': '{n} min',
  'sat.altitudes': 'Altitude, perigee to apogee',
  'sat.altitudesValue': '{perigee} to {apogee} km',
  'sat.inclination': 'Inclination',
  'sat.eccentricity': 'Eccentricity',
  'sat.epoch': 'Epoch of the elements',
  'sat.validity': 'Elements valid',
  'sat.validityValue': 'from {from} to {to}',
  'sat.altitude': 'Altitude now (SGP4)',
  'sat.km': '{n} km',
  'sat.speed': 'Speed now (SGP4)',
  'sat.kmPerS': '{n} km/s',
  'sat.over': 'Over (SGP4)',
  'sat.outside':
    'At the date of the scene these elements are out of validity: the object is not drawn rather than drawn in the wrong place.',
  'sat.model.iss':
    'The ISS has a 3D model (NASA 3D Resources). Inspect it, or approach it in the scene: it is shown at a fixed enlarged size, at its computed position.',
  'sat.model.hubble':
    'The Hubble Space Telescope has a 3D model (NASA 3D Resources). Inspect it, or approach it in the scene: it is shown at a fixed enlarged size, at its computed position.',
  'sat.model.aqua':
    'The Aqua satellite (NASA Earth Observing System) has a 3D model (NASA 3D Resources). Inspect it, or approach it in the scene: it is shown at a fixed enlarged size, at its computed position.',
  'sat.model.terra':
    'The Terra satellite (NASA Earth Observing System) has a 3D model (NASA 3D Resources). Inspect it, or approach it in the scene: it is shown at a fixed enlarged size, at its computed position.',
  'sat.model.none':
    'No 3D model for this object: it stays a point rather than an invented shape.',
  'sat.source':
    'Elements from CelesTrak (18th Space Defense Squadron), read on {date} UTC by the Galaxy data service and propagated with SGP4. The error grows by a few kilometres per day around the epoch. Altitude, speed and position are computed, not measured.',
  'sat.opened': '{name}: satellite card opened.',
  'sat.search.label': 'Find a satellite',
  'sat.search.placeholder': 'Type a name, e.g. ISS',
  'sat.follow': 'Follow this object',
  'sat.unfollow': 'Stop following',
  'sat.following':
    '{name}: the camera follows the object. Turn, zoom, or stop following at any time.',
  'sat.followChip': 'Following {name}',
  'sat.followEnded': '{name}: following stopped.',
  'sat.followEndedOutside':
    '{name}: following stopped, the elements are out of validity at this date.',
  'sat.followEndedNoSolution':
    '{name}: following stopped, SGP4 has no position for this date.',
  'sat.path':
    'Orbit path: one period ahead of the scene date, computed by SGP4 from the elements. It is not measured, and no past path is drawn. The arrows show the direction of travel.',
  'sat.pathTruncated': 'The path stops where the elements stop being valid.',
  'sx.open': 'Explore this system',
  'sx.unavailable': 'The system exploration could not be loaded.',
  'sx.title': 'The {name} system',
  'sx.back': 'Back to the neighbourhood',
  'sx.reset': 'Whole system',
  'sx.compare': 'Compare with the Solar System',
  'sx.scale':
    'One unit is one astronomical unit (the Earth-Sun distance). Orbits are drawn face-on.',
  'sx.field': 'Field of view: {au} AU across',
  'sx.help':
    'Drag to turn, scroll or pinch to zoom, tap a star or an orbit. Keyboard: arrows turn, + and - zoom, Home shows the whole system, Escape returns to the neighbourhood. The list gives the same access.',
  'sx.list': 'In this system',
  'sx.listStar': '{name} (star)',
  'sx.listPlanet': '{name} (planet)',
  'sx.listPlanetNoOrbit': '{name} (planet, orbit not drawn)',
  'sx.opened':
    'System {name} open: {stars} stars in the catalogue, {planets} catalogued planets.',
  'sx.selected': '{name} selected',
  'sx.closed': 'Back to the solar neighbourhood.',
  'sx.archiveUnavailable':
    'The planet archive could not be read: only the stars are shown.',
  'sx.doc.noPlanets':
    'No orbit to draw: the archive lists no planet for this system (snapshot of {date}). That does not mean it has none.',
  'sx.doc.noAxis':
    'No orbit to draw: its planets have neither a semi-major axis nor a stellar mass to derive one. Their facts are in the list.',
  'sx.missingHosts':
    'Recognised in the sky layer but absent from the detailed snapshot: {hosts}.',
  'sx.star.separation': 'Projected separation from {name}',
  'sx.star.separationValue':
    '{au} AU (derived from the catalogue positions: a minimum, the distance along the line of sight is unknown)',
  'sx.star.teff': 'Effective temperature',
  'sx.star.radius': 'Radius',
  'sx.star.mass': 'Mass',
  'sx.star.noHost': 'No planet of the archive is attributed to this star.',
  'sx.star.hostOf':
    'NASA Exoplanet Archive: host "{host}", {count} catalogued planets drawn or listed here.',
  'sx.star.trueSize':
    'The star is drawn at its published radius; its point keeps a constant size on screen so it can be found from afar.',
  'sx.star.archiveStars':
    'The archive counts {n} stars in this system; the neighbourhood catalogue groups {m} here (a companion more than one arcminute away is its own marker).',
  'sx.planet.star': 'Host star',
  'sx.planet.eccentricity': 'Eccentricity',
  'sx.planet.eccZero': '0 (published; often fixed at zero by the fit)',
  'sx.planet.eccUnknown':
    'not published: the orbit is a dashed circle at its semi-major axis',
  'sx.planet.range': 'Distance to the star',
  'sx.planet.rangeValue': 'from {q} to {Q} AU',
  'sx.planet.inclination': 'Inclination',
  'sx.planet.mass': 'Mass',
  'sx.planet.noOrbit':
    'Neither a semi-major axis nor a stellar mass to derive one: the orbit is not drawn.',
  'sx.planet.position':
    'Where the planet is on its orbit is not known: its name marks the orbit, not the planet.',
  'sx.planet.radiusCalculated':
    'Its radius was not measured: the archive calculates it from the mass.',
  'sx.planet.controversial': 'The archive flags this planet as controversial.',
  'sx.planet.circumbinary':
    'The archive lists it as circumbinary (orbiting two stars).',
  'sx.tag.calculated': 'calculated by the archive',
  'sx.tag.zoneInput': 'input calculated by the archive',
  'sx.tag.derived': "derived here, Kepler's third law",
  'sx.tag.minimum': 'minimum mass, m sin i',
  'sx.tag.trueMass': 'mass',
  'sx.unit.kelvin': '{v} K',
  'sx.unit.solarRadii': '{v} solar radii',
  'sx.unit.solarMasses': '{v} solar masses',
  'sx.unit.earthMasses': '{v} Earth masses',
  'sx.unit.degrees': '{v}°',
  'sx.table.title': 'Compare the planets',
  'sx.table.planet': 'Planet',
  'sx.table.caption':
    "Period in days, semi-major axis in AU, mass in Earth masses, radius in Earth radii. † calculated by the archive; ‡ derived here (Kepler's third law); ≥ minimum mass (m sin i); a dash: not published.",
  'sx.compare.note':
    'Grey dashed circles: the orbits of the Solar System planets at the same scale (semi-major axes, NSSDCA), drawn around {name}.',
  'sx.compare.ring': '{name} (Solar System)',
  'sx.hz': 'Habitable zone (computed)',
  'sx.hz.note':
    'Green bands: the habitable zone computed here (Kopparapu et al. 2014, climate model for an Earth-like planet), centred on {name}. Pale: optimistic limits (early Mars to recent Venus); strong: conservative limits. It is a model range, not a measurement and not a verdict of habitability. The luminosity itself is derived from the star radius and temperature. Only the host star is counted: the light of a companion star is ignored. A planet inside the zone is not thereby habitable.',
  'sx.hz.zone': 'Habitable zone (computed)',
  'sx.hz.zoneValue': '{a} to {b} AU conservative; {c} to {d} AU optimistic',
  'sx.hz.unavailable':
    'Not computed: the archive does not publish the radius and temperature of this star, or the temperature is outside 2600 to 7200 K (validity of the model).',
  'sx.hz.insolation': 'Starlight received (computed)',
  'sx.hz.insolationValue':
    '{v} times Earth, at the semi-major axis; mean over an orbit {m} times',
  'sx.hz.place': 'Against the habitable zone',
  'sx.hz.insolationAxis':
    '{v} times Earth, at the semi-major axis (eccentricity not published: no orbital mean)',
  'sx.hz.placeValue':
    '{p}; judged at the semi-major axis, an eccentric orbit may leave the zone',
  'sx.hz.circumbinary':
    'Not computed: these planets orbit a pair of stars, which this one-star model does not cover.',
  'sx.hz.place.tooHot': 'closer than the optimistic inner limit',
  'sx.hz.place.optimisticInner':
    'in the optimistic zone, inside the conservative one',
  'sx.hz.place.conservative': 'in the conservative zone',
  'sx.hz.place.optimisticOuter':
    'in the optimistic zone, beyond the conservative one',
  'sx.hz.place.tooCold': 'farther than the optimistic outer limit',
  'sx.res.near': 'close to {p}:{q} (off by {d} %)',
  'sx.res.label': 'Period ratio',
  'sx.res.in': '{r} with the next planet in ({name})',
  'sx.res.out': '{r} with the next planet out ({name})',
  'sx.res.note':
    'Period ratios use only published orbital periods. “Close to” means within 1 % of a ratio of small whole numbers, which is not a resonance: it would take the resonant angle, which needs orbital longitudes this archive does not give here. A ratio picked at random falls this close to one of these fractions in about {v} % of cases, if ratios were drawn log-uniformly between 1.05 and 6. It illustrates the proximity under that assumption; it is neither an astrophysical probability nor a probability of resonance.',
  'sx.read.title': 'How to read this view',
  'sx.read.measured':
    'Measured: star positions, distances and motion (Gaia DR3 or HYG), and the projected separation between two stars of the system.',
  'sx.read.catalogued':
    'Catalogued: the planets and their orbits, from the NASA Exoplanet Archive (snapshot of {date}). Each value says when the archive calculated it instead of taking it from a publication.',
  'sx.read.derived':
    "Derived here: a semi-major axis computed from the period and the stellar mass (Kepler's third law), marked as such.",
  'sx.read.illustrative':
    'Illustrative: orbits are drawn face-on because their orientation on the sky is not published (the node never is, the tilt rarely); a band runs from the closest to the farthest distance to the star; a dashed circle means the eccentricity is not published; colours only tell the orbits apart.',
  'sx.read.unknown':
    'Unknown: where each planet is on its orbit, how the orbits are tilted, the distance between the stars along the line of sight. Nothing is drawn for them.',
  'sx.sources':
    'Stars: neighbourhood catalogue (Gaia DR3 or HYG). Planets and host star: NASA Exoplanet Archive, table pscomppars, snapshot of {date}.',
  'sx.sourcesStars': 'Stars: neighbourhood catalogue (Gaia DR3 or HYG).',
  'sx.star.spectral': 'Spectral type (neighbourhood catalogue)',
  'sx.star.spectralArchive': 'Spectral type (archive)',
  'sx.backSky': 'Back to the sky',
  'sx.closedSky': 'Back to the sky.',
  'sx.unknownHost':
    'This planetary system is not in the sky catalogue: the exploration does not open.',
  'sx.star.distanceArchive': 'Distance from the Sun (archive)',
  'sx.star.originArchive':
    'Star known from the NASA Exoplanet Archive only (it is not in the neighbourhood catalogue): its other stars, if any, are not placed, since the archive gives their number, not their positions.',
  'sx.star.circumbinary':
    'At least one planet orbits a PAIR of stars here (circumbinary in the archive): its orbit is drawn around the centre of the system, and no single star is drawn there, since the positions of the two stars are not in the data.',
  'sx.star.archiveStarsSky': 'The archive counts {n} stars in this system.',
  'sx.helpSky':
    'Drag to turn, scroll or pinch to zoom, tap a star or an orbit. Keyboard: arrows turn, + and - zoom, Home shows the whole system, Escape returns to the sky. The list gives the same access.',
  'sx.read.measuredSky':
    'Published: the distance of the system and the parameters of its host star, as the archive gives them.',
  'sx.sourcesSky':
    'Star and planets: NASA Exoplanet Archive, table pscomppars, snapshot of {date}.',
  'obs.label': 'Continue observing',
  'obs.tour': 'Guided tour: {title}',
  'obs.tourPlace': 'Guided tour: {title} ({place})',
  'obs.orbit': '{probe}, in orbit from {date}',
  'obs.contact': '{probe}, contact with the body on {date}',
  'obs.flyby': '{probe}, flyby on {date}',
  'obs.mission': '{probe}, mission declared for this body',
  'obs.missionFrom': '{probe}, at this body from {date}',
  'obs.bodyOrbit': '{body}: orbit insertion on {date}',
  'obs.bodyContact': '{body}: contact on {date}',
  'obs.bodyFlyby': '{body}: closest approach on {date}',
  'obs.bodyMission': '{body}: mission target',
  'obs.bodyMissionFrom': '{body}: at this body from {date}',
  'obs.seen': 'See the side the probe photographed, lit as on {date}',
  'obs.seenFrom': 'See it as {probe} did on {date}',
  'obs.inspect': 'Inspect {probe} in 3D',
  'obs.event': 'Next event: {event}, {date}',
  'earthEvents.fireballs.label': 'Fireballs (NASA/JPL)',
  'earthEvents.fireballs.note':
    'The biggest meteors seen by US government sensors in the {days} days before the date of the scene. The circle grows with the energy, in kilotons of TNT (kt). The list is not complete, and NASA has not checked each event. The mass is worked out from the energy and the speed.',
  'earthEvents.fireballs.altitude': 'burst at an altitude of {altitude}',
  'earthEvents.fireballs.speed': '{speed} km/s',
  'earthEvents.fireballs.mass': 'about {mass} t',
  'earthEvents.meteorites.label': 'Meteorites (Natural History Museum, London)',
  'earthEvents.meteorites.note':
    'Stones from the sky that people saw fall and then found, since the year 861, plus the heaviest found by chance (one tonne or more) and those from the Moon and Mars. Only the ones known at the date of the scene are drawn: go back in time and the map empties. The circle grows with the weight. The catalogue stops in June 2002.',
  'earthEvents.meteorites.search': 'Find a meteorite by name',
  'earthEvents.meteorites.stone': 'stone',
  'earthEvents.meteorites.iron': 'iron',
  'earthEvents.meteorites.mixed': 'stone and iron',
  'earthEvents.meteorites.seen': 'seen falling',
  'earthEvents.meteorites.found': 'found',
  'earthEvents.meteorites.moon': 'from the Moon',
  'earthEvents.meteorites.mars': 'from Mars',
  'earthEvents.meteorites.vesta': 'probably from Vesta',
  'earthEvents.meteorites.unweighed': 'weight not published',
  'earthEvents.cyclones.label': 'Hurricanes, typhoons, cyclones',
  'earthEvents.cyclones.note':
    'One phenomenon, three names: it changes with the ocean. First those of the date shown, then the strongest since 2000. Their route reddens with the wind, on the same American scale everywhere.',
  'earthEvents.cyclones.none':
    'No storm of this strength on this date. The strongest since 2000:',
  'earthEvents.cyclones.search': 'Find a storm by name',
  'earthEvents.cyclones.unnamed': 'Unnamed',
  'earthEvents.cyclones.hurricane': 'category {category} hurricane',
  'earthEvents.cyclones.typhoon': 'category {category} typhoon',
  'earthEvents.cyclones.cyclone': 'category {category} cyclone',
  'earthEvents.cyclones.wind': 'wind up to {wind}',
  'earthEvents.cyclones.land': 'up to {wind} over land',
  'earthEvents.cyclones.days': '{days} days long',
  'earthEvents.cyclones.provisional': 'provisional record',
  'earthEvents.craters.label': 'Impact craters',
  'earthEvents.craters.note':
    'The 200 craters proven to be the work of a rock from space. From afar, a mark; up close, the circle has the published size of the crater, even when nothing shows on the ground. Their ages run from a few years to two billion years, so they are drawn at any date. Most are worn away or buried.',
  'earthEvents.craters.search': 'Find a crater by name',
  'earthEvents.craters.range': '{low} to {high}',
  'earthEvents.craters.years': '{count} years',
  'earthEvents.craters.manyYears': '{count} years',
  'earthEvents.craters.about': 'about {age} old',
  'earthEvents.craters.under': 'at most {age} old',
  'earthEvents.craters.over': 'at least {age} old',
  'earthEvents.craters.between': 'between {low} and {age} old',
  'earthEvents.craters.doubtful': '(to be confirmed)',
  'earthEvents.craters.crystalline': 'in hard rock such as granite',
  'earthEvents.craters.sedimentary': 'in layered rock such as limestone',
  'earthEvents.craters.mixed': 'in layered rock and the hard rock below',
  'earthEvents.craters.coarse': 'place published to within two kilometres',
  'earthEvents.craters.ice': 'in ice',
  'obs.route': 'See the route it drove on Mars',
  'obs.satellites': 'Show the satellites in orbit',
  'obs.neighbourhood': 'Leave for the solar neighbourhood',
  'obs.back': 'Back to {body}, {date}',
  'obs.note':
    'Each link comes from a measurement or a registry shipped with Galaxy.',
  'ed.title': 'Observations of the atmosphere',
  'ed.info':
    'Hubble (OPAL), observed on {date}, from a source map {px} px wide; {share} of the surface is completed with measured mean colours, without invented detail.',
  'ed.scene':
    'Scene date: {date}. Nothing is interpolated between two observations, and the planet’s rotation phase is not dated: the longitudes of its features are not those of the scene.',
  'ed.limits':
    'Comparing observations: the colours of all of them are computed the same way, from Hubble’s measurements. Coverage and resolution differ, so part of what changes may come from that, not from the planet.',
  'ed.compare': 'Compare with {date}',
  'ed.loading': 'Loading the observation of {date}…',
  'ed.unavailable':
    'The observation of {date} could not be loaded: the one of {shown} stays on screen.',
  'ed.announce': 'Observation of {date} shown',
  // D'où viennent la forme et l'axe d'Hauméa et de Quaoar (`ui/shapeOriginBlock`).
  'bi.shapeOrigin':
    'This world passed in front of a star on {date}: its axis and ring were measured that night. Its shape is the one that best fits the shadow seen then and the way its brightness varies. Which way it spins is not known: Galaxy turns it the way its moons go round.',
  'bi.shapeOrigin.assumed':
    'The shape of this moon was measured with a star it hid on {date} and with the way its brightness varies. Its spin axis is taken to be Haumea’s, as that measurement suggests, and the face it shows at a given date is not known.',
  'bi.shapeOrigin.locked':
    'The shape of this moon was measured with a star it hid on {date} and with the way its brightness varies. That brightness follows its orbit: like our Moon, it always turns the same face to the world it goes round, and that is how it is shown here. Its axis is assumed to be perpendicular to its orbit.',
  'bi.shapeOrigin.twins':
    'The shape of these two asteroids was measured with a star they both hid on {date} and with the way their brightness varies. This one is {size} km. They go round each other always showing the same face, each with its long side pointing at the other, and that is how they are drawn here. A large hollow that may lie in the south of Menoetius is not drawn.',
  'bi.shapeOrigin.imaged':
    'New Horizons photographed this moon from afar in July 2015: a few images, not enough to map it. It is drawn as an egg of {size} km, the measured size, on the measured axis, known to within about 10 degrees. The length of its day is not known closely enough to say which face it shows today: the one you see is arbitrary.',
  'bi.shapeOrigin.twoLobes':
    'The images show two lobes stuck together, which are not drawn.',
  'bi.shapeOrigin.closeUp':
    'Galileo photographed this moon on {date}. It is drawn as an egg of {size} km, the size NASA publishes, with its long axis turned toward Ida. That is an assumption: the closest picture allows it without proving it. Its craters are not drawn.',
  'bi.shapeOrigin.lobes':
    'Two bodies touching each other, {near} and {far} m across, drawn from the dimensions the mission read on Lucy’s pictures from {date}, to within 10%. The place where they touch was in shadow: how thick the neck is there is not known. Like our Moon, it always turns the same side to the world it goes round.',
  'bi.shapeOrigin.top':
    'On the side Lucy saw on {date}, the relief is real: Galaxy measured it by comparing 27 of its pictures, taken from different angles, as our two eyes do. Elsewhere, the ground is the smooth spinning top published by the mission team. The length of its day is not known closely enough to say which face it shows today: far from that date, the one you see is arbitrary.',
  'bi.shapeOrigin.lightCurve':
    'No spacecraft has seen this world yet. Its shape is an egg of {size} km, worked out from the way its brightness varies and from stars it has hidden. Its axis and the length of its day are known well enough to tell which side it shows on a given date. Its hollows and bumps are unknown, so they are not drawn: Lucy will photograph them.',
  'bi.shapeOrigin.lostPhase':
    'The shape of this world comes from 37 stars it hid between 2011 and 2025 and from the way its brightness varies: an egg that turns in a little under 18 hours. That length is not known closely enough to say which face it shows today, so the face you see is arbitrary. A simply flattened globe, turning twice as fast, remains possible.',
  'bi.shapeOrigin.ringed':
    'Stars this world hid gave its size, and the place of its rings. It is drawn as an egg of {size} km, the shape that best fits those passages, and its axis is taken to be that of its rings. Which way it spins, and which face it shows on a given date, are not known.',
  'bi.shapeOrigin.changingRings':
    'Its rings change from one observation to the next: these are the average values published up to 2023. They are very thin and dark, and this instrument aid brightens them so that you can see them. Their brightness has not been measured: it is assumed to match that of its ground.',
  'bi.shapeOrigin.severalRings':
    'Its rings are very narrow and very dark, and the picture shows them that way. This instrument aid brightens them so that you can see them.',
  'bi.shapeOrigin.assisted': 'Brighten the ring ({gain} times)',
  'bi.shapeOrigin.ring':
    'Its ring sends back very little light, and the picture shows it as dark as it is. This instrument aid brightens it so you can see it.',
  'bi.shapeOrigin.assistedRings': 'Brighten the rings ({gain} times)',
  'bi.shapeOrigin.faintRings':
    'Seen face-on, its two rings block less than 1% of the light that crosses them, and the picture shows them that way: almost invisible. This instrument aid brightens them. How bright their dust is has not been measured: it is assumed to be as dark as the ground of Quaoar. One stretch of the outer ring is much denser, but nobody knows where it is today or how long it is, so it is not drawn.',
  'bi.shapeOrigin.arcs':
    'Its rings are so thin and so dark that Voyager 2 had to look at them against the light to see them well, and the picture shows them that way: invisible. This instrument aid brightens them. Their brightness is the one the Webb telescope measured in infrared light in 2022. Two denser stretches of the outer ring, Fraternité and Égalité, are placed from their motion followed since 1989; two others, Liberté and Courage, had vanished by 2009 and are not drawn.',
  // Un monde absent à la date de la scène (`ui/lifespanBlock`).
  'life.over':
    '{body} no longer exists at the date of the scene. Galaxy shows it until {date}.',
  'life.notYet':
    '{body} does not exist yet at the date of the scene. Galaxy shows it from {date}.',
  'life.go': 'Go to {date}',
  // Un corps qui culbute (`ui/tumbleBlock`).
  'tb.title': 'Which way it is turned',
  'tb.period': 'from {from} to {to}',
  'tb.known':
    'On this date, {body} shows its true face, to within ten degrees: Galaxy worked out its motion from Cassini’s photographs and from the pull of Saturn and Titan.',
  'tb.unknown':
    '{body} tumbles chaotically: which way it was turned on this date is not known, and the side shown is arbitrary. Galaxy knows its true orientation {periods}.',
  // Couleur mesurée ou relief imaginé (`ui/imaginedReliefBlock`).
  'im.title': 'The ground',
  'im.measured': 'Measured colour',
  'im.imagined': 'Imagined relief',
  'im.loading': 'Loading the imagined relief…',
  'im.unavailable':
    'The imagined relief could not be loaded: the flat tone stays on screen.',
  'im.note':
    'This relief is imagined: no spacecraft has seen this ground up close. Only its average colour and brightness are measured, from Earth.',
  'im.credit':
    'Drawing: Solar System Scope (CC BY 4.0), its colour set by Galaxy to the measurements.',
  // Un monde dont seule la clarté est mesurée, et dont l'image est générée par Galaxy.
  'im.brightness': 'Measured brightness',
  'im.note.generated':
    'This relief is imagined: it comes from no photograph. Only the average brightness of this ground is measured.',
  'im.credit.generated': 'Image generated by Galaxy.',
  'im.announce.brightness': 'Measured brightness shown',
  'im.announce.measured': 'Measured colour shown',
  'im.announce.imagined': 'Imagined relief shown',
  'sky.look.label': 'Look up',
  'sky.look.value': 'raised {deg}°',
  'sky.look.reset': 'Horizon',
  'sky.look.resetHint': 'Back to the horizon',
  'sky.look.hint':
    'Raise the view towards the sky (arrow keys); the camera does not move.',
  // ── laboratoire scientifique (GAL-SCIENCE-LAB-001), généré par labtext.py ──
  'lab.title': 'Science lab',
  'lab.close': 'Close the lab',
  'lab.tablist': 'Experiments',
  'lab.exp.gravity': 'Gravity',
  'lab.exp.gravity.blurb':
    'Weigh, drop and launch the same object on different worlds.',
  'lab.exp.scale': 'Scale',
  'lab.exp.scale.blurb':
    'Set worlds side by side at one common scale and time the light between them.',
  'lab.exp.orbit': 'Orbits',
  'lab.exp.orbit.blurb':
    'Turn Io, Europa and Ganymede and see what their periods imply.',
  'lab.bodies.label': 'Worlds to compare',
  'lab.bodies.add': 'Add a world',
  'lab.bodies.addNone': 'Add a world…',
  'lab.bodies.remove': 'Remove {name}',
  'lab.bodies.max': 'Up to {max} worlds at a time.',
  'lab.bodies.open': 'Show {name} in the scene',
  'lab.bodies.group.planet': 'Planets',
  'lab.bodies.group.moon': 'Moons',
  'lab.bodies.group.other': 'Other worlds',
  'lab.bodies.group.star': 'Star',
  'lab.nature.measured': 'Measured',
  'lab.nature.derived': 'Derived by the catalogue',
  'lab.nature.calculated': 'Calculated by the lab',
  'lab.source': 'Source: {source}',
  'lab.unavailable.absent': 'Not available for this world',
  'lab.unavailable.declaredUnknown': 'Not published: {reason}',
  'lab.unavailable.unsourced': 'Not yet sourced',
  'lab.unavailable.illustrative':
    'Only an illustrative value exists, so it is not used',
  'lab.unavailable.missingInput':
    'Cannot be calculated: {missing} not available',
  'lab.field.massKg': 'mass',
  'lab.field.radiusKm': 'radius',
  'lab.field.gravity': 'reference gravity',
  'lab.assumptions': 'Assumptions and limits',
  'lab.sceneKept':
    'The scene stays as you left it: this lab never changes its date, speed or camera.',
  'lab.opened': 'Science lab open: {experiment}',
  'lab.card.button': 'Compare in the science lab',
  'lab.card.note':
    'Weight, escape speed, size and light time against other worlds.',
  'lab.card.unavailable':
    'The radius of this world is not published, so it cannot enter the gravity or scale experiments.',
  'lab.loading': 'Loading the experiment…',
  'lab.loadFailed': 'This experiment could not be loaded. Try again.',
  'lab.g.objectMass': 'Mass of the object',
  'lab.g.height': 'Drop height',
  'lab.g.speed': 'Animation speed',
  'lab.g.speed.slow': 'Slow motion ×0.25',
  'lab.g.speed.real': 'Real time',
  'lab.g.speed.fast': 'Accelerated ×4',
  'lab.g.drop': 'Drop',
  'lab.g.reset': 'Reset',
  'lab.g.massVsWeight':
    'Mass is how much matter the object holds: it is the same on every world. Weight is the force gravity puts on that mass: it changes from world to world.',
  'lab.g.mass': 'Mass of the world',
  'lab.g.gravity': 'Reference gravity',
  'lab.g.gravity1Bar': 'Gravity at the 1 bar level',
  'lab.g.weight': 'Weight of the object',
  'lab.g.weightRatio': '{ratio} × its weight on Earth',
  'lab.g.escape': 'Escape speed',
  'lab.g.fall': 'Fall time',
  'lab.g.impact': 'Speed at impact',
  'lab.g.oneBarNote':
    'A giant planet has no solid surface. Its reference level is the 1 bar pressure level, and a drop there is a thought experiment.',
  'lab.g.outOfValidity':
    'Beyond constant gravity: g changes by {pct} over this height, so the fall is only indicative.',
  'lab.g.noFall': 'No fall: the reference gravity is not available.',
  'lab.g.assume1':
    'No air resistance: on a given world every object falls the same way.',
  'lab.g.assume2':
    'Constant gravity over the drop, valid while g changes by less than 2 % (height under 1 % of the radius). Beyond that the result is flagged.',
  'lab.g.assume3':
    'Escape speed assumes a spherical world with no rotation and no atmosphere. It is calculated from the published mass and radius, not measured.',
  'lab.g.assume4':
    'Weights use the published reference gravity. Where it is not published, the weight stays unavailable instead of being rebuilt from mass and radius.',
  'lab.g.chart': 'Objects dropping at the gravity of each selected world',
  'lab.g.fallSummary': '{name}: {time} for {height}',
  'lab.g.timer': '{time} s',
  'lab.s.reference': 'Compare with',
  'lab.s.zoom': 'Zoom',
  'lab.s.zoom.fit': 'Fit the largest',
  'lab.s.zoom.on': 'Zoom on {name}',
  'lab.s.sameScale':
    'Every world is drawn at the same scale and nothing is enlarged. Zooming changes the scale of all worlds together, so the size ratios stay true.',
  'lab.s.scaleBar': 'Scale bar: {length}',
  'lab.s.locator': '{name}: locator, not to scale',
  'lab.s.offFrame': '{name} is larger than the frame',
  'lab.s.radius': 'Radius',
  'lab.s.conv.equatorial1Bar':
    'Equatorial radius at the 1 bar level (no solid surface)',
  'lab.s.conv.equatorial': 'Equatorial radius (half the equatorial diameter)',
  'lab.s.conv.volumetric': 'Volume-equivalent radius',
  'lab.s.conv.halfDiameter': 'Half of a published diameter',
  'lab.s.conv.published': 'Published radius, convention not stated',
  'lab.s.diameterRatio': 'Diameter ×{ratio}',
  'lab.s.volumeRatio': 'Volume ×{ratio}',
  'lab.s.volumeUnavailable':
    'Volume ratio not shown: this radius does not give the volume of the world.',
  'lab.s.ratioSame': 'Reference',
  'lab.s.distances': 'Distances and light',
  'lab.s.axis': 'Axis',
  'lab.s.axis.linear': 'Linear',
  'lab.s.axis.log': 'Logarithmic',
  'lab.s.logBadge': 'Logarithmic axis: each tick is ten times the previous one',
  'lab.s.linearBadge': 'Linear axis',
  'lab.s.date': 'Distances to the Sun and to Earth at the scene date, {date}.',
  'lab.s.position': 'Positions from {source}.',
  'lab.s.refresh': 'Read the scene date again',
  'lab.s.fromSun': 'From the Sun',
  'lab.s.fromEarth': 'From Earth',
  'lab.s.fromParent': 'From {parent}, mean orbital distance',
  'lab.s.moonNote':
    'A moon is placed by its published mean distance to its planet, which does not depend on the date.',
  'lab.s.noDistance': 'No distance: the Sun is the origin',
  'lab.s.positionMissing': 'Position not available at this date',
  'lab.s.light': 'Light takes {time}',
  'lab.s.timeS': '{v} s',
  'lab.s.timeMin': '{v} min',
  'lab.s.timeMS': '{m} min {s} s',
  'lab.s.timeHM': '{h} h {m} min',
  'lab.s.assume1':
    'The radii are the published ones, each with its own convention (shown). A radius is not always a mean: a flattened world is wider at its equator.',
  'lab.s.assume2':
    'Volume ratios are shown only when both radii are volume-equivalent or published without qualification, and treat the world as a sphere.',
  'lab.s.assume3':
    'Light time is distance divided by the speed of light, 299 792.458 km/s. A distance that depends on the date is read from the scene positions at that date.',
  'lab.s.assume4':
    'The logarithmic axis is only a reading aid for distances spread over many orders of magnitude. The numbers beside it are never logarithmic.',
  'lab.s.chartSizes': 'Worlds drawn at one common scale',
  'lab.s.chartDistances': 'Distances to the Sun',
  'lab.o.intro':
    'Io, Europa and Ganymede orbit Jupiter in periods close to 1 : 2 : 4. Turn their orbits and see what that does.',
  'lab.o.model':
    'Idealised model: circular, coplanar orbits at constant speed, using the published periods. It is not an ephemeris and does not predict where the moons are on any real date.',
  'lab.o.clock':
    'This experiment has its own clock: the date and speed of the scene are untouched.',
  'lab.o.chart':
    'Top view of the orbits of Io, Europa and Ganymede around Jupiter',
  'lab.o.markers':
    'Orbit radii and the size of Jupiter are to scale. The moon markers are not.',
  'lab.o.period': 'Period',
  'lab.o.days': '{v} days',
  'lab.o.ratios': 'Period ratios',
  'lab.o.ratio21': 'Europa / Io: {v}',
  'lab.o.ratio32': 'Ganymede / Europa: {v}',
  'lab.o.ratioNote':
    'Both are close to 2, but a ratio near 1 : 2 : 4 is not the resonance itself.',
  'lab.o.set': 'Periods used',
  'lab.o.set.published': 'Published, four digits',
  'lab.o.set.exact': 'Exact resonance',
  'lab.o.set.exactNote':
    'Ganymede’s period is solved so that n₁ − 3n₂ + 2n₃ is exactly zero: {period} days instead of {published}, a difference inside the rounding of the published value.',
  'lab.o.set.publishedNote':
    'The published periods have four digits, so n₁ − 3n₂ + 2n₃ is zero only within rounding ({residual} ± {bound} degrees per day). Any drift of φ below is that rounding, not physics.',
  'lab.o.angle': 'Resonant angle φ = λ₁ − 3λ₂ + 2λ₃',
  'lab.o.angleValue': '{v}°',
  'lab.o.stays':
    'φ stays at 180 degrees, so the three moons are never lined up together.',
  'lab.o.drifts': 'In this model φ drifts by {rate} degrees per year.',
  'lab.o.libration':
    'In reality φ librates: it oscillates around 180 degrees because the moons pull on each other. A circular model with fixed periods has no such pull, so it can show the 1 : 2 : 4 commensurability but never the libration.',
  'lab.o.synodic':
    'Io and Europa line up every {days} days; Europa and Ganymede every {days2} days.',
  'lab.o.play': 'Play',
  'lab.o.pause': 'Pause',
  'lab.o.step': 'Step one day',
  'lab.o.reset': 'Reset',
  'lab.o.speed': 'Speed: {v} days per second',
  'lab.o.elapsed': 'Elapsed in the model: {days} days',
  'lab.o.trace': 'φ over the last {days} days',
  'lab.o.traceAlt': 'Graph of the resonant angle φ against time',
  'lab.o.assume1':
    'Mean longitudes advance at 360 degrees divided by the published period. Orbit radii are the published mean distances.',
  'lab.o.assume2':
    'The starting phases are didactic (Io and Europa in conjunction, Ganymede 90 degrees away, so φ starts at 180 degrees). They are not the moons’ positions on a real day.',
  'lab.o.assume3':
    'For positions on a real date, use the scene itself: its ephemerides cover the dates the scene states.',
  // ── lumière, énergie stellaire (GAL-SCIENCE-LAB-002) ──
  'lab.exp.light': 'Light and eclipses',
  'lab.exp.light.blurb':
    'Move the Moon around the Earth and watch the phase, the alignment and the shadow change together. Tilt the orbit away from the ecliptic and see why eclipses are rare.',
  'lab.exp.energy': 'Stellar energy and habitability',
  'lab.exp.energy.blurb':
    'Change a star, a planet’s distance and its albedo, and see the flux it receives, its equilibrium temperature and where it falls relative to the habitable zone.',
  'lab.nature.reference': 'Published reference constant',
  'lab.nature.scenario': 'Hypothetical scenario',
  'lab.nature.archiveCalculated': 'Calculated by the archive',
  'lab.follow.activity': 'Classroom sheet (printable)',
  'lab.l.intro':
    'Three spheres and two angles: where the Moon is on its orbit around the Earth (its elongation from the Sun), and how far it is from the node where its orbit crosses the ecliptic. The phase, the alignment and the shadow all follow from these two angles and two distances.',
  'lab.l.model':
    'A geometric model seen from the centre of the Earth. It is not an ephemeris: it predicts no eclipse on any date. The two angles are free here; in the real sky they advance with time.',
  'lab.l.presets': 'Start from',
  'lab.l.preset.solarAtNode': 'New Moon on the node',
  'lab.l.preset.solarOffNode': 'New Moon far from the node',
  'lab.l.preset.lunarAtNode': 'Full Moon on the node',
  'lab.l.preset.lunarOffNode': 'Full Moon far from the node',
  'lab.l.preset.firstQuarter': 'First quarter',
  'lab.l.controlsNote':
    'The fine slider moves the Moon a few degrees either side of the elongation set above: that is the scale on which eclipses happen.',
  'lab.l.ctl.phase': 'Moon’s elongation from the Sun: {v}°',
  'lab.l.ctl.fine': 'Fine adjustment: {v}°',
  'lab.l.ctl.node': 'Distance from the node along the orbit: {v}°',
  'lab.l.ctl.moonDistance': 'Earth-Moon distance: {v}',
  'lab.l.ctl.sunDistance': 'Earth-Sun distance: {v}',
  'lab.l.sun': 'Sun',
  'lab.l.earth': 'Earth',
  'lab.l.moon': 'Moon',
  'lab.l.sunSide': 'Sun, very far to the left',
  'lab.l.ecliptic': 'Ecliptic',
  'lab.l.umbra': 'Umbra',
  'lab.l.penumbra': 'Penumbra',
  'lab.l.topAlt':
    'View from above the ecliptic: the Sun far to the left, the Earth at the centre and the Moon on its orbit.',
  'lab.l.topCap':
    'From above the ecliptic. Angles are true; distances are not to scale (the Sun is nearly 400 times farther than the Moon).',
  'lab.l.sideAlt':
    'Edge-on view of the ecliptic: the Moon’s tilted orbit crosses the ecliptic line at two nodes.',
  'lab.l.sideCap':
    'Seen edge-on, the tilt of the orbit is to scale. The diamonds are the two nodes.',
  'lab.l.phaseAlt':
    'The Moon as seen from the Earth: {phase}, {v} percent lit.',
  'lab.l.phaseCap': '{phase}: {v}% of the disc is lit.',
  'lab.l.skySunAlt':
    'The sky around the Sun, seen from the centre of the Earth: the Sun’s disc and the Moon’s disc at their true relative sizes.',
  'lab.l.skySunCap':
    'The Sun and the Moon at their true relative sizes. Result: {kind}, {v}% of the Sun’s area hidden.',
  'lab.l.skyFar':
    'The Moon is {v}° from the Sun, outside this frame: the arrow points toward it.',
  'lab.l.skyShadowAlt':
    'The Moon crossing the shadow of the Earth: the umbra (dark core) and the penumbra (outer fringe).',
  'lab.l.skyShadowCap':
    'The Moon and the Earth’s shadow at their true relative sizes. Result: {kind}, {v}% of the Moon’s area in the umbra.',
  'lab.l.nodeBarAlt':
    'Bands of distance to the node inside which an eclipse can happen, with a marker at the Moon’s current distance.',
  'lab.l.rare.row.solarGeo': 'Sun, from the centre of the Earth',
  'lab.l.rare.row.solarEarth': 'Sun, partial somewhere on Earth',
  'lab.l.rare.row.lunar': 'Moon, umbra reached',
  'lab.l.h.phase': 'Phase',
  'lab.l.h.geometry': 'Geometry',
  'lab.l.h.solar': 'Eclipse of the Sun',
  'lab.l.h.lunar': 'Eclipse of the Moon',
  'lab.l.h.catalogue': 'From the catalogue',
  'lab.l.h.reference': 'Published constants',
  'lab.l.h.rarity': 'Why eclipses are rare',
  'lab.l.f.illuminated': 'Share of the disc lit',
  'lab.l.f.illuminatedNote':
    'The lit part of the disc as seen from the Earth. It is not the part hidden by an eclipse: those are two different quantities.',
  'lab.l.f.phaseName': 'Phase',
  'lab.l.f.phaseAngle': 'Phase angle',
  'lab.l.f.phaseAngleNote':
    'The angle Sun-Moon-Earth, at the Moon. It is not exactly 180° minus the elongation, because the Sun is not infinitely far.',
  'lab.l.f.separation': 'Sun-Moon separation in the sky',
  'lab.l.f.separationNote':
    'The angle between the centres of the two discs: cos separation = cos latitude × cos elongation.',
  'lab.l.f.latitude': 'Moon’s height above the ecliptic',
  'lab.l.f.latitudeNote':
    'sin latitude = sin i × sin (distance from the node), with i = {i}°, the tilt of the orbit.',
  'lab.l.f.sunDiameter': 'Apparent diameter of the Sun',
  'lab.l.f.moonDiameter': 'Apparent diameter of the Moon',
  'lab.l.f.sizeRatio':
    'Moon to Sun diameter ratio: {v}. Above 1, the Moon can cover the Sun entirely.',
  'lab.l.f.solarKind': 'Type',
  'lab.l.f.obscuration': 'Share of the Sun’s area hidden',
  'lab.l.f.obscurationNote':
    'A uniform disc, with no limb darkening and no corona: this is an area, not a measure of the light that reaches the ground.',
  'lab.l.f.magnitude': 'Magnitude',
  'lab.l.f.magnitudeNote':
    'Share of the Sun’s diameter covered: the number eclipse tables print. For a central eclipse it is the Moon-to-Sun diameter ratio.',
  'lab.l.f.lunarKind': 'Type',
  'lab.l.f.axis': 'Distance from the shadow axis',
  'lab.l.f.axisNote':
    'The angle between the centre of the Moon and the point opposite the Sun.',
  'lab.l.f.umbralCoverage': 'Share of the Moon’s area in the umbra',
  'lab.l.f.umbralMagnitude': 'Umbral magnitude',
  'lab.l.f.umbralMagnitudeNote':
    'Share of the Moon’s diameter inside the umbra, negative before the Moon enters it. The Earth is a perfect sphere without atmosphere: the real shadow looks somewhat wider.',
  'lab.l.f.sunRadius': 'Radius of the Sun',
  'lab.l.f.earthRadius': 'Radius of the Earth',
  'lab.l.f.moonRadius': 'Radius of the Moon',
  'lab.l.f.moonMean': 'Mean Earth-Moon distance',
  'lab.l.f.inclination': 'Tilt of the Moon’s orbit to the ecliptic',
  'lab.l.f.moonRange': 'Mean perigee and apogee',
  'lab.l.f.sunRange': 'Earth’s perihelion and aphelion',
  'lab.l.f.rangeValue': '{p} to {a}',
  'lab.l.f.referenceNote':
    'NASA NSSDCA fact sheet; this value is not in the catalogue.',
  'lab.l.rare.intro':
    'An eclipse needs the Moon to be near a node at new or full Moon. The bands show how close to a node the Moon must be for each kind of eclipse; the marker is where you put it.',
  'lab.l.rare.line':
    '{label}: the Moon’s latitude must stay under {limit}°, so within {window}° of a node. If the Moon’s position along its orbit were random, {share}% of alignments would give an eclipse (about {year} per year).',
  'lab.l.rare.flat':
    'With a month of {synodic} days there are {n} alignments of each kind per year. If the orbit lay in the ecliptic, with no tilt, every one of them would give an eclipse.',
  'lab.l.rare.model':
    'This is a share under a model assumption (a random position along the orbit), not a count of real eclipses and not a calendar.',
  'lab.l.pct': '{v}%',
  'lab.l.announce':
    'Phase: {phase}. Eclipse of the Sun: {solar}. Eclipse of the Moon: {lunar}.',
  'lab.l.kind.solar.none': 'no eclipse',
  'lab.l.kind.solar.partial': 'partial',
  'lab.l.kind.solar.annular': 'annular',
  'lab.l.kind.solar.total': 'total',
  'lab.l.kind.lunar.none': 'no eclipse',
  'lab.l.kind.lunar.penumbral': 'penumbral only',
  'lab.l.kind.lunar.partial': 'partial',
  'lab.l.kind.lunar.total': 'total',
  'lab.l.phase.new': 'New Moon',
  'lab.l.phase.waxingCrescent': 'Waxing crescent',
  'lab.l.phase.firstQuarter': 'First quarter',
  'lab.l.phase.waxingGibbous': 'Waxing gibbous',
  'lab.l.phase.full': 'Full Moon',
  'lab.l.phase.waningGibbous': 'Waning gibbous',
  'lab.l.phase.lastQuarter': 'Last quarter',
  'lab.l.phase.waningCrescent': 'Waning crescent',
  'lab.l.assume1':
    'The observer is at the centre of the Earth: the parallax of a place on the surface is ignored, except in the limit “partial eclipse somewhere on Earth”.',
  'lab.l.assume2':
    'Spheres and discs of uniform brightness: no limb darkening, no corona, no atmosphere or flattening of the Earth. The umbra is the geometric cone.',
  'lab.l.assume3':
    'The two angles are free. In the real sky they advance with time and the node itself drifts: the model never says when an eclipse happens.',
  'lab.l.assume4':
    'The phase follows the geometry alone (the lit share of the disc). The curve that darkens the scene during an eclipse is a perceptual choice of the renderer, not a measure of light.',
  'lab.l.assume5':
    'The tilt of the orbit and the mean perigee and apogee come from the NASA NSSDCA Moon fact sheet; radii and mean distances come from the catalogue.',
  'lab.l.assume6':
    'Nothing here is a published measurement of an eclipse: the results are calculated by the laboratory from the settings above.',
  'lab.e.intro':
    'A star sends the same power through ever larger spheres, so the flux falls with the square of the distance. A planet reflects part of it (its Bond albedo) and radiates the rest: the balance gives an equilibrium temperature.',
  'lab.e.model':
    'A radiative balance with no atmosphere, no greenhouse effect and no weather. The planet you set is a hypothetical scenario, drawn as a dashed diamond; published objects are filled dots.',
  'lab.e.star': 'Star',
  'lab.e.star.sun': 'Sun (catalogue)',
  'lab.e.star.custom': 'Free star (hypothetical scenario)',
  'lab.e.star.archive': 'Real stars (NASA Exoplanet Archive)',
  'lab.e.archiveLoading':
    'Reading the star in the NASA Exoplanet Archive snapshot…',
  'lab.e.archiveFailed':
    'The NASA Exoplanet Archive snapshot could not be read: this star is unavailable and nothing is assumed in its place.',
  'lab.e.starMissing':
    'This star has no published temperature or radius: no luminosity is calculated.',
  'lab.e.ctl.teff': 'Effective temperature: {v} K',
  'lab.e.ctl.radius': 'Radius: {v} solar radii',
  'lab.e.ctl.distance': 'Distance of the planet: {v}',
  'lab.e.ctl.albedo': 'Bond albedo: {v}',
  'lab.e.ctl.emissivity': 'Infrared emissivity: {v}',
  'lab.e.redist': 'Heat redistribution',
  'lab.e.redist.uniform': 'Uniform over the whole sphere',
  'lab.e.redist.dayside': 'Day side only (no transport to the night)',
  'lab.e.redist.substellar': 'Sub-stellar point (Sun overhead, hottest spot)',
  'lab.e.albedoNote':
    'The Bond albedo is the share of all the incoming power, over every wavelength and phase angle, that the planet sends back. It is not the geometric albedo (brightness at full phase relative to a flat white disc), another number that does not belong in this balance.',
  'lab.e.axisAlt':
    'Distance axis from 0.01 to 50 astronomical units with the habitable zone bands, the published planets and the scenario marker.',
  'lab.e.axisCap':
    'Log scale. Green bands: habitable zone, conservative (solid) and optimistic (dashed). Filled dots: published planets. Dashed diamond: your hypothetical planet. Blue dotted line: where the equilibrium temperature equals 273 K (freezing point of water) for your albedo.',
  'lab.e.hz': 'habitable zone',
  'lab.e.scenarioMark': 'scenario',
  'lab.e.auUnit': 'AU',
  'lab.e.au': '{v} AU',
  'lab.e.fluxAlt':
    'Flux received against distance, both logarithmic, with the habitable zone bands and the Earth’s flux as a reference line.',
  'lab.e.fluxCap':
    'Flux in units of the flux the Earth receives, against distance, both logarithmic: a straight line of slope −2, the inverse-square law.',
  'lab.e.earthRef': 'Earth = 1',
  'lab.e.spreadAlt':
    'The same light through a window at distance d, 2d and 3d covers 1, 4 and 9 windows.',
  'lab.e.spread.d': '{k}× the distance',
  'lab.e.spread.f': '{a}× the area, flux ×{f}',
  'lab.e.spreadCap':
    'Double the distance and the same energy spreads over four times the area: the flux falls to a quarter.',
  'lab.e.h.star': 'Star',
  'lab.e.h.planet': 'Hypothetical planet',
  'lab.e.h.zone': 'Habitable zone',
  'lab.e.h.earth': 'The Earth, as a check',
  'lab.e.h.bodies': 'Planets',
  'lab.e.f.teff': 'Effective temperature',
  'lab.e.f.radius': 'Radius',
  'lab.e.f.luminosity': 'Luminosity',
  'lab.e.f.luminosityNote':
    'Stefan-Boltzmann: L = R² (T / T☉)⁴, with the nominal solar values.',
  'lab.e.f.flux': 'Flux received',
  'lab.e.f.fluxNote':
    'Equal to {v} times the Earth’s flux, with {s0} W/m² as the reference.',
  'lab.e.f.fluxEarth': 'Flux relative to the Earth',
  'lab.e.earthFlux': '{v} × Earth',
  'lab.e.f.teq': 'Equilibrium temperature',
  'lab.e.f.teqNote':
    'The radiating area is {r} times the absorbing cross-section. This is not a surface temperature.',
  'lab.e.f.place': 'Position relative to the habitable zone',
  'lab.e.f.placeNote':
    'Being inside the zone is not a verdict of habitability: the zone assumes an Earth-mass planet with an Earth-like atmosphere.',
  'lab.e.place.tooHot': 'Closer than the optimistic inner edge',
  'lab.e.place.optimisticInner':
    'Between the optimistic and conservative inner edges',
  'lab.e.place.conservative': 'Inside the conservative zone',
  'lab.e.place.optimisticOuter':
    'Between the conservative and optimistic outer edges',
  'lab.e.place.tooCold': 'Beyond the optimistic outer edge',
  'lab.e.place.unknown': 'No zone calculated for this star',
  'lab.e.f.conservative': 'Conservative zone',
  'lab.e.f.optimistic': 'Optimistic zone',
  'lab.e.range': '{a} to {b}',
  'lab.e.f.edgeTemps': 'Equilibrium temperature at the edges: {a} and {b}.',
  'lab.e.zoneNote':
    'Edges from Kopparapu et al. (2014). The equilibrium temperature differs from one edge to the other and from one star to another: the zone is not a band between two temperatures.',
  'lab.e.zoneOutOfDomain':
    'The habitable zone is not calculated: the temperature {teff} K is outside the {min} to {max} K range where Kopparapu et al. (2014) is valid.',
  'lab.e.zoneMissing': 'The habitable zone cannot be calculated for this star.',
  'lab.e.kelvin': '{v} K',
  'lab.e.kelvinPlus': '{k} K ({c} {unit})',
  'lab.e.lsun': '{v} L☉',
  'lab.e.rsun': '{v} R☉',
  'lab.e.wm2': '{v} W/m²',
  'lab.e.f.earthTeq': 'Equilibrium temperature of the Earth',
  'lab.e.f.earthTeqNote':
    'Bond albedo {a} (NASA fact sheet), uniform redistribution. The same sheet prints {nasa} K for the black-body temperature, a value that matches an albedo of {b}, not the one printed beside it.',
  'lab.e.f.earthMeasured': 'Mean surface temperature of the Earth',
  'lab.e.f.earthMeasuredNote':
    'Measured (catalogue). The gap with the equilibrium temperature is not a calculation of the greenhouse effect: it only shows that an equilibrium temperature is not a surface temperature.',
  'lab.e.bodiesSunNote':
    'The same albedo and heat redistribution as above are applied to every planet. Their real Bond albedos are not in the catalogue, so these equilibrium temperatures are scenarios, not predictions for each planet.',
  'lab.e.f.distance': 'Distance from the star',
  'lab.e.f.measuredMean': 'Measured mean temperature',
  'lab.e.f.teqScenario': 'Equilibrium temperature (scenario)',
  'lab.e.f.teqScenarioNote':
    'With your albedo and redistribution, not the planet’s own.',
  'lab.e.f.meanFlux': 'Mean flux over the orbit',
  'lab.e.eccUnknown':
    'The eccentricity is not published: no circular orbit is assumed, so no mean flux is given.',
  'lab.e.noAxis': 'The semi-major axis is not published for this planet.',
  'lab.e.archiveCalc': 'Calculated by the archive',
  'lab.e.archivePublished': 'Published value',
  'lab.e.multiStar':
    'The system has {n} stars; the flux counts the host star alone.',
  'lab.e.source': 'NASA Exoplanet Archive, snapshot read on {date}. {citation}',
  'lab.e.announce':
    'Flux {flux} times the Earth’s, equilibrium temperature {teq} K, {place}.',
  'lab.e.assume1':
    'Equilibrium temperature: the planet absorbs (1 − A) of the flux on its cross-section and radiates as a grey body over the radiating area, with no atmosphere and no greenhouse effect.',
  'lab.e.assume2':
    'It is not a surface temperature: by this same calculation the Earth is at {teq} K at equilibrium and {measured} K measured.',
  'lab.e.assume2b':
    'It is not a surface temperature: by this same calculation the Earth is at {teq} K at equilibrium; its measured surface temperature is not available here.',
  'lab.e.assume3':
    'The habitable zone is the range where an Earth-mass planet with an N₂, CO₂ and H₂O atmosphere could keep liquid water (Kopparapu et al. 2014, valid from 2600 to 7200 K). A planet in it is not declared habitable.',
  'lab.e.assume4':
    'The inverse-square law holds for a point source seen from far away. The planet’s orbit is taken as a circle at its distance unless an eccentricity is published.',
  'lab.e.assume5':
    'A free star takes any temperature and radius, even combinations no real star has: it is a hypothetical scenario, drawn with a dashed mark. Real stars come from the NASA Exoplanet Archive snapshot, read only when you pick one.',
  'lab.e.assume6':
    'Reference constants: the nominal solar irradiance (IAU 2015 Resolution B3) and the Stefan-Boltzmann constant (CODATA 2018). They are not in the catalogue.',
  // ── fin du laboratoire ──
  // ── transit et phase (GAL-TRANSIT-PHASE-001) ──
  'tr.nominal':
    'Nominal calculation: an uncertainty is missing in the archive, so the times below carry none and must not be read as predictions.',
  'tr.frameOrigin':
    'The time is not barycentric (“{frame}”): it is not moved to the barycentre. That difference is covered by the systematic floor, an approximation, not an exact conversion.',
  'tr.consistencyCircular':
    'circular orbit assumed, eccentricity not published',
  'tr.geo.unknown':
    'The phase is not known at this date: the planet is not drawn.',
  'tr.geo.conj':
    'This planet is not detected in transit: no transit geometry is drawn.',
  'tr.geo.impossible':
    'The published impact parameter is at least 1 plus the radius ratio: with these values the planet never crosses the star, so they contradict a detected transit. Nothing is drawn.',
  'tr.lc.conj': 'No light curve: no transit is detected for this planet.',
  'tr.lc.impossible':
    'No light curve: the published geometry gives no transit.',
  'tr.lc.grazing':
    'Grazing transit: only part of the planet crosses the star, so the squared radius ratio would overestimate the depth. It is an upper bound here; a published depth is preferred when there is one.',
  'tr.geoMixed':
    'The geometric parameters come from different publications ({names}): their values may not be consistent with each other.',
  'tr.src': 'source',
  'tr.btn.prev.conj': 'Previous conjunction',
  'tr.btn.ref.conj': 'Reference conjunction',
  'tr.btn.next.conj': 'Next conjunction',
  'tr.nearest.conj': 'Nearest conjunctions (as seen from Earth)',
  'tr.kind.reference.conj': 'Reference conjunction (T0)',
  'tr.kind.calculated.conj': 'Calculated conjunction, past',
  'tr.kind.predicted.conj': 'Predicted conjunction, future',
  'tr.phaseKnown.conj':
    '{v} (0 = conjunction), ±{i} if T0 and period are independent, at most ±{b}',
  'tr.t0.conj': 'Reference time of conjunction (T0)',
  'tr.title': 'Transit and phase (computed)',
  'tr.intro':
    'Calculated from the ephemeris published in the NASA Exoplanet Archive. Galaxy holds no individual transit observations. The phase places the planet in TIME along its orbit; the orientation of the orbit in the sky is not published, so no 3D position is shown.',
  'tr.t0': 'Reference mid-transit time (T0)',
  'tr.t0Value': 'JD {jd} ({frame}), ±{s}',
  'tr.t0NoErr': 'JD {jd} ({frame}), uncertainty not published',
  'tr.period': 'Period used',
  'tr.periodValue': '{p} days, ±{s}',
  'tr.periodNoErr': '{p} days, uncertainty not published',
  'tr.source': 'Source of T0 and period',
  'tr.frameAssumed':
    'The archive gives only “{frame}”: the time scale or origin is assumed, and a systematic floor of {s} is added to the uncertainty.',
  'tr.conjunction':
    'The archive does not class this planet as detected in transit: the time above is a time of conjunction inferred from a fit, and the planet may not transit at all.',
  'tr.duration': 'Transit duration (first to last contact)',
  'tr.durationValue': '{v} hours',
  'tr.depth': 'Transit depth',
  'tr.depthValue': '{v} % of the starlight',
  'tr.ratio': 'Planet to star radius ratio',
  'tr.impact': 'Impact parameter',
  'tr.calc': '(calculated by the archive)',
  'tr.consistency': 'Duration implied by the published geometry',
  'tr.consistencyValue': '{v} hours ({d} % from the published duration)',
  'tr.consistencyWarn':
    'The published duration and geometry disagree by more than 25 %: they probably come from different publications, or the orbit is poorly constrained. The model below uses the published duration.',
  'tr.refuse.noT0':
    'No reference transit time is published for this planet: no phase can be computed.',
  'tr.refuse.noPeriod':
    'No orbital period is published: no phase can be computed.',
  'tr.refuse.noFrame':
    'The archive does not say in which time reference this time is given (BJD, JD, UTC, TDB): the phase is not computed.',
  'tr.refuse.mixed':
    'The reference time comes from {a} and the period from {b}, two different publications. Mixing them ignores how their errors are correlated and can shift a distant transit by many times its stated uncertainty: not computed.',
  'tr.unknownRef': 'an unidentified publication',
  'tr.when': 'Date and time (UTC)',
  'tr.btn.ref': 'Reference transit',
  'tr.btn.prev': 'Previous transit',
  'tr.btn.next': 'Next transit',
  'tr.btn.now': 'Now',
  'tr.phase': 'Phase',
  'tr.phaseKnown':
    '{v} (0 = mid-transit), ±{i} if T0 and period are independent, at most ±{b}',
  'tr.phaseUnknown':
    'Not known at this date: the uncertainty can reach {b} % of the orbit, above the 5 % threshold ({n} periods from T0). The planet is not drawn.',
  'tr.phaseNoSigma':
    'Nominal phase {v}, uncertainty unknown: the archive publishes no uncertainty for T0 or the period, so none can be propagated. It is not a prediction and is not drawn.',
  'tr.nearest': 'Nearest transits (as seen from Earth)',
  'tr.kind.reference': 'Reference (T0)',
  'tr.kind.calculated': 'Calculated, past',
  'tr.kind.predicted': 'Predicted, future',
  'tr.eventKnown': '{kind}: {date} UTC, ±{i} to ±{b}',
  'tr.eventRef': '{kind}: {date} UTC, ±{i}',
  'tr.eventNoSigma': '{kind}: {date} UTC, uncertainty cannot be computed',
  'tr.uncNote':
    'The uncertainty grows with the number of periods since T0. The first figure assumes T0 and the period are independent; the second assumes the worst correlation. The archive does not publish their covariance. Published uncertainties are often optimistic: in a sample of 7,554 pairs of publications of 5,143 planets, assuming every time is BJD_TDB, 7 to 10 % of predictions fell beyond three times the combined uncertainty. That describes this sample and these assumptions, not a guarantee for any planet.',
  'tr.unit.sec': '{v} s',
  'tr.unit.min': '{v} min',
  'tr.unit.hour': '{v} h',
  'tr.unit.day': '{v} d',
  'tr.geo.title': 'Transit geometry (model)',
  'tr.geo.alt':
    'Face-on view of the star with the path of the planet across it',
  'tr.geo.note':
    'Seen from Earth. The planet is drawn to scale (radius ratio {k}). The side of the star it crosses is arbitrary: the sign of the impact parameter is not published. Constant speed across the disc.',
  'tr.geo.tiny':
    'The planet is smaller than 2 pixels here: it is ringed so it can be found, not enlarged.',
  'tr.geo.out': 'At this date the planet is not in front of the star.',
  'tr.geo.in': 'The planet is crossing the star.',
  'tr.geo.none':
    'Impact parameter not published: the path across the star is not drawn.',
  'tr.lc.title': 'Simplified light curve (model, not a measurement)',
  'tr.lc.alt':
    'Model light curve: the star dims by {d} % for {h} hours around mid-transit',
  'tr.lc.note':
    'Trapezoid built from the published depth, duration, radius ratio and impact parameter. No limb darkening, no noise, no stellar variability.',
  'tr.lc.box':
    'Impact parameter or radius ratio not published: the dip is drawn as a box without ingress and egress.',
  'tr.lc.depthMismatch':
    'The published depth and the squared radius ratio differ by more than a factor 2; the published depth is drawn.',
  'tr.lc.none':
    'No light curve: the duration, or both the depth and the radius ratio, are not published.',
  'tr.lc.axisX': 'hours from mid-transit',
  'tr.lc.axisY': 'relative flux',
  // ── anneau de poussière (GAL-DUST-RINGS-001) ──
  'bi.ring.label': 'Main ring: how it is drawn',
  'bi.ring.hint':
    'The main ring is a sheet of dust grains. Galaxy draws it as the light those grains scatter toward you, from a published model fitted to Voyager and Galileo images (Brooks et al. 2004). Dust sends most of its light forward, so the ring is visible almost only when you look back toward the Sun through it, and it is always very faint.',
  'bi.ring.now':
    'Now: angle of diffusion {theta}° (0° is straight toward the Sun), ring seen {open}° above its plane, brightness I/F about {iof} (1 is a white surface in sunlight). {regime}.',
  'bi.ring.nowOutside':
    'Now: angle of diffusion {theta}°. {regime}: the ring is not drawn.',
  'bi.ring.regime.constrained':
    'Inside the angles measured by Voyager and Galileo (1.4 to 6.2°)',
  'bi.ring.regime.model':
    'Inside the model table (0.3 to 30°) but outside the measured angles',
  'bi.ring.regime.outside': 'Outside the model table (0.3 to 30°)',
  'bi.ring.missing':
    'Not drawn: the halo, the gossamer rings and the extension of Thebe (no particle size distribution has been fitted for them, and the one of the main ring would not apply), the radial structure of the main ring and its thickness. The model holds the dust only, and its table stops at 30° of diffusion.',
  'bi.ring.assisted': 'Assisted view (brightness ×{gain})',
  'bi.ring.assistedNote':
    'An instrument aid, not what an eye or a camera at normal exposure would show: it multiplies the ring’s brightness so that it can be seen. The dependence on the viewing angle stays the measured one. It is off each time you open this card.',
  'bi.ring.centre':
    'The reading above is taken toward the centre of the planet; the image itself is computed at every point of the ring, from the real angle at that point.',
  'bi.ring.sources': 'Sources',

  // ---- GAL-EXOPLANET-PERMALINK-001 : l'instant du panneau de transit dans l'adresse
  'tr.addr.refused':
    'The date and time in the link were not applied: this planet has no ephemeris that can be propagated, so no instant is kept for it.',
  // Entrée d'une visite guidée depuis le casque (GAL-XR-TOUR-ENTRY-001), ajoutées en fin de fichier.
  'webxr.time.row': 'Time ›',
  'webxr.time.title': 'Time',
  'webxr.time.faster': 'Faster',
  'webxr.time.slower': 'Slower, then into the past',
  'webxr.time.realtime': 'Real time',
  'webxr.time.paused': 'Paused',
  'webxr.menu.return': 'Return to the previous place',
  'webxr.menu.closeTour': 'Close the tour',
  'webxr.menu.tours': 'Guided tours ›',
  'webxr.menu.toursTitle': 'Guided tours',
  'webxr.menu.toursHint': 'Trigger: start · (partial): some steps skipped',
  'webxr.menu.next': 'More tours ›',
  'webxr.menu.prev': '‹ Previous tours',
  'webxr.menu.back': 'Back to destinations',
  'webxr.menu.partial': '(partial)',
  'ds.title': 'Deep space: from the sky to distances',
  'ds.back': 'Back to the solar system',
  'ds.backSky': 'See in the sky',
  'ds.reset': 'Reset the view',
  'ds.level.near': 'Nearby clusters (0.5 kpc)',
  'ds.level.galaxy': 'The Milky Way (15 kpc)',
  'ds.level.group': 'The Local Group (1 Mpc)',
  'ds.level.virgo': 'Virgo Cluster (20 Mpc)',
  'ds.level.announce': 'Scale: {name}',
  'ds.list': 'Objects with a published distance',
  'ds.listItem': '{name} · {distance}',
  'ds.selected': 'Selected object',
  'ds.noSelection': 'Choose an object in the list or on the scene.',
  'ds.field': 'Field width at the Sun: {value} ({ly} light-years)',
  'ds.symbolic':
    'Symbols: points have a constant screen size, never a real size. The blue circles are distance scales in the galactic plane. The pale circle around an object is its catalogue major axis converted into a length at its distance, seen face-on from the Sun. It converts an angle: it is neither the shape nor the true size of the object. The golden segment along the line of sight is the published uncertainty on the distance.',
  'ds.frame':
    'Frame: the Sun at the origin, galactic axes (x toward the Galactic centre), one scene unit is one kiloparsec. The solar system scene is not scaled into this view.',
  'ds.help':
    'Drag to rotate, wheel or + and - to zoom, arrows to rotate, Escape to go back.',
  'ds.sun': 'Sun',
  'ds.centre': 'Galactic centre · {distance}',
  'ds.ring': '{value} {unit}',
  'ds.card.direction': 'Galactic direction',
  'ds.card.directionValue': 'l = {l}°, b = {b}°',
  'ds.card.apparent': 'Apparent size (catalogue)',
  'ds.card.apparentValue': '{arcmin} arcminutes, about {moons} Moons',
  'ds.card.distance': 'Distance',
  'ds.card.distanceValue': '{distance} {err} ({ly} light-years)',
  'ds.card.nature': 'Nature of the distance',
  'ds.card.method': 'Method',
  'ds.card.applies': 'Applies to',
  'ds.card.extent': 'Converted extent',
  'ds.card.extentNote':
    'Catalogue major axis × distance. A conversion of an angle, not the true size of the system.',
  'ds.card.depth': 'Depth along the line of sight',
  'ds.card.depthValue':
    'up to {value} {unit}; the distance given is that of the centre',
  'ds.card.errUnspecified':
    'The source gives this ± without saying whether it is an error or a spread.',
  'ds.card.reference': 'Reference',
  'ds.card.referenceValue': '{authors} ({year}), doi:{doi}',
  'ds.card.read':
    'Value read in the cited article on {date}. No catalogue is redistributed.',
  'ds.card.skyOnly':
    'The sky catalogue gives a direction and an angle only. This object has a published distance, so it is placed in space.',
  'ds.nature.geometric':
    'Geometric (a direct measurement, no luminosity assumed)',
  'ds.nature.standard-candle':
    'Standard candle (luminosity calibrated on a geometric distance)',
  'ds.nature.combined': 'Combination of several methods',
  'ds.method.vlba-parallax': 'Parallax measured with a radio telescope network',
  'ds.method.gaia-mean-parallax':
    'Mean parallax of the cluster members (Gaia DR2)',
  'ds.method.multi-method-mean':
    'Mean of parallaxes, kinematics, subdwarfs, star counts and literature',
  'ds.method.eclipsing-binaries': 'Eclipsing binary stars',
  'ds.method.cepheids': 'Cepheid variable stars',
  'ds.method.stellar-orbit': 'Orbit of a star around the central black hole',
  'ds.method.hst-parallax': 'Parallax measured by the Hubble telescope',
  'ds.method.red-giant-tip': 'Tip of the red giant branch',
  'ds.method.blue-supergiants':
    'Blue supergiants (brightness deduced from their spectrum)',
  'ds.method.surface-brightness-fluctuations':
    'Surface brightness fluctuations',
  'ds.method.maser-disc':
    'Orbits of a maser disc around the central black hole',
  'ds.of.central-star': 'the central star',
  'ds.of.pulsar': 'the pulsar at its centre',
  'ds.arm.three-kpc': '3 kpc arm',
  'ds.arm.norma': 'Norma arm',
  'ds.arm.scutum-centaurus': 'Scutum-Centaurus arm',
  'ds.arm.sagittarius-carina': 'Sagittarius-Carina arm',
  'ds.arm.local': 'Local (Orion) arm',
  'ds.arm.perseus': 'Perseus arm',
  'ds.arm.outer': 'Outer arm',
  'ds.arms.note':
    'Spiral arms: lines fitted by the authors to the radio-measured distances of {stars} young massive stars, with the centre at {centre} kpc. The band is their scatter (one standard deviation). Only the part where stars have been measured is drawn: the far side of the Milky Way is empty for lack of measurements, not for lack of arms.',
  'ds.of.young-stars': 'the young stars of the cluster',
  'ds.of.members': 'the members of the cluster',
  'ds.of.cluster': 'the cluster',
  'ds.of.galaxy': 'the galaxy',
  'ds.of.galaxy-centre': 'the centre of the galaxy',
  'ds.of.sgra': 'the central black hole',
  'ds.opened': 'Deep space view opened',
  'ds.selectedAnnounce': '{name}, {distance}',
  'ds.unknownObject':
    'This object has no published distance here: the view opens without a selection.',
  'ds.dataUnavailable':
    'The deep sky catalogue could not be read: the view stays closed.',
  'ds.unavailable':
    'The deep space view cannot open: the graphics context was lost.',
  'ds.visit.start': 'Guided tour: from the sky to a length',
  'ds.visit.progress': 'Step {n} of {total}',
  'ds.visit.prev': 'Previous',
  'ds.visit.next': 'Next',
  'ds.visit.leave': 'Leave the tour',
  'ds.visit.resume': 'Resume the tour',
  'ds.visit.paused': 'The tour is paused: the view is free.',
  'ds.visit.kinds': 'What each piece of information is',
  'ds.visit.kind.catalogued':
    'Catalogued: the direction and the apparent size (OpenNGC).',
  'ds.visit.kind.measured':
    'Measured: the distance and its uncertainty, from the cited article.',
  'ds.visit.kind.computed':
    'Computed: the length an angle covers at that distance.',
  'ds.visit.kind.illustrative':
    'Illustrative: the points, circles and lines of the scene.',
  'ds.visit.s.direction.title': 'Start from the sky: a direction and an angle',
  'ds.visit.s.direction.body':
    'In the sky, {name} spans {arcmin} arcminutes, about {moons} Moons. That is an angle and nothing more: the same angle can be a small object nearby or a large one far away. The white line is its direction seen from the Sun.',
  'ds.visit.s.distance.title': 'Add a distance',
  'ds.visit.s.distance.body':
    'The published distance of {name} is {distance} {err}, or {ly} light-years. The golden segment is that uncertainty. A direction and a distance together place the object in space.',
  'ds.visit.s.length.title': 'Turn the angle into a length',
  'ds.visit.s.length.body':
    '{arcmin} arcminutes at {distance} cover {extent}. This is the catalogue major axis converted into a length, drawn as the pale circle seen face-on. It is not the true size of the object, whose edge depends on how it is measured.',
  'ds.visit.s.clusters.title': 'Two globular clusters',
  'ds.visit.s.clusters.body':
    '{name} appears {arcmin} arcminutes wide, {name2} {arcmin2}. Their distances, {distance} and {distance2}, change the comparison: converted, that is {extent} against {extent2}. The distance of a cluster here is a combination of several methods.',
  'ds.visit.s.galaxies.title': 'Bigger in the sky is not bigger in space',
  'ds.visit.s.galaxies.body':
    '{name} looks larger in the sky ({arcmin} arcminutes against {arcmin2} for {name2}) but is {nearerBy} times nearer. Converted, that is {extent} against {extent2}: the apparent size is an angle, and the angle depends on the distance.',
  'ds.visit.s.recap.title': 'Four kinds of information',
  'ds.visit.s.recap.body':
    'A direction and an angle come from a catalogue of the sky. A distance comes from a measurement, with its uncertainty and its nature: here {name} is at {distance}. A length is computed from the two. The points and circles are only drawn to help you read them.',
  'deep.card.openSpace': 'See in space',
  'deep.card.frame': 'Frame in the field of view',
  'deep.card.unframe': 'Restore the field of view',
  'deep.card.framed': 'Field of view set to {fov} degrees to frame the object',
  'deep.card.unframed': 'Field of view restored',
  'deep.card.distanceSource':
    'Distance: {ref}, read on {date}. The catalogue itself has none.',
  'measure.title': 'Measure the relief',
  'measure.trigger': 'Measure the relief',
  'measure.trigger.note':
    'Pick two points on the surface and read the distance, the elevation profile and the slopes, from the published elevation data.',
  'measure.hint.pickA':
    'Click the surface to place point A, or enter coordinates below.',
  'measure.hint.pickB': 'Now click point B.',
  'measure.hint.restart': 'A new click starts again from a new point A.',
  'measure.noSource':
    'The relief of this body is not loaded. Move closer to its surface (within about eight radii) with the surface imagery switched on.',
  'measure.approach': 'Move closer',
  'measure.pointA': 'Point A',
  'measure.pointB': 'Point B',
  'measure.coords': 'Enter coordinates',
  'measure.apply': 'Measure between these points',
  'measure.undo': 'Remove the last point',
  'measure.clear': 'Clear',
  'measure.busy': 'Reading the elevation data…',
  'measure.error.samePoint': 'The two points are the same.',
  'measure.error.antipodal':
    'The two points are opposite each other: the shortest path is not defined. Move one of them.',
  'measure.error.noRelief': 'No elevation data covers these points.',
  'measure.error.read': 'The elevation data could not be read. Try again.',
  'measure.row.distance': 'Distance on the reference surface',
  'measure.row.distance.form':
    'The body is flattened by {pct} %: the figure of the body is used, along the great circle between the points.',
  'measure.row.straight': 'Straight line through space',
  'measure.row.profile': 'Length along the relief',
  'measure.row.delta': 'Elevation difference (B minus A)',
  'measure.row.delta.detail': 'A: {a}, B: {b}',
  'measure.row.min': 'Lowest point',
  'measure.row.max': 'Highest point',
  'measure.row.at': 'at {distance} from A',
  'measure.row.slopeNet': 'Average slope, A to B',
  'measure.row.slopeMax': 'Steepest slope',
  'measure.row.slopeMax.detail': 'between samples {baseline} apart',
  'measure.unavailable': 'unavailable',
  'measure.why.gaps': 'Part of the profile has no measurement.',
  'measure.why.endpoint': 'One of the two points has no measurement.',
  'measure.why.none': 'No point of the profile has a measurement.',
  'measure.why.underResolved': 'The points are closer than the resolution.',
  'measure.res.native': 'Source data: one value every {value}',
  'measure.res.nativeUnknown': 'Source data: resolution not declared',
  'measure.res.served': 'Served grid: one node every {value}',
  'measure.res.quantum': 'Stored value step: {value}',
  'measure.res.effective':
    'Effective resolution: {value} (profile samples every {step})',
  'measure.ref.sphere':
    'Heights are counted above a reference sphere of radius {radius}, the one the data are published against. It is not a sea level.',
  'measure.ref.ellipsoid':
    'Heights are counted above the reference ellipsoid of the body ({axes} km). It is neither a sea level nor a geoid.',
  'measure.ref.relative':
    'The source ties these heights to no global level: each relief area is set on its own median. Compare heights within one area, never between two.',
  'measure.ref.geoid':
    'The data also contain the geoid undulation ({low} to {high}): at sea level a height reads that value, not zero.',
  'measure.cov.transition':
    '{count} samples lie in a transition toward the reference surface: interpolated, not measured.',
  'measure.cov.none':
    '{count} samples have no measurement: no height is given for them.',
  'measure.cov.unavailable': '{count} samples could not be read.',
  'measure.limit.underResolved':
    'The two points are closer than the resolution: their heights are given, no slope.',
  'measure.limit.levelReduced':
    'A long profile: the finest level of data was not read, to bound the number of requests, so the resolution is coarser than the best available.',
  'measure.limit.budget':
    'Points not read: {count} of {total}. The {max} data requests that one measure is allowed were already spent, so no height is given for them.',
  'measure.limit.filled':
    'About {pct} % of this product is filled where nothing was measured. The filled cells are not located, so a point may be one of them.',
  'measure.exaggeration': 'Vertical scale exaggerated {factor} times',
  'measure.section.resolution': 'Resolution',
  'measure.section.reference': 'Reference of the heights',
  'measure.section.limits': 'Good to know',
  'measure.chart.label':
    'Elevation profile, {distance} long, from point A to point B. Use the left and right arrow keys to move along it.',
  'measure.chart.cursor': '{distance} from A: {height} ({coords})',
  'measure.chart.cursor.none': '{distance} from A: no measurement ({coords})',
  'measure.table.summary': 'Values along the profile',
  'measure.table.distance': 'Distance from A',
  'measure.table.height': 'Height',
  'measure.table.nature': 'Nature',
  'measure.nature.measured': 'measured',
  'measure.nature.transition': 'transition',
  'measure.nature.none': 'no measurement',
  'measure.nature.unavailable': 'unavailable',
  'measure.source': 'Elevation data: {title}',
  'measure.credit': 'Credit: {credit}',
  'measure.announce.point': 'Point {which} placed at {coords}.',
  'measure.announce.result':
    'Distance {distance}, elevation difference {delta}.',
  'measure.announce.cleared': 'Measurement cleared.',
  // ── l'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002) ──
  'lab.exp.trip': 'Leave for another planet',
  'lab.exp.trip.blurb':
    'When to leave for Mars, how long the trip lasts, and how fast to go.',
  'lab.trip.intro':
    'A spacecraft does not fly straight to a planet. It leaves with one push, then coasts around the Sun until it meets the planet, which has moved in the meantime. You can only leave when the two planets are well placed.',
  'lab.trip.from': 'Leave from',
  'lab.trip.to': 'Go to',
  'lab.trip.probe': 'Or replay a real probe',
  'lab.trip.probe.none': 'No probe',
  'lab.trip.windows': 'Good days to leave',
  'lab.trip.wait':
    '{from} and {to} return to the same positions relative to each other every {n} months or so. Miss a good day, and you wait for the next one.',
  'lab.trip.answer': 'Leave on {depart}, arrive on {arrive}: {days} of travel.',
  'lab.trip.days': '{n} days',
  'lab.trip.years': '{n} years',
  'lab.trip.boost': 'From an orbit {km} km up, you must add {v} km/s.',
  'lab.trip.best': 'This is the cheapest day of this meeting.',
  'lab.trip.more': 'That is {p}% more speed to make up than on the best day.',
  'lab.trip.never':
    'That is {x} times the speed to make up on the best day: no rocket today can do it.',
  'lab.trip.real.same':
    '{name} really left that day: the very day this calculation prefers.',
  'lab.trip.real.after':
    '{name} really left that day, {n} days after the day this calculation prefers.',
  'lab.trip.real.before':
    '{name} really left that day, {n} days before the day this calculation prefers.',
  'lab.trip.play': 'Play the trip',
  'lab.trip.voyage': '{date}, day {n} of the trip',
  'lab.trip.mapNote':
    'Seen from above the planets’ orbits. The orbits and the path are to scale, the planets are drawn much larger.',
  'lab.trip.mapAlt':
    'The path from {from} to {to} around the Sun, seen from above: {days}.',
  'lab.trip.mark.depart': '{world}, departure',
  'lab.trip.mark.arrive': '{world}, arrival',
  'lab.trip.chartTitle':
    'Speed to make up depending on the day you leave, in km/s',
  'lab.trip.chartNote':
    'The low points are the good days. The line stops where it would take more than {x} times the best speed.',
  'lab.trip.chartAlt':
    'Curve of the speed to make up for each departure day. Low points: {dates}.',
  'lab.trip.tip': '{date}: {v} km/s',
  'lab.trip.departure': 'Departure: {date}',
  'lab.trip.earlier': 'Earlier dates',
  'lab.trip.later': 'Later dates',
  'lab.trip.backTitle': 'And the way back?',
  'lab.trip.searching': 'Looking for the way back…',
  'lab.trip.back':
    'The planets have to be well placed again: wait {wait} at the destination ({world}), leave on {depart}, get home on {arrive}. The whole expedition: {total}.',
  'lab.trip.a.coast':
    'One push at the start, then only the Sun’s pull. Real probes correct their course a few times on the way.',
  'lab.trip.a.flyby':
    'No help from another planet on the way. Going past Venus or Jupiter can save a lot of speed: Cassini and Galileo did so. That is why Uranus and Neptune are not offered here.',
  'lab.trip.a.cost':
    'The speed to make up is the difference with the first planet at the start plus the difference with the second on arrival. The best day is the one where this sum is smallest; a real mission also weighs the season, the landing site and the rocket.',
  'lab.trip.a.landing':
    'Leaving the ground and landing are not counted: only the journey between two orbits.',
  'lab.trip.a.sizes':
    'The planets’ positions are the real ones, day by day; the arrival dates of the real probes are those of their files in Galaxy.',
  // ── devant le Soleil (lot 65) ──
  'lab.exp.transit': 'In front of the Sun',
  'lab.exp.transit.blurb':
    'A planet sometimes crosses the face of the Sun. Replay any crossing from 1600 to 2200, from the place you choose.',
  'lab.card.transits': 'In front of the Sun',
  'transit.safety':
    'Never look at the real Sun without a filter made for it, not even for a second: it burns the eye without hurting. Here there is no danger.',
  'transit.which': 'Which crossing',
  'transit.group.earth': 'The Earth seen from Mars',
  'transit.theEarth': 'The Earth',
  'transit.from': 'Seen from',
  'transit.centre': 'The centre of the Earth',
  'transit.compare': 'Compare with',
  'transit.compare.none': 'No other place',
  'transit.places.history': 'Places with a story',
  'transit.places.cities': 'Cities',
  'transit.place.tahiti': 'Tahiti, Point Venus',
  'transit.place.vardo': 'Vardø, north of Norway',
  'transit.place.hoole': 'Much Hoole, England',
  'transit.place.paris': 'Paris',
  'transit.north': 'North',
  'transit.skyTop': 'up in the sky',
  'transit.nowAt': '{place}, {day}, {time} local time.',
  'transit.nowCentre':
    '{day}, {time}, as if seen from the centre of the Earth.',
  'transit.nowMars': '{day}, {time}, seen from Mars.',
  'transit.sunUp': 'The Sun stands {deg}° above the horizon.',
  'transit.sunLow': 'The Sun is on the horizon.',
  'transit.sunDown': 'The Sun is below the horizon: nothing can be seen.',
  'transit.where.on': '{planet} is in front of the Sun.',
  'transit.where.edge': '{planet} is crossing the edge.',
  'transit.where.off': '{planet} is beside the Sun.',
  'transit.play': 'Play the crossing',
  'transit.time': 'Time: {time}',
  'transit.steps': 'Step by step',
  'transit.step.first': 'the planet touches the edge',
  'transit.step.second': 'it is wholly on the Sun',
  'transit.step.middle': 'the middle',
  'transit.step.third': 'it touches the other edge',
  'transit.step.fourth': 'it has left the Sun',
  'transit.step.night': 'Sun below the horizon',
  'transit.span': '{m} min {s} s',
  'transit.spanH': '{h} h {m} min {s} s',
  'transit.spanOne': 'From one edge to the other: {span}.',
  'transit.spanBoth':
    'From one edge to the other: {span} from {place}, {span2} from {other}. The two places do not see the planet at the same spot on the Sun.',
  'transit.missed':
    'From here, the planet passes just beside the Sun without touching it.',
  'transit.story.1631m':
    'The first crossing anyone ever saw. Kepler had predicted it, but he had died the year before. In Paris, Pierre Gassendi was watching.',
  'transit.story.1631v':
    'One month after Mercury, Gassendi looked for Venus and saw nothing: in Paris the Sun was not up. Choose Paris to check.',
  'transit.story.1639':
    'A young Englishman, Jeremiah Horrocks, had worked out this crossing a month before. He and his friend William Crabtree seem to be the only two people who saw it. Look from Much Hoole: the Sun sets in the middle of it.',
  'transit.story.1761':
    'Scholars travelled across the world to time it. Edmond Halley had explained why: two distant places do not see Venus cross the Sun in the same time, and the difference gives the distance to the Sun.',
  'transit.story.1769':
    'James Cook sailed to Tahiti for these six hours. “Not a cloud was to be seen the whole day”, he wrote. At the same time Maximilian Hell was watching from the far north of Norway, under the midnight Sun.',
  'transit.story.2012':
    'The last time Venus crossed the Sun. The next one is in December 2117: almost nobody alive in 2012 will see it.',
  'transit.story.earth':
    'From Mars, it is the Earth that crosses the Sun, and sometimes the Moon beside it, four times narrower. Nobody has seen it yet.',
  'transit.story.past':
    '{planet} crossed the Sun on {day}. Choose a place to know whether the Sun was up there.',
  'transit.story.ahead':
    '{planet} will cross the Sun on {day}. Choose a place to know whether it will be seen there.',
  'transit.method.title': 'Measure the distance to the Sun, as in 1769',
  'transit.method.intro':
    'Venus took longer to cross the Sun seen from Norway than seen from Tahiti. The closer the Sun, the bigger this difference. Move the slider until the calculation gives what the observers measured.',
  'transit.method.slider': 'If the Sun were {n} million km away',
  'transit.method.col.what': 'Norway’s extra time',
  'transit.method.col.measured': 'Measured in 1769',
  'transit.method.col.computed': 'At this distance',
  'transit.method.whole': 'From edge to edge',
  'transit.method.inside': 'Venus wholly on the Sun',
  'transit.method.tooNear':
    'The calculated differences are too big: the Sun must be farther.',
  'transit.method.tooFar':
    'The calculated differences are too small: the Sun must be closer.',
  'transit.method.between':
    'One difference is too big, the other too small: the answer is around here.',
  'transit.method.hit':
    '{n} million km: this is what the measurement “{what}” gives.',
  'transit.method.note':
    'The two measurements disagree: about {a} and {b} million km. The true distance, {real} million km, lies between them. The edge of Venus seems to stick to the edge of the Sun, and nobody knew exactly when to stop the clock. By combining several places, the astronomers of the time found from 150 to 156 million km.',
  'transit.a.times':
    'The times are calculated, with the positions of the planets given by NASA’s JPL. They match NASA’s own lists to within two minutes up to 2060.',
  'transit.a.future':
    'After 2060 the time may be off by several minutes: nobody can predict exactly how the Earth’s rotation will slow down.',
  'transit.a.size':
    'The planet is drawn at its true size. Mercury is only a dot: a circle helps you find it.',
  'transit.a.spots':
    'The sunspots are those counted that day, from 1874 on. Before that, and for the future, the disk is left bare.',
  'transit.a.air':
    'The picture does not show clouds, nor the air that flattens the Sun near the horizon.',
  'transit.sources':
    'Sources: positions from JPL Horizons; lists of crossings from',
  'transit.sources1769': 'Times of 1769:',
  // ── fin devant le Soleil ──
  'lab.exp.sky': 'The sky from a place',
  'lab.exp.sky.blurb':
    'Stand on the ground of a world and look up: what is in the sky, where, and when the Sun rises.',
  'lab.sky.intro':
    'Choose a world and a place, then drag the view to turn your head. Everything is at its real place and its real size.',
  'lab.sky.world': 'World',
  'lab.sky.place': 'Place',
  'lab.sky.custom': 'Another place…',
  'lab.sky.lat': 'Latitude',
  'lab.sky.lon': 'Longitude',
  'lab.sky.time': 'Time, over one day of this place',
  'lab.sky.now': 'Scene date',
  'lab.sky.toRise': 'Sunrise',
  'lab.sky.toSet': 'Sunset',
  'lab.sky.at':
    '{time}. Solar time of the place: {hour}:{minute}, noon when the Sun is highest.',
  'lab.sky.direction': 'You are facing {wind}',
  'lab.sky.height': 'Look up: {deg}',
  'lab.sky.rise': 'Sunrise:',
  'lab.sky.set': 'Sunset:',
  'lab.sky.sunAt': '{time}, towards the {wind}',
  'lab.sky.noRise': 'The Sun does not rise during this whole day: polar night.',
  'lab.sky.noSet': 'The Sun does not set during this whole day: polar day.',
  'lab.sky.dayHours': 'From one noon to the next: {v} hours.',
  'lab.sky.dayDays': 'From one noon to the next: {v} Earth days.',
  'lab.sky.up': 'Above the horizon',
  'lab.sky.down': 'Below the horizon',
  'lab.sky.none': 'Only the stars.',
  'lab.sky.where': '{deg} up, towards the {wind}',
  'lab.sky.moons': '{v} times as wide as our full Moon',
  'lab.sky.drowned': 'hidden by daylight',
  'lab.sky.chart': 'The sky towards the {wind}. Above the horizon: {list}.',
  'lab.sky.air.none':
    'No air here to speak of: the sky is black even in full daylight.',
  'lab.sky.air.clear': 'By day, the air lit by the Sun hides the stars.',
  'lab.sky.air.dust':
    'By day, the dust in the air makes the sky ochre and hides the stars.',
  'lab.sky.air.veiled':
    'From this ground, haze or clouds hide everything: you would never see these bodies. The view shows the sky without them.',
  'lab.sky.assume1':
    'The ground is taken as flat and bare: no hill, no crater rim, no building.',
  'lab.sky.assume2':
    'The Sun rises when its upper edge crosses the horizon. On Earth, the air lifts it, and the usual almanac rule is applied; elsewhere this effect is left out.',
  'lab.sky.assume3':
    'Discs have their real width. Stars and distant planets are points: they are drawn larger so you can see them. The rings of Saturn are not drawn.',
  'lab.sky.assume4':
    'Only what the naked eye could see is listed. Brightness is worked out from the share of light each world reflects.',
  'lab.sky.eight.title': 'The Sun’s figure eight',
  'lab.sky.eight.intro':
    'Look at the Sun every day at the same time by the clock: in one year it draws a figure eight in the sky. On Mars, it draws a drop.',
  'lab.sky.eight.day': 'Part of the year elapsed since the day shown',
  'lab.sky.eight.hour': 'Time by the clock',
  'lab.sky.eight.high': '{day}: the Sun is {deg} high,',
  'lab.sky.eight.under': '{day}: the Sun is below the horizon ({deg}),',
  'lab.sky.eight.ahead': '{minutes} min ahead of the clock.',
  'lab.sky.eight.behind': '{minutes} min behind the clock.',
  'lab.sky.eight.onTime': 'in step with the clock.',
  'lab.sky.eight.range':
    'Over the year: up to {ahead} min ahead, up to {behind} min behind, and {tall} between the highest and the lowest.',
  'lab.sky.eight.chart':
    'The places of the Sun in the sky of {world}, every day of the year at the same time',
  'lab.sky.eight.spring': 'spring',
  'lab.sky.eight.summer': 'summer',
  'lab.sky.eight.autumn': 'autumn',
  'lab.sky.eight.winter': 'winter',
  'lab.sky.eight.why':
    'Two causes. The axis of the planet is tilted: the Sun climbs in summer and sinks in winter, and this alone draws an even figure eight. The orbit is oval: the planet moves faster when it is near the Sun. The orbit of the Earth is almost round, so one loop is only bigger than the other. That of Mars is much more oval: the small loop disappears.',
  'lab.sky.eight.limits':
    'The two skies are at the same latitude and on the same scale. The clock here has no time zone and no summer time: noon is the middle of the average day of the place. The minutes of Mars are those of its own day, divided into 24 hours. The Sun is drawn larger than it is.',
  'lab.sky.mars.title': 'A dust storm seen from the ground',
  'lab.sky.mars.intro':
    'Three rovers photographed the Sun, day after day, to measure the dust above them. Here is the same place at the same hour, late afternoon, facing the Sun: on the left a clear day, on the right the day you choose. At thickness 1, 37% of the light coming straight down gets through without touching a grain.',
  'lab.sky.mars.rover': 'Measured by',
  'lab.sky.mars.slider': 'Day',
  'lab.sky.mars.worst': 'Thickest day measured',
  'lab.sky.mars.last': 'The day of the 10.8',
  'lab.sky.mars.day': '{day} (day {sol} of the mission).',
  'lab.sky.mars.thick': 'Thickness {tau}.',
  'lab.sky.mars.said':
    'Thickness {tau}, given by the rover’s team; the archive stops five days earlier.',
  'lab.sky.mars.share':
    'Share of the direct Sun that reaches the ground: {share}.',
  'lab.sky.mars.under': 'less than {v}',
  'lab.sky.mars.energy': 'What Opportunity’s panels still produced, June 2018',
  'lab.sky.mars.power': '{day}: thickness {tau}, {v} watt-hours',
  'lab.sky.mars.here': 'On {day}, {rover} measured a thickness of {tau} here.',
  'lab.sky.mars.limits':
    'The thickness is measured, in near-infrared light. The share of direct Sun follows from it. How dark the sky looks is calculated, for grains that send back 94% of the light they receive, and the ochre is a chosen colour.',
  'lab.sky.mars.panels':
    'The thicknesses the team gave day by day are not quite those of the archive, recomputed in December 2018. The panels lost more than the sky did: dust also settled on them.',
  'lab.sky.mars.sources': 'Measurements and energy:',
  'lab.sky.mars.read': 'Read on {date}.',
  'lab.sky.mars.failed': 'The rovers’ measurements could not be loaded.',
  'lab.sky.here': 'See the sky from here',
  'lab.sky.wind.n': 'north',
  'lab.sky.wind.ne': 'north-east',
  'lab.sky.wind.e': 'east',
  'lab.sky.wind.se': 'south-east',
  'lab.sky.wind.s': 'south',
  'lab.sky.wind.sw': 'south-west',
  'lab.sky.wind.w': 'west',
  'lab.sky.wind.nw': 'north-west',
  'lab.sky.short.n': 'N',
  'lab.sky.short.ne': 'NE',
  'lab.sky.short.e': 'E',
  'lab.sky.short.se': 'SE',
  'lab.sky.short.s': 'S',
  'lab.sky.short.sw': 'SW',
  'lab.sky.short.w': 'W',
  'lab.sky.short.nw': 'NW',
  'lab.exp.atmosphere': 'Atmospheric profiles',
  'lab.exp.atmosphere.blurb':
    'Follow the pressure and temperature measured by the Galileo probe in Jupiter and by the Huygens probe in Titan, one published sample at a time, then compare the two at the same pressure.',
  'lab.a.worlds': 'World shown',
  'lab.a.compare': 'Compare at equal pressure',
  'lab.a.loading': 'Reading the profile…',
  'lab.a.unavailable': 'No measured profile is available for this world.',
  'lab.a.loadFailed':
    'The profile could not be read. Choose the world again to retry.',
  'lab.a.chartLabel':
    'Diagram of the {body} profile: temperature on the left, {other} on the right, and a schematic column along the vertical axis. Sample {n} of {total} is selected.',
  'lab.a.word.pressure': 'pressure',
  'lab.a.word.altitude': 'altitude',
  'lab.a.axis': 'Vertical axis',
  'lab.a.axis.altitude': 'Altitude',
  'lab.a.axis.pressure': 'Pressure (logarithmic)',
  'lab.a.view': 'Part shown',
  'lab.a.view.all': 'Whole profile',
  'lab.a.view.lower': 'Lower part',
  'lab.a.columnNote':
    'The column is a diagram. Its height follows the vertical axis and its colour follows the measured temperature, from the coldest to the hottest sample on a logarithmic scale. Its width means nothing and nothing in it is to scale.',
  'lab.a.legend.range':
    'Colour: {cold} (coldest sample) to {hot} (hottest sample)',
  'lab.a.legend.solid': 'Solid line: published samples',
  'lab.a.legend.dashed':
    'Dashed line: fitted to a model, not measured point by point',
  'lab.a.legend.gap': 'Hatched band: no published sample',
  'lab.a.refLine.bar1': 'Level of 1 bar',
  'lab.a.refLine.ground': 'Ground',
  'lab.a.sampleOf': 'Sample {n} of {total}',
  'lab.a.position': 'Position in the profile',
  'lab.a.positionValue': 'Sample {n} of {total}, {altitude}, {pressure}',
  'lab.a.step.prev': 'Sample above',
  'lab.a.step.next': 'Sample below',
  'lab.a.play': 'Play the descent',
  'lab.a.pause': 'Pause',
  'lab.a.replay': 'Play again from the top',
  'lab.a.playNote':
    'The playback moves down the diagram at a constant display speed, {seconds} s from top to bottom. It says nothing about the time the probe took: no time is published here for each sample.',
  'lab.a.noMotion':
    'Playback is off because your system asks for reduced motion. The slider, the arrow keys and the landmarks do the same job.',
  'lab.a.altitude.bar1': 'Altitude from the 1-bar level',
  'lab.a.altitude.ground': 'Height above the ground',
  'lab.a.nature': 'Nature of the value',
  'lab.a.nature.entry': 'Entry profile, reduced by the instrument team',
  'lab.a.nature.fitted': 'Fitted to the dry adiabat, not a measured point',
  'lab.a.nature.descent': 'Measured during the descent',
  'lab.a.nature.surface': 'Measured on the ground',
  'lab.a.published': 'A published sample, never an interpolation.',
  'lab.a.gapNote':
    'No sample is published between {upper} and {lower}: the entry profile ends and the descent profile starts. The curves are broken there.',
  'lab.a.landmarks': 'Landmarks',
  'lab.a.mark.top': 'Top of the profile',
  'lab.a.mark.pressure': 'Nearest to {pressure}',
  'lab.a.mark.coldest': 'Coldest sample',
  'lab.a.mark.bottom': 'Bottom of the profile',
  'lab.a.mark.surface': 'Ground',
  'lab.a.markNote':
    'The coldest sample is a point of this one profile. It is not given the name of an atmospheric layer.',
  'lab.a.table': 'Samples around the selection',
  'lab.a.tableCaption':
    'Published samples around the selected one. Choose a row to select it.',
  'lab.a.col.n': 'No.',
  'lab.a.col.nature': 'Nature',
  'lab.a.row.select': 'Select sample {n}',
  'lab.a.assume.local':
    'A profile is one probe, in one place, on one day: it is not an average of its world.',
  'lab.a.assume.refs':
    'Jupiter has no solid surface, so its altitudes are counted from the level where the pressure is 1 bar. Titan’s are counted from the ground. The two zeros are not the same place.',
  'lab.a.assume.fitted':
    'On Jupiter, below {altitude} the rows are fitted to the dry adiabat by the team: the source says they are not a list of measured points.',
  'lab.a.assume.titan':
    'On Titan the descent is measured: nothing in it is fitted.',
  'lab.a.assume.colour':
    'The colours show the temperature of the samples on a logarithmic scale, from the coldest to the hottest of the profile. The column is a diagram.',
  'lab.a.assume.time':
    'The vertical position and the playback carry no time and no path of the probe.',
  'lab.a.assume.layers':
    'No atmospheric layer is named here: a layer boundary is a result of the instrument team’s analysis, not something these samples show by themselves.',
  'lab.a.sourceTitle': 'Where the samples come from',
  'lab.a.src.segment': '{kind}: {product}',
  'lab.a.src.surface': 'Ground reading: {product}',
  'lab.a.cmp.intro':
    'Both profiles are read at the same pressure. Pressure means the same thing on both worlds; altitude does not.',
  'lab.a.cmp.range': 'Both profiles cover the pressures from {low} to {high}.',
  'lab.a.cmp.slider': 'Pressure',
  'lab.a.cmp.go': 'Go to {pressure}',
  'lab.a.cmp.offset': 'Nearest published sample, {offset} away in pressure',
  'lab.a.cmp.gap':
    'No published sample at this pressure: the profile has none between {upper} and {lower}.',
  'lab.a.cmp.outside': 'This pressure is outside the profile.',
  'lab.a.cmp.altNote':
    'Altitudes are not compared: Jupiter’s are counted from the 1-bar level, Titan’s from the ground.',
  'lab.a.cmp.chartLabel':
    'Temperature against pressure for Jupiter and for Titan, on one shared pressure axis.',
  'lab.a.announce':
    'Sample {n} of {total}: {altitude}, {pressure}, {temperature}.',
  'lab.a.announce.cmp': 'At {pressure}: {first}; {second}.',
  'lab.a.announce.cmpSample': '{name}, {altitude}, {temperature}',
  'lab.a.announce.cmpNone': '{name}, no published sample',
  'lab.card.atmosphere': 'Explore the atmospheric profile',
  'journal.title': 'Mission journal',
  'journal.openButton': 'Mission journal',
  'journal.close': 'Close the mission journal',
  'journal.subject': 'Craft or world',
  'journal.group.crafts': 'Spacecraft',
  'journal.group.worlds': 'Worlds',
  'journal.filters': 'Kinds of events shown',
  'journal.kind.launch': 'Launch',
  'journal.kind.flyby': 'Flyby',
  'journal.kind.orbit-insertion': 'Orbit insertion',
  'journal.kind.surface-contact': 'Contact',
  'journal.kind.perihelion': 'Perihelion',
  'journal.kind.perijove': 'Perijove',
  'journal.kind.observation': 'Observation',
  'journal.title.launch': '{craft}: launch',
  'journal.title.flyby': '{craft}: {body} flyby',
  'journal.title.orbit': '{craft}: {body} orbit insertion',
  'journal.title.contact.rest': '{craft}: comes to rest ({body})',
  'journal.title.contact.entry': '{craft}: 1-bar level ({body})',
  'journal.title.contact.touch': '{craft}: brief touch ({body})',
  'journal.title.contact.impact': '{craft}: impact ({body})',
  'journal.title.contact.ground': '{craft}: falls to the ground ({body})',
  'journal.title.perihelion': '{craft}: closest to the Sun',
  'journal.title.perijove': '{craft}: perijove PJ{pj}',
  'journal.title.probe': '{probe}: atmosphere ({body})',
  'journal.probe.galileo-probe': 'The Galileo atmospheric probe',
  'journal.probe.huygens': 'The Huygens probe',
  'journal.obsType.tileset': 'Imagery: {body}',
  'journal.obsType.heightfield': 'Relief: {body}',
  'journal.obsType.texture': 'Surface map: {body}',
  'journal.obsType.profile': 'Atmosphere: {body}',
  'surface.relief.acquiredCandidates':
    'heights from candidate images in the PDS indexes, {from} to {to} (not the exact dates of the images used)',
  'journal.period.mission':
    'bounds of the mission phase, {from} to {to} (not the dates of the images behind this product)',
  'journal.periodShort.candidate-envelope': 'Candidate images, {from} to {to}',
  'journal.periodShort.mission-phase': 'Mission phase, {from} to {to}',
  'journal.boundsNotScene':
    'These bounds are neither the date of one observation nor the date of the scene.',
  'journal.mixedShort': 'Dates cover several missions',
  'journal.obsMixed':
    'This product mixes several missions, so its dates are not this craft’s alone: {period}.',
  'journal.undatedShort': 'Date not published',
  'journal.since': 'Since {from}',
  'journal.range': '{from} to {to}',
  'journal.computed': 'computed here',
  'journal.minutes': '{n} min',
  'journal.fact.distance': 'Distance to centre ({body})',
  'journal.fact.radii': 'In body radii ({body})',
  'journal.fact.altitudeEquator': 'Altitude above the equatorial radius',
  'journal.fact.altitudeSun': 'Altitude above the Sun’s radius',
  'journal.fact.speed': 'Relative speed ({body})',
  'journal.fact.sunlight': 'Sunlight, compared with Earth’s distance',
  'journal.fact.light': 'Light travel time to Earth',
  'journal.fact.instrument': 'Instrument',
  'journal.fact.measured': 'Measured',
  'journal.fact.recordInstrument': 'Instrument named by the product',
  'journal.fact.archive': 'Matching archive instruments',
  'journal.discs':
    'Apparent diameter from the craft ({body}): {angle}°. The Moon from Earth that day: {moon}°. Both discs share one scale.',
  'journal.action.scene': 'Show this moment in the scene',
  'journal.action.card': 'Card: {body}',
  'journal.action.profile': 'Open the atmospheric profile',
  'journal.action.measure': 'Measure the relief: {body}',
  'journal.action.imagery': 'Look at: {body}',
  'journal.action.tour': 'Guided tour: {title}',
  'journal.scene.outside':
    'This instant is outside the trajectory Galaxy has: the scene cannot show it.',
  'journal.probeCarried':
    '{probe} was carried by {craft} and measured with its own instrument. These values are not from the orbiter’s instruments.',
  'journal.doi': 'Data: doi:{doi}',
  'journal.archiveUnavailable':
    'The archive record of this craft is not available here.',
  'journal.obsUndated': 'The published record gives no observation date.',
  'journal.obsNotScene':
    'These are the dates of the observation, not the date of the scene.',
  'journal.attribution':
    'The link comes from the product record, which names this mission and this instrument. It does not say which frame covers a given point.',
  'journal.sceneInstant':
    'In the scene, the clock is set to {instant}, not to the instant above.',
  'journal.predicted':
    'Predicted: computed from the trajectory solution “{solution}” read on {date}. Not observed.',
  'journal.derived':
    'Computed from the trajectory solution “{solution}” read on {date}.',
  'journal.entryNote':
    'This is the instant at which the served trajectory crosses the 1-bar level. The trajectory goes on below it, which is not a measurement.',
  'journal.launchSource': 'Launch date from Galaxy’s craft catalogue.',
  'journal.list': 'All entries',
  'journal.excluded': '{craft}, {kind} ({body}): no date given, {reason}.',
  'journal.reason.boundAtEntry':
    'the craft is already bound when it enters the sphere of influence',
  'journal.reason.companion':
    'the craft flies alongside this body without being bound by its gravity',
  'journal.reason.coverage': 'the published trajectory stops before',
  'journal.reason.passing': 'it is bound there for a few days only',
  'journal.reason.forecast':
    'the served trajectory was written before the landing',
  'journal.reason.unresolved': 'the served trajectory does not resolve it',
  'journal.instruments': 'Instruments and investigations',
  'journal.noObservations':
    'Galaxy holds no observation product linked to one of these instruments.',
  'journal.position': '{index} of {count}',
  'journal.timeline': 'Timeline of the entries',
  'journal.prev': 'Previous entry',
  'journal.next': 'Next entry',
  'journal.summary.craft': '{count} entries, oldest first.',
  'journal.summary.body': '{count} entries about this world, oldest first.',
  'journal.noEvents':
    'Galaxy’s records hold no documented event for this craft.',
  'journal.noTrajectory':
    'Galaxy has no usable trajectory for this craft: this is a documentary reading.',
  'journal.sources':
    'Events come from Galaxy’s derived records (flybys, orbit insertions, contacts, perihelia, perijoves); observations come from its product records and atmosphere profiles.',
  'journal.back': 'Back to the journal',
  // les tsunamis et les grands séismes
  'tsunamis.label': 'Tsunamis and great earthquakes',
  'tsunamis.lead':
    'When the sea floor moves suddenly, all the water above rises, and a wave leaves in every direction. Out at sea it goes as fast as a jet plane, and nobody notices it. Near the coast it slows down and grows taller.',
  'tsunamis.pick': 'Choose what to see',
  'tsunamis.none': 'Nothing',
  'tsunamis.group.tsunami': 'A tsunami, hour by hour',
  'tsunamis.group.quake': 'A great earthquake',
  'tsunamis.group.all': 'All of them',
  'tsunamis.view.lisbon-1755': 'Lisbon, 1755',
  'tsunamis.view.krakatoa-1883': 'Krakatoa, 1883',
  'tsunamis.view.sanriku-1896': 'Sanriku, Japan, 1896',
  'tsunamis.view.aleutians-1946': 'Aleutian Islands, 1946',
  'tsunamis.view.lituya-1958': 'Lituya Bay, Alaska, 1958',
  'tsunamis.view.chile-1960': 'Chile, 1960',
  'tsunamis.view.alaska-1964': 'Alaska, 1964',
  'tsunamis.view.sumatra-2004': 'Indian Ocean, 2004',
  'tsunamis.view.japan-2011': 'Japan, 2011',
  'tsunamis.view.tonga-2022': 'Tonga, 2022',
  'tsunamis.view.kamchatka-2025': 'Kamchatka, Russia, 2025',
  'tsunamis.view.antioch-115': 'Antioch, year 115',
  'tsunamis.view.shaanxi-1556': 'Shaanxi, China, 1556',
  'tsunamis.view.san-francisco-1906': 'San Francisco, 1906',
  'tsunamis.view.tokyo-1923': 'Tokyo, 1923',
  'tsunamis.view.tangshan-1976': 'Tangshan, China, 1976',
  'tsunamis.view.sichuan-2008': 'Sichuan, China, 2008',
  'tsunamis.view.haiti-2010': 'Haiti, 2010',
  'tsunamis.view.turkey-2023': 'Turkey and Syria, 2023',
  'tsunamis.view.tsunamis': 'All known tsunamis',
  'tsunamis.view.quakes': 'The great earthquakes',
  'tsunamis.story.lisbon-1755':
    'An earthquake off Portugal. The wave reached Spain, Morocco, England, and even the West Indies.',
  'tsunamis.story.krakatoa-1883':
    'The volcano exploded and collapsed into the sea. The blast also sent a wave through the air: very far away, it moved the sea before the water wave arrived.',
  'tsunamis.story.sanriku-1896':
    'The wave drowned the north-east coast of Japan, then crossed the Pacific to Hawaii.',
  'tsunamis.story.aleutians-1946':
    'The wave left Alaska, but most of the dead were in Hawaii, hours later.',
  'tsunamis.story.lituya-1958':
    'The earthquake made rocks fall into a closed bay. The water swept up the slope opposite and tore out the trees. No higher wave has ever been measured.',
  'tsunamis.story.chile-1960':
    'The strongest earthquake ever measured. The wave took 15 hours to reach Hawaii, and 22 to reach Japan.',
  'tsunamis.story.alaska-1964':
    'The second strongest earthquake ever measured. The sea floor moved over about 800 km: the wave left from that whole length.',
  'tsunamis.story.sumatra-2004':
    'The deadliest tsunami in history. The sea floor moved over about 1,200 km, towards the north: the wave left from that whole length.',
  'tsunamis.story.japan-2011':
    'More than 500,000 people lost their homes or had to leave, and a nuclear power plant was wrecked. The wave was measured all around the Pacific.',
  'tsunamis.story.tonga-2022':
    'A volcano exploded under the sea. The blast sent a wave through the air at the speed of sound: far away, it raised small waves before the tsunami arrived. So some measured times come earlier than the line.',
  'tsunamis.story.kamchatka-2025':
    'One of the strongest earthquakes ever measured, but very few deaths. The wave was seen all the way to Chile.',
  'tsunamis.story.old':
    'Nobody could measure earthquakes then. The strength and the number of dead come from old accounts: they are uncertain.',
  'tsunamis.story.tsunamis':
    '{count} tsunamis, those the NOAA considers probable or certain; the oldest was more than 3,600 years ago. About two in three surround the Pacific, and more than eight in ten come from an earthquake.',
  'tsunamis.story.quakes':
    '{count} earthquakes: those of magnitude 8 or more, and those that killed 10,000 people or more. The deadliest are not always the strongest: it depends on the cities and the houses.',
  'tsunamis.fact.magnitude': 'magnitude {size}',
  'tsunamis.fact.highest': 'water up to {height}',
  'tsunamis.fact.deaths': '{count} dead',
  'tsunamis.state':
    '{delay} after the start: {done} of the {all} places are reached.',
  'tsunamis.state.before': 'The wave has not left yet.',
  'tsunamis.run': 'Let the wave run, one hour per second',
  'tsunamis.stop': 'Stop the wave',
  'tsunamis.hours': 'Measured times, and height of the water',
  'tsunamis.height.under': 'under {height}',
  'tsunamis.height.over': '{height} or more',
  'tsunamis.cause.quake': 'earthquake',
  'tsunamis.cause.volcano': 'volcano',
  'tsunamis.cause.slide': 'landslide',
  'tsunamis.cause.other': 'other, or unknown',
  'tsunamis.key.deadly': '{count} dead or more',
  'tsunamis.key.strong': 'magnitude 8 or more, fewer dead',
  'tsunamis.note.front':
    'The white line is calculated by Galaxy from the depth of the sea alone: the deeper it is, the faster the wave goes. A grey dot waits for the wave. Its hour is the measured one when it exists, otherwise the calculated one.',
  'tsunamis.note.fit':
    'Checked on {gauges} tide gauges reached within ten hours: half of the calculated times fall within {minutes} minutes of the measured ones.',
  'tsunamis.note.bay':
    'The bay is too small for Galaxy to calculate the path of the wave: only the heights measured on the shores are shown.',
  'tsunamis.note.names':
    'Each dot gathers the measurements within about 25 km and shows the highest. The place names are those of the NOAA.',
  'tsunamis.note.all':
    'The bigger the dot, the higher the water. The further back in time, the more are missing: nobody wrote them down.',
  'tsunamis.note.quakes': 'The bigger the dot, the stronger the earthquake.',
  // fin des tsunamis
  // la foudre (lot 68)
  'lightning.label.earth': 'Where lightning strikes',
  'lightning.label.jupiter': 'Jupiter’s lightning',
  'lightning.lead.earth':
    'About {count} lightning flashes light up the Earth every second, day and night. Most are over land, near the equator, where the Sun heats the ground most.',
  'lightning.lead.jupiter':
    'Jupiter has lightning too. The Juno probe heard it on the radio during its first {flybys} passes close to the planet, from {from} to {to}: {whistlers} whistles and {sferics} crackles. On Earth, lightning is most common near the equator. On Jupiter, it is near the poles.',
  'lightning.when': 'Which map',
  'lightning.when.year': 'The whole year',
  'lightning.when.scene': 'The month shown by the scene',
  'lightning.run': 'Play the twelve months',
  'lightning.stop': 'Stop',
  'lightning.season':
    'In the month shown, {month}, {share}% of the lightning is in the northern half of the Earth. Lightning follows summer.',
  'lightning.where': 'Go to a place',
  'lightning.where.most': 'Where it strikes most',
  'lightning.where.city': 'Cities',
  'lightning.place':
    '{place}: about {count} flashes a year in a square 10 km on each side.',
  'lightning.place.first':
    'No other place on Earth gets as many. At night, the mountain wind meets the warm, damp air of the lake, and a storm is born.',
  'lightning.place.times': 'That is {times} times less than {first}.',
  'lightning.place.month': 'Busiest month: {month}.',
  'lightning.year':
    'Flashes in a square 10 km on each side, month by month: {list}.',
  'lightning.legend.year': 'Flashes in a year, in a square 10 km on each side',
  'lightning.legend.month':
    'Flashes in this month, in a square 10 km on each side',
  'lightning.legend.from': '{count} or more',
  'lightning.sferic': 'A crackle was heard from here',
  'lightning.whistler': 'A whistle came up from here',
  'lightning.note.earth':
    'The map is an average of {first} to {last}. It is made by antennas on the ground, which hear the radio crackle of each flash. They miss some: {heard} a second, against {seen} for the satellites. The little sparks are not real flashes: Galaxy draws them at random, where the map says, at the Earth’s true pace.',
  'lightning.note.jupiter':
    'Each mark is the middle of a very large area: the lightning was somewhere around it. Galaxy read the marks on the map printed in the article. Where they overlap, one can stand for several. Where there is no mark, Juno may simply not have passed close by.',
  'lightning.safety':
    'If you hear thunder, lightning can already reach you. Nowhere outside is safe: go indoors.',
  // fin de la foudre
  // ── les grandes éruptions (lot 69) ──
  'launches.label': 'Where rockets leave from',
  'launches.reading': 'Reading the list of launches.',
  'launches.failed':
    'The list of launches could not be read. Close this and open it again to retry.',
  'launches.lead':
    'Since {year}, {total} rockets have tried to put something into orbit or to send it farther still. They left from {sites} places.',
  'launches.show': 'Show them on the globe',
  'launches.key.total': 'All launches since {year}',
  'launches.key.year': 'Those of the year shown',
  'launches.pick': 'Go to a launch site',
  'launches.pick.none': 'None',
  'launches.option': '{site} ({country}): {total}',
  'launches.sea': 'At sea',
  'launches.plate': '{year}: {count} launches',
  'launches.slider': 'Year',
  'launches.year': 'Launches in {year}: {count}.',
  'launches.chart': 'Launches year by year. The most: {count}, in {year}.',
  'launches.chart.site': '{site}, year by year. The most: {count}, in {year}.',
  'launches.play': 'Play the years',
  'launches.pause': 'Pause',
  'launches.fact.count': 'Launches: {total}, of which {failed} failed.',
  'launches.fact.first': 'First success: {day}, on a {rocket} rocket.',
  'launches.fact.none': 'None has succeeded so far.',
  'launches.fact.speed':
    'As the Earth turns, the ground here moves east at {speed}: a push for a rocket that leaves that way.',
  'launches.story.baikonur':
    'The first satellite, Sputnik, left from here on 4 October 1957. So did the first person in space, Yuri Gagarin, on 12 April 1961, from the same launch pad.',
  'launches.story.canaveral':
    'Apollo 11 left from here for the Moon on 16 July 1969, with three people on board. The Kennedy Space Center, next door, is counted with it.',
  'launches.story.plesetsk':
    'No other place has seen so many launches: {total}. In its busiest year there were {count}, more than one a week.',
  'launches.story.vandenberg':
    'From here most rockets go south, over the ocean, to put satellites on a path that passes over the poles.',
  'launches.story.kourou':
    'Europe’s launch site, close to the equator. The first Ariane rocket left from here on 24 December 1979, and the James Webb telescope on 25 December 2021.',
  'launches.story.jiuquan':
    'China’s first satellite left from here on 24 April 1970, and its first person in space, Yang Liwei, on 15 October 2003.',
  'launches.story.sriharikota':
    'An island on the east coast of India. Chandrayaan-1, the first Indian probe to the Moon, left from here on 22 October 2008.',
  'launches.story.mahia':
    'A single model of rocket leaves from here, the Electron. Its company, Rocket Lab, owns the site.',
  'launches.story.starbase':
    'This is where Starship leaves from. The catalogue does not count its first three flights, which were not meant to reach orbit.',
  'launches.story.sea-launch':
    'No land here: the rockets left from a platform floating in the Pacific, right on the equator, where the ground turns fastest.',
  'launches.story.san-marco':
    'Two Italian platforms standing in the sea, off Kenya. Nine satellites left from them between 1967 and 1988.',
  'launches.story.hammaguir':
    'In the Sahara, in Algeria. France put its first satellite into orbit from here on 26 November 1965. It was the third country to do so with its own rocket, after the Soviet Union and the United States.',
  'launches.story.woomera':
    'A desert in the south of Australia. WRESAT, the country’s first satellite, left from here on 29 November 1967.',
  'launches.note':
    'Counted up to {last}, failures included. Not counted: rockets that were not meant to reach orbit, and those that blew up before leaving the ground. A rocket dropped by a plane is counted where the plane took off. At sea, the place is approximate.',
  'sea.label': 'When the sea rises and falls',
  'sea.reading': 'Reading the map of the sea floor.',
  'sea.failed':
    'The map of the sea floor could not be read. Close this and open it again to retry.',
  'sea.lead':
    '{years} years ago, so much water was locked up in ice on land that the sea was {height} lower. Move the sea and watch the coasts change. The pale line is today’s coast.',
  'sea.slider': 'Level of the sea',
  'sea.today': 'Today’s sea',
  'sea.lower': 'Sea {height} lower',
  'sea.higher': 'Sea {height} higher',
  'sea.now': 'Today',
  'sea.ago': '{years} years ago',
  'sea.melted': 'If all the ice melted',
  'sea.state.today': 'The sea is at today’s level.',
  'sea.state.lower': '{level}: the dry land gains {land} million km².',
  'sea.state.higher': '{level}: {land} million km² of land are under water.',
  'sea.pick': 'Go to a place',
  'sea.pick.none': 'None',
  'sea.place.channel': 'The Channel and the North Sea',
  'sea.place.bering': 'From Asia to Alaska',
  'sea.place.sahul': 'Australia and New Guinea',
  'sea.place.sunda': 'Indonesia',
  'sea.place.provence': 'Cosquer Cave, near Marseille',
  'sea.place.florida': 'Florida',
  'sea.place.lowlands': 'The Netherlands and Denmark',
  'sea.place.bengal': 'Bangladesh',
  'sea.place.antarctica': 'Antarctica',
  'sea.story.channel':
    'The Channel was dry, and so was a large part of the North Sea. Later, when the ice began to melt, people hunted and lived in villages where boats fish today.',
  'sea.story.bering':
    'A flat plain of grass joined Asia to Alaska. It was 1,600 km from north to south: you could walk across without ever seeing the sea.',
  'sea.story.sahul':
    'Australia and New Guinea were a single land, called Sahul. People already lived there: part of their country is now under the sea.',
  'sea.story.sunda':
    'Borneo, Java and Sumatra were not islands: they were the end of Asia. The shallow sea between them was land.',
  'sea.story.provence':
    'The way into this painted cave is now {entrance} under the sea. When its animals were drawn, seals and great auks among them, the shore was 6 to 10 km away.',
  'sea.story.florida':
    'With all the ice melted, Florida is gone, and the sea goes far up the valley of the Mississippi.',
  'sea.story.lowlands':
    'With all the ice melted, the Netherlands and almost all of Denmark are under water, and so is the north of Germany.',
  'sea.story.bengal':
    'With all the ice melted, the sea covers almost all of Bangladesh, a country built by the mud of great rivers.',
  'sea.story.antarctica':
    'Without its ice, Antarctica would be a smaller land with islands around it. In truth the ground, freed of that weight, would slowly rise.',
  'sea.history': '800,000 years of the sea',
  'sea.history.text':
    'The sea falls when great ice sheets grow, and rises again when they melt. It has happened many times in {years} years. At its lowest, the sea was {height} below today’s.',
  'sea.time': 'Go back in time',
  'sea.play': 'Play the time forward',
  'sea.pause': 'Pause',
  'sea.note':
    'This is a simple map: it keeps today’s sea floor and coasts. In truth the weight of the ice pushed the ground down, and it is still rising. One square is 9 km wide, so narrow straits can be missing. The curve is good to about {spread}. The great ice sheets are drawn only for the last ice age and only in the north; the ice of Greenland and Antarctica leaves only at the last step. Since 1880, the sea has risen {since} to {until} cm.',
  'eruptions.label': 'The great eruptions',
  'eruptions.lead':
    'A volcano can throw ash higher than planes fly. Choose an eruption: you go to the volcano, on that day, and the ash rises to its real height.',
  'eruptions.pick': 'Choose what to look at',
  'eruptions.none': 'Nothing',
  'eruptions.view.all': 'All the volcanoes at once',
  'eruptions.view.santorini': 'Santorini',
  'eruptions.view.vesuvius-79': 'Vesuvius, 79',
  'eruptions.view.tambora-1815': 'Tambora, 1815',
  'eruptions.view.krakatoa-1883': 'Krakatoa, 1883',
  'eruptions.view.pelee-1902': 'Mount Pelée, 1902',
  'eruptions.view.katmai-1912': 'Novarupta, 1912',
  'eruptions.view.st-helens-1980': 'Mount St. Helens, 1980',
  'eruptions.view.ruiz-1985': 'Nevado del Ruiz, 1985',
  'eruptions.view.pinatubo-1991': 'Pinatubo, 1991',
  'eruptions.view.eyjafjallajokull-2010': 'Eyjafjallajökull, 2010',
  'eruptions.view.tonga-2022': 'Hunga Tonga, 2022',
  'eruptions.story.all':
    'The {volcanoes} volcanoes in NOAA’s list of notable eruptions. {near} of them are less than {km} km from an edge where two plates of the Earth’s crust move towards each other. Around the Pacific, they draw the Ring of Fire.',
  'eruptions.story.santorini':
    'In the Bronze Age, this Greek island blew up. The middle of the volcano collapsed, and the sea filled the hole: that is the round bay you see today.',
  'eruptions.story.vesuvius-79':
    'About 3 m of ash and light stones fell on Pompeii. Then burning clouds rolled down the slopes. The Roman towns of Pompeii and Herculaneum stayed buried for centuries.',
  'eruptions.story.tambora-1815':
    'The largest eruption in recorded history. Its haze dimmed the Sun all over the world. In the summer of 1816 it snowed in New England, and cold rain spoiled the harvests of Europe. Most of the dead were killed by hunger.',
  'eruptions.story.krakatoa-1883':
    'The island blew itself apart. Most of the dead were killed by the waves it raised: you can follow them in “Tsunamis and great earthquakes”.',
  'eruptions.story.pelee-1902':
    'A burning cloud of gas and ash raced down the slope and destroyed the town of Saint-Pierre, on the island of Martinique. No volcano killed more people in the 20th century.',
  'eruptions.story.katmai-1912':
    'The largest eruption of the 20th century lasted nearly three days, in an almost empty corner of Alaska.',
  'eruptions.story.st-helens-1980':
    'An earthquake made a whole side of the mountain slide away: the largest landslide ever recorded. The volcano, suddenly open, exploded sideways. Look at its crater: one side is missing.',
  'eruptions.story.ruiz-1985':
    'A modest eruption, on a mountain capped with snow and ice. The ice melted, and rivers of mud ran down the valleys to the town of Armero.',
  'eruptions.story.pinatubo-1991':
    'Scientists saw it coming, and people left in time: at least 5,000 lives were saved. Its haze cooled the Earth by about half a degree Celsius until 1993.',
  'eruptions.story.eyjafjallajokull-2010':
    'A small cloud next to the others, but the wind carried it over Europe. Much of the sky of northern Europe was closed to planes.',
  'eruptions.story.tonga-2022':
    'The highest volcanic cloud ever measured by satellites. The volcano is under the sea: water turned to steam all at once helped push the cloud up to the third layer of the air.',
  'eruptions.when.santorini': 'About 3,600 years ago',
  'eruptions.when.vesuvius': 'The year 79',
  'eruptions.fact.vei': 'strength {vei} out of 8',
  'eruptions.fact.deaths': '{count} dead',
  'eruptions.fact.deathsAbout': 'about {count} dead',
  'eruptions.side': 'See the ash from the side (Exploration mode)',
  'eruptions.everest': 'Mount Everest',
  'eruptions.plume.over': 'at least {height}',
  'eruptions.key.deadly': 'an eruption killed {count} people or more',
  'eruptions.key.other': 'the others',
  'eruptions.key.edge': 'two plates move towards each other',
  'eruptions.heights': 'How high the ash rose',
  'eruptions.note.all':
    'The bigger the dot, the stronger its strongest eruption. The list keeps the eruptions that left a mark: deaths, damage, a tsunami or great strength. The dead of an earthquake or a wave that came with it are counted too.',
  'eruptions.note.plume':
    'Only the height of the cloud is measured; its shape and width are drawn. The ground is the one of today. For ancient eruptions, scientists work out the height from the stones that fell.',
  'eruptions.note.none':
    'No page we could read gives the height of this cloud: it is not drawn. The ground is the one of today.',
  // ── les jets des mondes glacés (lot 66) ──
  'icejets.label.enceladus': 'Geysers',
  'icejets.label.triton': 'Geysers seen in 1989',
  'icejets.label.europa': 'Geysers? Nobody knows',
  'icejets.lead.enceladus':
    '{count} geysers of ice and vapour, located one by one on photos from the Cassini probe. Almost all rise from four long cracks, the tiger stripes. They probably come from the sea hidden under the ice.',
  'icejets.lead.triton':
    'In 1989 the Voyager 2 probe saw two dark plumes on Triton. One rose straight up to about {height}, then the wind carried it away. The probe also saw about 120 dark streaks on the ground, perhaps left by other plumes.',
  'icejets.lead.europa':
    'Does Europa have geysers? Nobody knows. The Hubble telescope thought it saw some several times, at the limit of what it can measure. Here are two of the places.',
  'icejets.legend.enceladus':
    'One ray of light per geyser; its source is somewhere in the circle. A dashed circle: a geyser seen only for a short time. The rays are drawn {height} tall and straight up: that is a choice. The real spray rises much higher, and many jets lean.',
  'icejets.legend.triton':
    'A dark line rises to the real height, and the trail drifts west. It is small: come closer to see it.',
  'icejets.legend.europa':
    'A question mark shows each suspected place. Galaxy draws no jet there.',
  'icejets.orbit':
    'On the date shown, Enceladus is {now} from Saturn. It swings between {near} and {far}.',
  'icejets.orbit.now':
    'It is at its farthest: the cracks throw out about four times more ice than elsewhere on its orbit.',
  'icejets.orbit.wait':
    'It will be at its farthest in {hours} h: the cracks then throw out about four times more ice than elsewhere on its orbit.',
  'icejets.peak': 'Go to the strongest moment',
  'icejets.pick': 'Choose a place',
  'icejets.none': 'None',
  'icejets.place.damascus': 'Damascus stripe',
  'icejets.place.baghdad': 'Baghdad stripe',
  'icejets.place.cairo': 'Cairo stripe',
  'icejets.place.alexandria': 'Alexandria stripe',
  'icejets.place.mahilani': 'Mahilani',
  'icejets.place.hili': 'Hili',
  'icejets.place.hubble-2012': 'Suspected in 2012',
  'icejets.place.hubble-2014': 'Suspected in 2014 and 2016',
  'icejets.story.stripe': '{count} of the {all} geysers are on this stripe.',
  'icejets.story.mahilani':
    'A plume confirmed by Voyager 2. Its trail stretched more than {trail} west.',
  'icejets.story.hili':
    'The other plume confirmed by Voyager 2. It too had a trail drifting west.',
  'icejets.story.hubble-2012':
    'In 2012 Hubble saw a faint glow above the south of Europa, between 55 and 75° south. Its discoverers were 99.9% sure it was water vapour. In 2026 they redid their calculation with fourteen years of observations: less than 90%. For them, that is no longer proof.',
  'icejets.story.hubble-2014':
    'In March 2014, then in February 2016, Hubble saw a dark patch at the same place, on the edge of Europa as it passed in front of Jupiter. If it was a jet, it was about {low}, then {high} high. At night, the ground there is also a little warmer than elsewhere.',
  'icejets.margin.enceladus':
    'Galaxy read these places on NASA’s map, then fitted that map to its own image of Enceladus, to within about {width}.',
  'icejets.margin.triton':
    'No probe has been back since: nobody knows whether these plumes still rise.',
  'icejets.margin.europa':
    'In 1997 the Galileo probe may have flown through a jet: its instruments felt a brief jolt in the magnetic field. The Webb telescope, for its part, saw nothing. The Europa Clipper probe will look up close from 2030.',
  // ── fin des jets ──
  'devils.label': 'Dust devils',
  'devils.lead':
    'As on Earth, air warmed by the ground rises and starts to spin, and the dust makes it visible. On Mars, such a whirlwind can climb to 20 km.',
  'devils.pick': 'Show a dust devil',
  'devils.none': 'None',
  'devils.group.close': 'Seen up close',
  'devils.group.wind': 'Pushed by the wind, the fastest first',
  'devils.group.map': 'On the whole planet',
  'devils.view.giant': 'The giant of Amazonis',
  'devils.view.serpent': 'The serpent',
  'devils.view.ridge': 'The one on the ridge',
  'devils.view.pair': 'The one that swallows another',
  'devils.view.sound': 'The one we have heard',
  'devils.view.wind': '{day}, {speed}',
  'devils.view.all': 'All of them, by season',
  'devils.view.spring': 'Spring in the north, autumn in the south',
  'devils.view.summer': 'Summer in the north, winter in the south',
  'devils.view.autumn': 'Autumn in the north, spring in the south',
  'devils.view.winter': 'Winter in the north, summer in the south',
  'devils.over': 'more than {height}',
  'devils.hour': '{speed}: its path in one hour',
  'devils.enlarged': 'drawn larger than life',
  'devils.note.enlarged':
    'The ground map here is too blurred to come down close: this dust devil is drawn larger than life. Its shape and spin are drawn too.',
  'devils.everest': 'Everest',
  'devils.eiffel': 'Eiffel Tower',
  'devils.amazonis': 'Amazonis: {share} of them',
  'devils.time': '{hours}:{minutes}',
  'devils.fact.hour': '{time} by the Sun there',
  'devils.fact.tall': 'height: {height}',
  'devils.fact.wide': 'width: {width}',
  'devils.fact.wind': '{speed} {way}',
  'devils.way.n': 'to the north',
  'devils.way.ne': 'to the north-east',
  'devils.way.e': 'to the east',
  'devils.way.se': 'to the south-east',
  'devils.way.s': 'to the south',
  'devils.way.sw': 'to the south-west',
  'devils.way.w': 'to the west',
  'devils.way.nw': 'to the north-west',
  'devils.side': 'See it from the side, at its true height',
  'devils.story.giant':
    'A column of dust as high as more than two Everests, photographed from orbit by the HiRISE camera in the plain of Amazonis.',
  'devils.story.serpent':
    'A breeze from the west bends it halfway up, and its shadow twists on the ground like a snake. The length of that shadow gives its height.',
  'devils.story.ridge':
    'The Perseverance rover filmed it from a distance. Only the bottom fits in the picture: its shadow told the rest of its height.',
  'devils.story.pair':
    'The Perseverance rover filmed this big whirlwind as it caught up a small one, 5 m wide, and swallowed it.',
  'devils.story.sound':
    'It passed right over the Perseverance rover while its microphone was on. It is the first dust devil ever heard on Mars: the wind, then grains of dust hitting the robot.',
  'devils.story.fastest':
    'The fastest of the study: {speed}. But the air of Mars is so thin that this wind would push you no harder than one of {felt} on Earth.',
  'devils.story.wind':
    'The wind pushed this one at {speed}. Probes saw it move between two pictures taken seconds apart, and that is how the wind was measured.',
  'devils.story.all':
    '{seen} dust devils seen from orbit between {from} and {to}. {share} are in the plain of Amazonis, where the dots pile up: {read} can be told apart on the published map.',
  'devils.story.spring':
    'It is spring in the north: the plain of Amazonis fills with whirlwinds.',
  'devils.story.summer':
    'It is summer in the north, and most of the whirlwinds are there.',
  'devils.story.autumn':
    'It is autumn in the north and spring in the south: the whirlwinds have changed sides.',
  'devils.story.winter':
    'It is summer in the south: whirlwinds draw a belt around the planet, mostly between 50 and 60 degrees south.',
  'devils.note.column':
    'The height is the real one; the shape and the spin are drawn.',
  'devils.note.thin':
    'The height is the real one; the shape and the spin are drawn, and the column is made wider so that it can be seen.',
  'devils.note.away': 'It is placed where the robot was, {away} away from it.',
  'devils.note.hour':
    'The source does not give the hour: the scene shows early afternoon there.',
  'devils.note.wind':
    'The arrow is the path it would cover in one hour at that speed. A dust devil does not always last that long.',
  'devils.note.map':
    'Each dot was read on the map of the study. Probes do not watch every place equally: an empty area is not proof that there are none.',
  'devils.hours':
    'They live by day: seen from {first} to {last}, mostly between {from} and {to}, when the Sun is high.',
  'redspot.label': 'The Great Red Spot is shrinking',
  'redspot.lead':
    'The Great Red Spot is a giant storm. It was once wide enough for three Earths. Today, one Earth barely fits.',
  'redspot.show': 'Show its size on Jupiter',
  'redspot.late1800s': 'Before 1900',
  'redspot.now': '{year}: {width} wide, or {count} times the Earth.',
  'redspot.note':
    'The first four widths were published by NASA. Galaxy measured the last three on the Hubble maps it shows, to within about 500 km (300 miles). The planet is turned so that the Spot is in sunlight. For a year without a map, the old width is drawn on the newest map. Nobody knows if the storm will stop shrinking or disappear.',
  'belt.label': 'The asteroid belt and its gaps',
  'belt.lead':
    'Between Mars and Jupiter, more than a million asteroids circle the Sun. Jupiter, far away, has carved empty rings among them.',
  'belt.show': 'Show the asteroids',
  'belt.scenes': 'What to look at',
  'belt.scene.cloud': 'The belt as it is',
  'belt.scene.gaps': 'The same asteroids, sorted',
  'belt.scene.side': 'Seen from the side',
  'belt.scene.hildas': 'The triangle of the Hildas',
  'belt.scene.trojans': 'The two swarms of Jupiter',
  'belt.story.cloud':
    '{count} asteroids, each in its real place today. Seen like this, no gap anywhere. And almost nothing but empty space: from one asteroid to the next, about 3 million km (2 million miles).',
  'belt.story.gaps':
    'Each asteroid now sits at its average distance from the Sun, and the gaps appear. At “3 for 1”, it would go around exactly three times while Jupiter goes around once. Jupiter would always pull it at the same places, until its path changed.',
  'belt.story.side':
    'The belt is not a flat ring: it is thick, like a tire. Many asteroids climb above the planets, then dive below them.',
  'belt.story.hildas':
    'In orange, {hildas} Hildas: three laps while Jupiter does two. Here, the same clockwork protects them: when they go far from the Sun, Jupiter is always elsewhere. Together they draw a triangle that turns with Jupiter.',
  'belt.story.trojans':
    'In blue, the Trojans share the path of Jupiter: {ahead} ahead of it, {behind} behind. They follow it all around the Sun without ever catching up.',
  'belt.run': 'Let twelve years go by',
  'belt.gap': '{laps} for {of}',
  'belt.ahead': 'Ahead of Jupiter',
  'belt.behind': 'Behind Jupiter',
  'belt.outside': 'Shown from {from} to {to} only',
  'belt.kind.belt': '{count} in the belt and around it',
  'belt.kind.hilda': '{count} Hildas',
  'belt.kind.trojan': '{count} Trojans',
  'belt.note':
    'Only the brightest {count} are drawn, larger than 3 to 6 km (2 to 4 miles) depending on how dark they are; {known} are known in all. Their places come from simple orbits, good to {drift} degrees from {from} to {to}: nothing is drawn outside those years. Every dot has the same size; at their real size, they could not be seen.',
  'forest.label': 'Vanishing forests, and why',
  'forest.lead':
    'Since {year}, satellites have spotted every patch of trees that disappears. Here is the map, with one color for each cause. Losing trees does not always mean losing the forest: in some places it grows back, in others never.',
  'forest.show': 'Show the map on the globe',
  'forest.only': 'Causes shown',
  'forest.all': 'All of them',
  'forest.group.farms': 'Fields and pastures that stay',
  'forest.group.fire': 'Fire',
  'forest.group.logging': 'Logging',
  'forest.group.shifting': 'Small fields, soon abandoned',
  'forest.group.built': 'Mines, towns and roads',
  'forest.group.nature': 'Storms, floods, insects',
  'forest.cause.farms': 'fields or pastures',
  'forest.cause.mines': 'mines or energy',
  'forest.cause.shifting': 'small fields, soon abandoned',
  'forest.cause.logging': 'logging',
  'forest.cause.fire': 'fire',
  'forest.cause.towns': 'towns or roads',
  'forest.cause.nature': 'storms, floods or insects',
  'forest.now': '{who}, {first} to {last}: {area} of trees lost',
  'forest.area.metric': '{area} km²',
  'forest.area.imperial': '{area} square miles',
  'forest.none': '{who}: no forest counted here',
  'forest.few': 'under {percent}',
  'forest.touch': 'Touch a country to see what it has lost, and why.',
  'forest.here': 'Main cause at the spot you touched: {cause}.',
  'forest.here.none': 'No loss spotted right where you touched.',
  'forest.place.world': 'The world',
  'forest.place.amazon': 'Brazil, cleared for fields and pasture',
  'forest.place.indonesia': 'Indonesia, turned into plantations',
  'forest.place.congo': 'The Congo, along the roads',
  'forest.place.sweden': 'Sweden, cut and regrown',
  'forest.place.siberia': 'Siberia, on fire',
  'forest.place.gold': 'Peru, for gold',
  'forest.story.world':
    'About a third of the trees lost will not grow back: mostly fields and pastures have taken their place. The rest can grow back, sometimes after decades.',
  'forest.story.amazon':
    'In pink, the forest eaten away from the south by fields and pastures. Farther north, its heart still stands. In 2025, Brazil lost much less old forest than the year before.',
  'forest.story.indonesia':
    'Fields and plantations have replaced the forest here, on Sumatra and Borneo. On this map, oil palms and rubber trees count as crops, not as forest.',
  'forest.story.congo':
    'These green threads follow roads and rivers. Families clear a small field, farm it for a few years, then let the forest come back and go a little farther. But there are more and more people to feed, and old forest is being cut too.',
  'forest.story.sweden':
    'Almost everything is blue: wood is cut for paper and planks, then the forest is replanted or grows back by itself. The map shows a loss, but the forest stays.',
  'forest.story.siberia':
    'Huge fires, far from any town. These forests have always burned and grown back, but heat and drought now make fires more frequent and more severe.',
  'forest.story.gold':
    'In white, the scar left by gold diggers along the rivers, in the Madre de Dios region: nearly a third of the trees lost there.',
  'forest.note':
    'The map covers {first} to {last}. Each dot takes the color of its main cause, found by a computer trained on places that people checked by eye. Satellites see better and better: recent years are not quite comparable with the first ones. Trees that grow back are not counted.',
  'ozone.label': 'The hole in the ozone layer',
  'ozone.lead':
    'High above us, a gas stops most of the harmful rays of the Sun: ozone. Gathered at ground level, all of it would make a layer only {thickness} thick. Every spring since the 1980s, much of it disappears above Antarctica.',
  'ozone.show': 'Show the ozone on the globe',
  'ozone.legend': 'Below {thickness}, circled in white: this is the hole.',
  'ozone.views': 'See',
  'ozone.view.before': '{year}, before the hole',
  'ozone.view.alarm': '{year}, the alarm',
  'ozone.view.record': '{year}, the largest ever seen',
  'ozone.view.split': '{year}, the hole splits in two',
  'ozone.view.small': '{year}, an unusually small hole',
  'ozone.view.now': '{year}, the latest',
  'ozone.view.other': 'Another year',
  'ozone.story.before':
    'The layer is thinner over the pole than around it, but it still covers everything.',
  'ozone.story.alarm':
    'Three British scientists publish what they measure from the ground in Antarctica: every spring, the ozone goes away. The cause is found soon after: the gases in refrigerators and spray cans, which climb up there and destroy it.',
  'ozone.story.record':
    'That day, the hole was almost as large as Africa. None has been larger since.',
  'ozone.story.split':
    'Unusually strong winds and warmth, high in the air, stretch the hole and cut it in two: it had never been seen before. The size changes a lot from one year to the next, with the weather up there.',
  'ozone.story.small':
    'It was unusually warm above Antarctica that year, and ozone is destroyed only in great cold. A stroke of luck with the weather, not yet a recovery: the next year, the hole was large again.',
  'ozone.story.now':
    'The hole is still wide, but it is less deep than twenty years ago. In 1987, countries agreed to stop making the gases that dig it, and every country in the world ended up signing. These gases take decades to leave the air: the hole is expected to close around 2066.',
  'ozone.now': '{date}: {area}',
  'ozone.unknown': 'not measured',
  'ozone.chart': 'Size of the hole, year by year',
  'ozone.touch':
    'Touch the globe to see how much ozone there is above a place.',
  'ozone.here':
    'Above the spot you touched: {thickness} of ozone ({dobson} Dobson units).',
  'ozone.here.unknown': 'No measurement above the spot you touched.',
  'ozone.wmo': 'World Meteorological Organization',
  'ozone.note':
    'Each map is the average from September 7 to October 13, spring in the south, when the hole is at its largest. The satellites that measure ozone need sunlight: on a single day, the heart of the polar night stays empty. In 1995, no satellite was measuring.',
  'crowd.label': 'The crowd around the Earth',
  'crowd.lead':
    'Satellites, pieces of rockets, debris: see everything that circles the Earth, month after month since Sputnik, in 1957.',
  'crowd.show': 'Show the objects around the globe',
  'crowd.scenes': 'See',
  'crowd.slider': 'Month',
  'crowd.now': '{date}: {count} objects',
  'crowd.kind.satellite': 'Satellites, working or dead: {count}',
  'crowd.kind.part': 'Rocket stages and dropped parts: {count}',
  'crowd.kind.debris': 'Debris from break-ups: {count}',
  'crowd.scene.today': 'Everything up there today',
  'crowd.scene.sputnik': '1957, Sputnik alone',
  'crowd.scene.ring': 'The ring that never moves',
  'crowd.scene.fengyun': '2007, a satellite shot down',
  'crowd.scene.collision': '2009, two satellites collide',
  'crowd.scene.cosmos': '2021, debris that falls back',
  'crowd.scene.starlink': 'The Starlink satellites',
  'crowd.story.today':
    'More than four objects in five stay below 2,000 km (1,200 miles).',
  'crowd.story.sputnik':
    'Two objects to begin with: Sputnik, and the rocket stage that carried it. Play the years to see the others arrive.',
  'crowd.story.ring':
    'At 35,786 km (22,236 miles) above the equator, a satellite goes round in one day, like the ground below it: seen from here, it does not move. Television dishes point at this ring.',
  'crowd.story.fengyun':
    'In white, the pieces of a Chinese weather satellite, destroyed by China in January 2007 to test a weapon. Still in orbit this month: {count}.',
  'crowd.story.collision':
    'In white, the pieces of two satellites, one American and one Russian, that hit each other on February 10, 2009: the first accident of its kind. Still in orbit this month: {count}.',
  'crowd.story.cosmos':
    'In white, the pieces of an old satellite, destroyed by Russia in November 2021 to test a weapon. They were low, where a little air still slows them down: they fell back one after another. Still in orbit this month: {count}.',
  'crowd.story.starlink':
    'In white, the satellites of a single network, Starlink, which carries the internet. In orbit this month: {count}. Today that is more than one satellite in two.',
  'crowd.moon':
    'In Educational mode the Moon is drawn too close: in reality it is nine times farther than this ring.',
  'crowd.note':
    'Each dot is far bigger than the object it marks. Heights and tilts are real, but they are those of the start of each life: some objects have since climbed, others have sunk. The place along the path is not in the catalog: it is drawn at random. Everything moves {haste} times faster than in reality. Only objects big enough to be tracked from the ground are here. ESA estimates that there are more than 1.2 million pieces larger than 1 cm (0.4 inch).',
  'lights.label': 'The lights of the night since 1992',
  'lights.lead':
    'From space, city lights draw a map of people at night. Satellites have watched them since 1992. Some countries light up, others go dark.',
  'lights.show': 'Show the lights on the globe',
  'lights.slider': 'Years',
  'lights.period': '{first}-{last}',
  'lights.compare': 'Show what has changed',
  'lights.change': '{before} → {after}',
  'lights.change.lit': 'brighter than before',
  'lights.change.out': 'darker than before',
  'lights.change.same': 'lit, with little change',
  'lights.world': 'The world',
  'lights.now': '{who}, {period}: {change}',
  'lights.start': 'this is the starting point.',
  'lights.times': '{count} times the light of {before}.',
  'lights.more': '{percent} more light than in {before}.',
  'lights.less': '{percent} less light than in {before}.',
  'lights.same': 'about as much light as in {before}.',
  'lights.few': 'too little light at the start to compare.',
  'lights.touch': 'Touch a country to see how its light has changed.',
  'lights.places': 'Where to look',
  'lights.place.world': 'The world',
  'lights.place.china': 'China lights up',
  'lights.place.india': 'India gets electricity',
  'lights.place.koreas': 'The two Koreas',
  'lights.place.syria': 'Syria at war',
  'lights.place.ukraine': 'Ukraine at war',
  'lights.place.france': 'France switches off',
  'lights.note':
    'Each map is the average of several years, in squares 9 km (6 miles) wide. Two families of satellites took turns, and researchers matched them. Teams do not agree on how fast the world is brightening: another one finds at least 49% more light between 1992 and 2017, where this record finds about twice as much light. These satellites cannot see the blue light of LED lamps. Forest fires and gas flares shine too. Crimea is not counted in any country.',
  'ocean.label': 'Empty the oceans',
  'ocean.lead':
    'What is under the sea? Pull out the plug: the water goes down, and mountains, valleys and trenches appear.',
  'ocean.show': 'Show the sea floor',
  'ocean.drain': 'Empty the oceans',
  'ocean.fill': 'Fill them again',
  'ocean.slider': 'Lower the sea',
  'ocean.level': 'Sea {height} lower',
  'ocean.level.today': 'Today’s sea',
  'ocean.now.full': 'The oceans are full.',
  'ocean.now': '{level}. Sea floor left dry: {dry}. Water left: {left}.',
  'ocean.trace': 'almost none',
  'ocean.scale': 'Depth of the sea floor',
  'ocean.places': 'What appears',
  'ocean.choose': 'Choose a place',
  'ocean.place.world': 'The edges of the continents',
  'ocean.place.atlantic': 'The mountains of the Atlantic',
  'ocean.place.mediterranean': 'The Mediterranean, dry',
  'ocean.place.zealandia': 'Zealandia, the sunken continent',
  'ocean.place.hawaii': 'Hawaii, higher than Everest',
  'ocean.place.mariana': 'The Mariana Trench, the deepest',
  'ocean.named.atlantic': 'Mid-Atlantic Ridge',
  'ocean.touch': 'Touch the sea: how deep is it there?',
  'ocean.land': 'This is land. Touch the sea.',
  'ocean.depth': 'Here, the sea is about {depth} deep.',
  'ocean.towers': 'That is {count} Eiffel Towers on top of each other.',
  'ocean.note':
    'The sea goes down everywhere at once, as if every hollow had its own plug. Heights look nine times steeper than they are, or they would not show. One square of the map is about 9 km (6 miles) wide: small islands and narrow valleys are missing.',
  'rain.label': 'A raindrop’s way to the sea',
  'rain.lead':
    'A raindrop runs downhill, from stream to river. Touch a piece of land to see where it goes.',
  'rain.show': 'Show where rain flows',
  'rain.ocean.closed': 'No way out: the water evaporates',
  'rain.ocean.atlantic': 'To the Atlantic Ocean',
  'rain.ocean.pacific': 'To the Pacific Ocean',
  'rain.ocean.indian': 'To the Indian Ocean',
  'rain.ocean.arctic': 'To the Arctic Ocean',
  'rain.place': 'Let it rain on',
  'rain.choose': 'Choose a place',
  'rain.place.alps': 'The Swiss Alps: four drops, four seas',
  'rain.place.montana': 'Montana, USA: three drops, three oceans',
  'rain.place.itasca': 'Lake Itasca, where the Mississippi begins',
  'rain.place.amazon': 'Peru, where the Amazon begins',
  'rain.place.moscow': 'Moscow, far from any ocean',
  'rain.by': 'Rivers: {rivers}.',
  'rain.ends': 'End: {sea}, after about {length}.',
  'rain.stays': 'It stops after about {length}, in a hollow with no way out.',
  'rain.replay': 'Let it rain again',
  'rain.note':
    'The brighter region is all the land whose water ends at the same place. The map follows the shape of the ground in squares of about 9 km (6 miles): small streams, dams and canals are not in it.',
  'people.label': 'The Earth fills up',
  'people.lead':
    'Each dot is one million people. Watch them appear, from 12,000 years ago to today.',
  'people.show': 'Show the dots',
  'people.time': 'Time',
  'people.play': 'Play the centuries',
  'people.now': '{when}, on the whole Earth: {people}',
  'people.now.americas': '{when}, in the Americas: {people}',
  'people.ago': '{years} years ago',
  'people.year': 'Year {year}',
  'people.nobody': 'almost nobody',
  'people.half': 'Show half of humanity',
  'people.half.text':
    'Half of all people live in one circle, {km} around its center.',
  'people.around': 'Touch the globe, or choose: who lived less than {km} away?',
  'people.choose': 'Choose a place',
  'people.place.cairo': 'Cairo, on the Nile',
  'people.place.dhaka': 'Dhaka, Bangladesh',
  'people.place.mexico': 'Mexico City',
  'people.place.paris': 'Paris, France',
  'people.place.tokyo': 'Tokyo, Japan',
  'people.place.lagos': 'Lagos, Nigeria',
  'people.note':
    'Nobody counted people so long ago. Before the first censuses, these numbers are worked out by researchers: fairly sure for a large region, much less for one place.',
  'travellers.label': 'The great travellers',
  'travellers.lead':
    'Ten animals wore a small tag that told where they were, day after day. Follow their journeys across the globe.',
  'travellers.show': 'Show the animals',
  'travellers.pick': 'Follow',
  'travellers.all': 'All ten, through the year',
  'travellers.time': 'Day',
  'travellers.play': 'Play the journey',
  'travellers.name.gull-atlantic': 'The Atlantic gull',
  'travellers.name.gull-pacific': 'The Pacific gull',
  'travellers.name.godwit': 'The godwit',
  'travellers.name.whale': 'The humpback whale',
  'travellers.name.turtle': 'The green turtle',
  'travellers.name.penguin': 'The young emperor penguin',
  'travellers.name.stork': 'The young stork',
  'travellers.name.osprey': 'The osprey',
  'travellers.name.cuckoo': 'The young cuckoo',
  'travellers.name.zebra': 'The zebra',
  'travellers.story.all':
    'They did not all travel in the same year: here, each one is shown on the same day of its own year. There are some on every side: turn the globe, and touch an animal to follow it.',
  'travellers.story.gull-atlantic':
    'He nests on an islet of the Canadian Arctic and spends the winter off South Africa, {far} away. On the same islet, others go to Peru. Scientists even followed a couple who parted this way two years running, and met again at the nest.',
  'travellers.story.gull-pacific':
    'Same islet, same summer, same kind of gull, but another ocean: this one spends the winter off Peru, then comes back to the nest in June, after at least {path}.',
  'travellers.story.godwit':
    'From Alaska to New Zealand, 11,000 kilometers (6,800 miles) without landing: nine days of flight. A godwit cannot rest on the water. It lives on its fat, and can double its weight before leaving.',
  'travellers.story.whale':
    'It leaves the warm coast of Australia for Antarctica, where the krill is: {path} at least. On the way, whales of this group sometimes stop for up to 35 days to eat. Hunting had almost wiped them out.',
  'travellers.story.turtle':
    'She laid her eggs on an island in the middle of the Indian Ocean, then swam to the coast of Mozambique, {far} away. Turtles find their way in the open sea, but their map is rough: some miss the island they seek and have to search for it.',
  'travellers.story.penguin':
    'It has just left the colony where it was born, at the edge of Antarctica. It spends its whole first year at sea, up to {far} from home, and swims at least {path}.',
  'travellers.story.stork':
    'Hatched that year in Germany, it follows the adults to Africa. They go around the Mediterranean: storks glide on rising warm air, and there is almost none above the sea.',
  'travellers.story.osprey':
    'He leaves his nest near New York, spends the winter in Brazil, {far} away, and in spring comes back to less than 10 kilometers (6 miles) from where he started. Ospreys return to the same nest year after year.',
  'travellers.story.cuckoo':
    'A cuckoo never meets its parents: other birds raise it. Before its first journey, scientists carried this one 1,800 kilometers (1,100 miles) to the east. Alone, it still found the way to Africa.',
  'travellers.story.zebra':
    'In Botswana, she follows the rain and the grass, then comes back. From 1968 to 2004, fences cut this route. When they came down, the zebras took it again.',
  'travellers.note':
    'The line joins one position a day, sometimes fewer. The places of the two gulls and of the godwit, read from the light of day, can be wrong by about 200 kilometers (120 miles).',
  'gravity.label': 'Heavier here, lighter there',
  'gravity.lead.moon':
    'The Moon does not pull the same everywhere: under its round seas, hidden masses pull harder. Set a scale for the Moon, so that it shows {weight} on average. Here is what it shows elsewhere.',
  'gravity.lead.mars':
    'Mars does not pull the same everywhere. Set a scale for Mars, so that it shows {weight} on average. Here is what it shows elsewhere: the giant volcanoes add weight, the great canyon takes some away.',
  'gravity.show': 'Show where things weigh more or less',
  'gravity.whole.mars': 'All of Mars',
  'gravity.more': 'The scale shows {weight}: {gap} more than average.',
  'gravity.less': 'The scale shows {weight}: {gap} less than average.',
  'gravity.plate': '{place}: {weight}',
  'gravity.place.serenity': 'Sea of Serenity',
  'gravity.place.crises': 'Sea of Crises',
  'gravity.place.orientale': 'Eastern Sea',
  'gravity.place.olympus': 'Olympus Mons, the giant volcano',
  'gravity.place.valles': 'Valles Marineris, the great canyon',
  'gravity.place.isidis': 'The plain of Isidis',
  'gravity.story.serenity':
    'One of the five great hidden masses of the side facing us. All five lie under round seas, which you can see from Earth with binoculars.',
  'gravity.story.crises':
    'A flat floor, and yet one weighs more there than in the ring around it, which is much lighter: all the mass is in the middle.',
  'gravity.story.orientale':
    'A target: heavy in the middle, light around it, heavy again farther out. A giant impact dug this hole, and dense rock from the depths rose toward the surface.',
  'gravity.story.olympus':
    'The strongest pull of all Mars: the mountain is so large that it attracts you. But right at the top, so far from the center of Mars, one weighs less all the same.',
  'gravity.story.valles':
    'Here, rock is missing: a canyon 2,500 miles (4,000 kilometers) long. Less rock under your feet, less weight.',
  'gravity.story.isidis':
    'No mountain here, just a wide plain in an old impact basin. The mass is hidden below, as under the seas of the Moon.',
  'gravity.note.moon':
    'Measured in {first} by two small probes flying one behind the other. The values compare places at the same altitude.',
  'gravity.note.mars':
    'Measured from {first} to {last} by following three spacecraft around Mars. The values compare places at the same altitude.',
  'drift.label': 'A bottle in the sea',
  'drift.lead':
    'Touch the sea: 200 bottles set off from there. Each one moves in hops of ten days, and every hop is a trip that a real buoy made in those waters.',
  'drift.show': 'Show the bottles',
  'drift.pick': 'Throw them from',
  'drift.pick.none': 'Choose a place, or touch the sea',
  'drift.time': 'Time at sea',
  'drift.play': 'Let them drift',
  'drift.now': 'Bottles ashore after {time}: {count} out of {all}.',
  'drift.plate': '{time}: {count} of {all} ashore',
  'drift.country': '{country}: {count}',
  'drift.arrived': '{country}, after {time}',
  'drift.coast': 'A remote coast',
  'drift.far':
    'The white line follows the first one to finish a great voyage: {country}, after {time}.',
  'drift.none': 'In ten years, none of them lands far from here.',
  'drift.nowhere': 'Land, or waters no buoy has crossed',
  'drift.place.florida': 'Miami, in Florida',
  'drift.place.ducks': 'The lost ducks, in the North Pacific',
  'drift.place.paula': 'The bottle of 1886, off Australia',
  'drift.place.patch': 'The garbage patch of the Pacific',
  'drift.story.florida':
    'A girl from Florida threw a bottle between Miami and the Bahamas. Two years later, someone picked it up on a beach in Normandy, in France.',
  'drift.story.ducks':
    'In January 1992, a ship lost 28,800 bath toys here: ducks, turtles, beavers and frogs. The first ones were found in Alaska in November.',
  'drift.story.paula':
    'On June 12, 1886, a German sailing ship threw a bottle overboard here to study the currents. It was found in the sand of Australia nearly 132 years later. Most of ours leave for Africa.',
  'drift.story.patch':
    'Here the currents turn in a great circle and hold on to whatever floats: garbage gathers here. After ten years, most of the bottles are still at sea.',
  'drift.note':
    'The hops come from {buoys} buoys followed since {first}. Our bottles never sink; a real one can fill up, or break.',
  'compass.label': 'The wandering North Pole',
  'compass.lead':
    'A compass does not point to the North Pole. It follows the magnetic field of the Earth, and that one never stays still. Touch the globe to put a compass there.',
  'compass.show': 'Show the compasses and the path of the pole',
  'compass.pole.north': 'North Pole',
  'compass.pole.south': 'South Pole',
  'compass.pole.now':
    '{year}: the magnetic pole is {away} from the North Pole, and it moved {speed} in a year.',
  'compass.pole.first':
    '{year}: the magnetic pole is {away} from the North Pole.',
  'compass.speed': '{year}: {km} in a year',
  'compass.plate': '{year}: {text}',
  'compass.true': 'due true north',
  'compass.east': '{angle}° east of true north',
  'compass.west': '{angle}° west of true north',
  'compass.unknown': 'compass unknown before {first}',
  'compass.points': 'The compass points {where}.',
  'compass.walk':
    'Walk {walk} straight along the needle: you end up {miss} away from your goal.',
  'compass.pick.none': 'The whole path of the pole',
  'compass.place.greenwich': 'Greenwich, in London',
  'compass.place.fairbanks': 'Fairbanks, in Alaska',
  'compass.place.resolute': 'Resolute, in northern Canada',
  'compass.story.greenwich':
    'In September 2019, for the first time in about 360 years, the compass pointed to true north here. It was only passing through: it now drifts east.',
  'compass.story.fairbanks':
    'The number painted on a runway is its heading on the compass, in tens of degrees. In 2009, runway 1 of this airport became runway 2. It had not moved; the compass had.',
  'compass.story.resolute':
    'The magnetic pole walked past this island. In 1900, a compass here pointed almost south; today it is nearly right again. So close to the pole, the force that turns the needle is very weak.',
  'compass.chart': '{place}: east at the top, west at the bottom',
  'compass.cause':
    'The field is made far below our feet, by liquid iron that swirls around the heart of the Earth. In the south, the magnetic pole is out at sea, {away} from the South Pole.',
  'compass.note':
    'The path comes from models, not from a visit every year. The compasses are calculated from {first} on; magnetic rocks and solar storms can still turn a real one aside.',
  'seaice.label': 'Sea ice since 1979',
  'seaice.lead':
    'Around the poles, the sea itself freezes. Satellites have drawn its ice every month since {first}.',
  'seaice.show': 'Show the ice of the month',
  'seaice.pole': 'Pole',
  'seaice.pole.north': 'The Arctic',
  'seaice.pole.south': 'The Antarctic',
  'seaice.month': 'Month',
  'seaice.plate': '{month}: {extent}',
  'seaice.unknown': 'no measurement',
  'seaice.extent.metric.one': '{extent} million km²',
  'seaice.extent.imperial.one': '{extent} million square miles',
  'seaice.extent.metric': '{extent} million km²',
  'seaice.extent.imperial': '{extent} million square miles',
  'seaice.play.years': 'Every {month}, year after year',
  'seaice.play.months': 'The twelve months of a year',
  'seaice.chart': '{pole} in {month}, one bar per year',
  'seaice.change.less':
    'From {from} to {to}, the ice of this month covers {share} less than from {first} to {last}.',
  'seaice.change.more':
    'From {from} to {to}, the ice of this month covers {share} more than from {first} to {last}.',
  'seaice.change.same':
    'From {from} to {to}, the ice of this month covers as much as from {first} to {last}.',
  'seaice.story.north':
    'An ocean with land all around. Bright ice sends back more than half of the sunlight; dark water, only 6%. Less ice means more heat kept.',
  'seaice.story.south':
    'A continent with an ocean all around: nearly all the ice melts each summer and comes back each winter. It held for a long time, even reaching a record in 2014; the smallest summers have all come since 2017.',
  'seaice.note':
    'The orange line is the edge of the ice in {first}, the same month. A square of 25 km counts once ice covers 15% of its water; the number is the average of the days of the month. Sea ice already floats: when it melts, the sea does not rise.',
  'warming.label': 'The Earth is warming',
  'warming.lead':
    'Each color says how much warmer or colder a year was than the average of {from} to {to}, at that place. Show the map, then touch the globe to read any spot.',
  'warming.show': 'Show the map of the year',
  'warming.pick.none': 'The whole globe',
  'warming.place.arctic': 'The Arctic, in Svalbard',
  'warming.place.cold-spot': 'The cold spot of the Atlantic',
  'warming.place.el-nino': 'The Pacific of El Niño',
  'warming.plate': '{year}: {heat}',
  'warming.unknown': 'not enough measurements',
  'warming.year.part': '{year}, up to {month}',
  'warming.story.arctic':
    'Nowhere warms as fast as the Arctic. One of the main reasons: bright sea ice sent the sunlight back to space; the dark water that replaces it keeps the heat.',
  'warming.story.cold-spot':
    'One of the rare places that have cooled. Scientists suspect the great currents that bring warm water here: they may be weakening. The air plays its part too.',
  'warming.story.el-nino':
    'Every few years, the trade winds weaken and warm water flows back toward America: this is El Niño. The tallest red bars are its years.',
  'warming.change.warmer':
    'From {from} to {to}, it was {heat} warmer than from {first} to {last}.',
  'warming.change.colder':
    'From {from} to {to}, it was {heat} colder than from {first} to {last}.',
  'warming.change.unknown':
    'Nobody was measuring here in {from}: we cannot say how much it has changed since.',
  'warming.note':
    'One value covers about 200 km, and far from weather stations it is filled from the nearest ones, up to 1,200 km away. Where there are none, the map leaves the Earth bare. At sea, it is the temperature of the water.',
  'moonheat.label': 'Hot and cold',
  'moonheat.lead':
    'With no air to soften anything, the ground near the equator goes from {high} at noon to {low} before dawn. Show the map, then touch the Moon to read any spot.',
  'moonheat.show': 'Show the temperature of the ground',
  'moonheat.pick': 'Go to a place',
  'moonheat.pick.none': 'The whole Moon',
  'moonheat.noon': 'Under the Sun',
  'moonheat.plate': '{place}: {heat}',
  'moonheat.place.apollo-11': 'Apollo 11',
  'moonheat.place.pit': 'The Tranquility pit',
  'moonheat.place.tycho': 'Tycho',
  'moonheat.place.chang-e-4': 'Chang’e 4, on the far side',
  'moonheat.place.hermite': 'Hermite, near the north pole',
  'moonheat.place.haworth': 'Haworth, near the south pole',
  'moonheat.place.touched': 'The spot you touched',
  'moonheat.story.apollo-11':
    'The first two people on the Moon landed here early in the lunar morning, long before the heat of noon.',
  'moonheat.story.pit':
    'A hole about 100 m deep. At the bottom, in the shade, it is always about {pit}, according to NASA: one day, a shelter. It is too small for this map, which shows the ground around it.',
  'moonheat.story.tycho':
    'A young crater full of rocks. Rocks keep the heat of the day better than dust: just before dawn, this ground is {more} warmer than the average at its latitude.',
  'moonheat.story.chang-e-4':
    'The far side is not a dark side: we never see it from Earth, but the Sun warms it just as much.',
  'moonheat.story.hermite':
    'In 2009, at the bottom of this crater, the LRO probe measured {record}. NASA calls it the lowest temperature then measured anywhere in the Solar System.',
  'moonheat.story.haworth':
    'The floor of this crater has probably been in shadow for more than 3 billion years. Ice that falls there stays: it is one of the best places to look for water.',
  'moonheat.now': '{heat} now: it is {time} there.',
  'moonheat.range':
    'In one lunar day: from {low} to {high}. The dotted line is {zero}.',
  'moonheat.axis.midnight': 'midnight',
  'moonheat.axis.noon': 'noon',
  'moonheat.go.noon': 'Go to noon there',
  'moonheat.go.dawn': 'Go to the end of the night there',
  'moonheat.note':
    'A lunar day lasts 29 and a half of ours; we split it into 24 hours. The values are averages of measurements from {from} to {to}, good to a few degrees, less so at sunrise and sunset. A hollow narrower than 15 km blends into its surroundings, and eclipses are not shown.',
  'newcraters.label': 'New craters',
  'newcraters.lead':
    '{count} holes found by comparing photos taken from orbit: in the first one the ground is untouched, in the next one a stone has fallen. From the tremors felt by the InSight probe, {least} to {most} holes more than {width} wide are dug each year across the whole planet.',
  'newcraters.legend':
    'The bigger the dot, the wider the hole. Blue: ice was seen there, for certain or perhaps. Empty circle: a crater you can see up close.',
  'newcraters.pick': 'Choose a crater',
  'newcraters.none': 'None',
  'newcraters.group.close': 'To see up close',
  'newcraters.group.largest': 'The widest',
  'newcraters.group.dated': 'The best dated',
  'newcraters.group.ice': 'With ice',
  'newcraters.name': '{width}, near {near}',
  'newcraters.name.december-2021': 'Crater of 24 December 2021',
  'newcraters.name.march-2012': 'Crater of March 2012',
  'newcraters.width': 'It is about {width} wide.',
  'newcraters.cluster':
    'The stone broke up in the air and dug several holes. Whole, it would have dug a single one {width} wide.',
  'newcraters.between':
    'Photo without the crater: {from}. Photo with it: {to}.',
  'newcraters.undated':
    'Its dates are not reliable: here the catalogue names photos of another place.',
  'newcraters.ice.yes': 'Ice was seen there.',
  'newcraters.ice.maybe': 'It may show some ice.',
  'newcraters.small':
    'It is too small for the map of the globe: you only see its region.',
  'newcraters.story.december-2021':
    'A stone {small} to {big} across fell here on 24 December 2021. The InSight probe, far away, felt the ground shake. The hole is {width} wide and {depth} deep. Debris flew as far as {far}. From very close, the pale specks around it are blocks of ice.',
  'newcraters.story.march-2012':
    'The camera that watches the weather on Mars saw a dark stain about {stain} wide appear between 27 and 28 March 2012. In the middle, photos from closer up then showed this hole, {width} across at its widest, and a swarm of small ones.',
  'newcraters.margin':
    'The catalogue gives the centre of the photo, up to two kilometres from the hole. The place of the {count} craters to see up close was read on their image.',
  'flashes.label': 'Impact flashes',
  'flashes.lead':
    'When a stone from space hits the night side of the Moon, the flash can be seen from Earth. NASA filmed {nasa} of them from 2005 to 2020, and the Athens observatory {athens} more from 2019 to 2023. Outside meteor showers, about {rate} stones an hour fall on the whole Moon.',
  'flashes.legend':
    'Dot: a flash; the longer it lasted, the bigger the dot. Blue: it came during a named meteor shower. Circle: a new crater, photographed. White glow: the flash of this moment, kept lit for two minutes.',
  'flashes.pick': 'Choose a flash or a crater',
  'flashes.none': 'None',
  'flashes.jump': 'Go to the moment of the flash',
  'flashes.group.craters': 'New craters, in photographs',
  'flashes.group.longest': 'The longest flashes',
  'flashes.group.others': 'No named shower',
  'flashes.crater.march-2013': 'Crater of 17 March 2013',
  'flashes.crater.september-2013': 'Crater of 11 September 2013',
  'flashes.lasted': 'The flash lasted {seconds} s, near the crater {near}.',
  'flashes.during': 'It came during a meteor shower: {shower}.',
  'flashes.during.unsure':
    'It may belong to a meteor shower, {shower}: NASA is not sure.',
  'flashes.stone':
    'The stone weighed between {least} and {most} and dug a hole {small} to {large} wide. The range is wide because nobody knows exactly what share of the energy turns into light.',
  'flashes.by.nasa': 'Filmed by NASA.',
  'flashes.by.athens': 'Filmed by the Athens observatory.',
  'flashes.by.spain': 'Filmed from Spain.',
  'flashes.story.march-2013':
    'On 17 March 2013, a stone of about {mass} hit here. The flash lasted {seconds} s: the brightest NASA had recorded until then. A probe in orbit, LRO, then found the crater, {width} wide. The dark patch and the pale rays are soil thrown out by the impact.',
  'flashes.story.september-2013':
    'On 11 September 2013, telescopes in Spain saw a flash here that lasted {seconds} s. The stone may have weighed {mass}. The LRO probe found the crater, {width} wide, with its dark rays.',
  'flashes.story.mcgetchin':
    'This crater was born between April and May 2024. Galaxy’s lists contain no flash for it: the LRO probe found it by comparing photographs. It is {width} wide and {depth} deep.',
  'flashes.margin':
    'Athens places its flashes to within {athens}. NASA’s list had put the one of 17 March 2013 {missed} away from the crater found later.',
  'flashes.shower.GEM': 'the Geminids',
  'flashes.shower.TAU': 'the Taurids',
  'flashes.shower.ORI': 'the Orionids',
  'flashes.shower.LYR': 'the Lyrids',
  'flashes.shower.LEO': 'the Leonids',
  'flashes.shower.SDA': 'the Southern Delta Aquariids',
  'flashes.shower.QUA': 'the Quadrantids',
  'flashes.shower.VIR': 'the Virginids',
  'flashes.shower.ETA': 'the Eta Aquariids',
  'flashes.shower.ELY': 'the Eta Lyrids',
  'flashes.shower.PER': 'the Perseids',
  'flashes.shower.JBO': 'the June Bootids',
  'flashes.shower.AUR': 'the Aurigids',
  'volcanoes.label': 'Active volcanoes',
  'volcanoes.lead':
    'Galileo, Juno and the large telescopes on Earth found {count} volcanic heat sources here. Together they give off {total} gigawatts: {times} times all the electricity the world asked for in {year}.',
  'volcanoes.legend':
    'The bigger the dot, the more powerful the source: one step bigger each time the power is multiplied by ten. These are markers: Galaxy does not draw the lava.',
  'volcanoes.pick': 'Choose a volcano',
  'volcanoes.strongest': 'The most powerful',
  'volcanoes.named': 'Others with a name',
  'volcanoes.unnamed': 'Without a name',
  'volcanoes.unnamed.at': 'Unnamed, {lat}, {lon}',
  'volcanoes.centre': '{name}, eruptive centre',
  'volcanoes.power': 'Power: {power} GW.',
  'volcanoes.loki':
    'It goes up and down between about {from} and {to}; this is its average.',
  'volcanoes.world':
    'That is {times} times all the electricity the world asked for in {year}.',
  'volcanoes.weakest': 'As much as the {count} weakest sources together.',
  'volcanoes.heat':
    'Average temperature: {temperature}, over the surface of a disc {width} across. That average counts the cooled crust as well as the lava. At night the ground of Io falls to about {night}.',
  'volcanoes.cold': 'Its temperature is not published.',
  'volcanoes.seen.juno':
    'Discovered by the Juno probe; the power is the highest it recorded.',
  'volcanoes.seen.telescope':
    'Discovered by the large Keck and Gemini telescopes, from Earth.',
  'volcanoes.margin':
    'These readings are years apart, up to 2023: a volcano may have faded or flared up since.',
  'quakes.label': 'Quakes',
  'quakes.show': 'Show them on the globe',
  'quakes.pick': 'Choose a tremor',
  'quakes.none': 'None',
  'quakes.jump': 'Go to that day',
  'quakes.reading': 'Reading the record…',
  'quakes.failed':
    'The record could not be read. Close and open this block to try again.',
  'quakes.hours': '{hours} h {minutes} min',
  'quakes.minutes': '{minutes} minutes',
  'quakes.lasted': 'The instruments felt it for {time}.',
  'quakes.missed':
    'The lander had placed it {distance} away: that is the empty circle.',
  'quakes.doubtful':
    'The source hesitates with another place, far from this one.',
  'quakes.name.nest': 'Nest {id}, {depth} down',
  'quakes.name.sized': '{day}, magnitude {magnitude}',
  'quakes.nest':
    'It lies {depth} below the ground, give or take {error}. {count} tremors were noted in this same spot.',
  'quakes.nest.assumed':
    'Its depth could not be measured: the source assumes {depth}, give or take {error}. {count} tremors were noted in this same spot.',
  'quakes.nest.place': 'Its place is known to within {error}.',
  'quakes.story.shallow': 'The Moon shook here on {day}.',
  'quakes.story.crash':
    'This craft was dropped on the Moon on purpose on {day}, to make it shake.',
  'quakes.story.quake': 'Mars shook here on {day}.',
  'quakes.story.impact':
    'A stone fell from the sky here on {day}, and a probe photographed the crater.',
  'quakes.size.moon':
    'Magnitude {magnitude} in the source, about one more on the Richter scale.',
  'quakes.size.mars': 'Magnitude {magnitude}.',
  'quakes.family.quake': 'Quakes',
  'quakes.family.impact': 'Fallen stones, crater photographed',
  'quakes.family.shallow': 'Shallow',
  'quakes.family.crash': 'Craft dropped on purpose',
  'quakes.family.nest': 'Deep down, busiest first',
  'quakes.moon.lead':
    'From {from} to {to}, the instruments set down by the Apollo crews noted {all} tremors. {deep} came from deep down, {impacts} from stones falling from the sky and {shallow} from shallow quakes. The other {others} are of uncertain or different kinds.',
  'quakes.moon.place':
    'These have a known place: {shallow} shallow quakes, {nests} deep nests that shake again and again, and {crashes} craft dropped on purpose.',
  'quakes.moon.legend':
    'Orange: shallow quakes, drawn on the ground. Violet: deep down, drawn at its true depth, at the end of a line that starts from the ground. White cross: craft dropped on purpose. Green triangle: the instruments. Only the side facing you is drawn.',
  'quakes.moon.margin':
    'These places are rough. The source warns that shallow quakes are not known to within one degree, {degree} on the ground. It could not measure their depth either: it assumes {depth}.',
  'quakes.mars.lead':
    'From {from} to {to}, the InSight lander noted {all} tremors: {quakes} quakes, and {crackles} very short crackles. With a single instrument, their place is rarely known: {placed} have one.',
  'quakes.mars.place':
    '{near} of the {of} quakes with a place come from the same area, less than {distance} from {region}, a land of faults.',
  'quakes.mars.legend':
    'Orange: quakes. Blue: fallen stones whose crater was photographed; the empty circle is where the lander had placed them. Green triangle: the lander. Only the side facing you is drawn.',
  'quakes.mars.margin':
    'The places of the quakes are rough. Twice, a probe photographed the crater of a distant fall: the lander had placed it {least} and {most} away.',
  'stones.title': 'Where these stones came from',
  'stones.close': 'Close the stones’ orbits',
  'stones.pick': 'Choose a stone',
  'stones.all': 'All together',
  'stones.lead':
    'Cameras, radars and once a telescope measured the fall of these stones well enough to work out the path they followed around the Sun.',
  'stones.open': 'See their paths',
  'stones.about.all':
    'The paths of {count} stones before they hit the Earth. {reach} of them went as far as the asteroid belt, between Mars and Jupiter; the others stayed closer to the Sun.',
  'stones.about.one':
    '{name}, {country}, {date}. Its path ran from {near} to {far} AU from the Sun (1 AU: the distance from the Earth to the Sun). One lap took {years} years.',
  'stones.margin':
    'The farthest point is known to within {margin} AU: that is the thick stroke.',
  'stones.inner': 'It did not reach the asteroid belt.',
  'stones.day': 'Go to the day it fell',
  'stones.note':
    'The line is the path computed as it was before the Earth pulled on the stone; dotted, the part below the plane of the Earth’s orbit. The stone itself is not drawn. A 2025 list counts {known} falls measured this way; these ones were all computed by the same method.',
  'stones.more': 'How we know',
  'stones.belt': 'asteroid belt',
  'stones.belt.source': 'asteroid belt: JPL',
  'stones.far': 'farthest: {au} AU',
  'stones.meet': 'the Earth, {date}',
  'journal.back.dismiss': 'Forget the way back',
  'ancient.label': 'The Earth of long ago',
  'ancient.reading': 'Loading the maps…',
  'ancient.failed':
    'The maps did not arrive. Close and reopen this section to try again.',
  'ancient.lead':
    'The continents move, a few centimetres a year. Over millions of years they meet, join and tear apart. Move the slider to go back in time.',
  'ancient.show': 'Show this age on the globe',
  'ancient.slider': 'How long ago',
  'ancient.today': 'today',
  'ancient.age': '{age} million years ago',
  'ancient.state':
    '{age}: {period}. {land}% of the globe is above water ({now}% today).',
  'ancient.state.now': '{age}: {period}. {land}% of the globe is above water.',
  'ancient.between': 'between {a} and {b}',
  'ancient.play': 'Run time to today',
  'ancient.pause': 'Pause',
  'ancient.city.pick': 'Follow a city of today',
  'ancient.city.none': 'No city',
  'ancient.city': '{city}, {age}: {then}, {ground}. Today: {today}.',
  'ancient.city.now': '{city} today: {today}.',
  'ancient.city.unborn':
    '{city}: this ground did not exist yet. It formed about {born} million years ago.',
  'ancient.city.unknown': '{city}: nobody knows where this ground was.',
  'ancient.north': '{deg}° north',
  'ancient.south': '{deg}° south',
  'ancient.equator': 'on the equator',
  'ancient.ground.land': 'on dry land',
  'ancient.ground.mountain': 'in the mountains',
  'ancient.ground.sea': 'under the sea',
  'ancient.ground.deep': 'under a deep ocean',
  'ancient.moments': 'Moments to see',
  'ancient.moment': '{age}: {what}',
  'ancient.moment.540':
    'almost all the major groups of animals appear, in about 40 million years.',
  'ancient.moment.375': 'the first forests, and the first four-legged animals.',
  'ancient.moment.305':
    'the continents gather. Huge swampy forests will turn into coal.',
  'ancient.moment.255':
    'Pangaea, a single land stretching from pole to pole. Soon afterwards comes the greatest extinction of all.',
  'ancient.moment.200': 'Pangaea starts to tear apart.',
  'ancient.moment.150':
    'the Atlantic opens. It is the time of Brachiosaurus and Archaeopteryx, one of the first known birds.',
  'ancient.moment.90':
    'the sea is high. It cuts North America in two, and Europe is a scatter of islands.',
  'ancient.moment.65':
    'an asteroid has just hit Mexico. The dinosaurs are gone, except for the birds.',
  'ancient.moment.45':
    'India, come from the south, runs into Asia. The Himalayas start to rise.',
  'ancient.note':
    'These maps are reconstructions, not photos. The rocks tell where there was sea, desert or mountain; the magnetism frozen in them tells how far from the equator they formed. The further back, the less certain: at the oldest ages, geologists know the latitude of a land better than its longitude. The colours show height, not plants. The cities mark today’s places, to find your way.',
  'ancient.land.africa': 'Africa',
  'ancient.land.south-america': 'South America',
  'ancient.land.north-america': 'North America',
  'ancient.land.antarctica': 'Antarctica',
  'ancient.land.australia': 'Australia',
  'ancient.land.india': 'India',
  'ancient.land.europe': 'Europe',
  'ancient.land.siberia': 'Siberia',
  'ancient.land.china': 'China',
  'ancient.land.arabia': 'Arabia',
  'ancient.land.greenland': 'Greenland',
  'ancient.period.cambrian': 'Cambrian',
  'ancient.period.ordovician': 'Ordovician',
  'ancient.period.silurian': 'Silurian',
  'ancient.period.devonian': 'Devonian',
  'ancient.period.carboniferous': 'Carboniferous',
  'ancient.period.permian': 'Permian',
  'ancient.period.triassic': 'Triassic',
  'ancient.period.jurassic': 'Jurassic',
  'ancient.period.cretaceous': 'Cretaceous',
  'ancient.period.paleogene': 'Paleogene',
  'ancient.period.neogene': 'Neogene',
  'ancient.period.quaternary': 'Quaternary',
  'plates.label': 'The plates of today',
  'plates.show': 'Draw their edges on the globe',
  'plates.kind.apart': 'The plates move apart',
  'plates.kind.slide': 'They slide past each other',
  'plates.kind.close':
    'They move closer: one dives under the other, or they fold',
  'plates.pick': 'Go and see an edge',
  'plates.none': 'Choose a place',
  'plates.place.iceland': 'Iceland',
  'plates.place.east-africa': 'Rift Valley, Ethiopia',
  'plates.place.east-pacific': 'Pacific floor, near Easter Island',
  'plates.place.california': 'San Andreas Fault, California',
  'plates.place.istanbul': 'Istanbul',
  'plates.place.new-zealand': 'Alpine Fault, New Zealand',
  'plates.place.himalaya': 'Himalayas',
  'plates.place.japan': 'Japan Trench',
  'plates.place.chile': 'Coast of Chile',
  'plates.place.tonga': 'Tonga Trench',
  'plates.story.iceland':
    'Iceland sits astride two plates, North America and Eurasia.',
  'plates.story.east-africa':
    'East Africa is coming away from the rest of the continent. A new ocean may open here one day.',
  'plates.story.east-pacific':
    'The floor of the Pacific is made here, by lava that fills the gap, and it is one of the fastest places on Earth.',
  'plates.story.california':
    'Los Angeles is on the Pacific plate, San Francisco on the North American one.',
  'plates.story.istanbul':
    'The great fault of northern Turkey passes just south of the city, under the sea.',
  'plates.story.new-zealand':
    'This fault runs along the Southern Alps and cuts the South Island in two.',
  'plates.story.himalaya':
    'India is still pushing against Asia, and the Himalayas are still rising.',
  'plates.story.japan':
    'The floor of the Pacific dives under Japan. The great earthquake of March 2011 struck along this edge.',
  'plates.story.chile':
    'The ocean floor dives under South America. The strongest earthquake ever measured, magnitude 9.5, struck along this edge in 1960.',
  'plates.story.tonga':
    'Nowhere else does the ocean floor dive faster than here.',
  'plates.speed.apart': 'The two plates move apart by {speed} a year.',
  'plates.speed.slide':
    'The two sides slide past each other by {speed} a year.',
  'plates.speed.close': 'The two plates move closer by {speed} a year.',
  'plates.note':
    'The edges and the speeds come from a model of 2003 that gathers the measurements. On land, an edge is often a wide belt of faults rather than a clean line.',
};

export type CardMessageKey = keyof typeof cardEn;
