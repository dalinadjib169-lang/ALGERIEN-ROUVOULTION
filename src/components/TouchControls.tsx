import React, { useRef, useState } from 'react';
import { Crosshair, Shield, Swords, ArrowUpRight, RotateCw, RefreshCw } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onAimDelta: (dx: number, dy: number) => void;
  onFire: (firing: boolean) => void;
  onCover: () => void;
  onVault: () => void;
  onMelee: () => void;
  onDodge: () => void;
  onReload: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onMove,
  onAimDelta,
  onFire,
  onCover,
  onVault,
  onMelee,
  onDodge,
  onReload,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef({ x: 0, y: 0 });
  const aimIdRef = useRef<number | null>(null);
  const lastAimRef = useRef({ x: 0, y: 0 });

  const handleStickStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickIdRef.current !== null) return;
    stickIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (cx: number, cy: number) => {
    const maxR = 42;
    let dx = cx - stickOriginRef.current.x;
    let dy = cy - stickOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, -dy / maxR);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickIdRef.current) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickIdRef.current) return;
    stickIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleAimStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimIdRef.current !== null) return;
    aimIdRef.current = e.pointerId;
    lastAimRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimIdRef.current) return;
    const dx = e.clientX - lastAimRef.current.x;
    const dy = e.clientY - lastAimRef.current.y;
    lastAimRef.current = { x: e.clientX, y: e.clientY };
    onAimDelta(dx, dy);
  };

  const handleAimEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimIdRef.current) return;
    aimIdRef.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right half drag-to-aim surface */}
      <div
        className="pointer-events-auto fixed right-0 top-16 bottom-24 w-1/2"
        onPointerDown={handleAimStart}
        onPointerMove={handleAimMove}
        onPointerUp={handleAimEnd}
        onPointerCancel={handleAimEnd}
      />

      {/* Left virtual joystick */}
      <div
        className="pointer-events-auto fixed bottom-20 left-5 flex h-28 w-28 items-center justify-center rounded-full border border-[#ece6d8]/25 bg-[#0f1115]/55 safe-left safe-bottom"
        onPointerDown={handleStickStart}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        aria-label="Movement joystick"
      >
        <div
          className="h-12 w-12 rounded-full border border-[#e59a32]/80 bg-[#e59a32]/35"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right tactical action cluster */}
      <div className="pointer-events-auto fixed bottom-20 right-4 flex flex-col items-end gap-2.5 safe-right safe-bottom">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onReload();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#ece6d8]/25 bg-[#0f1115]/75 text-[#ece6d8] active:bg-[#e59a32]/30"
            aria-label="Reload"
          >
            <RefreshCw className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onDodge();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#ece6d8]/25 bg-[#0f1115]/75 text-[#ece6d8] active:bg-[#e59a32]/30"
            aria-label="Dodge roll"
          >
            <RotateCw className="h-5 w-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onVault();
            }}
            className={`flex h-12 w-12 items-center justify-center rounded-lg border text-[#ece6d8] active:bg-[#e59a32]/40 ${
              hud.canVault ? 'border-[#e59a32] bg-[#e59a32]/35' : 'border-[#ece6d8]/25 bg-[#0f1115]/75'
            }`}
            aria-label="Vault or jump"
          >
            <ArrowUpRight className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCover();
            }}
            className={`flex h-14 w-14 flex-col items-center justify-center rounded-lg border text-[10px] font-semibold tracking-wide text-[#ece6d8] active:bg-[#e59a32]/40 ${
              hud.inCover || hud.canCover
                ? 'border-[#e59a32] bg-[#e59a32]/30'
                : 'border-[#ece6d8]/25 bg-[#0f1115]/75'
            }`}
            aria-label="Cover"
          >
            <Shield className="h-5 w-5" />
            <span>{hud.canTransferCover ? 'Move' : 'Cover'}</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onMelee();
            }}
            className={`flex h-14 w-14 flex-col items-center justify-center rounded-lg border text-[10px] font-semibold tracking-wide text-[#ece6d8] active:bg-[#d94b3d]/50 ${
              hud.canCounter
                ? 'border-[#d94b3d] bg-[#d94b3d]/45'
                : hud.canMelee
                  ? 'border-[#e59a32] bg-[#e59a32]/40'
                  : 'border-[#ece6d8]/25 bg-[#0f1115]/75'
            }`}
            aria-label="Strike"
          >
            <Swords className="h-5 w-5" />
            <span>{hud.canCounter ? 'Counter' : 'Strike'}</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onFire(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onFire(false);
            }}
            onPointerCancel={() => onFire(false)}
            className="flex h-18 w-18 flex-col items-center justify-center rounded-full border-2 border-[#e59a32] bg-[#e59a32]/85 text-[#0f1115] active:scale-95"
            aria-label="Fire weapon"
          >
            <Crosshair className="h-7 w-7" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Fire</span>
          </button>
        </div>
      </div>
    </div>
  );
};
