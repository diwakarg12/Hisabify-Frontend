import React from 'react';
import Avatar from '../Primitives/Avatar';
import Button from '../Primitives/Button';
import { FaExchangeAlt, FaCheck, FaTimes } from 'react-icons/fa';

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

// Readable badge text for actions added in #12 and #13 (others show as stored).
const BADGE_LABELS = {
  LEFT: 'LEFT GROUP',
  OWNER_CHANGED: 'NEW OWNER',
  INVITED: 'INVITATION',
  INVITE_ACCEPTED: 'JOINED',
  INVITE_DECLINED: 'DECLINED',
  JOINED: 'JOINED',
  REMOVED: 'REMOVED',
  GROUP_DELETED: 'GROUP DELETED',
};

const GREEN = 'bg-[var(--positive-bg)] text-[var(--positive)] border-[var(--positive)]/30';
const RED = 'bg-[var(--negative-bg)] text-[var(--negative)] border-[var(--negative)]/30';
const BLUE = 'bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/30';
const BRAND = 'bg-[var(--brand-light)] text-[var(--brand)] border-[var(--brand)]/30';
const BADGE_COLORS = {
  ADDED: GREEN,
  SETTLED: GREEN,
  INVITE_ACCEPTED: GREEN,
  JOINED: GREEN,
  UPDATED: BLUE,
  DELETED: RED,
  INVITE_DECLINED: RED,
  REMOVED: RED,
  GROUP_DELETED: RED,
  OWNER_CHANGED: BRAND,
  INVITED: BRAND,
};

const INVITE_DONE = { accepted: 'Accepted', rejected: 'Declined' };

/**
 * One notification.
 *  - onOpen():  tap on the text (marks it read, opens what it is about)
 *  - onMarkRead(), onDelete()
 *  - onAnswerInvite('accepted' | 'rejected'): for a pending INVITED one
 *  - answering: an invite answer is on its way
 */
const NotificationTile = ({
  notification,
  onOpen,
  onMarkRead,
  onDelete,
  onAnswerInvite,
  answering = false,
}) => {
  const { message, title, action, sender, createdAt, isRead, amount, item, teamName, adderName, time, invitationId } =
    notification;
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
  const unread = isRead === false;

  // Invitation state: pending → Accept / Decline; otherwise a short note.
  const inviteStatus = action === 'INVITED' ? invitationId?.status || 'gone' : null;

  return (
    <div
      className={`rounded-xl border transition-all ${
        unread ? 'bg-[var(--brand-light)] border-[var(--brand)]/30' : 'bg-[var(--surface-1)] border-[var(--border)]'
      }`}
    >
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={onOpen}
          className="flex-1 min-w-0 p-3 pr-1 flex items-start gap-3 text-left rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
        >
          <Avatar src={sender?.profile} name={senderName} size="sm" />

          <span className="flex-1 min-w-0 block">
            <span className="flex items-center justify-between gap-1 mb-0.5">
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                  BADGE_COLORS[actionText] || 'bg-[var(--surface-2)] text-[var(--text-secondary)] border-[var(--border)]'
                }`}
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
            </span>

            <span className="block text-xs font-semibold text-[var(--text-primary)] leading-tight">
              {title || displayMessage}
              {unread && <span className="sr-only"> (unread)</span>}
            </span>

            {title && message && (
              <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">{message}</span>
            )}

            {inviteStatus && inviteStatus !== 'pending' && (
              <span className="block text-[11px] text-[var(--text-muted)] mt-1 italic">
                {INVITE_DONE[inviteStatus] || 'No longer available'}
              </span>
            )}
          </span>
        </button>

        <div className="flex flex-col items-center gap-1 p-1.5 shrink-0">
          {unread && (
            <button
              type="button"
              onClick={onMarkRead}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--brand)] hover:bg-[var(--surface-2)]"
              aria-label="Mark as read"
              title="Mark as read"
            >
              <FaCheck className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--negative)] hover:bg-[var(--surface-2)]"
            aria-label="Delete notification"
            title="Delete"
          >
            <FaTimes className="w-3 h-3" />
          </button>
        </div>

      </div>

      {inviteStatus === 'pending' && onAnswerInvite && (
        <InviteActions onAnswer={onAnswerInvite} answering={answering} />
      )}
    </div>
  );
};

// Accept / Decline row under a pending invitation (kept outside the tap area).
const InviteActions = ({ onAnswer, answering }) => (
  <div className="flex items-center gap-2 px-3 pb-3 pl-14">
    <Button
      size="sm"
      variant="primary"
      disabled={answering}
      onClick={() => onAnswer('accepted')}
      className="!bg-[var(--positive)] hover:!bg-emerald-600 shadow-none text-xs"
    >
      Accept
    </Button>
    <Button
      size="sm"
      variant="ghost"
      disabled={answering}
      onClick={() => onAnswer('rejected')}
      className="text-[var(--negative)] hover:bg-[var(--negative-bg)] text-xs"
    >
      Decline
    </Button>
  </div>
);

export default NotificationTile;
