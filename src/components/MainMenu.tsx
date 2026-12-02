import React, { useState } from 'react';
import {
  Camera,
  Car,
  Flag,
  Hand,
  Keyboard,
  Maximize2,
  Play,
  Settings,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  CAR_SPECS,
  CameraMode,
  CareerStats,
  CarSpec,
  CarTuning,
  ControlMode,
  GAME_MODES,
  GameMode,
  GameSettings,
  GraphicsQuality,
  RACE_STAGES,
  TimeOfDay,
  UNDERGLOW_OPTIONS,
  WeatherMode,
} from '../types/game';

interface MainMenuProps {
  selectedCar: CarSpec;
  selectedColor: string;
  carTuning: CarTuning;
  careerStats: CareerStats;
  selectedMode: GameMode;
  selectedStage: number;
  controlMode: ControlMode;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timeOfDay: TimeOfDay;
  settings: GameSettings;
  onSelectCar: (car: CarSpec, colorHex: string) => void;
  onUpdateTuning: (next: CarTuning) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectStage: (stage: number) => void;
  onSelectControlMode: (mode: ControlMode) => void;
  onSelectCameraMode: (mode: CameraMode) => void;
  onSelectAtmosphere: (weather: WeatherMode, time: TimeOfDay) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onToggleFullscreen: () => void;
  onPlay: () => void;
}

type MenuTab = 'play' | 'garage' | 'modes' | 'settings';

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedCar,
  selectedColor,
  carTuning,
  careerStats,
  selectedMode,
  selectedStage,
  controlMode,
  cameraMode,
  weather,
  timeOfDay,
  settings,
  onSelectCar,
  onUpdateTuning,
  onSelectMode,
  onSelectStage,
  onSelectControlMode,
  onSelectCameraMode,
  onSelectAtmosphere,
  onUpdateSettings,
  onToggleFullscreen,
  onPlay,
}) => {
  const [activeTab, setActiveTab] = useState<MenuTab>('play');

  const activeModeInfo = GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8 pointer-events-none">
      {/* TOP BAR: Bespoke SVG Brand Lockup + Social Links + Tab Nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/15 bg-neutral-950/90 px-4 py-2.5 shadow-2xl">
            <svg viewBox="0 0 44 44" className="h-9 w-9 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="apexGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              <polygon points="22,3 41,36 31,36 22,19 13,36 3,36" fill="url(#apexGrad)" />
              <polygon points="22,25 27,36 17,36" fill="#f8fafc" />
            </svg>
            <div>
              <div className="text-lg font-black tracking-widest text-white leading-none">
                APEX DRIVE <span className="text-sky-400">3D</span>
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                AI Hand-Gesture Driving Simulator
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-neutral-950/90 px-3.5 py-2 text-[11px] font-medium shadow-2xl">
            <span className="text-slate-400">
              By <span className="font-bold text-white">Pawan Kumar</span>
            </span>
            <a
              href="https://www.linkedin.com/in/pawan-kumar-a09062437?utm_source=share_via&utm_content=profile&utm_medium=member_android"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-400/30 px-2.5 py-1 font-bold text-sky-300 hover:bg-sky-500/25 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
              <span>LinkedIn</span>
            </a>
            <a
              href="https://www.instagram.com/coder_1824?lqvp=MXlrbXRzYnZyamo3"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-pink-500/15 border border-pink-400/30 px-2.5 py-1 font-bold text-pink-300 hover:bg-pink-500/25 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
              </svg>
              <span>Instagram</span>
            </a>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/15 bg-neutral-950/90 p-1.5 shadow-2xl">
          {(
            [
              { id: 'play', label: 'Drive', icon: Play },
              { id: 'garage', label: 'Select Car', icon: Car },
              { id: 'modes', label: 'Game Modes', icon: Flag },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === id
                  ? 'bg-sky-500 text-neutral-950'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* LEFT SIDE PANEL (Leaves center/right 3D hero car unobstructed) */}
      <div className="my-auto flex flex-col gap-4 max-w-md w-full">
        {activeTab === 'play' && (
          <div className="pointer-events-auto rounded-2xl border border-white/15 bg-neutral-950/90 p-5 shadow-2xl space-y-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                Ready on Grid · {selectedCar.name}
              </div>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-white">
                {activeModeInfo.name}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {activeModeInfo.objective}
              </p>
            </div>

            {/* Race Mission Stage Selector */}
            {selectedMode === 'race-mission' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Mission Stage</span>
                  <span className="text-amber-300">
                    {RACE_STAGES[selectedStage - 1]?.subtitle}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {RACE_STAGES.map((st) => (
                    <button
                      key={st.stage}
                      type="button"
                      onClick={() => onSelectStage(st.stage)}
                      className={`rounded-lg border px-2 py-2 text-left transition-colors cursor-pointer ${
                        selectedStage === st.stage
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                      }`}
                    >
                      <div className="text-[11px] font-black text-amber-300">
                        Stage {st.stage}
                      </div>
                      <div className="truncate text-[10px] font-semibold text-slate-200">
                        {st.name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Control Mode Selection — AI Camera Hand Steering is Primary */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>Steering Control Mode</span>
                <span className="text-sky-400">AI Vision Ready</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectControlMode('ai-camera')}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    controlMode === 'ai-camera'
                      ? 'border-sky-400 bg-sky-950/75 text-white'
                      : 'border-white/10 bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Hand className="h-5 w-5 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold">
                        AI Camera Hand Steering (Primary)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Steer with both hands in front of your webcam
                      </div>
                    </div>
                  </div>
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                    AI
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectControlMode('keyboard')}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      controlMode === 'keyboard'
                        ? 'border-sky-400 bg-sky-950/75 text-white'
                        : 'border-white/10 bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Keyboard className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Keyboard</div>
                      <div className="text-[10px] text-slate-400">WASD / Arrows</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectControlMode('touch')}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      controlMode === 'touch'
                        ? 'border-sky-400 bg-sky-950/75 text-white'
                        : 'border-white/10 bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                    }`}
                  >
                    <Smartphone className="h-4 w-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Touchscreen</div>
                      <div className="text-[10px] text-slate-400">Wheel & Pedals</div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Time & Weather Quick Selector */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Time of Day
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-900 p-1">
                  {(['day', 'sunset', 'night'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSelectAtmosphere(weather, t)}
                      className={`rounded py-1 text-[11px] font-bold capitalize cursor-pointer ${
                        timeOfDay === t
                          ? 'bg-amber-500 text-neutral-950'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Weather
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-900 p-1">
                  {(['clear', 'rain', 'fog'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSelectAtmosphere(w, timeOfDay)}
                      className={`rounded py-1 text-[11px] font-bold capitalize cursor-pointer ${
                        weather === w
                          ? 'bg-sky-500 text-neutral-950'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Career Stats Summary */}
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-neutral-900/90 px-3 py-2 text-center">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Best Score</div>
                <div className="text-xs font-black text-amber-300 tabular-nums">
                  {careerStats.bestScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Distance</div>
                <div className="text-xs font-black text-sky-300 tabular-nums">
                  {careerStats.totalDistanceKm.toFixed(1)} km
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Stages Won</div>
                <div className="text-xs font-black text-emerald-300 tabular-nums">
                  {careerStats.stagesCleared.length}/3
                </div>
              </div>
            </div>

            {/* Primary Play CTA */}
            <button
              type="button"
              onClick={onPlay}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-amber-400 px-5 py-3.5 text-sm font-black uppercase tracking-wider text-neutral-950 shadow-lg hover:brightness-110 transition-all cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {controlMode === 'ai-camera' ? 'Calibrate Hands & Drive' : 'Play Game'}
            </button>
          </div>
        )}

        {activeTab === 'garage' && (
          <div className="pointer-events-auto rounded-2xl border border-white/15 bg-neutral-950/92 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black uppercase tracking-wider text-white">
                Vehicle Showroom
              </h2>
              <span className="text-xs font-semibold text-sky-400 capitalize">
                {selectedCar.category}
              </span>
            </div>

            <div className="space-y-2">
              {CAR_SPECS.map((car) => {
                const active = car.id === selectedCar.id;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => onSelectCar(car, car.defaultColor)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-400 bg-sky-950/75'
                        : 'border-white/10 bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-white">{car.name}</span>
                      <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                        {car.topSpeedKmh} KM/H
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{car.tagline}</p>
                  </button>
                );
              })}
            </div>

            {/* Paint Swatches */}
            <div>
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Exterior Paint Finish
              </div>
              <div className="flex items-center gap-2">
                {selectedCar.palette.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    title={p.name}
                    onClick={() => onSelectCar(selectedCar, p.hex)}
                    className={`h-8 w-8 rounded-lg border-2 cursor-pointer ${
                      selectedColor === p.hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Neon Underglow */}
            <div>
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Neon Underglow
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {UNDERGLOW_OPTIONS.map((opt) => {
                  const active = carTuning.underglowHex === opt.hex;
                  return (
                    <button
                      key={opt.name}
                      type="button"
                      title={opt.name}
                      onClick={() => onUpdateTuning({ ...carTuning, underglowHex: opt.hex })}
                      className={`h-7 px-2 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'border-white bg-white/15 text-white'
                          : 'border-white/15 bg-neutral-900 text-slate-400 hover:bg-neutral-800'
                      }`}
                    >
                      {opt.hex ? (
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: opt.hex }}
                          />
                          {opt.name.split(' ')[0]}
                        </span>
                      ) : (
                        'Off'
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Performance Tuning */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Engine & Turbo
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-900 p-1">
                  {(['stock', 'sport', 'race'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateTuning({ ...carTuning, engineStage: st })}
                      className={`rounded py-1 text-[10px] font-bold capitalize cursor-pointer ${
                        carTuning.engineStage === st
                          ? 'bg-amber-500 text-neutral-950'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tire Compound
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-900 p-1">
                  {(['street', 'semi-slick', 'track'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateTuning({ ...carTuning, tireStage: t })}
                      className={`rounded py-1 text-[10px] font-bold capitalize cursor-pointer ${
                        carTuning.tireStage === t
                          ? 'bg-sky-500 text-neutral-950'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {t === 'semi-slick' ? 'Slick' : t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Spec Bars */}
            <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
              {[
                { label: 'Top Speed', val: selectedCar.topSpeedKmh / 350 },
                { label: 'Acceleration', val: selectedCar.acceleration / 24 },
                { label: 'Handling', val: selectedCar.handling / 10 },
                { label: 'Braking', val: selectedCar.braking / 10 },
              ].map((stat) => (
                <div key={stat.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{stat.label}</span>
                    <span className="font-mono">{Math.round(stat.val * 100)}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${Math.min(100, Math.round(stat.val * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'modes' && (
          <div className="pointer-events-auto rounded-2xl border border-white/15 bg-neutral-950/92 p-5 shadow-2xl space-y-3 max-h-[68vh] overflow-y-auto">
            <h2 className="text-base font-black uppercase tracking-wider text-white">
              Select Game Mode
            </h2>
            <div className="space-y-2">
              {GAME_MODES.map((m) => {
                const active = m.id === selectedMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMode(m.id);
                      setActiveTab('play');
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-400 bg-sky-950/75'
                        : 'border-white/10 bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-white">{m.name}</span>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        {m.durationLabel}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-sky-400">{m.subtitle}</div>
                    <p className="mt-1 text-[11px] text-slate-400">{m.objective}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="pointer-events-auto rounded-2xl border border-white/15 bg-neutral-950/92 p-5 shadow-2xl space-y-4 max-h-[68vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black uppercase tracking-wider text-white">
                Simulator & Graphics
              </h2>
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-neutral-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-neutral-800 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </button>
            </div>

            {/* Graphics Quality */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>Graphics Quality</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, graphicsQuality: q })}
                    className={`rounded-lg py-1.5 text-xs font-bold capitalize cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-sky-500 text-neutral-950'
                        : 'bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Default Camera */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span>Starting Camera</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['cockpit', 'chase', 'hood', 'cinematic'] as CameraMode[]).map((cm) => (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => onSelectCameraMode(cm)}
                    className={`rounded-lg py-1.5 text-xs font-bold capitalize cursor-pointer ${
                      cameraMode === cm
                        ? 'bg-amber-500 text-neutral-950'
                        : 'bg-neutral-900 text-slate-300 hover:bg-neutral-800'
                    }`}
                  >
                    {cm}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Sound Volume</span>
                  <span className="font-mono">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Steering Sensitivity</span>
                  <span className="font-mono">{settings.steeringSensitivity.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={settings.steeringSensitivity}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      steeringSensitivity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Camera FOV</span>
                  <span className="font-mono">{settings.cameraFov}°</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={85}
                  step={1}
                  value={settings.cameraFov}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, cameraFov: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </label>
            </div>

            {/* Toggles */}
            <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-300">Auto-Cruise in AI Camera Mode</span>
                <input
                  type="checkbox"
                  checked={settings.autoCruiseInCameraMode}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      autoCruiseInCameraMode: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-sky-400"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-300">Synth Background Music</span>
                <input
                  type="checkbox"
                  checked={settings.musicEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, musicEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-400"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Controls Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-400">
        <div className="rounded-lg border border-white/10 bg-neutral-950/85 px-3 py-1.5">
          AI Hand Steering (Webcam) · WASD / Arrows · Shift Nitro · Space Handbrake · C Camera · L Lights · H Horn · R Reset
        </div>
      </div>
    </div>
  );
};
