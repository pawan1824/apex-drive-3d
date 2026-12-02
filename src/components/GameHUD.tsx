import React from 'react';
import {
  Camera,
  CloudFog,
  CloudRain,
  Flame,
  Hand,
  Keyboard,
  Lightbulb,
  Megaphone,
  Moon,
  Music,
  Pause,
  RotateCcw,
  Smartphone,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TouchInputState } from '../engine/SimulatorEngine';
import {
  ControlMode,
  GameMode,
  GameSettings,
  GameTelemetry,
  HandTrackingState,
  TimeOfDay,
  WeatherMode,
} from '../types/game';
import { HandTrackingHUD } from './HandTrackingHUD';
import { Minimap } from './Minimap';
import { TouchControls } from './TouchControls';

interface GameHUDProps {
  telemetry: GameTelemetry;
  gameMode: GameMode;
  controlMode: ControlMode;
  handState: HandTrackingState;
  settings: GameSettings;
  touchInput: TouchInputState;
  onCycleCamera: () => void;
  onResetVehicle: () => void;
  onPause: () => void;
  onCycleWeather: () => void;
  onCycleTime: () => void;
  onToggleMusic: () => void;
  onToggleMute: () => void;
  onSwitchControlMode: (m: ControlMode) => void;
  onRecalibrate: () => void;
  onRetryCamera: () => void;
  onToggleHighBeams: () => void;
  onHorn: (active: boolean) => void;
}

const WEATHER_LABEL: Record<WeatherMode, string> = {
  clear: 'Clear',
  rain: 'Rain',
  fog: 'Dense Fog',
};

const TIME_LABEL: Record<TimeOfDay, string> = {
  day: 'Daylight',
  sunset: 'Golden Hour',
  night: 'Night',
};

const CAMERA_LABEL: Record<GameTelemetry['cameraMode'], string> = {
  cockpit: 'Cockpit',
  chase: 'Chase',
  hood: 'Hood',
  cinematic: 'Cinematic',
};

export const GameHUD: React.FC<GameHUDProps> = ({
  telemetry,
  gameMode,
  controlMode,
  handState,
  settings,
  touchInput,
  onCycleCamera,
  onResetVehicle,
  onPause,
  onCycleWeather,
  onCycleTime,
  onToggleMusic,
  onToggleMute,
  onSwitchControlMode,
  onRecalibrate,
  onRetryCamera,
  onToggleHighBeams,
  onHorn,
}) => {
  const rpmRatio = Math.min(1, Math.max(0, telemetry.rpm / telemetry.maxRpm));
  const arcTotal = 210;
  const arcOffset = arcTotal * (1 - rpmRatio);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR: Mode Info (Left) | Quick Controls (Center) | Mini-map (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Objective, Score, Environment */}
        <div className="flex flex-col gap-2">
          <div className="rounded-xl border border-white/15 bg-neutral-950/90 px-3.5 py-2.5 shadow-xl min-w-[230px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                {gameMode === 'race-mission'
                  ? `STAGE ${telemetry.missionStage} · ${telemetry.missionStageName}`
                  : gameMode.replace('-', ' ')}
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-300 tabular-nums">
                {telemetry.timeRemainingSeconds !== null
                  ? `${telemetry.timeRemainingSeconds.toFixed(1)}s`
                  : `${telemetry.modeTimeSeconds.toFixed(1)}s`}
              </span>
            </div>

            <div className="mt-1 flex items-baseline justify-between gap-4">
              {gameMode === 'race-mission' ? (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Position</div>
                  <div className="text-xl font-black tracking-tight text-amber-300 tabular-nums">
                    {telemetry.racePosition}
                    <span className="text-xs font-bold text-slate-400">
                      /{telemetry.totalRacers}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
                  <div className="text-xl font-black tracking-tight text-white tabular-nums">
                    {telemetry.score.toLocaleString()}
                  </div>
                </div>
              )}

              {telemetry.comboMultiplier > 1 && (
                <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-xs font-extrabold text-amber-300 tabular-nums">
                  {telemetry.comboMultiplier}x
                </span>
              )}

              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {gameMode === 'race-mission' ? 'Finish' : 'Dist'}
                </div>
                <div className="text-sm font-bold text-slate-200 tabular-nums">
                  {gameMode === 'race-mission'
                    ? `${Math.max(0, Math.round(telemetry.distanceToFinishMeters))} m`
                    : `${(telemetry.distanceMeters / 1000).toFixed(2)} km`}
                </div>
              </div>
            </div>

            {/* Mode-Specific Live Progress */}
            {gameMode === 'race-mission' && (
              <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-xs font-semibold tabular-nums">
                <span className="text-emerald-300">
                  Gates: {telemetry.checkpointsCleared} / {telemetry.totalCheckpoints}
                </span>
                <div className="flex items-center gap-1.5 text-amber-300">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">
                    Next
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border border-amber-400/40 bg-neutral-900">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 text-amber-400"
                      style={{
                        transform: `rotate(${telemetry.nextGateBearingDeg}deg)`,
                      }}
                    >
                      <polygon points="12,3 20,20 12,15 4,20" fill="currentColor" />
                    </svg>
                  </div>
                </div>
              </div>
            )}
            {gameMode === 'time-trial' && (
              <div className="mt-1.5 border-t border-white/10 pt-1.5 text-xs font-semibold text-sky-300 tabular-nums">
                Checkpoints: {telemetry.checkpointsCleared} / {telemetry.totalCheckpoints}
              </div>
            )}
            {gameMode === 'traffic' && (
              <div className="mt-1.5 border-t border-white/10 pt-1.5 text-xs font-semibold text-amber-300 tabular-nums">
                Near Misses: {telemetry.nearMissCount} · Impacts: {telemetry.collisionCount}
              </div>
            )}
            {gameMode === 'parking' && (
              <div className="mt-1.5 border-t border-white/10 pt-1.5 text-xs font-semibold tabular-nums">
                <span className={telemetry.parkingAligned ? 'text-emerald-400' : 'text-slate-300'}>
                  {telemetry.parkingAligned
                    ? 'In Bay! Hold brake to park'
                    : `Target Bay Align: ${telemetry.parkingAccuracy}%`}
                </span>
              </div>
            )}
          </div>

          {/* Environment & Weather Status Pill */}
          <div className="pointer-events-auto inline-flex w-fit items-center gap-1.5 rounded-lg border border-white/15 bg-neutral-950/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 shadow-lg">
            <button
              type="button"
              onClick={onCycleTime}
              title="Switch Time of Day"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 cursor-pointer"
            >
              {telemetry.timeOfDay === 'day' ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              ) : telemetry.timeOfDay === 'sunset' ? (
                <Sunset className="h-3.5 w-3.5 text-orange-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-sky-300" />
              )}
              <span>{TIME_LABEL[telemetry.timeOfDay]}</span>
            </button>
            <span className="text-slate-600">|</span>
            <button
              type="button"
              onClick={onCycleWeather}
              title="Switch Weather"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 cursor-pointer"
            >
              {telemetry.weather === 'rain' ? (
                <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              ) : telemetry.weather === 'fog' ? (
                <CloudFog className="h-3.5 w-3.5 text-slate-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-emerald-300" />
              )}
              <span>{WEATHER_LABEL[telemetry.weather]}</span>
            </button>
          </div>

          {/* AI Camera Hand-Tracking HUD (visible when AI Camera Steering is active) */}
          {controlMode === 'ai-camera' && (
            <HandTrackingHUD
              handState={handState}
              onRecalibrate={onRecalibrate}
              onRetryCamera={onRetryCamera}
            />
          )}
        </div>

        {/* Top-Center: Compact Action Dock */}
        <div className="pointer-events-auto hidden md:flex items-center gap-1.5 rounded-xl border border-white/15 bg-neutral-950/90 px-2.5 py-1.5 shadow-xl">
          <button
            type="button"
            onClick={onCycleCamera}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5 text-sky-400" />
            <span>{CAMERA_LABEL[telemetry.cameraMode]}</span>
            <kbd className="rounded bg-white/10 px-1 text-[10px] text-slate-400">C</kbd>
          </button>

          <button
            type="button"
            onClick={onResetVehicle}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
            <span>Reset</span>
            <kbd className="rounded bg-white/10 px-1 text-[10px] text-slate-400">R</kbd>
          </button>

          <div className="h-4 w-px bg-white/15" />

          {/* Quick Control Mode Switcher */}
          {(
            [
              { id: 'ai-camera', icon: Hand, label: 'AI Hands' },
              { id: 'keyboard', icon: Keyboard, label: 'Keys' },
              { id: 'touch', icon: Smartphone, label: 'Touch' },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSwitchControlMode(id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                controlMode === id
                  ? 'bg-sky-500 text-neutral-950'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}

          <div className="h-4 w-px bg-white/15" />

          <button
            type="button"
            onClick={onToggleHighBeams}
            title="Toggle High-Beams (L)"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              telemetry.highBeams
                ? 'bg-amber-400/20 text-amber-300'
                : 'text-slate-400 hover:bg-white/10'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <kbd className="rounded bg-white/10 px-1 text-[10px] text-slate-400">L</kbd>
          </button>

          <button
            type="button"
            onMouseDown={() => onHorn(true)}
            onMouseUp={() => onHorn(false)}
            onMouseLeave={() => onHorn(false)}
            onTouchStart={() => onHorn(true)}
            onTouchEnd={() => onHorn(false)}
            title="Horn (H)"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              telemetry.hornActive
                ? 'bg-sky-400/25 text-sky-300'
                : 'text-slate-400 hover:bg-white/10'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            <kbd className="rounded bg-white/10 px-1 text-[10px] text-slate-400">H</kbd>
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            title="Toggle Synth Music"
            className={`rounded-lg p-1.5 cursor-pointer ${
              settings.musicEnabled
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-400 hover:bg-white/10'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title="Toggle Sound"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            {settings.masterVolume === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Pause</span>
          </button>
        </div>

        {/* Top-Right: Mini-map + Mobile Pause/Cam buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex md:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={onCycleCamera}
              className="rounded-lg border border-white/15 bg-neutral-950/90 px-2.5 py-1.5 text-xs font-bold text-white"
            >
              CAM
            </button>
            <button
              type="button"
              onClick={onPause}
              className="rounded-lg border border-white/15 bg-neutral-950/90 p-1.5 text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
          <Minimap
            playerX={telemetry.playerX}
            playerZ={telemetry.playerZ}
            playerHeading={telemetry.playerHeading}
            entities={telemetry.minimapEntities}
          />
        </div>
      </div>

      {/* CENTER LAUNCH COUNTDOWN OR EVENT TOAST */}
      <div className="flex flex-col items-center gap-2">
        {telemetry.countdownValue && (
          <div className="rounded-2xl border border-amber-400/50 bg-neutral-950/90 px-8 py-4 text-center shadow-2xl">
            <div className="text-[11px] font-bold uppercase tracking-widest text-sky-400">
              Race Start
            </div>
            <div
              className={`text-6xl font-black tracking-tight tabular-nums ${
                telemetry.countdownValue === 'GO!' ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {telemetry.countdownValue}
            </div>
          </div>
        )}
        {telemetry.isDrifting && telemetry.activeDriftPoints > 5 && (
          <div className="mx-auto flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-1.5 shadow-xl backdrop-blur-sm">
            <span className="text-xs font-black uppercase tracking-widest text-amber-300">
              Drifting
            </span>
            <span className="text-lg font-black text-white tabular-nums">
              +{telemetry.activeDriftPoints}
            </span>
          </div>
        )}
        {telemetry.isAirborne && (
          <div className="mx-auto rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-4 py-1 text-xs font-black uppercase tracking-widest text-cyan-200 shadow-xl">
            Airborne Stunt!
          </div>
        )}
        {telemetry.lastEventText && (
          <div className="mx-auto rounded-lg border border-sky-400/40 bg-neutral-950/92 px-4 py-1.5 text-sm font-extrabold tracking-wide text-sky-300 shadow-xl">
            {telemetry.lastEventText}
          </div>
        )}
      </div>

      {/* BOTTOM DASHBOARD: Digital Speedometer, RPM Tachometer & Gear (or Touch Controls) */}
      <div className="relative flex items-end justify-between">
        {controlMode === 'touch' ? (
          <>
            <div className="pointer-events-none mx-auto mb-28 flex items-center gap-4 rounded-xl border border-white/15 bg-neutral-950/90 px-4 py-2 shadow-xl sm:mb-2">
              <span className="text-2xl font-black text-white tabular-nums">
                {Math.round(telemetry.speedKmh)}{' '}
                <span className="text-xs font-semibold text-slate-400">KM/H</span>
              </span>
              <span className="rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-sm font-black text-amber-300">
                {telemetry.gear}
              </span>
              <div className="flex items-center gap-1.5">
                <Flame
                  className={`h-3.5 w-3.5 ${
                    telemetry.nitroActive ? 'text-orange-400' : 'text-sky-400'
                  }`}
                />
                <div className="h-2 w-14 overflow-hidden rounded-full bg-neutral-800">
                  <div
                    className={`h-full transition-all ${
                      telemetry.nitroActive ? 'bg-orange-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.round(telemetry.nitroAmount)}%` }}
                  />
                </div>
              </div>
            </div>
            <TouchControls touchInput={touchInput} onCycleCamera={onCycleCamera} />
          </>
        ) : (
          <>
            {/* Bottom-Left: Minimal Control Hint Line */}
            <div className="hidden sm:flex items-center gap-3 rounded-lg border border-white/10 bg-neutral-950/85 px-3 py-1.5 text-[11px] font-medium text-slate-400">
              {controlMode === 'ai-camera' ? (
                <span>
                  Steer: Both Hands · W/S: Speed/Brake · Shift: Nitro · Space: Handbrake · C: Camera
                </span>
              ) : (
                <span>
                  WASD / Arrows: Drive · Shift: Nitro · Space: Handbrake · C: Camera · R: Reset
                </span>
              )}
            </div>

            {/* Bottom-Right: Digital Speedometer + RPM Arc + Nitro + Gear */}
            <div className="ml-auto flex items-center gap-4 rounded-2xl border border-white/15 bg-neutral-950/92 px-4 py-3 shadow-2xl">
              {/* Nitro Gauge */}
              <div className="flex flex-col items-center gap-1 pr-1">
                <Flame
                  className={`h-4 w-4 ${
                    telemetry.nitroActive ? 'text-orange-400' : 'text-sky-400'
                  }`}
                />
                <div className="relative h-12 w-2.5 overflow-hidden rounded-full bg-neutral-800 border border-white/10">
                  <div
                    className={`absolute bottom-0 left-0 right-0 transition-all ${
                      telemetry.nitroActive
                        ? 'bg-gradient-to-t from-orange-500 to-amber-300'
                        : 'bg-gradient-to-t from-sky-600 to-cyan-300'
                    }`}
                    style={{ height: `${Math.round(telemetry.nitroAmount)}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold tracking-wider text-slate-400">NOS</span>
              </div>

              {/* SVG RPM Tachometer Gauge */}
              <div className="relative flex h-20 w-24 items-center justify-center">
                <svg viewBox="0 0 120 100" className="h-20 w-24">
                  <path
                    d="M 18 82 A 46 46 0 1 1 102 82"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 18 82 A 46 46 0 1 1 102 82"
                    fill="none"
                    stroke={rpmRatio > 0.85 ? '#ef4444' : rpmRatio > 0.65 ? '#f59e0b' : '#38bdf8'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={arcTotal}
                    strokeDashoffset={arcOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
                  <span className="text-sm font-black text-white tabular-nums">
                    {(telemetry.rpm / 1000).toFixed(1)}
                  </span>
                  <span className="text-[9px] font-bold tracking-wider text-slate-400">
                    x1000 RPM
                  </span>
                </div>
              </div>

              {/* Speed Digital Readout */}
              <div className="flex flex-col items-end">
                <div className="text-4xl font-black leading-none tracking-tight text-white tabular-nums">
                  {Math.round(telemetry.speedKmh)}
                </div>
                <div className="mt-1 text-[10px] font-bold tracking-widest text-slate-400">
                  KM/H
                </div>
              </div>

              {/* Current Gear Badge */}
              <div
                className={`flex h-14 w-12 flex-col items-center justify-center rounded-xl border ${
                  telemetry.gear === 'R'
                    ? 'border-rose-500/50 bg-rose-950/80 text-rose-300'
                    : 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                }`}
              >
                <span className="text-2xl font-black leading-none tabular-nums">
                  {telemetry.gear}
                </span>
                <span className="text-[9px] font-bold tracking-wider text-slate-400">GEAR</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
