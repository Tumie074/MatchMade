import { useEffect, useRef, useState } from 'react';
import { api, DEMO } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { LogoMark } from '../components/Geo.jsx';
import { ErrorBox } from '../components/UI.jsx';
import { useT, LanguagePicker } from '../i18n.jsx';

const ARC = [
  { a: -30, d: 0.15, org: 'Ubuntu Data Academy', c: '#2f7d32', i: 'UD', title: 'Data Analytics Learnership', tag: 'You qualify' },
  { a: -15, d: 0.3, org: 'Lumo Bank (fictional)', c: '#0e1f44', i: 'LB', title: 'IT Graduate Programme 2027', tag: '89% ready' },
  { a: 0, d: 0.45, org: 'Free short course', c: '#3d84c6', i: 'CF', title: 'Cloud Fundamentals: opens 2 new doors', tag: 'Unlock' },
  { a: 15, d: 0.6, org: 'Soweto Youth Hub', c: '#8a4b00', i: 'SY', title: 'Youth Coding Hackathon', tag: '1 rule away', check: true },
  { a: 30, d: 0.75, org: 'Gauteng Skills Fund', c: '#5b6b82', i: 'GS', title: 'ICT Bursary 2027', tag: 'You qualify' },
];



function useIntro() {
  const seen = (() => { try { return sessionStorage.getItem('mm-intro') === '1'; } catch { return false; } })();
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(seen || reduce ? 100 : 0);
  const [done, setDone] = useState(seen || reduce);
  useEffect(() => {
    if (done) return;
    const t0 = performance.now(); let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 2400);
      setN(Math.round(100 * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setTimeout(finish, 350);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  function finish() { setDone(true); try { sessionStorage.setItem('mm-intro', '1'); } catch { /* private mode */ } }
  return { n, done, finish, show: !(seen || reduce) };
}

function useScrollFx(root) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const els = root.current.querySelectorAll('.reveal');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18 });
    els.forEach((el) => io.observe(el));
    const words = [...root.current.querySelectorAll('.words span')];
    const onScroll = () => {
      setSolid(window.scrollY > 30);
      const box = root.current.querySelector('.words')?.getBoundingClientRect();
      if (!box) return;
      const p = Math.max(0, Math.min(1, (innerHeight * 0.85 - box.top) / (box.height + innerHeight * 0.35)));
      const lit = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => { io.disconnect(); removeEventListener('scroll', onScroll); };
  }, []);
  return solid;
}

export default function Landing() {
  const { refreshSession } = useApp();
  const t = useT();
  const FAQ = t('faq.items');
  const [err, setErr] = useState(null);
  const root = useRef(null);
  const intro = useIntro();
  const solid = useScrollFx(root);
  const demo = async (fn) => {
    try { await fn(); await refreshSession(); } catch (e) { setErr(e); }
  };

  return (
    <div className="lp" ref={root}>
      {intro.show && (
        <div className={`intro ${intro.done ? 'done' : ''}`} aria-hidden={intro.done}>
          <div className="intro-meta"><span>Match Made</span><span>( Opening doors )</span><span>Made in Mzansi</span></div>
          <div className="intro-glow" />
          <div className="intro-word" aria-label="Match Made">
            {'Match Made'.split('').map((ch, i) => <span key={i} style={{ animationDelay: `${0.15 + i * 0.07}s` }}>{ch === ' ' ? ' ' : ch}</span>)}
          </div>
          <div className="intro-count">{String(intro.n).padStart(3, '0')}</div>
          <button className="intro-skip" onClick={intro.finish}>Skip intro</button>
          <div className="intro-bar"><i style={{ width: `${intro.n}%` }} /></div>
        </div>
      )}

      <header className={`lp-nav ${solid ? 'solid' : ''}`}>
        <div className="lp-wrap">
          <a className="lp-brand" href="#/"><LogoMark size={28} />Match Made</a>
          <nav className="lp-links" aria-label="Sections">
            <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('lp.how')}</a>
            <a href="#features" onClick={(e) => { e.preventDefault(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('lp.features')}</a>
            <a href="#faq" onClick={(e) => { e.preventDefault(); document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('lp.faq')}</a>
            <Link to="/login">{t('lp.login')}</Link>
          </nav>
          <LanguagePicker />
          <Link to="/signup" className="pill pill-dark">{t('lp.getMatched')}</Link>
        </div>
      </header>

      <section className="hero">
        <div className="cloud" style={{ width: 520, height: 220, left: '-8%', top: '18%' }} />
        <div className="cloud" style={{ width: 460, height: 200, right: '-6%', top: '30%', animationDuration: '55s', animationDirection: 'reverse' }} />
        <div className="cloud" style={{ width: 380, height: 160, left: '30%', top: '6%', opacity: .6, animationDuration: '70s' }} />
        <div className="lp-wrap" style={{ position: 'relative' }}>
          <span className="eyebrow reveal in">{t('hero.eyebrow')}</span>
          <h1 className="reveal in">{t('hero.h1a')} <span className="soft">{t('hero.h1b')}</span></h1>
          <p className="lead">{t('hero.lead')}</p>
          <div className="hero-ctas">
            <Link to="/signup" className="pill pill-dark">{t('hero.cta1')}</Link>
            <button className="pill pill-light" onClick={() => demo(api.loginAsThandi)}>{t('hero.cta2')}</button>
          </div>
          <div className="arc" aria-hidden="true">
            {ARC.map((c) => (
              <div key={c.title} className="arc-card" style={{ transform: `translateX(-50%) rotate(${c.a}deg)`, animationDelay: `${(intro.show ? 2.6 : 0) + c.d}s` }}>
                <div className="float" style={{ animationDelay: `${c.d * 4}s` }}>
                  <div className="o"><i style={{ background: c.c }}>{c.i}</i>{c.org}</div>
                  <b>{c.title}</b>
                  <span className={`t ${c.check ? 'c' : ''}`}>{c.check ? '!' : '✓'} {c.tag}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="approach">
        <div className="lp-wrap">
          <span className="eyebrow">{t('approach.eyebrow')}</span>
          <p className="words" key={t('approach.text')}>{t('approach.text').split(' ').map((w, i) => <span key={i}>{w} </span>)}</p>
        </div>
      </section>

      <section className="sec" id="how" style={{ paddingTop: 0 }}>
        <div className="lp-wrap split">
          <div className="panel reveal">
            <div className="mini" style={{ maxWidth: 300 }}>
              <h4>✓ IT Graduate Programme 2027</h4>
              <small>Lumo Bank (fictional) · closes in 12 days</small>
              <div className="k" style={{ marginTop: 10 }}>89%</div>
              <small>ready to apply</small>
              <div className="bar"><i style={{ '--w': '89%' }} /></div>
              <div className="why-line"><span>BSc IT</span><i>→</i><span>Information Technology</span><i>→</i><span>ICT</span><i>✓</i></div>
            </div>
            <div className="mini" style={{ maxWidth: 260, marginLeft: 'auto', marginTop: 18 }}>
              <h4>Documents</h4>
              <small>Certified ID copy</small>
              <div style={{ marginTop: 8, fontSize: 13, color: 'var(--check)' }}>Older than 3 months · re-certify</div>
              <div className="bar"><i style={{ '--w': '70%' }} /></div>
            </div>
          </div>
          <div className="reveal d1">
            <span className="eyebrow">{t('lp.how')}</span>
            <h2 className="h-xl" style={{ marginTop: 16 }}>{t('how.h')}</h2>
            <p className="muted" style={{ fontSize: 16.5, lineHeight: 1.6, marginTop: 16 }}>{t('how.p')}</p>
            <ul className="ticks">
              <li>{t('how.t1')}</li>
              <li>{t('how.t2')}</li>
              <li>{t('how.t3')}</li>
            </ul>
            <div style={{ marginTop: 28 }}><Link to="/signup" className="pill pill-dark">{t('how.btn')}</Link></div>
          </div>
        </div>
      </section>

      <section className="sec" id="features" style={{ background: 'linear-gradient(#fff, #f6f9fc)' }}>
        <div className="lp-wrap">
          <div className="sec-head reveal">
            <span className="eyebrow">{t('feat.eyebrow')}</span>
            <h2>{t('feat.h')}</h2>
            <p>{t('feat.p')}</p>
          </div>
          <div className="three">
            <article className="feat reveal">
              <div className="shot g1">
                <div className="mini">
                  <h4>Your matches</h4>
                  <div style={{ display: 'flex', gap: 18, marginTop: 6 }}>
                    <div><div className="k">7</div><small>qualify</small></div>
                    <div><div className="k">4</div><small>1 rule away</small></div>
                  </div>
                  <div className="bar"><i style={{ '--w': '64%' }} /></div>
                </div>
              </div>
              <h3>{t('f1.h')}</h3>
              <p>{t('f1.p')}</p>
            </article>
            <article className="feat reveal d1">
              <div className="shot g2">
                <div className="mini">
                  <h4>Unlock</h4>
                  <small>Free · 20 hours</small>
                  <div style={{ fontSize: 16, fontWeight: 560, margin: '8px 0 4px' }}>Cloud Fundamentals</div>
                  <small>Opens 2 new doors</small>
                  <div className="bar"><i style={{ '--w': '40%' }} /></div>
                </div>
              </div>
              <h3>{t('f2.h')}</h3>
              <p>{t('f2.p')}</p>
            </article>
            <article className="feat reveal d2">
              <div className="shot g3">
                <div className="mini">
                  <h4>Why you qualify</h4>
                  <div className="why-line"><span>NQF 7</span><i>≥</i><span>NQF 6</span><i>✓</i></div>
                  <div className="why-line"><span>Soweto</span><i>→</i><span>Gauteng</span><i>✓</i></div>
                  <div className="why-line"><span>68%</span><i>≥</i><span>60%</span><i>✓</i></div>
                </div>
              </div>
              <h3>{t('f3.h')}</h3>
              <p>{t('f3.p')}</p>
            </article>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="lp-wrap">
          <div className="row between reveal" style={{ alignItems: 'end', marginBottom: 36, gap: 20, flexWrap: 'wrap' }}>
            <h2 className="h-xl" style={{ maxWidth: '16ch' }}>{t('bento.h')}</h2>
            <Link to="/signup" className="pill pill-dark">{t('bento.btn')}</Link>
          </div>
          <div className="bento">
            <div className="tall reveal">
              <h3>{t('scam.h')}</h3>
              <p>{t('scam.p')}</p>
              <div className="scam">
                <div className="row between"><b style={{ fontSize: 13 }}>"Pay R350 to secure your spot"</b><span className="x">Blocked</span></div>
                <div style={{ color: 'var(--muted)', marginTop: 6 }}>Asks for an application fee · unverified source</div>
              </div>
              <div className="scam" style={{ opacity: .85 }}>
                <div className="row between"><b style={{ fontSize: 13 }}>IT Graduate Programme 2027</b><span className="x" style={{ background: 'var(--yes-bg)', color: 'var(--yes)' }}>Verified</span></div>
                <div style={{ color: 'var(--muted)', marginTop: 6 }}>Checked against the official site</div>
              </div>
            </div>
            <div className="reveal d1">
              <h3>{t('dead.h')}</h3>
              <p>{t('dead.p')}</p>
              <div className="days">{[...Array(14)].map((_, i) => <b key={i} className={i === 4 ? 'warn' : i === 9 ? 'on' : ''}>{i + 14}</b>)}</div>
            </div>
            <div className="reveal d2">
              <h3>{t('docs.h')}</h3>
              <p>{t('docs.p')}</p>
              <div className="mini" style={{ marginTop: 16, boxShadow: 'none' }}>
                <small>Certified ID copy</small>
                <div style={{ fontSize: 13, color: 'var(--check)', marginTop: 4 }}>Re-certify within 90 days</div>
              </div>
            </div>
            <div className="wide2 reveal d1">
              <div className="row between" style={{ alignItems: 'start', gap: 18, flexWrap: 'wrap' }}>
                <div><h3>{t('path.h')}</h3><p>{t('path.p')}</p></div>
                <span className="eyebrow">Cloud engineer</span>
              </div>
              <div className="spark">{[22, 30, 38, 46, 58, 66, 74, 86].map((h, i) => <i key={i} style={{ '--h': `${h}%`, transitionDelay: `${i * 0.08}s` }} />)}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec" id="faq">
        <div className="lp-wrap">
          <div className="sec-head reveal">
            <span className="eyebrow">{t('faq.eyebrow')}</span>
            <h2>{t('faq.h')}</h2>
          </div>
          <div className="faq reveal">
            {FAQ.map(([q, a], i) => <details key={q} open={i === 1}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="cloud" style={{ width: 520, height: 200, left: '-10%', bottom: '10%' }} />
        <div className="cloud" style={{ width: 460, height: 180, right: '-8%', bottom: '20%', animationDirection: 'reverse' }} />
        <div className="lp-wrap" style={{ position: 'relative' }}>
          <span className="eyebrow">{t('cta.eyebrow')}</span>
          <h2 className="h-xl reveal" style={{ marginTop: 16 }}>{t('cta.h1')}<br />{t('cta.h2')}</h2>
          <p className="muted" style={{ fontSize: 16.5, marginTop: 16 }}>{t('cta.p')}</p>
          <div style={{ marginTop: 26 }}><Link to="/signup" className="pill pill-dark">{t('hero.cta1')}</Link></div>
          <p className="small muted" style={{ marginTop: 14 }}>{t('cta.have')} <Link to="/login">{t('lp.login')}</Link></p>

          <div className="demo-card">
            <span className="eyebrow" style={{ justifyContent: 'center' }}>{t('demo.title')}{DEMO ? '' : ' · live'}</span>
            <div className="row2">
              <button className="pill pill-dark" onClick={() => demo(api.loginAsThandi)}>{t('demo.thandi')}</button>
              <button className="pill pill-white" onClick={() => demo(api.loginAsRecruiter)}>{t('demo.recruiter')}</button>
              <button className="pill pill-white" onClick={() => demo(api.loginAsAdmin)}>{t('demo.admin')}</button>
            </div>
            {DEMO && <button className="tiny muted" style={{ background: 'none', border: 0, textDecoration: 'underline' }} onClick={async () => { await api.resetDemo(); location.reload(); }}>{t('demo.reset')}</button>}
            <p className="tiny muted" style={{ margin: 0 }}>{DEMO ? t('demo.noteDemo') : t('demo.noteLive')}</p>
            {err && <ErrorBox error={err} />}
          </div>
        </div>
      </section>

      <footer className="foot">
        <div className="lp-wrap">
          <div className="foot-cols">
            <div><h5>{t('ft.explore')}</h5><a href="#/signup">{t('lp.getMatched')}</a><a href="#/login">{t('lp.login')}</a></div>
            <div><h5>{t('ft.partners')}</h5><span>{t('ft.post')}</span><span>{t('ft.verify')}</span></div>
            <div><h5>{t('ft.data')}</h5><span>{t('ft.popia')}</span><span>{t('ft.noid')}</span></div>
            <div><h5>{t('ft.built')}</h5><span>NEMISA Hackathon 2026</span><span>Challenge Area 02</span></div>
          </div>
          <div className="giant" aria-hidden="true">Match Made</div>
          <small>{t('ft.small')}</small>
        </div>
      </footer>
    </div>
  );
}
