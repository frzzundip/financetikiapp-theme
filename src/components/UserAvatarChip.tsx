import { useAuth } from '../context/AuthContext';
import { MarqueeText } from './MarqueeText';

interface UserAvatarChipProps {
  uid?: string | null;
  username?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm';
  showName?: boolean;
  className?: string;
  nameClassName?: string;
}

const FALLBACK_COLORS = [
  'bg-blue-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-indigo-600',
  'bg-teal-600',
  'bg-rose-600',
  'bg-cyan-600',
  'bg-violet-600',
  'bg-sky-600',
  'bg-fuchsia-600',
];

export function getAvatarInitials(label: string): string {
  const clean = label.trim().replace(/^@+/, '');
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function getAvatarColorClass(seed: string): string {
  const clean = seed.trim().toLowerCase() || 'tiki';
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export function InitialsAvatar({
  name,
  seed,
  className = 'w-9 h-9 text-xs',
}: {
  name: string;
  seed?: string;
  className?: string;
}) {
  const label = (name || seed || 'TIKI').trim();
  const colorSeed = (seed || name || 'tiki').trim();
  return (
    <span
      aria-label={label}
      className={`${className} rounded-full ${getAvatarColorClass(colorSeed)} text-white font-bold inline-flex items-center justify-center shrink-0 leading-none select-none`}
    >
      {getAvatarInitials(label)}
    </span>
  );
}

/**
 * Google Drive–style circular profile photo chip + account name used in
 * "Update terakhir ... oleh [Foto + Nama]" notes across the app.
 */
export function UserAvatarChip({
  uid,
  username,
  name,
  size = 'xs',
  showName = true,
  className = '',
  nameClassName = 'font-semibold text-slate-800',
}: UserAvatarChipProps) {
  const { resolveUserAvatar, sessionUser } = useAuth();
  const displayName = (name || username || 'Pengguna TIKI').trim();

  const resolved = resolveUserAvatar({ uid, username, name: displayName });
  const isCurrentUser =
    Boolean(sessionUser) &&
    ((uid && (sessionUser?.id === uid || sessionUser?.googleUid === uid)) ||
      (username && sessionUser?.username.toLowerCase() === username.toLowerCase()) ||
      sessionUser?.displayName.trim().toLowerCase() === displayName.toLowerCase());

  const avatarUrl =
    resolved?.avatarUrl ||
    (isCurrentUser ? sessionUser?.avatarUrl || sessionUser?.googleAvatarUrl : undefined);

  const dimClass = size === 'sm' ? 'w-5 h-5 text-[9px]' : 'w-4 h-4 text-[8px]';

  return (
    <span className={`inline-flex items-center gap-1.5 align-middle min-w-0 ${className}`}>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={displayName}
          referrerPolicy="no-referrer"
          className={`${dimClass} rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0 shadow-[0_0_0_1px_rgba(255,255,255,0.8)]`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`${dimClass} rounded-full ${getAvatarColorClass(displayName)} text-white font-bold inline-flex items-center justify-center shrink-0 leading-none`}
        >
          {getAvatarInitials(displayName)}
        </span>
      )}
      {showName && (
        <MarqueeText className={`min-w-0 flex-1 ${nameClassName}`} title={displayName}>
          {displayName}
        </MarqueeText>
      )}
    </span>
  );
}
