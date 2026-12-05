// 20 original branching sci-fi encounters for derelicts, anomalies, monoliths, Harmonic Relays, and the Silent Reach Gate.

export const ENCOUNTERS = {
  // === 5 HARMONIC RELAYS (CORE CAMPAIGN) ===
  relay_0: {
    id: 'relay_0',
    category: 'HARMONIC RELAYS',
    tag: 'HARMONIC RELAY 01 / 05',
    title: 'Harmonic Relay Alpha — The First Chord',
    visual: 'RELAY',
    accent: '#38e8ff',
    desc: 'Three concentric obsidian rings orbit an impossibly still core of cyan plasma. As ASTRALIS-IV approaches, the hull resonates with a clear F-sharp hum. Translucent holographic glyphs unfold across your canopy: "TO THOSE WHO LISTEN BEYOND THE VERGE — ALIGN THE FIRST FREQUENCY."',
    codexTitle: 'Harmonic Relay Alpha',
    codexText: 'First of five ancient subspace beacons discovered in Helios Verge. Its harmonic cipher broadcasts a spatial vector pointing deeper toward Cygnus Hollow.',
    choices: [
      {
        label: 'Synchronize Quantum Carrier Wave',
        hint: 'Safe harmonic decode · Unlocks Relay Key #1 + Credits & Warp Cell',
        action: (ctx) => {
          ctx.unlockRelay(0);
          ctx.addResources({ credits: 180, warpCells: 1, isotopes: 1 });
          return 'Your comms array locks cleanly onto the resonant harmonic. The obsidian rings flare brilliant aquamarine and beam the First Harmonic Key into ASTRALIS-IV’s navigation core. (+180 Xenoliths, +1 Warp Cell, +1 Exotic Isotope)';
        },
      },
      {
        label: 'Overclock Scanner & Harvest Standing Wave',
        req: { scanner: 2 },
        hint: 'Requires Quantum Sensor Suite Tier 2 · Bonus Exotic Isotopes & Credits',
        action: (ctx) => {
          ctx.unlockRelay(0);
          ctx.addResources({ credits: 310, warpCells: 1, isotopes: 3, crystals: 6 });
          return 'Deep-core interferometry extracts both the First Harmonic Key and condensed phase-matter from the relay’s magnetic sheath! (+310 Xenoliths, +1 Warp Cell, +3 Isotopes, +6 Crystals)';
        },
      },
    ],
  },

  relay_1: {
    id: 'relay_1',
    category: 'HARMONIC RELAYS',
    tag: 'HARMONIC RELAY 02 / 05',
    title: 'Harmonic Relay Beta — The Cobalt Choir',
    visual: 'RELAY',
    accent: '#6b9dff',
    desc: 'Suspended in the azure radiance of Cygnus Hollow, Relay Beta rotates counter-clockwise while emitting twin plumes of ionized sapphire dust. Its matrix is partially crusted with crystalline space-barnacles that dampen the second frequency.',
    codexTitle: 'Harmonic Relay Beta',
    codexText: 'Located in Cygnus Hollow. Clearing its crystalline interference revealed logs describing "The Quiet Migration" — an exodus of builders through a star-gate.',
    choices: [
      {
        label: 'Use Extraction Laser to Clear Crystalline Crust',
        hint: 'Safe · Unlocks Relay Key #2 + Crystals & Credits',
        action: (ctx) => {
          ctx.unlockRelay(1);
          ctx.addResources({ credits: 240, crystals: 10, warpCells: 1 });
          return 'Precision plasma pulses shear away centuries of crystal buildup. Relay Beta chimes like a cathedral bell and transmits Harmonic Key #2! (+240 Xenoliths, +10 Crystals, +1 Warp Cell)';
        },
      },
      {
        label: 'Deploy Orbital Probe into the Core Aperture',
        req: { probes: 1 },
        hint: 'Uses 1 Orbital Probe · High Isotope & Credit Yield',
        action: (ctx) => {
          ctx.spend({ probes: 1 });
          ctx.unlockRelay(1);
          ctx.addResources({ credits: 380, isotopes: 3, warpCells: 2 });
          return 'The probe threads the swirling aperture and maps the relay’s intact memory vault before vaporizing in a burst of golden light. (+380 Xenoliths, +3 Isotopes, +2 Warp Cells)';
        },
      },
    ],
  },

  relay_2: {
    id: 'relay_2',
    category: 'HARMONIC RELAYS',
    tag: 'HARMONIC RELAY 03 / 05',
    title: 'Harmonic Relay Gamma — Furnace of Echoes',
    visual: 'RELAY',
    accent: '#ffb347',
    desc: 'Bathed in the scorching corona of Solstice Forge, Relay Gamma’s outer rings glow white-hot. A fierce magnetic eddy lashes the approach corridor, testing your hull integrity while the third harmonic cipher pulses urgently.',
    codexTitle: 'Harmonic Relay Gamma',
    codexText: 'Endured extreme O-class stellar radiation in Solstice Forge. Decoded fragment: "We sealed the Reach not in fear, but to preserve the garden until travelers could sing."',
    choices: [
      {
        label: 'Dive Through the Magnetic Eddy for Direct Link',
        hint: 'Risk: -15 Hull · Unlocks Relay Key #3 + Rich Rewards',
        action: (ctx) => {
          ctx.damageHull(15);
          ctx.unlockRelay(2);
          ctx.addResources({ credits: 300, isotopes: 2, warpCells: 1, fuel: 30 });
          return 'Plasma arcs whip across the hull as you hold steady inside the relay’s shadow. Harmonic Key #3 locks in and solar collectors top off your fuel! (-15 Hull, +300 Xenoliths, +2 Isotopes, +1 Warp Cell, +30 Fuel)';
        },
      },
      {
        label: 'Modulate Shield Frequency & Decouple Remotely',
        req: { hull: 2 },
        hint: 'Requires Composite Hull Tier 2 · Zero Hull Damage + Bonus Isotopes',
        action: (ctx) => {
          ctx.unlockRelay(2);
          ctx.addResources({ credits: 360, isotopes: 4, warpCells: 1 });
          return 'Ablative hull plating shrugs off the coronal surge while your array copies the Third Harmonic Key cleanly. (+360 Xenoliths, +4 Isotopes, +1 Warp Cell)';
        },
      },
    ],
  },

  relay_3: {
    id: 'relay_3',
    category: 'HARMONIC RELAYS',
    tag: 'HARMONIC RELAY 04 / 05',
    title: 'Harmonic Relay Delta — The Emerald Lattice',
    visual: 'RELAY',
    accent: '#3ef5a3',
    desc: 'Bioluminescent tendrils of vacuum-hardy flora have intertwined with Relay Delta’s rings in Elysian Arc. Instead of damaging the structure, the organism acts as a living amplifier, translating ancient geometry into musical light.',
    codexTitle: 'Harmonic Relay Delta',
    codexText: 'Found intertwined with vacuum-adapted flora in Elysian Arc. The fourth cipher harmonized biological rhythms with subspace navigation.',
    choices: [
      {
        label: 'Broadcast Sympathetic Bio-Harmonic Pulse',
        hint: 'Safe · Unlocks Relay Key #4 + Credits & Isotopes',
        action: (ctx) => {
          ctx.unlockRelay(3);
          ctx.addResources({ credits: 340, isotopes: 3, crystals: 12, warpCells: 1 });
          return 'The luminous flora blossoms along the rings, bathing ASTRALIS-IV in emerald light as Harmonic Key #4 writes itself directly into your star charts. (+340 Xenoliths, +3 Isotopes, +12 Crystals, +1 Warp Cell)';
        },
      },
      {
        label: 'Harvest Rare Bio-Resonant Samples While Decoding',
        req: { scanner: 3 },
        hint: 'Requires Sensor Suite Tier 3 · Massive Research Bounty',
        action: (ctx) => {
          ctx.unlockRelay(3);
          ctx.addResources({ credits: 520, isotopes: 5, warpCells: 2 });
          return 'Subspace interferometry isolates pure resonant spores without disturbing the lattice. (+520 Xenoliths, +5 Isotopes, +2 Warp Cells)';
        },
      },
    ],
  },

  relay_4: {
    id: 'relay_4',
    category: 'HARMONIC RELAYS',
    tag: 'HARMONIC RELAY 05 / 05',
    title: 'Harmonic Relay Epsilon — The Final Threshold',
    visual: 'RELAY',
    accent: '#c485ff',
    desc: 'In the twilight between twin stars of Choral Abyss floats the fifth and final Relay. Its five rings align spontaneously at your approach, echoing every key you have already gathered across the sector.',
    codexTitle: 'Harmonic Relay Epsilon',
    codexText: 'Fifth and final Harmonic Relay in Choral Abyss. Completed the pentachord cipher required to awaken the Silent Reach Gate in Aethelgard Terminus.',
    choices: [
      {
        label: 'Complete the Pentachord Harmonic Synthesis',
        hint: 'Unlocks Relay Key #5 · Reveals full Silent Reach Gate sequence!',
        action: (ctx) => {
          ctx.unlockRelay(4);
          ctx.addResources({ credits: 480, isotopes: 4, warpCells: 2, fuel: 50 });
          return 'A breathtaking five-part chord reverberates across the entire star system! The fifth key snaps into place—all coordinates for the Silent Reach Gate in Aethelgard Terminus are now unlocked! (+480 Xenoliths, +4 Isotopes, +2 Warp Cells, +50 Fuel)';
        },
      },
    ],
  },

  // === FINAL SILENT REACH GATE ===
  silent_gate: {
    id: 'silent_gate',
    category: 'HARMONIC RELAYS',
    tag: 'ANCIENT STAR GATE',
    title: 'The Silent Reach Gate',
    visual: 'GATE',
    accent: '#c485ff',
    desc: 'Suspended over the velvet event horizon of Aethelgard’s singularity stands a megastructure twelve kilometers wide—five concentric obsidian arches waiting in hushed anticipation.',
    codexTitle: 'The Silent Reach Gate',
    codexText: 'The builders’ grand portal suspended above Aethelgard Terminus. Awakened by the five Harmonic Relays, opening a sunlit corridor to an uncharted galaxy.',
    choices: [
      {
        label: 'Transmit the Complete 5-Relay Harmonic Chord',
        req: { relays: 5 },
        hint: 'Requires all 5 Harmonic Relays decoded · ACHIEVE EXPEDITION VICTORY!',
        action: (ctx) => {
          ctx.triggerVictory();
          return 'All five arches ignite in cascading cyan, emerald, gold, and violet light! Gravity waves flatten into a shimmering highway of starlight beyond the Silent Reach. ASTRALIS-IV has fulfilled its mission!';
        },
      },
      {
        label: 'Scan Gate Horizon & Gather Drift Isotopes',
        hint: 'Available anytime · Awards +220 Xenoliths & +2 Isotopes',
        action: (ctx) => {
          ctx.addResources({ credits: 220, isotopes: 2 });
          return 'Your instruments record unimaginable gravitational symmetry. You still need all 5 Harmonic Relays decoded to awaken the Gate’s core. (+220 Xenoliths, +2 Isotopes)';
        },
      },
    ],
  },

  // === DERELICT & DEEP-SPACE ENCOUNTERS ===
  derelict_vespera: {
    id: 'derelict_vespera',
    category: 'RELICS & ANOMALIES',
    tag: 'DERELICT FRIGATE',
    title: 'SS-09 Vespera — Silent Distress',
    visual: 'DERELICT',
    accent: '#ffb347',
    desc: 'The survey ship Vespera hangs dark and listing, its hull etched with glittering micrometeorite trails. Her black-box transponder loops a faded voice log: "...found crystalline spires on Veridia Prime... the Relay sang back..."',
    codexTitle: 'Logs of SS-09 Vespera',
    codexText: 'Recovered from the derelict frigate in Helios Verge. Vespera was the first human vessel to detect the Harmonic Relays before losing main drive power.',
    choices: [
      {
        label: 'Board Airlock & Recover Black Box + Fuel Reserves',
        hint: 'Safe · +140 Xenoliths, +30 Fuel, +1 Orbital Probe',
        action: (ctx) => {
          ctx.addResources({ credits: 140, fuel: 30, probes: 1 });
          return 'You cycle the auxiliary lock in zero-G, recovering intact flight logs, a sealed probe canister, and thirty units of clean Deuterium! (+140 Xenoliths, +30 Fuel, +1 Probe)';
        },
      },
      {
        label: 'Cut Open Sealed Cargo Vault with Plasma Laser',
        hint: 'Risk: -10 Hull · +16 Ore, +8 Crystals, +1 Warp Cell',
        action: (ctx) => {
          ctx.damageHull(10);
          ctx.addResources({ ore: 16, crystals: 8, warpCells: 1 });
          return 'A pressurized bulkhead snaps loose as you slice the latches, denting your prow—but the cargo pallet inside holds refined crystals and an intact Warp Cell! (-10 Hull, +16 Ore, +8 Crystals, +1 Warp Cell)';
        },
      },
    ],
  },

  space_enc_0: {
    id: 'space_enc_0',
    category: 'RELICS & ANOMALIES',
    tag: 'TIME-DILATED BUOY',
    title: 'Chronometric Relay Buoy #77',
    visual: 'ANOMALY',
    accent: '#38e8ff',
    desc: 'A silver navigational buoy orbits inside a shimmering pocket of slowed time. Its clock ticks once every eleven seconds, broadcasting weather reports from a world that shattered millennia ago.',
    codexTitle: 'Chronometric Buoy #77',
    codexText: 'An anomalous temporal eddy preserving pre-collapse telemetry broadcasts. Spectral scans yielded rare phase-locked isotopes.',
    choices: [
      {
        label: 'Record Full Spectral Broadcast',
        hint: 'Safe · +160 Xenoliths & +2 Exotic Isotopes',
        action: (ctx) => {
          ctx.addResources({ credits: 160, isotopes: 2 });
          return 'Your quantum buffer reconstructs centuries of compressed astronomical data and condenses two exotic isotopes from the eddy’s rim. (+160 Xenoliths, +2 Isotopes)';
        },
      },
      {
        label: 'Siphon Capacitor Core with Probe',
        req: { probes: 1 },
        hint: 'Uses 1 Probe · +2 Warp Cells & +220 Xenoliths',
        action: (ctx) => {
          ctx.spend({ probes: 1 });
          ctx.addResources({ warpCells: 2, credits: 220 });
          return 'The expendable probe bridges the temporal barrier cleanly, siphoning enough zero-point charge to fill two Warp Cells! (+2 Warp Cells, +220 Xenoliths)';
        },
      },
    ],
  },

  space_enc_1: {
    id: 'space_enc_1',
    category: 'RELICS & ANOMALIES',
    tag: 'DERELICT MINING BARGE',
    title: 'Autonomous Barge Kronos-IV',
    visual: 'DERELICT',
    accent: '#ffb347',
    desc: 'A massive automated ore-hauler circles quietly with its furnace cold. Its AI core flickers in amber Morse code, asking whether humanity still remembers the way home.',
    codexTitle: 'Barge AI Kronos-IV',
    codexText: 'An abandoned mining AI found in deep drift. Updating its star charts earned its gratitude and access to its refined mineral holds.',
    choices: [
      {
        label: 'Upload Updated Star Charts & Exchange Data',
        hint: 'Safe · +24 Ore, +10 Crystals, +120 Xenoliths',
        action: (ctx) => {
          ctx.addResources({ ore: 24, crystals: 10, credits: 120 });
          return 'Kronos-IV’s optical banks brighten. In gratitude, its cargo cranes release a bounty of refined ore and xenocrystals into your tractor beam! (+24 Ore, +10 Crystals, +120 Xenoliths)';
        },
      },
      {
        label: 'Request Automated Hull Repair & Refuel',
        hint: 'Safe · +45 Hull Repair & +40 Deuterium Fuel',
        action: (ctx) => {
          ctx.healHull(45);
          ctx.addResources({ fuel: 40 });
          return 'Sparks dance along ASTRALIS-IV as Kronos-IV’s maintenance drones weld damaged plates and pump fresh Deuterium into your cells! (+45 Hull, +40 Fuel)';
        },
      },
    ],
  },

  space_enc_2: {
    id: 'space_enc_2',
    category: 'XENOBIOLOGY',
    tag: 'COSMIC MIGRATION',
    title: 'The Luminescent Void-Mantas',
    visual: 'ANOMALY',
    accent: '#3ef5a3',
    desc: 'A pod of translucent, sail-winged spaceborne creatures glides past ASTRALIS-IV, feeding on solar wind with pulsing turquoise filaments. They bank gently around your sensor mast out of curiosity.',
    codexTitle: 'Celestial Void-Mantas',
    codexText: 'Vacuum-dwelling pelagic organisms harnessing magnetospheric currents. Shed crystallized solar-silk rich in exotic isotopes.',
    choices: [
      {
        label: 'Dim Thrusters & Observe Silently',
        hint: 'Safe · +240 Xenoliths & +3 Isotopes',
        action: (ctx) => {
          ctx.addResources({ credits: 240, isotopes: 3 });
          return 'Respecting their glide, you capture breathtaking bio-scans as the pod sheds iridescent solar-silk droplets across your collector scoop. (+240 Xenoliths, +3 Isotopes)';
        },
      },
      {
        label: 'Emit Gentle Harmonic Echo',
        hint: 'Safe · +180 Xenoliths, +35 Fuel, +8 Crystals',
        action: (ctx) => {
          ctx.addResources({ credits: 180, fuel: 35, crystals: 8 });
          return 'The matriarch answers with a resonant magnetic wave that supercharges your fuel collectors and leaves luminous crystal dust in her wake! (+180 Xenoliths, +35 Fuel, +8 Crystals)';
        },
      },
    ],
  },

  space_enc_3: {
    id: 'space_enc_3',
    category: 'RELICS & ANOMALIES',
    tag: 'ANCIENT OBSERVATORY',
    title: 'Prism Vault of the Cartographers',
    visual: 'RELAY',
    accent: '#b980ff',
    desc: 'A faceted crystal dodecahedron drifts silently in high orbit. Through its translucent walls you glimpse a floating holographic model of all eighteen star systems in this sector.',
    codexTitle: 'Prism Vault Observatory',
    codexText: 'Prehistoric holographic astrolabe charting the hyperlanes between the Core Frontier and Aethelgard Terminus.',
    choices: [
      {
        label: 'Download Ancient Astrometric Catalog',
        hint: 'Safe · +260 Xenoliths & +1 Warp Cell',
        action: (ctx) => {
          ctx.addResources({ credits: 260, warpCells: 1 });
          return 'Thousands of star trajectories stream into your Codex, revealing optimal slipstream vectors and yielding a dormant Warp Cell! (+260 Xenoliths, +1 Warp Cell)';
        },
      },
      {
        label: 'Scan Crystal Core at Full Resonance',
        req: { scanner: 2 },
        hint: 'Requires Sensor Suite Tier 2 · +380 Xenoliths & +3 Isotopes',
        action: (ctx) => {
          ctx.addResources({ credits: 380, isotopes: 3, crystals: 8 });
          return 'Your upgraded sensors unlock a secondary holographic layer containing pure isotope calibration matrices! (+380 Xenoliths, +3 Isotopes, +8 Crystals)';
        },
      },
    ],
  },

  space_enc_4: {
    id: 'space_enc_4',
    category: 'RELICS & ANOMALIES',
    tag: 'ROGUE DRONE NEST',
    title: 'Derelict Sentinel Cradle',
    visual: 'DERELICT',
    accent: '#ff6b6b',
    desc: 'A rusted orbital foundry surrounded by dormant spider-like sentinel frames. Red standby optics blink irregularly as your hull shadow crosses their photovoltaic wings.',
    codexTitle: 'Sentinel Foundry Cradle',
    codexText: 'Automated defense fabricator left behind to guard the outer hyperlanes. Its salvageable alloy cores remain highly valuable.',
    choices: [
      {
        label: 'Broadcast Spoofed Maintenance Handshake',
        hint: 'Safe · +18 Ore, +150 Xenoliths, +1 Probe',
        action: (ctx) => {
          ctx.addResources({ ore: 18, credits: 150, probes: 1 });
          return 'The foundry accepts your telemetry signature and smoothly ejects a maintenance crate containing refined alloy and a fresh survey probe. (+18 Ore, +150 Xenoliths, +1 Probe)';
        },
      },
      {
        label: 'Strip High-Energy Isotope Conduits',
        hint: 'Risk: -18 Hull · +4 Isotopes, +260 Xenoliths',
        action: (ctx) => {
          ctx.damageHull(18);
          ctx.addResources({ isotopes: 4, credits: 260 });
          return 'A waking defense turret scorches your port wing before you sever its power spine and escape with four pristine isotope rods! (-18 Hull, +4 Isotopes, +260 Xenoliths)';
        },
      },
    ],
  },

  space_enc_5: {
    id: 'space_enc_5',
    category: 'XENOBIOLOGY',
    tag: 'CRYSTALLINE COMET',
    title: 'The Singing Comet of Kestrel',
    visual: 'ANOMALY',
    accent: '#6ef0ff',
    desc: 'A kilometer-wide shard of sapphire ice trails a veil of glowing vapor. Radio antennas pick up eerie bell-like harmonics generated by hollow crystalline chambers inside its core.',
    codexTitle: 'Singing Comet Acoustic Core',
    codexText: 'Hollow resonant ice-crystal comet whose sublimating gases create natural harmonic whistles across wide radio bands.',
    choices: [
      {
        label: 'Skim Vapor Plume for Pure Deuterium',
        hint: 'Safe · +55 Deuterium Fuel & +8 Crystals',
        action: (ctx) => {
          ctx.addResources({ fuel: 55, crystals: 8 });
          return 'Your scoops drink deeply from the shimmering tail, replenishing Deuterium tanks and capturing pristine frozen xenocrystals. (+55 Fuel, +8 Crystals)';
        },
      },
      {
        label: 'Core-Sample the Resonant Chamber',
        req: { laser: 2 },
        hint: 'Requires Plasma Beam Tier 2 · +16 Crystals, +2 Isotopes, +180 Xenoliths',
        action: (ctx) => {
          ctx.addResources({ crystals: 16, isotopes: 2, credits: 180 });
          return 'A surgical plasma cut opens a cavern of violet quartz and heavy-water isotopes! (+16 Crystals, +2 Isotopes, +180 Xenoliths)';
        },
      },
    ],
  },

  space_enc_6: {
    id: 'space_enc_6',
    category: 'RELICS & ANOMALIES',
    tag: 'GRAVITY ECHO',
    title: 'Mirage of the Lost Fleet',
    visual: 'ANOMALY',
    accent: '#c485ff',
    desc: 'Ghostly silhouettes of three silver exploration ships flicker across your optical sensors—light echoes trapped for two centuries inside a local gravitational lens.',
    codexTitle: 'Gravitational Light Echo',
    codexText: 'Photons from an earlier expedition looped around a dense dark-matter filament, allowing spectral reconstruction of their final log.',
    choices: [
      {
        label: 'Reconstruct Optical Telemetry Echo',
        hint: 'Safe · +230 Xenoliths & +2 Isotopes',
        action: (ctx) => {
          ctx.addResources({ credits: 230, isotopes: 2 });
          return 'By inverting the lensing distortion, you recover their complete mapping survey and chart two nearby isotope anomalies. (+230 Xenoliths, +2 Isotopes)';
        },
      },
    ],
  },

  space_enc_7: {
    id: 'space_enc_7',
    category: 'RELICS & ANOMALIES',
    tag: 'SUPPLY CACHE',
    title: 'Pathfinder Emergency Beacon',
    visual: 'DERELICT',
    accent: '#3ef5a3',
    desc: 'A battered orange supply pod anchored to a tumbling metallic boulder. Its solar panels still trickle-charge an emergency medical and engineering cache.',
    codexTitle: 'Pathfinder Cache Pod',
    codexText: 'Pre-positioned frontier logistics cache left by the First Deep Reach Survey Corps.',
    choices: [
      {
        label: 'Claim Emergency Engineering Kit',
        hint: 'Safe · +50 Hull Repair, +45 Fuel, +1 Warp Cell',
        action: (ctx) => {
          ctx.healHull(50);
          ctx.addResources({ fuel: 45, warpCells: 1 });
          return 'Nano-repair paste seals hull scoring while fresh fuel bladders and a sealed Warp Cell lock into your bay! (+50 Hull, +45 Fuel, +1 Warp Cell)';
        },
      },
    ],
  },

  space_enc_8: {
    id: 'space_enc_8',
    category: 'XENOBIOLOGY',
    tag: 'SPORE NEBULA',
    title: 'Bioluminescent Drift Cloud',
    visual: 'ANOMALY',
    accent: '#3ef5a3',
    desc: 'Billions of microscopic emerald spores swirl in a golden electrostatic cloud. They cling harmlessly to ASTRALIS-IV’s canopy, forming fractal constellations.',
    codexTitle: 'Electrostatic Spore Cloud',
    codexText: 'Self-organizing vacuum spores capable of harvesting starlight via piezoelectric crystal shells.',
    choices: [
      {
        label: 'Catalog Bioluminescent Genome',
        hint: 'Safe · +210 Xenoliths, +10 Crystals, +1 Isotope',
        action: (ctx) => {
          ctx.addResources({ credits: 210, crystals: 10, isotopes: 1 });
          return 'Your xenobiology suite sequences a revolutionary photovoltaic enzyme and collects crystallized spore clusters! (+210 Xenoliths, +10 Crystals, +1 Isotope)';
        },
      },
    ],
  },

  space_enc_9: {
    id: 'space_enc_9',
    category: 'RELICS & ANOMALIES',
    tag: 'OBSIDIAN MONOLITH',
    title: 'The Whispering Spires',
    visual: 'RELAY',
    accent: '#38e8ff',
    desc: 'Three razor-thin basalt obelisks float in triangular formation, emitting a low sub-audible chord that aligns every compass needle inside your cockpit.',
    codexTitle: 'Orbital Whispering Spires',
    codexText: 'Miniature calibration markers placed along the outer approach to the Silent Reach.',
    choices: [
      {
        label: 'Attune Sensors to the Spire Triad',
        hint: 'Safe · +270 Xenoliths, +3 Isotopes, +1 Probe',
        action: (ctx) => {
          ctx.addResources({ credits: 270, isotopes: 3, probes: 1 });
          return 'The obelisks chime once in unison, calibrating your quantum array and materializing three rare isotopes in the focal point. (+270 Xenoliths, +3 Isotopes, +1 Probe)';
        },
      },
    ],
  },

  // === SURFACE MONOLITH ENCOUNTERS ===
  surface_monolith: {
    id: 'surface_monolith',
    category: 'WORLDS',
    tag: 'PLANETARY MONOLITH',
    title: 'Ancient Surface Obelisk',
    visual: 'MONOLITH',
    accent: '#3ef5a3',
    desc: 'Rising sheer from the alien strata stands a weathered obelisk inlaid with glowing cyan circuits. Pathfinder-2’s headlights awaken cascading symbols down its face.',
    codexTitle: 'Planetary Monolith Archive',
    codexText: 'Surface-bound archive left by the builders to record planetary biosphere shifts across millennia.',
    choices: [
      {
        label: 'Interface Rover Mast & Decode Glyphs',
        hint: 'Safe · +180 Xenoliths, +2 Isotopes, Full Rover Recharge',
        action: (ctx) => {
          ctx.addResources({ credits: 180, isotopes: 2 });
          ctx.rechargeRover();
          return 'Ancient ecological holo-records upload into Pathfinder-2 while inductive coils top off your rover’s battery to 100%! (+180 Xenoliths, +2 Isotopes, Rover Recharged)';
        },
      },
      {
        label: 'Core-Drill Resonant Base Pedestal',
        req: { laser: 2 },
        hint: 'Requires Plasma Beam Tier 2 · +12 Crystals, +3 Isotopes, +140 Xenoliths',
        action: (ctx) => {
          ctx.addResources({ crystals: 12, isotopes: 3, credits: 140 });
          ctx.rechargeRover();
          return 'Beneath the pedestal lies a cache of ultra-dense resonant crystals and exotic isotopes! (+12 Crystals, +3 Isotopes, +140 Xenoliths)';
        },
      },
    ],
  },

  surface_beacon: {
    id: 'surface_beacon',
    category: 'RELICS & ANOMALIES',
    tag: 'CRASHED SURVEY PROBE',
    title: 'Downed Pathfinder Probe',
    visual: 'DERELICT',
    accent: '#ffb347',
    desc: 'Half-buried in alien regolith lies an older autonomous lander, its antenna still blinking amber into the twilight sky.',
    codexTitle: 'Downed Frontier Probe',
    codexText: 'Recovered geological core samples and intact fuel cells from an earlier automated landing mission.',
    choices: [
      {
        label: 'Salvage Core Samples & Power Cells',
        hint: 'Safe · +14 Ore, +6 Crystals, +25 Ship Fuel, Rover Recharge',
        action: (ctx) => {
          ctx.addResources({ ore: 14, crystals: 6, fuel: 25, credits: 95 });
          ctx.rechargeRover();
          return 'Pathfinder-2 extracts sealed mineral cores, twenty-five units of deuterium, and recharges its own power pack! (+14 Ore, +6 Crystals, +25 Fuel, +95 Xenoliths)';
        },
      },
    ],
  },

  surface_cryo_core: {
    id: 'surface_cryo_core',
    category: 'WORLDS',
    tag: 'SUB-GLACIAL CRYO CORE',
    title: 'Frozen Core Vault',
    visual: 'ANOMALY',
    accent: '#6ef0ff',
    desc: 'Embedded beneath translucent glacial ribs stands a pressurized cryo-containment spire. Supercooled liquid deuterium shimmers inside frosted quartz coils while aurora ribbons dance overhead.',
    codexTitle: 'Sub-Glacial Cryo Core',
    codexText: 'An automated cryogenic stabilizer preserving hyper-pure deuterium ice and rare isotopic inclusions beneath frozen crusts.',
    choices: [
      {
        label: 'Siphon Cryo-Deuterium & Isotope Core',
        hint: 'Safe · +40 Ship Fuel, +2 Isotopes, +140 Xenoliths, Rover Recharge',
        action: (ctx) => {
          ctx.addResources({ fuel: 40, isotopes: 2, credits: 140 });
          ctx.rechargeRover();
          return 'Cryogenic transfer lines lock smoothly into Pathfinder-2, beaming forty units of pure Deuterium to ASTRALIS-IV and condensing two pristine isotopes! (+40 Fuel, +2 Isotopes, +140 Xenoliths, Rover Recharged)';
        },
      },
      {
        label: 'Thermal-Crack Deep Ice Matrix',
        req: { laser: 2 },
        hint: 'Requires Plasma Beam Tier 2 · +12 Crystals, +3 Isotopes, +200 Xenoliths',
        action: (ctx) => {
          ctx.addResources({ crystals: 12, isotopes: 3, credits: 200, fuel: 25 });
          ctx.rechargeRover();
          return 'Precision thermal pulsing fractures the glacial seal cleanly, exposing ultra-dense cryo-crystals and heavy isotopes! (+12 Crystals, +3 Isotopes, +200 Xenoliths, +25 Fuel)';
        },
      },
    ],
  },

  surface_thermal_tap: {
    id: 'surface_thermal_tap',
    category: 'WORLDS',
    tag: 'GEOTHERMAL MAGMA TAP',
    title: 'Obsidian Thermal Siphon',
    visual: 'MONOLITH',
    accent: '#ff7b47',
    desc: 'Anchored into a glowing basalt fissure, an ancient volcanic collector channels magma updrafts into incandescent power manifolds. Radiant heat shimmers against Pathfinder-2’s visor.',
    codexTitle: 'Volcanic Thermal Siphon',
    codexText: 'Geothermal converter forged from heat-resistant obsidian alloys to harvest planetary mantle isotopes.',
    choices: [
      {
        label: 'Tap Thermal Capacitor & Refine Ore',
        hint: 'Safe · +18 Ore, +2 Isotopes, +170 Xenoliths, Rover Recharge',
        action: (ctx) => {
          ctx.addResources({ ore: 18, isotopes: 2, credits: 170 });
          ctx.rechargeRover();
          return 'The siphon vents a golden flare and transfers super-refined volcanic ore and isotopes into your hopper while topping off Rover power! (+18 Ore, +2 Isotopes, +170 Xenoliths, Rover Recharged)';
        },
      },
      {
        label: 'Overdrive Mantle Core Extractor',
        req: { hull: 2 },
        hint: 'Requires Composite Hull Tier 2 · +4 Isotopes, +1 Warp Cell, +210 Xenoliths',
        action: (ctx) => {
          ctx.addResources({ isotopes: 4, warpCells: 1, credits: 210 });
          ctx.rechargeRover();
          return 'Reinforced thermal shielding holds steady as deep-mantle plasma condenses into four rare isotopes and a charged Warp Cell! (+4 Isotopes, +1 Warp Cell, +210 Xenoliths)';
        },
      },
    ],
  },

  surface_energy_node: {
    id: 'surface_energy_node',
    category: 'RELICS & ANOMALIES',
    tag: 'HARMONIC ENERGY NODE',
    title: 'Resonant Crystal Conduit',
    visual: 'RELAY',
    accent: '#c896ff',
    desc: 'A levitating octahedron of pure violet quartz spins effortlessly above a carved ruin pedestal, humming in harmony with the five Ancient Relays across the sector.',
    codexTitle: 'Surface Harmonic Energy Node',
    codexText: 'A crystalline energy resonator linked to the builders’ sector-wide harmonic grid. Recharges surface vehicles and amplifies crystal synthesis.',
    choices: [
      {
        label: 'Attune Rover Array & Harvest Resonant Lattice',
        hint: 'Safe · +10 Crystals, +2 Isotopes, +165 Xenoliths, Full Rover Overcharge',
        action: (ctx) => {
          ctx.addResources({ crystals: 10, isotopes: 2, credits: 165 });
          ctx.rechargeRover();
          return 'Harmonic arcs bridge into Pathfinder-2’s capacitors, fully recharging rover power and crystallizing ten radiant shards! (+10 Crystals, +2 Isotopes, +165 Xenoliths, Rover Recharged)';
        },
      },
    ],
  },

  surface_salvage_wreck: {
    id: 'surface_salvage_wreck',
    category: 'RELICS & ANOMALIES',
    tag: 'STORM WRECKAGE SALVAGE',
    title: 'Downed Cruiser Salvage Beacon',
    visual: 'DERELICT',
    accent: '#56c2ff',
    desc: 'Blue-white EM lightning arcs across the ribs of a shattered expedition cruiser half-buried in storm-scoured slate. Inside the armored engineering pod, an emergency salvage beacon still pulses.',
    codexTitle: 'Storm-World Cruiser Wreckage',
    codexText: 'Hull remains of an earlier frontier vessel downed by intense electromagnetic storms. Its shielded vault preserved usable warp components.',
    choices: [
      {
        label: 'Extract Shielded Engineering Vault',
        hint: 'Safe · +16 Ore, +1 Warp Cell, +30 Fuel, +150 Xenoliths, Rover Recharge',
        action: (ctx) => {
          ctx.addResources({ ore: 16, warpCells: 1, fuel: 30, credits: 150 });
          ctx.rechargeRover();
          return 'Pathfinder-2 cracks the storm-sealed cargo latches, recovering structural alloy, thirty Deuterium, and an intact Warp Cell! (+16 Ore, +1 Warp Cell, +30 Fuel, +150 Xenoliths)';
        },
      },
      {
        label: 'Bypass EM Capacitor for Black-Box Data',
        req: { scanner: 2 },
        hint: 'Requires Sensor Suite Tier 2 · +280 Xenoliths, +2 Isotopes, +1 Probe',
        action: (ctx) => {
          ctx.addResources({ credits: 280, isotopes: 2, probes: 1, fuel: 25 });
          ctx.rechargeRover();
          return 'Shielded interferometry pulls intact survey charts and an undamaged Orbital Probe straight from the storm-lashed hull! (+280 Xenoliths, +2 Isotopes, +1 Probe, +25 Fuel)';
        },
      },
    ],
  },
};

export function getEncounter(id) {
  return ENCOUNTERS[id] || ENCOUNTERS.space_enc_0;
}
