import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import groupReducer from './groupSlice';
import expenseReducer from './expenseSlice';
import requestReducer from './requestSlice';
import messageReducer from './messageSlice'
import balanceReducer from './balanceSlice';
import lendBorrowReducer from './lendBorrowSlice';
import { balanceListener } from './balanceListeners';

export const store = configureStore({
    reducer: {
        auth: authReducer,
        group: groupReducer,
        expense: expenseReducer,
        request: requestReducer,
        message: messageReducer,
        balance: balanceReducer,
        lendBorrow: lendBorrowReducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().prepend(balanceListener.middleware),
});
