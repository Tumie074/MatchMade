// LIVE-mode client for the FastAPI backend (Frontend overview v0.2, Section 6).
// - Access token is kept in memory only (never localStorage).
// - Refresh token is an HttpOnly cookie set by the API; we call /auth/refresh on 401.

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
let accessToken = null;

async function call(path, { method = 'GET', body, retry = true } = {}) {
  const res = await fetch(BASE + path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refresh()) return call(path, { method, body, retry: false });
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const j = await res.json(); msg = j.detail?.toString() || msg; } catch { /* not json */ }
    const e = new Error(msg); e.status = res.status; throw e;
  }
  return res.status === 204 ? null : res.json();
}

async function refresh() {
  try {
    const r = await fetch(BASE + '/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!r.ok) return false;
    accessToken = (await r.json()).access_token;
    return true;
  } catch { return false; }
}

const auth = async (path, body) => {
  const r = await call(path, { method: 'POST', body });
  accessToken = r.access_token;
  return r;
};

export const register = (b) => auth('/auth/register', b);
export const login = (b) => auth('/auth/login', b);
export const loginAsThandi = () => { throw new Error('Demo login is only available in demo mode.'); };
export const loginAsAdmin = loginAsThandi;
export const logout = async () => { await call('/auth/logout', { method: 'POST' }).catch(() => {}); accessToken = null; };
export const session = async () => ((await refresh()) ? call('/me') : null);

export const postConsent = (b) => call('/consent', { method: 'POST', body: b });
export const getConsent = () => call('/consent');

export const getProfile = () => call('/me/profile').catch((e) => (e.status === 404 ? null : Promise.reject(e)));
export const putProfile = (p) => call('/me/profile', { method: 'PUT', body: p });

export const getMatches = () => call('/me/matches');
export const getOpportunity = (id) => call(`/opportunities/${id}`);
export const reportOpportunity = (id, reason) => call(`/opportunities/${id}/reports`, { method: 'POST', body: { reason } });
export const save = (id) => call(`/me/saved/${id}`, { method: 'POST' });
export const unsave = (id) => call(`/me/saved/${id}`, { method: 'DELETE' });

export const getDocuments = () => call('/me/documents');
// Two steps: ask the API for a short-lived single-use upload URL, then PUT the file straight to Blob Storage.
export async function addDocument({ type, file, file_name, certified_on }) {
  const { upload_url, document_id } = await call('/me/documents', { method: 'POST', body: { type, file_name, certified_on } });
  if (file) await fetch(upload_url, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob' }, body: file });
  return { document_id };
}
export const deleteDocument = (id) => call(`/me/documents/${id}`, { method: 'DELETE' });

export const getUnlock = () => call('/me/unlock');
export const completeCertificate = (id) => call(`/me/certificates/${id}`, { method: 'POST' });

export const getPrefs = () => call('/me/notification-preferences');
export const putPrefs = (p) => call('/me/notification-preferences', { method: 'PUT', body: p });
export const exportData = () => call('/me/export');
export const deleteMe = () => call('/me', { method: 'DELETE' });

export const getReviewQueue = () => call('/admin/review-queue');
export const decide = (id, decision, note) => call(`/admin/opportunities/${id}/decisions`, { method: 'POST', body: { decision, note } });
export const getDecisions = () => call('/admin/decisions');

// ---- My path, events, calendar ----
export const getPath = () => call('/me/path');
export const getEvents = () => call('/events');
export const like = (kind, id) => call(`/me/liked/${kind}s/${id}`, { method: 'POST' });
export const unlike = (kind, id) => call(`/me/liked/${kind}s/${id}`, { method: 'DELETE' });
export const getCalendar = () => call('/me/calendar'); // the API can also serve GET /me/calendar.ics for phone subscriptions

// ---- Applications (applicant) ----
export const getApplications = () => call('/me/applications');
export const markApplied = (opportunity_id) => call('/me/applications', { method: 'POST', body: { opportunity_id } });

// ---- Recruiter portal (feedback is mandatory; the API must enforce the same rules as mock.js) ----
export const loginAsRecruiter = loginAsThandi;
export const resetDemo = async () => {};
export const getRecruiterOverview = () => call('/recruiter/overview');
export const setApplicationStatus = (id, body) => call(`/recruiter/applications/${id}/status`, { method: 'POST', body });
export const postListing = (body) => call('/recruiter/opportunities', { method: 'POST', body });
export { extractRules } from './engine.js'; // the live API runs the AI extractor; this is a local first pass
export const previewListing = (rules) => call('/recruiter/pool-preview', { method: 'POST', body: { rules } });
export const inviteQualified = (id) => call(`/recruiter/opportunities/${id}/invite`, { method: 'POST' });
