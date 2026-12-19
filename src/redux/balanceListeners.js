import { createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { addExpense, editExpense, deleteExpense } from './expenseSlice';
import { createGroup, updateGroup, removeUser, addDummyUser, removeDummyUser, deleteGroup, leaveGroup, getAllGroup } from './groupSlice';
import { fetchBalanceSummary, fetchGroupBalances } from './balanceSlice';
import { fetchLendBorrow } from './lendBorrowSlice';

// Keeps server balances fresh after the user changes something, so no screen
// needs a reload. Only balances that are already loaded are refreshed.
export const balanceListener = createListenerMiddleware();

const refreshSummary = (api) => {
    const { summary } = api.getState().balance;
    if (summary.data || summary.status !== 'idle') {
        api.dispatch(fetchBalanceSummary({ month: summary.month, isBackground: true }));
    }
};

// Group expense added, edited or deleted (settlements included).
balanceListener.startListening({
    matcher: isAnyOf(addExpense.fulfilled, editExpense.fulfilled, deleteExpense.fulfilled),
    effect: (action, api) => {
        const groupId = action.payload?.groupId;
        if (!groupId) return; // personal expense: group balances are unaffected
        const cached = api.getState().balance.byGroup[groupId];
        if (cached) {
            api.dispatch(fetchGroupBalances({ groupId, month: cached.month || null, isBackground: true }));
        }
        refreshSummary(api);
        // A settlement may have created, changed or removed a Lend & Borrow
        // record ("Move to Lend & Borrow"). Refresh the list if it is loaded.
        if (api.getState().lendBorrow.status !== 'idle') {
            api.dispatch(fetchLendBorrow({ isBackground: true }));
        }
    },
});

// Group created, changed, deleted, a guest added, or someone removed.
balanceListener.startListening({
    matcher: isAnyOf(createGroup.fulfilled, updateGroup.fulfilled, removeUser.fulfilled, addDummyUser.fulfilled, removeDummyUser.fulfilled, deleteGroup.fulfilled, leaveGroup.fulfilled),
    effect: (action, api) => {
        const groupId = action.payload?.groupId;
        const cached = groupId && api.getState().balance.byGroup[groupId];
        if (cached && !deleteGroup.fulfilled.match(action) && !leaveGroup.fulfilled.match(action)) {
            api.dispatch(fetchGroupBalances({ groupId, month: cached.month || null, isBackground: true }));
        }
        refreshSummary(api);
    },
});

// The group list was reloaded and its members or guests changed (for example
// a guest added outside Redux). A reload with no change does nothing, so the
// first load of a page doesn't fetch the summary twice. Debounced.
let lastGroupsSignature = null;
const groupsSignature = (groups = []) =>
    groups
        .map((g) => `${g._id}:${(g.members || []).length}:${(g.dummyMembers || []).map((d) => d._id).join(',')}`)
        .sort()
        .join('|');

balanceListener.startListening({
    actionCreator: getAllGroup.fulfilled,
    effect: async (action, api) => {
        const signature = groupsSignature(action.payload?.groups);
        const changed = lastGroupsSignature !== null && signature !== lastGroupsSignature;
        lastGroupsSignature = signature;
        if (!changed) return;
        api.cancelActiveListeners();
        await api.delay(300);
        refreshSummary(api);
    },
});
