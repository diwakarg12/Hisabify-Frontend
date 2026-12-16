import React, { Suspense, useState } from 'react';
import { lazyWithRetry } from '../../../helpers/lazyPage';
import ChunkErrorBoundary from './ChunkErrorBoundary';
import { DialogSpinner } from './Spinner';

// Dialogs whose code loads the first time they are opened (#9). Until then
// nothing is rendered; after that the dialog stays mounted, as before, so its
// own open/close handling is unchanged. Props are passed through as they are.
const lazyDialog = (load, openProp) => {
  const Inner = lazyWithRetry(load);
  const LazyDialog = (props) => {
    const isOpen = Boolean(props[openProp]);
    const [opened, setOpened] = useState(isOpen);
    if (isOpen && !opened) setOpened(true);
    if (!opened && !isOpen) return null;
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={isOpen ? <DialogSpinner /> : null}>
          <Inner {...props} />
        </Suspense>
      </ChunkErrorBoundary>
    );
  };
  return LazyDialog;
};

export const AddExpenseModal = lazyDialog(() => import('../../Pages/ExpenseListPage/AddExpenseModal'), 'isOpen');
export const SettleUpModal = lazyDialog(() => import('../../Pages/ExpenseListPage/SettleUpModal'), 'isOpen');
export const AddLendBorrowModal = lazyDialog(() => import('../../Pages/ExpenseListPage/AddLendBorrowModal'), 'isOpen');
export const ScanAndPayModal = lazyDialog(() => import('../ScanAndPay/ScanAndPayModal'), 'open');
export const RequestDailog = lazyDialog(() => import('../Request/RequestDailog'), 'open');
export const NotificationDialog = lazyDialog(() => import('../Notification/NotificationDialog'), 'open');
