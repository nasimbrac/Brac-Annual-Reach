'use strict';
(function () { var s = document.getElementById('dbg-status'); if (s) s.textContent = '✓ constants.js loaded'; })();

/* ================================================================
 * UNITS — single source of truth for data.json unit strings.
 * Any change in data.json only needs updating here.
 * ============================================================== */
const UNITS = {
  PARTICIPANT: 'Participant',
  SERVICE: 'Service',
  SERVICE_POINT: 'Service Point/Center/Clinic/Office',
  HOUSEHOLD: 'Household',
  STUDENT: 'Student',
  BDT: 'BDT',
};

/* ================================================================
 * PILLAR_2030 — BRAC Strategy 2026–2030 institutional focus areas.
 * Each pillar now has a distinct accent color for visual separation.
 * ============================================================== */
const PILLAR_2030 = {
  'SP-01': { name: 'Promoting Inclusive Job Creation in Urban and Peri-Urban Areas', short: 'Inclusive Job Creation', target: 1000000, targetLabel: '1M jobs', icon: 'work', color: '#7C3AED' },
  'SP-02': { name: 'Enhancing Quality Education Nationally and ensure Equitable Access to Education in Remote and Hard-to-Reach Areas', short: 'Quality Education', target: 625000, targetLabel: '625K ECD children', icon: 'school', color: '#1D4ED8' },
  'SP-03': { name: 'Expanding Financial Choices for Resilient and Inclusive Growth', short: 'Financial Inclusion', target: 20000000, targetLabel: '20M financial clients', icon: 'account_balance_wallet', color: '#15803D' },
  'SP-04': { name: 'Reducing Regional Inequalities and Increasing Resilience of Households Graduating Out of Ultra-Poverty', short: 'Reducing Inequalities & Poverty', target: 350000, targetLabel: '350K HH graduated', icon: 'diversity_3', color: '#C2410C' },
  'SP-05': { name: 'Enhancing Resilience of Women Smallholder Farmers and Climate-Smart Agricultural Systems', short: 'Climate-Smart Agriculture', target: 1250000, targetLabel: '1.25M smallholder farmers', icon: 'agriculture', color: '#0E7490' },
  'SP-06': { name: 'Significantly Reducing Child Marriage and Expanding Women\'s Workforce Participation', short: 'Child Rights & Women\'s Empowerment', target: 65000, targetLabel: '65K Swapnosarothi girls', icon: 'favorite', color: '#BE185D' },
  'SP-07': { name: 'Strengthening Primary Healthcare and Integrated Service Delivery', short: 'Primary Healthcare', target: 3500000, targetLabel: '3.5M integrated PHC', icon: 'health_and_safety', color: '#B45309' },
};

// Display helper: SP-0X → SF-0X (Strategic Focus, as used in BRAC communications)
const spToSf = sp => (sp || '').replace('SP-', 'SF-');

/* ================================================================
 * PROGRAMME NAMES, DESCRIPTIONS & ICONS
 * ============================================================== */
const PROGRAMME_NAMES = {
  'BEP': 'BRAC Education Programme',
  'BHP': 'BRAC Health Programme',
  'BYP': 'BRAC Youth Programme',
  'CCP': 'Climate Change Programme',
  'DRMP': 'Disaster Risk Management Programme',
  'IDP': 'Integrated Development Programme',
  'MEP': 'Midwifery Education Programme',
  'MF': 'Microfinance',
  'Migration': 'Safe Migration Programme',
  'SCP': 'Social Community Programme',
  'SDP': 'Skills Development Programme',
  'SELP': 'Social Empowerment and Legal Protection',
  'TBCP': 'TB Control Programme',
  'UDP': 'Urban Development Programme',
  'UPGP': 'Ultra-Poor Graduation Programme',
  'WASH': 'Water, Sanitation & Hygiene',
};

const PROGRAMME_DESC = {
  'BEP': 'Pre-primary and non-formal education reaching the hardest-to-reach children across rural Bangladesh, with a focus on school readiness and learning continuity.',
  'BHP': 'Community health workers delivering essential maternal, neonatal, and primary care services in underserved areas where formal health infrastructure is limited.',
  'BYP': 'Empowering young people with life skills, civic engagement, and pathways to economic participation and leadership through structured youth development.',
  'CCP': 'Strengthening community resilience against climate shocks through ecosystem-based adaptation, sustainable livelihoods, and disaster risk reduction.',
  'DRMP': 'Disaster preparedness, emergency humanitarian response, and climate-smart environmental management to protect vulnerable populations across Bangladesh.',
  'IDP': 'Integrated multi-sector programming addressing poverty, health, education, and social needs holistically in geographic pockets of extreme deprivation.',
  'MEP': 'Training skilled midwives and deploying them to underserved communities — reducing maternal and neonatal mortality through competency-based midwifery education.',
  'MF': 'Financial inclusion through microloans, savings products, and micro-insurance for low-income households — BRAC\'s largest programme by reach.',
  'Migration': 'Protecting and empowering workers who migrate for overseas employment through pre-departure orientation, skills training, and return reintegration support.',
  'SCP': 'Social mobilisation, formation of community groups, and grassroots leadership development to strengthen collective voice and local governance.',
  'SDP': 'Market-relevant vocational training and enterprise development that connects graduates directly to employment opportunities and value chains.',
  'SELP': 'Legal aid, social protection linkages, and rights-based support for the most vulnerable communities — particularly women facing violence and discrimination.',
  'TBCP': 'TB detection, treatment adherence support, and community education to reduce the communicable disease burden in high-prevalence areas of Bangladesh.',
  'UDP': 'Urban poverty alleviation through livelihood support, health services, and housing improvements in city and peri-urban slum communities.',
  'UPGP': 'Transformative multi-year programme combining asset transfer, coaching, and social support to help ultra-poor households graduate out of extreme poverty.',
  'WASH': 'Safe drinking water access, improved sanitation facilities, and sustained hygiene behaviour change — foundational to child health and dignity.',
};

const PROGRAMME_ICONS = {
  'BEP': 'school',
  'BHP': 'health_and_safety',
  'BYP': 'groups',
  'CCP': 'eco',
  'DRMP': 'storm',
  'IDP': 'hub',
  'MEP': 'pregnant_woman',
  'MF': 'account_balance_wallet',
  'Migration': 'flight',
  'SCP': 'people',
  'SDP': 'volunteer_activism',
  'SELP': 'engineering',
  'TBCP': 'coronavirus',
  'UDP': 'apartment',
  'UPGP': 'diversity_3',
  'WASH': 'water_drop',
};

/* ================================================================
 * STRATEGIC_GEOS — geographic clusters for field-level targeting.
 * These reflect Bangladesh's agro-ecological and development zones.
 * ============================================================== */
const STRATEGIC_GEOS = {
  all: { label: 'All Bangladesh', description: 'All 64 districts', districts: null },
  coastal: { label: 'Coastal', description: 'Climate-vulnerable coastal & delta districts', districts: ["Cox's Bazar", "Patuakhali", "Barguna", "Bhola", "Pirojpur", "Khulna", "Satkhira", "Bagerhat", "Noakhali", "Feni"] },
  haor: { label: 'Haor', description: 'Flood-prone north-eastern wetland basin districts', districts: ['Sunamganj', 'Habiganj', 'Netrokona', 'Kishoreganj'] },
  char: { label: 'Char', description: 'River island (char) communities with seasonal displacement', districts: ['Kurigram', 'Gaibandha', 'Jamalpur', 'Sirajganj'] },
  barind: { label: 'Barind', description: 'Water-stressed north-western barind tract districts', districts: ['Naogaon', 'Chapainawabganj', 'Rajshahi', 'Natore'] },
  cht: { label: 'CHT', description: 'Chittagong Hill Tracts — remote, ethnically diverse districts', districts: ['Bandarban', 'Rangamati', 'Khagrachhari'] },
};

/* ================================================================
 * SDG_META — UN 2030 Sustainable Development Goals metadata
 * ============================================================== */
const SDG_META = {
  'SDG 1': { num: 1, short: 'No Poverty', color: '#E5243B', abbr: 'POVERTY' },
  'SDG 2': { num: 2, short: 'Zero Hunger', color: '#DDA63A', abbr: 'HUNGER' },
  'SDG 3': { num: 3, short: 'Good Health', color: '#4C9F38', abbr: 'HEALTH' },
  'SDG 4': { num: 4, short: 'Quality Education', color: '#C5192D', abbr: 'EDUCATION' },
  'SDG 5': { num: 5, short: 'Gender Equality', color: '#FF3A21', abbr: 'GENDER' },
  'SDG 6': { num: 6, short: 'Clean Water', color: '#26BDE2', abbr: 'WATER' },
  'SDG 7': { num: 7, short: 'Clean Energy', color: '#FCC30B', abbr: 'ENERGY' },
  'SDG 8': { num: 8, short: 'Decent Work', color: '#A21942', abbr: 'WORK' },
  'SDG 9': { num: 9, short: 'Industry & Infrastructure', color: '#FD6925', abbr: 'INDUSTRY' },
  'SDG 10': { num: 10, short: 'Reduced Inequalities', color: '#DD1367', abbr: 'EQUITY' },
  'SDG 11': { num: 11, short: 'Sustainable Cities', color: '#FD9D24', abbr: 'CITIES' },
  'SDG 12': { num: 12, short: 'Responsible Consumption', color: '#BF8B2E', abbr: 'CONSUME' },
  'SDG 13': { num: 13, short: 'Climate Action', color: '#3F7E44', abbr: 'CLIMATE' },
  'SDG 14': { num: 14, short: 'Life Below Water', color: '#0A97D9', abbr: 'OCEAN' },
  'SDG 15': { num: 15, short: 'Life on Land', color: '#56C02B', abbr: 'LAND' },
  'SDG 16': { num: 16, short: 'Peace & Justice', color: '#00689D', abbr: 'PEACE' },
  'SDG 17': { num: 17, short: 'Partnerships', color: '#19486A', abbr: 'PARTNER' },
};

/* ================================================================
 * MAP & DATA CONFIG
 * ============================================================== */
const REFRESH_INTERVAL_MS = 5000;
const DATA_URL = './data.json';
const TILE_URL = 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png';
const TILE_URL_LABELS = 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png';
const BD_BOUNDS = [[20.60, 87.90], [26.70, 92.80]];
const GEOJSON_URL = './bd-districts.geojson';
const GEOJSON_URL_CDN = 'https://cdn.jsdelivr.net/gh/fahimreza-dev/bangladesh-geojson@master/bd-districts.geojson';
const DIVISIONS_GEOJSON_URL = 'https://cdn.jsdelivr.net/gh/fahimreza-dev/bangladesh-geojson@master/bd-divisions.geojson';
const DIVISIONS_GEOJSON_URL_ALT = 'https://raw.githubusercontent.com/nurulislam/bangladesh-map/master/json/divisions.geojson';
const SP_DATA_URL = './data/service-points.json';
const SP_TYPES = [
  { key: 'Branch Office',    label: 'Office',            icon: 'business' },
  { key: 'Medical Camp',     label: 'Medical Camps',     icon: 'medical_services' },
  { key: 'MCP',              label: 'MCPs',              icon: 'vaccines' },
  { key: 'School',           label: 'NGO Schools',       icon: 'school' },
  { key: 'ECD Centre',       label: 'ECD Centres',       icon: 'child_care' },
  { key: 'BSC',              label: 'BSCs',              icon: 'storefront' },
  { key: 'Legal Aid Clinic', label: 'Legal Aid Clinics', icon: 'gavel' },
];

// Static division centroids — defined once, never recalculated per render
const DIVISION_CENTROIDS = [
  { name: 'Dhaka', lat: 23.60, lng: 90.10 },
  { name: 'Mymensingh', lat: 24.75, lng: 90.40 },
  { name: 'Chattogram', lat: 22.35, lng: 91.82 },
  { name: 'Sylhet', lat: 24.70, lng: 91.90 },
  { name: 'Rajshahi', lat: 24.40, lng: 88.60 },
  { name: 'Khulna', lat: 22.85, lng: 89.55 },
  { name: 'Barishal', lat: 22.40, lng: 90.38 },
  { name: 'Rangpur', lat: 25.75, lng: 89.25 },
];

// Geographic cluster theme colours — distinct, accessible palette
const GEO_COLORS = {
  coastal: '#0891B2',
  haor: '#1D4ED8',
  char: '#D97706',
  barind: '#15803D',
  cht: '#7C3AED',
};

// Division dot colours — 8 distinct colours, one per administrative division
const DIVISION_DOT_COLORS = {
  'Dhaka': '#E31B6D',  // BRAC magenta
  'Chattogram': '#1D4ED8',  // blue
  'Khulna': '#059669',  // emerald
  'Rajshahi': '#D97706',  // amber
  'Sylhet': '#7C3AED',  // purple
  'Barishal': '#0891B2',  // cyan
  'Rangpur': '#DC2626',  // red
  'Mymensingh': '#0D9488',  // teal
};

/* ================================================================
 * AR_2025 — Annual Report 2024-25 headline figures.
 * These differ from data.json because the AR uses broader definitions
 * (awareness events, indirect reach, service recipients) while data.json
 * counts only direct programme participants with explicit disaggregation.
 * Use these ONLY for footnotes/annotations — never as the primary KPI.
 * ============================================================== */
const AR_2025 = {
  totalReach:          26000000,     // "some form of support" — wider than Participant unit
  womenReached:        19000000,     // all women in reach incl. awareness messaging
  financialInclusion:  16000000,     // people who accessed financial services
  householdsGraduated: 64794,        // HH graduated from extreme poverty (UPGP)
  healthServices:      8000000,      // people reached with doorstep healthcare through CHWs (BHP Annual Report 2025)
  safeDeliveries:      337384,       // BHP — data.json only shows 10K (incomplete capture)
  migration:           727186,       // Migration — severely undercounted in data.json (<10K)
  disasterRisk:        5000000,      // DRMP — data.json shows 989K
  disabilities:        223425,       // persons with disabilities reached — not in data.json
  mfPortfolio:         402400000000, // Outstanding loan portfolio, XLS May 2025 point-in-time
};

/* ================================================================
 * AR_2025_PROG — Annual Report 2024-25 reach figures per programme.
 * Used to override data.json totals where the programme data is
 * incomplete or uses a different measurement unit than the AR.
 * District-level breakdowns still come from data.json.
 * ============================================================== */
const AR_2025_PROG = {
  'MF': {
    reach:   16000000,
    note:    'Annual Report 2025: 16M people accessed financial services or awareness',
    extras: [
      { label: 'Direct Service Access',      value: 7900000, note: 'People with direct access to BRAC financial services' },
      { label: "Women's Financial Literacy",  value: 5700000, note: 'Women equipped with financial literacy skills' },
    ],
  },
  'BHP': {
    reach:   8000000,
    note:    'Annual Report 2025: 8M people reached with doorstep primary healthcare through CHWs',
    sdgAlignment: [
      { sdg: 'SDG 2',  color: '#DDA63A', short: 'Zero Hunger',    note: 'Equitable healthcare supporting overall nutrition and well-being.' },
      { sdg: 'SDG 3',  color: '#4C9F38', short: 'Good Health',    note: 'Primary driver for universal health coverage and disease elimination.' },
      { sdg: 'SDG 13', color: '#3F7E44', short: 'Climate Action', note: 'Integrating health resilience into national disaster and environment plans.' },
    ],
    highlights: [
      { icon: 'monitor_heart', label: 'NCD Screened',      value: 987866,  note: '286 upazilas · 35 districts · 60,176 enrolled in formal care · 45% HTN control' },
      { icon: 'visibility',    label: 'Eye Care',          value: 1600000, note: 'People screened or received eye care services via community outreach camps' },
      { icon: 'bug_report',    label: 'Dengue Campaigns',  value: 4604,    note: 'Vector breeding-source reduction campaigns · 91 targeted drives in Barguna' },
      { icon: 'accessibility', label: 'Rehabilitation',    value: 1355,    note: 'Prosthetic limbs & braces at BLBC · NITOR centre approved Dec 2025' },
    ],
    extras: [
      { label: 'Maternal Care',        value: 1100000, note: 'Antenatal and postnatal care services provided' },
      { label: 'Disease Diagnostics',  value: 3500000, note: 'Communicable disease diagnostic services (TB, malaria & others)' },
      { label: 'Safe Deliveries',      value: 337384,  note: '1 in 4 safe deliveries in Bangladesh' },
      { label: 'TB Treated',           value: 239432,  note: 'Confirmed TB patients received treatment · 94% success rate' },
      { label: 'Malaria Tested',       value: 1100000, note: '2 in 3 malaria tests via BRAC · 100% treatment completion' },
    ],
  },
  'DRMP': {
    reach:   5000000,
    note:    'Annual Report 2025: 5M received disaster risk reduction services',
    extras: [
      { label: 'HH Preparedness',  value: 1000000, note: 'Received capacity building & simulations' },
      { label: 'Early Warning HH', value: 218134,  note: 'Received weather forecasts & alerts' },
      { label: 'Relief HH',        value: 5419,    note: 'Direct humanitarian support' },
    ],
  },
  'Migration': {
    reach: 727186,
    note:  'Annual Report 2025: migrant workers, returnees & trafficking survivors',
    extras: [],
  },
  'BEP': {
    reach:   102486,
    note:    'Annual Report 2025: children accessed education services',
    extras: [
      { label: 'Retention Rate', value: 99,    note: '99% of students continued their education', highlight: true },
      { label: 'Graduates',      value: 94281, note: 'Children graduated from BRAC schools' },
    ],
  },
  'UDP': {
    reach:   593559,
    note:    'Annual Report 2025: urban residents received support',
    extras: [],
  },
  'WASH': {
    reach:   524982,
    note:    'Annual Report 2025: people accessed WASH services & awareness',
    extras: [],
  },
  'SDP': {
    reach:   75862,
    note:    'Annual Report 2025: people received technical skills training',
    extras: [],
  },
  'SELP': {
    reach:   1100000,
    note:    'Annual Report 2025: women & girls received VAWG awareness & legal aid',
    extras: [
      { label: 'Workplace Safety', value: 34284, note: 'Teachers, students & staff — safeguarding awareness' },
    ],
  },
  'CCP': {
    reach:   18849,
    unit:    'HH',
    note:    'Annual Report 2025: households accessed climate-adaptive solutions',
    extras: [],
  },
};
