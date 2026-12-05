// Procedural HTML5 Canvas 2D renderer for Space Mode, offscreen-baked planets, volumetric nebulae, and Tactical Minimap.

import { mulberry32, Noise2D, hexToRgb, rgbToCss, clamp, lerp } from './rng.js';
import { BIOMES } from './galaxy.js';

export class SpaceRenderer {
  constructor() {
    this.planetCache = new Map();
    this.nebulaCache = new Map();
    this.starLayers = this._buildStarLayers();
  }

  _buildStarLayers() {
    const rng = mulberry32(991042);
    const colors = ['#ffffff', '#d9eeff', '#bfe3ff', '#fff0cf', '#ffd3a8', '#b8d4ff'];
    const layers = [
      { parallax: 0.06, stars: [] },
      { parallax: 0.14, stars: [] },
      { parallax: 0.28, stars: [] },
    ];
    const counts = [210, 140, 85];
    for (let l = 0; l < layers.length; l++) {
      for (let i = 0; i < counts[l]; i++) {
        layers[l].stars.push({
          x: rng() * 2400,
          y: rng() * 1600,
          r: l === 0 ? 0.6 + rng() * 0.9 : l === 1 ? 0.9 + rng() * 1.2 : 1.1 + rng() * 1.6,
          alpha: 0.35 + rng() * 0.65,
          phase: rng() * Math.PI * 2,
          speed: 0.8 + rng() * 2.2,
          color: colors[Math.floor(rng() * colors.length)],
        });
      }
    }
    return layers;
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

    // 1. Pre-baked nebula backdrop with subtle drift
    const neb = this.getNebulaCanvas(currentSystem);
    ctx.drawImage(neb, 0, 0, w, h);

    // 2. Parallax spectral starfield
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

    // 5. Central Star (or Pulsar / Binary / Singularity)
    this._renderStar(ctx, currentSystem.star, time, space.solarFlare);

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

    // 15b. On-Screen Directional Waypoint Arrows (Objective & Selected Target)
    if (game.mode !== 'TITLE') {
      this._renderSpaceWaypoints(ctx, w, h, game);
    }

    // 16. Warp Jump Hyperspace Streak Effect
    if (warpAnim.active) {
      this._renderWarpOverlay(ctx, w, h, warpAnim.progress);
    }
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

      // Back half of planetary rings
      if (body.hasRings) {
        this._renderRings(ctx, body.radius, body.ringTilt, body.ringColor, 'BACK');
      }

      ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);

      // Directional sunlight shadow facing away from central star (0,0)
      const angleToStar = Math.atan2(-body.y, -body.x);
      ctx.save();
      ctx.rotate(angleToStar);
      const sh = ctx.createLinearGradient(body.radius * 0.55, 0, -body.radius * 0.95, 0);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(0.55, 'rgba(3, 6, 16, 0.32)');
      sh.addColorStop(1, 'rgba(2, 4, 12, 0.76)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius * 1.01, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Front half of planetary rings
      if (body.hasRings) {
        this._renderRings(ctx, body.radius, body.ringTilt, body.ringColor, 'FRONT');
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

    // Star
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
