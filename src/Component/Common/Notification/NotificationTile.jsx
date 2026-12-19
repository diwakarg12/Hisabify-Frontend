import React from 'react';
import Avatar from '../Primitives/Avatar';
import { FaExchangeAlt } from 'react-icons/fa';

const formatTimeAgo = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

// Readable badge text for actions added in #12 (others show as stored).
const BADGE_LABELS = { LEFT: 'LEFT GROUP', OWNER_CHANGED: 'NEW OWNER' };

const NotificationTile = ({
  message,
  title,
  action,
  sender,
  createdAt,
  isRead,
  amount,
  item,
  teamName,
  adderName,
  time,
}) => {
  const senderName = sender
    ? `${sender.firstName} ${sender.lastName || ''}`.trim()
    : adderName || 'Group Member';

  const actionText = action || (amount ? 'ADDED' : 'UPDATED');
  const displayMessage =
    message ||
    `${teamName ? `${teamName}: ` : ''}${senderName} ${
      amount ? `added ₹${amount} for ${item}` : 'updated an expense'
    }`;
  const displayTime = createdAt ? formatTimeAgo(createdAt) : time || 'recently';

  const getBadgeColor = () => {
    if (actionText === 'ADDED') return 'bg-[var(--positive-bg)] text-[var(--positive)] border-[var(--positive)]/30';
    if (actionText === 'UPDATED') return 'bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/30';
    if (actionText === 'DELETED') return 'bg-[var(--negative-bg)] text-[var(--negative)] border-[var(--negative)]/30';
    if (actionText === 'SETTLED') return 'bg-[var(--positive-bg)] text-[var(--positive)] border-[var(--positive)]/30';
    if (actionText === 'OWNER_CHANGED') return 'bg-[var(--brand-light)] text-[var(--brand)] border-[var(--brand)]/30';
    return 'bg-[var(--surface-2)] text-[var(--text-secondary)] border-[var(--border)]';
  };

  return (
    <div
      className={`p-3 rounded-xl border transition-all flex items-start gap-3 ${
        isRead === false
          ? 'bg-[var(--brand-light)] border-[var(--brand)]/30'
          : 'bg-[var(--surface-1)] border-[var(--border)]'
      }`}
    >
      <Avatar src={sender?.profile} name={senderName} size="sm" />

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-0.5">
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${getBadgeColor()}`}
          >
            {actionText === 'SETTLED' ? (
              <>
                <FaExchangeAlt className="w-2.5 h-2.5" />
                Settled
              </>
            ) : (
              BADGE_LABELS[actionText] || actionText
            )}
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{displayTime}</span>
        </div>

        <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight">
          {title || displayMessage}
        </p>

        {title && message && (
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
            {message}
          </p>
        )}
      </div>

      {isRead === false && (
        <span className="w-2 h-2 rounded-full bg-[var(--brand)] shrink-0 mt-1.5" />
      )}
    </div>
  );
};

export default NotificationTile;