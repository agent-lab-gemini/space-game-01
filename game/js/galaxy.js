// Procedural 18-system sector generator for ASTRALIS: THE SILENT REACH.

import { mulberry32, hashString, randRange, randInt, pick, dist, clamp } from './rng.js';

export const SECTORS = [
  { id: 'core', name: 'Core Frontier', color: '#38e8ff', danger: 0 },
  { id: 'cobalt', name: 'Cobalt Drift', color: '#6b9dff', danger: 1 },
  { id: 'ashen', name: 'Ashen Belt', color: '#ff9654', danger: 2 },
  { id: 'biolume', name: 'Biolume Expanse', color: '#3ef5a3', danger: 2 },
  { id: 'reach', name: 'The Silent Reach', color: '#c485ff', danger: 3 },
];

export const STAR_CLASSES = {
  G: { label: 'G-Class Yellow', core: '#fff9e6', mid: '#ffd470', glow: '#ff9d3b', radius: 92, flareRate: 0.08, nebula: ['#0c2744', '#163c5e', '#24224a'] },
  K: { label: 'K-Class Amber', core: '#fff1d9', mid: '#ffb15c', glow: '#e8682c', radius: 84, flareRate: 0.12, nebula: ['#2b192e', '#45222d', '#14233d'] },
  M: { label: 'M-Class Red Dwarf', core: '#ffd8cc', mid: '#ff6e52', glow: '#c92a3e', radius: 74, flareRate: 0.16, nebula: ['#301324', '#4d1a2c', '#18132e'] },
  F: { label: 'F-Class Ivory', core: '#ffffff', mid: '#dceeff', glow: '#78b7ff', radius: 96, flareRate: 0.1, nebula: ['#122645', '#1b3f66', '#211c48'] },
  A: { label: 'A-Class Sapphire', core: '#f5fbff', mid: '#8fd4ff', glow: '#3b8bff', radius: 102, flareRate: 0.14, nebula: ['#0d244a', '#16456e', '#261b54'] },
  B: { label: 'B-Class Azure Giant', core: '#eff8ff', mid: '#6ec4ff', glow: '#2b67ff', radius: 112, flareRate: 0.2, nebula: ['#0c1c47', '#1a3875', '#2f1659'] },
  O: { label: 'O-Class Hypergiant', core: '#ffffff', mid: '#9ef2ff', glow: '#38e8ff', radius: 122, flareRate: 0.28, nebula: ['#0a2e47', '#155469', '#2b1b59'] },
  PULSAR: { label: 'Neutron Pulsar', core: '#ffffff', mid: '#a8f9ff', glow: '#38e8ff', radius: 52, flareRate: 0.34, pulsar: true, nebula: ['#09253d', '#194a63', '#2d174f'] },
  BINARY: { label: 'Binary Star', core: '#fff6db', mid: '#ffba66', glow: '#ff6b4a', radius: 76, binary: true, compColor: '#7ad7ff', flareRate: 0.22, nebula: ['#261838', '#153459', '#3d2138'] },
  SINGULARITY: { label: 'Harmonic Singularity', core: '#05040a', mid: '#b980ff', glow: '#5e35ff', radius: 88, blackHole: true, flareRate: 0.25, nebula: ['#1b0d38', '#2f1654', '#0b223d'] },
};

export const BIOMES = {
  TERRESTRIAL: {
    label: 'Terrestrial Biosphere',
    landable: true,
    palette: ['#1a4f7a', '#297a6e', '#48a87b', '#d9f2e6'],
    atmo: '#4ae6ff',
    skyTop: '#061529',
    skyMid: '#133d5e',
    skyLow: '#318499',
    groundTop: '#337d6b',
    groundMid: '#244d4a',
    groundDeep: '#15252b',
    crystal: '#3ef5a3',
    hazard: 'LOW',
    hazardName: 'SPORE UPDRAFTS',
    poiLabel: 'ANCIENT MONOLITH',
    particles: 'SPORES',
    gravity: 0.95,
  },
  BIOLUME: {
    label: 'Bioluminescent Jungle',
    landable: true,
    palette: ['#122245', '#1d5e66', '#2bd9a6', '#a8ffdf'],
    atmo: '#3ef5a3',
    skyTop: '#040d1f',
    skyMid: '#0d2b3e',
    skyLow: '#1d6968',
    groundTop: '#1d6b68',
    groundMid: '#143c47',
    groundDeep: '#0d1d29',
    crystal: '#52ffbe',
    hazard: 'MODERATE',
    hazardName: 'TOXIC SPORE VENTS',
    poiLabel: 'BIO-MONOLITH',
    particles: 'SPORES',
    gravity: 0.9,
  },
  CRYSTALLINE: {
    label: 'Crystalline Shatterworld',
    landable: true,
    palette: ['#221847', '#48348a', '#8c69e8', '#e2d4ff'],
    atmo: '#b980ff',
    skyTop: '#0a071c',
    skyMid: '#211447',
    skyLow: '#4f3085',
    groundTop: '#5b419e',
    groundMid: '#372466',
    groundDeep: '#1c1238',
    crystal: '#c896ff',
    hazard: 'MODERATE',
    hazardName: 'HARMONIC SURGES',
    poiLabel: 'ENERGY NODE',
    particles: 'SHARDS',
    gravity: 0.76,
  },
  VOLCANIC: {
    label: 'Volcanic Basalt World',
    landable: true,
    palette: ['#211518', '#4a2422', '#b83f28', '#ffb14a'],
    atmo: '#ff7b47',
    skyTop: '#14080a',
    skyMid: '#3d1514',
    skyLow: '#85311d',
    groundTop: '#59302a',
    groundMid: '#381e1c',
    groundDeep: '#1f1011',
    crystal: '#ff9a42',
    hazard: 'HIGH',
    hazardName: 'MAGMA VENTS & HEAT',
    poiLabel: 'THERMAL TAP',
    particles: 'ASH',
    gravity: 1.05,
  },
  FROZEN: {
    label: 'Cryo Glacial World',
    landable: true,
    palette: ['#1b3354', '#4073a3', '#8cc7eb', '#e8f8ff'],
    atmo: '#85dcff',
    skyTop: '#051022',
    skyMid: '#0f2d52',
    skyLow: '#346e9c',
    groundTop: '#8cc7eb',
    groundMid: '#437399',
    groundDeep: '#1d3654',
    crystal: '#6ef0ff',
    hazard: 'MODERATE',
    hazardName: 'ICE DRIFT & CRYO-GEYSERS',
    poiLabel: 'CRYO CORE',
    particles: 'SNOW',
    gravity: 0.78,
  },
  STORM_WRECK: {
    label: 'Storm-Swept Wreck World',
    landable: true,
    palette: ['#182230', '#2c3d52', '#4f6478', '#9bc2d9'],
    atmo: '#56c2ff',
    skyTop: '#070b14',
    skyMid: '#152033',
    skyLow: '#2b3e57',
    groundTop: '#4a5568',
    groundMid: '#2d3748',
    groundDeep: '#171d29',
    crystal: '#ffb347',
    hazard: 'HIGH',
    hazardName: 'EM STORM ZONES',
    poiLabel: 'SALVAGE BEACON',
    particles: 'RAIN',
    gravity: 1.02,
  },
  DESERT: {
    label: 'Arid Red Mesa',
    landable: true,
    palette: ['#4d281c', '#8f4c30', '#cf8553', '#f5cca6'],
    atmo: '#ffb36b',
    skyTop: '#1a0e0c',
    skyMid: '#4d281e',
    skyLow: '#9c5938',
    groundTop: '#b06c43',
    groundMid: '#734129',
    groundDeep: '#3d2116',
    crystal: '#ffd266',
    hazard: 'LOW',
    hazardName: 'SANDSTORM GUSTS',
    poiLabel: 'ANCIENT MONOLITH',
    particles: 'DUST',
    gravity: 0.92,
  },
  TOXIC: {
    label: 'Sulfur Cloud Mire',
    landable: true,
    palette: ['#22301b', '#4b6b2b', '#98b83d', '#e4f084'],
    atmo: '#c4e84a',
    skyTop: '#0d140a',
    skyMid: '#263818',
    skyLow: '#5a7828',
    groundTop: '#6b8532',
    groundMid: '#415220',
    groundDeep: '#212b12',
    crystal: '#d7ff5e',
    hazard: 'HIGH',
    hazardName: 'ACID MIRE VENTS',
    poiLabel: 'SURVEY BEACON',
    particles: 'SPORES',
    gravity: 1.0,
  },
  GAS_GIANT: {
    label: 'Ringed Gas Giant (Orbital Scan Only)',
    landable: false,
    skimmable: true,
    palette: ['#3d2b56', '#754e8c', '#c9886b', '#f2d3a2'],
    atmo: '#e0a9ff',
    hazard: 'STORM',
  },
  STORM_GIANT: {
    label: 'Azure Storm Giant (Orbital Scan Only)',
    landable: false,
    skimmable: true,
    palette: ['#0f2d59', '#1e5b8f', '#3da1cc', '#a6edff'],
    atmo: '#38e8ff',
    hazard: 'STORM',
  },
};

const SYSTEM_TEMPLATES = [
  { name: 'Helios Verge', sector: 0, star: 'G', x: 0.14, y: 0.56, lore: 'Humanity’s outermost charted beacon. Faint harmonic echoes radiate from the outer belt.' },
  { name: 'Vespera Crossing', sector: 0, star: 'K', x: 0.24, y: 0.34, lore: 'An old survey corridor littered with abandoned telemetry buoys and mineral-rich moons.' },
  { name: 'Orrery Basin', sector: 0, star: 'F', x: 0.26, y: 0.74, lore: 'Exceptionally stable concentric orbits suggesting prehistoric gravitational sculpting.' },
  { name: 'Lumen Shoal', sector: 1, star: 'A', x: 0.37, y: 0.48, lore: 'Sapphire dust clouds refract starlight into shimmering caustics across frozen worlds.' },
  { name: 'Cygnus Hollow', sector: 1, star: 'B', x: 0.41, y: 0.22, lore: 'Home to Harmonic Relay Beta, humming quietly beneath an azure hypergiant.' },
  { name: 'Kestrel Drift', sector: 1, star: 'BINARY', x: 0.47, y: 0.68, lore: 'Twin stars waltz around a shattered belt of crystalline planetoids.' },
  { name: 'Pyre Caldera', sector: 2, star: 'M', x: 0.54, y: 0.38, lore: 'Tidal heating keeps every inner world molten; rich in rare isotopes and basalt monoliths.' },
  { name: 'Cinder Crown', sector: 2, star: 'K', x: 0.58, y: 0.82, lore: 'Volcanic rings glow amber against an ancient mining armada’s derelict hulls.' },
  { name: 'Solstice Forge', sector: 2, star: 'O', x: 0.64, y: 0.20, lore: 'Blinding O-class radiation shields Harmonic Relay Gamma in its outer magnetosphere.' },
  { name: 'Sable Meridian', sector: 2, star: 'PULSAR', x: 0.66, y: 0.54, lore: 'A metronomic neutron star sweeps turquoise radiation jets across ancient obsidian relics.' },
  { name: 'Verdant Veil', sector: 3, star: 'G', x: 0.72, y: 0.76, lore: 'Warm bioluminescent oceans pulse in synchronization with passing spacecraft.' },
  { name: 'Nereid Bloom', sector: 3, star: 'F', x: 0.75, y: 0.36, lore: 'Spore clouds drift between sister moons; survey teams reported melodic radio whispers.' },
  { name: 'Elysian Arc', sector: 3, star: 'A', x: 0.80, y: 0.18, lore: 'Harmonic Relay Delta resonates here amid emerald crystal rings and silent guardians.' },
  { name: 'Mycelia Deep', sector: 3, star: 'M', x: 0.82, y: 0.60, lore: 'Subsurface oceans harbor luminous crystal reefs and prehistoric landing beacons.' },
  { name: 'Nocturne Spire', sector: 4, star: 'PULSAR', x: 0.86, y: 0.82, lore: 'The threshold of the Silent Reach. Ancient sentinel drones patrol the hyperlane mouth.' },
  { name: 'Choral Abyss', sector: 4, star: 'BINARY', x: 0.89, y: 0.40, lore: 'Harmonic Relay Epsilon broadcasts the fifth and final key toward the Reach Gate.' },
  { name: 'Threshold Nine', sector: 4, star: 'B', x: 0.93, y: 0.64, lore: 'Space-time ripples distort starlight around the outer approach to Aethelgard.' },
  { name: 'Aethelgard Terminus', sector: 4, star: 'SINGULARITY', x: 0.94, y: 0.20, lore: 'A stabilized harmonic singularity cradling the Silent Reach Gate—the builders’ final monument.' },
];

const RELAY_SYSTEMS = {
  0: { index: 0, code: 'ALPHA', name: 'Harmonic Relay Alpha', encounterId: 'relay_0' },
  4: { index: 1, code: 'BETA', name: 'Harmonic Relay Beta', encounterId: 'relay_1' },
  8: { index: 2, code: 'GAMMA', name: 'Harmonic Relay Gamma', encounterId: 'relay_2' },
  12: { index: 3, code: 'DELTA', name: 'Harmonic Relay Delta', encounterId: 'relay_3' },
  15: { index: 4, code: 'EPSILON', name: 'Harmonic Relay Epsilon', encounterId: 'relay_4' },
};

const PLANET_PREFIXES = ['Veridia', 'Kaelis', 'Orin', 'Thalassa', 'Veyra', 'Solvik', 'Nyx', 'Aurelia', 'Draconis', 'Calypso', 'Myra', 'Zephira', 'Koros', 'Lyra', 'Tarsis', 'Valkyr', 'Ionia', 'Opalia', 'Rhea', 'Sable', 'Eos', 'Caelum', 'Mirek', 'Arden'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const DERELICT_NAMES = ['SS-09 Vespera', 'ISV Halcyon', 'Survey Ark Dawn', 'Beacon Relay-44', 'Mining Barge Kronos', 'Probe Carrier Icarus', 'Outpost Mnemosyne', 'Dreadnought Echo', 'Lab Vessel Sirona'];

const LANDABLE_KEYS = ['TERRESTRIAL', 'BIOLUME', 'CRYSTALLINE', 'VOLCANIC', 'FROZEN', 'STORM_WRECK', 'DESERT', 'TOXIC'];

function buildHyperlaneGraph(systems) {
  // Connect via MST first so all 18 systems are 100% reachable, then add strategic cross-links.
  const n = systems.length;
  const inTree = new Set([0]);
  const edges = new Set();
  const addEdge = (a, b) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!edges.has(key)) {
      edges.add(key);
      systems[a].links.push(b);
      systems[b].links.push(a);
    }
  };

  while (inTree.size < n) {
    let bestA = 0;
    let bestB = 0;
    let bestD = Infinity;
    for (const a of inTree) {
      for (let b = 0; b < n; b++) {
        if (inTree.has(b)) continue;
        const d = dist(systems[a].mapX, systems[a].mapY, systems[b].mapX, systems[b].mapY);
        if (d < bestD) {
          bestD = d;
          bestA = a;
          bestB = b;
        }
      }
    }
    inTree.add(bestB);
    addEdge(bestA, bestB);
  }

  // Add nearby cross-links for meaningful navigation choices
  for (let i = 0; i < n; i++) {
    const sorted = systems
      .map((s, idx) => ({ idx, d: dist(systems[i].mapX, systems[i].mapY, s.mapX, s.mapY) }))
      .filter((o) => o.idx !== i && !systems[i].links.includes(o.idx) && o.d < 0.25)
      .sort((a, b) => a.d - b.d);
    if (sorted[0] && systems[i].links.length < 3) {
      addEdge(i, sorted[0].idx);
    }
  }
}

function createAsteroidCluster(rng, sysIdx, orbitRadius, angle, count, danger) {
  const asteroids = [];
  for (let i = 0; i < count; i++) {
    const a = angle + randRange(rng, -0.32, 0.32);
    const r = orbitRadius + randRange(rng, -85, 85);
    const size = randRange(rng, 13, 28);
    const isCrystal = rng() < 0.34 + danger * 0.08;
    const isIsotope = rng() < 0.12 + danger * 0.06;
    const verts = [];
    const vc = randInt(rng, 7, 10);
    for (let v = 0; v < vc; v++) {
      const va = (v / vc) * Math.PI * 2;
      const vr = size * randRange(rng, 0.72, 1.15);
      verts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
    }
    asteroids.push({
      id: `ast_${sysIdx}_${i}`,
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      radius: size,
      hp: size * 1.4,
      maxHp: size * 1.4,
      rot: rng() * Math.PI * 2,
      rotSpeed: randRange(rng, -0.45, 0.45),
      resourceType: isIsotope ? 'isotopes' : isCrystal ? 'crystals' : 'ore',
      yieldAmt: isIsotope ? randInt(rng, 1, 2) : isCrystal ? randInt(rng, 2, 5) : randInt(rng, 4, 9),
      verts,
      depleted: false,
    });
  }
  return asteroids;
}

function createBody(rng, id, name, kind, biomeKey, orbitRadius, angle, radius, extra = {}) {
  const biome = biomeKey ? BIOMES[biomeKey] : null;
  const hasRings = extra.hasRings !== undefined
    ? extra.hasRings
    : (biomeKey === 'GAS_GIANT' || biomeKey === 'STORM_GIANT' ? rng() < 0.85 : kind === 'PLANET' && rng() < 0.24);
  const moons = [];
  if (kind === 'PLANET' || kind === 'GAS_GIANT') {
    const moonCount = extra.moonCount !== undefined
      ? extra.moonCount
      : (kind === 'GAS_GIANT' ? randInt(rng, 2, 3) : (radius >= 38 && rng() < 0.72 ? 1 : (rng() < 0.35 ? 1 : 0)));
    const moonTints = ['#b8c4d4', '#cbb9a6', '#a4c0cf', '#c4b8d6', '#9aa6b5'];
    for (let m = 0; m < moonCount; m++) {
      const mOrbit = radius * (hasRings ? 2.18 : 1.58) + m * (radius * 0.56 + 14) + randRange(rng, 4, 14);
      moons.push({
        id: `${id}_m${m}`,
        orbitRadius: mOrbit,
        angle: randRange(rng, 0, Math.PI * 2),
        orbitSpeed: randRange(rng, 0.22, 0.48) * (m % 2 === 0 ? 1 : -1) / Math.sqrt(mOrbit / 65),
        radius: clamp(radius * randRange(rng, 0.14, 0.22), 5.2, 11.5),
        tint: pick(rng, moonTints),
        seed: Math.floor(rng() * 1e9),
        inclination: randRange(rng, -0.25, 0.25),
      });
    }
  }
  return {
    id,
    name,
    kind, // 'PLANET' | 'GAS_GIANT' | 'DERELICT' | 'RELAY' | 'GATE' | 'BELT_MARKER'
    biomeKey: biomeKey || null,
    biomeLabel: extra.biomeLabel || (biome ? biome.label : kind),
    orbitRadius,
    angle,
    orbitSpeed: extra.orbitSpeed !== undefined ? extra.orbitSpeed : (0.008 / Math.sqrt(orbitRadius / 420)),
    x: Math.cos(angle) * orbitRadius,
    y: Math.sin(angle) * orbitRadius,
    radius,
    elevation: extra.elevation !== undefined ? extra.elevation : randRange(rng, -55, 55),
    landable: extra.landable !== undefined ? extra.landable : Boolean(biome && biome.landable),
    skimmable: Boolean(biome && biome.skimmable),
    hasRings,
    ringTilt: extra.ringTilt ?? randRange(rng, -0.42, 0.42),
    ringColor: extra.ringColor || (biome ? biome.atmo : '#38e8ff'),
    moons,
    seed: Math.floor(rng() * 1e9),
    scanned: false,
    scanProgress: 0,
    visitedSurface: false,
    encounterId: extra.encounterId || null,
    encounterResolved: false,
    relayIndex: extra.relayIndex !== undefined ? extra.relayIndex : null,
    fuelLeft: biome && biome.skimmable ? randInt(rng, 40, 75) : 0,
    richness: extra.richness || pick(rng, ['MODERATE', 'RICH', 'ABUNDANT', 'EXOTIC']),
    scanValue: extra.scanValue || randInt(rng, 65, 145),
    lore: extra.lore || '',
    surfaceMinedIds: [],
    surfaceScannedIds: [],
  };
}

function createComets(rng, sysIdx) {
  const count = sysIdx === 0 ? 2 : randInt(rng, 1, 2);
  const comets = [];
  for (let i = 0; i < count; i++) {
    const semiMajor = sysIdx === 0 && i === 0 ? 520 : randRange(rng, 620, 1280);
    const ecc = sysIdx === 0 && i === 0 ? 0.42 : randRange(rng, 0.36, 0.58);
    const semiMinor = semiMajor * Math.sqrt(1 - ecc * ecc);
    const periAngle = sysIdx === 0 && i === 0 ? -0.35 : randRange(rng, 0, Math.PI * 2);
    const angle = sysIdx === 0 && i === 0 ? -0.82 : randRange(rng, 0, Math.PI * 2);
    const speed = randRange(rng, 0.045, 0.085) * (i % 2 === 0 ? 1 : -1);
    const lx = Math.cos(angle) * semiMajor - semiMajor * ecc * 0.55;
    const ly = Math.sin(angle) * semiMinor;
    const cp = Math.cos(periAngle);
    const sp = Math.sin(periAngle);
    const x = lx * cp - ly * sp;
    const y = lx * sp + ly * cp;
    comets.push({
      id: `comet_${sysIdx}_${i}`,
      semiMajor,
      semiMinor,
      ecc,
      periAngle,
      angle,
      speed,
      x,
      y,
      vx: -Math.sin(angle) * semiMajor * speed,
      vy: Math.cos(angle) * semiMinor * speed,
      elevation: randRange(rng, -75, 75),
      tailScale: randRange(rng, 0.9, 1.35),
      color: i === 0 ? '#7ef4ff' : '#a9d8ff',
    });
  }
  return comets;
}

function generateSystemBodies(sysIdx, template, seed) {
  const rng = mulberry32(seed ^ hashString(template.name));
  const sector = SECTORS[template.sector];
  const bodies = [];
  let asteroids = [];
  const sentinels = [];
  const comets = createComets(rng, sysIdx);

  // Hand-curated opening system (Helios Verge) so the first screen immediately showcases lush worlds, rings, belt, derelict & Relay Alpha!
  if (sysIdx === 0) {
    bodies.push(createBody(rng, 's0_p1', 'Veridia Prime', 'PLANET', 'TERRESTRIAL', 420, -0.58, 48, {
      hasRings: true,
      ringTilt: -0.26,
      ringColor: '#66f0ff',
      moonCount: 1,
      elevation: 18,
      richness: 'ABUNDANT',
      scanValue: 110,
      lore: 'Emerald archipelagos and shallow turquoise seas. Surface lidar detects luminous crystal spires and an ancient monolithic ruin.',
    }));
    bodies.push(createBody(rng, 's0_volc', 'Pyros Forge', 'PLANET', 'VOLCANIC', 270, 1.18, 32, {
      hasRings: false,
      moonCount: 1,
      elevation: -24,
      richness: 'RICH',
      scanValue: 130,
      lore: 'Tidally superheated basalt world laced with erupting magma vents and an ancient geothermal siphon.',
    }));
    bodies.push(createBody(rng, 's0_p2', 'Kaelis Shard', 'PLANET', 'CRYSTALLINE', 650, 0.42, 35, {
      hasRings: false,
      moonCount: 1,
      elevation: 36,
      richness: 'EXOTIC',
      scanValue: 135,
      lore: 'A fractured quartz moon humming with harmonic resonance. High density of xenocrystals, harmonic monoliths, and energy nodes.',
    }));
    bodies.push(createBody(rng, 's0_derelict', 'SS-09 Vespera', 'DERELICT', null, 530, -2.15, 22, {
      biomeLabel: 'Derelict Survey Vessel',
      landable: false,
      encounterId: 'derelict_vespera',
      scanValue: 95,
      lore: 'An abandoned Pathfinder-class survey frigate drifting silently with its distress transponder still pulsing.',
    }));
    bodies.push(createBody(rng, 's0_gas', 'Aurelia Major', 'GAS_GIANT', 'GAS_GIANT', 920, 2.38, 68, {
      hasRings: true,
      ringTilt: 0.24,
      ringColor: '#f5cb98',
      moonCount: 2,
      elevation: -16,
      richness: 'RICH',
      scanValue: 120,
      lore: 'Golden-violet banded gas giant (Orbital Scan Only). Upper cloud layers can be skimmed for Deuterium fuel once scanned.',
    }));
    bodies.push(createBody(rng, 's0_cryo', 'Solvik Cryo', 'PLANET', 'FROZEN', 1055, -2.62, 34, {
      hasRings: false,
      moonCount: 1,
      elevation: 22,
      richness: 'RICH',
      scanValue: 140,
      lore: 'Glacial ice-drift world streaked with polar auroras, high-pressure cryo-geysers, and a buried Cryo Core vault.',
    }));
    bodies.push(createBody(rng, 's0_relay', 'Harmonic Relay Alpha', 'RELAY', null, 790, -1.08, 28, {
      biomeLabel: 'Ancient Harmonic Relay',
      landable: false,
      relayIndex: 0,
      encounterId: 'relay_0',
      elevation: 28,
      scanValue: 180,
      lore: 'A towering geometric ring forged by a vanished civilization. Decoding all 5 Relays unlocks the Silent Reach Gate.',
    }));
    asteroids = createAsteroidCluster(rng, 0, 560, 0.92, 18, 0);
    return { bodies, asteroids, sentinels, comets, beltOrbit: 560 };
  }

  const planetCount = randInt(rng, 3, 4);
  const usedNames = new Set();
  const pickName = (idx) => {
    let base = pick(rng, PLANET_PREFIXES);
    let tries = 0;
    while (usedNames.has(base) && tries++ < 15) base = pick(rng, PLANET_PREFIXES);
    usedNames.add(base);
    return `${base} ${ROMAN[idx] || idx + 1}`;
  };

  let orbit = 360;
  for (let i = 0; i < planetCount; i++) {
    orbit += randRange(rng, 195, 255);
    const angle = randRange(rng, 0, Math.PI * 2);
    const isGas = i === planetCount - 1 && rng() < 0.72;
    let biomeKey;
    if (sysIdx === 1 && i === 0) {
      biomeKey = 'STORM_WRECK';
    } else if (sysIdx === 1 && i === 1) {
      biomeKey = 'FROZEN';
    } else {
      biomeKey = isGas
        ? (rng() < 0.5 ? 'GAS_GIANT' : 'STORM_GIANT')
        : pick(rng, LANDABLE_KEYS);
    }
    const radius = isGas ? randRange(rng, 56, 72) : randRange(rng, 30, 48);
    bodies.push(createBody(rng, `s${sysIdx}_p${i}`, pickName(i), isGas ? 'GAS_GIANT' : 'PLANET', biomeKey, orbit, angle, radius, {
      scanValue: randInt(rng, 85, 165) + sector.danger * 25,
      lore: isGas
        ? `Massive ${BIOMES[biomeKey].label.toLowerCase()} orbiting ${template.name}. Non-landable; scan from orbit and skim Deuterium.`
        : `Procedural ${BIOMES[biomeKey].label.toLowerCase()} orbiting ${template.name}. Hazards: ${BIOMES[biomeKey].hazardName}.`,
    }));
  }

  // Add a Derelict or Deep-Space Anomaly in most systems
  if (rng() < 0.78 || sysIdx === 1) {
    const dOrbit = randRange(rng, 440, 860);
    const dAngle = randRange(rng, 0, Math.PI * 2);
    const dName = DERELICT_NAMES[(sysIdx * 3 + randInt(rng, 0, 2)) % DERELICT_NAMES.length];
    bodies.push(createBody(rng, `s${sysIdx}_derelict`, dName, 'DERELICT', null, dOrbit, dAngle, 22, {
      biomeLabel: rng() < 0.5 ? 'Derelict Station' : 'Subspace Anomaly',
      landable: false,
      encounterId: `space_enc_${sysIdx % 10}`,
      scanValue: 115 + sector.danger * 25,
      lore: 'Anomalous energy signature emitting fragmented telemetry bursts.',
    }));
  }

  // Place Harmonic Relay if designated
  if (RELAY_SYSTEMS[sysIdx]) {
    const rel = RELAY_SYSTEMS[sysIdx];
    const rOrbit = orbit + 185;
    const rAngle = randRange(rng, 0, Math.PI * 2);
    bodies.push(createBody(rng, `s${sysIdx}_relay`, rel.name, 'RELAY', null, rOrbit, rAngle, 30, {
      biomeLabel: 'Ancient Harmonic Relay',
      landable: false,
      relayIndex: rel.index,
      encounterId: rel.encounterId,
      scanValue: 200,
      lore: 'Resonating geometric monolith humming across hyperspace frequencies.',
    }));
  }

  // Final system holds the Silent Reach Gate!
  if (sysIdx === 17) {
    bodies.push(createBody(rng, 's17_gate', 'The Silent Reach Gate', 'GATE', null, orbit + 230, -0.8, 42, {
      biomeLabel: 'Ancient Star Gate',
      landable: false,
      encounterId: 'silent_gate',
      scanValue: 350,
      lore: 'A colossal ring of resonant obsidian and starlight suspended above the singularity horizon. Requires all 5 Harmonic Relay keys.',
    }));
  }

  // Asteroid belt cluster
  const beltOrbit = randRange(rng, 470, 920);
  const beltAngle = randRange(rng, 0, Math.PI * 2);
  asteroids = createAsteroidCluster(rng, sysIdx, beltOrbit, beltAngle, randInt(rng, 14, 22), sector.danger);

  // Ancient Sentinel Drones in higher danger sectors (sectors 2, 3, 4)
  if (sector.danger >= 2) {
    const sc = sector.danger === 3 ? 3 : 2;
    for (let i = 0; i < sc; i++) {
      const sr = randRange(rng, 520, orbit + 120);
      const sa = (i / sc) * Math.PI * 2 + rng();
      sentinels.push({
        id: `sent_${sysIdx}_${i}`,
        orbitRadius: sr,
        angle: sa,
        speed: randRange(rng, 0.14, 0.24) * (rng() < 0.5 ? 1 : -1),
        x: Math.cos(sa) * sr,
        y: Math.sin(sa) * sr,
        pulseTimer: randRange(rng, 0, 4),
        alert: 0,
      });
    }
  }

  return { bodies, asteroids, sentinels, comets, beltOrbit };
}

export function generateGalaxy(seed = 42077) {
  const rng = mulberry32(seed);
  const systems = SYSTEM_TEMPLATES.map((tpl, idx) => {
    const jitterX = idx === 0 || idx === 17 ? 0 : randRange(rng, -0.022, 0.022);
    const jitterY = idx === 0 || idx === 17 ? 0 : randRange(rng, -0.025, 0.025);
    const starInfo = STAR_CLASSES[tpl.star];
    const { bodies, asteroids, sentinels, comets, beltOrbit } = generateSystemBodies(idx, tpl, seed + idx * 7919);

    return {
      id: idx,
      name: tpl.name,
      sectorId: tpl.sector,
      sectorName: SECTORS[tpl.sector].name,
      sectorColor: SECTORS[tpl.sector].color,
      danger: SECTORS[tpl.sector].danger,
      starClass: tpl.star,
      star: { ...starInfo },
      lore: tpl.lore,
      mapX: Math.max(0.08, Math.min(0.94, tpl.x + jitterX)),
      mapY: Math.max(0.12, Math.min(0.88, tpl.y + jitterY)),
      links: [],
      visited: idx === 0,
      hasRelay: Boolean(RELAY_SYSTEMS[idx]),
      relayIndex: RELAY_SYSTEMS[idx] ? RELAY_SYSTEMS[idx].index : null,
      hasGate: idx === 17,
      bodies,
      asteroids,
      sentinels,
      comets,
      beltOrbit,
      seed: seed + idx * 1337,
    };
  });

  buildHyperlaneGraph(systems);
  return { seed, systems };
}
