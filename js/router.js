'use strict';
(function(){ var s=document.getElementById('dbg-status'); if(s) s.textContent='✓ router.js loaded'; })();

/* ================================================================
 * ROUTER
 * ============================================================== */
function getRoute() {
  const h = location.hash || '#lobby';
  if (!['#lobby','#footprint','#programmes','#districts','#pillars','#sdg','#service-points'].includes(h)) return '#lobby';
  return h;
}

function router() {
  const h       = getRoute();
  const isLobby = h === '#lobby';
  // Destroy service-points map when leaving the section so it re-initialises cleanly on return
  if (h !== '#service-points' && typeof spMap !== 'undefined' && spMap) {
    spMap.remove(); spMap = null;
    if (typeof spMarkerLayer !== 'undefined') spMarkerLayer = null;
  }

  $$('.page').forEach(p => {
    if (p.dataset.route === h) {
      p.classList.add('active', 'entering');
      setTimeout(() => p.classList.remove('entering'), 360);
    } else {
      p.classList.remove('active', 'entering');
    }
  });

  const layout = $('#layout');
  layout.dataset.route = h.slice(1);

  // Sidebar: completely hidden on home, hidden-on-mobile + flex-on-desktop elsewhere
  const sidenav = $('#sidenav');
  if (isLobby) {
    sidenav.classList.add('hidden');
    sidenav.classList.remove('lg:flex');
  } else {
    sidenav.classList.add('hidden', 'lg:flex'); // hidden on mobile, flex on lg+
  }

  // Header nav: only visible on the home/lobby page
  const headerNav = document.getElementById('header-nav');
  if (headerNav) {
    // Do not show header nav on narrow/mobile screens even on the lobby
    const isMobile = window.innerWidth <= 767;
    if (isLobby && !isMobile) {
      headerNav.classList.remove('hidden');
      headerNav.style.display = 'flex';
    } else {
      headerNav.classList.add('hidden');
      headerNav.style.display = 'none';
    }
  }

  $$('.nav-item').forEach(n => {
    const active = ('#' + n.dataset.nav) === h;
    n.classList.toggle('nav-active', active);
    // Sidebar items use Tailwind classes for active state
    if (n.closest('#sidenav')) {
      n.classList.toggle('bg-magenta', active);
      n.classList.toggle('text-white', active);
      n.classList.toggle('text-ink-mid', !active);
    }
  });

  $$('.mobile-nav-item').forEach(n => {
    const active = ('#' + n.dataset.mnav) === h || (n.dataset.mnav === 'lobby' && h === '#lobby');
    n.classList.toggle('active', active);
  });

  // Mobile nav always visible — home icon stays highlighted on home page

  window.scrollTo({ top: 0, behavior: 'instant' });
  renderRouteAgain();
}

/* ================================================================
 * DATA LOADING + POLLING
 * Uses AbortController to prevent concurrent fetch races.
 * Removes redundant cache-busting query param — cache:'no-store' is sufficient.
 * ============================================================== */
let _activeController = null;

async function loadData(initial = false) {
  if (_activeController) _activeController.abort();
  _activeController = new AbortController();
  const signal = _activeController.signal;

  let parsed;
  try {
    const res = await fetch(DATA_URL, { cache: 'no-store', signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text  = await res.text();
    const hash  = hashString(text);
    if (!initial && hash === state.lastHash) { stampUpdated(); return false; }
    parsed = JSON.parse(text);
    state.raw       = parsed;
    state.lastHash  = hash;
    state.lastUpdated = Date.now();
  } catch (e) {
    if (e.name === 'AbortError') return false;
    console.error('Data fetch failed:', e);
    if (initial) {
      const ls = $('#lobby-stamp');  if (ls) ls.textContent = 'failed to load';
      const fs = $('#footer-stamp'); if (fs) fs.textContent = 'failed';
      // Show error on loading screen
      const dbgE = document.getElementById('dbg-errors');
      const dbgH = document.getElementById('dbg-hint');
      const dbgS = document.getElementById('dbg-status');
      if (dbgE) { dbgE.style.display='block'; dbgE.innerHTML += '❌ <b>data.json failed to load</b><br>' + e.message + '<br><br>Make sure Python server is running in the project folder:<br><code>python -m http.server 8000</code><br>Then open: <b>http://localhost:8000/dashboard.html</b>'; }
      if (dbgH) dbgH.style.display = 'block';
      if (dbgS) dbgS.textContent = 'Failed to load data';
    }
    return false;
  }

  const fr = $('#footer-records'); if (fr) fr.textContent = state.raw.length.toLocaleString();
  const lr = $('#lobby-records');  if (lr) lr.textContent = state.raw.length.toLocaleString() + ' records';
  stampUpdated();

  try {
    state.filtered = applyFilters(state.raw, state.filters);
    renderAll();
  } catch (e) {
    console.error('Render error (data is fine, UI failed):', e);
  }

  if (!initial) flashRefreshIndicator();
  return true;
}

/* ================================================================
 * SEARCH + DROPDOWN BIND — called once on init
 * ============================================================== */
function bindRailSearch() {
  const progSearch   = document.getElementById('prog-search');
  const progDropdown = document.getElementById('prog-dropdown');
  const progToggle   = document.getElementById('prog-search-toggle');
  const distSearch   = document.getElementById('dist-search');
  const distDropdown = document.getElementById('dist-dropdown');
  const distToggle   = document.getElementById('dist-search-toggle');

  function openDropdown(dd, renderFn) {
    renderFn();
    dd.classList.remove('hidden');
  }
  function closeDropdown(dd, inp, getValue) {
    dd.classList.add('hidden');
    const v = getValue();
    if (v) inp.value = v;
  }

  if (progSearch && progDropdown) {
    // Only open on typing — not on focus/click (avoids confusing list when programme already selected)
    progSearch.addEventListener('focus', () => progSearch.select());
    progSearch.addEventListener('input', () => openDropdown(progDropdown, renderProgrammes));
    progSearch.addEventListener('blur',  () => {
      setTimeout(() => closeDropdown(progDropdown, progSearch, () =>
        state.selectedProgramme ? (PROGRAMME_NAMES[state.selectedProgramme] || state.selectedProgramme) : ''
      ), 150);
    });
  }

  if (progToggle && progDropdown && progSearch) {
    progToggle.addEventListener('mousedown', e => {
      e.preventDefault();
      if (progDropdown.classList.contains('hidden')) {
        progSearch.value = '';
        openDropdown(progDropdown, renderProgrammes);
        progSearch.focus();
      } else {
        closeDropdown(progDropdown, progSearch, () =>
          state.selectedProgramme ? (PROGRAMME_NAMES[state.selectedProgramme] || state.selectedProgramme) : ''
        );
      }
    });
  }

  if (distSearch && distDropdown) {
    distSearch.addEventListener('focus', () => distSearch.select());
    distSearch.addEventListener('input', () => openDropdown(distDropdown, renderDistricts));
    distSearch.addEventListener('blur',  () => {
      setTimeout(() => closeDropdown(distDropdown, distSearch, () => state.selectedDistrict || ''), 150);
    });
  }

  if (distToggle && distDropdown && distSearch) {
    distToggle.addEventListener('mousedown', e => {
      e.preventDefault();
      if (distDropdown.classList.contains('hidden')) {
        distSearch.value = '';
        openDropdown(distDropdown, renderDistricts);
        distSearch.focus();
      } else {
        closeDropdown(distDropdown, distSearch, () => state.selectedDistrict || '');
      }
    });
  }
}

/* ================================================================
 * INIT
 * ============================================================== */
function dbgStatus(msg) {
  const s = document.getElementById('dbg-status');
  if (s) s.textContent = msg;
  console.log('[BRAC DAS]', msg);
}

async function init() {
  dbgStatus('Initialising…');
  bindRailSearch();
  $('#panel-close').addEventListener('click', closePanel);
  $('#panel-backdrop').addEventListener('click', closePanel);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  window.addEventListener('hashchange', router);
  window.addEventListener('resize', router);

  dbgStatus('Fetching data.json…');
  await loadData(true);
  dbgStatus('Rendering…');
  router();

  // Remove loading screen — dashboard is ready
  const ls = document.getElementById('loading-screen');
  if (ls) ls.style.display = 'none';
  console.log('[BRAC DAS] Ready. Records:', state.raw.length);

  setInterval(() => loadData(false), REFRESH_INTERVAL_MS);
  setInterval(stampUpdated, 30000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
