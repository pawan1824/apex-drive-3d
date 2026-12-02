import React, { useEffect, useRef } from 'react';
import { Camera, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { sharedHandController } from '../engine/handSteering';
import { HandTrackingState } from '../types/game';

interface HandTrackingHUDProps {
  handState: HandTrackingState;
  onRecalibrate: () => void;
  onRetryCamera: () => void;
}

export const HandTrackingHUD: React.FC<HandTrackingHUDProps> = ({
  handState,
  onRecalibrate,
  onRetryCamera,
}) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    sharedHandController.attachPreviewCanvas(canvas);
    return () => {
      sharedHandController.detachPreviewCanvas(canvas);
    };
  }, []);

  const bothDetected = handState.leftHandDetected && handState.rightHandDetected;
  const statusTone =
    handState.status === 'Steering calibrated' || handState.status === 'Both hands detected'
      ? 'text-emerald-400 border-emerald-500/35 bg-emerald-950/75'
      : handState.status === 'Keep both hands visible' || handState.status === 'Initializing AI vision...'
        ? 'text-amber-300 border-amber-500/35 bg-amber-950/75'
        : 'text-rose-300 border-rose-500/40 bg-rose-950/80';

  return (
    <div className="pointer-events-auto flex flex-col gap-2 w-60">
      {/* Live Camera Preview with Hand Landmark Skeleton */}
      <div className="relative overflow-hidden rounded-xl border border-white/15 bg-neutral-950/92 shadow-2xl">
        <canvas
          ref={previewRef}
          width={240}
          height={150}
          className="block w-full h-[136px] object-cover bg-neutral-900"
        />

        {/* Camera Error / Permission Overlay inside preview */}
        {(!handState.active || handState.permissionState === 'denied' || handState.permissionState === 'unavailable') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/92 p-3 text-center">
            <Camera className="h-6 w-6 text-rose-400" />
            <div className="text-xs font-semibold text-rose-300">
              {handState.status}
            </div>
            {handState.errorDetail && (
              <p className="text-[10px] leading-tight text-slate-400">
                {handState.errorDetail}
              </p>
            )}
            <button
              type="button"
              onClick={onRetryCamera}
              className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Enable Camera
            </button>
          </div>
        )}

        {/* Left & Right Hand Detection Indicators */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
          <span
            className={`rounded px-1.5 py-0.5 border ${
              handState.leftHandDetected
                ? 'border-emerald-400/50 bg-emerald-950/85 text-emerald-300'
                : 'border-white/15 bg-neutral-950/85 text-slate-400'
            }`}
          >
            L-Hand {handState.leftHandDetected ? 'OK' : '--'}
          </span>
          <span
            className={`rounded px-1.5 py-0.5 border ${
              handState.rightHandDetected
                ? 'border-sky-400/50 bg-sky-950/85 text-sky-300'
                : 'border-white/15 bg-neutral-950/85 text-slate-400'
            }`}
          >
            R-Hand {handState.rightHandDetected ? 'OK' : '--'}
          </span>
        </div>
      </div>

      {/* Virtual Steering Wheel & Telemetry */}
      <div className="rounded-xl border border-white/15 bg-neutral-950/92 p-2.5 shadow-xl">
        <div className="flex items-center gap-3">
          {/* Synchronized Virtual Steering Wheel SVG */}
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 100 100"
              className="h-14 w-14 transition-transform duration-75"
              style={{ transform: `rotate(${handState.steeringAngleDeg}deg)` }}
            >
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke={bothDetected ? '#38bdf8' : '#475569'}
                strokeWidth="8"
              />
              {/* Top center alignment stripe */}
              <rect x="47" y="4" width="6" height="12" rx="1" fill="#ef4444" />
              {/* Spokes */}
              <line x1="12" y1="50" x2="88" y2="50" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
              <line x1="50" y1="50" x2="50" y2="88" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
              <circle cx="50" cy="50" r="11" fill="#1e293b" stroke="#e2e8f0" strokeWidth="2.5" />
            </svg>
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-[11px]">
            <div className={`rounded border px-2 py-0.5 font-semibold truncate ${statusTone}`}>
              {handState.status}
            </div>
            <div className="flex items-center justify-between text-slate-300 tabular-nums">
              <span className="text-slate-400">Steer</span>
              <span className="font-mono font-bold text-sky-300">
                {handState.steeringAngleDeg > 0 ? '+' : ''}
                {Math.round(handState.steeringAngleDeg)}°
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400 tabular-nums">
              <span>Center {Math.round(handState.centerAngleDeg)}°</span>
              <span className={handState.calibrated ? 'text-emerald-400' : 'text-amber-300'}>
                {handState.calibrated ? 'Calibrated' : 'Uncalibrated'}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
          <span className="text-[10px] text-slate-400">
            {handState.autoThrottleActive ? 'Auto-Drive + W/S Speed' : 'W/S Throttle & Brake'}
          </span>
          <button
            type="button"
            onClick={onRecalibrate}
            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" />
            Calibrate
          </button>
        </div>
      </div>
    </div>
  );
};
