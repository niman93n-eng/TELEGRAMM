import type { RoomOut, UserOut } from './types';

export function formatTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

export function formatShortDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function formatFullDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function getDayKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'unknown';
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatDaySeparator(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);

  if (diffDays === 0) return 'امروز';
  if (diffDays === 1) return 'دیروز';

  return new Intl.DateTimeFormat('fa-IR', {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  }).format(date);
}

export function formatRoomTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);

  if (diffDays === 0) return formatTime(isoString);
  if (diffDays === 1) return 'دیروز';
  return formatShortDate(isoString);
}

export function getRoomTitle(room: RoomOut, currentUserId: number): string {
  if (room.is_direct) {
    const peer = room.members.find((m) => m.id !== currentUserId);
    if (peer) return peer.display_name || peer.username;
    if (room.members.length > 0) return room.members[0].display_name || room.members[0].username;
    return room.name || 'گفتگوی مستقیم';
  }
  return room.name || 'گروه بدون نام';
}

export function getDirectPeer(room: RoomOut, currentUserId: number): UserOut | null {
  if (!room.is_direct) return null;
  return room.members.find((m) => m.id !== currentUserId) ?? room.members[0] ?? null;
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '؟';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 1).toUpperCase();
  }
  const first = parts[0].slice(0, 1);
  const second = parts[1].slice(0, 1);
  // Persian characters join nicely with a thin space when separate initials are displayed
  const isPersian = /[\u0600-\u06FF]/.test(first + second);
  return isPersian ? `${first}\u200C${second}` : `${first}${second}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-[#e2efec] text-[#0f5b4e] dark:bg-[#19302a] dark:text-[#7bc7b7]',
  'bg-[#e7ecf2] text-[#2c4a6b] dark:bg-[#1c2836] dark:text-[#8cb2d9]',
  'bg-[#f1ece2] text-[#6b522c] dark:bg-[#2f281c] dark:text-[#d8be90]',
  'bg-[#ebe9f2] text-[#4b4270] dark:bg-[#252236] dark:text-[#b4acd9]',
  'bg-[#edf0e5] text-[#48592b] dark:bg-[#242c1a] dark:text-[#b3c792]',
  'bg-[#f2e8e6] text-[#733f36] dark:bg-[#31211e] dark:text-[#d9a299]',
] as const;

export function getAvatarTone(seed: string | number): string {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function formatMemberCount(count: number): string {
  return `${new Intl.NumberFormat('fa-IR').format(count)} عضو`;
}
