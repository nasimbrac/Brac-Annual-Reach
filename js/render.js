'use strict';
(function(){ var s=document.getElementById('dbg-status'); if(s) s.textContent='✓ render.js loaded'; })();

/* ================================================================
 * STAMPS
 * ============================================================== */
function stampUpdated() {
  const t = timeAgo(state.lastUpdated);
  const s = $('#refresh-stamp');     if (s) s.textContent = t;
  const l = $('#lobby-stamp');       if (l) l.textContent = 'Updated ' + t;
  const f = $('#footer-stamp');      if (f) f.textContent = state.lastUpdated ? new Date(state.lastUpdated).toLocaleString() : '—';
}

function flashRefreshIndicator() { /* silent — no header chrome */ }

/* ================================================================
 * MOBILE RAIL TOGGLE — shared by Districts and Programmes
 * ============================================================== */
function bindMobileRailToggle(toggleId, closeId, panelId, labelId, currentLabel) {
  const toggle = document.getElementById(toggleId);
  const close  = document.getElementById(closeId);
  const panel  = document.getElementById(panelId);
  const label  = document.getElementById(labelId);
  if (label && currentLabel) label.textContent = currentLabel;
  toggle?.addEventListener('click', () => panel?.classList.toggle('open'));
  close?.addEventListener('click',  () => panel?.classList.remove('open'));
}

/* ================================================================
 * FILTER ROW
 * ============================================================== */
function filterRowHtml() {
  const pillars   = Object.keys(PILLAR_2030);
  const programmes = [...new Set(state.raw.map(r => r.programmes))].sort();
  const divisions  = [...new Set(state.raw.map(r => r.division))].sort();
  const districts  = [...new Set(state.raw.filter(r => !state.filters.division || r.division === state.filters.division).map(r => r.district))].sort();
  const opt = (label, val, sel) => `<option value="${escapeHtml(val)}"${sel === val ? ' selected' : ''}>${escapeHtml(label)}</option>`;
  const cls = 'filter-sel text-[12px] px-3 py-1.5 rounded-lg bg-white border border-border-soft text-ink-soft focus:outline-none focus:ring-2 focus:ring-magenta/30 focus:border-magenta';
  return `
    <select data-f="pillar" class="${cls}">
      <option value="">All Focus Areas</option>
      ${pillars.map(p => opt(spToSf(p) + ' — ' + (PILLAR_2030[p]?.short || p), p, state.filters.pillar)).join('')}
    </select>
    <select data-f="programme" class="${cls}">
      <option value="">All Programmes</option>
      ${programmes.map(p => opt(p, p, state.filters.programme)).join('')}
    </select>
    <select data-f="division" class="${cls}">
      <option value="">All Divisions</option>
      ${divisions.map(p => opt(p, p, state.filters.division)).join('')}
    </select>
    <select data-f="district" class="${cls}">
      <option value="">All Districts</option>
      ${districts.map(p => opt(p, p, state.filters.district)).join('')}
    </select>
    <button id="filter-reset" class="text-[11px] tracking-[0.06em] uppercase font-bold px-3 py-1.5 rounded-lg text-ink-mid hover:text-magenta hover:bg-magenta-tint transition flex items-center gap-1">
      <span class="material-symbols-outlined text-[16px]">refresh</span> Reset
    </button>`;
}

function bindFilterRow() {
  $$('.filter-sel').forEach(sel => sel.addEventListener('change', () => {
    state.filters[sel.dataset.f] = sel.value;
    if (sel.dataset.f === 'division') state.filters.district = '';
    state.filtered = applyFilters(state.raw, state.filters);
    renderRouteAgain();
  }));
  $('#filter-reset')?.addEventListener('click', () => {
    state.filters = { pillar: '', programme: '', division: '', district: '', geo: state.filters.geo };
    state.filtered = applyFilters(state.raw, state.filters);
    renderRouteAgain();
  });
}

/* ================================================================
 * RENDER — LOBBY
 * ============================================================== */
function renderLobby() {
  const d = state.raw;

  // Hero stats (count-up animated)
  countUp($('[data-stat="sdgs"]'),          activeSDGs(d));
  countUp($('[data-stat="regions"]'),       Object.keys(STRATEGIC_GEOS).filter(k => k !== 'all').length);
  countUp($('[data-stat="servicepoints"]'), totalServicePoints(d));
  countUp($('[data-stat="programmes"]'),    activeProgrammes(d));

  // KPI strip — all figures from Annual Report 2024-25
  countUp($('#kpi-reached'),    AR_2025.totalReach);
  countUp($('#kpi-women'),      AR_2025.womenReached);
  countUp($('#kpi-financial'),  AR_2025.financialInclusion);
  countUp($('#kpi-poverty'),    AR_2025.householdsGraduated);
  countUp($('#kpi-health'),     AR_2025.healthServices);
  // Card 3 ("1 in 7") is static HTML — no JS needed

  // Division summary (replaces top-5 districts)
  renderLobbyDivisionTable(d);

  // Programmes wheel
  const allProgs = [...reachByProgramme(d).entries()].sort((a, b) => b[1] - a[1]);
  const progLabels = allProgs.map(([c]) => c === 'Migration' ? 'MIGR' : c.slice(0, 4));
  const progReach  = allProgs.map(([, v]) => v);
  const progCodes  = allProgs.map(([c]) => c);
  const progColors15 = [
    '#4E79A7','#F28E2B','#E15759','#76B7B2','#59A14F',
    '#EDC948','#B07AA1','#FF9DA7','#9C755F','#1F77B4',
    '#D62728','#2CA02C','#9467BD','#8C564B','#17BECF',
  ];
  $('#lobby-top-programmes').innerHTML = `
    <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:4px 0;">
      <div style="position:relative;width:100%;max-width:340px;aspect-ratio:1;">
        <canvas id="lobby-prog-chart" style="position:absolute;inset:0;width:100%!important;height:100%!important;"></canvas>
        <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;line-height:1.25;">
          <div style="font-family:Newsreader,serif;font-size:34px;font-weight:700;color:#E31B6D;line-height:1;">15</div>
          <div style="font-family:Manrope,sans-serif;font-size:8px;font-weight:800;color:#888;letter-spacing:0.08em;text-transform:uppercase;margin-top:3px;">Programmes</div>
        </div>
      </div>
    </div>`;
  if (state.charts.lobbyProg) { state.charts.lobbyProg.destroy(); state.charts.lobbyProg = null; }
  const progCanvas = document.getElementById('lobby-prog-chart');
  if (progCanvas && typeof Chart !== 'undefined') {
    const progLabelPlugin = {
      id: 'progLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        if (!meta?.data?.length) return;
        const cx = (chart.chartArea.left + chart.chartArea.right) / 2;
        const cy = (chart.chartArea.top + chart.chartArea.bottom) / 2;
        meta.data.forEach((arc, i) => {
          const mid = (arc.startAngle + arc.endAngle) / 2;
          const r   = (arc.innerRadius + arc.outerRadius) / 2;
          const x   = cx + Math.cos(mid) * r;
          const y   = cy + Math.sin(mid) * r;
          ctx.save();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = 'bold 9.5px Manrope, system-ui, sans-serif';
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.fillText(progLabels[i], x, y - 5.5);
          ctx.font = '600 8px Manrope, system-ui, sans-serif';
          ctx.fillStyle = 'rgba(255,255,255,0.82)';
          ctx.fillText(fmt(progReach[i]), x, y + 6.5);
          ctx.restore();
        });
      },
    };
    state.charts.lobbyProg = new Chart(progCanvas, {
      type: 'doughnut',
      data: {
        labels: progCodes,
        datasets: [{ data: new Array(allProgs.length).fill(1), backgroundColor: progColors15.slice(0, allProgs.length), borderWidth: 3, borderColor: '#ffffff', hoverOffset: 5 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '52%',
        animation: { duration: 600 },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ` ${progCodes[ctx.dataIndex]}: ${fmt(progReach[ctx.dataIndex])}` } },
        },
        onClick: (_, els) => { if (els.length) { state.selectedProgramme = progCodes[els[0].index]; location.hash = '#programmes'; } },
      },
      plugins: [progLabelPlugin],
    });
  }

  // Pillar mini bars
  const reachSP = reachByPillar(d);
  const maxSP   = Math.max(...reachSP.values(), 1);
  $('#lobby-pillars').innerHTML = Object.entries(PILLAR_2030).map(([sp, meta]) => {
    const v   = reachSP.get(sp) || 0;
    const pct = (v / maxSP) * 100;
    return `
      <div>
        <div class="flex justify-between items-baseline mb-1">
          <span class="text-[12px] font-bold text-ink-soft">${spToSf(sp)} — ${escapeHtml(meta.short)}</span>
          <span class="text-[11px] text-ink-mid tabular">${fmt(v)}</span>
        </div>
        <div class="w-full h-1.5 bg-surface-low rounded-full overflow-hidden">
          <div class="bar-fill h-1.5 rounded-full" style="--w:${pct.toFixed(1)}%;background:${meta.color};"></div>
        </div>
      </div>`;
  }).join('');
  requestAnimationFrame(() => $$('#lobby-pillars .bar-fill').forEach(b => b.classList.add('animate')));

  // SDG mini grid — hover handled by CSS on .sdg-tile, not inline handlers
  const sdgReach = reachBySDG(d);
  $('#lobby-sdg-grid').innerHTML = Object.keys(SDG_META).map(k => {
    const m     = SDG_META[k];
    const v     = sdgReach.get(k) || 0;
    const label = v > 0 ? `SDG ${m.num} · ${m.short} · ${fmt(v)} reached` : `SDG ${m.num} · ${m.short} — not yet tracked`;
    return `<div class="sdg-tile" title="${escapeHtml(label)}">
      <img src="./sdg-icons/sdg-${m.num}.png" alt="SDG ${m.num}" loading="lazy"
           style="width:100%;height:auto;border-radius:4px;display:block;" />
    </div>`;
  }).join('');

  // Trust / data quality strip
  const noOut     = districtsWithoutOutcomes(d).length;
  const tp        = totalParticipants(d);
  const wp        = womenReached(d);
  const womenPct  = tp ? Math.round(wp / tp * 100) : 0;
  const ungendered = tp - wp - menReached(d);

  renderLobbyMap();

  const healthCard = document.getElementById('kpi-health-card');
  if (healthCard && !healthCard.dataset.navBound) {
    healthCard.dataset.navBound = '1';
    healthCard.addEventListener('click', e => {
      e.preventDefault();
      state.selectedProgramme = 'BHP';
      location.hash = '#programmes';
    });
  }
}

/* ================================================================
 * LOBBY DIVISION TABLE — compact 3-col summary for home page card
 * ============================================================== */
function renderLobbyDivisionTable(d) {
  const el = $('#lobby-division-table');
  if (!el) return;
  const tbl = divisionTable(d);
  el.innerHTML = `
    <table class="w-full text-left" style="font-family:Manrope,sans-serif;">
      <thead>
        <tr style="font-size:9px;text-transform:uppercase;letter-spacing:0.08em;color:#888;border-bottom:1px solid #E5E5E5;">
          <th style="padding:6px 4px 6px 4px;font-weight:700;">Division</th>
          <th style="padding:6px 4px;font-weight:700;text-align:right;">Participants</th>
          <th style="padding:6px 4px;font-weight:700;text-align:right;">Women</th>
          <th style="padding:6px 4px;font-weight:700;text-align:right;">Households</th>
          <th style="padding:6px 4px;font-weight:700;text-align:right;">Students</th>
        </tr>
      </thead>
      <tbody>
        ${tbl.map((r, i) => `
          <tr style="border-top:${i ? '1px solid #F0F0F0' : 'none'};">
            <td style="padding:5px 4px;font-size:12px;font-weight:600;color:#27171b;">${escapeHtml(r.division)}</td>
            <td style="padding:5px 4px;font-size:12px;font-weight:700;color:#E31B6D;text-align:right;font-variant-numeric:tabular-nums;">${fmt(r.participants)}</td>
            <td style="padding:5px 4px;font-size:12px;color:#5b3f45;text-align:right;">${fmtPct(r.womenPct)}</td>
            <td style="padding:5px 4px;font-size:12px;color:#5b3f45;text-align:right;">${fmt(r.households)}</td>
            <td style="padding:5px 4px;font-size:12px;color:#5b3f45;text-align:right;">${fmt(r.students)}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

/* ================================================================
 * FOOTPRINT DISTRICT TABLE — sortable, filterable district summary
 * ============================================================== */
let _distSortAsc = false;  // false = top (highest first)
let _distCluster = 'all';
let _distSearch  = '';

function renderDistrictTable() {
  const el = $('#footprint-dist-table');
  if (!el) return;
  const d = state.filtered;

  const reachM  = reachByDistrict(d);
  const womenM  = womenByDistrict(d);
  const progsM  = groupSum(d, r => r.district, r => isTotalPart(r) && (r.value || 0) > 0);

  // Unique districts with their division
  const seen = new Map();
  for (const r of state.raw) {
    if (!seen.has(r.district)) seen.set(r.district, r.division);
  }

  let rows = [...seen.entries()].map(([dist, div]) => {
    const reach   = reachM.get(dist) || 0;
    const women   = womenM.get(dist) || 0;
    const cluster = getDistrictCluster(dist);
    const clusterLabel = cluster ? STRATEGIC_GEOS[cluster]?.label : 'Other';
    const progCount = new Set(
      d.filter(r => r.district === dist && (r.value || 0) > 0).map(r => r.programmes)
    ).size;
    return { dist, div, reach, womenPct: reach ? (women / reach) * 100 : 0, cluster, clusterLabel, progCount };
  });

  // Filter by cluster
  if (_distCluster && _distCluster !== 'all') {
    rows = rows.filter(r => r.cluster === _distCluster);
  }
  // Filter by search
  if (_distSearch) {
    const q = _distSearch.toLowerCase();
    rows = rows.filter(r => r.dist.toLowerCase().includes(q) || r.div.toLowerCase().includes(q));
  }
  // Sort
  rows.sort((a, b) => _distSortAsc ? a.reach - b.reach : b.reach - a.reach);

  if (!rows.length) {
    el.innerHTML = `<tr><td colspan="6" class="px-4 py-6 text-center text-[12px] text-ink-muted">No districts match the current filters.</td></tr>`;
    return;
  }

  const clusterColors = { coastal:'#0891B2', haor:'#1D4ED8', char:'#D97706', barind:'#15803D', cht:'#7C3AED' };
  el.innerHTML = rows.map(r => `
    <tr class="border-t border-border-soft hover:bg-magenta-tint transition cursor-pointer dist-row" data-district="${escapeHtml(r.dist)}">
      <td class="px-4 py-2.5 font-semibold text-ink-soft">${escapeHtml(r.dist)}</td>
      <td class="px-4 py-2.5 text-ink-muted text-[12px]">${escapeHtml(r.div)}</td>
      <td class="px-4 py-2.5">
        ${r.cluster ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded" style="background:${clusterColors[r.cluster] || '#E31B6D'}20;color:${clusterColors[r.cluster] || '#E31B6D'};">${escapeHtml(r.clusterLabel)}</span>` : '<span class="text-[10px] text-ink-faint">—</span>'}
      </td>
      <td class="px-4 py-2.5 text-right font-display font-bold text-magenta tabular">${fmt(r.reach)}</td>
      <td class="px-4 py-2.5 text-right tabular text-ink-mid">${fmtPct(r.womenPct)}</td>
      <td class="px-4 py-2.5 text-right tabular text-ink-mid">${r.progCount}</td>
    </tr>`).join('');

  // Click row → open district slide-in panel
  $$('#footprint-dist-table .dist-row').forEach(row => {
    row.addEventListener('click', () => openPanel(row.dataset.district));
  });
}

function bindDistrictTableControls() {
  $('#dist-sort-top')?.addEventListener('click', () => {
    _distSortAsc = false;
    $('#dist-sort-top').style.cssText = 'background:#E31B6D;color:#fff;';
    $('#dist-sort-bot').style.cssText = 'background:transparent;color:#888;';
    renderDistrictTable();
  });
  $('#dist-sort-bot')?.addEventListener('click', () => {
    _distSortAsc = true;
    $('#dist-sort-bot').style.cssText = 'background:#E31B6D;color:#fff;';
    $('#dist-sort-top').style.cssText = 'background:transparent;color:#888;';
    renderDistrictTable();
  });
  $('#dist-cluster-filter')?.addEventListener('change', e => {
    _distCluster = e.target.value;
    renderDistrictTable();
  });
  $('#dist-table-search')?.addEventListener('input', e => {
    _distSearch = e.target.value;
    renderDistrictTable();
  });
}

/* ================================================================
 * RENDER — FOOTPRINT
 * ============================================================== */
function renderFootprint() {
  const d = state.filtered;
  const noActiveFilters = !state.filters.pillar && !state.filters.programme &&
                          !state.filters.division && !state.filters.district &&
                          state.filters.geo === 'all';
  $('#footprint-total').textContent = fmt(noActiveFilters ? AR_2025.totalReach : totalParticipants(d));
  $('#footprint-filters').innerHTML = filterRowHtml();
  bindFilterRow();

  // Geo pills
  $('#geo-pills').innerHTML = Object.entries(STRATEGIC_GEOS).map(([k, v]) => {
    const col    = GEO_COLORS[k] || '#E31B6D';
    const active = state.filters.geo === k;
    const style  = active
      ? `background:${col};color:#fff;border-color:${col};`
      : `background:transparent;color:#555;border-color:${col};`;
    return `<button data-geo="${k}" aria-pressed="${active}"
      class="geo-pill text-[11px] tracking-[0.06em] uppercase font-bold px-3 py-1.5 rounded-full border-2 transition-all"
      style="${style}">${escapeHtml(v.label)}</button>`;
  }).join('');
  $$('#geo-pills [data-geo]').forEach(b => b.addEventListener('click', () => {
    state.filters.geo = b.dataset.geo;
    state.filtered = applyFilters(state.raw, state.filters);
    renderFootprint();
  }));
  updateGeoSummary();

  // Pillar bars with target markers
  const reachSP = reachByPillar(d);
  const tot     = totalParticipants(d);
  $('#footprint-pillars').innerHTML = Object.entries(PILLAR_2030).map(([sp, meta]) => {
    const v       = reachSP.get(sp) || 0;
    const pct     = tot ? (v / tot * 100) : 0;
    const targPct = meta.target ? Math.min(100, (v / meta.target) * 100) : 0;
    return `
      <div>
        <div class="flex justify-between items-baseline mb-1">
          <span class="text-[12px] font-bold text-ink-soft">${spToSf(sp)} — ${escapeHtml(meta.short)}</span>
          <span class="text-[11px] text-ink-mid tabular">${fmt(v)}</span>
        </div>
        <div class="relative w-full h-2.5 bg-surface-low rounded-full overflow-hidden">
          <div class="bar-fill h-2.5 rounded-full" style="--w:${pct.toFixed(1)}%;background:${meta.color};"></div>
          ${meta.target ? `<div class="absolute top-0 bottom-0 w-px bg-ink/40" style="left:${targPct}%;" title="2030 target: ${meta.targetLabel}"></div>` : ''}
        </div>
        <div class="flex justify-between text-[10px] text-ink-faint mt-1">
          <span>${fmtPct(targPct)} of ${escapeHtml(meta.targetLabel)}</span>
          <span>${meta.target ? fmt(meta.target) + ' target' : ''}</span>
        </div>
      </div>`;
  }).join('');
  requestAnimationFrame(() => $$('#footprint-pillars .bar-fill').forEach(b => b.classList.add('animate')));

  renderFootprintMap().catch(e => console.warn('Footprint map error:', e));
  renderDistrictTable();
  bindDistrictTableControls();
}

function updateGeoSummary() {
  const g = STRATEGIC_GEOS[state.filters.geo];
  if (!g) return;
  let summary = '';
  if (state.filters.geo === 'all') {
    const allFiltersOff = !state.filters.pillar && !state.filters.programme &&
                          !state.filters.division && !state.filters.district;
    const displayTotal  = allFiltersOff ? AR_2025.totalReach : totalParticipants(state.filtered);
    summary = `<span class="font-bold text-ink-soft">${fmt(displayTotal)}</span> people reached across <span class="font-bold text-ink-soft">${activeDistricts(state.filtered)}</span> districts.`;
  } else {
    const rows    = state.filtered.filter(r => g.districts.includes(r.district));
    const reach   = sumWhere(rows, isTotalPart);
    const fem     = sumWhere(rows, isFemalePart);
    const wPct    = reach ? Math.round(fem / reach * 100) : 0;
    summary = `<span class="font-bold text-magenta-deep">${escapeHtml(g.label)}:</span> <span class="font-bold text-ink-soft">${fmt(reach)}</span> reached · <span class="font-bold text-ink-soft">${wPct}%</span> women · <span class="font-bold text-ink-soft">${g.districts.length}</span> districts. <span class="text-ink-muted">${escapeHtml(g.description || '')}</span>`;
  }
  $('#geo-summary').innerHTML = summary;
}

window._selectGeo = function(key) {
  state.filters.geo = key === state.filters.geo ? 'all' : key;
  state.filtered = applyFilters(state.raw, state.filters);
  renderFootprint();
};

window._goToDivision = function(divName) {
  state.filters.division = divName;
  state.filtered = applyFilters(state.raw, state.filters);
  location.hash = '#footprint';
};

window._goToCluster = function(key) {
  state.filters.geo      = key;
  state.filters.division = '';
  state.filtered = applyFilters(state.raw, state.filters);
  location.hash = '#footprint';
};

/* ================================================================
 * RENDER — PROGRAMMES
 * ============================================================== */
function renderProgrammes() {
  const d          = state.filtered;
  const reach      = reachByProgramme(d);
  const all        = [...new Set(state.raw.map(r => r.programmes))];
  const filterText = ($('#prog-search')?.value || '').toLowerCase();

  const list = all.map(code => ({
    code, name: PROGRAMME_NAMES[code] || code, reach: reach.get(code) || 0,
  })).filter(p =>
    !filterText || p.code.toLowerCase().includes(filterText) || p.name.toLowerCase().includes(filterText)
  ).sort((a, b) => b.reach - a.reach);

  if (!state.selectedProgramme || !all.includes(state.selectedProgramme)) {
    state.selectedProgramme = list[0]?.code || all[0];
  }

  const dropdown = document.getElementById('prog-dropdown');
  if (dropdown) {
    dropdown.innerHTML = list.length ? list.map(p => `
      <button data-code="${escapeHtml(p.code)}"
        class="w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-magenta-tint transition-colors ${p.code === state.selectedProgramme ? 'bg-magenta-pale' : ''}">
        <span class="flex items-center gap-2 min-w-0">
          <span class="material-symbols-outlined text-[17px] text-magenta shrink-0">${PROGRAMME_ICONS[p.code] || 'apps'}</span>
          <span class="text-[13px] font-medium text-ink-soft truncate">${escapeHtml(p.name)}</span>
        </span>
        <span class="text-[11px] text-ink-muted tabular shrink-0">${fmt(p.reach)}</span>
      </button>`).join('')
      : `<div class="px-4 py-5 text-[13px] text-ink-muted text-center">No programmes match</div>`;

    dropdown.querySelectorAll('[data-code]').forEach(btn => {
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        state.selectedProgramme = btn.dataset.code;
        const inp = document.getElementById('prog-search');
        if (inp) inp.value = PROGRAMME_NAMES[btn.dataset.code] || btn.dataset.code;
        dropdown.classList.add('hidden');
        renderProgrammeDetail();
      });
    });
  }

  const inp = document.getElementById('prog-search');
  if (inp && document.activeElement !== inp) {
    inp.value = state.selectedProgramme ? (PROGRAMME_NAMES[state.selectedProgramme] || state.selectedProgramme) : '';
  }

  renderProgrammeDetail();
}

function renderProgrammeDetail() {
  const el   = $('#prog-detail');
  if (!el) return;
  const code = state.selectedProgramme;
  if (!code) { el.innerHTML = ''; return; }
  const p = programmeProfile(state.filtered, code);
  if (!p) { el.innerHTML = `<div class="text-ink-muted py-12 text-center text-[14px]">No data for this programme under the current filters. Try resetting filters.</div>`; return; }

  // Use AR 2025 override when available — data.json is incomplete for some programmes
  const arProg    = AR_2025_PROG[code];
  const dispReach = arProg ? arProg.reach : p.reach;
  const dispUnit  = arProg?.unit || null;
  const arSource  = arProg ? `<span class="text-[9px] tracking-[0.08em] uppercase font-bold px-1.5 py-0.5 rounded bg-magenta-pale text-magenta-deep ml-1">AR 2025</span>` : '';

  // Icon map for AR extra metric labels
  const EXTRA_ICONS = {
    'Maternal Care':              'pregnant_woman',
    'NCD Screened':               'monitor_heart',
    'Eye Care':                   'visibility',
    'Disease Diagnostics':        'science',
    'Safe Deliveries':            'pregnant_woman',
    'TB Tested':                  'biotech',
    'TB Treated':                 'medication',
    'Malaria Tested':             'water_drop',
    'Malaria Confirmed':          'local_hospital',
    'BLBC Rehab':                 'accessibility',
    'Retention Rate':             'trending_up',
    'Graduates':                  'emoji_events',
    'Direct Service Access':      'account_balance_wallet',
    "Women's Financial Literacy": 'menu_book',
    'HH Preparedness':            'home',
    'Early Warning HH':           'warning',
    'Relief HH':                  'volunteer_activism',
    'Workplace Safety':           'security',
  };

  // Each AR extra becomes a full sibling card — no sub-cards inside People Reached
  const extraCardsHtml = (arProg?.extras || []).map(e => {
    const isRate = e.label === 'Retention Rate';
    const valStr = isRate ? e.value + '%' : fmt(e.value);
    const icon   = EXTRA_ICONS[e.label] || 'bar_chart';
    if (e.highlight) {
      return `
        <div class="rounded-xl p-4 shadow-card card-hover flex flex-col gap-1" style="background:#D1FAE5;border:1px solid #6EE7B7;">
          <div class="flex items-center gap-1.5 mb-1">
            <span class="material-symbols-outlined text-[18px]" style="color:#065F46;">${icon}</span>
            <div class="text-[10px] tracking-[0.10em] uppercase font-bold" style="color:#065F46;">${escapeHtml(e.label)}</div>
          </div>
          <div class="font-display text-[28px] font-bold tabular" style="color:#065F46;">${escapeHtml(valStr)}</div>
          <div class="text-[11px] mt-0.5" style="color:#059669;">${escapeHtml(e.note)}</div>
        </div>`;
    }
    return `
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover flex flex-col gap-1">
        <div class="flex items-center gap-1.5 mb-1">
          <span class="material-symbols-outlined text-magenta text-[18px]">${icon}</span>
          <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">${escapeHtml(e.label)}</div>
        </div>
        <div class="font-display text-[28px] font-bold text-ink-soft tabular">${escapeHtml(valStr)}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">${escapeHtml(e.note)}</div>
      </div>`;
  }).join('');

  const sdgSource  = arProg?.sdgAlignment || null;
  const sdgCount   = sdgSource ? sdgSource.length : p.sdgs.length;
  const sdgsHtml   = sdgSource
    ? sdgSource.map(a => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-white text-[10px] font-bold" style="background:${a.color};">${a.sdg.replace('SDG ','')}</span>`).join('')
    : p.sdgs.map(s => { const m = SDG_META[s] || { num:'?', color:'#999' }; return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-white text-[10px] font-bold" style="background:${m.color};">${m.num}</span>`; }).join('');

  const chainList = (items) => items.length
    ? items.map(it => `<li class="flex gap-2 items-start text-[13px] text-ink-mid leading-snug"><span class="material-symbols-outlined text-magenta text-[16px] mt-0.5 shrink-0">check_circle</span><span><span class="font-medium text-ink-soft">${fmt(it.value)}</span> · ${escapeHtml(it.name)}</span></li>`).join('')
    : `<li class="text-[12px] text-ink-faint italic">Not yet tracked for this filter</li>`;

  el.innerHTML = `
    <div class="flex items-start gap-4">
      <div class="w-14 h-14 rounded-xl bg-magenta-pale text-magenta-deep flex items-center justify-center shrink-0">
        <span class="material-symbols-outlined ms-fill" style="font-size:28px;">${p.icon}</span>
      </div>
      <div class="flex-1 min-w-0">
        <div class="text-[11px] tracking-[0.10em] uppercase font-bold text-ink-muted">Programme</div>
        <div class="flex items-center gap-3 flex-wrap mt-0.5">
          <h2 class="font-display text-[30px] font-semibold text-ink-soft leading-tight">${escapeHtml(p.code)} — ${escapeHtml(p.name)}</h2>
          ${code === 'MF' ? `
          <a href="./mf/" target="_blank"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-soft hover:border-ink-mid bg-white hover:bg-surface-low text-ink-soft text-[12px] font-semibold tracking-[0.02em] transition whitespace-nowrap">
            Details
            <span class="material-symbols-outlined text-[15px]">arrow_forward</span>
          </a>` : ''}
        </div>
        <p class="text-[13px] text-ink-mid mt-2 max-w-2xl leading-relaxed">${escapeHtml(p.description)}</p>
        <p class="text-[12px] text-ink-muted mt-1">${escapeHtml(p.pillar || 'Strategic focus not yet classified')}</p>
      </div>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 stagger">

      <!-- Base card 1: Reach -->
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted flex items-center gap-1">${dispUnit ? 'Households Reached' : 'People Reached'}${arSource}</div>
        <div class="font-display text-[28px] font-bold text-magenta tabular mt-1">${fmt(dispReach)}${dispUnit ? `<span class="text-[14px] font-bold ml-1">${escapeHtml(dispUnit)}</span>` : ''}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">${fmtFull(dispReach)} ${dispUnit || 'total'}</div>
      </div>

      <!-- Base card 2: Women -->
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Women &amp; Girls</div>
        <div class="font-display text-[28px] font-bold text-ink-soft tabular mt-1">${fmtPct(p.womenPct)}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">${fmt(p.women)} reached</div>
      </div>

      <!-- Base card 3: Districts -->
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Districts Active</div>
        <div class="font-display text-[28px] font-bold text-ink-soft tabular mt-1">${p.districtsActive}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">of 64 districts</div>
      </div>

      <!-- Base card 4: SDGs -->
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">SDGs Aligned</div>
        <div class="font-display text-[28px] font-bold text-sdg-blue tabular mt-1">${sdgCount}</div>
        <div class="flex gap-1 mt-1.5 flex-wrap">${sdgsHtml || '<span class="text-[10px] text-ink-faint">—</span>'}</div>
        ${sdgSource ? `<div class="flex flex-col gap-1 mt-2">${sdgSource.map(a=>`<div class="text-[10px] text-ink-muted leading-snug"><span class="font-bold" style="color:${a.color};">${a.sdg}</span> ${escapeHtml(a.short)}</div>`).join('')}</div>` : ''}
      </div>

      <!-- AR extra cards — each metric gets its own full card -->
      ${extraCardsHtml}

    </div>

    ${sdgSource ? `
    <div class="bg-white border border-border-soft rounded-2xl shadow-card p-5">
      <div class="text-[11px] tracking-[.08em] uppercase font-bold text-ink-muted mb-3">SDG Alignment Context</div>
      <div class="flex flex-col gap-2.5">
        ${sdgSource.map(a=>`
        <div class="flex items-start gap-2.5">
          <span class="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-white text-[10px] font-bold whitespace-nowrap" style="background:${a.color};">${a.sdg}</span>
          <span class="text-[13px] text-ink-mid leading-relaxed">${escapeHtml(a.note)}</span>
        </div>`).join('')}
      </div>
    </div>` : ''}

    ${arProg?.highlights?.length ? `
    <div class="bg-white border border-border-soft rounded-2xl shadow-card p-5">
      <div class="text-[11px] tracking-[.08em] uppercase font-bold text-ink-muted mb-3">Additional Impact Metrics</div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        ${arProg.highlights.map(h=>`
        <div class="bg-surface-low border border-border-soft rounded-xl p-3">
          <div class="flex items-center gap-1.5 mb-1">
            <span class="material-symbols-outlined text-magenta text-[17px]">${h.icon}</span>
            <div class="text-[10px] tracking-[.08em] uppercase font-bold text-ink-muted">${escapeHtml(h.label)}</div>
          </div>
          <div class="font-display text-[22px] font-bold text-ink-soft tabular">${fmt(h.value)}</div>
          <div class="text-[10px] text-ink-muted mt-0.5 leading-snug">${escapeHtml(h.note)}</div>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <div>
      <h3 class="font-display text-[20px] font-semibold text-ink-soft mb-1">Operational Logic</h3>
      <p class="text-[13px] text-ink-mid mb-4">What resources go in, what activities happen, and what changes result.</p>
      <div class="bg-white border border-border-soft rounded-2xl shadow-card p-6">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          <div class="hidden md:block absolute top-5 left-[16.6%] right-[16.6%] h-px bg-gradient-to-r from-transparent via-magenta/40 to-transparent"></div>
          <div class="relative">
            <div class="flex items-center gap-2 mb-3">
              <div class="w-9 h-9 rounded-full bg-surface-low border border-border-soft flex items-center justify-center"><span class="material-symbols-outlined text-ink-mid">login</span></div>
              <h4 class="font-display text-[15px] font-semibold text-ink-soft">Inputs</h4>
            </div>
            <ul class="flex flex-col gap-2.5">${chainList(p.topInputs)}</ul>
          </div>
          <div class="relative">
            <div class="flex items-center gap-2 mb-3">
              <div class="w-9 h-9 rounded-full bg-magenta-pale flex items-center justify-center"><span class="material-symbols-outlined text-magenta-deep">swap_horiz</span></div>
              <h4 class="font-display text-[15px] font-semibold text-ink-soft">Outputs</h4>
            </div>
            <ul class="flex flex-col gap-2.5">${chainList(p.topOutputs)}</ul>
          </div>
          <div class="relative">
            <div class="flex items-center gap-2 mb-3">
              <div class="w-9 h-9 rounded-full bg-magenta text-white flex items-center justify-center"><span class="material-symbols-outlined">flag</span></div>
              <h4 class="font-display text-[15px] font-semibold text-ink-soft">Outcomes</h4>
            </div>
            <ul class="flex flex-col gap-2.5">${chainList(p.topOutcomes)}</ul>
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div class="lg:col-span-2 bg-white border border-border-soft rounded-2xl shadow-card p-5">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-display text-[18px] font-semibold text-ink-soft">Top Districts</h3>
          <span class="text-[11px] tracking-[0.10em] uppercase font-bold text-ink-muted">${p.districtsActive} active</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          ${p.districtReach.slice(0, 10).map(dr => `
            <button data-district="${escapeHtml(dr.district)}" class="prog-dist-jump flex justify-between items-center px-3 py-2 rounded-lg border border-border-soft hover:bg-magenta-tint hover:border-magenta-pale transition text-left">
              <span class="text-[13px] text-ink-soft truncate">${escapeHtml(dr.district)}</span>
              <span class="text-[11px] text-magenta font-bold tabular shrink-0 ml-2">${fmt(dr.reach)}</span>
            </button>`).join('')}
        </div>
      </div>
      <div class="bg-white border border-border-soft rounded-2xl shadow-card p-5">
        <h3 class="font-display text-[18px] font-semibold text-ink-soft mb-2">Service Categories</h3>
        <p class="text-[12px] text-ink-muted mb-3">Types of services delivered under this programme.</p>
        <div class="flex flex-wrap gap-1.5">
          ${p.serviceCategories.map(c => `<span class="px-2.5 py-1 rounded-full bg-surface-low border border-border-soft text-[11px] text-ink-mid">${escapeHtml(c)}</span>`).join('')}
        </div>
      </div>
    </div>
  `;

  $$('#prog-detail .prog-dist-jump', el).forEach(b => b.addEventListener('click', () => {
    state.selectedDistrict = b.dataset.district;
    location.hash = '#districts';
  }));
}

/* ================================================================
 * RENDER — DISTRICTS
 * ============================================================== */
function renderDistricts() {
  const d           = state.filtered;
  const reach       = reachByDistrict(d);
  const filterText  = ($('#dist-search')?.value || '').toLowerCase();
  const allDistRows = [...new Set(state.raw.map(r => r.district))];

  const byDiv = new Map();
  for (const name of allDistRows) {
    const sample = state.raw.find(r => r.district === name);
    if (!sample) continue;
    const div = sample.division;
    if (!byDiv.has(div)) byDiv.set(div, []);
    byDiv.get(div).push({ name, division: div, reach: reach.get(name) || 0 });
  }
  const sortedDivs = [...byDiv.entries()].sort((a, b) =>
    b[1].reduce((s, d) => s + d.reach, 0) - a[1].reduce((s, d) => s + d.reach, 0)
  );

  if (!state.selectedDistrict || !allDistRows.includes(state.selectedDistrict)) {
    state.selectedDistrict = allDistRows.sort((a, b) => (reach.get(b) || 0) - (reach.get(a) || 0))[0];
  }

  const dropdown = document.getElementById('dist-dropdown');
  if (dropdown) {
    const sections = sortedDivs.map(([div, rows]) => {
      const filtered = rows.filter(r => !filterText || r.name.toLowerCase().includes(filterText)).sort((a, b) => b.reach - a.reach);
      if (!filtered.length) return '';
      return `<div>
        <div class="px-3 pt-2.5 pb-1 text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted bg-surface-low sticky top-0">${escapeHtml(div)}</div>
        ${filtered.map(r => `
          <button data-district="${escapeHtml(r.name)}"
            class="w-full text-left px-3 py-2 flex justify-between items-center hover:bg-magenta-tint transition-colors ${r.name === state.selectedDistrict ? 'bg-magenta-pale' : ''}">
            <span class="text-[13px] text-ink-soft">${escapeHtml(r.name)}</span>
            <span class="text-[11px] text-ink-muted tabular">${fmt(r.reach)}</span>
          </button>`).join('')}
      </div>`;
    }).join('');
    dropdown.innerHTML = sections || `<div class="px-4 py-5 text-[13px] text-ink-muted text-center">No districts match</div>`;

    dropdown.querySelectorAll('[data-district]').forEach(btn => {
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        state.selectedDistrict = btn.dataset.district;
        const inp = document.getElementById('dist-search');
        if (inp) inp.value = btn.dataset.district;
        dropdown.classList.add('hidden');
        renderDistrictDetail();
      });
    });
  }

  const inp = document.getElementById('dist-search');
  if (inp && document.activeElement !== inp) {
    inp.value = state.selectedDistrict || '';
  }

  renderDistrictDetail();
}

function renderDistrictDetail() {
  const el   = $('#dist-detail');
  if (!el) return;
  const name = state.selectedDistrict;
  if (!name) { el.innerHTML = ''; return; }
  const p = districtProfile(state.filtered, name);
  if (!p) { el.innerHTML = `<div class="text-ink-muted py-12 text-center text-[14px]">No data for this district under current filters. Try resetting filters.</div>`; return; }

  const pillarChips = p.pillarsActive.map(sp => {
    const meta = PILLAR_2030[sp];
    return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium" style="background:${meta?.color || '#E31B6D'}22;border-color:${meta?.color || '#E31B6D'}44;color:${meta?.color || '#E31B6D'};"><span class="material-symbols-outlined text-[14px]">${meta?.icon || 'flag'}</span>${spToSf(sp)}${meta ? ' — ' + escapeHtml(meta.short) : ''}</span>`;
  }).join('');

  const chainList = (items) => items.length
    ? items.map(it => `<li class="flex items-start gap-2 text-[13px] text-ink-mid leading-snug"><span class="text-magenta mt-0.5">•</span><span><span class="font-medium text-ink-soft tabular">${fmt(it.value)}</span> · ${escapeHtml(it.name)}</span></li>`).join('')
    : `<li class="text-[12px] text-ink-faint italic">Not yet tracked</li>`;

  el.innerHTML = `
    <div class="pb-4 border-b border-border-soft">
      <div class="text-[11px] tracking-[0.10em] uppercase font-bold text-ink-muted">${escapeHtml(p.division)} Division</div>
      <h2 class="font-display text-[34px] font-semibold text-ink-soft leading-tight">${escapeHtml(p.name)}</h2>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">People Reached</div>
        <div class="font-display text-[28px] font-bold text-magenta tabular mt-1">${fmt(p.reach)}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">${fmtFull(p.reach)}</div>
      </div>
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Women &amp; Girls</div>
        <div class="font-display text-[28px] font-bold text-ink-soft tabular mt-1">${fmtPct(p.womenPct)}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">${fmt(p.women)} reached</div>
      </div>
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Programmes Active</div>
        <div class="font-display text-[28px] font-bold text-ink-soft tabular mt-1">${p.programmesActive}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">of 15 programmes</div>
      </div>
      <div class="bg-white border border-border-soft rounded-xl p-4 shadow-card card-hover">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">SDGs Touched</div>
        <div class="font-display text-[28px] font-bold text-sdg-blue tabular mt-1">${p.sdgsTouched}</div>
        <div class="text-[11px] text-ink-mid mt-0.5">of 17 global goals</div>
      </div>
    </div>

    <div>
      <h3 class="font-display text-[18px] font-semibold text-ink-soft mb-3">Active Strategic Focus Areas</h3>
      <div class="flex flex-wrap gap-2">${pillarChips || '<span class="text-[12px] text-ink-faint">No focus areas classified for this district</span>'}</div>
    </div>

    <div>
      <h3 class="font-display text-[20px] font-semibold text-ink-soft mb-1">Intervention Logic</h3>
      <p class="text-[13px] text-ink-mid mb-4">What resources went in, what activities occurred, and what changed in ${escapeHtml(p.name)}.</p>
      <div class="bg-white border border-border-soft rounded-2xl shadow-card p-6">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div class="flex items-center gap-2 mb-3 pb-2 border-b border-border-soft">
              <span class="material-symbols-outlined text-magenta text-[18px]">login</span>
              <h4 class="text-[11px] tracking-[0.10em] uppercase font-bold text-ink-soft">Inputs</h4>
            </div>
            <ul class="flex flex-col gap-2">${chainList(p.topInputs)}</ul>
          </div>
          <div>
            <div class="flex items-center gap-2 mb-3 pb-2 border-b border-border-soft">
              <span class="material-symbols-outlined text-magenta text-[18px]">list_alt</span>
              <h4 class="text-[11px] tracking-[0.10em] uppercase font-bold text-ink-soft">Outputs</h4>
            </div>
            <ul class="flex flex-col gap-2">${chainList(p.topOutputs)}</ul>
          </div>
          <div>
            <div class="flex items-center gap-2 mb-3 pb-2 border-b border-magenta">
              <span class="material-symbols-outlined text-magenta text-[18px]">done_all</span>
              <h4 class="text-[11px] tracking-[0.10em] uppercase font-bold text-magenta-deep">Outcomes</h4>
            </div>
            <ul class="flex flex-col gap-2">${chainList(p.topOutcomes)}</ul>
          </div>
        </div>
      </div>
    </div>

    <div class="bg-white border border-border-soft rounded-2xl shadow-card overflow-hidden">
      <div class="p-5 border-b border-border-soft">
        <h3 class="font-display text-[18px] font-semibold text-ink-soft">Programme Roster</h3>
        <p class="text-[12px] text-ink-muted mt-0.5">${p.programmesReach.length} programme${p.programmesReach.length !== 1 ? 's' : ''} active in ${escapeHtml(p.name)} this fiscal year</p>
      </div>
      <table class="w-full text-left">
        <thead class="bg-surface-low">
          <tr class="text-[10px] tracking-[0.10em] uppercase text-ink-muted">
            <th class="px-5 py-3 font-bold">Programme</th>
            <th class="px-5 py-3 font-bold">Full Name</th>
            <th class="px-5 py-3 font-bold text-right">Reach</th>
          </tr>
        </thead>
        <tbody class="text-[13px]">
          ${p.programmesReach.map(pr => `
            <tr class="border-t border-border-soft hover:bg-magenta-tint transition cursor-pointer prog-jump" data-code="${escapeHtml(pr.code)}">
              <td class="px-5 py-3 font-bold text-ink-soft">${escapeHtml(pr.code)}</td>
              <td class="px-5 py-3 text-ink-mid">${escapeHtml(PROGRAMME_NAMES[pr.code] || pr.code)}</td>
              <td class="px-5 py-3 text-right font-display text-magenta font-bold tabular">${fmt(pr.reach)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;

  $$('#dist-detail .prog-jump', el).forEach(b => b.addEventListener('click', () => {
    state.selectedProgramme = b.dataset.code;
    location.hash = '#programmes';
  }));
}

/* ================================================================
 * RENDER — PILLARS
 * ============================================================== */
// Sum AR overrides for all programmes that belong to a pillar
function arReachForPillar(sp, d) {
  const rows = d.filter(r => r.strategic_pillar?.startsWith(sp));
  const codes = [...new Set(rows.map(r => r.programmes))];
  let hasOverride = false;
  let total = 0;
  codes.forEach(code => {
    if (AR_2025_PROG[code]) { hasOverride = true; total += AR_2025_PROG[code].reach; }
    else { total += sumWhere(rows.filter(r => r.programmes === code), isTotalPart); }
  });
  return hasOverride ? total : null;
}

function renderPillars() {
  const d = state.filtered;
  const profiles = Object.keys(PILLAR_2030).map(sp => {
    const p          = pillarProfile(d, sp);
    const arReach    = arReachForPillar(sp, d);
    const dispReach  = arReach !== null ? arReach : p.reach;
    const arBadge    = arReach !== null
      ? `<span class="text-[9px] tracking-[0.06em] uppercase font-bold px-1.5 py-0.5 rounded ml-1" style="background:${p.color}22;color:${p.color};">AR 2025</span>`
      : '';
    const progressPct = p.meta?.target ? Math.min(100, (dispReach / p.meta?.target) * 100) : p.progressPct;
    return { p, dispReach, arBadge, progressPct };
  });

  // ── Compact KPI cards (same visual weight as Programme / District pages) ──
  $('#pillar-grid').innerHTML = profiles.map(({ p, dispReach, arBadge, progressPct }) => `
    <div class="bg-white border border-border-soft rounded-xl p-5 shadow-card card-hover flex flex-col gap-4 h-full">
      <div class="flex justify-between items-center">
        <span class="text-[10px] tracking-[0.10em] uppercase font-bold px-2 py-1 rounded-md"
          style="background:${p.color}14;color:${p.color};">${spToSf(p.sp)} — ${escapeHtml(p.short)}</span>
        <div class="w-10 h-10 rounded-lg flex items-center justify-center" style="background:${p.color}14;color:${p.color};">
          <span class="material-symbols-outlined ms-fill" style="font-size:22px;">${p.icon}</span>
        </div>
      </div>
      <div class="flex-grow">
        <h3 class="text-[13px] font-semibold text-ink-soft leading-snug">${escapeHtml(p.name)}</h3>
        <p class="text-[11px] text-ink-muted mt-1 leading-snug">Target: ${escapeHtml(p.targetLabel)} by 2030</p>
      </div>
      <div>
        <div class="flex items-baseline gap-2 mb-2">
          <div class="font-display text-[28px] font-bold tabular leading-none" style="color:${p.color};">${fmt(dispReach)}</div>
          ${arBadge}
        </div>
        <div class="w-full h-2 bg-surface-low rounded-full overflow-hidden">
          <div class="bar-fill h-2 rounded-full" style="--w:${progressPct.toFixed(1)}%;background:${p.color};"></div>
        </div>
        <div class="flex justify-between text-[10px] tracking-[0.06em] uppercase font-bold text-ink-muted mt-2">
          <span style="color:${p.color};">${fmtPct(progressPct)} of target</span>
          <span>Goal: ${fmt(p.target)}</span>
        </div>
      </div>
    </div>`).join('');

  // ── Detail section: 2-col grid of pillar mini-cards ──
  $('#pillar-details').innerHTML = `
    <div class="pt-2">
      <h3 class="text-[16px] font-bold text-ink-soft mb-1">Programmes &amp; Outcomes by Focus Area</h3>
      <p class="text-[13px] text-ink-mid mb-5">Leading programmes and key results tracked under each strategic focus area.</p>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${profiles.map(({ p }) => {
          const progPills = p.programmes.slice(0, 5).map(x =>
            `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold" style="background:${p.color}14;color:${p.color};">${escapeHtml(x.code)}</span>`
          ).join('');
          const outcomeList = p.topOutcomes.length
            ? p.topOutcomes.slice(0, 3).map(o =>
                `<li class="flex gap-2 items-start text-[12.5px] text-ink-mid leading-snug"><span style="color:${p.color};" class="mt-1 shrink-0 text-[14px] leading-none">•</span><span>${escapeHtml(o.name)}</span></li>`
              ).join('')
            : `<li class="text-[12px] text-ink-faint italic">Not yet tracked for this filter</li>`;
          return `
          <div class="bg-white border border-border-soft rounded-xl p-5 shadow-card flex flex-col gap-4">
            <div class="flex items-center justify-between gap-3 pb-3 border-b border-border-soft">
              <div class="flex items-center gap-3 min-w-0">
                <span class="shrink-0 text-[10px] tracking-[0.10em] uppercase font-bold px-2 py-1 rounded-md"
                  style="background:${p.color}14;color:${p.color};">${spToSf(p.sp)}</span>
                <h4 class="text-[13px] font-semibold text-ink-soft truncate">${escapeHtml(p.name)}</h4>
              </div>
              <div class="shrink-0 flex items-center gap-1 text-[11px] text-ink-muted">
                <span class="material-symbols-outlined text-[14px]">location_on</span>${p.districts}
              </div>
            </div>
            <div>
              <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Leading Programmes</div>
              <div class="flex flex-wrap gap-1.5">${progPills || '<span class="text-[11px] text-ink-faint italic">No active programmes</span>'}</div>
            </div>
            <div>
              <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Key Outcomes</div>
              <ul class="flex flex-col gap-1.5">${outcomeList}</ul>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;

  requestAnimationFrame(() => $$('#pillar-grid .bar-fill').forEach(b => b.classList.add('animate')));
}

/* ================================================================
 * RENDER — SDG
 * ============================================================== */
function renderSDG() {
  const d     = state.filtered;
  const reach = reachBySDG(d);
  $('#sdg-active-count').textContent = activeSDGs(d);

  // SDG matrix — CSS :hover handles scale, no inline handlers
  $('#sdg-matrix').innerHTML = Object.keys(SDG_META).map(k => {
    const m   = SDG_META[k];
    const v   = reach.get(k) || 0;
    const tip = v > 0
      ? `SDG ${m.num}: ${m.short} — ${fmt(v)} people reached`
      : `SDG ${m.num}: ${m.short} — not yet tracked in FY2025`;
    return `<button class="sdg-tile" data-sdg="${k}" title="${escapeHtml(tip)}"
        style="background:none;border:none;padding:0;cursor:pointer;display:block;">
      <img src="./sdg-icons/sdg-${m.num}.png" alt="SDG ${m.num}" loading="lazy"
           style="width:100%;height:auto;border-radius:4px;display:block;" />
    </button>`;
  }).join('');

  // Detail cards — only SDGs with actual reach, sorted desc
  const cards = [...reach.entries()].sort((a, b) => b[1] - a[1]);
  $('#sdg-cards').innerHTML = cards.map(([k, v]) => {
    const m        = SDG_META[k] || { num: '?', short: k, color: '#999' };
    const rows     = state.filtered.filter(r => sdgKey(r.primary_sdg) === k);
    const programmes = [...distinctSet(rows, r => r.programmes, r => (r.value || 0) > 0)];
    const districts  = distinctSet(rows, r => r.district, r => (r.value || 0) > 0).size;
    const womenV     = sumWhere(rows, isFemalePart);
    const wPct       = v ? Math.round(womenV / v * 100) : 0;

    // Top metrics — use Output rows (Total disagg only) then Outcome as fallback
    const totalRows = rows.filter(r => r.disaggregation === 'Total');
    const sdgMetrics = [
      ...topNByValue(totalRows, 'Output', 5),
      ...topNByValue(totalRows, 'Outcome', 5),
    ].sort((a, b) => b.value - a.value).slice(0, 3);

    const metricsHtml = sdgMetrics.length ? `
      <div class="mt-3 pt-3 border-t border-border-soft">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Key Metrics</div>
        ${sdgMetrics.map(met => `
          <div class="flex justify-between items-baseline py-0.5 gap-2">
            <span class="text-[11px] text-ink-mid leading-snug">${escapeHtml((met.name || '').replace(/^#+\s*/, '').trim())}</span>
            <span class="text-[11px] font-bold tabular shrink-0" style="color:${m.color};">${fmt(met.value)}</span>
          </div>`).join('')}
      </div>` : '';

    return `
      <div class="bg-white border border-border-soft rounded-2xl p-5 shadow-card card-hover flex flex-col" style="border-top:3px solid ${m.color};">
        <div class="flex items-start justify-between mb-4">
          <div class="flex items-center gap-3">
            <img src="./sdg-icons/sdg-${m.num}.png" alt="SDG ${m.num}" class="w-12 h-12 rounded-lg shrink-0" />
            <div>
              <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Goal ${m.num}</div>
              <h4 class="text-[15px] font-bold text-ink-soft leading-tight">${escapeHtml(m.short)}</h4>
            </div>
          </div>
          <span class="material-symbols-outlined text-ink-faint">monitoring</span>
        </div>
        <div class="mb-3">
          <div class="font-display text-[28px] font-bold tabular leading-none" style="color:${m.color};">${fmt(v)}</div>
          <div class="text-[11px] text-ink-mid mt-1">people reached · ${wPct}% women</div>
        </div>
        <div class="mt-auto pt-4 border-t border-border-soft flex flex-col gap-2">
          <div class="flex justify-between items-baseline">
            <span class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Programmes</span>
            <span class="text-[12px] font-bold text-ink-soft truncate ml-2">${programmes.slice(0, 4).join(', ')}${programmes.length > 4 ? ' +' + (programmes.length - 4) : ''}</span>
          </div>
          <div class="flex justify-between items-baseline">
            <span class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Coverage</span>
            <span class="text-[12px] font-bold text-ink-soft tabular">${districts} districts</span>
          </div>
          ${metricsHtml}
        </div>
      </div>`;
  }).join('');
}

/* ================================================================
 * SLIDE-IN PANEL
 * ============================================================== */
function openPanel(districtName) {
  const p = districtProfile(state.raw, districtName);
  if (!p) return;
  $('#panel-name').textContent     = p.name;
  $('#panel-division').textContent = p.division + ' Division';

  const chainList = (items, label) => {
    if (!items.length) return `<div class="text-[11px] text-ink-faint italic">No ${label.toLowerCase()} tracked yet</div>`;
    return items.slice(0, 3).map(it => `<div class="flex items-start gap-2 text-[12px] text-ink-mid"><span class="text-magenta mt-0.5">•</span><span><span class="font-medium text-ink-soft tabular">${fmt(it.value)}</span> · ${escapeHtml(it.name)}</span></div>`).join('');
  };

  const pillarChips = p.pillarsActive.map(sp => {
    const meta = PILLAR_2030[sp] || {};
    return `<span class="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border" style="background:${meta.color || '#E31B6D'}18;border-color:${meta.color || '#E31B6D'}44;color:${meta.color || '#E31B6D'};">${spToSf(sp)}</span>`;
  }).join('');

  $('#panel-body').innerHTML = `
    <div class="grid grid-cols-2 gap-3">
      <div class="bg-magenta-tint border border-magenta-pale rounded-lg p-3">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">People Reached</div>
        <div class="font-display text-[24px] font-bold text-magenta-deep tabular mt-1">${fmt(p.reach)}</div>
      </div>
      <div class="bg-surface-low border border-border-soft rounded-lg p-3">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Women</div>
        <div class="font-display text-[24px] font-bold text-ink-soft tabular mt-1">${fmtPct(p.womenPct)}</div>
      </div>
      <div class="bg-surface-low border border-border-soft rounded-lg p-3">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">Programmes</div>
        <div class="font-display text-[24px] font-bold text-ink-soft tabular mt-1">${p.programmesActive}</div>
      </div>
      <div class="bg-surface-low border border-border-soft rounded-lg p-3">
        <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted">SDGs</div>
        <div class="font-display text-[24px] font-bold text-sdg-blue tabular mt-1">${p.sdgsTouched}</div>
      </div>
    </div>

    <div>
      <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Active Strategic Focus</div>
      <div class="flex flex-wrap gap-1.5">${pillarChips || '<span class="text-[11px] text-ink-faint">None classified</span>'}</div>
    </div>

    <div>
      <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Top Inputs</div>
      <div class="flex flex-col gap-1.5">${chainList(p.topInputs, 'Inputs')}</div>
    </div>

    <div>
      <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Top Outputs</div>
      <div class="flex flex-col gap-1.5">${chainList(p.topOutputs, 'Outputs')}</div>
    </div>

    <div>
      <div class="text-[10px] tracking-[0.10em] uppercase font-bold text-ink-muted mb-2">Top Outcomes</div>
      <div class="flex flex-col gap-1.5">${chainList(p.topOutcomes, 'Outcomes')}</div>
    </div>

    <button data-action="open-district-profile" data-district="${escapeHtml(p.name)}"
      class="w-full mt-2 bg-magenta text-white rounded-xl py-3 font-bold text-[12px] tracking-wider uppercase hover:bg-magenta-deep transition">
      Full District Profile →
    </button>
  `;

  $('#dist-panel').classList.add('open');
  $('#panel-backdrop').classList.add('open');

  // Zoom footprint map to the selected district and highlight its polygon
  if (typeof footMap !== 'undefined' && footMap && p.lat && p.lng) {
    footMap.flyTo([p.lat, p.lng], 9, { animate: true, duration: 0.8 });
  }
  if (typeof footChoropleth !== 'undefined' && footChoropleth) {
    footChoropleth.eachLayer(layer => {
      const raw  = layer.feature?.properties?.NAME_2 || layer.feature?.properties?.name ||
                   layer.feature?.properties?.ADM2_EN || layer.feature?.properties?.DIST_NAME || '';
      const dist = (typeof resolveGeoName === 'function') ? resolveGeoName(raw) : null;
      if (dist === districtName) {
        layer.setStyle({ weight: 2.5, color: '#E31B6D', fillOpacity: 0.95 });
        layer.bringToFront();
      }
    });
  }
}

function closePanel() {
  $('#dist-panel').classList.remove('open');
  $('#panel-backdrop').classList.remove('open');
  // Reset choropleth highlight and zoom back to full Bangladesh
  if (typeof footChoropleth !== 'undefined' && footChoropleth) footChoropleth.resetStyle();
  if (typeof footMap !== 'undefined' && footMap) {
    footMap.fitBounds(BD_BOUNDS, { padding: [20, 20] });
  }
}

/* ================================================================
 * RENDER ORCHESTRATION
 * ============================================================== */
function renderRouteAgain() {
  if (!state.raw.length) return;
  state.filtered = applyFilters(state.raw, state.filters);
  const h = getRoute();
  switch (h) {
    case '#lobby':      renderLobby();      break;
    case '#footprint':  renderFootprint();  break;
    case '#programmes': renderProgrammes(); break;
    case '#districts':  renderDistricts();  break;
    case '#pillars':    renderPillars();    break;
    case '#sdg':             renderSDG();             break;
    case '#service-points':  renderServicePoints();   break;
  }
}

function _spTitleCase(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
}

function _applySpFilters() {
  const type     = $('#sp-map-filters')?.querySelector('.sp-active')?.dataset.spType || 'Branch Office';
  const division = $('#sp-filter-division')?.value || '';
  const district = $('#sp-filter-district')?.value || '';
  const upazila  = $('#sp-filter-upazila')?.value  || '';
  renderServicePointsMap({ type, division, district, upazila });
}

function renderServicePoints() {
  const filtersEl = $('#sp-map-filters');
  if (!filtersEl) return;

  // Re-renders just re-apply current filter state (dropdowns persist in DOM)
  if (filtersEl.dataset.bound === '1') {
    _applySpFilters();
    return;
  }
  filtersEl.dataset.bound = '1';

  // --- Type pills ---
  filtersEl.innerHTML = SP_TYPES.map((t, i) =>
    `<button data-sp-type="${escapeHtml(t.key)}"
      class="sp-type-btn flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors whitespace-nowrap
      ${i === 0 ? 'bg-magenta text-white border-magenta sp-active' : 'bg-white text-ink-mid border-border-soft'}">
      <span class="material-symbols-outlined text-[13px]">${escapeHtml(t.icon)}</span>
      ${escapeHtml(t.label)}
    </button>`
  ).join('');

  filtersEl.addEventListener('click', e => {
    const btn = e.target.closest('[data-sp-type]');
    if (!btn) return;
    filtersEl.querySelectorAll('[data-sp-type]').forEach(b => {
      const on = b === btn;
      b.classList.toggle('bg-magenta',         on);
      b.classList.toggle('text-white',         on);
      b.classList.toggle('border-magenta',     on);
      b.classList.toggle('sp-active',          on);
      b.classList.toggle('bg-white',           !on);
      b.classList.toggle('text-ink-mid',       !on);
      b.classList.toggle('border-border-soft', !on);
    });
    _applySpFilters();
  });

  // --- Geo selects ---
  const divSel   = $('#sp-filter-division');
  const distSel  = $('#sp-filter-district');
  const uSel     = $('#sp-filter-upazila');
  const resetBtn = $('#sp-filter-reset');

  function populateDistricts(division) {
    const subset = division ? cachedSPData.filter(p => p.division === division) : cachedSPData;
    const dists  = [...new Set(subset.map(p => p.district))].sort();
    distSel.innerHTML = '<option value="">All Districts</option>' +
      dists.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(_spTitleCase(d))}</option>`).join('');
  }

  function populateUpazilas(division, district) {
    const subset = cachedSPData.filter(p =>
      (!division || p.division === division) && (!district || p.district === district));
    const ups = [...new Set(subset.map(p => p.upazila))].sort();
    uSel.innerHTML = '<option value="">All Upazilas</option>' +
      ups.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(_spTitleCase(u))}</option>`).join('');
  }

  async function initGeoDropdowns() {
    if (!cachedSPData) {
      try { cachedSPData = await (await fetch(SP_DATA_URL)).json(); }
      catch (e) { cachedSPData = []; }
    }
    const divs = [...new Set(cachedSPData.map(p => p.division))].sort();
    divSel.innerHTML = '<option value="">All Divisions</option>' +
      divs.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(_spTitleCase(d))}</option>`).join('');
    populateDistricts('');
    populateUpazilas('', '');
  }
  initGeoDropdowns();

  divSel.addEventListener('change', () => {
    populateDistricts(divSel.value);
    populateUpazilas(divSel.value, '');
    _applySpFilters();
  });
  distSel.addEventListener('change', () => {
    populateUpazilas(divSel.value, distSel.value);
    _applySpFilters();
  });
  uSel.addEventListener('change', _applySpFilters);

  resetBtn?.addEventListener('click', () => {
    divSel.value = ''; distSel.value = ''; uSel.value = '';
    populateDistricts('');
    populateUpazilas('', '');
    _applySpFilters();
  });

  _applySpFilters();
  renderSpBreakdown();
}

function renderAll() {
  if (!state.raw.length) return;
  renderRouteAgain();
}

function renderSpBreakdown() {
  const list = $('#sp-breakdown-list');
  const tot  = $('#sp-breakdown-total');
  if (!list) return;
  const d = state.raw;
  const spRows = d.filter(r => r.unit === UNITS.SERVICE_POINT && r.disaggregation === 'Total');
  const spByMetric = new Map();
  spRows.forEach(r => {
    const name = (r.metric_rename || r.metric_name || '').replace(/^#+\s*/, '').trim();
    if (name) spByMetric.set(name, (spByMetric.get(name) || 0) + (r.value || 0));
  });
  const spTop = [...spByMetric.entries()].filter(([,v]) => v > 0).sort((a,b) => b[1]-a[1]).slice(0, 7);
  const spTotal = spTop.reduce((s,[,v]) => s+v, 0);
  list.innerHTML = spTop.map(([name, val]) => `
    <div class="flex justify-between items-baseline gap-2 py-1 border-b border-border-soft last:border-0">
      <span class="text-[11px] text-ink-mid">${escapeHtml(name)}</span>
      <span class="text-[11px] font-bold text-magenta tabular shrink-0">${fmt(val)}</span>
    </div>`).join('');
  if (tot) tot.textContent = fmt(spTotal);
}
