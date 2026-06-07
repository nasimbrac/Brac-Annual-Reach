'use strict';
(function(){ var s=document.getElementById('dbg-status'); if(s) s.textContent='✓ maps.js loaded'; })();

/* ================================================================
 * MAP STATE
 * ============================================================== */
let lobbyMap        = null;
let lobbyMapView    = 'division';
let lobbyLayerGroup = null;
let lobbyLabelGroup = null;
let lobbyDetailTimer= null;
let footMap           = null;
let footChoropleth    = null;  // reference kept for highlight/reset on panel open/close
let cachedGeoJSON     = null;
let cachedDivGeoJSON  = null;
let spMap             = null;
let spMarkerLayer     = null;
let cachedSPData      = null;
let _footGen          = 0;
let _distClusterCache = null;

/* ================================================================
 * TILE LAYERS
 * ============================================================== */
function addBaseTiles(map) {
  L.tileLayer(TILE_URL, {
    subdomains: 'abcd', maxZoom: 12, minZoom: 5,
    attribution: '', detectRetina: true,
  }).addTo(map);
}

function addLabelTiles(map) {
  L.tileLayer(TILE_URL_LABELS, {
    subdomains: 'abcd', maxZoom: 12, minZoom: 5,
    attribution: '', detectRetina: true, opacity: 0.85,
  }).addTo(map);
}

/* ================================================================
 * DISTRICT HELPERS
 * ============================================================== */
function getDistrictPoints() {
  const seen = new Map();
  for (const r of state.raw) {
    if (!r.district_lat || !r.district_long || seen.has(r.district)) continue;
    seen.set(r.district, { name: r.district, lat: r.district_lat, lng: r.district_long, division: r.division });
  }
  return [...seen.values()];
}

function getDistrictReachMap() {
  return reachByDistrict(state.filtered);
}

function getDistrictCluster(districtName) {
  if (!_distClusterCache) {
    _distClusterCache = new Map();
    for (const [key, geo] of Object.entries(STRATEGIC_GEOS)) {
      if (key === 'all' || !geo.districts) continue;
      for (const d of geo.districts) _distClusterCache.set(d, key);
    }
  }
  return _distClusterCache.get(districtName) || null;
}

function colorForReach(v) {
  if (v >= 500000) return '#7A0034';
  if (v >= 300000) return '#B01255';
  if (v >= 150000) return '#E31B6D';
  if (v >= 75000)  return '#F4A0C0';
  if (v > 0)       return '#FAD4E5';
  return '#F5F5F5';
}

function colorForDistrict(districtName, geoFilter) {
  if (geoFilter && geoFilter !== 'all') {
    const isActive = STRATEGIC_GEOS[geoFilter]?.districts?.includes(districtName);
    return isActive ? GEO_COLORS[geoFilter] : '#CCCCCC';
  }
  return '#E31B6D'; // default view — all districts magenta
}

function getDivisionCentroids() {
  const divNames = new Set(state.raw.map(r => r.division).filter(Boolean));
  return DIVISION_CENTROIDS.filter(c => divNames.has(c.name));
}

function getDivisionBounds(divName) {
  const seen = new Set();
  const pts = [];
  for (const r of state.raw) {
    if (r.division !== divName || !r.district_lat || !r.district_long || seen.has(r.district)) continue;
    seen.add(r.district);
    pts.push([r.district_lat, r.district_long]);
  }
  if (!pts.length) return null;
  const lats = pts.map(p => p[0]), lngs = pts.map(p => p[1]);
  const pad = 0.35;
  return L.latLngBounds(
    [Math.min(...lats) - pad, Math.min(...lngs) - pad],
    [Math.max(...lats) + pad, Math.max(...lngs) + pad]
  );
}

/* ================================================================
 * GEOJSON NAME NORMALISATION
 * ============================================================== */
function normalizeDistrictName(s) {
  return (s || '').toLowerCase().replace(/[''`''']/g, '').replace(/[^a-z0-9]/g, '');
}

function resolveGeoName(rawName) {
  if (!rawName) return null;
  const norm = normalizeDistrictName(rawName);
  const ALIASES = {
    'chapainawabganj': 'Chapainawabganj', 'chapainawabgonj': 'Chapainawabganj',
    'nawabganj': 'Chapainawabganj',       'chapai': 'Chapainawabganj',
    'coxsbazar': "Cox's Bazar",           'coxbazar': "Cox's Bazar",      'coxsbzar': "Cox's Bazar",
    'maulvibazar': 'Moulivibazar',         'moulavibazar': 'Moulivibazar', 'lakshmipur': 'Laxmipur',
    'jhalakati': 'Jhalokati',             'jhalokathi': 'Jhalokati',
    'cumilla': 'Comilla',                  'comilla': 'Comilla',
    'kishoregonj': 'Kishoreganj',          'kishoreganj': 'Kishoreganj',
    'brahmanbaria': 'Brahamanbaria',       'brahmonbaria': 'Brahamanbaria',
    'sunamgonj': 'Sunamganj',             'habigonj': 'Habiganj',
    'netrokona': 'Netrokona',             'netrakona': 'Netrokona',
    'naogaon': 'Naogaon',                 'noagaon': 'Naogaon',
    'rajbari': 'Rajbari',                 'shariatpur': 'Shariatpur',
    'gopalganj': 'Gopalganj',
  };
  if (ALIASES[norm]) return ALIASES[norm];
  const ourDistricts = [...new Set(state.raw.map(r => r.district))];
  const exact = ourDistricts.find(d => normalizeDistrictName(d) === norm);
  if (exact) return exact;
  return ourDistricts.find(d => {
    const nd = normalizeDistrictName(d);
    return (norm.length > 4 && nd.startsWith(norm.slice(0, 5))) ||
           (nd.length > 4 && norm.startsWith(nd.slice(0, 5)));
  }) || null;
}

/* ================================================================
 * LOBBY DETAIL STRIP
 * ============================================================== */
function showLobbyDetail(html) {
  const el = document.getElementById('lobby-map-detail');
  if (!el) return;
  if (lobbyDetailTimer) { clearTimeout(lobbyDetailTimer); lobbyDetailTimer = null; }
  el.innerHTML = html;
  el.classList.remove('hidden');
  lobbyDetailTimer = setTimeout(hideLobbyDetail, 10000);
}

function hideLobbyDetail() {
  const el = document.getElementById('lobby-map-detail');
  if (el) el.classList.add('hidden');
  if (lobbyDetailTimer) { clearTimeout(lobbyDetailTimer); lobbyDetailTimer = null; }
}
window.hideLobbyDetail = hideLobbyDetail;

/* ================================================================
 * DIVISION POPUP BUILDERS — use data-* + delegated listeners
 * instead of inline onclick to avoid XSS vectors
 * ============================================================== */
function buildDivisionDetailHtml(divName) {
  const rows    = state.filtered.filter(r => r.division === divName);
  const reach   = sumWhere(rows, isTotalPart);
  const women   = sumWhere(rows, isFemalePart);
  const wPct    = reach ? Math.round(women / reach * 100) : 0;
  const progs   = distinctSet(rows, r => r.programmes, r => (r.value || 0) > 0).size;
  const topPillars = [...groupSum(rows, r => r.strategic_pillar?.slice(0, 5), r => isTotalPart(r) && r.strategic_pillar).entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, 3);
  const pillarsHtml = topPillars.map(([sp, v]) => {
    const meta = PILLAR_2030[sp] || { short: sp };
    return `<div style="display:flex;justify-content:space-between;font-size:11px;color:#5b3f45;padding:2px 0;">
      <span><span style="font-weight:700;color:#27171b;">${spToSf(sp)}</span> · ${escapeHtml(meta.short)}</span>
      <span style="color:#E31B6D;font-weight:700;">${fmt(v)}</span></div>`;
  }).join('');

  return `<div style="background:#fff;border:1px solid #E5E5E5;border-radius:12px;padding:12px 14px;font-family:Manrope,sans-serif;position:relative;">
    <button data-action="hide-detail" style="position:absolute;top:8px;right:10px;background:none;border:none;font-size:18px;color:#aaa;cursor:pointer;line-height:1;padding:0;">×</button>
    <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px;">
      <div>
        <div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#27171b;line-height:1.1;">${escapeHtml(divName)}</div>
        <div style="font-size:10px;color:#888;margin-top:2px;">Division · Bangladesh</div>
      </div>
      <button data-action="go-division" data-division="${escapeHtml(divName)}"
        style="background:#E31B6D;color:#fff;border:none;border-radius:8px;padding:5px 12px;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;cursor:pointer;white-space:nowrap;margin-right:20px;">
        Explore →
      </button>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;padding:8px 0;border-top:1px solid #F5F5F5;border-bottom:1px solid #F5F5F5;margin-bottom:8px;">
      <div><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;">Reach</div><div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#E31B6D;">${fmt(reach)}</div></div>
      <div><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;">Women</div><div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#27171b;">${wPct}%</div></div>
      <div><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;">Progs</div><div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#27171b;">${progs}</div></div>
    </div>
    <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;margin-bottom:4px;">Top Strategic Focus</div>
    ${pillarsHtml || '<div style="font-size:11px;color:#ccc;font-style:italic;">No pillar data</div>'}
  </div>`;
}

function buildClusterDetailHtml(clusterKey) {
  const geo = STRATEGIC_GEOS[clusterKey];
  if (!geo || !geo.districts) return '';
  const color    = GEO_COLORS[clusterKey] || '#E31B6D';
  const districts = geo.districts;
  const clusterRows = state.filtered.filter(r => districts.includes(r.district));
  const reach    = sumWhere(clusterRows, isTotalPart);
  const women    = sumWhere(clusterRows, isFemalePart);
  const wPct     = reach ? Math.round(women / reach * 100) : 0;
  const distReach = reachByDistrict(clusterRows);
  const top3     = [...distReach.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const top3Html = top3.map(([d, v]) =>
    `<div style="display:flex;justify-content:space-between;font-size:11px;padding:2px 0;">
      <span style="color:#27171b;">${escapeHtml(d)}</span>
      <span style="color:${color};font-weight:700;">${fmt(v)}</span></div>`
  ).join('');

  return `<div style="border-radius:12px;overflow:hidden;border:1px solid ${color}44;font-family:Manrope,sans-serif;position:relative;">
    <button data-action="hide-detail" style="position:absolute;top:8px;right:10px;background:none;border:none;font-size:18px;color:#aaa;cursor:pointer;line-height:1;padding:0;">×</button>
    <div style="background:${color}18;border-left:4px solid ${color};padding:10px 14px 8px;">
      <div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:${color};">${escapeHtml(geo.label)}</div>
      <div style="font-size:10px;color:#5b3f45;">${districts.length} Districts · ${escapeHtml(geo.description || 'Strategic Geography')}</div>
    </div>
    <div style="background:#fff;padding:10px 14px;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <div><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;">Reach</div><div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:${color};">${fmt(reach)}</div></div>
        <div><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;">Women</div><div style="font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#27171b;">${wPct}%</div></div>
      </div>
      <div style="font-size:9px;text-transform:uppercase;letter-spacing:0.07em;color:#888;margin-bottom:4px;">Top Districts</div>
      ${top3Html || '<div style="font-size:11px;color:#ccc;font-style:italic;">No data</div>'}
      <button data-action="go-cluster" data-cluster="${escapeHtml(clusterKey)}"
        style="margin-top:10px;width:100%;background:${color}18;color:${color};border:1px solid ${color}44;border-radius:8px;padding:8px 16px;
        font-family:Manrope,sans-serif;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;cursor:pointer;">
        Explore ${escapeHtml(geo.label)} →
      </button>
    </div>
  </div>`;
}

// Single delegated click handler for all detail-strip buttons
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'hide-detail') { hideLobbyDetail(); return; }
  if (action === 'go-division') {
    state.filters.division = btn.dataset.division;
    state.filtered = applyFilters(state.raw, state.filters);
    location.hash = '#footprint';
    return;
  }
  if (action === 'go-cluster') {
    state.filters.geo = btn.dataset.cluster;
    state.filters.division = '';
    state.filtered = applyFilters(state.raw, state.filters);
    location.hash = '#footprint';
    return;
  }
  if (action === 'open-district-profile') {
    state.selectedDistrict = btn.dataset.district;
    location.hash = '#districts';
    if (typeof closePanel === 'function') closePanel();
  }
});

/* ================================================================
 * DIVISION BUBBLE LAYER (lobby — 8 equal-size circles + BD map background)
 * ============================================================== */
function divisionFillColor(v, minV, maxV) {
  const t = maxV === minV ? 0.5 : (v - minV) / (maxV - minV);
  return `rgba(${Math.round(250 - t * 74)},${Math.round(212 - t * 194)},${Math.round(229 - t * 144)},0.92)`;
}

async function fetchJSON(urls) {
  for (const url of urls) {
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  return null;
}

async function drawDivisionBubbleLayer(map) {
  // Background: full BD map shape
  if (!cachedGeoJSON) cachedGeoJSON = await fetchJSON([GEOJSON_URL, GEOJSON_URL_CDN]);
  const group = L.layerGroup().addTo(map);
  if (cachedGeoJSON) {
    L.geoJSON(cachedGeoJSON, {
      style: () => ({ fillColor: '#E31B6D', fillOpacity: 0.18, weight: 1.5, color: '#E31B6D', opacity: 0.5 }),
      interactive: false,
    }).addTo(group);
  }

  // Bubbles
  const reachM    = reachByDivision(state.filtered);
  const centroids = getDivisionCentroids();
  const vals      = centroids.map(c => reachM.get(c.name) || 0).filter(v => v > 0);
  const maxV      = Math.max(...vals, 1);
  const minV      = vals.length > 1 ? Math.min(...vals) : 0;
  const r         = 30;
  const d2        = r * 2;

  for (const c of centroids) {
    const v = reachM.get(c.name) || 0;
    if (v === 0) continue;
    const fill = divisionFillColor(v, minV, maxV);
    const icon = L.divIcon({
      className: '',
      html: `<div data-div-name="${escapeHtml(c.name)}" style="width:${d2}px;height:${d2}px;border-radius:50%;background:${fill};border:2.5px solid rgba(255,255,255,0.96);box-shadow:0 4px 16px rgba(176,18,85,0.40);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;transition:transform 180ms ease;">
        <div style="font-family:Manrope,sans-serif;font-size:10px;font-weight:800;color:#fff;line-height:1.15;text-align:center;padding:0 3px;pointer-events:none;">${escapeHtml(c.name)}</div>
        <div style="font-family:Newsreader,serif;font-size:12px;font-weight:700;color:rgba(255,255,255,0.93);line-height:1;pointer-events:none;">${fmt(v)}</div>
      </div>`,
      iconSize:   [d2, d2],
      iconAnchor: [r, r],
    });
    const marker = L.marker([c.lat, c.lng], { icon }).addTo(group);
    marker.on('click', e => {
      L.DomEvent.stopPropagation(e);
      showLobbyDetail(buildDivisionDetailHtml(c.name));
    });
  }
  return group;
}

/* ================================================================
 * LOBBY MAP
 * ============================================================== */
function swapLobbyLayer() {
  if (!lobbyMap) return;
  hideLobbyDetail();
  if (lobbyLayerGroup) { lobbyMap.removeLayer(lobbyLayerGroup); lobbyLayerGroup = null; }
  if (lobbyLabelGroup) { lobbyMap.removeLayer(lobbyLabelGroup); lobbyLabelGroup = null; }
  const legend    = document.getElementById('lobby-cluster-legend');
  const viewLabel = document.getElementById('lobby-map-view-label');
  const hint      = document.getElementById('lobby-map-hint');
  if (lobbyMapView === 'division') {
    const grp = L.layerGroup().addTo(lobbyMap);
    lobbyLayerGroup = grp;
    drawDivisionBubbleLayer(lobbyMap).then(g => {
      if (lobbyLayerGroup === grp) lobbyLayerGroup = g;
    }).catch(e => console.warn('Division bubble error:', e));
    if (legend)    legend.classList.add('hidden');
    if (viewLabel) viewLabel.textContent = '8 Divisions';
    if (hint)      hint.textContent = 'Click a division for details';
  } else {
    drawLobbyClusterLayer().catch(e => console.warn('Cluster layer error:', e));
    if (legend)    legend.classList.remove('hidden');
    if (viewLabel) viewLabel.textContent = '5 Geographic Clusters';
    if (hint)      hint.textContent = 'Click a cluster to explore →';
  }
}

function renderLobbyMap() {
  const container = $('#lobby-map');
  if (!container) return;
  if (lobbyMap) { lobbyMap.remove(); lobbyMap = null; }
  lobbyMap = L.map(container, {
    zoomControl: true, attributionControl: false,
    scrollWheelZoom: false, dragging: true, touchZoom: true,
    doubleClickZoom: true, boxZoom: false, keyboard: false,
    maxBounds: [[20.00, 87.00], [27.20, 93.50]], maxBoundsViscosity: 0.9, minZoom: 6,
  });
  lobbyMap.zoomControl.setPosition('topleft');
  addBaseTiles(lobbyMap);
  lobbyMapView = 'division';
  swapLobbyLayer();
  lobbyMap.fitBounds(BD_BOUNDS, { padding: [12, 12], animate: false });

  $$('#lobby-map-toggle [data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      lobbyMapView = btn.dataset.view;
      $$('#lobby-map-toggle [data-view]').forEach(b => {
        const active = b.dataset.view === lobbyMapView;
        b.style.background = active ? '#E31B6D' : 'transparent';
        b.style.color      = active ? '#fff'    : '#888';
      });
      swapLobbyLayer();
    });
  });

  const resetBtn = $('#lobby-map-reset');
  if (resetBtn) {
    L.DomEvent.on(resetBtn, 'click', e => {
      L.DomEvent.stopPropagation(e); L.DomEvent.preventDefault(e);
      lobbyMap.fitBounds(BD_BOUNDS, { padding: [12, 12] });
    });
  }
}

/* ================================================================
 * LOBBY CLUSTER LAYER (choropleth + labels)
 * ============================================================== */
async function preloadGeoJSON() {
  if (cachedGeoJSON) return;
  for (const url of [GEOJSON_URL, GEOJSON_URL_CDN]) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      cachedGeoJSON = await res.json();
      return;
    } catch (_) { /* try next URL */ }
  }
}

async function drawLobbyClusterLayer() {
  if (!lobbyMap) return;
  if (!cachedGeoJSON) await preloadGeoJSON();
  if (!cachedGeoJSON) {
    showLobbyDetail(`<div style="font-family:Manrope,sans-serif;font-size:11px;color:#888;text-align:center;padding:10px 0;">
      Geographic boundary data unavailable. <a href="#footprint" style="color:#E31B6D;font-weight:700;">Explore footprint →</a></div>`);
    return;
  }
  const NEUTRAL = '#CCCCCC'; // non-cluster districts — recedes so 5 clusters are clear
  const geoLayer = L.geoJSON(cachedGeoJSON, {
    style: feature => {
      const raw  = feature.properties.NAME_2 || feature.properties.name || feature.properties.ADM2_EN || feature.properties.DIST_NAME || '';
      const dist = resolveGeoName(raw);
      const cluster = dist ? getDistrictCluster(dist) : null;
      return { fillColor: cluster ? GEO_COLORS[cluster] : NEUTRAL, weight: 0.8, color: '#fff', fillOpacity: cluster ? 0.90 : 0.55 };
    },
    onEachFeature: (feature, lyr) => {
      const raw  = feature.properties.NAME_2 || feature.properties.name || feature.properties.ADM2_EN || feature.properties.DIST_NAME || '';
      const dist = resolveGeoName(raw);
      const cluster = dist ? getDistrictCluster(dist) : null;
      const fill = cluster ? GEO_COLORS[cluster] : NEUTRAL;
      const clusterLabel = cluster ? STRATEGIC_GEOS[cluster].label : 'Other';
      lyr.on('mouseover', e => {
        lyr.setStyle({ weight: 2, color: '#333', fillOpacity: 0.96 }); lyr.bringToFront();
        lyr.bindTooltip(`<b>${escapeHtml(dist || raw)}</b><br/><span style="color:${fill};font-weight:700;">${escapeHtml(clusterLabel)}</span>`,
          { className: 'brac-tip', sticky: true }).openTooltip(e.latlng);
      });
      lyr.on('mouseout', () => { geoLayer.resetStyle(lyr); lyr.closeTooltip(); });
      lyr.on('click', () => { if (cluster) showLobbyDetail(buildClusterDetailHtml(cluster)); });
    },
  }).addTo(lobbyMap);
  lobbyLayerGroup = geoLayer;
  // Cluster floating labels removed — choropleth colors + bottom legend are sufficient
  renderLobbyClusterLegend();
}

function addClusterLabels(map) {
  const allPoints  = getDistrictPoints();
  const distReach  = getDistrictReachMap();
  const labelGroup = L.layerGroup().addTo(map);
  for (const [key, geo] of Object.entries(STRATEGIC_GEOS)) {
    if (key === 'all' || !geo.districts?.length) continue;
    const pts = allPoints.filter(p => geo.districts.includes(p.name));
    if (!pts.length) continue;
    const lat  = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const lng  = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    const totalReach = pts.reduce((s, p) => s + (distReach.get(p.name) || 0), 0);
    const color = GEO_COLORS[key];
    const icon = L.divIcon({
      className: '',
      html: `<div style="background:${color};color:#fff;border-radius:8px;padding:4px 8px 3px;font-family:Manrope,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,0.28);cursor:pointer;white-space:nowrap;text-align:center;">
        <div style="font-size:10px;font-weight:800;line-height:1.2;">${escapeHtml(geo.label)}</div>
        <div style="font-size:8px;opacity:0.88;line-height:1.2;">${fmt(totalReach)} · ${geo.districts.length}d</div>
      </div>`,
      iconAnchor: [44, 18], iconSize: [88, 36],
    });
    L.marker([lat, lng], { icon, zIndexOffset: 1000 })
      .addTo(labelGroup)
      .on('click', () => showLobbyDetail(buildClusterDetailHtml(key)));
  }
  return labelGroup;
}

function renderLobbyClusterLegend() {
  const el = document.getElementById('lobby-cluster-legend');
  if (!el) return;
  const items = Object.entries(STRATEGIC_GEOS).filter(([k]) => k !== 'all').map(([k, v]) =>
    `<span style="display:inline-flex;align-items:center;gap:4px;">
      <span style="width:10px;height:10px;border-radius:50%;background:${GEO_COLORS[k]};flex-shrink:0;display:inline-block;"></span>
      <span style="font-family:Manrope,sans-serif;font-weight:600;color:#444;">${escapeHtml(v.label)}</span>
    </span>`
  );
  items.push(`<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:50%;background:#CCCCCC;flex-shrink:0;display:inline-block;border:1px solid #bbb;"></span><span style="font-family:Manrope,sans-serif;font-weight:600;color:#888;">Other</span></span>`);
  el.innerHTML = items.join('');
}

/* ================================================================
 * FOOTPRINT CHOROPLETH MAP
 * ============================================================== */
function renderChoropleth(map, geojson) {
  const reachM    = getDistrictReachMap();
  const womenM    = womenByDistrict(state.filtered);
  const geoFilter = state.filters.geo || 'all';

  function featureMeta(feature) {
    const raw  = feature.properties.NAME_2 || feature.properties.name || feature.properties.ADM2_EN || feature.properties.DIST_NAME || '';
    const dist = resolveGeoName(raw);
    const v    = dist ? (reachM.get(dist) || 0) : 0;
    const wp   = v ? Math.round((womenM.get(dist) || 0) / v * 100) : 0;
    return { dist, v, wp };
  }

  if (geoFilter === 'all') {
    // ── DEFAULT VIEW ─────────────────────────────────────────────
    // Layer 1: faint magenta territory wash — no borders, no mouse events
    L.geoJSON(geojson, {
      style:       () => ({ fillColor: '#E31B6D', fillOpacity: 0.07, weight: 0 }),
      interactive: false,
    }).addTo(map);

    // Layer 2: district border lines + hover tooltip + click → panel
    const borderLayer = L.geoJSON(geojson, {
      style: () => ({ fillOpacity: 0, weight: 0.7, color: '#CCCCCC', opacity: 1 }),
      onEachFeature: (feature, layer) => {
        const { dist, v, wp } = featureMeta(feature);
        if (!dist) return;
        layer.on('mouseover', e => {
          layer.setStyle({ weight: 2, color: '#AAAAAA' });
          layer.bindTooltip(
            `<b>${escapeHtml(dist)}</b><br/><span style="color:#E31B6D;font-weight:700;">${fmt(v)}</span> reached · ${wp}% women`,
            { className: 'brac-tip', sticky: true }
          ).openTooltip(e.latlng);
        });
        layer.on('mouseout', () => { borderLayer.resetStyle(layer); layer.closeTooltip(); });
        layer.on('click',    () => openPanel(dist));
      },
    }).addTo(map);

    footChoropleth = borderLayer;

  } else {
    // ── GEO FILTER VIEW ──────────────────────────────────────────
    // Active districts: zone theme color. Inactive: near-white.
    const color = GEO_COLORS[geoFilter] || '#E31B6D';
    const geoLayer = L.geoJSON(geojson, {
      style: feature => {
        const { dist } = featureMeta(feature);
        const active = dist && STRATEGIC_GEOS[geoFilter]?.districts?.includes(dist);
        return active
          ? { fillColor: color, fillOpacity: 0.60, weight: 1,   color: '#fff',  opacity: 1   }
          : { fillColor: '#F0F0F0', fillOpacity: 0.50, weight: 0.4, color: '#ddd',  opacity: 0.7 };
      },
      onEachFeature: (feature, layer) => {
        const { dist, v, wp } = featureMeta(feature);
        if (!dist) return;
        const active = STRATEGIC_GEOS[geoFilter]?.districts?.includes(dist);
        layer.on('mouseover', e => {
          if (active) layer.setStyle({ fillOpacity: 0.82, weight: 1.5 });
          layer.bindTooltip(
            `<b>${escapeHtml(dist)}</b><br/><span style="color:${active ? color : '#888'};font-weight:700;">${fmt(v)}</span> reached · ${wp}% women`,
            { className: 'brac-tip', sticky: true }
          ).openTooltip(e.latlng);
        });
        layer.on('mouseout', () => { geoLayer.resetStyle(layer); layer.closeTooltip(); });
        layer.on('click',    () => openPanel(dist));
      },
    }).addTo(map);

    footChoropleth = geoLayer;
  }

  if (state.filters.division) {
    const divBounds = getDivisionBounds(state.filters.division);
    if (divBounds) { setTimeout(() => map.fitBounds(divBounds, { padding: [40, 40] }), 120); return; }
  }
  try { map.fitBounds(footChoropleth.getBounds(), { padding: [20, 20] }); } catch (_) {}
}

/* ================================================================
 * DIVISION DOT LAYER — clean small circles, colored by division.
 * Replaces the noisy SVG pin/label layer on the footprint map.
 * ============================================================== */
function drawDivisionDotLayer(map, onClick) {
  const reachM  = getDistrictReachMap();
  const points  = getDistrictPoints();
  if (!points.length) return null;
  const geoFilter = state.filters.geo || 'all';
  const group   = L.layerGroup().addTo(map);

  // Pre-compute women reach once per layer draw
  const womenM = womenByDistrict(state.filtered);

  for (const p of points) {
    const v        = reachM.get(p.name) || 0;
    const fill     = DIVISION_DOT_COLORS[p.division] || '#888888';
    const isActive = geoFilter === 'all' || (STRATEGIC_GEOS[geoFilter]?.districts?.includes(p.name));

    const dot = L.circleMarker([p.lat, p.lng], {
      radius:      5,
      fillColor:   fill,
      color:       '#ffffff',
      weight:      1.5,
      fillOpacity: isActive ? 0.92 : 0.18,
      opacity:     isActive ? 1    : 0.25,
    }).addTo(group);

    // Tooltip on hover only — no always-visible labels
    const wp = v ? Math.round((womenM.get(p.name) || 0) / v * 100) : 0;
    dot.bindTooltip(
      `<b>${escapeHtml(p.name)}</b><span style="color:#888;"> · ${escapeHtml(p.division)}</span><br/>` +
      `<span style="color:${fill};font-weight:700;">${fmt(v)}</span> reached · ${wp}% women`,
      { className: 'brac-tip', direction: 'top', sticky: false }
    );

    dot.on('mouseover', () => dot.setStyle({ radius: 7, weight: 2, color: '#333' }));
    dot.on('mouseout',  () => dot.setStyle({ radius: 5, weight: 1.5, color: '#fff' }));
    if (onClick) dot.on('click', () => onClick(p.name));
  }
  return group;
}

function drawBubbleLayer(map, opts = {}) {
  const reachM    = getDistrictReachMap();
  const points    = getDistrictPoints();
  if (!points.length) return;
  const values    = points.map(p => reachM.get(p.name) || 0);
  const maxV      = Math.max(...values, 1);
  const minR      = opts.minR ?? (opts.mini ? 1.5 : 2);
  const maxR      = opts.maxR ?? (opts.mini ? 6   : 8);
  points.sort((a, b) => (reachM.get(b.name) || 0) - (reachM.get(a.name) || 0));
  const geoFilter = state.filters.geo || 'all';
  const group     = L.layerGroup().addTo(map);
  for (const p of points) {
    const v        = reachM.get(p.name) || 0;
    const r        = minR + Math.sqrt(v / maxV) * (maxR - minR);
    const fill     = colorForDistrict(p.name, geoFilter);
    const isActive = geoFilter === 'all' || (STRATEGIC_GEOS[geoFilter]?.districts?.includes(p.name));
    const m = L.circleMarker([p.lat, p.lng], {
      radius: r, fillColor: fill, color: '#ffffff', weight: 1,
      fillOpacity: isActive ? 0.88 : 0.15, opacity: isActive ? 1 : 0.25,
    }).addTo(group);
    if (!opts.mini) {
      const fem = sumWhere(state.raw.filter(rr => rr.district === p.name), isFemalePart);
      const wp  = v ? Math.round(fem / v * 100) : 0;
      m.bindTooltip(
        `<b>${escapeHtml(p.name)}</b> · <span style="color:#888;font-size:11px">${escapeHtml(p.division)}</span><br/>` +
        `<span style="color:${fill};font-weight:700;">${fmt(v)}</span> reached · ${wp}% women`,
        { className: 'brac-tip', direction: 'top', opacity: 1, sticky: true }
      );
    }
    if (opts.interactive) {
      m.on('mouseover', () => m.setStyle({ weight: 1.8, color: '#333' }));
      m.on('mouseout',  () => m.setStyle({ weight: 1,   color: '#fff' }));
      if (opts.onClick) m.on('click', () => opts.onClick(p.name));
    }
  }
  state.maps[map._container.id] = group;
}

function renderFootprintDivLegend() {
  const el = document.getElementById('footprint-div-legend');
  if (!el) return;
  const items = Object.entries(DIVISION_DOT_COLORS).map(([div, color]) =>
    `<span style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">
      <span style="width:8px;height:8px;border-radius:50%;background:${color};border:1.5px solid #fff;box-shadow:0 0 0 1px ${color}44;flex-shrink:0;display:inline-block;"></span>
      <span style="font-family:Manrope,sans-serif;font-size:10px;font-weight:600;color:#444;">${div}</span>
    </span>`
  );
  el.innerHTML = items.join('');
}

async function renderFootprintMap() {
  const gen = ++_footGen;
  const container = $('#footprint-map');
  if (!container) return;
  if (footMap) { footMap.remove(); footMap = null; }
  footMap = L.map(container, {
    zoomControl: true, attributionControl: false, scrollWheelZoom: false,
    maxBounds: [[20.00, 87.00], [27.20, 93.50]], maxBoundsViscosity: 0.9, minZoom: 6,
  }).setView([23.85, 90.30], 7);
  footMap.zoomControl.setPosition('topright');
  addBaseTiles(footMap);
  addLabelTiles(footMap);
  try {
    if (!cachedGeoJSON) {
      const ctrl  = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const res   = await fetch(GEOJSON_URL, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cachedGeoJSON = await res.json();
    }
    if (gen !== _footGen) return;
    renderChoropleth(footMap, cachedGeoJSON);
  } catch (e) {
    console.warn('Choropleth GeoJSON unavailable, dots only:', e.message);
  }
  if (gen !== _footGen) return;
  // District bubbles: magenta in default view, zone color in geo-filter view — circles are the primary data layer
  drawBubbleLayer(footMap, { interactive: true, onClick: openPanel });
  setTimeout(() => footMap?.invalidateSize(), 50);
  if (state.filters.division) {
    const divBounds = getDivisionBounds(state.filters.division);
    if (divBounds) setTimeout(() => footMap?.fitBounds(divBounds, { padding: [40, 40] }), 150);
  }
}

/* ================================================================
 * SERVICE POINTS MAP
 * ============================================================== */
async function renderServicePointsMap({ type = 'Branch Office', division = '', district = '', upazila = '' } = {}) {
  const container = $('#sp-map');
  if (!container) return;

  if (!cachedSPData) {
    try { cachedSPData = await (await fetch(SP_DATA_URL)).json(); }
    catch (e) { console.warn('SP data failed:', e); cachedSPData = []; }
  }

  if (!spMap) {
    spMap = L.map(container, {
      zoomControl: true, attributionControl: false,
      scrollWheelZoom: true, minZoom: 6, maxZoom: 16,
      maxBounds: [[20.00, 87.00], [27.20, 93.50]], maxBoundsViscosity: 0.9,
    }).setView([23.85, 90.30], 7);
    spMap.zoomControl.setPosition('topright');
    addBaseTiles(spMap);
    addLabelTiles(spMap);
    setTimeout(() => {
      spMap.invalidateSize();
      spMap.fitBounds(BD_BOUNDS, { padding: [24, 24], animate: false });
    }, 80);
  }

  if (spMarkerLayer) { spMap.removeLayer(spMarkerLayer); spMarkerLayer = null; }

  const filtered = cachedSPData.filter(p =>
    p.type === type &&
    (!division || p.division === division) &&
    (!district || p.district === district) &&
    (!upazila  || p.upazila  === upazila)
  );
  const countEl  = $('#sp-map-count');
  if (countEl) countEl.textContent = filtered.length.toLocaleString() + ' locations';

  const detailEl = $('#sp-detail-panel');
  if (!filtered.length) {
    if (detailEl) detailEl.innerHTML = `<p class="text-[13px] text-ink-muted text-center mt-10 px-4">No location data available for this service type yet.</p>`;
    return;
  }
  if (detailEl) detailEl.innerHTML = `<p class="text-[13px] text-ink-muted text-center mt-10 px-4">Click a marker on the map to see details.</p>`;

  spMarkerLayer = L.layerGroup().addTo(spMap);
  filtered.forEach(p => {
    const marker = L.circleMarker([p.lat, p.lon], {
      radius: 5, fillColor: '#E31B6D', color: '#fff', weight: 1, fillOpacity: 0.85,
    }).addTo(spMarkerLayer);

    marker.bindTooltip(
      `<b>${escapeHtml(p.name)}</b><br>${escapeHtml(p.upazila)}, ${escapeHtml(p.district)}`,
      { className: 'brac-tip', sticky: true }
    );

    marker.on('click', () => {
      spMarkerLayer.eachLayer(m => { if (m.setStyle) m.setStyle({ fillColor: '#E31B6D', radius: 5 }); });
      marker.setStyle({ fillColor: '#9d174d', radius: 7 });
      if (detailEl) detailEl.innerHTML = `
        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-2 mb-1">
            <span class="material-symbols-outlined text-magenta text-[18px]">business</span>
            <span class="text-[10px] tracking-[0.08em] uppercase font-bold text-ink-muted">${escapeHtml(p.type)}</span>
          </div>
          <h3 class="font-display text-[16px] font-semibold text-ink-soft leading-snug">${escapeHtml(p.name)}</h3>
          <div class="flex flex-col gap-2 text-[12px] text-ink-mid mt-1">
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Upazila</span><span>${escapeHtml(p.upazila)}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">District</span><span>${escapeHtml(p.district)}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Division</span><span>${escapeHtml(p.division)}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Run By</span><span>${escapeHtml(p.runBy)}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Services</span><span>${escapeHtml(p.services || '—')}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Code</span><span class="font-mono text-[11px]">${escapeHtml(p.code)}</span></div>
            <div class="flex gap-1"><span class="font-bold text-ink-soft w-20 shrink-0">Status</span><span class="text-success font-bold">${escapeHtml(p.status)}</span></div>
          </div>
        </div>`;
    });
  });
  // Zoom to filtered markers when a geo filter is active; otherwise fit to BD
  if ((division || district || upazila) && filtered.length) {
    const bounds = L.latLngBounds(filtered.map(p => [p.lat, p.lon]));
    spMap.fitBounds(bounds, { padding: [60, 60], maxZoom: 13 });
  } else if (!division && !district && !upazila) {
    spMap.fitBounds(BD_BOUNDS, { padding: [24, 24] });
  }
  setTimeout(() => spMap?.invalidateSize(), 60);
}
