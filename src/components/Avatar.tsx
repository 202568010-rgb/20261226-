import { useState } from 'react';
import { isSafeImageUrl } from '../lib/format';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

const BG_PALETTE = [
  'bg-slate-800 text-white',
  'bg-blue-700 text-white',
  'bg-teal-700 text-white',
  'bg-indigo-700 text-white',
  'bg-slate-600 text-white',
];

function getColorClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % BG_PALETTE.length;
  }
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export function Avatar({ name, src, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = !failed && isSafeImageUrl(src) ? src : null;
  const initials = (name || '사').slice(0, 2);

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={`${name} 프로필`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 border border-[#E5E7EB]`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} ${getColorClass(name)} rounded-full flex items-center justify-center font-semibold shrink-0 select-none`}
      aria-label={`${name} 프로필`}
    >
      {initials}
    </div>
  );
}
