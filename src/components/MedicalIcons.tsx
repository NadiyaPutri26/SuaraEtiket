import type { WaktuMakan } from '../types';

export function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="6.5" fill="#f59e0b" stroke="#78350f" />
      <path
        d="M18 4v4M18 28v4M4 18h4M28 18h4M8.1 8.1l2.8 2.8M25.1 25.1l2.8 2.8M27.9 8.1l-2.8 2.8M10.9 25.1l-2.8 2.8"
        stroke="#78350f"
      />
    </svg>
  );
}

export function CloudIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="22" cy="12" r="5" fill="#facc15" stroke="#854d0e" />
      <path
        d="M10 27h16a5 5 0 0 0 .9-9.9 7 7 0 0 0-13.5-1.5A5 5 0 0 0 10 27Z"
        fill="#e0f2fe"
        stroke="#1e3a8a"
      />
    </svg>
  );
}

export function MoonIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M26.5 22A9.8 9.8 0 1 1 14 9.5a8 8 0 0 0 12.5 12.5Z"
        fill="#a5b4fc"
        stroke="#312e81"
      />
    </svg>
  );
}

export function PlateIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="19" r="9.5" fill="#fef3c7" stroke="#111817" />
      <path d="M5 8v8a2.5 2.5 0 0 0 2.5 2.5V28" stroke="#111817" />
      <path d="M30 8v20M30 8c-2.6 0-3 4.2-3 6.8h3" stroke="#111817" />
    </svg>
  );
}

export function ClockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 36"
      fill="none"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="11" fill="#e6f0f0" stroke="#111817" />
      <path d="M18 11v7.5l5 3" stroke="#134e52" />
    </svg>
  );
}

export function WaktuMakanBadge({ waktu }: { waktu: WaktuMakan }) {
  const isSesudah = waktu === 'sesudah';
  const label =
    waktu === 'sesudah'
      ? 'SESUDAH MAKAN'
      : waktu === 'sebelum'
        ? 'SEBELUM MAKAN'
        : 'SAAT MAKAN';

  return (
    <div className="meal-indicator">
      {isSesudah ? <PlateIcon className="icon-md" /> : <ClockIcon className="icon-md" />}
      <span>{label}</span>
    </div>
  );
}
