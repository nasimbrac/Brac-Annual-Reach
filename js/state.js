'use strict';
(function(){ var s=document.getElementById('dbg-status'); if(s) s.textContent='✓ state.js loaded'; })();

/* ================================================================
 * APPLICATION STATE
 * ============================================================== */
const state = {
  raw:               [],
  filtered:          [],
  filters:           { pillar: '', programme: '', division: '', district: '', geo: 'all' },
  selectedProgramme: null,
  selectedDistrict:  null,
  lastHash:          '',
  lastUpdated:       null,
  charts:            {},
  maps:              {},
};

/* ================================================================
 * DOM HELPERS
 * ============================================================== */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ================================================================
 * FORMATTERS
 * ============================================================== */
function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return Math.round(n).toLocaleString();
}

function fmtFull(n) { return Math.round(n || 0).toLocaleString(); }

function fmtPct(n) { return (isNaN(n) ? 0 : Math.round(n)) + '%'; }

function fmtBDT(n) {
  if (!n || isNaN(n)) return '৳ —';
  if (n >= 1e9) return '৳ ' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e7) return '৳ ' + (n / 1e7).toFixed(1) + ' Cr';
  if (n >= 1e6) return '৳ ' + (n / 1e6).toFixed(1) + 'M';
  return '৳ ' + fmtFull(n);
}

function timeAgo(d) {
  if (!d) return '—';
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return s + 's ago';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  return new Date(d).toLocaleTimeString();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function countUp(el, target, dur = 1400) {
  if (!el) return;
  const start = performance.now();
  const from = +el.dataset.target || 0;
  el.dataset.target = target;
  if (target === from) return;
  function tick(now) {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    const v = from + (target - from) * eased;
    el.textContent = fmt(v);
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = fmt(target);
  }
  requestAnimationFrame(tick);
}

// Unsigned right-shift avoids negative values from djb2 bit-shifting
function hashString(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) + s.charCodeAt(i);
  return (h >>> 0).toString(36);
}
