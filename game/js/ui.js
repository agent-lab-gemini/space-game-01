// HUD, Interactive Star Map, Refit & Fabrication Bay, Branching Encounters, and Discovery Codex UI controller.

import { dist } from './rng.js';
import { SECTORS } from './galaxy.js';
import { UPGRADE_DEFS, CRAFT_RECIPES, getComputedStats, canAfford, spendCost, cargoUsed } from './upgrades.js';

export class UIManager {
  constructor(game) {
    this.game = game;
    this.codexCategory = 'ALL';
    this.hoveredSystemId = null;
    this.selectedMapSystemId = null;
    this.activeEncounter = null;
    this.activeEncounterBody = null;
    this._lastHudTick = 0;

    this.el = {
      titleScreen: document.getElementById('title-screen'),
      btnLaunch: document.getElementById('btn-launch'),
      btnContinue: document.getElementById('btn-continue'),
      btnReseed: document.getElementById('btn-reseed'),
      seedLabel: document.getElementById('seed-label'),

      hud: document.getElementById('hud'),
      sysName: document.getElementById('hud-sys-name'),
      sysSub: document.getElementById('hud-sys-sub'),
      modeBadge: document.getElementById('hud-mode-badge'),
      relayBadge: document.getElementById('hud-relay-badge'),

      resFuel: document.getElementById('res-fuel'),
      barFuel: document.getElementById('bar-fuel'),
      resHullLabel: document.getElementById('res-hull-label'),
      resHull: document.getElementById('res-hull'),
      barHull: document.getElementById('bar-hull'),
      heatBarBlock: document.getElementById('heat-bar-block'),
      resHeatLabel: document.getElementById('res-heat-label'),
      resHeat: document.getElementById('res-heat'),
      barHeat: document.getElementById('bar-heat'),
      resOre: document.getElementById('res-ore'),
      resCrystals: document.getElementById('res-crystals'),
      resIsotopes: document.getElementById('res-isotopes'),
      resWarp: document.getElementById('res-warp'),
      resCredits: document.getElementById('res-credits'),
      resCargo: document.getElementById('res-cargo'),

      btnView: document.getElementById('btn-view'),
      btnMap: document.getElementById('btn-map'),
      btnRefit: document.getElementById('btn-refit'),
      btnCodex: document.getElementById('btn-codex'),
      btnMute: document.getElementById('btn-mute'),
      saveInd: document.getElementById('btn-save-ind'),

      targetName: document.getElementById('target-name'),
      targetType: document.getElementById('target-type'),
      targetDist: document.getElementById('target-dist'),
      targetStatus: document.getElementById('target-status'),
      targetTags: document.getElementById('target-tags'),
      targetLore: document.getElementById('target-lore'),
      btnTargetAction: document.getElementById('btn-target-action'),
      btnCycleTarget: document.getElementById('btn-cycle-target'),

      hudObjective: document.getElementById('hud-objective'),
      objKicker: document.getElementById('obj-kicker'),
      objTitle: document.getElementById('obj-title'),
      objDesc: document.getElementById('obj-desc'),
      objMeta: document.getElementById('obj-meta'),
      objPips: document.getElementById('obj-pips'),
      btnObjFocus: document.getElementById('btn-obj-focus'),

      liveLogList: document.getElementById('live-log-list'),
      btnOpenCodexLog: document.getElementById('btn-open-codex-log'),
      controlsHint: document.getElementById('hud-controls-hint'),

      starmapModal: document.getElementById('starmap-modal'),
      starmapCanvas: document.getElementById('starmap-canvas'),
      starmapDossier: document.getElementById('starmap-dossier'),
      btnCloseStarmap: document.getElementById('btn-close-starmap'),

      refitModal: document.getElementById('refit-modal'),
      refitStats: document.getElementById('refit-stats'),
      refitUpgrades: document.getElementById('refit-upgrades'),
      refitCraft: document.getElementById('refit-craft'),
      btnCloseRefit: document.getElementById('btn-close-refit'),

      encounterModal: document.getElementById('encounter-modal'),
      encTag: document.getElementById('enc-tag'),
      encTitle: document.getElementById('enc-title'),
      encVisual: document.getElementById('enc-visual'),
      encDesc: document.getElementById('enc-desc'),
      encChoices: document.getElementById('enc-choices'),
      encOutcome: document.getElementById('enc-outcome'),
      btnCloseEncounter: document.getElementById('btn-close-encounter'),

      codexModal: document.getElementById('codex-modal'),
      codexTabs: document.getElementById('codex-tabs'),
      codexProgress: document.getElementById('codex-progress'),
      codexList: document.getElementById('codex-list'),
      btnCloseCodex: document.getElementById('btn-close-codex'),

      endingModal: document.getElementById('ending-modal'),
      endingBadge: document.getElementById('ending-badge'),
      endingTitle: document.getElementById('ending-title'),
      endingDesc: document.getElementById('ending-desc'),
      endingStats: document.getElementById('ending-stats'),
      endingActions: document.getElementById('ending-actions'),

      toastContainer: document.getElementById('toast-container'),
    };

    this._bindEvents();
  }

  _bindEvents() {
    this.el.btnLaunch.addEventListener('click', () => {
      this.game.audio.unlock();
      this.game.audio.playClick();
      this.game.startNewExpedition(this.game.pendingSeed);
    });
    this.el.btnContinue.addEventListener('click', () => {
      this.game.audio.unlock();
      this.game.audio.playClick();
      this.game.continueSavedExpedition();
    });
    this.el.btnReseed.addEventListener('click', () => {
      this.game.audio.unlock();
      this.game.audio.playClick();
      this.game.rerollSeed();
    });

    if (this.el.btnView) {
      this.el.btnView.addEventListener('click', () => {
        this.el.btnView.blur();
        this.game.toggleViewMode();
      });
    }
    this.el.btnMap.addEventListener('click', () => {
      this.el.btnMap.blur();
      this.game.toggleModal('STARMAP');
    });
    this.el.btnRefit.addEventListener('click', () => {
      this.el.btnRefit.blur();
      this.game.toggleModal('REFIT');
    });
    this.el.btnCodex.addEventListener('click', () => {
      this.el.btnCodex.blur();
      this.game.toggleModal('CODEX');
    });
    this.el.btnOpenCodexLog.addEventListener('click', () => {
      this.el.btnOpenCodexLog.blur();
      this.game.toggleModal('CODEX');
    });
    this.el.btnMute.addEventListener('click', () => {
      this.el.btnMute.blur();
      this.game.audio.unlock();
      const muted = this.game.audio.toggleMute();
      this.el.btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
      this.el.btnMute.classList.toggle('muted', muted);
    });

    this.el.btnCycleTarget.addEventListener('click', () => {
      this.el.btnCycleTarget.blur();
      if (this.game.mode === 'SPACE') this.game.space.cycleTarget();
    });

    if (this.el.btnObjFocus) {
      this.el.btnObjFocus.addEventListener('click', () => {
        this.el.btnObjFocus.blur();
        const obj = this.game.getActiveObjective();
        this.game.audio.unlock();
        this.game.audio.playClick();
        if (this.game.mode === 'SPACE') {
          if (obj.nextHopSystem || obj.actionLabel === 'STAR MAP [M]') {
            this.game.toggleModal('STARMAP');
            const focusSys = obj.nextHopSystem || obj.targetSystem;
            if (focusSys) {
              this.selectedMapSystemId = focusSys.id;
              this.renderStarMap();
              this._renderStarMapDossier(focusSys);
            }
          } else if (obj.targetBody) {
            const b = obj.targetBody;
            this.game.space.selectedBodyId = b.id;
            if (!this.game.space.isInInteractRange(b)) {
              this.game.space.autopilot = { x: b.x, y: b.y, bodyId: b.id, stopDist: b.radius + 78 };
              this.game.space.addFloatText(b.x, b.y - b.radius - 18, `TRACKING: ${b.name.toUpperCase()}`, '#c485ff');
            }
          }
        }
      });
    }

    this.el.btnTargetAction.addEventListener('mousedown', () => {
      if (this.game.mode === 'SPACE') {
        const b = this.game.space.getSelectedBody();
        if (b && !b.scanned && this.game.space.isInScanRange(b)) {
          this.game.space.manualScanHold = true;
        }
      }
    });
    window.addEventListener('mouseup', () => {
      if (this.game.space) this.game.space.manualScanHold = false;
    });

    this.el.btnTargetAction.addEventListener('click', () => {
      if (this.game.mode === 'SPACE') {
        const b = this.game.space.getSelectedBody();
        if (!b) return;
        const inRange = this.game.space.isInInteractRange(b);
        if (!inRange) {
          this.game.space.autopilot = { x: b.x, y: b.y, bodyId: b.id, stopDist: b.radius + 78 };
          this.game.space.addFloatText(b.x, b.y - b.radius - 18, 'AUTOPILOT ENGAGED', '#38e8ff');
        } else if (!b.scanned && b.landable) {
          this.game.space.emitRadarPulse(this.game.space.ship.x, this.game.space.ship.y, this.game.space.getScanRange(), '#38e8ff');
          this.game.audio.playScanPing();
          this.showToast('Active Scan Required', `Hold [SPACE] near ${b.name} to scan and unlock landing.`, 'cyan');
        } else {
          this.game.space.tryContextInteract();
        }
      } else if (this.game.mode === 'SURFACE' && this.game.surface) {
        this.game.surface.tryInteract();
      }
    });

    this.el.btnCloseStarmap.addEventListener('click', () => this.game.closeModals());
    this.el.btnCloseRefit.addEventListener('click', () => this.game.closeModals());
    this.el.btnCloseCodex.addEventListener('click', () => this.game.closeModals());
    this.el.btnCloseEncounter.addEventListener('click', () => this.game.closeModals());

    // Star map canvas interactions
    const smc = this.el.starmapCanvas;
    smc.addEventListener('mousemove', (e) => {
      const hit = this._hitTestStarMap(e);
      this.hoveredSystemId = hit ? hit.id : null;
      smc.style.cursor = hit ? 'pointer' : 'default';
      this.renderStarMap();
    });
    smc.addEventListener('click', (e) => {
      const hit = this._hitTestStarMap(e);
      if (hit) {
        this.selectedMapSystemId = hit.id;
        this.game.audio.playClick();
        this.renderStarMap();
        this._renderStarMapDossier(hit);
      }
    });
  }

  refreshTitle(hasSave, seed) {
    this.el.btnContinue.style.display = hasSave ? 'inline-flex' : 'none';
    this.el.seedLabel.textContent = `SECTOR SEED #${seed}`;
  }

  syncViewMode(viewMode) {
    const isCockpit = viewMode === 'COCKPIT' && this.game.mode === 'SPACE';
    this.el.hud.classList.toggle('cockpit-mode', isCockpit);
    if (this.el.btnView) {
      const inSurface = this.game.mode === 'SURFACE';
      this.el.btnView.style.display = inSurface ? 'none' : 'inline-flex';
      this.el.btnView.textContent = viewMode === 'COCKPIT' ? '[V] ORBITAL' : '[V] COCKPIT';
      this.el.btnView.classList.toggle('is-cockpit', viewMode === 'COCKPIT');
    }
  }

  syncModeVisibility(mode) {
    this.el.titleScreen.classList.toggle('hidden', mode !== 'TITLE');
    const inPlay = mode !== 'TITLE';
    this.el.hud.classList.toggle('hidden', !inPlay);
    this.syncViewMode(this.game.viewMode || 'ORBITAL');

    this.el.starmapModal.classList.toggle('hidden', mode !== 'STARMAP');
    this.el.refitModal.classList.toggle('hidden', mode !== 'REFIT');
    this.el.encounterModal.classList.toggle('hidden', mode !== 'ENCOUNTER');
    this.el.codexModal.classList.toggle('hidden', mode !== 'CODEX');
    this.el.endingModal.classList.toggle('hidden', mode !== 'VICTORY' && mode !== 'GAMEOVER');

    if (mode === 'STARMAP') {
      const obj = this.game.getActiveObjective ? this.game.getActiveObjective() : null;
      const focusSys = (obj && (obj.nextHopSystem || (obj.targetSystem && obj.targetSystem.id !== this.game.currentSystem.id ? obj.targetSystem : null)))
        || this.game.currentSystem;
      this.selectedMapSystemId = focusSys.id;
      this.renderStarMap();
      this._renderStarMapDossier(focusSys);
    } else if (mode === 'REFIT') {
      this.renderRefitModal();
    } else if (mode === 'CODEX') {
      this.renderCodexModal();
    }
  }

  showToast(title, sub = '', type = 'cyan') {
    const node = document.createElement('div');
    node.className = `toast toast-${type}`;
    node.innerHTML = `<div class="toast-title">${this._esc(title)}</div>${sub ? `<div class="toast-sub">${this._esc(sub)}</div>` : ''}`;
    this.el.toastContainer.appendChild(node);
    setTimeout(() => node.classList.add('out'), 3400);
    setTimeout(() => node.remove(), 3900);
  }

  flashSaved() {
    this.el.saveInd.textContent = 'SAVED';
    this.el.saveInd.classList.add('active');
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this.el.saveInd.textContent = 'AUTO-SYNC';
      this.el.saveInd.classList.remove('active');
    }, 1500);
  }

  updateLiveLog() {
    const items = this.game.state.log.slice(0, 5);
    this.el.liveLogList.innerHTML = items
      .map((entry) => `<div class="log-line log-${entry.kind.toLowerCase()}"><span class="log-t">[${entry.time}]</span> ${this._esc(entry.text)}</div>`)
      .join('');
  }

  updateHUD(now) {
    if (now - this._lastHudTick < 80) return;
    this._lastHudTick = now;

    const { state, currentSystem, mode, surface, space } = this.game;
    const stats = getComputedStats(state.upgrades);
    const res = state.resources;

    // Top bar system & mode
    this.el.sysName.textContent = mode === 'SURFACE' && surface ? `${surface.body.name.toUpperCase()}` : currentSystem.name.toUpperCase();
    this.el.sysSub.textContent = mode === 'SURFACE' && surface
      ? `${surface.biome.label} · ${currentSystem.name}`
      : `${currentSystem.star.label} · ${currentSystem.sectorName}`;
    if (mode === 'SURFACE') {
      this.el.modeBadge.textContent = 'SURFACE ROVER';
      this.el.modeBadge.className = 'badge badge-emerald';
    } else if (this.game.viewMode === 'COCKPIT') {
      this.el.modeBadge.textContent = 'COCKPIT VIEW';
      this.el.modeBadge.className = 'badge badge-amber';
    } else {
      this.el.modeBadge.textContent = 'ORBITAL FLIGHT';
      this.el.modeBadge.className = 'badge badge-cyan';
    }
    this.el.relayBadge.textContent = `RELAYS ${state.relaysDecoded.length}/5`;
    this.el.relayBadge.className = `badge ${state.relaysDecoded.length >= 5 ? 'badge-emerald' : 'badge-violet'}`;

    // Resources
    const fuelPct = Math.round((res.fuel / stats.maxFuel) * 100);
    this.el.resFuel.textContent = `${Math.round(res.fuel)}/${stats.maxFuel}`;
    this.el.barFuel.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;

    if (mode === 'SURFACE' && surface) {
      this.el.resHullLabel.textContent = 'ROVER PWR';
      const rPct = Math.round((surface.rover.energy / surface.rover.maxEnergy) * 100);
      this.el.resHull.textContent = `${Math.round(surface.rover.energy)}/${surface.rover.maxEnergy}`;
      this.el.barHull.style.width = `${Math.max(0, Math.min(100, rPct))}%`;
      this.el.barHull.className = 'bar-fill bar-emerald';
      if (this.el.heatBarBlock) this.el.heatBarBlock.style.display = 'none';
    } else {
      this.el.resHullLabel.textContent = 'HULL';
      const hPct = Math.round((res.hull / stats.maxHull) * 100);
      this.el.resHull.textContent = `${Math.round(res.hull)}/${stats.maxHull}`;
      this.el.barHull.style.width = `${Math.max(0, Math.min(100, hPct))}%`;
      this.el.barHull.className = `bar-fill ${hPct < 30 ? 'bar-danger' : 'bar-emerald'}`;
      if (this.el.heatBarBlock) {
        this.el.heatBarBlock.style.display = '';
        const heatPct = Math.max(0, Math.min(100, Math.round(space.ship.heat || 0)));
        this.el.resHeat.textContent = space.coronaSkimming ? `${heatPct}% ▲` : `${heatPct}%`;
        this.el.resHeatLabel.textContent = space.scannerOvercharge > 0.2 ? 'HEAT · OV' : 'HEAT';
        this.el.barHeat.style.width = `${heatPct}%`;
        this.el.barHeat.className = `bar-fill ${heatPct >= 90 ? 'bar-heat-crit' : heatPct >= 45 ? 'bar-amber' : 'bar-cyan'}`;
        this.el.heatBarBlock.classList.toggle('is-warning', heatPct >= 55 && heatPct < 90);
        this.el.heatBarBlock.classList.toggle('is-critical', heatPct >= 90);
      }
    }

    this.el.resOre.textContent = `${Math.floor(res.ore)}`;
    this.el.resCrystals.textContent = `${Math.floor(res.crystals)}`;
    this.el.resIsotopes.textContent = `${Math.floor(res.isotopes)}`;
    this.el.resWarp.textContent = `${Math.floor(res.warpCells)}`;
    this.el.resCredits.textContent = `${Math.floor(res.credits)}`;
    this.el.resCargo.textContent = `${cargoUsed(res)}/${stats.maxCargo}`;

    // Next Objective Tracker HUD
    if (this.el.hudObjective) {
      const obj = this.game.getActiveObjective();
      this.el.objKicker.textContent = obj.stepTag;
      this.el.objKicker.style.color = obj.accent || '#c485ff';
      this.el.objTitle.textContent = obj.title.toUpperCase();
      this.el.objDesc.textContent = obj.detail;

      if (mode === 'SURFACE' && surface) {
        const distTxt = obj.surfaceTargetX !== undefined ? `${Math.round(Math.abs(obj.surfaceTargetX - surface.rover.x))}m TO WAYPOINT` : 'SURFACE OPS';
        this.el.objMeta.textContent = distTxt;
        this.el.btnObjFocus.style.display = 'none';
      } else if (obj.targetBody && !this.game.isBodyComplete(obj.targetBody)) {
        const od = Math.round(space.getEdgeDistance(obj.targetBody));
        this.el.objMeta.textContent = `${obj.targetBody.name.toUpperCase()} · ${od} km`;
        this.el.btnObjFocus.style.display = 'inline-flex';
        this.el.btnObjFocus.textContent = obj.actionLabel === 'STAR MAP [M]' ? 'MAP [M]' : 'TRACK';
      } else {
        this.el.objMeta.textContent = obj.hops > 0
          ? `PRESS [M] STAR MAP · ${obj.hops} JUMP${obj.hops > 1 ? 'S' : ''}`
          : `RELAYS ${state.relaysDecoded.length}/5`;
        this.el.btnObjFocus.style.display = 'inline-flex';
        this.el.btnObjFocus.textContent = 'MAP [M]';
      }

      this.el.objPips.innerHTML = [0, 1, 2, 3, 4].map((idx) => {
        const done = state.relaysDecoded.includes(idx);
        const active = !done && idx === state.relaysDecoded.length;
        return `<span class="obj-pip ${done ? 'done' : active ? 'active' : ''}" title="Harmonic Relay #${idx + 1}"></span>`;
      }).join('');
    }

    // Target Telemetry Panel
    if (mode === 'SURFACE' && surface) {
      this.el.targetName.textContent = surface.body.name.toUpperCase();
      this.el.targetType.textContent = `PATHFINDER-2 · ${surface.biome.label}`;
      const distLander = Math.round(Math.abs(surface.rover.x - surface.landerX));
      this.el.targetDist.textContent = `${distLander}m FROM LANDER`;
      const remainingCrystals = surface.features.filter((f) => !f.depleted && (f.kind === 'CRYSTAL' || f.kind === 'ORE')).length;
      this.el.targetStatus.textContent = `${remainingCrystals} DEPOSITS ACTIVE`;
      this.el.targetTags.innerHTML = `<span class="chip chip-emerald">GRAV ${surface.biome.gravity.toFixed(2)}G</span><span class="chip chip-amber">${this._esc(surface.biome.hazardName || surface.biome.hazard)}</span>`;
      this.el.targetLore.textContent = 'Drive with A/D, Jump-Jets with W, Core-Drill crystals with Space or Left Click. Follow the on-screen waypoint to biome POIs or Lander.';
      this.el.btnTargetAction.disabled = false;
      this.el.btnTargetAction.textContent = surface.nearbyInteract ? surface.nearbyInteract.label : 'ASCEND TO ORBIT [E]';
      this.el.btnCycleTarget.style.display = 'none';
      this.el.controlsHint.textContent = 'A/D Drive · W Jump-Jets · Space/Click Core-Drill · E Interact/Ascend · U Refit · L Codex';
    } else {
      this.el.btnCycleTarget.style.display = 'inline-flex';
      this.el.controlsHint.textContent = 'WASD Fly · V Cockpit/Orbital · Click Target · Hold SPACE Scan/Mine · E Land · M Map · U Refit';
      const b = space.getSelectedBody();
      if (b) {
        const d = Math.round(space.getEdgeDistance(b));
        const inInteract = space.isInInteractRange(b);
        const inScan = space.isInScanRange(b);
        this.el.targetName.textContent = b.name.toUpperCase();
        this.el.targetType.textContent = b.biomeLabel;
        this.el.targetDist.textContent = `${d} km`;
        this.el.targetStatus.textContent = b.scanned
          ? (b.landable ? 'UNLOCKED · LANDABLE' : 'SURVEYED')
          : b.scanProgress > 0
            ? `SCANNING ${Math.round(b.scanProgress * 100)}%`
            : inScan
              ? 'IN SCAN RANGE · HOLD [SPACE]'
              : 'UNSCANNED';

        const chips = [];
        if (b.landable) {
          chips.push(b.scanned
            ? '<span class="chip chip-emerald">LANDABLE · UNLOCKED</span>'
            : '<span class="chip chip-amber">LANDABLE · SCAN TO UNLOCK</span>');
        } else if (!b.encounterId) {
          chips.push('<span class="chip chip-amber">ORBITAL SCAN ONLY</span>');
        }
        if (b.skimmable) chips.push(`<span class="chip chip-cyan">FUEL SKIM ${Math.round(b.fuelLeft)}</span>`);
        if (b.kind === 'RELAY') chips.push(`<span class="chip chip-violet">${state.relaysDecoded.includes(b.relayIndex) ? 'DECODED' : 'RELAY KEY'}</span>`);
        if (b.kind === 'GATE') chips.push(`<span class="chip chip-violet">REQUIRES 5 RELAYS</span>`);
        if (b.kind === 'DERELICT') chips.push(`<span class="chip chip-amber">${b.encounterResolved ? 'SALVAGED' : 'ENCOUNTER'}</span>`);
        chips.push(`<span class="chip">${b.richness}</span>`);
        this.el.targetTags.innerHTML = chips.join('');
        this.el.targetLore.textContent = b.lore;

        this.el.btnTargetAction.disabled = false;
        if (!inInteract) {
          this.el.btnTargetAction.textContent = 'ENGAGE AUTOPILOT';
        } else if (b.landable) {
          this.el.btnTargetAction.textContent = b.scanned ? 'DEPLOY ROVER [E]' : 'HOLD [SPACE] TO SCAN';
        } else if (b.kind === 'RELAY') {
          this.el.btnTargetAction.textContent = state.relaysDecoded.includes(b.relayIndex) ? 'RELAY DECODED' : 'TUNE RELAY [E]';
        } else if (b.kind === 'GATE') {
          this.el.btnTargetAction.textContent = 'APPROACH GATE [E]';
        } else if (b.encounterId) {
          this.el.btnTargetAction.textContent = b.encounterResolved ? 'SALVAGED' : 'INVESTIGATE [E]';
        } else if (b.skimmable) {
          if (!b.scanned) {
            this.el.btnTargetAction.textContent = 'ORBITAL SCAN ONLY · HOLD [SPACE]';
          } else if (b.fuelLeft > 0) {
            this.el.btnTargetAction.textContent = 'ORBITAL SCAN ONLY · SKIM [SPACE]';
          } else {
            this.el.btnTargetAction.textContent = 'ORBITAL SCAN ONLY';
            this.el.btnTargetAction.disabled = true;
          }
        } else {
          this.el.btnTargetAction.textContent = 'ORBITAL SCAN ONLY';
          this.el.btnTargetAction.disabled = true;
        }
      }
    }
  }

  // ================= STAR MAP =================
  _hitTestStarMap(e) {
    const canvas = this.el.starmapCanvas;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    for (const s of this.game.galaxy.systems) {
      const sx = s.mapX * canvas.width;
      const sy = s.mapY * canvas.height;
      if (dist(mx, my, sx, sy) < 20) return s;
    }
    return null;
  }

  renderStarMap() {
    const canvas = this.el.starmapCanvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const systems = this.game.galaxy.systems;
    const cur = this.game.currentSystem;
    const stats = getComputedStats(this.game.state.upgrades);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#050a16';
    ctx.fillRect(0, 0, w, h);

    // Subtle astrometric coordinate grid
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 60; x < w; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 60; y < h; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Sector header labels along top
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    SECTORS.forEach((sec, idx) => {
      ctx.fillStyle = sec.color;
      ctx.globalAlpha = 0.55;
      ctx.fillText(sec.name.toUpperCase(), (0.14 + idx * 0.195) * w, 24);
    });
    ctx.globalAlpha = 1;

    // Jump range halo around current system
    const cx = cur.mapX * w;
    const cy = cur.mapY * h;
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.18)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, (stats.longRangeJump ? 0.36 : 0.25) * w, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Hyperlanes
    for (const s of systems) {
      for (const lid of s.links) {
        if (lid < s.id) continue;
        const other = systems[lid];
        const connectedToCur = s.id === cur.id || other.id === cur.id;
        ctx.strokeStyle = connectedToCur
          ? 'rgba(56, 232, 255, 0.55)'
          : s.visited || other.visited
            ? 'rgba(130, 175, 225, 0.25)'
            : 'rgba(110, 140, 185, 0.14)';
        ctx.lineWidth = connectedToCur ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(s.mapX * w, s.mapY * h);
        ctx.lineTo(other.mapX * w, other.mapY * h);
        ctx.stroke();
      }
    }

    // Star nodes & highlighted objective hyperlane route
    const obj = this.game.getActiveObjective ? this.game.getActiveObjective() : null;
    const objTargetSysId = obj && obj.targetSystem && obj.targetSystem.id !== cur.id ? obj.targetSystem.id : -1;
    const objNextHopId = obj && obj.nextHopSystem && obj.nextHopSystem.id !== cur.id ? obj.nextHopSystem.id : -1;
    const routeIds = (obj && obj.routeIds && obj.routeIds.length > 1) ? obj.routeIds : [];

    if (routeIds.length > 1) {
      ctx.save();
      ctx.strokeStyle = obj && obj.accent ? obj.accent : '#ffd66b';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([8, 6]);
      ctx.shadowColor = obj && obj.accent ? obj.accent : '#ffd66b';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (let i = 0; i < routeIds.length; i++) {
        const rs = systems[routeIds[i]];
        if (!rs) continue;
        if (i === 0) ctx.moveTo(rs.mapX * w, rs.mapY * h);
        else ctx.lineTo(rs.mapX * w, rs.mapY * h);
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const s of systems) {
      const sx = s.mapX * w;
      const sy = s.mapY * h;
      const isCur = s.id === cur.id;
      const isSel = s.id === this.selectedMapSystemId;
      const isHov = s.id === this.hoveredSystemId;
      const isObjTarget = s.id === objTargetSysId;
      const isNextHop = s.id === objNextHopId;
      const relayDone = s.hasRelay && this.game.state.relaysDecoded.includes(s.relayIndex);

      // Glow
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, isCur || isObjTarget ? 28 : 16);
      g.addColorStop(0, s.star.mid);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, isCur || isObjTarget ? 28 : 16, 0, Math.PI * 2);
      ctx.fill();

      // Objective / next-hop navigation ring & badge
      if (isObjTarget || isNextHop) {
        ctx.save();
        const badgeCol = isObjTarget ? '#ffd66b' : '#c485ff';
        ctx.strokeStyle = badgeCol;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = badgeCol;
        ctx.shadowBlur = 10;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(sx, sy, isObjTarget ? 22 : 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;

        const tagText = isObjTarget
          ? (s.hasGate ? 'FINAL GATE' : 'TARGET RELAY')
          : 'NEXT JUMP';
        ctx.font = '700 8.5px ui-monospace, monospace';
        const tw = ctx.measureText(tagText).width + 10;
        ctx.fillStyle = 'rgba(6, 12, 26, 0.92)';
        ctx.strokeStyle = badgeCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(sx - tw * 0.5, sy - 36, tw, 15, 4);
        else ctx.rect(sx - tw * 0.5, sy - 36, tw, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = badgeCol;
        ctx.textAlign = 'center';
        ctx.fillText(tagText, sx, sy - 25.5);
        ctx.restore();
      }

      // Relay or Gate outer diamond indicator
      if (s.hasRelay || s.hasGate) {
        ctx.strokeStyle = s.hasGate ? '#c485ff' : relayDone ? '#3ef5a3' : '#38e8ff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 13);
        ctx.lineTo(sx + 13, sy);
        ctx.lineTo(sx, sy + 13);
        ctx.lineTo(sx - 13, sy);
        ctx.closePath();
        ctx.stroke();
      }

      // Selection ring
      if (isSel || isHov) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 15, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Current ship ring
      if (isCur) {
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Star core dot
      ctx.fillStyle = s.visited ? s.star.core : s.star.mid;
      ctx.beginPath();
      ctx.arc(sx, sy, s.visited ? 5.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();

      // System Name
      ctx.font = `${isSel || isCur ? '700' : '500'} 10px ui-monospace, monospace`;
      ctx.fillStyle = isCur ? '#38e8ff' : s.hasGate ? '#d8b4ff' : s.visited ? '#e2f1ff' : 'rgba(175, 200, 230, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText(s.name, sx, sy + 24);
    }
  }

  _renderStarMapDossier(sys) {
    const cur = this.game.currentSystem;
    const stats = getComputedStats(this.game.state.upgrades);
    const res = this.game.state.resources;
    const isCurrent = sys.id === cur.id;
    const isLinked = cur.links.includes(sys.id);
    const mapDist = dist(cur.mapX, cur.mapY, sys.mapX, sys.mapY);
    const canLongJump = stats.longRangeJump && mapDist <= 0.36;
    const reachable = !isCurrent && (isLinked || canLongJump);
    const fuelCost = Math.max(8, Math.round((16 + mapDist * 45) * stats.warpFuelMult));
    const needsWarpCell = !isLinked && canLongJump ? 2 : 1;
    const hasFuel = res.fuel >= fuelCost;
    const hasCell = res.warpCells >= needsWarpCell || isLinked && res.fuel >= fuelCost + 18;

    const scannedCount = sys.bodies.filter((b) => b.scanned).length;
    const relayTag = sys.hasRelay
      ? (this.game.state.relaysDecoded.includes(sys.relayIndex) ? '<span class="chip chip-emerald">RELAY DECODED</span>' : '<span class="chip chip-cyan">HARMONIC RELAY</span>')
      : sys.hasGate
        ? '<span class="chip chip-violet">SILENT REACH GATE</span>'
        : '';

    this.el.starmapDossier.innerHTML = `
      <div class="dossier-head">
        <div class="dossier-sector" style="color:${sys.sectorColor}">${this._esc(sys.sectorName.toUpperCase())}</div>
        <h3>${this._esc(sys.name)}</h3>
        <div class="dossier-sub">${this._esc(sys.star.label)} · DANGER TIER ${sys.danger}</div>
      </div>
      <div class="chip-row">
        <span class="chip ${sys.visited ? 'chip-emerald' : ''}">${sys.visited ? 'CHARTED' : 'UNCHARTED'}</span>
        <span class="chip">${sys.bodies.length} BODIES (${scannedCount} SCANNED)</span>
        ${relayTag}
      </div>
      <p class="dossier-lore">${this._esc(sys.lore)}</p>
      <div class="dossier-bodies">
        ${sys.bodies.map((b) => `<div class="dossier-body-row"><span>${this._esc(b.name)}</span><span class="muted">${this._esc(b.biomeLabel)}</span></div>`).join('')}
      </div>
      <div class="dossier-jump">
        ${isCurrent
          ? '<div class="jump-note">CURRENT ASTRALIS-IV LOCATION</div>'
          : reachable
            ? `<div class="jump-cost">TRANSIT COST: <b>${fuelCost} FUEL</b> ${res.warpCells > 0 ? `+ <b>${needsWarpCell} WARP CELL</b>` : '<i>(+18 Fuel alt burn)</i>'}</div>
               <button id="btn-do-warp" class="btn btn-primary btn-block" ${hasFuel && hasCell ? '' : 'disabled'}>
                 ${hasFuel && hasCell ? `WARP TO ${this._esc(sys.name.toUpperCase())}` : 'INSUFFICIENT FUEL / WARP CELLS'}
               </button>`
            : '<div class="jump-note warn">OUT OF HYPERLANE RANGE — JUMP TO A LINKED SYSTEM FIRST (OR UPGRADE WARP CORE TIER 3).</div>'
        }
      </div>
    `;

    const warpBtn = document.getElementById('btn-do-warp');
    if (warpBtn) {
      warpBtn.addEventListener('click', () => {
        const useCell = res.warpCells >= needsWarpCell;
        const actualFuel = useCell ? fuelCost : fuelCost + 18;
        if (res.fuel < actualFuel) return;
        res.fuel -= actualFuel;
        if (useCell) res.warpCells -= needsWarpCell;
        this.game.warpToSystem(sys.id);
      });
    }
  }

  // ================= REFIT & FABRICATION BAY =================
  renderRefitModal() {
    const { state } = this.game;
    const stats = getComputedStats(state.upgrades);
    const res = state.resources;

    this.el.refitStats.innerHTML = `
      <div class="stat-grid">
        <div><span>CRUISE SPEED</span><b>${Math.round(stats.shipMaxSpeed)} m/s</b></div>
        <div><span>DEUTERIUM FUEL</span><b>${Math.round(res.fuel)} / ${stats.maxFuel}</b></div>
        <div><span>HULL INTEGRITY</span><b>${Math.round(res.hull)} / ${stats.maxHull}</b></div>
        <div><span>CARGO HOLD</span><b>${cargoUsed(res)} / ${stats.maxCargo}</b></div>
        <div><span>SCANNER GAIN</span><b>${Math.round(stats.scanSpeed * 100)}%</b></div>
        <div><span>MINING BEAM</span><b>${Math.round(stats.beamPower * 100)}%</b></div>
        <div><span>ROVER POWER</span><b>${stats.roverMaxEnergy}</b></div>
        <div><span>PROBES READY</span><b>${res.probes}</b></div>
      </div>
    `;

    this.el.refitUpgrades.innerHTML = UPGRADE_DEFS.map((u) => {
      const tier = state.upgrades[u.id] || 1;
      const maxed = tier >= u.maxTier;
      const curInfo = u.tiers[tier - 1];
      const nextInfo = maxed ? null : u.tiers[tier];
      const affordable = nextInfo && canAfford(res, nextInfo.cost);
      const costStr = nextInfo
        ? Object.entries(nextInfo.cost)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => `${v} ${k.toUpperCase()}`)
            .join(' · ')
        : 'MAXIMUM TIER REACHED';

      return `
        <div class="refit-card">
          <div class="refit-card-top">
            <div>
              <div class="refit-cat">${u.category}</div>
              <div class="refit-name">${u.name}</div>
            </div>
            <div class="tier-pips">${[1, 2, 3, 4].map((n) => `<span class="pip ${n <= tier ? 'on' : ''}"></span>`).join('')}</div>
          </div>
          <div class="refit-desc">${maxed ? curInfo.desc : nextInfo.desc}</div>
          <div class="refit-foot">
            <span class="refit-cost">${costStr}</span>
            ${maxed
              ? '<span class="chip chip-emerald">MAXED</span>'
              : `<button class="btn btn-sm ${affordable ? 'btn-primary' : ''}" data-upg="${u.id}" ${affordable ? '' : 'disabled'}>UPGRADE T${tier + 1}</button>`
            }
          </div>
        </div>
      `;
    }).join('');

    this.el.refitUpgrades.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-upg');
        const def = UPGRADE_DEFS.find((x) => x.id === id);
        const tier = state.upgrades[id] || 1;
        const next = def.tiers[tier];
        if (!next || !canAfford(res, next.cost)) return;
        spendCost(res, next.cost);
        state.upgrades[id] = tier + 1;
        const newStats = getComputedStats(state.upgrades);
        if (id === 'hull') res.hull = Math.min(newStats.maxHull, res.hull + 30);
        if (id === 'warpCore') res.fuel = Math.min(newStats.maxFuel, res.fuel + 25);
        this.game.audio.playDiscovery();
        this.game.logEvent(`Installed ${def.name} Tier ${tier + 1}.`, 'UPGRADE');
        this.showToast(`${def.name} Upgraded`, `Subsystem now operating at Tier ${tier + 1}`, 'emerald');
        this.game.saveGame();
        this.renderRefitModal();
      });
    });

    this.el.refitCraft.innerHTML = CRAFT_RECIPES.map((rec) => {
      const ok = canAfford(res, rec.cost);
      const status = rec.getStatus ? rec.getStatus(state, stats) : { label: '', isFull: false };
      const canCraft = ok && !status.isFull;
      const costStr = Object.entries(rec.cost)
        .map(([k, v]) => `${v} ${k.toUpperCase()}`)
        .join(' · ');
      return `
        <div class="craft-row ${status.isFull ? 'is-full' : ''}">
          <div>
            <div class="craft-head">
              <span class="craft-name">${rec.name}</span>
              ${status.label ? `<span class="craft-cap ${status.isFull ? 'cap-full' : ''}">${this._esc(status.label)}</span>` : ''}
            </div>
            <div class="craft-desc">${rec.desc}</div>
            <div class="craft-cost">${costStr}</div>
          </div>
          <div class="craft-actions">
            ${status.isFull ? '<span class="craft-full-badge">FULL</span>' : ''}
            <button class="btn btn-sm ${canCraft ? 'btn-accent' : ''}" data-craft="${rec.id}" ${canCraft ? '' : 'disabled'}>CRAFT</button>
          </div>
        </div>
      `;
    }).join('');

    this.el.refitCraft.querySelectorAll('[data-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = CRAFT_RECIPES.find((r) => r.id === btn.getAttribute('data-craft'));
        if (!rec) return;
        const status = rec.getStatus ? rec.getStatus(state, getComputedStats(state.upgrades)) : { isFull: false };
        if (status.isFull || !canAfford(res, rec.cost)) return;
        const outcome = rec.effect(state);
        if (!outcome.ok) {
          this.showToast('Fabrication Skipped', outcome.msg, 'amber');
          return;
        }
        spendCost(res, rec.cost);
        this.game.audio.playPickup();
        this.game.logEvent(outcome.msg, 'INFO');
        this.showToast(rec.name, outcome.msg, 'cyan');
        this.game.saveGame();
        this.renderRefitModal();
      });
    });
  }

  // ================= ENCOUNTER MODAL =================
  openEncounterModal(enc, body) {
    this.activeEncounter = enc;
    this.activeEncounterBody = body;

    this.el.encTag.textContent = enc.tag;
    this.el.encTag.style.color = enc.accent || '#38e8ff';
    this.el.encTitle.textContent = enc.title;
    this.el.encDesc.textContent = enc.desc;
    this.el.encOutcome.classList.add('hidden');
    this.el.encOutcome.textContent = '';
    this.el.btnCloseEncounter.textContent = 'LEAVE';
    this.el.encVisual.innerHTML = this._buildEncounterSvg(enc.visual, enc.accent || '#38e8ff');

    const { state } = this.game;
    this.el.encChoices.innerHTML = enc.choices.map((ch, idx) => {
      const check = this._checkRequirement(ch.req);
      return `
        <button class="enc-choice-btn ${check.met ? '' : 'locked'}" data-choice="${idx}" ${check.met ? '' : 'disabled'}>
          <div class="enc-choice-label">${this._esc(ch.label)}</div>
          <div class="enc-choice-hint">${this._esc(ch.hint)}${check.met ? '' : ` — [${check.reason}]`}</div>
        </button>
      `;
    }).join('');

    this.el.encChoices.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-choice'));
        const choice = enc.choices[idx];
        const resultText = choice.action(this._makeEncounterContext(enc, body));
        if (body && body.kind !== 'GATE') {
          body.encounterResolved = true;
          body.scanned = true;
          body.scanProgress = 1;
          body.completed = true;
          const nextObj = this.game.getActiveObjective();
          if (nextObj && nextObj.targetBody && nextObj.targetBody.id !== body.id) {
            this.game.space.selectedBodyId = nextObj.targetBody.id;
          }
        }
        this._lastHudTick = 0;

        this.game.addCodexEntry({
          id: `enc_${enc.id}`,
          category: enc.category,
          title: enc.codexTitle,
          system: this.game.currentSystem.name,
          text: enc.codexText,
        });

        this.el.encChoices.innerHTML = '';
        this.el.encOutcome.textContent = resultText;
        this.el.encOutcome.classList.remove('hidden');
        this.el.btnCloseEncounter.textContent = 'CONTINUE EXPEDITION';
        this.game.saveGame();
      });
    });
  }

  _checkRequirement(req) {
    if (!req) return { met: true };
    const { state } = this.game;
    if (req.scanner && (state.upgrades.scanner || 1) < req.scanner) return { met: false, reason: `NEED SCANNER T${req.scanner}` };
    if (req.hull && (state.upgrades.hull || 1) < req.hull) return { met: false, reason: `NEED HULL T${req.hull}` };
    if (req.laser && (state.upgrades.laser || 1) < req.laser) return { met: false, reason: `NEED BEAM T${req.laser}` };
    if (req.probes && (state.resources.probes || 0) < req.probes) return { met: false, reason: `NEED ${req.probes} PROBE` };
    if (req.relays && state.relaysDecoded.length < req.relays) return { met: false, reason: `${state.relaysDecoded.length}/${req.relays} RELAYS DECODED` };
    return { met: true };
  }

  _makeEncounterContext(enc, body) {
    const game = this.game;
    const stats = getComputedStats(game.state.upgrades);
    return {
      addResources: (delta) => {
        for (const [k, v] of Object.entries(delta)) {
          if (k === 'fuel') {
            game.state.resources.fuel = Math.min(stats.maxFuel, game.state.resources.fuel + v);
          } else {
            game.state.resources[k] = (game.state.resources[k] || 0) + v;
          }
        }
        game.audio.playDiscovery();
        game.logEvent(`Encounter resolved: ${enc.title}.`, 'DISCOVERY');
      },
      spend: (cost) => spendCost(game.state.resources, cost),
      damageHull: (amt) => {
        const dmg = Math.max(1, Math.round(amt * stats.hazardMitigation));
        game.state.resources.hull = Math.max(1, game.state.resources.hull - dmg);
        game.audio.playDamage();
      },
      healHull: (amt) => {
        game.state.resources.hull = Math.min(stats.maxHull, game.state.resources.hull + amt);
      },
      rechargeRover: () => {
        if (game.surface) game.surface.rechargeRover();
      },
      unlockRelay: (idx) => {
        if (!game.state.relaysDecoded.includes(idx)) {
          game.state.relaysDecoded.push(idx);
          // Relay resonance capacitor tops off jump fuel so main-quest routing never stalls
          game.state.resources.fuel = Math.min(stats.maxFuel, game.state.resources.fuel + 40);
          game.audio.playRelayChime();
          const n = game.state.relaysDecoded.length;
          this.showToast(`Harmonic Relay ${n}/5 Decoded!`, n >= 5 ? 'Silent Reach Gate in Aethelgard Terminus is UNLOCKED!' : 'Navigation harmonic synchronized · +40 Fuel.', 'violet');
          game.logEvent(`Decoded Harmonic Relay #${idx + 1} (${n}/5 complete).`, 'RELAY');
        }
      },
      triggerVictory: () => {
        setTimeout(() => game.triggerVictory(), 650);
      },
    };
  }

  _buildEncounterSvg(kind, accent) {
    if (kind === 'RELAY' || kind === 'GATE') {
      return `<svg viewBox="0 0 280 90" width="280" height="90">
        <defs><radialGradient id="eg" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.55"/><stop offset="100%" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="140" cy="45" r="42" fill="url(#eg)"/>
        <ellipse cx="140" cy="45" rx="68" ry="20" fill="none" stroke="${accent}" stroke-width="2"/>
        <ellipse cx="140" cy="45" rx="46" ry="28" fill="none" stroke="#b980ff" stroke-width="1.6" transform="rotate(-18 140 45)"/>
        <circle cx="140" cy="45" r="9" fill="#fff"/>
      </svg>`;
    }
    if (kind === 'MONOLITH') {
      return `<svg viewBox="0 0 280 90" width="280" height="90">
        <polygon points="140,8 156,22 162,84 118,84 124,22" fill="#181530" stroke="${accent}" stroke-width="2"/>
        <rect x="132" y="30" width="16" height="4" fill="${accent}"/><rect x="132" y="44" width="16" height="4" fill="#38e8ff"/><rect x="132" y="58" width="16" height="4" fill="${accent}"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 280 90" width="280" height="90">
      <polygon points="90,50 135,28 190,42 175,64 115,62" fill="#2c3a4f" stroke="${accent}" stroke-width="1.8"/>
      <line x1="130" y1="30" x2="112" y2="10" stroke="#38e8ff" stroke-width="2"/>
      <circle cx="176" cy="45" r="5" fill="${accent}"/>
    </svg>`;
  }

  // ================= DISCOVERY CODEX =================
  renderCodexModal() {
    const cats = ['ALL', 'HARMONIC RELAYS', 'WORLDS', 'RELICS & ANOMALIES', 'XENOBIOLOGY', 'MISSION LOG'];
    this.el.codexTabs.innerHTML = cats
      .map((c) => `<button class="tab-btn ${this.codexCategory === c ? 'active' : ''}" data-cat="${c}">${c}</button>`)
      .join('');
    this.el.codexTabs.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.codexCategory = btn.getAttribute('data-cat');
        this.game.audio.playClick();
        this.renderCodexModal();
      });
    });

    const codex = this.game.state.codex;
    const systemsVisited = this.game.galaxy.systems.filter((s) => s.visited).length;
    const bodiesScanned = this.game.galaxy.systems.reduce((sum, s) => sum + s.bodies.filter((b) => b.scanned).length, 0);
    this.el.codexProgress.textContent = `${codex.length} ENTRIES · ${systemsVisited}/18 SYSTEMS CHARTED · ${bodiesScanned} BODIES SURVEYED · ${this.game.state.relaysDecoded.length}/5 RELAYS`;

    if (this.codexCategory === 'MISSION LOG') {
      this.el.codexList.innerHTML = this.game.state.log
        .map((l) => `<div class="codex-card"><div class="codex-meta">[${l.time}] · ${l.kind}</div><div class="codex-text">${this._esc(l.text)}</div></div>`)
        .join('');
      return;
    }

    const filtered = this.codexCategory === 'ALL' ? codex : codex.filter((c) => c.category === this.codexCategory);
    if (!filtered.length) {
      this.el.codexList.innerHTML = '<div class="codex-empty">No discoveries logged in this archive yet. Scan planets, explore surfaces, and decode anomalies to expand your Codex.</div>';
      return;
    }
    this.el.codexList.innerHTML = filtered
      .map((e) => `
        <div class="codex-card">
          <div class="codex-meta">${this._esc(e.category)} · ${this._esc(e.system)}</div>
          <div class="codex-title">${this._esc(e.title)}</div>
          <div class="codex-text">${this._esc(e.text)}</div>
        </div>
      `)
      .join('');
  }

  // ================= VICTORY / GAMEOVER =================
  showEndingModal(isVictory, reason = '') {
    const systemsVisited = this.game.galaxy.systems.filter((s) => s.visited).length;
    const codexCount = this.game.state.codex.length;
    this.el.endingBadge.textContent = isVictory ? 'EXPEDITION VICTORY' : 'SIGNAL LOST';
    this.el.endingBadge.className = `badge ${isVictory ? 'badge-emerald' : 'badge-danger'}`;
    this.el.endingTitle.textContent = isVictory ? 'THE SILENT REACH AWAKENS' : (reason || 'ASTRALIS-IV LOST IN DEEP SPACE');
    this.el.endingDesc.textContent = isVictory
      ? 'With all five Harmonic Relays aligned, the colossal arches of Aethelgard Terminus illuminate a golden hyper-corridor into an uncharted galaxy. Humanity’s horizon has expanded forever.'
      : 'Critical structural failure terminated your orbital telemetry. Emergency recovery drones can tow ASTRALIS-IV to Helios Verge or you can launch a fresh expedition.';

    this.el.endingStats.innerHTML = `
      <div><span>SYSTEMS CHARTED</span><b>${systemsVisited} / 18</b></div>
      <div><span>HARMONIC RELAYS</span><b>${this.game.state.relaysDecoded.length} / 5</b></div>
      <div><span>CODEX ENTRIES</span><b>${codexCount}</b></div>
      <div><span>XENOLITHS EARNED</span><b>${Math.floor(this.game.state.resources.credits)}</b></div>
    `;

    this.el.endingActions.innerHTML = isVictory
      ? `<button id="btn-end-continue" class="btn btn-primary">CONTINUE ENDLESS EXPLORATION</button>
         <button id="btn-end-new" class="btn">NEW EXPEDITION</button>`
      : `<button id="btn-end-rescue" class="btn btn-primary">EMERGENCY TOW TO HELIOS VERGE</button>
         <button id="btn-end-new" class="btn">NEW EXPEDITION</button>`;

    const contBtn = document.getElementById('btn-end-continue');
    if (contBtn) contBtn.addEventListener('click', () => this.game.closeModals());
    const rescueBtn = document.getElementById('btn-end-rescue');
    if (rescueBtn) rescueBtn.addEventListener('click', () => this.game.emergencyRescue());
    const newBtn = document.getElementById('btn-end-new');
    if (newBtn) newBtn.addEventListener('click', () => this.game.startNewExpedition(Math.floor(10000 + Math.random() * 89999)));
  }

  _esc(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
}
