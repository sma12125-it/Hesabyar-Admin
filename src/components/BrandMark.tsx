import { useId } from 'react';

export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  const gradientId = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0d9488" />
          <stop offset="0.55" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill={`url(#${gradientId})`} />
      <path
        d="M11 23.5V15.5M18 23.5V11.5M25 23.5V18"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M9.5 26.5H26.5" stroke="white" strokeOpacity="0.65" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
