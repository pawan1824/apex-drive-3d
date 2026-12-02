import React, { useEffect, useRef } from 'react';
import { Camera, CheckCircle2, Hand, Keyboard, RefreshCw, Smartphone } from 'lucide-react';
import { sharedHandController } from '../engine/handSteering';
import { ControlMode, HandTrackingState } from '../types/game';

interface CalibrationModalProps {
  handState: HandTrackingState;
  onFinishCalibration: () => void;
  onSwitchControlMode: (mode: ControlMode) => void;
  onCancel: () => void;
}

const STEP_COPY: Record<
  HandTrackingState['calibrationStep'],
  { title: string; instruction: string; stepNum: number }
> = {
  idle: {
    title: 'Prepare Camera Steering',
    instruction: 'Click Start Calibration and hold both hands up like gripping a steering wheel.',
    stepNum: 1,
  },
  'detect-hands': {
    title: 'Step 1/4 · Show Both Hands',
    instruction: 'Hold both hands visible in front of the camera in a natural steering-wheel grip.',
    stepNum: 1,
  },
  neutral: {
    title: 'Step 2/4 · Neutral Center',
    instruction: 'Keep both hands level and steady in your straight-ahead driving position.',
    stepNum: 2,
  },
  'turn-left': {
    title: 'Step 3/4 · Turn Left',
    instruction: 'Rotate your hands slightly counter-clockwise (left) and hold briefly.',
    stepNum: 3,
  },
  'turn-right': {
    title: 'Step 4/4 · Turn Right',
    instruction: 'Rotate your hands slightly clockwise (right) and hold briefly.',
    stepNum: 4,
  },
  complete: {
    title: 'Steering Calibrated',
    instruction: 'Sensitivity & dead-zone calibrated for this session. Ready to drive!',
    stepNum: 4,
  },
};

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  handState,
  onFinishCalibration,
  onSwitchControlMode,
  onCancel,
}) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    sharedHandController.attachPreviewCanvas(canvas);
    return () => {
      sharedHandController.detachPreviewCanvas(canvas);
    };
  }, []);

  const info = STEP_COPY[handState.calibrationStep];
  const canStartDrive = handState.calibrationStep === 'complete';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/82 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-neutral-900 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400">
              <Hand className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                AI Hand-Gesture Steering Calibration
              </h2>
              <p className="text-xs text-slate-400">
                100% local in-browser computer vision · No video ever leaves your device
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            Back to Menu
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
          {/* Left: Live Webcam Feed + Hand Landmarks */}
          <div className="md:col-span-7">
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-neutral-950">
              <canvas
                ref={previewRef}
                width={480}
                height={300}
                className="block w-full aspect-[16/10] object-cover"
              />

              {(handState.permissionState === 'denied' ||
                handState.permissionState === 'unavailable' ||
                handState.permissionState === 'requesting') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950/92 p-6 text-center">
                  <Camera className="h-9 w-9 text-sky-400" />
                  <div className="text-sm font-bold text-white">{handState.status}</div>
                  {handState.errorDetail && (
                    <p className="max-w-xs text-xs text-slate-400">{handState.errorDetail}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void sharedHandController.start().then((ok) => {
                        if (ok) sharedHandController.startCalibration();
                      });
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Request Camera Access
                  </button>
                </div>
              )}

              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                <span
                  className={`rounded px-2 py-0.5 border ${
                    handState.leftHandDetected
                      ? 'border-emerald-400/50 bg-emerald-950/85 text-emerald-300'
                      : 'border-white/15 bg-neutral-950/85 text-slate-400'
                  }`}
                >
                  Left Hand: {handState.leftHandDetected ? 'Detected' : 'Searching'}
                </span>
                <span
                  className={`rounded px-2 py-0.5 border ${
                    handState.rightHandDetected
                      ? 'border-sky-400/50 bg-sky-950/85 text-sky-300'
                      : 'border-white/15 bg-neutral-950/85 text-slate-400'
                  }`}
                >
                  Right Hand: {handState.rightHandDetected ? 'Detected' : 'Searching'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Step Instructions & Virtual Wheel Feedback */}
          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="space-y-3 rounded-xl border border-white/10 bg-neutral-950/75 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  {info.title}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {Math.round(handState.calibrationProgress * 100)}%
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-200">{info.instruction}</p>

              {/* Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
                <div
                  className="h-full bg-sky-500 transition-all duration-100"
                  style={{ width: `${Math.round(handState.calibrationProgress * 100)}%` }}
                />
              </div>

              {/* Synchronized Virtual Wheel */}
              <div className="flex items-center gap-3 pt-2">
                <svg
                  viewBox="0 0 100 100"
                  className="h-14 w-14 shrink-0"
                  style={{ transform: `rotate(${handState.steeringAngleDeg}deg)` }}
                >
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#38bdf8" strokeWidth="8" />
                  <rect x="47" y="4" width="6" height="12" rx="1" fill="#ef4444" />
                  <line x1="12" y1="50" x2="88" y2="50" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
                  <line x1="50" y1="50" x2="50" y2="88" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
                </svg>
                <div className="text-xs space-y-0.5 tabular-nums">
                  <div className="font-semibold text-white">{handState.status}</div>
                  <div className="text-slate-400">
                    Wheel Angle: {Math.round(handState.steeringAngleDeg)}° · Gain:{' '}
                    {handState.sensitivityScale.toFixed(2)}x
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {canStartDrive ? (
                <button
                  type="button"
                  onClick={onFinishCalibration}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-neutral-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Launch Simulator
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => sharedHandController.startCalibration()}
                    className="rounded-xl bg-sky-500 px-3 py-2.5 text-xs font-bold text-neutral-950 hover:bg-sky-400 cursor-pointer"
                  >
                    Restart Calibration
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sharedHandController.skipCalibration();
                      onFinishCalibration();
                    }}
                    className="rounded-xl border border-white/15 bg-neutral-800 px-3 py-2.5 text-xs font-bold text-white hover:bg-neutral-700 cursor-pointer"
                  >
                    Quick Start (Default)
                  </button>
                </div>
              )}

              {/* Fallback Switchers if camera unavailable */}
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                <span>No webcam? Switch to:</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSwitchControlMode('keyboard')}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    <Keyboard className="h-3 w-3" />
                    Keyboard
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchControlMode('touch')}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-slate-200 hover:bg-white/20 cursor-pointer"
                  >
                    <Smartphone className="h-3 w-3" />
                    Touch
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
