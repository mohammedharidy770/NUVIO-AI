import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';

export function UserAvatar({
  src,
  name,
  size = 'md',
  className = '',
}: {
  src?: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dimClass =
    size === 'xl'
      ? 'w-20 h-20 text-2xl'
      : size === 'lg'
        ? 'w-12 h-12 text-base'
        : size === 'sm'
          ? 'w-8 h-8 text-xs'
          : 'w-10 h-10 text-sm';

  const initial = (name || '').trim().charAt(0).toUpperCase();

  if (src && !failed) {
    return (
      <div
        className={`${dimClass} rounded-full overflow-hidden border-2 border-[#dc2626]/40 dark:border-[#ef4444]/45 bg-[#f3f4f6] dark:bg-[#1a1a1a] shrink-0 ${className}`}
      >
        <img
          src={src}
          alt={name || 'User Avatar'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dimClass} rounded-full bg-gradient-to-br from-[#dc2626]/15 to-[#ef4444]/5 border border-[#dc2626]/30 dark:border-[#ef4444]/30 flex items-center justify-center font-bold text-[#dc2626] dark:text-[#ef4444] shrink-0 ${className}`}
    >
      {initial ? <span>{initial}</span> : <User className="w-4 h-4" />}
    </div>
  );
}
