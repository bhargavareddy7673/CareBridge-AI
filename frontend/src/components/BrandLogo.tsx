import React from 'react';

export function BrandLogo({
  variant = 'dark',
  showSubtitle = false,
}: {
  variant?: 'light' | 'dark';
  showSubtitle?: boolean;
}) {
  const titleColor = variant === 'light' ? 'text-white' : 'text-[#0a1f3d]';
  const accentColor = variant === 'light' ? 'text-teal-300' : 'text-teal-700';
  const subColor = variant === 'light' ? 'text-slate-300' : 'text-slate-500';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Custom CareBridge AI emblem: Global globe arc + medical cross + ascending bridge arrow */}
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={variant === 'light' ? '#12315c' : '#0a1f3d'}
        />
        {/* Global horizon / meridian arc */}
        <path
          d="M7 22.5C11.2 17.5 16.5 15.5 22.5 15.5C25.2 15.5 27.4 16 29 16.8"
          stroke="#5eead4"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="18" cy="18" r="11" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
        {/* Medical cross */}
        <path
          d="M11.5 11.5V16.5M9 14H14"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Upward career advancement bridge arrow */}
        <path
          d="M17 24.5L25.5 15.5M25.5 15.5H20.5M25.5 15.5V20.5"
          stroke="#14b8a6"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <span className="flex flex-col">
        <span className={`text-base font-bold tracking-tight leading-none whitespace-nowrap ${titleColor}`}>
          CareBridge <span className={accentColor}>AI</span>
        </span>
        {showSubtitle && (
          <span className={`mt-0.5 hidden sm:block text-[11px] font-medium leading-none whitespace-nowrap ${subColor}`}>
            Global Healthcare Mobility
          </span>
        )}
      </span>
    </span>
  );
}
