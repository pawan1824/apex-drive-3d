import React, { useEffect, useRef } from 'react';
import { MinimapEntity } from '../types/game';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  entities: MinimapEntity[];
}

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerHeading,
  entities,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const scale = 0.28; // meters -> pixels
    const cx = size * 0.5;
    const cy = size * 0.5;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate map opposite to playerHeading so forward is always UP on the minimap
    ctx.rotate(playerHeading);
    ctx.translate(-playerX * scale, -playerZ * scale);

    // Outer Highway Loop (±320)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6.5;
    ctx.strokeRect(-320 * scale, -320 * scale, 640 * scale, 640 * scale);

    // City Grid Roads (±120, 0)
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4.2;
    for (const r of [-120, 0, 120]) {
      ctx.beginPath();
      ctx.moveTo(r * scale, -320 * scale);
      ctx.lineTo(r * scale, 320 * scale);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-320 * scale, r * scale);
      ctx.lineTo(320 * scale, r * scale);
      ctx.stroke();
    }

    // Entities (Traffic, Rivals, Checkpoints, Finish Line, Parking)
    for (const ent of entities) {
      const ex = ent.x * scale;
      const ey = ent.z * scale;
      if (ent.type === 'traffic') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (ent.type === 'rival') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.type === 'checkpoint') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ex, ey, 6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ent.type === 'finish') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 5, ey - 5, 10, 10);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(ex - 3, ey - 3, 6, 6);
      } else if (ent.type === 'parking') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(ex - 5, ey - 5, 10, 10);
      }
    }

    ctx.restore();

    // Player Chevron at center (always facing up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [playerX, playerZ, playerHeading, entities]);

  return (
    <div className="relative rounded-xl border border-white/15 bg-neutral-950/90 p-1.5 shadow-xl">
      <canvas
        ref={canvasRef}
        width={148}
        height={148}
        className="block rounded-lg"
      />
      <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
        <span>GPS Radar</span>
        <span className="text-sky-400">LIVE</span>
      </div>
    </div>
  );
};
