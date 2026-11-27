import { useEffect, useRef, useState } from 'react';
import { api, DEMO } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { LogoMark } from '../components/Geo.jsx';
import { ErrorBox } from '../components/UI.jsx';

const ARC = [
  { a: -30, d: 0.15, org: 'Ubuntu Data Academy', c: '#2f7d32', i: 'UD', title: 'Data Analytics Learnership', tag: 'You qualify' },
  { a: -15, d: 0.3, org: 'Lumo Bank (fictional)', c: '#0e1f44', i: 'LB', title: 'IT Graduate Programme 2027', tag: '89% ready' },
  { a: 0, d: 0.45, org: 'Free short course', c: '#3d84c6', i: 'CF', title: 'Cloud Fundamentals: opens 2 new doors', tag: 'Unlock' },
  { a: 15, d: 0.6, org: 'Soweto Youth Hub', c: '#8a4b00', i: 'SY', title: 'Youth Coding Hackathon', tag: '1 rule away', check: true },
  { a: 30, d: 0.75, org: 'Gauteng Skills Fund', c: '#5b6b82', i: 'GS', title: 'ICT Bursary 2027', tag: 'You qualify' },
];

const APPROACH = "Finding work shouldn't feel like knocking on closed doors. We read the rules for you, show exactly what's missing, and keep the scammers out.";

const FAQ = [
  ['Who is Match Made for?', 'Young South Africans looking for jobs, learnerships, bursaries, internships, hackathons and funding. It is built to work on a cheap phone with little data.'],
  ['How do you decide what I qualify for?', 'Every advert is turned into clear rules: field of study, NQF level, average, age, location, experience. We check your profile against each rule and show you a yes, a no, or "check this", with the reason.'],
  ['Does it cost anything?', 'No. Match Made is free for young people. Any advert that asks you to pay a fee to apply is flagged and blocked before it reaches you.'],
  ['What happens to my personal information?', 'We follow POPIA. We never store your ID number, we only share with partners if you say yes, and you can delete your account at any time.'],
  ['Does Match Made apply for me?', 'No. We show you what is open, what is missing and when it closes. You apply on the official site, so you stay in control.'],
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
            <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }}>How it works</a>
            <a href="#features" onClick={(e) => { e.preventDefault(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }}>Features</a>
            <a href="#faq" onClick={(e) => { e.preventDefault(); document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }); }}>Questions</a>
            <Link to="/login">Log in</Link>
          </nav>
          <Link to="/signup" className="pill pill-dark">Get matched</Link>
        </div>
      </header>

      <section className="hero">
        <div className="cloud" style={{ width: 520, height: 220, left: '-8%', top: '18%' }} />
        <div className="cloud" style={{ width: 460, height: 200, right: '-6%', top: '30%', animationDuration: '55s', animationDirection: 'reverse' }} />
        <div className="cloud" style={{ width: 380, height: 160, left: '30%', top: '6%', opacity: .6, animationDuration: '70s' }} />
        <div className="lp-wrap" style={{ position: 'relative' }}>
          <span className="eyebrow reveal in">A fairer way to find opportunities</span>
          <h1 className="reveal in">See every door <span className="soft">that's already open to you.</span></h1>
          <p className="lead">Enter your details once. Match Made checks every job, learnership and bursary against your profile, tells you why, and never lets a scammer near you.</p>
          <div className="hero-ctas">
            <Link to="/signup" className="pill pill-dark">Get matched, it's free</Link>
            <button className="pill pill-light" onClick={() => demo(api.loginAsThandi)}>See Thandi's matches</button>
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
          <span className="eyebrow">Our approach</span>
          <p className="words">{APPROACH.split(' ').map((w, i) => <span key={i}>{w} </span>)}</p>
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
            <span className="eyebrow">How it works</span>
            <h2 className="h-xl" style={{ marginTop: 16 }}>One profile. Every rule, checked for you.</h2>
            <p className="muted" style={{ fontSize: 16.5, lineHeight: 1.6, marginTop: 16 }}>Adverts hide their rules in long PDFs. We pull them out, check them against your profile, and show you the reason for every yes and every no.</p>
            <ul className="ticks">
              <li>Fill in your profile once, in about 3 minutes</li>
              <li>See what you qualify for, and why</li>
              <li>Find the one short course that opens the most doors</li>
            </ul>
            <div style={{ marginTop: 28 }}><Link to="/signup" className="pill pill-dark">Build my profile</Link></div>
          </div>
        </div>
      </section>

      <section className="sec" id="features" style={{ background: 'linear-gradient(#fff, #f6f9fc)' }}>
        <div className="lp-wrap">
          <div className="sec-head reveal">
            <span className="eyebrow">What you get</span>
            <h2>Small steps. Real doors.</h2>
            <p>No guessing, no wasted data on adverts you can't apply for. Just the opportunities that fit you, and a clear next step for the ones that almost do.</p>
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
              <h3>Honest matching</h3>
              <p>Yes, no or "check this" for every rule, never a vague score.</p>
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
              <h3>The next best step</h3>
              <p>We rank short courses by how many doors they open, then by cost.</p>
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
              <h3>Reasons you can see</h3>
              <p>Every decision shows its working, so you can trust it or fix it.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="lp-wrap">
          <div className="row between reveal" style={{ alignItems: 'end', marginBottom: 36, gap: 20, flexWrap: 'wrap' }}>
            <h2 className="h-xl" style={{ maxWidth: '16ch' }}>Safer searching starts with the whole picture.</h2>
            <Link to="/signup" className="pill pill-dark">Start now</Link>
          </div>
          <div className="bento">
            <div className="tall reveal">
              <h3>Scam shield</h3>
              <p>Adverts that ask for money are caught before they reach you.</p>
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
              <h3>Deadlines</h3>
              <p>Reminders 7, 3 and 1 day before closing.</p>
              <div className="days">{[...Array(14)].map((_, i) => <b key={i} className={i === 4 ? 'warn' : i === 9 ? 'on' : ''}>{i + 14}</b>)}</div>
            </div>
            <div className="reveal d2">
              <h3>Documents</h3>
              <p>We tell you when a certified copy is too old.</p>
              <div className="mini" style={{ marginTop: 16, boxShadow: 'none' }}>
                <small>Certified ID copy</small>
                <div style={{ fontSize: 13, color: 'var(--check)', marginTop: 4 }}>Re-certify within 90 days</div>
              </div>
            </div>
            <div className="wide2 reveal d1">
              <div className="row between" style={{ alignItems: 'start', gap: 18, flexWrap: 'wrap' }}>
                <div><h3>Your path to a goal</h3><p>Pick a goal like cloud engineer. See which doors open with each step.</p></div>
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
            <span className="eyebrow">Good to know</span>
            <h2>Questions before you begin?</h2>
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
          <span className="eyebrow">Your next step starts here</span>
          <h2 className="h-xl reveal" style={{ marginTop: 16 }}>You don't have to apply<br />for everything today.</h2>
          <p className="muted" style={{ fontSize: 16.5, marginTop: 16 }}>Just the ones that are open to you.</p>
          <div style={{ marginTop: 26 }}><Link to="/signup" className="pill pill-dark">Get matched, it's free</Link></div>
          <p className="small muted" style={{ marginTop: 14 }}>Already have an account? <Link to="/login">Log in</Link></p>

          <div className="demo-card">
            <span className="eyebrow" style={{ justifyContent: 'center' }}>Hackathon demo{DEMO ? '' : ' · live'}</span>
            <div className="row2">
              <button className="pill pill-dark" onClick={() => demo(api.loginAsThandi)}>Continue as Thandi</button>
              {DEMO && <button className="pill pill-white" onClick={() => demo(api.loginAsRecruiter)}>Recruiter portal</button>}
              {DEMO && <button className="pill pill-white" onClick={() => demo(api.loginAsAdmin)}>Admin review queue</button>}
            </div>
            {DEMO && <button className="tiny muted" style={{ background: 'none', border: 0, textDecoration: 'underline' }} onClick={async () => { await api.resetDemo(); location.reload(); }}>Reset demo data</button>}
            <p className="tiny muted" style={{ margin: 0 }}>{DEMO ? 'Demo mode: fictional organisations modelled on real South African adverts.' : 'Connected to the Match Made API: real matching, real database.'}</p>
            {err && <ErrorBox error={err} />}
          </div>
        </div>
      </section>

      <footer className="foot">
        <div className="lp-wrap">
          <div className="foot-cols">
            <div><h5>Explore</h5><a href="#/signup">Get matched</a><a href="#/login">Log in</a></div>
            <div><h5>For partners</h5><span>Post an opportunity</span><span>Verify adverts</span></div>
            <div><h5>Your data</h5><span>POPIA compliant</span><span>No ID numbers stored</span></div>
            <div><h5>Built at</h5><span>NEMISA Hackathon 2026</span><span>Challenge Area 02</span></div>
          </div>
          <div className="giant" aria-hidden="true">Match Made</div>
          <small>Match Made never applies on your behalf and never charges young people.</small>
        </div>
      </footer>
    </div>
  );
}
