import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { FaExclamationTriangle } from 'react-icons/fa';
import Modal from '../Modal/Modal';
import Input from '../Primitives/Input';
import Button from '../Primitives/Button';
import { deleteProfile } from '../../../redux/authSlice';
import { formatMoney } from '../../../helpers/formatters';

// Account delete (#12): says plainly what goes and what stays, asks for the
// password, and lists the groups to settle first when the server refuses (409).
const DeleteAccountModal = ({ open, onClose, onExport }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [openGroups, setOpenGroups] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword('');
      setError('');
      setOpenGroups([]);
    }
  }, [open]);

  const submit = async (e) => {
    e?.preventDefault();
    setError('');
    setOpenGroups([]);
    if (!password) return setError('Enter your password to confirm');
    setBusy(true);
    try {
      await dispatch(deleteProfile({ currentPassword: password })).unwrap();
      navigate('/', { replace: true });
    } catch (err) {
      if (err?.status === 409 && err.details?.groups?.length) {
        setOpenGroups(err.details.groups);
        setError('Settle up in these groups first. Nothing was deleted.');
      } else {
        setError(err?.message || "Couldn't delete your account");
      }
      setBusy(false);
    }
  };

  const footer = (
    <div className="flex gap-2 justify-end">
      <Button variant="secondary" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button
        variant="danger"
        type="submit"
        form="delete-account-form"
        isLoading={busy}
        data-testid="delete-account-confirm"
      >
        Delete my account
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Delete your account"
      footer={footer}
      size="md"
      closeOnBackdrop={false}
    >
      <form id="delete-account-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex gap-3 p-3 rounded-xl bg-[var(--negative-bg)] text-[var(--negative)]">
          <FaExclamationTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <p className="text-sm font-semibold">This can't be undone.</p>
        </div>

        <div className="text-sm text-[var(--text-secondary)] space-y-2">
          <p className="font-semibold text-[var(--text-primary)]">Deleted for good:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Your profile and photo</li>
            <li>Your personal expenses and their receipts</li>
            <li>Lend &amp; Borrow records with people who don't use Hisabify</li>
            <li>Your notifications, invitations and messages</li>
          </ul>
          <p className="font-semibold text-[var(--text-primary)] pt-1">Kept, for the other people:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Group expenses you were part of. They show you as "Former member".</li>
            <li>Lend &amp; Borrow records shared with another user. They keep your name.</li>
            <li>Groups you own pass to the member who has been in them longest.</li>
          </ul>
        </div>

        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="text-sm font-semibold text-[var(--brand)] hover:underline"
          >
            Export your data first
          </button>
        )}

        <Input
          label="Password"
          name="deletePassword"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && (
          <div
            role="alert"
            className="text-sm font-medium text-[var(--negative)] space-y-2"
            data-testid="delete-account-error"
          >
            <p>{error}</p>
            {openGroups.length > 0 && (
              <ul className="space-y-1">
                {openGroups.map((g) => (
                  <li key={g.groupId} className="flex justify-between gap-3 text-[var(--text-primary)]">
                    <Link
                      to={`/group-expense/${g.groupId}`}
                      onClick={onClose}
                      className="font-semibold text-[var(--brand)] hover:underline truncate"
                    >
                      {g.groupName}
                    </Link>
                    <span className={g.balance > 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'}>
                      {g.balance > 0
                        ? `you are owed ${formatMoney(g.balance)}`
                        : `you owe ${formatMoney(Math.abs(g.balance))}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};

export default DeleteAccountModal;
