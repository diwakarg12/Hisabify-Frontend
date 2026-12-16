import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api, showError } from '../api/client';

// Lend & Borrow records (#5), as the logged-in user sees them. Each record is
// already from "my" side: direction 'lent' | 'borrowed', counterparty, shared,
// linked (to a group settlement) … See server/src/utils/lendBorrow.js viewFor.

const initialState = {
    records: [],
    status: 'idle', // idle | loading | succeeded | failed
    requestId: null,
    error: null,
};

const call = (method, path, body, isBackground = false) => {
    const url = `/lend-borrow${path}`;
    const options = { background: isBackground };
    if (method === 'GET') return api.get(url, options);
    if (method === 'DELETE') return api.delete(url, options);
    return api[method.toLowerCase()](url, body, options);
};

export const fetchLendBorrow = createAsyncThunk(
    'lendBorrow/fetch',
    async ({ isBackground = false } = {}, { rejectWithValue }) => {
        try {
            return (await call('GET', '', undefined, isBackground)).records || [];
        } catch (error) {
            if (!isBackground) showError(error);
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
            showError(error);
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
            // Cleared on logout / session end by the root reducer (store.js).
            ;
    },
});

export default lendBorrowSlice.reducer;
