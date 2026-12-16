import { createSlice } from '@reduxjs/toolkit'
import { createAsyncThunk } from '@reduxjs/toolkit';
import { toast } from 'react-toastify';
import { api, showError } from '../api/client';
import { toDateInput, todayIST } from '../helpers/formatters';

// Expense lists are loaded one month at a time (#9).
// - A list's scope is 'p' (my personal expenses) or 'g:<groupId>'.
// - lists['<scope>:<YYYY-MM>'] = { items, totalCount, status, stale }
//   totalCount: live rows of the whole scope (all months).
// - stamps[scope]: the server's "<rows>:<latest updatedAt>" for the scope when
//   a list of it was last loaded. GET /expense/stamp is polled and compared to
//   it; when it differs, every list of the scope is marked stale and the page
//   on screen reloads its month.
const initialState = {
    lists: {},
    stamps: {},
    toggleExpenseForm: false,
    expenseLoading: false,
    error: null
};

export const scopeOf = (groupId) => (groupId ? `g:${groupId}` : 'p');
export const listKey = (groupId, month) => `${scopeOf(groupId)}:${month}`;
export const currentMonthKey = () => todayIST().slice(0, 7);
const monthOfExpense = (expense) => toDateInput(expense?.date).slice(0, 7);

const EMPTY_ENTRY = Object.freeze({ items: Object.freeze([]), totalCount: null, status: 'idle', stale: false });
export const selectExpenseList = (state, groupId, month) =>
    state.expense.lists[listKey(groupId, month)] || EMPTY_ENTRY;

export const getExpenses = createAsyncThunk(
    'expense/getExpenses',
    async ({ groupId = null, month = currentMonthKey(), isBackground = false } = {}, { rejectWithValue }) => {
        try {
            const base = groupId ? `/expense/getAllExpense/${groupId}` : '/expense/getAllExpense';
            const result = await api.get(`${base}?month=${encodeURIComponent(month)}`, { background: isBackground });
            return {
                groupId,
                month,
                data: result.expense || [],
                totalCount: result.totalCount ?? null,
                stamp: result.stamp ?? null,
            };
        } catch (error) {
            showError(error);
            return rejectWithValue(error.message);
        }
    },
    {
        // A request for the same list already running is not repeated.
        condition: ({ groupId = null, month = currentMonthKey() } = {}, { getState }) =>
            getState().expense.lists[listKey(groupId, month)]?.status !== 'loading',
    }
);

// Polled while the page is visible. Resolves { changed }: true when the
// scope's rows changed since its lists were loaded (they are then stale).
export const checkExpenseStamp = createAsyncThunk(
    'expense/checkExpenseStamp',
    async ({ groupId = null } = {}, { getState, rejectWithValue }) => {
        try {
            const result = await api.get(groupId ? `/expense/stamp/${groupId}` : '/expense/stamp', { background: true });
            const known = getState().expense.stamps[scopeOf(groupId)];
            return { groupId, stamp: result.stamp, changed: known !== undefined && known !== result.stamp };
        } catch (error) {
            // Silent: the next check tries again.
            return rejectWithValue(error.message);
        }
    }
);

export const addExpense = createAsyncThunk(
    'expense/addExpense',
    async ({ data, groupId }, { rejectWithValue }) => {
        try {
            const result = await api.post(groupId ? `/expense/add/${groupId}` : '/expense/add', data);
            toast.success(data?.type === 'settlement' ? "Settlement recorded!" : "Expense added!");
            return { expense: result.expense, groupId };
        } catch (error) {
            showError(error);
            return rejectWithValue(error.message);
        }
    }
);


export const editExpense = createAsyncThunk(
    'expense/editExpense',
    async ({ data, expenseId, isPersonal, groupId }, { rejectWithValue }) => {
        try {
            const result = await api.patch(`/expense/edit/${expenseId}`, data);
            toast.success(result?.updatedExpense?.type === 'settlement' ? "Settlement updated!" : "Expense updated!");
            return { expense: result.updatedExpense, isPersonal, groupId };
        } catch (error) {
            showError(error);
            return rejectWithValue(error.message);
        }
    }
);


export const deleteExpense = createAsyncThunk(
    'expense/deleteExpense',
    async ({ expenseId, isPersonal, groupId }, { rejectWithValue }) => {
        try {
            await api.delete(`/expense/delete/${expenseId}`);
            toast.success("Expense deleted!");
            return { expenseId, isPersonal, groupId };
        } catch (error) {
            showError(error);
            return rejectWithValue(error.message);
        }
    }
);

// Every cached list of one scope, as [key, entry].
const scopeLists = (state, scope) =>
    Object.entries(state.lists).filter(([key]) => key.startsWith(`${scope}:`));

const markScopeStale = (state, scope, exceptKey = null) => {
    for (const [key, entry] of scopeLists(state, scope)) {
        if (key !== exceptKey) entry.stale = true;
    }
};

const adjustTotals = (state, scope, delta) => {
    for (const [, entry] of scopeLists(state, scope)) {
        if (typeof entry.totalCount === 'number') entry.totalCount = Math.max(0, entry.totalCount + delta);
    }
};

const expenseSlice = createSlice({
    name: 'expense',
    initialState,
    reducers: {
        toggleExpenseForm: (state) => {
            state.toggleExpenseForm = !state.toggleExpenseForm;
        }
    },
    extraReducers: (builder) => {
        builder
            //getExpense
            .addCase(getExpenses.pending, (state, action) => {
                const { groupId = null, month = currentMonthKey(), isBackground = false } = action.meta.arg || {};
                const key = listKey(groupId, month);
                state.lists[key] = { ...(state.lists[key] || EMPTY_ENTRY), items: state.lists[key]?.items || [], status: 'loading' };
                if (!isBackground) state.expenseLoading = true;
            })
            .addCase(getExpenses.fulfilled, (state, action) => {
                state.expenseLoading = false;
                state.error = null;

                const { groupId, month, data, totalCount, stamp } = action.payload;
                const scope = scopeOf(groupId);
                const key = listKey(groupId, month);
                state.lists[key] = { items: data, totalCount, status: 'loaded', stale: false };
                if (stamp !== null) {
                    // Rows changed since the other months were loaded: they
                    // reload when opened again.
                    if (state.stamps[scope] !== undefined && state.stamps[scope] !== stamp) {
                        markScopeStale(state, scope, key);
                    }
                    state.stamps[scope] = stamp;
                }
            })
            .addCase(getExpenses.rejected, (state, action) => {
                state.expenseLoading = false;
                const { groupId = null, month = currentMonthKey() } = action.meta.arg || {};
                const entry = state.lists[listKey(groupId, month)];
                if (entry && entry.status === 'loading') entry.status = 'failed';
                if (action.meta.condition) return;
                state.error = action.payload
            })

            .addCase(checkExpenseStamp.fulfilled, (state, action) => {
                const { groupId, changed } = action.payload;
                if (changed) markScopeStale(state, scopeOf(groupId));
                // The stored stamp is only replaced by a list load, so a
                // change stays "changed" until the page has reloaded its month.
            })

            //addExpense
            .addCase(addExpense.pending, (state) => {
                state.expenseLoading = true;
            })
            .addCase(addExpense.fulfilled, (state, action) => {
                state.expenseLoading = false;
                const { expense, groupId } = action.payload;

                // Server returns the fully enriched row. It goes into the list
                // of its own month if that month is loaded; others load on demand.
                if (expense) {
                    const scope = scopeOf(groupId);
                    state.lists[listKey(groupId, monthOfExpense(expense))]?.items.unshift(expense);
                    adjustTotals(state, scope, 1);
                    // The page on screen reloads its month, which also brings
                    // the new stamp (no extra reload at the next check).
                    markScopeStale(state, scope);
                }

                state.error = null;
            })
            .addCase(addExpense.rejected, (state, action) => {
                state.expenseLoading = false;
                state.error = action.payload;
            })

            //editExpense
            .addCase(editExpense.pending, (state) => {
                state.expenseLoading = true;
            })
            .addCase(editExpense.fulfilled, (state, action) => {
                state.expenseLoading = false;
                const { expense, isPersonal, groupId } = action.payload;
                const scope = isPersonal ? 'p' : scopeOf(groupId);

                if (expense?._id) {
                    // A date change moves the row to its new month's list.
                    const target = isPersonal ? `p:${monthOfExpense(expense)}` : listKey(groupId, monthOfExpense(expense));
                    for (const [key, entry] of scopeLists(state, scope)) {
                        const at = entry.items.findIndex((e) => e?._id === expense._id);
                        if (key === target) {
                            if (at >= 0) entry.items[at] = expense;
                            else entry.items.unshift(expense);
                        } else if (at >= 0) {
                            entry.items.splice(at, 1);
                        }
                    }
                }
                markScopeStale(state, scope);

                state.error = null;
            })

            .addCase(editExpense.rejected, (state, action) => {
                state.expenseLoading = false;
                state.error = action.payload;
            })

            //deleteExpense
            .addCase(deleteExpense.pending, (state) => {
                state.expenseLoading = true;
            })
            .addCase(deleteExpense.fulfilled, (state, action) => {
                state.expenseLoading = false;
                const { expenseId, isPersonal, groupId } = action.payload;
                const scope = isPersonal ? 'p' : scopeOf(groupId);

                for (const [, entry] of scopeLists(state, scope)) {
                    entry.items = entry.items.filter((e) => e._id !== expenseId);
                }
                adjustTotals(state, scope, -1);
                markScopeStale(state, scope);

                state.error = null;
            })

            .addCase(deleteExpense.rejected, (state, action) => {
                state.expenseLoading = false;
                state.error = action.payload;
            })

            // Cleared on logout / session end by the root reducer (store.js).
    },
});

export const { toggleExpenseForm } = expenseSlice.actions;
export default expenseSlice.reducer;
