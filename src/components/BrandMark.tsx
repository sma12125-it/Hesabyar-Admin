export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" className="fill-teal-700 dark:fill-teal-600" />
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
