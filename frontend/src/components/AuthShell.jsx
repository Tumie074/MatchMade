import { Link } from '../router.jsx';
import { LogoMark } from './Geo.jsx';

const COPY = {
  '/signup': ['Step 1 of 3', 'Your doors start here.', 'One profile, checked against every advert. Free, and it takes about 3 minutes.'],
  '/login': ['Welcome back', 'Your matches are waiting.', 'Pick up where you left off: new matches, closing dates and reminders.'],
  '/consent': ['Step 2 of 3', 'Your data stays yours.', 'We follow POPIA. No ID numbers, no sharing without your yes, delete any time.'],
  '/profile-edit': ['Your profile', 'Keep it current, keep it honest.', 'Change anything here and your matches update straight away.'],
  '/profile': ['Step 3 of 3', 'Tell us once. We check the rest.', 'Every field is used only to check the rules in adverts. Nothing else.'],
};

const CARDS = [
  { a: -8, top: '4%', left: '12%', i: 'LB', c: '#0e1f44', org: 'Lumo Bank (fictional)', t: 'IT Graduate Programme', tag: '89% ready' },
  { a: 6, top: '34%', left: '40%', i: 'CF', c: '#3d84c6', org: 'Free short course', t: 'Cloud Fundamentals', tag: 'Opens 2 doors' },
  { a: -4, top: '64%', left: '8%', i: 'UD', c: '#2f7d32', org: 'Ubuntu Data Academy', t: 'Data Analytics Learnership', tag: 'You qualify' },
];

export default function AuthShell({ path, children }) {
  const [step, title, text] = COPY[path] || COPY['/signup'];
  return (
    <div className="auth-shell">
      <aside className="auth-side" aria-hidden="true">
        <div className="cloud" style={{ width: 420, height: 180, left: '-20%', top: '30%' }} />
        <div className="cloud" style={{ width: 380, height: 160, right: '-25%', top: '70%', animationDirection: 'reverse' }} />
        <Link to="/" className="lp-brand" style={{ position: 'relative' }}><LogoMark size={28} />Match Made</Link>
        <div style={{ position: 'relative' }}>
          <span className="eyebrow">{step}</span>
          <h2 className="auth-title">{title}</h2>
          <p className="auth-text">{text}</p>
        </div>
        <div className="auth-cards">
          {CARDS.map((c) => (
            <div key={c.t} className="arc-card float" style={{ position: 'absolute', top: c.top, left: c.left, bottom: 'auto', transform: `rotate(${c.a}deg)`, animation: 'bob 6s ease-in-out infinite', animationDelay: `${c.a / 3}s` }}>
              <div className="o"><i style={{ background: c.c }}>{c.i}</i>{c.org}</div>
              <b>{c.t}</b>
              <span className="t">✓ {c.tag}</span>
            </div>
          ))}
        </div>
        <small style={{ position: 'relative', color: 'var(--muted)' }}>Match Made never applies on your behalf and never charges young people.</small>
      </aside>
      <div className="auth-main">{children}</div>
    </div>
  );
}
