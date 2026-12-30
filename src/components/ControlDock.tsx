import {
  ChevronDown,
  ChevronUp,
  Compass,
  Orbit,
  Pause,
  Play,
  Rewind,
  Tag,
  CircleDot,
} from 'lucide-react';
import { SYSTEM_LIST, type StarSystemData, type SystemId } from '../data/systems';
import type { OrreryLayerVisibility } from '../scene/OrreryEngine';

interface ControlDockProps {
  system: StarSystemData;
  activeSystemId: SystemId;
  selectedBodyId: string | null;
  isPlaying: boolean;
  isReversed: boolean;
  timeScale: number;
  simDays: number;
  layers: OrreryLayerVisibility;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSwitchSystem: (id: SystemId) => void;
  onFocusBody: (id: string | null) => void;
  onTogglePlay: () => void;
  onToggleReverse: () => void;
  onChangeTimeScale: (scale: number) => void;
  onToggleLayer: (key: keyof OrreryLayerVisibility) => void;
}

// Logarithmic mapping so slider gives fine control between 0.1x and 25x
function scaleToSlider(scale: number): number {
  const min = Math.log10(0.1);
  const max = Math.log10(25);
  return ((Math.log10(Math.max(0.1, Math.min(25, scale))) - min) / (max - min)) * 100;
}

function sliderToScale(val: number): number {
  const min = Math.log10(0.1);
  const max = Math.log10(25);
  const exp = min + (val / 100) * (max - min);
  return Number(Math.pow(10, exp).toFixed(2));
}

function formatEpoch(simDays: number, systemId: SystemId): string {
  if (systemId === 'solar') {
    const years = simDays / 365.256;
    if (Math.abs(years) >= 1) {
      return `T${years >= 0 ? '+' : ''}${years.toFixed(2)} yr`;
    }
  }
  return `T${simDays >= 0 ? '+' : ''}${simDays.toFixed(1)} d`;
}

export function ControlDock({
  system,
  activeSystemId,
  selectedBodyId,
  isPlaying,
  isReversed,
  timeScale,
  simDays,
  layers,
  collapsed,
  onToggleCollapse,
  onSwitchSystem,
  onFocusBody,
  onTogglePlay,
  onToggleReverse,
  onChangeTimeScale,
  onToggleLayer,
}: ControlDockProps) {
  const speedPresets = [0.5, 1, 5, 15];

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 w-[min(1020px,95vw)] orrery-transition transition-transform duration-300 ease-out"
      style={{
        transform: collapsed
          ? 'translateX(-50%) translateY(calc(100% - 34px))'
          : 'translateX(-50%) translateY(0)',
      }}
    >
      {/* Attached collapse/expand handle */}
      <div className="flex justify-center mb-1.5">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          title="Toggle controls dock (H)"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#080d17]/94 border border-slate-400/20 text-[11px] font-medium text-slate-300 hover:text-amber-300 hover:border-amber-400/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Controls
            </>
          )}
        </button>
      </div>

      {/* Main unified floating dock (solid/rgba surface — zero backdrop-filter over WebGL) */}
      <div className="rounded-xl bg-[#080d17]/94 border border-slate-400/18 shadow-2xl overflow-hidden">
        {/* Row 1: Star System Switcher + Time-Scale Playback */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 border-b border-slate-400/12">
          {/* System segmented selector */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#040810] border border-slate-400/12 shrink-0">
            {SYSTEM_LIST.map((sys) => {
              const active = sys.id === activeSystemId;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => onSwitchSystem(sys.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400/16 text-amber-200 border border-amber-400/35'
                      : 'text-slate-400 hover:text-slate-100 border border-transparent'
                  }`}
                >
                  {sys.shortName}
                </button>
              );
            })}
          </div>

          {/* Time playback & scale slider */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 justify-end">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onTogglePlay}
                title={isPlaying ? 'Pause simulation (Space)' : 'Resume simulation (Space)'}
                aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                className="p-1.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30 hover:bg-amber-400/25 transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={onToggleReverse}
                title="Reverse orbital direction"
                aria-label="Reverse orbital direction"
                aria-pressed={isReversed}
                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                  isReversed
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                    : 'text-slate-400 border-slate-400/15 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                <Rewind className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 min-w-[120px] max-w-[180px] flex-1">
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={scaleToSlider(timeScale)}
                onChange={(e) => onChangeTimeScale(sliderToScale(Number(e.target.value)))}
                aria-label="Orbital time scale speed"
                className="orrery-slider w-full"
              />
            </div>

            <div className="font-mono tabular-nums text-xs text-slate-100 w-12 text-right shrink-0">
              {isReversed ? '-' : ''}
              {timeScale < 10 ? timeScale.toFixed(1) : Math.round(timeScale)}×
            </div>

            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {speedPresets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChangeTimeScale(p)}
                  className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    Math.abs(timeScale - p) < 0.08
                      ? 'bg-slate-700/75 text-amber-200'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  }`}
                >
                  {p}×
                </button>
              ))}
            </div>

            <div className="hidden md:block pl-2.5 ml-0.5 border-l border-slate-400/15 font-mono tabular-nums text-[11px] text-slate-400 shrink-0 w-[86px] text-right">
              {formatEpoch(simDays, activeSystemId)}
            </div>
          </div>
        </div>

        {/* Row 2: Celestial Body Quick-Focus Strip + Layer Toggles */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2">
          <div className="flex items-center gap-1 overflow-x-auto orrery-scroll min-w-0 flex-1 pb-0.5">
            {system.bodies.map((b) => {
              const active = selectedBodyId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onFocusBody(active ? null : b.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400/16 text-amber-200 border border-amber-400/35 font-medium'
                      : 'text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: b.swatch }}
                    aria-hidden="true"
                  />
                  <span>{b.isStar ? b.name : b.name.replace('TRAPPIST-1', 'T-1').replace('Kepler-186', 'K-186')}</span>
                </button>
              );
            })}
          </div>

          {/* Visual Layer Toggles */}
          <div className="hidden md:flex items-center gap-1 pl-2.5 border-l border-slate-400/15 shrink-0">
            <button
              type="button"
              onClick={() => onToggleLayer('orbits')}
              aria-pressed={layers.orbits}
              title="Toggle orbital paths"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layers.orbits
                  ? 'bg-slate-700/60 text-slate-100'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              Orbits
            </button>
            <button
              type="button"
              onClick={() => onToggleLayer('orreryFrame')}
              aria-pressed={layers.orreryFrame}
              title="Toggle brass orrery frame & gimbals"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layers.orreryFrame
                  ? 'bg-slate-700/60 text-amber-200'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Frame
            </button>
            <button
              type="button"
              onClick={() => onToggleLayer('habitableZone')}
              aria-pressed={layers.habitableZone}
              title="Toggle habitable zone ring"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layers.habitableZone
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <CircleDot className="w-3.5 h-3.5" />
              Hab. Zone
            </button>
            <button
              type="button"
              onClick={() => onToggleLayer('labels')}
              aria-pressed={layers.labels}
              title="Toggle 3D celestial labels"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layers.labels
                  ? 'bg-slate-700/60 text-slate-100'
                  : 'text-slate-500 hover:text-slate-200'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              Labels
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
