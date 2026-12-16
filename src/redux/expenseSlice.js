import { createSlice } from '@reduxjs/toolkit'
import { createAsyncThunk, isAnyOf } from '@reduxjs/toolkit';
import { logout } from './authSlice';
import { toast } from 'react-toastify';
import { API_BASE_URL, getAuthHeaders } from '../config/Api';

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
            const url = groupId
                ? `${API_BASE_URL}/expense/getAllExpense/${groupId}`
                : `${API_BASE_URL}/expense/getAllExpense`;

            const headers = getAuthHeaders(isBackground ? { "x-background-sync": "true" } : {});

            const response = await fetch(url, {
                method: 'GET',
                headers,
                credentials: "include"
            });

            const result = await response.json();

            if (!response.ok) {
                toast.error(result?.message);
                return rejectWithValue(result?.message);
            }

            return { groupId, data: result.expense };

        } catch (error) {
            toast.error(error?.message);
            return rejectWithValue(error?.message || "Something went wrong");
        }
    }
);

export const addExpense = createAsyncThunk(
    'expense/addExpense',
    async ({ data, groupId }, { rejectWithValue }) => {
        try {
            const url = groupId
                ? `${API_BASE_URL}/expense/add/${groupId}`
                : `${API_BASE_URL}/expense/add`;

            const response = await fetch(url, {
                method: 'POST',
                headers: getAuthHeaders(),
                credentials: "include",
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (!response.ok) {
                toast.error(result?.message);
                return rejectWithValue(result?.message);
            }

            toast.success(data?.type === 'settlement' ? "Settlement recorded!" : "Expense added!");
            return { expense: result.expense, groupId };

        } catch (error) {
            toast.error(error?.message);
            return rejectWithValue(error?.message);
        }
    }
);


export const editExpense = createAsyncThunk(
    'expense/editExpense',
    async ({ data, expenseId, isPersonal, groupId }, { rejectWithValue }) => {
        try {
            const response = await fetch(
                `${API_BASE_URL}/expense/edit/${expenseId}`,
                {
                    method: 'PATCH',
                    headers: getAuthHeaders(),
                    credentials: "include",
                    body: JSON.stringify(data)
                }
            );

            const result = await response.json();

            if (!response.ok) {
                toast.error(result?.message);
                return rejectWithValue(result?.message);
            }

            toast.success(result?.updatedExpense?.type === 'settlement' ? "Settlement updated!" : "Expense updated!");
            return { expense: result.updatedExpense, isPersonal, groupId };

        } catch (error) {
            toast.error(error?.message);
            return rejectWithValue(error?.message);
        }
    }
);


export const deleteExpense = createAsyncThunk(
    'expense/deleteExpense',
    async ({ expenseId, isPersonal, groupId }, { rejectWithValue }) => {
        try {
            const response = await fetch(
                `${API_BASE_URL}/expense/delete/${expenseId}`,
                {
                    method: 'DELETE',
                    headers: getAuthHeaders(),
                    credentials: 'include'
                }
            );

            const result = await response.json();

            if (!response.ok) {
                toast.error(result?.message);
                return rejectWithValue(result?.message);
            }

            toast.success("Expense deleted!");
            return { expenseId, isPersonal, groupId };

        } catch (error) {
            toast.error(error?.message);
            return rejectWithValue(error?.message);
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

            // Clear this user's lists on logout so the next user never sees them.
            // The token is removed whether or not the server call succeeded.
            .addMatcher(isAnyOf(logout.fulfilled, logout.rejected), () => initialState)
    },
});

export const { toggleExpenseForm } = expenseSlice.actions;
export default expenseSlice.reducer;