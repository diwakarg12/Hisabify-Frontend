import React from 'react';
import { FaStar, FaTrashAlt, FaUserClock, FaUserSecret } from 'react-icons/fa';
import Avatar from '../Primitives/Avatar';

// One row in Manage members (#11, Tailwind).
// kind: 'member' | 'pending' | 'guest'
const fullName = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.name || 'User';

const Pill = ({ tone, icon: Icon, children }) => {
  const tones = {
    brand: 'bg-[var(--brand-light)] text-[var(--brand)] border-[var(--brand)]/30',
    muted: 'bg-[var(--surface-2)] text-[var(--text-secondary)] border-[var(--border)]',
    warning: 'bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning)]/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[11px] font-semibold ${tones[tone]}`}
    >
      {Icon && <Icon className="w-2.5 h-2.5" />}
      {children}
    </span>
  );
};

const Members = ({ user, kind = 'member', owner, currentUserId, canManage, onRemove }) => {
  const isOwner = kind === 'member' && String(user._id) === String(owner);
  const isMe = kind === 'member' && currentUserId && String(user._id) === String(currentUserId);
  const name = kind === 'guest' ? user.name : fullName(user);

  let removeLabel = null;
  if (canManage && kind === 'member' && !isOwner) removeLabel = `Remove ${name} from the group`;
  if (canManage && kind === 'pending') removeLabel = `Cancel the invitation to ${name}`;
  if (canManage && kind === 'guest') removeLabel = `Remove guest ${name}`;

  return (
    <li className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--surface-1)] border border-[var(--border)]">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar
          src={kind === 'guest' ? undefined : user.profile}
          name={name}
          size="md"
          tone={kind === 'guest' ? 'muted' : kind === 'pending' ? 'warning' : 'brand'}
        />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
            {name}
            {isMe && <span className="ml-1 text-xs font-medium text-[var(--text-secondary)]">(you)</span>}
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate">
            {kind === 'guest' ? 'Guest (no account)' : user.email}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {kind === 'member' &&
          (isOwner ? (
            <Pill tone="brand" icon={FaStar}>
              Owner
            </Pill>
          ) : (
            <Pill tone="muted">Member</Pill>
          ))}
        {kind === 'pending' && (
          <Pill tone="warning" icon={FaUserClock}>
            Pending
          </Pill>
        )}
        {kind === 'guest' && (
          <Pill tone="muted" icon={FaUserSecret}>
            Guest
          </Pill>
        )}
        {removeLabel && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            title={removeLabel}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--negative)] bg-[var(--negative-bg)] border border-[var(--negative)]/30 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--negative)]"
          >
            <FaTrashAlt className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </li>
  );
};

export default Members;
