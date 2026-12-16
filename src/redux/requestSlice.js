import { createSlice, createAsyncThunk, createSelector } from "@reduxjs/toolkit";
import { toast } from "react-toastify";
import { api, showError } from "../api/client";

// Invitations. Lists are always fetched again when their screen opens; the
// cached list stays on screen meanwhile (no empty flash). Sent invitations are
// kept per group, so opening one group never shows or hides another's.
const initialState = {
    receivedRequest: [],
    receivedStatus: 'idle',          // 'idle' | 'loading' | 'loaded' | 'failed'
    sentByGroup: {},                 // { [groupId]: { items: [], status } }
    error: null
};

/* ================= GET RECEIVED REQUESTS ================= */
export const getReceivedRequests = createAsyncThunk('getReceivedRequests', async (_, { rejectWithValue }) => {
    try {
        return await api.get('/invite/view/received-request');
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
}, {
    // One request at a time.
    condition: (_, { getState }) => getState().request.receivedStatus !== 'loading',
});

/* ================= GET SENT REQUESTS ================= */
export const getSentRequests = createAsyncThunk('getSentRequests', async (groupId, { rejectWithValue }) => {
    try {
        const result = await api.get(`/invite/view/sent-request/${groupId}`);
        return { groupId, sentInvitations: result.sentInvitations || [] };
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
}, {
    // One request per group at a time; a finished one can always run again.
    condition: (groupId, { getState }) => Boolean(groupId) && getState().request.sentByGroup[groupId]?.status !== 'loading',
});

/* ================= REVIEW RECEIVED REQUEST ================= */
// status: accepted | rejected (by the invited user) or cancelled (by the
// group owner or the inviter).
export const reviewReceivedRequest = createAsyncThunk('reviewReceivedRequest', async ({ status, requestId, groupId }, { rejectWithValue }) => {
    try {
        const result = await api.post(`/invite/review/${status}/${requestId}/${groupId}`);
        toast.success(`Invitation ${status}`);
        return { ...result, groupId };
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});

/* ================= SEND INVITATION ================= */
// silent: no toast of its own (the caller shows one summary for a batch).
export const sendInvitation = createAsyncThunk('sendInvitation', async ({ groupId, invitedTo, silent = false }, { rejectWithValue }) => {
    try {
        const result = await api.post(`/invite/send/${groupId}`, { invitedTo });
        if (!silent) toast.success("Invitation sent");
        return result.invitation;
    } catch (error) {
        if (!silent) showError(error);
        return rejectWithValue(error.message);
    }
})

const requestSlice = createSlice({
    name: 'request',
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder

            //receivedRequests
            .addCase(getReceivedRequests.pending, (state) => {
                state.receivedStatus = 'loading';
            })
            .addCase(getReceivedRequests.fulfilled, (state, action) => {
                state.receivedStatus = 'loaded';
                state.receivedRequest = action.payload.receivedInvitations || [];
                state.error = null;
            })
            .addCase(getReceivedRequests.rejected, (state, action) => {
                state.receivedStatus = 'failed';
                state.error = action.payload;
            })

            //actionOnReceivedRequest
            .addCase(reviewReceivedRequest.fulfilled, (state, action) => {
                const { requestId, groupId } = action.payload;
                state.receivedRequest = state.receivedRequest.filter((req) => req._id !== requestId);
                const sent = groupId && state.sentByGroup[groupId];
                if (sent) sent.items = sent.items.filter((req) => req._id !== requestId);
                state.error = null;
            })
            .addCase(reviewReceivedRequest.rejected, (state, action) => {
                state.error = action.payload;
            })

            //getSentRequests
            .addCase(getSentRequests.pending, (state, action) => {
                const groupId = action.meta.arg;
                const entry = state.sentByGroup[groupId] || { items: [] };
                entry.status = 'loading';
                state.sentByGroup[groupId] = entry;
            })
            .addCase(getSentRequests.fulfilled, (state, action) => {
                const { groupId, sentInvitations } = action.payload;
                state.sentByGroup[groupId] = { items: sentInvitations, status: 'loaded' };
                state.error = null;
            })
            .addCase(getSentRequests.rejected, (state, action) => {
                const entry = state.sentByGroup[action.meta.arg];
                if (entry) entry.status = 'failed';
                state.error = action.payload;
            })

            //sendInvitation: the reply isn't populated with the user's name or
            //photo, so the caller refetches the group's sent list afterwards.
            .addCase(sendInvitation.rejected, (state, action) => {
                state.error = action.payload;
            })
    }
});

const EMPTY = [];

// Pending invitations of one group, shaped for the member list: the invited
// user's fields plus invitationId (the id Cancel must send).
export const selectSentForGroup = createSelector(
    [(state) => state.request.sentByGroup, (_, groupId) => groupId],
    (sentByGroup, groupId) => {
        const items = sentByGroup[groupId]?.items;
        if (!items) return EMPTY;
        return items.map((invitation) => ({
            ...(invitation.invitedTo || {}),
            invitationId: invitation._id,
        }));
    }
);

export const selectReceived = (state) => state.request.receivedRequest || EMPTY;

export default requestSlice.reducer;
