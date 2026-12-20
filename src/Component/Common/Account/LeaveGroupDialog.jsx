import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import Modal from '../Modal/Modal';
import Button from '../Primitives/Button';
import { leaveGroup } from '../../../redux/groupSlice';

const idOf = (v) => (v ? String(v._id || v) : null);
const nameOf = (m) => `${m?.firstName || ''} ${m?.lastName || ''}`.trim() || 'Member';

// Leave a group (#12). The owner picks who takes over; the member who has been
// in the group longest (first in the member list) is pre-selected, which is
// also what the server does when no one is chosen.
const LeaveGroupDialog = ({ open, group, userId, onClose, onLeft, onSettle }) => {
  const dispatch = useDispatch();
  const isOwner = idOf(group?.createdBy) === String(userId);
  const others = useMemo(() => (group?.members || []).filter((m) => m && idOf(m) !== String(userId)), [group, userId]);
  const longest = others[0] ? idOf(others[0]) : '';

  const [newOwner, setNewOwner] = useState(longest);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setNewOwner(longest);
      setError('');
      setBlocked(false);
    }
  }, [open, longest]);

  if (!group) return null;
  const alone = isOwner && others.length === 0;

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      // Sent only when the owner picked someone other than the default.
      const chosen = isOwner && newOwner && newOwner !== longest ? newOwner : null;
      await dispatch(leaveGroup({ groupId: group._id, newOwnerId: chosen })).unwrap();
      onLeft?.(group._id);
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't leave the group");
      setBlocked(err?.status === 409);
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <div className="flex gap-2 justify-end flex-wrap">
      <Button variant="secondary" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      {blocked && onSettle && !alone && (
        <Button
          variant="secondary"
          onClick={() => {
            onClose();
            onSettle(group._id);
          }}
        >
          Settle up
        </Button>
      )}
      {!alone && (
        <Button variant="danger" onClick={submit} isLoading={busy} data-testid="leave-group-confirm">
          Leave group
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={`Leave ${group.groupName}?`}
      footer={footer}
      size="sm"
    >
      <div className="space-y-4 text-sm text-[var(--text-secondary)]">
        {alone ? (
          <p>You're the only member. Delete the group instead.</p>
        ) : (
          <>
            <p>
              You can leave once your balance in this group is settled. Expenses you added stay in the group and show
              you as "Former member".
            </p>
            {isOwner && (
              <label className="block space-y-1.5">
                <span className="block text-sm font-semibold text-[var(--text-primary)]">New owner</span>
                <select
                  name="newOwner"
                  data-testid="leave-new-owner"
                  value={newOwner}
                  onChange={(e) => setNewOwner(e.target.value)}
                  className="tactile-input w-full h-11 px-3 text-base text-[var(--text-primary)] bg-[var(--surface-1)]"
                >
                  {others.map((m, i) => (
                    <option key={idOf(m)} value={idOf(m)}>
                      {nameOf(m)}
                      {i === 0 ? ' (longest in group)' : ''}
                    </option>
                  ))}
                </select>
                <span className="block text-xs">They can edit the group, invite people and remove members.</span>
              </label>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="font-medium text-[var(--negative)]" data-testid="leave-group-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
};

export default LeaveGroupDialog;
