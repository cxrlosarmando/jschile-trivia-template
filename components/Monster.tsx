function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let t = seed;
  return function random() {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const BODIES = [
  "M50 6C74 6 92 26 92 50C92 76 72 94 48 94C24 94 8 74 8 50C8 26 26 6 50 6Z",
  "M50 4C78 2 96 22 94 46C92 74 74 96 46 94C18 92 2 70 6 44C10 20 26 6 50 4Z",
  "M18 50C14 24 32 6 54 8C76 10 92 30 90 52C88 76 68 92 46 90C24 88 22 72 18 50Z",
  "M10 42C16 18 38 4 58 10C80 16 94 36 88 58C82 80 60 94 40 88C18 82 4 64 10 42Z",
];

const PALETTE = ["#f7df1e", "#ff6b6b", "#4ecdc4", "#a78bfa", "#fb923c", "#34d399", "#60a5fa", "#f472b6"];

/** Avatar tipo "monito" generado de forma determinística a partir de un seed
 * (normalmente el id del jugador), para que cada persona tenga uno distinto
 * y estable durante toda la partida, sin necesidad de guardarlo en la base. */
export function Monster({ seed, size = 40 }: { seed: string; size?: number }) {
  const rand = mulberry32(hashSeed(seed || "anon"));
  const body = BODIES[Math.floor(rand() * BODIES.length)];
  const color = PALETTE[Math.floor(rand() * PALETTE.length)];
  const eyeCount = 1 + Math.floor(rand() * 3);
  const hasAntenna = rand() > 0.5;
  const hasSpots = rand() > 0.5;
  const mouthType = Math.floor(rand() * 3);

  const eyes = [];
  for (let i = 0; i < eyeCount; i++) {
    const spread = eyeCount === 1 ? 0 : (i - (eyeCount - 1) / 2) * 18;
    const ex = 50 + spread;
    const ey = 42 + (rand() - 0.5) * 6;
    const r = 7 + rand() * 3;
    eyes.push(
      <g key={i}>
        <circle cx={ex} cy={ey} r={r} fill="#fff" />
        <circle cx={ex + (rand() - 0.5) * 2} cy={ey + (rand() - 0.5) * 2} r={r * 0.45} fill="#1a1a1a" />
      </g>
    );
  }

  const spots = [];
  if (hasSpots) {
    const n = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      spots.push(<circle key={i} cx={20 + rand() * 60} cy={58 + rand() * 26} r={2 + rand() * 3} fill="#00000022" />);
    }
  }

  let mouth;
  if (mouthType === 0) {
    mouth = <path d="M38 64 Q50 74 62 64" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />;
  } else if (mouthType === 1) {
    mouth = <rect x="40" y="62" width="20" height="8" rx="2" fill="#1a1a1a" />;
  } else {
    mouth = <ellipse cx="50" cy="68" rx="8" ry="6" fill="#1a1a1a" />;
  }

  return (
    <svg viewBox="-10 -16 120 126" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
      {hasAntenna && (
        <>
          <line x1="50" y1="8" x2="50" y2="-6" stroke={color} strokeWidth="3" />
          <circle cx="50" cy="-8" r="4" fill={color} />
        </>
      )}
      <path d={body} fill={color} />
      {spots}
      {eyes}
      {mouth}
    </svg>
  );
}
