import './style.css';
import {
  LANDMARKS,
  STREET_VIEW_NODES,
  WORLD_BOUNDS_METERS,
  getSurfaceAt,
  getZoneAt,
} from './map/nsutWorld.js';
import {
  clamp,
  distanceMeters,
  latLngToMeters,
  metersToLatLng,
  normalizeAngle,
} from './map/geoMath.js';
import { GoogleTileRenderer } from './map/googleTileRenderer.js';
import { StreetViewController } from './map/streetViewController.js';
import { SoundEngine } from './audio/soundEngine.js';
import {
  createVehicle,
  renderVehicle,
  resolveBuildingCollisions,
  stepVehiclePhysics,
} from './game/vehicles.js';
import { WorldEntities } from './game/entities.js';
import { MissionManager, WantedSystem } from './game/missions.js';
import { HudManager } from './game/hud.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const sound = new SoundEngine();
const tileRenderer = new GoogleTileRenderer();
tileRenderer.preloadCoreCampus();

const entities = new WorldEntities(sound);
const wantedSystem = new WantedSystem();
const missionManager = new MissionManager();
const hud = new HudManager();

// Game State
const state = {
  started: false,
  paused: false,
  starterRide: 'gt_supercar',
  cash: Number(localStorage.getItem('nsut_run_cash') || 2500),
  bestTrackLap: localStorage.getItem('nsut_run_best_lap')
    ? Number(localStorage.getItem('nsut_run_best_lap'))
    : null,
  timeOfDay: 'afternoon', // afternoon | sunset | night
  bustedTimer: 0,
  driftCombo: 0,
  driftCashTimer: 0,
  trackLapActive: false,
  trackLapTime: 0,
  trackHalfVisited: false,
};

const mainGate = LANDMARKS.find((l) => l.id === 'main_gate') || LANDMARKS[0];

const player = {
  x: mainGate.x,
  y: mainGate.y,
  vx: 0,
  vy: 0,
  angle: 0.25,
  hp: 100,
  stamina: 100,
  vehicle: null,
  punchTimer: 0,
};

const camera = {
  x: mainGate.x + 65,
  y: mainGate.y - 25,
  pxPerMeter: 3.1,
  shake: 0,
};

// Street View Controller
const streetView = new StreetViewController({
  pipFrame: document.getElementById('sv-pip-frame'),
  pipSdkHost: document.getElementById('sv-pip-sdk'),
  fullFrame: document.getElementById('sv-full-frame'),
  fullSdkHost: document.getElementById('sv-full-sdk'),
  pipStatusEl: document.getElementById('hud-sv-pip-status'),
  fullLabelEl: document.getElementById('hud-sv-full-label'),
  externalLinkEl: document.getElementById('link-sv-external'),
  onSdkPositionSync: (wx, wy) => {
    player.x = wx;
    player.y = wy;
    if (player.vehicle) {
      player.vehicle.x = wx;
      player.vehicle.y = wy;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
    }
  },
});

// Input Manager
const keys = new Set();

function isInputFocused() {
  const active = document.activeElement;
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
}

window.addEventListener('keydown', (e) => {
  if (isInputFocused()) return;
  keys.add(e.code);

  if (e.code === 'Tab') {
    e.preventDefault();
    toggleGpsModal();
    return;
  }

  if (e.code === 'Escape') {
    closeAllModals();
    return;
  }

  if (!state.started) return;

  if (e.code === 'KeyF' || e.code === 'Enter') {
    e.preventDefault();
    handleEnterExitVehicle();
  } else if (e.code === 'KeyV') {
    toggleFullStreetView();
  } else if (e.code === 'KeyM') {
    const next = tileRenderer.cycleMapType();
    hud.showToast(`Map Layer: ${tileRenderer.getMapTypeLabel()}`);
    if (next) sound.playDoor();
  } else if (e.code === 'KeyT') {
    cycleTimeOfDay();
  } else if (e.code === 'KeyH') {
    handleHornOrSiren();
  } else if (e.code === 'KeyU') {
    const muted = sound.toggleMute();
    document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Touch Controls
document.querySelectorAll('.touch-btn').forEach((btn) => {
  const code = btn.dataset.key;
  const down = (e) => {
    e.preventDefault();
    sound.unlock();
    if (code === 'KeyF') handleEnterExitVehicle();
    else keys.add(code);
  };
  const up = (e) => {
    e.preventDefault();
    keys.delete(code);
  };
  btn.addEventListener('touchstart', down, { passive: false });
  btn.addEventListener('touchend', up, { passive: false });
  btn.addEventListener('mousedown', down);
  btn.addEventListener('mouseup', up);
});

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Helper: Cash & Persistence
function addCash(amount) {
  state.cash = Math.max(0, state.cash + amount);
  localStorage.setItem('nsut_run_cash', String(state.cash));
}

// Starter Vehicle Selection
document.querySelectorAll('.ride-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.ride-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    state.starterRide = card.dataset.ride;
  });
});

document.getElementById('btn-start-game').addEventListener('click', () => {
  sound.unlock();
  startGame();
});

function startGame() {
  entities.spawnInitialWorld();
  const spawnX = mainGate.x + 6;
  const spawnY = mainGate.y + 1;

  const starter = createVehicle(state.starterRide, spawnX, spawnY, 0.22, {
    driver: 'player',
  });
  entities.vehicles.unshift(starter);

  player.vehicle = starter;
  player.x = starter.x;
  player.y = starter.y;
  player.angle = starter.angle;
  player.hp = 100;

  camera.x = player.x;
  camera.y = player.y;

  state.started = true;
  document.getElementById('start-overlay').classList.add('hidden');
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
  hud.showToast(`Welcome to NSUT Dwarka! Drive to any yellow [M] ring for a mission.`);
}

// Vehicle Enter / Exit / Hijack
function findNearestVehicle(maxDist = 5.5) {
  let best = null;
  let bestD = maxDist;
  for (const v of entities.vehicles) {
    if (v === player.vehicle) continue;
    const d = distanceMeters(player.x, player.y, v.x, v.y);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

function handleEnterExitVehicle() {
  sound.unlock();
  if (player.vehicle) {
    const v = player.vehicle;
    const speed = Math.hypot(v.vx, v.vy);
    if (speed > 26) {
      hud.showToast('Too fast to bail out — slow down first!');
      return;
    }
    // Exit vehicle onto left side
    const sideAngle = v.angle - Math.PI / 2;
    player.x = v.x + Math.cos(sideAngle) * (v.spec.width * 0.9 + 0.9);
    player.y = v.y + Math.sin(sideAngle) * (v.spec.width * 0.9 + 0.9);
    player.vx = v.vx * 0.3;
    player.vy = v.vy * 0.3;
    player.angle = v.angle;
    v.driver = null;
    player.vehicle = null;
    sound.stopSiren();
    sound.playDoor();
  } else {
    const target = findNearestVehicle(5.8);
    if (!target) return;
    if (target.driver === 'npc' || target.driver === 'security') {
      target.vx *= 0.2;
      target.vy *= 0.2;
      if (target.isSecurity) {
        wantedSystem.addHeat(1.2, 'Hijacked NSUT Security Patrol!');
        hud.showToast('★ Hijacked Campus Security Gypsy!');
      } else {
        wantedSystem.addHeat(0.4, 'Vehicle Commandeered');
      }
      target.isTraffic = false;
    }
    target.driver = 'player';
    player.vehicle = target;
    player.x = target.x;
    player.y = target.y;
    player.angle = target.angle;
    sound.playDoor();
    hud.showToast(`${target.spec.name} • [${target.spec.category}]`);
  }
}

function handleHornOrSiren() {
  sound.unlock();
  if (!player.vehicle) return;
  if (player.vehicle.type === 'security_suv') {
    const on = sound.toggleSiren();
    player.vehicle.sirenOn = on;
    hud.showToast(on ? 'Security Siren: ON' : 'Security Siren: OFF');
  } else {
    sound.playHorn(player.vehicle.type);
  }
  entities.scatterNear(player.x, player.y, 26);
}

function cycleTimeOfDay() {
  const order = ['afternoon', 'sunset', 'night'];
  state.timeOfDay = order[(order.indexOf(state.timeOfDay) + 1) % order.length];
  hud.showToast(`Time of Day: ${state.timeOfDay.toUpperCase()}`);
}

// Toolbar & Modals
document.getElementById('btn-map-layer').addEventListener('click', () => {
  tileRenderer.cycleMapType();
  hud.showToast(`Map Layer: ${tileRenderer.getMapTypeLabel()}`);
});
document.getElementById('btn-tod').addEventListener('click', cycleTimeOfDay);
document.getElementById('btn-mute').addEventListener('click', () => {
  const muted = sound.toggleMute();
  document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
});

const gpsModal = document.getElementById('gps-modal');
const settingsModal = document.getElementById('settings-modal');
const svOverlay = document.getElementById('sv-full-overlay');
const pipCard = document.getElementById('sv-pip-card');

function toggleGpsModal(force) {
  const open = typeof force === 'boolean' ? force : gpsModal.hidden;
  gpsModal.hidden = !open;
  state.paused = open || !svOverlay.hidden || !settingsModal.hidden;
  if (open) {
    hud.renderFullMapModal(player, entities, missionManager);
  }
}

function toggleFullStreetView(force) {
  const open = typeof force === 'boolean' ? force : svOverlay.hidden;
  svOverlay.hidden = !open;
  streetView.setFullVisible(open);
  if (open) {
    streetView.syncFromPlayer(player.x, player.y, player.angle, true);
  }
  state.paused = open || !gpsModal.hidden || !settingsModal.hidden;
}

function closeAllModals() {
  gpsModal.hidden = true;
  settingsModal.hidden = true;
  svOverlay.hidden = true;
  streetView.setFullVisible(false);
  state.paused = false;
}

document.getElementById('btn-full-map').addEventListener('click', () => toggleGpsModal(true));
document.getElementById('btn-gps-close').addEventListener('click', () => toggleGpsModal(false));
document.getElementById('btn-street-view').addEventListener('click', () => toggleFullStreetView());
document.getElementById('btn-sv-expand').addEventListener('click', () => toggleFullStreetView(true));
document.getElementById('btn-sv-close').addEventListener('click', () => toggleFullStreetView(false));
document.getElementById('btn-sv-sync').addEventListener('click', () => {
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
  hud.showToast('Synced Google Street View to current position');
});
document.getElementById('btn-sv-collapse').addEventListener('click', () => {
  const collapsed = pipCard.classList.toggle('collapsed');
  streetView.setPipVisible(!collapsed);
  document.getElementById('btn-sv-collapse').textContent = collapsed ? '+' : '–';
});
document.getElementById('chk-sv-snap').addEventListener('change', (e) => {
  streetView.setSnapMode(e.target.checked);
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
});

// Settings Modal Wiring
const inputKey = document.getElementById('input-gmaps-key');
const keyStatusMsg = document.getElementById('key-status-msg');
inputKey.value = streetView.getApiKey();
keyStatusMsg.textContent = streetView.getApiKey()
  ? 'Google Maps API key active — official StreetViewPanorama SDK enabled.'
  : 'Zero-key mode active (Google Satellite tiles + Embed Street View).';

document.getElementById('btn-settings').addEventListener('click', () => {
  settingsModal.hidden = false;
  state.paused = true;
});
document.getElementById('btn-settings-close').addEventListener('click', () => {
  settingsModal.hidden = true;
  state.paused = !gpsModal.hidden || !svOverlay.hidden;
});
document.getElementById('btn-save-key').addEventListener('click', async () => {
  keyStatusMsg.textContent = 'Loading Google Maps JavaScript SDK...';
  const ok = await streetView.setApiKey(inputKey.value);
  keyStatusMsg.textContent = ok
    ? 'Google Maps JS SDK connected! Live StreetViewPanorama active.'
    : 'Could not load SDK with that key — falling back to zero-key mode.';
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
});
document.getElementById('btn-clear-key').addEventListener('click', () => {
  inputKey.value = '';
  streetView.setApiKey('');
  keyStatusMsg.textContent = 'Key cleared — running in zero-key mode.';
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
});
document.getElementById('chk-road-guides').addEventListener('change', (e) => {
  tileRenderer.showRoadGuides = e.target.checked;
});
document.getElementById('chk-buildings-25d').addEventListener('change', (e) => {
  tileRenderer.showBuildingOutlines = e.target.checked;
});
document.getElementById('chk-rotate-radar').addEventListener('change', (e) => {
  hud.rotateRadar = e.target.checked;
});

// Populate Campus GPS Landmarks & Street View Anchors
hud.populateLandmarkSelectors(
  (landmarkId) => {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    if (player.vehicle) {
      player.vehicle.x = lm.x;
      player.vehicle.y = lm.y;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
      player.vehicle.angle = ((lm.headingDeg - 90) * Math.PI) / 180;
    }
    player.x = lm.x;
    player.y = lm.y;
    camera.x = lm.x;
    camera.y = lm.y;
    toggleGpsModal(false);
    streetView.syncFromPlayer(player.x, player.y, player.angle, true);
    hud.showToast(`Fast-traveled to ${lm.name}`);
  },
  (landmarkId) => {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    hud.setGpsTarget({ x: lm.x, y: lm.y, name: lm.name });
    toggleGpsModal(false);
    hud.showToast(`GPS Route Set → ${lm.name}`);
  },
  () => {},
  (svId) => {
    const node = STREET_VIEW_NODES.find((n) => n.id === svId);
    if (node) {
      streetView.jumpToNode(node);
    }
  }
);

// Track Lap Auto-Timer around 400m Running Track
const trackStartFinish = latLngToMeters(28.60872, 77.04065);
const trackFarTurn = latLngToMeters(28.60872, 77.04165);

function updateRunningTrackLap(dt) {
  const zone = getZoneAt(player.x, player.y);
  if (zone && zone.id === 'running_track') {
    if (!state.trackLapActive) {
      if (distanceMeters(player.x, player.y, trackStartFinish.x, trackStartFinish.y) < 15) {
        state.trackLapActive = true;
        state.trackLapTime = 0;
        state.trackHalfVisited = false;
      }
    } else {
      state.trackLapTime += dt;
      if (distanceMeters(player.x, player.y, trackFarTurn.x, trackFarTurn.y) < 22) {
        state.trackHalfVisited = true;
      }
      if (
        state.trackHalfVisited &&
        state.trackLapTime > 6 &&
        distanceMeters(player.x, player.y, trackStartFinish.x, trackStartFinish.y) < 14
      ) {
        const lap = state.trackLapTime;
        const isRecord = !state.bestTrackLap || lap < state.bestTrackLap;
        if (isRecord) {
          state.bestTrackLap = lap;
          localStorage.setItem('nsut_run_best_lap', lap.toFixed(2));
        }
        addCash(isRecord ? 1000 : 400);
        sound.playPickup('mission');
        hud.showStuntBanner(isRecord ? `NEW TRACK RECORD! ${lap.toFixed(1)}s` : `LAP COMPLETE ${lap.toFixed(1)}s`);
        state.trackLapTime = 0;
        state.trackHalfVisited = false;
      }
    }
  } else if (state.trackLapActive) {
    state.trackLapActive = false;
    state.trackLapTime = 0;
  }
}

function triggerBusted(title, sub) {
  if (state.bustedTimer > 0) return;
  state.bustedTimer = 2.6;
  sound.stopSiren();
  wantedSystem.clear();
  entities.clearSecurityPatrols();
  missionManager.cancelMission({});
  addCash(-250);
  document.getElementById('busted-title').textContent = title;
  document.getElementById('busted-sub').textContent = sub;
  document.getElementById('busted-overlay').hidden = false;
}

function finishBustedReset() {
  document.getElementById('busted-overlay').hidden = true;
  if (player.vehicle) {
    player.vehicle.driver = null;
    player.vehicle = null;
  }
  const freshRide = createVehicle('city_sedan', mainGate.x + 6, mainGate.y + 2, 0.22, {
    driver: 'player',
  });
  entities.vehicles.push(freshRide);
  player.vehicle = freshRide;
  player.x = freshRide.x;
  player.y = freshRide.y;
  player.hp = 100;
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
}

// Step On-Foot Player
function stepOnFoot(dt) {
  let mx = 0;
  let my = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;

  const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const moving = mx !== 0 || my !== 0;

  if (moving && sprinting && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - 24 * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + 18 * dt);
  }

  const speed = moving ? (sprinting && player.stamina > 2 ? 9.5 : 5.4) : 0;
  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    player.vx = mx * speed;
    player.vy = my * speed;
    player.angle = Math.atan2(my, mx);
  } else {
    player.vx *= Math.exp(-14 * dt);
    player.vy *= Math.exp(-14 * dt);
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  player.x = clamp(player.x, WORLD_BOUNDS_METERS.minX + 4, WORLD_BOUNDS_METERS.maxX - 4);
  player.y = clamp(player.y, WORLD_BOUNDS_METERS.minY + 4, WORLD_BOUNDS_METERS.maxY - 4);
  resolveBuildingCollisions(player);

  if (keys.has('Space') && player.punchTimer <= 0) {
    player.punchTimer = 0.45;
    entities.scatterNear(player.x, player.y, 8);
  }
  if (player.punchTimer > 0) player.punchTimer -= dt;
}

// Main Loop
let lastTs = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  // Title Screen Scenic Orbit over real NSUT Google Satellite Map
  if (!state.started) {
    const t = now * 0.00018;
    const fountain = LANDMARKS.find((l) => l.id === 'central_fountain') || LANDMARKS[0];
    camera.x = fountain.x + Math.cos(t) * 145;
    camera.y = fountain.y + Math.sin(t * 0.85) * 95;
    camera.pxPerMeter = 2.65;
    renderScene(now);
    return;
  }

  if (state.bustedTimer > 0) {
    state.bustedTimer -= dt;
    if (state.bustedTimer <= 0) finishBustedReset();
    renderScene(now);
    return;
  }

  if (!state.paused) {
    // 1. Player Control
    let surface = getSurfaceAt(player.x, player.y);

    if (player.vehicle) {
      const v = player.vehicle;
      const throttle =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const steer =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const handbrake = keys.has('Space');
      const nitro = keys.has('ShiftLeft') || keys.has('ShiftRight');

      surface = stepVehiclePhysics(
        v,
        { throttle, steer, handbrake, nitro },
        dt,
        {
          onSkid: (veh, surf) => entities.addSkid(veh, surf),
          onExhaust: (veh, isNitro) => {
            const cos = Math.cos(veh.angle);
            const sin = Math.sin(veh.angle);
            const ex = veh.x - cos * veh.spec.length * 0.52;
            const ey = veh.y - sin * veh.spec.length * 0.52;
            entities.addParticle(
              ex,
              ey,
              -cos * 4 + (Math.random() - 0.5) * 2,
              -sin * 4 + (Math.random() - 0.5) * 2,
              isNitro ? 'rgba(56, 189, 248, 0.75)' : 'rgba(100, 116, 139, 0.55)',
              isNitro ? 0.55 : 0.75,
              isNitro ? 0.25 : 0.55
            );
          },
          onRampLaunch: () => {
            hud.showStuntBanner('MOKSHA AIR LAUNCH!');
            sound.playPickup('cash');
          },
          onJumpLand: (_veh, dist) => {
            const bonus = Math.round(dist * 12);
            addCash(bonus);
            hud.showStuntBanner(`STUNT JUMP ${Math.round(dist)}m  +₹${bonus}`);
            sound.playPickup('mission');
          },
          onCollide: (veh, impact) => {
            sound.playImpact(clamp(impact / 28, 0.25, 1));
            camera.shake = Math.min(10, impact * 0.45);
            veh.hp = Math.max(0, veh.hp - impact * 1.1);
            if (veh.hp <= 0) {
              triggerBusted('VEHICLE WRECKED', 'Tow truck dispatched to Central Workshop • -₹250');
            }
          },
        }
      );

      player.x = v.x;
      player.y = v.y;
      player.angle = v.angle;

      // Drift Scoring
      if (v.drifting) {
        const pts = dt * 190 * v.driftAmount;
        state.driftCombo += pts;
        missionManager.addDriftPoints(pts);
        state.driftCashTimer = 1.25;
      } else if (state.driftCombo > 0) {
        state.driftCashTimer -= dt;
        if (state.driftCashTimer <= 0) {
          if (state.driftCombo >= 180) {
            const reward = Math.round(state.driftCombo * 0.35);
            addCash(reward);
            hud.showStuntBanner(`DRIFT COMBO +₹${reward}`);
            sound.playPickup('cash');
          }
          state.driftCombo = 0;
        }
      }

      // Speeding past Security / Main Gate raises heat if going > 95 km/h on campus roads
      const kmh = Math.hypot(v.vx, v.vy) * 3.6;
      if (kmh > 105 && Math.random() < 0.008) {
        const res = wantedSystem.addHeat(0.45, 'Overspeeding on NSUT Campus');
        if (res.gainedStar) hud.showToast(`★ Wanted Level ${res.stars}: Campus Overspeeding!`);
      }

      sound.updateVehicleAudio({
        inVehicle: true,
        speedKmh: kmh,
        maxSpeedKmh: v.spec.maxSpeed * 3.6,
        vehicleType: v.type,
        driftAmount: v.driftAmount,
        nitroActive: v.nitroActive,
      });
    } else {
      stepOnFoot(dt);
      sound.updateVehicleAudio({ inVehicle: false });
    }

    // Clear GPS target upon arrival
    if (hud.gpsTarget && distanceMeters(player.x, player.y, hud.gpsTarget.x, hud.gpsTarget.y) < 12) {
      hud.showToast(`Arrived at ${hud.gpsTarget.name}`);
      hud.setGpsTarget(null);
    }

    // 2. Entities & Security AI
    entities.update(dt, player, wantedSystem, {
      onCash: (amt) => addCash(amt),
      onToast: (msg) => hud.showToast(msg),
      onPlayerImpact: (impact, other) => {
        camera.shake = Math.min(9, impact * 0.4);
        if (player.vehicle) {
          player.vehicle.hp = Math.max(0, player.vehicle.hp - impact * 0.85);
          if (player.vehicle.hp <= 0) {
            triggerBusted('VEHICLE WRECKED', 'Tow truck dispatched • -₹250');
          }
        }
        if (other?.isSecurity) {
          const res = wantedSystem.addHeat(0.95, 'Rammed Security Gypsy');
          if (res.gainedStar) hud.showToast(`★ Wanted Level ${res.stars}: NSUT Security Alert!`);
        }
      },
      onSecurityPressure: (stepDt) => {
        wantedSystem.bustedProgress += stepDt;
        if (wantedSystem.bustedProgress > 2.2) {
          triggerBusted('DETAINED BY SECURITY', 'Escorted back to NSUT Main Gate • -₹250 fine');
        }
      },
    });

    // 3. Wanted & Missions & Track Lap
    wantedSystem.update(dt, player, entities, {
      onEscaped: () => hud.showToast('Security Alert Cleared — Stay Low!'),
    });

    missionManager.update(dt, player, wantedSystem, {
      onStart: (m) => {
        sound.playPickup('mission');
        hud.showToast(`MISSION STARTED: ${m.title}`);
      },
      onCheckpoint: (_m, cp) => {
        sound.playPickup('cash');
        hud.showToast(`Checkpoint Reached! Next → ${cp.label}`);
      },
      onComplete: (m, total, bonus) => {
        addCash(total);
        sound.playPickup('mission');
        hud.showStuntBanner(`${m.title.toUpperCase()} PASSED! +₹${total}`);
        hud.showToast(`Mission Complete! Time Bonus +₹${bonus}`);
      },
      onFail: (_m, reason) => {
        hud.showToast(`Mission Failed: ${reason}`);
      },
    });

    updateRunningTrackLap(dt);

    // 4. Camera Follow with Speed Zoom & Velocity Lookahead
    const speed = player.vehicle ? Math.hypot(player.vehicle.vx, player.vehicle.vy) : Math.hypot(player.vx, player.vy);
    const targetZoom = player.vehicle
      ? clamp(4.6 - (speed / 42) * 2.1, 2.35, 4.6)
      : 6.2;

    camera.pxPerMeter += (targetZoom - camera.pxPerMeter) * Math.min(1, 3.5 * dt);
    const leadX = player.x + (player.vehicle ? player.vehicle.vx * 0.48 : player.vx * 0.3);
    const leadY = player.y + (player.vehicle ? player.vehicle.vy * 0.48 : player.vy * 0.3);
    camera.x += (leadX - camera.x) * Math.min(1, 7.5 * dt);
    camera.y += (leadY - camera.y) * Math.min(1, 7.5 * dt);
    if (camera.shake > 0) camera.shake = Math.max(0, camera.shake - 22 * dt);

    // 5. Sync Google Street View & Coords Readout
    streetView.syncFromPlayer(player.x, player.y, player.angle, false);
    const ll = metersToLatLng(player.x, player.y);
    const coordsEl = document.getElementById('hud-coords');
    if (coordsEl) {
      coordsEl.textContent = `${ll.lat.toFixed(5)}° N, ${ll.lng.toFixed(5)}° E`;
    }

    // 6. Update HUD & Radar
    hud.update(dt, {
      player,
      cash: state.cash,
      wantedSystem,
      missionManager,
      surfaceLabel: surface.label,
      mapTypeLabel: tileRenderer.getMapTypeLabel(),
      timeOfDay: state.timeOfDay,
      nearbyVehicle: player.vehicle ? null : findNearestVehicle(5.8),
      trackLapTime: state.trackLapActive ? state.trackLapTime : null,
      bestTrackLap: state.bestTrackLap,
    });
  }

  renderScene(now);
}

function renderScene(nowMs) {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 0.35 : 0;
  const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 0.35 : 0;
  const renderCam = {
    x: camera.x + shakeX,
    y: camera.y + shakeY,
    pxPerMeter: camera.pxPerMeter,
  };

  // 1. Real Google Map Satellite / Hybrid / Street Background
  tileRenderer.renderBackground(ctx, w, h, renderCam);

  // 2. World Space Entities
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(renderCam.pxPerMeter, renderCam.pxPerMeter);
  ctx.translate(-renderCam.x, -renderCam.y);

  // GPS line in world
  const target = missionManager.getActiveTarget() || hud.gpsTarget;
  if (target && state.started) {
    ctx.save();
    ctx.strokeStyle = missionManager.active ? 'rgba(250, 204, 21, 0.55)' : 'rgba(34, 211, 238, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.restore();
  }

  entities.renderSkidsAndPickups(ctx, nowMs);
  missionManager.renderWorldMarkers(ctx, nowMs);

  // Vehicles
  for (const v of entities.vehicles) {
    if (Math.abs(v.x - renderCam.x) > w / renderCam.pxPerMeter + 30) continue;
    if (Math.abs(v.y - renderCam.y) > h / renderCam.pxPerMeter + 30) continue;
    renderVehicle(ctx, v, state.timeOfDay, nowMs);
  }

  // On-foot player
  if (state.started && !player.vehicle) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(0.25, 0.3, 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.42, 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(0.12, 0, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  entities.renderPedsAndParticles(ctx);
  ctx.restore();

  // 3. 2.5D Extruded Campus Buildings on top for true GTA parallax depth
  tileRenderer.renderBuildings25D(ctx, w, h, renderCam, state.timeOfDay);

  // 4. Time-of-Day atmosphere overlay
  if (state.timeOfDay === 'sunset') {
    ctx.fillStyle = 'rgba(234, 88, 12, 0.14)';
    ctx.fillRect(0, 0, w, h);
  } else if (state.timeOfDay === 'night') {
    ctx.fillStyle = 'rgba(8, 14, 34, 0.42)';
    ctx.fillRect(0, 0, w, h);
  }
}

requestAnimationFrame(frame);
