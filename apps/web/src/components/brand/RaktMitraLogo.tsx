import React from 'react';

interface RaktMitraLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function RaktMitraLogo({
  size = 38,
  showWordmark = true,
  className = '',
}: RaktMitraLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="RaktMitra Logo"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="rmDropGrad" x1="16" y1="8" x2="48" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        {/* Outer precision blood-drop silhouette */}
        <path
          d="M32 5C32 5 11 27.2 11 40.5C11 52.1 20.4 60 32 60C43.6 60 53 52.1 53 40.5C53 27.2 32 5 32 5Z"
          fill="url(#rmDropGrad)"
        />
        {/* Subtle dark-blue connection ring */}
        <circle cx="32" cy="41" r="12.5" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.5" />
        {/* Network connection lines inside the drop */}
        <path
          d="M24 44L32 32L40 44M24 44H40"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Three interconnected life nodes (Donor - Platform - Patient/Hospital) */}
        <circle cx="32" cy="31" r="3.4" fill="#FFFFFF" />
        <circle cx="23.5" cy="44.5" r="3.2" fill="#93C5FD" stroke="#0F2942" strokeWidth="1.2" />
        <circle cx="40.5" cy="44.5" r="3.2" fill="#FFFFFF" stroke="#0F2942" strokeWidth="1.2" />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Rakt<span className="text-red-700 dark:text-red-400">Mitra</span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-900 dark:text-blue-300">
            Emergency Blood Grid
          </span>
        </span>
      )}
    </span>
  );
}
