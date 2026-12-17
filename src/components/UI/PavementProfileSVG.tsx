import React, { useId, useMemo } from 'react';
import type { ProfilometryMetrics } from '../../utils/profilometryMath';

interface PavementProfileSVGProps {
  riClass: number;
  severityColor: string;
  zSamples: number[] | null;
  metrics: ProfilometryMetrics | null;
}

const WIDTH = 320;
const HEIGHT = 104;
const BASE_Y = 38;
const PAD_X = 14;

export const PavementProfileSVG: React.FC<PavementProfileSVGProps> = ({
  riClass,
  severityColor,
  zSamples,
  metrics,
}) => {
  const gradId = useId();

  const { surfacePath, fillPath, peakPoint, crackPaths } = useMemo(() => {
    const plotW = WIDTH - PAD_X * 2;
    const points: Array<{ x: number; y: number }> = [];
    let peakIdx = 25;

    if (zSamples && zSamples.length > 4) {
      const n = zSamples.length;
      const mean = zSamples.reduce((acc, v) => acc + v, 0) / n;
      const centered = zSamples.map((v) => v - mean);

      // 3-point moving average smooths micro-jitter into a readable pavement contour
      const smoothed = centered.map((v, i) => {
        const prev = centered[Math.max(0, i - 1)];
        const next = centered[Math.min(n - 1, i + 1)];
        return (prev + v * 2 + next) / 4;
      });

      const scaleDenom = Math.max(
        6,
        ...smoothed.map((v) => Math.abs(v))
      );

      // Amplify visual cavity depth slightly by severity tier while preserving real waveform shape
      const maxDepression = riClass === 3 ? 34 : riClass === 2 ? 25 : riClass === 1 ? 15 : 6;
      peakIdx = metrics?.peakIndex ?? Math.floor(n / 2);

      for (let i = 0; i < n; i++) {
        const x = PAD_X + (i / (n - 1)) * plotW;
        // Map impact energy downward into asphalt cavity + subtle upward rebound lip
        const norm = smoothed[i] / scaleDenom;
        const cavityBias = Math.abs(norm) * maxDepression * 0.55;
        const signedWave = -norm * maxDepression * 0.45;
        const y = Math.max(24, Math.min(HEIGHT - 18, BASE_Y + cavityBias + signedWave));
        points.push({ x, y });
      }
    } else {
      // Deterministic severity-tier contour for legacy rows lacking raw_sensor_snapshot
      const n = 40;
      const depth = riClass === 3 ? 30 : riClass === 2 ? 19 : riClass === 1 ? 10 : 2;
      peakIdx = 20;

      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const x = PAD_X + t * plotW;
        const dist = (t - 0.5) / 0.16;
        const crater = depth * Math.exp(-dist * dist);
        const ripple = riClass >= 2 ? Math.sin(t * Math.PI * 10) * (riClass === 3 ? 2.5 : 1.5) : 0;
        points.push({ x, y: BASE_Y + crater + ripple });
      }
    }

    const line = points
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const area = `${line} L ${(WIDTH - PAD_X).toFixed(1)} ${HEIGHT} L ${PAD_X} ${HEIGHT} Z`;
    const peak = points[Math.min(peakIdx, points.length - 1)] ?? { x: WIDTH / 2, y: BASE_Y };

    // Procedural structural crack vectors anchored at peak impact point
    const cracks: string[] = [];
    if (riClass >= 1) {
      cracks.push(
        `M ${peak.x.toFixed(1)} ${peak.y.toFixed(1)} L ${(peak.x - 5).toFixed(1)} ${(peak.y + 10).toFixed(1)} L ${(peak.x - 2).toFixed(1)} ${(peak.y + 18).toFixed(1)}`
      );
    }
    if (riClass >= 2) {
      cracks.push(
        `M ${peak.x.toFixed(1)} ${peak.y.toFixed(1)} L ${(peak.x + 7).toFixed(1)} ${(peak.y + 9).toFixed(1)} L ${(peak.x + 13).toFixed(1)} ${(peak.y + 17).toFixed(1)}`
      );
    }
    if (riClass >= 3) {
      cracks.push(
        `M ${(peak.x - 5).toFixed(1)} ${(peak.y + 10).toFixed(1)} L ${(peak.x - 14).toFixed(1)} ${(peak.y + 20).toFixed(1)}`,
        `M ${(peak.x + 7).toFixed(1)} ${(peak.y + 9).toFixed(1)} L ${(peak.x + 4).toFixed(1)} ${(peak.y + 23).toFixed(1)}`
      );
    }

    return {
      surfacePath: line,
      fillPath: area,
      peakPoint: peak,
      crackPaths: cracks,
    };
  }, [zSamples, riClass, metrics?.peakIndex]);

  const profileTitle =
    riClass === 3
      ? 'Structural Cavity / Severe Jolt'
      : riClass === 2
        ? 'Surface Rutting / Rough Profile'
        : riClass === 1
          ? 'Minor Undulation / Early Wear'
          : 'Uniform Wearing Course';

  return (
    <div className="rounded-xl bg-zinc-900/80 border border-zinc-800/90 overflow-hidden">
      <div className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          Dynamic Impact Profile
        </span>
        <span className="text-[10px] font-mono text-zinc-500">
          {zSamples ? '50-sample 100 Hz' : 'Legacy tier model'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-[82px] block"
        role="img"
        aria-label={`Pavement cross-section: ${profileTitle}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={severityColor} stopOpacity="0.28" />
            <stop offset="45%" stopColor="#27272a" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#18181b" stopOpacity="0.98" />
          </linearGradient>
        </defs>

        {/* Reference datum line (nominal flat pavement plane) */}
        <line
          x1={PAD_X}
          y1={BASE_Y}
          x2={WIDTH - PAD_X}
          y2={BASE_Y}
          stroke="#3f3f46"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Asphalt wearing-course & sub-base fill */}
        <path d={fillPath} fill={`url(#${gradId})`} />

        {/* Subtle aggregate speckles in sub-base */}
        <g fill="#52525b" opacity="0.4">
          <circle cx="48" cy="84" r="1.2" />
          <circle cx="96" cy="79" r="1.5" />
          <circle cx="152" cy="88" r="1.2" />
          <circle cx="212" cy="82" r="1.5" />
          <circle cx="268" cy="86" r="1.2" />
        </g>

        {/* Sub-surface fracture lines */}
        {crackPaths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke={severityColor}
            strokeWidth={riClass === 3 ? 1.5 : 1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.75"
          />
        ))}

        {/* Active pavement contour line */}
        <path
          d={surfacePath}
          fill="none"
          stroke={severityColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Pulsing impact focal beacon */}
        {riClass >= 1 && (
          <g>
            <circle cx={peakPoint.x} cy={peakPoint.y} r="4" fill={severityColor} opacity="0.35">
              <animate attributeName="r" from="4" to="13" dur="1.8s" repeatCount="indefinite" />
              <animate attributeName="opacity" from="0.55" to="0" dur="1.8s" repeatCount="indefinite" />
            </circle>
            <circle
              cx={peakPoint.x}
              cy={peakPoint.y}
              r="3.2"
              fill="#09090b"
              stroke={severityColor}
              strokeWidth="2"
            />
          </g>
        )}

        {/* Datum label */}
        <text x={PAD_X} y="16" fill="#71717a" fontSize="8.5" fontFamily="monospace">
          0g datum
        </text>
        {metrics && (
          <text
            x={WIDTH - PAD_X}
            y="16"
            textAnchor="end"
            fill={severityColor}
            fontSize="9"
            fontFamily="monospace"
            fontWeight="600"
          >
            Peak {metrics.peakG.toFixed(2)}g ({metrics.peakToPeakMs2.toFixed(1)} m/s²)
          </text>
        )}
      </svg>

      <div className="px-3 py-1.5 bg-zinc-950/70 border-t border-zinc-800/70 flex items-center justify-between text-[10px]">
        <span className="text-zinc-300 font-medium">{profileTitle}</span>
        {metrics ? (
          <span
            className="font-mono text-zinc-400"
            title="Velocity-normalized vertical RMS scaled to 50 km/h (caliper cm depth arrives with ML v1.0)"
          >
            RI<sub>norm</sub> {metrics.normRms.toFixed(2)}
          </span>
        ) : (
          <span className="text-zinc-500">No 100 Hz trace</span>
        )}
      </div>
    </div>
  );
};