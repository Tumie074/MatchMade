// ~40-line hash router (works on any static host, no server rewrites).
import { useEffect, useState } from 'react';

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

let listeners = new Set();
addEventListener('hashchange', () => { const r = parse(); listeners.forEach((l) => l(r)); window.scrollTo(0, 0); });

export function useRoute() {
  const [r, set] = useState(parse);
  useEffect(() => { listeners.add(set); return () => listeners.delete(set); }, []);
  return r;
}

export const navigate = (to, { replace } = {}) => {
  if (replace) location.replace('#' + to); else location.hash = to;
};

/** match('/opp/:id', '/opp/o1') -> { id: 'o1' } | null */
export function match(pattern, path) {
  const a = pattern.split('/'), b = path.split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function Link({ to, children, ...p }) {
  return <a href={'#' + to} {...p}>{children}</a>;
}
