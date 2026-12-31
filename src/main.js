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
import { World3DEngine } from './render3d/world3d.js';
import { StreetViewController } from './map/streetViewController.js';
import { SoundEngine } from './audio/soundEngine.js';
import {
  createVehicle,
  resolveBuildingCollisions,
  stepVehiclePhysics,
} from './game/vehicles.js';
import { WorldEntities } from './game/entities.js';
import { MissionManager, WantedSystem } from './game/missions.js';
import { HudManager } from './game/hud.js';

const canvas = document.getElementById('game-canvas');

const sound = new SoundEngine();
const world3d = new World3DEngine(canvas);
const entities = new WorldEntities(sound);
const wantedSystem = new WantedSystem();
const missionManager = new MissionManager();
const hud = new HudManager();

const CAMERA_MODES = [
  { id: 'chase', label: 'CAM: CHASE 3D', distWalk: 4.35, heightWalk: 2.38, distDrive: 10.6, heightDrive: 4.3, lookUp: 1.48 },
  { id: 'first', label: 'CAM: 1ST PERSON', distWalk: 0.14, heightWalk: 1.65, distDrive: 0.55, heightDrive: 1.48, lookUp: 1.65 },
  { id: 'low', label: 'CAM: ACTION LOW', distWalk: 3.6, heightWalk: 1.95, distDrive: 7.6, heightDrive: 2.8, lookUp: 1.15 },
  { id: 'sky', label: 'CAM: TACTICAL HIGH', distWalk: 18, heightWalk: 16, distDrive: 24, heightDrive: 20, lookUp: 0.8 },
];

const state = {
  started: false,
  paused: false,
  starterRide: 'gt_supercar',
  cash: Number(localStorage.getItem('nsut_run_cash') || 2500),
  bestTrackLap: localStorage.getItem('nsut_run_best_lap')
    ? Number(localStorage.getItem('nsut_run_best_lap'))
    : null,
  timeOfDay: 'afternoon',
  camModeIdx: 0,
  bustedTimer: 0,
  driftCombo: 0,
  driftCashTimer: 0,
  trackLapActive: false,
  trackLapTime: 0,
  trackHalfVisited: false,
};

const MAIN_GATE_SPAWN = latLngToMeters(28.608455, 77.035165);
const MAIN_GATE_CAR_SPAWN = latLngToMeters(28.608505, 77.03533);
const MAIN_GATE_HEADING = -0.288;

const player = {
  x: MAIN_GATE_SPAWN.x,
  y: MAIN_GATE_SPAWN.y,
  z: 0,
  groundY: 0.08,
  vz: 0,
  vx: 0,
  vy: 0,
  angle: MAIN_GATE_HEADING,
  hp: 100,
  stamina: 100,
  vehicle: null,
  punchTimer: 0,
};

const cameraCtrl = {
  yaw: MAIN_GATE_HEADING,
  pitchOffset: 0,
  zoomOffset: 0,
  dragging: false,
  lastMouseX: 0,
  lastMouseY: 0,
  manualOrbitTimer: 0,
  focusX: MAIN_GATE_SPAWN.x,
  focusZ: MAIN_GATE_SPAWN.y,
  camX: MAIN_GATE_SPAWN.x - Math.cos(MAIN_GATE_HEADING) * 4.35,
  camY: 2.5,
  camZ: MAIN_GATE_SPAWN.y - Math.sin(MAIN_GATE_HEADING) * 4.35,
  lookX: MAIN_GATE_SPAWN.x,
  lookY: 1.56,
  lookZ: MAIN_GATE_SPAWN.y,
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
    player.groundY = world3d.getGroundHeight(wx, wy, player.groundY || 0);
    if (player.vehicle) {
      player.vehicle.x = wx;
      player.vehicle.y = wy;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
    }
  },
});

// Input Manager (cleaned up across Vite HMR reloads via AbortController)
if (window.__nsutRunAbort) {
  window.__nsutRunAbort.abort();
}
const inputAbort = new AbortController();
window.__nsutRunAbort = inputAbort;

const keys = new Set();
const toggleHeld = new Set();

function isInputFocused() {
  const active = document.activeElement;
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
}

const lastToggleByCode = new Map();
function allowToggle(code, cooldownMs = 450) {
  if (toggleHeld.has(code)) return false;
  const now = performance.now();
  const prev = lastToggleByCode.get(code) || 0;
  if (now - prev < cooldownMs) return false;
  lastToggleByCode.set(code, now);
  toggleHeld.add(code);
  return true;
}

window.addEventListener(
  'keydown',
  (e) => {
    if (isInputFocused()) return;
    if (e.code === 'Space') e.preventDefault();
    keys.add(e.code);

    if (e.repeat) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      if (allowToggle('Tab', 250)) toggleGpsModal();
      return;
    }

    if (e.code === 'Escape') {
      closeAllModals();
      return;
    }

    if (!state.started) return;

    if (e.code === 'KeyF' || e.code === 'Enter') {
      e.preventDefault();
      if (allowToggle('KeyF', 500)) handleEnterExitVehicle();
    } else if (e.code === 'KeyV') {
      if (allowToggle('KeyV', 350)) toggleFullStreetView();
    } else if (e.code === 'KeyC') {
      if (allowToggle('KeyC', 350)) cycleCameraMode();
    } else if (e.code === 'KeyM') {
      if (allowToggle('KeyM', 250)) {
        world3d.cycleMapType();
        hud.showToast(`Map Layer: ${world3d.getMapTypeLabel()}`);
        sound.playDoor();
      }
    } else if (e.code === 'KeyT') {
      if (allowToggle('KeyT', 250)) cycleTimeOfDay();
    } else if (e.code === 'KeyH') {
      if (allowToggle('KeyH', 220)) handleHornOrSiren();
    } else if (e.code === 'KeyU') {
      if (allowToggle('KeyU', 220)) {
        const muted = sound.toggleMute();
        document.getElementById('btn-mute').textContent = muted ? '🔇' : '🔊';
      }
    } else if (e.code === 'KeyX') {
      if (allowToggle('KeyX', 220)) toggleHudVisibility();
    }
  },
  { signal: inputAbort.signal }
);

window.addEventListener(
  'keyup',
  (e) => {
    keys.delete(e.code);
    toggleHeld.delete(e.code);
    if (e.code === 'Enter') toggleHeld.delete('KeyF');
  },
  { signal: inputAbort.signal }
);

window.addEventListener(
  'blur',
  () => {
    keys.clear();
    toggleHeld.clear();
  },
  { signal: inputAbort.signal }
);

document.getElementById('hud-action-prompt')?.addEventListener(
  'click',
  () => {
    if (state.started && !state.paused && allowToggle('KeyF', 400)) {
      handleEnterExitVehicle();
    }
  },
  { signal: inputAbort.signal }
);

document.addEventListener(
  'click',
  (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('button')) {
      setTimeout(() => document.activeElement?.blur?.(), 0);
    }
  },
  { signal: inputAbort.signal }
);

// Mouse Drag Camera Orbit & Wheel Zoom on 3D Canvas
canvas.addEventListener(
  'mousedown',
  (e) => {
    if (!state.started || state.paused) return;
    if (e.button === 0 || e.button === 2) {
      cameraCtrl.dragging = true;
      cameraCtrl.lastMouseX = e.clientX;
      cameraCtrl.lastMouseY = e.clientY;
    }
  },
  { signal: inputAbort.signal }
);

window.addEventListener(
  'mousemove',
  (e) => {
    if (!cameraCtrl.dragging) return;
    const dx = e.clientX - cameraCtrl.lastMouseX;
    const dy = e.clientY - cameraCtrl.lastMouseY;
    cameraCtrl.lastMouseX = e.clientX;
    cameraCtrl.lastMouseY = e.clientY;

    cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw + dx * 0.006);
    cameraCtrl.pitchOffset = clamp(cameraCtrl.pitchOffset + dy * 0.04, -2.2, 8.0);
    cameraCtrl.manualOrbitTimer = 2.5;
  },
  { signal: inputAbort.signal }
);

window.addEventListener(
  'mouseup',
  () => {
    cameraCtrl.dragging = false;
  },
  { signal: inputAbort.signal }
);

canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: inputAbort.signal });

canvas.addEventListener(
  'wheel',
  (e) => {
    if (!state.started || state.paused) return;
    cameraCtrl.zoomOffset = clamp(cameraCtrl.zoomOffset + e.deltaY * 0.012, -3.5, 18);
  },
  { passive: true, signal: inputAbort.signal }
);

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

window.addEventListener('resize', () => world3d.resize());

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

  // Spawn Main Character just outside NSUT Main Gate curved fountain wall looking straight down the entrance drive,
  // with the starter ride parked cleanly on the driveway just ahead within immediate [F] reach!
  const starter = createVehicle(
    state.starterRide,
    MAIN_GATE_CAR_SPAWN.x,
    MAIN_GATE_CAR_SPAWN.y,
    MAIN_GATE_HEADING,
    { driver: null }
  );
  entities.vehicles.unshift(starter);

  player.vehicle = null;
  player.x = MAIN_GATE_SPAWN.x;
  player.y = MAIN_GATE_SPAWN.y;
  player.z = 0;
  player.vz = 0;
  player.groundY = world3d.getGroundHeight(player.x, player.y, 0);
  player.angle = MAIN_GATE_HEADING;
  player.hp = 100;

  cameraCtrl.yaw = MAIN_GATE_HEADING;
  cameraCtrl.focusX = player.x;
  cameraCtrl.focusZ = player.y;
  cameraCtrl.camX = player.x - Math.cos(MAIN_GATE_HEADING) * 4.35;
  cameraCtrl.camZ = player.y - Math.sin(MAIN_GATE_HEADING) * 4.35;
  cameraCtrl.camY = player.groundY + 2.38;
  cameraCtrl.lookX = player.x;
  cameraCtrl.lookY = player.groundY + 1.48;
  cameraCtrl.lookZ = player.y;

  state.started = true;
  document.getElementById('start-overlay').classList.add('hidden');
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
  hud.showToast(`Walk with WASD, Space to Jump, or press [F] to drive your ${starter.spec.name}!`);
}

function findNearestVehicle(maxDist = 5.8) {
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
      hud.showToast('Slow down before hopping out!');
      return;
    }
    const sideAngle = v.angle - Math.PI / 2;
    player.x = v.x + Math.cos(sideAngle) * (v.spec.width * 0.9 + 1.1);
    player.y = v.y + Math.sin(sideAngle) * (v.spec.width * 0.9 + 1.1);
    resolveBuildingCollisions(player);
    player.groundY = world3d.getGroundHeight(player.x, player.y, v.groundY || 0);
    player.z = 0;
    player.vz = 0;
    player.vx = v.vx * 0.25;
    player.vy = v.vy * 0.25;
    player.angle = v.angle;
    v.driver = null;
    player.vehicle = null;
    sound.stopSiren();
    sound.playDoor();
  } else {
    const target = findNearestVehicle(6.2);
    if (!target) {
      hud.showToast('Walk closer to a car, bike, auto, or golf cart to drive it [F]');
      return;
    }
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
    player.z = 0;
    player.angle = target.angle;
    cameraCtrl.yaw = target.angle;
    sound.playDoor();
    hud.showToast(`${target.spec.name} • [${target.spec.category}]`);
  }
}

function handleHornOrSiren() {
  sound.unlock();
  if (!player.vehicle) {
    player.punchTimer = 0.45;
    entities.scatterNear(player.x, player.y, 12);
    return;
  }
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
  world3d.setTimeOfDay(state.timeOfDay);
  hud.showToast(`Time of Day: ${state.timeOfDay.toUpperCase()}`);
}

function cycleCameraMode() {
  state.camModeIdx = (state.camModeIdx + 1) % CAMERA_MODES.length;
  const mode = CAMERA_MODES[state.camModeIdx];
  const el = document.getElementById('hud-cam-mode');
  if (el) el.textContent = mode.label;
  hud.showToast(`3D Camera: ${mode.label.replace('CAM: ', '')}`);
}

function toggleHudVisibility() {
  const root = document.getElementById('game-root');
  if (!root) return;
  const hidden = root.classList.toggle('hud-hidden');
  const btn = document.getElementById('btn-toggle-hud');
  if (btn) btn.textContent = hidden ? 'SHOW HUD [X]' : 'HUD [X]';
}

// Toolbar & Modals
document.getElementById('btn-map-layer').addEventListener('click', () => {
  world3d.cycleMapType();
  hud.showToast(`Map Layer: ${world3d.getMapTypeLabel()}`);
});
document.getElementById('btn-camera-mode').addEventListener('click', cycleCameraMode);
document.getElementById('btn-tod').addEventListener('click', cycleTimeOfDay);
document.getElementById('btn-toggle-hud')?.addEventListener('click', toggleHudVisibility);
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

// Settings Modal
const inputKey = document.getElementById('input-gmaps-key');
const keyStatusMsg = document.getElementById('key-status-msg');
inputKey.value = streetView.getApiKey();
keyStatusMsg.textContent = streetView.getApiKey()
  ? 'Google Maps API key active — official StreetViewPanorama SDK enabled.'
  : 'Zero-key mode active (Google Satellite 3D tiles + Embed Street View).';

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
  world3d.setRoadGuides(e.target.checked);
});
document.getElementById('chk-buildings-25d').addEventListener('change', (e) => {
  world3d.setBuildingsVisible(e.target.checked);
});
document.getElementById('chk-rotate-radar').addEventListener('change', (e) => {
  hud.rotateRadar = e.target.checked;
});

// Populate Landmarks & Street View Anchors
hud.populateLandmarkSelectors(
  (landmarkId) => {
    const lm = LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    const rad = ((lm.headingDeg - 90) * Math.PI) / 180;
    if (player.vehicle) {
      player.vehicle.x = lm.x;
      player.vehicle.y = lm.y;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
      player.vehicle.angle = rad;
    }
    player.x = lm.x;
    player.y = lm.y;
    player.z = 0;
    player.vz = 0;
    player.groundY = world3d.getGroundHeight(lm.x, lm.y, 0);
    player.angle = rad;
    cameraCtrl.yaw = rad;
    cameraCtrl.focusX = lm.x;
    cameraCtrl.focusZ = lm.y;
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
      if (distanceMeters(player.x, player.y, trackStartFinish.x, trackStartFinish.y) < 16) {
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
        distanceMeters(player.x, player.y, trackStartFinish.x, trackStartFinish.y) < 15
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
  player.x = MAIN_GATE_SPAWN.x;
  player.y = MAIN_GATE_SPAWN.y;
  player.z = 0;
  player.vz = 0;
  player.groundY = world3d.getGroundHeight(player.x, player.y, 0);
  player.angle = MAIN_GATE_HEADING;
  player.hp = 100;
  cameraCtrl.yaw = MAIN_GATE_HEADING;
  streetView.syncFromPlayer(player.x, player.y, player.angle, true);
}

// 3D Camera-Relative Main Character Walking & Jumping Controls
function stepOnFoot(dt) {
  if (keys.has('KeyQ')) {
    cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw - 2.1 * dt);
    cameraCtrl.manualOrbitTimer = 2.0;
  }
  if (keys.has('KeyE')) {
    cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw + 2.1 * dt);
    cameraCtrl.manualOrbitTimer = 2.0;
  }

  const moveFwd =
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const moveRight =
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

  const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const moving = moveFwd !== 0 || moveRight !== 0;

  if (moving && sprinting && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - 22 * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + 18 * dt);
  }

  // Camera forward and right vectors in ground XZ plane
  const fwdX = Math.cos(cameraCtrl.yaw);
  const fwdY = Math.sin(cameraCtrl.yaw);
  const rightX = -fwdY;
  const rightY = fwdX;

  const worldDirX = fwdX * moveFwd + rightX * moveRight;
  const worldDirY = fwdY * moveFwd + rightY * moveRight;

  const speed = moving ? (sprinting && player.stamina > 2 ? 10.2 : 5.4) : 0;
  if (moving) {
    const len = Math.hypot(worldDirX, worldDirY) || 1;
    const nx = worldDirX / len;
    const ny = worldDirY / len;
    player.vx = nx * speed;
    player.vy = ny * speed;
    const targetAng = Math.atan2(ny, nx);
    const diff = normalizeAngle(targetAng - player.angle);
    player.angle = normalizeAngle(player.angle + diff * Math.min(1, 14 * dt));
  } else {
    player.vx *= Math.exp(-14 * dt);
    player.vy *= Math.exp(-14 * dt);
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Jump physics (Space on foot)
  if (keys.has('Space') && player.z <= 0.01) {
    player.vz = 7.4;
    player.z = 0.02;
  }
  if (player.z > 0 || player.vz > 0) {
    player.z += player.vz * dt;
    player.vz -= 21 * dt;
    if (player.z <= 0) {
      player.z = 0;
      player.vz = 0;
    }
  }

  player.x = clamp(player.x, WORLD_BOUNDS_METERS.minX + 4, WORLD_BOUNDS_METERS.maxX - 4);
  player.y = clamp(player.y, WORLD_BOUNDS_METERS.minY + 4, WORLD_BOUNDS_METERS.maxY - 4);
  resolveBuildingCollisions(player);

  const targetGroundY = world3d.getGroundHeight(player.x, player.y, player.groundY || 0);
  player.groundY = (player.groundY || 0) + (targetGroundY - (player.groundY || 0)) * Math.min(1, 18 * dt);

  if (player.punchTimer > 0) player.punchTimer -= dt;
}

// Update 3D Camera Position (smooth GTA V chase / orbit)
function update3DCamera(dt, nowMs) {
  if (!state.started) {
    // Scenic 3D orbital flyover around Central Fountain & Admin Block over real Google Satellite map
    const t = nowMs * 0.00022;
    const fountain = LANDMARKS.find((l) => l.id === 'central_fountain') || LANDMARKS[0];
    cameraCtrl.focusX = fountain.x;
    cameraCtrl.focusZ = fountain.y;
    cameraCtrl.camX = fountain.x + Math.cos(t) * 85;
    cameraCtrl.camZ = fountain.y + Math.sin(t) * 85;
    cameraCtrl.camY = 38;
    cameraCtrl.lookX = fountain.x;
    cameraCtrl.lookY = 6;
    cameraCtrl.lookZ = fountain.y;
    return;
  }

  if (cameraCtrl.manualOrbitTimer > 0) {
    cameraCtrl.manualOrbitTimer -= dt;
  }

  const mode = CAMERA_MODES[state.camModeIdx];
  const inVeh = Boolean(player.vehicle);

  // Q/E orbit while driving too
  if (inVeh) {
    if (keys.has('KeyQ')) {
      cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw - 2.1 * dt);
      cameraCtrl.manualOrbitTimer = 2.0;
    }
    if (keys.has('KeyE')) {
      cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw + 2.1 * dt);
      cameraCtrl.manualOrbitTimer = 2.0;
    }
    if (cameraCtrl.manualOrbitTimer <= 0 && !cameraCtrl.dragging) {
      const spd = Math.hypot(player.vehicle.vx, player.vehicle.vy);
      const followRate = spd > 3 ? 4.5 : 1.5;
      const diff = normalizeAngle(player.angle - cameraCtrl.yaw);
      cameraCtrl.yaw = normalizeAngle(cameraCtrl.yaw + diff * Math.min(1, followRate * dt));
    }
  }

  const baseY = inVeh
    ? (player.vehicle.groundY || 0) + (player.vehicle.z || 0)
    : (player.groundY || 0) + (player.z || 0);

  if (mode.id === 'first') {
    const eyeHeight = baseY + (inVeh ? mode.heightDrive : mode.heightWalk);
    const fwdX = Math.cos(cameraCtrl.yaw);
    const fwdZ = Math.sin(cameraCtrl.yaw);
    const fwdOffset = inVeh ? mode.distDrive : mode.distWalk;

    cameraCtrl.focusX = player.x;
    cameraCtrl.focusZ = player.y;
    cameraCtrl.camX = player.x + fwdX * fwdOffset;
    cameraCtrl.camZ = player.y + fwdZ * fwdOffset;
    cameraCtrl.camY = eyeHeight;

    const shakeX = cameraCtrl.shake > 0 ? (Math.random() - 0.5) * cameraCtrl.shake * 0.08 : 0;
    const shakeY = cameraCtrl.shake > 0 ? (Math.random() - 0.5) * cameraCtrl.shake * 0.08 : 0;
    if (cameraCtrl.shake > 0) cameraCtrl.shake = Math.max(0, cameraCtrl.shake - 20 * dt);

    const lookDist = 24;
    const vertAim = clamp(-cameraCtrl.pitchOffset * 3.2, -11, 9);
    cameraCtrl.lookX = cameraCtrl.camX + fwdX * lookDist + shakeX;
    cameraCtrl.lookY = eyeHeight + vertAim + shakeY;
    cameraCtrl.lookZ = cameraCtrl.camZ + fwdZ * lookDist;
    return;
  }

  const speed = inVeh
    ? Math.hypot(player.vehicle.vx, player.vehicle.vy)
    : Math.hypot(player.vx, player.vy);

  const distBase = inVeh ? mode.distDrive + clamp(speed * 0.14, 0, 5.5) : mode.distWalk;
  const heightBase = inVeh ? mode.heightDrive + clamp(speed * 0.06, 0, 2.5) : mode.heightWalk;

  const dist = Math.max(inVeh ? 3.4 : 1.45, distBase + cameraCtrl.zoomOffset);
  const height = Math.max(1.35, heightBase + cameraCtrl.pitchOffset);

  const targetFocusX = player.x + (inVeh ? player.vehicle.vx * 0.02 : 0);
  const targetFocusZ = player.y + (inVeh ? player.vehicle.vy * 0.02 : 0);

  cameraCtrl.focusX += (targetFocusX - cameraCtrl.focusX) * Math.min(1, 12 * dt);
  cameraCtrl.focusZ += (targetFocusZ - cameraCtrl.focusZ) * Math.min(1, 12 * dt);

  const desiredCamX = cameraCtrl.focusX - Math.cos(cameraCtrl.yaw) * dist;
  const desiredCamZ = cameraCtrl.focusZ - Math.sin(cameraCtrl.yaw) * dist;
  const desiredCamY = baseY + height;

  cameraCtrl.camX += (desiredCamX - cameraCtrl.camX) * Math.min(1, 14 * dt);
  cameraCtrl.camZ += (desiredCamZ - cameraCtrl.camZ) * Math.min(1, 14 * dt);
  cameraCtrl.camY += (desiredCamY - cameraCtrl.camY) * Math.min(1, 10 * dt);

  const shakeX = cameraCtrl.shake > 0 ? (Math.random() - 0.5) * cameraCtrl.shake * 0.15 : 0;
  const shakeY = cameraCtrl.shake > 0 ? (Math.random() - 0.5) * cameraCtrl.shake * 0.15 : 0;
  if (cameraCtrl.shake > 0) cameraCtrl.shake = Math.max(0, cameraCtrl.shake - 20 * dt);

  cameraCtrl.lookX = cameraCtrl.focusX + shakeX;
  cameraCtrl.lookY = baseY + mode.lookUp + shakeY;
  cameraCtrl.lookZ = cameraCtrl.focusZ;
}

// Main Loop
let lastTs = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  if (!state.started) {
    update3DCamera(dt, now);
    world3d.syncAndRender({
      dt,
      nowMs: now,
      player,
      entities,
      missionManager,
      gpsTarget: null,
      cameraState: cameraCtrl,
    });
    return;
  }

  if (state.bustedTimer > 0) {
    state.bustedTimer -= dt;
    if (state.bustedTimer <= 0) finishBustedReset();
    update3DCamera(dt, now);
    world3d.syncAndRender({
      dt,
      nowMs: now,
      player,
      entities,
      missionManager,
      gpsTarget: hud.gpsTarget,
      cameraState: cameraCtrl,
      hidePlayerMesh: CAMERA_MODES[state.camModeIdx].id === 'first',
    });
    return;
  }

  if (!state.paused) {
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
              isNitro ? 0.45 : 0.65,
              isNitro ? 0.25 : 0.55
            );
          },
          onRampLaunch: () => {
            hud.showStuntBanner('MOKSHA 3D AIR LAUNCH!');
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
            cameraCtrl.shake = Math.min(8, impact * 0.4);
            veh.hp = Math.max(0, veh.hp - impact * 1.0);
            if (veh.hp <= 0) {
              triggerBusted('VEHICLE WRECKED', 'Tow truck dispatched to Central Workshop • -₹250');
            }
          },
        }
      );

      player.x = v.x;
      player.y = v.y;
      player.groundY = v.groundY || 0;
      player.angle = v.angle;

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

      const kmh = Math.hypot(v.vx, v.vy) * 3.6;
      if (kmh > 118 && Math.random() < 0.004) {
        const res = wantedSystem.addHeat(0.35, 'Overspeeding on NSUT Campus');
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

    if (hud.gpsTarget && distanceMeters(player.x, player.y, hud.gpsTarget.x, hud.gpsTarget.y) < 12) {
      hud.showToast(`Arrived at ${hud.gpsTarget.name}`);
      hud.setGpsTarget(null);
    }

    entities.update(dt, player, wantedSystem, {
      onCash: (amt) => addCash(amt),
      onToast: (msg) => hud.showToast(msg),
      onPlayerImpact: (impact, other) => {
        cameraCtrl.shake = Math.min(8, impact * 0.35);
        if (player.vehicle) {
          player.vehicle.hp = Math.max(0, player.vehicle.hp - impact * 0.8);
          if (player.vehicle.hp <= 0) {
            triggerBusted('VEHICLE WRECKED', 'Tow truck dispatched • -₹250');
          }
        }
        if (other?.isSecurity) {
          const res = wantedSystem.addHeat(0.9, 'Rammed Security Gypsy');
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

    // Sync Street View to player's position + camera/character heading
    streetView.syncFromPlayer(player.x, player.y, cameraCtrl.yaw, false);
    const ll = metersToLatLng(player.x, player.y);
    const coordsEl = document.getElementById('hud-coords');
    if (coordsEl) {
      coordsEl.textContent = `${ll.lat.toFixed(5)}° N, ${ll.lng.toFixed(5)}° E`;
    }

    hud.update(dt, {
      player,
      entities,
      cash: state.cash,
      wantedSystem,
      missionManager,
      surfaceLabel: surface.label,
      mapTypeLabel: world3d.getMapTypeLabel(),
      timeOfDay: state.timeOfDay,
      nearbyVehicle: player.vehicle ? null : findNearestVehicle(6.2),
      trackLapTime: state.trackLapActive ? state.trackLapTime : null,
      bestTrackLap: state.bestTrackLap,
    });
  }

  update3DCamera(dt, now);
  world3d.syncAndRender({
    dt,
    nowMs: now,
    player,
    entities,
    missionManager,
    gpsTarget: hud.gpsTarget,
    cameraState: cameraCtrl,
    hidePlayerMesh: CAMERA_MODES[state.camModeIdx].id === 'first',
  });
}

if (window.__nsutRunRaf) {
  cancelAnimationFrame(window.__nsutRunRaf);
}
function loop(now) {
  frame(now);
  window.__nsutRunRaf = requestAnimationFrame(loop);
}
window.__nsutRunRaf = requestAnimationFrame(loop);
