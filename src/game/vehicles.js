import { clamp, normalizeAngle } from '../map/geoMath.js';
import { BUILDINGS, STUNT_RAMPS, WORLD_BOUNDS_METERS, getSurfaceAt } from '../map/nsutWorld.js';

export const VEHICLE_TYPES = {
  city_sedan: {
    name: 'Day Scholar Swift',
    category: 'SEDAN',
    length: 4.3,
    width: 1.95,
    maxSpeed: 31, // m/s (~112 km/h)
    accel: 16.5,
    reverseMax: 10,
    brakeForce: 26,
    turnRate: 2.95,
    gripNormal: 9.2,
    gripDrift: 2.4,
    mass: 1.2,
    maxHp: 100,
    colors: ['#e2e8f0', '#38bdf8', '#f43f5e', '#f59e0b', '#94a3b8'],
  },
  auto_rickshaw: {
    name: 'Dwarka Auto-Rickshaw',
    category: '3-WHEELER',
    length: 2.85,
    width: 1.55,
    maxSpeed: 21, // ~75 km/h
    accel: 15,
    reverseMax: 7,
    brakeForce: 22,
    turnRate: 3.7,
    gripNormal: 8.6,
    gripDrift: 2.9,
    mass: 0.75,
    maxHp: 75,
    colors: ['#16a34a'],
  },
  campus_cart: {
    name: 'NSUT Eco Golf Cart',
    category: 'CAMPUS BUGGY',
    length: 2.95,
    width: 1.5,
    maxSpeed: 16, // ~58 km/h
    accel: 14.5,
    reverseMax: 7,
    brakeForce: 24,
    turnRate: 4.0,
    gripNormal: 10.5,
    gripDrift: 3.8,
    mass: 0.65,
    maxHp: 80,
    colors: ['#f8fafc', '#fde047'],
  },
  pulsar_bike: {
    name: 'Hostel Raider 220',
    category: 'SUPERBIKE',
    length: 2.2,
    width: 0.92,
    maxSpeed: 36, // ~130 km/h
    accel: 24,
    reverseMax: 5,
    brakeForce: 29,
    turnRate: 3.85,
    gripNormal: 10.0,
    gripDrift: 3.1,
    mass: 0.45,
    maxHp: 60,
    colors: ['#ef4444', '#18181b', '#2563eb'],
  },
  security_suv: {
    name: 'NSUT Security Gypsy',
    category: 'PATROL SUV',
    length: 4.5,
    width: 2.1,
    maxSpeed: 34, // ~122 km/h
    accel: 19,
    reverseMax: 11,
    brakeForce: 28,
    turnRate: 2.85,
    gripNormal: 9.6,
    gripDrift: 2.7,
    mass: 1.7,
    maxHp: 140,
    colors: ['#1e293b'],
  },
  gt_supercar: {
    name: 'Moksha GT Concept',
    category: 'SUPERCAR',
    length: 4.6,
    width: 2.08,
    maxSpeed: 43, // ~155 km/h
    accel: 27,
    reverseMax: 12,
    brakeForce: 34,
    turnRate: 3.15,
    gripNormal: 10.4,
    gripDrift: 2.2,
    mass: 1.35,
    maxHp: 120,
    colors: ['#f59e0b', '#dc2626', '#06b6d4'],
  },
  campus_bus: {
    name: 'DTC 764 Dwarka Shuttle',
    category: 'HEAVY BUS',
    length: 8.8,
    width: 2.55,
    maxSpeed: 23, // ~83 km/h
    accel: 9.5,
    reverseMax: 7,
    brakeForce: 19,
    turnRate: 1.85,
    gripNormal: 7.4,
    gripDrift: 2.5,
    mass: 4.5,
    maxHp: 240,
    colors: ['#ea580c', '#dc2626'],
  },
};

let nextVehicleId = 1;

export function createVehicle(type, x, y, angle = 0, options = {}) {
  const spec = VEHICLE_TYPES[type] || VEHICLE_TYPES.city_sedan;
  const colorList = spec.colors;
  const color = options.color || colorList[Math.floor(Math.random() * colorList.length)];
  return {
    id: nextVehicleId++,
    type,
    spec,
    color,
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    steerVisual: 0,
    z: 0,
    vz: 0,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    nitro: 100,
    sirenOn: options.sirenOn || false,
    isTraffic: options.isTraffic || false,
    isSecurity: options.isSecurity || false,
    driver: options.driver || null, // 'player' | 'npc' | 'security' | null
    braking: false,
    drifting: false,
    driftAmount: 0,
    nitroActive: false,
    aiNodeIdx: options.aiNodeIdx ?? null,
    aiPrevNodeIdx: null,
    aiStuckTimer: 0,
    rampCooldown: 0,
    airDistanceStart: null,
    lastHitTime: 0,
  };
}

export function stepVehiclePhysics(v, input, dt, hooks = {}) {
  const spec = v.spec;
  if (v.rampCooldown > 0) v.rampCooldown -= dt;

  const surface = v.z > 0.2 ? { grip: 0.1, drag: 1.0, label: 'AIRBORNE' } : getSurfaceAt(v.x, v.y);

  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);

  // Decompose world velocity into vehicle forward & lateral axes
  let forwardVel = v.vx * cos + v.vy * sin;
  let lateralVel = -v.vx * sin + v.vy * cos;

  const throttle = input.throttle || 0; // -1..1
  const steer = input.steer || 0; // -1..1
  const handbrake = Boolean(input.handbrake);
  const wantsNitro = Boolean(input.nitro) && v.nitro > 4 && throttle > 0.1 && v.z <= 0.1;

  v.nitroActive = wantsNitro;
  if (wantsNitro) {
    v.nitro = Math.max(0, v.nitro - 28 * dt);
  } else {
    v.nitro = Math.min(100, v.nitro + 9 * dt);
  }

  v.braking = (throttle < -0.1 && forwardVel > 1.2) || handbrake;

  if (v.z <= 0.08) {
    // Grounded acceleration / braking
    const speedCap = spec.maxSpeed * (wantsNitro ? 1.32 : 1.0) / Math.sqrt(surface.drag);
    const accelForce = spec.accel * (wantsNitro ? 1.65 : 1.0);

    if (throttle > 0) {
      if (forwardVel < -0.5) {
        forwardVel += spec.brakeForce * throttle * dt;
      } else if (forwardVel < speedCap) {
        forwardVel += accelForce * throttle * dt;
      }
    } else if (throttle < 0) {
      if (forwardVel > 0.8) {
        forwardVel += spec.brakeForce * throttle * dt;
      } else if (forwardVel > -spec.reverseMax) {
        forwardVel += spec.accel * 0.65 * throttle * dt;
      }
    } else {
      // Rolling resistance
      const roll = Math.min(Math.abs(forwardVel), 5.2 * surface.drag * dt);
      forwardVel -= Math.sign(forwardVel) * roll;
    }

    if (handbrake) {
      const hb = Math.min(Math.abs(forwardVel), 13 * dt);
      forwardVel -= Math.sign(forwardVel) * hb;
    }

    // Steering scaled by speed (can't spin in place when stationary)
    const speedFactor = clamp(Math.abs(forwardVel) / 6.5, 0, 1);
    const reverseSign = forwardVel >= -0.2 ? 1 : -1;
    const driftSteerBoost = handbrake ? 1.28 : 1.0;
    v.angle = normalizeAngle(
      v.angle + steer * spec.turnRate * driftSteerBoost * speedFactor * reverseSign * dt
    );
    v.steerVisual += (steer - v.steerVisual) * Math.min(1, 14 * dt);

    // Lateral tire grip (the secret sauce of classic GTA drifting!)
    const grip = (handbrake ? spec.gripDrift : spec.gripNormal) * surface.grip;
    lateralVel *= Math.exp(-grip * dt);

    // Air drag
    forwardVel *= Math.exp(-0.22 * surface.drag * dt);

    // Drift detection for skidmarks, audio, and stunt score
    const slipRatio = Math.abs(lateralVel);
    v.drifting = slipRatio > 3.2 && Math.abs(forwardVel) > 6.5;
    v.driftAmount = clamp((slipRatio - 2.2) / 9.5, 0, 1);

    if (v.drifting && hooks.onSkid) {
      hooks.onSkid(v, surface);
    }
    if ((wantsNitro || (v.hp < v.maxHp * 0.45 && Math.random() < 0.45)) && hooks.onExhaust) {
      hooks.onExhaust(v, wantsNitro);
    }
  } else {
    // Airborne minimal turn control
    v.drifting = false;
    v.driftAmount = 0;
    v.angle = normalizeAngle(v.angle + steer * 0.7 * dt);
  }

  // Reconstruct world velocity
  const ncos = Math.cos(v.angle);
  const nsin = Math.sin(v.angle);
  v.vx = forwardVel * ncos - lateralVel * nsin;
  v.vy = forwardVel * nsin + lateralVel * ncos;

  v.x += v.vx * dt;
  v.y += v.vy * dt;

  // Vertical / Stunt Ramp Jump Physics
  if (v.z > 0 || v.vz > 0) {
    v.z += v.vz * dt;
    v.vz -= 19.5 * dt; // Gravity
    if (v.z <= 0) {
      v.z = 0;
      const airDist = v.airDistanceStart
        ? Math.hypot(v.x - v.airDistanceStart.x, v.y - v.airDistanceStart.y)
        : 0;
      v.vz = 0;
      v.airDistanceStart = null;
      if (airDist > 10 && hooks.onJumpLand) {
        hooks.onJumpLand(v, airDist);
      }
    }
  } else if (v.rampCooldown <= 0) {
    const speed = Math.hypot(v.vx, v.vy);
    if (speed > 11) {
      for (const ramp of STUNT_RAMPS) {
        const dx = v.x - ramp.x;
        const dy = v.y - ramp.y;
        const rcos = Math.cos(-ramp.angle);
        const rsin = Math.sin(-ramp.angle);
        const lx = dx * rcos - dy * rsin;
        const ly = dx * rsin + dy * rcos;
        if (Math.abs(lx) < ramp.l * 0.5 && Math.abs(ly) < ramp.w * 0.55) {
          v.vz = clamp(speed * 0.36, 5.5, 13.5);
          v.z = 0.25;
          v.rampCooldown = 1.6;
          v.airDistanceStart = { x: v.x, y: v.y };
          if (hooks.onRampLaunch) hooks.onRampLaunch(v, ramp);
          break;
        }
      }
    }
  }

  // Clamp to NSUT World Perimeter
  const margin = 4;
  if (v.x < WORLD_BOUNDS_METERS.minX + margin) {
    v.x = WORLD_BOUNDS_METERS.minX + margin;
    v.vx = Math.abs(v.vx) * 0.4;
  } else if (v.x > WORLD_BOUNDS_METERS.maxX - margin) {
    v.x = WORLD_BOUNDS_METERS.maxX - margin;
    v.vx = -Math.abs(v.vx) * 0.4;
  }
  if (v.y < WORLD_BOUNDS_METERS.minY + margin) {
    v.y = WORLD_BOUNDS_METERS.minY + margin;
    v.vy = Math.abs(v.vy) * 0.4;
  } else if (v.y > WORLD_BOUNDS_METERS.maxY - margin) {
    v.y = WORLD_BOUNDS_METERS.maxY - margin;
    v.vy = -Math.abs(v.vy) * 0.4;
  }

  // Building OBB Collision
  if (v.z < 3.5) {
    resolveBuildingCollisions(v, hooks.onCollide);
  }

  return surface;
}

export function resolveBuildingCollisions(entity, onCollide) {
  const radius = entity.spec ? entity.spec.width * 0.62 : 0.45;
  for (const b of BUILDINGS) {
    const dx = entity.x - b.x;
    const dy = entity.y - b.y;
    // Broad phase
    if (Math.abs(dx) > b.w + 15 || Math.abs(dy) > b.h + 15) continue;

    const cos = Math.cos(-b.angle);
    const sin = Math.sin(-b.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const hw = b.w / 2;
    const hh = b.h / 2;
    const cx = clamp(lx, -hw, hw);
    const cy = clamp(ly, -hh, hh);

    const distX = lx - cx;
    const distY = ly - cy;
    const distSq = distX * distX + distY * distY;

    if (distSq < radius * radius) {
      let nx = distX;
      let ny = distY;
      let dist = Math.sqrt(distSq);

      if (dist < 0.001) {
        // Inside box center fallback
        const penX = hw - Math.abs(lx);
        const penY = hh - Math.abs(ly);
        if (penX < penY) {
          nx = lx >= 0 ? 1 : -1;
          ny = 0;
          dist = -penX;
        } else {
          nx = 0;
          ny = ly >= 0 ? 1 : -1;
          dist = -penY;
        }
      } else {
        nx /= dist;
        ny /= dist;
      }

      const overlap = radius - dist;
      // Rotate normal back to world space
      const wcos = Math.cos(b.angle);
      const wsin = Math.sin(b.angle);
      const wnx = nx * wcos - ny * wsin;
      const wny = nx * wsin + ny * wcos;

      entity.x += wnx * overlap;
      entity.y += wny * overlap;

      const vn = entity.vx * wnx + entity.vy * wny;
      if (vn < 0) {
        const impactSpeed = -vn;
        entity.vx -= 1.35 * vn * wnx;
        entity.vy -= 1.35 * vn * wny;
        entity.vx *= 0.85;
        entity.vy *= 0.85;
        if (impactSpeed > 4.5 && onCollide) {
          onCollide(entity, impactSpeed);
        }
      }
    }
  }
}

export function renderVehicle(ctx, v, timeOfDay, nowMs) {
  const { length: L, width: W } = v.spec;
  const airScale = 1 + v.z * 0.045;

  // Ground shadow (offsets further during stunt jump!)
  ctx.save();
  ctx.translate(v.x + 0.55 + v.z * 0.5, v.y + 0.75 + v.z * 0.65);
  ctx.rotate(v.angle);
  ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.18, 0.42 - v.z * 0.025)})`;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 0.45);
  ctx.fill();
  ctx.restore();

  // Main Vehicle Body
  ctx.save();
  ctx.translate(v.x, v.y - v.z * 0.35);
  ctx.rotate(v.angle);
  ctx.scale(airScale, airScale);

  // Night headlights beam
  if (timeOfDay === 'night' || timeOfDay === 'sunset') {
    const beamAlpha = timeOfDay === 'night' ? 0.32 : 0.14;
    const beamLen = v.type === 'pulsar_bike' ? 18 : 24;
    const grad = ctx.createLinearGradient(L / 2, 0, L / 2 + beamLen, 0);
    grad.addColorStop(0, `rgba(254, 249, 195, ${beamAlpha})`);
    grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(L * 0.45, -W * 0.36);
    ctx.lineTo(L * 0.45 + beamLen, -W * 2.1);
    ctx.lineTo(L * 0.45 + beamLen, W * 2.1);
    ctx.lineTo(L * 0.45, W * 0.36);
    ctx.closePath();
    ctx.fill();
  }

  // Nitro flames
  if (v.nitroActive) {
    const flicker = 0.75 + Math.random() * 0.65;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -W * 0.24);
    ctx.lineTo(-L / 2 - 2.2 * flicker, -W * 0.12);
    ctx.lineTo(-L / 2, 0);
    ctx.moveTo(-L / 2, 0);
    ctx.lineTo(-L / 2 - 2.2 * flicker, W * 0.12);
    ctx.lineTo(-L / 2, W * 0.24);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-L / 2 - 0.8 * flicker, -W * 0.18, 0.8 * flicker, W * 0.36);
  }

  if (v.type === 'pulsar_bike') {
    _drawBike(ctx, v, L, W);
  } else if (v.type === 'auto_rickshaw') {
    _drawAutoRickshaw(ctx, v, L, W);
  } else if (v.type === 'campus_cart') {
    _drawGolfCart(ctx, v, L, W);
  } else if (v.type === 'campus_bus') {
    _drawCampusBus(ctx, v, L, W);
  } else {
    _drawCarOrSuv(ctx, v, L, W, nowMs);
  }

  ctx.restore();
}

function _drawCarOrSuv(ctx, v, L, W, nowMs) {
  // Tires
  ctx.fillStyle = '#0f172a';
  const wx = L * 0.28;
  const wy = W * 0.48;
  ctx.fillRect(wx - 0.42, -wy - 0.08, 0.84, 0.22);
  ctx.fillRect(wx - 0.42, wy - 0.14, 0.84, 0.22);
  ctx.fillRect(-wx - 0.42, -wy - 0.08, 0.84, 0.22);
  ctx.fillRect(-wx - 0.42, wy - 0.14, 0.84, 0.22);

  // Chassis
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 0.42);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.lineWidth = 0.12;
  ctx.stroke();

  // Security patrol white doors/hood stripe or GT racing stripe
  if (v.type === 'security_suv') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-L * 0.14, -W * 0.46, L * 0.34, W * 0.92);
  } else if (v.type === 'gt_supercar') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(-L * 0.48, -W * 0.14, L * 0.96, W * 0.28);
    // Rear carbon spoiler
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-L * 0.5, -W * 0.46, 0.42, W * 0.92);
  }

  // Cabin glass & roof
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-L * 0.24, -W * 0.38, L * 0.54, W * 0.76, 0.26);
  ctx.fill();

  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(-L * 0.18, -W * 0.31, L * 0.32, W * 0.62, 0.18);
  ctx.fill();

  // Security Roof Lightbar
  if (v.type === 'security_suv') {
    const strobe = Math.floor(nowMs / 130) % 2 === 0;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-0.22, -W * 0.34, 0.44, W * 0.68);
    if (v.sirenOn || v.isSecurity) {
      ctx.fillStyle = strobe ? '#ef4444' : '#3b82f6';
      ctx.fillRect(-0.18, -W * 0.32, 0.36, W * 0.31);
      ctx.fillStyle = strobe ? '#3b82f6' : '#ef4444';
      ctx.fillRect(-0.18, 0.01, 0.36, W * 0.31);
      if (v.sirenOn) {
        ctx.fillStyle = strobe ? 'rgba(239, 68, 68, 0.22)' : 'rgba(59, 130, 246, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Headlights & Brake lights
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(L * 0.45, -W * 0.38, 0.2, W * 0.22);
  ctx.fillRect(L * 0.45, W * 0.16, 0.2, W * 0.22);

  ctx.fillStyle = v.braking ? '#ff2a2a' : '#991b1b';
  ctx.fillRect(-L * 0.49, -W * 0.38, 0.18, W * 0.22);
  ctx.fillRect(-L * 0.49, W * 0.16, 0.18, W * 0.22);
}

function _drawAutoRickshaw(ctx, v, L, W) {
  // Iconic green lower body + bright yellow canopy!
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.lineTo(L * 0.15, -W * 0.46);
  ctx.lineTo(-L * 0.48, -W * 0.46);
  ctx.lineTo(-L * 0.48, W * 0.46);
  ctx.lineTo(L * 0.15, W * 0.46);
  ctx.closePath();
  ctx.fill();

  // Yellow canvas canopy
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(-L * 0.44, -W * 0.42, L * 0.72, W * 0.84, 0.24);
  ctx.fill();
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = 0.1;
  ctx.stroke();

  // Front windshield & single headlight
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(L * 0.22, -W * 0.28, 0.22, W * 0.56);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(L * 0.48, 0, 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function _drawGolfCart(ctx, v, L, W) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-L * 0.35, -W * 0.45, L * 0.7, W * 0.9);
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(-L * 0.46, -W * 0.44, L * 0.92, W * 0.88, 0.25);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 0.12;
  ctx.stroke();
  // Canopy ribs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
  ctx.fillRect(-L * 0.25, -W * 0.34, L * 0.5, W * 0.68);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(L * 0.43, -W * 0.3, 0.15, 0.2);
  ctx.fillRect(L * 0.43, W * 0.1, 0.15, 0.2);
}

function _drawBike(ctx, v, L, W) {
  // Wheels
  ctx.fillStyle = '#09090b';
  ctx.fillRect(L * 0.24, -0.14, 0.62, 0.28);
  ctx.fillRect(-L * 0.44, -0.14, 0.62, 0.28);
  // Frame
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(-L * 0.34, -0.24, L * 0.68, 0.48, 0.2);
  ctx.fill();
  // Handlebars
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.moveTo(L * 0.22, -W * 0.48);
  ctx.lineTo(L * 0.22, W * 0.48);
  ctx.stroke();
  // Rider & Helmet if occupied
  if (v.driver) {
    ctx.fillStyle = v.driver === 'player' ? '#f59e0b' : '#475569';
    ctx.beginPath();
    ctx.arc(-0.08, 0, 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0.02, 0, 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(L * 0.44, -0.11, 0.14, 0.22);
}

function _drawCampusBus(ctx, v, L, W) {
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 0.38);
  ctx.fill();
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 0.15;
  ctx.stroke();
  // White roof strip & AC units
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(-L * 0.42, -W * 0.38, L * 0.84, W * 0.76);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-L * 0.22, -W * 0.24, 1.3, W * 0.48);
  ctx.fillRect(L * 0.08, -W * 0.24, 1.3, W * 0.48);
  // Windshield
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(L * 0.42, -W * 0.42, 0.38, W * 0.84);
  // Headlights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(L * 0.47, -W * 0.4, 0.2, 0.35);
  ctx.fillRect(L * 0.47, W * 0.05, 0.2, 0.35);
  ctx.fillStyle = v.braking ? '#ff2a2a' : '#7f1d1d';
  ctx.fillRect(-L * 0.5, -W * 0.4, 0.18, 0.35);
  ctx.fillRect(-L * 0.5, W * 0.05, 0.18, 0.35);
}
