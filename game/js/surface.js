// Full 2D Side-Scrolling Planetary Surface Rover Mode (PATHFINDER-2) for ASTRALIS: THE SILENT REACH.
// Overhauled with distinct biome terrain profiles, sky phenomena, physics, hazards, and interactive POIs.

import { mulberry32, Noise2D, clamp, lerp, dist, hexToRgb, rgbToCss } from './rng.js';
import { BIOMES } from './galaxy.js';
import { getComputedStats, cargoUsed } from './upgrades.js';

export class SurfaceExplorer {
  constructor(game, body, system) {
    this.game = game;
    this.body = body;
    this.system = system;
    this.biomeKey = body.biomeKey || 'TERRESTRIAL';
    this.biome = BIOMES[this.biomeKey] || BIOMES.TERRESTRIAL;
    this.worldWidth = 4200;
    this.noise = new Noise2D(body.seed ^ 0x9931);
    this.rng = mulberry32(body.seed ^ 0x4129);
    this.landerX = 560;

    const stats = getComputedStats(game.state.upgrades);
    this.rover = {
      x: this.landerX + 110,
      y: this.getTerrainY(this.landerX + 110) - 18,
      vx: 0,
      vy: 0,
      angle: 0,
      facing: 1,
      wheelPhase: 0,
      grounded: true,
      jetting: false,
      energy: stats.roverMaxEnergy,
      maxEnergy: stats.roverMaxEnergy,
      suspBounce: 0,
      drifting: false,
    };

    this.camera = {
      x: this.rover.x,
      y: this.rover.y - 80,
    };

    this.features = this._generateFeatures();
    this.hazards = this._generateHazards();
    this.vents = this.hazards;
    this.skyStars = this._generateSkyStars();
    this.atmoParticles = this._generateAtmoParticles();
    this.backdropProps = this._generateBackdropProps();
    this.shards = [];
    this.particles = [];
    this.floatTexts = [];
    this.drillActive = false;
    this.drillTarget = null;
    this.nearbyInteract = null;
    this.activeHazardBanner = null;
    this.hazardWarnTimer = 0;
    this.lightningFlash = 0;
    this.lightningBolt = null;
    this.stormTimer = 1.6;
    this.time = 0;

    // Mark planet surface visited and log discovery
    if (!body.visitedSurface) {
      body.visitedSurface = true;
      game.addCodexEntry({
        id: `surf_${body.id}`,
        category: 'WORLDS',
        title: `Surface Survey: ${body.name}`,
        system: system.name,
        text: `Deployed Pathfinder-2 rover onto ${body.name} (${this.biome.label}). Gravity: ${this.biome.gravity.toFixed(2)}G. Primary hazards: ${this.biome.hazardName || this.biome.hazard}.`,
      });
    }
  }

  getTerrainY(wx) {
    const x = clamp(wx, 0, this.worldWidth);
    const padDist = Math.abs(x - this.landerX);
    const padFlat = clamp((padDist - 120) / 140, 0, 1);

    let raw;
    if (this.biomeKey === 'FROZEN') {
      // Smooth glassy glacial shelves interrupted by crisp ice ridges
      const shelf = Math.sin(x * 0.0024 + this.body.seed) * 48;
      const ridge = Math.abs(this.noise.fbm(x * 0.0018, 0.4, 4) - 0.5) * 185;
      raw = 395 + shelf - ridge * 0.65;
    } else if (this.biomeKey === 'VOLCANIC') {
      // Jagged basalt crags and deep molten valleys
      const n = this.noise.fbm(x * 0.0022, 0.7, 4);
      const sharp = Math.abs(n * 2 - 1);
      raw = 370 + (sharp * 155 - 70) + Math.sin(x * 0.007 + this.body.seed) * 26;
    } else if (this.biomeKey === 'CRYSTALLINE') {
      // Stepped geometric faceted crystal plateaus
      const base = this.noise.fbm(x * 0.0015, 0.3, 3) * 200;
      const stepped = Math.round(base / 28) * 28;
      raw = 385 + lerp(base, stepped, 0.62) - 96 + Math.sin(x * 0.0055) * 14;
    } else if (this.biomeKey === 'STORM_WRECK') {
      // Cratered badlands and fractured ridge slopes
      const n = this.noise.fbm(x * 0.0019, 1.1, 4) * 220;
      const crater = Math.cos(x * 0.0038 + this.body.seed) * 34;
      raw = 388 + (n - 110) + crater;
    } else if (this.biomeKey === 'DESERT') {
      // Sweeping rolling sand dunes
      raw = 395 + Math.sin(x * 0.0028 + this.body.seed) * 58 + Math.cos(x * 0.0062) * 24 + (this.noise.fbm(x * 0.001, 0.5, 3) - 0.5) * 90;
    } else {
      // Terrestrial, Biolume, Toxic lush rolling terrain
      const h1 = this.noise.fbm(x * 0.0014, 0.5, 4) * 210;
      const h2 = Math.sin(x * 0.0045 + this.body.seed) * 28;
      raw = 385 + (h1 - 105) + h2;
    }
    return lerp(430, raw, padFlat);
  }

  getTerrainSlope(wx) {
    const y1 = this.getTerrainY(wx - 14);
    const y2 = this.getTerrainY(wx + 14);
    return Math.atan2(y2 - y1, 28);
  }

  _generateSkyStars() {
    const stars = [];
    const count = this.biomeKey === 'STORM_WRECK' ? 40 : 95;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: this.rng(),
        y: this.rng() * 0.52,
        r: 0.7 + this.rng() * 1.4,
        phase: this.rng() * Math.PI * 2,
      });
    }
    return stars;
  }

  _generateAtmoParticles() {
    const pts = [];
    const count = this.biomeKey === 'STORM_WRECK' ? 90 : this.biomeKey === 'FROZEN' ? 85 : 65;
    for (let i = 0; i < count; i++) {
      let vx = -12 - this.rng() * 24;
      let vy = this.biome.particles === 'ASH' || this.biome.particles === 'SPORES' ? -8 - this.rng() * 18 : 16 + this.rng() * 24;
      if (this.biomeKey === 'STORM_WRECK') {
        vx = -150 - this.rng() * 110;
        vy = 220 + this.rng() * 140;
      } else if (this.biomeKey === 'FROZEN') {
        vx = -48 - this.rng() * 55;
        vy = 26 + this.rng() * 34;
      } else if (this.biomeKey === 'VOLCANIC') {
        vx = -22 + this.rng() * 44;
        vy = -26 - this.rng() * 36;
      }
      pts.push({
        x: this.rng() * 1600,
        y: this.rng() * 800,
        vx,
        vy,
        size: this.biomeKey === 'STORM_WRECK' ? 1.4 + this.rng() * 1.2 : 1.5 + this.rng() * 2.6,
        phase: this.rng() * Math.PI * 2,
      });
    }
    return pts;
  }

  _generateBackdropProps() {
    // Biome-specific parallax world silhouettes (levitating crystals, cruiser wreck ribs, volcanic calderas, giant biolume arches)
    const props = [];
    for (let i = 0; i < 10; i++) {
      props.push({
        x: 180 + i * 420 + this.rng() * 180,
        yFrac: 0.24 + this.rng() * 0.24,
        scale: 0.7 + this.rng() * 0.85,
        phase: this.rng() * Math.PI * 2,
        tilt: (this.rng() - 0.5) * 0.5,
      });
    }
    return props;
  }

  _generateFeatures() {
    const feats = [];
    const mined = new Set(this.body.surfaceMinedIds || []);
    const scanned = new Set(this.body.surfaceScannedIds || []);

    // Scenic crystal cluster near the landing zone for immediate action
    const nearX = this.landerX + 270;
    feats.push({
      id: `${this.body.id}_f_near`,
      kind: 'CRYSTAL',
      x: nearX,
      y: this.getTerrainY(nearX),
      hp: 45,
      maxHp: 45,
      resourceType: 'crystals',
      yieldAmt: 4,
      scale: 1.18,
      depleted: mined.has(`${this.body.id}_f_near`),
    });

    // Nearby biome specimen
    const bioX = this.landerX + 430;
    feats.push({
      id: `${this.body.id}_f_bio0`,
      kind: 'BIO',
      x: bioX,
      y: this.getTerrainY(bioX),
      scanned: scanned.has(`${this.body.id}_f_bio0`),
      depleted: false,
    });

    // Signature Primary Biome POI positioned within easy reach east of the Lander!
    const poi1X = this.landerX + 790 + Math.floor(this.rng() * 160);
    if (this.biomeKey === 'FROZEN') {
      feats.push({
        id: `${this.body.id}_cryo_core`,
        kind: 'CRYO_CORE',
        label: 'SUB-GLACIAL CRYO CORE',
        prompt: 'TAP CRYO CORE [E]',
        accent: '#6ef0ff',
        interactive: true,
        x: poi1X,
        y: this.getTerrainY(poi1X),
        encounterId: 'surface_cryo_core',
        resolved: scanned.has(`${this.body.id}_cryo_core`),
        depleted: false,
      });
    } else if (this.biomeKey === 'VOLCANIC') {
      feats.push({
        id: `${this.body.id}_thermal_tap`,
        kind: 'THERMAL_TAP',
        label: 'GEOTHERMAL MAGMA TAP',
        prompt: 'SIPHON THERMAL TAP [E]',
        accent: '#ff7b47',
        interactive: true,
        x: poi1X,
        y: this.getTerrainY(poi1X),
        encounterId: 'surface_thermal_tap',
        resolved: scanned.has(`${this.body.id}_thermal_tap`),
        depleted: false,
      });
    } else if (this.biomeKey === 'CRYSTALLINE') {
      feats.push({
        id: `${this.body.id}_energy_node`,
        kind: 'ENERGY_NODE',
        label: 'HARMONIC ENERGY NODE',
        prompt: 'ATTUNE ENERGY NODE [E]',
        accent: '#c896ff',
        interactive: true,
        x: poi1X,
        y: this.getTerrainY(poi1X),
        encounterId: 'surface_energy_node',
        resolved: scanned.has(`${this.body.id}_energy_node`),
        depleted: false,
      });
    } else if (this.biomeKey === 'STORM_WRECK') {
      feats.push({
        id: `${this.body.id}_salvage_wreck`,
        kind: 'SALVAGE_BEACON',
        label: 'CRUISER SALVAGE BEACON',
        prompt: 'SALVAGE CRUISER WRECK [E]',
        accent: '#56c2ff',
        interactive: true,
        x: poi1X,
        y: this.getTerrainY(poi1X),
        encounterId: 'surface_salvage_wreck',
        resolved: scanned.has(`${this.body.id}_salvage_wreck`),
        depleted: false,
      });
    } else {
      feats.push({
        id: `${this.body.id}_beacon`,
        kind: 'BEACON',
        label: 'CRASHED SURVEY PROBE',
        prompt: 'SALVAGE PROBE [E]',
        accent: '#ffb347',
        interactive: true,
        x: poi1X + 180,
        y: this.getTerrainY(poi1X + 180),
        encounterId: 'surface_beacon',
        resolved: scanned.has(`${this.body.id}_beacon`),
        depleted: false,
      });
    }

    // Populate mineral deposits and specimens across the 4200px world
    for (let i = 0; i < 22; i++) {
      const x = 180 + (i / 22) * (this.worldWidth - 380) + (this.rng() - 0.5) * 90;
      if (Math.abs(x - this.landerX) < 190 || Math.abs(x - nearX) < 95 || Math.abs(x - poi1X) < 130) continue;
      const roll = this.rng();
      const id = `${this.body.id}_f_${i}`;
      const crystalChance = this.biomeKey === 'CRYSTALLINE' ? 0.62 : 0.42;
      if (roll < crystalChance) {
        feats.push({
          id,
          kind: 'CRYSTAL',
          x,
          y: this.getTerrainY(x),
          hp: 48,
          maxHp: 48,
          resourceType: this.rng() < (this.biomeKey === 'CRYSTALLINE' || this.biomeKey === 'VOLCANIC' ? 0.34 : 0.24) ? 'isotopes' : 'crystals',
          yieldAmt: this.rng() < 0.25 ? 1 : 3 + Math.floor(this.rng() * 3),
          scale: 0.85 + this.rng() * 0.55,
          depleted: mined.has(id),
        });
      } else if (roll < 0.78) {
        feats.push({
          id,
          kind: 'ORE',
          x,
          y: this.getTerrainY(x),
          hp: 40,
          maxHp: 40,
          resourceType: 'ore',
          yieldAmt: 5 + Math.floor(this.rng() * 5),
          scale: 0.85 + this.rng() * 0.55,
          depleted: mined.has(id),
        });
      } else {
        feats.push({
          id,
          kind: 'BIO',
          x,
          y: this.getTerrainY(x),
          scanned: scanned.has(id),
          depleted: false,
        });
      }
    }

    // Secondary distant major POI (Harmonic Monolith or second Salvage Beacon)
    const monoX = 2780 + Math.floor(this.rng() * 680);
    if (this.biomeKey === 'STORM_WRECK') {
      feats.push({
        id: `${this.body.id}_beacon2`,
        kind: 'BEACON',
        label: 'DOWNED PATHFINDER PROBE',
        prompt: 'SALVAGE PROBE [E]',
        accent: '#ffb347',
        interactive: true,
        x: monoX,
        y: this.getTerrainY(monoX),
        encounterId: 'surface_beacon',
        resolved: scanned.has(`${this.body.id}_beacon2`),
        depleted: false,
      });
    } else {
      feats.push({
        id: `${this.body.id}_monolith`,
        kind: 'MONOLITH',
        label: this.biomeKey === 'CRYSTALLINE' ? 'HARMONIC MONOLITH' : 'ANCIENT MONOLITH',
        prompt: 'DECODE MONOLITH [E]',
        accent: '#c485ff',
        interactive: true,
        x: monoX,
        y: this.getTerrainY(monoX),
        encounterId: 'surface_monolith',
        resolved: scanned.has(`${this.body.id}_monolith`),
        depleted: false,
      });

      // Dramatic crystal spire flanking the Ancient Monolith for high-contrast core-drill harvesting
      const flankX = monoX - 88;
      const flankId = `${this.body.id}_f_mono_flank`;
      feats.push({
        id: flankId,
        kind: 'CRYSTAL',
        x: flankX,
        y: this.getTerrainY(flankX),
        hp: 64,
        maxHp: 64,
        resourceType: 'isotopes',
        yieldAmt: 4,
        scale: 1.38,
        depleted: mined.has(flankId),
      });
    }

    // Flanking crystal spire beside primary Volcanic/Crystalline POI
    if (this.biomeKey === 'VOLCANIC' || this.biomeKey === 'CRYSTALLINE') {
      const poiFlankX = poi1X - 92;
      const poiFlankId = `${this.body.id}_f_poi_flank`;
      feats.push({
        id: poiFlankId,
        kind: 'CRYSTAL',
        x: poiFlankX,
        y: this.getTerrainY(poiFlankX),
        hp: 58,
        maxHp: 58,
        resourceType: 'crystals',
        yieldAmt: 5,
        scale: 1.32,
        depleted: mined.has(poiFlankId),
      });
    }

    return feats;
  }

  _generateHazards() {
    const list = [];
    // Place first signature biome hazard close enough to experience right away (~landerX + 540), plus 4 more across world
    const xs = [this.landerX + 540, 1650, 2240, 2980, 3560];
    for (let i = 0; i < xs.length; i++) {
      const x = clamp(xs[i] + (i === 0 ? 0 : (this.rng() - 0.5) * 180), 850, this.worldWidth - 260);
      const y = this.getTerrainY(x);
      let kind = 'SPORE_VENT';
      let width = 34;
      if (this.biomeKey === 'FROZEN') {
        kind = 'CRYO_GEYSER';
        width = 36;
      } else if (this.biomeKey === 'VOLCANIC') {
        kind = i % 2 === 0 ? 'MAGMA_VENT' : 'LAVA_POOL';
        width = kind === 'LAVA_POOL' ? 76 : 38;
      } else if (this.biomeKey === 'CRYSTALLINE') {
        kind = 'HARMONIC_SURGE';
        width = 58;
      } else if (this.biomeKey === 'STORM_WRECK') {
        kind = 'EM_STORM';
        width = 88;
      } else if (this.biomeKey === 'TOXIC') {
        kind = 'ACID_POOL';
        width = 72;
      } else if (this.biomeKey === 'DESERT') {
        kind = 'DUST_DEVIL';
        width = 64;
      }
      list.push({
        kind,
        x,
        y,
        width,
        phase: i === 0 ? 0.9 : this.rng() * Math.PI * 2,
      });
    }
    return list;
  }

  addFloatText(x, y, text, color = '#3ef5a3') {
    this.floatTexts.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
  }

  rechargeRover() {
    this.rover.energy = this.rover.maxEnergy;
    this.addFloatText(this.rover.x, this.rover.y - 45, 'ROVER POWER RECHARGED 100%', '#3ef5a3');
  }

  update(dt, keys, mouse, canvasW, canvasH) {
    this.time += dt;
    const stats = getComputedStats(this.game.state.upgrades);
    this.rover.maxEnergy = stats.roverMaxEnergy;
    const r = this.rover;
    this.activeHazardBanner = null;
    this.hazardWarnTimer = Math.max(0, this.hazardWarnTimer - dt);

    // 1. Driving physics (with authentic Cryo Ice-Drift traction!)
    let move = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) move += 1;

    const isIce = this.biomeKey === 'FROZEN' && r.grounded;
    const powerFactor = r.energy > 0 ? 1 : 0.42;
    if (move !== 0) {
      r.facing = move;
      const accelRate = isIce ? 2.15 : 6.8;
      const targetSpeed = move * stats.roverSpeed * (isIce ? 1.14 : 1) * powerFactor;
      r.vx = lerp(r.vx, targetSpeed, Math.min(1, dt * accelRate));
      if (r.energy > 0) r.energy = Math.max(0, r.energy - 1.35 * dt);
    } else {
      // Ice worlds preserve momentum for crisp ice drift!
      const drag = isIce ? 0.48 : 0.08;
      r.vx *= Math.pow(drag, dt);
    }

    r.drifting = isIce && ((move !== 0 && Math.sign(move) !== Math.sign(r.vx) && Math.abs(r.vx) > 45) || (move === 0 && Math.abs(r.vx) > 65));
    if (r.drifting) {
      this.activeHazardBanner = { text: 'CRYO ICE DRIFT — LOW SURFACE TRACTION', color: '#6ef0ff' };
      if (Math.random() < 0.65) {
        this.particles.push({
          x: r.x - Math.sign(r.vx) * 18,
          y: r.y + 12,
          vx: -r.vx * 0.25 + (Math.random() - 0.5) * 35,
          vy: -25 - Math.random() * 40,
          color: '#d9f7ff',
          size: 2.8,
          life: 0.38,
          maxLife: 0.38,
        });
      }
    }

    // Jump-jets (W / ArrowUp)
    const jumpHeld = keys.has('KeyW') || keys.has('ArrowUp');
    r.jetting = false;
    if (jumpHeld && r.energy > 1) {
      if (r.grounded) {
        r.vy = -stats.roverJump * 0.74;
        r.grounded = false;
        this.game.audio.playRoverJump();
      } else {
        r.vy -= 600 * dt;
      }
      r.jetting = true;
      r.energy = Math.max(0, r.energy - 6.5 * dt);
      if (Math.random() < 0.7) {
        this.particles.push({
          x: r.x - r.facing * 8 + (Math.random() - 0.5) * 16,
          y: r.y + 12,
          vx: (Math.random() - 0.5) * 40,
          vy: 120 + Math.random() * 80,
          color: Math.random() < 0.5 ? '#38e8ff' : '#ffb347',
          size: 3.5,
          life: 0.28,
          maxLife: 0.28,
        });
      }
    }

    this.game.audio.setThrust(r.jetting ? 0.65 : Math.abs(r.vx) > 35 ? 0.18 : 0);

    // Gravity
    const grav = 680 * this.biome.gravity;
    r.vy += grav * dt;

    // Integrate & clamp world edges
    r.x = clamp(r.x + r.vx * dt, 90, this.worldWidth - 90);
    r.y += r.vy * dt;

    // Terrain collision & slope alignment
    const groundY = this.getTerrainY(r.x) - 16;
    if (r.y >= groundY) {
      if (!r.grounded && r.vy > 180) {
        r.suspBounce = Math.min(6, r.vy * 0.015);
      }
      r.y = groundY;
      r.vy = 0;
      r.grounded = true;
      const slope = this.getTerrainSlope(r.x);
      r.angle = lerp(r.angle, slope, Math.min(1, dt * 12));
      r.wheelPhase += r.vx * dt * 0.095;
    } else {
      r.grounded = false;
      r.angle = lerp(r.angle, clamp(r.vy * 0.0005 * r.facing, -0.35, 0.35), Math.min(1, dt * 4));
    }
    r.suspBounce = lerp(r.suspBounce, 0, Math.min(1, dt * 9));

    // Storm-world periodic sky lightning
    if (this.biomeKey === 'STORM_WRECK') {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormTimer = 2.6 + Math.random() * 3.2;
        this.lightningFlash = 0.72;
        const bx = 0.18 + Math.random() * 0.64;
        this.lightningBolt = { xFrac: bx, seed: Math.random() * 100 };
      }
    }

    // 1b. Distinct Biome Hazards
    this._updateBiomeHazards(dt, stats);

    // Recharge when near the ASTRALIS-IV Lander Shuttle
    if (Math.abs(r.x - this.landerX) < 120 && r.energy < r.maxEnergy) {
      r.energy = Math.min(r.maxEnergy, r.energy + 38 * dt);
    }

    // 2. Plasma Core-Drill (Spacebar or Left Mouse Hold)
    const drillHeld = keys.has('Space') || mouse.down;
    this.drillActive = false;
    this.drillTarget = null;

    if (drillHeld && r.energy > 0.5) {
      let best = null;
      const bestD = 185 + (this.game.state.upgrades.laser - 1) * 28;
      const camLeft = this.camera.x - canvasW * 0.5;
      const camTop = this.camera.y - canvasH * 0.5;
      const mwx = camLeft + mouse.x;
      const mwy = camTop + mouse.y;

      for (const f of this.features) {
        if (f.depleted || (f.kind !== 'CRYSTAL' && f.kind !== 'ORE')) continue;
        const dRover = dist(r.x, r.y, f.x, f.y - 16);
        if (dRover > bestD) continue;
        const score = mouse.down ? dist(mwx, mwy, f.x, f.y - 18) * 0.5 + dRover * 0.5 : dRover;
        if (!best || score < best.score) {
          best = { f, score };
        }
      }

      if (best) {
        const f = best.f;
        this.drillActive = true;
        this.drillTarget = { x: f.x, y: f.y - 18 };
        r.facing = f.x >= r.x ? 1 : -1;
        r.energy = Math.max(0, r.energy - 2.6 * dt);
        this.game.audio.setBeam(true, 138);

        f.hp -= 32 * stats.beamPower * dt;
        // Dynamic incandescent sparks + crystal plasma bursts on drill impact
        const sparkBurst = Math.random() < 0.9 ? 2 : 1;
        for (let si = 0; si < sparkBurst; si++) {
          const awayDir = r.x <= f.x ? -1 : 1;
          const isHotSpark = Math.random() < 0.62;
          this.particles.push({
            x: f.x + (Math.random() - 0.5) * 14,
            y: f.y - 22 + (Math.random() - 0.5) * 16,
            vx: awayDir * (65 + Math.random() * 145) + (Math.random() - 0.5) * 75,
            vy: -75 - Math.random() * 155,
            gravity: isHotSpark ? 340 : 120,
            spark: isHotSpark,
            color: isHotSpark
              ? (Math.random() < 0.45 ? '#ffffff' : (Math.random() < 0.55 ? '#ffd66b' : '#38e8ff'))
              : (f.kind === 'CRYSTAL' ? this.biome.crystal : '#ffb347'),
            size: isHotSpark ? 2.4 + Math.random() * 1.4 : 3.4 + Math.random() * 1.6,
            life: isHotSpark ? 0.36 + Math.random() * 0.24 : 0.42,
            maxLife: 0.6,
          });
        }

        if (f.hp <= 0) {
          f.depleted = true;
          this.body.surfaceMinedIds.push(f.id);
          const amt = Math.max(1, Math.round(f.yieldAmt * stats.miningYieldMult * stats.roverYieldBonus));
          this.game.audio.playPickup();
          for (let i = 0; i < Math.min(5, amt); i++) {
            const share = i === 0 ? amt - Math.min(4, amt - 1) : 1;
            this.shards.push({
              x: f.x + (Math.random() - 0.5) * 16,
              y: f.y - 22,
              vx: (Math.random() - 0.5) * 120,
              vy: -130 - Math.random() * 90,
              type: f.resourceType,
              amount: share,
            });
          }
        }
      } else {
        this.game.audio.setBeam(false);
      }
    } else {
      this.game.audio.setBeam(false);
    }

    // 3. Auto-scan nearby Bio-specimens & detect interactive landmarks
    this.nearbyInteract = null;
    if (Math.abs(r.x - this.landerX) < 110) {
      this.nearbyInteract = { kind: 'LANDER', label: 'ASCEND TO ORBIT [E]' };
    }
    for (const f of this.features) {
      const d = Math.abs(r.x - f.x);
      if (f.kind === 'BIO' && !f.scanned && d < 95) {
        f.scanned = true;
        this.body.surfaceScannedIds.push(f.id);
        const bonus = Math.round(75 * stats.scanCreditMult);
        this.game.state.resources.credits += bonus;
        this.game.audio.playScanComplete();
        this.addFloatText(f.x, f.y - 42, `BIO-SPECIMEN CATALOGED (+${bonus} XENOLITHS)`, '#3ef5a3');
        this.game.logEvent(`Cataloged alien flora on ${this.body.name} (+${bonus} Xenoliths).`, 'DISCOVERY');
        this.game.addCodexEntry({
          id: `bio_${this.body.id}`,
          category: 'XENOBIOLOGY',
          title: `${this.body.name} Extremophile Flora`,
          system: this.system.name,
          text: `Resonant surface organisms adapted to ${this.biome.label.toLowerCase()} conditions. Sampled by Pathfinder-2 rover.`,
        });
      }
      if (f.interactive && !f.resolved && d < 105) {
        this.nearbyInteract = { kind: f.kind, feature: f, label: f.prompt || 'INTERACT [E]' };
      }
    }

    // 4. Collectible mineral shards
    const res = this.game.state.resources;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.vy += grav * 0.65 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const gy = this.getTerrainY(s.x) - 6;
      if (s.y > gy) {
        s.y = gy;
        s.vy *= -0.35;
        s.vx *= 0.7;
      }
      const d = dist(s.x, s.y, r.x, r.y);
      if (d < 165) {
        s.x += ((r.x - s.x) / Math.max(10, d)) * 280 * dt;
        s.y += ((r.y - s.y) / Math.max(10, d)) * 280 * dt;
      }
      if (d < 30) {
        const w = s.type === 'isotopes' ? 4 : s.type === 'crystals' ? 2 : 1;
        if (cargoUsed(res) + s.amount * w <= stats.maxCargo) {
          res[s.type] = (res[s.type] || 0) + s.amount;
          const col = s.type === 'isotopes' ? '#c485ff' : s.type === 'crystals' ? '#38e8ff' : '#ffb347';
          this.addFloatText(r.x, r.y - 36, `+${s.amount} ${s.type.toUpperCase()}`, col);
          this.game.audio.playPickup();
        } else {
          this.addFloatText(r.x, r.y - 36, 'CARGO FULL', '#ff6b6b');
        }
        this.shards.splice(i, 1);
      }
    }

    // 5. Particles & floating telemetry
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.gravity) p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }

    // 6. Atmospheric ambient drift
    for (const ap of this.atmoParticles) {
      ap.x += ap.vx * dt;
      ap.y += ap.vy * dt;
      if (ap.x < 0) ap.x += 1600;
      if (ap.x > 1600) ap.x -= 1600;
      if (ap.y < 0) ap.y += 800;
      if (ap.y > 800) ap.y -= 800;
    }

    // 7. Smooth camera
    this.camera.x = lerp(this.camera.x, clamp(r.x + r.facing * 85, canvasW * 0.45, this.worldWidth - canvasW * 0.45), Math.min(1, dt * 4.5));
    this.camera.y = lerp(this.camera.y, r.y - 68, Math.min(1, dt * 4.5));
  }

  _updateBiomeHazards(dt, stats) {
    const r = this.rover;
    for (const h of this.hazards) {
      const cycle = Math.sin(this.time * 1.45 + h.phase);
      const active = cycle > 0.35;
      const inHoriz = Math.abs(r.x - h.x) < h.width * 0.5 + 16;

      if (h.kind === 'CRYO_GEYSER') {
        if (active && Math.random() < 0.7) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * 18,
            y: h.y - 4,
            vx: (Math.random() - 0.5) * 26,
            vy: -175 - Math.random() * 110,
            color: Math.random() < 0.5 ? '#ffffff' : '#6ef0ff',
            size: 4.8,
            life: 0.72,
            maxLife: 0.72,
          });
        }
        if (active && inHoriz && r.y > h.y - 160) {
          r.vy -= 520 * dt;
          r.grounded = false;
          r.energy = Math.max(0, r.energy - 10 * stats.hazardMitigation * dt);
          this.activeHazardBanner = { text: 'CRYO-GEYSER ERUPTION · BATTERY CHILL', color: '#6ef0ff' };
          if (this.hazardWarnTimer <= 0) {
            this.hazardWarnTimer = 1.4;
            this.addFloatText(r.x, r.y - 42, 'CRYO-GEYSER CHILL!', '#6ef0ff');
          }
        }
      } else if (h.kind === 'MAGMA_VENT') {
        if (cycle > 0.05 && Math.random() < (active ? 0.85 : 0.3)) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * 20,
            y: h.y - 4,
            vx: (Math.random() - 0.5) * 45,
            vy: active ? -195 - Math.random() * 120 : -55 - Math.random() * 45,
            color: Math.random() < 0.45 ? '#ffd66b' : '#ff5e3a',
            size: active ? 5.2 : 3.2,
            life: 0.65,
            maxLife: 0.65,
          });
        }
        if (active && inHoriz && r.y > h.y - 155) {
          r.vy -= 320 * dt;
          r.energy = Math.max(0, r.energy - 16 * stats.hazardMitigation * dt);
          this.activeHazardBanner = { text: 'MAGMA VENT ERUPTION · THERMAL HAZARD!', color: '#ff5e3a' };
          if (this.hazardWarnTimer <= 0) {
            this.hazardWarnTimer = 1.25;
            this.addFloatText(r.x, r.y - 42, 'THERMAL HEAT HAZARD!', '#ff5e3a');
            this.game.audio.playAlert();
          }
        }
      } else if (h.kind === 'LAVA_POOL') {
        if (Math.random() < 0.3) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * h.width,
            y: h.y - 2,
            vx: (Math.random() - 0.5) * 16,
            vy: -35 - Math.random() * 45,
            color: Math.random() < 0.5 ? '#ff9a42' : '#ff4d4d',
            size: 3.4,
            life: 0.55,
            maxLife: 0.55,
          });
        }
        if (inHoriz && r.y > h.y - 34) {
          r.energy = Math.max(0, r.energy - 14 * stats.hazardMitigation * dt);
          this.activeHazardBanner = { text: 'MOLTEN LAVA FISSURE · JUMP [W] TO CLEAR!', color: '#ff7b47' };
          if (this.hazardWarnTimer <= 0) {
            this.hazardWarnTimer = 1.3;
            this.addFloatText(r.x, r.y - 42, 'HEAT OVERLOAD!', '#ff7b47');
          }
        }
      } else if (h.kind === 'EM_STORM') {
        const stormOn = cycle > -0.15;
        if (stormOn && Math.random() < 0.45) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * h.width,
            y: h.y - 10 - Math.random() * 140,
            vx: (Math.random() - 0.5) * 90,
            vy: (Math.random() - 0.5) * 90,
            color: Math.random() < 0.5 ? '#56c2ff' : '#ffe066',
            size: 2.6,
            life: 0.25,
            maxLife: 0.25,
          });
        }
        if (stormOn && inHoriz && r.y > h.y - 175) {
          r.energy = Math.max(0, r.energy - 13 * stats.hazardMitigation * dt);
          r.vx += (Math.sin(this.time * 38) * 90) * dt;
          this.activeHazardBanner = { text: 'EM STORM ZONE · SENSOR & DRIVE INTERFERENCE', color: '#ffe066' };
          if (this.hazardWarnTimer <= 0) {
            this.hazardWarnTimer = 1.4;
            this.addFloatText(r.x, r.y - 42, 'EM INTERFERENCE!', '#ffe066');
          }
        }
      } else if (h.kind === 'HARMONIC_SURGE') {
        if (active && inHoriz && r.y > h.y - 140) {
          // Harmonic low-G surge lifts rover effortlessly and gently charges capacitors
          r.vy -= 360 * dt;
          r.energy = Math.min(r.maxEnergy, r.energy + 6 * dt);
          this.activeHazardBanner = { text: 'HARMONIC RESONANCE SURGE · LOW-G LIFT', color: '#c896ff' };
        }
      } else if (h.kind === 'ACID_POOL') {
        if (Math.random() < 0.3) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * h.width,
            y: h.y - 3,
            vx: (Math.random() - 0.5) * 14,
            vy: -30 - Math.random() * 32,
            color: '#d7ff5e',
            size: 3.4,
            life: 0.5,
            maxLife: 0.5,
          });
        }
        if (inHoriz && r.y > h.y - 32) {
          r.energy = Math.max(0, r.energy - 12 * stats.hazardMitigation * dt);
          this.activeHazardBanner = { text: 'ACID MIRE HAZARD · JUMP [W] TO CLEAR!', color: '#d7ff5e' };
        }
      } else if (h.kind === 'DUST_DEVIL') {
        if (active && inHoriz && r.y > h.y - 130) {
          r.vx += Math.cos(this.time * 2 + h.phase) * 180 * dt;
          r.vy -= 260 * dt;
          this.activeHazardBanner = { text: 'SANDSTORM GUST · LATERAL WIND SHEAR', color: '#ffb36b' };
        }
      } else {
        // SPORE_VENT gentle updraft
        if (active && Math.random() < 0.45) {
          this.particles.push({
            x: h.x + (Math.random() - 0.5) * 14,
            y: h.y - 4,
            vx: (Math.random() - 0.5) * 18,
            vy: -130 - Math.random() * 90,
            color: this.biome.atmo,
            size: 4.5,
            life: 0.65,
            maxLife: 0.65,
          });
        }
        if (active && inHoriz && r.y > h.y - 115) {
          r.vy -= 420 * dt;
          r.grounded = false;
        }
      }
    }
  }

  tryInteract() {
    if (this.nearbyInteract) {
      if (this.nearbyInteract.kind === 'LANDER') {
        this.game.ascendToOrbit();
        return;
      }
      const f = this.nearbyInteract.feature;
      if (f && f.encounterId && !f.resolved) {
        f.resolved = true;
        this.body.surfaceScannedIds.push(f.id);
        this.game.openEncounter(f.encounterId, null);
        return;
      }
    }
    this.game.ascendToOrbit();
  }

  render(ctx, w, h) {
    const b = this.biome;

    // 1. Alien Sky Atmosphere Gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, b.skyTop);
    sky.addColorStop(0.55, b.skyMid);
    sky.addColorStop(1, b.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. High-altitude stars
    for (const s of this.skyStars) {
      const tw = 0.55 + 0.45 * Math.sin(this.time * 2 + s.phase);
      ctx.fillStyle = `rgba(230, 245, 255, ${0.75 * tw})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2b. Distinct Biome Sky Phenomena (Polar Auroras, Volcanic Glow, Floating Crystals, EM Lightning!)
    this._renderBiomeSkyExtras(ctx, w, h);

    // 3. Giant Ringed Planet & Parent Star on the Alien Horizon
    this._renderHorizonBodies(ctx, w, h);

    // 4. Three Parallax Mountain / Biome Silhouette Ridges
    this._renderParallaxRidge(ctx, w, h, 0.14, 0.54, 72, b.skyMid, 0.72, 1.3);
    this._renderParallaxRidge(ctx, w, h, 0.3, 0.62, 58, b.groundDeep, 0.85, 2.7);
    this._renderParallaxRidge(ctx, w, h, 0.52, 0.70, 44, b.groundMid, 0.92, 4.1);
    this._renderBiomeParallaxProps(ctx, w, h);

    // 5. World Space Camera Transform
    ctx.save();
    const camLeft = this.camera.x - w * 0.5;
    const camTop = this.camera.y - h * 0.52;
    ctx.translate(-camLeft, -camTop);

    // 6. Layered Procedural Terrain with Biome-Specific Surface Details
    this._renderTerrain(ctx, camLeft, camLeft + w, camTop + h);

    // 6b. Distinct Biome Hazards (Magma Vents, Lava Pools, Cryo-Geysers, EM Storm Zones, Harmonic Pylons)
    for (const hz of this.hazards) {
      if (hz.x < camLeft - 140 || hz.x > camLeft + w + 140) continue;
      this._renderBiomeHazard(ctx, hz);
    }

    // 7. Parked ASTRALIS-IV Lander Shuttle & Recall Beacon
    this._renderLander(ctx);

    // 8. Surface Features (Crystals, Ore, Bio-Flora, Monoliths, Cryo Cores, Thermal Taps, Energy Nodes, Salvage Beacons)
    for (const f of this.features) {
      if (f.depleted || f.x < camLeft - 140 || f.x > camLeft + w + 140) continue;
      this._renderFeature(ctx, f);
    }

    // 9. Collectible glowing mineral shards
    for (const s of this.shards) {
      const col = s.type === 'isotopes' ? '#c485ff' : s.type === 'crystals' ? '#38e8ff' : '#ffb347';
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Core-Drill Plasma Beam (multi-layer ion bloom + oscillating plasma helix + muzzle & impact flares)
    if (this.drillActive && this.drillTarget) {
      const sx = this.rover.x + this.rover.facing * 22;
      const sy = this.rover.y - 8;
      const tx = this.drillTarget.x;
      const ty = this.drillTarget.y;
      const dx = tx - sx;
      const dy = ty - sy;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const beamCol = this.biomeKey === 'VOLCANIC' ? '#ffb347' : '#38e8ff';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Wide outer ion halo
      ctx.strokeStyle = beamCol;
      ctx.lineWidth = 13 + Math.sin(this.time * 42) * 2.5;
      ctx.globalAlpha = 0.22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Mid plasma sheath
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 5.5 + Math.sin(this.time * 54) * 1.4;
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Oscillating energy helix wrapping the beam
      ctx.strokeStyle = '#a8f8ff';
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const env = Math.sin(t * Math.PI);
        const wave = Math.sin(t * 16 - this.time * 36) * 5.2 * env;
        const hx = sx + dx * t + nx * wave;
        const hy = sy + dy * t + ny * wave;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.stroke();

      // Razor white-hot laser core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.98;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Turret muzzle flare
      const mf = ctx.createRadialGradient(sx, sy, 1, sx, sy, 14);
      mf.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      mf.addColorStop(0.45, 'rgba(56, 232, 255, 0.65)');
      mf.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = mf;
      ctx.beginPath();
      ctx.arc(sx, sy, 14, 0, Math.PI * 2);
      ctx.fill();

      // Scorching impact starburst at drill point
      const impR = 26 + Math.sin(this.time * 38) * 5;
      const impG = ctx.createRadialGradient(tx, ty, 2, tx, ty, impR);
      impG.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      impG.addColorStop(0.32, 'rgba(255, 224, 130, 0.82)');
      impG.addColorStop(0.68, 'rgba(56, 232, 255, 0.42)');
      impG.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = impG;
      ctx.beginPath();
      ctx.arc(tx, ty, impR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // 11. Articulated 6-Wheel Survey Rover (PATHFINDER-2)
    this._renderRover(ctx);

    // 12. Particles (ballistic glowing spark streaks & plasma puffs) & Float Texts
    for (const p of this.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      if (p.spark) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, p.size * 0.72 * a);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.fillStyle = ft.color;
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Context prompt above rover if near landmark
    if (this.nearbyInteract) {
      ctx.fillStyle = 'rgba(6, 12, 26, 0.88)';
      const txt = this.nearbyInteract.label;
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillRect(this.rover.x - tw / 2, this.rover.y - 74, tw, 24);
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(this.rover.x - tw / 2, this.rover.y - 74, tw, 24);
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(txt, this.rover.x, this.rover.y - 58);
    }

    ctx.restore();

    // 13. Foreground Drifting Atmospheric Particles (Driving Rain / Snow / Ash / Spores / Crystal Shards)
    const pCol = this.biomeKey === 'VOLCANIC'
      ? '#ff9a42'
      : this.biomeKey === 'FROZEN'
        ? '#e3f7ff'
        : this.biomeKey === 'STORM_WRECK'
          ? '#8dd8ff'
          : b.crystal;
    for (const ap of this.atmoParticles) {
      const px = ((ap.x - this.camera.x * 0.25) % w + w) % w;
      const py = ap.y % h;
      ctx.globalAlpha = 0.28 + 0.35 * Math.sin(this.time * 2 + ap.phase);
      if (this.biomeKey === 'STORM_WRECK') {
        ctx.strokeStyle = pCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 10, py + 16);
        ctx.stroke();
      } else {
        ctx.fillStyle = pCol;
        ctx.beginPath();
        ctx.arc(px, py, ap.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 14. Active Biome Hazard Banner + On-Screen Directional Waypoint Arrow
    this._renderSurfaceOverlayHUD(ctx, w, h);
  }

  _renderBiomeSkyExtras(ctx, w, h) {
    if (this.biomeKey === 'FROZEN') {
      // Polar Aurora Borealis shimmering ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          const y = h * (0.14 + band * 0.06) + Math.sin(x * 0.0055 + this.time * 0.7 + band * 1.6) * 28;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = band === 0 ? 'rgba(62, 245, 163, 0.22)' : band === 1 ? 'rgba(56, 232, 255, 0.20)' : 'rgba(185, 128, 255, 0.14)';
        ctx.lineWidth = 26 - band * 4;
        ctx.stroke();
      }
      ctx.restore();
    } else if (this.biomeKey === 'VOLCANIC') {
      // Smoldering horizon magma-underlight glow
      const pulse = 0.22 + 0.08 * Math.sin(this.time * 2.6);
      const vg = ctx.createLinearGradient(0, h * 0.35, 0, h);
      vg.addColorStop(0, 'rgba(255, 70, 30, 0)');
      vg.addColorStop(1, `rgba(255, 95, 38, ${pulse})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, h * 0.35, w, h * 0.65);
    } else if (this.biomeKey === 'STORM_WRECK') {
      // Forked EM Lightning flashes in storm clouds
      if (this.lightningFlash > 0.05 && this.lightningBolt) {
        ctx.save();
        ctx.fillStyle = `rgba(140, 215, 255, ${this.lightningFlash * 0.16})`;
        ctx.fillRect(0, 0, w, h);

        let lx = this.lightningBolt.xFrac * w;
        let ly = 0;
        ctx.strokeStyle = `rgba(215, 245, 255, ${this.lightningFlash})`;
        ctx.shadowColor = '#56c2ff';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        for (let seg = 0; seg < 7; seg++) {
          lx += Math.sin(this.lightningBolt.seed + seg * 3.1) * 34;
          ly += h * 0.085;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _renderBiomeParallaxProps(ctx, w, h) {
    ctx.save();
    for (const prop of this.backdropProps) {
      const px = ((prop.x - this.camera.x * 0.35) % (w + 360) + (w + 360)) % (w + 360) - 180;
      const py = h * (0.56 + prop.yFrac * 0.25);

      if (this.biomeKey === 'CRYSTALLINE') {
        // Floating levitating harmonic crystal shards in mid-sky
        const bob = Math.sin(this.time * 1.4 + prop.phase) * 9;
        const sc = prop.scale * 22;
        ctx.save();
        ctx.translate(px, h * 0.3 + prop.yFrac * 110 + bob);
        ctx.fillStyle = 'rgba(185, 128, 255, 0.36)';
        ctx.strokeStyle = 'rgba(226, 212, 255, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -sc * 1.4);
        ctx.lineTo(sc * 0.55, 0);
        ctx.lineTo(0, sc * 1.2);
        ctx.lineTo(-sc * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (this.biomeKey === 'STORM_WRECK') {
        // Giant shattered cruiser hull ribs jutting from horizon
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(prop.tilt);
        ctx.strokeStyle = 'rgba(95, 120, 148, 0.52)';
        ctx.lineWidth = 5 * prop.scale;
        ctx.beginPath();
        ctx.arc(0, 20, 48 * prop.scale, Math.PI * 1.08, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
      } else if (this.biomeKey === 'BIOLUME') {
        // Giant glowing alien fungal arches
        ctx.save();
        ctx.translate(px, py + 24);
        ctx.strokeStyle = 'rgba(62, 245, 163, 0.26)';
        ctx.lineWidth = 8 * prop.scale;
        ctx.beginPath();
        ctx.arc(0, 0, 56 * prop.scale, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  _renderHorizonBodies(ctx, w, h) {
    const px = w * 0.72 - this.camera.x * 0.014;
    const py = h * 0.27;
    const pr = Math.min(w, h) * 0.175;
    const atmoRgb = hexToRgb(this.biome.atmo || '#38e8ff');
    const ringTilt = -0.27;

    const drawRingHalf = (side) => {
      const a0 = side === 'BACK' ? Math.PI : 0;
      const a1 = side === 'BACK' ? Math.PI * 2 : Math.PI;
      ctx.save();
      ctx.rotate(ringTilt);
      // Outer dust halo ring
      ctx.strokeStyle = rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, side === 'BACK' ? 0.18 : 0.28);
      ctx.lineWidth = pr * 0.16;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 2.38, pr * 0.46, 0, a0, a1);
      ctx.stroke();

      // Main luminous ice-crystal ring (separated by Cassini division)
      ctx.strokeStyle = rgbToCss(
        Math.min(255, atmoRgb.r + 65),
        Math.min(255, atmoRgb.g + 55),
        Math.min(255, atmoRgb.b + 45),
        side === 'BACK' ? 0.34 : 0.56,
      );
      ctx.lineWidth = pr * 0.22;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.92, pr * 0.37, 0, a0, a1);
      ctx.stroke();

      // Inner translucent crepe ring
      ctx.strokeStyle = rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, side === 'BACK' ? 0.20 : 0.36);
      ctx.lineWidth = pr * 0.11;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.48, pr * 0.29, 0, a0, a1);
      ctx.stroke();

      // Crisp specular highlight rim along front ring edge
      if (side === 'FRONT') {
        ctx.strokeStyle = 'rgba(255, 250, 238, 0.36)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, pr * 2.02, pr * 0.39, 0, 0.08, Math.PI - 0.08);
        ctx.stroke();
      } else {
        // Subtle planet umbra shadow cast across rear right ring
        ctx.strokeStyle = 'rgba(4, 8, 18, 0.55)';
        ctx.lineWidth = pr * 0.52;
        ctx.beginPath();
        ctx.ellipse(0, 0, pr * 1.92, pr * 0.37, 0, Math.PI * 1.56, Math.PI * 1.88);
        ctx.stroke();
      }
      ctx.restore();
    };

    ctx.save();
    ctx.translate(px, py);

    // Wide atmospheric corona behind giant horizon planet
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const aura = ctx.createRadialGradient(0, 0, pr * 0.85, 0, 0, pr * 1.55);
    aura.addColorStop(0, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.36));
    aura.addColorStop(0.55, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.12));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, pr * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Back half of multi-band planetary rings
    drawRingHalf('BACK');

    // Planet sphere with subtle atmospheric cloud bands & dramatic day/night crescent
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
    ctx.clip();

    const pg = ctx.createRadialGradient(-pr * 0.42, -pr * 0.25, pr * 0.08, 0, 0, pr * 1.15);
    pg.addColorStop(0, this.biome.palette[3] || '#e6f5ff');
    pg.addColorStop(0.45, this.biome.palette[2] || '#6b5eb8');
    pg.addColorStop(0.78, this.biome.palette[1] || '#2c2254');
    pg.addColorStop(1, 'rgba(5, 8, 18, 0.92)');
    ctx.fillStyle = pg;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(-pr, -pr, pr * 2, pr * 2);

    // Tilted gas-band striations
    ctx.save();
    ctx.rotate(ringTilt);
    ctx.globalAlpha = 0.16;
    for (let bi = -3; bi <= 3; bi++) {
      ctx.fillStyle = bi % 2 === 0 ? '#ffffff' : '#080e1f';
      ctx.fillRect(-pr * 1.2, bi * pr * 0.24, pr * 2.4, pr * 0.10);
    }
    ctx.restore();

    // Crisp dark nightside terminator gradient (star is to the left)
    const term = ctx.createLinearGradient(-pr * 0.65, -pr * 0.2, pr * 0.88, pr * 0.35);
    term.addColorStop(0, 'rgba(0,0,0,0)');
    term.addColorStop(0.55, 'rgba(5, 8, 18, 0.35)');
    term.addColorStop(1, 'rgba(3, 5, 14, 0.90)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = term;
    ctx.fillRect(-pr, -pr, pr * 2, pr * 2);

    // Sunlit atmospheric Fresnel crescent rim on left limb
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.78);
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, pr - 1.5, Math.PI * 0.65, Math.PI * 1.48);
    ctx.stroke();
    ctx.restore();

    // Front half of multi-band planetary rings
    drawRingHalf('FRONT');

    // Companion crescent moon hovering near outer ring tip
    const mx = -pr * 1.55;
    const my = pr * 0.48;
    const mr = pr * 0.14;
    ctx.save();
    ctx.translate(mx, my);
    const mg = ctx.createRadialGradient(-mr * 0.38, -mr * 0.2, mr * 0.1, 0, 0, mr);
    mg.addColorStop(0, '#eef7ff');
    mg.addColorStop(0.65, '#7c92ad');
    mg.addColorStop(1, 'rgba(8, 12, 24, 0.9)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Distant parent star sun glow + subtle anamorphic flare
    const sx = w * 0.20 - this.camera.x * 0.008;
    const sy = h * 0.21;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sunG = ctx.createRadialGradient(sx, sy, 6, sx, sy, 165);
    sunG.addColorStop(0, this.system.star.core);
    sunG.addColorStop(0.22, this.system.star.mid);
    sunG.addColorStop(0.55, rgbToCss(hexToRgb(this.system.star.glow || '#ff9d3b').r, hexToRgb(this.system.star.glow || '#ff9d3b').g, hexToRgb(this.system.star.glow || '#ff9d3b').b, 0.24));
    sunG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(sx, sy, 165, 0, Math.PI * 2);
    ctx.fill();

    // Subtle horizontal lens streak
    const streak = ctx.createLinearGradient(sx - 180, sy, sx + 180, sy);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.5, 'rgba(255, 244, 214, 0.34)');
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(sx - 180, sy - 2, 360, 4);
    ctx.restore();
  }

  _renderParallaxRidge(ctx, w, h, factor, baseFrac, amp, color, alpha, freq) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const step = this.biomeKey === 'CRYSTALLINE' || this.biomeKey === 'VOLCANIC' ? 32 : 24;
    for (let x = 0; x <= w + step; x += step) {
      const wx = x + this.camera.x * factor;
      let wave = Math.sin(wx * 0.0028 * freq + this.body.seed) * amp + Math.cos(wx * 0.0067 * freq) * (amp * 0.38);
      if (this.biomeKey === 'VOLCANIC') {
        wave = -Math.abs(wave) * 1.1; // Sharp volcanic cones!
      } else if (this.biomeKey === 'DESERT') {
        wave = Math.max(-amp * 0.45, Math.min(amp * 0.45, wave)); // Flat-topped mesas!
      }
      ctx.lineTo(x, h * baseFrac + wave);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _renderTerrain(ctx, minX, maxX, bottomY) {
    const startX = Math.max(0, Math.floor(minX / 16) * 16 - 16);
    const endX = Math.min(this.worldWidth, Math.ceil(maxX / 16) * 16 + 32);

    const g = ctx.createLinearGradient(0, 310, 0, bottomY + 120);
    g.addColorStop(0, this.biome.groundTop);
    g.addColorStop(0.28, this.biome.groundMid);
    g.addColorStop(1, this.biome.groundDeep);

    ctx.beginPath();
    ctx.moveTo(startX, bottomY + 140);
    for (let x = startX; x <= endX; x += 16) {
      ctx.lineTo(x, this.getTerrainY(x));
    }
    ctx.lineTo(endX, bottomY + 140);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // Biome-specific glowing crust & subsurface detail
    ctx.strokeStyle = this.biomeKey === 'FROZEN' ? '#e8fbff' : this.biomeKey === 'VOLCANIC' ? '#ff7b47' : this.biome.atmo;
    ctx.lineWidth = this.biomeKey === 'FROZEN' ? 3.5 : 2.5;
    ctx.globalAlpha = this.biomeKey === 'FROZEN' ? 0.85 : 0.65;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 16) {
      const y = this.getTerrainY(x);
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Sedimentary / Biome Strata bands
    ctx.strokeStyle = this.biomeKey === 'VOLCANIC'
      ? 'rgba(255, 110, 48, 0.22)'
      : this.biomeKey === 'FROZEN'
        ? 'rgba(210, 245, 255, 0.24)'
        : this.biomeKey === 'CRYSTALLINE'
          ? 'rgba(200, 150, 255, 0.22)'
          : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (const offset of [28, 66, 112]) {
      ctx.beginPath();
      for (let x = startX; x <= endX; x += 24) {
        const y = this.getTerrainY(x) + offset + Math.sin(x * 0.015) * 6;
        if (x === startX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Dramatic glowing magma fissures (Volcanic) & prismatic harmonic crystal ley-lines (Crystalline)
    if (this.biomeKey === 'VOLCANIC') {
      const pulse = 0.72 + 0.28 * Math.sin(this.time * 3.4);
      const firstFissure = Math.floor(startX / 210) * 210;
      ctx.save();
      ctx.lineCap = 'round';
      for (let fx = firstFissure; fx <= endX + 210; fx += 210) {
        const baseX = fx + Math.sin(fx * 0.037 + this.body.seed) * 52;
        if (baseX < startX - 60 || baseX > endX + 60) continue;
        const gy = this.getTerrainY(baseX);
        const branchDir = Math.sin(fx * 0.11) >= 0 ? 1 : -1;

        // Molten surface heat glow above crack
        const glow = ctx.createRadialGradient(baseX, gy + 10, 4, baseX, gy + 10, 56);
        glow.addColorStop(0, `rgba(255, 145, 42, ${0.42 * pulse})`);
        glow.addColorStop(0.55, `rgba(255, 68, 24, ${0.18 * pulse})`);
        glow.addColorStop(1, 'rgba(255, 50, 10, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(baseX, gy + 10, 56, 0, Math.PI * 2);
        ctx.fill();

        // Jagged glowing lava fissure path
        const drawCrack = (lw, col) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(baseX, gy + 1);
          ctx.lineTo(baseX + branchDir * 14, gy + 24);
          ctx.lineTo(baseX - branchDir * 10, gy + 54);
          ctx.lineTo(baseX + branchDir * 18, gy + 92);
          ctx.lineTo(baseX + branchDir * 6, gy + 135);
          ctx.moveTo(baseX + branchDir * 14, gy + 24);
          ctx.lineTo(baseX + branchDir * 38, gy + 44);
          ctx.stroke();
        };
        drawCrack(7, `rgba(255, 72, 24, ${0.45 * pulse})`);
        drawCrack(3.2, `rgba(255, 168, 52, ${0.88 * pulse})`);
        drawCrack(1.3, `rgba(255, 248, 196, ${0.95 * pulse})`);
      }
      ctx.restore();
    } else if (this.biomeKey === 'CRYSTALLINE') {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.8);
      const firstVein = Math.floor(startX / 240) * 240;
      ctx.save();
      ctx.lineCap = 'round';
      for (let vx = firstVein; vx <= endX + 240; vx += 240) {
        const baseX = vx + Math.cos(vx * 0.043 + this.body.seed) * 58;
        if (baseX < startX - 60 || baseX > endX + 60) continue;
        const gy = this.getTerrainY(baseX);
        const dir = Math.cos(vx * 0.09) >= 0 ? 1 : -1;

        const glow = ctx.createRadialGradient(baseX, gy + 18, 4, baseX, gy + 18, 52);
        glow.addColorStop(0, `rgba(196, 133, 255, ${0.34 * pulse})`);
        glow.addColorStop(0.55, `rgba(56, 232, 255, ${0.14 * pulse})`);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(baseX, gy + 18, 52, 0, Math.PI * 2);
        ctx.fill();

        const drawVein = (lw, col) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(baseX, gy + 2);
          ctx.lineTo(baseX + dir * 22, gy + 28);
          ctx.lineTo(baseX - dir * 8, gy + 66);
          ctx.lineTo(baseX + dir * 28, gy + 108);
          ctx.stroke();
        };
        drawVein(5.5, `rgba(185, 128, 255, ${0.38 * pulse})`);
        drawVein(2.0, `rgba(126, 245, 255, ${0.85 * pulse})`);
      }
      ctx.restore();
    }
  }

  _renderBiomeHazard(ctx, h) {
    const cycle = Math.sin(this.time * 1.45 + h.phase);
    const active = cycle > 0.35;
    ctx.save();
    ctx.translate(h.x, h.y);

    if (h.kind === 'CRYO_GEYSER') {
      // Frosted glacial fissure cone + pressurized cyan-white column
      ctx.fillStyle = '#33638a';
      ctx.strokeStyle = '#9beeff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-22, 4);
      ctx.lineTo(-10, -14);
      ctx.lineTo(10, -14);
      ctx.lineTo(22, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (active) {
        const colG = ctx.createLinearGradient(0, -165, 0, -10);
        colG.addColorStop(0, 'rgba(110, 240, 255, 0)');
        colG.addColorStop(0.5, 'rgba(180, 248, 255, 0.42)');
        colG.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
        ctx.fillStyle = colG;
        ctx.fillRect(-13, -165, 26, 155);
      }
    } else if (h.kind === 'MAGMA_VENT') {
      // Scorched volcanic basalt vent + erupting magma jet
      ctx.fillStyle = '#2b1312';
      ctx.strokeStyle = '#ff6d3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, 6);
      ctx.lineTo(-13, -16);
      ctx.lineTo(13, -16);
      ctx.lineTo(26, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing magma core
      ctx.fillStyle = active ? '#ffd66b' : '#ff5e3a';
      ctx.fillRect(-10, -15, 20, 6);

      if (active) {
        const mg = ctx.createLinearGradient(0, -165, 0, -12);
        mg.addColorStop(0, 'rgba(255, 94, 58, 0)');
        mg.addColorStop(0.55, 'rgba(255, 130, 50, 0.55)');
        mg.addColorStop(1, 'rgba(255, 230, 120, 0.85)');
        ctx.fillStyle = mg;
        ctx.fillRect(-14, -165, 28, 153);
      }
    } else if (h.kind === 'LAVA_POOL') {
      const lg = ctx.createLinearGradient(-h.width / 2, 0, h.width / 2, 0);
      lg.addColorStop(0, 'rgba(255, 70, 30, 0.1)');
      lg.addColorStop(0.5, 'rgba(255, 185, 65, 0.95)');
      lg.addColorStop(1, 'rgba(255, 70, 30, 0.1)');
      ctx.fillStyle = lg;
      ctx.fillRect(-h.width / 2, -6, h.width, 12);

      const glow = ctx.createRadialGradient(0, -4, 6, 0, -4, h.width * 0.72);
      glow.addColorStop(0, 'rgba(255, 110, 40, 0.45)');
      glow.addColorStop(1, 'rgba(255, 70, 30, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -4, h.width * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.kind === 'EM_STORM') {
      const stormOn = cycle > -0.15;
      const eg = ctx.createLinearGradient(0, -185, 0, 0);
      eg.addColorStop(0, 'rgba(86, 194, 255, 0)');
      eg.addColorStop(0.5, stormOn ? 'rgba(86, 194, 255, 0.24)' : 'rgba(86, 194, 255, 0.08)');
      eg.addColorStop(1, stormOn ? 'rgba(255, 224, 102, 0.32)' : 'rgba(86, 194, 255, 0.1)');
      ctx.fillStyle = eg;
      ctx.fillRect(-h.width / 2, -185, h.width, 188);

      if (stormOn) {
        // Live crackling zigzag EM lightning arc inside zone
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let ax = Math.sin(this.time * 18 + h.phase) * 16;
        ctx.moveTo(ax, -175);
        for (let s = 1; s <= 5; s++) {
          ax = Math.sin(this.time * 28 + s * 4.1 + h.phase) * (h.width * 0.32);
          ctx.lineTo(ax, -175 + s * 34);
        }
        ctx.stroke();
      }
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = stormOn ? '#ffe066' : 'rgba(140, 210, 255, 0.65)';
      ctx.fillText('EM STORM ZONE', 0, -188);
    } else if (h.kind === 'HARMONIC_SURGE') {
      // Resonant crystalline uplift pad
      ctx.strokeStyle = '#c896ff';
      ctx.lineWidth = 2;
      const rPulse = ((this.time * 48 + h.phase * 20) % 54) + 10;
      ctx.globalAlpha = 1 - rPulse / 64;
      ctx.beginPath();
      ctx.ellipse(0, -6, rPulse, rPulse * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#c896ff';
      ctx.fillRect(-16, -6, 32, 6);
    } else if (h.kind === 'ACID_POOL') {
      ctx.fillStyle = 'rgba(205, 255, 70, 0.82)';
      ctx.fillRect(-h.width / 2, -5, h.width, 10);
    }
    ctx.restore();
  }

  _renderLander(ctx) {
    const lx = this.landerX;
    const ly = this.getTerrainY(lx);
    ctx.save();
    ctx.translate(lx, ly);

    const beamG = ctx.createLinearGradient(0, -180, 0, 0);
    beamG.addColorStop(0, 'rgba(56, 232, 255, 0)');
    beamG.addColorStop(1, 'rgba(56, 232, 255, 0.24)');
    ctx.fillStyle = beamG;
    ctx.fillRect(-18, -180, 36, 180);

    ctx.strokeStyle = '#89b8d9';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-26, -18);
    ctx.lineTo(-42, 0);
    ctx.moveTo(26, -18);
    ctx.lineTo(42, 0);
    ctx.moveTo(-48, 0);
    ctx.lineTo(-34, 0);
    ctx.moveTo(34, 0);
    ctx.lineTo(48, 0);
    ctx.stroke();

    ctx.fillStyle = '#d6e7f7';
    ctx.strokeStyle = '#6ec8f0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(34, -28);
    ctx.lineTo(42, -16);
    ctx.lineTo(-42, -16);
    ctx.lineTo(-34, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.ellipse(0, -35, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3ef5a3';
    ctx.fillRect(-12, -22, 24, 5);

    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38e8ff';
    ctx.fillText('ASTRALIS-IV LANDER · RECHARGE PAD', 0, -64);
    ctx.restore();
  }

  _renderFeature(ctx, f) {
    ctx.save();
    ctx.translate(f.x, f.y);

    if (f.kind === 'CRYSTAL') {
      const col = f.resourceType === 'isotopes' ? '#c485ff' : this.biome.crystal;
      const sc = f.scale || 1;
      const g = ctx.createRadialGradient(0, -24 * sc, 4, 0, -24 * sc, 48 * sc);
      g.addColorStop(0, rgbToCss(hexToRgb(col).r, hexToRgb(col).g, hexToRgb(col).b, 0.45));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -24 * sc, 54 * sc, 0, Math.PI * 2);
      ctx.fill();

      for (const [ox, h, w] of [[-15, 38, 10], [-4, 58, 14], [10, 44, 11], [21, 28, 8]]) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ox * sc - w * 0.5 * sc, 2);
        ctx.lineTo(ox * sc - w * 0.18 * sc, -h * 0.65 * sc);
        ctx.lineTo(ox * sc, -h * sc);
        ctx.lineTo(ox * sc + w * 0.25 * sc, -h * 0.58 * sc);
        ctx.lineTo(ox * sc + w * 0.5 * sc, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Internal crystalline facet specular ridge
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox * sc, -h * sc);
        ctx.lineTo(ox * sc - w * 0.08 * sc, 0);
        ctx.stroke();
      }
    } else if (f.kind === 'ORE') {
      const sc = f.scale || 1;
      ctx.fillStyle = '#524942';
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-22 * sc, 2);
      ctx.lineTo(-16 * sc, -20 * sc);
      ctx.lineTo(4 * sc, -26 * sc);
      ctx.lineTo(20 * sc, -14 * sc);
      ctx.lineTo(24 * sc, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-8 * sc, -14 * sc, 7 * sc, 4 * sc);
      ctx.fillRect(5 * sc, -11 * sc, 6 * sc, 4 * sc);
    } else if (f.kind === 'BIO') {
      const sway = Math.sin(this.time * 2.1 + f.x) * 6;
      const floraCol = this.biomeKey === 'FROZEN' ? '#8ef5ff' : this.biomeKey === 'VOLCANIC' ? '#ff8b42' : this.biomeKey === 'CRYSTALLINE' ? '#d4a6ff' : '#3ef5a3';
      ctx.strokeStyle = floraCol;
      ctx.lineWidth = 2.6;
      for (const ox of [-9, 0, 9]) {
        ctx.beginPath();
        ctx.moveTo(ox, 2);
        ctx.quadraticCurveTo(ox + sway * 0.5, -18, ox + sway, -32 - Math.abs(ox));
        ctx.stroke();
        ctx.fillStyle = f.scanned ? '#38e8ff' : '#e6fff5';
        ctx.beginPath();
        ctx.arc(ox + sway, -32 - Math.abs(ox), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.kind === 'MONOLITH') {
      const accent = f.resolved ? '#3ef5a3' : (this.biomeKey === 'VOLCANIC' ? '#ff9d47' : '#c485ff');
      const secCol = f.resolved ? '#7ef9ff' : '#38e8ff';
      this._renderPoiBeacon(ctx, f, accent, 168);

      // Glowing harmonic ground energy cracks radiating from plinth
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(this.time * 3.2);
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 18, 2);
        ctx.lineTo(dir * 42, 7);
        ctx.lineTo(dir * 68, 3);
        ctx.stroke();
      }
      ctx.restore();

      // Dual counter-rotating holographic harmonic rings orbiting the monolith
      ctx.save();
      ctx.translate(0, -76);
      ctx.strokeStyle = secCol;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 54, 15, Math.sin(this.time * 0.9) * 0.24 - 0.18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 12, Math.cos(this.time * 1.1) * 0.26 + 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Stepped carved obsidian-crystal plinth & main obelisk shaft
      ctx.fillStyle = '#151226';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-30, -8, 60, 12);
      ctx.strokeRect(-30, -8, 60, 12);

      const obGrad = ctx.createLinearGradient(-22, -116, 22, 4);
      obGrad.addColorStop(0, '#271e47');
      obGrad.addColorStop(0.5, '#141026');
      obGrad.addColorStop(1, '#0c0a18');
      ctx.fillStyle = obGrad;
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.lineTo(-15, -112);
      ctx.lineTo(15, -112);
      ctx.lineTo(22, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central harmonic energy conduit & glowing ancient glyphs
      ctx.strokeStyle = secCol;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(0, -106);
      ctx.lineTo(0, -14);
      ctx.stroke();

      ctx.fillStyle = secCol;
      for (let i = 0; i < 5; i++) {
        ctx.globalAlpha = 0.45 + 0.55 * Math.sin(this.time * 3.6 - i * 0.75);
        const gw = i % 2 === 0 ? 14 : 9;
        ctx.fillRect(-gw * 0.5, -98 + i * 18, gw, 4.5);
      }
      ctx.globalAlpha = 1;

      // Floating levitating glowing capstone pyramid hovering above the monolith
      const hover = Math.sin(this.time * 2.6) * 5;
      ctx.save();
      ctx.translate(0, -124 + hover);
      ctx.fillStyle = '#20183d';
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(14, 0);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = secCol;
      ctx.beginPath();
      ctx.arc(0, -9, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    } else if (f.kind === 'CRYO_CORE') {
      // Sub-Glacial Cryo Core Containment Spire
      this._renderPoiBeacon(ctx, f, '#6ef0ff', 112);
      ctx.fillStyle = '#12314d';
      ctx.strokeStyle = f.resolved ? '#3ef5a3' : '#6ef0ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-24, 4);
      ctx.lineTo(-16, -72);
      ctx.lineTo(0, -96);
      ctx.lineTo(16, -72);
      ctx.lineTo(24, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing cryogenic core tube
      ctx.fillStyle = '#b5f8ff';
      ctx.fillRect(-7, -64, 14, 44);
      ctx.strokeStyle = '#6ef0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -42, 26, 8, Math.sin(this.time * 1.4) * 0.15, 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.kind === 'THERMAL_TAP') {
      // Geothermal Magma Tap Siphon Tower
      this._renderPoiBeacon(ctx, f, '#ff7b47', 116);
      ctx.fillStyle = '#2b1918';
      ctx.strokeStyle = f.resolved ? '#3ef5a3' : '#ff7b47';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-26, 4);
      ctx.lineTo(-18, -32);
      ctx.lineTo(-9, -86);
      ctx.lineTo(9, -86);
      ctx.lineTo(18, -32);
      ctx.lineTo(26, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Incandescent siphon core
      ctx.fillStyle = '#ffd66b';
      ctx.beginPath();
      ctx.arc(0, -56, 9 + Math.sin(this.time * 5) * 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'ENERGY_NODE') {
      // Floating Crystalline Harmonic Energy Node
      this._renderPoiBeacon(ctx, f, '#c896ff', 108);
      // Carved ruin pedestal
      ctx.fillStyle = '#241842';
      ctx.strokeStyle = '#c896ff';
      ctx.lineWidth = 2;
      ctx.fillRect(-20, -14, 40, 16);
      ctx.strokeRect(-20, -14, 40, 16);

      // Levitating spinning octahedron
      const bob = Math.sin(this.time * 2.8) * 7;
      ctx.save();
      ctx.translate(0, -58 + bob);
      ctx.fillStyle = f.resolved ? '#3ef5a3' : '#e2c4ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(16, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'SALVAGE_BEACON') {
      // Crashed Cruiser Salvage Wreckage Module
      this._renderPoiBeacon(ctx, f, '#56c2ff', 98);
      ctx.fillStyle = '#2a3647';
      ctx.strokeStyle = f.resolved ? '#3ef5a3' : '#56c2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-36, 4);
      ctx.lineTo(-26, -34);
      ctx.lineTo(18, -42);
      ctx.lineTo(36, -12);
      ctx.lineTo(32, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Emergency amber strobe mast
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(8, -40);
      ctx.lineTo(14, -72);
      ctx.stroke();
      if (!f.resolved && Math.sin(this.time * 6) > 0) {
        ctx.fillStyle = '#ffb347';
        ctx.shadowColor = '#ffb347';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(14, -72, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    } else if (f.kind === 'BEACON') {
      this._renderPoiBeacon(ctx, f, '#ffb347', 74);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, 2);
      ctx.lineTo(-10, -24);
      ctx.lineTo(14, -18);
      ctx.lineTo(18, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(6, -54);
      ctx.stroke();
      if (!f.resolved && Math.sin(this.time * 5) > 0) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(6, -54, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (f.maxHp && f.hp < f.maxHp) {
      ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
      ctx.fillRect(-20, -64, 40, 5);
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(-20, -64, 40 * clamp(f.hp / f.maxHp, 0, 1), 5);
    }

    ctx.restore();
  }

  _renderPoiBeacon(ctx, f, color, labelY) {
    const rgb = hexToRgb(color);
    const g = ctx.createRadialGradient(0, -48, 8, 0, -48, 90);
    g.addColorStop(0, rgbToCss(rgb.r, rgb.g, rgb.b, f.resolved ? 0.16 : 0.42));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -48, 90, 0, Math.PI * 2);
    ctx.fill();

    if (!f.resolved) {
      const colG = ctx.createLinearGradient(0, -200, 0, 0);
      colG.addColorStop(0, rgbToCss(rgb.r, rgb.g, rgb.b, 0));
      colG.addColorStop(1, rgbToCss(rgb.r, rgb.g, rgb.b, 0.18));
      ctx.fillStyle = colG;
      ctx.fillRect(-10, -200, 20, 200);
    }

    ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.resolved ? '#3ef5a3' : color;
    ctx.fillText(f.resolved ? `${f.label || f.kind} · COMPLETE` : (f.label || f.kind), 0, -labelY);
  }

  _renderSurfaceOverlayHUD(ctx, w, h) {
    // 1. Active Hazard Banner (centered cleanly under top HUD bar)
    if (this.activeHazardBanner) {
      const txt = `⚠ ${this.activeHazardBanner.text}`;
      ctx.save();
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(txt).width + 26;
      const bx = (w - tw) * 0.5;
      const by = 78;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.88)';
      ctx.strokeStyle = this.activeHazardBanner.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, tw, 26, 6) : ctx.rect(bx, by, tw, 26);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.activeHazardBanner.color;
      ctx.textAlign = 'center';
      ctx.fillText(txt, w * 0.5, by + 16.5);
      ctx.restore();
    }

    // 2. On-Screen Directional Waypoint Arrow toward active surface POI (or Lander)
    const obj = this.game.getActiveObjective ? this.game.getActiveObjective() : null;
    if (!obj || obj.surfaceTargetX === undefined) return;
    const dx = obj.surfaceTargetX - this.rover.x;
    if (Math.abs(dx) < 130) return;

    const dir = dx >= 0 ? 1 : -1;
    const color = obj.accent || '#c485ff';
    const label = `${obj.surfaceTargetLabel || 'WAYPOINT'} · ${Math.round(Math.abs(dx))}m`;
    const ex = dir > 0 ? w - 42 : 42;
    const ey = h * 0.44;

    ctx.save();
    ctx.translate(ex, ey);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(dir * 14, 0);
    ctx.lineTo(-dir * 7, -9);
    ctx.lineTo(-dir * 3, 0);
    ctx.lineTo(-dir * 7, 9);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(label).width + 16;
    const lx = dir > 0 ? -tw - 14 : 14;
    ctx.fillStyle = 'rgba(6, 12, 26, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(lx, -10, tw, 20, 4) : ctx.rect(lx, -10, tw, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + 8, 3.5);
    ctx.restore();
  }

  _renderRover(ctx) {
    const r = this.rover;
    ctx.save();
    ctx.translate(r.x, r.y + r.suspBounce);
    ctx.rotate(r.angle);

    // Forward Volumetric Spotlight Cone
    const lg = ctx.createRadialGradient(r.facing * 26, -8, 4, r.facing * 125, 0, 145);
    lg.addColorStop(0, 'rgba(56, 232, 255, 0.32)');
    lg.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(r.facing * 24, -10);
    ctx.lineTo(r.facing * 185, -42);
    ctx.lineTo(r.facing * 185, 32);
    ctx.closePath();
    ctx.fill();

    // Articulated Chassis (PATHFINDER-2)
    ctx.fillStyle = '#e2edf8';
    ctx.strokeStyle = '#53b8e8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-26, 2);
    ctx.lineTo(-24, -12);
    ctx.lineTo(-6, -15);
    ctx.lineTo(14, -15);
    ctx.lineTo(27, -5);
    ctx.lineTo(27, 4);
    ctx.lineTo(-26, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-20, -5, 22, 4);

    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.moveTo(r.facing > 0 ? 6 : -6, -13);
    ctx.lineTo(r.facing > 0 ? 22 : -22, -6);
    ctx.lineTo(r.facing > 0 ? 6 : -6, -4);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -15);
    ctx.lineTo(-10, -29);
    ctx.stroke();
    ctx.fillStyle = '#3ef5a3';
    ctx.beginPath();
    ctx.arc(-10, -31, 3.2, 0, Math.PI * 2);
    ctx.fill();

    const wheelXs = [-20, 0, 20];
    for (let i = 0; i < wheelXs.length; i++) {
      const wx = wheelXs[i];
      const wy = 9 + Math.sin(r.wheelPhase + i) * 0.8;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wx, 2);
      ctx.lineTo(wx, wy);
      ctx.stroke();

      ctx.fillStyle = '#182230';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(wx, wy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(r.wheelPhase);
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4.5, 0);
      ctx.lineTo(4.5, 0);
      ctx.moveTo(0, -4.5);
      ctx.lineTo(0, 4.5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}
