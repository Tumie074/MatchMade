// Geometric "doors" artwork drawn in SVG: a few hundred bytes instead of a photo.
// Palette: navy, sky blues, cream.

const C = { brand: '#0e1f44', plum: '#3d6fa8', forest: '#1d3e73', mint: '#bcdcf4', cream: '#f3f8fc', ink: '#0c1730' };

// Arched doorway, optionally open (a figure walks through).
function Door({ x, y, w, h, fill, open, inner = C.cream }) {
  const r = w / 2;
  const path = `M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${w} 0V${y + h}z`;
  return (
    <g>
      <path d={path} fill={fill} />
      {open && (
        <>
          <path d={`M${x + w * 0.18} ${y + h}V${y + r + 2}a${r * 0.82} ${r * 0.82} 0 0 1 ${w * 0.64} 0V${y + h}z`} fill={inner} />
          <Figure x={x + w / 2} y={y + h} s={w / 70} color={C.ink} />
        </>
      )}
      {!open && <circle cx={x + w * 0.72} cy={y + h * 0.62} r={w * 0.04} fill={C.cream} />}
    </g>
  );
}

function Figure({ x, y, s = 1, color }) {
  // Simple striding person, like the agency illustration style.
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={color}>
      <circle cx="0" cy="-62" r="7" />
      <path d="M-7-52h14l4 26H-11z" />
      <path d="M-9-27h7l-5 27h-8zM2-27h7l7 27h-8z" />
      <path d="M7-50l16-10 3 4-17 12zM-7-50l-13 12 3 4 14-10z" />
    </g>
  );
}

export function HeroDoors() {
  return (
    <svg viewBox="0 0 360 250" width="100%" role="img" aria-label="Several closed doors and one open door with a person walking through">
      <rect x="0" y="0" width="360" height="250" rx="28" fill={C.brand} />
      <path d="M0 250V140a110 110 0 0 1 110 110z" fill={C.plum} opacity=".55" />
      <circle cx="320" cy="34" r="56" fill={C.mint} opacity=".35" />
      <path d="M250 0h110v40a70 70 0 0 1-110-40z" fill={C.forest} opacity=".45" />
      <Door x={26} y={92} w={62} h={128} fill={C.forest} />
      <Door x={104} y={70} w={70} h={150} fill={C.mint} open />
      <Door x={190} y={92} w={62} h={128} fill={C.plum} />
      <Door x={268} y={110} w={56} h={110} fill={C.forest} />
      <rect x="14" y="220" width="332" height="6" rx="3" fill={C.cream} opacity=".85" />
      <g fill={C.cream}>
        <circle cx="300" cy="72" r="3" /><circle cx="314" cy="72" r="3" /><circle cx="328" cy="72" r="3" />
      </g>
    </svg>
  );
}

export function GeoCorner({ size = 120, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={style}>
      <path d="M0 0h60a60 60 0 0 1-60 60z" fill={C.mint} />
      <path d="M60 0h60v60A60 60 0 0 1 60 0z" fill={C.plum} />
      <path d="M0 60a60 60 0 0 1 60 60H0z" fill={C.forest} />
      <circle cx="90" cy="90" r="30" fill={C.cream} opacity=".9" />
    </svg>
  );
}

export function LogoMark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill={C.brand} />
      <path d="M16 50V24a16 16 0 0 1 32 0v26z" fill={C.mint} />
      <path d="M24 50V28a8 8 0 0 1 16 0v22z" fill={C.forest} />
    </svg>
  );
}

const ORG_COLORS = [[C.forest, C.mint], [C.plum, '#e6f1fb'], [C.brand, '#fff'], ['#e6f1fb', C.brand], [C.mint, C.forest], ['#ffe9c7', '#8a4b00']];
export function OrgLogo({ name, onBrand }) {
  const initials = name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = onBrand ? ['rgba(255,255,255,.18)', '#fff'] : ORG_COLORS[h % ORG_COLORS.length];
  return <span className="logo" style={{ background: bg, color: fg }} aria-hidden="true">{initials}</span>;
}

/** Unlock door map: certificate -> skill -> the doors it opens (numbered to match the list below). */
function twoLines(t, n = 13) {
  const words = t.split(' ');
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > n && cur) lines.push(w); else lines[lines.length - 1] = (cur + ' ' + w).trim();
  }
  if (lines.length > 2) { lines.length = 2; lines[1] = lines[1].slice(0, n - 1) + '…'; }
  return lines;
}
export function DoorMap({ cert, skills, opens }) {
  const rowH = 52;
  const h = Math.max(140, 24 + opens.length * rowH);
  const midY = h / 2;
  const doorX = 236;
  const lines = twoLines(cert);
  return (
    <svg viewBox={`0 0 300 ${h}`} width="100%" className="doormap" role="img" aria-label={`${cert} teaches ${skills.join(', ')} and opens ${opens.length} opportunities: ${opens.map((o) => o.title).join(', ')}`}>
      {opens.map((o, i) => {
        const y = 12 + i * rowH + rowH / 2 + 6;
        return <path key={o.id} d={`M172 ${midY}C206 ${midY} 206 ${y} ${doorX - 4} ${y}`} stroke={C.brand} strokeWidth="2" fill="none" strokeDasharray="4 4" />;
      })}
      <path d={`M100 ${midY}H128`} stroke={C.brand} strokeWidth="2" />
      <rect x="2" y={midY - 34} width="98" height="68" rx="14" fill={C.forest} />
      <text x="51" y={midY - 14} textAnchor="middle" fill={C.mint} fontSize="9" fontWeight="800" letterSpacing="1">CERTIFICATE</text>
      {lines.map((l, i) => <text key={i} x="51" y={midY + 4 + i * 14} textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700">{l}</text>)}
      <circle cx="150" cy={midY} r="22" fill={C.mint} />
      <text x="150" y={midY + 3.5} textAnchor="middle" fill={C.forest} fontSize="9.5" fontWeight="800">SKILL</text>
      {twoLines(skills[0], 16).map((l, i) => <text key={i} x="150" y={midY + 36 + i * 12} textAnchor="middle" fill={C.ink} fontSize="10">{l}</text>)}
      {opens.map((o, i) => {
        const y = 12 + i * rowH;
        return (
          <g key={o.id}>
            <path d={`M${doorX} ${y + 46}V${y + 18}a16 16 0 0 1 32 0V${y + 46}z`} fill={C.brand} />
            <path d={`M${doorX + 7} ${y + 46}V${y + 20}a9 9 0 0 1 18 0V${y + 46}z`} fill={C.cream} />
            <text x={doorX + 16} y={y + 40} textAnchor="middle" fill={C.brand} fontSize="12" fontWeight="800">{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}
