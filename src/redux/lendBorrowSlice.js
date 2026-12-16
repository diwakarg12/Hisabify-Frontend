import { createSlice, createAsyncThunk, isAnyOf } from '@reduxjs/toolkit';
import { toast } from 'react-toastify';
import { API_BASE_URL, getAuthHeaders } from '../config/Api';
import { logout } from './authSlice';

// Lend & Borrow records (#5), as the logged-in user sees them. Each record is
// already from "my" side: direction 'lent' | 'borrowed', counterparty, shared,
// linked (to a group settlement) … See server/src/utils/lendBorrow.js viewFor.

const initialState = {
    records: [],
    status: 'idle', // idle | loading | succeeded | failed
    requestId: null,
    error: null,
};

const call = async (method, path, body, isBackground = false) => {
    const response = await fetch(`${API_BASE_URL}/lend-borrow${path}`, {
        method,
        headers: getAuthHeaders(isBackground ? { 'x-background-sync': 'true' } : {}),
        credentials: 'include',
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.message || 'Something went wrong');
    return result;
};

export const fetchLendBorrow = createAsyncThunk(
    'lendBorrow/fetch',
    async ({ isBackground = false } = {}, { rejectWithValue }) => {
        try {
            return (await call('GET', '', undefined, isBackground)).records || [];
        } catch (error) {
            if (!isBackground) toast.error(error.message);
            return rejectWithValue(error.message);
        }
    }
);

// data: { direction, counterparty: { userId, phone? } | { name, phone? }, amount, date, note }
export const addLendBorrow = createAsyncThunk(
    'lendBorrow/add',
    async (data, { rejectWithValue }) => {
        try {
            return (await call('POST', '', data)).record;
        } catch (error) {
            return rejectWithValue(error.message);
        }
    }
);

export const editLendBorrow = createAsyncThunk(
    'lendBorrow/edit',
    async ({ id, data }, { rejectWithValue }) => {
        try {
            const result = await call('PATCH', `/${id}`, data);
            return { record: result.record, replacedId: result.replacedId || id };
        } catch (error) {
            return rejectWithValue(error.message);
        }
    }
);

export const deleteLendBorrow = createAsyncThunk(
    'lendBorrow/delete',
    async ({ id }, { rejectWithValue }) => {
        try {
            await call('DELETE', `/${id}`);
            return { id };
        } catch (error) {
            toast.error(error.message);
            return rejectWithValue(error.message);
        }
    }
);

// Exact phone or email lookup. Resolves to { found, userId?, name?, self? }.
export const findPerson = async ({ phone, email }) => {
    const q = email ? `email=${encodeURIComponent(email)}` : `phone=${encodeURIComponent(phone)}`;
    return call('GET', `/find-person?${q}`, undefined, true);
};

const lendBorrowSlice = createSlice({
    name: 'lendBorrow',
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchLendBorrow.pending, (state, action) => {
                if (state.status !== 'succeeded') state.status = 'loading';
                state.requestId = action.meta.requestId;
            })
            .addCase(fetchLendBorrow.fulfilled, (state, action) => {
                if (state.requestId !== action.meta.requestId) return;
                state.records = action.payload;
                state.status = 'succeeded';
                state.requestId = null;
                state.error = null;
            })
            .addCase(fetchLendBorrow.rejected, (state, action) => {
                if (state.requestId !== action.meta.requestId) return;
                state.status = 'failed';
                state.requestId = null;
                state.error = action.payload || null;
            })
            .addCase(addLendBorrow.fulfilled, (state, action) => {
                if (action.payload) state.records.unshift(action.payload);
            })
            .addCase(editLendBorrow.fulfilled, (state, action) => {
                const { record, replacedId } = action.payload;
                const i = state.records.findIndex((r) => r.id === replacedId);
                if (i >= 0) state.records[i] = record;
                else if (record) state.records.unshift(record);
            })
            .addCase(deleteLendBorrow.fulfilled, (state, action) => {
                state.records = state.records.filter((r) => r.id !== action.payload.id);
            })
            // Clear this user's records on logout so the next user never sees them.
            .addMatcher(isAnyOf(logout.fulfilled, logout.rejected), () => initialState);
    },
});

export default lendBorrowSlice.reducer;
