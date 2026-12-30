import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { STAR_SYSTEMS, type SystemId } from './data/systems';
import {
  OrreryEngine,
  type LiveTelemetry,
  type OrreryLayerVisibility,
} from './scene/OrreryEngine';
import { ControlDock } from './components/ControlDock';
import { TelemetryCard } from './components/TelemetryCard';

const INITIAL_LAYERS: OrreryLayerVisibility = {
  orbits: true,
  orreryFrame: true,
  habitableZone: true,
  labels: true,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OrreryEngine | null>(null);

  const [activeSystemId, setActiveSystemId] = useState<SystemId>('solar');
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);
  const [hoveredBodyId, setHoveredBodyId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isReversed, setIsReversed] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [simDays, setSimDays] = useState(0);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [layers, setLayers] = useState<OrreryLayerVisibility>(INITIAL_LAYERS);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const activeSystem = STAR_SYSTEMS[activeSystemId];

  const selectedBody = useMemo(
    () => activeSystem.bodies.find((b) => b.id === selectedBodyId) ?? null,
    [activeSystem, selectedBodyId],
  );

  // Mount Three.js engine once in isolated container ref
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new OrreryEngine(mount, 'solar', {
      onSelectBody: (id) => setSelectedBodyId(id),
      onHoverBody: (id) => setHoveredBodyId(id),
      onTelemetry: (tel, days) => {
        setSimDays(days);
        setTelemetry(tel);
      },
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync playback controls to engine without recreating canvas
  useEffect(() => {
    engineRef.current?.setPlayback(isPlaying, timeScale, isReversed);
  }, [isPlaying, timeScale, isReversed]);

  // Sync visibility toggles to engine
  useEffect(() => {
    engineRef.current?.setLayers(layers);
  }, [layers]);

  const handleSwitchSystem = useCallback((id: SystemId) => {
    setActiveSystemId(id);
    setSelectedBodyId(null);
    setHoveredBodyId(null);
    setTelemetry(null);
    setSimDays(0);
    engineRef.current?.loadSystem(id, false);
  }, []);

  const handleFocusBody = useCallback((id: string | null) => {
    setSelectedBodyId(id);
    if (!id) setTelemetry(null);
    engineRef.current?.focusBody(id);
  }, []);

  const handleResetOverview = useCallback(() => {
    setSelectedBodyId(null);
    setTelemetry(null);
    engineRef.current?.resetOverview();
  }, []);

  const handleStepBody = useCallback(
    (delta: number) => {
      const list = activeSystem.bodies;
      if (list.length === 0) return;
      const idx = list.findIndex((b) => b.id === selectedBodyId);
      const nextIdx =
        idx === -1 ? 0 : (idx + delta + list.length) % list.length;
      const nextId = list[nextIdx].id;
      setSelectedBodyId(nextId);
      engineRef.current?.focusBody(nextId);
    },
    [activeSystem, selectedBodyId],
  );

  const handleToggleLayer = useCallback((key: keyof OrreryLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape') {
        handleResetOverview();
      } else if (e.key === 'ArrowRight' && selectedBodyId) {
        handleStepBody(1);
      } else if (e.key === 'ArrowLeft' && selectedBodyId) {
        handleStepBody(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetOverview, handleStepBody, selectedBodyId]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#04070d]">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D solar system and exoplanet orbital orrery"
      />

      {/* Lightweight clickable 3D projected labels (transformed directly in rAF) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {activeSystem.bodies.map((b) => {
          const isSelected = selectedBodyId === b.id;
          const isHovered = hoveredBodyId === b.id;
          return (
            <button
              key={b.id}
              type="button"
              ref={(el) => engineRef.current?.registerLabelElement(b.id, el)}
              onClick={() => handleFocusBody(isSelected ? null : b.id)}
              className={`body-label px-1.5 py-0.5 rounded text-[11px] font-medium tracking-wide cursor-pointer whitespace-nowrap border ${
                isSelected
                  ? 'bg-[#080d17]/92 text-amber-200 border-amber-400/55'
                  : isHovered
                    ? 'bg-[#080d17]/88 text-slate-50 border-slate-300/45'
                    : 'bg-[#04070d]/65 text-slate-200/90 border-transparent hover:border-slate-400/35 hover:text-slate-50'
              }`}
            >
              {b.name}
            </button>
          );
        })}
      </div>

      {/* Minimal Top-Left Wordmark & Active System Context */}
      <header className="pointer-events-none fixed top-4 left-5 z-20">
        <h1 className="text-xl font-semibold tracking-tight text-slate-50 leading-none">
          Heliosphere
        </h1>
        <p className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5 whitespace-nowrap">
          <span>{activeSystem.name}</span>
          <span aria-hidden="true">·</span>
          <span>{activeSystem.distanceLightYears}</span>
          {layers.habitableZone && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400/90">
                HZ {activeSystem.habitableZone.labelAU}
              </span>
            </>
          )}
        </p>
      </header>

      {/* Top-right compact Reset View button when not covered by telemetry card */}
      {!selectedBody && (
        <div className="fixed top-4 right-5 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetOverview}
            title="Reset overview camera (Esc)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080d17]/90 border border-slate-400/18 text-xs text-slate-300 hover:text-slate-50 hover:border-slate-300/35 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset View
          </button>
        </div>
      )}

      {/* Orbital Telemetry Card (opens smoothly when a celestial body is focused) */}
      {selectedBody && (
        <TelemetryCard
          body={selectedBody}
          telemetry={telemetry && telemetry.bodyId === selectedBody.id ? telemetry : null}
          systemName={activeSystem.shortName}
          onClose={handleResetOverview}
          onPrev={() => handleStepBody(-1)}
          onNext={() => handleStepBody(1)}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        system={activeSystem}
        activeSystemId={activeSystemId}
        selectedBodyId={selectedBodyId}
        isPlaying={isPlaying}
        isReversed={isReversed}
        timeScale={timeScale}
        simDays={simDays}
        layers={layers}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        onSwitchSystem={handleSwitchSystem}
        onFocusBody={handleFocusBody}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onToggleReverse={() => setIsReversed((r) => !r)}
        onChangeTimeScale={setTimeScale}
        onToggleLayer={handleToggleLayer}
      />

      {/* WebGL context loss safety overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/95 text-center p-6">
          <div className="max-w-sm rounded-xl bg-[#080d17] border border-slate-400/20 p-6">
            <h2 className="text-base font-semibold text-slate-50">
              WebGL context paused
            </h2>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Your browser temporarily reclaimed the graphics context. It will restore automatically, or you can reload the page.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
