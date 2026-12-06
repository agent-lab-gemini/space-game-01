// Procedural HTML5 Canvas 2D renderer for Space Mode (Orbital & True 3D Cockpit), offscreen-baked planets, volumetric nebulae, and Tactical Minimap.

import { mulberry32, Noise2D, hexToRgb, rgbToCss, clamp, lerp, angleDiff, wrapAngle } from './rng.js';
import { BIOMES } from './galaxy.js';
import { getComputedStats } from './upgrades.js';

export class SpaceRenderer {
  constructor() {
    this.planetCache = new Map();
    this.moonCache = new Map();
    this.nebulaCache = new Map();
    this.starLayers = this._buildStarLayers();
    this.fgDustLayer = this._buildForegroundDust();
    this.skyboxStars3D = this._buildSkyboxStars3D();
    this.streamStars3D = this._buildStreamStars3D();
  }

  _buildStarLayers() {
    const rng = mulberry32(991042);
    const colors = ['#ffffff', '#d9eeff', '#bfe3ff', '#fff0cf', '#ffd3a8', '#b8d4ff'];
    const layers = [
      { parallax: 0.05, stars: [] },
      { parallax: 0.13, stars: [] },
      { parallax: 0.27, stars: [] },
    ];
    const counts = [220, 145, 90];
    for (let l = 0; l < layers.length; l++) {
      for (let i = 0; i < counts[l]; i++) {
        layers[l].stars.push({
          x: rng() * 2400,
          y: rng() * 1600,
          r: l === 0 ? 0.6 + rng() * 0.9 : l === 1 ? 0.9 + rng() * 1.2 : 1.1 + rng() * 1.65,
          alpha: 0.35 + rng() * 0.65,
          phase: rng() * Math.PI * 2,
          speed: 0.8 + rng() * 2.2,
          color: colors[Math.floor(rng() * colors.length)],
        });
      }
    }
    return layers;
  }

  _buildForegroundDust() {
    const rng = mulberry32(441923);
    const motes = [];
    for (let i = 0; i < 42; i++) {
      motes.push({
        x: rng() * 2400,
        y: rng() * 1600,
        r: 1.0 + rng() * 1.9,
        alpha: 0.12 + rng() * 0.18,
        color: rng() < 0.5 ? '#8ce8ff' : '#d8c8ff',
      });
    }
    return motes;
  }

  _buildSkyboxStars3D() {
    const rng = mulberry32(731099);
    const colors = ['#ffffff', '#e0f2ff', '#b8ddff', '#fff1d0', '#ffd0a4', '#d9c2ff'];
    const stars = [];
    for (let i = 0; i < 440; i++) {
      const az = rng() * Math.PI * 2;
      // Concentrate ~45% of stars gently along a tilted galactic band
      const inBand = i < 200;
      const el = inBand
        ? (rng() - 0.5) * 0.42 + Math.sin(az + 0.8) * 0.28
        : Math.asin(clamp((rng() * 2 - 1) * 0.96, -1, 1));
      const ce = Math.cos(el);
      stars.push({
        x: Math.cos(az) * ce,
        y: Math.sin(az) * ce,
        z: Math.sin(el),
        r: inBand ? 0.65 + rng() * 1.35 : 0.75 + rng() * 1.5,
        alpha: 0.32 + rng() * 0.68,
        phase: rng() * Math.PI * 2,
        speed: 0.9 + rng() * 2.4,
        color: colors[Math.floor(rng() * colors.length)],
        bright: rng() < 0.12,
      });
    }
    return stars;
  }

  _buildStreamStars3D() {
    const rng = mulberry32(512881);
    const colors = ['#e6f8ff', '#a8e6ff', '#ffffff', '#d8c6ff', '#ffe3be'];
    const pts = [];
    for (let i = 0; i < 185; i++) {
      pts.push({
        ox: rng() * 1200,
        oy: rng() * 1200,
        z: (rng() - 0.5) * 440,
        r: 0.8 + rng() * 1.45,
        alpha: 0.35 + rng() * 0.55,
        color: colors[Math.floor(rng() * colors.length)],
      });
    }
    return pts;
  }

  getNebulaCanvas(system) {
    if (this.nebulaCache.has(system.id)) return this.nebulaCache.get(system.id);
    const w = 960;
    const h = 640;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');

    ctx.fillStyle = '#040711';
    ctx.fillRect(0, 0, w, h);

    const rng = mulberry32(system.seed ^ 0x55aa12);
    const cols = system.star.nebula || ['#0c2744', '#163c5e', '#24224a'];

    // Soft volumetric nebula clouds
    for (let i = 0; i < 16; i++) {
      const cx = rng() * w;
      const cy = rng() * h;
      const rad = 130 + rng() * 260;
      const col = hexToRgb(cols[i % cols.length]);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, rgbToCss(col.r, col.g, col.b, 0.24));
      grad.addColorStop(0.5, rgbToCss(col.r, col.g, col.b, 0.1));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.25, rad * 0.78, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle cosmic dust ribbons
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 6; i++) {
      const col = hexToRgb(cols[(i + 1) % cols.length]);
      const g = ctx.createLinearGradient(0, rng() * h, w, rng() * h);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, rgbToCss(col.r + 35, col.g + 45, col.b + 55, 0.11));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';

    this.nebulaCache.set(system.id, off);
    return off;
  }

  getPlanetCanvas(body) {
    if (this.planetCache.has(body.id)) return this.planetCache.get(body.id);
    const biome = BIOMES[body.biomeKey] || BIOMES.TERRESTRIAL;
    const size = Math.max(96, Math.min(220, Math.round(body.radius * 3.1)));
    const half = size / 2;
    const r = half * 0.84;

    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d');

    const noise = new Noise2D(body.seed);
    const pal = biome.palette.map(hexToRgb);
    const isGas = body.kind === 'GAS_GIANT';
    const isVolcanic = body.biomeKey === 'VOLCANIC';
    const isBiolume = body.biomeKey === 'BIOLUME';
    const isCrystal = body.biomeKey === 'CRYSTALLINE';
    const isFrozen = body.biomeKey === 'FROZEN';
    const isStormWreck = body.biomeKey === 'STORM_WRECK';
    const isToxic = body.biomeKey === 'TOXIC';

    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let py = 0; py < size; py++) {
      const dy = (py - half) / r;
      for (let px = 0; px < size; px++) {
        const dx = (px - half) / r;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;

        const dz = Math.sqrt(1 - d2);
        // Spherical distortion for authentic globe texture wrap
        const sx = dx / (dz + 0.55);
        const sy = dy / (dz + 0.55);

        let n;
        if (isGas) {
          const swirl = noise.fbm(sx * 2.1, sy * 2.1, 3) * 0.45;
          n = 0.5 + 0.48 * Math.sin(sy * 8.5 + swirl * 6.0) + (noise.fbm(sx * 3.5, sy * 6.5, 3) - 0.5) * 0.35;
          n = clamp(n, 0, 1);
        } else {
          n = noise.fbm(sx * 2.5 + 3.1, sy * 2.5 - 1.7, 4);
          if (isCrystal) {
            n = Math.abs(n * 2 - 1);
          } else if (isFrozen) {
            // Glacial ice plates with sharp fissure ridges
            const ridge = 1 - Math.abs(noise.fbm(sx * 4.2, sy * 4.2, 3) * 2 - 1);
            n = clamp(n * 0.65 + ridge * 0.45, 0, 1);
          } else if (isStormWreck || isToxic) {
            // Swirling cyclonic storm bands
            const sw = noise.fbm(sx * 2.8 + sy * 1.4, sy * 3.2 - sx * 1.1, 4);
            n = clamp(n * 0.5 + sw * 0.5, 0, 1);
          }
        }

        // Palette interpolation across 4 stops
        const scaled = clamp(n, 0, 0.999) * 3;
        const idx = Math.floor(scaled);
        const f = scaled - idx;
        const cA = pal[idx];
        const cB = pal[Math.min(3, idx + 1)];

        let cr = lerp(cA.r, cB.r, f);
        let cg = lerp(cA.g, cB.g, f);
        let cb = lerp(cA.b, cB.b, f);

        // Polar ice caps on terrestrial/frozen worlds
        if (!isGas && (body.biomeKey === 'TERRESTRIAL' || isFrozen) && Math.abs(dy) > (isFrozen ? 0.52 : 0.74) + (n - 0.5) * 0.14) {
          cr = lerp(cr, 232, 0.78);
          cg = lerp(cg, 246, 0.78);
          cb = lerp(cb, 255, 0.78);
        }

        // Biome signature orbital glow veins
        if (isVolcanic && n > 0.62) {
          const glow = clamp((n - 0.62) * 4.8, 0, 1);
          cr = lerp(cr, 255, glow);
          cg = lerp(cg, 145, glow * 0.85);
          cb = lerp(cb, 42, glow * 0.4);
        } else if (isBiolume && n > 0.63) {
          const glow = clamp((n - 0.63) * 4.5, 0, 1);
          cr = lerp(cr, 80, glow * 0.5);
          cg = lerp(cg, 255, glow);
          cb = lerp(cb, 195, glow * 0.9);
        } else if (isCrystal && n > 0.68) {
          const glow = clamp((n - 0.68) * 4.2, 0, 1);
          cr = lerp(cr, 224, glow * 0.8);
          cg = lerp(cg, 175, glow * 0.7);
          cb = lerp(cb, 255, glow);
        } else if (isStormWreck && n > 0.72) {
          const arc = clamp((n - 0.72) * 5, 0, 1);
          cr = lerp(cr, 130, arc * 0.7);
          cg = lerp(cg, 230, arc * 0.9);
          cb = lerp(cb, 255, arc);
        }

        // Subtle cloud wisps on terrestrial/biolume
        if (body.biomeKey === 'TERRESTRIAL' || body.biomeKey === 'BIOLUME') {
          const cl = noise.fbm(sx * 3.8 + 11.4, sy * 2.2 - 7.3, 3);
          if (cl > 0.62) {
            const ca = clamp((cl - 0.62) * 2.1, 0, 0.65);
            cr = lerp(cr, 238, ca);
            cg = lerp(cg, 248, ca);
            cb = lerp(cb, 255, ca);
          }
        }

        // Soft top-left base shading (directional star shadow overlay applied in world space too)
        const limb = Math.pow(dz, 0.35);
        cr *= (0.45 + 0.58 * limb);
        cg *= (0.45 + 0.58 * limb);
        cb *= (0.45 + 0.58 * limb);

        // Fresnel atmospheric rim tint
        const atmoRgb = hexToRgb(biome.atmo);
        const rim = Math.pow(1 - dz, 2.8) * 0.72;
        cr = lerp(cr, atmoRgb.r, rim);
        cg = lerp(cg, atmoRgb.g, rim);
        cb = lerp(cb, atmoRgb.b, rim);

        // Edge anti-aliasing
        const edgeAlpha = clamp((1 - Math.sqrt(d2)) * r * 0.9, 0, 1);

        const o = (py * size + px) * 4;
        data[o] = clamp(cr, 0, 255);
        data[o + 1] = clamp(cg, 0, 255);
        data[o + 2] = clamp(cb, 0, 255);
        data[o + 3] = Math.round(edgeAlpha * 255);
      }
    }

    ctx.putImageData(img, 0, 0);

    // Outer atmospheric halo glow
    const atmoRgb = hexToRgb(biome.atmo);
    const halo = ctx.createRadialGradient(half, half, r * 0.88, half, half, half);
    halo.addColorStop(0, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.34));
    halo.addColorStop(0.55, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.1));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    this.planetCache.set(body.id, off);
    return off;
  }

  renderSpace(ctx, w, h, game) {
    const { space, currentSystem, time, warpAnim } = game;
    const cam = space.camera;

    // 1. Pre-baked nebula backdrop with subtle 3D parallax drift
    const neb = this.getNebulaCanvas(currentSystem);
    const padX = Math.max(48, w * 0.08);
    const padY = Math.max(36, h * 0.08);
    const nebOx = clamp(-cam.x * 0.025, -padX * 0.85, padX * 0.85);
    const nebOy = clamp(-cam.y * 0.025, -padY * 0.85, padY * 0.85);
    ctx.drawImage(neb, -padX + nebOx, -padY + nebOy, w + padX * 2, h + padY * 2);

    // 2. Parallax spectral starfield (3 depth tiers)
    for (const layer of this.starLayers) {
      const ox = -cam.x * layer.parallax;
      const oy = -cam.y * layer.parallax;
      for (const s of layer.stars) {
        const sx = ((s.x + ox) % w + w) % w;
        const sy = ((s.y + oy) % h + h) % h;
        const tw = 0.65 + 0.35 * Math.sin(time * s.speed + s.phase);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = s.alpha * tw;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 3. World-space transform
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // 3b. Volumetric ambient starlight wash across the orbital plane
    const starGlowRgb = hexToRgb(currentSystem.star.glow || '#ff9d3b');
    const starWash = ctx.createRadialGradient(0, 0, currentSystem.star.radius * 0.5, 0, 0, 1450);
    starWash.addColorStop(0, rgbToCss(starGlowRgb.r, starGlowRgb.g, starGlowRgb.b, 0.22));
    starWash.addColorStop(0.32, rgbToCss(starGlowRgb.r, starGlowRgb.g, starGlowRgb.b, 0.08));
    starWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = starWash;
    ctx.beginPath();
    ctx.arc(0, 0, 1450, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Orbital guide rings
    for (const body of currentSystem.bodies) {
      const isSelected = space.selectedBodyId === body.id;
      ctx.strokeStyle = isSelected
        ? 'rgba(56, 232, 255, 0.32)'
        : body.kind === 'RELAY' || body.kind === 'GATE'
          ? 'rgba(196, 133, 255, 0.20)'
          : 'rgba(120, 175, 230, 0.11)';
      ctx.lineWidth = (isSelected ? 1.6 : 1) / cam.zoom;
      ctx.setLineDash(body.kind === 'DERELICT' ? [6 / cam.zoom, 8 / cam.zoom] : []);
      ctx.beginPath();
      ctx.arc(0, 0, body.orbitRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 5. Central Star (or Pulsar / Binary / Singularity) & Interactive Corona Skim Zone
    this._renderStar(ctx, currentSystem.star, time, space.solarFlare);
    this._renderCoronaZone(ctx, currentSystem.star, space, time, cam.zoom);

    // 5b. Deep-space Comets with anti-solar ion tails
    if (currentSystem.comets && currentSystem.comets.length) {
      for (const c of currentSystem.comets) {
        this._renderComet(ctx, c);
      }
    }

    // 6. Solar Flare shockwave if active
    if (space.solarFlare.active) {
      const f = space.solarFlare;
      ctx.save();
      ctx.strokeStyle = f.phase === 'WARN'
        ? `rgba(255, 179, 71, ${0.28 + 0.25 * Math.sin(time * 16)})`
        : `rgba(255, 145, 70, ${clamp(1 - f.radius / 1350, 0.1, 0.72)})`;
      ctx.lineWidth = f.phase === 'WARN' ? 3 : 16;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Asteroids
    this._renderAsteroids(ctx, currentSystem.asteroids, time, space.miningTarget);

    // 8. Planets, Gas Giants, Derelicts, Harmonic Relays, Silent Reach Gate
    for (const body of currentSystem.bodies) {
      this._renderBody(ctx, body, time, cam.zoom, space.selectedBodyId === body.id, game.state.relaysDecoded, space);
    }

    // 8b. Active Manual Scan Radar Pulses
    if (space.scanPulses && space.scanPulses.length) {
      for (const sp of space.scanPulses) {
        const a = clamp(sp.life / sp.maxLife, 0, 1);
        const rgb = hexToRgb(sp.color || '#38e8ff');
        ctx.save();
        ctx.strokeStyle = rgbToCss(rgb.r, rgb.g, rgb.b, a * 0.85);
        ctx.lineWidth = (2.6 / cam.zoom) * (0.4 + 0.6 * a);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = rgbToCss(rgb.r, rgb.g, rgb.b, a * 0.22);
        ctx.lineWidth = 8 / cam.zoom;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(4, sp.r - 4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 9. Ancient Sentinel Drones
    for (const sen of currentSystem.sentinels) {
      this._renderSentinel(ctx, sen, time);
    }

    // 10. Magnetized floating mineral pickups
    for (const p of space.pickups) {
      const col = p.type === 'isotopes' ? '#c485ff' : p.type === 'crystals' ? '#38e8ff' : '#ffb347';
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 11. Autopilot waypoint line
    if (space.autopilot) {
      const ap = space.autopilot;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.42)';
      ctx.lineWidth = 1.5 / cam.zoom;
      ctx.setLineDash([8 / cam.zoom, 6 / cam.zoom]);
      ctx.beginPath();
      ctx.moveTo(space.ship.x, space.ship.y);
      ctx.lineTo(ap.x, ap.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#38e8ff';
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 9 / cam.zoom, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 11b. Planetary Gravity Slingshot Well & Cyan Gravity-Assist Arc
    if (space.slingshot && (space.slingshot.active || space.slingshot.arcPoints.length > 1)) {
      this._renderGravitySlingshot(ctx, space, time, cam.zoom);
    }

    // 12. Space particles (thruster exhaust, mining sparks, scan rings)
    for (const pt of space.particles) {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 13. Active Plasma Extraction Beam / Fuel Skimmer Beam
    if (space.beamActive && space.beamTargetPos) {
      this._renderBeam(ctx, space.ship, space.beamTargetPos, space.beamKind, time);
    }

    // 14. Player Ship ASTRALIS-IV
    this._renderShip(ctx, space.ship, time, space.scanningBodyId !== null);

    // 15. Floating telemetry popups
    ctx.font = `600 ${Math.round(13 / cam.zoom)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    for (const ft of space.floatTexts) {
      const a = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillStyle = ft.color;
      ctx.globalAlpha = a;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 15a. Foreground parallax space-dust layer for 3D depth separation
    if (this.fgDustLayer) {
      const fgOx = -cam.x * 1.18 * cam.zoom;
      const fgOy = -cam.y * 1.18 * cam.zoom;
      for (const m of this.fgDustLayer) {
        const sx = ((m.x + fgOx) % w + w) % w;
        const sy = ((m.y + fgOy) % h + h) % h;
        ctx.fillStyle = m.color;
        ctx.globalAlpha = m.alpha;
        ctx.beginPath();
        ctx.arc(sx, sy, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 15b. On-Screen Directional Waypoint Arrows (Objective & Selected Target)
    if (game.mode !== 'TITLE') {
      this._renderSpaceWaypoints(ctx, w, h, game);
      this._renderSpaceTelemetryOverlays(ctx, w, h, space, time, false);
    }

    // 16. Warp Jump Hyperspace Streak Effect
    if (warpAnim.active) {
      this._renderWarpOverlay(ctx, w, h, warpAnim.progress);
    }
  }

  _renderComet(ctx, c) {
    const antiAngle = Math.atan2(c.y, c.x);
    const tailLen = c.tailLen || 110;
    const tx = c.x + Math.cos(antiAngle) * tailLen;
    const ty = c.y + Math.sin(antiAngle) * tailLen;
    ctx.save();
    const grad = ctx.createLinearGradient(c.x, c.y, tx, ty);
    grad.addColorStop(0, 'rgba(180, 245, 255, 0.85)');
    grad.addColorStop(0.35, 'rgba(56, 232, 255, 0.35)');
    grad.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.fillStyle = '#e8fbff';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ================= TRUE 3D PERSPECTIVE COCKPIT VIEW =================
  renderCockpit(ctx, w, h, game) {
    const { space, currentSystem, time, warpAnim } = game;
    const ship = space.ship;
    const fx = Math.cos(ship.angle);
    const fy = Math.sin(ship.angle);
    const rx = -fy;
    const ry = fx;
    const roll = ship.roll || 0;
    const pitch = ship.pitch || 0;
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const hcX = w * 0.5;
    const hcY = h * 0.435;
    const focal = Math.min(w, h) * 0.88;

    const projectDir = (dx, dy, dz) => {
      const cz0 = dx * fx + dy * fy;
      const cx0 = dx * rx + dy * ry;
      const cy0 = dz;
      const cy1 = cy0 * cp - cz0 * sp;
      const cz1 = cy0 * sp + cz0 * cp;
      if (cz1 <= 0.06) return null;
      const cx2 = cx0 * cr - cy1 * sr;
      const cy2 = cx0 * sr + cy1 * cr;
      return {
        sx: hcX + (cx2 / cz1) * focal,
        sy: hcY - (cy2 / cz1) * focal,
        cz: cz1,
      };
    };

    const projectWorld = (wx, wy, wz = 0, nearClip = 14) => {
      const dx = wx - ship.x;
      const dy = wy - ship.y;
      const dz = wz;
      const cz0 = dx * fx + dy * fy;
      const cx0 = dx * rx + dy * ry;
      const cy0 = dz;
      const cy1 = cy0 * cp - cz0 * sp;
      const cz1 = cy0 * sp + cz0 * cp;
      if (cz1 <= nearClip) return null;
      const cx2 = cx0 * cr - cy1 * sr;
      const cy2 = cx0 * sr + cy1 * cr;
      return {
        sx: hcX + (cx2 / cz1) * focal,
        sy: hcY - (cy2 / cz1) * focal,
        cz: cz1,
        cx: cx2,
        cy: cy2,
        dist: Math.hypot(dx, dy, dz),
      };
    };

    // 1. Deep space + 360-degree rolling nebula skybox
    ctx.fillStyle = '#030610';
    ctx.fillRect(0, 0, w, h);

    const neb = this.getNebulaCanvas(currentSystem);
    ctx.save();
    ctx.translate(hcX, hcY);
    ctx.rotate(-roll);
    const skySpan = Math.max(w * 2.2, 2200);
    const skyH = Math.max(h * 1.45, 1050);
    const yawNorm = ((ship.angle / (Math.PI * 2)) % 1 + 1) % 1;
    const panX = -yawNorm * skySpan;
    const pitchShiftY = pitch * focal * 0.72;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(neb, panX - skySpan * 0.5, -skyH * 0.5 + pitchShiftY, skySpan, skyH);
    ctx.drawImage(neb, panX + skySpan * 0.5, -skyH * 0.5 + pitchShiftY, skySpan, skyH);
    ctx.drawImage(neb, panX - skySpan * 1.5, -skyH * 0.5 + pitchShiftY, skySpan, skyH);

    // Subtle volumetric galactic dust band tilted across the skybox
    const cols = currentSystem.star.nebula || ['#0c2744', '#163c5e', '#24224a'];
    const bandRgb = hexToRgb(cols[1] || '#163c5e');
    ctx.rotate(0.26);
    const band = ctx.createLinearGradient(0, -h * 0.45, 0, h * 0.45);
    band.addColorStop(0, 'rgba(0,0,0,0)');
    band.addColorStop(0.45, rgbToCss(bandRgb.r, bandRgb.g, bandRgb.b, 0.24));
    band.addColorStop(0.55, rgbToCss(bandRgb.r, bandRgb.g, bandRgb.b, 0.18));
    band.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = band;
    ctx.fillRect(-w, -h * 0.5, w * 2, h);
    ctx.restore();

    // 2. True 3D unit-sphere skybox stars
    for (const s of this.skyboxStars3D) {
      const p = projectDir(s.x, s.y, s.z);
      if (!p || p.sx < -12 || p.sx > w + 12 || p.sy < -12 || p.sy > h + 12) continue;
      const tw = 0.65 + 0.35 * Math.sin(time * s.speed + s.phase);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.alpha * tw;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.bright) {
        ctx.globalAlpha = s.alpha * tw * 0.28;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, s.r * 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 3. 3D Volumetric streaming space-dust / starfield reacting to ship velocity
    const box = 1200;
    const halfBox = box * 0.5;
    const shipSpd = ship.speed || Math.hypot(ship.vx, ship.vy);
    const streakScale = clamp(shipSpd / 280, 0, 1.35) * 0.14;
    for (const pt of this.streamStars3D) {
      const rxw = (((pt.ox - ship.x) % box) + box) % box - halfBox;
      const ryw = (((pt.oy - ship.y) % box) + box) % box - halfBox;
      const wx = ship.x + rxw;
      const wy = ship.y + ryw;
      const p = projectWorld(wx, wy, pt.z, 28);
      if (!p || p.sx < -40 || p.sx > w + 40 || p.sy < -40 || p.sy > h + 40) continue;

      const depthFade = clamp(1 - p.cz / 720, 0.08, 1) * clamp((p.cz - 28) / 80, 0, 1);
      const rad = clamp((pt.r * 165) / p.cz, 0.5, 3.2);

      if (shipSpd > 22) {
        const prev = projectWorld(wx - ship.vx * streakScale, wy - ship.vy * streakScale, pt.z, 22);
        if (prev) {
          ctx.strokeStyle = pt.color;
          ctx.globalAlpha = pt.alpha * depthFade * 0.72;
          ctx.lineWidth = Math.max(0.8, rad * 0.85);
          ctx.beginPath();
          ctx.moveTo(prev.sx, prev.sy);
          ctx.lineTo(p.sx, p.sy);
          ctx.stroke();
          continue;
        }
      }
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = pt.alpha * depthFade;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Perspective 3D Ecliptic Orbit Arcs (subtle spatial orientation cues)
    const obj = game.getActiveObjective ? game.getActiveObjective() : null;
    const objBody = obj && obj.targetBody ? obj.targetBody : null;
    for (const body of currentSystem.bodies) {
      const isObj = objBody && objBody.id === body.id;
      const isSel = space.selectedBodyId === body.id;
      if (!isObj && !isSel && body.kind !== 'PLANET' && body.kind !== 'GAS_GIANT') continue;
      ctx.save();
      ctx.strokeStyle = isObj
        ? 'rgba(196, 133, 255, 0.30)'
        : isSel
          ? 'rgba(56, 232, 255, 0.28)'
          : 'rgba(110, 165, 220, 0.09)';
      ctx.lineWidth = isObj || isSel ? 1.5 : 1;
      const segs = 56;
      const bz = body.elevation || 0;
      let started = false;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = projectWorld(Math.cos(a) * body.orbitRadius, Math.sin(a) * body.orbitRadius, bz, 30);
        if (p && p.sx > -w && p.sx < w * 2 && p.sy > -h && p.sy < h * 2) {
          if (!started) {
            ctx.moveTo(p.sx, p.sy);
            started = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. Gather & Depth-Sort All 3D Celestial Objects
    const starProj = projectWorld(0, 0, 0, 20);
    const items = [];

    if (starProj) {
      const sr = (currentSystem.star.radius * 1.48 / starProj.cz) * focal;
      items.push({ kind: 'STAR', cz: starProj.cz, proj: starProj, r: sr, star: currentSystem.star });
    }

    for (const body of currentSystem.bodies) {
      const bz = body.elevation || 0;
      const p = projectWorld(body.x, body.y, bz, 22);
      if (p) {
        const scaleMult = body.kind === 'PLANET' || body.kind === 'GAS_GIANT' ? 1.68 : 1.45;
        const pr = (body.radius * scaleMult / p.cz) * focal;
        items.push({ kind: 'BODY', cz: p.cz, proj: p, r: pr, body, wz: bz });
      }
      if (body.moons && body.moons.length) {
        for (const m of body.moons) {
          const mz = bz + (m.elevation || 0);
          const mp = projectWorld(m.x, m.y, mz, 18);
          if (mp) {
            const mr = (m.radius * 1.6 / mp.cz) * focal;
            items.push({ kind: 'MOON', cz: mp.cz, proj: mp, r: mr, moon: m, parent: body, wz: mz });
          }
        }
      }
    }

    if (currentSystem.comets && currentSystem.comets.length) {
      for (const c of currentSystem.comets) {
        const cz0 = c.elevation || 22;
        const cpj = projectWorld(c.x, c.y, cz0, 20);
        if (cpj) {
          items.push({ kind: 'COMET', cz: cpj.cz, proj: cpj, comet: c, wz: cz0 });
        }
      }
    }

    for (let i = 0; i < currentSystem.asteroids.length; i++) {
      const ast = currentSystem.asteroids[i];
      if (ast.depleted) continue;
      const az = ((i % 7) - 3) * 14;
      const ap = projectWorld(ast.x, ast.y, az, 16);
      if (ap && ap.sx > -140 && ap.sx < w + 140 && ap.sy > -140 && ap.sy < h + 140) {
        const ar = (ast.radius * 1.32 / ap.cz) * focal;
        items.push({ kind: 'ASTEROID', cz: ap.cz, proj: ap, r: ar, ast });
      }
    }

    for (const sen of currentSystem.sentinels) {
      const spj = projectWorld(sen.x, sen.y, 12, 16);
      if (spj) {
        const sr = (18 / spj.cz) * focal;
        items.push({ kind: 'SENTINEL', cz: spj.cz, proj: spj, r: sr, sen });
      }
    }

    for (const pk of space.pickups) {
      const ppj = projectWorld(pk.x, pk.y, 0, 14);
      if (ppj) {
        items.push({ kind: 'PICKUP', cz: ppj.cz, proj: ppj, pk });
      }
    }

    // Back-to-front painter's sort
    items.sort((a, b) => b.cz - a.cz);

    const projectedBodies = [];

    for (const item of items) {
      if (item.kind === 'STAR') {
        this._renderCockpitStar3D(ctx, item, time, space.solarFlare);
      } else if (item.kind === 'BODY') {
        const b = item.body;
        const p = item.proj;
        const pr = clamp(item.r, 4, Math.max(w, h) * 0.95);
        projectedBodies.push({ body: b, sx: p.sx, sy: p.sy, r: pr, dist: p.dist, cz: item.cz });

        if (b.kind === 'PLANET' || b.kind === 'GAS_GIANT') {
          this._renderCockpitPlanet3D(ctx, item, pr, starProj, currentSystem.star, { fx, fy, rx, ry, cr, sr, cp, sp, roll });
        } else {
          ctx.save();
          ctx.translate(p.sx, p.sy);
          const s = clamp(pr / Math.max(12, b.radius), 0.22, 6.5);
          ctx.scale(s, s);
          if (b.kind === 'DERELICT') {
            this._renderDerelict(ctx, b, time);
          } else if (b.kind === 'RELAY') {
            this._renderRelay(ctx, b, time, game.state.relaysDecoded.includes(b.relayIndex));
          } else if (b.kind === 'GATE') {
            this._renderGate(ctx, b, time, game.state.relaysDecoded.length >= 5);
          }
          ctx.restore();
        }
      } else if (item.kind === 'MOON') {
        const p = item.proj;
        const mr = clamp(item.r, 1.8, 95);
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.fillStyle = item.moon.color || '#b8c4d4';
        ctx.beginPath();
        ctx.arc(0, 0, mr, 0, Math.PI * 2);
        ctx.fill();
        // Directional crescent shade
        const lx = -item.moon.x;
        const ly = -item.moon.y;
        const lcamX = lx * rx + ly * ry;
        const lcamZ = lx * fx + ly * fy;
        const lightAngle = Math.atan2(lcamZ * 0.15, lcamX);
        ctx.rotate(lightAngle + roll);
        const mg = ctx.createLinearGradient(mr * 0.5, 0, -mr, 0);
        mg.addColorStop(0, 'rgba(255,255,255,0.16)');
        mg.addColorStop(0.55, 'rgba(4,8,18,0.45)');
        mg.addColorStop(1, 'rgba(2,5,12,0.88)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, mr * 1.02, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (item.kind === 'COMET') {
        const c = item.comet;
        const antiA = Math.atan2(c.y, c.x);
        const tailEnd = projectWorld(
          c.x + Math.cos(antiA) * (c.tailLen || 130),
          c.y + Math.sin(antiA) * (c.tailLen || 130),
          item.wz,
          14,
        );
        const p = item.proj;
        const crd = clamp((10 / p.cz) * focal, 2, 16);
        ctx.save();
        if (tailEnd) {
          const tg = ctx.createLinearGradient(p.sx, p.sy, tailEnd.sx, tailEnd.sy);
          tg.addColorStop(0, 'rgba(195, 248, 255, 0.85)');
          tg.addColorStop(0.4, 'rgba(56, 232, 255, 0.35)');
          tg.addColorStop(1, 'rgba(56, 232, 255, 0)');
          ctx.strokeStyle = tg;
          ctx.lineWidth = Math.max(1.5, crd * 1.3);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(tailEnd.sx, tailEnd.sy);
          ctx.stroke();
        }
        ctx.fillStyle = '#e8fcff';
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, crd, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (item.kind === 'ASTEROID') {
        const ast = item.ast;
        const p = item.proj;
        const scale = clamp(item.r / Math.max(10, ast.radius), 0.14, 4.2);
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.rotate(ast.rot + time * ast.rotSpeed + roll);
        ctx.scale(scale, scale);
        ctx.beginPath();
        ast.verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
        ctx.closePath();
        const fill = ast.resourceType === 'isotopes' ? '#3d255e' : ast.resourceType === 'crystals' ? '#1e3c59' : '#403832';
        const stroke = ast.resourceType === 'isotopes' ? '#c485ff' : ast.resourceType === 'crystals' ? '#38e8ff' : '#a89686';
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = space.miningTarget && space.miningTarget.id === ast.id ? 2.6 : 1.3;
        ctx.stroke();
        if (ast.resourceType !== 'ore') {
          ctx.fillStyle = stroke;
          ctx.beginPath();
          ctx.moveTo(-ast.radius * 0.25, -ast.radius * 0.2);
          ctx.lineTo(ast.radius * 0.35, -ast.radius * 0.05);
          ctx.lineTo(ast.radius * 0.08, ast.radius * 0.32);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (item.kind === 'SENTINEL') {
        const p = item.proj;
        const s = clamp(item.r / 16, 0.25, 3.5);
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.scale(s, s);
        this._renderSentinel(ctx, { ...item.sen, x: 0, y: 0 }, time);
        ctx.restore();
      } else if (item.kind === 'PICKUP') {
        const p = item.proj;
        const col = item.pk.type === 'isotopes' ? '#c485ff' : item.pk.type === 'crystals' ? '#38e8ff' : '#ffb347';
        const pr = clamp((8 / p.cz) * focal, 2, 10);
        ctx.save();
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    space.cockpitProjectedBodies = projectedBodies;

    // 6. Wing-mounted Twin Plasma Extraction / Skim Beams & Active Quantum Scan Grid
    if (space.beamActive && space.beamTargetPos) {
      const bp = projectWorld(space.beamTargetPos.x, space.beamTargetPos.y, 0, 14);
      if (bp) {
        const mainCol = space.beamKind === 'SKIM' ? '#3ef5a3' : '#38e8ff';
        const coreCol = space.beamKind === 'SKIM' ? '#dbffef' : '#ffffff';
        const emitters = [
          { x: w * 0.14, y: h * 0.80 },
          { x: w * 0.86, y: h * 0.80 },
        ];
        ctx.save();
        for (const em of emitters) {
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 6 + Math.sin(time * 42) * 1.6;
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.moveTo(em.x, em.y);
          ctx.lineTo(bp.sx, bp.sy);
          ctx.stroke();

          ctx.strokeStyle = coreCol;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.moveTo(em.x, em.y);
          ctx.lineTo(bp.sx, bp.sy);
          ctx.stroke();
        }
        ctx.fillStyle = mainCol;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.arc(bp.sx, bp.sy, 11 + Math.sin(time * 32) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (space.scanningBodyId) {
      const scanProj = projectedBodies.find((pb) => pb.body.id === space.scanningBodyId);
      if (scanProj) {
        const { sx, sy, r, body } = scanProj;
        const pct = Math.round(body.scanProgress * 100);
        const pulseT = (time * 2.1) % 1;
        ctx.save();
        // Converging quantum telemetry beams from canopy emitters
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(w * 0.18, h * 0.81);
        ctx.lineTo(sx, sy);
        ctx.moveTo(w * 0.82, h * 0.81);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Expanding holographic echo ring
        ctx.strokeStyle = `rgba(62, 245, 163, ${(1 - pulseT) * 0.85})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(24, r) + pulseT * 42, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp scan progress arc
        const ringR = clamp(r + 14, 28, Math.min(w, h) * 0.38);
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#38e8ff';
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(sx, sy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * body.scanProgress);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#38e8ff';
        ctx.fillText(`QUANTUM SCAN · ${pct}%`, sx, sy - ringR - 10);
        ctx.restore();
      }
    }

    // 6b. Cockpit Corona Plasma-Scoop Particles & Amber Thermal Shimmer
    this._renderCockpitCoronaEffects(ctx, w, h, space, starProj, time);

    // 7. Holographic Canopy Glass Flight HUD (Pitch Ladder, Heading Tape, Target Lock & Steering Chevrons)
    this._renderCockpitGlassHUD(ctx, w, h, game, projectedBodies, hcX, hcY, roll, pitch, focal, obj);

    // 7b. Cockpit Thermal / Corona / Gravity Slingshot Callout Banners
    this._renderSpaceTelemetryOverlays(ctx, w, h, space, time, true);

    // 8. Illuminated High-Tech Diegetic Cockpit Canopy Frame & Bottom Console
    this._renderCockpitConsole(ctx, w, h, game, roll, pitch, obj);

    // 9. Warp Jump Hyperspace Streak Overlay
    if (warpAnim.active) {
      this._renderWarpOverlay(ctx, w, h, warpAnim.progress);
    }
  }

  _renderCockpitStar3D(ctx, item, time, solarFlare) {
    const { sx, sy } = item.proj;
    const star = item.star;
    const pulse = 1 + Math.sin(time * 1.9) * 0.03 + (solarFlare.active && solarFlare.phase === 'WARN' ? 0.08 : 0);
    const r = clamp(item.r * pulse, 10, 320);

    ctx.save();
    ctx.translate(sx, sy);

    if (star.blackHole) {
      const outer = ctx.createRadialGradient(0, 0, r * 0.65, 0, 0, r * 4.2);
      outer.addColorStop(0, 'rgba(210, 155, 255, 0.85)');
      outer.addColorStop(0.28, 'rgba(110, 62, 255, 0.42)');
      outer.addColorStop(0.65, 'rgba(56, 232, 255, 0.12)');
      outer.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(0, 0, r * 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      // Relativistic accretion disk
      ctx.save();
      ctx.rotate(-0.22);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 0 ? 'rgba(225,180,255,0.75)' : 'rgba(56,232,255,0.42)';
        ctx.lineWidth = Math.max(1.5, r * (0.09 - i * 0.02));
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (1.85 + i * 0.35), r * (0.42 + i * 0.1), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#030208';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#efe0ff';
      ctx.lineWidth = Math.max(1.8, r * 0.06);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const glowRgb = hexToRgb(star.glow);
    const midRgb = hexToRgb(star.mid);

    // Wide atmospheric corona glow
    ctx.globalCompositeOperation = 'screen';
    const corona = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 4.6);
    corona.addColorStop(0, rgbToCss(midRgb.r, midRgb.g, midRgb.b, 0.92));
    corona.addColorStop(0.24, rgbToCss(glowRgb.r, glowRgb.g, glowRgb.b, 0.45));
    corona.addColorStop(0.58, rgbToCss(glowRgb.r, glowRgb.g, glowRgb.b, 0.12));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(0, 0, r * 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Crisp horizontal anamorphic starlight flare
    const flareW = r * 5.2;
    const flare = ctx.createLinearGradient(-flareW, 0, flareW, 0);
    flare.addColorStop(0, 'rgba(0,0,0,0)');
    flare.addColorStop(0.38, rgbToCss(midRgb.r, midRgb.g, midRgb.b, 0.25));
    flare.addColorStop(0.5, 'rgba(255,255,255,0.68)');
    flare.addColorStop(0.62, rgbToCss(midRgb.r, midRgb.g, midRgb.b, 0.25));
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(-flareW, -Math.max(2, r * 0.08), flareW * 2, Math.max(4, r * 0.16));

    // Pulsar twin radiation jets
    if (star.pulsar) {
      ctx.save();
      ctx.rotate(time * 0.85);
      for (const dir of [-1, 1]) {
        const jg = ctx.createLinearGradient(0, 0, dir * r * 5.5, 0);
        jg.addColorStop(0, 'rgba(175, 250, 255, 0.78)');
        jg.addColorStop(0.5, 'rgba(56, 232, 255, 0.22)');
        jg.addColorStop(1, 'rgba(56, 232, 255, 0)');
        ctx.fillStyle = jg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dir * r * 5.5, -r * 0.35);
        ctx.lineTo(dir * r * 5.5, r * 0.35);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Photosphere core
    ctx.globalCompositeOperation = 'source-over';
    const sphere = ctx.createRadialGradient(-r * 0.18, -r * 0.18, r * 0.08, 0, 0, r);
    sphere.addColorStop(0, star.core);
    sphere.addColorStop(0.65, star.mid);
    sphere.addColorStop(1, star.glow);
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Binary companion
    if (star.binary) {
      const ba = time * 0.42;
      const bx = Math.cos(ba) * r * 1.85;
      const by = Math.sin(ba) * r * 0.75;
      const br = r * 0.42;
      const bg = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br * 2.4);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.42, star.compColor || '#7ad7ff');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderCockpitPlanet3D(ctx, item, pr, starProj, star, cam) {
    const body = item.body;
    const { sx, sy } = item.proj;
    const biome = BIOMES[body.biomeKey] || BIOMES.TERRESTRIAL;
    const atmoRgb = hexToRgb(biome.atmo || '#38e8ff');

    // Compute 3D light direction from planet to central star (0,0,0) in camera space
    const wx = -body.x;
    const wy = -body.y;
    const wz = -(item.wz || 0);
    const wLen = Math.hypot(wx, wy, wz) || 1;
    const ulx = wx / wLen;
    const uly = wy / wLen;
    const ulz = wz / wLen;

    const lcz0 = ulx * cam.fx + uly * cam.fy;
    const lcx0 = ulx * cam.rx + uly * cam.ry;
    const lcy0 = ulz;
    const lcy1 = lcy0 * cam.cp - lcz0 * cam.sp;
    const lcz1 = lcy0 * cam.sp + lcz0 * cam.cp;
    const lcx2 = lcx0 * cam.cr - lcy1 * cam.sr;
    const lcy2 = lcx0 * cam.sr + lcy1 * cam.cr;

    // 2D screen-space sun direction angle (canvas +Y is down, so negate lcy2)
    const sunScreenAngle = Math.atan2(-lcy2, lcx2);
    // Phase factor: +1 when star is behind planet (backlit crescent/eclipse), -1 when star is behind ship (full lit)
    const phase = clamp(lcz1, -1, 1);

    // Check for Solar Eclipse Corona Halo (planet in front of star along line of sight)
    let eclipseStrength = 0;
    if (starProj && starProj.cz > item.cz) {
      const sep = Math.hypot(sx - starProj.sx, sy - starProj.sy);
      const thresh = pr * 2.45;
      if (sep < thresh) {
        eclipseStrength = clamp(1 - sep / thresh, 0, 1);
      }
    }

    ctx.save();
    ctx.translate(sx, sy);

    // Eclipse blazing corona halo peeking behind planet rim
    if (eclipseStrength > 0.05) {
      const starRgb = hexToRgb(star.mid || '#ffd470');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const ec = ctx.createRadialGradient(0, 0, pr * 0.92, 0, 0, pr * (1.85 + eclipseStrength * 1.15));
      ec.addColorStop(0, rgbToCss(255, 250, 235, 0.78 * eclipseStrength));
      ec.addColorStop(0.28, rgbToCss(starRgb.r, starRgb.g, starRgb.b, 0.48 * eclipseStrength));
      ec.addColorStop(0.65, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.16 * eclipseStrength));
      ec.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ec;
      ctx.beginPath();
      ctx.arc(0, 0, pr * (1.85 + eclipseStrength * 1.15), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Back half of 3D tilted planetary rings
    const ringTilt = (body.ringTilt || 0.25) - cam.roll;
    if (body.hasRings) {
      this._renderCockpitRings3D(ctx, pr, ringTilt, body.ringColor || '#d7c29f', 'BACK', sunScreenAngle);
    }

    // Outer volumetric atmospheric halo glow
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const outerHalo = ctx.createRadialGradient(0, 0, pr * 0.84, 0, 0, pr * 1.38);
    outerHalo.addColorStop(0, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.42));
    outerHalo.addColorStop(0.45, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.14));
    outerHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(0, 0, pr * 1.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // High-res procedural textured planet sprite
    const sprite = this.getPlanetCanvas(body);
    const drawR = pr * 1.2;
    ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);

    // True 3D directional lighting & day/night terminator shadow
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, pr * 1.005, 0, Math.PI * 2);
    ctx.clip();

    ctx.rotate(sunScreenAngle);
    const termShift = lerp(0.58, -0.35, (phase + 1) * 0.5);
    const sh = ctx.createLinearGradient(pr * (termShift + 0.42), 0, pr * (termShift - 1.18), 0);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(0.45, 'rgba(3, 7, 18, 0.34)');
    sh.addColorStop(0.82, 'rgba(2, 4, 12, 0.78)');
    sh.addColorStop(1, 'rgba(1, 3, 9, 0.92)');
    ctx.fillStyle = sh;
    ctx.fillRect(-pr * 1.1, -pr * 1.1, pr * 2.2, pr * 2.2);

    // Sunlit atmospheric limb crescent scattering (Fresnel rim glow!)
    ctx.globalCompositeOperation = 'screen';
    const limb = ctx.createRadialGradient(pr * 0.22, 0, pr * 0.74, 0, 0, pr * 1.02);
    limb.addColorStop(0, 'rgba(0,0,0,0)');
    limb.addColorStop(0.76, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.14));
    limb.addColorStop(0.94, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.72));
    limb.addColorStop(1, 'rgba(255,255,255,0.65)');
    ctx.fillStyle = limb;
    ctx.beginPath();
    ctx.arc(0, 0, pr * 1.01, -Math.PI * 0.58, Math.PI * 0.58);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Front half of 3D tilted planetary rings
    if (body.hasRings) {
      this._renderCockpitRings3D(ctx, pr, ringTilt, body.ringColor || '#d7c29f', 'FRONT', sunScreenAngle);
    }

    ctx.restore();
  }

  _renderCockpitRings3D(ctx, radius, tilt, colorHex, side, sunAngle) {
    const rgb = hexToRgb(colorHex);
    ctx.save();
    ctx.rotate(tilt);
    const startA = side === 'BACK' ? Math.PI : 0;
    const endA = side === 'BACK' ? Math.PI * 2 : Math.PI;
    const bands = [
      { rx: radius * 2.15, ry: radius * 0.44, w: radius * 0.22, a: 0.30 },
      { rx: radius * 1.78, ry: radius * 0.36, w: radius * 0.19, a: 0.48 },
      { rx: radius * 1.46, ry: radius * 0.30, w: radius * 0.12, a: 0.26 },
    ];
    for (const b of bands) {
      ctx.strokeStyle = rgbToCss(rgb.r, rgb.g, rgb.b, b.a);
      ctx.lineWidth = Math.max(1, b.w);
      ctx.beginPath();
      ctx.ellipse(0, 0, b.rx, b.ry, 0, startA, endA);
      ctx.stroke();
    }
    // Cast planet umbra shadow on the back ring opposite sun direction
    if (side === 'BACK') {
      const shadowSide = Math.cos(sunAngle - tilt) >= 0 ? -1 : 1;
      ctx.strokeStyle = 'rgba(2, 5, 14, 0.62)';
      ctx.lineWidth = radius * 0.42;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.75, radius * 0.36, 0, shadowSide > 0 ? Math.PI * 1.15 : Math.PI * 1.55, shadowSide > 0 ? Math.PI * 1.48 : Math.PI * 1.88);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderCockpitGlassHUD(ctx, w, h, game, projectedBodies, hcX, hcY, roll, pitch, focal, obj) {
    const { space, currentSystem, time } = game;
    const ship = space.ship;
    const objBody = obj && obj.targetBody ? obj.targetBody : null;
    const selBody = space.getSelectedBody();

    // 1. Top Heading Compass Tape (cleanly below HTML top bar)
    const tapeY = 76;
    const tapeW = Math.min(400, w * 0.34);
    const headingDeg = (((ship.angle * 180) / Math.PI) % 360 + 360) % 360;
    ctx.save();
    ctx.beginPath();
    ctx.rect(hcX - tapeW * 0.5, tapeY - 14, tapeW, 30);
    ctx.clip();

    ctx.strokeStyle = 'rgba(56, 232, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hcX - tapeW * 0.5, tapeY + 9);
    ctx.lineTo(hcX + tapeW * 0.5, tapeY + 9);
    ctx.stroke();

    const pxPerDeg = 3.2;
    const startDeg = Math.floor((headingDeg - tapeW / (2 * pxPerDeg)) / 15) * 15;
    const endDeg = Math.ceil((headingDeg + tapeW / (2 * pxPerDeg)) / 15) * 15;
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const cardinals = { 0: 'E', 90: 'S', 180: 'W', 270: 'N' };
    for (let d = startDeg; d <= endDeg; d += 15) {
      const tx = hcX + (d - headingDeg) * pxPerDeg;
      const norm = ((d % 360) + 360) % 360;
      const major = norm % 45 === 0;
      ctx.strokeStyle = major ? 'rgba(56, 232, 255, 0.72)' : 'rgba(56, 232, 255, 0.32)';
      ctx.beginPath();
      ctx.moveTo(tx, tapeY + 9);
      ctx.lineTo(tx, tapeY + (major ? 2 : 5));
      ctx.stroke();
      if (major) {
        ctx.fillStyle = cardinals[norm] ? '#38e8ff' : 'rgba(180, 224, 255, 0.72)';
        ctx.fillText(cardinals[norm] || `${norm}`, tx, tapeY - 1);
      }
    }

    // Blips on heading tape for Star and Objective Target
    const drawTapeBlip = (worldX, worldY, col, isDiamond) => {
      const a = Math.atan2(worldY - ship.y, worldX - ship.x);
      const diffDeg = (angleDiff(ship.angle, a) * 180) / Math.PI;
      const bx = hcX + diffDeg * pxPerDeg;
      if (bx < hcX - tapeW * 0.48 || bx > hcX + tapeW * 0.48) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      if (isDiamond) {
        ctx.moveTo(bx, tapeY + 3);
        ctx.lineTo(bx + 4.5, tapeY + 8.5);
        ctx.lineTo(bx, tapeY + 14);
        ctx.lineTo(bx - 4.5, tapeY + 8.5);
        ctx.closePath();
      } else {
        ctx.arc(bx, tapeY + 8.5, 3.5, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    drawTapeBlip(0, 0, currentSystem.star.mid || '#ffd470', false);
    if (objBody) drawTapeBlip(objBody.x, objBody.y, (obj && obj.accent) || '#c485ff', true);
    else if (selBody) drawTapeBlip(selBody.x, selBody.y, '#38e8ff', true);
    ctx.restore();

    // Center heading caret & numeric readout
    ctx.save();
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.moveTo(hcX, tapeY + 10);
    ctx.lineTo(hcX - 4.5, tapeY + 16);
    ctx.lineTo(hcX + 4.5, tapeY + 16);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(210, 244, 255, 0.9)';
    ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°`, hcX, tapeY + 28);
    ctx.restore();

    // 2. Holographic Artificial Horizon & Boresight Reticle (rotates with ship.roll)
    ctx.save();
    ctx.translate(hcX, hcY);
    ctx.rotate(-roll);
    const pitchY = pitch * focal * 0.35;

    // Horizon wing ticks
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.34)';
    ctx.lineWidth = 1.4;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * 44, pitchY);
      ctx.lineTo(sgn * 102, pitchY);
      ctx.lineTo(sgn * 102, pitchY + 7);
      ctx.stroke();

      // Upper/lower pitch bars
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(sgn * 34, pitchY - 34);
      ctx.lineTo(sgn * 58, pitchY - 34);
      ctx.moveTo(sgn * 34, pitchY + 34);
      ctx.lineTo(sgn * 58, pitchY + 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.34)';
    }
    ctx.restore();

    // Fixed center ship boresight & illuminated aerospace targeting reticle
    const primaryTarget = objBody || selBody;
    const primaryProj = primaryTarget ? projectedBodies.find((pb) => pb.body.id === primaryTarget.id) : null;
    const targetAligned = Boolean(primaryProj && Math.hypot(primaryProj.sx - hcX, primaryProj.sy - hcY) < Math.max(54, primaryProj.r * 1.15));
    const retColor = space.thermalWarning
      ? '#ff6b4a'
      : space.coronaSkimming
        ? '#ffd66b'
        : targetAligned
          ? '#3ef5a3'
          : '#38e8ff';

    ctx.save();
    ctx.translate(hcX, hcY);

    // Outer segmented targeting reticle ring
    const retR = 30;
    ctx.strokeStyle = retColor;
    ctx.globalAlpha = targetAligned ? 0.85 : 0.48;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a0 = i * (Math.PI * 0.5) + 0.34;
      const a1 = (i + 1) * (Math.PI * 0.5) - 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, retR, a0, a1);
      ctx.stroke();
    }

    // Cardinal precision range tick marks
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * (retR - 5), dy * (retR - 5));
      ctx.lineTo(dx * (retR + 6), dy * (retR + 6));
      ctx.stroke();
    }

    // Inner boresight wings + center lock dot
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = retColor;
    ctx.shadowColor = retColor;
    ctx.shadowBlur = targetAligned ? 10 : 6;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-6, 0);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(6, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();

    if (targetAligned) {
      // Rotating lock diamond when target is inside reticle
      ctx.save();
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = '#3ef5a3';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(-9, -9, 18, 18);
      ctx.restore();
    }

    ctx.fillStyle = retColor;
    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Subtle plasma-scoop thermal arc around lower reticle when skimming or hot
    if (space.coronaSkimming || (ship.heat || 0) > 12) {
      const heatFrac = clamp((ship.heat || 0) / 100, 0, 1);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = heatFrac >= 0.9 ? '#ff4d6d' : '#ffb347';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, retR + 7, Math.PI * 0.72, Math.PI * 0.72 + Math.PI * 0.56 * heatFrac);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Projected Canopy Target Brackets & Off-Screen Steering Chevrons
    const consoleTop = h - 168;
    const drawTargetMarker = (body, color, prefix, isPrimary) => {
      if (!body) return;
      const km = Math.round(space.getEdgeDistance(body));
      const proj = projectedBodies.find((pb) => pb.body.id === body.id);
      const onScreen = proj && proj.sx > 70 && proj.sx < w - 70 && proj.sy > 84 && proj.sy < consoleTop - 22;

      if (onScreen) {
        const br = clamp(proj.r + 12, 20, Math.min(w, h) * 0.32);
        const len = clamp(br * 0.28, 9, 20);
        ctx.save();
        ctx.translate(proj.sx, proj.sy);
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.lineWidth = isPrimary ? 2.1 : 1.5;
        for (const [bx, by] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(bx * br, by * (br - len));
          ctx.lineTo(bx * br, by * br);
          ctx.lineTo(bx * (br - len), by * br);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // Label + action prompt under bracket
        const inScan = space.isInScanRange(body);
        const inInteract = space.isInInteractRange(body);
        let hint = `${km} km`;
        if (body.kind === 'RELAY' && !game.state.relaysDecoded.includes(body.relayIndex)) {
          hint = inInteract ? 'PRESS [E] DECODE RELAY' : `${km} km · RELAY`;
        } else if (body.kind === 'GATE') {
          hint = inInteract ? 'PRESS [E] AWAKEN GATE' : `${km} km · FINAL GATE`;
        } else if (body.landable) {
          hint = body.scanned
            ? (inInteract ? 'PRESS [E] DEPLOY ROVER' : `${km} km · LANDABLE`)
            : (inScan ? 'HOLD [SPACE] TO SCAN' : `${km} km · UNSCANNED`);
        } else if (!body.scanned && inScan) {
          hint = 'HOLD [SPACE] TO SCAN';
        }

        const labelY = Math.min(br + 18, consoleTop - proj.sy - 20);
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        ctx.fillText(`${prefix}${body.name.toUpperCase()}`, 0, labelY);
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = inInteract || inScan ? '#3ef5a3' : 'rgba(214, 236, 255, 0.85)';
        ctx.fillText(hint, 0, labelY + 13);
        ctx.restore();
      } else {
        // Off-screen / behind ship: pulsing LEFT or RIGHT steering indicator on canopy edge
        const targetAngle = Math.atan2(body.y - ship.y, body.x - ship.x);
        const diff = angleDiff(ship.angle, targetAngle);
        const goRight = diff >= 0;
        const ex = goRight ? w - 42 : 42;
        const ey = clamp(hcY + Math.sin(diff) * 45, 130, consoleTop - 55);
        const pulse = 0.72 + 0.28 * Math.sin(time * 5.6);

        ctx.save();
        ctx.translate(ex, ey);
        ctx.fillStyle = color;
        ctx.globalAlpha = pulse;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        if (goRight) {
          ctx.moveTo(14, 0);
          ctx.lineTo(-6, -10);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-6, 10);
        } else {
          ctx.moveTo(-14, 0);
          ctx.lineTo(6, -10);
          ctx.lineTo(2, 0);
          ctx.lineTo(6, 10);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;

        const txt = `${goRight ? 'TURN [D]' : 'TURN [A]'} · ${prefix}${body.name.toUpperCase()} · ${km} km`;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = ctx.measureText(txt).width + 16;
        const bx = goRight ? -tw - 14 : 14;
        ctx.fillStyle = 'rgba(5, 11, 24, 0.88)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, -11, tw, 22, 5);
        else ctx.rect(bx, -11, tw, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.fillText(txt, bx + 8, 3.5);
        ctx.restore();
      }
    };

    if (objBody) {
      drawTargetMarker(objBody, (obj && obj.accent) || '#c485ff', 'OBJ: ', true);
    }
    if (selBody && (!objBody || selBody.id !== objBody.id)) {
      drawTargetMarker(selBody, '#38e8ff', '', !objBody);
    }
  }

  _renderCockpitConsole(ctx, w, h, game, roll, pitch, obj) {
    const { space, currentSystem, state, time } = game;
    const ship = space.ship;
    const stats = getComputedStats(state.upgrades);
    const res = state.resources;
    const consoleH = 176;
    const topY = h - consoleH;
    const cx = w * 0.5;

    ctx.save();

    // 1. Sleek Upper Canopy A-Pillar Struts (subtle aerospace framing)
    ctx.fillStyle = '#070e1c';
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
    ctx.lineWidth = 1.5;
    // Left A-pillar
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.085, 0);
    ctx.lineTo(w * 0.022, topY + 26);
    ctx.lineTo(0, topY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right A-pillar
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w * 0.915, 0);
    ctx.lineTo(w * 0.978, topY + 26);
    ctx.lineTo(w, topY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faint glass canopy specular glints
    ctx.strokeStyle = 'rgba(130, 225, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.09, 10);
    ctx.quadraticCurveTo(cx, -14, w * 0.91, 10);
    ctx.stroke();

    // 2. Sculpted Bottom Cockpit Glare-Shield & Instrument Dashboard
    const dashGrad = ctx.createLinearGradient(0, topY - 12, 0, h);
    dashGrad.addColorStop(0, '#101d34');
    dashGrad.addColorStop(0.16, '#0a1324');
    dashGrad.addColorStop(0.55, '#070e1b');
    dashGrad.addColorStop(1, '#040811');

    ctx.fillStyle = dashGrad;
    ctx.beginPath();
    ctx.moveTo(0, topY + 30);
    ctx.lineTo(w * 0.24, topY + 6);
    ctx.lineTo(cx - 115, topY + 6);
    ctx.lineTo(cx - 86, topY - 12);
    ctx.lineTo(cx + 86, topY - 12);
    ctx.lineTo(cx + 115, topY + 6);
    ctx.lineTo(w * 0.76, topY + 6);
    ctx.lineTo(w, topY + 30);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Illuminated cyan/amber bezel edge along dashboard top ridge
    const ridgeGlow = ctx.createLinearGradient(0, topY, w, topY);
    ridgeGlow.addColorStop(0, 'rgba(56, 232, 255, 0.12)');
    ridgeGlow.addColorStop(0.25, 'rgba(56, 232, 255, 0.72)');
    ridgeGlow.addColorStop(0.5, 'rgba(255, 196, 96, 0.85)');
    ridgeGlow.addColorStop(0.75, 'rgba(56, 232, 255, 0.72)');
    ridgeGlow.addColorStop(1, 'rgba(56, 232, 255, 0.12)');
    ctx.strokeStyle = ridgeGlow;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, topY + 30);
    ctx.lineTo(w * 0.24, topY + 6);
    ctx.lineTo(cx - 115, topY + 6);
    ctx.lineTo(cx - 86, topY - 12);
    ctx.lineTo(cx + 86, topY - 12);
    ctx.lineTo(cx + 115, topY + 6);
    ctx.lineTo(w * 0.76, topY + 6);
    ctx.lineTo(w, topY + 30);
    ctx.stroke();

    // Ambient holographic bounce uplight on dashboard deck
    const bounce = ctx.createRadialGradient(cx, topY + 68, 12, cx, topY + 75, w * 0.42);
    bounce.addColorStop(0, 'rgba(56, 232, 255, 0.16)');
    bounce.addColorStop(0.5, 'rgba(56, 232, 255, 0.05)');
    bounce.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bounce;
    ctx.fillRect(0, topY - 12, w, consoleH + 12);

    // 3. LEFT MFD: FUEL / THR / HULL / HEAT Illuminated Telemetry Bars + System LEDs
    const mfdW = clamp(w * 0.265, 244, 350);
    const leftX = Math.max(22, cx - 128 - mfdW);
    const mfdY = topY + 24;
    const mfdH = consoleH - 32;
    this._drawMFDFrame(ctx, leftX, mfdY, mfdW, mfdH, 'VESSEL SYSTEMS · ASTRALIS-IV', '#38e8ff');

    const fuelFrac = clamp(res.fuel / Math.max(1, stats.maxFuel), 0, 1);
    const thrFrac = clamp((ship.speed || 0) / Math.max(1, stats.shipMaxSpeed), 0, 1);
    const hullFrac = clamp(res.hull / Math.max(1, stats.maxHull), 0, 1);
    const heatVal = clamp(ship.heat || 0, 0, 100);
    const heatFrac = heatVal / 100;
    const heatColor = heatVal >= 90
      ? (Math.sin(time * 14) > 0 ? '#ff4d6d' : '#ffb347')
      : heatVal >= 45
        ? '#ffb347'
        : '#38e8ff';
    const heatText = space.coronaSkimming
      ? `${Math.round(heatVal)}% SCOOP`
      : heatVal >= 90
        ? `${Math.round(heatVal)}% CRIT`
        : `${Math.round(heatVal)}%`;

    this._drawConsoleBar(ctx, leftX + 14, mfdY + 22, mfdW - 28, 'FUEL', fuelFrac, `${Math.round(res.fuel)}/${stats.maxFuel}`, fuelFrac < 0.22 ? '#ff4d6d' : '#38e8ff');
    this._drawConsoleBar(ctx, leftX + 14, mfdY + 45, mfdW - 28, 'THR', Math.max(thrFrac, ship.thrust * 0.35), `${Math.round(ship.speed || 0)} m/s`, space.slingshot && space.slingshot.boostTimer > 0 ? '#38e8ff' : '#ffb347');
    this._drawConsoleBar(ctx, leftX + 14, mfdY + 68, mfdW - 28, 'HULL', hullFrac, `${Math.round(res.hull)}/${stats.maxHull}`, hullFrac < 0.3 ? '#ff4d6d' : '#3ef5a3');
    this._drawConsoleBar(ctx, leftX + 14, mfdY + 91, mfdW - 28, 'HEAT', heatFrac, heatText, heatColor);

    // Illuminated subsystem LEDs along bottom of Left MFD
    const leds = [
      { label: 'ION', on: ship.thrust > 0.08, col: '#ffb347' },
      { label: 'SCAN', on: Boolean(space.scanningBodyId) || space.scannerOvercharge > 0.2, col: '#38e8ff' },
      { label: 'SCOOP', on: Boolean(space.coronaSkimming), col: '#ffd66b' },
      { label: 'SLING', on: Boolean(space.slingshot && (space.slingshot.active || space.slingshot.boostTimer > 0)), col: '#38e8ff' },
      { label: 'SHLD', on: hullFrac > 0.3 && !space.thermalWarning, col: '#3ef5a3' },
    ];
    const ledStep = (mfdW - 24) / leds.length;
    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    leds.forEach((led, idx) => {
      const lx = leftX + 14 + idx * ledStep;
      const ly = mfdY + 124;
      ctx.fillStyle = led.on ? led.col : 'rgba(110, 145, 180, 0.25)';
      if (led.on) {
        ctx.shadowColor = led.col;
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.arc(lx + 3.5, ly - 3, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = led.on ? '#e8f6ff' : 'rgba(130, 165, 200, 0.52)';
      ctx.fillText(led.label, lx + 10, ly);
    });

    // 4. CENTER HOLOGRAPHIC 3D TACTICAL RADAR & HORIZON INDICATOR
    const radarCx = cx;
    const radarCy = topY + 88;
    const radarRx = 92;
    const radarRy = 52;

    // Mini illuminated bank / horizon attitude gauge above radar rim
    ctx.save();
    ctx.translate(radarCx, topY + 10);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 18, 42, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
    // Live horizon bar
    ctx.save();
    ctx.translate(0, 12);
    ctx.rotate(-roll * 1.4);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, pitch * 26);
    ctx.lineTo(24, pitch * 26);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#38e8ff';
    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ROLL ${Math.round((roll * 180) / Math.PI)}°`, 0, 2);
    ctx.restore();

    // Recessed holographic radar emitter dish
    const dishGrad = ctx.createRadialGradient(radarCx, radarCy, 6, radarCx, radarCy, radarRx);
    dishGrad.addColorStop(0, 'rgba(18, 62, 92, 0.65)');
    dishGrad.addColorStop(0.65, 'rgba(7, 22, 42, 0.85)');
    dishGrad.addColorStop(1, 'rgba(4, 10, 22, 0.96)');
    ctx.fillStyle = dishGrad;
    ctx.beginPath();
    ctx.ellipse(radarCx, radarCy, radarRx, radarRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.62)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Concentric range rings & FOV wedge
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
    ctx.lineWidth = 1;
    for (const frac of [0.35, 0.68]) {
      ctx.beginPath();
      ctx.ellipse(radarCx, radarCy, radarRx * frac, radarRy * frac, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Forward FOV cone pointing UP on radar
    ctx.fillStyle = 'rgba(56, 232, 255, 0.11)';
    ctx.beginPath();
    ctx.moveTo(radarCx, radarCy);
    ctx.lineTo(radarCx - radarRx * 0.56, radarCy - radarRy * 0.82);
    ctx.lineTo(radarCx + radarRx * 0.56, radarCy - radarRy * 0.82);
    ctx.closePath();
    ctx.fill();

    // Rotating radar sweep beam
    const sweepA = (time * 1.9) % (Math.PI * 2);
    ctx.strokeStyle = 'rgba(62, 245, 163, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(radarCx, radarCy);
    ctx.lineTo(radarCx + Math.cos(sweepA) * radarRx * 0.94, radarCy + Math.sin(sweepA) * radarRy * 0.94);
    ctx.stroke();

    // Plot Ship-Relative 3D Radar Blips (Forward = Up, Right = Right)
    const radarRange = 1350;
    const fx = Math.cos(ship.angle);
    const fy = Math.sin(ship.angle);
    const rrx = -fy;
    const rry = fx;
    const objBodyId = obj && obj.targetBody ? obj.targetBody.id : null;

    const plotRadar = (wx, wy, wz, col, rad, isObjBlip) => {
      const dx = wx - ship.x;
      const dy = wy - ship.y;
      const fwd = dx * fx + dy * fy;
      const right = dx * rrx + dy * rry;
      const normD = Math.hypot(right, fwd) / radarRange;
      const clampScale = normD > 0.92 ? 0.92 / normD : 1;
      const bx = radarCx + (right / radarRange) * clampScale * radarRx;
      const by = radarCy - (fwd / radarRange) * clampScale * radarRy;
      const stemH = clamp((wz || 0) * 0.24, -14, 14);

      if (Math.abs(stemH) > 1.5) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by - stemH);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by - stemH, rad, 0, Math.PI * 2);
      ctx.fill();
      if (isObjBlip) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by - stemH, rad + 3.5 + Math.sin(time * 6) * 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    // Central Star on radar
    plotRadar(0, 0, 0, currentSystem.star.mid || '#ffd470', 4.2, false);
    // Bodies on radar
    for (const b of currentSystem.bodies) {
      const isObjBlip = b.id === objBodyId;
      const col = isObjBlip
        ? ((obj && obj.accent) || '#c485ff')
        : b.kind === 'RELAY' || b.kind === 'GATE'
          ? '#c485ff'
          : b.kind === 'DERELICT'
            ? '#ffb347'
            : b.scanned
              ? '#3ef5a3'
              : '#38e8ff';
      plotRadar(b.x, b.y, b.elevation || 0, col, isObjBlip ? 3.8 : 2.8, isObjBlip);
    }
    // Ship center dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(radarCx, radarCy - 4.5);
    ctx.lineTo(radarCx + 3.5, radarCy + 3.5);
    ctx.lineTo(radarCx - 3.5, radarCy + 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(136, 224, 255, 0.78)';
    ctx.fillText('3D LIDAR · LIVE RADAR', radarCx, topY + consoleH - 11);

    // 5. RIGHT MFD: TARGET LOCK & MISSION NAV COMPUTER
    const rightX = Math.min(w - 22 - mfdW, cx + 128);
    this._drawMFDFrame(ctx, rightX, mfdY, mfdW, mfdH, 'NAV COMPUTER · TARGET LOCK', '#c485ff');

    const focusBody = (obj && obj.targetBody) || space.getSelectedBody();
    ctx.textAlign = 'left';
    if (focusBody) {
      const km = Math.round(space.getEdgeDistance(focusBody));
      const inInteract = space.isInInteractRange(focusBody);
      const inScan = space.isInScanRange(focusBody);
      const isRelay = focusBody.kind === 'RELAY';
      const isGate = focusBody.kind === 'GATE';

      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#eaf6ff';
      ctx.fillText(focusBody.name.toUpperCase(), rightX + 14, mfdY + 34);

      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#8cb4d8';
      ctx.fillText(`${(focusBody.biomeLabel || focusBody.kind).toUpperCase()} · ${km} KM`, rightX + 14, mfdY + 49);

      const prog = focusBody.scanned ? 1 : (focusBody.scanProgress || 0);
      const statusTxt = isRelay
        ? (state.relaysDecoded.includes(focusBody.relayIndex) ? 'DECODED' : inInteract ? 'PRESS [E] DECODE' : 'APPROACH RELAY')
        : isGate
          ? (inInteract ? 'PRESS [E] AWAKEN' : 'FINAL HYPERGATE')
          : focusBody.scanned
            ? (focusBody.landable ? (inInteract ? 'PRESS [E] LAND' : 'LANDABLE') : 'SURVEYED')
            : (inScan ? 'HOLD [SPACE] SCAN' : 'UNSCANNED');
      this._drawConsoleBar(ctx, rightX + 14, mfdY + 62, mfdW - 28, 'SCAN', prog, statusTxt, prog >= 1 ? '#3ef5a3' : '#c485ff');
    } else if (obj) {
      ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = obj.accent || '#c485ff';
      ctx.fillText(obj.title.toUpperCase().slice(0, 34), rightX + 14, mfdY + 36);
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#c8def6';
      ctx.fillText(obj.hops > 0 ? `STAR MAP [M] · ${obj.hops} JUMP${obj.hops > 1 ? 'S' : ''} TO TARGET` : 'PRESS [M] TO OPEN STAR MAP', rightX + 14, mfdY + 54);
      this._drawConsoleBar(ctx, rightX + 14, mfdY + 66, mfdW - 28, 'RELAYS', state.relaysDecoded.length / 5, `${state.relaysDecoded.length}/5 DECODED`, '#3ef5a3');
    }

    // Control quick-reference strip on bottom of Right MFD
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(155, 198, 232, 0.78)';
    ctx.fillText('W/S THRUST · A/D BANK · SPACE SCAN · E ACT · V VIEW', rightX + 14, mfdY + 110);

    ctx.restore();
  }

  _drawMFDFrame(ctx, x, y, w, h, title, accent) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 11, 24, 0.88)';
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 7);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();

    // Illuminated top accent hairline
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 1);
    ctx.lineTo(x + w - 10, y + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 15);
    ctx.restore();
  }

  _drawConsoleBar(ctx, x, y, w, label, frac, valueText, color) {
    ctx.save();
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#9ac0e0';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y + 8);
    ctx.fillStyle = '#e8f6ff';
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w, y + 8);

    const barX = x;
    const barY = y + 11;
    const barH = 7;
    ctx.fillStyle = 'rgba(18, 34, 58, 0.9)';
    ctx.fillRect(barX, barY, w, barH);

    // Segmented illuminated bar cells
    const segs = 16;
    const gap = 2;
    const segW = (w - gap * (segs - 1)) / segs;
    const lit = Math.round(clamp(frac, 0, 1) * segs);
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i < lit ? color : 'rgba(60, 95, 130, 0.22)';
      if (i < lit && i === lit - 1) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(barX + i * (segW + gap), barY, segW, barH);
    }
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  _renderSpaceWaypoints(ctx, w, h, game) {
    const { space, time } = game;
    const cam = space.camera;
    const obj = game.getActiveObjective ? game.getActiveObjective() : null;
    const objBody = obj && obj.targetBody ? obj.targetBody : null;
    const selBody = space.getSelectedBody();

    const toScreen = (wx, wy) => ({
      x: (wx - cam.x) * cam.zoom + w * 0.5,
      y: (wy - cam.y) * cam.zoom + h * 0.5,
    });

    const shipScr = toScreen(space.ship.x, space.ship.y);

    const drawWaypoint = (body, color, tagPrefix, isPrimary) => {
      if (!body) return;
      const tgt = toScreen(body.x, body.y);
      const dx = tgt.x - shipScr.x;
      const dy = tgt.y - shipScr.y;
      const scrDist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const km = Math.round(space.getEdgeDistance(body));

      // 1) Crisp ship-orbiting directional chevron pointing toward the target (always visible when > 65px away)
      if (scrDist > 68) {
        const orbitR = isPrimary ? 48 : 38;
        const ax = shipScr.x + Math.cos(angle) * orbitR;
        const ay = shipScr.y + Math.sin(angle) * orbitR;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-5, -5.5);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-5, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 2) Screen-edge clamped directional waypoint indicator when target is off-screen
      const padL = 96;
      const padR = 96;
      const padT = 92;
      const padB = 92;
      const offScreen = tgt.x < padL || tgt.x > w - padR || tgt.y < padT || tgt.y > h - padB;
      if (!offScreen) return;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const vx = tgt.x - cx;
      const vy = tgt.y - cy;
      const edgeAngle = Math.atan2(vy, vx);
      const halfW = w * 0.5 - 92;
      const halfH = h * 0.5 - 88;
      const scaleX = Math.abs(vx) > 0.001 ? halfW / Math.abs(vx) : Infinity;
      const scaleY = Math.abs(vy) > 0.001 ? halfH / Math.abs(vy) : Infinity;
      const t = Math.min(scaleX, scaleY);
      const ex = clamp(cx + vx * t, 88, w - 88);
      const ey = clamp(cy + vy * t, 86, h - 84);

      const pulse = 0.8 + 0.2 * Math.sin(time * 5.2);
      ctx.save();
      ctx.translate(ex, ey);

      // Glowing directional arrow head
      ctx.save();
      ctx.rotate(edgeAngle);
      ctx.fillStyle = color;
      ctx.globalAlpha = pulse;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-7, -9);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Compact telemetry pill next to the arrow
      const label = `${tagPrefix}${body.name.toUpperCase()} · ${km} km`;
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(label).width + 14;
      const lx = clamp(-tw * 0.5, -(ex - 16), (w - 16) - ex - tw);
      const ly = ey < h * 0.5 ? 16 : -32;
      ctx.fillStyle = 'rgba(6, 12, 26, 0.88)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(lx, ly, tw, 18, 4) : ctx.rect(lx, ly, tw, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(label, lx + 7, ly + 12.5);
      ctx.restore();
    };

    // Always point to the mission objective body in violet/accent, and selected target in cyan if different
    if (objBody) {
      drawWaypoint(objBody, (obj && obj.accent) || '#c485ff', 'OBJ: ', true);
    }
    if (selBody && (!objBody || selBody.id !== objBody.id)) {
      drawWaypoint(selBody, '#38e8ff', '', !objBody);
    }
  }

  _renderCoronaZone(ctx, star, space, time, zoom) {
    const { innerR, outerR } = space.getCoronaZone(star);
    const active = space.coronaSkimming;
    const shipD = Math.hypot(space.ship.x, space.ship.y);
    const nearFactor = clamp(1 - (shipD - outerR) / 260, 0.25, 1);

    ctx.save();
    // Subtle translucent golden-amber corona skimming annulus
    const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
    grad.addColorStop(0, `rgba(255, 184, 77, ${active ? 0.22 : 0.10})`);
    grad.addColorStop(0.65, `rgba(255, 152, 56, ${active ? 0.14 : 0.05})`);
    grad.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed golden outer corona scoop perimeter
    ctx.save();
    ctx.rotate(time * 0.06);
    ctx.strokeStyle = active
      ? `rgba(255, 214, 107, ${0.72 + 0.18 * Math.sin(time * 8)})`
      : `rgba(255, 186, 86, ${0.26 + 0.18 * nearFactor})`;
    ctx.lineWidth = (active ? 2.2 : 1.3) / zoom;
    ctx.setLineDash([12 / zoom, 8 / zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Subtle label on top of corona skim perimeter
    ctx.font = `700 ${Math.max(8, Math.round(9.5 / zoom))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = active ? '#ffd66b' : `rgba(255, 198, 112, ${0.42 + 0.35 * nearFactor})`;
    ctx.fillText(active ? 'CORONA SKIM ZONE · SCOOPING' : 'CORONA SKIM ZONE · +FUEL', 0, -(outerR + 8 / zoom));

    // Swirling golden plasma-scoop filaments curving from star corona into ship collectors
    if (active) {
      const ship = space.ship;
      const toStar = Math.atan2(-ship.y, -ship.x);
      const sx = Math.cos(toStar) * (star.radius * 1.05);
      const sy = Math.sin(toStar) * (star.radius * 1.05);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = -1; i <= 1; i++) {
        const midX = (sx + ship.x) * 0.5 + Math.cos(toStar + Math.PI * 0.5) * (i * 26 + Math.sin(time * 7 + i * 2) * 10);
        const midY = (sy + ship.y) * 0.5 + Math.sin(toStar + Math.PI * 0.5) * (i * 26 + Math.cos(time * 7 + i * 2) * 10);
        const fg = ctx.createLinearGradient(sx, sy, ship.x, ship.y);
        fg.addColorStop(0, 'rgba(255, 232, 158, 0.15)');
        fg.addColorStop(0.55, 'rgba(255, 184, 77, 0.58)');
        fg.addColorStop(1, 'rgba(255, 246, 200, 0.92)');
        ctx.strokeStyle = fg;
        ctx.lineWidth = (i === 0 ? 3.2 : 1.7) / zoom;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(midX, midY, ship.x, ship.y);
        ctx.stroke();
      }
      // Collector intake corona halo around vessel
      const halo = ctx.createRadialGradient(ship.x, ship.y, 4, ship.x, ship.y, 34);
      halo.addColorStop(0, 'rgba(255, 238, 175, 0.55)');
      halo.addColorStop(0.5, 'rgba(255, 175, 65, 0.24)');
      halo.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _renderGravitySlingshot(ctx, space, time, zoom) {
    const sl = space.slingshot;
    const body = sl.body;
    const pts = sl.arcPoints;
    const boosted = sl.boostTimer > 0;
    const alpha = clamp(Math.max(sl.intensity, boosted ? 0.9 : 0), 0.15, 1);

    ctx.save();
    // Subtle concentric cyan gravity-well contour rings around the assisting planet
    if (body) {
      const wellR = space.getGravityWellRadius(body);
      ctx.strokeStyle = `rgba(56, 232, 255, ${0.22 * alpha})`;
      ctx.lineWidth = 1.2 / zoom;
      ctx.setLineDash([7 / zoom, 7 / zoom]);
      ctx.beginPath();
      ctx.arc(body.x, body.y, wellR, 0, Math.PI * 2);
      ctx.stroke();

      const periZone = body.radius * 2.1 + 22;
      ctx.strokeStyle = `rgba(56, 232, 255, ${(boosted ? 0.52 : 0.30) * alpha})`;
      ctx.lineWidth = 1.4 / zoom;
      ctx.setLineDash([4 / zoom, 5 / zoom]);
      ctx.beginPath();
      ctx.arc(body.x, body.y, periZone, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Crisp cyan gravity-assist hyperbolic trajectory arc
    if (pts && pts.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft cyan outer bloom along arc
      ctx.strokeStyle = `rgba(56, 232, 255, ${(boosted ? 0.34 : 0.22) * alpha})`;
      ctx.lineWidth = (boosted ? 9.5 : 6.5) / zoom;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Core glowing cyan trajectory curve
      ctx.strokeStyle = boosted ? '#8ef9ff' : '#38e8ff';
      ctx.shadowColor = '#38e8ff';
      ctx.shadowBlur = boosted ? 14 : 9;
      ctx.lineWidth = (boosted ? 2.8 : 2.1) / zoom;
      ctx.setLineDash([12 / zoom, 6 / zoom]);
      ctx.lineDashOffset = -(time * 58) / zoom;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      // Directional chevrons along the gravity-assist arc
      for (let i = 5; i < pts.length - 1; i += 6) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        ctx.save();
        ctx.translate(p1.x, p1.y);
        ctx.rotate(ang);
        ctx.fillStyle = boosted ? '#ffffff' : '#38e8ff';
        ctx.beginPath();
        ctx.moveTo(6.5 / zoom, 0);
        ctx.lineTo(-4 / zoom, -4 / zoom);
        ctx.lineTo(-2 / zoom, 0);
        ctx.lineTo(-4 / zoom, 4 / zoom);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Periapsis marker (PE)
      if (sl.periapsis) {
        const pe = sl.periapsis;
        ctx.fillStyle = '#38e8ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4 / zoom;
        ctx.beginPath();
        ctx.arc(pe.x, pe.y, 4.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = `700 ${Math.max(8, Math.round(9.5 / zoom))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#a8f6ff';
        ctx.fillText(boosted ? 'PE · SLINGSHOT +ΔV' : `PE ${pe.dist} km`, pe.x + 8 / zoom, pe.y - 6 / zoom);
      }
      ctx.restore();
    }

    // Cyan shockwave bow-cone around ship during slingshot boost
    if (boosted) {
      const ship = space.ship;
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.angle);
      ctx.strokeStyle = `rgba(126, 249, 255, ${clamp(sl.boostTimer / 2.2, 0.2, 0.85)})`;
      ctx.shadowColor = '#38e8ff';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.2 / zoom;
      ctx.beginPath();
      ctx.arc(4, 0, 22, -1.05, 1.05);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _renderCockpitCoronaEffects(ctx, w, h, space, starProj, time) {
    const heat = space.ship.heat || 0;
    const skimming = space.coronaSkimming;
    const cx = w * 0.5;
    const cy = h * 0.44;

    // 1. Subtle golden plasma-scoop particles streaking across cockpit glass toward bow collectors
    if (skimming || heat > 30) {
      const count = skimming ? 26 : 10;
      const intensity = skimming ? Math.max(0.45, space.coronaIntensity) : clamp((heat - 30) / 70, 0.1, 0.55);
      const srcX = starProj ? clamp(starProj.sx, w * 0.1, w * 0.9) : cx;
      const srcY = starProj ? clamp(starProj.sy, h * 0.08, h * 0.52) : h * 0.28;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const phase = (time * (0.85 + (i % 5) * 0.16) + i * 0.37) % 1;
        const spreadA = ((i * 2.39996) % (Math.PI * 2));
        const tx = cx + Math.cos(spreadA) * w * 0.42;
        const ty = h * 0.86 + Math.sin(spreadA) * 30;
        const px = lerp(srcX, tx, phase);
        const py = lerp(srcY, ty, phase * phase) + Math.sin(phase * 6 + i) * 14;
        const px0 = lerp(srcX, tx, Math.max(0, phase - 0.055));
        const py0 = lerp(srcY, ty, Math.max(0, (phase - 0.055) * (phase - 0.055))) + Math.sin((phase - 0.055) * 6 + i) * 14;
        const a = Math.sin(phase * Math.PI) * 0.72 * intensity;

        ctx.strokeStyle = i % 3 === 0
          ? `rgba(255, 246, 198, ${a})`
          : `rgba(255, 179, 71, ${a})`;
        ctx.lineWidth = 1.4 + phase * 1.8;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 232, 160, ${a})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + phase * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Warm golden corona glow / Amber cockpit thermal shimmer when heat rises (intense > 90%)
    if (skimming || heat >= 55) {
      const warnFactor = heat >= 90
        ? 0.55 + 0.35 * Math.sin(time * 12)
        : clamp((heat - 45) / 55, 0.14, 0.38);
      ctx.save();
      const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.max(w, h) * 0.68);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.68, heat >= 90
        ? `rgba(255, 128, 36, ${0.14 * warnFactor})`
        : `rgba(255, 184, 77, ${0.10 * warnFactor})`);
      vig.addColorStop(1, heat >= 90
        ? `rgba(255, 72, 42, ${0.46 * warnFactor})`
        : `rgba(255, 156, 48, ${0.26 * warnFactor})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Subtle rising thermal heat-shimmer bands when > 90%
      if (heat >= 90) {
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 6; i++) {
          const bandY = ((time * 95 + i * 118) % (h - 160));
          const wave = Math.sin(time * 9 + i * 1.7) * 0.5 + 0.5;
          ctx.fillStyle = `rgba(255, 165, 62, ${0.045 * wave})`;
          ctx.fillRect(0, bandY, w, 12);
        }
      }
      ctx.restore();
    }
  }

  _renderSpaceTelemetryOverlays(ctx, w, h, space, time, isCockpit) {
    const heat = space.ship.heat || 0;
    const sl = space.slingshot;

    // Subtle amber thermal edge vignette in Orbital mode when hull heat >= 90%
    if (!isCockpit && heat >= 90) {
      const pulse = 0.55 + 0.35 * Math.sin(time * 11);
      ctx.save();
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.74, `rgba(255, 140, 48, ${0.10 * pulse})`);
      vig.addColorStop(1, `rgba(255, 68, 48, ${0.36 * pulse})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Compact centered tactical callout pills (never overlapping top bar or side cards)
    let bannerY = isCockpit ? 114 : 84;
    const drawBanner = (text, sub, accent, bg) => {
      ctx.save();
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const w1 = ctx.measureText(text).width;
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const w2 = sub ? ctx.measureText(sub).width : 0;
      const bw = Math.max(w1, w2) + 28;
      const bh = sub ? 34 : 24;
      const bx = w * 0.5 - bw * 0.5;

      ctx.fillStyle = bg || 'rgba(6, 14, 28, 0.88)';
      ctx.strokeStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, bannerY, bw, bh, 6);
      else ctx.rect(bx, bannerY, bw, bh);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.textAlign = 'center';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = accent;
      ctx.fillText(text, w * 0.5, bannerY + 14.5);
      if (sub) {
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#e4f2ff';
        ctx.fillText(sub, w * 0.5, bannerY + 27.5);
      }
      ctx.restore();
      bannerY += bh + 8;
    };

    if (heat >= 90) {
      const flash = Math.sin(time * 13) > 0 ? '#ff4d6d' : '#ffb347';
      drawBanner(
        `THERMAL WARNING · HULL HEAT ${Math.round(heat)}%`,
        heat >= 100 ? 'THERMAL OVERLOAD · HULL TAKING DAMAGE' : 'EXIT SOLAR CORONA BEFORE 100% OVERLOAD',
        flash,
        'rgba(34, 10, 12, 0.90)',
      );
    } else if (space.coronaSkimming) {
      drawBanner(
        `SOLAR CORONA SKIM · +FUEL SCOOP`,
        `HULL HEAT ${Math.round(heat)}% · SCANNER OVERCHARGED (+65% SPEED)`,
        '#ffd66b',
        'rgba(26, 18, 8, 0.86)',
      );
    }

    if (sl && sl.calloutTimer > 0) {
      drawBanner(
        sl.calloutText || 'GRAVITY SLINGSHOT BOOST',
        'PERIAPSIS VELOCITY ASSIST ENGAGED (+ΔV)',
        '#38e8ff',
        'rgba(6, 20, 34, 0.88)',
      );
    }
  }

  _renderStar(ctx, star, time, solarFlare) {
    const pulse = 1 + Math.sin(time * 1.9) * 0.03 + (solarFlare.active && solarFlare.phase === 'WARN' ? 0.08 : 0);
    const r = star.radius * pulse;

    ctx.save();
    if (star.blackHole) {
      // Harmonic Singularity accretion disk & gravitational halo
      const outer = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 3.8);
      outer.addColorStop(0, 'rgba(196, 133, 255, 0.75)');
      outer.addColorStop(0.25, 'rgba(110, 62, 255, 0.38)');
      outer.addColorStop(0.6, 'rgba(56, 232, 255, 0.12)');
      outer.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(0, 0, r * 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Swirl rings
      ctx.save();
      ctx.rotate(time * 0.25);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 0 ? 'rgba(196,133,255,0.65)' : 'rgba(56,232,255,0.35)';
        ctx.lineWidth = 3 - i * 0.7;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (1.6 + i * 0.32), r * (0.65 + i * 0.15), i * 0.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Event horizon
      ctx.fillStyle = '#040309';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e5ccff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Outer volumetric corona
    const glowRgb = hexToRgb(star.glow);
    const midRgb = hexToRgb(star.mid);
    const corona = ctx.createRadialGradient(0, 0, r * 0.65, 0, 0, r * 3.9);
    corona.addColorStop(0, rgbToCss(midRgb.r, midRgb.g, midRgb.b, 0.85));
    corona.addColorStop(0.28, rgbToCss(glowRgb.r, glowRgb.g, glowRgb.b, 0.34));
    corona.addColorStop(0.65, rgbToCss(glowRgb.r, glowRgb.g, glowRgb.b, 0.08));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(0, 0, r * 3.9, 0, Math.PI * 2);
    ctx.fill();

    // Pulsar twin radiation jets
    if (star.pulsar) {
      ctx.save();
      ctx.rotate(time * 0.85);
      for (const dir of [-1, 1]) {
        const jg = ctx.createLinearGradient(0, 0, dir * 540, 0);
        jg.addColorStop(0, 'rgba(160, 250, 255, 0.72)');
        jg.addColorStop(0.45, 'rgba(56, 232, 255, 0.22)');
        jg.addColorStop(1, 'rgba(56, 232, 255, 0)');
        ctx.fillStyle = jg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dir * 540, -34);
        ctx.lineTo(dir * 540, 34);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Star photosphere
    const sphere = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
    sphere.addColorStop(0, star.core);
    sphere.addColorStop(0.62, star.mid);
    sphere.addColorStop(1, star.glow);
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Animated solar prominence arcs
    ctx.strokeStyle = rgbToCss(midRgb.r, midRgb.g, midRgb.b, 0.45);
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = time * 0.28 + i * 1.57;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, r * 0.26, a - 1.1, a + 1.1);
      ctx.stroke();
    }

    // Binary companion star
    if (star.binary) {
      const ba = time * 0.42;
      const bx = Math.cos(ba) * (r * 1.65);
      const by = Math.sin(ba) * (r * 1.65);
      const br = r * 0.44;
      const bg = ctx.createRadialGradient(bx, by, br * 0.2, bx, by, br * 2.5);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.4, star.compColor || '#7ad7ff');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderAsteroids(ctx, asteroids, time, miningTarget) {
    for (const ast of asteroids) {
      if (ast.depleted) continue;
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ast.rot + time * ast.rotSpeed);

      ctx.beginPath();
      ast.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();

      const fill = ast.resourceType === 'isotopes' ? '#362354' : ast.resourceType === 'crystals' ? '#1e354d' : '#3a3430';
      const stroke = ast.resourceType === 'isotopes' ? '#c485ff' : ast.resourceType === 'crystals' ? '#38e8ff' : '#968779';
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = miningTarget && miningTarget.id === ast.id ? 2.4 : 1.25;
      ctx.stroke();

      // Glowing mineral crystal vein on asteroid
      if (ast.resourceType !== 'ore') {
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(-ast.radius * 0.25, -ast.radius * 0.2);
        ctx.lineTo(ast.radius * 0.35, -ast.radius * 0.05);
        ctx.lineTo(ast.radius * 0.08, ast.radius * 0.32);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Health bar if damaged
      if (ast.hp < ast.maxHp) {
        const bw = ast.radius * 1.8;
        ctx.fillStyle = 'rgba(6, 10, 20, 0.8)';
        ctx.fillRect(ast.x - bw / 2, ast.y - ast.radius - 10, bw, 4);
        ctx.fillStyle = '#ffb347';
        ctx.fillRect(ast.x - bw / 2, ast.y - ast.radius - 10, bw * clamp(ast.hp / ast.maxHp, 0, 1), 4);
      }
    }
  }

  _renderBody(ctx, body, time, zoom, isSelected, relaysDecoded, space) {
    ctx.save();
    ctx.translate(body.x, body.y);

    const inScan = space ? space.isInScanRange(body) : false;
    const inInteract = space ? space.isInInteractRange(body) : false;
    const isScanningNow = space && space.scanningBodyId === body.id;

    if (body.kind === 'PLANET' || body.kind === 'GAS_GIANT') {
      const sprite = this.getPlanetCanvas(body);
      const drawR = body.radius * 1.2;
      const biome = BIOMES[body.biomeKey] || BIOMES.TERRESTRIAL;
      const atmoRgb = hexToRgb(biome.atmo || '#38e8ff');
      const angleToStar = Math.atan2(-body.y, -body.x);

      // Subtle moon orbit tracks
      if (body.moons && body.moons.length) {
        ctx.save();
        ctx.strokeStyle = 'rgba(155, 200, 240, 0.14)';
        ctx.lineWidth = 0.9 / zoom;
        for (const m of body.moons) {
          ctx.beginPath();
          ctx.arc(0, 0, m.orbitRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Back half of planetary rings
      if (body.hasRings) {
        this._renderRings(ctx, body.radius, body.ringTilt, body.ringColor, 'BACK');
      }

      ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);

      // Directional sunlight shadow & atmospheric limb scattering relative to central star (0,0)
      ctx.save();
      ctx.rotate(angleToStar);
      const sh = ctx.createLinearGradient(body.radius * 0.55, 0, -body.radius * 0.98, 0);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(0.52, 'rgba(3, 6, 16, 0.34)');
      sh.addColorStop(1, 'rgba(2, 4, 12, 0.80)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 1.01, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit atmospheric limb crescent glow
      ctx.globalCompositeOperation = 'screen';
      const limb = ctx.createRadialGradient(body.radius * 0.18, 0, body.radius * 0.72, 0, 0, body.radius * 1.04);
      limb.addColorStop(0, 'rgba(0,0,0,0)');
      limb.addColorStop(0.75, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.16));
      limb.addColorStop(0.95, rgbToCss(atmoRgb.r, atmoRgb.g, atmoRgb.b, 0.68));
      limb.addColorStop(1, 'rgba(255,255,255,0.45)');
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 1.03, -Math.PI * 0.56, Math.PI * 0.56);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Front half of planetary rings
      if (body.hasRings) {
        this._renderRings(ctx, body.radius, body.ringTilt, body.ringColor, 'FRONT');
      }

      // Render orbiting moons with directional shading
      if (body.moons && body.moons.length) {
        for (const m of body.moons) {
          const mx = m.x - body.x;
          const my = m.y - body.y;
          ctx.save();
          ctx.translate(mx, my);
          ctx.fillStyle = m.color || '#b8c4d4';
          ctx.beginPath();
          ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.rotate(Math.atan2(-m.y, -m.x));
          const msh = ctx.createLinearGradient(m.radius * 0.5, 0, -m.radius, 0);
          msh.addColorStop(0, 'rgba(255,255,255,0.18)');
          msh.addColorStop(0.55, 'rgba(4,8,18,0.42)');
          msh.addColorStop(1, 'rgba(2,4,12,0.86)');
          ctx.fillStyle = msh;
          ctx.beginPath();
          ctx.arc(0, 0, m.radius * 1.03, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (body.kind === 'DERELICT') {
      this._renderDerelict(ctx, body, time);
    } else if (body.kind === 'RELAY') {
      const unlocked = relaysDecoded.includes(body.relayIndex);
      this._renderRelay(ctx, body, time, unlocked);
    } else if (body.kind === 'GATE') {
      this._renderGate(ctx, body, time, relaysDecoded.length >= 5);
    }

    // Active Manual Scan Progress Ring + Sweeping Radar Arc
    if ((body.scanProgress > 0 || isScanningNow) && !body.scanned) {
      const ringR = body.radius + 14 / zoom;
      // Track ring
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
      ctx.lineWidth = 4.5 / zoom;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Filled progress arc
      ctx.strokeStyle = '#38e8ff';
      ctx.shadowColor = '#38e8ff';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4.5 / zoom;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * body.scanProgress);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Sweeping radar echo ring when actively scanning
      if (isScanningNow) {
        const pulseT = (time * 1.9) % 1;
        ctx.strokeStyle = `rgba(62, 245, 163, ${(1 - pulseT) * 0.75})`;
        ctx.lineWidth = 2 / zoom;
        ctx.beginPath();
        ctx.arc(0, 0, body.radius + (8 + pulseT * 34) / zoom, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Percentage readout badge above body
      const pct = Math.round(body.scanProgress * 100);
      ctx.font = `700 ${Math.max(10, Math.round(11 / zoom))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(isScanningNow ? `SCANNING ${pct}%` : `SCAN PAUSED ${pct}% · HOLD [SPACE]`, 0, -(body.radius + 22 / zoom));
    } else if (!body.scanned && inScan && (isSelected || body.landable)) {
      // Subtle dashed scan-ready ring when in range and ready for manual [SPACE] scan
      ctx.save();
      ctx.strokeStyle = `rgba(56, 232, 255, ${0.35 + 0.25 * Math.sin(time * 4)})`;
      ctx.lineWidth = 1.6 / zoom;
      ctx.setLineDash([6 / zoom, 6 / zoom]);
      ctx.beginPath();
      ctx.arc(0, 0, body.radius + 11 / zoom, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Target selection brackets
    if (isSelected) {
      const br = body.radius + 16 / zoom;
      const len = 10 / zoom;
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 2 / zoom;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(sx * br, sy * (br - len));
        ctx.lineTo(sx * br, sy * br);
        ctx.lineTo(sx * (br - len), sy * br);
        ctx.stroke();
      }
    }

    // Crisp planet label underneath
    const fontSize = Math.max(10, Math.round(12 / zoom));
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    const labelY = body.radius + (body.hasRings ? 28 : 21) / zoom;
    ctx.fillStyle = isSelected ? '#38e8ff' : body.kind === 'RELAY' || body.kind === 'GATE' ? '#d8b4ff' : 'rgba(218, 236, 255, 0.85)';
    ctx.fillText(body.name.toUpperCase(), 0, labelY);

    // Clear status / action sub-tag underneath
    let subTag;
    let subCol;
    if (body.kind === 'RELAY') {
      const done = relaysDecoded.includes(body.relayIndex);
      subTag = done ? 'DECODED' : inInteract ? 'HARMONIC RELAY · PRESS [E]' : 'HARMONIC RELAY';
      subCol = done ? '#3ef5a3' : '#c485ff';
    } else if (body.kind === 'GATE') {
      subTag = inInteract ? 'SILENT REACH GATE · PRESS [E]' : 'SILENT REACH GATE';
      subCol = '#ffd66b';
    } else if (body.kind === 'DERELICT') {
      subTag = body.encounterResolved ? 'SALVAGED' : inInteract ? 'DERELICT · PRESS [E]' : 'SIGNAL DETECTED';
      subCol = body.encounterResolved ? '#3ef5a3' : '#ffb347';
    } else if (!body.landable) {
      subTag = body.scanned
        ? (body.skimmable && body.fuelLeft > 0 ? 'ORBITAL SCAN ONLY · SKIM [SPACE]' : 'ORBITAL SCAN ONLY · SURVEYED')
        : inScan
          ? 'ORBITAL SCAN ONLY · HOLD [SPACE]'
          : 'ORBITAL SCAN ONLY';
      subCol = body.scanned ? '#ffb347' : 'rgba(255, 195, 110, 0.85)';
    } else if (body.scanned) {
      subTag = inInteract ? 'UNLOCKED · PRESS [E] TO LAND' : 'UNLOCKED · LANDABLE';
      subCol = '#3ef5a3';
    } else {
      subTag = inScan ? 'LOCKED · HOLD [SPACE] TO SCAN' : 'UNSCANNED · SCAN TO UNLOCK';
      subCol = inScan ? '#38e8ff' : 'rgba(155, 185, 215, 0.78)';
    }

    ctx.font = `600 ${Math.max(8, Math.round(9.5 / zoom))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = subCol;
    ctx.fillText(subTag, 0, labelY + 13 / zoom);

    ctx.restore();
  }

  _renderRings(ctx, radius, tilt, colorHex, side) {
    const rgb = hexToRgb(colorHex);
    ctx.save();
    ctx.rotate(tilt);
    const startA = side === 'BACK' ? Math.PI : 0;
    const endA = side === 'BACK' ? Math.PI * 2 : Math.PI;
    const bands = [
      { rx: radius * 1.95, ry: radius * 0.48, w: radius * 0.24, a: 0.28 },
      { rx: radius * 1.62, ry: radius * 0.40, w: radius * 0.18, a: 0.42 },
      { rx: radius * 1.38, ry: radius * 0.34, w: radius * 0.1, a: 0.22 },
    ];
    for (const b of bands) {
      ctx.strokeStyle = rgbToCss(rgb.r, rgb.g, rgb.b, b.a);
      ctx.lineWidth = b.w;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.rx, b.ry, 0, startA, endA);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderDerelict(ctx, body, time) {
    ctx.save();
    ctx.rotate(time * 0.12 + body.seed);
    // Hull silhouette
    ctx.fillStyle = '#536275';
    ctx.strokeStyle = '#9db4cf';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(4, -10);
    ctx.lineTo(-16, -7);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-16, 7);
    ctx.lineTo(4, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Broken solar panel strut
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-9, -22);
    ctx.moveTo(2, 10);
    ctx.lineTo(8, 20);
    ctx.stroke();

    // Blinking amber beacon
    if (!body.encounterResolved && Math.sin(time * 5.2) > 0) {
      ctx.fillStyle = '#ffb347';
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(8, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderRelay(ctx, body, time, unlocked) {
    const col = unlocked ? '#3ef5a3' : '#38e8ff';
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
    glow.addColorStop(0, unlocked ? 'rgba(62, 245, 163, 0.7)' : 'rgba(56, 232, 255, 0.7)');
    glow.addColorStop(0.5, unlocked ? 'rgba(62, 245, 163, 0.18)' : 'rgba(185, 128, 255, 0.22)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    // 3 concentric rotating obsidian/cyan rings
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(time * (0.45 - i * 0.18) * (i % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = i === 0 ? col : '#b980ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 - i * 5, 13 + i * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Core harmonic crystal
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 + Math.sin(time * 4) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  _renderGate(ctx, body, time, ready) {
    const col = ready ? '#3ef5a3' : '#c485ff';
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
    g.addColorStop(0, ready ? 'rgba(62,245,163,0.8)' : 'rgba(196,133,255,0.65)');
    g.addColorStop(0.45, 'rgba(56,232,255,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();

    // 5 harmonic nodes on the gate circumference
    for (let i = 0; i < 5; i++) {
      const a = time * 0.25 + (i / 5) * Math.PI * 2;
      ctx.fillStyle = ready ? '#3ef5a3' : '#38e8ff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 38, Math.sin(a) * 38, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _renderSentinel(ctx, sen, time) {
    ctx.save();
    ctx.translate(sen.x, sen.y);
    ctx.rotate(time * 1.1);

    // Warning aura
    ctx.strokeStyle = sen.alert > 0 ? 'rgba(255, 77, 109, 0.55)' : 'rgba(255, 179, 71, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 34 + Math.sin(time * 5) * 4, 0, Math.PI * 2);
    ctx.stroke();

    // Geometric diamond drone chassis
    ctx.fillStyle = '#251a33';
    ctx.strokeStyle = sen.alert > 0 ? '#ff4d6d' : '#ffb347';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sen.alert > 0 ? '#ff4d6d' : '#ffcf6e';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderBeam(ctx, ship, targetPos, kind, time) {
    ctx.save();
    const sx = ship.x + Math.cos(ship.angle) * 16;
    const sy = ship.y + Math.sin(ship.angle) * 16;
    const mainCol = kind === 'SKIM' ? '#3ef5a3' : '#38e8ff';
    const coreCol = kind === 'SKIM' ? '#d4ffec' : '#ffffff';

    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 5 + Math.sin(time * 40) * 1.5;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(targetPos.x, targetPos.y);
    ctx.stroke();

    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(targetPos.x, targetPos.y);
    ctx.stroke();

    // Impact glow
    ctx.fillStyle = mainCol;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(targetPos.x, targetPos.y, 7 + Math.sin(time * 30) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderShip(ctx, ship, time, scanning) {
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    // Directional Quantum Scanner Cone
    if (scanning) {
      const sg = ctx.createRadialGradient(14, 0, 8, 14, 0, 185);
      sg.addColorStop(0, 'rgba(56, 232, 255, 0.34)');
      sg.addColorStop(0.6, 'rgba(62, 245, 163, 0.14)');
      sg.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.arc(14, 0, 185, -0.44, 0.44);
      ctx.closePath();
      ctx.fill();

      // Animated wave arc inside cone
      const waveR = ((time * 160) % 165) + 20;
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(14, 0, waveR, -0.4, 0.4);
      ctx.stroke();
    }

    // Twin Ion Thruster Plumes
    if (ship.thrust > 0.05) {
      const len = (14 + ship.thrust * 24) * (0.85 + Math.sin(time * 48) * 0.15);
      for (const oy of [-5.5, 5.5]) {
        const pg = ctx.createLinearGradient(-12, oy, -12 - len, oy);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.35, '#38e8ff');
        pg.addColorStop(1, 'rgba(56, 232, 255, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(-11, oy - 3);
        ctx.lineTo(-12 - len, oy);
        ctx.lineTo(-11, oy + 3);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Swept explorer wings
    ctx.fillStyle = '#1b2c44';
    ctx.strokeStyle = '#6ec8f0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(-10, -17);
    ctx.lineTo(-15, -14);
    ctx.lineTo(-11, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4, 5);
    ctx.lineTo(-10, 17);
    ctx.lineTo(-15, 14);
    ctx.lineTo(-11, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main fuselage (ASTRALIS-IV)
    ctx.fillStyle = '#d6e7f7';
    ctx.strokeStyle = '#89b8d9';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(7, -6.5);
    ctx.lineTo(-12, -7.5);
    ctx.lineTo(-15, -4);
    ctx.lineTo(-15, 4);
    ctx.lineTo(-12, 7.5);
    ctx.lineTo(7, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent racing stripe
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(-8, -1.6, 15, 3.2);

    // Glowing cockpit canopy
    ctx.fillStyle = '#52f7ff';
    ctx.beginPath();
    ctx.ellipse(6.5, 0, 5.2, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wingtip nav lights
    ctx.fillStyle = '#3ef5a3';
    ctx.beginPath();
    ctx.arc(-11, -15, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(-11, 15, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderWarpOverlay(ctx, w, h, progress) {
    const intensity = Math.sin(progress * Math.PI);
    ctx.save();
    ctx.fillStyle = `rgba(6, 16, 36, ${intensity * 0.65})`;
    ctx.fillRect(0, 0, w, h);

    ctx.translate(w * 0.5, h * 0.5);
    const streaks = 64;
    for (let i = 0; i < streaks; i++) {
      const a = (i / streaks) * Math.PI * 2 + progress * 0.4;
      const r1 = 30 + ((i * 37) % 120);
      const r2 = r1 + (180 + (i % 5) * 90) * intensity;
      ctx.strokeStyle = i % 3 === 0 ? `rgba(196,133,255,${intensity})` : `rgba(56,232,255,${intensity})`;
      ctx.lineWidth = 1.6 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderMinimap(ctx, w, h, game) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(4, 10, 22, 0.92)';
    ctx.fillRect(0, 0, w, h);

    if (game.mode === 'SURFACE' && game.surface) {
      this._renderSurfaceMinimap(ctx, w, h, game.surface);
      return;
    }

    const sys = game.currentSystem;
    const ship = game.space.ship;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.max(1150, ...sys.bodies.map((b) => b.orbitRadius + 90));
    const scale = (Math.min(w, h) * 0.45) / maxR;

    // Radar range circles
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 0.98]) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.46 * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Star + Corona Skim Zone ring
    const coronaOuter = game.space.getCoronaZone(sys.star).outerR * scale;
    ctx.strokeStyle = game.space.coronaSkimming ? 'rgba(255, 214, 107, 0.85)' : 'rgba(255, 186, 86, 0.36)';
    ctx.lineWidth = game.space.coronaSkimming ? 1.5 : 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, coronaOuter), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = sys.star.mid;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Asteroids faint dots
    ctx.fillStyle = 'rgba(180, 175, 165, 0.45)';
    for (const a of sys.asteroids) {
      if (a.depleted) continue;
      ctx.fillRect(cx + a.x * scale - 1, cy + a.y * scale - 1, 2, 2);
    }

    // Bodies
    const obj = game.getActiveObjective ? game.getActiveObjective() : null;
    const objBodyId = obj && obj.targetBody ? obj.targetBody.id : null;
    for (const b of sys.bodies) {
      const bx = cx + b.x * scale;
      const by = cy + b.y * scale;
      const selected = game.space.selectedBodyId === b.id;
      const isObj = objBodyId === b.id;
      ctx.fillStyle = b.kind === 'RELAY' || b.kind === 'GATE'
        ? '#c485ff'
        : b.kind === 'DERELICT'
          ? '#ffb347'
          : b.landable
            ? '#3ef5a3'
            : '#6ec4ff';
      ctx.beginPath();
      ctx.arc(bx, by, b.kind === 'GAS_GIANT' ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (isObj) {
        ctx.strokeStyle = '#c485ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (selected) {
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Sentinels
    ctx.fillStyle = '#ff4d6d';
    for (const sen of sys.sentinels) {
      ctx.beginPath();
      ctx.arc(cx + sen.x * scale, cy + sen.y * scale, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player ship arrow
    const sx = cx + ship.x * scale;
    const sy = cy + ship.y * scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -3.5);
    ctx.lineTo(-4, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _renderSurfaceMinimap(ctx, w, h, surf) {
    // Side-scrolling terrain profile radar
    const worldW = surf.worldWidth;
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.beginPath();
    for (let px = 0; px <= w; px += 4) {
      const wx = (px / w) * worldW;
      const ty = surf.getTerrainY(wx);
      const my = h * 0.28 + ((ty - 240) / 380) * (h * 0.56);
      if (px === 0) ctx.moveTo(px, my);
      else ctx.lineTo(px, my);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.fill();
    ctx.stroke();

    // Lander marker
    const lx = (surf.landerX / worldW) * w;
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(lx - 3, h * 0.22, 6, 12);

    // Biome hazard zones / vents on minimap
    for (const hz of surf.hazards || surf.vents || []) {
      const hx = (hz.x / worldW) * w;
      ctx.fillStyle = hz.kind === 'MAGMA_VENT' || hz.kind === 'LAVA_POOL'
        ? '#ff5e3a'
        : hz.kind === 'CRYO_GEYSER'
          ? '#6ef0ff'
          : hz.kind === 'EM_STORM'
            ? '#ffe066'
            : hz.kind === 'HARMONIC_SURGE'
              ? '#c485ff'
              : 'rgba(255, 179, 71, 0.7)';
      ctx.fillRect(hx - 2, h * 0.62, 4, 8);
    }

    // Features (crystals, monoliths, biome POIs, beacons)
    for (const f of surf.features) {
      if (f.depleted) continue;
      const fx = (f.x / worldW) * w;
      const isMajor = Boolean(f.interactive);
      ctx.fillStyle = f.accent
        ? (f.resolved ? 'rgba(62,245,163,0.45)' : f.accent)
        : f.kind === 'MONOLITH'
          ? '#c485ff'
          : f.kind === 'BEACON'
            ? '#ffb347'
            : '#3ef5a3';
      ctx.beginPath();
      ctx.arc(fx, isMajor ? h * 0.34 : h * 0.45, isMajor ? 4.2 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rover marker
    const rx = (surf.rover.x / worldW) * w;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(rx, h * 0.52, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '600 9px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(180,220,255,0.75)';
    ctx.fillText(`LIDAR · ${surf.body.biomeKey || 'SURFACE'}`, 8, 14);
  }
}
