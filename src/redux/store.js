import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { toast } from 'react-toastify';
import authReducer, { logout, deleteProfile, checkAuth, sessionEnded } from './authSlice';
import groupReducer from './groupSlice';
import expenseReducer from './expenseSlice';
import requestReducer from './requestSlice';
import messageReducer from './messageSlice'
import balanceReducer from './balanceSlice';
import lendBorrowReducer from './lendBorrowSlice';
import notificationReducer from './notificationSlice';
import { balanceListener } from './balanceListeners';
import { setOnSessionEnded } from '../api/client';

const appReducer = combineReducers({
    auth: authReducer,
    group: groupReducer,
    expense: expenseReducer,
    request: requestReducer,
    message: messageReducer,
    balance: balanceReducer,
    lendBorrow: lendBorrowReducer,
    notification: notificationReducer,
});

// When a session is over, every slice goes back to its initial state in one
// place, so the next user never sees the previous user's data (#6). New slices
// are covered without any extra code.
const isSessionOver = (action) =>
    logout.fulfilled.match(action) ||
    logout.rejected.match(action) ||
    sessionEnded.match(action) ||
    deleteProfile.fulfilled.match(action) ||
    (checkAuth.rejected.match(action) && action.payload?.status === 401);

const rootReducer = (state, action) => {
    if (isSessionOver(action)) {
        const fresh = appReducer(undefined, action);
        return { ...fresh, auth: { ...fresh.auth, user: null, isAuthenticated: false, sessionStatus: 'ready' } };
    }
    return appReducer(state, action);
};

export const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().prepend(balanceListener.middleware),
});

// Any API call answering 401 ends the session once: one message, every slice
// cleared, and WithAuthRoutes sends the user to /login.
setOnSessionEnded(() => {
    if (!store.getState().auth.isAuthenticated) return;
    toast.info('Your session has ended, please log in again');
    store.dispatch(sessionEnded());
});
