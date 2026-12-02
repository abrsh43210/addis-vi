import React from 'react';
import { CONTRACT_MISSIONS } from '../game/cityLayout';
import { HudSnapshot, MissionPillar } from '../game/types';

interface MissionsModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onSelectMission: (index: number) => void;
}

const PILLAR_COLORS: Record<MissionPillar, string> = {
  traffic: 'border-amber-400/50 text-amber-300 bg-amber-500/15',
  light_rail: 'border-emerald-400/50 text-emerald-300 bg-emerald-500/15',
  minibus: 'border-sky-400/50 text-sky-300 bg-sky-500/15',
  marketplace: 'border-orange-400/50 text-orange-300 bg-orange-500/15',
  pursuit: 'border-red-400/50 text-red-300 bg-red-500/15',
};

export const MissionsModal: React.FC<MissionsModalProps> = ({
  open,
  hud,
  onClose,
  onSelectMission,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#0e0c10]/85 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Addis Story Missions & Ops"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-lg bg-[#16131a] border border-amber-500/40 shadow-[0_24px_64px_rgba(0,0,0,0.9)] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#100e14]">
          <div>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-amber-400">
              <span>ADDIS VI</span>
              <span aria-hidden="true">&middot;</span>
              <span>5-ACT SYNDICATE CAMPAIGN</span>
            </div>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl tracking-wide text-stone-100">
              ADDIS OPS BOARD
            </h2>
          </div>

          <button
            type="button"
            data-testid="btn-close-missions"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-white/15 text-stone-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Summary Strip: District Reputation, Active Transit Camo & Systems */}
        <div className="px-4 py-2.5 sm:px-6 bg-[#0e0c10] border-b border-white/10 grid grid-cols-3 gap-2 sm:gap-3 text-xs">
          <div className="rounded bg-[#16131a] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Street Rank</div>
            <div className="mt-0.5 font-bold text-amber-300 truncate">{hud.reputationTitle}</div>
            <div className="font-mono-num text-[10px] text-stone-400">
              {hud.reputationPoints} REP
            </div>
          </div>

          <div className="rounded bg-[#16131a] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Contracts</div>
            <div className="mt-0.5 font-mono-num font-bold text-emerald-400">
              {hud.contractsCompleted} / {hud.totalContracts} Clear
            </div>
            <div className="font-mono-num text-[10px] text-stone-400">
              {hud.hustle.hustlesCompleted} Hustles
            </div>
          </div>

          <div className="rounded bg-[#16131a] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-stone-400">Street Cover</div>
            <div
              className={`mt-0.5 font-bold truncate ${
                hud.camouflageActive ? 'text-sky-300' : 'text-stone-300'
              }`}
            >
              {hud.camouflageActive ? 'Transit Camo ON' : 'Exposed Ride'}
            </div>
            <div className="text-[10px] text-stone-400 truncate">
              {hud.weyalaActive ? `${hud.weyalaPassengers} Pax Aboard` : 'Lada / Minibus / Bajaj'}
            </div>
          </div>
        </div>

        {/* Scrollable 5-Act Cards */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3">
          {CONTRACT_MISSIONS.map((m) => {
            const isActive = m.index === hud.missionIndex;
            const isCompleted = m.index < hud.contractsCompleted;

            return (
              <div
                key={m.index}
                data-testid={`mission-card-${m.index}`}
                className={`rounded-md p-3.5 sm:p-4 border transition-colors ${
                  isActive
                    ? 'bg-[#1e1924] border-amber-400/70'
                    : 'bg-[#100e14] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-extrabold text-amber-400">
                      {m.actLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${PILLAR_COLORS[m.pillar]}`}
                    >
                      {m.pillarLabel}
                    </span>
                    {isActive && (
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-[#0e0c10] text-[10px] font-extrabold uppercase tracking-wider">
                        Active
                      </span>
                    )}
                    {isCompleted && !isActive && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                        Cleared
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 font-mono-num text-xs">
                    <span className="font-bold text-emerald-400">
                      +ETB {m.reward.toLocaleString()}
                    </span>
                    <span className="text-stone-500">&middot;</span>
                    <span className="text-stone-300">{m.timeLimit}s</span>
                  </div>
                </div>

                <h3 className="mt-1.5 font-display text-xl tracking-wide text-stone-100">
                  {m.title}
                </h3>
                <div className="text-[11px] font-semibold text-amber-200/80">{m.district}</div>

                <p className="mt-1.5 text-xs text-stone-300 leading-relaxed">{m.description}</p>

                <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-white/10">
                  <p className="text-[11px] text-stone-400 italic">Tip: {m.localTip}</p>

                  <button
                    type="button"
                    data-testid={`btn-launch-mission-${m.index}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectMission(m.index);
                    }}
                    className={`shrink-0 px-3.5 py-2 rounded font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-amber-400 hover:bg-amber-300 text-[#0e0c10]'
                        : 'bg-stone-800 hover:bg-amber-400 hover:text-[#0e0c10] text-stone-100 border border-white/15'
                    }`}
                  >
                    {isActive ? 'Stage / Retry Act' : 'Launch Act'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
