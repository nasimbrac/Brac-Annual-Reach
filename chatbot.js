'use strict';
/* ================================================================
 * BRAC Dashboard — Search-Based Chatbot  (v2)
 * No LLM. Pure keyword matching + structured data from calc layer.
 * Improvements over v1:
 *   - Source attribution on every answer
 *   - Rich pillar answers (outcomes, programmes, progress bar)
 *   - Rich programme answers (description, pillar, SDGs, top outcomes)
 *   - Programme keyword aliases (health→BHP, microfinance→MF, etc.)
 *   - Multi-context queries (MF in Dhaka filters both entities)
 * ============================================================== */

/* ---- UI HTML ------------------------------------------------- */
const CHAT_HTML = `
<style>
  #chatbot-fab {
    position:fixed;bottom:24px;right:24px;z-index:2000;
    width:52px;height:52px;border-radius:50%;
    background:#E31B6D;color:#fff;border:none;cursor:pointer;
    box-shadow:0 4px 16px rgba(227,27,109,0.45);
    display:flex;align-items:center;justify-content:center;
    transition:transform 200ms ease,box-shadow 200ms ease;
    font-size:22px;
  }
  @media (max-width: 1023px) {
    #chatbot-fab { bottom:72px; }
    #chatbot-panel { bottom:136px !important; }
  }
  #chatbot-fab:hover { transform:scale(1.1);box-shadow:0 6px 24px rgba(227,27,109,0.55); }
  #chatbot-panel {
    position:fixed;bottom:88px;right:24px;z-index:2000;
    width:360px;max-height:580px;
    background:#fff;border-radius:16px;
    box-shadow:0 16px 48px rgba(17,17,17,0.16);
    border:1px solid #E5E5E5;
    display:flex;flex-direction:column;overflow:hidden;
    transform:translateY(16px) scale(0.97);opacity:0;pointer-events:none;
    transition:transform 240ms ease,opacity 240ms ease;
  }
  #chatbot-panel.open { transform:translateY(0) scale(1);opacity:1;pointer-events:auto; }
  #chatbot-header {
    background:linear-gradient(135deg,#B01255,#E31B6D);
    padding:14px 16px;display:flex;align-items:center;justify-content:space-between;
  }
  #chatbot-header span { font-family:Newsreader,serif;font-size:17px;font-weight:700;color:#fff; }
  #chatbot-close { background:none;border:none;color:rgba(255,255,255,0.75);font-size:20px;cursor:pointer;line-height:1;padding:0; }
  #chatbot-close:hover { color:#fff; }
  #chatbot-suggestions {
    padding:10px 12px 6px;background:#FFF8FC;border-bottom:1px solid #FAD4E5;
    display:flex;gap:6px;flex-wrap:wrap;
  }
  .chat-suggestion {
    font-family:Manrope,sans-serif;font-size:10px;font-weight:700;
    padding:4px 10px;border-radius:99px;border:1px solid #F4A0C0;
    color:#B01255;background:#fff;cursor:pointer;
    transition:background 160ms;white-space:nowrap;
  }
  .chat-suggestion:hover { background:#FAD4E5; }
  #chatbot-messages {
    flex:1;overflow-y:auto;padding:14px 14px 6px;
    display:flex;flex-direction:column;gap:10px;
    font-family:Manrope,sans-serif;
    scrollbar-width:thin;scrollbar-color:rgba(227,27,109,0.2) transparent;
  }
  .chat-msg { max-width:88%;line-height:1.6; }
  .chat-msg.user { align-self:flex-end;background:#FAD4E5;color:#27171b;border-radius:12px 12px 2px 12px;padding:8px 12px;font-size:13px;font-weight:500; }
  .chat-msg.bot { align-self:flex-start;background:#F5F5F5;color:#27171b;border-radius:2px 12px 12px 12px;padding:10px 12px;font-size:12px; }
  .chat-msg.bot b { color:#B01255; }
  .bot-num { font-family:Newsreader,serif;font-size:18px;font-weight:700;color:#E31B6D; }
  .bot-bar { font-family:monospace;font-size:11px;color:#E31B6D;letter-spacing:-1px; }
  .chat-source { font-size:10px;color:#bbb;margin-top:7px;border-top:1px solid #eeeeee;padding-top:5px;line-height:1.4; }
  .chat-section { margin-top:6px;padding-top:6px;border-top:1px solid #eeeeee; }
  .chat-pill { display:inline-block;font-size:9px;font-weight:800;letter-spacing:0.05em;
    text-transform:uppercase;padding:2px 6px;border-radius:4px;
    background:#FAD4E5;color:#B01255;margin-right:3px;margin-bottom:2px; }
  #chatbot-input-row {
    padding:10px 12px;border-top:1px solid #E5E5E5;
    display:flex;gap:8px;background:#fff;
  }
  #chatbot-input {
    flex:1;border:1px solid #E5E5E5;border-radius:8px;padding:8px 12px;
    font-family:Manrope,sans-serif;font-size:13px;outline:none;
    transition:border-color 160ms;
  }
  #chatbot-input:focus { border-color:#E31B6D; }
  #chatbot-send {
    background:#E31B6D;color:#fff;border:none;border-radius:8px;
    padding:8px 14px;cursor:pointer;font-family:Manrope,sans-serif;
    font-size:12px;font-weight:700;transition:background 160ms;
  }
  #chatbot-send:hover { background:#B01255; }
</style>

<button id="chatbot-fab" title="Ask about BRAC's reach">💬</button>

<div id="chatbot-panel">
  <div id="chatbot-header">
    <span>Ask about BRAC's work</span>
    <button id="chatbot-close">×</button>
  </div>
  <div id="chatbot-suggestions"></div>
  <div id="chatbot-messages"></div>
  <div id="chatbot-input-row">
    <input id="chatbot-input" type="text" placeholder="e.g. SF-03, health in Dhaka, top 5 districts…" autocomplete="off" />
    <button id="chatbot-send">Send</button>
  </div>
</div>
`;

/* ---- C6: Updated suggestions --------------------------------- */
const SUGGESTIONS = [
  'SF-03 Finance progress',
  'MF programme outcomes',
  'Top 5 districts',
  'Health reach Dhaka',
  'Women in Khulna',
  'SDG 3 reach',
];

/* ---- C4: Programme keyword aliases --------------------------- */
const PROGRAMME_ALIASES = {
  'health':         'BHP',
  'brac health':    'BHP',
  'maternal':       'BHP',
  'community health':'BHP',
  'education':      'BEP',
  'school':         'BEP',
  'ecd':            'BEP',
  'learning':       'BEP',
  'microfinance':   'MF',
  'micro finance':  'MF',
  'microloan':      'MF',
  'financial':      'MF',
  'loan':           'MF',
  'graduation':     'UPGP',
  'ultra poor':     'UPGP',
  'ultrapoor':      'UPGP',
  'poorest':        'UPGP',
  'migration':      'Migration',
  'migrant':        'Migration',
  'overseas':       'Migration',
  'water':          'WASH',
  'sanitation':     'WASH',
  'hygiene':        'WASH',
  'tuberculosis':   'TBCP',
  ' tb ':           'TBCP',
  'disease':        'TBCP',
  'disaster':       'DRMP',
  'emergency':      'DRMP',
  'climate change': 'CCP',
  'climate':        'CCP',
  'skills':         'SELP',
  'employment':     'SELP',
  'livelihood':     'SELP',
  'vocational':     'SELP',
  'urban':          'UDP',
  'city':           'UDP',
  'slum':           'UDP',
  'youth':          'BYP',
  'young':          'BYP',
  'social':         'SCP',
  'community':      'SCP',
  'legal':          'SDP',
  'rights':         'SDP',
  'monitoring':     'MEP',
  'evaluation':     'MEP',
  'integrated':     'IDP',
};

/* ---- Helpers ------------------------------------------------- */
function normQ(s) { return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }

// Levenshtein edit distance — used for fuzzy district name matching
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  // Build row-by-row to keep memory O(n)
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i-1] === b[j-1]
        ? prev[j-1]
        : 1 + Math.min(prev[j], curr[j-1], prev[j-1]);
    }
    prev = curr;
  }
  return prev[n];
}

// Fuzzy district lookup — returns the best-matching district name or null.
// Thresholds: words 4-5 chars → 1 edit allowed; 6+ chars → 2 edits allowed.
function fuzzyDistrict(word, allDistricts) {
  if (word.length < 4) return null;
  const maxEdits = word.length >= 6 ? 2 : 1;
  let best = null, bestDist = Infinity;
  for (const d of allDistricts) {
    const dn = d.toLowerCase().replace(/[^a-z0-9]/g, '');
    // Exact substring first (fast path)
    if (dn === word || dn.includes(word) || word.includes(dn)) return d;
    const dist = levenshtein(word, dn);
    if (dist <= maxEdits && dist < bestDist) { best = d; bestDist = dist; }
  }
  return best;
}

// C1: ASCII progress bar
function asciiBar(pct) {
  const filled = Math.round(Math.min(pct, 100) / 10);
  return '▓'.repeat(filled) + '░'.repeat(10 - filled) + ` ${Math.round(pct)}%`;
}

// C1: source attribution footer
function srcTag(label) {
  return `<div class="chat-source">📊 ${label} · data.json · FY2025</div>`;
}

/* ---- Entity extraction --------------------------------------- */
function extractEntities(q) {
  const n = normQ(q);
  const entities = { districts: [], divisions: [], programmes: [], pillars: [], sdgs: [], topN: null };

  // Top N
  const topMatch = n.match(/\btop\s*(\d+)/);
  if (topMatch) entities.topN = parseInt(topMatch[1]);

  // Districts (64) — exact match first, then fuzzy per query word
  const allDistricts = [...new Set((state.raw || []).map(r => r.district))];
  const exactDistHit = new Set();
  for (const d of allDistricts) {
    if (n.includes(d.toLowerCase())) { entities.districts.push(d); exactDistHit.add(d); }
  }
  // Fuzzy fallback: try each word in the query against all district names
  if (!entities.districts.length) {
    const words = n.split(' ').filter(w => w.length >= 4);
    for (const w of words) {
      const match = fuzzyDistrict(w, allDistricts);
      if (match && !entities.districts.includes(match)) entities.districts.push(match);
    }
  }

  // Divisions (8)
  const allDivisions = [...new Set((state.raw || []).map(r => r.division))];
  for (const d of allDivisions) {
    if (n.includes(d.toLowerCase())) entities.divisions.push(d);
  }

  // C4: Programme aliases first, then code/name matching
  let aliasHit = null;
  for (const [keyword, code] of Object.entries(PROGRAMME_ALIASES)) {
    if (n.includes(keyword) && !aliasHit) { aliasHit = code; break; }
  }
  if (aliasHit && !entities.programmes.includes(aliasHit)) entities.programmes.push(aliasHit);

  for (const [code, name] of Object.entries(typeof PROGRAMME_NAMES !== 'undefined' ? PROGRAMME_NAMES : {})) {
    if (entities.programmes.includes(code)) continue; // already from alias
    if (n.includes(code.toLowerCase()) || n.includes(name.toLowerCase().slice(0, 8))) {
      entities.programmes.push(code);
    }
  }

  // Pillars SP-01..SP-07 or SF-01..SF-07
  for (let i = 1; i <= 7; i++) {
    const p = String(i).padStart(2, '0');
    if (n.includes(`sp-${p}`) || n.includes(`sf-${p}`) || n.includes(`sp${p}`) || n.includes(`sf${p}`)) {
      entities.pillars.push(`SP-${p}`);
    }
  }
  // Also match pillar short names
  if (typeof PILLAR_2030 !== 'undefined') {
    for (const [sp, meta] of Object.entries(PILLAR_2030)) {
      if (!entities.pillars.includes(sp) && n.includes(meta.short.toLowerCase())) {
        entities.pillars.push(sp);
      }
    }
  }

  // SDGs
  for (let i = 1; i <= 17; i++) {
    if (n.match(new RegExp(`\\bsdg\\s*${i}\\b`)) || n.match(new RegExp(`\\bgoal\\s*${i}\\b`))) {
      entities.sdgs.push(`SDG ${i}`);
    }
  }
  return entities;
}

function detectIntent(q) {
  const n = normQ(q);
  if (/\b(women|female|girls|gender)\b/.test(n)) return 'women';
  if (/\b(top|best|most|highest|largest)\b/.test(n)) return 'top';
  if (/\b(sdg|global goal)\b/.test(n)) return 'sdg';
  if (/\b(outcome|result|impact|what changed)\b/.test(n)) return 'outcomes';
  if (/\b(what is|tell me about|describe|explain)\b/.test(n)) return 'describe';
  if (/\b(programme|program)\b/.test(n)) return 'programme';
  // pillar before progress so "SF-03 progress" → pillar
  if (/\b(pillar|strategic focus|sf\-|sp\-|focus area)\b/.test(n)) return 'pillar';
  if (/\b(progress|target|2030|percent)\b/.test(n)) return 'progress';
  if (/\b(district|where|districts)\b/.test(n)) return 'districts';
  return 'reach';
}

/* ---- Main answer engine -------------------------------------- */
function answerQuery(raw) {
  if (!state.raw?.length) return 'Data is still loading — please try again in a moment.';
  const q    = raw.trim();
  const ents = extractEntities(q);
  const intent = detectIntent(q);

  // C5: Multi-context pre-filter — if geography + programme both found,
  // filter data to that geography before computing the programme profile.
  let d = state.filtered?.length ? state.filtered : state.raw;
  let geoLabel = '';
  if (ents.divisions.length && (ents.programmes.length || ents.pillars.length)) {
    d = d.filter(r => r.division === ents.divisions[0]);
    geoLabel = ` · ${ents.divisions[0]} Division`;
  } else if (ents.districts.length && (ents.programmes.length || ents.pillars.length)) {
    d = d.filter(r => r.district === ents.districts[0]);
    geoLabel = ` · ${ents.districts[0]}`;
  }

  /* ── Top N ─────────────────────────────────────────────────── */
  if (intent === 'top' || ents.topN) {
    const n = ents.topN || 5;
    const wantDiv = /\bdivisions?\b/.test(normQ(q));
    if (wantDiv) {
      const rows = [...reachByDivision(d).entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
      if (!rows.length) return 'No division data available yet.';
      return `<b>Top ${n} Divisions by Reach:</b><br/>` +
        rows.map(([div, v], i) => `${i+1}. <b>${div}</b> — <span class="bot-num">${fmt(v)}</span>`).join('<br/>') +
        srcTag(`${n} of 8 divisions`);
    }
    const rows = [...reachByDistrict(d).entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
    if (!rows.length) return 'No district data available yet.';
    return `<b>Top ${n} Districts by Reach:</b><br/>` +
      rows.map(([dist, v], i) => `${i+1}. <b>${dist}</b> — <span class="bot-num">${fmt(v)}</span>`).join('<br/>') +
      srcTag(`${n} of 64 districts`);
  }

  /* ── Division query ─────────────────────────────────────────── */
  if (ents.divisions.length && !geoLabel) {
    const div  = ents.divisions[0];
    const rows = d.filter(r => r.division === div);
    const reach = totalParticipants(rows);
    const women = womenReached(rows);
    const wPct  = reach ? Math.round(women / reach * 100) : 0;
    const progs = new Set(rows.map(r => r.programmes)).size;
    if (intent === 'women') {
      return `<b>${div} Division</b><br/>Women reached: <span class="bot-num">${fmt(women)}</span> (${wPct}% of total)` +
        srcTag(`${div} Division · ${progs} programmes`);
    }
    return `<b>${div} Division</b><br/>Reach: <span class="bot-num">${fmt(reach)}</span><br/>${wPct}% women · ${progs} programmes active` +
      srcTag(`${div} Division`);
  }

  /* ── District query ─────────────────────────────────────────── */
  if (ents.districts.length && !geoLabel) {
    const name = ents.districts[0];
    const p = districtProfile(d, name);
    if (!p) return `No data found for <b>${name}</b>.`;
    if (intent === 'women') {
      return `<b>${name}</b> (${p.division})<br/>Women: <span class="bot-num">${fmt(p.women)}</span> — ${Math.round(p.womenPct)}% of reach` +
        srcTag(`${name} · ${p.programmesActive} programmes`);
    }
    const outcomeNote = p.topOutcomes[0] ? `<div class="chat-section"><b>Top outcome:</b> ${fmt(p.topOutcomes[0].value)} · ${p.topOutcomes[0].name}</div>` : '';
    return `<b>${name}</b> · ${p.division} Division<br/>` +
      `Reach: <span class="bot-num">${fmt(p.reach)}</span> · ${Math.round(p.womenPct)}% women<br/>` +
      `${p.programmesActive} programmes · ${p.sdgsTouched} SDGs` +
      outcomeNote +
      srcTag(`${name} · ${p.programmesActive} programmes`);
  }

  /* ── C2: Pillar query (SF-01…SF-07) — rich answer ──────────── */
  if (ents.pillars.length || intent === 'pillar' || intent === 'progress') {
    const sp = ents.pillars[0];
    if (!sp) {
      // All pillars summary
      const rows = [...reachByPillar(d).entries()].sort((a,b) => b[1]-a[1]);
      return `<b>All Strategic Focus Areas:</b><br/>` +
        rows.map(([k,v]) => {
          const m = PILLAR_2030[k] || {};
          const pct = m.target ? Math.min(100, Math.round(v/m.target*100)) : 0;
          return `<b>${spToSf(k)}</b> ${m.short} — <span class="bot-num">${fmt(v)}</span> <span style="color:#888">(${pct}%)</span>`;
        }).join('<br/>') + srcTag('7 Strategic Focus Areas');
    }
    const p = pillarProfile(d, sp);
    if (!p) return `No data for <b>${spToSf(sp)}</b>.`;

    const pct = Math.round(p.progressPct || 0);
    const bar = asciiBar(pct);
    const topProgs = p.programmes.slice(0, 3)
      .map(x => `<b>${x.code}</b> ${fmt(x.reach)}`).join(' · ') || 'No programme data';
    const outcomes = p.topOutcomes.slice(0, 2)
      .map(o => `• ${fmt(o.value)} ${o.name}`).join('<br/>') || '• Not yet tracked';
    const sfLabel = spToSf(sp);

    return `<b>${sfLabel} — ${p.name}</b><br/>` +
      `Reach: <span class="bot-num">${fmt(p.reach)}</span> · ${Math.round(p.womenPct)}% women<br/>` +
      `<div class="chat-section">` +
        `<div style="color:#666;font-size:11px;margin-bottom:3px;">2030 Target: ${p.targetLabel}</div>` +
        `<span class="bot-bar">${bar}</span>` +
      `</div>` +
      `<div class="chat-section"><b>Leading programmes:</b><br/>${topProgs}</div>` +
      `<div class="chat-section"><b>Key outcomes${geoLabel}:</b><br/>${outcomes}</div>` +
      `<div style="margin-top:5px;font-size:11px;color:#888;">Active in ${p.districts} districts</div>` +
      srcTag(`${sfLabel} · ${p.programmes.length} programmes · ${p.districts} districts`);
  }

  /* ── C3: Programme query — rich answer ─────────────────────── */
  if (ents.programmes.length || intent === 'programme' || intent === 'describe') {
    const code = ents.programmes[0];
    if (!code) {
      const top = [...reachByProgramme(d).entries()].sort((a,b) => b[1]-a[1]).slice(0,5);
      return `<b>Top Programmes by Reach:</b><br/>` +
        top.map(([c,v]) => `<b>${c}</b> — <span class="bot-num">${fmt(v)}</span>`).join('<br/>') +
        srcTag('16 programmes · all districts');
    }
    const p = programmeProfile(d, code);
    if (!p) return `No data for programme <b>${code}</b>.`;

    // Pillar label from full strategic_pillar string
    const pillarCode = p.pillar?.slice(0,5) || '';
    const pillarLabel = pillarCode ? spToSf(pillarCode) : '—';
    const pillarShort = PILLAR_2030[pillarCode]?.short || '';

    // SDG chips
    const sdgChips = p.sdgs.slice(0,4)
      .map(s => { const m = SDG_META[s] || {}; return `<span class="chat-pill" style="background:${m.color||'#E31B6D'}22;color:${m.color||'#E31B6D'};">SDG ${m.num||'?'}</span>`; })
      .join('');

    // Top 3 districts
    const topDists = p.districtReach.slice(0,3)
      .map(dr => `<b>${dr.district}</b> ${fmt(dr.reach)}`).join(' · ') || '—';

    // Top outcome
    const topOut = p.topOutcomes[0] ? `${fmt(p.topOutcomes[0].value)} · ${p.topOutcomes[0].name}` : 'Not yet tracked';

    return `<b>${p.code} — ${p.name}</b>${geoLabel ? ` <span style="color:#888;">(${geoLabel.trim()})</span>` : ''}<br/>` +
      `<span style="color:#666;font-size:11px;line-height:1.5;">${p.description}</span><br/>` +
      `<div class="chat-section">` +
        `Reach: <span class="bot-num">${fmt(p.reach)}</span> · ${Math.round(p.womenPct)}% women<br/>` +
        `${p.districtsActive} districts active` +
      `</div>` +
      `<div class="chat-section">` +
        `<b>Strategic Focus:</b> ${pillarLabel}${pillarShort ? ' · ' + pillarShort : ''}<br/>` +
        `<b>SDGs:</b> ${sdgChips || '—'}` +
      `</div>` +
      `<div class="chat-section"><b>Top districts:</b> ${topDists}</div>` +
      `<div class="chat-section"><b>Key outcome:</b> ${topOut}</div>` +
      srcTag(`${p.code} · ${pillarLabel} · ${p.districtsActive} districts`);
  }

  /* ── SDG query ─────────────────────────────────────────────── */
  if (ents.sdgs.length || intent === 'sdg') {
    const key = ents.sdgs[0];
    if (!key) return 'Which SDG? Try "SDG 3 reach" or "SDG 1 reach".';
    const reachMap = reachBySDG(d);
    const v    = reachMap.get(key) || 0;
    const meta = SDG_META[key] || {};
    if (v === 0) return `<b>${key}: ${meta.short || ''}</b><br/>Not yet tracked in FY2025.` + srcTag(key);
    // Find which programmes contribute
    const progRows = d.filter(r => r.primary_sdg?.startsWith(key));
    const progs = [...new Set(progRows.map(r => r.programmes))].slice(0,4).join(', ');
    const dists = new Set(progRows.filter(r => (r.value||0)>0).map(r => r.district)).size;
    return `<b>${key}: ${meta.short || ''}</b><br/>` +
      `Reach: <span class="bot-num">${fmt(v)}</span><br/>` +
      `<div class="chat-section"><b>Via programmes:</b> ${progs || '—'}<br/><b>Coverage:</b> ${dists} districts</div>` +
      srcTag(`${key} · ${dists} districts`);
  }

  /* ── General reach (fallback) ───────────────────────────────── */
  const total = totalParticipants(d);
  const women = womenReached(d);
  const dists = activeDistricts(d);
  const wPct  = total > 0 ? Math.round(women / total * 100) : 0;
  return `<b>BRAC FY2025 Overall</b><br/>` +
    `Total reach: <span class="bot-num">${fmt(total)}</span><br/>` +
    `${wPct}% women · ${dists} districts · 15 programmes` +
    srcTag('All programmes · 64 districts');
}

/* ---- UI helpers ---------------------------------------------- */
function addMessage(text, role) {
  const box = document.getElementById('chatbot-messages');
  if (!box) return;
  const msg = document.createElement('div');
  msg.className = `chat-msg ${role}`;
  msg.innerHTML = text;
  box.appendChild(msg);
  box.scrollTop = box.scrollHeight;
}

function handleQuery(raw) {
  if (!raw.trim()) return;
  addMessage(raw, 'user');
  const answer = answerQuery(raw);
  setTimeout(() => addMessage(answer, 'bot'), 180);
}

/* ---- Init ---------------------------------------------------- */
function initChatbot() {
  const wrap = document.createElement('div');
  wrap.innerHTML = CHAT_HTML;
  document.body.appendChild(wrap);

  const fab   = document.getElementById('chatbot-fab');
  const panel = document.getElementById('chatbot-panel');
  const close = document.getElementById('chatbot-close');
  const input = document.getElementById('chatbot-input');
  const send  = document.getElementById('chatbot-send');
  const sugg  = document.getElementById('chatbot-suggestions');

  sugg.innerHTML = SUGGESTIONS.map(s => `<button class="chat-suggestion">${s}</button>`).join('');
  sugg.querySelectorAll('.chat-suggestion').forEach(btn => {
    btn.addEventListener('click', () => {
      input.value = btn.textContent;
      handleQuery(btn.textContent);
      input.value = '';
    });
  });

  addMessage(
    'Hi! Ask me about BRAC\'s FY2025 reach — try any <b>SF-01…SF-07</b> pillar, a programme like <b>MF</b> or <b>health</b>, a district, or the suggestions above.',
    'bot'
  );

  fab.addEventListener('click',   () => panel.classList.toggle('open'));
  close.addEventListener('click', () => panel.classList.remove('open'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') panel.classList.remove('open'); });
  send.addEventListener('click',  () => { handleQuery(input.value); input.value = ''; });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { handleQuery(input.value); input.value = ''; } });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatbot);
} else {
  initChatbot();
}
