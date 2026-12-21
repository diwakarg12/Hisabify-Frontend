import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FaTimes } from 'react-icons/fa';

// The one dialog shell (#11). Every modal renders through it, so they all:
// - render in a portal on <body> (no clipping by a parent's overflow/transform)
// - close on Escape (topmost dialog only) and, unless closeOnBackdrop={false}, on a backdrop click
// - move focus inside on open, keep Tab inside, and give focus back on close
// - lock page scrolling with a counter (a confirm over a modal doesn't unlock early)
//
// Two ways to use it:
//   <Modal open onClose title="..." footer={...} size="md">body</Modal>   built-in panel
//   size="full" / size="sheet": bottom sheet on phones (wide / narrow dialog from 640 px)
//   <Modal open onClose panel={false} labelledBy="id">{own card}</Modal>   caller draws the card
// backdropClassName, when given, replaces the default placement (justify/items/padding).

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const stack = []; // open dialogs, last = topmost
let lockCount = 0;
let savedOverflow = '';

const lockScroll = () => {
  if (lockCount === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
};
const unlockScroll = () => {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) document.body.style.overflow = savedOverflow;
};

const SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
  full: 'sm:max-w-3xl',
  // Bottom sheet on phones, a narrow centred dialog from 640 px.
  sheet: 'sm:max-w-md',
};

export const Modal = ({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  size = 'md',
  panel = true,
  closeOnBackdrop = true,
  closeOnEscape = true,
  showClose = true,
  initialFocusRef,
  labelledBy,
  ariaLabel,
  zIndex = 50,
  className = '',
  bodyClassName = '',
  backdropClassName = '',
}) => {
  const titleId = useId();
  const backdropRef = useRef(null);
  const downOnBackdrop = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const optsRef = useRef({ closeOnEscape });
  optsRef.current = { closeOnEscape };
  // Where focus goes back to on close. Read while rendering the opening frame:
  // an autoFocus field inside the dialog takes focus during the commit, before
  // any effect could look at document.activeElement.
  const returnToRef = useRef(null);
  const wasOpenRef = useRef(false);
  if (open && !wasOpenRef.current && typeof document !== 'undefined') {
    returnToRef.current = document.activeElement;
  }
  wasOpenRef.current = Boolean(open);

  useEffect(() => {
    if (!open) return undefined;
    const token = { box: backdropRef.current };
    stack.push(token);
    lockScroll();
    const returnTo = returnToRef.current;
    const box = backdropRef.current;

    // Focus inside: the requested element, else the first field/button, else the dialog itself.
    const t = setTimeout(() => {
      if (!box || box.contains(document.activeElement)) return;
      const target =
        initialFocusRef?.current ||
        box.querySelector('[data-autofocus]') ||
        box.querySelector(
          'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])',
        ) ||
        box.querySelector(FOCUSABLE);
      (target || box.querySelector('[role="dialog"]') || box).focus?.({ preventScroll: true });
    }, 0);

    const onKey = (e) => {
      if (stack[stack.length - 1] !== token) return; // only the topmost dialog reacts
      if (e.key === 'Escape' && optsRef.current.closeOnEscape) {
        if (e.defaultPrevented) return;
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !box) return;
      const items = [...box.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const inside = box.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      const i = stack.indexOf(token);
      if (i >= 0) stack.splice(i, 1);
      unlockScroll();
      if (returnTo && typeof returnTo.focus === 'function' && document.contains(returnTo)) {
        returnTo.focus({ preventScroll: true });
      } else if (stack.length) {
        // The opener is gone (re-rendered); keep focus in the dialog underneath.
        const under = stack[stack.length - 1].box;
        const target = under?.querySelector('[role=dialog],[role=alertdialog]') || under;
        target?.focus?.({ preventScroll: true });
      }
    };
    // initialFocusRef is read once on open on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  // Close only when the press both starts and ends on the backdrop (not after a text drag).
  const onMouseDown = (e) => {
    downOnBackdrop.current = e.target === e.currentTarget;
  };
  const onClick = (e) => {
    if (closeOnBackdrop && downOnBackdrop.current && e.target === e.currentTarget) onCloseRef.current?.();
  };

  const sheet = size === 'full' || size === 'sheet';
  const content = panel ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : labelledBy}
      aria-label={!title && !labelledBy ? ariaLabel : undefined}
      tabIndex={-1}
      className={`relative w-full ${SIZES[size] || SIZES.md} max-h-[92dvh] flex flex-col bg-[var(--surface-1)] border border-[var(--border)] shadow-[var(--shadow-floating)] outline-none ${
        sheet ? 'rounded-t-2xl sm:rounded-2xl animate-sheetUp sm:animate-scaleUp' : 'rounded-2xl animate-scaleUp'
      } ${className}`}
    >
      {(title || showClose) && (
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[var(--border)]">
          <div className="min-w-0">
            {title && (
              <h2 id={titleId} className="text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                {title}
              </h2>
            )}
            {description && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{description}</p>}
          </div>
          {showClose && (
            <button
              type="button"
              onClick={() => onCloseRef.current?.()}
              aria-label="Close"
              className="shrink-0 w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            >
              <FaTimes className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
      <div className={`flex-1 overflow-y-auto px-5 py-4 ${bodyClassName}`}>{children}</div>
      {footer && (
        <div className="px-5 py-3 border-t border-[var(--border)] flex items-center justify-end gap-2">{footer}</div>
      )}
    </div>
  ) : (
    children
  );

  return createPortal(
    <div
      ref={backdropRef}
      style={{ zIndex }}
      onMouseDown={onMouseDown}
      onClick={onClick}
      className={`fixed inset-0 flex backdrop-blur-sm animate-fadeIn ${
        /(^|\s)bg-/.test(backdropClassName) ? '' : 'bg-black/60'
      } ${
        backdropClassName ||
        (panel && sheet ? 'justify-center items-end sm:items-center sm:p-4' : 'justify-center items-center p-4')
      }`}
    >
      {panel ? (
        content
      ) : (
        <DialogRole labelledBy={labelledBy} ariaLabel={ariaLabel}>
          {content}
        </DialogRole>
      )}
    </div>,
    document.body,
  );
};

// For panel={false}: the caller's card gets the dialog role/label without an extra layout box.
const DialogRole = ({ children, labelledBy, ariaLabel }) => {
  const child = React.Children.only(children);
  return React.cloneElement(child, {
    role: child.props.role || 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': child.props['aria-labelledby'] || labelledBy,
    'aria-label': child.props['aria-label'] || (labelledBy ? undefined : ariaLabel),
    tabIndex: child.props.tabIndex ?? -1,
    className: `${child.props.className || ''} outline-none`,
  });
};

export default Modal;
