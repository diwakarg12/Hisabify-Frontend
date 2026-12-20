import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Modal from '../Modal/Modal';
import Input from '../Primitives/Input';
import Button from '../Primitives/Button';
import { startEmailChange, confirmEmailChange } from '../../../redux/authSlice';

// Email change (#12): (1) new address + current password → a code is sent to
// the new address; (2) the code → the email changes, the old address is told.
const RESEND_SECONDS = 30;

const EmailChangeModal = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const currentEmail = useSelector((s) => s.auth.user?.email || '');

  const [step, setStep] = useState(1);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setNewEmail('');
    setPassword('');
    setCode('');
    setSentTo('');
    setError('');
    setCooldown(0);
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = async (e) => {
    e?.preventDefault();
    setError('');
    if (!newEmail.trim()) return setError('Enter your new email address');
    if (!password) return setError('Enter your current password');
    setBusy(true);
    try {
      const result = await dispatch(
        startEmailChange({ newEmail: newEmail.trim(), currentPassword: password }),
      ).unwrap();
      setSentTo(result?.pendingEmail || newEmail.trim().toLowerCase());
      setStep(2);
      setCode('');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err?.message || "Couldn't send the code");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e) => {
    e?.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter the 6-digit code from the email');
    setBusy(true);
    try {
      await dispatch(confirmEmailChange({ code: code.trim() })).unwrap();
      onClose();
    } catch (err) {
      setError(err?.message || 'That code did not work');
    } finally {
      setBusy(false);
    }
  };

  const footer =
    step === 1 ? (
      <div className="flex gap-2 justify-end">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" form="email-change-form" isLoading={busy} data-testid="email-send-code">
          Send code
        </Button>
      </div>
    ) : (
      <div className="flex gap-2 justify-between items-center flex-wrap">
        <Button
          variant="ghost"
          onClick={() => {
            setStep(1);
            setError('');
          }}
          disabled={busy}
        >
          Back
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={sendCode} disabled={busy || cooldown > 0} data-testid="email-resend">
            {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend code'}
          </Button>
          <Button type="submit" form="email-change-form" isLoading={busy} data-testid="email-confirm">
            Confirm
          </Button>
        </div>
      </div>
    );

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Change email"
      description={
        step === 1 ? `Now: ${currentEmail}` : `We sent a 6-digit code to ${sentTo}. It expires in 15 minutes.`
      }
      footer={footer}
      size="sm"
      closeOnBackdrop={false}
    >
      <form id="email-change-form" onSubmit={step === 1 ? sendCode : confirm} className="space-y-4" noValidate>
        {step === 1 ? (
          <>
            <Input
              label="New email address"
              name="newEmail"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              autoFocus
              required
            />
            <Input
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              helperText="Needed to confirm it's you"
              required
            />
          </>
        ) : (
          <Input
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            autoFocus
            required
          />
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-[var(--negative)]" data-testid="email-change-error">
            {error}
          </p>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};

export default EmailChangeModal;
