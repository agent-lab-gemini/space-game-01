// Ship & Pathfinder-2 Rover Engineering Refit & Resource Synthesis definitions.

export const UPGRADE_DEFS = [
  {
    id: 'ionDrive',
    name: 'Ion Thruster Array',
    category: 'PROPULSION',
    maxTier: 4,
    icon: 'THRUST',
    tiers: [
      { desc: 'Stock twin ion nacelles (270 m/s cruise).', cost: null },
      { desc: 'Magnetoplasmadynamic nozzles (+22% speed, -15% burn).', cost: { credits: 220, ore: 18, crystals: 4, isotopes: 0 } },
      { desc: 'Vector-flux thruster matrix (+45% speed, -28% burn).', cost: { credits: 460, ore: 32, crystals: 12, isotopes: 2 } },
      { desc: 'Singularity-coupled drive (+70% speed, -40% burn).', cost: { credits: 820, ore: 50, crystals: 24, isotopes: 6 } },
    ],
  },
  {
    id: 'warpCore',
    name: 'Harmonic Warp Core',
    category: 'HYPERDRIVE',
    maxTier: 4,
    icon: 'WARP',
    tiers: [
      { desc: 'Short-range jump coil (standard hyperlane transit).', cost: null },
      { desc: 'Resonance capacitor (+30 max fuel, -20% jump fuel).', cost: { credits: 260, ore: 14, crystals: 10, isotopes: 1 } },
      { desc: 'Phase-locked manifold (+65 max fuel, -38% jump fuel, long jump).', cost: { credits: 540, ore: 28, crystals: 18, isotopes: 4 } },
      { desc: 'Zero-point slipstream core (+110 max fuel, -55% jump fuel).', cost: { credits: 920, ore: 42, crystals: 30, isotopes: 8 } },
    ],
  },
  {
    id: 'scanner',
    name: 'Quantum Sensor Suite',
    category: 'SENSORS',
    maxTier: 4,
    icon: 'SCAN',
    tiers: [
      { desc: 'Baseline spectral scanner (1x survey speed).', cost: null },
      { desc: 'Deep-core lidar (+40% scan speed, +25% scan credits).', cost: { credits: 200, ore: 12, crystals: 8, isotopes: 0 } },
      { desc: 'Subspace interferometry (+85% scan speed, +55% credits, +isotope finds).', cost: { credits: 440, ore: 24, crystals: 16, isotopes: 3 } },
      { desc: 'Omnidirectional harmonic array (+140% scan speed, +100% credits).', cost: { credits: 780, ore: 38, crystals: 26, isotopes: 7 } },
    ],
  },
  {
    id: 'laser',
    name: 'Plasma Extraction Beam',
    category: 'MINING',
    maxTier: 4,
    icon: 'BEAM',
    tiers: [
      { desc: 'Standard mining & rover core-drill beam.', cost: null },
      { desc: 'Focused thermal lance (+35% drill/mining speed & yield).', cost: { credits: 210, ore: 20, crystals: 6, isotopes: 0 } },
      { desc: 'Resonant fracture beam (+75% speed, +50% yield, longer beam).', cost: { credits: 450, ore: 34, crystals: 15, isotopes: 3 } },
      { desc: 'Quantum lattice cutter (+125% speed, +90% yield, instant fractures).', cost: { credits: 800, ore: 48, crystals: 26, isotopes: 6 } },
    ],
  },
  {
    id: 'hull',
    name: 'Composite Hull & Cargo',
    category: 'SURVIVABILITY',
    maxTier: 4,
    icon: 'HULL',
    tiers: [
      { desc: 'Titanium-ceramic frame (100 hull, 80 cargo hold).', cost: null },
      { desc: 'Reinforced ablative plating (140 hull, 120 cargo, -20% hazard dmg).', cost: { credits: 230, ore: 24, crystals: 4, isotopes: 0 } },
      { desc: 'Graphene-lattice bulkhead (185 hull, 175 cargo, -40% hazard dmg).', cost: { credits: 480, ore: 40, crystals: 12, isotopes: 2 } },
      { desc: 'Adaptive relic aegis (240 hull, 250 cargo, -60% hazard dmg).', cost: { credits: 860, ore: 60, crystals: 22, isotopes: 5 } },
    ],
  },
  {
    id: 'rover',
    name: 'Pathfinder-2 Rover Rig',
    category: 'SURFACE OPS',
    maxTier: 4,
    icon: 'ROVER',
    tiers: [
      { desc: '6-wheel survey chassis (100 O2/power, standard jump-jets).', cost: null },
      { desc: 'All-terrain torque & high-cap cells (140 O2/power, +25% speed/jump).', cost: { credits: 220, ore: 18, crystals: 6, isotopes: 0 } },
      { desc: 'Exo-geology rig (185 O2/power, +50% speed/jump, +surface yield).', cost: { credits: 470, ore: 30, crystals: 14, isotopes: 2 } },
      { desc: 'Apex expedition crawler (240 O2/power, +80% speed/jump, shield).', cost: { credits: 840, ore: 45, crystals: 24, isotopes: 5 } },
    ],
  },
];

export const CRAFT_RECIPES = [
  {
    id: 'fuelCell',
    name: 'Synthesize Deuterium Fuel',
    desc: 'Refine raw ore into +45 Deuterium Fuel.',
    cost: { ore: 8, credits: 25 },
    getStatus: (state, stats) => {
      const cur = Math.round(state.resources.fuel);
      const max = stats.maxFuel;
      return { label: `Fuel ${cur}/${max}`, isFull: state.resources.fuel >= max - 0.01 };
    },
    effect: (state) => {
      const stats = getComputedStats(state.upgrades);
      const gain = Math.min(45, stats.maxFuel - state.resources.fuel);
      if (gain <= 0) return { ok: false, msg: 'Deuterium tanks already full.' };
      state.resources.fuel = Math.min(stats.maxFuel, state.resources.fuel + 45);
      return { ok: true, msg: `Synthesized +${Math.round(gain)} Deuterium Fuel.` };
    },
  },
  {
    id: 'hullPatch',
    name: 'Nano-Alloy Hull Repair',
    desc: 'Deploy nanite weave to restore +40 Hull Integrity.',
    cost: { ore: 10, credits: 35 },
    getStatus: (state, stats) => {
      const cur = Math.round(state.resources.hull);
      const max = stats.maxHull;
      return { label: `Hull ${cur}/${max}`, isFull: state.resources.hull >= max - 0.01 };
    },
    effect: (state) => {
      const stats = getComputedStats(state.upgrades);
      const gain = Math.min(40, stats.maxHull - state.resources.hull);
      if (gain <= 0) return { ok: false, msg: 'Hull integrity already at 100%.' };
      state.resources.hull = Math.min(stats.maxHull, state.resources.hull + 40);
      return { ok: true, msg: `Repaired +${Math.round(gain)} Hull Integrity.` };
    },
  },
  {
    id: 'warpCell',
    name: 'Forge Warp Cell',
    desc: 'Condense crystals and isotopes into +1 Warp Cell.',
    cost: { crystals: 8, isotopes: 1, credits: 60 },
    getStatus: (state) => ({
      label: `Warp Cells ${Math.floor(state.resources.warpCells)}`,
      isFull: false,
    }),
    effect: (state) => {
      state.resources.warpCells += 1;
      return { ok: true, msg: 'Forged +1 Warp Cell for interstellar jumps.' };
    },
  },
  {
    id: 'probe',
    name: 'Assemble Orbital Probe',
    desc: 'Fabricate +1 Deep-Space Probe for anomaly encounters.',
    cost: { ore: 6, crystals: 4, credits: 30 },
    getStatus: (state) => ({
      label: `Probes ${Math.floor(state.resources.probes)}`,
      isFull: false,
    }),
    effect: (state) => {
      state.resources.probes += 1;
      return { ok: true, msg: 'Assembled +1 Orbital Survey Probe.' };
    },
  },
  {
    id: 'sellOre',
    name: 'Refine & Transmit Ore',
    desc: 'Convert 12 Ore into +110 Xenolith Credits (frees cargo).',
    cost: { ore: 12 },
    getStatus: (state, stats) => ({
      label: `Ore ${Math.floor(state.resources.ore)} · Cargo ${cargoUsed(state.resources)}/${stats.maxCargo}`,
      isFull: false,
    }),
    effect: (state) => {
      state.resources.credits += 110;
      return { ok: true, msg: 'Refined 12 Ore for +110 Xenoliths.' };
    },
  },
  {
    id: 'sellCrystals',
    name: 'Refine & Transmit Crystals',
    desc: 'Convert 6 Crystals into +150 Xenolith Credits (frees cargo).',
    cost: { crystals: 6 },
    getStatus: (state, stats) => ({
      label: `Crystals ${Math.floor(state.resources.crystals)} · Cargo ${cargoUsed(state.resources)}/${stats.maxCargo}`,
      isFull: false,
    }),
    effect: (state) => {
      state.resources.credits += 150;
      return { ok: true, msg: 'Refined 6 Crystals for +150 Xenoliths.' };
    },
  },
  {
    id: 'buyFuel',
    name: 'Emergency Beacon Fuel Drop',
    desc: 'Spend 75 Xenoliths for +35 emergency Deuterium Fuel.',
    cost: { credits: 75 },
    getStatus: (state, stats) => {
      const cur = Math.round(state.resources.fuel);
      const max = stats.maxFuel;
      return { label: `Fuel ${cur}/${max}`, isFull: state.resources.fuel >= max - 0.01 };
    },
    effect: (state) => {
      const stats = getComputedStats(state.upgrades);
      if (state.resources.fuel >= stats.maxFuel) return { ok: false, msg: 'Deuterium tanks already full.' };
      state.resources.fuel = Math.min(stats.maxFuel, state.resources.fuel + 35);
      return { ok: true, msg: 'Received +35 Emergency Deuterium Fuel.' };
    },
  },
];

export function getComputedStats(upgrades) {
  const ion = (upgrades.ionDrive || 1) - 1;
  const warp = (upgrades.warpCore || 1) - 1;
  const scan = (upgrades.scanner || 1) - 1;
  const beam = (upgrades.laser || 1) - 1;
  const hull = (upgrades.hull || 1) - 1;
  const rov = (upgrades.rover || 1) - 1;

  return {
    shipAccel: 260 * (1 + ion * 0.23),
    shipMaxSpeed: 290 * (1 + ion * 0.23),
    fuelBurnMult: Math.max(0.55, 1 - ion * 0.14),
    maxFuel: 120 + warp * 35,
    warpFuelMult: Math.max(0.45, 1 - warp * 0.18),
    longRangeJump: warp >= 2,
    scanSpeed: 1 + scan * 0.45,
    scanRange: 230 + scan * 55,
    scanCreditMult: 1 + scan * 0.32,
    isotopeChance: 0.14 + scan * 0.11,
    beamPower: 1 + beam * 0.42,
    beamRange: 215 + beam * 35,
    miningYieldMult: 1 + beam * 0.3,
    maxHull: [100, 140, 185, 240][hull] || 100,
    maxCargo: [80, 120, 175, 250][hull] || 80,
    hazardMitigation: 1 - hull * 0.2,
    roverSpeed: 235 * (1 + rov * 0.22),
    roverJump: 390 * (1 + rov * 0.16),
    roverMaxEnergy: [100, 140, 185, 240][rov] || 100,
    roverYieldBonus: 1 + rov * 0.22,
  };
}

export function canAfford(resources, cost) {
  if (!cost) return false;
  for (const [k, v] of Object.entries(cost)) {
    if ((resources[k] || 0) < v) return false;
  }
  return true;
}

export function spendCost(resources, cost) {
  for (const [k, v] of Object.entries(cost)) {
    resources[k] = Math.max(0, (resources[k] || 0) - v);
  }
}

export function cargoUsed(resources) {
  return Math.floor((resources.ore || 0) + (resources.crystals || 0) * 2 + (resources.isotopes || 0) * 4);
}
