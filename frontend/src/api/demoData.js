// Thandi's demo dataset. All organisations are FICTIONAL, modelled on real South African adverts.
// Every date is relative to "today" so nothing is already closed on demo day.

const d = (offset) => {
  const t = new Date();
  t.setHours(12, 0, 0, 0);
  t.setDate(t.getDate() + offset);
  return t.toISOString().slice(0, 10);
};

const nice = (offset) => new Date(d(offset) + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'long' });

export const THANDI = {
  user: { id: 'u-thandi', email: 'thandi@demo.matchmade', role: 'youth', name: 'Thandi' },
  profile: {
    name: 'Thandi',
    nqf_level: 7,
    qualification_title: 'BSc Computer Science',
    field_of_study_code: 'cs',
    average_pct: 68,
    province_code: 'GP',
    area_code: 'soweto',
    birth_year: 2002,
    employment_status: 'unemployed',
    skill_codes: ['python', 'sql', 'excel'],
    interests: ['internship', 'learnership', 'job', 'bursary'],
    goals: ['cloud_engineer', 'data_analyst'],
    extra_field_codes: [],
    experience_years: 0,
    experience_field_code: null,
  },
  documents: [
    { id: 'doc-cv', type: 'cv', file_name: 'Thandi_CV_2026.pdf', uploaded_on: d(-20), certified_on: null },
    { id: 'doc-id', type: 'certified_id', file_name: 'ID_certified.pdf', uploaded_on: d(-120), certified_on: d(-120) },
    { id: 'doc-tr', type: 'transcript', file_name: 'Wits_transcript.pdf', uploaded_on: d(-60), certified_on: null },
    { id: 'doc-deg', type: 'degree_certificate', file_name: 'BSc_certified.pdf', uploaded_on: d(-30), certified_on: d(-30) },
    { id: 'doc-mat', type: 'matric_certificate', file_name: 'Matric_certified.pdf', uploaded_on: d(-40), certified_on: d(-40) },
  ],
  saved: [{ opportunity_id: 'o1', saved_version: 1 }],
};

const SRC_PORTAL = { name: 'Official company portal', trusted: true };
const SRC_SETA = { name: 'SETA learnership portal', trusted: true };
const SRC_PARTNER = { name: 'Posted by verified partner', trusted: true };

const DOCS_STD = [
  { type: 'cv' },
  { type: 'certified_id', max_age_days: 90 },
];

export const OPPORTUNITIES = [
  // ---------- YES (6) ----------
  {
    id: 'o1', type: 'internship', title: 'Graduate IT Internship', org: { name: 'Ubuntu Digital Labs', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-1), official_url: 'https://example.org/ubuntu-digital/careers', closes_on: d(3),
    stipend: 'R8 500 / month', duration: '12 months', partner_id: null, version: 2,
    version_changes: [
      { field: 'closes_on', text: `Closing date moved from ${nice(1)} to ${nice(3)}` },
      { field: 'required_documents', text: 'Now also requires a certified copy of your degree certificate' },
    ],
    advert: 'Ubuntu Digital Labs invites graduates in IT, Computer Science or a related ICT field with an average of 65% or above to apply for a 12-month graduate internship in Johannesburg. Applicants must be currently unemployed and live in Gauteng. Attach a CV, a certified ID copy (not older than 3 months), your academic transcript, and certified copies of your degree and matric certificates.',
    rules: [
      { id: 'r1a', kind: 'FIELD', targets: ['ict'] },
      { id: 'r1b', kind: 'QUALIFICATION', min_nqf: 7 },
      { id: 'r1c', kind: 'MIN_AVERAGE', min_average: 65 },
      { id: 'r1d', kind: 'EMPLOYMENT', targets: ['unemployed'] },
      { id: 'r1e', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: [...DOCS_STD, { type: 'transcript' }, { type: 'degree_certificate', max_age_days: 90 }, { type: 'matric_certificate', max_age_days: 90 }],
  },
  {
    id: 'o2', type: 'learnership', title: 'Data Analytics Learnership', org: { name: 'Khanyisa Skills Institute', type: 'SETA-accredited provider' },
    source: SRC_PARTNER, verified_on: d(-2), official_url: 'https://example.org/khanyisa/apply', closes_on: d(12),
    stipend: 'R5 000 / month', duration: '12 months', partner_id: 'p-khanyisa', version: 1, version_changes: [],
    advert: 'A 12-month NQF 5 Data Analytics learnership for unemployed youth aged 18 to 35 with Matric and a background in a STEM field. Learners receive a monthly stipend. Submit a CV, certified ID copy and certified matric certificate.',
    rules: [
      { id: 'r2a', kind: 'FIELD', targets: ['stem'] },
      { id: 'r2b', kind: 'QUALIFICATION', min_nqf: 4 },
      { id: 'r2c', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
      { id: 'r2d', kind: 'EMPLOYMENT', targets: ['unemployed'] },
    ],
    required_documents: [...DOCS_STD, { type: 'matric_certificate', max_age_days: 90 }],
  },
  {
    id: 'o3', type: 'job', title: 'Junior Software Developer', org: { name: 'Mzansi Fintech Co.', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-1), official_url: 'https://example.org/mzansi-fintech/jobs', closes_on: d(18),
    stipend: 'R18 000 – R24 000 / month', duration: 'Permanent', partner_id: null, version: 1, version_changes: [],
    advert: 'Entry-level developer role in Rosebank for candidates with a diploma or degree in Computer Science or IT and working knowledge of Python. Candidates must be based in Gauteng. Send your CV and academic transcript.',
    rules: [
      { id: 'r3a', kind: 'FIELD', targets: ['cs', 'it'] },
      { id: 'r3b', kind: 'QUALIFICATION', min_nqf: 6 },
      { id: 'r3c', kind: 'SKILL', skill: 'python' },
      { id: 'r3d', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: [{ type: 'cv' }, { type: 'transcript' }],
  },
  {
    id: 'o4', type: 'learnership', title: 'IT Support Learnership', org: { name: 'Vukani Telecoms', type: 'employer' },
    source: SRC_SETA, verified_on: d(-3), official_url: 'https://example.org/vukani/learnerships', closes_on: d(7),
    stipend: 'R4 500 / month', duration: '12 months', partner_id: null, version: 1, version_changes: [],
    advert: 'IT Support (NQF 4) learnership for unemployed South Africans aged 18–35 with Matric, based in Gauteng. Attach CV and certified ID.',
    rules: [
      { id: 'r4a', kind: 'QUALIFICATION', min_nqf: 4 },
      { id: 'r4b', kind: 'EMPLOYMENT', targets: ['unemployed'] },
      { id: 'r4c', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
      { id: 'r4d', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o5', type: 'learnership', title: 'Digital Skills Bootcamp', org: { name: 'Thuthuka Digital Hub', type: 'training provider' },
    source: SRC_PORTAL, verified_on: d(-2), official_url: 'https://example.org/thuthuka/bootcamp', closes_on: d(25),
    stipend: 'Free + data stipend', duration: '8 weeks', partner_id: null, version: 1, version_changes: [],
    advert: 'Free 8-week bootcamp in AI, cloud and cybersecurity basics for young people aged 18–35 with Matric. Online, with a data stipend. CV and certified ID required.',
    rules: [
      { id: 'r5a', kind: 'QUALIFICATION', min_nqf: 4 },
      { id: 'r5b', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o6', type: 'bursary', title: 'Postgraduate Bursary in Data Science', org: { name: 'Indlela Research Trust', type: 'funder' },
    source: SRC_PORTAL, verified_on: d(-4), official_url: 'https://example.org/indlela/bursary', closes_on: d(30),
    stipend: 'Full tuition + R6 000 / month', duration: '1 year (Honours)', partner_id: null, version: 1, version_changes: [],
    advert: 'Funding for Honours study in Data Science for graduates in ICT, Mathematics or Statistics with an average of at least 65%. Submit transcript, CV and certified ID.',
    rules: [
      { id: 'r6a', kind: 'FIELD', targets: ['ict', 'maths'] },
      { id: 'r6b', kind: 'QUALIFICATION', min_nqf: 7 },
      { id: 'r6c', kind: 'MIN_AVERAGE', min_average: 65 },
    ],
    required_documents: [...DOCS_STD, { type: 'transcript' }],
  },

  // ---------- NEAR MISSES (exactly one rule fails) ----------
  {
    id: 'o7', type: 'internship', title: 'Cloud Support Internship', org: { name: 'Nimbus Cloud Africa', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-1), official_url: 'https://example.org/nimbus/internships', closes_on: d(14),
    stipend: 'R9 000 / month', duration: '12 months', partner_id: null, version: 1, version_changes: [],
    advert: 'Cloud support internship in Midrand for ICT diploma or degree holders in Gauteng. A cloud fundamentals certificate is required.',
    rules: [
      { id: 'r7a', kind: 'FIELD', targets: ['ict'] },
      { id: 'r7b', kind: 'QUALIFICATION', min_nqf: 6 },
      { id: 'r7c', kind: 'SKILL', skill: 'cloud_fundamentals' },
      { id: 'r7d', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o8', type: 'internship', title: 'Junior DevOps Internship', org: { name: 'Ridgeview Networks', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-2), official_url: 'https://example.org/ridgeview/devops', closes_on: d(21),
    stipend: 'R8 000 / month', duration: '12 months', partner_id: null, version: 1, version_changes: [],
    advert: 'DevOps internship for unemployed graduates (NQF 6+) with a recognised cloud fundamentals certificate.',
    rules: [
      { id: 'r8a', kind: 'QUALIFICATION', min_nqf: 6 },
      { id: 'r8b', kind: 'SKILL', skill: 'cloud_fundamentals' },
      { id: 'r8c', kind: 'EMPLOYMENT', targets: ['unemployed'] },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o9', type: 'learnership', title: 'SOC Analyst Learnership', org: { name: 'Shield Cyber Academy', type: 'SETA-accredited provider' },
    source: SRC_SETA, verified_on: d(-2), official_url: 'https://example.org/shield/soc', closes_on: d(16),
    stipend: 'R6 000 / month', duration: '12 months', partner_id: null, version: 1, version_changes: [],
    advert: 'Security Operations Centre learnership for youth aged 18–35 with at least a Higher Certificate and a cybersecurity basics certificate.',
    rules: [
      { id: 'r9a', kind: 'QUALIFICATION', min_nqf: 5 },
      { id: 'r9b', kind: 'SKILL', skill: 'cybersecurity_basics' },
      { id: 'r9c', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o10', type: 'bursary', title: 'Honours Bursary in Computer Science', org: { name: 'Amandla Tech Foundation', type: 'funder' },
    source: SRC_PORTAL, verified_on: d(-5), official_url: 'https://example.org/amandla/bursary', closes_on: d(9),
    stipend: 'Full tuition', duration: '1 year', partner_id: null, version: 1, version_changes: [],
    advert: 'Honours bursary for Computer Science graduates with a minimum average of 70%.',
    rules: [
      { id: 'r10a', kind: 'FIELD', targets: ['cs'] },
      { id: 'r10b', kind: 'QUALIFICATION', min_nqf: 7 },
      { id: 'r10c', kind: 'MIN_AVERAGE', min_average: 70 },
    ],
    required_documents: [...DOCS_STD, { type: 'transcript' }],
  },

  // ---------- CHECK NEEDED ----------
  {
    id: 'o11', type: 'job', title: 'Youth Teaching Assistant (Coding Clubs)', org: { name: 'Sizwe Schools Network', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-3), official_url: 'https://example.org/sizwe/assistants', closes_on: d(10),
    stipend: 'R4 000 / month', duration: '10 months', partner_id: null, version: 1, version_changes: [],
    advert: 'Part-time teaching assistants for after-school coding clubs. Applicants must have Matric and be aged 18 to 23.',
    rules: [
      { id: 'r11a', kind: 'QUALIFICATION', min_nqf: 4 },
      { id: 'r11b', kind: 'AGE_RANGE', age_min: 18, age_max: 23 },
    ],
    required_documents: DOCS_STD,
  },

  // ---------- NO ----------
  {
    id: 'o12', type: 'bursary', title: 'Engineering Bursary', org: { name: 'Mahlangu Power Utilities', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-6), official_url: 'https://example.org/mahlangu/bursary', closes_on: d(20),
    stipend: 'Full bursary', duration: '4 years', partner_id: null, version: 1, version_changes: [],
    advert: 'Bursaries for Electrical or Civil Engineering with an average of 70% or more.',
    rules: [
      { id: 'r12a', kind: 'FIELD', targets: ['eng'] },
      { id: 'r12b', kind: 'MIN_AVERAGE', min_average: 70 },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o13', type: 'funding', title: 'Youth Founder Seed Grant', org: { name: 'Ilanga Enterprise Fund', type: 'funder' },
    source: SRC_PORTAL, verified_on: d(-2), official_url: 'https://example.org/ilanga/grant', closes_on: d(28),
    stipend: 'Up to R50 000', duration: 'Once-off', partner_id: null, version: 1, version_changes: [],
    advert: 'Seed grants for self-employed founders aged 18–35 running a business in KwaZulu-Natal.',
    rules: [
      { id: 'r13a', kind: 'EMPLOYMENT', targets: ['self_employed'] },
      { id: 'r13b', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
      { id: 'r13c', kind: 'LOCATION', targets: ['KZN'] },
    ],
    required_documents: [{ type: 'certified_id', max_age_days: 90 }],
  },
  {
    id: 'o14', type: 'learnership', title: 'Cybersecurity Learnership (Cape Town)', org: { name: 'Atlantic Cyber Works', type: 'employer' },
    source: SRC_SETA, verified_on: d(-3), official_url: 'https://example.org/atlantic/cyber', closes_on: d(11),
    stipend: 'R5 500 / month', duration: '12 months', partner_id: null, version: 1, version_changes: [],
    advert: 'Cybersecurity learnership for Western Cape residents with a cybersecurity basics certificate.',
    rules: [
      { id: 'r14a', kind: 'LOCATION', targets: ['WC'] },
      { id: 'r14b', kind: 'SKILL', skill: 'cybersecurity_basics' },
    ],
    required_documents: DOCS_STD,
  },
  // ---------- CLOSED partner listing (recruiter demo: feedback overdue) ----------
  {
    id: 'o15', type: 'learnership', title: 'Data Capturer Learnership', org: { name: 'Khanyisa Skills Institute', type: 'SETA-accredited provider' },
    source: SRC_PARTNER, verified_on: d(-30), official_url: 'https://example.org/khanyisa/data-capture', closes_on: d(-12),
    stipend: 'R4 000 / month', duration: '12 months', partner_id: 'p-khanyisa', version: 1, version_changes: [],
    advert: 'Data capturing learnership for unemployed youth aged 18–35 with Matric, based in Gauteng.',
    rules: [
      { id: 'r15a', kind: 'QUALIFICATION', min_nqf: 4 },
      { id: 'r15b', kind: 'EMPLOYMENT', targets: ['unemployed'] },
      { id: 'r15c', kind: 'AGE_RANGE', age_min: 18, age_max: 35 },
      { id: 'r15d', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
  // ---------- GOAL TARGETS that need further study ----------
  {
    id: 'o16', type: 'job', title: 'Graduate Data Scientist Programme', org: { name: 'Ndlovu Analytics', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-2), official_url: 'https://example.org/ndlovu/grad', closes_on: d(40),
    stipend: 'R22 000 / month', duration: '18 months', partner_id: null, version: 1, version_changes: [],
    advert: 'Graduate programme for Honours graduates (NQF 8) in Data Science, Statistics or a related ICT field with at least 65% average.',
    rules: [
      { id: 'r16a', kind: 'FIELD', targets: ['data_science', 'maths'] },
      { id: 'r16b', kind: 'QUALIFICATION', min_nqf: 8 },
      { id: 'r16c', kind: 'MIN_AVERAGE', min_average: 65 },
    ],
    required_documents: [...DOCS_STD, { type: 'transcript' }],
  },
  {
    id: 'o17', type: 'job', title: 'Associate Cloud Engineer', org: { name: 'Nimbus Cloud Africa', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-1), official_url: 'https://example.org/nimbus/associate', closes_on: d(33),
    stipend: 'R20 000 / month', duration: 'Permanent', partner_id: null, version: 1, version_changes: [],
    advert: 'Associate cloud engineer for degree holders in ICT with cloud fundamentals and networking skills, based in Gauteng.',
    rules: [
      { id: 'r17a', kind: 'FIELD', targets: ['ict'] },
      { id: 'r17b', kind: 'QUALIFICATION', min_nqf: 7 },
      { id: 'r17c', kind: 'SKILL', skill: 'cloud_fundamentals' },
      { id: 'r17d', kind: 'SKILL', skill: 'networking' },
      { id: 'r17e', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
  // ---------- JUNIOR / INTERMEDIATE roles (need work experience) ----------
  {
    id: 'o18', type: 'job', level: 'intermediate', title: 'Intermediate Cloud Engineer', org: { name: 'Nimbus Cloud Africa', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-1), official_url: 'https://example.org/nimbus/intermediate', closes_on: d(26),
    stipend: 'R38 000 – R45 000 / month', duration: 'Permanent', partner_id: null, version: 1, version_changes: [],
    advert: 'Intermediate cloud engineer with an ICT degree, cloud fundamentals and at least 3 years of experience in ICT. Gauteng based.',
    rules: [
      { id: 'r18a', kind: 'FIELD', targets: ['ict'] },
      { id: 'r18b', kind: 'QUALIFICATION', min_nqf: 7 },
      { id: 'r18c', kind: 'SKILL', skill: 'cloud_fundamentals' },
      { id: 'r18d', kind: 'EXPERIENCE', min_years: 3, field: 'ict' },
      { id: 'r18e', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
  {
    id: 'o19', type: 'job', level: 'junior', title: 'Junior Data Analyst', org: { name: 'Mzansi Fintech Co.', type: 'employer' },
    source: SRC_PORTAL, verified_on: d(-2), official_url: 'https://example.org/mzansi-fintech/analyst', closes_on: d(19),
    stipend: 'R20 000 – R26 000 / month', duration: 'Permanent', partner_id: null, version: 1, version_changes: [],
    advert: 'Junior data analyst with a diploma or degree in ICT or Statistics, SQL skills and 1–2 years of experience.',
    rules: [
      { id: 'r19a', kind: 'FIELD', targets: ['ict', 'maths'] },
      { id: 'r19b', kind: 'QUALIFICATION', min_nqf: 6 },
      { id: 'r19c', kind: 'SKILL', skill: 'sql' },
      { id: 'r19d', kind: 'EXPERIENCE', min_years: 1 },
    ],
    required_documents: [{ type: 'cv' }, { type: 'transcript' }],
  },
  {
    id: 'o20', type: 'job', level: 'intermediate', title: 'ICT Learning Facilitator', org: { name: 'Khanyisa Skills Institute', type: 'SETA-accredited provider' },
    source: SRC_PARTNER, verified_on: d(-1), official_url: 'https://example.org/khanyisa/facilitator', closes_on: d(17),
    stipend: 'R28 000 / month', duration: '2-year contract', partner_id: 'p-khanyisa', version: 1, version_changes: [],
    advert: 'Facilitator for our ICT learnerships. ICT diploma or degree and 3+ years of experience in ICT. Gauteng.',
    rules: [
      { id: 'r20a', kind: 'FIELD', targets: ['ict'] },
      { id: 'r20b', kind: 'QUALIFICATION', min_nqf: 6 },
      { id: 'r20c', kind: 'EXPERIENCE', min_years: 3, field: 'ict' },
      { id: 'r20d', kind: 'LOCATION', targets: ['GP'] },
    ],
    required_documents: DOCS_STD,
  },
];

// Role level of each listing (graduate unless stated). Junior/intermediate listings set it inline.
OPPORTUNITIES.forEach((o) => { o.level ||= { o3: 'junior', o17: 'junior' }[o.id] || 'graduate'; });

// Goal tags (which careers each listing leads to).
const GOAL_TAGS = {
  o1: ['software_dev', 'data_analyst', 'it_support'], o2: ['data_analyst'], o3: ['software_dev'], o4: ['it_support'],
  o5: ['cloud_engineer', 'cyber_analyst'], o6: ['data_analyst'], o7: ['cloud_engineer'], o8: ['cloud_engineer', 'software_dev'],
  o9: ['cyber_analyst'], o10: ['software_dev', 'data_analyst'], o11: ['teacher'], o12: ['engineer'], o13: ['founder'],
  o14: ['cyber_analyst'], o15: ['data_analyst'], o16: ['data_analyst'], o17: ['cloud_engineer'],
  o18: ['cloud_engineer'], o19: ['data_analyst'], o20: ['teacher', 'it_support'],
};
OPPORTUNITIES.forEach((o) => { o.goals = GOAL_TAGS[o.id] || []; });

export const CERTIFICATES = [
  { id: 'c5', name: 'Networking Basics', provider: 'Open Cloud Academy', is_free: true, cost_zar: 0, duration_hours: 12, url: 'https://example.org/open-cloud/networking', teaches: ['networking'] },
  { id: 'c1', name: 'Cloud Fundamentals Certificate', provider: 'Open Cloud Academy', is_free: true, cost_zar: 0, duration_hours: 20, url: 'https://example.org/open-cloud', teaches: ['cloud_fundamentals'] },
  { id: 'c2', name: 'Cybersecurity Essentials', provider: 'SecureSkills SA', is_free: true, cost_zar: 0, duration_hours: 30, url: 'https://example.org/secureskills', teaches: ['cybersecurity_basics'] },
  { id: 'c3', name: 'Cloud Practitioner (paid, with exam)', provider: 'SkyPath Training', is_free: false, cost_zar: 1450, duration_hours: 40, url: 'https://example.org/skypath', teaches: ['cloud_fundamentals', 'networking'] },
  { id: 'c4', name: 'Digital Marketing Short Course', provider: 'Brightside College', is_free: false, cost_zar: 450, duration_hours: 15, url: 'https://example.org/brightside', teaches: ['digital_marketing'] },
];

CERTIFICATES.forEach((c) => { c.kind = 'certificate'; });

// Qualifications a user can study further. `requires` = entry requirements.
export const PROGRAMMES = [
  { id: 'p1', kind: 'programme', name: 'BSc Honours in Data Science', provider: 'Ubuntu University', nqf: 8, field: 'data_science', teaches: ['python', 'sql'], duration_hours: 1200, duration: '1 year full-time', cost_zar: 0, funding: 'Bursary / NSFAS-eligible', apply_by: d(20), requires: { min_nqf: 7, min_average: 65 }, url: 'https://example.org/ubuntu-uni/hons-ds' },
  { id: 'p2', kind: 'programme', name: 'Advanced Diploma in Cloud Computing', provider: 'Gauteng College of Technology', nqf: 7, field: 'ict', teaches: ['cloud_fundamentals', 'networking'], duration_hours: 1200, duration: '1 year', cost_zar: 0, funding: 'NSFAS-eligible', apply_by: d(35), requires: { min_nqf: 6 }, url: 'https://example.org/gct/cloud' },
  { id: 'p3', kind: 'programme', name: 'Higher Certificate in IT Support', provider: 'Soweto TVET College', nqf: 5, field: 'it', teaches: ['networking', 'customer_service'], duration_hours: 900, duration: '1 year', cost_zar: 0, funding: 'NSFAS-eligible', apply_by: d(40), requires: { min_nqf: 4 }, url: 'https://example.org/soweto-tvet/it' },
  { id: 'p4', kind: 'programme', name: 'Postgraduate Certificate in Education (PGCE)', provider: 'Ubuntu University', nqf: 7, field: 'education', teaches: [], duration_hours: 1200, duration: '1 year', cost_zar: 0, funding: 'Funza Lushaka-style bursary', apply_by: d(45), requires: { min_nqf: 7 }, url: 'https://example.org/ubuntu-uni/pgce' },
  { id: 'p5', kind: 'programme', name: 'Diploma in Electrical Engineering', provider: 'Gauteng College of Technology', nqf: 6, field: 'eng_elec', teaches: [], duration_hours: 3600, duration: '3 years', cost_zar: 0, funding: 'NSFAS-eligible', apply_by: d(50), requires: { min_nqf: 4 }, url: 'https://example.org/gct/elec' },
];

// Events a user can like into their calendar (info sessions, career fairs, workshops).
export const EVENTS = [
  { id: 'e1', kind: 'event', title: 'Cloud Careers Info Session', org: 'Nimbus Cloud Africa', date: d(4), time: '14:00', place: 'Online (low-data audio stream)', province: null, goals: ['cloud_engineer', 'software_dev'], url: 'https://example.org/nimbus/info' },
  { id: 'e2', kind: 'event', title: 'Soweto Youth Career Expo', org: 'Soweto Youth Centre', date: d(8), time: '09:00', place: 'Soweto Youth Centre, Gauteng', province: 'GP', goals: ['software_dev', 'data_analyst', 'cloud_engineer', 'it_support', 'founder'], url: 'https://example.org/soweto-expo' },
  { id: 'e3', kind: 'event', title: 'Free CV & Interview Workshop', org: 'Thuthuka Digital Hub', date: d(6), time: '10:00', place: 'Johannesburg CBD library', province: 'GP', goals: [], url: 'https://example.org/thuthuka/cv' },
  { id: 'e4', kind: 'event', title: 'Data Science Bursary Q&A', org: 'Indlela Research Trust', date: d(11), time: '17:30', place: 'Online', province: null, goals: ['data_analyst'], url: 'https://example.org/indlela/qa' },
  { id: 'e5', kind: 'event', title: 'Cybersecurity Capture-the-Flag Day', org: 'Shield Cyber Academy', date: d(15), time: '09:00', place: 'Tshwane, Gauteng', province: 'GP', goals: ['cyber_analyst'], url: 'https://example.org/shield/ctf' },
  { id: 'e6', kind: 'event', title: 'Young Founders Pitch Clinic', org: 'Ilanga Enterprise Fund', date: d(13), time: '15:00', place: 'Durban, KwaZulu-Natal', province: 'KZN', goals: ['founder'], url: 'https://example.org/ilanga/clinic' },
];

// Recruiter (partner) demo account.
export const RECRUITER = { id: 'u-rec', email: 'talent@khanyisa.demo', role: 'recruiter', name: 'Nomsa (Khanyisa Skills Institute)', partner_id: 'p-khanyisa', org: 'Khanyisa Skills Institute' };

// Feedback rule: every applicant gets feedback within this many days of the closing date.
export const FEEDBACK_DUE_DAYS = 7;

// Seed applications. Applicants are fictional and shared their profile with the partner (BR-13 consent).
export const APPLICATIONS = [
  { id: 'a1', opportunity_id: 'o15', applicant: { id: 'u-thandi', name: 'Thandi M.', area: 'Soweto' }, applied_on: d(-25), status: 'submitted', match: { met: 4, total: 4, readiness: 80 } },
  { id: 'a2', opportunity_id: 'o15', applicant: { id: 'u-sipho', name: 'Sipho N.', area: 'Ekurhuleni' }, applied_on: d(-22), status: 'submitted', match: { met: 4, total: 4, readiness: 100 } },
  { id: 'a3', opportunity_id: 'o15', applicant: { id: 'u-ayanda', name: 'Ayanda K.', area: 'Tshwane' }, applied_on: d(-20), status: 'submitted', match: { met: 4, total: 4, readiness: 60 } },
  { id: 'a4', opportunity_id: 'o2', applicant: { id: 'u-lerato', name: 'Lerato M.', area: 'Johannesburg' }, applied_on: d(-3), status: 'shortlisted', match: { met: 4, total: 4, readiness: 100 } },
  { id: 'a5', opportunity_id: 'o2', applicant: { id: 'u-kagiso', name: 'Kagiso P.', area: 'Soweto' }, applied_on: d(-2), status: 'submitted', match: { met: 4, total: 4, readiness: 67 } },
  { id: 'a6', opportunity_id: 'o20', applicant: { id: 'u-bongani', name: 'Bongani S.', area: 'Tshwane' }, applied_on: d(-4), status: 'submitted', match: { met: 4, total: 4, readiness: 100 } },
  { id: 'a7', opportunity_id: 'o20', applicant: { id: 'u-zanele', name: 'Zanele D.', area: 'Johannesburg' }, applied_on: d(-1), status: 'submitted', match: { met: 4, total: 4, readiness: 80 } },
  // An older application of Thandi's that already has feedback (listing no longer on the platform).
  { id: 'a0', opportunity_id: null, snapshot: { title: 'Junior IT Technician', org: 'Vukani Telecoms', closes_on: d(-45) }, applicant: { id: 'u-thandi', name: 'Thandi M.', area: 'Soweto' }, applied_on: d(-60), status: 'unsuccessful',
    feedback: { reasons: ['Missing or expired documents'], message: 'Your CV was strong, but your certified ID copy was older than 3 months, so we could not process your application. Please re-certify it and apply for our next intake in February.', next_step: null, given_on: d(-40), given_by: 'Vukani Telecoms' } },
];

// Admin review queue: AI-extracted listings waiting for a person to approve.
export const REVIEW_QUEUE = [
  {
    id: 'q1', title: 'Graduate Admin Clerk', org: 'Rapid Placements Group', source: 'Social media post (untrusted)', received: d(0),
    advert: 'URGENT! Graduate admin clerks needed, R15 000 per month, no experience. Pay a once-off R350 registration fee to secure your interview slot. Send proof of payment and your CV via WhatsApp.',
    extracted: [
      { kind: 'QUALIFICATION', text: 'NQF 6+ qualification', confidence: 0.62 },
      { kind: 'DOCUMENT', text: 'CV', confidence: 0.91 },
    ],
    scam_flags: ['Asks applicants to pay a fee (R350)', 'Source is not an official portal', 'Asks for documents via WhatsApp'],
    report_count: 0,
  },
  {
    id: 'q2', title: 'Retail Management Learnership', org: 'Kopano Retail', source: 'Official company portal', received: d(-1),
    advert: 'Learnership for unemployed youth aged 18 to 34 with Matric (Maths or Maths Literacy). Preference to candidates living in Tshwane or Ekurhuleni. Certified ID not older than 3 months. Closes 15 December.',
    extracted: [
      { kind: 'QUALIFICATION', text: 'NQF 4+ (Matric)', confidence: 0.97 },
      { kind: 'EMPLOYMENT', text: 'Currently unemployed', confidence: 0.95 },
      { kind: 'AGE_RANGE', text: 'Aged 18–34', confidence: 0.93 },
      { kind: 'LOCATION', text: 'Lives in Tshwane or Ekurhuleni', confidence: 0.48, note: 'Advert says "preference", which may not be a strict rule' },
      { kind: 'DOCUMENT', text: 'Certified ID copy, max 90 days', confidence: 0.94 },
    ],
    scam_flags: [],
    report_count: 0,
  },
  {
    id: 'q3', title: 'Call Centre Agent (hidden after reports)', org: 'QuickConnect BPO', source: 'Job board', received: d(-4),
    advert: 'Call centre agents needed. Training fee of R600 deducted from first salary.',
    extracted: [{ kind: 'QUALIFICATION', text: 'NQF 4+ (Matric)', confidence: 0.9 }],
    scam_flags: ['Mentions a training fee'],
    report_count: 3,
  },
];

// Anonymised candidate pool: Match Made users who allow partners to invite them to apply.
// Recruiters only ever see COUNTS until a candidate applies and consents to share.
const POOL_SPEC = [
  // [nqf, field, avg, area, province, birth_year, status, skills, exp_years, exp_field]
  [7, 'cs', 72, 'soweto', 'GP', 2001, 'unemployed', ['python', 'sql'], 0, null],
  [7, 'it', 66, 'tshwane', 'GP', 2000, 'unemployed', ['networking', 'cloud_fundamentals'], 0, null],
  [6, 'it', 61, 'ekurhuleni', 'GP', 1999, 'employed', ['networking', 'customer_service'], 2, 'it'],
  [7, 'is', 69, 'johannesburg', 'GP', 1998, 'employed', ['sql', 'excel'], 2, 'is'],
  [8, 'data_science', 74, 'johannesburg', 'GP', 1997, 'employed', ['python', 'sql'], 3, 'data_science'],
  [7, 'cs', 70, 'tshwane', 'GP', 1995, 'employed', ['python', 'cloud_fundamentals', 'networking'], 4, 'cs'],
  [6, 'it', 63, 'soweto', 'GP', 1996, 'employed', ['networking', 'cybersecurity_basics'], 5, 'it'],
  [4, null, 58, 'soweto', 'GP', 2005, 'unemployed', ['customer_service'], 0, null],
  [5, 'it', 60, 'ekurhuleni', 'GP', 2003, 'unemployed', ['excel', 'customer_service'], 1, 'it'],
  [7, 'maths', 75, 'cape_town', 'WC', 2000, 'unemployed', ['python'], 0, null],
  [7, 'accounting', 67, 'durban', 'KZN', 1999, 'employed', ['excel'], 2, 'accounting'],
  [6, 'eng_elec', 64, 'polokwane', 'LP', 1998, 'employed', [], 3, 'eng_elec'],
  [7, 'cs', 65, 'johannesburg', 'GP', 1999, 'employed', ['python', 'sql', 'cloud_fundamentals'], 1, 'cs'],
  [6, 'it', 62, 'tshwane', 'GP', 1997, 'self_employed', ['networking'], 3, 'it'],
  [4, null, 55, 'khayelitsha', 'WC', 2004, 'unemployed', [], 0, null],
  [7, 'is', 68, 'soweto', 'GP', 2002, 'unemployed', ['sql', 'excel'], 0, null],
  [8, 'cs', 71, 'johannesburg', 'GP', 1994, 'employed', ['python', 'cloud_fundamentals', 'networking'], 5, 'cs'],
  [6, 'data_science', 66, 'ekurhuleni', 'GP', 2001, 'employed', ['python', 'sql'], 1, 'data_science'],
  [7, 'cs', 69, 'johannesburg', 'GP', 1996, 'employed', ['python', 'sql', 'cloud_fundamentals'], 4, 'cs'],
  [7, 'it', 66, 'tshwane', 'GP', 1995, 'employed', ['python', 'sql'], 5, 'it'],
  [6, 'is', 64, 'soweto', 'GP', 1997, 'employed', ['sql', 'excel', 'python'], 3, 'is'],
  [7, 'cs', 67, 'ekurhuleni', 'GP', 1999, 'employed', ['python', 'sql'], 2, 'cs'],
];
export const CANDIDATE_POOL = POOL_SPEC.map(([nqf_level, field_of_study_code, average_pct, area_code, province_code, birth_year, employment_status, skill_codes, experience_years, experience_field_code], i) => ({
  id: 'pool-' + i, nqf_level, field_of_study_code, average_pct, area_code, province_code, birth_year, employment_status, skill_codes, experience_years, experience_field_code,
}));
