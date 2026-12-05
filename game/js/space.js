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
    this.scanPingTimer = 0;
    this.solarFlare = { active: false, phase: 'IDLE', timer: 14, radius: 0, hit: false };
    this.damageCooldown = 0;
  }

  enterSystem(system, spawnNearBody = true) {
    this.particles = [];
    this.pickups = [];
    this.floatTexts = [];
    this.autopilot = null;
    this.beamActive = false;
    this.miningTarget = null;
    this.scanningBodyId = null;
    this.solarFlare = { active: false, phase: 'IDLE', timer: 15, radius: 0, hit: false };

    const first = system.bodies[0];
    if (spawnNearBody && first) {
      // Position ASTRALIS-IV gracefully right near the first planet so the player sees ship + planet + star immediately!
      this.ship.x = first.x - 135;
      this.ship.y = first.y + 85;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.angle = Math.atan2(first.y - this.ship.y, first.x - this.ship.x);
      this.selectedBodyId = first.id;
    } else {
      this.ship.x = -320;
      this.ship.y = 260;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.angle = -0.5;
      this.selectedBodyId = system.bodies[0]?.id || null;
    }
    this.camera.x = this.ship.x + 30;
    this.camera.y = this.ship.y - 15;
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

  adjustZoom(delta) {
    this.camera.targetZoom = clamp(this.camera.targetZoom * (delta > 0 ? 0.88 : 1.14), 0.42, 1.75);
  }

  update(dt, keys, mouse) {
    const sys = this.game.currentSystem;
    const stats = getComputedStats(this.game.state.upgrades);
    const res = this.game.state.resources;
    const interactive = this.game.mode === 'SPACE';

    // 1. Update slow graceful orbital motion
    for (const b of sys.bodies) {
      b.angle += b.orbitSpeed * dt;
      b.x = Math.cos(b.angle) * b.orbitRadius;
      b.y = Math.sin(b.angle) * b.orbitRadius;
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
      return;
    }

    this.damageCooldown = Math.max(0, this.damageCooldown - dt);

    // 3. Direct WASD / Arrow steering (cancels autopilot when pressed)
    let ax = 0;
    let ay = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ay -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ay += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ax -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ax += 1;

    if (ax !== 0 || ay !== 0) {
      this.autopilot = null;
    }

    let thrusting = false;
    if (ax !== 0 || ay !== 0) {
      const mag = Math.hypot(ax, ay);
      ax /= mag;
      ay /= mag;
      const hasFuel = res.fuel > 0;
      const accel = hasFuel ? stats.shipAccel : stats.shipAccel * 0.38; // Backup solar-ion limp mode so player is never soft-locked!
      this.ship.vx += ax * accel * dt;
      this.ship.vy += ay * accel * dt;
      const desired = Math.atan2(ay, ax);
      this.ship.angle = wrapAngle(this.ship.angle + angleDiff(this.ship.angle, desired) * Math.min(1, dt * 9.5));
      this.ship.thrust = 1;
      thrusting = true;
      if (hasFuel) {
        res.fuel = Math.max(0, res.fuel - 0.62 * stats.fuelBurnMult * dt);
      }
    } else if (this.autopilot) {
      // Update target position if tracking a moving body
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
        this.ship.angle = wrapAngle(this.ship.angle + angleDiff(this.ship.angle, desired) * Math.min(1, dt * 8));
        const hasFuel = res.fuel > 0;
        const factor = clamp((d - this.autopilot.stopDist) / 140, 0.25, 1);
        const accel = (hasFuel ? stats.shipAccel : stats.shipAccel * 0.38) * factor;
        this.ship.vx += (dx / d) * accel * dt;
        this.ship.vy += (dy / d) * accel * dt;
        this.ship.thrust = factor;
        thrusting = true;
        if (hasFuel) {
          res.fuel = Math.max(0, res.fuel - 0.55 * factor * stats.fuelBurnMult * dt);
        }
      }
    } else {
      this.ship.thrust = lerp(this.ship.thrust, 0, dt * 8);
    }

    // Gentle inertial flight-assist damping
    const damping = Math.pow(thrusting ? 0.42 : 0.14, dt);
    this.ship.vx *= damping;
    this.ship.vy *= damping;

    const spd = Math.hypot(this.ship.vx, this.ship.vy);
    if (spd > stats.shipMaxSpeed) {
      this.ship.vx = (this.ship.vx / spd) * stats.shipMaxSpeed;
      this.ship.vy = (this.ship.vy / spd) * stats.shipMaxSpeed;
    }

    this.ship.x += this.ship.vx * dt;
    this.ship.y += this.ship.vy * dt;

    // Soft system boundary + gentle star repulsion
    const distFromStar = Math.hypot(this.ship.x, this.ship.y);
    const minStarR = sys.star.radius + 54;
    if (distFromStar < minStarR && distFromStar > 0.1) {
      const nx = this.ship.x / distFromStar;
      const ny = this.ship.y / distFromStar;
      this.ship.x = nx * minStarR;
      this.ship.y = ny * minStarR;
      this.ship.vx += nx * 130 * dt;
      this.ship.vy += ny * 130 * dt;
      this._applyDamage(8 * dt, 'STELLAR CORONA HEAT');
    } else if (distFromStar > 1850) {
      const nx = this.ship.x / distFromStar;
      const ny = this.ship.y / distFromStar;
      this.ship.x = nx * 1850;
      this.ship.y = ny * 1850;
      this.ship.vx *= 0.5;
      this.ship.vy *= 0.5;
    }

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
        color: '#38e8ff',
        size: 3.1,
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

    // 7. Particles & float text
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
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

  _updateScanAndMining(dt, spaceHeld, mouse, stats) {
    const sys = this.game.currentSystem;
    const res = this.game.state.resources;
    this.beamActive = false;
    this.beamTargetPos = null;
    this.miningTarget = null;
    this.scanningBodyId = null;

    // Find closest scannable body in range
    let nearestBody = null;
    let nearestBodyD = Infinity;
    for (const b of sys.bodies) {
      const d = dist(this.ship.x, this.ship.y, b.x, b.y) - b.radius;
      if (d < nearestBodyD) {
        nearestBodyD = d;
        nearestBody = b;
      }
    }

    // Auto-select closest body if none selected
    if (!this.selectedBodyId && nearestBody) {
      this.selectedBodyId = nearestBody.id;
    }

    // Priority 1: Mining nearby asteroid when Space or mouse hold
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

    // Priority 2: Gas Giant Deuterium Fuel Skimming when close and holding Space
    if (nearestBody && nearestBody.skimmable && nearestBodyD <= 145 && spaceHeld && nearestBody.fuelLeft > 0 && res.fuel < stats.maxFuel) {
      this.beamActive = true;
      this.beamKind = 'SKIM';
      this.beamTargetPos = {
        x: nearestBody.x + Math.cos(Math.atan2(this.ship.y - nearestBody.y, this.ship.x - nearestBody.x)) * nearestBody.radius * 0.85,
        y: nearestBody.y + Math.sin(Math.atan2(this.ship.y - nearestBody.y, this.ship.x - nearestBody.x)) * nearestBody.radius * 0.85,
      };
      this.game.audio.setBeam(true, 175);
      const gain = Math.min(nearestBody.fuelLeft, 18 * dt, stats.maxFuel - res.fuel);
      res.fuel += gain;
      nearestBody.fuelLeft -= gain;
      if (Math.random() < 0.35) {
        this.spawnParticles(this.beamTargetPos.x, this.beamTargetPos.y, 1, '#3ef5a3', 60, 2.5, 0.4);
      }
      return;
    }

    this.game.audio.setBeam(false);

    // Priority 3: Quantum Scanning of nearby unscanned body (active boost with Space, or automatic gentle scan when close!)
    if (nearestBody && !nearestBody.scanned && nearestBodyD <= stats.scanRange) {
      const rate = (spaceHeld ? 0.52 : 0.24) * stats.scanSpeed;
      this.scanningBodyId = nearestBody.id;
      this.selectedBodyId = nearestBody.id;
      nearestBody.scanProgress = Math.min(1, nearestBody.scanProgress + rate * dt);

      this.scanPingTimer -= dt;
      if (this.scanPingTimer <= 0) {
        this.scanPingTimer = spaceHeld ? 0.45 : 0.9;
        this.game.audio.playScanPing();
      }

      if (nearestBody.scanProgress >= 1) {
        nearestBody.scanned = true;
        this.game.onBodyScanned(nearestBody);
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
    // Pick nearest interactable body within 190px of edge
    let candidate = target;
    const isNear = (b) => b && (dist(this.ship.x, this.ship.y, b.x, b.y) - b.radius <= 165);
    if (!isNear(candidate)) {
      candidate = sys.bodies.find((b) => isNear(b)) || null;
    }
    if (!candidate) {
      this.addFloatText(this.ship.x, this.ship.y - 24, 'FLY CLOSER TO INTERACT / LAND', '#ffb347');
      return;
    }

    if (candidate.landable) {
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
      this.addFloatText(this.ship.x, this.ship.y - 24, 'HOLD [SPACE] TO SKIM DEUTERIUM', '#3ef5a3');
    }
  }
}
