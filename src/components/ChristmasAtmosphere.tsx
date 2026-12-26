import React from 'react';

interface SnowflakeSpec {
  left: string;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
}

const SNOWFLAKES: SnowflakeSpec[] = [
  { left: '4%', size: 3.5, duration: 13.5, delay: -2.1, drift: 22, opacity: 0.65 },
  { left: '9%', size: 2.5, duration: 16.2, delay: -8.4, drift: -18, opacity: 0.45 },
  { left: '14%', size: 4.5, duration: 11.8, delay: -4.6, drift: 30, opacity: 0.72 },
  { left: '19%', size: 3.0, duration: 15.0, delay: -11.2, drift: -24, opacity: 0.55 },
  { left: '25%', size: 5.0, duration: 12.6, delay: -1.3, drift: 18, opacity: 0.6 },
  { left: '30%', size: 2.5, duration: 17.4, delay: -6.8, drift: 28, opacity: 0.42 },
  { left: '35%', size: 4.0, duration: 13.9, delay: -9.5, drift: -20, opacity: 0.68 },
  { left: '41%', size: 3.0, duration: 14.7, delay: -3.2, drift: 24, opacity: 0.5 },
  { left: '46%', size: 4.5, duration: 11.4, delay: -7.1, drift: -26, opacity: 0.64 },
  { left: '52%', size: 2.5, duration: 16.8, delay: -12.0, drift: 16, opacity: 0.4 },
  { left: '57%', size: 3.5, duration: 13.1, delay: -5.4, drift: 29, opacity: 0.58 },
  { left: '63%', size: 5.0, duration: 12.2, delay: -0.9, drift: -22, opacity: 0.7 },
  { left: '68%', size: 2.5, duration: 15.9, delay: -10.3, drift: 20, opacity: 0.46 },
  { left: '74%', size: 4.0, duration: 13.6, delay: -4.0, drift: -28, opacity: 0.62 },
  { left: '79%', size: 3.0, duration: 16.5, delay: -8.8, drift: 25, opacity: 0.48 },
  { left: '84%', size: 4.5, duration: 11.9, delay: -2.7, drift: -19, opacity: 0.66 },
  { left: '90%', size: 3.0, duration: 14.4, delay: -6.2, drift: 21, opacity: 0.52 },
  { left: '95%', size: 4.0, duration: 12.9, delay: -11.5, drift: -24, opacity: 0.6 },
  { left: '12%', size: 2.0, duration: 19.0, delay: -14.2, drift: 14, opacity: 0.36 },
  { left: '28%', size: 3.0, duration: 18.2, delay: -5.8, drift: -16, opacity: 0.44 },
  { left: '48%', size: 2.5, duration: 17.6, delay: -13.1, drift: 18, opacity: 0.38 },
  { left: '66%', size: 3.5, duration: 15.4, delay: -7.9, drift: -14, opacity: 0.5 },
  { left: '82%', size: 2.0, duration: 18.8, delay: -3.6, drift: 15, opacity: 0.36 },
  { left: '92%', size: 3.0, duration: 16.0, delay: -9.1, drift: -18, opacity: 0.46 },
];

interface BulbSpec {
  x: number;
  y: number;
  color: string;
  glow: string;
  delay: number;
  duration: number;
}

const FAIRY_BULBS: BulbSpec[] = [
  { x: 60, y: 18, color: '#F6C978', glow: 'rgba(246, 201, 120, 0.72)', delay: 0, duration: 3.2 },
  { x: 180, y: 24, color: '#D94B5E', glow: 'rgba(217, 75, 94, 0.65)', delay: 0.9, duration: 3.6 },
  { x: 300, y: 16, color: '#F8F0D8', glow: 'rgba(248, 240, 216, 0.72)', delay: 1.7, duration: 2.9 },
  { x: 420, y: 23, color: '#4CA97D', glow: 'rgba(76, 169, 125, 0.62)', delay: 0.4, duration: 3.8 },
  { x: 540, y: 17, color: '#F6C978', glow: 'rgba(246, 201, 120, 0.72)', delay: 1.3, duration: 3.1 },
  { x: 660, y: 24, color: '#D94B5E', glow: 'rgba(217, 75, 94, 0.65)', delay: 2.1, duration: 3.5 },
  { x: 780, y: 16, color: '#F8F0D8', glow: 'rgba(248, 240, 216, 0.72)', delay: 0.6, duration: 3.0 },
  { x: 900, y: 23, color: '#4CA97D', glow: 'rgba(76, 169, 125, 0.62)', delay: 1.5, duration: 3.7 },
  { x: 1020, y: 17, color: '#F6C978', glow: 'rgba(246, 201, 120, 0.72)', delay: 2.4, duration: 3.3 },
  { x: 1140, y: 24, color: '#D94B5E', glow: 'rgba(217, 75, 94, 0.65)', delay: 0.2, duration: 3.4 },
  { x: 1260, y: 16, color: '#F8F0D8', glow: 'rgba(248, 240, 216, 0.72)', delay: 1.1, duration: 2.8 },
  { x: 1380, y: 22, color: '#F6C978', glow: 'rgba(246, 201, 120, 0.72)', delay: 1.9, duration: 3.6 },
];

export function ChristmasAtmosphere({ darkMode }: { darkMode: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden"
    >
      {/* Delicate top fairy-light garland */}
      <svg
        viewBox="0 0 1440 40"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-8 w-full opacity-90 sm:h-10"
      >
        <path
          d="M0,10 Q120,30 240,14 T480,14 T720,14 T960,14 T1200,14 T1440,10"
          fill="none"
          stroke={darkMode ? 'rgba(189, 209, 198, 0.26)' : 'rgba(19, 37, 29, 0.2)'}
          strokeWidth="1.25"
        />
        {FAIRY_BULBS.map((bulb) => (
          <g key={bulb.x}>
            <circle
              cx={bulb.x}
              cy={bulb.y}
              r={darkMode ? 8.5 : 6.5}
              fill={bulb.glow}
              opacity={darkMode ? 0.34 : 0.24}
              className="xmas-bulb"
              style={{
                animationDuration: `${bulb.duration}s`,
                animationDelay: `${bulb.delay}s`,
              }}
            />
            <rect
              x={bulb.x - 1.5}
              y={bulb.y - 6.5}
              width="3"
              height="3.2"
              rx="0.7"
              fill={darkMode ? '#2D493D' : '#1C3329'}
            />
            <circle
              cx={bulb.x}
              cy={bulb.y}
              r={darkMode ? 3.2 : 2.9}
              fill={bulb.color}
              className="xmas-bulb"
              style={{
                animationDuration: `${bulb.duration}s`,
                animationDelay: `${bulb.delay}s`,
              }}
            />
          </g>
        ))}
      </svg>

      {/* Soft compositor-only drifting snow */}
      {SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          className="xmas-snowflake"
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              backgroundColor: darkMode
                ? 'rgba(248, 245, 238, 0.92)'
                : 'rgba(180, 205, 198, 0.85)',
              boxShadow: darkMode
                ? '0 0 6px rgba(255, 250, 240, 0.45)'
                : '0 0 4px rgba(155, 185, 178, 0.35)',
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
              '--snow-opacity': String(darkMode ? flake.opacity : flake.opacity * 0.72),
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Minimal editorial Santa cap illustration perched lightly on Coco's avatar
 * when the Christmas Pine & Holly theme is active.
 */
export function SantaHatAccent({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 76"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.3)] ${className}`}
    >
      {/* Hat body */}
      <path
        d="M16 50 C20 22, 44 6, 70 16 C81 20, 86 30, 85 38 C76 31, 66 28, 56 30 C49 32, 47 41, 51 50 Z"
        fill="#B3263A"
      />
      <path
        d="M20 49 C24 27, 44 12, 66 19 C57 22, 43 31, 38 49 Z"
        fill="#CF3A4F"
        opacity="0.65"
      />
      {/* Shadow edge along folded tip */}
      <path
        d="M54 31 C65 28, 76 31, 84 38 C81 30, 74 22, 64 19"
        stroke="#841A29"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Fluffy pom-pom */}
      <circle cx="85" cy="40" r="8.5" fill="#FAF6EF" />
      <circle cx="82.5" cy="37.5" r="3.5" fill="#FFFFFF" opacity="0.8" />
      {/* Plush white brim */}
      <rect
        x="10"
        y="46"
        width="54"
        height="16"
        rx="8"
        fill="#FAF6EF"
        transform="rotate(-4 37 54)"
      />
      <rect
        x="13"
        y="48"
        width="48"
        height="5"
        rx="2.5"
        fill="#FFFFFF"
        opacity="0.8"
        transform="rotate(-4 37 54)"
      />
      {/* Tiny holly sprig tucked into brim */}
      <g transform="translate(18, 43) rotate(-18)">
        <path d="M0 4 C-4 -1, -8 -2, -11 2 C-8 6, -3 6, 0 4 Z" fill="#2A6143" />
        <path d="M2 3 C6 -2, 10 -1, 12 3 C9 7, 4 6, 2 3 Z" fill="#1F4D34" />
        <circle cx="1" cy="3.5" r="2.1" fill="#C83349" />
        <circle cx="4" cy="5.2" r="1.8" fill="#B3263A" />
      </g>
    </svg>
  );
}
