import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FaPaperPlane } from 'react-icons/fa';
import { sendMessage } from '../../../redux/messageSlice';
import Card from '../../Common/Primitives/Card';
import Input from '../../Common/Primitives/Input';
import Button from '../../Common/Primitives/Button';

// Contact form (#11, Tailwind). Only title and message are sent; the server
// takes the sender from the session. Name, email and phone are shown read-only.
const MAX_TITLE = 150; // same limits as server/src/routes/messageRouter.js
const MAX_MESSAGE = 5000;

const Contact = () => {
  const dispatch = useDispatch();
  const user = useSelector((store) => store.auth.user);
  const sending = useSelector((store) => store.message?.messageLoading);
  const [form, setForm] = useState({ title: '', message: '' });
  const [errors, setErrors] = useState({});

  const validate = (f = form) => {
    const e = {};
    const title = f.title.trim();
    const message = f.message.trim();
    if (!title) e.title = 'Enter a title';
    else if (title.length > MAX_TITLE) e.title = `At most ${MAX_TITLE} characters`;
    if (!message) e.message = 'Enter a message';
    else if (message.length > MAX_MESSAGE) e.message = `At most ${MAX_MESSAGE} characters`;
    return e;
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      await dispatch(
        sendMessage({
          firstName: user?.firstName,
          lastName: user?.lastName,
          email: user?.email,
          phone: user?.phone,
          title: form.title.trim(),
          message: form.message.trim(),
        }),
      ).unwrap();
      setForm({ title: '', message: '' });
    } catch {
      // the thunk already showed the error; keep what was typed
    }
  };

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');

  return (
    <div className="max-w-2xl mx-auto w-full px-3 sm:px-4 py-4 sm:py-8">
      <Card>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-[var(--text-primary)]">Contact us</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Questions, ideas or a problem? Send us a message and we&apos;ll get back to you by email.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 text-sm">
            <div className="min-w-0">
              <div className="text-xs text-[var(--text-muted)]">From</div>
              <div className="font-semibold text-[var(--text-primary)] truncate">{fullName || '—'}</div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-[var(--text-muted)]">Reply to</div>
              <div className="font-semibold text-[var(--text-primary)] truncate">{user?.email || '—'}</div>
              {user?.phone && <div className="text-xs text-[var(--text-secondary)] truncate">{user.phone}</div>}
            </div>
          </div>

          <Input
            label="Title"
            name="title"
            value={form.title}
            onChange={onChange}
            onBlur={() => form.title && setErrors((p) => ({ ...p, title: validate().title }))}
            error={errors.title}
            maxLength={MAX_TITLE}
            required
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-message" className="text-sm font-semibold text-[var(--text-primary)]">
              Message <span className="text-[var(--negative)]">*</span>
            </label>
            <textarea
              id="contact-message"
              name="message"
              rows={6}
              value={form.message}
              onChange={onChange}
              maxLength={MAX_MESSAGE}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'contact-message-error' : 'contact-message-count'}
              className={`tactile-input w-full px-3 py-2.5 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] resize-y ${
                errors.message ? 'border-[var(--negative)]' : ''
              }`}
              placeholder="How can we help?"
            />
            <div className="flex justify-between text-xs">
              <span id="contact-message-error" className="font-medium text-[var(--negative)]">
                {errors.message || ''}
              </span>
              <span id="contact-message-count" className="text-[var(--text-muted)] tabular-nums">
                {form.message.length}/{MAX_MESSAGE}
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" icon={FaPaperPlane} isLoading={sending} className="min-w-32">
              {sending ? 'Sending…' : 'Send message'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default Contact;
