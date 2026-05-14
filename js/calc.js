'use strict';
(function(){ var s=document.getElementById('dbg-status'); if(s) s.textContent='✓ calc.js loaded'; })();

/* ================================================================
 * PREDICATES
 * ============================================================== */
const isPart       = r => r.unit === UNITS.PARTICIPANT;
const isTotalPart  = r => isPart(r) && r.disaggregation === 'Total';
const isFemalePart = r => isPart(r) && r.disaggregation === 'Female';
const isMalePart   = r => isPart(r) && r.disaggregation === 'Male';

/* ================================================================
 * CORE AGGREGATORS
 * ============================================================== */
const sumWhere = (data, fn) =>
  data.reduce((s, r) => s + (fn(r) ? (r.value || 0) : 0), 0);

function groupSum(data, keyFn, filterFn = () => true) {
  const map = new Map();
  for (const r of data) {
    if (!filterFn(r)) continue;
    const k = keyFn(r);
    if (k == null || k === '') continue;
    map.set(k, (map.get(k) || 0) + (r.value || 0));
  }
  return map;
}

function distinctSet(data, keyFn, filterFn = () => true) {
  const set = new Set();
  for (const r of data) {
    if (!filterFn(r)) continue;
    const k = keyFn(r);
    if (k != null && k !== '') set.add(k);
  }
  return set;
}

/* ================================================================
 * TOP-LEVEL METRICS
 * ============================================================== */
const totalParticipants   = d => sumWhere(d, isTotalPart);
const womenReached        = d => sumWhere(d, isFemalePart);
const menReached          = d => sumWhere(d, isMalePart);
const totalDisbursedBDT   = d => sumWhere(d, r => r.unit === UNITS.BDT          && r.disaggregation === 'Total');
const totalServices       = d => sumWhere(d, r => r.unit === UNITS.SERVICE       && r.disaggregation === 'Total');
const totalServicePoints  = d => sumWhere(d, r => r.unit === UNITS.SERVICE_POINT && r.disaggregation === 'Total');
const totalHouseholds     = d => sumWhere(d, r => r.unit === UNITS.HOUSEHOLD     && r.disaggregation === 'Total');
const totalStudents       = d => sumWhere(d, r => r.unit === UNITS.STUDENT       && r.disaggregation === 'Total');

const activeDistricts         = d => distinctSet(d, r => r.district,                     r => (r.value || 0) > 0).size;
const activeProgrammes        = d => distinctSet(d, r => r.programmes).size;
const activePillars           = d => distinctSet(d, r => r.strategic_pillar?.slice(0, 5), r => r.strategic_pillar).size;
const activeSDGs              = d => distinctSet(d, r => r.primary_sdg,                  r => r.primary_sdg).size;
const activeServiceCategories = d => distinctSet(d, r => r.service_category,             r => r.service_category).size;
const activeDivisions         = d => distinctSet(d, r => r.division).size;

const sdgKey = s => s ? s.split(':')[0].trim() : null;

const reachByDivision  = d => groupSum(d, r => r.division,                          isTotalPart);
const reachByDistrict  = d => groupSum(d, r => r.district,                          isTotalPart);
const reachByProgramme = d => groupSum(d, r => r.programmes,                        isTotalPart);
const reachByPillar    = d => groupSum(d, r => r.strategic_pillar?.slice(0, 5),      r => isTotalPart(r) && r.strategic_pillar);
const reachBySDG       = d => groupSum(d, r => sdgKey(r.primary_sdg),               r => isTotalPart(r) && r.primary_sdg);
const womenByDivision  = d => groupSum(d, r => r.division,                          isFemalePart);
const womenByDistrict  = d => groupSum(d, r => r.district,                          isFemalePart);
const womenByProgramme = d => groupSum(d, r => r.programmes,                        isFemalePart);

/* ================================================================
 * DIVISION TABLE — single O(n) pass (no per-division filter loops)
 * ============================================================== */
function divisionTable(d) {
  const acc = new Map();
  for (const r of d) {
    const div = r.division;
    if (!div) continue;
    if (!acc.has(div)) acc.set(div, { division: div, participants: 0, women: 0, services: 0, servicePts: 0, households: 0, students: 0 });
    const row = acc.get(div);
    if (isTotalPart(r))                                                         row.participants += r.value || 0;
    if (isFemalePart(r))                                                        row.women        += r.value || 0;
    if (r.unit === UNITS.SERVICE       && r.disaggregation === 'Total')         row.services     += r.value || 0;
    if (r.unit === UNITS.SERVICE_POINT && r.disaggregation === 'Total')         row.servicePts   += r.value || 0;
    if (r.unit === UNITS.HOUSEHOLD     && r.disaggregation === 'Total')         row.households   += r.value || 0;
    if (r.unit === UNITS.STUDENT       && r.disaggregation === 'Total')         row.students     += r.value || 0;
  }
  return [...acc.values()].map(row => ({
    ...row,
    womenPct: row.participants ? (row.women / row.participants) * 100 : 0,
  })).sort((a, b) => b.participants - a.participants);
}

/* ================================================================
 * PROFILE BUILDERS
 * ============================================================== */
function topNByValue(rows, metricType, n = 5) {
  const grouped = new Map();
  for (const r of rows) {
    if (r.metric_type !== metricType || !(r.value > 0)) continue;
    const k = r.metric_rename || r.metric_name;
    grouped.set(k, (grouped.get(k) || 0) + r.value);
  }
  return [...grouped.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

function districtProfile(data, name) {
  const rows = data.filter(r => r.district === name);
  if (!rows.length) return null;
  const reach            = sumWhere(rows, isTotalPart);
  const women            = sumWhere(rows, isFemalePart);
  const progRows         = rows.filter(r => (r.value || 0) > 0);
  const programmesActive = distinctSet(progRows, r => r.programmes).size;
  const pillarsActive    = [...distinctSet(rows, r => r.strategic_pillar?.slice(0, 5), r => r.strategic_pillar)].sort();
  const sdgsTouched      = distinctSet(rows, r => r.primary_sdg, r => r.primary_sdg && (r.value || 0) > 0).size;
  const programmesReach  = [...groupSum(rows, r => r.programmes, isTotalPart).entries()]
                            .map(([k, v]) => ({ code: k, reach: v }))
                            .sort((a, b) => b.reach - a.reach);
  return {
    name,
    division:         rows[0].division,
    lat:              rows[0].district_lat,
    lng:              rows[0].district_long,
    reach, women,
    womenPct:         reach ? (women / reach) * 100 : 0,
    programmesActive,
    pillarsActive,
    sdgsTouched,
    topInputs:        topNByValue(rows, 'Input',   5),
    topOutputs:       topNByValue(rows, 'Output',  5),
    topOutcomes:      topNByValue(rows, 'Outcome', 5),
    hasOutcomes:      rows.some(r => r.metric_type === 'Outcome' && (r.value || 0) > 0),
    programmesReach,
  };
}

function programmeProfile(data, code) {
  const rows           = data.filter(r => r.programmes === code);
  if (!rows.length) return null;
  const reach          = sumWhere(rows, isTotalPart);
  const women          = sumWhere(rows, isFemalePart);
  const districtsActive = distinctSet(rows, r => r.district, r => (r.value || 0) > 0).size;
  const sdgs           = [...distinctSet(rows, r => sdgKey(r.primary_sdg), r => r.primary_sdg && (r.value || 0) > 0)].sort();
  const pillars        = [...distinctSet(rows, r => r.strategic_pillar?.slice(0, 5), r => r.strategic_pillar)];
  const districtReach  = [...groupSum(rows, r => r.district, isTotalPart).entries()]
                          .map(([k, v]) => ({ district: k, reach: v }))
                          .sort((a, b) => b.reach - a.reach);
  return {
    code,
    name:              PROGRAMME_NAMES[code] || code,
    description:       PROGRAMME_DESC[code]  || '',
    icon:              PROGRAMME_ICONS[code] || 'apps',
    pillar:            rows[0].strategic_pillar,
    pillars,
    reach, women,
    womenPct:          reach ? (women / reach) * 100 : 0,
    districtsActive,
    sdgs,
    serviceCategories: [...distinctSet(rows, r => r.service_category, r => r.service_category)],
    topInputs:         topNByValue(rows, 'Input',   6),
    topOutputs:        topNByValue(rows, 'Output',  6),
    topOutcomes:       topNByValue(rows, 'Outcome', 6),
    districtReach,
  };
}

function pillarProfile(data, sp) {
  const rows       = data.filter(r => r.strategic_pillar?.startsWith(sp));
  const reach      = sumWhere(rows, isTotalPart);
  const women      = sumWhere(rows, isFemalePart);
  const districts  = distinctSet(rows, r => r.district, r => (r.value || 0) > 0).size;
  const programmes = [...groupSum(rows, r => r.programmes, isTotalPart).entries()]
                      .map(([code, v]) => ({ code, reach: v }))
                      .sort((a, b) => b.reach - a.reach);
  const meta = PILLAR_2030[sp] || { name: sp, target: 0, targetLabel: '—', icon: 'flag', color: '#E31B6D' };
  return {
    sp, ...meta,
    reach, women,
    womenPct:    reach ? (women / reach) * 100 : 0,
    progressPct: meta.target ? Math.min(100, (reach / meta.target) * 100) : 0,
    districts,
    programmes,
    topOutcomes: topNByValue(rows, 'Outcome', 3),
  };
}

function districtsWithoutOutcomes(data) {
  const all     = distinctSet(data, r => r.district);
  const withOut = distinctSet(data, r => r.district, r => r.metric_type === 'Outcome' && (r.value || 0) > 0);
  return [...all].filter(d => !withOut.has(d));
}

/* ================================================================
 * APPLY FILTERS — includes geo cluster (previously missing)
 * ============================================================== */
function applyFilters(d, f) {
  const geoDists = (f.geo && f.geo !== 'all') ? (STRATEGIC_GEOS[f.geo]?.districts || null) : null;
  return d.filter(r => {
    if (f.pillar    && !r.strategic_pillar?.startsWith(f.pillar)) return false;
    if (f.programme && r.programmes !== f.programme)              return false;
    if (f.division  && r.division   !== f.division)               return false;
    if (f.district  && r.district   !== f.district)               return false;
    if (geoDists    && !geoDists.includes(r.district))            return false;
    return true;
  });
}
