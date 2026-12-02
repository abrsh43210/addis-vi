import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenCampaign: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart, onOpenCampaign }) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8 md:p-12">
      {/* Measured subtle left-edge contrast scrim so typography stays crisp against golden sky */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0e0c10]/70 via-[#0e0c10]/25 to-transparent"
      />

      {/* Top/Mid-Left Title Lockup */}
      <div className="relative z-10 max-w-xl mt-4 sm:mt-6 md:mt-12 pointer-events-auto">
        {/* Bespoke Inline SVG ADDIS VI Emblem */}
        <svg
          viewBox="0 0 460 155"
          className="w-full max-w-[330px] sm:max-w-[430px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
          role="img"
          aria-label="ADDIS VI"
        >
          {/* Ethiopian geometric ribbon motif */}
          <rect x="4" y="8" width="96" height="6" fill="#15803d" />
          <rect x="104" y="8" width="96" height="6" fill="#f59e0b" />
          <rect x="204" y="8" width="96" height="6" fill="#dc2626" />

          {/* Main Display Wordmark */}
          <text
            x="2"
            y="102"
            fill="#fafaf9"
            fontFamily="Anton, Impact, sans-serif"
            fontSize="94"
            letterSpacing="4"
            stroke="#0e0c10"
            strokeWidth="6"
            paintOrder="stroke fill"
          >
            ADDIS
          </text>

          {/* VI Numeral Emblem Box */}
          <g transform="translate(262, 24)">
            <polygon
              points="12,0 132,0 120,86 0,86"
              fill="#f59e0b"
              stroke="#0e0c10"
              strokeWidth="5"
            />
            <polygon
              points="20,8 122,8 112,78 10,78"
              fill="none"
              stroke="#0e0c10"
              strokeWidth="2.5"
            />
            <text
              x="66"
              y="66"
              textAnchor="middle"
              fill="#0e0c10"
              fontFamily="Anton, Impact, sans-serif"
              fontSize="62"
              letterSpacing="2"
            >
              VI
            </text>
          </g>

          {/* Subtitle */}
          <text
            x="4"
            y="138"
            fill="#f59e0b"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="16"
            fontWeight="700"
            letterSpacing="5"
            stroke="#0e0c10"
            strokeWidth="3"
            paintOrder="stroke fill"
          >
            MESKEL SQUARE · BOLE · PIAZZA
          </text>
        </svg>

        <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-6 py-3.5 sm:px-8 bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#0e0c10] font-bold text-sm sm:text-base tracking-wide uppercase rounded-md shadow-[0_8px_24px_rgba(0,0,0,0.6)] transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
          >
            Start Free Roam
          </button>

          <button
            type="button"
            data-testid="btn-title-campaign"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCampaign();
            }}
            className="px-5 py-3.5 bg-[#16131a]/90 hover:bg-[#231f2a] border border-amber-400/65 text-amber-300 font-bold text-sm sm:text-base tracking-wide uppercase rounded-md shadow-[0_8px_24px_rgba(0,0,0,0.5)] cursor-pointer whitespace-nowrap shrink-0"
          >
            5-Act Ops
          </button>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint Line */}
      <div className="relative z-10 flex items-center justify-between text-[11px] sm:text-xs md:text-sm text-stone-200/90 font-medium hud-stroke">
        <p className="tracking-wide sm:hidden">
          Left Stick Move/Steer &middot; Right Pad Sprint/Nitro, Enter Car, Jump/Gas, Pulse/Brake
        </p>
        <p className="hidden sm:block tracking-wide">
          WASD Move &middot; F Enter Car &middot; Space Jump/Brake &middot; Shift Nitro &middot; E Pulse &middot; H Horn &middot; Q Radio
        </p>
      </div>
    </div>
  );
};
