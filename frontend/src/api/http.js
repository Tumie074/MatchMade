// LIVE-mode client for the Match Made FastAPI backend (backend/, docs/api-cheatsheet.md).
// It exposes the same functions as mock.js, so the screens work unchanged in both modes.
// The backend speaks in names ("Information Technology", "Gauteng"); the screens use the codes in
// reference.js ("it", "GP"). This file translates both ways.
//
// - The access token lives in sessionStorage (cleared when the tab closes) so a page refresh during
//   a demo doesn't sign you out. Refresh tokens arrive in a later backend release.
// - Path, calendar and reminders come from the backend's Unlock, saved items and applications.
// - The recruiter portal talks to /partner/* (the backend's "partner" role is the app's "recruiter").
// - Events are demo-mode only for now.

import { AREAS, FIELDS, PROVINCES, areaName, fieldName, provinceName } from './reference.js';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'mm-token';
const DEMO_USER = { email: 'thandi@demo.matchmade.local', password: 'thandi-demo-2026' };
const DEMO_ADMIN = { email: 'admin@demo.matchmade.local', password: 'admin-demo-2026' };
const DEMO_RECRUITER = { email: 'recruiter@demo.matchmade.local', password: 'recruiter-demo-2026' };
const ROLE = { founder: 'youth', partner: 'recruiter' }; // backend role -> the app's role

let accessToken = read();
function read() { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } }
function keep(t) { accessToken = t; try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } }

function message(detail, status) {
  if (Array.isArray(detail)) return detail.map((d) => d.msg || String(d)).join(' ');
  if (typeof detail === 'string') return detail;
  return `Request failed (${status})`;
}

async function call(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const e = new Error("Can't reach the Match Made server. Check your connection."); e.status = 0; throw e;
  }
  if (res.status === 401 && !path.startsWith('/auth/')) keep(null);
  if (!res.ok) {
    let detail = null;
    try { detail = (await res.json()).detail; } catch { /* not JSON */ }
    const e = new Error(message(detail, res.status)); e.status = res.status; throw e;
  }
  return res.status === 204 ? null : res.json();
}

// Binary requests (the introduction video): same auth and errors as call(), but the body and reply are files.
async function raw(path, { method = 'GET', body, type } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method, body,
      headers: { ...(type ? { 'Content-Type': type } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    });
  } catch {
    const e = new Error("Can't reach the Match Made server. Check your connection."); e.status = 0; throw e;
  }
  if (res.status === 401) keep(null);
  if (!res.ok) {
    let detail = null;
    try { detail = (await res.json()).detail; } catch { /* not JSON */ }
    const e = new Error(message(detail, res.status)); e.status = res.status; throw e;
  }
  return res;
}

// ---------- translation tables ----------
const NQF_NAME = { 4: 'matric', 5: 'certificate', 6: 'diploma', 7: 'degree', 8: 'honours', 9: 'masters', 10: 'doctorate' };
const NQF_LEVEL = Object.fromEntries(Object.entries(NQF_NAME).map(([n, name]) => [name, Number(n)]));
const DOC_TO_API = { certified_id: 'certified_id_copy', degree_certificate: 'certificate' };
const DOC_FROM_API = Object.fromEntries(Object.entries(DOC_TO_API).map(([a, b]) => [b, a]));
const RULE_STATUS = { pass: 'met', fail: 'not_met', unknown: 'unknown' };
const MODE = { in_person: 'In person', online: 'Online', hybrid: 'Hybrid' };
const ORG_TYPE = { job: 'Employer', internship: 'Employer', graduate_programme: 'Employer', learnership: 'Training provider', bursary: 'Bursary fund', funding: 'Funder', hackathon: 'Event organiser', competition: 'Event organiser', short_course: 'Training provider', workshop: 'Event organiser', volunteering: 'Organisation', fellowship: 'Organisation' };

const byName = (list, name) => (name ? list.find((x) => x.name.toLowerCase() === String(name).toLowerCase()) : undefined);
const todayIso = () => new Date().toISOString().slice(0, 10);
const uniq = (xs) => [...new Set(xs.filter(Boolean))];
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; } };

let certificateSkills = []; // skills that come from certificates; never saved back as "self-declared"

function profileFromApi(p) {
  if (!p) return null;
  certificateSkills = p.certificate_skills || [];
  return {
    name: p.display_name || '',
    nqf_level: NQF_LEVEL[p.qualification_level] ?? '',
    qualification_title: p.qualification_title || '',
    field_of_study_code: byName(FIELDS, p.field_of_study)?.code || '',
    average_pct: p.average_pct ?? '',
    province_code: byName(PROVINCES, p.province)?.code || '',
    area_code: byName(AREAS, p.area)?.code || '',
    birth_year: p.birth_year ?? '',
    employment_status: p.employment_status || '',
    skill_codes: uniq([...(p.skills || []), ...certificateSkills]),
    interests: p.interests || [],
    goals: p.goals || [],
    certificates: p.certificates || [],
    experience_years: p.experience_months == null ? 0 : Math.min(6, Math.round(p.experience_months / 12)),
    experience_field_code: '',
  };
}

function profileToApi(p) {
  const num = (v) => (v === '' || v == null ? null : Number(v));
  return {
    display_name: p.name || null,
    qualification_level: NQF_NAME[Number(p.nqf_level)] || null,
    qualification_title: p.qualification_title || null,
    field_of_study: p.field_of_study_code ? fieldName(p.field_of_study_code) : null,
    average_pct: num(p.average_pct),
    province: p.province_code ? provinceName(p.province_code) : null,
    area: p.area_code ? areaName(p.area_code) : null,
    birth_year: num(p.birth_year),
    employment_status: p.employment_status || null,
    skills: (p.skill_codes || []).filter((s) => !certificateSkills.includes(s)),
    interests: p.interests || [],
    goals: p.goals || [],
    experience_months: p.experience_years == null || p.experience_years === '' ? null : Number(p.experience_years) * 12,
  };
}

function opportunityFromApi(o) {
  const mode = MODE[o.mode];
  const dates = o.starts_on ? `${o.starts_on}${o.ends_on && o.ends_on !== o.starts_on ? ` to ${o.ends_on}` : ''}` : null;
  return {
    id: o.id,
    type: o.type,
    level: 'graduate', // replaced below when a partner set the level
    title: o.title,
    org: { name: o.organisation, type: ORG_TYPE[o.type] || 'Organisation' },
    closes_on: o.closes_on || o.starts_on || todayIso(),
    verified_on: o.verified_on,
    official_url: o.official_url,
    province: o.province,
    source: { name: host(o.official_url) || 'the official source', trusted: !!o.verified_on },
    stipend: o.cost_zar > 0 ? `R${o.cost_zar.toLocaleString('en-ZA')} to attend` : mode || 'Details on advert',
    duration: o.duration || dates || o.province || 'National',
    partner_id: o.partner_id || null,
    ...(o.level ? { level: o.level } : {}),
    ...(o.pay ? { stipend: o.pay } : {}),
  };
}

function matchFromApi(m) {
  const rules = m.reasons.map((r) => ({
    id: r.rule_id || r.field,
    kind: r.kind,
    label: r.label || r.reason,
    badge: r.badge || r.label || r.field,
    status: RULE_STATUS[r.status],
    user_value: r.user_value || '—',
    evidence_path: r.evidence?.length ? r.evidence : [r.reason],
  }));
  const rules_failed = rules.filter((r) => r.status === 'not_met');
  return {
    opportunity_id: m.opportunity.id,
    result: m.result,
    near_miss: rules_failed.length === 1,
    rules,
    rules_met: rules.filter((r) => r.status === 'met'),
    rules_failed,
    rules_unknown: rules.filter((r) => r.status === 'unknown'),
    readiness_pct: m.readiness_pct,
    checklist: m.documents.map((d) => ({ type: DOC_FROM_API[d.document_type] || d.document_type, max_age_days: d.max_age_days, status: d.status, days_left: d.days_left })),
    opportunity: opportunityFromApi(m.opportunity),
    saved: m.saved,
    applied: false,
    advert_version: 1,
    changed_since_saved: false,
  };
}

const allMatches = (body) => [...body.qualify, ...body.check_needed, ...body.near_misses];

// ---------- auth & session ----------
async function signIn(email, password) {
  const r = await call('/auth/login', { method: 'POST', body: { email, password } });
  keep(r.access_token);
  return r;
}
export async function register({ email, password }) {
  const r = await call('/auth/register', { method: 'POST', body: { email, password } });
  keep(r.access_token);
  return r;
}
export const login = ({ email, password }) => signIn(email, password);

// "Sign in with Google": the server says whether it's switched on (GOOGLE_CLIENT_ID in its .env).
let providers;
export function getProviders() { providers = providers || call('/auth/providers').catch(() => ({})); return providers; }
export async function googleSignIn(credential) {
  const r = await call('/auth/google', { method: 'POST', body: { credential } });
  keep(r.access_token);
  return r;
}
export const loginAsThandi = () => signIn(DEMO_USER.email, DEMO_USER.password);
export const loginAsAdmin = () => signIn(DEMO_ADMIN.email, DEMO_ADMIN.password);
export async function loginAsRecruiter() {
  try { return await signIn(DEMO_RECRUITER.email, DEMO_RECRUITER.password); }
  catch (e) {
    if (e.status === 401) e.message = 'The demo recruiter account is missing on the server. Run: python -m app.seed';
    throw e;
  }
}
export const resetDemo = () => { throw new Error('On the server, run: python -m app.seed --reset --yes'); };
export async function logout() { await call('/auth/logout', { method: 'POST' }).catch(() => {}); keep(null); }
export async function session() {
  if (!accessToken) return null;
  try {
    const u = await call('/me');
    return { user: { id: u.id, email: u.email, role: ROLE[u.role] || u.role, name: (u.email || '').split('@')[0] } };
  } catch { keep(null); return null; }
}

// ---------- consent & profile ----------
export const postConsent = ({ consent_type, opportunity_id = null }) => call('/consent', { method: 'POST', body: { accept: true, consent_type, opportunity_id } });
export const getConsent = () => call('/consent');
export async function getProfile() {
  try { return profileFromApi(await call('/me/profile')); }
  catch (e) { if (e.status === 404 || e.status === 403) return null; throw e; }
}
export async function putProfile(p) { return profileFromApi(await call('/me/profile', { method: 'PUT', body: profileToApi(p) })); }

// ---------- matches & listings ----------
export async function getMatches() {
  const body = await call('/me/matches');
  return allMatches(body).map(matchFromApi).sort((a, b) => a.opportunity.closes_on.localeCompare(b.opportunity.closes_on));
}
export async function getOpportunity(id) {
  const [m, consents] = await Promise.all([call(`/opportunities/${id}`), call('/consent').catch(() => [])]);
  const base = matchFromApi(m);
  return {
    ...base,
    detail: { ...base.opportunity, advert: m.advert_text || 'The original advert text is not available for this listing.' },
    version_changes: [],
    partner_consent: consents.some((c) => c.consent_type === 'partner_share' && c.opportunity_id === id),
    reported: m.reported,
    applied: !!m.application,
    application: m.application,
    feedback_stats: m.feedback_stats,
    trust: m.trust || [],
  };
}
export const reportOpportunity = (id, reason) => call(`/opportunities/${id}/reports`, { method: 'POST', body: { reason } });
export const save = (id) => call(`/me/saved/${id}`, { method: 'POST' });
export const unsave = (id) => call(`/me/saved/${id}`, { method: 'DELETE' });

// ---------- documents (the file itself is stored once the backend's MinIO upload is ready) ----------
export async function getDocuments() {
  const docs = await call('/me/documents');
  return docs.map((d) => ({ id: d.id, type: DOC_FROM_API[d.type] || d.type, file_name: 'Saved', uploaded_on: d.uploaded_at.slice(0, 10), certified_on: d.certified_on }));
}
export async function addDocument({ type, certified_on }) {
  const apiType = DOC_TO_API[type] || type;
  const existing = (await call('/me/documents')).filter((d) => d.type === apiType);
  await Promise.all(existing.map((d) => call(`/me/documents/${d.id}`, { method: 'DELETE' })));
  const d = await call('/me/documents', { method: 'POST', body: { type: apiType, certified_on: certified_on || null } });
  return { document_id: d.id };
}
export const deleteDocument = (id) => call(`/me/documents/${id}`, { method: 'DELETE' });

// ---------- Unlock & my path ----------
function unlockFromApi(s) {
  return {
    certificate: { id: s.name, kind: 'certificate', name: s.name, provider: s.provider || '', is_free: s.cost_zar === 0, cost_zar: s.cost_zar, duration_hours: s.duration_hours, url: s.url || undefined, teaches: s.skills },
    skills_taught: s.skills,
    opens: s.opens_listings.map((o) => ({ id: o.id, title: o.title, org: o.organisation, type: o.type, closes_on: o.closes_on })),
    doors_opened: s.opens,
  };
}
export async function getUnlock() { return (await call('/me/unlock')).map(unlockFromApi); }
export async function completeCertificate(name) {
  await call('/me/certificates', { method: 'POST', body: { name } });
  return getProfile();
}
export async function getPath() {
  const [profile, unlock, body] = await Promise.all([getProfile(), getUnlock(), call('/me/matches')]);
  const goals = profile?.goals || [];
  if (!goals.length) return { goals, paths: [], blocked_programmes: [] };
  const brief = (m) => ({ id: m.opportunity.id, title: m.opportunity.title, org: m.opportunity.organisation, type: m.opportunity.type, closes_on: m.opportunity.closes_on });
  const open = body.qualify.map(brief);
  const opened = new Set(unlock.flatMap((u) => u.opens.map((o) => o.id)));
  return {
    goals,
    paths: [{
      goal: goals[0],
      total: allMatches(body).length,
      open,
      steps: unlock.map((u) => ({ item: u.certificate, opens: u.opens, fixes: u.doors_opened, liked: false })),
      unreachable: [],
      after: open.length + opened.size,
    }],
    blocked_programmes: [],
  };
}

// ---------- calendar (saved items and their reminders, interviews, feedback due dates) ----------
export async function getCalendar() {
  const [saved, apps] = await Promise.all([call('/me/saved'), getApplications()]);
  const out = [];
  for (const a of apps) {
    if (a.interview) out.push({ id: `i-${a.id}`, date: a.interview.date, time: a.interview.time, kind: 'interview', title: `Interview: ${a.title}`, subtitle: a.interview.place, link: '/applied' });
    if (!a.feedback && a.feedback_due_on) out.push({ id: `f-${a.id}`, date: a.feedback_due_on, kind: 'feedback', title: `Feedback due: ${a.title}`, subtitle: `${a.org} must reply by today`, link: '/applied' });
  }
  for (const s of saved) {
    const o = s.opportunity;
    if (!o.closes_on) continue;
    out.push({ id: `c-${o.id}`, date: o.closes_on, kind: 'closing', title: `Closes: ${o.title}`, subtitle: o.organisation, link: `/opp/${o.id}` });
    for (const d of s.reminder_dates) {
      const n = Math.round((new Date(o.closes_on) - new Date(d)) / 86400000);
      out.push({ id: `r-${o.id}-${d}`, date: d, kind: 'reminder', title: `${n} ${n === 1 ? 'day' : 'days'} left: ${o.title}`, subtitle: 'Reminder', link: `/opp/${o.id}` });
    }
  }
  return out.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}
export const getEvents = async () => [];
export const like = async () => {};
export const unlike = async () => {};

// ---------- applications (applicant side) ----------
export const getApplications = () => call('/me/applications');
export const markApplied = (id) => call(`/me/applications/${id}`, { method: 'POST' });

// ---------- recruiter (partner) portal ----------
// The Post-a-role form builds rules in the app's shape (reference codes); the backend stores names.
function ruleToApi(r) {
  switch (r.kind) {
    case 'FIELD': return { field: 'field_of_study', operator: 'in', value: r.targets.map(fieldName) };
    case 'QUALIFICATION': return { field: 'qualification', operator: 'gte', value: NQF_NAME[r.min_nqf] };
    case 'MIN_AVERAGE': return { field: 'min_average', operator: 'gte', value: Number(r.min_average) };
    case 'EMPLOYMENT': return { field: 'employment', operator: 'in', value: r.targets };
    case 'LOCATION': return { field: 'location', operator: 'in', value: uniq(r.targets.map((t) => provinceName(AREAS.find((a) => a.code === t)?.province || t))) };
    case 'AGE_RANGE': return { field: 'age_range', operator: 'between', value: [r.age_min ?? null, r.age_max ?? null] };
    case 'SKILL': return { field: 'skill', operator: 'has', value: r.skill };
    // The backend profile holds total experience only, so "in <field>" can't be checked and is left out.
    case 'EXPERIENCE': return { field: 'min_experience_months', operator: 'gte', value: Number(r.min_years) * 12 };
    default: throw new Error(`This requirement can't be posted yet: ${r.kind}`);
  }
}
function ruleFromApi(r) {
  const v = r.value;
  const base = { id: r.id };
  switch (r.field) {
    case 'field_of_study': return { ...base, kind: 'FIELD', targets: v.map((n) => byName(FIELDS, n)?.code || n) };
    case 'qualification': return { ...base, kind: 'QUALIFICATION', min_nqf: typeof v === 'number' ? v : NQF_LEVEL[v] };
    case 'min_average': return { ...base, kind: 'MIN_AVERAGE', min_average: v };
    case 'employment': return { ...base, kind: 'EMPLOYMENT', targets: v };
    case 'location': return { ...base, kind: 'LOCATION', targets: v.map((n) => byName(PROVINCES, n)?.code || n) };
    case 'skill': return { ...base, kind: 'SKILL', skill: v };
    case 'min_experience_months': return { ...base, kind: 'EXPERIENCE', min_years: Math.round(v / 12) };
    case 'age_range': if (v[0] != null && v[1] != null) return { ...base, kind: 'AGE_RANGE', age_min: v[0], age_max: v[1] };
    // falls through: an open-ended age range reads better as plain text
    default: return { ...base, kind: ruleText(r) }; // ruleLabel() shows the kind as-is when it doesn't know it
  }
}
const areaCode = (name) => byName(AREAS, name)?.code || name || '';

export async function getRecruiterOverview() {
  const o = await call('/partner/overview');
  return {
    ...o,
    listings: o.listings.map((l) => ({
      ...l,
      rules: l.rules.map(ruleFromApi),
      applicants: l.applicants.map((a) => ({ ...a, applicant: { ...a.applicant, area: areaCode(a.applicant.area) } })),
    })),
  };
}
export async function previewListing(rules) {
  try { return await call('/partner/preview', { method: 'POST', body: { rules: rules.map(ruleToApi) } }); }
  catch { return null; } // the live count is a hint; the form still works without it
}
export function postListing(f) {
  return call('/partner/listings', {
    method: 'POST',
    body: { title: f.title, type: f.type, level: f.level, closes_on: f.closes_on, rules: f.rules.map(ruleToApi), advert_text: f.advert || '', pay: f.pay || null },
  });
}
export const inviteQualified = (id) => call(`/partner/listings/${id}/invite`, { method: 'POST' });
export const setApplicationStatus = (id, { status, feedback, interview }) =>
  call(`/partner/applications/${id}/status`, { method: 'POST', body: { status, feedback: feedback || null, interview: interview || null } });
export { extractRules } from './engine.js'; // the live API runs the AI extractor; this is a local first pass

// ---------- introduction video ----------
export const getIntroVideoInfo = () => call('/me/intro-video/info');
export async function putIntroVideo(blob) {
  return (await raw('/me/intro-video', { method: 'PUT', body: blob, type: blob.type || 'video/webm' })).json();
}
export async function getIntroVideo() {
  try { return await (await raw('/me/intro-video')).blob(); } catch (e) { if (e.status === 404) return null; throw e; }
}
export const deleteIntroVideo = () => call('/me/intro-video', { method: 'DELETE' });
export async function getApplicantVideo(appId) {
  return (await raw(`/partner/applications/${appId}/intro-video`)).blob();
}

// ---------- profile photo (encrypted on the server) ----------
export const getPhotoInfo = () => call('/me/photo/info');
export async function putPhoto(blob) { return (await raw('/me/photo', { method: 'PUT', body: blob, type: blob.type })).json(); }
export async function getPhoto() {
  try { return await (await raw('/me/photo')).blob(); } catch (e) { if (e.status === 404 || e.status === 403) return null; throw e; }
}
export const deletePhoto = () => call('/me/photo', { method: 'DELETE' });
export async function getApplicantPhoto(appId) { return (await raw(`/partner/applications/${appId}/photo`)).blob(); }

// ---------- organisation verification ----------
export const updateOrganisation = (o) => call('/partner/organisation', { method: 'PUT', body: o });
export const getOrganisations = () => call('/admin/organisations');
export const verifyOrganisation = (id, o) => call(`/admin/organisations/${id}/verify`, { method: 'POST', body: o });
export const unverifyOrganisation = (id) => call(`/admin/organisations/${id}/unverify`, { method: 'POST' });

// ---------- reminders & privacy ----------
export const getPrefs = () => call('/me/notification-preferences');
export const putPrefs = (p) => call('/me/notification-preferences', { method: 'PUT', body: p });
export const exportData = () => call('/me/export');
export async function deleteMe() { await call('/me', { method: 'DELETE' }); keep(null); }

// ---------- admin: AI suggests, people decide ----------
function ruleText(r) {
  const v = r.value;
  switch (r.field) {
    case 'field_of_study': return `Field: ${v.join(' or ')}`;
    case 'qualification': return `At least a ${v}`;
    case 'min_average': return `Average ${v}% or more`;
    case 'employment': return `Currently ${v.join(' or ')}`;
    case 'location': return `Lives in ${v.join(' or ')}`;
    case 'age_range': return v[0] != null && v[1] != null ? `Aged ${v[0]}–${v[1]}` : v[1] != null ? `Aged ${v[1]} or younger` : `Aged ${v[0]} or older`;
    case 'max_experience_months': return `At most ${v} months' experience`;
    case 'min_experience_months': return v % 12 ? `At least ${v} months' experience` : `At least ${v / 12} ${v === 12 ? 'year' : 'years'}' experience`;
    case 'no_previous_graduate_programme': return 'Never been on a graduate programme';
    case 'skill': return `Skill: ${v.replace(/_/g, ' ')}`;
    case 'certificate': return `Certificate: ${v}`;
    default: return `${r.field}: ${JSON.stringify(v)}`;
  }
}
const KIND = { min_experience_months: 'EXPERIENCE', field_of_study: 'FIELD', qualification: 'NQF', min_average: 'AVERAGE', employment: 'STATUS', location: 'LOCATION', age_range: 'AGE', max_experience_months: 'EXPERIENCE', no_previous_graduate_programme: 'FIRST TIME', skill: 'SKILL', certificate: 'CERTIFICATE' };

export async function getReviewQueue() {
  const items = await call('/admin/review-queue');
  return items.map((q) => ({
    id: q.opportunity.id,
    title: q.opportunity.title,
    org: q.opportunity.organisation,
    source: host(q.opportunity.official_url) || 'pasted advert',
    received: (q.received || '').slice(0, 10) || null,
    report_count: q.report_count,
    advert: q.advert_text || '',
    scam_flags: q.scam_flags,
    extracted: q.rules.map((r) => ({ kind: KIND[r.field] || r.field, text: ruleText(r), confidence: r.confidence, note: null })),
    reasons: q.reasons,
  }));
}
export function decide(id, decision, note = '') {
  const action = { approve: 'publish', block: 'block', hide: 'hide', edit: 'edit' }[decision];
  // Approving here confirms the person checked the advert and closing date on the official source today (BR-09).
  const body = { action, note: note || null, ...(action === 'publish' ? { verified_on: todayIso() } : {}) };
  return call(`/admin/listings/${id}/decision`, { method: 'POST', body });
}
export const getDecisions = () => call('/admin/decisions');
/** Paste an advert: the local AI (Ollama) reads it into rules and adds it to the queue as pending. */
export const extractAdvert = (advert_text, official_url = null) => call('/admin/extract', { method: 'POST', body: { advert_text, official_url } });
