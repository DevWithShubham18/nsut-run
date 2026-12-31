import { LANDMARKS } from '../map/nsutWorld.js';
import { distanceMeters, latLngToMeters } from '../map/geoMath.js';

function getLm(id) {
  return LANDMARKS.find((l) => l.id === id) || LANDMARKS[0];
}

export const MISSIONS = [
  {
    id: 'proxy_dash',
    title: '8:55 AM Proxy Dash',
    subtitle: 'Race from Ramanujan Hostel to APJ Complex before attendance locks!',
    startLandmark: 'boys_hostels',
    reward: 1500,
    timeLimit: 48,
    wantedStars: 0,
    checkpoints: [
      { ...latLngToMeters(28.6118, 77.0365), label: 'Student Centre Corner' },
      { ...latLngToMeters(28.61170, 77.03744), label: 'APJ Complex Plaza' },
    ],
  },
  {
    id: 'nescafe_maggi',
    title: 'Nescafe Express Delivery',
    subtitle: 'Deliver hot Maggi & iced tea to the NSUT Cricket Field!',
    startLandmark: 'nescafe',
    reward: 2000,
    timeLimit: 55,
    wantedStars: 1,
    checkpoints: [
      { ...latLngToMeters(28.61018, 77.03758), label: 'Central Fountain' },
      { ...latLngToMeters(28.61068, 77.03912), label: 'East Parking Gate' },
      { ...latLngToMeters(28.6104, 77.0410), label: 'Cricket Pitch Drop' },
    ],
  },
  {
    id: 'moksha_vip',
    title: 'Moksha Fest Headliner Run',
    subtitle: 'Escort the VIP artist from Main Gate Plaza to Moksha Ground. Shake Security!',
    startLandmark: 'main_gate',
    startPos: latLngToMeters(28.60958, 77.03595),
    reward: 3500,
    timeLimit: 68,
    wantedStars: 2,
    checkpoints: [
      { ...latLngToMeters(28.60985, 77.03675), label: 'Admin Block Plaza' },
      { ...latLngToMeters(28.61105, 77.03705), label: 'Moksha Main Stage' },
    ],
  },
  {
    id: 'track_time_trial',
    title: '400m Track Lap Record',
    subtitle: 'Complete a flying lap around the NSUT 400m Synthetic Track!',
    startLandmark: 'running_track',
    reward: 2500,
    timeLimit: 36,
    wantedStars: 0,
    checkpoints: [
      { ...latLngToMeters(28.60935, 77.04095), label: 'Track North Bend' },
      { ...latLngToMeters(28.60872, 77.04162), label: 'Track East Straight' },
      { ...latLngToMeters(28.60805, 77.04125), label: 'Track South Bend' },
      { ...latLngToMeters(28.60875, 77.04065), label: 'Track Finish Line' },
    ],
  },
  {
    id: 'fountain_drift',
    title: 'Fountain Drift King',
    subtitle: 'Score 1,200 Drift Points around Central Fountain & Campus Plaza!',
    startLandmark: 'central_fountain',
    reward: 2800,
    timeLimit: 50,
    wantedStars: 0,
    driftGoal: 1200,
    checkpoints: [],
  },
];

export class WantedSystem {
  constructor() {
    this.heat = 0; // 0..5
    this.stars = 0;
    this.cooldown = 0;
    this.spawnTimer = 0;
    this.bustedProgress = 0;
  }

  addHeat(amount, reason = '') {
    const prevStars = this.stars;
    this.heat = Math.min(5, this.heat + amount);
    this.stars = Math.min(5, Math.floor(this.heat + 0.35));
    this.cooldown = 14;
    return { gainedStar: this.stars > prevStars, stars: this.stars, reason };
  }

  clear() {
    this.heat = 0;
    this.stars = 0;
    this.cooldown = 0;
    this.bustedProgress = 0;
  }

  update(dt, player, entities, hooks) {
    if (this.stars <= 0) {
      this.bustedProgress = 0;
      if (this.heat > 0) this.heat = Math.max(0, this.heat - dt * 0.25);
      return;
    }

    // Check if any security patrol sees/is near player
    let securityClose = false;
    for (const v of entities.vehicles) {
      if (!v.isSecurity) continue;
      if (distanceMeters(player.x, player.y, v.x, v.y) < 70) {
        securityClose = true;
        break;
      }
    }

    if (!securityClose) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.clear();
        entities.clearSecurityPatrols();
        hooks.onEscaped?.();
        return;
      }
    } else {
      this.cooldown = Math.min(14, this.cooldown + dt * 0.4);
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(3.5, 9 - this.stars * 1.1);
      entities.spawnSecurityPatrol(player.x, player.y);
    }
  }
}

export class MissionManager {
  constructor() {
    this.active = null; // { mission, cpIdx, timer, driftAccum }
    this.completedIds = new Set(JSON.parse(localStorage.getItem('nsut_run_completed') || '[]'));
    this.cooldown = 0;
  }

  getMarkers() {
    if (this.active) return [];
    return MISSIONS.map((m) => {
      const lm = m.startPos || getLm(m.startLandmark);
      return {
        mission: m,
        x: lm.x,
        y: lm.y,
        completed: this.completedIds.has(m.id),
      };
    });
  }

  startMission(mission, wantedSystem, hooks) {
    this.active = {
      mission,
      cpIdx: 0,
      timer: mission.timeLimit,
      driftAccum: 0,
    };
    if (mission.wantedStars > 0) {
      wantedSystem.addHeat(mission.wantedStars, mission.title);
    }
    hooks.onStart?.(mission);
  }

  cancelMission(hooks) {
    if (!this.active) return;
    const m = this.active.mission;
    this.active = null;
    this.cooldown = 4;
    hooks.onFail?.(m, 'MISSION ABORTED');
  }

  addDriftPoints(pts) {
    if (this.active && this.active.mission.driftGoal) {
      this.active.driftAccum += pts;
    }
  }

  update(dt, player, wantedSystem, hooks) {
    if (this.cooldown > 0) this.cooldown -= dt;

    if (!this.active) {
      if (this.cooldown <= 0) {
        // Check proximity to start ring
        for (const m of MISSIONS) {
          const lm = m.startPos || getLm(m.startLandmark);
          if (distanceMeters(player.x, player.y, lm.x, lm.y) < 5.2) {
            this.startMission(m, wantedSystem, hooks);
            break;
          }
        }
      }
      return;
    }

    const st = this.active;
    st.timer -= dt;
    if (st.timer <= 0) {
      const m = st.mission;
      this.active = null;
      this.cooldown = 4;
      hooks.onFail?.(m, 'TIME EXPIRED');
      return;
    }

    // Drift goal mission
    if (st.mission.driftGoal) {
      if (st.driftAccum >= st.mission.driftGoal) {
        this._finishSuccess(hooks);
      }
      return;
    }

    // Checkpoint race mission
    const cp = st.mission.checkpoints[st.cpIdx];
    if (cp && distanceMeters(player.x, player.y, cp.x, cp.y) < 9.5) {
      st.cpIdx++;
      if (st.cpIdx >= st.mission.checkpoints.length) {
        this._finishSuccess(hooks);
      } else {
        hooks.onCheckpoint?.(st.mission, st.mission.checkpoints[st.cpIdx]);
      }
    }
  }

  _finishSuccess(hooks) {
    const m = this.active.mission;
    const bonus = Math.round(this.active.timer * 25);
    const total = m.reward + bonus;
    this.completedIds.add(m.id);
    localStorage.setItem('nsut_run_completed', JSON.stringify([...this.completedIds]));
    this.active = null;
    this.cooldown = 5;
    hooks.onComplete?.(m, total, bonus);
  }

  getActiveTarget() {
    if (!this.active) return null;
    if (this.active.mission.driftGoal) {
      const lm = getLm(this.active.mission.startLandmark);
      return { x: lm.x, y: lm.y, label: `DRIFT ${Math.floor(this.active.driftAccum)}/${this.active.mission.driftGoal}` };
    }
    return this.active.mission.checkpoints[this.active.cpIdx] || null;
  }

  renderWorldMarkers(ctx, nowMs) {
    const pulse = 1 + Math.sin(nowMs * 0.005) * 0.12;

    if (!this.active) {
      for (const mk of this.getMarkers()) {
        ctx.save();
        ctx.translate(mk.x, mk.y);
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = mk.completed ? 'rgba(74, 222, 128, 0.18)' : 'rgba(250, 204, 21, 0.24)';
        ctx.fill();
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = mk.completed ? '#4ade80' : '#facc15';
        ctx.stroke();

        ctx.font = '800 3px "Bebas Neue", "Rajdhani", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = mk.completed ? '#86efac' : '#fef08a';
        ctx.fillText('M', 0, 1);

        ctx.font = '700 2.6px "Rajdhani", sans-serif';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(mk.mission.title.toUpperCase(), 0, -5.8);
        ctx.restore();
      }
      return;
    }

    const cp = this.getActiveTarget();
    if (cp) {
      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = '#fde047';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.fill();
      ctx.restore();
    }
  }
}
