// Main game controller, state machine, persistence, input router, and loop for ASTRALIS: THE SILENT REACH.

import { dist } from './rng.js';
import { generateGalaxy } from './galaxy.js';
import { getEncounter } from './encounters.js';
import { getComputedStats } from './upgrades.js';
import { AudioEngine } from './audio.js';
import { SpaceRenderer } from './renderer.js';
import { SpaceController } from './space.js';
import { SurfaceExplorer } from './surface.js';
import { UIManager } from './ui.js';

const SAVE_KEY = 'astralis_silent_reach_save_v1';

class AstralisGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.audio = new AudioEngine();
    this.renderer = new SpaceRenderer();
    this.space = new SpaceController(this);
    this.ui = new UIManager(this);

    this.pendingSeed = 42077;
    this.mode = 'TITLE'; // TITLE | SPACE | SURFACE | STARMAP | REFIT | ENCOUNTER | CODEX | VICTORY | GAMEOVER
    this.viewMode = 'ORBITAL'; // ORBITAL | COCKPIT
    this.returnMode = 'SPACE';
    this.surface = null;
    this.time = 0;
    this.viewFlash = 0;
    this.warpAnim = { active: false, progress: 0, targetSystemId: null, swapped: false };

    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };

    this._initFreshWorld(this.pendingSeed);
    this.ui.refreshTitle(this._hasSavedGame(), this.pendingSeed);
    this.ui.syncModeVisibility('TITLE');

    this._bindInputs();
    this._handleResize();
    window.addEventListener('resize', () => this._handleResize());

    this._exposeDebugHandle();

    this._lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _initFreshWorld(seed) {
    this.galaxy = generateGalaxy(seed);
    this.currentSystem = this.galaxy.systems[0];
    this.state = {
      seed,
      currentSystemId: 0,
      resources: {
        fuel: 120,
        hull: 100,
        ore: 12,
        crystals: 4,
        isotopes: 0,
        warpCells: 3,
        probes: 2,
        credits: 150,
      },
      upgrades: {
        ionDrive: 1,
        warpCore: 1,
        scanner: 1,
        laser: 1,
        hull: 1,
        rover: 1,
      },
      relaysDecoded: [],
      codex: [
        {
          id: 'intro_mission',
          category: 'HARMONIC RELAYS',
          title: 'Directive: The Silent Reach',
          system: 'Helios Verge',
          text: 'Expedition vessel ASTRALIS-IV has entered Helios Verge. Scan uncharted worlds, deploy the Pathfinder-2 surface rover, and decode all 5 Ancient Harmonic Relays to awaken the Silent Reach Gate in Aethelgard Terminus.',
        },
      ],
      log: [],
      victoryAchieved: false,
    };
    this.renderer.planetCache.clear();
    if (this.renderer.moonCache) this.renderer.moonCache.clear();
    this.renderer.nebulaCache.clear();
    this.space.enterSystem(this.currentSystem, true);
    this.logEvent('ASTRALIS-IV entered Helios Verge. Veridia Prime and Harmonic Relay Alpha detected on lidar.', 'INFO');
  }

  setViewMode(nextView) {
    if (nextView !== 'ORBITAL' && nextView !== 'COCKPIT') return;
    if (this.viewMode === nextView) return;
    this.viewMode = nextView;
    this.viewFlash = 1.0;
    this.ui.syncViewMode(this.viewMode);
    this.logEvent(
      nextView === 'COCKPIT'
        ? 'Camera switched to First-Person Bridge Cockpit View.'
        : 'Camera switched to Top-Down Orbital Tactical View.',
      'INFO',
    );
  }

  toggleViewMode() {
    if (this.mode !== 'SPACE') {
      if (this.mode === 'SURFACE') {
        this.ui.showToast('Surface Rover Active', 'Ascend to orbit [E] to toggle Orbital / Cockpit views.', 'amber');
      }
      return;
    }
    this.audio.unlock();
    this.audio.playClick();
    this.setViewMode(this.viewMode === 'ORBITAL' ? 'COCKPIT' : 'ORBITAL');
  }

  rerollSeed() {
    this.pendingSeed = Math.floor(10000 + Math.random() * 89999);
    this._initFreshWorld(this.pendingSeed);
    this.ui.refreshTitle(this._hasSavedGame(), this.pendingSeed);
  }

  startNewExpedition(seed) {
    this._initFreshWorld(seed);
    this.surface = null;
    this.setMode('SPACE');
    this.audio.setMode('SPACE');
    this.ui.showToast('Expedition Launched', 'Hold [SPACE] near Veridia Prime to complete an active orbital scan.', 'cyan');
    this.saveGame();
  }

  continueSavedExpedition() {
    if (!this.loadGame()) {
      this.startNewExpedition(this.pendingSeed);
      return;
    }
    this.surface = null;
    this.setMode('SPACE');
    this.audio.setMode('SPACE');
    this.ui.showToast('Expedition Resumed', `Telemetry restored in ${this.currentSystem.name}.`, 'emerald');
  }

  setMode(newMode) {
    if (newMode === 'SPACE' || newMode === 'SURFACE') {
      this.returnMode = newMode;
    }
    this.mode = newMode;
    this.ui.syncModeVisibility(newMode);
    if (newMode !== 'SPACE') {
      this.audio.setCorona(0, 0);
    }
    if (newMode !== 'SPACE' && newMode !== 'SURFACE') {
      this.audio.setThrust(0);
      this.audio.setBeam(false);
    }
  }

  toggleModal(modalMode) {
    if (this.mode === 'TITLE') return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.mode === modalMode) {
      this.closeModals();
    } else {
      if (this.mode === 'SPACE' || this.mode === 'SURFACE') {
        this.returnMode = this.mode;
      }
      this.setMode(modalMode);
    }
  }

  closeModals() {
    if (this.mode === 'TITLE') return;
    this.setMode(this.returnMode || 'SPACE');
  }

  openEncounter(encounterId, body = null) {
    const enc = getEncounter(encounterId);
    if (this.mode === 'SPACE' || this.mode === 'SURFACE') {
      this.returnMode = this.mode;
    }
    this.audio.playDiscovery();
    this.ui.openEncounterModal(enc, body);
    this.setMode('ENCOUNTER');
  }

  enterSurface(body) {
    if (!body || !body.landable) {
      this.ui.showToast('Orbital Scan Only', `${body ? body.name : 'Body'} has no solid surface for rover deployment.`, 'amber');
      return;
    }
    this.audio.playLanding();
    this.surface = new SurfaceExplorer(this, body, this.currentSystem);
    this.setMode('SURFACE');
    this.audio.setMode('SURFACE');
    this.logEvent(`Landed ASTRALIS-IV on ${body.name}. Pathfinder-2 rover deployed.`, 'INFO');
    this.ui.showToast(`Landed on ${body.name}`, `Biome: ${this.surface.biome.label} · Hazards: ${this.surface.biome.hazardName || this.surface.biome.hazard}`, 'emerald');
    this.saveGame();
  }

  ascendToOrbit() {
    if (!this.surface) return;
    const body = this.surface.body;
    const name = body.name;
    // Permanently mark planet completed once surface expedition finishes / returns to orbit
    body.visitedSurface = true;
    body.completed = true;
    this.audio.playLanding();
    this.surface = null;
    this.setMode('SPACE');
    this.audio.setMode('SPACE');
    const nextObj = this.getActiveObjective();
    if (nextObj && nextObj.targetBody && nextObj.targetBody.id !== body.id) {
      this.space.selectedBodyId = nextObj.targetBody.id;
    }
    this.ui._lastHudTick = 0;
    this.logEvent(`Ascended from ${name} back into orbital flight.`, 'INFO');
    this.ui.showToast('Orbital Insertion Complete', `ASTRALIS-IV back in orbit around ${name}.`, 'cyan');
    this.saveGame();
  }

  warpToSystem(targetId) {
    this.closeModals();
    this.audio.playWarpJump();
    this.warpAnim = { active: true, progress: 0, targetSystemId: targetId, swapped: false };
    this.logEvent(`Initiated hyperlane warp jump to ${this.galaxy.systems[targetId].name}...`, 'INFO');
  }

  markBodyCompleted(body) {
    if (!body) return;
    body.completed = true;
  }

  isBodyComplete(body) {
    if (!body) return true;
    if (body.kind === 'RELAY') {
      return this.state.relaysDecoded.includes(body.relayIndex) || Boolean(body.completed);
    }
    if (body.kind === 'GATE') {
      return Boolean(this.state.victoryAchieved);
    }
    if (body.kind === 'DERELICT') {
      return Boolean(body.completed || body.encounterResolved || body.scanned);
    }
    // PLANET or GAS_GIANT: permanently complete once orbital scan or surface exploration finishes
    return Boolean(body.completed || body.scanned || body.visitedSurface || body.surfaceFullyExplored);
  }

  onBodyScanned(body) {
    const stats = getComputedStats(this.state.upgrades);
    const creditReward = Math.round(body.scanValue * stats.scanCreditMult);
    this.state.resources.credits += creditReward;

    // Permanently mark scanned planet/body completed so the objective tracker never re-tracks it
    if (body.kind !== 'RELAY' && body.kind !== 'GATE') {
      body.completed = true;
    }

    let extraTxt = '';
    if (Math.random() < stats.isotopeChance) {
      this.state.resources.isotopes += 1;
      extraTxt = ' & +1 Exotic Isotope';
    }

    this.audio.playScanComplete();
    const unlockMsg = body.landable
      ? `UNLOCKED · PRESS [E] TO LAND`
      : body.skimmable
        ? `ORBITAL SCAN ONLY · +${creditReward} XENOLITHS`
        : `SURVEYED +${creditReward} XENOLITHS`;
    this.space.addFloatText(body.x, body.y - body.radius - 20, unlockMsg, '#3ef5a3');
    this.logEvent(`Surveyed ${body.name} (${body.biomeLabel}) — +${creditReward} Xenoliths${extraTxt}.`, 'DISCOVERY');

    const suffix = body.landable
      ? ' · Landing unlocked — Press [E] to Deploy Rover!'
      : body.skimmable
        ? ' · Orbital Scan Only (Hold [SPACE] to skim Deuterium).'
        : body.encounterId
          ? ' · Press [E] to investigate!'
          : '';
    this.ui.showToast(`Surveyed ${body.name}`, `+${creditReward} Xenoliths${extraTxt}${suffix}`, 'emerald');

    this.addCodexEntry({
      id: `scan_${body.id}`,
      category: body.kind === 'RELAY' || body.kind === 'GATE' ? 'HARMONIC RELAYS' : body.kind === 'DERELICT' ? 'RELICS & ANOMALIES' : 'WORLDS',
      title: `${body.name} (${body.biomeLabel})`,
      system: this.currentSystem.name,
      text: body.lore || `Orbital spectral analysis complete. Resource rating: ${body.richness}.`,
    });

    // Advance selection immediately for non-landable completed bodies so HUD telemetry tracks next target
    if (!body.landable && this.isBodyComplete(body)) {
      const nextObj = this.getActiveObjective();
      if (nextObj && nextObj.targetBody) {
        this.space.selectedBodyId = nextObj.targetBody.id;
      }
    }
    this.ui._lastHudTick = 0;
    this.saveGame();
  }

  _findShortestPath(startId, targetId) {
    if (startId === targetId) return [startId];
    const visited = new Set([startId]);
    const queue = [[startId]];
    while (queue.length) {
      const path = queue.shift();
      const last = path[path.length - 1];
      const sys = this.galaxy.systems[last];
      if (!sys) continue;
      for (const nextId of sys.links || []) {
        if (nextId === targetId) return [...path, nextId];
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push([...path, nextId]);
        }
      }
    }
    return [startId];
  }

  _findNearestRelaySystem() {
    const relays = this.state.relaysDecoded;
    let best = null;
    for (const sys of this.galaxy.systems) {
      if (sys.id === this.currentSystem.id) continue;
      const rb = sys.bodies.find((b) => b.kind === 'RELAY' && !relays.includes(b.relayIndex));
      if (!rb) continue;
      const path = this._findShortestPath(this.currentSystem.id, sys.id);
      const hops = Math.max(1, path.length - 1);
      if (!best || hops < best.hops || (hops === best.hops && rb.relayIndex < best.relayIndex)) {
        best = { sys, rb, path, hops, relayIndex: rb.relayIndex };
      }
    }
    return best;
  }

  getActiveObjective() {
    const relays = this.state.relaysDecoded;
    const relayCount = relays.length;

    // SURFACE MODE: point to next unresolved surface POI, then back to ASTRALIS-IV Lander
    if (this.mode === 'SURFACE' && this.surface) {
      const surf = this.surface;
      const unresolved = surf.features
        .filter((f) => f.interactive && !f.resolved)
        .sort((a, b) => Math.abs(a.x - surf.rover.x) - Math.abs(b.x - surf.rover.x));
      if (unresolved.length > 0) {
        const poi = unresolved[0];
        const dx = Math.round(poi.x - surf.rover.x);
        const dir = dx >= 0 ? 'EAST' : 'WEST';
        return {
          stepTag: `SURFACE SURVEY · ${surf.body.name.toUpperCase()}`,
          title: `Investigate ${poi.label || 'Surface POI'}`,
          detail: `Drive ${dir} (${Math.abs(dx)}m) and press [E] to interact. Watch for ${surf.biome.hazardName || surf.biome.hazard}.`,
          targetBody: null,
          targetSystem: this.currentSystem,
          nextHopSystem: null,
          routeIds: [],
          hops: 0,
          allLocalComplete: false,
          surfaceTargetX: poi.x,
          surfaceTargetLabel: poi.label || 'POI',
          accent: poi.accent || '#c485ff',
          actionLabel: null,
        };
      }
      surf.body.surfaceFullyExplored = true;
      surf.body.completed = true;
      const dx = Math.round(surf.landerX - surf.rover.x);
      return {
        stepTag: `SURFACE COMPLETE · ${surf.body.name.toUpperCase()}`,
        title: 'Ascend to Orbit',
        detail: Math.abs(dx) < 120
          ? 'All surface POIs complete! At ASTRALIS-IV Lander — press [E] to launch back into orbit.'
          : `All surface POIs complete! Return ${dx >= 0 ? 'EAST' : 'WEST'} (${Math.abs(dx)}m) to ASTRALIS-IV Lander and press [E].`,
        targetBody: null,
        targetSystem: this.currentSystem,
        nextHopSystem: null,
        routeIds: [],
        hops: 0,
        allLocalComplete: true,
        surfaceTargetX: surf.landerX,
        surfaceTargetLabel: 'ASTRALIS-IV LANDER',
        accent: '#38e8ff',
        actionLabel: null,
      };
    }

    // PRIORITY 4: All 5/5 Relays decoded -> guide directly to the Silent Reach Gate for Victory!
    if (relayCount >= 5 && !this.state.victoryAchieved) {
      const gateBody = this.currentSystem.bodies.find((b) => b.kind === 'GATE');
      if (gateBody) {
        const inRange = this.space.isInInteractRange(gateBody);
        const km = Math.round(this.space.getEdgeDistance(gateBody));
        return {
          stepTag: 'FINAL OBJECTIVE · 5/5 RELAYS ACTIVE',
          title: inRange ? 'Press [E] · Awaken Silent Reach Gate' : 'Approach the Silent Reach Gate',
          detail: inRange
            ? 'In hypergate range! Press [E] now to transmit the 5-Relay Chord and achieve Victory.'
            : `Follow the waypoint arrow to the Silent Reach Gate (${km} km) and press [E] to trigger Victory.`,
          targetBody: gateBody,
          targetSystem: this.currentSystem,
          nextHopSystem: null,
          routeIds: [],
          hops: 0,
          allLocalComplete: false,
          accent: '#ffd66b',
          actionLabel: 'TRACK TARGET',
        };
      }
      const terminus = this.galaxy.systems[17];
      const path = this._findShortestPath(this.currentSystem.id, 17);
      const hops = Math.max(1, path.length - 1);
      const nextHop = this.galaxy.systems[path[1]] || terminus;
      return {
        stepTag: `FINAL OBJECTIVE · ${hops} JUMP${hops > 1 ? 'S' : ''} TO GATE`,
        title: `Press [M] Star Map and Warp to ${terminus.name}`,
        detail: hops === 1
          ? `All 5/5 Relays decoded! Press [M] Star Map and Warp directly to ${terminus.name} to awaken the Silent Reach Gate.`
          : `All 5/5 Relays decoded! Press [M] Star Map and Warp via ${nextHop.name} toward ${terminus.name} (${hops} jumps).`,
        targetBody: null,
        targetSystem: terminus,
        nextHopSystem: nextHop,
        routeIds: path,
        hops,
        allLocalComplete: true,
        accent: '#ffd66b',
        actionLabel: 'STAR MAP [M]',
      };
    }

    // PRIORITY 1: Current system has an undecoded Ancient Harmonic Relay -> point directly to it!
    const localRelay = this.currentSystem.bodies.find((b) => b.kind === 'RELAY' && !this.isBodyComplete(b));
    if (localRelay) {
      const inRange = this.space.isInInteractRange(localRelay);
      const km = Math.round(this.space.getEdgeDistance(localRelay));
      return {
        stepTag: `HARMONIC RELAY ${relayCount + 1}/5 · IN SYSTEM`,
        title: inRange ? `Press [E] · Decode ${localRelay.name}` : `Decode ${localRelay.name}`,
        detail: inRange
          ? `In harmonic range of ${localRelay.name}! Press [E] to synchronize and decode Relay Key #${relayCount + 1}/5.`
          : `Follow the waypoint arrow to ${localRelay.name} (${km} km) or click TRACK, then press [E] in range to decode.`,
        targetBody: localRelay,
        targetSystem: this.currentSystem,
        nextHopSystem: null,
        routeIds: [],
        hops: 0,
        allLocalComplete: false,
        accent: '#c485ff',
        actionLabel: 'TRACK TARGET',
      };
    }

    // PRIORITY 3: Current system's Relay / Main Objective is done -> IMMEDIATELY guide to next Relay System via Star Map!
    // Never track already-explored planets or force optional side-scans before warping.
    if (relayCount < 5) {
      const best = this._findNearestRelaySystem();
      if (best) {
        const nextHop = this.galaxy.systems[best.path[1]] || best.sys;
        // Fuel safety check so a player following only the objective tracker can never softlock
        const stats = getComputedStats(this.state.upgrades);
        const mapDist = dist(this.currentSystem.mapX, this.currentSystem.mapY, nextHop.mapX, nextHop.mapY);
        const baseFuelCost = Math.max(8, Math.round((16 + mapDist * 45) * stats.warpFuelMult));
        const neededFuel = this.state.resources.warpCells >= 1 ? baseFuelCost : baseFuelCost + 18;
        if (this.state.resources.fuel < neededFuel) {
          const skimBody = this.currentSystem.bodies.find((b) => b.skimmable && b.fuelLeft > 8);
          if (skimBody) {
            return {
              stepTag: 'LOW JUMP FUEL · REFUEL REQUIRED',
              title: skimBody.scanned ? `Skim Fuel at ${skimBody.name}` : `Scan & Skim ${skimBody.name}`,
              detail: skimBody.scanned
                ? `Need ${neededFuel} Fuel to warp to ${nextHop.name}. Approach ${skimBody.name} and hold [SPACE] to skim Deuterium.`
                : `Need ${neededFuel} Fuel to warp to ${nextHop.name}. Scan ${skimBody.name} with [SPACE], then hold [SPACE] to skim Fuel.`,
              targetBody: skimBody,
              targetSystem: this.currentSystem,
              nextHopSystem: null,
              routeIds: [],
              hops: 0,
              allLocalComplete: false,
              accent: '#ffb347',
              actionLabel: 'TRACK TARGET',
            };
          }
        }

        const routeTxt = best.hops === 1
          ? `Warp directly to ${best.sys.name}`
          : `Warp via ${nextHop.name} toward ${best.sys.name} (${best.hops} jumps)`;
        return {
          stepTag: `NEXT RELAY ${relayCount + 1}/5 · ${best.hops} JUMP${best.hops > 1 ? 'S' : ''}`,
          title: `Press [M] Star Map and Warp to ${best.sys.name}`,
          detail: `System objective complete! Press [M] Star Map and ${routeTxt} to decode ${best.rb.name}.`,
          targetBody: null,
          targetSystem: best.sys,
          nextHopSystem: nextHop,
          routeIds: best.path,
          hops: best.hops,
          allLocalComplete: true,
          accent: '#c485ff',
          actionLabel: 'STAR MAP [M]',
        };
      }
    }

    // POST-VICTORY FREE EXPLORATION: only track permanently uncompleted worlds (never re-track completed bodies)
    const remainingLocal = this.currentSystem.bodies.filter((b) => !this.isBodyComplete(b));
    if (remainingLocal.length > 0) {
      const sorted = [...remainingLocal].sort(
        (a, b) => this.space.getEdgeDistance(a) - this.space.getEdgeDistance(b),
      );
      const nextBody = sorted[0];
      return {
        stepTag: `FREE EXPLORATION · ${remainingLocal.length} UNCHARTED`,
        title: `Survey ${nextBody.name}`,
        detail: `Approach ${nextBody.name} and hold [SPACE] to survey.`,
        targetBody: nextBody,
        targetSystem: this.currentSystem,
        nextHopSystem: null,
        routeIds: [],
        hops: 0,
        allLocalComplete: false,
        accent: '#38e8ff',
        actionLabel: 'TRACK TARGET',
      };
    }

    let bestUnexploredSys = null;
    for (const sys of this.galaxy.systems) {
      if (sys.id === this.currentSystem.id) continue;
      if (sys.bodies.some((b) => !this.isBodyComplete(b))) {
        const path = this._findShortestPath(this.currentSystem.id, sys.id);
        const hops = Math.max(1, path.length - 1);
        if (!bestUnexploredSys || hops < bestUnexploredSys.hops) {
          bestUnexploredSys = { sys, path, hops };
        }
      }
    }
    if (bestUnexploredSys) {
      const nextHop = this.galaxy.systems[bestUnexploredSys.path[1]] || bestUnexploredSys.sys;
      return {
        stepTag: 'SILENT REACH AWAKENED · FREE EXPLORATION',
        title: `Press [M] Star Map and Warp to ${bestUnexploredSys.sys.name}`,
        detail: `All worlds in ${this.currentSystem.name} complete! Press [M] Star Map to chart remaining systems.`,
        targetBody: null,
        targetSystem: bestUnexploredSys.sys,
        nextHopSystem: nextHop,
        routeIds: bestUnexploredSys.path,
        hops: bestUnexploredSys.hops,
        allLocalComplete: true,
        accent: '#ffd66b',
        actionLabel: 'STAR MAP [M]',
      };
    }

    return {
      stepTag: 'SILENT REACH AWAKENED · 100% CHARTED',
      title: 'Sector Fully Charted',
      detail: 'All 18 star systems and 5 Harmonic Relays are complete. Press [M] Star Map to cruise the Silent Reach.',
      targetBody: null,
      targetSystem: this.currentSystem,
      nextHopSystem: null,
      routeIds: [],
      hops: 0,
      allLocalComplete: true,
      accent: '#ffd66b',
      actionLabel: 'STAR MAP [M]',
    };
  }

  addCodexEntry(entry) {
    if (this.state.codex.some((e) => e.id === entry.id)) return;
    this.state.codex.unshift(entry);
  }

  logEvent(text, kind = 'INFO') {
    const mins = Math.floor(this.time / 60);
    const secs = Math.floor(this.time % 60);
    const stamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.state.log.unshift({ time: stamp, text, kind });
    if (this.state.log.length > 60) this.state.log.length = 60;
    this.ui.updateLiveLog();
  }

  triggerVictory() {
    this.state.victoryAchieved = true;
    this.audio.playRelayChime();
    this.logEvent('Silent Reach Gate activated! Expedition Victory achieved!', 'RELAY');
    this.ui.showEndingModal(true);
    this.setMode('VICTORY');
    this.saveGame();
  }

  triggerGameOver(reason) {
    this.audio.playAlert();
    this.ui.showEndingModal(false, reason);
    this.setMode('GAMEOVER');
  }

  emergencyRescue() {
    const stats = getComputedStats(this.state.upgrades);
    this.state.resources.hull = stats.maxHull;
    this.state.resources.fuel = Math.max(this.state.resources.fuel, 80);
    this.currentSystem = this.galaxy.systems[0];
    this.state.currentSystemId = 0;
    this.surface = null;
    this.space.enterSystem(this.currentSystem, true);
    this.setMode('SPACE');
    this.logEvent('Emergency tow brought ASTRALIS-IV back to Helios Verge with hull restored.', 'INFO');
    this.saveGame();
  }

  // ================= PERSISTENCE =================
  _hasSavedGame() {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  saveGame() {
    try {
      const systemProgress = this.galaxy.systems.map((s) => ({
        id: s.id,
        visited: s.visited,
        bodies: s.bodies.map((b) => ({
          id: b.id,
          scanned: b.scanned,
          completed: Boolean(b.completed),
          visitedSurface: b.visitedSurface,
          surfaceFullyExplored: Boolean(b.surfaceFullyExplored),
          encounterResolved: b.encounterResolved,
          fuelLeft: b.fuelLeft,
          surfaceMinedIds: b.surfaceMinedIds,
          surfaceScannedIds: b.surfaceScannedIds,
        })),
        depletedAsts: s.asteroids.filter((a) => a.depleted).map((a) => a.id),
      }));
      const payload = {
        state: this.state,
        ship: { x: this.space.ship.x, y: this.space.ship.y, angle: this.space.ship.angle },
        systemProgress,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.ui.flashSaved();
    } catch {
      // Ignore storage quota / private mode failures cleanly
    }
  }

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !data.state) return false;
      this._initFreshWorld(data.state.seed || 42077);
      this.state = data.state;

      for (const sp of data.systemProgress || []) {
        const sys = this.galaxy.systems[sp.id];
        if (!sys) continue;
        sys.visited = sp.visited;
        const depSet = new Set(sp.depletedAsts || []);
        for (const a of sys.asteroids) {
          if (depSet.has(a.id)) a.depleted = true;
        }
        for (const bp of sp.bodies || []) {
          const b = sys.bodies.find((x) => x.id === bp.id);
          if (!b) continue;
          b.scanned = bp.scanned;
          b.completed = Boolean(bp.completed || bp.surfaceFullyExplored || (bp.scanned && b.kind !== 'RELAY' && b.kind !== 'GATE'));
          b.scanProgress = bp.scanned ? 1 : 0;
          b.visitedSurface = bp.visitedSurface;
          b.surfaceFullyExplored = Boolean(bp.surfaceFullyExplored);
          b.encounterResolved = bp.encounterResolved;
          b.fuelLeft = bp.fuelLeft;
          b.surfaceMinedIds = bp.surfaceMinedIds || [];
          b.surfaceScannedIds = bp.surfaceScannedIds || [];
        }
      }

      this.currentSystem = this.galaxy.systems[this.state.currentSystemId] || this.galaxy.systems[0];
      this.space.enterSystem(this.currentSystem, false);
      if (data.ship) {
        this.space.ship.x = data.ship.x;
        this.space.ship.y = data.ship.y;
        this.space.ship.angle = data.ship.angle;
        this.space.camera.x = data.ship.x;
        this.space.camera.y = data.ship.y;
      }
      this.ui.updateLiveLog();
      return true;
    } catch {
      return false;
    }
  }

  // ================= INPUTS & RESIZE =================
  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = w;
    this.viewH = h;
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (this.mode === 'TITLE') {
        if (e.code === 'Enter' || e.code === 'Space') {
          this.startNewExpedition(this.pendingSeed);
        }
        return;
      }

      if (e.code === 'Escape') {
        if (this.mode !== 'SPACE' && this.mode !== 'SURFACE') this.closeModals();
        return;
      }
      if (e.code === 'KeyM') {
        if (this.mode === 'SURFACE') {
          this.ui.showToast('In Planetary Atmosphere', 'Ascend to orbit [E] before engaging Star Map hyperdrive.', 'amber');
        } else {
          this.toggleModal('STARMAP');
        }
        return;
      }
      if (e.code === 'KeyU') {
        this.toggleModal('REFIT');
        return;
      }
      if (e.code === 'KeyL') {
        this.toggleModal('CODEX');
        return;
      }

      if (this.mode === 'SPACE') {
        if (e.code === 'KeyV') this.toggleViewMode();
        else if (e.code === 'KeyE') this.space.tryContextInteract();
        else if (e.code === 'KeyH' || e.code === 'Tab') this.space.cycleTarget();
        else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.space.adjustZoom(-1);
        else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.space.adjustZoom(1);
      } else if (this.mode === 'SURFACE' && this.surface) {
        if (e.code === 'KeyE') this.surface.tryInteract();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (e.button === 0) this.mouse.down = true;
      if (this.mode === 'SPACE') {
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        if (this.viewMode === 'COCKPIT') {
          this.space.handleCockpitClick(sx, sy, e.button === 2);
        } else {
          const world = this.space.screenToWorld(sx, sy, this.viewW, this.viewH);
          this.space.handleClick(world.x, world.y, e.button === 2);
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.mode === 'SPACE') {
        e.preventDefault();
        this.space.adjustZoom(e.deltaY);
      }
    }, { passive: false });
  }

  // ================= MAIN LOOP =================
  _loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    this.time += dt;
    this.viewFlash = Math.max(0, this.viewFlash - dt * 3.4);

    // Warp jump transition
    if (this.warpAnim.active) {
      this.warpAnim.progress += dt * 1.15;
      if (!this.warpAnim.swapped && this.warpAnim.progress >= 0.5) {
        this.warpAnim.swapped = true;
        const nextSys = this.galaxy.systems[this.warpAnim.targetSystemId];
        nextSys.visited = true;
        this.currentSystem = nextSys;
        this.state.currentSystemId = nextSys.id;
        this.space.enterSystem(nextSys, true);
        this.logEvent(`Arrived in ${nextSys.name} (${nextSys.star.label}, ${nextSys.sectorName}).`, 'INFO');
        this.ui.showToast(`Arrived: ${nextSys.name}`, `${nextSys.star.label} · ${nextSys.sectorName}`, 'cyan');
        this.saveGame();
      }
      if (this.warpAnim.progress >= 1) {
        this.warpAnim.active = false;
      }
    }

    // Update active simulation
    if (this.mode === 'SURFACE' && this.surface) {
      this.surface.update(dt, this.keys, this.mouse, this.viewW, this.viewH);
    } else {
      this.space.update(dt, this.keys, this.mouse);
    }

    // Render active viewport
    if (this.mode === 'SURFACE' && this.surface) {
      this.surface.render(this.ctx, this.viewW, this.viewH);
    } else if (this.mode !== 'TITLE' && this.viewMode === 'COCKPIT') {
      this.renderer.renderCockpit(this.ctx, this.viewW, this.viewH, this);
    } else {
      this.renderer.renderSpace(this.ctx, this.viewW, this.viewH, this);
    }

    // Subtle crisp optical transition flash when switching views
    if (this.viewFlash > 0.01) {
      this.ctx.save();
      this.ctx.fillStyle = `rgba(56, 232, 255, ${this.viewFlash * 0.16})`;
      this.ctx.fillRect(0, 0, this.viewW, this.viewH);
      this.ctx.restore();
    }

    // Render Tactical Minimap & Refresh HUD
    if (this.mode !== 'TITLE') {
      if (this.mode === 'SURFACE' || this.viewMode !== 'COCKPIT') {
        this.renderer.renderMinimap(this.minimapCtx, this.minimapCanvas.width, this.minimapCanvas.height, this);
      }
      this.ui.updateHUD(now);
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _exposeDebugHandle() {
    window.__ASTRALIS__ = {
      game: this,
      setViewMode: (m) => this.setViewMode(m),
      getState: () => ({
        mode: this.mode,
        viewMode: this.viewMode,
        system: this.currentSystem.name,
        systemId: this.currentSystem.id,
        resources: { ...this.state.resources },
        upgrades: { ...this.state.upgrades },
        relaysDecoded: [...this.state.relaysDecoded],
        codexCount: this.state.codex.length,
        ship: { ...this.space.ship },
        coronaSkimming: this.space.coronaSkimming,
        scannerOvercharge: Number(this.space.scannerOvercharge.toFixed(2)),
        thermalWarning: this.space.thermalWarning,
        slingshotActive: this.space.slingshot.active,
        slingshotBoost: Number(this.space.slingshot.boostTimer.toFixed(2)),
        rover: this.surface ? { ...this.surface.rover, biome: this.surface.body.biomeKey } : null,
        selectedBodyId: this.space.selectedBodyId,
        scanningBodyId: this.space.scanningBodyId,
      }),
      getObjective: () => {
        const obj = this.getActiveObjective();
        return {
          stepTag: obj.stepTag,
          title: obj.title,
          detail: obj.detail,
          targetBodyId: obj.targetBody ? obj.targetBody.id : null,
          targetBodyName: obj.targetBody ? obj.targetBody.name : null,
          targetSystemId: obj.targetSystem ? obj.targetSystem.id : null,
          targetSystemName: obj.targetSystem ? obj.targetSystem.name : null,
          nextHopSystemId: obj.nextHopSystem ? obj.nextHopSystem.id : null,
          nextHopSystemName: obj.nextHopSystem ? obj.nextHopSystem.name : null,
          routeIds: obj.routeIds || [],
          allLocalComplete: Boolean(obj.allLocalComplete),
        };
      },
      listBodies: () => this.currentSystem.bodies.map((b) => ({
        id: b.id,
        name: b.name,
        kind: b.kind,
        biomeKey: b.biomeKey,
        biomeLabel: b.biomeLabel,
        landable: b.landable,
        scanned: b.scanned,
        complete: this.isBodyComplete(b),
        scanProgress: b.scanProgress,
        edgeDist: Math.round(this.space.getEdgeDistance(b)),
        inScanRange: this.space.isInScanRange(b),
        inInteractRange: this.space.isInInteractRange(b),
        canLand: this.space.canLandOn(b),
      })),
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new AstralisGame();
});
