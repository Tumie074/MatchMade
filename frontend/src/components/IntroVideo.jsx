// The optional introduction video on the applicant's profile: record in the app (up to 60 seconds, small
// file so it's light on data) or upload one from the phone. Recruiters you apply to can watch it.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/index.js';
import { ErrorBox, toast } from './UI.jsx';
import * as Ic from './Icons.jsx';

const MAX_SECONDS = 60;
const MAX_BYTES = 20 * 1024 * 1024;
const TYPES = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
const canRecord = () => typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function IntroVideo() {
  const [info, setInfo] = useState(null);          // what's saved on the server
  const [mode, setMode] = useState('idle');        // idle | recording | preview | busy
  const [draft, setDraft] = useState(null);        // { blob, url } not yet saved
  const [savedUrl, setSavedUrl] = useState(null);  // saved video, loaded only when asked to watch
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState(null);
  const live = useRef(null);
  const rec = useRef(null);
  const stream = useRef(null);
  const timers = useRef([]);

  useEffect(() => { api.getIntroVideoInfo().then(setInfo).catch(() => setInfo({ exists: false })); return stopAll; }, []);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);
  useEffect(() => () => { if (savedUrl) URL.revokeObjectURL(savedUrl); }, [savedUrl]);

  function stopAll() {
    timers.current.forEach(clearInterval); timers.current = [];
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
  }

  async function start() {
    setErr(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }, audio: true,
      });
    } catch {
      setErr(new Error('We could not use your camera. Allow camera and microphone access, or upload a video instead.'));
      return;
    }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    const r = new MediaRecorder(stream.current, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 350_000, audioBitsPerSecond: 48_000 });
    const chunks = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      stopAll();
      const blob = new Blob(chunks, { type: r.mimeType || type || 'video/webm' });
      setDraft({ blob, url: URL.createObjectURL(blob) });
      setMode('preview');
    };
    rec.current = r;
    setSecs(0);
    setMode('recording');
    requestAnimationFrame(() => { if (live.current) live.current.srcObject = stream.current; });
    r.start(1000);
    const t0 = Date.now();
    timers.current.push(setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setSecs(s);
      if (s >= MAX_SECONDS && r.state === 'recording') r.stop();
    }, 250));
  }

  const stop = () => rec.current?.state === 'recording' && rec.current.stop();

  function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr(null);
    if (!/^video\/(webm|mp4|quicktime)/.test(file.type)) return setErr(new Error('Choose an MP4 or WebM video.'));
    if (file.size > MAX_BYTES) return setErr(new Error(`That video is ${mb(file.size)}. Keep it under a minute (about 20 MB at most).`));
    setDraft({ blob: file, url: URL.createObjectURL(file) });
    setMode('preview');
  }

  async function save() {
    setMode('busy'); setErr(null);
    try {
      setInfo(await api.putIntroVideo(draft.blob));
      setDraft(null); setSavedUrl(null); setMode('idle');
      toast('Introduction video saved');
    } catch (e) { setErr(e); setMode('preview'); }
  }

  async function watch() {
    setErr(null);
    try { const b = await api.getIntroVideo(); if (b) setSavedUrl(URL.createObjectURL(b)); } catch (e) { setErr(e); }
  }

  async function remove() {
    setMode('busy');
    try { await api.deleteIntroVideo(); setInfo({ exists: false }); setSavedUrl(null); toast('Introduction video deleted'); }
    catch (e) { setErr(e); } finally { setMode('idle'); }
  }

  const upload = (
    <label className="btn btn-sm btn-ghost" style={{ cursor: 'pointer' }}>
      <Ic.Up size={16} />Upload a video
      <input type="file" accept="video/mp4,video/webm,video/quicktime" capture="user" onChange={pick} className="sr-only" />
    </label>
  );

  return (
    <section className="card-soft stack intro-video" aria-labelledby="iv-h">
      <div>
        <h2 id="iv-h" className="h3">Introduce yourself <span className="tiny muted" style={{ fontWeight: 400 }}>(optional)</span></h2>
        <p className="small muted" style={{ margin: '4px 0 0' }}>
          A short video, up to 60 seconds. Recruiters you apply to can watch it before inviting you to an interview.
        </p>
      </div>

      {mode === 'recording' && (
        <div className="stack">
          <video ref={live} autoPlay muted playsInline className="iv-frame" />
          <div className="row between">
            <span className="row small" style={{ gap: 6 }}><i className="rec-dot" aria-hidden="true" /><b>{clock(secs)}</b> / {clock(MAX_SECONDS)}</span>
            <button type="button" className="btn btn-sm btn-primary" onClick={stop}>Stop</button>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Say your name, what you studied, and the kind of work you'd love to do.</p>
        </div>
      )}

      {(mode === 'preview' || (mode === 'busy' && draft)) && draft && (
        <div className="stack">
          <video src={draft.url} controls playsInline className="iv-frame" />
          <div className="tiny muted">{mb(draft.blob.size)}: uploading uses about this much data.</div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={save} disabled={mode === 'busy'}>{mode === 'busy' ? 'Saving…' : 'Use this video'}</button>
            {canRecord() && <button type="button" className="btn btn-sm btn-ghost" onClick={start} disabled={mode === 'busy'}>Record again</button>}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setDraft(null); setMode('idle'); }} disabled={mode === 'busy'}>Cancel</button>
          </div>
        </div>
      )}

      {mode !== 'recording' && !draft && info?.exists && (
        <div className="stack">
          <div className="row small" style={{ gap: 6 }}><Ic.Check size={16} style={{ color: 'var(--yes)' }} /><b>Video saved</b><span className="muted">· {mb(info.size_bytes)}</span></div>
          {savedUrl && <video src={savedUrl} controls autoPlay playsInline className="iv-frame" />}
          <div className="row wrap" style={{ gap: 8 }}>
            {!savedUrl && <button type="button" className="btn btn-sm btn-ghost" onClick={watch}>▶ Watch</button>}
            {canRecord() && <button type="button" className="btn btn-sm btn-ghost" onClick={start}>Record a new one</button>}
            {upload}
            <button type="button" className="btn btn-sm btn-danger" onClick={remove} disabled={mode === 'busy'}>Delete</button>
          </div>
        </div>
      )}

      {mode !== 'recording' && !draft && info && !info.exists && (
        <div className="row wrap" style={{ gap: 8 }}>
          {canRecord() && <button type="button" className="btn btn-sm btn-primary" onClick={start}><Ic.Sparkle size={16} />Record now</button>}
          {upload}
        </div>
      )}

      {err && <ErrorBox error={err} />}
      <p className="tiny muted" style={{ margin: 0 }}>Only recruiters whose opportunity you apply to can see it. You can delete it at any time.</p>
    </section>
  );
}
