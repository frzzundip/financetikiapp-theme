import type { HolidayMotif, HolidayTheme } from '../lib/holidayTheme';

interface LoginAnimatedBackdropProps {
  theme: HolidayTheme;
}

const HUB_NODES = [
  { x: 108, y: 292, label: 'Medan', delay: '0s' },
  { x: 224, y: 392, label: 'Jakarta', delay: '0.5s' },
  { x: 344, y: 416, label: 'Surabaya', delay: '1.0s' },
  { x: 432, y: 428, label: 'Bali', delay: '1.5s' },
  { x: 522, y: 378, label: 'Makassar', delay: '2.0s' },
  { x: 544, y: 318, label: 'Palu', delay: '2.5s', active: true },
];

const BASE_GRADIENTS: Partial<Record<HolidayMotif, string>> = {
  newyear: 'linear-gradient(135deg, #020617 0%, #0B193D 52%, #1E293B 100%)',
  tritura: 'linear-gradient(135deg, #2D1810 0%, #5C221E 50%, #3E2723 100%)',
  darmasamudra: 'linear-gradient(135deg, #021B3A 0%, #003E7E 55%, #065A82 100%)',
  gizi: 'linear-gradient(135deg, #064E3B 0%, #0F766E 55%, #115E59 100%)',
  pers: 'linear-gradient(135deg, #09090B 0%, #18181B 58%, #3F1014 100%)',
  valentine: 'linear-gradient(135deg, #4C0519 0%, #881337 52%, #9D174D 100%)',
  pekerja: 'linear-gradient(135deg, #002366 0%, #0F3D8A 55%, #1E3A5F 100%)',
  kartini: 'linear-gradient(135deg, #3B2314 0%, #6D3B1F 55%, #8D5524 100%)',
  batik: 'linear-gradient(135deg, #2B1810 0%, #4E2A1E 52%, #1E2D4F 100%)',
  buruh: 'linear-gradient(135deg, #450A0A 0%, #7F1D1D 52%, #1F2937 100%)',
  buku: 'linear-gradient(135deg, #1F2D24 0%, #3E2723 55%, #14532D 100%)',
  kebangkitan: 'linear-gradient(135deg, #7F1D1D 0%, #002B7F 65%, #0F172A 100%)',
  lansia: 'linear-gradient(135deg, #312E81 0%, #4C1D95 52%, #1E3A8A 100%)',
  pancasila: 'linear-gradient(135deg, #450A0A 0%, #881337 48%, #78350F 100%)',
  pasarmodal: 'linear-gradient(135deg, #020E26 0%, #002B7F 52%, #064E3B 100%)',
  bidan: 'linear-gradient(135deg, #134E4A 0%, #0F766E 50%, #1E3A8A 100%)',
  keluarga: 'linear-gradient(135deg, #1E3A8A 0%, #0369A1 55%, #7C2D12 100%)',
  kejaksaan: 'linear-gradient(135deg, #052E16 0%, #14532D 55%, #3F2E10 100%)',
  veteran: 'linear-gradient(135deg, #2C1E14 0%, #4B3A26 55%, #5C1D1D 100%)',
  pramuka: 'linear-gradient(135deg, #2B1B10 0%, #5C3A21 52%, #14532D 100%)',
  pmi: 'linear-gradient(135deg, #450A0A 0%, #991B1B 55%, #1E293B 100%)',
  tani: 'linear-gradient(135deg, #052E16 0%, #166534 55%, #713F12 100%)',
  kesaktian: 'linear-gradient(135deg, #1C1917 0%, #7F1D1D 52%, #451A03 100%)',
  tni: 'linear-gradient(135deg, #1A2E05 0%, #365314 55%, #1C1917 100%)',
  dokter: 'linear-gradient(135deg, #042F2E 0%, #0F766E 55%, #002B7F 100%)',
  guru: 'linear-gradient(135deg, #0C2D48 0%, #14532D 55%, #1E293B 100%)',
  ramadhan: 'linear-gradient(135deg, #022C22 0%, #064E3B 52%, #0F172A 100%)',
  lebaran: 'linear-gradient(135deg, #022C22 0%, #065F46 52%, #0F172A 100%)',
  iduladha: 'linear-gradient(135deg, #052E16 0%, #14532D 52%, #451A03 100%)',
  islami: 'linear-gradient(135deg, #042F2E 0%, #064E3B 55%, #0F172A 100%)',
  maulid: 'linear-gradient(135deg, #022C22 0%, #065F46 50%, #1E293B 100%)',
  isramikraj: 'linear-gradient(135deg, #0B1120 0%, #172554 55%, #064E3B 100%)',
  imlek: 'linear-gradient(135deg, #450A0A 0%, #991B1B 52%, #7C2D12 100%)',
  nyepi: 'linear-gradient(135deg, #020617 0%, #0F172A 58%, #1E1B4B 100%)',
  waisak: 'linear-gradient(135deg, #3B1A00 0%, #78350F 52%, #1E1B4B 100%)',
  natal: 'linear-gradient(135deg, #052E16 0%, #14532D 48%, #7F1D1D 100%)',
  jumatagung: 'linear-gradient(135deg, #1E1B4B 0%, #31103F 55%, #0F172A 100%)',
  paskah: 'linear-gradient(135deg, #1E3A8A 0%, #4C1D95 50%, #0F766E 100%)',
  kenaikan: 'linear-gradient(135deg, #0C4A6E 0%, #0369A1 55%, #1E3A8A 100%)',
  hutri: 'linear-gradient(135deg, #7F1D1D 0%, #B91C1C 45%, #002B7F 100%)',
  hut_tiki: 'linear-gradient(135deg, #001B54 0%, #0038A8 50%, #991B1B 100%)',
  sumpahpemuda: 'linear-gradient(135deg, #7F1D1D 0%, #002B7F 58%, #0F172A 100%)',
  pahlawan: 'linear-gradient(135deg, #2C1E14 0%, #7F1D1D 52%, #1C1917 100%)',
  hariibu: 'linear-gradient(135deg, #4C0519 0%, #701A75 52%, #312E81 100%)',
};

function SparkStar({
  cx,
  cy,
  r = 5,
  fill,
  className = '',
}: {
  cx: number;
  cy: number;
  r?: number;
  fill: string;
  className?: string;
}) {
  const inner = r * 0.28;
  const d = `M${cx} ${cy - r} L${cx + inner} ${cy - inner} L${cx + r} ${cy} L${cx + inner} ${cy + inner} L${cx} ${cy + r} L${cx - inner} ${cy + inner} L${cx - r} ${cy} L${cx - inner} ${cy - inner} Z`;
  return <path d={d} fill={fill} className={className} />;
}

function FireworkRing({
  cx,
  cy,
  r,
  color,
  core,
  className,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  core: string;
  className: string;
}) {
  const angles = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <g className={className}>
      {angles.map((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const inner = idx % 2 === 0 ? r * 0.3 : r * 0.45;
        const outer = idx % 2 === 0 ? r : r * 0.72;
        return (
          <line
            key={deg}
            x1={cx + Math.cos(rad) * inner}
            y1={cy + Math.sin(rad) * inner}
            x2={cx + Math.cos(rad) * outer}
            y2={cy + Math.sin(rad) * outer}
            stroke={color}
            strokeWidth={idx % 2 === 0 ? 2.4 : 1.4}
            strokeLinecap="round"
          />
        );
      })}
      <circle cx={cx} cy={cy} r={r * 0.14} fill={core} />
    </g>
  );
}

function FanousLantern({
  x,
  height,
  body,
  trim,
  delay = '0s',
}: {
  x: number;
  height: number;
  body: string;
  trim: string;
  delay?: string;
}) {
  return (
    <g className="holiday-sway" style={{ animationDelay: delay }}>
      <line x1={x} y1={0} x2={x} y2={height} stroke={trim} strokeWidth="1.5" opacity="0.7" />
      <circle
        cx={x}
        cy={height + 24}
        r={24}
        fill={body}
        opacity="0.22"
        className="tiki-stage-lantern-glow"
        style={{ animationDelay: delay }}
      />
      <path d={`M${x - 10} ${height} L${x + 10} ${height} L${x + 6} ${height + 8} L${x - 6} ${height + 8} Z`} fill={trim} />
      <polygon
        points={`${x - 12},${height + 12} ${x + 12},${height + 12} ${x + 15},${height + 29} ${x},${height + 40} ${x - 15},${height + 29}`}
        fill={body}
        stroke={trim}
        strokeWidth="1.4"
        opacity="0.92"
      />
      <line x1={x} y1={height + 12} x2={x} y2={height + 40} stroke={trim} strokeWidth="1" opacity="0.65" />
      <circle cx={x} cy={height + 24} r={4} fill="#FFFBEB" opacity="0.85" />
      <line x1={x} y1={height + 40} x2={x} y2={height + 50} stroke={trim} strokeWidth="1.4" />
    </g>
  );
}

export function LoginAnimatedBackdrop({ theme }: LoginAnimatedBackdropProps) {
  const { motif, palette, yearLabel } = theme;
  const bg = BASE_GRADIENTS[motif] ?? 'linear-gradient(135deg, #001B54 0%, #002B7F 55%, #0B3A82 100%)';

  const isIslamic =
    motif === 'ramadhan' ||
    motif === 'lebaran' ||
    motif === 'iduladha' ||
    motif === 'islami' ||
    motif === 'maulid' ||
    motif === 'isramikraj';

  const isBatik = motif === 'batik' || motif === 'kartini';
  const isHealth = motif === 'dokter' || motif === 'bidan' || motif === 'pmi';
  const isEdu = motif === 'guru' || motif === 'buku';
  const isNational =
    motif === 'hutri' || motif === 'pancasila' || motif === 'kebangkitan' || motif === 'kesaktian' || motif === 'sumpahpemuda';

  const particleColorA = palette.primary || '#FACC15';
  const particleColorB = palette.secondary || '#38BDF8';
  const particleColorC = palette.light || '#FFFFFF';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ background: bg }}
      aria-hidden="true"
    >
      {/* Ambient pulsing color aurora */}
      <div
        className="tiki-aurora-drift absolute -top-24 -left-24 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-35"
        style={{ background: particleColorA }}
      />
      <div
        className="tiki-aurora-drift-delay absolute -bottom-24 right-8 w-[30rem] h-[30rem] rounded-full blur-3xl opacity-28"
        style={{ background: particleColorB }}
      />

      {/* Main 15-second animated scenic SVG canvas */}
      <svg
        viewBox="0 0 800 620"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <pattern id="tikiKawungPattern" x="0" y="0" width="44" height="44" patternUnits="userSpaceOnUse">
            <circle cx="22" cy="11" r="9" fill="none" stroke={particleColorA} strokeWidth="1" opacity="0.28" />
            <circle cx="22" cy="33" r="9" fill="none" stroke={particleColorA} strokeWidth="1" opacity="0.28" />
            <circle cx="11" cy="22" r="9" fill="none" stroke={particleColorA} strokeWidth="1" opacity="0.28" />
            <circle cx="33" cy="22" r="9" fill="none" stroke={particleColorA} strokeWidth="1" opacity="0.28" />
            <circle cx="22" cy="22" r="2.2" fill={particleColorA} opacity="0.35" />
          </pattern>

          <pattern id="tikiEditorialGrid" x="0" y="0" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#FFFFFF" strokeWidth="0.6" opacity="0.1" />
          </pattern>

          <linearGradient id="tikiEcgFade" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0" />
            <stop offset="50%" stopColor="#5EEAD4" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle editorial / batik / vintage base texture */}
        {isBatik && (
          <rect x="0" y="0" width="800" height="620" fill="url(#tikiKawungPattern)" opacity="0.65" />
        )}
        {(motif === 'pers' || motif === 'pasarmodal' || motif === 'pekerja') && (
          <rect x="0" y="0" width="800" height="620" fill="url(#tikiEditorialGrid)" opacity="0.8" />
        )}

        {/* Motif-specific theatrical centerpiece layers */}
        {motif === 'newyear' && (
          <g>
            <FireworkRing cx={560} cy={135} r={68} color="#FACC15" core="#FEF9C3" className="tiki-stage-firework" />
            <FireworkRing cx={690} cy={220} r={52} color="#38BDF8" core="#FFFFFF" className="tiki-stage-firework-delay" />
            <FireworkRing cx={410} cy={115} r={44} color="#F472B6" core="#FDF2F8" className="tiki-stage-firework-late" />
            {[110, 220, 320, 490, 620, 740].map((x, i) => (
              <SparkStar key={x} cx={x} cy={60 + (i % 3) * 48} r={5 + (i % 2) * 3} fill="#FDE047" className="holiday-twinkle" />
            ))}
          </g>
        )}

        {motif === 'hut_tiki' && (
          <g>
            <g className="tiki-stage-rays" style={{ transformOrigin: '600px 210px' }}>
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                <polygon
                  key={deg}
                  points="600,210 582,-60 618,-60"
                  fill={deg % 60 === 0 ? '#FACC15' : '#38BDF8'}
                  opacity="0.14"
                  transform={`rotate(${deg} 600 210)`}
                />
              ))}
            </g>
            <FireworkRing cx={600} cy={155} r={64} color="#FACC15" core="#FFFFFF" className="tiki-stage-firework" />
            <FireworkRing cx={455} cy={135} r={44} color="#EF4444" core="#FEE2E2" className="tiki-stage-firework-delay" />
            <FireworkRing cx={720} cy={235} r={40} color="#38BDF8" core="#E0F2FE" className="tiki-stage-firework-late" />
            <g className="tiki-stage-pulse-beat" style={{ transformOrigin: '600px 180px' }}>
              <text
                x="600"
                y="188"
                textAnchor="middle"
                fill="#FFFFFF"
                opacity="0.22"
                fontSize="82"
                fontWeight="900"
                letterSpacing="4"
                fontFamily="Righteous, sans-serif"
              >
                TIKI
              </text>
            </g>
          </g>
        )}

        {isIslamic && (
          <g>
            {/* Crescent moon & star */}
            <g className="holiday-float">
              <path
                d="M545 86 A54 54 0 1 0 568 186 A40 40 0 1 1 545 86 Z"
                fill="#FCD34D"
                opacity="0.88"
              />
              <SparkStar cx={578} cy={118} r={9} fill="#FEF3C7" className="holiday-twinkle-fast" />
            </g>
            {/* Hanging fanous lanterns */}
            <FanousLantern x={450} height={24} body={particleColorA} trim="#FEF3C7" delay="0s" />
            <FanousLantern x={650} height={46} body={particleColorB} trim="#FCD34D" delay="0.9s" />
            <FanousLantern x={735} height={18} body={particleColorA} trim="#FEF3C7" delay="1.7s" />
            {/* Minimal mosque dome silhouette */}
            <path
              d="M0 620 L0 540 L70 540 L70 492 Q125 420 180 492 L180 540 L260 540 Q330 480 400 540 L495 540 L495 510 L515 470 L535 510 L535 540 L800 540 L800 620 Z"
              fill="#02140E"
              opacity="0.45"
            />
          </g>
        )}

        {motif === 'imlek' && (
          <g>
            <FanousLantern x={470} height={26} body="#DC2626" trim="#FACC15" delay="0s" />
            <FanousLantern x={600} height={58} body="#EF4444" trim="#FACC15" delay="0.8s" />
            <FanousLantern x={720} height={22} body="#DC2626" trim="#FACC15" delay="1.6s" />
            <FireworkRing cx={525} cy={175} r={54} color="#FACC15" core="#FEF9C3" className="tiki-stage-firework" />
            <FireworkRing cx={675} cy={220} r={42} color="#F59E0B" core="#FFFFFF" className="tiki-stage-firework-delay" />
          </g>
        )}

        {motif === 'nyepi' && (
          <g>
            {/* Tranquil starry sky */}
            {[
              [80, 90], [160, 140], [260, 70], [340, 160], [420, 95], [510, 130], [600, 60],
              [680, 110], [740, 175], [220, 210], [470, 220], [650, 200], [130, 240],
            ].map(([x, y], idx) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={idx % 3 === 0 ? 2.6 : 1.5}
                fill="#F8FAFC"
                className={idx % 2 === 0 ? 'holiday-twinkle-slow' : 'holiday-twinkle'}
                opacity="0.8"
              />
            ))}
            {/* Pura Bali tiered pagoda silhouette */}
            <path
              d="M520 620 L520 535 L540 535 L540 495 L524 495 L558 468 L546 468 L572 444 L560 444 L584 420 L574 420 L592 396 L610 420 L600 420 L624 444 L612 444 L638 468 L626 468 L660 495 L644 495 L644 535 L664 535 L664 620 Z"
              fill="#020617"
              opacity="0.62"
            />
          </g>
        )}

        {motif === 'natal' && (
          <g>
            {/* Minimal layered pine trees silhouette */}
            <path d="M580 560 L630 430 L680 560 Z M592 490 L630 390 L668 490 Z M606 430 L630 360 L654 430 Z" fill="#064E3B" opacity="0.58" />
            <SparkStar cx={630} cy={352} r={12} fill="#FACC15" className="holiday-twinkle" />
            <path d="M680 570 L720 470 L760 570 Z M690 515 L720 435 L750 515 Z" fill="#022C22" opacity="0.5" />
            {[
              [420, 120], [500, 80], [600, 150], [700, 100], [340, 180], [750, 210],
            ].map(([x, y], i) => (
              <SparkStar key={`${x}-${y}`} cx={x} cy={y} r={5 + (i % 2) * 3} fill="#FEF9C3" className="holiday-twinkle-slow" />
            ))}
          </g>
        )}

        {(motif === 'darmasamudra' || motif === 'jul_maritime') && (
          <g>
            {/* Layered ocean waves */}
            <path
              className="tiki-stage-wave"
              d="M-60 495 Q60 465 180 495 T420 495 T660 495 T900 495 L900 630 L-60 630 Z"
              fill="#0EA5E9"
              opacity="0.22"
            />
            <path
              className="tiki-stage-wave-slow"
              d="M-60 525 Q80 500 220 525 T500 525 T780 525 T1020 525 L1020 630 L-60 630 Z"
              fill="#0284C7"
              opacity="0.3"
            />
            {/* Ship silhouette */}
            <g className="holiday-float" transform="translate(500, 442)">
              <path d="M0 44 L22 44 L36 18 L112 18 L124 44 L156 44 L142 62 L18 62 Z" fill="#E0F2FE" opacity="0.25" />
              <rect x="64" y="0" width="12" height="18" fill="#E0F2FE" opacity="0.28" />
              <rect x="82" y="8" width="22" height="10" fill="#E0F2FE" opacity="0.24" />
            </g>
          </g>
        )}

        {motif === 'valentine' && (
          <g>
            {[
              { x: 520, y: 140, s: 1.4 },
              { x: 650, y: 210, s: 1.0 },
              { x: 430, y: 215, s: 0.75 },
              { x: 710, y: 120, s: 0.85 },
            ].map((h, i) => (
              <path
                key={i}
                transform={`translate(${h.x}, ${h.y}) scale(${h.s})`}
                d="M0 12 C0 -4 -22 -4 -22 12 C-22 26 0 38 0 42 C0 38 22 26 22 12 C22 -4 0 -4 0 12 Z"
                fill="#FB7185"
                opacity="0.24"
                className="holiday-float"
                style={{ animationDelay: `${i * 0.7}s` }}
              />
            ))}
          </g>
        )}

        {(motif === 'paskah' || motif === 'kenaikan' || motif === 'jumatagung' || motif === 'waisak') && (
          <g>
            <g className="tiki-stage-rays" style={{ transformOrigin: '610px 160px' }}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <polygon
                  key={deg}
                  points="610,160 584,-100 636,-100"
                  fill={particleColorC}
                  opacity="0.12"
                  transform={`rotate(${deg} 610 160)`}
                />
              ))}
            </g>
            {motif === 'jumatagung' && (
              <g opacity="0.25">
                <rect x="602" y="110" width="16" height="120" rx="2" fill="#FFFFFF" />
                <rect x="562" y="148" width="96" height="16" rx="2" fill="#FFFFFF" />
              </g>
            )}
          </g>
        )}

        {isNational && (
          <g>
            {/* Dynamic red & white diagonal ribbons */}
            <path d="M360 -20 L840 240 L840 165 L495 -20 Z" fill="#EF4444" opacity="0.25" />
            <path d="M320 -20 L840 270 L840 246 L365 -20 Z" fill="#FFFFFF" opacity="0.22" />
            <path d="M40 560 Q280 510 540 560 T840 540 L840 620 L40 620 Z" fill="#DC2626" opacity="0.18" />
            {/* Bunting flags along top right */}
            <path d="M320 18 Q560 95 810 16" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.55" />
            {[360, 430, 500, 570, 640, 710].map((x, idx) => (
              <polygon
                key={x}
                points={`${x},${34 + (idx % 2) * 8} ${x + 42},${40 + (idx % 2) * 5} ${x + 19},${82 + (idx % 2) * 6}`}
                fill={idx % 2 === 0 ? '#FFFFFF' : '#DC2626'}
                opacity="0.72"
              />
            ))}
          </g>
        )}

        {motif === 'pasarmodal' && (
          <g opacity="0.35">
            <polyline
              points="360,260 430,220 490,238 555,172 615,190 680,124 755,95"
              fill="none"
              stroke="#10B981"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {[380, 430, 480, 530, 580, 630, 680, 730].map((x, i) => {
              const h = 40 + (i % 4) * 28;
              return <rect key={x} x={x} y={295 - h} width="16" height={h} rx="3" fill={i % 2 === 0 ? '#10B981' : '#38BDF8'} opacity="0.5" />;
            })}
          </g>
        )}

        {isHealth && (
          <g>
            {/* Animated ECG heartbeat line */}
            <path
              d="M0 190 L280 190 L315 190 L335 120 L365 245 L395 155 L420 190 L800 190"
              fill="none"
              stroke="#5EEAD4"
              strokeWidth="3"
              opacity="0.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="0" y="100" width="220" height="170" fill="url(#tikiEcgFade)" className="tiki-stage-ecg" opacity="0.22" />
            <g transform="translate(650, 110)" opacity="0.22">
              <rect x="28" y="0" width="24" height="80" rx="5" fill="#FFFFFF" />
              <rect x="0" y="28" width="80" height="24" rx="5" fill="#FFFFFF" />
            </g>
          </g>
        )}

        {isEdu && (
          <g opacity="0.24">
            {/* Subtle stacked books / notebook line art */}
            <rect x="520" y="185" width="160" height="24" rx="4" fill="#FACC15" />
            <rect x="545" y="158" width="140" height="24" rx="4" fill="#FFFFFF" />
            <rect x="530" y="131" width="150" height="24" rx="4" fill="#38BDF8" />
          </g>
        )}

        {(motif === 'tritura' || motif === 'veteran' || motif === 'pahlawan') && (
          <g opacity="0.16">
            <g className="tiki-stage-rays" style={{ transformOrigin: '600px 260px' }}>
              {[0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340].map((deg) => (
                <polygon
                  key={deg}
                  points="600,260 588,-120 612,-120"
                  fill="#FDE68A"
                  transform={`rotate(${deg} 600 260)`}
                />
              ))}
            </g>
          </g>
        )}

        {(motif === 'tani' || motif === 'gizi' || motif === 'pramuka') && (
          <g opacity="0.25">
            <path d="M520 560 Q640 430 780 560" fill="none" stroke="#86EFAC" strokeWidth="2.5" />
            <circle cx="660" cy="140" r="46" fill="#FACC15" opacity="0.35" className="tiki-stage-pulse-beat" />
          </g>
        )}

        {/* Watermark Year / Brand Tag */}
        <text
          x="745"
          y="152"
          textAnchor="end"
          fill={particleColorA}
          opacity="0.11"
          fontSize="126"
          fontWeight="900"
          letterSpacing="-4"
          fontFamily="Cinzel, Georgia, serif"
        >
          {yearLabel}
        </text>

        {/* National TIKI Nusantara Logistics Arc & City Hub Pins */}
        <g opacity="0.88">
          {/* Dotted flight arc connecting western & eastern Indonesia to Kota Palu */}
          <path
            d="M108 292 Q290 120 544 318"
            fill="none"
            stroke={particleColorA}
            strokeWidth="2"
            strokeDasharray="6 8"
            opacity="0.5"
          />
          {/* Dotted ground/maritime spine connecting hubs */}
          <path
            d="M108 292 Q156 368 224 392 T344 416 T432 428 T522 378 L544 318"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeDasharray="4 6"
            opacity="0.38"
          />

          {HUB_NODES.map((node) => (
            <g key={node.label}>
              <circle
                cx={node.x}
                cy={node.y}
                r={node.active ? 13 : 8}
                fill={node.active ? '#FACC15' : '#38BDF8'}
                opacity="0.28"
                className="tiki-stage-route-glow"
                style={{ animationDelay: node.delay }}
              />
              <circle
                cx={node.x}
                cy={node.y}
                r={node.active ? 4.8 : 3.2}
                fill={node.active ? '#FACC15' : '#FFFFFF'}
              />
              <text
                x={node.x + (node.active ? 12 : 0)}
                y={node.active ? node.y + 4 : node.y + 18}
                textAnchor={node.active ? 'start' : 'middle'}
                fill="#FFFFFF"
                opacity="0.55"
                fontSize={node.active ? '11' : '9.5'}
                fontWeight={node.active ? '800' : '600'}
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {node.label}
              </text>
            </g>
          ))}
        </g>
      </svg>

      {/* Lightweight ambient falling particles (snow / confetti / petals) */}
      {(motif === 'natal' || motif === 'dec_yearend') &&
        Array.from({ length: 14 }).map((_, i) => (
          <span
            key={`snow-${i}`}
            className="tiki-stage-snow absolute rounded-full bg-white/80"
            style={{
              left: `${(i * 7.4 + 4) % 96}%`,
              top: '-12px',
              width: `${4 + (i % 3) * 2}px`,
              height: `${4 + (i % 3) * 2}px`,
              animationDelay: `${-(i * 0.55)}s`,
              animationDuration: `${6.5 + (i % 4)}s`,
            }}
          />
        ))}

      {(motif === 'hut_tiki' || motif === 'hutri' || motif === 'newyear' || motif === 'imlek') &&
        Array.from({ length: 12 }).map((_, i) => (
          <span
            key={`conf-${i}`}
            className="tiki-stage-confetti absolute rounded-xs"
            style={{
              left: `${(i * 8.1 + 5) % 94}%`,
              top: '-16px',
              width: `${6 + (i % 2) * 3}px`,
              height: `${3 + (i % 2) * 2}px`,
              background: i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? '#EF4444' : '#FFFFFF',
              opacity: 0.78,
              animationDelay: `${-(i * 0.65)}s`,
              animationDuration: `${6 + (i % 3) * 1.5}s`,
            }}
          />
        ))}

      {(motif === 'valentine' || motif === 'hariibu' || motif === 'kartini' || motif === 'batik') &&
        Array.from({ length: 10 }).map((_, i) => (
          <span
            key={`petal-${i}`}
            className="tiki-stage-petal absolute rounded-full"
            style={{
              left: `${(i * 9.5 + 6) % 92}%`,
              top: '-14px',
              width: '8px',
              height: '5px',
              background: motif === 'valentine' ? '#FDA4AF' : '#FCD34D',
              opacity: 0.55,
              animationDelay: `${-(i * 0.8)}s`,
            }}
          />
        ))}

      {/* 15-second TIKI Fleet Choreography: Air Cargo -> Highway Truck -> Last-Mile Scooter */}
      <div className="tiki-stage-plane absolute top-[18%] left-0 z-[2]">
        <img
          src="/assets/mascot/mas_tiki_20.png"
          alt=""
          referrerPolicy="no-referrer"
          className="h-16 w-auto object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]"
        />
      </div>

      {/* Highway dashed rail above bottom footer strip */}
      <div
        className="absolute inset-x-0 bottom-[78px] h-px border-b border-dashed opacity-25"
        style={{ borderColor: particleColorC }}
      />
      <div className="tiki-stage-truck absolute bottom-[80px] left-0 z-[2]">
        <img
          src="/assets/mascot/mas_tiki_21.png"
          alt=""
          referrerPolicy="no-referrer"
          className="h-12 w-auto object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)]"
        />
      </div>
      <div className="tiki-stage-scooter absolute bottom-[80px] left-0 z-[2]">
        <img
          src="/assets/mascot/mas_tiki_19.png"
          alt=""
          referrerPolicy="no-referrer"
          className="h-11 w-auto object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)]"
        />
      </div>

      {/* WCAG AA legibility scrim so white hero typography is ALWAYS razor-sharp */}
      <div
        className="absolute inset-0 z-[3]"
        style={{
          background:
            'linear-gradient(100deg, rgba(2,12,38,0.82) 0%, rgba(2,12,38,0.52) 55%, rgba(2,12,38,0.34) 100%)',
        }}
      />

      {/* Subtle 15-second loop hairline indicator along the bottom edge */}
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/12 z-[4] overflow-hidden">
        <div
          className="tiki-stage-progress h-full w-full"
          style={{
            background: `linear-gradient(90deg, ${particleColorA}, ${particleColorB}, #FFFFFF)`,
          }}
        />
      </div>
    </div>
  );
}
