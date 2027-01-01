'use client';

import { getAvatarTone, getInitials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Users } from 'lucide-react';

interface AvatarProps {
  name: string;
  seed?: string | number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  isOnline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-xl',
};

export function Avatar({
  name,
  seed,
  size = 'md',
  isGroup = false,
  isOnline = false,
  className,
}: AvatarProps) {
  const tone = getAvatarTone(seed ?? name);
  const initials = getInitials(name);

  return (
    <div className={cn('relative inline-flex shrink-0 select-none', className)}>
      <div
        className={cn(
          'flex items-center justify-center rounded-full font-semibold tracking-tight',
          SIZE_CLASSES[size],
          isGroup
            ? 'bg-[var(--surface-active)] text-[var(--accent)]'
            : tone
        )}
        aria-hidden="true"
      >
        {isGroup ? (
          <Users className={size === 'xs' ? 'h-3.5 w-3.5' : size === 'lg' || size === 'xl' ? 'h-6 w-6' : 'h-4 w-4'} />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      {isOnline && (
        <span
          className="absolute bottom-0 left-0 block h-2.5 w-2.5 rounded-full bg-emerald-600 ring-2 ring-[var(--surface)]"
          title="آنلاین"
          aria-label="آنلاین"
        />
      )}
    </div>
  );
}
