import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import NotificationTile from './NotificationTile';
import Modal from '../Modal/Modal';
import { useConfirm } from '../Modal/useConfirm';
import { FaTimes, FaBell, FaCheckDouble, FaBroom } from 'react-icons/fa';
import {
  fetchNotifications,
  fetchMoreNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  hideNotification,
  restoreNotification,
  deleteNotification,
  clearReadNotifications,
} from '../../../redux/notificationSlice';
import { reviewReceivedRequest } from '../../../redux/requestSlice';
import { getAllGroup } from '../../../redux/groupSlice';
import { useSignal } from '../../../realtime/signals';

const UNDO_MS = 5000;
// These point at a group the reader is no longer in: a tap only marks them read.
const NO_LINK = new Set(['REMOVED', 'GROUP_DELETED']);

const idOf = (v) => (v && typeof v === 'object' ? v._id : v) || null;

// Toast body with an Undo button for a deleted notification (#13, D5).
const UndoToast = ({ onUndo, closeToast }) => (
  <div className="flex items-center justify-between gap-3 w-full">
    <span>Notification deleted</span>
    <button
      type="button"
      onClick={() => {
        onUndo();
        closeToast?.();
      }}
      className="font-bold text-[var(--brand)] hover:underline"
    >
      Undo
    </button>
  </div>
);

export const NotificationDialog = ({ open, onClose, onOpenRequests }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { items, hasMore, listStatus, moreStatus, unreadCount } = useSelector((state) => state.notification);
  const groups = useSelector((state) => state.group.groups);
  const groupsStatus = useSelector((state) => state.group.groupsStatus);
  const [answering, setAnswering] = useState(null);
  const undone = useRef(new Set());

  useEffect(() => {
    if (open) dispatch(fetchNotifications({ background: items.length > 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dispatch]);

  // New notifications arrive while the list is open (#13).
  useSignal((s) => {
    if (open && (s.t === 'notif' || s.t === 'invite' || s.t === 'resync')) {
      dispatch(fetchNotifications({ background: true }));
    }
  });

  if (!open) return null;

  const isMemberOf = (groupId) => groupsStatus !== 'loaded' || groups.some((g) => String(g._id) === String(groupId));

  const handleOpen = (n) => {
    if (!n.isRead) dispatch(markNotificationRead(n._id));

    if (n.action === 'INVITED') {
      if (n.invitationId?.status === 'pending') onOpenRequests?.();
      return;
    }
    if (n.lendBorrowId) {
      onClose();
      navigate('/lend-borrow');
      return;
    }
    const groupId = idOf(n.groupId);
    if (groupId && !NO_LINK.has(n.action) && isMemberOf(groupId)) {
      onClose();
      navigate(`/group-expense/${groupId}`, { state: n.expenseId ? { expenseId: idOf(n.expenseId) } : undefined });
    }
  };

  const handleDelete = (n) => {
    dispatch(hideNotification(n._id));
    undone.current.delete(n._id);
    toast(
      <UndoToast
        onUndo={() => {
          undone.current.add(n._id);
          dispatch(restoreNotification(n._id));
        }}
      />,
      {
        autoClose: UNDO_MS,
        closeOnClick: false,
        onClose: () => {
          if (undone.current.has(n._id)) {
            undone.current.delete(n._id);
            return;
          }
          dispatch(deleteNotification(n._id));
        },
      },
    );
  };

  const handleAnswerInvite = async (n, status) => {
    const requestId = idOf(n.invitationId);
    setAnswering(n._id);
    try {
      await dispatch(reviewReceivedRequest({ status, requestId, groupId: idOf(n.groupId) })).unwrap();
      if (status === 'accepted') dispatch(getAllGroup());
    } catch {
      // toast shown by the thunk; the list shows the real state again
      dispatch(fetchNotifications({ background: true }));
    } finally {
      setAnswering(null);
    }
  };

  const handleClearRead = async () => {
    const ok = await confirm({
      title: 'Clear read notifications',
      message: 'Delete every notification you have already read? Unread ones stay.',
      confirmText: 'Clear read',
      cancelText: 'Cancel',
    });
    if (ok) dispatch(clearReadNotifications());
  };

  const hasRead = items.some((n) => n.isRead);
  const firstLoad = listStatus === 'loading' && items.length === 0;

  return (
    <Modal
      open
      onClose={onClose}
      panel={false}
      labelledBy="notifications-title"
      backdropClassName="items-start justify-center sm:justify-end p-4 pt-16 sm:pr-12"
    >
      <div className="w-full max-w-sm bg-[var(--surface-1)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-floating)] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]">
          <div className="flex items-center gap-2">
            <FaBell className="w-4 h-4 text-[var(--brand)]" />
            <h3 id="notifications-title" className="text-sm font-bold text-[var(--text-primary)]">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <span className="bg-[var(--brand)] text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={() => dispatch(markAllNotificationsRead())}
                className="text-xs text-[var(--brand)] hover:underline flex items-center gap-1 font-semibold px-2 py-1 rounded-md whitespace-nowrap"
                title="Mark all as read"
                aria-label="Mark all as read"
              >
                <FaCheckDouble className="w-3 h-3" /> <span className="hidden sm:inline">Mark read</span>
              </button>
            )}
            {hasRead && (
              <button
                onClick={handleClearRead}
                className="text-xs text-[var(--text-secondary)] hover:underline flex items-center gap-1 font-semibold px-2 py-1 rounded-md whitespace-nowrap"
                title="Delete all read notifications"
                aria-label="Clear read notifications"
              >
                <FaBroom className="w-3 h-3" /> <span className="hidden sm:inline">Clear read</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-1)] transition-colors"
              aria-label="Close notifications"
            >
              <FaTimes className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-3 max-h-[28rem] overflow-y-auto space-y-2">
          {firstLoad ? (
            <div className="text-center py-8 text-xs text-[var(--text-secondary)]">Loading notifications...</div>
          ) : items.length > 0 ? (
            <>
              {items.map((n) => (
                <NotificationTile
                  key={n._id}
                  notification={n}
                  onOpen={() => handleOpen(n)}
                  onMarkRead={() => dispatch(markNotificationRead(n._id))}
                  onDelete={() => handleDelete(n)}
                  onAnswerInvite={(status) => handleAnswerInvite(n, status)}
                  answering={answering === n._id}
                />
              ))}
              {hasMore && (
                <button
                  type="button"
                  onClick={() => dispatch(fetchMoreNotifications())}
                  disabled={moreStatus === 'loading'}
                  className="w-full py-2 text-xs font-semibold text-[var(--brand)] hover:underline disabled:opacity-60"
                >
                  {moreStatus === 'loading' ? 'Loading…' : 'Load more'}
                </button>
              )}
            </>
          ) : (
            <div className="text-center py-8 space-y-2">
              <div className="w-10 h-10 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
                <FaBell className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">No notifications yet</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default NotificationDialog;
