import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { reviewReceivedRequest, selectReceived, getReceivedRequests } from '../../../redux/requestSlice';
import { useSignal } from '../../../realtime/signals';
import { getAllGroup } from '../../../redux/groupSlice';
import RequestTile from './RequestTile';
import Modal from '../Modal/Modal';
import { FaTimes, FaUserPlus } from 'react-icons/fa';

export const RequestDailog = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const requests = useSelector(selectReceived);

  // An invitation arrived or was withdrawn while the list is open (#13).
  useSignal((s) => {
    if (open && (s.t === 'invite' || s.t === 'resync')) dispatch(getReceivedRequests());
  });

  if (!open) return null;

  const handleRequestAction = async (status, requestId, groupId) => {
    try {
      await dispatch(reviewReceivedRequest({ status, requestId, groupId })).unwrap();
      if (status === 'accepted') dispatch(getAllGroup());
    } catch {
      // toast shown by the thunk
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      panel={false}
      labelledBy="requests-title"
      backdropClassName="items-start justify-center sm:justify-end p-4 pt-16 sm:pr-12"
    >
      <div className="w-full max-w-sm bg-[var(--surface-1)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-floating)] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]">
          <div className="flex items-center gap-2">
            <FaUserPlus className="w-4 h-4 text-[var(--brand)]" />
            <h3 id="requests-title" className="text-sm font-bold text-[var(--text-primary)]">Group invitations</h3>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-1)] transition-colors"
            aria-label="Close invitations"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {/* List Body */}
        <div className="p-4 max-h-80 overflow-y-auto space-y-3">
          {requests && requests.length > 0 ? (
            requests.map((request, index) => (
              <RequestTile
                key={request._id || index}
                request={request}
                handleRequestAction={handleRequestAction}
              />
            ))
          ) : (
            <div className="text-center py-8 space-y-2">
              <div className="w-10 h-10 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
                <FaUserPlus className="w-5 h-5" />
              </div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">No pending invitations</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default RequestDailog;
