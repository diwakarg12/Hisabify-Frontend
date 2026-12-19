import { createSlice } from "@reduxjs/toolkit";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { toast } from "react-toastify";
import { api, showError } from "../api/client";

const initialState = {
    groups: [],
    // 'idle' until the group list is first requested. Screens that only need
    // the list once (ScanAndPay, Lend & Borrow modal) load it only while idle,
    // so a user with no groups doesn't trigger a fetch loop.
    groupsStatus: 'idle',            // 'idle' | 'loading' | 'loaded' | 'failed'
    isAddGroupFormOpen: false,
    groupLoading: false,
    error: null
}

export const searchUser = createAsyncThunk(
    'searchuser',
    async (query, { rejectWithValue }) => {
        if (!query || !query.trim()) {
            return rejectWithValue("Search query is required");
        }

        try {
            return await api.get(`/group/searchUser/${encodeURIComponent(query.trim())}`);
        } catch (error) {
            showError(error, "Search failed");
            return rejectWithValue(error.message);
        }
    }
);


export const createGroup = createAsyncThunk('createGroup', async (data, { rejectWithValue }) => {
    try {
        const result = await api.post('/group/create', data);
        toast.success("Group Created !");
        return result;
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});

export const updateGroup = createAsyncThunk('updateGroup', async ({ data, groupId }, { rejectWithValue }) => {
    try {
        const result = await api.put(`/group/update/${groupId}`, data);
        toast.success("Group Updated !");
        return result;
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});

export const removeUser = createAsyncThunk('removeUser', async ({ groupId, userId }, { rejectWithValue }) => {
    try {
        const result = await api.post(`/group/remove-user/${groupId}/${userId}`);
        toast.success("User removed");
        return result;
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});

// Guests are added through Redux so the group card, expense page, payer list
// and balances all see the new guest at once (balanceListeners.js).
export const addDummyUser = createAsyncThunk(
    'addDummyUser',
    async ({ groupId, name }, { rejectWithValue }) => {
        try {
            const result = await api.post(`/group/add-dummy/${groupId}`, { name });
            toast.success(`"${name}" added as a guest`);
            return { groupId, dummyMembers: result.dummyMembers };
        } catch (error) {
            showError(error, "Failed to add guest");
            return rejectWithValue(error.message);
        }
    }
);

export const removeDummyUser = createAsyncThunk(
    'removeDummyUser',
    async ({ groupId, dummyId }, { rejectWithValue }) => {
        try {
            const result = await api.delete(`/group/remove-dummy/${groupId}/${dummyId}`);
            toast.success("Dummy user removed");
            return { groupId, dummyId, dummyMembers: result.dummyMembers };
        } catch (error) {
            showError(error, "Failed to remove dummy user");
            return rejectWithValue(error.message);
        }
    }
);

export const deleteGroup = createAsyncThunk(
    'deleteGroup',
    async (groupId, { rejectWithValue }) => {
        try {
            const result = await api.delete(`/group/delete/${groupId}`);
            toast.success(result?.message || "Group deleted successfully");
            return { groupId };
        } catch (error) {
            showError(error, "Failed to delete group");
            return rejectWithValue(error.message);
        }
    }
);


// Leave a group (#12). newOwnerId: only when the owner leaves and picked
// someone; otherwise the server hands over to the longest-standing member.
// Errors (open balance) are shown by the dialog.
export const leaveGroup = createAsyncThunk(
    'leaveGroup',
    async ({ groupId, newOwnerId = null }, { rejectWithValue }) => {
        try {
            const result = await api.post(`/group/leave/${groupId}`, newOwnerId ? { newOwnerId } : {});
            toast.success(result?.message || "You left the group");
            return { groupId, newOwnerId: result?.newOwnerId || null };
        } catch (error) {
            return rejectWithValue({ message: error.message, status: error.status });
        }
    }
);

// isBackground (#13, live refresh): no loader, no error toast.
export const getAllGroup = createAsyncThunk(
    'getAllGroup',
    async ({ isBackground = false } = {}, { rejectWithValue }) => {
        try {
            return await api.get('/group/view', { background: isBackground });
        } catch (error) {
            if (!isBackground) showError(error);
            return rejectWithValue(error.message);
        }
    }
);


const groupSlice = createSlice({
    name: 'Group',
    initialState,
    reducers: {
        toggleAddGroupForm: (state) => {
            state.isAddGroupFormOpen = !state.isAddGroupFormOpen
        },
        resetSearchUsers: (state) => {
            state.users = [];
            state.groupLoading = false;
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder
            //getAllGroup
            .addCase(getAllGroup.pending, (state, action) => {
                if (!action.meta.arg?.isBackground) state.groupLoading = true;
                if (state.groupsStatus !== 'loaded') state.groupsStatus = 'loading';
            })
            .addCase(getAllGroup.fulfilled, (state, action) => {
                state.groupLoading = false;
                state.groupsStatus = 'loaded';
                state.groups = action.payload.groups;
                state.error = null;
            })
            .addCase(getAllGroup.rejected, (state, action) => {
                state.groupLoading = false;
                if (state.groupsStatus !== 'loaded') state.groupsStatus = 'failed';
                if (action.payload === "Groups already fetched") return;
                state.error = action.payload;
            })

            //createGroup
            .addCase(createGroup.pending, (state) => {
                state.groupLoading = true;
            })
            .addCase(createGroup.fulfilled, (state, action) => {
                state.groupLoading = false;
                state.groups.push(action.payload.group);
                state.error = null;
            })
            .addCase(createGroup.rejected, (state, action) => {
                state.groupLoading = false;
                state.error = action.payload;
            })

            //updateGroup
            .addCase(updateGroup.pending, (state) => {
                state.groupLoading = true;
            })
            .addCase(updateGroup.fulfilled, (state, action) => {
                state.groupLoading = false;
                state.groups = state.groups.map(group => group._id.toString() === action.payload.group._id.toString() ? action.payload.group : group);
                state.error = null;
            })
            .addCase(updateGroup.rejected, (state, action) => {
                state.groupLoading = false;
                state.error = action.payload;
            })

            //removeUserFromGroup
            .addCase(removeUser.pending, (state) => {
                state.groupLoading = true;
            })
            .addCase(removeUser.fulfilled, (state, action) => {
                state.groupLoading = false;
                const { groupId, userId } = action.payload;

                state.groups = state.groups.map(group =>
                    group._id === groupId
                        ? {
                            ...group,
                            members: group.members.filter(user => (user._id || user) !== userId),
                        }
                        : group
                );

                state.error = null;
            })
            .addCase(removeUser.rejected, (state, action) => {
                state.groupLoading = false;
                state.error = action.payload;
            })

            //addDummyUser
            .addCase(addDummyUser.fulfilled, (state, action) => {
                const { groupId, dummyMembers } = action.payload;
                state.groups = state.groups.map(group =>
                    group._id === groupId
                        ? { ...group, dummyMembers }
                        : group
                );
                state.error = null;
            })
            .addCase(addDummyUser.rejected, (state, action) => {
                state.error = action.payload;
            })

            //removeDummyUser
            .addCase(removeDummyUser.pending, (state) => {
                state.groupLoading = true;
            })
            .addCase(removeDummyUser.fulfilled, (state, action) => {
                state.groupLoading = false;
                const { groupId, dummyMembers } = action.payload;
                state.groups = state.groups.map(group =>
                    group._id === groupId
                        ? { ...group, dummyMembers }
                        : group
                );
                state.error = null;
            })
            .addCase(removeDummyUser.rejected, (state, action) => {
                state.groupLoading = false;
                state.error = action.payload;
            })

            //DeleteGroup
            .addCase(deleteGroup.pending, (state) => {
                state.groupLoading = true;
            })
            .addCase(deleteGroup.fulfilled, (state, action) => {
                state.groupLoading = false;
                state.groups = state.groups.filter(
                    group => String(group._id) !== String(action.payload?.groupId)
                );
                state.error = null;
            })

            .addCase(deleteGroup.rejected, (state, action) => {
                state.groupLoading = false;
                state.error = action.payload;
            })

            //LeaveGroup (#12)
            .addCase(leaveGroup.fulfilled, (state, action) => {
                state.groups = state.groups.filter(
                    group => String(group._id) !== String(action.payload?.groupId)
                );
            })

            // Cleared on logout / session end by the root reducer (store.js).
    }
});

export const { toggleAddGroupForm, resetSearchUsers } = groupSlice.actions;
export default groupSlice.reducer;