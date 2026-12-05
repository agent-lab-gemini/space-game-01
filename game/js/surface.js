// Full 2D Side-Scrolling Planetary Surface Rover Mode (PATHFINDER-2) for ASTRALIS: THE SILENT REACH.

import { mulberry32, Noise2D, clamp, lerp, dist, hexToRgb, rgbToCss } from './rng.js';
import { BIOMES } from './galaxy.js';
import { getComputedStats, cargoUsed } from './upgrades.js';

export class SurfaceExplorer {
  constructor(game, body, system) {
    this.game = game;
    this.body = body;
    this.system = system;
    this.biome = BIOMES[body.biomeKey] || BIOMES.TERRESTRIAL;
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
    };

    this.camera = {
      x: this.rover.x,
      y: this.rover.y - 80,
    };

    this.features = this._generateFeatures();
    this.vents = this._generateVents();
    this.skyStars = this._generateSkyStars();
    this.atmoParticles = this._generateAtmoParticles();
    this.shards = [];
    this.particles = [];
    this.floatTexts = [];
    this.drillActive = false;
    this.drillTarget = null;
    this.nearbyInteract = null;
    this.time = 0;

    // Mark planet surface visited and log discovery
    if (!body.visitedSurface) {
      body.visitedSurface = true;
      game.addCodexEntry({
        id: `surf_${body.id}`,
        category: 'WORLDS',
        title: `Surface Survey: ${body.name}`,
        system: system.name,
        text: `Deployed Pathfinder-2 rover onto ${body.name} (${this.biome.label}). Atmospheric composition: ${this.biome.hazard} hazard rating, gravity ${this.biome.gravity.toFixed(2)}G.`,
      });
    }
  }

  getTerrainY(wx) {
    const x = clamp(wx, 0, this.worldWidth);
    // Flatten gently around the Lander Pad so ASTRALIS-IV sits level
    const padDist = Math.abs(x - this.landerX);
    const padFlat = clamp((padDist - 120) / 140, 0, 1);

    const h1 = this.noise.fbm(x * 0.0014, 0.5, 4) * 210;
    const h2 = Math.sin(x * 0.0045 + this.body.seed) * 28;
    const raw = 385 + (h1 - 105) + h2;
    return lerp(430, raw, padFlat);
  }

  getTerrainSlope(wx) {
    const y1 = this.getTerrainY(wx - 14);
    const y2 = this.getTerrainY(wx + 14);
    return Math.atan2(y2 - y1, 28);
  }

  _generateSkyStars() {
    const stars = [];
    for (let i = 0; i < 95; i++) {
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
    for (let i = 0; i < 65; i++) {
      pts.push({
        x: this.rng() * 1600,
        y: this.rng() * 800,
        vx: -12 - this.rng() * 24,
        vy: this.biome.particles === 'ASH' || this.biome.particles === 'SPORES' ? -8 - this.rng() * 16 : 16 + this.rng() * 24,
        size: 1.5 + this.rng() * 2.6,
        phase: this.rng() * Math.PI * 2,
      });
    }
    return pts;
  }

  _generateFeatures() {
    const feats = [];
    const mined = new Set(this.body.surfaceMinedIds || []);
    const scanned = new Set(this.body.surfaceScannedIds || []);

    // Place a scenic crystal cluster right near the landing zone so the player has immediate action & gorgeous screenshots!
    const nearX = this.landerX + 285;
    feats.push({
      id: `${this.body.id}_f_near`,
      kind: 'CRYSTAL',
      x: nearX,
      y: this.getTerrainY(nearX),
      hp: 45,
      maxHp: 45,
      resourceType: 'crystals',
      yieldAmt: 4,
      scale: 1.15,
      depleted: mined.has(`${this.body.id}_f_near`),
    });

    // Place a bio-flora / specimen nearby
    const bioX = this.landerX + 460;
    feats.push({
      id: `${this.body.id}_f_bio0`,
      kind: 'BIO',
      x: bioX,
      y: this.getTerrainY(bioX),
      scanned: scanned.has(`${this.body.id}_f_bio0`),
      depleted: false,
    });

    // Populate across the 4200px world
    for (let i = 0; i < 22; i++) {
      const x = 180 + (i / 22) * (this.worldWidth - 380) + (this.rng() - 0.5) * 90;
      if (Math.abs(x - this.landerX) < 190 || Math.abs(x - nearX) < 95) continue;
      const roll = this.rng();
      const id = `${this.body.id}_f_${i}`;
      if (roll < 0.42) {
        feats.push({
          id,
          kind: 'CRYSTAL',
          x,
          y: this.getTerrainY(x),
          hp: 48,
          maxHp: 48,
          resourceType: this.rng() < 0.25 ? 'isotopes' : 'crystals',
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
          scale: 0.85 + this.rng() * 0.5,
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

    // Place a Crashed Probe Beacon & an Ancient Monolith Ruin
    const beaconX = 1680 + Math.floor(this.rng() * 420);
    feats.push({
      id: `${this.body.id}_beacon`,
      kind: 'BEACON',
      x: beaconX,
      y: this.getTerrainY(beaconX),
      encounterId: 'surface_beacon',
      resolved: scanned.has(`${this.body.id}_beacon`),
      depleted: false,
    });

    const monoX = 2850 + Math.floor(this.rng() * 720);
    feats.push({
      id: `${this.body.id}_monolith`,
      kind: 'MONOLITH',
      x: monoX,
      y: this.getTerrainY(monoX),
      encounterId: 'surface_monolith',
      resolved: scanned.has(`${this.body.id}_monolith`),
      depleted: false,
    });

    return feats;
  }

  _generateVents() {
    const vents = [];
    for (let i = 0; i < 4; i++) {
      const x = 1120 + i * 740 + this.rng() * 220;
      vents.push({
        x,
        y: this.getTerrainY(x),
        phase: this.rng() * Math.PI * 2,
      });
    }
    return vents;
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

    // 1. Driving physics
    let move = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) move += 1;

    const powerFactor = r.energy > 0 ? 1 : 0.42;
    if (move !== 0) {
      r.facing = move;
      r.vx = lerp(r.vx, move * stats.roverSpeed * powerFactor, Math.min(1, dt * 6.5));
      if (r.energy > 0) r.energy = Math.max(0, r.energy - 1.35 * dt);
    } else {
      r.vx *= Math.pow(0.08, dt);
    }

    // Jump-jets (W / ArrowUp)
    const jumpHeld = keys.has('KeyW') || keys.has('ArrowUp');
    r.jetting = false;
    if (jumpHeld && r.energy > 1) {
      if (r.grounded) {
        r.vy = -stats.roverJump * 0.72;
        r.grounded = false;
        this.game.audio.playRoverJump();
      } else {
        r.vy -= 590 * dt;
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

    // Geothermal vents updraft
    for (const v of this.vents) {
      const erupt = Math.sin(this.time * 1.4 + v.phase) > 0.52;
      if (erupt && Math.random() < 0.45) {
        this.particles.push({
          x: v.x + (Math.random() - 0.5) * 14,
          y: v.y - 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -130 - Math.random() * 90,
          color: this.biome.atmo,
          size: 4.5,
          life: 0.65,
          maxLife: 0.65,
        });
      }
      if (erupt && Math.abs(r.x - v.x) < 28 && r.y > v.y - 115) {
        r.vy -= 420 * dt;
        r.grounded = false;
      }
    }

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
      let bestD = 185 + (this.game.state.upgrades.laser - 1) * 28;
      // Prefer feature near mouse cursor if mouse is held, else nearest in front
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
        if (Math.random() < 0.65) {
          this.particles.push({
            x: f.x + (Math.random() - 0.5) * 14,
            y: f.y - 18 + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 120,
            vy: -40 - Math.random() * 110,
            color: f.kind === 'CRYSTAL' ? this.biome.crystal : '#ffb347',
            size: 3.2,
            life: 0.4,
            maxLife: 0.4,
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
      if ((f.kind === 'MONOLITH' || f.kind === 'BEACON') && !f.resolved && d < 95) {
        this.nearbyInteract = { kind: f.kind, feature: f, label: f.kind === 'MONOLITH' ? 'DECODE MONOLITH [E]' : 'SALVAGE PROBE [E]' };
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
      if (ap.y < 0) ap.y += 800;
      if (ap.y > 800) ap.y -= 800;
    }

    // 7. Smooth camera
    this.camera.x = lerp(this.camera.x, clamp(r.x + r.facing * 85, canvasW * 0.45, this.worldWidth - canvasW * 0.45), Math.min(1, dt * 4.5));
    this.camera.y = lerp(this.camera.y, r.y - 68, Math.min(1, dt * 4.5));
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
    // Pressing E anywhere else triggers safe remote orbital extraction if desired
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

    // 3. Dramatic Giant Ringed Planet & Sister Moon on the Alien Horizon!
    this._renderHorizonBodies(ctx, w, h);

    // 4. Three Parallax Mountain / Mesa Ridges
    this._renderParallaxRidge(ctx, w, h, 0.14, 0.54, 72, b.skyMid, 0.72, 1.3);
    this._renderParallaxRidge(ctx, w, h, 0.3, 0.62, 58, b.groundDeep, 0.85, 2.7);
    this._renderParallaxRidge(ctx, w, h, 0.52, 0.70, 44, b.groundMid, 0.92, 4.1);

    // 5. World Space Camera Transform
    ctx.save();
    const camLeft = this.camera.x - w * 0.5;
    const camTop = this.camera.y - h * 0.52;
    ctx.translate(-camLeft, -camTop);

    // 6. Layered Procedural Terrain with Sedimentary Strata
    this._renderTerrain(ctx, camLeft, camLeft + w, camTop + h);

    // 7. Parked ASTRALIS-IV Lander Shuttle & Recall Beacon
    this._renderLander(ctx);

    // 8. Surface Features (Crystal Spires, Ore Outcrops, Alien Bio-Flora, Monoliths, Beacons)
    for (const f of this.features) {
      if (f.depleted || f.x < camLeft - 120 || f.x > camLeft + w + 120) continue;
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

    // 10. Core-Drill Plasma Beam
    if (this.drillActive && this.drillTarget) {
      const sx = this.rover.x + this.rover.facing * 20;
      const sy = this.rover.y - 8;
      ctx.save();
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 6 + Math.sin(this.time * 42) * 1.6;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(this.drillTarget.x, this.drillTarget.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(this.drillTarget.x, this.drillTarget.y);
      ctx.stroke();
      ctx.restore();
    }

    // 11. Articulated 6-Wheel Survey Rover (PATHFINDER-2)
    this._renderRover(ctx);

    // 12. Particles & Float Texts
    for (const p of this.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = 'rgba(6, 12, 26, 0.85)';
      const txt = this.nearbyInteract.label;
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillRect(this.rover.x - tw / 2, this.rover.y - 72, tw, 24);
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(this.rover.x - tw / 2, this.rover.y - 72, tw, 24);
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(txt, this.rover.x, this.rover.y - 56);
    }

    ctx.restore();

    // 13. Foreground Drifting Atmospheric Particles (Spores / Snow / Ash / Dust)
    const pCol = b.particles === 'ASH' ? '#ff9a42' : b.particles === 'SNOW' ? '#d8f3ff' : b.crystal;
    for (const ap of this.atmoParticles) {
      const px = ((ap.x - this.camera.x * 0.25) % w + w) % w;
      const py = ap.y % h;
      ctx.fillStyle = pCol;
      ctx.globalAlpha = 0.25 + 0.35 * Math.sin(this.time * 2 + ap.phase);
      ctx.beginPath();
      ctx.arc(px, py, ap.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _renderHorizonBodies(ctx, w, h) {
    const px = w * 0.74 - this.camera.x * 0.015;
    const py = h * 0.26;
    const pr = Math.min(w, h) * 0.145;

    ctx.save();
    ctx.translate(px, py);

    // Back ring
    ctx.save();
    ctx.rotate(-0.24);
    ctx.strokeStyle = rgbToCss(hexToRgb(this.biome.atmo).r, hexToRgb(this.biome.atmo).g, hexToRgb(this.biome.atmo).b, 0.28);
    ctx.lineWidth = pr * 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.85, pr * 0.38, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Planet disk
    const pg = ctx.createRadialGradient(-pr * 0.35, -pr * 0.35, pr * 0.1, 0, 0, pr);
    pg.addColorStop(0, this.biome.palette[3] || '#d9f2e6');
    pg.addColorStop(0.55, this.biome.palette[1] || '#297a6e');
    pg.addColorStop(1, 'rgba(6, 12, 24, 0.85)');
    ctx.fillStyle = pg;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
    ctx.fill();

    // Front ring
    ctx.save();
    ctx.rotate(-0.24);
    ctx.strokeStyle = rgbToCss(hexToRgb(this.biome.atmo).r, hexToRgb(this.biome.atmo).g, hexToRgb(this.biome.atmo).b, 0.42);
    ctx.lineWidth = pr * 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.85, pr * 0.38, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Distant parent star sun glow
    const sx = w * 0.22 - this.camera.x * 0.008;
    const sy = h * 0.2;
    const sunG = ctx.createRadialGradient(sx, sy, 8, sx, sy, 130);
    sunG.addColorStop(0, this.system.star.core);
    sunG.addColorStop(0.25, this.system.star.mid);
    sunG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(sx, sy, 130, 0, Math.PI * 2);
    ctx.fill();
  }

  _renderParallaxRidge(ctx, w, h, factor, baseFrac, amp, color, alpha, freq) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 24; x += 24) {
      const wx = x + this.camera.x * factor;
      const y = h * baseFrac + Math.sin(wx * 0.0028 * freq + this.body.seed) * amp + Math.cos(wx * 0.0067 * freq) * (amp * 0.38);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _renderTerrain(ctx, minX, maxX, bottomY) {
    const startX = Math.max(0, Math.floor(minX / 16) * 16 - 16);
    const endX = Math.min(this.worldWidth, Math.ceil(maxX / 16) * 16 + 32);

    // Main soil fill gradient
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

    // Glowing alien horizon crust highlight
    ctx.strokeStyle = this.biome.atmo;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 16) {
      const y = this.getTerrainY(x);
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Sedimentary strata bands underneath
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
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
  }

  _renderLander(ctx) {
    const lx = this.landerX;
    const ly = this.getTerrainY(lx);
    ctx.save();
    ctx.translate(lx, ly);

    // Recall vertical cyan beacon beam
    const beamG = ctx.createLinearGradient(0, -180, 0, 0);
    beamG.addColorStop(0, 'rgba(56, 232, 255, 0)');
    beamG.addColorStop(1, 'rgba(56, 232, 255, 0.24)');
    ctx.fillStyle = beamG;
    ctx.fillRect(-18, -180, 36, 180);

    // Landing struts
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

    // Parked ASTRALIS-IV hull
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

    // Glowing cockpit & ramp light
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
      // Glow halo
      const g = ctx.createRadialGradient(0, -24 * sc, 4, 0, -24 * sc, 48 * sc);
      g.addColorStop(0, rgbToCss(hexToRgb(col).r, hexToRgb(col).g, hexToRgb(col).b, 0.45));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -24 * sc, 48 * sc, 0, Math.PI * 2);
      ctx.fill();

      // 3 faceted crystal spires
      for (const [ox, h, w] of [[-12, 34, 9], [0, 52, 13], [13, 30, 8]]) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ox * sc - w * 0.5 * sc, 2);
        ctx.lineTo(ox * sc, -h * sc);
        ctx.lineTo(ox * sc + w * 0.5 * sc, 2);
        ctx.closePath();
        ctx.fill();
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

      // Amber metallic glints
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-8 * sc, -14 * sc, 7 * sc, 4 * sc);
      ctx.fillRect(5 * sc, -11 * sc, 6 * sc, 4 * sc);
    } else if (f.kind === 'BIO') {
      // Swaying bioluminescent alien flora
      const sway = Math.sin(this.time * 2.1 + f.x) * 6;
      ctx.strokeStyle = '#3ef5a3';
      ctx.lineWidth = 2.6;
      for (const ox of [-9, 0, 9]) {
        ctx.beginPath();
        ctx.moveTo(ox, 2);
        ctx.quadraticCurveTo(ox + sway * 0.5, -18, ox + sway, -32 - Math.abs(ox));
        ctx.stroke();
        ctx.fillStyle = f.scanned ? '#38e8ff' : '#a8ffdf';
        ctx.beginPath();
        ctx.arc(ox + sway, -32 - Math.abs(ox), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.kind === 'MONOLITH') {
      // Towering ancient alien obelisk with glowing glyphs
      const g = ctx.createRadialGradient(0, -58, 8, 0, -58, 95);
      g.addColorStop(0, 'rgba(196, 133, 255, 0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -58, 95, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#18142b';
      ctx.strokeStyle = f.resolved ? '#3ef5a3' : '#c485ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-20, 4);
      ctx.lineTo(-14, -108);
      ctx.lineTo(0, -124);
      ctx.lineTo(14, -108);
      ctx.lineTo(20, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Animated glyph bars
      ctx.fillStyle = f.resolved ? '#3ef5a3' : '#38e8ff';
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = 0.45 + 0.55 * Math.sin(this.time * 3 + i);
        ctx.fillRect(-6, -92 + i * 20, 12, 5);
      }
      ctx.globalAlpha = 1;
    } else if (f.kind === 'BEACON') {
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

      // Antenna + blinking beacon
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

    // Drill HP bar if partially drilled
    if (f.maxHp && f.hp < f.maxHp) {
      ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
      ctx.fillRect(-20, -64, 40, 5);
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(-20, -64, 40 * clamp(f.hp / f.maxHp, 0, 1), 5);
    }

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

    // Accent stripe & cargo rack
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-20, -5, 22, 4);

    // Cockpit visor
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.moveTo(r.facing > 0 ? 6 : -6, -13);
    ctx.lineTo(r.facing > 0 ? 22 : -22, -6);
    ctx.lineTo(r.facing > 0 ? 6 : -6, -4);
    ctx.closePath();
    ctx.fill();

    // Sensor mast & radar dish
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

    // 6-Wheel Articulated Bogie Suspension (3 visible pairs on side view, rendered with twin rims!)
    const wheelXs = [-20, 0, 20];
    for (let i = 0; i < wheelXs.length; i++) {
      const wx = wheelXs[i];
      const wy = 9 + Math.sin(r.wheelPhase + i) * 0.8;
      // Strut
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wx, 2);
      ctx.lineTo(wx, wy);
      ctx.stroke();

      // Tire
      ctx.fillStyle = '#182230';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(wx, wy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating spokes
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
