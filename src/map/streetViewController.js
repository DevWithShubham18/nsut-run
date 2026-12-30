import { STREET_VIEW_NODES, getNearestStreetViewNode } from './nsutWorld.js';
import { gameAngleToCompassDeg, latLngToMeters, metersToLatLng } from './geoMath.js';

const STORAGE_KEY_API = 'nsut_run_gmaps_api_key';

export class StreetViewController {
  constructor({
    pipFrame,
    pipSdkHost,
    fullFrame,
    fullSdkHost,
    pipStatusEl,
    fullLabelEl,
    externalLinkEl,
    onSdkPositionSync,
  }) {
    this.pipFrame = pipFrame;
    this.pipSdkHost = pipSdkHost;
    this.fullFrame = fullFrame;
    this.fullSdkHost = fullSdkHost;
    this.pipStatusEl = pipStatusEl;
    this.fullLabelEl = fullLabelEl;
    this.externalLinkEl = externalLinkEl;
    this.onSdkPositionSync = onSdkPositionSync;

    this.apiKey = localStorage.getItem(STORAGE_KEY_API) || '';
    this.sdkLoaded = false;
    this.sdkFailed = false;
    this.sdkLoading = false;
    this.svService = null;
    this.pipPano = null;
    this.fullPano = null;

    this.pipVisible = true;
    this.fullVisible = false;
    this.snapToRoadCoverage = true;
    this.lastSyncCoords = null;
    this.lastSyncTime = 0;
    this.currentViewpoint = {
      lat: STREET_VIEW_NODES[0].lat,
      lng: STREET_VIEW_NODES[0].lng,
      heading: STREET_VIEW_NODES[0].heading,
      label: STREET_VIEW_NODES[0].label,
    };

    if (this.apiKey) {
      this.loadGoogleMapsSdk(this.apiKey).catch(() => {});
    }
  }

  getApiKey() {
    return this.apiKey;
  }

  setApiKey(key) {
    const trimmed = (key || '').trim();
    this.apiKey = trimmed;
    if (trimmed) {
      localStorage.setItem(STORAGE_KEY_API, trimmed);
      this.sdkFailed = false;
      return this.loadGoogleMapsSdk(trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
      this.sdkLoaded = false;
      this.svService = null;
      this.pipPano = null;
      this.fullPano = null;
      this._updateDisplayMode();
      return Promise.resolve(false);
    }
  }

  loadGoogleMapsSdk(key) {
    if (this.sdkLoaded && window.google?.maps) return Promise.resolve(true);
    if (this.sdkLoading) return this._loadingPromise;

    this.sdkLoading = true;
    this._loadingPromise = new Promise((resolve) => {
      const cbName = '__nsutRunGmapsReady';
      window[cbName] = () => {
        this.sdkLoaded = true;
        this.sdkLoading = false;
        this.svService = new window.google.maps.StreetViewService();
        this._initSdkPanoramas();
        this._updateDisplayMode();
        resolve(true);
      };

      const old = document.getElementById('gmaps-sdk-script');
      if (old) old.remove();

      const script = document.createElement('script');
      script.id = 'gmaps-sdk-script';
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=${cbName}&v=weekly`;
      script.onerror = () => {
        this.sdkLoading = false;
        this.sdkFailed = true;
        this._updateDisplayMode();
        resolve(false);
      };
      document.head.appendChild(script);
    });
    return this._loadingPromise;
  }

  _initSdkPanoramas() {
    if (!window.google?.maps) return;
    if (this.pipSdkHost && !this.pipPano) {
      this.pipPano = new window.google.maps.StreetViewPanorama(this.pipSdkHost, {
        position: { lat: this.currentViewpoint.lat, lng: this.currentViewpoint.lng },
        pov: { heading: this.currentViewpoint.heading, pitch: 0 },
        disableDefaultUI: true,
        linksControl: false,
        panControl: false,
        zoomControl: false,
        addressControl: false,
        showRoadLabels: false,
        clickToGo: false,
      });
    }
    if (this.fullSdkHost && !this.fullPano) {
      this.fullPano = new window.google.maps.StreetViewPanorama(this.fullSdkHost, {
        position: { lat: this.currentViewpoint.lat, lng: this.currentViewpoint.lng },
        pov: { heading: this.currentViewpoint.heading, pitch: 0 },
        addressControl: true,
        linksControl: true,
        panControl: true,
        zoomControl: true,
        motionTracking: false,
      });
      this.fullPano.addListener('position_changed', () => {
        if (!this.fullVisible) return;
        const pos = this.fullPano.getPosition();
        if (pos && this.onSdkPositionSync) {
          const m = latLngToMeters(pos.lat(), pos.lng());
          this.onSdkPositionSync(m.x, m.y);
        }
      });
    }
  }

  _updateDisplayMode() {
    const useSdk = Boolean(this.sdkLoaded && !this.sdkFailed && this.apiKey);
    if (this.pipFrame && this.pipSdkHost) {
      this.pipFrame.style.display = useSdk ? 'none' : 'block';
      this.pipSdkHost.style.display = useSdk ? 'block' : 'none';
    }
    if (this.fullFrame && this.fullSdkHost) {
      this.fullFrame.style.display = useSdk ? 'none' : 'block';
      this.fullSdkHost.style.display = useSdk ? 'block' : 'none';
    }
  }

  setPipVisible(v) {
    this.pipVisible = v;
  }

  setFullVisible(v) {
    this.fullVisible = v;
    if (v) {
      this._applyFullViewpoint(this.currentViewpoint);
    }
  }

  setSnapMode(snap) {
    this.snapToRoadCoverage = snap;
  }

  _buildEmbedUrl(lat, lng, headingDeg) {
    const h = Math.round(((headingDeg % 360) + 360) % 360);
    return `https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d${lat.toFixed(6)}!2d${lng.toFixed(6)}!3f${h}!4f0!5f1`;
  }

  _buildExternalUrl(lat, lng, headingDeg) {
    const h = Math.round(((headingDeg % 360) + 360) % 360);
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${h}&pitch=0`;
  }

  jumpToNode(node) {
    this.currentViewpoint = {
      lat: node.lat,
      lng: node.lng,
      heading: node.heading,
      label: node.label,
    };
    this.lastSyncCoords = { lat: node.lat, lng: node.lng };
    this.lastSyncTime = performance.now();
    this._applyPipViewpoint(this.currentViewpoint);
    if (this.fullVisible) this._applyFullViewpoint(this.currentViewpoint);
  }

  // Called during game loop; auto-throttled so iframe stays smooth while SDK updates live
  syncFromPlayer(worldX, worldY, angleRad, force = false) {
    const { lat, lng } = metersToLatLng(worldX, worldY);
    const heading = gameAngleToCompassDeg(angleRad);
    const now = performance.now();

    const useSdk = Boolean(this.sdkLoaded && !this.sdkFailed && this.apiKey);

    let targetLat = lat;
    let targetLng = lng;
    let label = `GPS ${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    if (this.snapToRoadCoverage && !useSdk) {
      const nearest = getNearestStreetViewNode(lat, lng);
      targetLat = nearest.node.lat;
      targetLng = nearest.node.lng;
      label = `${nearest.node.label}`;
    }

    // Distance moved since last Street View sync
    let movedMeters = Infinity;
    if (this.lastSyncCoords) {
      movedMeters = Math.hypot(
        (targetLat - this.lastSyncCoords.lat) * 111000,
        (targetLng - this.lastSyncCoords.lng) * 97700
      );
    }

    // If SDK is active, update POV every frame and position smoothly every ~12m
    if (useSdk) {
      if (this.pipVisible && this.pipPano) {
        this.pipPano.setPov({ heading, pitch: 0 });
      }
      if (!force && movedMeters < 12 && now - this.lastSyncTime < 650) return;

      this.lastSyncCoords = { lat: targetLat, lng: targetLng };
      this.lastSyncTime = now;
      this.svService.getPanorama(
        {
          location: { lat, lng },
          radius: 180,
          preference: window.google.maps.StreetViewPreference.NEAREST,
        },
        (data, status) => {
          if (status === window.google.maps.StreetViewStatus.OK && data?.location) {
            const p = data.location.latLng;
            this.currentViewpoint = {
              lat: p.lat(),
              lng: p.lng(),
              heading,
              label: data.location.description || 'NSUT Street View',
            };
            if (this.pipPano) {
              this.pipPano.setPano(data.location.pano);
              this.pipPano.setPov({ heading, pitch: 0 });
            }
            if (this.fullVisible && this.fullPano) {
              this.fullPano.setPano(data.location.pano);
            }
            this._updateStatusLabels();
          }
        }
      );
      return;
    }

    // Zero-key Embed Mode: throttle iframe reloads unless forced or moved >= 30m (and cooldown >= 2.8s)
    if (!force && (!this.pipVisible || movedMeters < 28 || now - this.lastSyncTime < 2800)) {
      return;
    }

    this.lastSyncCoords = { lat: targetLat, lng: targetLng };
    this.lastSyncTime = now;
    this.currentViewpoint = {
      lat: targetLat,
      lng: targetLng,
      heading,
      label,
    };

    if (this.pipVisible || force) {
      this._applyPipViewpoint(this.currentViewpoint);
    }
    if (this.fullVisible) {
      this._applyFullViewpoint(this.currentViewpoint);
    }
    this._updateStatusLabels();
  }

  _applyPipViewpoint(vp) {
    this._updateDisplayMode();
    if (this.sdkLoaded && !this.sdkFailed && this.pipPano) {
      this.pipPano.setPosition({ lat: vp.lat, lng: vp.lng });
      this.pipPano.setPov({ heading: vp.heading, pitch: 0 });
    } else if (this.pipFrame) {
      const nextUrl = this._buildEmbedUrl(vp.lat, vp.lng, vp.heading);
      if (this.pipFrame.dataset.lastUrl !== nextUrl) {
        this.pipFrame.dataset.lastUrl = nextUrl;
        this.pipFrame.src = nextUrl;
      }
    }
    this._updateStatusLabels();
  }

  _applyFullViewpoint(vp) {
    this._updateDisplayMode();
    if (this.sdkLoaded && !this.sdkFailed && this.fullPano) {
      this.fullPano.setPosition({ lat: vp.lat, lng: vp.lng });
      this.fullPano.setPov({ heading: vp.heading, pitch: 0 });
    } else if (this.fullFrame) {
      const nextUrl = this._buildEmbedUrl(vp.lat, vp.lng, vp.heading);
      if (this.fullFrame.dataset.lastUrl !== nextUrl) {
        this.fullFrame.dataset.lastUrl = nextUrl;
        this.fullFrame.src = nextUrl;
      }
    }
    this._updateStatusLabels();
  }

  _updateStatusLabels() {
    const vp = this.currentViewpoint;
    if (this.pipStatusEl) {
      this.pipStatusEl.textContent = vp.label;
    }
    if (this.fullLabelEl) {
      this.fullLabelEl.textContent = `${vp.label} • ${vp.lat.toFixed(5)}, ${vp.lng.toFixed(5)}`;
    }
    if (this.externalLinkEl) {
      this.externalLinkEl.href = this._buildExternalUrl(vp.lat, vp.lng, vp.heading);
    }
  }
}
