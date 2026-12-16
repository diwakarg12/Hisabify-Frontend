import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api, showError } from '../api/client';

// All-time group balances and month spending, computed on the server.
//   summary: every group the user is in (GET /group/balances/summary)
//   byGroup: one group at a time (GET /group/:id/balances)
// See server/src/utils/balanceView.js for the response shape.

const initialState = {
    summary: { data: null, status: 'idle', requestId: null, month: null },
    byGroup: {},
    error: null,
};

const monthQuery = (month) => (month ? `?month=${encodeURIComponent(month)}` : '');

// month: "YYYY-MM" or null. isBackground: no full-screen loader, no error toast.
export const fetchBalanceSummary = createAsyncThunk(
    'balance/fetchSummary',
    async ({ month = null, isBackground = false } = {}, { rejectWithValue }) => {
        try {
            return await api.get(`/group/balances/summary${monthQuery(month)}`, { background: isBackground });
        } catch (error) {
            if (!isBackground) showError(error, 'Could not load balances');
            return rejectWithValue(error.message);
        }
    }
);

export const fetchGroupBalances = createAsyncThunk(
    'balance/fetchGroup',
    async ({ groupId, month = null, isBackground = false }, { rejectWithValue }) => {
        try {
            const data = await api.get(`/group/${groupId}/balances${monthQuery(month)}`, { background: isBackground });
            return { groupId, month, data };
        } catch (error) {
            if (!isBackground) showError(error, 'Could not load balances');
            return rejectWithValue(error.message);
        }
    }
);

const balanceSlice = createSlice({
    name: 'balance',
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchBalanceSummary.pending, (state, action) => {
                state.summary.status = 'loading';
                state.summary.requestId = action.meta.requestId;
            })
            .addCase(fetchBalanceSummary.fulfilled, (state, action) => {
                // An older request that finishes late is ignored.
                if (state.summary.requestId !== action.meta.requestId) return;
                state.summary = {
                    data: action.payload,
                    status: 'succeeded',
                    requestId: null,
                    month: action.meta.arg?.month || null,
                };
                state.error = null;
            })
            .addCase(fetchBalanceSummary.rejected, (state, action) => {
                if (state.summary.requestId !== action.meta.requestId) return;
                state.summary.status = 'failed';
                state.summary.requestId = null;
                state.error = action.payload || null;
            })

            .addCase(fetchGroupBalances.pending, (state, action) => {
                const { groupId } = action.meta.arg;
                const prev = state.byGroup[groupId] || { data: null };
                state.byGroup[groupId] = { ...prev, status: 'loading', requestId: action.meta.requestId };
            })
            .addCase(fetchGroupBalances.fulfilled, (state, action) => {
                const { groupId, month, data } = action.payload;
                if (state.byGroup[groupId]?.requestId !== action.meta.requestId) return;
                state.byGroup[groupId] = { data, month, status: 'succeeded', requestId: null };
            })
            .addCase(fetchGroupBalances.rejected, (state, action) => {
                const { groupId } = action.meta.arg;
                if (state.byGroup[groupId]?.requestId !== action.meta.requestId) return;
                state.byGroup[groupId] = { ...state.byGroup[groupId], status: 'failed', requestId: null };
            })
            ;
            // Cleared on logout / session end by the root reducer (store.js).
    },
});

// Current "YYYY-MM" for a JS month index (0-11) and year.
export const toMonthKey = (monthIndex, year) => `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

export const selectSummaryGroup = (state, groupId) =>
    state.balance.summary.data?.groups?.find((g) => String(g.groupId) === String(groupId)) || null;

export default balanceSlice.reducer;
