import { ChevronLeft, ChevronRight, Globe2, X } from 'lucide-react';
import type { CelestialBodyData } from '../data/systems';
import type { LiveTelemetry } from '../scene/OrreryEngine';

interface TelemetryCardProps {
  body: CelestialBodyData;
  telemetry: LiveTelemetry | null;
  systemName: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

function formatAU(val: number): string {
  if (val === 0) return '0.000';
  if (val < 0.1) return val.toFixed(5);
  return val.toFixed(3);
}

function formatPeriod(days: number): string {
  if (days === 0) return '—';
  if (days >= 730) return `${(days / 365.256).toFixed(2)} yr`;
  return `${days.toFixed(days < 20 ? 2 : 1)} d`;
}

function EccentricOrbitDiagram({
  body,
  trueAnomalyDeg,
}: {
  body: CelestialBodyData;
  trueAnomalyDeg: number;
}) {
  const cx = 128;
  const cy = 44;
  // Visually exaggerate very tiny eccentricities slightly while preserving exact label
  const visualE = Math.min(0.62, Math.max(body.eccentricity, body.eccentricity * 2.2));
  const a = 62;
  const b = a * Math.sqrt(Math.max(0.18, 1 - visualE * visualE));
  const c = a * visualE;
  const starX = cx + c;
  const rad = (trueAnomalyDeg * Math.PI) / 180;
  const r = (a * (1 - visualE * visualE)) / (1 + visualE * Math.cos(rad));
  const px = starX + r * Math.cos(rad);
  const py = cy - r * Math.sin(rad) * (b / a);

  return (
    <div className="rounded-lg bg-[#050911]/90 border border-slate-400/12 px-2 py-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1 px-1">
        <span>Orbital Phase Plot</span>
        <span className="font-mono tabular-nums text-slate-300">
          e = {body.eccentricity.toFixed(3)}
        </span>
      </div>
      <svg viewBox="0 0 256 88" className="w-full h-[80px] overflow-visible" role="img" aria-label="Elliptical orbit phase diagram">
        {/* Major axis line */}
        <line
          x1={cx - a - 8}
          y1={cy}
          x2={cx + a + 8}
          y2={cy}
          stroke="rgba(148,163,184,0.18)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        {/* Ellipse path */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={a}
          ry={b * 0.56}
          fill="none"
          stroke={body.isHabitable ? 'rgba(52,211,153,0.45)' : 'rgba(148,163,184,0.38)'}
          strokeWidth={1.25}
        />
        {/* Live radius vector from star focus to planet */}
        <line
          x1={starX}
          y1={cy}
          x2={px}
          y2={cy + (py - cy) * 0.56}
          stroke="rgba(229,169,60,0.65)"
          strokeWidth={1}
        />
        {/* Host star at focus */}
        <circle cx={starX} cy={cy} r={4.2} fill="#f5b84b" />
        {/* Perihelion / Aphelion ticks */}
        <circle cx={cx + a} cy={cy} r={1.8} fill="rgba(148,163,184,0.55)" />
        <circle cx={cx - a} cy={cy} r={1.8} fill="rgba(148,163,184,0.55)" />
        <text x={cx + a + 6} y={cy - 5} fill="#94a3b8" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          q
        </text>
        <text x={cx - a - 12} y={cy - 5} fill="#94a3b8" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          Q
        </text>
        {/* Live orbiting body marker */}
        <circle
          cx={px}
          cy={cy + (py - cy) * 0.56}
          r={4.2}
          fill={body.swatch}
          stroke="#f8fafc"
          strokeWidth={1.4}
        />
      </svg>
    </div>
  );
}

export function TelemetryCard({
  body,
  telemetry,
  systemName,
  onClose,
  onPrev,
  onNext,
}: TelemetryCardProps) {
  const isStar = Boolean(body.isStar);
  const currentAU = telemetry ? telemetry.currentAU : body.distanceAU;
  const velocity = telemetry ? telemetry.velocityKms : body.orbitalVelocityKms;
  const trueAnomaly = telemetry ? telemetry.trueAnomalyDeg : 0;

  return (
    <aside
      aria-label={`${body.name} orbital telemetry`}
      className="fixed top-4 right-4 z-20 w-[min(304px,calc(100vw-2rem))] rounded-xl bg-[#080d17]/94 border border-slate-400/18 text-slate-100 shadow-2xl overflow-hidden"
    >
      {/* Top header */}
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b border-slate-400/12">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: body.swatch }}
              aria-hidden="true"
            />
            <h2 className="text-lg font-semibold tracking-tight text-slate-50 truncate">
              {body.name}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span>{body.category}</span>
            <span aria-hidden="true">·</span>
            <span>{body.orderLabel}</span>
            {body.isHabitable && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400">Habitable Zone</span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Return to system overview (Esc)"
          aria-label="Close telemetry card"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3.5 space-y-3.5 max-h-[calc(100vh-14.5rem)] overflow-y-auto orrery-scroll">
        {/* Primary live telemetry readout */}
        {!isStar ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-[10px] text-slate-400">Helio. Dist</div>
                <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-slate-50">
                  {formatAU(currentAU)}
                  <span className="text-[10px] font-normal text-slate-400 ml-0.5">AU</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Velocity</div>
                <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-amber-300">
                  {velocity.toFixed(1)}
                  <span className="text-[10px] font-normal text-slate-400 ml-0.5">km/s</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Anomaly ν</div>
                <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-slate-50">
                  {trueAnomaly.toFixed(1)}
                  <span className="text-[10px] font-normal text-slate-400">°</span>
                </div>
              </div>
            </div>

            <EccentricOrbitDiagram body={body} trueAnomalyDeg={trueAnomaly} />
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#050911]/90 border border-slate-400/12 px-3 py-2.5">
            <div>
              <div className="text-[10px] text-slate-400">Spectral Class</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-amber-300">
                {body.starColors?.spectralClass ?? body.designation}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Photosphere</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-slate-50">
                {body.tempK.toLocaleString()}
                <span className="text-[10px] font-normal text-slate-400 ml-0.5">K</span>
              </div>
            </div>
          </div>
        )}

        {/* Secondary physical & orbital matrix */}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-1 text-xs border-t border-slate-400/12">
          <div>
            <dt className="text-slate-400 text-[11px]">Radius</dt>
            <dd className="font-mono tabular-nums text-slate-100 mt-0.5">{body.radiusLabel}</dd>
          </div>
          <div>
            <dt className="text-slate-400 text-[11px]">Mass</dt>
            <dd className="font-mono tabular-nums text-slate-100 mt-0.5">{body.massLabel}</dd>
          </div>
          {!isStar && (
            <>
              <div>
                <dt className="text-slate-400 text-[11px]">Orbital Period</dt>
                <dd className="font-mono tabular-nums text-slate-100 mt-0.5">
                  {formatPeriod(body.periodDays)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400 text-[11px]">Inclination</dt>
                <dd className="font-mono tabular-nums text-slate-100 mt-0.5">
                  {body.inclinationDeg.toFixed(2)}°
                </dd>
              </div>
            </>
          )}
          <div>
            <dt className="text-slate-400 text-[11px]">Surface Gravity</dt>
            <dd className="font-mono tabular-nums text-slate-100 mt-0.5">{body.gravityG}</dd>
          </div>
          <div>
            <dt className="text-slate-400 text-[11px]">Axial Tilt</dt>
            <dd className="font-mono tabular-nums text-slate-100 mt-0.5">
              {body.axialTiltDeg.toFixed(1)}°
            </dd>
          </div>
          {!isStar && (
            <>
              <div>
                <dt className="text-slate-400 text-[11px]">Eq. Temperature</dt>
                <dd className="font-mono tabular-nums text-slate-100 mt-0.5">{body.tempK} K</dd>
              </div>
              <div>
                <dt className="text-slate-400 text-[11px]">Known Moons</dt>
                <dd className="font-mono tabular-nums text-slate-100 mt-0.5">{body.moonsCount}</dd>
              </div>
            </>
          )}
        </dl>

        {/* Atmosphere & summary */}
        <div className="pt-2.5 border-t border-slate-400/12 space-y-1.5">
          <div className="text-[11px] text-slate-400">
            Composition · <span className="text-slate-200">{body.atmosphere}</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">{body.summary}</p>
        </div>
      </div>

      {/* Footer navigation */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#050911]/90 border-t border-slate-400/12">
        <button
          type="button"
          onClick={onPrev}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-slate-50 hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs text-amber-300 hover:bg-amber-400/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Globe2 className="w-3.5 h-3.5" />
          {systemName}
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-slate-50 hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
