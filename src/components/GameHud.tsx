import React from 'react';
import { ROAD_COORDS, WORLD_HALF_SIZE } from '../game/cityLayout';
import { formatLatLngShort } from '../game/geoSim';
import { LIGHT_RAIL_STATIONS_X, LIGHT_RAIL_Z } from '../game/physics';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onToggleRadio: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onOpenMaps: () => void;
  onOpenMissions: () => void;
}

const StarIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true">
    <path
      d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
      fill={active ? '#f59e0b' : 'rgba(255,255,255,0.14)'}
      stroke="#0e0c10"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onToggleRadio,
  onTogglePause,
  onRestart,
  onOpenMaps,
  onOpenMissions,
}) => {
  const mapSize = 156;
  const toMapCoord = (val: number) =>
    ((val + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * mapSize;

  const px = toMapCoord(hud.playerX);
  const pz = toMapCoord(hud.playerZ);
  const playerDeg = (-hud.playerAngle * 180) / Math.PI;
  const entotoY = toMapCoord(-68);
  const piazzaX = toMapCoord(-34);
  const boleX = toMapCoord(34);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const hullPct = hud.inVehicle
    ? Math.max(0, Math.min(100, (hud.vehicleHull / hud.vehicleHullMax) * 100))
    : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Peripheral Damage Vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: Math.min(0.65, hud.damageFlash * 0.65),
            boxShadow: 'inset 0 0 110px 36px rgba(220, 38, 38, 0.85)',
          }}
        />
      )}

      {/* TOP-LEFT: Active Contract Objective, Radio & Street Reputation */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 max-w-[144px] sm:max-w-xs flex flex-col gap-1 sm:gap-1.5">
        <div className="px-2 py-1.5 sm:px-3.5 sm:py-2.5 rounded bg-[#0e0c10]/85 border border-amber-500/30 shadow-[0_6px_20px_rgba(0,0,0,0.6)]">
          <div className="flex items-center justify-between gap-1.5 sm:gap-4">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-400 truncate">
              {hud.missionTitle}
            </span>
            {hud.missionTimer !== null && (
              <span className="font-mono-num text-[10px] sm:text-xs font-bold text-stone-200 shrink-0">
                {hud.missionTimer}s
              </span>
            )}
          </div>
          <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs font-medium text-stone-100 leading-snug">
            {hud.missionObjective}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-2 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-[#0e0c10]/80 border border-white/10 text-[9px] sm:text-[11px] text-stone-300 w-fit">
          <span className="font-semibold text-amber-300">{hud.radioName}</span>
          <span className="hidden sm:inline" aria-hidden="true">
            &middot;
          </span>
          <span className="hidden sm:inline">
            {hud.radioEnabled && !hud.muted ? 'On Air' : 'Off'}
          </span>
          <span aria-hidden="true">&middot;</span>
          <span className="font-semibold text-sky-300">{hud.reputationTitle}</span>
        </div>
      </div>

      {/* TOP-RIGHT: Wanted Stars, Cash, Vitality & Utility Controls */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-1.5 sm:gap-2">
        <div className="flex flex-col-reverse sm:flex-row items-end sm:items-center gap-1.5 sm:gap-2">
          {/* Wanted Stars */}
          <div
            className="flex items-center gap-0.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-[#0e0c10]/85 border border-white/10"
            aria-label={`Wanted level ${hud.wantedStars} of 5`}
          >
            {[1, 2, 3, 4, 5].map((s) => (
              <StarIcon key={s} active={s <= hud.wantedStars} />
            ))}
          </div>

          {/* Utility Icon Buttons */}
          <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-open-missions"
              aria-label="Open Addis Story Missions & Ops"
              title="Story Missions & Ops Board"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMissions();
              }}
              className="h-7.5 sm:h-9 px-1.5 sm:px-2.5 rounded bg-[#0e0c10]/90 hover:bg-[#1c1921] border border-amber-400/75 text-amber-300 flex items-center justify-center gap-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            >
              <span>OPS</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-open-maps"
              aria-label="Open Addis Live Google Maps Dispatch"
              title="Live Addis GPS & Routes"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMaps();
              }}
              className="h-7.5 sm:h-9 px-1.5 sm:px-2.5 rounded bg-[#0e0c10]/90 hover:bg-[#1c1921] border border-emerald-400/75 text-emerald-300 flex items-center justify-center gap-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              <span>GPS</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.radioEnabled ? 'Mute Radio [Q]' : 'Enable Radio [Q]'}
              title="Ethio-Jazz FM [Q]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleRadio();
              }}
              className={`w-7 h-7.5 sm:w-9 sm:h-9 rounded flex items-center justify-center border transition-colors cursor-pointer ${
                hud.radioEnabled
                  ? 'bg-[#0e0c10]/85 border-amber-500/50 text-amber-400 hover:bg-[#1c1921]'
                  : 'bg-[#0e0c10]/85 border-white/15 text-stone-400 hover:text-stone-200'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="Mute [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-7 h-7.5 sm:w-9 sm:h-9 rounded bg-[#0e0c10]/85 hover:bg-[#1c1921] border border-white/15 text-stone-100 flex items-center justify-center cursor-pointer"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Run [R]"
              title="Restart [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-7 h-7.5 sm:w-9 sm:h-9 rounded bg-[#0e0c10]/85 hover:bg-[#1c1921] border border-white/15 text-stone-100 flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              title="Pause [P / Esc]"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-7 h-7.5 sm:w-9 sm:h-9 rounded bg-[#0e0c10]/85 hover:bg-[#1c1921] border border-white/15 text-stone-100 flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          </div>
        </div>

        {/* ETB Cash & Vitality Bars */}
        <div className="px-2.5 py-1.5 sm:px-3 sm:py-2 rounded bg-[#0e0c10]/85 border border-white/10 flex flex-col items-end gap-1 sm:gap-1.5 min-w-[148px] sm:min-w-[196px]">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-emerald-400">
              ETB
            </span>
            <span
              data-testid="hud-cash"
              className="font-mono-num text-base sm:text-xl font-bold text-emerald-400 leading-none"
            >
              {hud.cash.toLocaleString()}
            </span>
          </div>

          {/* Player Health */}
          <div className="w-full flex items-center gap-1.5 sm:gap-2">
            <span className="text-[9px] sm:text-[10px] font-bold tracking-wider text-stone-300 w-6 sm:w-7">
              HP
            </span>
            <div className="flex-1 h-1.5 sm:h-2 bg-stone-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-200"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono-num text-[10px] sm:text-[11px] text-stone-200 w-6 sm:w-7 text-right">
              {hud.hp}
            </span>
          </div>

          {/* Vehicle Armor / Hull when driving */}
          {hud.inVehicle && (
            <div className="w-full flex items-center gap-1.5 sm:gap-2">
              <span className="text-[9px] sm:text-[10px] font-bold tracking-wider text-amber-400 w-6 sm:w-7">
                CAR
              </span>
              <div className="flex-1 h-1.5 sm:h-2 bg-stone-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-200"
                  style={{ width: `${hullPct}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] sm:text-[11px] text-amber-300 w-6 sm:w-7 text-right">
                {hud.vehicleHull}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* TOP-CENTER: Hustle / Weyala Directional Arrow Indicator, Event Banners & Hijack Prompt */}
      <div className="fixed top-[164px] sm:top-4 left-1/2 -translate-x-1/2 w-max max-w-[92vw] flex flex-col items-center gap-1.5 sm:gap-2">
        {/* Directional Arrow Indicator for Hustle Pickups, Weyala Minibus Stops & Merkato Drop-Off */}
        {(() => {
          const isWeyalaMode = hud.weyalaActive && !hud.hustle.active;
          const arrowDeg = isWeyalaMode ? hud.weyalaArrowDeg : hud.hustle.arrowDeg;
          return (
            <div
              data-testid="hustle-arrow"
              className={`px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-lg border shadow-[0_6px_18px_rgba(0,0,0,0.65)] flex items-center gap-2 sm:gap-2.5 ${
                hud.hustle.active
                  ? 'bg-[#052e16]/92 border-emerald-400/80 text-emerald-100'
                  : isWeyalaMode
                    ? 'bg-[#0c1f30]/92 border-sky-400/80 text-sky-100'
                    : 'bg-[#0e0c10]/88 border-emerald-500/45 text-stone-100'
              }`}
            >
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border flex items-center justify-center shrink-0 ${
                  isWeyalaMode
                    ? 'bg-sky-500/20 border-sky-400/70'
                    : 'bg-emerald-500/20 border-emerald-400/70'
                }`}
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`w-4 h-4 ${isWeyalaMode ? 'text-sky-400' : 'text-emerald-400'}`}
                  style={{ transform: `rotate(${arrowDeg.toFixed(1)}deg)` }}
                >
                  <path
                    d="M12 3l6.5 15-6.5-3.8L5.5 18 12 3z"
                    fill="currentColor"
                    stroke="#052e16"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="flex flex-col leading-tight">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider ${
                      isWeyalaMode ? 'text-sky-300' : 'text-emerald-400'
                    }`}
                  >
                    {isWeyalaMode
                      ? `WEYALA LINE · ${hud.weyalaPassengers} PAX`
                      : hud.hustle.isMapsSynced
                        ? 'LIVE GPS ROUTE'
                        : hud.hustle.active
                          ? 'HUSTLE → MERKATO'
                          : hud.hustle.eligibleVehicle
                            ? 'GREEN PICKUP'
                            : 'HUSTLE (LADA/BAJAJ)'}
                  </span>
                  {!isWeyalaMode && hud.hustle.timeLeft !== null && (
                    <span
                      data-testid="hustle-timer"
                      className={`font-mono-num text-[10px] sm:text-xs font-extrabold px-1.5 py-0.2 rounded ${
                        hud.hustle.timeLeft <= 10
                          ? 'bg-red-500/90 text-white'
                          : 'bg-emerald-500/25 text-emerald-300'
                      }`}
                    >
                      {hud.hustle.timeLeft}s
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-stone-100">
                  <span className="truncate max-w-[140px] sm:max-w-[200px]">
                    {isWeyalaMode ? hud.weyalaNextStop : hud.hustle.targetLabel}
                  </span>
                  <span className="text-stone-400">&middot;</span>
                  <span className={`font-mono-num ${isWeyalaMode ? 'text-sky-300' : 'text-emerald-300'}`}>
                    {isWeyalaMode ? hud.weyalaDistance : hud.hustle.distanceMeters}m
                  </span>
                  <span className="text-stone-400">&middot;</span>
                  <span className="font-mono-num text-amber-300">
                    {isWeyalaMode
                      ? `${hud.weyalaStopsDone} Stops`
                      : `+ETB ${hud.hustle.reward.toLocaleString()}`}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {hud.bannerText && (
          <div className="px-3 py-1 sm:px-4 sm:py-1.5 rounded bg-[#0e0c10]/90 border border-amber-500/60 text-amber-300 font-display text-sm sm:text-lg tracking-wide shadow-lg text-center">
            {hud.bannerText}
          </div>
        )}
        {hud.nearbyVehiclePrompt && (
          <div className="px-3 py-1 sm:px-3.5 sm:py-1 rounded bg-[#0e0c10]/90 border border-white/20 text-stone-100 text-[11px] sm:text-xs font-semibold tracking-wide text-center">
            {hud.nearbyVehiclePrompt}
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Real-Time Addis Ababa District Mini-Map & Live Coordinates */}
      <div
        data-testid="hud-minimap"
        className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 flex flex-col gap-1 sm:gap-1.5 w-[116px] sm:w-[156px]"
      >
        <div
          className="relative w-[116px] h-[116px] sm:w-[156px] sm:h-[156px] rounded-md overflow-hidden border border-amber-500/40 shadow-[0_8px_24px_rgba(0,0,0,0.7)]"
          style={{
            backgroundColor: 'rgba(14, 12, 16, 0.9)',
          }}
        >
          <svg
            viewBox={`0 0 ${mapSize} ${mapSize}`}
            className="w-full h-full block"
            aria-label="Addis Ababa District Mini-Map"
          >
            {/* Entoto Ridge District (z < -68) */}
            <rect
              x={0}
              y={0}
              width={mapSize}
              height={entotoY}
              fill={
                hud.districtName === 'Entoto Ridge'
                  ? 'rgba(63, 125, 68, 0.42)'
                  : 'rgba(63, 125, 68, 0.2)'
              }
            />
            {/* Piazza Heritage District (x < -34, z >= -68) */}
            <rect
              x={0}
              y={entotoY}
              width={piazzaX}
              height={mapSize - entotoY}
              fill={
                hud.districtName === 'Piazza Heritage'
                  ? 'rgba(212, 141, 89, 0.38)'
                  : 'rgba(212, 141, 89, 0.16)'
              }
            />
            {/* Meskel Square District (-34 <= x <= 34, z >= -68) */}
            <rect
              x={piazzaX}
              y={entotoY}
              width={boleX - piazzaX}
              height={mapSize - entotoY}
              fill={
                hud.districtName === 'Meskel Square'
                  ? 'rgba(245, 158, 11, 0.2)'
                  : 'rgba(214, 181, 140, 0.08)'
              }
            />
            {/* Bole Avenue District (x > 34, z >= -68) */}
            <rect
              x={boleX}
              y={entotoY}
              width={mapSize - boleX}
              height={mapSize - entotoY}
              fill={
                hud.districtName === 'Bole Avenue'
                  ? 'rgba(59, 110, 140, 0.42)'
                  : 'rgba(59, 110, 140, 0.18)'
              }
            />

            {/* District Boundary Hairlines */}
            <line
              x1={0}
              y1={entotoY}
              x2={mapSize}
              y2={entotoY}
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line
              x1={piazzaX}
              y1={entotoY}
              x2={piazzaX}
              y2={mapSize}
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line
              x1={boleX}
              y1={entotoY}
              x2={boleX}
              y2={mapSize}
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />

            {/* Meskel Square Central Plaza */}
            <rect
              x={toMapCoord(-26)}
              y={toMapCoord(-26)}
              width={toMapCoord(26) - toMapCoord(-26)}
              height={toMapCoord(26) - toMapCoord(-26)}
              fill="rgba(214, 181, 140, 0.25)"
              stroke="rgba(245, 158, 11, 0.35)"
              strokeWidth="0.8"
            />

            {/* Avenue Grid */}
            {ROAD_COORDS.map((c) => {
              const p = toMapCoord(c);
              return (
                <g key={c}>
                  <line
                    x1={p}
                    y1={4}
                    x2={p}
                    y2={mapSize - 4}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="2.2"
                  />
                  <line
                    x1={4}
                    y1={p}
                    x2={mapSize - 4}
                    y2={p}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="2.2"
                  />
                </g>
              );
            })}

            {/* Addis Ababa Light Rail Median Corridor */}
            <line
              x1={toMapCoord(-104)}
              y1={toMapCoord(LIGHT_RAIL_Z)}
              x2={toMapCoord(104)}
              y2={toMapCoord(LIGHT_RAIL_Z)}
              stroke="#22c55e"
              strokeWidth="1.6"
              strokeDasharray="3 2"
            />
            {LIGHT_RAIL_STATIONS_X.map((sx) => (
              <rect
                key={`lrt_${sx}`}
                x={toMapCoord(sx) - 2}
                y={toMapCoord(LIGHT_RAIL_Z) - 2}
                width={4}
                height={4}
                fill="#10b981"
                stroke="#0e0c10"
                strokeWidth="0.6"
              />
            ))}

            {/* District Labels */}
            <text
              x={mapSize / 2}
              y={entotoY - 6}
              textAnchor="middle"
              fill="rgba(231, 229, 228, 0.78)"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1.2"
            >
              ENTOTO
            </text>
            <text
              x={piazzaX / 2}
              y={entotoY + 12}
              textAnchor="middle"
              fill="rgba(110, 231, 183, 0.85)"
              fontSize="6.8"
              fontWeight="700"
              letterSpacing="0.8"
            >
              MERKATO
            </text>
            <text
              x={piazzaX / 2}
              y={mapSize - 8}
              textAnchor="middle"
              fill="rgba(254, 215, 170, 0.78)"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1"
            >
              PIAZZA
            </text>
            <text
              x={(piazzaX + boleX) / 2}
              y={mapSize - 8}
              textAnchor="middle"
              fill="rgba(253, 230, 138, 0.85)"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1"
            >
              MESKEL
            </text>
            <text
              x={(boleX + mapSize) / 2}
              y={mapSize - 8}
              textAnchor="middle"
              fill="rgba(186, 230, 253, 0.78)"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1"
            >
              BOLE
            </text>

            {/* Synced Real Google Maps Polyline */}
            {hud.mapsRoutePath.length > 1 && (
              <polyline
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={hud.mapsRoutePath
                  .map((pt) => `${toMapCoord(pt.x)},${toMapCoord(pt.z)}`)
                  .join(' ')}
              />
            )}

            {/* Live Blips */}
            {hud.blips.map((b, i) => {
              const bx = toMapCoord(b.x);
              const bz = toMapCoord(b.z);
              if (b.kind === 'light_rail') {
                return (
                  <rect
                    key={`lr_${i}`}
                    x={bx - 5.5}
                    y={bz - 1.8}
                    width={11}
                    height={3.6}
                    rx={1}
                    fill="#f8fafc"
                    stroke="#16a34a"
                    strokeWidth="1.1"
                  />
                );
              }
              if (b.kind === 'minibus_stop') {
                return (
                  <rect
                    key={`mb_${i}`}
                    x={bx - 2.6}
                    y={bz - 2.6}
                    width={5.2}
                    height={5.2}
                    fill="#38bdf8"
                    stroke="#0e0c10"
                    strokeWidth="0.9"
                  />
                );
              }
              if (b.kind === 'garage') {
                return (
                  <polygon
                    key={`gr_${i}`}
                    points={`${bx},${bz - 3.6} ${bx + 3.6},${bz} ${bx},${bz + 3.6} ${bx - 3.6},${bz}`}
                    fill="#f59e0b"
                    stroke="#0e0c10"
                    strokeWidth="0.9"
                  />
                );
              }
              if (b.kind === 'maps_target') {
                return (
                  <g key={`mt_${i}`} transform={`translate(${bx}, ${bz})`}>
                    <circle r="5.4" fill="#06b6d4" stroke="#ecfeff" strokeWidth="1.8" />
                  </g>
                );
              }
              if (b.kind === 'hustle_dropoff') {
                return (
                  <g key={`hd_${i}`} transform={`translate(${bx}, ${bz})`}>
                    <circle r="5.4" fill="#22c55e" stroke="#facc15" strokeWidth="1.8" />
                  </g>
                );
              }
              if (b.kind === 'hustle_pickup') {
                return (
                  <circle
                    key={`hp_${i}`}
                    cx={bx}
                    cy={bz}
                    r="3.8"
                    fill="#22c55e"
                    stroke="#ecfdf5"
                    strokeWidth="1.1"
                  />
                );
              }
              if (b.kind === 'mission') {
                return (
                  <g key={`m_${i}`} transform={`translate(${bx}, ${bz})`}>
                    <circle r="4.8" fill="#facc15" stroke="#0e0c10" strokeWidth="1.5" />
                  </g>
                );
              }
              if (b.kind === 'police') {
                return (
                  <circle
                    key={`p_${i}`}
                    cx={bx}
                    cy={bz}
                    r="3.2"
                    fill="#ef4444"
                    stroke="#3b82f6"
                    strokeWidth="1.2"
                  />
                );
              }
              return <circle key={`pk_${i}`} cx={bx} cy={bz} r="2.2" fill="#10b981" />;
            })}

            {/* Player Arrow (Real-Time X, Z & Heading) */}
            <g
              data-testid="minimap-player"
              transform={`translate(${px}, ${pz}) rotate(${playerDeg})`}
            >
              <polygon
                points="0,-6.5 4.8,5.2 0,2.5 -4.8,5.2"
                fill="#ffffff"
                stroke="#0e0c10"
                strokeWidth="1.4"
              />
            </g>
          </svg>
        </div>

        {/* Active District, Live X/Z & Real Addis GPS Coordinate Readout */}
        <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-[#0e0c10]/88 border border-white/10 flex flex-col gap-0.5 text-[10px] sm:text-[11px] leading-tight">
          <div className="flex items-center justify-between gap-1">
            <span className="font-semibold text-amber-400 truncate">{hud.districtName}</span>
            <span
              data-testid="hud-coords"
              className="font-mono-num text-stone-300 shrink-0 text-[9px] sm:text-[10px]"
            >
              X {Math.round(hud.playerX)} &middot; Z {Math.round(hud.playerZ)}
            </span>
          </div>
          <span
            data-testid="hud-gps"
            className="font-mono-num text-[9px] sm:text-[10px] text-emerald-300/90 truncate"
          >
            {formatLatLngShort(hud.gpsLat, hud.gpsLng)}
          </span>
        </div>
      </div>

      {/* BOTTOM-RIGHT: Speedometer & Vehicle Readout */}
      <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded bg-[#0e0c10]/85 border border-white/10 flex flex-col items-end min-w-[136px] sm:min-w-[168px]">
        <div className="flex items-center gap-1.5">
          {hud.camouflageActive && (
            <span
              data-testid="hud-camo-badge"
              className="px-1.5 py-0.2 rounded bg-sky-500/20 border border-sky-400/60 text-[9px] font-extrabold tracking-wider text-sky-300"
            >
              CAMO
            </span>
          )}
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-amber-400">
            {hud.vehicleName}
          </span>
        </div>

        {hud.inVehicle ? (
          <>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span
                data-testid="hud-speed"
                className="font-mono-num text-2xl sm:text-3xl font-bold text-stone-100 leading-none"
              >
                {hud.speedKmh}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-stone-400">KM/H</span>
            </div>

            <div className="w-full mt-1 sm:mt-1.5 flex items-center gap-2">
              <span className="text-[9px] sm:text-[10px] font-bold text-sky-400">NOS</span>
              <div className="flex-1 h-1.5 bg-stone-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-[width] duration-100"
                  style={{ width: `${hud.nitro}%` }}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-medium text-stone-300">
            <span className="sm:hidden">{hud.districtName} · Free Roam</span>
            <span className="hidden sm:inline">E / Click Pulse &middot; F Hijack</span>
          </div>
        )}
      </div>
    </div>
  );
};
