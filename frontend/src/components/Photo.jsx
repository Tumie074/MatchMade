// Profile photo: a round avatar everywhere, and the picker on the profile form. Photos are cropped to a
// small square on the phone first (about 30 KB), so uploading costs almost no data.
import { useEffect, useState } from 'react';
import { api } from '../api/index.js';
import { ErrorBox, toast } from './UI.jsx';
import * as Ic from './Icons.jsx';

// The signed-in person's photo, loaded once and shared by every screen.
let mine = { url: null, loaded: false, loading: null };
const subs = new Set();
function loadMine(force) {
  if (!force && (mine.loaded || mine.loading)) return mine.loading;
  mine.loading = api.getPhoto().then((b) => {
    if (mine.url) URL.revokeObjectURL(mine.url);
    mine = { url: b ? URL.createObjectURL(b) : null, loaded: true, loading: null };
    subs.forEach((f) => f());
  }).catch(() => { mine = { ...mine, loaded: true, loading: null }; });
  return mine.loading;
}
export function useMyPhoto() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); loadMine(); return () => subs.delete(f); }, []);
  return mine.url;
}
export function forgetMyPhoto() { if (mine.url) URL.revokeObjectURL(mine.url); mine = { url: null, loaded: false, loading: null }; }

export function Avatar({ name, src, size = 46 }) {
  const style = { width: size, height: size, fontSize: Math.round(size / 3) };
  return src
    ? <img className="avatar avatar-img" src={src} alt="" style={style} />
    : <span className="avatar" aria-hidden="true" style={style}>{(name || 'You').slice(0, 1).toUpperCase()}</span>;
}

// A recruiter viewing an applicant: the photo is fetched only if they added one.
export function ApplicantAvatar({ a, size = 40 }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!a.applicant.has_photo) return undefined;
    let u = null;
    api.getApplicantPhoto(a.id).then((b) => { u = URL.createObjectURL(b); setSrc(u); }).catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [a.id, a.applicant.has_photo]);
  return <Avatar name={a.applicant.name} src={src} size={size} />;
}

function squareJpeg(file, side = 320) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement('canvas');
      c.width = c.height = side;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, side, side);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that photo.'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That photo type isn\'t supported. Try a JPG or PNG.')); };
    img.src = url;
  });
}

export function PhotoPicker({ name }) {
  const src = useMyPhoto();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr(null); setBusy(true);
    try {
      if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPG or PNG).');
      await api.putPhoto(await squareJpeg(file));
      await loadMine(true);
      toast('Photo saved');
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await api.deletePhoto(); await loadMine(true); toast('Photo removed'); } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <div className="row" style={{ gap: 16 }}>
        <Avatar name={name} src={src} size={72} />
        <div className="stack" style={{ gap: 6 }}>
          <b className="small">Profile photo <span className="tiny muted" style={{ fontWeight: 400 }}>(optional)</span></b>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="btn btn-sm btn-ghost" style={{ cursor: 'pointer' }} aria-disabled={busy}>
              <Ic.Up size={16} />{busy ? 'Saving…' : src ? 'Change photo' : 'Add a photo'}
              <input type="file" accept="image/*" onChange={pick} className="sr-only" disabled={busy} />
            </label>
            {src && <button type="button" className="btn btn-sm btn-ghost" onClick={remove} disabled={busy}>Remove</button>}
          </div>
        </div>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>Stored encrypted. Recruiters only see it for opportunities you apply to.</p>
      {err && <ErrorBox error={err} />}
    </div>
  );
}
