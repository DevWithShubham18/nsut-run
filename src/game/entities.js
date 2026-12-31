import {
  LANDMARKS,
  ROAD_GRAPH,
  WORLD_BOUNDS_METERS,
  getSurfaceAt,
} from '../map/nsutWorld.js';
import { clamp, distanceMeters, latLngToMeters, normalizeAngle } from '../map/geoMath.js';
import { createVehicle, resolveBuildingCollisions, stepVehiclePhysics } from './vehicles.js';

export class WorldEntities {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.vehicles = [];
    this.peds = [];
    this.particles = [];
    this.skids = [];
    this.pickups = [];
    this.floatingTexts = [];

    this.maxSkids = 700;
    this.maxParticles = 240;
  }

  spawnInitialWorld() {
    this.vehicles = [];
    this.peds = [];
    this.particles = [];
    this.skids = [];
    this.pickups = [];

    // 1. Curated parked NSUT vehicles at real campus spots
    const parkedSpecs = [
      { type: 'gt_supercar', lat: 28.61018, lng: 77.03745, angle: 0.2, color: '#f59e0b' }, // Central Fountain VIP
      { type: 'campus_cart', lat: 28.60978, lng: 77.03665, angle: -0.25, color: '#f8fafc' }, // Admin Block
      { type: 'auto_rickshaw', lat: 28.60908, lng: 77.03468, angle: -1.35 }, // Main Gate Auto Stand
      { type: 'auto_rickshaw', lat: 28.60932, lng: 77.03456, angle: -1.35 },
      { type: 'pulsar_bike', lat: 28.61200, lng: 77.03540, angle: 0.05, color: '#ef4444' }, // Hostel 2-Wheeler Parking
      { type: 'pulsar_bike', lat: 28.61204, lng: 77.03552, angle: 0.05, color: '#2563eb' },
      { type: 'city_sedan', lat: 28.61170, lng: 77.03744, angle: 0.0, color: '#38bdf8' }, // APJ Complex
      { type: 'city_sedan', lat: 28.61068, lng: 77.03912, angle: 1.57, color: '#e2e8f0' }, // East Parking
      { type: 'security_suv', lat: 28.60862, lng: 77.03568, angle: 0.25 }, // Main Gate Security
      { type: 'campus_cart', lat: 28.60918, lng: 77.04025, angle: 1.57, color: '#fde047' }, // Sports Complex
      { type: 'gt_supercar', lat: 28.61112, lng: 77.03685, angle: 0.5, color: '#dc2626' }, // Moksha Ground
    ];

    for (const p of parkedSpecs) {
      const m = latLngToMeters(p.lat, p.lng);
      this.vehicles.push(createVehicle(p.type, m.x, m.y, p.angle, { color: p.color }));
    }

    // 2. Ambient moving traffic along real road graph
    const trafficPool = [
      'city_sedan',
      'auto_rickshaw',
      'pulsar_bike',
      'city_sedan',
      'auto_rickshaw',
      'campus_cart',
      'campus_bus',
    ];

    for (let i = 0; i < 14; i++) {
      const nodeIdx = Math.floor(Math.random() * ROAD_GRAPH.length);
      const node = ROAD_GRAPH[nodeIdx];
      if (!node || node.neighbors.length === 0) continue;

      const nextIdx = node.neighbors[Math.floor(Math.random() * node.neighbors.length)];
      const nextNode = ROAD_GRAPH[nextIdx];
      const t = Math.random();
      const x = node.x + (nextNode.x - node.x) * t;
      const y = node.y + (nextNode.y - node.y) * t;
      const angle = Math.atan2(nextNode.y - node.y, nextNode.x - node.x);

      // Keep buses on main outer/spine roads
      let type = trafficPool[i % trafficPool.length];
      if (type === 'campus_bus' && node.isCampus) type = 'campus_cart';
      if (type === 'campus_cart' && !node.isCampus) type = 'auto_rickshaw';

      const v = createVehicle(type, x, y, angle, {
        isTraffic: true,
        driver: 'npc',
        aiNodeIdx: nextIdx,
      });
      v.aiPrevNodeIdx = nodeIdx;
      this.vehicles.push(v);
    }

    // 3. Ambient campus pedestrians (students around Nescafe, SC, APJ, Library, Hostels)
    const pedSpots = ['nescafe', 'student_centre', 'apj_complex', 'central_fountain', 'boys_hostels', 'admin_block'];
    for (let i = 0; i < 28; i++) {
      const lmId = pedSpots[i % pedSpots.length];
      const lm = LANDMARKS.find((l) => l.id === lmId) || LANDMARKS[0];
      const ang = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 24;
      const shirtColors = ['#f97316', '#38bdf8', '#f43f5e', '#a3e635', '#facc15', '#e2e8f0'];
      this.peds.push({
        x: lm.x + Math.cos(ang) * dist,
        y: lm.y + Math.sin(ang) * dist,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 0.9,
        color: shirtColors[i % shirtColors.length],
        panicTimer: 0,
        walkTimer: Math.random() * 4,
      });
    }

    // 4. Campus Pickups (Workshop Wanted-Clearance Bay, Repair Wrenches, Cash Drops)
    const lib = LANDMARKS.find((l) => l.id === 'central_library');
    if (lib) {
      this.pickups.push({
        id: 'clear_wanted_workshop',
        kind: 'clear_wanted',
        label: 'WORKSHOP CLEARANCE',
        x: lib.x + 8,
        y: lib.y - 6,
        cooldown: 0,
      });
    }

    const spots = [
      { kind: 'repair', lm: 'main_gate', dx: 12, dy: 5 },
      { kind: 'repair', lm: 'boys_hostels', dx: -8, dy: 4 },
      { kind: 'nitro', lm: 'running_track', dx: 14, dy: 0 },
      { kind: 'nitro', lm: 'moksha_ground', dx: -10, dy: 8 },
      { kind: 'cash', lm: 'central_fountain', dx: 12, dy: -6 },
      { kind: 'cash', lm: 'cricket_field', dx: 8, dy: 12 },
      { kind: 'cash', lm: 'apj_complex', dx: -14, dy: 4 },
      { kind: 'cash', lm: 'girls_hostels', dx: 10, dy: -5 },
    ];
    for (const s of spots) {
      const lm = LANDMARKS.find((l) => l.id === s.lm);
      if (!lm) continue;
      this.pickups.push({
        id: `${s.kind}_${s.lm}`,
        kind: s.kind,
        x: lm.x + s.dx,
        y: lm.y + s.dy,
        cooldown: 0,
      });
    }
  }

  addSkid(v, surface) {
    if (v.type === 'campus_cart') return;
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    const rearX = v.x - cos * v.spec.length * 0.32;
    const rearY = v.y - sin * v.spec.length * 0.32;
    const trackHalf = v.type === 'pulsar_bike' ? 0 : v.spec.width * 0.34;
    const color =
      surface.type === 'dirt' || surface.type === 'grass'
        ? 'rgba(101, 78, 52, 0.42)'
        : 'rgba(15, 23, 42, 0.45)';

    if (trackHalf === 0) {
      this.skids.push({ x: rearX, y: rearY, r: 0.25, color, life: 1 });
    } else {
      this.skids.push({
        x: rearX - sin * trackHalf,
        y: rearY + cos * trackHalf,
        r: 0.24,
        color,
        life: 1,
      });
      this.skids.push({
        x: rearX + sin * trackHalf,
        y: rearY - cos * trackHalf,
        r: 0.24,
        color,
        life: 1,
      });
    }

    if (this.skids.length > this.maxSkids) {
      this.skids.splice(0, this.skids.length - this.maxSkids);
    }

    if (Math.random() < 0.65) {
      this.addParticle(
        rearX + (Math.random() - 0.5) * 0.8,
        rearY + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        surface.type === 'dirt' ? 'rgba(217, 178, 120, 0.55)' : 'rgba(226, 232, 240, 0.45)',
        0.7 + Math.random() * 1.1,
        0.45
      );
    }
  }

  addParticle(x, y, vx, vy, color, radius, life) {
    this.particles.push({ x, y, vx, vy, color, radius, life, maxLife: life });
    if (this.particles.length > this.maxParticles) {
      this.particles.shift();
    }
  }

  addFloatingText(x, y, text, color = '#fde047') {
    this.floatingTexts.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
  }

  spawnSecurityPatrol(playerX, playerY) {
    // Limit active patrol SUVs
    const activeSec = this.vehicles.filter((v) => v.isSecurity).length;
    if (activeSec >= 4) return;

    // Pick a road node 90m..180m away from player
    let chosen = null;
    for (const node of ROAD_GRAPH) {
      const d = distanceMeters(playerX, playerY, node.x, node.y);
      if (d > 85 && d < 185) {
        chosen = node;
        break;
      }
    }
    if (!chosen) return;
    const angle = Math.atan2(playerY - chosen.y, playerX - chosen.x);
    const suv = createVehicle('security_suv', chosen.x, chosen.y, angle, {
      isSecurity: true,
      sirenOn: true,
      driver: 'security',
      aiNodeIdx: chosen.id,
    });
    this.vehicles.push(suv);
  }

  clearSecurityPatrols() {
    this.vehicles = this.vehicles.filter((v) => !v.isSecurity || v.driver === 'player');
  }

  update(dt, player, wantedSystem, hooks) {
    // 1. Update particles, skids, floating texts, pickups
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt * 0.08;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius += dt * 1.4;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.y -= dt * 6;
      f.life -= dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (const pk of this.pickups) {
      if (pk.cooldown > 0) pk.cooldown -= dt;
      if (pk.cooldown <= 0 && distanceMeters(player.x, player.y, pk.x, pk.y) < 4.2) {
        if (pk.kind === 'clear_wanted' && wantedSystem.stars > 0) {
          wantedSystem.clear();
          this.clearSecurityPatrols();
          pk.cooldown = 18;
          this.sound.playPickup('mission');
          this.addFloatingText(pk.x, pk.y - 3, 'SECURITY CLEARED!', '#38bdf8');
          hooks.onToast?.('Workshop Pass Used — Security Alert Cleared!');
        } else if (pk.kind === 'repair') {
          if (player.vehicle && player.vehicle.hp < player.vehicle.maxHp) {
            player.vehicle.hp = player.vehicle.maxHp;
            pk.cooldown = 16;
            this.sound.playPickup('cash');
            this.addFloatingText(pk.x, pk.y - 3, 'VEHICLE REPAIRED', '#4ade80');
          } else if (player.hp < 100) {
            player.hp = 100;
            pk.cooldown = 16;
            this.sound.playPickup('cash');
            this.addFloatingText(pk.x, pk.y - 3, '+HEALTH', '#4ade80');
          }
        } else if (pk.kind === 'nitro' && player.vehicle) {
          player.vehicle.nitro = 100;
          pk.cooldown = 12;
          this.sound.playPickup('cash');
          this.addFloatingText(pk.x, pk.y - 3, 'FULL NITRO!', '#38bdf8');
        } else if (pk.kind === 'cash') {
          pk.cooldown = 25;
          this.sound.playPickup('cash');
          hooks.onCash?.(500);
          this.addFloatingText(pk.x, pk.y - 3, '+₹500', '#fde047');
        }
      }
    }

    // 2. Step AI Vehicles (Traffic + Security Pursuit)
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === player.vehicle) continue;

      let aiInput = { throttle: 0, steer: 0, handbrake: false, nitro: false };

      if (v.isSecurity && wantedSystem.stars > 0) {
        // Security Pursuit AI
        const dx = player.x - v.x;
        const dy = player.y - v.y;
        const dist = Math.hypot(dx, dy);
        const targetAngle = Math.atan2(dy, dx);
        const diff = normalizeAngle(targetAngle - v.angle);
        aiInput.steer = clamp(diff * 2.1, -1, 1);
        aiInput.throttle = dist > 9 ? 0.95 : 0.45;
        v.sirenOn = true;

        // If player is on foot & security SUV rams/corners closely -> Busted pressure
        if (!player.vehicle && dist < 4.5 && hooks.onSecurityPressure) {
          hooks.onSecurityPressure(dt);
        }
      } else if (v.isTraffic && v.driver === 'npc' && v.aiNodeIdx !== null) {
        const targetNode = ROAD_GRAPH[v.aiNodeIdx];
        if (targetNode) {
          const dx = targetNode.x - v.x;
          const dy = targetNode.y - v.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 9) {
            const choices = targetNode.neighbors.filter((n) => n !== v.aiPrevNodeIdx);
            const nextPool = choices.length > 0 ? choices : targetNode.neighbors;
            if (nextPool.length > 0) {
              v.aiPrevNodeIdx = v.aiNodeIdx;
              v.aiNodeIdx = nextPool[Math.floor(Math.random() * nextPool.length)];
            }
          }

          const targetAngle = Math.atan2(dy, dx);
          const diff = normalizeAngle(targetAngle - v.angle);
          aiInput.steer = clamp(diff * 2.2, -1, 1);

          // Slow down if another vehicle is directly ahead
          let blocked = false;
          for (let j = 0; j < this.vehicles.length; j++) {
            if (i === j) continue;
            const other = this.vehicles[j];
            const odx = other.x - v.x;
            const ody = other.y - v.y;
            const odist = Math.hypot(odx, ody);
            if (odist < 14) {
              const fwdDot = (odx * Math.cos(v.angle) + ody * Math.sin(v.angle)) / Math.max(0.1, odist);
              if (fwdDot > 0.78) {
                blocked = true;
                break;
              }
            }
          }
          aiInput.throttle = blocked ? -0.2 : Math.abs(diff) > 0.7 ? 0.45 : 0.72;
        }
      }

      stepVehiclePhysics(v, aiInput, dt, {
        onSkid: (veh, surf) => this.addSkid(veh, surf),
      });
    }

    // 3. Vehicle-to-Vehicle Collisions
    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const b = this.vehicles[j];
        if (Math.abs(a.z - b.z) > 2.2) continue;
        const ra = a.spec.width * 0.68;
        const rb = b.spec.width * 0.68;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = ra + rb;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          const totalMass = a.spec.mass + b.spec.mass;
          a.x -= nx * overlap * (b.spec.mass / totalMass);
          a.y -= ny * overlap * (b.spec.mass / totalMass);
          b.x += nx * overlap * (a.spec.mass / totalMass);
          b.y += ny * overlap * (a.spec.mass / totalMass);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 0.55;
            const jImpulse = (-(1 + restitution) * velAlongNormal) / (1 / a.spec.mass + 1 / b.spec.mass);
            const ix = jImpulse * nx;
            const iy = jImpulse * ny;
            a.vx -= ix / a.spec.mass;
            a.vy -= iy / a.spec.mass;
            b.vx += ix / b.spec.mass;
            b.vy += iy / b.spec.mass;

            const impact = -velAlongNormal;
            if (impact > 5.5) {
              if (a === player.vehicle || b === player.vehicle) {
                this.sound.playImpact(clamp(impact / 28, 0.2, 1));
                hooks.onPlayerImpact?.(impact, a === player.vehicle ? b : a);
              }
              // Sparks
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              for (let k = 0; k < 5; k++) {
                this.addParticle(
                  mx,
                  my,
                  (Math.random() - 0.5) * 14,
                  (Math.random() - 0.5) * 14,
                  '#fde047',
                  0.35,
                  0.28
                );
              }
            }
          }
        }
      }
    }

    // 4. Update Pedestrians (walk + scatter from speeding vehicles / player horn)
    for (const p of this.peds) {
      p.walkTimer -= dt;
      if (p.panicTimer > 0) p.panicTimer -= dt;
      if (p.hitCooldown > 0) p.hitCooldown -= dt;

      // Dodge player vehicle if close
      const pv = player.vehicle;
      if (pv) {
        const d = distanceMeters(p.x, p.y, pv.x, pv.y);
        const speed = Math.hypot(pv.vx, pv.vy);
        if (d < 10 && speed > 4) {
          p.angle = Math.atan2(p.y - pv.y, p.x - pv.x);
          p.panicTimer = 1.8;
        }
        if (d < pv.spec.width * 0.72 && speed > 6 && pv.z < 1 && !(p.hitCooldown > 0)) {
          p.hitCooldown = 2.5;
          p.x += Math.cos(p.angle) * 3.0;
          p.y += Math.sin(p.angle) * 3.0;
          wantedSystem.addHeat(0.45, 'Reckless driving near students!');
          this.addFloatingText(p.x, p.y - 2, 'WATCH IT!', '#f87171');
        }
      }

      if (p.walkTimer <= 0 && p.panicTimer <= 0) {
        p.angle += (Math.random() - 0.5) * 1.9;
        p.walkTimer = 1.5 + Math.random() * 3.5;
      }

      const spd = p.panicTimer > 0 ? p.speed * 2.6 : p.speed;
      p.vx = Math.cos(p.angle) * spd;
      p.vy = Math.sin(p.angle) * spd;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.x = clamp(p.x, WORLD_BOUNDS_METERS.minX + 10, WORLD_BOUNDS_METERS.maxX - 10);
      p.y = clamp(p.y, WORLD_BOUNDS_METERS.minY + 10, WORLD_BOUNDS_METERS.maxY - 10);
      resolveBuildingCollisions(p);
    }
  }

  scatterNear(x, y, radius = 22) {
    for (const p of this.peds) {
      if (distanceMeters(x, y, p.x, p.y) < radius) {
        p.angle = Math.atan2(p.y - y, p.x - x);
        p.panicTimer = 2.0;
      }
    }
  }

  renderSkidsAndPickups(ctx, nowMs) {
    // Skidmarks
    for (const s of this.skids) {
      ctx.globalAlpha = Math.max(0, s.life * 0.85);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pickups
    const pulse = 1 + Math.sin(nowMs * 0.006) * 0.14;
    for (const pk of this.pickups) {
      if (pk.cooldown > 0) continue;
      ctx.save();
      ctx.translate(pk.x, pk.y);
      ctx.scale(pulse, pulse);

      let bg = '#eab308';
      let sym = '₹';
      if (pk.kind === 'repair') {
        bg = '#22c55e';
        sym = '+';
      } else if (pk.kind === 'nitro') {
        bg = '#06b6d4';
        sym = '⚡';
      } else if (pk.kind === 'clear_wanted') {
        bg = '#3b82f6';
        sym = '★';
      }

      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.25;
      ctx.stroke();

      ctx.fillStyle = '#090d16';
      ctx.font = '800 1.7px "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sym, 0, 0.1);
      ctx.restore();
    }
  }

  renderPedsAndParticles(ctx) {
    // Pedestrians
    for (const p of this.peds) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(0.25, 0.3, 0.52, 0, Math.PI * 2);
      ctx.fill();
      // Shoulders
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.34, 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = '#d9a074';
      ctx.beginPath();
      ctx.arc(0.08, 0, 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating world texts
    for (const f of this.floatingTexts) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.font = '800 3.2px "Bebas Neue", "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(f.text, f.x + 0.25, f.y + 0.25);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }
}
