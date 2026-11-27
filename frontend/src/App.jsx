import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';
import { api } from './api/index.js';
import { match, navigate, useRoute } from './router.jsx';
import { BottomNav, DemoBanner, Loading, OfflineBanner, Toaster } from './components/UI.jsx';
import Landing from './screens/Landing.jsx';
import AuthShell from './components/AuthShell.jsx';
import Auth from './screens/Auth.jsx';
import Consent from './screens/Consent.jsx';
import Profile from './screens/Profile.jsx';
import Home from './screens/Home.jsx';
import Detail from './screens/Detail.jsx';

// Less-used screens are code-split so the first load stays small (NFR-01).
const Documents = lazy(() => import('./screens/Documents.jsx'));
const Path = lazy(() => import('./screens/Path.jsx'));
const Calendar = lazy(() => import('./screens/Calendar.jsx'));
const Applications = lazy(() => import('./screens/Applications.jsx'));
const Recruiter = lazy(() => import('./screens/Recruiter.jsx'));
const Settings = lazy(() => import('./screens/Settings.jsx'));
const Admin = lazy(() => import('./screens/Admin.jsx'));

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export default function App() {
  const route = useRoute();
  const [boot, setBoot] = useState(true);
  const [user, setUser] = useState(null);
  const [consented, setConsented] = useState(false);
  const [profile, setProfile] = useState(null);

  async function refreshSession() {
    const s = await api.session().catch(() => null);
    setUser(s?.user || null);
    if (s?.user) {
      const [c, p] = await Promise.all([api.getConsent().catch(() => []), api.getProfile().catch(() => null)]);
      setConsented(c.some((x) => x.consent_type === 'popia'));
      setProfile(p);
      return { user: s.user, consented: c.some((x) => x.consent_type === 'popia'), profile: p };
    }
    setConsented(false); setProfile(null);
    return { user: null };
  }

  useEffect(() => { refreshSession().finally(() => setBoot(false)); }, []);

  // Route guards: sign in -> consent -> profile -> app (admins go to the review queue).
  const { path } = route;
  const publicPaths = ['/', '/signup', '/login'];
  // Where must this user be? null = current path is fine.
  function target() {
    if (!user) return publicPaths.includes(path) ? null : '/';
    if (user.role === 'admin') return path === '/admin' ? null : '/admin';
    if (user.role === 'recruiter') return path === '/recruiter' ? null : '/recruiter';
    if (!consented) return path === '/consent' ? null : '/consent';
    if (!profile) return path === '/profile' ? null : '/profile';
    if (publicPaths.includes(path) || path === '/consent') return '/home';
    return null;
  }
  const redirect = boot ? null : target();
  useEffect(() => { if (redirect) navigate(redirect, { replace: true }); }, [redirect]);

  useEffect(() => {
    document.getElementById('root')?.classList.toggle('wide', path === '/admin' || path === '/recruiter');
    document.getElementById('root')?.classList.toggle('landing', path === '/');
    document.getElementById('root')?.classList.toggle('auth', ['/signup', '/login', '/consent', '/profile'].includes(path));
  }, [path]);

  if (boot || redirect) return <Loading />;

  const ctx = { user, profile, setProfile, consented, setConsented, refreshSession };
  let screen = null, nav = false;
  let p;
  if (path === '/') screen = <Landing />;
  else if (path === '/signup' || path === '/login') screen = <Auth mode={path.slice(1)} />;
  else if (path === '/consent') screen = <Consent />;
  else if (path === '/profile') screen = <Profile />;
  else if (path === '/home') { screen = <Home />; nav = true; }
  else if (path === '/saved') { screen = <Home savedOnly />; nav = true; }
  else if ((p = match('/opp/:id', path))) screen = <Detail id={p.id} />;
  else if (path === '/documents') { screen = <Documents />; nav = true; }
  else if (path === '/path' || path === '/unlock') { screen = <Path />; nav = true; }
  else if (path === '/calendar') { screen = <Calendar />; nav = true; }
  else if (path === '/applied') { screen = <Applications />; nav = true; }
  else if (path === '/recruiter') screen = <Recruiter />;
  else if (path === '/settings') { screen = <Settings />; nav = true; }
  else if (path === '/admin') screen = <Admin />;
  else screen = <div className="page empty">Page not found. <a href="#/home">Go home</a></div>;

  return (
    <Ctx.Provider value={ctx}>
      {path !== '/' && <DemoBanner />}
      <OfflineBanner />
      <main id="main" className={nav && user?.role === 'youth' ? 'with-nav' : ''}>
        <Suspense fallback={<Loading />}>{['/signup', '/login', '/consent', '/profile'].includes(path) ? <AuthShell path={path === '/profile' && profile ? '/profile-edit' : path}>{screen}</AuthShell> : screen}</Suspense>
      </main>
      {nav && user?.role === 'youth' && <BottomNav />}
      <Toaster />
    </Ctx.Provider>
  );
}
