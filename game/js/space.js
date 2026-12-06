// Orbital space flight physics, autopilot navigation, quantum scanning, laser mining, fuel skimming, and hazards.

import { clamp, dist, angleDiff, wrapAngle, lerp } from './rng.js';
import { getComputedStats, cargoUsed } from './upgrades.js';

export class SpaceController {
  constructor(game) {
    this.game = game;
    this.ship = {
      x: 280,
      y: -260,
      vx: 0,
      vy: 0,
      angle: -0.65,
      thrust: 0,
      roll: 0,
      pitch: 0,
      yawRate: 0,
      speed: 0,
      heat: 0,
    };
    this.camera = {
      x: 280,
      y: -260,
      zoom: 0.92,
      targetZoom: 0.92,
    };
    this.selectedBodyId = null;
    this.scanningBodyId = null;
    this.miningTarget = null;
    this.beamActive = false;
    this.beamTargetPos = null;
    this.beamKind = 'MINE';
    this.autopilot = null;
    this.particles = [];
    this.pickups = [];
    this.floatTexts = [];
    this.scanPulses = [];
    this.cockpitProjectedBodies = [];
    this.scanPulseEnergy = 0;
    this.scanPingTimer = 0;
    this.idlePingCooldown = 0;
    this.manualScanHold = false;
    this.solarFlare = { active: false, phase: 'IDLE', timer: 14, radius: 0, hit: false };
    this.damageCooldown = 0;
    this.coronaSkimming = false;
    this.coronaIntensity = 0;
    this.scannerOvercharge = 0;
    this.thermalWarning = false;
    this.thermalAlertTimer = 0;
    this.thermalDamageTimer = 0;
    this.coronaFloatTimer = 0;
    this.slingshot = {
      active: false,
      bodyId: null,
      body: null,
      boostTimer: 0,
      calloutTimer: 0,
      calloutText: '',
      intensity: 0,
      arcPoints: [],
      periapsis: null,
      cooldowns: new Map(),
      approachState: new Map(),
    };
  }

  enterSystem(system, spawnNearBody = true) {
    this.particles = [];
    this.pickups = [];
    this.floatTexts = [];
    this.scanPulses = [];
    this.autopilot = null;
    this.beamActive = false;
    this.miningTarget = null;
    this.scanningBodyId = null;
    this.manualScanHold = false;
    this.solarFlare = { active: false, phase: 'IDLE', timer: 15, radius: 0, hit: false };
    this.ship.roll = 0;
    this.ship.pitch = 0;
    this.ship.yawRate = 0;
    this.ship.speed = 0;
    this.ship.heat = 0;
    this.coronaSkimming = false;
    this.coronaIntensity = 0;
    this.scannerOvercharge = 0;
    this.thermalWarning = false;
    this.thermalAlertTimer = 0;
    this.thermalDamageTimer = 0;
    this.coronaFloatTimer = 0;
    this.slingshot = {
      active: false,
      bodyId: null,
      body: null,
      boostTimer: 0,
      calloutTimer: 0,
      calloutText: '',
      intensity: 0,
      arcPoints: [],
      periapsis: null,
      cooldowns: new Map(),
      approachState: new Map(),
    };

    const first = system.bodies[0];
    const relays = (this.game.state && this.game.state.relaysDecoded) || [];
    const mainTarget = (relays.length >= 5 && system.bodies.find((b) => b.kind === 'GATE'))
      || system.bodies.find((b) => b.kind === 'RELAY' && !relays.includes(b.relayIndex))
      || system.bodies.find((b) => !this.game.isBodyComplete || !this.game.isBodyComplete(b))
      || first;
    if (spawnNearBody && first) {
      // Position ASTRALIS-IV gracefully right near the first planet so the player sees ship + planet + star immediately!
      this.ship.x = first.x - 135;
      this.ship.y = first.y + 85;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.angle = Math.atan2(first.y - this.ship.y, first.x - this.ship.x);
      this.selectedBodyId = mainTarget ? mainTarget.id : first.id;
    } else {
      this.ship.x = -320;
      this.ship.y = 260;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.angle = -0.5;
      this.selectedBodyId = mainTarget ? mainTarget.id : (system.bodies[0]?.id || null);
    }
    this.camera.x = this.ship.x + 30;
    this.camera.y = this.ship.y - 15;
  }

  getEdgeDistance(body) {
    if (!body) return Infinity;
    return Math.max(0, dist(this.ship.x, this.ship.y, body.x, body.y) - body.radius);
  }

  getCoronaZone(star = this.game.currentSystem?.star) {
    const r = star ? star.radius : 92;
    return {
      innerR: r + 48,
      outerR: Math.round(r * 2.52),
    };
  }

  getGravityWellRadius(body) {
    if (!body || (body.kind !== 'PLANET' && body.kind !== 'GAS_GIANT')) return 0;
    return body.radius * (body.kind === 'GAS_GIANT' ? 3.35 : 2.95) + 56;
  }

  getScanRange() {
    const base = getComputedStats(this.game.state.upgrades).scanRange;
    return this.scannerOvercharge > 0 ? Math.round(base * 1.25) : base;
  }

  getInteractRange() {
    // Always at least scanRange so any newly scanned & unlocked planet is immediately landable on pressing E
    return Math.max(240, this.getScanRange());
  }

  isInScanRange(body) {
    return Boolean(body && this.getEdgeDistance(body) <= this.getScanRange());
  }

  isInInteractRange(body) {
    return Boolean(body && this.getEdgeDistance(body) <= this.getInteractRange());
  }

  canLandOn(body) {
    return Boolean(body && body.landable && body.scanned && this.isInInteractRange(body));
  }

  emitRadarPulse(x, y, maxR, color = '#38e8ff') {
    this.scanPulseEnergy = 1.0;
    this.scanPulses.push({
      x,
      y,
      r: 14,
      maxR,
      color,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  addFloatText(x, y, text, color = '#38e8ff') {
    this.floatTexts.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
  }

  spawnParticles(x, y, count, color, speed = 85, size = 3, life = 0.55) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        color,
        size: size * (0.6 + Math.random() * 0.7),
        life: life * (0.6 + Math.random() * 0.5),
        maxLife: life,
      });
    }
  }

  cycleTarget() {
    const bodies = this.game.currentSystem.bodies;
    if (!bodies.length) return;
    const idx = bodies.findIndex((b) => b.id === this.selectedBodyId);
    const next = bodies[(idx + 1) % bodies.length];
    this.selectedBodyId = next.id;
    this.game.audio.playClick();
  }

  getSelectedBody() {
    return this.game.currentSystem.bodies.find((b) => b.id === this.selectedBodyId) || null;
  }

  screenToWorld(sx, sy, canvasW, canvasH) {
    return {
      x: (sx - canvasW * 0.5) / this.camera.zoom + this.camera.x,
      y: (sy - canvasH * 0.5) / this.camera.zoom + this.camera.y,
    };
  }

  handleClick(wx, wy, isRightClick = false) {
    const sys = this.game.currentSystem;
    // Check if clicked a celestial body
    for (const b of sys.bodies) {
      const hitR = Math.max(b.radius + 18, 34);
      if (dist(wx, wy, b.x, b.y) <= hitR) {
        const already = this.selectedBodyId === b.id;
        this.selectedBodyId = b.id;
        this.game.audio.playClick();
        if (already || isRightClick) {
          this.autopilot = { x: b.x, y: b.y, bodyId: b.id, stopDist: b.radius + 78 };
          this.addFloatText(b.x, b.y - b.radius - 16, `AUTOPILOT: ${b.name.toUpperCase()}`, '#38e8ff');
        }
        return;
      }
    }

    // Check if clicked an asteroid
    for (const ast of sys.asteroids) {
      if (ast.depleted) continue;
      if (dist(wx, wy, ast.x, ast.y) <= ast.radius + 16) {
        this.autopilot = { x: ast.x, y: ast.y, stopDist: 105 };
        this.game.audio.playClick();
        return;
      }
    }

    // Otherwise set direct navigation waypoint
    this.autopilot = { x: wx, y: wy, stopDist: 32 };
    this.game.audio.playClick();
  }

  handleCockpitClick(sx, sy, isRightClick = false) {
    if (!this.cockpitProjectedBodies || !this.cockpitProjectedBodies.length) return;
    let best = null;
    let bestD = Infinity;
    for (const item of this.cockpitProjectedBodies) {
      const hitR = Math.max(item.r + 18, 34);
      const d = dist(sx, sy, item.sx, item.sy);
      if (d <= hitR && d < bestD) {
        bestD = d;
        best = item.body;
      }
    }
    if (best) {
      const already = this.selectedBodyId === best.id;
      this.selectedBodyId = best.id;
      this.game.audio.playClick();
      if (already || isRightClick) {
        this.autopilot = { x: best.x, y: best.y, bodyId: best.id, stopDist: best.radius + 78 };
        this.addFloatText(best.x, best.y - best.radius - 16, `AUTOPILOT: ${best.name.toUpperCase()}`, '#38e8ff');
      }
    }
  }

  adjustZoom(delta) {
    this.camera.targetZoom = clamp(this.camera.targetZoom * (delta > 0 ? 0.88 : 1.14), 0.42, 1.75);
  }

  update(dt, keys, mouse) {
    const sys = this.game.currentSystem;
    const stats = getComputedStats(this.game.state.upgrades);
    const res = this.game.state.resources;
    const interactive = this.game.mode === 'SPACE';
    const isCockpit = this.game.viewMode === 'COCKPIT';

    // 1. Update slow graceful orbital motion for planets, moons, and comets
    for (const b of sys.bodies) {
      b.angle += b.orbitSpeed * dt;
      b.x = Math.cos(b.angle) * b.orbitRadius;
      b.y = Math.sin(b.angle) * b.orbitRadius;
      if (b.moons && b.moons.length) {
        for (const m of b.moons) {
          m.angle += m.orbitSpeed * dt;
          m.x = b.x + Math.cos(m.angle) * m.orbitRadius;
          m.y = b.y + Math.sin(m.angle) * m.orbitRadius;
        }
      }
    }
    if (sys.comets && sys.comets.length) {
      for (const c of sys.comets) {
        const prevX = c.x;
        const prevY = c.y;
        c.angle += c.speed * dt;
        const lx = Math.cos(c.angle) * c.semiMajor - c.semiMajor * c.ecc * 0.55;
        const ly = Math.sin(c.angle) * c.semiMinor;
        const cp = Math.cos(c.periAngle);
        const sp = Math.sin(c.periAngle);
        c.x = lx * cp - ly * sp;
        c.y = lx * sp + ly * cp;
        c.vx = (c.x - prevX) / Math.max(0.001, dt);
        c.vy = (c.y - prevY) / Math.max(0.001, dt);
      }
    }

    // 2. Title screen live camera showcase
    if (!interactive) {
      this.ship.thrust = 0.25;
      const anchor = sys.bodies[0];
      if (anchor) {
        this.ship.x = anchor.x - 138;
        this.ship.y = anchor.y + 72;
        this.ship.angle = Math.atan2(anchor.y - this.ship.y, anchor.x - this.ship.x) - 0.18;
        this.camera.x = lerp(this.camera.x, anchor.x * 0.58, dt * 1.5);
        this.camera.y = lerp(this.camera.y, anchor.y * 0.58, dt * 1.5);
      }
      this.camera.zoom = lerp(this.camera.zoom, 0.86, dt * 2);
      this.game.audio.setThrust(0);
      this.game.audio.setBeam(false);
      this.game.audio.setCorona(0, 0);
      return;
    }

    this.damageCooldown = Math.max(0, this.damageCooldown - dt);
    this.scanPulseEnergy = Math.max(0, this.scanPulseEnergy - dt * 1.45);

    // 3. WASD / Arrow steering (first-person yaw+thrust in COCKPIT mode; top-down vector flight in ORBITAL mode)
    const prevAngle = this.ship.angle;
    let thrusting = false;
    let targetRoll = 0;
    let targetPitch = 0;

    if (isCockpit) {
      let yawInput = 0;
      let throttleInput = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) yawInput -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) yawInput += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) throttleInput += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) throttleInput -= 1;

      if (yawInput !== 0 || throttleInput !== 0) {
        this.autopilot = null;
      }

      if (yawInput !== 0) {
        this.ship.yawRate = lerp(this.ship.yawRate, yawInput * 1.85, Math.min(1, dt * 7.5));
        targetRoll = yawInput * 0.26;
      } else {
        this.ship.yawRate = lerp(this.ship.yawRate, 0, Math.min(1, dt * 8));
      }
      this.ship.angle = wrapAngle(this.ship.angle + this.ship.yawRate * dt);

      if (throttleInput !== 0) {
        const hasFuel = res.fuel > 0;
        const accel = (hasFuel ? stats.shipAccel : stats.shipAccel * 0.38) * (throttleInput > 0 ? 1 : 0.65);
        this.ship.vx += Math.cos(this.ship.angle) * throttleInput * accel * dt;
        this.ship.vy += Math.sin(this.ship.angle) * throttleInput * accel * dt;
        this.ship.thrust = throttleInput > 0 ? 1 : 0.35;
        targetPitch = throttleInput > 0 ? -0.11 : 0.08;
        thrusting = true;
        if (hasFuel) {
          res.fuel = Math.max(0, res.fuel - 0.62 * stats.fuelBurnMult * dt);
        }
      } else if (this.autopilot) {
        if (this.autopilot.bodyId) {
          const tb = sys.bodies.find((b) => b.id === this.autopilot.bodyId);
          if (tb) {
            this.autopilot.x = tb.x;
            this.autopilot.y = tb.y;
          }
        }
        const dx = this.autopilot.x - this.ship.x;
        const dy = this.autopilot.y - this.ship.y;
        const d = Math.hypot(dx, dy);
        if (d <= this.autopilot.stopDist) {
          this.autopilot = null;
          this.ship.thrust = 0;
        } else {
          const desired = Math.atan2(dy, dx);
          const diff = angleDiff(this.ship.angle, desired);
          this.ship.angle = wrapAngle(this.ship.angle + diff * Math.min(1, dt * 5.2));
          targetRoll = clamp(diff * 0.45, -0.22, 0.22);
          const hasFuel = res.fuel > 0;
          const factor = clamp((d - this.autopilot.stopDist) / 140, 0.25, 1);
          const accel = (hasFuel ? stats.shipAccel : stats.shipAccel * 0.38) * factor;
          this.ship.vx += (dx / d) * accel * dt;
          this.ship.vy += (dy / d) * accel * dt;
          this.ship.thrust = factor;
          targetPitch = -0.07 * factor;
          thrusting = true;
          if (hasFuel) {
            res.fuel = Math.max(0, res.fuel - 0.55 * factor * stats.fuelBurnMult * dt);
          }
        }
      } else {
        this.ship.thrust = lerp(this.ship.thrust, 0, dt * 8);
      }
    } else {
      let ax = 0;
      let ay = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ay -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ay += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ax -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ax += 1;

      if (ax !== 0 || ay !== 0) {
        this.autopilot = null;
      }

      if (ax !== 0 || ay !== 0) {
        const mag = Math.hypot(ax, ay);
        ax /= mag;
        ay /= mag;
        const hasFuel = res.fuel > 0;
        const accel = hasFuel ? stats.shipAccel : stats.shipAccel * 0.38;
        this.ship.vx += ax * accel * dt;
        this.ship.vy += ay * accel * dt;
        const desired = Math.atan2(ay, ax);
        const diff = angleDiff(this.ship.angle, desired);
        this.ship.angle = wrapAngle(this.ship.angle + diff * Math.min(1, dt * 9.5));
        targetRoll = clamp(diff * 0.35, -0.2, 0.2);
        targetPitch = -0.08;
        this.ship.thrust = 1;
        thrusting = true;
        if (hasFuel) {
          res.fuel = Math.max(0, res.fuel - 0.62 * stats.fuelBurnMult * dt);
        }
      } else if (this.autopilot) {
        if (this.autopilot.bodyId) {
          const tb = sys.bodies.find((b) => b.id === this.autopilot.bodyId);
          if (tb) {
            this.autopilot.x = tb.x;
            this.autopilot.y = tb.y;
          }
        }
        const dx = this.autopilot.x - this.ship.x;
        const dy = this.autopilot.y - this.ship.y;
        const d = Math.hypot(dx, dy);
        if (d <= this.autopilot.stopDist) {
          this.autopilot = null;
          this.ship.thrust = 0;
        } else {
          const desired = Math.atan2(dy, dx);
          const diff = angleDiff(this.ship.angle, desired);
          this.ship.angle = wrapAngle(this.ship.angle + diff * Math.min(1, dt * 8));
          targetRoll = clamp(diff * 0.35, -0.2, 0.2);
          const hasFuel = res.fuel > 0;
          const factor = clamp((d - this.autopilot.stopDist) / 140, 0.25, 1);
          const accel = (hasFuel ? stats.shipAccel : stats.shipAccel * 0.38) * factor;
          this.ship.vx += (dx / d) * accel * dt;
          this.ship.vy += (dy / d) * accel * dt;
          this.ship.thrust = factor;
          targetPitch = -0.06 * factor;
          thrusting = true;
          if (hasFuel) {
            res.fuel = Math.max(0, res.fuel - 0.55 * factor * stats.fuelBurnMult * dt);
          }
        }
      } else {
        this.ship.thrust = lerp(this.ship.thrust, 0, dt * 8);
      }
      this.ship.yawRate = angleDiff(prevAngle, this.ship.angle) / Math.max(0.001, dt);
    }

    this.ship.roll = lerp(this.ship.roll, targetRoll, Math.min(1, dt * 6.5));
    this.ship.pitch = lerp(this.ship.pitch, targetPitch, Math.min(1, dt * 6.5));

    // Gentle inertial flight-assist damping (lighter inside planetary gravity wells or slingshot boosts)
    const inBoost = this.slingshot.boostTimer > 0;
    const inWell = this.slingshot.active;
    const damping = Math.pow(inBoost ? 0.78 : (inWell ? 0.62 : (thrusting ? 0.42 : 0.14)), dt);
    this.ship.vx *= damping;
    this.ship.vy *= damping;

    // Planetary Gravity Well Pull & Slingshot Assist
    this._updateGravitySlingshot(dt, sys, stats);

    const effectiveMaxSpeed = stats.shipMaxSpeed * (this.slingshot.boostTimer > 0 ? 1.58 : 1.0);
    const spd = Math.hypot(this.ship.vx, this.ship.vy);
    if (spd > effectiveMaxSpeed) {
      this.ship.vx = (this.ship.vx / spd) * effectiveMaxSpeed;
      this.ship.vy = (this.ship.vy / spd) * effectiveMaxSpeed;
    }
    this.ship.speed = Math.hypot(this.ship.vx, this.ship.vy);

    this.ship.x += this.ship.vx * dt;
    this.ship.y += this.ship.vy * dt;

    // Solar Corona Skimming, Thermal Tension & Soft System Boundary
    this._updateCoronaSkimming(dt, sys, stats);

    // Exhaust particles & thruster sound
    this.game.audio.setThrust(this.ship.thrust);
    if (this.ship.thrust > 0.15 && Math.random() < 0.7) {
      const ex = this.ship.x - Math.cos(this.ship.angle) * 16;
      const ey = this.ship.y - Math.sin(this.ship.angle) * 16;
      this.particles.push({
        x: ex + (Math.random() - 0.5) * 6,
        y: ey + (Math.random() - 0.5) * 6,
        vx: -Math.cos(this.ship.angle) * 70 + this.ship.vx * 0.3,
        vy: -Math.sin(this.ship.angle) * 70 + this.ship.vy * 0.3,
        color: this.slingshot.boostTimer > 0 ? '#7ef9ff' : '#38e8ff',
        size: this.slingshot.boostTimer > 0 ? 3.8 : 3.1,
        life: 0.3,
        maxLife: 0.3,
      });
    }

    // 4. Quantum Scanner + Plasma Extraction Laser / Gas Giant Skimmer (Spacebar or Left Mouse Hold on Asteroid)
    const spaceHeld = keys.has('Space');
    this._updateScanAndMining(dt, spaceHeld, mouse, stats);

    // 5. Pickups magnetism & collection
    this._updatePickups(dt, stats);

    // 6. Hazards: Solar Flares & Sentinel Drones
    this._updateHazards(dt, sys, stats);

    // 7. Particles, radar pulses & float text
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.scanPulses.length - 1; i >= 0; i--) {
      const sp = this.scanPulses[i];
      sp.life -= dt;
      const t = 1 - Math.max(0, sp.life / sp.maxLife);
      sp.r = lerp(14, sp.maxR, t);
      if (sp.life <= 0) this.scanPulses.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 24 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }

    // 8. Smooth Camera with subtle velocity lookahead
    const targetX = this.ship.x + this.ship.vx * 0.24;
    const targetY = this.ship.y + this.ship.vy * 0.24;
    this.camera.x = lerp(this.camera.x, targetX, Math.min(1, dt * 5.5));
    this.camera.y = lerp(this.camera.y, targetY, Math.min(1, dt * 5.5));
    this.camera.zoom = lerp(this.camera.zoom, this.camera.targetZoom, Math.min(1, dt * 6));
  }

  _updateCoronaSkimming(dt, sys, stats) {
    const res = this.game.state.resources;
    const { innerR, outerR } = this.getCoronaZone(sys.star);
    const distFromStar = Math.hypot(this.ship.x, this.ship.y);

    // Soft photosphere repulsion & outer system boundary
    if (distFromStar < innerR && distFromStar > 0.1) {
      const nx = this.ship.x / distFromStar;
      const ny = this.ship.y / distFromStar;
      this.ship.x = nx * innerR;
      this.ship.y = ny * innerR;
      this.ship.vx += nx * 165 * dt;
      this.ship.vy += ny * 165 * dt;
    } else if (distFromStar > 1850) {
      const nx = this.ship.x / distFromStar;
      const ny = this.ship.y / distFromStar;
      this.ship.x = nx * 1850;
      this.ship.y = ny * 1850;
      this.ship.vx *= 0.5;
      this.ship.vy *= 0.5;
    }

    this.thermalAlertTimer = Math.max(0, this.thermalAlertTimer - dt);
    this.thermalDamageTimer = Math.max(0, this.thermalDamageTimer - dt);
    this.coronaFloatTimer = Math.max(0, this.coronaFloatTimer - dt);

    if (distFromStar <= outerR) {
      const depth = clamp(1 - (distFromStar - innerR) / Math.max(36, outerR - innerR), 0.14, 1);
      const wasSkimming = this.coronaSkimming;
      this.coronaSkimming = true;
      this.coronaIntensity = lerp(this.coronaIntensity, depth, Math.min(1, dt * 6));

      // Rapidly scoop free fuel & overcharge the quantum scanner
      const fuelGain = (16 + 24 * depth) * dt;
      const prevFuel = res.fuel;
      res.fuel = Math.min(stats.maxFuel, res.fuel + fuelGain);
      this.scannerOvercharge = Math.min(12, this.scannerOvercharge + (3.2 + 3.4 * depth) * dt);

      // Build Hull HEAT (0-100%)
      const heatRate = (12 + 26 * depth) * stats.hazardMitigation;
      this.ship.heat = clamp(this.ship.heat + heatRate * dt, 0, 100);

      if (!wasSkimming && this.coronaFloatTimer <= 0) {
        this.coronaFloatTimer = 2.4;
        const msg = prevFuel < stats.maxFuel - 0.5
          ? 'CORONA SKIM · SCOOPING FUEL + SCAN OVERCHARGE'
          : 'CORONA SKIM · SCANNER OVERCHARGED';
        this.addFloatText(this.ship.x, this.ship.y - 26, msg, '#ffd66b');
      }

      // Plasma-scoop particles streaming from the star corona into the vessel collectors
      const starDirX = distFromStar > 1 ? -this.ship.x / distFromStar : 1;
      const starDirY = distFromStar > 1 ? -this.ship.y / distFromStar : 0;
      if (Math.random() < 0.55 + depth * 0.4) {
        const spread = (Math.random() - 0.5) * 70;
        const perpX = -starDirY;
        const perpY = starDirX;
        const spawnD = 32 + Math.random() * 56;
        const px = this.ship.x + starDirX * spawnD + perpX * spread;
        const py = this.ship.y + starDirY * spawnD + perpY * spread;
        const toShipX = this.ship.x - px;
        const toShipY = this.ship.y - py;
        const toLen = Math.max(1, Math.hypot(toShipX, toShipY));
        const speed = 130 + depth * 110;
        this.particles.push({
          x: px,
          y: py,
          vx: (toShipX / toLen) * speed + this.ship.vx * 0.45,
          vy: (toShipY / toLen) * speed + this.ship.vy * 0.45,
          color: Math.random() < 0.45 ? '#fff3c4' : (Math.random() < 0.65 ? '#ffb347' : '#ff7b3b'),
          size: 2.2 + Math.random() * 2.2,
          life: 0.34 + Math.random() * 0.18,
          maxLife: 0.52,
          coronaScoop: true,
        });
      }
      this.game.audio.setCorona(this.coronaIntensity, this.ship.heat);
    } else {
      this.coronaSkimming = false;
      this.coronaIntensity = lerp(this.coronaIntensity, 0, Math.min(1, dt * 4));
      this.ship.heat = Math.max(0, this.ship.heat - 14.5 * dt);
      this.scannerOvercharge = Math.max(0, this.scannerOvercharge - dt);
      this.game.audio.setCorona(0, this.ship.heat);
    }

    // Thermal tension: > 90% triggers warning shimmer/audio; 100% inflicts thermal hull damage
    this.thermalWarning = this.ship.heat >= 90;
    if (this.thermalWarning && this.thermalAlertTimer <= 0) {
      this.thermalAlertTimer = 1.15;
      this.game.audio.playThermalWarning();
    }
    if (this.ship.heat >= 100 && this.thermalDamageTimer <= 0) {
      this.thermalDamageTimer = 0.72;
      this._applyDamage(6 * stats.hazardMitigation, 'CORONA THERMAL OVERLOAD');
    }
  }

  _updateGravitySlingshot(dt, sys, stats) {
    const sl = this.slingshot;
    sl.boostTimer = Math.max(0, sl.boostTimer - dt);
    sl.calloutTimer = Math.max(0, sl.calloutTimer - dt);
    for (const [id, cd] of sl.cooldowns.entries()) {
      if (cd - dt <= 0) sl.cooldowns.delete(id);
      else sl.cooldowns.set(id, cd - dt);
    }

    let activeBody = null;
    let bestInfluence = 0;

    for (const b of sys.bodies) {
      if (b.kind !== 'PLANET' && b.kind !== 'GAS_GIANT') continue;
      const wellR = this.getGravityWellRadius(b);
      const dx = b.x - this.ship.x;
      const dy = b.y - this.ship.y;
      const d = Math.hypot(dx, dy);

      if (d < wellR && d > 1) {
        const nx = dx / d;
        const ny = dy / d;
        const safeD = Math.max(b.radius + 18, d);
        const massFactor = (b.kind === 'GAS_GIANT' ? 22500 : 14500) * (b.radius / 42);
        const pull = clamp(massFactor / (safeD * safeD * 0.042 + 45), 14, 155);

        // Apply orbital gravitational pull toward planet
        this.ship.vx += nx * pull * dt;
        this.ship.vy += ny * pull * dt;

        // Soft upper-atmosphere safety bounce so gravity never traps ship inside core
        const minOrbitR = b.radius + 16;
        if (d < minOrbitR) {
          this.ship.x = b.x - nx * minOrbitR;
          this.ship.y = b.y - ny * minOrbitR;
          const vRadIn = this.ship.vx * nx + this.ship.vy * ny;
          if (vRadIn > 0) {
            this.ship.vx -= nx * vRadIn * 1.35;
            this.ship.vy -= ny * vRadIn * 1.35;
          }
        }

        const influence = clamp(1 - (d - b.radius) / Math.max(30, wellR - b.radius), 0.1, 1);
        if (influence > bestInfluence) {
          bestInfluence = influence;
          activeBody = b;
        }

        // Periapsis slingshot detection: grazing close tangentially past closest approach
        const vRad = this.ship.vx * nx + this.ship.vy * ny; // > 0 approaching, <= 0 receding
        const tx = -ny;
        const ty = nx;
        const vTanSigned = this.ship.vx * tx + this.ship.vy * ty;
        const vTan = Math.abs(vTanSigned);
        const periZone = b.radius * 2.35 + 34;

        const prev = sl.approachState.get(b.id) || { wasApproaching: false, minD: Infinity };
        if (d < prev.minD) prev.minD = d;
        if (vRad > 8) prev.wasApproaching = true;

        const readyForAssist = !sl.cooldowns.has(b.id)
          && d <= periZone
          && vTan >= 36
          && ((prev.wasApproaching && vRad <= 12) || (d <= b.radius * 1.75 + 22 && vTan >= 58));

        if (readyForAssist) {
          // Deliver crisp slingshot velocity burst along tangential exit vector
          const dirSign = vTanSigned >= 0 ? 1 : -1;
          const exitX = tx * dirSign * 0.92 - nx * 0.39;
          const exitY = ty * dirSign * 0.92 - ny * 0.39;
          const exitLen = Math.max(0.01, Math.hypot(exitX, exitY));
          const boostDelta = b.kind === 'GAS_GIANT' ? 215 : 175;
          this.ship.vx += (exitX / exitLen) * boostDelta;
          this.ship.vy += (exitY / exitLen) * boostDelta;
          this.ship.angle = Math.atan2(this.ship.vy, this.ship.vx);

          sl.boostTimer = 2.8;
          sl.calloutTimer = 3.0;
          sl.calloutText = b.kind === 'GAS_GIANT'
            ? `GRAVITY SLINGSHOT BOOST · ${b.name.toUpperCase()}`
            : `GRAVITY SLINGSHOT BOOST · ${b.name.toUpperCase()}`;
          sl.bodyId = b.id;
          sl.body = b;
          sl.cooldowns.set(b.id, 5.5);
          prev.wasApproaching = false;

          this.emitRadarPulse(b.x, b.y, b.radius + 95, '#38e8ff');
          this.spawnParticles(this.ship.x, this.ship.y, 18, '#38e8ff', 140, 3.2, 0.55);
          this.addFloatText(this.ship.x, this.ship.y - 26, 'GRAVITY SLINGSHOT BOOST!', '#38e8ff');
          this.game.audio.playSlingshot();
        }
        sl.approachState.set(b.id, prev);
      } else {
        sl.approachState.delete(b.id);
      }
    }

    if (activeBody) {
      sl.active = true;
      sl.bodyId = activeBody.id;
      sl.body = activeBody;
      sl.intensity = lerp(sl.intensity, bestInfluence, Math.min(1, dt * 8));
      this._computeSlingshotArc(activeBody, stats);
    } else if (sl.boostTimer > 0 && sl.body) {
      sl.active = true;
      sl.intensity = lerp(sl.intensity, 0.65, Math.min(1, dt * 4));
      this._computeSlingshotArc(sl.body, stats);
    } else {
      sl.active = false;
      sl.intensity = lerp(sl.intensity, 0, Math.min(1, dt * 5));
      if (sl.intensity < 0.04) {
        sl.arcPoints = [];
        sl.periapsis = null;
        sl.bodyId = null;
        sl.body = null;
      }
    }
  }

  _computeSlingshotArc(body, stats) {
    const sl = this.slingshot;
    const pts = [];
    let px = this.ship.x;
    let py = this.ship.y;
    let vx = this.ship.vx;
    let vy = this.ship.vy;
    const spd = Math.hypot(vx, vy);
    if (spd < 28) {
      vx = Math.cos(this.ship.angle) * Math.max(120, stats.shipMaxSpeed * 0.55);
      vy = Math.sin(this.ship.angle) * Math.max(120, stats.shipMaxSpeed * 0.55);
    }

    const massFactor = (body.kind === 'GAS_GIANT' ? 26000 : 17500) * (body.radius / 42);
    const stepDt = 0.075;
    let minD = Infinity;
    let periPt = null;
    pts.push({ x: px, y: py });

    for (let i = 0; i < 30; i++) {
      const dx = body.x - px;
      const dy = body.y - py;
      const d = Math.hypot(dx, dy);
      if (d < body.radius + 10) break;
      const nx = dx / d;
      const ny = dy / d;
      const pull = clamp(massFactor / (d * d * 0.04 + 42), 18, 220);
      vx += nx * pull * stepDt;
      vy += ny * pull * stepDt;
      px += vx * stepDt;
      py += vy * stepDt;
      pts.push({ x: px, y: py });
      if (d < minD) {
        minD = d;
        periPt = { x: px, y: py, dist: Math.round(d - body.radius) };
      }
    }

    sl.arcPoints = pts;
    sl.periapsis = periPt;
  }

  _updateScanAndMining(dt, spaceHeld, mouse, stats) {
    const sys = this.game.currentSystem;
    const res = this.game.state.resources;
    const activeScanInput = spaceHeld || this.manualScanHold;
    const effectiveScanRange = this.getScanRange();
    this.beamActive = false;
    this.beamTargetPos = null;
    this.miningTarget = null;
    this.scanningBodyId = null;
    this.idlePingCooldown = Math.max(0, this.idlePingCooldown - dt);

    // Find closest body and closest unscanned body in scan range
    let nearestBody = null;
    let nearestBodyD = Infinity;
    let nearestUnscanned = null;
    let nearestUnscannedD = Infinity;
    for (const b of sys.bodies) {
      const d = this.getEdgeDistance(b);
      if (d < nearestBodyD) {
        nearestBodyD = d;
        nearestBody = b;
      }
      if (!b.scanned && d <= effectiveScanRange && d < nearestUnscannedD) {
        nearestUnscannedD = d;
        nearestUnscanned = b;
      }
    }

    // Auto-select closest body if none selected
    if (!this.selectedBodyId && nearestBody) {
      this.selectedBodyId = nearestBody.id;
    }

    // Prefer selected unscanned body if it is in scan range
    const selected = this.getSelectedBody();
    const scanTarget = (selected && !selected.scanned && this.isInScanRange(selected))
      ? selected
      : nearestUnscanned;
    const scanTargetD = scanTarget ? this.getEdgeDistance(scanTarget) : Infinity;

    // Find nearest mineable asteroid in beam range
    let nearestAst = null;
    let nearestAstD = Infinity;
    for (const ast of sys.asteroids) {
      if (ast.depleted) continue;
      const d = dist(this.ship.x, this.ship.y, ast.x, ast.y);
      if (d <= stats.beamRange && d < nearestAstD) {
        nearestAstD = d;
        nearestAst = ast;
      }
    }

    // Priority 1: Active Manual Quantum Scanning when holding [SPACE] (or Scan button) in range of an unscanned body
    const preferScanOverMine = scanTarget && activeScanInput && (!nearestAst || scanTarget === selected || scanTargetD <= nearestAstD);
    if (preferScanOverMine) {
      this.game.audio.setBeam(false);
      this.scanningBodyId = scanTarget.id;
      this.selectedBodyId = scanTarget.id;
      const overchargeMult = this.scannerOvercharge > 0 ? 1.65 : 1.0;
      const rate = 0.68 * stats.scanSpeed * overchargeMult;
      scanTarget.scanProgress = Math.min(1, scanTarget.scanProgress + rate * dt);

      this.scanPingTimer -= dt;
      if (this.scanPingTimer <= 0) {
        this.scanPingTimer = 0.36;
        this.emitRadarPulse(this.ship.x, this.ship.y, Math.max(stats.scanRange, dist(this.ship.x, this.ship.y, scanTarget.x, scanTarget.y) + scanTarget.radius), '#38e8ff');
        this.game.audio.playScanPing();
      }

      if (scanTarget.scanProgress >= 1) {
        scanTarget.scanned = true;
        this.scanningBodyId = null;
        this.emitRadarPulse(scanTarget.x, scanTarget.y, scanTarget.radius + 115, '#3ef5a3');
        this.spawnParticles(scanTarget.x, scanTarget.y, 18, '#3ef5a3', 110, 3.2, 0.7);
        this.game.onBodyScanned(scanTarget);
      }
      return;
    }

    // Reset ping timer so next SPACE press fires a radar pulse immediately
    this.scanPingTimer = Math.min(this.scanPingTimer, 0);

    // Priority 2: Mining nearby asteroid when Space or mouse hold
    if (nearestAst && (spaceHeld || mouse.down)) {
      this.beamActive = true;
      this.beamKind = 'MINE';
      this.beamTargetPos = { x: nearestAst.x, y: nearestAst.y };
      this.miningTarget = nearestAst;
      this.game.audio.setBeam(true, 118);

      nearestAst.hp -= 28 * stats.beamPower * dt;
      if (Math.random() < 0.6) {
        const col = nearestAst.resourceType === 'isotopes' ? '#c485ff' : nearestAst.resourceType === 'crystals' ? '#38e8ff' : '#ffb347';
        this.spawnParticles(nearestAst.x, nearestAst.y, 2, col, 95, 2.5, 0.35);
      }

      if (nearestAst.hp <= 0) {
        nearestAst.depleted = true;
        const count = Math.max(1, Math.round(nearestAst.yieldAmt * stats.miningYieldMult));
        this.spawnParticles(nearestAst.x, nearestAst.y, 16, '#ffb347', 120, 3.6, 0.65);
        this.game.audio.playPickup();
        for (let i = 0; i < Math.min(5, count); i++) {
          const share = i === 0 ? count - Math.min(4, count - 1) : 1;
          this.pickups.push({
            x: nearestAst.x + (Math.random() - 0.5) * 20,
            y: nearestAst.y + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 65,
            vy: (Math.random() - 0.5) * 65,
            type: nearestAst.resourceType,
            amount: share,
          });
        }
      }
      return;
    }

    // Priority 3: Gas Giant Deuterium Fuel Skimming (after scanned, when close and holding Space)
    const skimTarget = (selected && selected.skimmable && selected.scanned && this.isInInteractRange(selected))
      ? selected
      : (nearestBody && nearestBody.skimmable && nearestBody.scanned && this.isInInteractRange(nearestBody) ? nearestBody : null);
    if (skimTarget && spaceHeld && skimTarget.fuelLeft > 0 && res.fuel < stats.maxFuel) {
      this.beamActive = true;
      this.beamKind = 'SKIM';
      this.beamTargetPos = {
        x: skimTarget.x + Math.cos(Math.atan2(this.ship.y - skimTarget.y, this.ship.x - skimTarget.x)) * skimTarget.radius * 0.85,
        y: skimTarget.y + Math.sin(Math.atan2(this.ship.y - skimTarget.y, this.ship.x - skimTarget.x)) * skimTarget.radius * 0.85,
      };
      this.game.audio.setBeam(true, 175);
      const gain = Math.min(skimTarget.fuelLeft, 18 * dt, stats.maxFuel - res.fuel);
      res.fuel += gain;
      skimTarget.fuelLeft -= gain;
      if (Math.random() < 0.35) {
        this.spawnParticles(this.beamTargetPos.x, this.beamTargetPos.y, 1, '#3ef5a3', 60, 2.5, 0.4);
      }
      return;
    }

    this.game.audio.setBeam(false);

    // Priority 4: Active radar sweep ping if pressing SPACE while out of scan range
    if (activeScanInput && this.idlePingCooldown <= 0) {
      this.idlePingCooldown = 0.72;
      this.emitRadarPulse(this.ship.x, this.ship.y, stats.scanRange, '#38e8ff');
      this.game.audio.playScanPing();
      if (selected && !selected.scanned && !this.isInScanRange(selected)) {
        const gap = Math.max(1, Math.round(this.getEdgeDistance(selected) - stats.scanRange));
        this.addFloatText(this.ship.x, this.ship.y - 26, `MOVE ${gap} km CLOSER TO SCAN ${selected.name.toUpperCase()}`, '#38e8ff');
      }
    }
  }

  _updatePickups(dt, stats) {
    const res = this.game.state.resources;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const d = dist(p.x, p.y, this.ship.x, this.ship.y);
      if (d < 220) {
        const pull = 360 / Math.max(25, d);
        p.vx += ((this.ship.x - p.x) / Math.max(1, d)) * pull * 28 * dt;
        p.vy += ((this.ship.y - p.y) / Math.max(1, d)) * pull * 28 * dt;
      }
      p.vx *= Math.pow(0.25, dt);
      p.vy *= Math.pow(0.25, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (d < 26) {
        const unitWeight = p.type === 'isotopes' ? 4 : p.type === 'crystals' ? 2 : 1;
        if (cargoUsed(res) + p.amount * unitWeight <= stats.maxCargo) {
          res[p.type] = (res[p.type] || 0) + p.amount;
          const col = p.type === 'isotopes' ? '#c485ff' : p.type === 'crystals' ? '#38e8ff' : '#ffb347';
          this.addFloatText(this.ship.x, this.ship.y - 22, `+${p.amount} ${p.type.toUpperCase()}`, col);
          this.game.audio.playPickup();
        } else {
          this.addFloatText(this.ship.x, this.ship.y - 22, 'CARGO FULL (REFIT TO REFINE)', '#ff6b6b');
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  _updateHazards(dt, sys, stats) {
    // 1. Sentinel Drone patrols in danger >= 2 systems
    for (const sen of sys.sentinels) {
      sen.angle += sen.speed * dt;
      sen.x = Math.cos(sen.angle) * sen.orbitRadius;
      sen.y = Math.sin(sen.angle) * sen.orbitRadius;
      const d = dist(sen.x, sen.y, this.ship.x, this.ship.y);
      sen.alert = d < 170 ? Math.min(1, sen.alert + dt * 2) : Math.max(0, sen.alert - dt);
      if (d < 78) {
        sen.pulseTimer -= dt;
        if (sen.pulseTimer <= 0) {
          sen.pulseTimer = 1.6;
          this._applyDamage(9 * stats.hazardMitigation, 'SENTINEL DISRUPTOR');
          this.spawnParticles(this.ship.x, this.ship.y, 10, '#ff4d6d', 120, 3, 0.45);
        }
      }
    }

    // 2. Solar flares in high-energy systems (danger >= 1)
    if (sys.danger >= 1 && !sys.star.blackHole) {
      const f = this.solarFlare;
      if (!f.active) {
        f.timer -= dt * (0.6 + sys.star.flareRate * 2);
        if (f.timer <= 0) {
          f.active = true;
          f.phase = 'WARN';
          f.timer = 2.6;
          f.radius = sys.star.radius + 35;
          f.hit = false;
          this.game.logEvent(`Solar flare building in ${sys.name}! Move behind a planet or prepare shields.`, 'WARN');
        }
      } else if (f.phase === 'WARN') {
        f.timer -= dt;
        if (f.timer <= 0) {
          f.phase = 'WAVE';
          this.game.audio.playAlert();
        }
      } else {
        f.radius += 260 * dt;
        const shipR = Math.hypot(this.ship.x, this.ship.y);
        if (!f.hit && Math.abs(shipR - f.radius) < 24) {
          f.hit = true;
          // Check if shielded in a planet's shadow!
          const shielded = sys.bodies.some((b) => dist(this.ship.x, this.ship.y, b.x, b.y) < b.radius + 95);
          if (shielded) {
            this.addFloatText(this.ship.x, this.ship.y - 26, 'PLANETARY MAGNETOSPHERE SHIELDED', '#3ef5a3');
          } else {
            this._applyDamage(11 * stats.hazardMitigation, 'SOLAR FLARE SURGE');
          }
        }
        if (f.radius > 1400) {
          f.active = false;
          f.phase = 'IDLE';
          f.timer = 18 + Math.random() * 14;
        }
      }
    }
  }

  _applyDamage(amount, reason) {
    if (this.damageCooldown > 0) return;
    this.damageCooldown = 0.7;
    const dmg = Math.max(1, Math.round(amount));
    this.game.state.resources.hull = Math.max(0, this.game.state.resources.hull - dmg);
    this.addFloatText(this.ship.x, this.ship.y - 28, `-${dmg} HULL (${reason})`, '#ff4d6d');
    this.game.audio.playDamage();
    this.game.logEvent(`Hull hit (-${dmg}) from ${reason}.`, 'ALERT');
    if (this.game.state.resources.hull <= 0) {
      this.game.triggerGameOver('HULL BREACHED');
    }
  }

  tryContextInteract() {
    const target = this.getSelectedBody();
    const sys = this.game.currentSystem;
    // Use the exact same interact/landing radius shown on HUD prompts
    let candidate = this.isInInteractRange(target) ? target : null;
    if (!candidate) {
      let bestD = Infinity;
      for (const b of sys.bodies) {
        const d = this.getEdgeDistance(b);
        if (d <= this.getInteractRange() && d < bestD) {
          bestD = d;
          candidate = b;
        }
      }
    }

    if (!candidate) {
      if (target) {
        const gap = Math.max(1, Math.round(this.getEdgeDistance(target) - this.getInteractRange()));
        this.addFloatText(this.ship.x, this.ship.y - 24, `FLY ${gap} km CLOSER TO ${target.name.toUpperCase()}`, '#ffb347');
      } else {
        this.addFloatText(this.ship.x, this.ship.y - 24, 'FLY CLOSER TO INTERACT / LAND', '#ffb347');
      }
      return;
    }

    this.selectedBodyId = candidate.id;

    if (candidate.landable) {
      if (!candidate.scanned) {
        this.addFloatText(candidate.x, candidate.y - candidate.radius - 18, 'LOCKED · HOLD [SPACE] TO SCAN FIRST', '#38e8ff');
        this.game.audio.playScanPing();
        return;
      }
      this.game.enterSurface(candidate);
      return;
    }

    if (candidate.encounterId) {
      if (candidate.encounterResolved && candidate.kind !== 'GATE') {
        this.addFloatText(candidate.x, candidate.y - candidate.radius - 16, 'ALREADY EXPLORED', '#3ef5a3');
        return;
      }
      this.game.openEncounter(candidate.encounterId, candidate);
      return;
    }

    if (candidate.skimmable) {
      if (!candidate.scanned) {
        this.addFloatText(candidate.x, candidate.y - candidate.radius - 16, 'ORBITAL SCAN ONLY · HOLD [SPACE] TO SCAN', '#ffb347');
      } else if (candidate.fuelLeft > 0) {
        this.addFloatText(candidate.x, candidate.y - candidate.radius - 16, 'ORBITAL SCAN ONLY · HOLD [SPACE] TO SKIM FUEL', '#3ef5a3');
      } else {
        this.addFloatText(candidate.x, candidate.y - candidate.radius - 16, 'ORBITAL SCAN ONLY (NON-LANDABLE)', '#ffb347');
      }
      return;
    }

    this.addFloatText(candidate.x, candidate.y - candidate.radius - 16, 'ORBITAL SCAN ONLY (NON-LANDABLE)', '#ffb347');
  }
}
