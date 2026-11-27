// Deterministic rule engine used in DEMO mode.
// It follows the "Shared Definitions" in the Frontend Contextual Overview v0.2, so the
// backend (Python) should produce exactly the same results for the same inputs.
// AI never decides eligibility: these are plain checks.

import { AREAS, PROVINCES, FIELDS, SKILLS, byCode, fieldName, fieldPath, provinceName, areaName, qualName, skillName, statusName } from './reference.js';

const MET = 'met';
const NOT_MET = 'not_met';
const UNKNOWN = 'unknown';

export function ruleLabel(rule) {
  switch (rule.kind) {
    case 'FIELD': return `Field: ${rule.targets.map(fieldName).join(' or ')}`;
    case 'QUALIFICATION': return `NQF ${rule.min_nqf}+ qualification`;
    case 'MIN_AVERAGE': return `Average ≥ ${rule.min_average}%`;
    case 'EMPLOYMENT': return `Currently ${rule.targets.map((s) => statusName(s).toLowerCase()).join(' or ')}`;
    case 'LOCATION': return `Lives in ${rule.targets.map((t) => (t.length <= 3 ? provinceName(t) : areaName(t))).join(' or ')}`;
    case 'AGE_RANGE': return `Aged ${rule.age_min}–${rule.age_max}`;
    case 'SKILL': return `Skill: ${skillName(rule.skill)}`;
    case 'EXPERIENCE': return `${rule.min_years}+ ${rule.min_years === 1 ? 'year' : 'years'} work experience${rule.field ? ` in ${fieldName(rule.field)}` : ''}`;
    default: return rule.kind;
  }
}

/** Short badge text for match cards */
export function ruleBadge(rule) {
  switch (rule.kind) {
    case 'FIELD': return rule.targets.map(fieldName).join('/');
    case 'QUALIFICATION': return `NQF ${rule.min_nqf}+`;
    case 'MIN_AVERAGE': return `Avg ≥ ${rule.min_average}%`;
    case 'EMPLOYMENT': return rule.targets.map(statusName).join('/');
    case 'LOCATION': return rule.targets.map((t) => (t.length <= 3 ? provinceName(t) : areaName(t))).join('/');
    case 'AGE_RANGE': return `${rule.age_min}–${rule.age_max} yrs`;
    case 'SKILL': return skillName(rule.skill);
    case 'EXPERIENCE': return `${rule.min_years}+ yrs exp`;
    default: return rule.kind;
  }
}

export function evaluateRule(rule, p, today = new Date()) {
  const base = { id: rule.id, kind: rule.kind, label: ruleLabel(rule), badge: ruleBadge(rule) };
  const missing = (what) => ({ ...base, status: UNKNOWN, user_value: '—', evidence_path: [`Add your ${what} to your profile to check this`] });

  switch (rule.kind) {
    case 'FIELD': {
      if (!p.field_of_study_code) return missing('field of study');
      // A user can hold more than one qualification (e.g. BSc CS + Honours in Data Science).
      const own = [p.field_of_study_code, ...(p.extra_field_codes || [])];
      const userField = own.find((f) => rule.targets.some((t) => fieldPath(f).includes(t))) || p.field_of_study_code;
      const path = fieldPath(userField);
      const hit = rule.targets.find((t) => path.includes(t));
      if (hit) {
        const upto = path.slice(0, path.indexOf(hit) + 1).map(fieldName);
        const ev = upto.length === 1 ? [`Your field: ${upto[0]}`, 'exactly what this advert asks for'] : [`Your ${upto[0]}`, ...upto.slice(1).map((n) => `part of ${n}`), `this advert asks for ${fieldName(hit)}`];
        return { ...base, status: MET, user_value: fieldName(p.field_of_study_code), evidence_path: ev };
      }
      return { ...base, status: NOT_MET, user_value: fieldName(p.field_of_study_code), evidence_path: [`Your ${fieldName(p.field_of_study_code)}`, `is not part of ${rule.targets.map(fieldName).join(' or ')}`] };
    }
    case 'QUALIFICATION': {
      if (!p.nqf_level) return missing('highest qualification');
      const ok = p.nqf_level >= rule.min_nqf;
      return { ...base, status: ok ? MET : NOT_MET, user_value: `${qualName(p.nqf_level)} (NQF ${p.nqf_level})`, evidence_path: [`Your ${qualName(p.nqf_level)} is NQF ${p.nqf_level}`, ok ? `NQF ${p.nqf_level} ≥ NQF ${rule.min_nqf}` : `below the NQF ${rule.min_nqf} needed`] };
    }
    case 'MIN_AVERAGE': {
      if (p.average_pct == null || p.average_pct === '') return missing('academic average');
      const ok = Number(p.average_pct) >= rule.min_average;
      return { ...base, status: ok ? MET : NOT_MET, user_value: `${p.average_pct}%`, evidence_path: [`Your average is ${p.average_pct}%`, ok ? `${p.average_pct}% ≥ ${rule.min_average}%` : `${rule.min_average - p.average_pct} points short of ${rule.min_average}%`] };
    }
    case 'EMPLOYMENT': {
      if (!p.employment_status) return missing('employment status');
      const ok = rule.targets.includes(p.employment_status);
      return { ...base, status: ok ? MET : NOT_MET, user_value: statusName(p.employment_status), evidence_path: [`You are ${statusName(p.employment_status).toLowerCase()}`, ok ? 'accepted by this advert' : `this advert needs ${rule.targets.map(statusName).join(' or ').toLowerCase()}`] };
    }
    case 'LOCATION': {
      if (!p.area_code && !p.province_code) return missing('area');
      const area = byCode(AREAS, p.area_code);
      const prov = area?.province ?? p.province_code;
      const hitArea = rule.targets.includes(p.area_code);
      const hitProv = rule.targets.includes(prov);
      const where = area ? area.name : provinceName(prov);
      if (hitArea) return { ...base, status: MET, user_value: where, evidence_path: [`You live in ${where}`, 'named in this advert'] };
      if (hitProv) return { ...base, status: MET, user_value: where, evidence_path: area ? [`You live in ${where}`, `which is in ${provinceName(prov)}`, `this advert is open to ${provinceName(prov)}`] : [`You live in ${provinceName(prov)}`, 'open to your province'] };
      return { ...base, status: NOT_MET, user_value: where, evidence_path: [`You live in ${where}`, `this advert is only for ${rule.targets.map((t) => (t.length <= 3 ? provinceName(t) : areaName(t))).join(' or ')}`] };
    }
    case 'AGE_RANGE': {
      if (!p.birth_year) return missing('birth year');
      // Only the birth year is stored, so this year the user is one of two ages.
      const y = today.getFullYear();
      const ages = [y - p.birth_year - 1, y - p.birth_year];
      const inR = ages.map((a) => a >= rule.age_min && a <= rule.age_max);
      const uv = `${ages[0]} or ${ages[1]} this year`;
      if (inR.every(Boolean)) return { ...base, status: MET, user_value: uv, evidence_path: [`Born in ${p.birth_year}, you are ${uv}`, `inside ${rule.age_min}–${rule.age_max}`] };
      if (!inR.some(Boolean)) return { ...base, status: NOT_MET, user_value: uv, evidence_path: [`Born in ${p.birth_year}, you are ${uv}`, `outside ${rule.age_min}–${rule.age_max}`] };
      return { ...base, status: UNKNOWN, user_value: uv, evidence_path: [`Born in ${p.birth_year}, you are ${uv}`, `the limit is ${rule.age_max}, so it depends on your birthday`, 'check your exact age on the official advert'] };
    }
    case 'SKILL': {
      const has = (p.skill_codes || []).includes(rule.skill);
      return { ...base, status: has ? MET : NOT_MET, user_value: has ? 'Yes' : 'Not yet', evidence_path: has ? [`You have ${skillName(rule.skill)}`, 'required by this advert'] : [`This advert needs ${skillName(rule.skill)}`, 'a short certificate can unlock it'] };
    }
    case 'EXPERIENCE': {
      if (p.experience_years == null || p.experience_years === '') return missing('work experience');
      const yrs = Number(p.experience_years);
      const inField = !rule.field || (p.experience_field_code && fieldPath(p.experience_field_code).includes(rule.field));
      const uv = `${yrs} ${yrs === 1 ? 'year' : 'years'}${p.experience_field_code ? ` in ${fieldName(p.experience_field_code)}` : ''}`;
      if (rule.min_years === 0) return { ...base, status: MET, user_value: uv, evidence_path: ['No experience needed', 'open to graduates'] };
      if (yrs >= rule.min_years && inField) return { ...base, status: MET, user_value: uv, evidence_path: [`You have ${uv}`, `${yrs} ≥ ${rule.min_years} years`] };
      if (yrs >= rule.min_years && !inField) return { ...base, status: NOT_MET, user_value: uv, evidence_path: [`You have ${uv}`, `but this role needs it in ${fieldName(rule.field)}`] };
      return { ...base, status: NOT_MET, user_value: uv, evidence_path: [`You have ${uv}`, `${rule.min_years - yrs} more ${rule.min_years - yrs === 1 ? 'year' : 'years'} needed`, 'internships and learnerships count'] };
    }
    default:
      return { ...base, status: UNKNOWN, user_value: '—', evidence_path: ['This rule is waiting for review'] };
  }
}

/** Validity of a stored document for one advert requirement. */
export function documentStatus(doc, req, today = new Date()) {
  if (!doc) return { status: 'missing' };
  if (!req.max_age_days) return { status: 'valid' };
  if (!doc.certified_on) return { status: 'missing_date' };
  const age = Math.floor((today - new Date(doc.certified_on)) / 86400000);
  const left = req.max_age_days - age;
  if (left < 0) return { status: 'expired', age_days: age, days_left: left };
  return { status: left <= 14 ? 'expiring' : 'valid', age_days: age, days_left: left };
}

export function readiness(opp, documents, today) {
  const reqs = opp.required_documents || [];
  if (!reqs.length) return { readiness_pct: 100, checklist: [] };
  const checklist = reqs.map((r) => {
    const doc = documents.find((d) => d.type === r.type);
    return { ...r, ...documentStatus(doc, r, today) };
  });
  const ok = checklist.filter((c) => c.status === 'valid' || c.status === 'expiring').length;
  return { readiness_pct: Math.round((ok / reqs.length) * 100), checklist };
}

export function matchOpportunity(opp, profile, documents = [], today = new Date()) {
  const rules = opp.rules.map((r) => evaluateRule(r, profile, today));
  const rules_met = rules.filter((r) => r.status === MET);
  const rules_failed = rules.filter((r) => r.status === NOT_MET);
  const rules_unknown = rules.filter((r) => r.status === UNKNOWN);
  const result = rules_failed.length ? 'no' : rules_unknown.length ? 'check_needed' : 'yes';
  const { readiness_pct, checklist } = readiness(opp, documents, today);
  return {
    opportunity_id: opp.id,
    result,
    near_miss: rules_failed.length === 1,
    rules,
    rules_met,
    rules_failed,
    rules_unknown,
    readiness_pct,
    checklist,
  };
}

/** Unlock (FR-09): which certificate flips the most opportunities to "yes"? */
export function computeUnlock(opps, certificates, profile, documents, today) {
  const before = new Map(opps.map((o) => [o.id, matchOpportunity(o, profile, documents, today).result]));
  const ranked = certificates
    .map((c) => {
      const boosted = { ...profile, skill_codes: [...new Set([...(profile.skill_codes || []), ...c.teaches])] };
      const opens = opps.filter((o) => before.get(o.id) !== 'yes' && matchOpportunity(o, boosted, documents, today).result === 'yes');
      return { certificate: c, skills_taught: c.teaches, opens: opens.map((o) => ({ id: o.id, title: o.title, org: o.org.name })), doors_opened: opens.length, already_has: c.teaches.every((s) => (profile.skill_codes || []).includes(s)) };
    })
    .filter((u) => !u.already_has && u.doors_opened > 0)
    .sort((a, b) => b.doors_opened - a.doors_opened || Number(b.certificate.is_free) - Number(a.certificate.is_free) || a.certificate.cost_zar - b.certificate.cost_zar || a.certificate.duration_hours - b.certificate.duration_hours);
  return ranked;
}

// ---------------------------------------------------------------------------
// My path (goal-based study planner).
// For the opportunities linked to a goal, find the gaps a course or qualification can close,
// then greedily pick the learning step that closes the most gaps (free and short first),
// re-checking after every step. Rules a course can't change (average, age, location,
// employment status) are reported honestly as "out of reach" with the reason.
// ---------------------------------------------------------------------------
const FIXABLE = new Set(['SKILL', 'QUALIFICATION', 'FIELD']);

export function applyLearning(profile, item) {
  const next = { ...profile, skill_codes: [...new Set([...(profile.skill_codes || []), ...(item.teaches || [])])] };
  if (item.kind === 'programme') {
    next.nqf_level = Math.max(profile.nqf_level || 0, item.nqf);
    next.extra_field_codes = [...new Set([...(profile.extra_field_codes || []), item.field])];
  }
  return next;
}

export function programmeEligible(prog, p) {
  const r = prog.requires || {};
  const why = [];
  if (r.min_nqf && (p.nqf_level || 0) < r.min_nqf) why.push(`needs NQF ${r.min_nqf} first`);
  if (r.min_average && p.average_pct != null && p.average_pct !== '' && Number(p.average_pct) < r.min_average) why.push(`needs a ${r.min_average}% average`);
  return { ok: why.length === 0, why };
}

const failedFixable = (o, p, today) => matchOpportunity(o, p, [], today).rules_failed.filter((r) => FIXABLE.has(r.kind)).length;

export function planPath(goalOpps, items, profile, today = new Date()) {
  let cur = { ...profile };
  const open = goalOpps.filter((o) => matchOpportunity(o, cur, [], today).result === 'yes');
  const steps = [];
  const used = new Set();
  for (let guard = 0; guard < 5; guard++) {
    const pending = goalOpps.filter((o) => matchOpportunity(o, cur, [], today).result !== 'yes');
    if (!pending.length) break;
    let best = null;
    for (const item of items) {
      if (used.has(item.id)) continue;
      if (item.kind === 'programme' && !programmeEligible(item, cur).ok) continue;
      const next = applyLearning(cur, item);
      const fixes = pending.reduce((s, o) => s + failedFixable(o, cur, today) - failedFixable(o, next, today), 0);
      if (fixes <= 0) continue;
      const opens = pending.filter((o) => matchOpportunity(o, next, [], today).result === 'yes');
      // Prefer what opens most doors, then what is free and quick (a 20-hour course beats a 1-year diploma).
      const score = opens.length * 10 + fixes - (item.cost_zar || 0) / 100 - (item.duration_hours || 0) / 100;
      if (!best || score > best.score) best = { item, next, opens, fixes, score };
    }
    if (!best) break;
    used.add(best.item.id);
    steps.push({ item: best.item, opens: best.opens.map(brief), fixes: best.fixes });
    cur = best.next;
  }
  const unreachable = goalOpps
    .filter((o) => matchOpportunity(o, cur, [], today).result !== 'yes')
    .map((o) => {
      const m = matchOpportunity(o, cur, [], today);
      return { ...brief(o), reasons: [...m.rules_failed, ...m.rules_unknown].filter((r) => !FIXABLE.has(r.kind) || m.rules_unknown.includes(r)).map((r) => `${r.label} (you: ${r.user_value})`) };
    })
    .filter((u) => u.reasons.length);
  return { open: open.map(brief), steps, unreachable, after: goalOpps.filter((o) => matchOpportunity(o, cur, [], today).result === 'yes').length };
}
const brief = (o) => ({ id: o.id, title: o.title, org: o.org.name, type: o.type, closes_on: o.closes_on });

// ---------------------------------------------------------------------------
// Quick rule extraction from pasted advert text (DEMO stand-in for the AI extractor).
// Every suggestion still goes to the recruiter to confirm before posting.
// ---------------------------------------------------------------------------
export function extractRules(text) {
  const t = ' ' + text.toLowerCase() + ' ';
  const found = { rules: [], notes: [] };
  const yrs = t.match(/(\d+)\s*(?:\+|-\s*\d+)?\s*(?:years?|yrs?)['’]?\s*(?:of\s+)?(?:relevant\s+|work\s+)?experience/);
  if (yrs) found.min_years = Number(yrs[1]);
  else if (/no experience|graduate|entry[- ]level/.test(t)) found.min_years = 0;
  const pct = t.match(/(\d{2})\s*%/);
  if (pct) found.min_average = Number(pct[1]);
  if (/honours|nqf\s*8/.test(t)) found.min_nqf = 8;
  else if (/degree|bachelor|nqf\s*7|advanced diploma/.test(t)) found.min_nqf = 7;
  else if (/diploma|nqf\s*6/.test(t)) found.min_nqf = 6;
  else if (/higher certificate|nqf\s*5/.test(t)) found.min_nqf = 5;
  else if (/matric|grade 12|nqf\s*4/.test(t)) found.min_nqf = 4;
  const fieldHits = FIELDS.filter((f) => f.parent && t.includes(f.name.toLowerCase()));
  if (/\bict\b|\bit\b|computer|information technology/.test(t) && !fieldHits.some((f) => f.code === 'ict')) fieldHits.push(FIELDS.find((f) => f.code === 'ict'));
  if (fieldHits.length) found.fields = [...new Set(fieldHits.map((f) => f.code))];
  const provs = PROVINCES.filter((p) => t.includes(p.name.toLowerCase()));
  if (provs.length) found.provinces = provs.map((p) => p.code);
  const SYN = { python: /python/, sql: /\bsql\b/, excel: /excel/, cloud_fundamentals: /cloud/, cybersecurity_basics: /cyber/, networking: /network/, customer_service: /customer service/, digital_marketing: /digital marketing/ };
  const sk = SKILLS.filter((s) => SYN[s.code]?.test(t));
  if (sk.length) found.skills = sk.map((s) => s.code);
  if (/unemployed/.test(t)) found.employment = ['unemployed'];
  if (/(fee|pay|payment)\b.*(apply|register|interview|secure)|r\s?\d+\s*(registration|admin) fee/.test(t)) found.notes.push('Mentions a payment — fees are not allowed on Match Made');
  return found;
}

/** Build a rule list from the post form. */
export function buildRules(f) {
  const r = [];
  const id = () => 'n' + Math.random().toString(36).slice(2, 8);
  if (f.fields?.length) r.push({ id: id(), kind: 'FIELD', targets: f.fields });
  if (f.min_nqf) r.push({ id: id(), kind: 'QUALIFICATION', min_nqf: Number(f.min_nqf) });
  if (f.min_average) r.push({ id: id(), kind: 'MIN_AVERAGE', min_average: Number(f.min_average) });
  if (f.min_years > 0) r.push({ id: id(), kind: 'EXPERIENCE', min_years: Number(f.min_years), field: f.exp_in_field && f.fields?.length ? [...f.fields].sort((a, b) => fieldPath(a).length - fieldPath(b).length)[0] : undefined });
  if (f.provinces?.length) r.push({ id: id(), kind: 'LOCATION', targets: f.provinces });
  for (const s of f.skills || []) r.push({ id: id(), kind: 'SKILL', skill: s });
  if (f.employment?.length) r.push({ id: id(), kind: 'EMPLOYMENT', targets: f.employment });
  return r;
}

/** Auto-draft feedback from the applicant's own match data, for the recruiter to review. */
export function draftFeedback(applicant, listingTitle, reason) {
  const first = applicant.name.split(' ')[0];
  const gaps = applicant.match?.gaps || [];
  if (reason === 'Position filled') return `Thank you for applying for the ${listingTitle}, ${first}. You met every requirement, but all positions for this intake have now been filled. Please apply again for our next intake — your profile stays on our shortlist.`;
  if (reason === 'Missing or expired documents') return `Thank you for applying for the ${listingTitle}, ${first}. We could not process your application because some documents were missing or out of date${gaps.length ? ` (${gaps.join(', ')})` : ''}. Please update them in Match Made and apply for our next intake.`;
  if (reason === 'Did not attend interview') return `Hi ${first}, we're sorry we missed you at the interview for the ${listingTitle}. If something came up, please let us know and apply again next intake — we'd be glad to meet you.`;
  return `Thank you for applying for the ${listingTitle}, ${first}. Your application met our requirements, but other candidates had more hands-on experience in this area. A short course and some practical project work would make you very competitive next time.`;
}
