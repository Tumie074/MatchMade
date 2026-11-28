// Tiny inline icon set (no icon library = smaller bundle).
const I = ({ d, size = 22, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {d}
  </svg>
);
export const Home = (p) => <I {...p} d={<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>} />;
export const Key = (p) => <I {...p} d={<><circle cx="8" cy="15" r="4" /><path d="m10.8 12.2 8.7-8.7M16 7l2.5 2.5M14 9l2 2" /></>} />;
export const Folder = (p) => <I {...p} d={<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />} />;
export const Bookmark = (p) => <I {...p} d={<path d="M6 3h12v18l-6-4.5L6 21z" />} />;
export const BookmarkFill = (p) => <I {...p} fill="currentColor" d={<path d="M6 3h12v18l-6-4.5L6 21z" />} />;
export const User = (p) => <I {...p} d={<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>} />;
export const Back = (p) => <I {...p} d={<path d="M15 5 8 12l7 7" />} />;
export const Arrow = (p) => <I {...p} d={<><path d="M7 17 17 7" /><path d="M8 7h9v9" /></>} />;
export const Bell = (p) => <I {...p} d={<><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>} />;
export const Check = (p) => <I {...p} d={<path d="m5 12.5 4.5 4.5L19 7.5" />} />;
export const X = (p) => <I {...p} d={<><path d="M6 6l12 12M18 6 6 18" /></>} />;
export const Q = (p) => <I {...p} d={<><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.3M12 17h.01" /></>} />;
export const Shield = (p) => <I {...p} d={<><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2 2 4-4" /></>} />;
export const Flag = (p) => <I {...p} d={<><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>} />;
export const Cal = (p) => <I {...p} d={<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>} />;
export const Clock = (p) => <I {...p} d={<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>} />;
export const Pin = (p) => <I {...p} d={<><path d="M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>} />;
export const Doc = (p) => <I {...p} d={<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>} />;
export const Up = (p) => <I {...p} d={<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>} />;
export const Trash = (p) => <I {...p} d={<><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" /></>} />;
export const Sparkle = (p) => <I {...p} d={<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z" />} />;
export const Out = (p) => <I {...p} d={<><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v6H4V6h6" /></>} />;
export const Heart = (p) => <I {...p} d={<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.3 3.9 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.3 0 5.6 3.3 4.4 6.7C19.5 15.4 12 20 12 20z" />} />;
export const HeartFill = (p) => <I {...p} fill="currentColor" d={<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.3 3.9 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.3 0 5.6 3.3 4.4 6.7C19.5 15.4 12 20 12 20z" />} />;
export const Brief = (p) => <I {...p} d={<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2M3 12h18" /></>} />;
export const Route = (p) => <I {...p} d={<><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7" /></>} />;
export const Chat = (p) => <I {...p} d={<path d="M4 5h16v11H9l-5 4z" />} />;
export const Left = Back;
export const Right = (p) => <I {...p} d={<path d="m9 5 7 7-7 7" />} />;
export const Logout = (p) => <I {...p} d={<><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>} />;
