import { createSlice } from '@reduxjs/toolkit'
import { createAsyncThunk } from '@reduxjs/toolkit';
import { toast } from 'react-toastify';
import { api, showError } from '../api/client';

const initialState = {
    personalExpenses: [],
    groupExpenses: {},
    toggleExpenseForm: false,
    expenseLoading: false,
    error: null
};

export const getExpenses = createAsyncThunk(
    'expense/getExpenses',
    async (payload, { rejectWithValue }) => {
        const groupId = typeof payload === 'object' ? payload?.groupId : payload;
        const isBackground = typeof payload === 'object' ? payload?.isBackground : false;

        try {
            const result = await api.get(
                groupId ? `/expense/getAllExpense/${groupId}` : '/expense/getAllExpense',
                { background: isBackground }
            );
            return { groupId, data: result.expense };
        } catch (error) {
            showError(error);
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
            .addCase(getExpenses.pending, (state) => {
                state.expenseLoading = true;
            })
            .addCase(getExpenses.fulfilled, (state, action) => {
                state.expenseLoading = false;
                state.error = null;

                const { groupId, data } = action.payload;
                if (groupId) {
                    state.groupExpenses[groupId] = data;
                } else {
                    state.personalExpenses = data
                }
            })
            .addCase(getExpenses.rejected, (state, action) => {
                state.expenseLoading = false;
                if (
                    action.payload === 'Personal expenses already fetched' ||
                    action.payload === 'Group expenses already fetched'
                ) return;
                state.error = action.payload
            })

            //addExpense
            .addCase(addExpense.pending, (state) => {
                state.expenseLoading = true;
            })
            .addCase(addExpense.fulfilled, (state, action) => {
                state.expenseLoading = false;
                const { expense, groupId } = action.payload;

                // Server returns the fully enriched row; lists are newest-first.
                // A group list that was never loaded is left alone (fetched on demand).
                if (expense) {
                    if (groupId) {
                        state.groupExpenses[groupId]?.unshift(expense);
                    } else {
                        state.personalExpenses.unshift(expense);
                    }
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

                if (!expense?._id) {
                    // Nothing to merge; the caller refetches.
                } else if (isPersonal) {
                    state.personalExpenses = state.personalExpenses.map(e =>
                        e._id === expense._id ? expense : e
                    );
                } else if (state.groupExpenses[groupId]) {
                    state.groupExpenses[groupId] = state.groupExpenses[groupId].map(e =>
                        e._id === expense._id ? expense : e
                    );
                }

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

                if (isPersonal) {
                    state.personalExpenses = state.personalExpenses.filter(e => e._id !== expenseId);
                } else if (state.groupExpenses[groupId]) {
                    state.groupExpenses[groupId] = state.groupExpenses[groupId].filter(
                        e => e._id !== expenseId
                    );
                }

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