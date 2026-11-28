// DEMO-mode implementation of the Match Made REST API (same function names as http.js).
// One shared "world" (listings, applications, review queue) plus one record per account,
// so a recruiter's feedback shows up when you switch back to Thandi.
// Kept in memory and, when the browser allows it, in localStorage.

import { THANDI, OPPORTUNITIES, CERTIFICATES, PROGRAMMES, EVENTS, REVIEW_QUEUE, RECRUITER, APPLICATIONS, FEEDBACK_DUE_DAYS, CANDIDATE_POOL } from './demoData.js';
import { levelOfYears } from './reference.js';
import { matchOpportunity, computeUnlock, planPath, programmeEligible, extractRules } from './engine.js';

const KEY = 'mm-demo-world-v4';
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));
const iso = (dt) => dt.toISOString().slice(0, 10);
const addDays = (isoDate, n) => { const t = new Date(isoDate + 'T12:00:00'); t.setDate(t.getDate() + n); return iso(t); };
const todayIso = () => iso(new Date());

const defaultPrefs = () => [
  { channel: 'push', enabled: true, offsets_days: [7, 3, 1] },
  { channel: 'email', enabled: true, offsets_days: [7, 3, 1] },
  { channel: 'ics', enabled: false, offsets_days: [1] },
];
const newAccount = () => ({ consent: [], profile: null, documents: [], saved: [], prefs: defaultPrefs(), liked: { events: [], programmes: [] } });

function freshWorld() {
  return { user: null, accounts: {}, applications: clone(APPLICATIONS), reports: {}, hidden: [], queue: clone(REVIEW_QUEUE), decisions: [], listings: [], invites: {} };
}

let W = load();
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...freshWorld(), ...JSON.parse(raw) }; } catch { /* storage blocked */ }
  return freshWorld();
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch { /* ignore */ } }

function need(cond, msg, status = 400) { if (!cond) { const e = new Error(msg); e.status = status; throw e; } }
const me = () => { need(W.user, 'Please sign in.', 401); return (W.accounts[W.user.id] ||= newAccount()); };
const allOpps = () => [...OPPORTUNITIES, ...W.listings];
const opp = (id) => allOpps().find((o) => o.id === id);
const isOpen = (o) => o.closes_on >= todayIso();
const visible = () => allOpps().filter((o) => !W.hidden.includes(o.id) && isOpen(o));
const today = () => new Date();

function seedThandi() {
  if (!W.accounts['u-thandi']) {
    W.accounts['u-thandi'] = { ...newAccount(), consent: [{ consent_type: 'popia', opportunity_id: null, consent_given_at: new Date().toISOString() }, { consent_type: 'partner_share', opportunity_id: 'o15', consent_given_at: new Date().toISOString() }], profile: clone(THANDI.profile), documents: clone(THANDI.documents), saved: clone(THANDI.saved), liked: { events: ['e1'], programmes: [] } };
  }
}

// ---------- auth ----------
export async function register({ email, password }) {
  await wait();
  need(email && password && password.length >= 8, 'Use a valid email and a password of at least 8 characters.');
  const id = 'u-' + Date.now();
  W.user = { id, email, role: 'youth', name: email.split('@')[0] };
  W.accounts[id] = newAccount();
  persist();
  return { user: W.user, access_token: 'demo' };
}
export async function login({ email, password }) {
  await wait();
  need(email && password, 'Enter your email and password.');
  return register({ email, password: password.padEnd(8, '_') });
}
export async function loginAsThandi() { await wait(); seedThandi(); W.user = clone(THANDI.user); persist(); return { user: W.user }; }
export async function loginAsAdmin() {
  await wait();
  W.user = { id: 'u-admin', email: 'admin@demo.matchmade', role: 'admin', name: 'Admin' };
  W.accounts['u-admin'] ||= { ...newAccount(), consent: [{ consent_type: 'popia' }] };
  persist(); return { user: W.user };
}
export async function loginAsRecruiter() {
  await wait(); seedThandi();
  W.user = clone(RECRUITER);
  W.accounts[RECRUITER.id] ||= { ...newAccount(), consent: [{ consent_type: 'popia' }] };
  persist(); return { user: W.user };
}
export async function resetDemo() { W = freshWorld(); persist(); await videoStore('readwrite', (st) => st.clear()).catch(() => {}); }
export async function logout() { W.user = null; persist(); }
export async function session() { return W.user ? { user: W.user } : null; }

// ---------- consent ----------
export async function postConsent({ consent_type, opportunity_id = null }) {
  await wait();
  const rec = { consent_type, opportunity_id, consent_given_at: new Date().toISOString() };
  me().consent.push(rec); persist();
  return rec;
}
export async function getConsent() { return W.user ? clone(me().consent) : []; }

// ---------- profile ----------
export async function getProfile() { await wait(60); return W.user && me().profile ? clone(me().profile) : null; }
export async function putProfile(p) {
  await wait();
  need(me().consent.some((c) => c.consent_type === 'popia'), 'POPIA consent is required before saving a profile.', 403);
  me().profile = clone(p); persist();
  return clone(me().profile);
}

// ---------- matches ----------
function myApplication(oid) { return W.applications.find((a) => a.opportunity_id === oid && a.applicant.id === W.user?.id); }
function enrich(o) {
  const a = me();
  const m = matchOpportunity(o, a.profile || {}, a.documents, today());
  const saved = a.saved.find((s) => s.opportunity_id === o.id);
  return {
    ...m,
    opportunity: { id: o.id, type: o.type, level: o.level, title: o.title, org: o.org, closes_on: o.closes_on, verified_on: o.verified_on, source: o.source, stipend: o.stipend, partner_id: o.partner_id },
    saved: !!saved,
    applied: !!myApplication(o.id),
    advert_version: o.version,
    changed_since_saved: !!saved && saved.saved_version < o.version,
  };
}
export async function getMatches() {
  await wait();
  return visible().map(enrich).sort((x, y) => x.opportunity.closes_on.localeCompare(y.opportunity.closes_on));
}
function partnerFeedbackStats(partnerId) {
  const apps = W.applications.filter((a) => opp(a.opportunity_id)?.partner_id === partnerId);
  const given = apps.filter((a) => a.feedback).length;
  const overdue = apps.filter((a) => isOverdue(a)).length;
  return { given, total: apps.length, overdue, due_days: FEEDBACK_DUE_DAYS };
}
export async function getOpportunity(id) {
  await wait();
  const o = opp(id);
  need(o, 'This listing is no longer available.', 404);
  const saved = me().saved.find((s) => s.opportunity_id === id);
  return {
    ...enrich(o),
    detail: clone(o),
    version_changes: saved && saved.saved_version < o.version ? o.version_changes : [],
    partner_consent: !!me().consent.find((c) => c.consent_type === 'partner_share' && c.opportunity_id === id),
    reported: !!W.reports[id + ':' + W.user.id],
    application: myApplication(id) ? withDue(clone(myApplication(id))) : null,
    feedback_stats: o.partner_id ? partnerFeedbackStats(o.partner_id) : null,
    trust: [
      ...(o.partner_id ? ['Organisation verified by Match Made: company registration 2019/123456/07 checked on CIPC.'] : ['Approved by a Match Made reviewer before it went live.']),
      `${o.partner_id ? 'Posted directly by the organisation' : 'Closing date checked on the official source'} on ${o.verified_on}.`,
      'Scanned for application fees: none asked. Real opportunities never charge you to apply.',
      'Anyone can report it: 3 reports hide it until a person checks it again.',
    ],
  };
}
export async function reportOpportunity(id, reason) {
  await wait();
  W.reports[id + ':' + W.user.id] = { reason, at: new Date().toISOString() };
  persist();
  return { ok: true };
}
export async function save(id) {
  await wait(60);
  const a = me();
  if (!a.saved.find((s) => s.opportunity_id === id)) a.saved.push({ opportunity_id: id, saved_version: opp(id).version });
  persist();
}
export async function unsave(id) { await wait(60); me().saved = me().saved.filter((s) => s.opportunity_id !== id); persist(); }

// ---------- documents ----------
export async function getDocuments() { await wait(60); return clone(me().documents); }
export async function addDocument({ type, file_name, certified_on }) {
  await wait(300);
  const a = me();
  a.documents = a.documents.filter((d) => d.type !== type);
  a.documents.push({ id: 'doc-' + Date.now(), type, file_name, uploaded_on: todayIso(), certified_on: certified_on || null });
  persist();
}
export async function deleteDocument(id) { await wait(60); me().documents = me().documents.filter((d) => d.id !== id); persist(); }

// ---------- unlock & my path ----------
export async function getUnlock() {
  await wait();
  return computeUnlock(visible(), CERTIFICATES, me().profile || {}, me().documents, today());
}
export async function completeCertificate(certId) {
  await wait();
  const c = CERTIFICATES.find((x) => x.id === certId);
  const a = me();
  a.profile = { ...a.profile, skill_codes: [...new Set([...(a.profile?.skill_codes || []), ...c.teaches])] };
  persist();
  return clone(a.profile);
}
export async function getPath() {
  await wait();
  const a = me();
  const p = a.profile || {};
  const items = [...CERTIFICATES, ...PROGRAMMES];
  const paths = (p.goals || []).map((goal) => {
    const goalOpps = visible().filter((o) => o.goals.includes(goal));
    const plan = planPath(goalOpps, items, p, today());
    plan.steps = plan.steps.map((s) => ({ ...s, liked: s.item.kind === 'programme' && a.liked.programmes.includes(s.item.id) }));
    // Roles that need experience: point to internships/learnerships the user can do now.
    const needsExp = plan.unreachable.some((u) => u.reasons.some((r) => r.includes('work experience')));
    const builders = needsExp ? visible().filter((o) => ['internship', 'learnership'].includes(o.type) && matchOpportunity(o, p, [], today()).result === 'yes')
      .sort((x, y) => Number(y.goals.includes(goal)) - Number(x.goals.includes(goal))).slice(0, 3).map((o) => ({ id: o.id, title: o.title, org: o.org.name, duration: o.duration })) : [];
    return { goal, total: goalOpps.length, ...plan, experience_builders: builders };
  });
  const blocked = PROGRAMMES.map((x) => ({ id: x.id, name: x.name, ...programmeEligible(x, p) })).filter((x) => !x.ok);
  return { goals: p.goals || [], paths, blocked_programmes: blocked };
}

// ---------- events & likes ----------
export async function getEvents() {
  await wait();
  const a = me(); const p = a.profile || {};
  return EVENTS.filter((e) => e.date >= todayIso())
    .map((e) => ({ ...e, liked: a.liked.events.includes(e.id), for_you: e.goals.some((g) => (p.goals || []).includes(g)) || !e.goals.length, nearby: !e.province || e.province === p.province_code }))
    .sort((x, y) => Number(y.for_you && y.nearby) - Number(x.for_you && x.nearby) || x.date.localeCompare(y.date));
}
export async function like(kind, id) { await wait(60); const l = me().liked[kind + 's']; if (!l.includes(id)) l.push(id); persist(); }
export async function unlike(kind, id) { await wait(60); const a = me(); a.liked[kind + 's'] = a.liked[kind + 's'].filter((x) => x !== id); persist(); }

// ---------- personal calendar ----------
export async function getCalendar() {
  await wait();
  const a = me();
  const push = a.prefs.find((x) => x.channel === 'push');
  const out = [];
  for (const s of a.saved) {
    const o = opp(s.opportunity_id);
    if (!o || !isOpen(o)) continue;
    out.push({ id: `c-${o.id}`, date: o.closes_on, kind: 'closing', title: `Closes: ${o.title}`, subtitle: o.org.name, link: `/opp/${o.id}` });
    if (push?.enabled) for (const n of push.offsets_days) {
      const dt = addDays(o.closes_on, -n);
      if (dt >= todayIso()) out.push({ id: `r-${o.id}-${n}`, date: dt, kind: 'reminder', title: `${n} ${n === 1 ? 'day' : 'days'} left: ${o.title}`, subtitle: 'Reminder', link: `/opp/${o.id}` });
    }
  }
  for (const id of a.liked.events) {
    const e = EVENTS.find((x) => x.id === id);
    if (e) out.push({ id: `e-${e.id}`, date: e.date, time: e.time, kind: 'event', title: e.title, subtitle: `${e.org} · ${e.place}`, url: e.url, event_id: e.id });
  }
  for (const id of a.liked.programmes) {
    const pr = PROGRAMMES.find((x) => x.id === id);
    if (pr) out.push({ id: `p-${pr.id}`, date: pr.apply_by, kind: 'programme', title: `Apply by: ${pr.name}`, subtitle: pr.provider, url: pr.url });
  }
  for (const ap of W.applications.filter((x) => x.applicant.id === W.user.id)) {
    const t = ap.snapshot || opp(ap.opportunity_id);
    if (ap.interview) out.push({ id: `i-${ap.id}`, date: ap.interview.date, time: ap.interview.time, kind: 'interview', title: `Interview: ${t.title}`, subtitle: ap.interview.place, link: '/applied' });
    const due = dueOn(ap);
    if (!ap.feedback && due) out.push({ id: `f-${ap.id}`, date: due, kind: 'feedback', title: `Feedback due: ${t.title}`, subtitle: `${t.org?.name || t.org} must reply by today`, link: '/applied' });
  }
  return out.sort((x, y) => (x.date + (x.time || '')).localeCompare(y.date + (y.time || '')));
}

// ---------- applications (applicant side) ----------
function dueOn(ap) { const o = opp(ap.opportunity_id); return o?.partner_id ? addDays(o.closes_on, FEEDBACK_DUE_DAYS) : null; }
function isOverdue(ap) { const d = dueOn(ap); return !ap.feedback && !!d && d < todayIso(); }
function withDue(ap) { return { ...ap, feedback_due_on: dueOn(ap), overdue: isOverdue(ap) }; }
export async function getApplications() {
  await wait();
  return W.applications.filter((a) => a.applicant.id === W.user.id).map((a) => {
    const o = opp(a.opportunity_id);
    return withDue({ ...clone(a), title: a.snapshot?.title || o.title, org: a.snapshot?.org || o.org.name, partner: !!o?.partner_id, closes_on: a.snapshot?.closes_on || o.closes_on });
  }).sort((x, y) => y.applied_on.localeCompare(x.applied_on));
}
export async function markApplied(oid) {
  await wait();
  const o = opp(oid); const a = me();
  need(!myApplication(oid), 'Already tracking this application.');
  if (o.partner_id) need(a.consent.some((c) => c.consent_type === 'partner_share' && c.opportunity_id === oid), 'Share your profile with this partner first, so they can give you feedback.', 409);
  const m = matchOpportunity(o, a.profile || {}, a.documents, today());
  W.applications.push({ id: 'a-' + Date.now(), opportunity_id: oid, applicant: { id: W.user.id, name: (a.profile?.name || 'Applicant') + ' ' + (W.user.id === 'u-thandi' ? 'M.' : ''), area: a.profile?.area_code || '' }, applied_on: todayIso(), status: 'submitted', match: { met: m.rules_met.length, total: m.rules.length, readiness: m.readiness_pct } });
  persist();
}

// ---------- recruiter (partner) ----------
// ---------- introduction video (demo: kept in this browser's IndexedDB, keyed by account) ----------
const VIDEO_TYPES = ['video/webm', 'video/mp4', 'video/quicktime'];
function videoStore(mode, fn) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('This browser cannot store videos.')); return; }
    const open = indexedDB.open('mm-demo-videos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('videos');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('videos', mode);
      const req = fn(tx.objectStore('videos'));
      tx.oncomplete = () => { open.result.close(); resolve(req?.result); };
      tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}
const readVideo = (uid) => videoStore('readonly', (st) => st.get(uid)).catch(() => undefined);
export async function getIntroVideoInfo() {
  await wait();
  need(W.user, 'Please sign in.', 401);
  const v = await readVideo(W.user.id);
  return v ? { exists: true, size_bytes: v.blob.size, content_type: v.blob.type.split(';')[0], created_at: v.created_at } : { exists: false };
}
export async function putIntroVideo(blob) {
  await wait();
  need(W.user?.role === 'youth', 'Please sign in.', 401);
  need(VIDEO_TYPES.includes((blob.type || '').split(';')[0]), 'Upload a WebM or MP4 video.', 415);
  need(blob.size > 0 && blob.size <= 20 * 1024 * 1024, 'That video is too big. Keep it under a minute.', 413);
  await videoStore('readwrite', (st) => st.put({ blob, created_at: new Date().toISOString() }, W.user.id));
  return getIntroVideoInfo();
}
export async function getIntroVideo() {
  need(W.user, 'Please sign in.', 401);
  return (await readVideo(W.user.id))?.blob || null;
}
export async function deleteIntroVideo() {
  need(W.user, 'Please sign in.', 401);
  await videoStore('readwrite', (st) => st.delete(W.user.id)).catch(() => {});
  return null;
}
export async function getApplicantVideo(appId) {
  need(W.user?.role === 'recruiter', 'Recruiters only.', 403);
  const ap = W.applications.find((a) => a.id === appId);
  const v = ap && (await readVideo(ap.applicant.id));
  need(v, "This applicant hasn't shared an introduction video.", 404);
  return v.blob;
}

// ---------- profile photo (demo: this browser's IndexedDB) ----------
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export async function getPhotoInfo() {
  need(W.user, 'Please sign in.', 401);
  const v = await readVideo(W.user.id + ':photo');
  return v ? { exists: true, size_bytes: v.blob.size, content_type: v.blob.type, created_at: v.created_at } : { exists: false };
}
export async function putPhoto(blob) {
  need(W.user?.role === 'youth', 'Please sign in.', 401);
  need(PHOTO_TYPES.includes(blob.type), 'Upload a JPG, PNG or WebP photo.', 415);
  need(blob.size <= 2 * 1024 * 1024, 'That photo is too big (2 MB at most).', 413);
  await videoStore('readwrite', (st) => st.put({ blob, created_at: new Date().toISOString() }, W.user.id + ':photo'));
  return getPhotoInfo();
}
export async function getPhoto() { return W.user ? (await readVideo(W.user.id + ':photo'))?.blob || null : null; }
export async function deletePhoto() { need(W.user, 'Please sign in.', 401); await videoStore('readwrite', (st) => st.delete(W.user.id + ':photo')).catch(() => {}); return null; }
export async function getApplicantPhoto(appId) {
  const ap = W.applications.find((a) => a.id === appId);
  const v = ap && (await readVideo(ap.applicant.id + ':photo'));
  need(v, "This applicant hasn't added a photo.", 404);
  return v.blob;
}
export async function getProviders() { return { google_client_id: null }; } // Google sign-in needs the live server

// ---------- organisation verification (demo: the demo organisation is verified) ----------
const DEMO_ORG = () => ({ id: 'p-demo', organisation: W.user?.org || 'Khanyisa Skills Institute (fictional)', contact_email: 'talent@khanyisa.example', registration_number: '2019/123456/07', website: 'https://khanyisa.example', verified_at: '2026-11-01T09:00:00Z', verification_notes: 'Demo organisation (fictional): registration checked on CIPC.', email_matches_website: true, pending_listings: 0 });
export async function updateOrganisation(o) { return { ...DEMO_ORG(), ...o }; }
export async function getOrganisations() { await wait(); return [DEMO_ORG()]; }
export async function verifyOrganisation(_id, o) { return { ...DEMO_ORG(), ...o }; }
export async function unverifyOrganisation() { return { ...DEMO_ORG(), verified_at: null }; }

export async function getRecruiterOverview() {
  await wait();
  need(W.user?.role === 'recruiter', 'Recruiters only.', 403);
  const ids = [...new Set(W.applications.map((a) => a.applicant.id))];
  const withVideo = new Set((await Promise.all(ids.map(async (id) => ((await readVideo(id)) ? id : null)))).filter(Boolean));
  const withPhoto = new Set((await Promise.all(ids.map(async (id) => ((await readVideo(id + ':photo')) ? id : null)))).filter(Boolean));
  const listings = allOpps().filter((o) => o.partner_id === W.user.partner_id).map((o) => {
    const apps = W.applications.filter((a) => a.opportunity_id === o.id).map((a) => withDue(clone(a)))
      .map((a) => ({ ...a, applicant: { ...a.applicant, has_video: withVideo.has(a.applicant.id), has_photo: withPhoto.has(a.applicant.id) } }));
    return { id: o.id, title: o.title, type: o.type, level: o.level, closes_on: o.closes_on, closed: !isOpen(o), feedback_due_on: addDays(o.closes_on, FEEDBACK_DUE_DAYS), rules: o.rules, applicants: apps, pool: poolStats(o.rules), invited: W.invites[o.id] || 0 };
  }).sort((x, y) => Number(y.closed) - Number(x.closed) || x.closes_on.localeCompare(y.closes_on));
  const all = listings.flatMap((l) => l.applicants);
  const overdue = all.filter((a) => a.overdue).length;
  return {
    org: W.user.org,
    listings,
    stats: { applicants: all.length, feedback_given: all.filter((a) => a.feedback).length, overdue, due_days: FEEDBACK_DUE_DAYS },
    can_post: overdue === 0,
    verified: true,
    organisation: DEMO_ORG(),
    courses: [...CERTIFICATES, ...PROGRAMMES].map((c) => ({ id: c.id, name: c.name, provider: c.provider, kind: c.kind })),
  };
}

/**
 * Change an applicant's status. Feedback is REQUIRED to close an application
 * (unsuccessful or successful): at least one reason and a helpful message of 40+ characters.
 * Inviting to an interview requires a date (it is added to the applicant's calendar).
 */
export async function setApplicationStatus(appId, { status, feedback, interview }) {
  await wait();
  need(W.user?.role === 'recruiter', 'Recruiters only.', 403);
  const ap = W.applications.find((a) => a.id === appId);
  need(ap, 'Application not found.', 404);
  if (status === 'unsuccessful' || status === 'successful') {
    need(feedback && (feedback.reasons?.length || status === 'successful'), 'Choose at least one reason.', 422);
    need(feedback.message && feedback.message.trim().length >= 40, 'Write at least 40 characters of feedback the applicant can act on.', 422);
    ap.feedback = { ...feedback, given_on: todayIso(), given_by: W.user.org };
  }
  if (status === 'interview') {
    need(interview?.date, 'Choose an interview date.', 422);
    const online = interview.mode === 'teams' || interview.mode === 'meet';
    if (online) need(/^https:\/\/(teams\.(microsoft|live)\.com|meet\.google\.com)\//i.test(interview.link || ''), 'Add the Teams or Google Meet link.', 422);
    else need((interview.place || '').trim().length > 3, 'Add the interview address.', 422);
    ap.interview = { ...interview };
  }
  ap.history = [...new Set([...(ap.history || []), ap.status, status])];
  ap.status = status;
  persist();
  return withDue(clone(ap));
}
// Anonymous counts only: how many Match Made candidates already qualify, by experience level.
function poolStats(rules) {
  const o = { rules, required_documents: [] };
  const by = { graduate: 0, junior: 0, intermediate: 0 };
  let qualified = 0, oneAway = 0;
  for (const c of CANDIDATE_POOL) {
    const m = matchOpportunity(o, c, [], today());
    if (m.result === 'yes') { qualified++; by[levelOfYears(c.experience_years)]++; }
    else if (m.near_miss) oneAway++;
  }
  return { qualified, one_away: oneAway, by_level: by, pool_size: CANDIDATE_POOL.length };
}
/** Live preview while the recruiter fills in the post form. */
export async function previewListing(rules) { return poolStats(rules); }
export { extractRules };

export async function postListing(f) {
  await wait();
  const o = await getRecruiterOverview();
  need(o.can_post, `Give feedback to ${o.stats.overdue} overdue applicant${o.stats.overdue === 1 ? '' : 's'} before posting a new listing.`, 409);
  need(f && f.title && f.closes_on && f.rules?.length, 'Add a title, a closing date and at least one requirement.', 422);
  need(!extractRules(f.advert || '').notes.length, 'Listings may not ask applicants to pay. Remove the fee and try again.', 422);
  const listing = {
    id: 'n' + Date.now(), type: f.type, level: f.level, title: f.title.trim(), org: { name: W.user.org, type: 'employer' },
    source: { name: 'Posted by verified partner', trusted: true }, verified_on: todayIso(), official_url: f.official_url || 'https://example.org/apply',
    closes_on: f.closes_on, stipend: f.pay || 'See advert', duration: f.duration || '—', partner_id: W.user.partner_id, version: 1, version_changes: [],
    advert: f.advert || '', rules: f.rules, required_documents: [{ type: 'cv' }, { type: 'certified_id', max_age_days: 90 }], goals: f.goals || [],
  };
  W.listings.push(listing);
  persist();
  return { id: listing.id, pool: poolStats(listing.rules) };
}
export async function inviteQualified(listingId) {
  await wait();
  const o = opp(listingId);
  const n = poolStats(o.rules).qualified;
  W.invites[listingId] = n; persist();
  return { invited: n };
}

// ---------- reminders & privacy ----------
export async function getPrefs() { await wait(60); return clone(me().prefs); }
export async function putPrefs(prefs) { await wait(); me().prefs = clone(prefs); persist(); return prefs; }
export async function exportData() {
  await wait();
  const a = me();
  return { exported_at: new Date().toISOString(), user: W.user, consent: a.consent, profile: a.profile, documents: a.documents, saved: a.saved, liked: a.liked, applications: W.applications.filter((x) => x.applicant.id === W.user.id), notification_preferences: a.prefs };
}
export async function deleteMe() {
  await wait();
  W.applications = W.applications.filter((x) => x.applicant.id !== W.user.id);
  delete W.accounts[W.user.id]; W.user = null; persist();
}

// ---------- admin ----------
export async function getReviewQueue() { await wait(); return clone(W.queue); }
export async function decide(id, decision, note = '') {
  await wait();
  W.queue = W.queue.filter((q) => q.id !== id);
  W.decisions.push({ id, decision, note, at: new Date().toISOString() });
  persist();
  return { ok: true };
}
export async function getDecisions() { return clone(W.decisions); }
