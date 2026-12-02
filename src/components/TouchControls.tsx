import React, { useRef, useState } from 'react';

export type TouchAction = 'gas' | 'brake' | 'sprint' | 'enterExit' | 'pulse' | 'horn' | 'jump';

interface TouchControlsProps {
  inVehicle: boolean;
  canEnterVehicle: boolean;
  onJoystickMove: (x: number, y: number) => void;
  onButtonChange: (action: TouchAction, pressed: boolean) => void;
}

const MAX_RADIUS = 44;

export const TouchControls: React.FC<TouchControlsProps> = ({
  inVehicle,
  canEnterVehicle,
  onJoystickMove,
  onButtonChange,
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [joyActive, setJoyActive] = useState(false);
  const [baseOffset, setBaseOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [held, setHeld] = useState<{ gas: boolean; brake: boolean; sprint: boolean }>({
    gas: false,
    brake: false,
    sprint: false,
  });

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    const zone = zoneRef.current;
    if (!zone) return;

    e.preventDefault();
    zone.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const rect = zone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Float the joystick ring under the user's thumb while staying inside the touch zone
    const maxShift = 22;
    const ox = Math.max(-maxShift, Math.min(maxShift, e.clientX - centerX));
    const oy = Math.max(-maxShift, Math.min(maxShift, e.clientY - centerY));

    originRef.current = { x: centerX + ox, y: centerY + oy };
    setBaseOffset({ x: ox, y: oy });
    setKnobOffset({ x: 0, y: 0 });
    setJoyActive(true);
    onJoystickMove(0, 0);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const dx = e.clientX - originRef.current.x;
    const dy = e.clientY - originRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(MAX_RADIUS, dist);
    const scale = dist > 0.001 ? clampedDist / dist : 0;

    const kx = dx * scale;
    const ky = dy * scale;
    setKnobOffset({ x: kx, y: ky });
    onJoystickMove(kx / MAX_RADIUS, ky / MAX_RADIUS);
  };

  const releaseJoystick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setJoyActive(false);
    setBaseOffset({ x: 0, y: 0 });
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const bindHold = (action: 'gas' | 'brake' | 'sprint') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setHeld((prev) => ({ ...prev, [action]: true }));
      onButtonChange(action, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setHeld((prev) => ({ ...prev, [action]: false }));
      onButtonChange(action, false);
    },
    onPointerCancel: () => {
      setHeld((prev) => ({ ...prev, [action]: false }));
      onButtonChange(action, false);
    },
    onLostPointerCapture: () => {
      setHeld((prev) => ({ ...prev, [action]: false }));
      onButtonChange(action, false);
    },
  });

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none touch-none"
      aria-label="Mobile Touch Controls"
    >
      {/* LEFT THUMB: Floating Analog Joystick (clears bottom-left mini-map cleanly) */}
      <div
        ref={zoneRef}
        data-testid="touch-joystick"
        aria-label="Movement and steering analog joystick"
        onPointerDown={handleJoyPointerDown}
        onPointerMove={handleJoyPointerMove}
        onPointerUp={releaseJoystick}
        onPointerCancel={releaseJoystick}
        onLostPointerCapture={releaseJoystick}
        className="pointer-events-auto touch-none absolute bottom-[170px] sm:bottom-[208px] left-3 sm:left-4 w-[132px] h-[132px] sm:w-[144px] sm:h-[144px] flex items-center justify-center"
      >
        {/* Outer Floating Ring */}
        <div
          className={`w-[104px] h-[104px] rounded-full border-2 flex items-center justify-center transition-colors duration-100 ${
            joyActive
              ? 'border-amber-400 bg-[#0e0c10]/70'
              : 'border-amber-400/45 bg-[#0e0c10]/48'
          }`}
          style={{
            transform: `translate3d(${baseOffset.x}px, ${baseOffset.y}px, 0)`,
          }}
        >
          {/* Crosshair Axis Guides */}
          <div className="absolute inset-x-4 h-[1px] bg-white/12 pointer-events-none" />
          <div className="absolute inset-y-4 w-[1px] bg-white/12 pointer-events-none" />

          {/* Analog Thumb Puck */}
          <div
            className={`w-11 h-11 rounded-full border-2 shadow-[0_4px_14px_rgba(0,0,0,0.65)] pointer-events-none ${
              joyActive
                ? 'bg-amber-400 border-stone-950'
                : 'bg-amber-400/80 border-stone-950'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          />
        </div>
      </div>

      {/* RIGHT THUMB: Ergonomic Action & Driving Buttons (clears bottom-right speedometer) */}
      <div className="pointer-events-auto touch-none absolute bottom-[92px] sm:bottom-[110px] right-3 sm:right-4 flex flex-col items-end gap-2.5">
        {/* Top Row: Optional Horn (in vehicle) + Enter/Exit Car + Sprint/Boost */}
        <div className="flex items-center gap-2">
          {inVehicle && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-horn"
              aria-label="Honk Horn"
              onClick={(e) => {
                e.currentTarget.blur();
                onButtonChange('horn', true);
              }}
              className="h-12 px-2.5 rounded-xl font-bold text-xs uppercase tracking-wide border-2 border-amber-400/60 bg-[#0e0c10]/85 text-amber-300 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer"
            >
              Horn
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-enter-exit"
            aria-label={inVehicle ? 'Exit Car' : 'Enter Car'}
            onClick={(e) => {
              e.currentTarget.blur();
              onButtonChange('enterExit', true);
            }}
            className={`min-w-[82px] h-12 px-3 rounded-xl font-bold text-xs uppercase tracking-wide border-2 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer ${
              inVehicle || canEnterVehicle
                ? 'bg-[#f59e0b] border-[#0e0c10] text-[#0e0c10]'
                : 'bg-[#0e0c10]/85 border-white/25 text-stone-200'
            }`}
          >
            {inVehicle ? 'Exit Car' : 'Enter Car'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="btn-sprint"
            aria-label={inVehicle ? 'Boost / Nitro' : 'Sprint'}
            {...bindHold('sprint')}
            className={`min-w-[68px] h-12 px-3 rounded-xl font-bold text-xs uppercase tracking-wide border-2 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer ${
              held.sprint
                ? 'bg-sky-400 border-[#0e0c10] text-[#0e0c10]'
                : 'bg-[#0e0c10]/85 border-sky-400/55 text-sky-300'
            }`}
          >
            {inVehicle ? 'Nitro' : 'Sprint'}
          </button>
        </div>

        {/* Bottom Row: Brake + Gas when driving, or Pulse + Jump on foot */}
        {inVehicle ? (
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-brake"
              aria-label="Brake"
              {...bindHold('brake')}
              className={`w-[64px] h-[54px] rounded-xl font-bold text-xs uppercase tracking-wide border-2 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer ${
                held.brake
                  ? 'bg-red-500 border-[#0e0c10] text-white'
                  : 'bg-[#0e0c10]/85 border-red-500/60 text-red-400'
              }`}
            >
              Brake
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-gas"
              aria-label="Gas"
              {...bindHold('gas')}
              className={`w-[76px] h-[68px] rounded-xl font-bold text-sm uppercase tracking-wide border-2 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer ${
                held.gas
                  ? 'bg-emerald-400 border-[#0e0c10] text-[#0e0c10]'
                  : 'bg-[#0e0c10]/85 border-emerald-400/65 text-emerald-300'
              }`}
            >
              Gas
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-pulse"
              aria-label="Kinetic Pulse"
              onClick={(e) => {
                e.currentTarget.blur();
                onButtonChange('pulse', true);
              }}
              className="w-[64px] h-[54px] rounded-xl font-bold text-xs uppercase tracking-wide border-2 border-sky-400/65 bg-[#0e0c10]/85 text-sky-300 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer"
            >
              Pulse
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-jump"
              aria-label="Jump"
              onClick={(e) => {
                e.currentTarget.blur();
                onButtonChange('jump', true);
              }}
              className="w-[76px] h-[68px] rounded-xl font-bold text-sm uppercase tracking-wide border-2 border-emerald-400/65 bg-[#0e0c10]/85 text-emerald-300 shadow-[0_6px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform cursor-pointer"
            >
              Jump
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
