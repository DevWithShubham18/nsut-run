import {
  ORIGIN_LAT,
  ORIGIN_LNG,
  latLngToWorldPx,
  metersPerTilePixel,
  metersToLatLng,
} from './geoMath.js';
import { BUILDINGS, ROADS, ZONES, STUNT_RAMPS } from './nsutWorld.js';

export class GoogleTileRenderer {
  constructor() {
    this.mapType = 'y'; // 's' = Satellite, 'y' = Hybrid, 'm' = Map
    this.cache = new Map();
    this.maxCache = 450;
    this.showRoadGuides = false;
    this.showBuildingOutlines = true;
    this.loadedCount = 0;
    this.pendingCount = 0;
    this._originPxByZ = new Map();
    for (let z = 16; z <= 20; z++) {
      this._originPxByZ.set(z, latLngToWorldPx(ORIGIN_LAT, ORIGIN_LNG, z));
    }
  }

  setMapType(type) {
    if (['s', 'y', 'm'].includes(type)) {
      this.mapType = type;
    }
  }

  cycleMapType() {
    const order = ['y', 's', 'm'];
    const next = order[(order.indexOf(this.mapType) + 1) % order.length];
    this.mapType = next;
    return next;
  }

  getMapTypeLabel() {
    if (this.mapType === 'y') return 'GOOGLE HYBRID';
    if (this.mapType === 's') return 'GOOGLE SATELLITE';
    return 'GOOGLE STREET MAP';
  }

  _tileUrl(tx, ty, z, lyrs) {
    const shard = ((tx + ty) & 3 + 4) & 3;
    return `https://mt${shard}.google.com/vt/lyrs=${lyrs}&x=${tx}&y=${ty}&z=${z}`;
  }

  _getTile(tx, ty, z, lyrs) {
    const key = `${lyrs}/${z}/${tx}/${ty}`;
    const existing = this.cache.get(key);
    if (existing) {
      // Refresh LRU ordering
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    const entry = { img: new Image(), ready: false, failed: false };
    entry.img.crossOrigin = 'anonymous';
    this.pendingCount++;
    entry.img.onload = () => {
      entry.ready = true;
      this.pendingCount = Math.max(0, this.pendingCount - 1);
      this.loadedCount++;
    };
    entry.img.onerror = () => {
      entry.failed = true;
      this.pendingCount = Math.max(0, this.pendingCount - 1);
    };
    entry.img.src = this._tileUrl(tx, ty, z, lyrs);

    this.cache.set(key, entry);
    if (this.cache.size > this.maxCache) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    return entry;
  }

  // Preload core NSUT campus tiles at z=17 and z=18 for instant startup display
  preloadCoreCampus() {
    const centerLat = ORIGIN_LAT;
    const centerLng = ORIGIN_LNG;
    for (const z of [17, 18]) {
      const px = latLngToWorldPx(centerLat, centerLng, z);
      const cx = Math.floor(px.x / 256);
      const cy = Math.floor(px.y / 256);
      const r = z === 17 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          this._getTile(cx + dx, cy + dy, z, this.mapType);
        }
      }
    }
  }

  // Pick optimal tile zoom based on camera pixels-per-meter
  _pickZoom(pxPerMeter) {
    // At z=18, 1 tile px ~ 0.52m; z=19 ~ 0.26m; z=20 ~ 0.13m
    if (pxPerMeter >= 5.2) return 20;
    if (pxPerMeter >= 2.5) return 19;
    if (pxPerMeter >= 1.2) return 18;
    return 17;
  }

  renderBackground(ctx, width, height, cam) {
    const { x: camX, y: camY, pxPerMeter } = cam;
    const halfW = width / (2 * pxPerMeter);
    const halfH = height / (2 * pxPerMeter);

    const nw = metersToLatLng(camX - halfW, camY - halfH);
    const se = metersToLatLng(camX + halfW, camY + halfH);

    // Base dark earth fill while tiles stream
    ctx.fillStyle = '#141a18';
    ctx.fillRect(0, 0, width, height);

    const targetZ = this._pickZoom(pxPerMeter);
    // Draw fallback z-1 (or z=17) underneath so panning/zooming never flashes blanks
    const baseZ = Math.max(17, targetZ - 1);
    this._drawTileLayer(ctx, width, height, cam, nw, se, baseZ);
    if (targetZ !== baseZ) {
      this._drawTileLayer(ctx, width, height, cam, nw, se, targetZ);
    }

    // Subtle crisp contrast/atmosphere vignette over satellite tiles
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(pxPerMeter, pxPerMeter);
    ctx.translate(-camX, -camY);

    // Render subtle play-zone overlays (Moksha Ground, Running Track start line, Ramps)
    this._renderZonesAndRamps(ctx);

    if (this.showRoadGuides) {
      this._renderRoadGuides(ctx);
    }

    ctx.restore();
  }

  _drawTileLayer(ctx, width, height, cam, nw, se, z) {
    const originPx = this._originPxByZ.get(z) || latLngToWorldPx(ORIGIN_LAT, ORIGIN_LNG, z);
    const mpp = metersPerTilePixel(z);

    const pNW = latLngToWorldPx(nw.lat, nw.lng, z);
    const pSE = latLngToWorldPx(se.lat, se.lng, z);

    const maxTile = (1 << z) - 1;
    const minTx = Math.max(0, Math.floor(pNW.x / 256));
    const maxTx = Math.min(maxTile, Math.floor(pSE.x / 256));
    const minTy = Math.max(0, Math.floor(pNW.y / 256));
    const maxTy = Math.min(maxTile, Math.floor(pSE.y / 256));

    const tileWorldMeters = 256 * mpp;
    const tileScreenSize = tileWorldMeters * cam.pxPerMeter;

    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        const entry = this._getTile(tx, ty, z, this.mapType);
        if (!entry.ready) continue;

        const tileWorldX = (tx * 256 - originPx.x) * mpp;
        const tileWorldY = (ty * 256 - originPx.y) * mpp;

        const sx = width / 2 + (tileWorldX - cam.x) * cam.pxPerMeter;
        const sy = height / 2 + (tileWorldY - cam.y) * cam.pxPerMeter;

        // Slight +0.75px overlap prevents hairline seams at fractional scaling
        ctx.drawImage(entry.img, sx, sy, tileScreenSize + 0.75, tileScreenSize + 0.75);
      }
    }
  }

  _renderZonesAndRamps(ctx) {
    for (const z of ZONES) {
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.beginPath();
      ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = z.color;
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = z.stroke;
      ctx.stroke();
      ctx.setLineDash([]);

      // Zone badge
      ctx.font = '700 4.5px "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.fillText(z.name.toUpperCase(), 0, -z.ry + 6);
      ctx.restore();
    }

    // Stunt Ramps
    for (const ramp of STUNT_RAMPS) {
      ctx.save();
      ctx.translate(ramp.x, ramp.y);
      ctx.rotate(ramp.angle);
      // Ramp shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-ramp.l / 2 + 1.2, -ramp.w / 2 + 1.2, ramp.l, ramp.w);
      // Ramp deck with hazard chevrons
      const grad = ctx.createLinearGradient(-ramp.l / 2, 0, ramp.l / 2, 0);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.75, '#f59e0b');
      grad.addColorStop(1, '#fde047');
      ctx.fillStyle = grad;
      ctx.fillRect(-ramp.l / 2, -ramp.w / 2, ramp.l, ramp.w);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 0.45;
      ctx.strokeRect(-ramp.l / 2, -ramp.w / 2, ramp.l, ramp.w);
      // Arrows
      ctx.fillStyle = '#111827';
      for (let ox = -4; ox <= 4; ox += 4) {
        ctx.beginPath();
        ctx.moveTo(ox + 1.8, 0);
        ctx.lineTo(ox - 1.2, -2.5);
        ctx.lineTo(ox - 1.2, 2.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderRoadGuides(ctx) {
    ctx.save();
    for (const road of ROADS) {
      ctx.beginPath();
      road.pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = road.isCampus ? 'rgba(56, 189, 248, 0.35)' : 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = road.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // Render 2.5D perspective extruded campus buildings OVER vehicles/peds (gives awesome GTA 2 depth!)
  renderBuildings25D(ctx, width, height, cam, timeOfDay) {
    if (!this.showBuildingOutlines) return;
    const { x: camX, y: camY, pxPerMeter } = cam;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(pxPerMeter, pxPerMeter);
    ctx.translate(-camX, -camY);

    const nightFactor = timeOfDay === 'night' ? 0.55 : timeOfDay === 'sunset' ? 0.25 : 0;

    for (const b of BUILDINGS) {
      // Frustum cull
      if (Math.abs(b.x - camX) > width / pxPerMeter + 80) continue;
      if (Math.abs(b.y - camY) > height / pxPerMeter + 80) continue;

      // 2.5D parallax extrusion away from camera center
      const exScale = 0.011 * b.height;
      const exX = Math.max(-14, Math.min(14, (b.x - camX) * exScale));
      const exY = Math.max(-14, Math.min(14, (b.y - camY) * exScale));

      const cos = Math.cos(b.angle);
      const sin = Math.sin(b.angle);
      const hw = b.w / 2;
      const hh = b.h / 2;

      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh],
      ].map(([lx, ly]) => ({
        bx: b.x + lx * cos - ly * sin,
        by: b.y + lx * sin + ly * cos,
        tx: b.x + exX + lx * cos - ly * sin,
        ty: b.y + exY + lx * sin + ly * cos,
      }));

      // Ground drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      corners.forEach((c, idx) => {
        if (idx === 0) ctx.moveTo(c.bx + 4, c.by + 5);
        else ctx.lineTo(c.bx + 4, c.by + 5);
      });
      ctx.closePath();
      ctx.fill();

      // Extruded 2.5D side walls (facing away from camera)
      ctx.fillStyle = b.wallColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineWidth = 0.5;
      for (let i = 0; i < 4; i++) {
        const c1 = corners[i];
        const c2 = corners[(i + 1) % 4];
        ctx.beginPath();
        ctx.moveTo(c1.bx, c1.by);
        ctx.lineTo(c2.bx, c2.by);
        ctx.lineTo(c2.tx, c2.ty);
        ctx.lineTo(c1.tx, c1.ty);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Semi-translucent top roof preserving real Google Satellite roof imagery underneath
      ctx.beginPath();
      corners.forEach((c, idx) => {
        if (idx === 0) ctx.moveTo(c.tx, c.ty);
        else ctx.lineTo(c.tx, c.ty);
      });
      ctx.closePath();
      ctx.fillStyle = nightFactor > 0 ? 'rgba(18, 24, 38, 0.62)' : b.roofColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      // Clean architectural rooftop nameplate
      ctx.save();
      ctx.translate(b.x + exX, b.y + exY);
      ctx.rotate(b.angle);
      ctx.font = '700 3.6px "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelW = ctx.measureText(b.label).width + 4;
      ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
      ctx.fillRect(-labelW / 2, -2.8, labelW, 5.6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(b.label, 0, 0.3);
      ctx.restore();
    }

    ctx.restore();
  }
}
