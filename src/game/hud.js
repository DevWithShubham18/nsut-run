import { BUILDINGS, LANDMARKS, OSM_PATHS, OSM_PITCHES, OSM_ROADS, ROADS, STREET_VIEW_NODES } from '../map/nsutWorld.js';
import { clamp, distanceMeters } from '../map/geoMath.js';

export class HudManager {
  constructor() {
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.fullMapCanvas = document.getElementById('full-map-canvas');
    this.fullMapCtx = this.fullMapCanvas.getContext('2d');

    this.rotateRadar = true;
    this.gpsTarget = null; // { x, y, name }
    this.toastTimer = 0;

    this.el = {
      cash: document.getElementById('hud-cash'),
      healthFill: document.getElementById('hud-health-fill'),
      nitroFill: document.getElementById('hud-nitro-fill'),
      wantedStars: document.getElementById('hud-wanted-stars'),
      speedVal: document.getElementById('hud-speed-val'),
      vehicleName: document.getElementById('hud-vehicle-name'),
      surfaceTag: document.getElementById('hud-surface-tag'),
      streetBanner: document.getElementById('hud-street-banner'),
      missionBox: document.getElementById('hud-mission-box'),
      missionTitle: document.getElementById('hud-mission-title'),
      missionDesc: document.getElementById('hud-mission-desc'),
      missionTimer: document.getElementById('hud-mission-timer'),
      toast: document.getElementById('hud-toast'),
      mapLayerBadge: document.getElementById('hud-map-layer'),
      todBadge: document.getElementById('hud-tod-badge'),
      stuntBanner: document.getElementById('hud-stunt-banner'),
      actionPrompt: document.getElementById('hud-action-prompt'),
      lapBanner: document.getElementById('hud-lap-banner'),
    };
  }

  setGpsTarget(target) {
    this.gpsTarget = target;
  }

  showToast(msg, duration = 3.2) {
    if (!this.el.toast) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('visible');
    this.toastTimer = duration;
  }

  showStuntBanner(msg) {
    if (!this.el.stuntBanner) return;
    this.el.stuntBanner.textContent = msg;
    this.el.stuntBanner.classList.remove('pop');
    void this.el.stuntBanner.offsetWidth;
    this.el.stuntBanner.classList.add('pop');
  }

  update(dt, state) {
    const {
      player,
      cash,
      wantedSystem,
      missionManager,
      surfaceLabel,
      mapTypeLabel,
      timeOfDay,
      nearbyVehicle,
      trackLapTime,
      bestTrackLap,
    } = state;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.el.toast?.classList.remove('visible');
      }
    }

    if (this.el.cash) {
      this.el.cash.textContent = `₹${cash.toLocaleString('en-IN')}`;
    }

    const hpPct = player.vehicle
      ? clamp((player.vehicle.hp / player.vehicle.maxHp) * 100, 0, 100)
      : clamp(player.hp, 0, 100);
    if (this.el.healthFill) {
      this.el.healthFill.style.width = `${hpPct}%`;
      this.el.healthFill.style.background =
        hpPct < 30 ? '#ef4444' : player.vehicle ? '#22c55e' : '#38bdf8';
    }

    const nitroPct = player.vehicle ? clamp(player.vehicle.nitro, 0, 100) : clamp(player.stamina, 0, 100);
    if (this.el.nitroFill) {
      this.el.nitroFill.style.width = `${nitroPct}%`;
    }

    if (this.el.wantedStars) {
      const stars = wantedSystem.stars;
      const flash = Math.floor(performance.now() / 220) % 2 === 0;
      let html = '';
      for (let i = 1; i <= 5; i++) {
        const active = i <= stars;
        const cls = active ? (flash ? 'star active flash-a' : 'star active flash-b') : 'star';
        html += `<span class="${cls}">★</span>`;
      }
      this.el.wantedStars.innerHTML = html;
    }

    if (this.el.speedVal) {
      const spd = player.vehicle
        ? Math.round(Math.hypot(player.vehicle.vx, player.vehicle.vy) * 3.6)
        : Math.round(Math.hypot(player.vx, player.vy) * 3.6);
      this.el.speedVal.textContent = `${spd}`;
    }

    if (this.el.vehicleName) {
      this.el.vehicleName.textContent = player.vehicle
        ? `${player.vehicle.spec.name}`
        : 'ON FOOT • NSUT STUDENT';
    }

    if (this.el.surfaceTag) {
      this.el.surfaceTag.textContent = surfaceLabel.toUpperCase();
    }

    if (this.el.streetBanner) {
      this.el.streetBanner.textContent = surfaceLabel.toUpperCase();
    }

    if (this.el.mapLayerBadge) {
      this.el.mapLayerBadge.textContent = mapTypeLabel;
    }

    if (this.el.todBadge) {
      this.el.todBadge.textContent = timeOfDay.toUpperCase();
    }

    if (this.el.actionPrompt) {
      if (!player.vehicle && nearbyVehicle) {
        this.el.actionPrompt.textContent = `[F] ENTER ${nearbyVehicle.spec.name.toUpperCase()}`;
        this.el.actionPrompt.classList.add('visible');
      } else if (player.vehicle && Math.hypot(player.vehicle.vx, player.vehicle.vy) < 4) {
        this.el.actionPrompt.textContent = `[F] EXIT VEHICLE  •  [SPACE] HANDBRAKE DRIFT`;
        this.el.actionPrompt.classList.add('visible');
      } else {
        this.el.actionPrompt.classList.remove('visible');
      }
    }

    // Track lap display
    if (this.el.lapBanner) {
      if (trackLapTime !== null) {
        const bestTxt = bestTrackLap ? `  |  BEST ${bestTrackLap.toFixed(1)}s` : '';
        this.el.lapBanner.textContent = `400m TRACK LAP: ${trackLapTime.toFixed(1)}s${bestTxt}`;
        this.el.lapBanner.classList.add('visible');
      } else {
        this.el.lapBanner.classList.remove('visible');
      }
    }

    // Active Mission Box
    if (this.el.missionBox) {
      if (missionManager.active) {
        const st = missionManager.active;
        this.el.missionBox.classList.add('visible');
        this.el.missionTitle.textContent = st.mission.title.toUpperCase();
        if (st.mission.driftGoal) {
          this.el.missionDesc.textContent = `Drift Score: ${Math.floor(st.driftAccum)} / ${st.mission.driftGoal}`;
        } else {
          const cp = st.mission.checkpoints[st.cpIdx];
          const dist = cp ? Math.round(distanceMeters(player.x, player.y, cp.x, cp.y)) : 0;
          this.el.missionDesc.textContent = `Next: ${cp?.label || ''} (${dist}m)`;
        }
        this.el.missionTimer.textContent = `${Math.max(0, st.timer).toFixed(1)}s`;
        this.el.missionTimer.classList.toggle('urgent', st.timer < 12);
      } else {
        this.el.missionBox.classList.remove('visible');
      }
    }

    this.renderRadar(state);
  }

  renderRadar({ player, entities, missionManager }) {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w / 2 - 4;
    const scale = 0.42; // px per meter on radar (~200m radius visible)

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0c131a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    if (this.rotateRadar) {
      ctx.rotate(-player.angle - Math.PI / 2);
    }
    ctx.scale(scale, scale);
    ctx.translate(-player.x, -player.y);

    // Real OSM Pitches / Track / Water
    for (const feat of OSM_PITCHES) {
      ctx.beginPath();
      for (const ring of feat.worldRings) {
        ring.forEach(([rx, ry], idx) => (idx === 0 ? ctx.moveTo(rx, ry) : ctx.lineTo(rx, ry)));
        ctx.closePath();
      }
      ctx.fillStyle =
        feat.k === 'water'
          ? 'rgba(56, 189, 248, 0.45)'
          : feat.k === 'track'
          ? 'rgba(180, 95, 74, 0.45)'
          : feat.k === 'pitch'
          ? 'rgba(34, 197, 94, 0.25)'
          : 'rgba(34, 197, 94, 0.14)';
      ctx.fill('evenodd');
    }

    // Real OSM Walkways & Roads on radar
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pth of OSM_PATHS) {
      ctx.beginPath();
      pth.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(205, 180, 155, 0.35)';
      ctx.lineWidth = pth.width;
      ctx.stroke();
    }
    for (const road of OSM_ROADS) {
      ctx.beginPath();
      road.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(2.5, road.width);
      ctx.stroke();
    }
    for (const road of ROADS) {
      ctx.beginPath();
      road.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = road.isCampus ? '#334155' : '#475569';
      ctx.lineWidth = road.width * 1.1;
      ctx.stroke();
    }

    // Exact OSM Building Polygons on radar (preserving courtyards!)
    for (const b of BUILDINGS) {
      ctx.beginPath();
      for (const ring of b.worldRings) {
        ring.forEach(([bx, by], idx) => (idx === 0 ? ctx.moveTo(bx, by) : ctx.lineTo(bx, by)));
        ctx.closePath();
      }
      ctx.fillStyle = '#1e293b';
      ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Vehicles on radar
    for (const v of entities.vehicles) {
      if (v === player.vehicle) continue;
      ctx.fillStyle = v.isSecurity ? '#ef4444' : v.driver ? '#94a3b8' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.isSecurity ? 6 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mission markers or active target
    if (missionManager.active) {
      const target = missionManager.getActiveTarget();
      if (target) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(target.x, target.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      for (const mk of missionManager.getMarkers()) {
        ctx.fillStyle = mk.completed ? '#4ade80' : '#facc15';
        ctx.beginPath();
        ctx.arc(mk.x, mk.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // GPS Waypoint
    if (this.gpsTarget) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(this.gpsTarget.x, this.gpsTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Edge-clamped mission / GPS directional blip on radar perimeter
    const edgeTarget = missionManager.getActiveTarget() || this.gpsTarget;
    if (edgeTarget) {
      let dx = edgeTarget.x - player.x;
      let dy = edgeTarget.y - player.y;
      if (this.rotateRadar) {
        const rot = -player.angle - Math.PI / 2;
        const rx = dx * Math.cos(rot) - dy * Math.sin(rot);
        const ry = dx * Math.sin(rot) + dy * Math.cos(rot);
        dx = rx;
        dy = ry;
      }
      const distPx = Math.hypot(dx * scale, dy * scale);
      if (distPx > radius - 8) {
        const ang = Math.atan2(dy, dx);
        const bx = cx + Math.cos(ang) * (radius - 9);
        const by = cy + Math.sin(ang) * (radius - 9);
        ctx.fillStyle = missionManager.active ? '#facc15' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // North indicator on radar rim
    const northAng = this.rotateRadar ? -player.angle - Math.PI : -Math.PI / 2;
    const nx = cx + Math.cos(northAng) * (radius - 10);
    const ny = cy + Math.sin(northAng) * (radius - 10);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(nx, ny, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 9px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // Player center arrow
    ctx.save();
    ctx.translate(cx, cy);
    if (!this.rotateRadar) {
      ctx.rotate(player.angle + Math.PI / 2);
    }
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Radar crisp outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.32)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  renderFullMapModal(player, entities, missionManager) {
    const ctx = this.fullMapCtx;
    const w = this.fullMapCanvas.width;
    const h = this.fullMapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0b1218';
    ctx.fillRect(0, 0, w, h);

    const scale = 0.45;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);

    // Pitches & Fields
    for (const feat of OSM_PITCHES) {
      ctx.beginPath();
      for (const ring of feat.worldRings) {
        ring.forEach(([rx, ry], idx) => (idx === 0 ? ctx.moveTo(rx, ry) : ctx.lineTo(rx, ry)));
        ctx.closePath();
      }
      ctx.fillStyle =
        feat.k === 'water'
          ? 'rgba(56, 189, 248, 0.45)'
          : feat.k === 'track'
          ? 'rgba(180, 95, 74, 0.45)'
          : feat.k === 'pitch'
          ? 'rgba(34, 197, 94, 0.25)'
          : 'rgba(34, 197, 94, 0.14)';
      ctx.fill('evenodd');
    }

    // Paths & Roads
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pth of OSM_PATHS) {
      ctx.beginPath();
      pth.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(205, 180, 155, 0.36)';
      ctx.lineWidth = pth.width;
      ctx.stroke();
    }
    for (const road of OSM_ROADS) {
      ctx.beginPath();
      road.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(2.6, road.width);
      ctx.stroke();
    }
    for (const road of ROADS) {
      ctx.beginPath();
      road.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = road.isCampus ? '#334155' : '#475569';
      ctx.lineWidth = road.width * 1.1;
      ctx.stroke();
    }

    // Buildings (Exact OSM Polygons)
    for (const b of BUILDINGS) {
      ctx.beginPath();
      for (const ring of b.worldRings) {
        ring.forEach(([bx, by], idx) => (idx === 0 ? ctx.moveTo(bx, by) : ctx.lineTo(bx, by)));
        ctx.closePath();
      }
      ctx.fillStyle = '#1e293b';
      ctx.fill('evenodd');
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Landmarks
    for (const lm of LANDMARKS) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(lm.x, lm.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 18px "Rajdhani", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(lm.name, lm.x, lm.y - 12);
    }

    // Mission rings
    for (const mk of missionManager.getMarkers()) {
      ctx.strokeStyle = mk.completed ? '#4ade80' : '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mk.x, mk.y, 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    // GPS line
    if (this.gpsTarget) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(this.gpsTarget.x, this.gpsTarget.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Security & Player
    for (const v of entities.vehicles) {
      if (v.isSecurity) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.restore();
  }

  populateLandmarkSelectors(onTeleport, onSetGps, onStartMission, onJumpStreetView) {
    const lmList = document.getElementById('landmark-list');
    if (lmList) {
      lmList.innerHTML = LANDMARKS.map(
        (lm) => `
        <div class="poi-item">
          <div class="poi-meta">
            <span class="poi-tag">${lm.tag}</span>
            <strong>${lm.name}</strong>
            <small>${lm.desc}</small>
          </div>
          <div class="poi-actions">
            <button class="btn-mini" data-gps="${lm.id}">GPS</button>
            <button class="btn-mini primary" data-tp="${lm.id}">SPAWN HERE</button>
          </div>
        </div>`
      ).join('');

      lmList.querySelectorAll('[data-tp]').forEach((btn) => {
        btn.addEventListener('click', () => onTeleport(btn.dataset.tp));
      });
      lmList.querySelectorAll('[data-gps]').forEach((btn) => {
        btn.addEventListener('click', () => onSetGps(btn.dataset.gps));
      });
    }

    const svList = document.getElementById('sv-anchor-list');
    if (svList) {
      svList.innerHTML = STREET_VIEW_NODES.map(
        (node) => `<button class="sv-chip" data-sv="${node.id}">${node.label}</button>`
      ).join('');
      svList.querySelectorAll('[data-sv]').forEach((btn) => {
        btn.addEventListener('click', () => onJumpStreetView(btn.dataset.sv));
      });
    }
  }
}
