import React from 'react';
import { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isVictory = hud.phase === 'gameover' && hud.outcome === 'victory';
  const isBusted = hud.phase === 'gameover' && hud.outcome === 'busted';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#0e0c10]/78"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div className="w-full max-w-md rounded-lg bg-[#16131a] border border-amber-500/35 p-7 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
          <span>ADDIS VI</span>
          <span aria-hidden="true">&middot;</span>
          <span>{hud.districtName}</span>
        </div>

        <h2
          id="modal-heading"
          className={`mt-2 font-display text-4xl tracking-wide ${
            isBusted
              ? 'text-red-500'
              : isVictory
                ? 'text-emerald-400'
                : 'text-stone-100'
          }`}
        >
          {hud.phase === 'paused'
            ? 'PAUSED'
            : isVictory
              ? 'ADDIS KINGPIN'
              : 'BUSTED'}
        </h2>

        <p className="mt-1.5 text-sm text-stone-300">
          {hud.phase === 'paused'
            ? 'Catch your breath over buna before diving back into Addis traffic.'
            : isVictory
              ? 'You cleared every contract from Meskel Square to Entoto Ridge.'
              : 'Federal units pinned down your run. Ready for another round?'}
        </p>

        <div className="mt-3 inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#0e0c10] border border-white/10 text-xs">
          <span className="text-stone-400">Street Rank:</span>
          <span className="font-bold text-sky-300">{hud.reputationTitle}</span>
          <span className="font-mono-num text-stone-400">({hud.reputationPoints} REP)</span>
        </div>

        {/* 3 Tabular Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded bg-[#0e0c10] border border-white/10 px-3 py-2.5">
            <div className="text-[11px] font-medium text-stone-400">Birr Earned</div>
            <div className="mt-1 font-mono-num text-base font-bold text-emerald-400">
              {hud.cash.toLocaleString()}
            </div>
          </div>

          <div className="rounded bg-[#0e0c10] border border-white/10 px-3 py-2.5">
            <div className="text-[11px] font-medium text-stone-400">Contracts</div>
            <div className="mt-1 font-mono-num text-base font-bold text-stone-100">
              {hud.contractsCompleted}/{hud.totalContracts}
            </div>
          </div>

          <div className="rounded bg-[#0e0c10] border border-white/10 px-3 py-2.5">
            <div className="text-[11px] font-medium text-stone-400">Peak Stars</div>
            <div className="mt-1 font-mono-num text-base font-bold text-amber-400">
              {hud.peakStars}/5
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {hud.phase === 'paused' ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="w-full py-3 rounded bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0e0c10] font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors"
            >
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-full py-3 rounded bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0e0c10] font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors"
            >
              Play Again
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="py-2.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs uppercase tracking-wider cursor-pointer transition-colors"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onTitle();
              }}
              className="py-2.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-100 font-semibold text-xs uppercase tracking-wider cursor-pointer transition-colors"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
