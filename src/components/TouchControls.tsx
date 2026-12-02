import React, { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { TouchInputState } from '../engine/SimulatorEngine';

interface TouchControlsProps {
  touchInput: TouchInputState;
  onCycleCamera: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  touchInput,
  onCycleCamera,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [reverseOn, setReverseOn] = useState(false);

  const handleWheelPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    // Angle relative to top (0 deg = straight up)
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    deg = Math.max(-110, Math.min(110, deg));
    setWheelDeg(deg);
    touchInput.steer = deg / 110;
  };

  const resetWheel = () => {
    setWheelDeg(0);
    touchInput.steer = 0;
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-end justify-between px-4 sm:px-8">
      {/* Left: On-Screen Steering Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handleWheelPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pressure > 0) handleWheelPointer(e);
        }}
        onPointerUp={resetWheel}
        onPointerCancel={resetWheel}
        className="pointer-events-auto relative flex h-36 w-36 touch-none items-center justify-center rounded-full border-2 border-white/20 bg-neutral-950/85 shadow-2xl cursor-grab active:cursor-grabbing"
      >
        <svg
          viewBox="0 0 100 100"
          className="h-32 w-32"
          style={{ transform: `rotate(${wheelDeg}deg)` }}
        >
          <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="8" />
          <rect x="47" y="4" width="6" height="12" rx="1" fill="#ef4444" />
          <line x1="12" y1="50" x2="88" y2="50" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
          <line x1="50" y1="50" x2="50" y2="88" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
          <circle cx="50" cy="50" r="12" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
        </svg>
      </div>

      {/* Right: Camera Switch, Reverse Toggle, Brake & Accelerator Pedals */}
      <div className="pointer-events-auto flex items-end gap-3 touch-none">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onPointerDown={() => {
              touchInput.nitro = true;
            }}
            onPointerUp={() => {
              touchInput.nitro = false;
            }}
            onPointerLeave={() => {
              touchInput.nitro = false;
            }}
            onPointerCancel={() => {
              touchInput.nitro = false;
            }}
            className="flex h-10 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-950/90 px-3 text-xs font-extrabold text-sky-200 active:bg-sky-600 cursor-pointer"
          >
            NITRO
          </button>
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-neutral-950/88 px-3 text-xs font-bold text-slate-200 active:bg-slate-800 cursor-pointer"
          >
            <Camera className="h-4 w-4 text-sky-400" />
            CAM
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !reverseOn;
              setReverseOn(next);
              touchInput.reverse = next;
            }}
            className={`flex h-10 items-center justify-center rounded-lg border px-3 text-xs font-bold cursor-pointer ${
              reverseOn
                ? 'border-rose-400 bg-rose-950/90 text-rose-200'
                : 'border-white/15 bg-neutral-950/88 text-slate-300'
            }`}
          >
            REV {reverseOn ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Brake Pedal */}
        <button
          type="button"
          onPointerDown={() => {
            touchInput.brake = 1;
          }}
          onPointerUp={() => {
            touchInput.brake = 0;
          }}
          onPointerLeave={() => {
            touchInput.brake = 0;
          }}
          onPointerCancel={() => {
            touchInput.brake = 0;
          }}
          className="flex h-24 w-16 flex-col items-center justify-center rounded-xl border-2 border-rose-500/40 bg-rose-950/85 text-xs font-extrabold tracking-wider text-rose-200 active:bg-rose-800 cursor-pointer"
        >
          BRAKE
        </button>

        {/* Accelerator Pedal */}
        <button
          type="button"
          onPointerDown={() => {
            touchInput.throttle = 1;
          }}
          onPointerUp={() => {
            touchInput.throttle = 0;
          }}
          onPointerLeave={() => {
            touchInput.throttle = 0;
          }}
          onPointerCancel={() => {
            touchInput.throttle = 0;
          }}
          className="flex h-28 w-16 flex-col items-center justify-center rounded-xl border-2 border-emerald-500/45 bg-emerald-950/85 text-xs font-extrabold tracking-wider text-emerald-200 active:bg-emerald-700 cursor-pointer"
        >
          GAS
        </button>
      </div>
    </div>
  );
};
