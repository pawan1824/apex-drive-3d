import React from 'react';
import { Award, Home, Play, RotateCcw, Sliders } from 'lucide-react';
import { GameMode, GameTelemetry } from '../types/game';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onOpenMenu,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-neutral-900 p-6 shadow-2xl">
        <h2 className="text-xl font-black tracking-tight text-white">SIMULATION PAUSED</h2>
        <p className="mt-1 text-xs text-slate-400">Press Esc or Resume to continue driving.</p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-extrabold text-neutral-950 hover:bg-sky-400 cursor-pointer"
          >
            <Play className="h-4 w-4" />
            Resume Driving
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-neutral-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-neutral-700 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Restart Mode
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-neutral-950 px-4 py-2.5 text-sm font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            Main Menu & Garage
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-400">
          <span>
            Developer: <strong className="text-slate-200">Pawan Kumar</strong>
          </span>
          <div className="flex items-center gap-2">
            <a
              href="https://www.linkedin.com/in/pawan-kumar-a09062437?utm_source=share_via&utm_content=profile&utm_medium=member_android"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-300 hover:underline"
            >
              LinkedIn
            </a>
            <span className="text-slate-600">·</span>
            <a
              href="https://www.instagram.com/coder_1824?lqvp=MXlrbXRzYnZyamo3"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-pink-300 hover:underline"
            >
              Instagram
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ModeResultModalProps {
  gameMode: GameMode;
  telemetry: GameTelemetry;
  onRestart: () => void;
  onNextStage?: () => void;
  onOpenMenu: () => void;
}

export const ModeResultModal: React.FC<ModeResultModalProps> = ({
  gameMode,
  telemetry,
  onRestart,
  onNextStage,
  onOpenMenu,
}) => {
  const hasNextStage =
    gameMode === 'race-mission' &&
    telemetry.missionSuccess &&
    telemetry.missionStage < 3 &&
    Boolean(onNextStage);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/82 p-4">
      <div className="w-full max-w-md rounded-2xl border border-sky-400/30 bg-neutral-900 p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
              telemetry.missionSuccess
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
            }`}
          >
            <Award className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              {gameMode === 'race-mission'
                ? `Stage ${telemetry.missionStage} · ${telemetry.missionStageName}`
                : `${gameMode.replace('-', ' ')} Complete`}
            </div>
            <h2 className="text-xl font-black text-white">
              {telemetry.missionSuccess ? 'Mission Accomplished' : 'Mission Failed'}
            </h2>
          </div>
        </div>

        <p className="mt-3 text-sm text-slate-300">
          {telemetry.modeResultReason || 'Challenge completed!'}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-neutral-950 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Final Score</div>
            <div className="text-2xl font-black text-amber-300 tabular-nums">
              {telemetry.score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-neutral-950 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {gameMode === 'race-mission' ? 'Finish Position' : 'Elapsed Time'}
            </div>
            <div className="text-2xl font-black text-white tabular-nums">
              {gameMode === 'race-mission'
                ? `${telemetry.racePosition} / ${telemetry.totalRacers}`
                : `${telemetry.modeTimeSeconds.toFixed(1)}s`}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-neutral-950 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Race Time</div>
            <div className="text-lg font-bold text-slate-200 tabular-nums">
              {telemetry.modeTimeSeconds.toFixed(1)}s
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-neutral-950 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {gameMode === 'traffic' ? 'Near Misses' : 'Distance'}
            </div>
            <div className="text-lg font-bold text-slate-200 tabular-nums">
              {gameMode === 'traffic'
                ? telemetry.nearMissCount
                : `${(telemetry.distanceMeters / 1000).toFixed(2)} km`}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {hasNextStage && (
            <button
              type="button"
              onClick={onNextStage}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-400 px-4 py-3 text-sm font-black text-neutral-950 hover:brightness-110 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Next Mission: Stage {telemetry.missionStage + 1}
            </button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-extrabold text-neutral-950 hover:bg-sky-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Race Again
            </button>
            <button
              type="button"
              onClick={onOpenMenu}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-neutral-800 px-4 py-3 text-sm font-bold text-white hover:bg-neutral-700 cursor-pointer"
            >
              <Sliders className="h-4 w-4" />
              Main Menu
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-400">
          <span>
            Developer: <strong className="text-slate-200">Pawan Kumar</strong>
          </span>
          <div className="flex items-center gap-2">
            <a
              href="https://www.linkedin.com/in/pawan-kumar-a09062437?utm_source=share_via&utm_content=profile&utm_medium=member_android"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-300 hover:underline"
            >
              LinkedIn
            </a>
            <span className="text-slate-600">·</span>
            <a
              href="https://www.instagram.com/coder_1824?lqvp=MXlrbXRzYnZyamo3"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-pink-300 hover:underline"
            >
              Instagram
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
