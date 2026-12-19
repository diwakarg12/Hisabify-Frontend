import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api, showError } from '../api/client';
import { reviewReceivedRequest } from './requestSlice';

// Notifications and the two header badges (#13). The header, the dialog and
// live updates share this state. It is cleared with every other slice when a
// session ends (store.js).
const PAGE_SIZE = 20;

const initialState = {
  items: [],
  hasMore: false,
  listStatus: 'idle',      // 'idle' | 'loading' | 'loaded' | 'failed'
  moreStatus: 'idle',
  unreadCount: 0,
  pendingInvites: 0,
  live: false,             // the live connection is up (polling slows down)
  hidden: {},              // deleted on screen, waiting for the Undo window
};

/* Badge counts: cheap, polled and refreshed on signals. */
export const fetchNotificationCounts = createAsyncThunk('notification/counts', async (_, { rejectWithValue }) => {
  try {
    return await api.get('/notification/unread-count', { background: true });
  } catch (error) {
    return rejectWithValue(error.message);
  }
});

/* The newest page (replaces the list). background: no loader, no error toast. */
export const fetchNotifications = createAsyncThunk(
  'notification/fetch',
  async ({ background = false } = {}, { rejectWithValue }) => {
    try {
      return await api.get(`/notification/getAll?limit=${PAGE_SIZE}`, { background: true });
    } catch (error) {
      if (!background) showError(error, 'Could not load notifications');
      return rejectWithValue(error.message);
    }
  },
  { condition: (_, { getState }) => getState().notification.listStatus !== 'loading' }
);

/* The next older page. */
export const fetchMoreNotifications = createAsyncThunk(
  'notification/fetchMore',
  async (_, { getState, rejectWithValue }) => {
    const { items } = getState().notification;
    const last = items[items.length - 1];
    try {
      const before = encodeURIComponent(last.createdAt);
      return await api.get(`/notification/getAll?limit=${PAGE_SIZE}&before=${before}`, { background: true });
    } catch (error) {
      showError(error, 'Could not load more notifications');
      return rejectWithValue(error.message);
    }
  },
  {
    condition: (_, { getState }) => {
      const s = getState().notification;
      return s.hasMore && s.moreStatus !== 'loading' && s.items.length > 0;
    },
  }
);

export const markNotificationRead = createAsyncThunk('notification/markRead', async (id, { rejectWithValue }) => {
  try {
    return await api.put(`/notification/markAsRead/${id}`, undefined, { background: true });
  } catch (error) {
    // Already gone (deleted on another device): nothing to tell.
    if (error.status !== 404) showError(error);
    return rejectWithValue(error.message);
  }
});

export const markAllNotificationsRead = createAsyncThunk('notification/markAllRead', async (_, { rejectWithValue }) => {
  try {
    return await api.put('/notification/markAllRead', undefined, { background: true });
  } catch (error) {
    showError(error);
    return rejectWithValue(error.message);
  }
});

// Sent only after the Undo window (the item is already hidden with hideNotification).
export const deleteNotification = createAsyncThunk('notification/delete', async (id, { rejectWithValue }) => {
  try {
    return await api.delete(`/notification/${id}`, { background: true });
  } catch (error) {
    if (error.status !== 404) showError(error, 'Could not delete the notification');
    return rejectWithValue(error.message);
  }
});

export const clearReadNotifications = createAsyncThunk('notification/clearRead', async (_, { rejectWithValue }) => {
  try {
    return await api.delete('/notification/read', { background: true });
  } catch (error) {
    showError(error);
    return rejectWithValue(error.message);
  }
});

const notificationSlice = createSlice({
  name: 'notification',
  initialState,
  reducers: {
    setLive: (state, action) => {
      state.live = Boolean(action.payload);
    },
    // Optimistic delete: hidden at once, restored by Undo or a failed delete.
    hideNotification: (state, action) => {
      const item = state.items.find((n) => n._id === action.payload);
      if (!item) return;
      state.hidden[item._id] = item;
      state.items = state.items.filter((n) => n._id !== item._id);
      if (!item.isRead) state.unreadCount = Math.max(0, state.unreadCount - 1);
    },
    restoreNotification: (state, action) => {
      const item = state.hidden[action.payload];
      if (!item) return;
      delete state.hidden[action.payload];
      state.items.push(item);
      state.items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      if (!item.isRead) state.unreadCount += 1;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotificationCounts.fulfilled, (state, action) => {
        state.unreadCount = action.payload.unreadCount || 0;
        // Old servers (before #13) don't send it.
        if (typeof action.payload.pendingInvites === 'number') state.pendingInvites = action.payload.pendingInvites;
      })

      .addCase(fetchNotifications.pending, (state) => {
        state.listStatus = 'loading';
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        const hidden = state.hidden;
        state.listStatus = 'loaded';
        state.items = (action.payload.notifications || []).filter((n) => !hidden[n._id]);
        state.hasMore = Boolean(action.payload.hasMore);
        state.unreadCount = action.payload.unreadCount || 0;
      })
      .addCase(fetchNotifications.rejected, (state) => {
        state.listStatus = 'failed';
      })

      .addCase(fetchMoreNotifications.pending, (state) => {
        state.moreStatus = 'loading';
      })
      .addCase(fetchMoreNotifications.fulfilled, (state, action) => {
        state.moreStatus = 'idle';
        const known = new Set(state.items.map((n) => n._id));
        for (const n of action.payload.notifications || []) {
          if (!known.has(n._id) && !state.hidden[n._id]) state.items.push(n);
        }
        state.hasMore = Boolean(action.payload.hasMore);
      })
      .addCase(fetchMoreNotifications.rejected, (state) => {
        state.moreStatus = 'idle';
      })

      .addCase(markNotificationRead.pending, (state, action) => {
        const item = state.items.find((n) => n._id === action.meta.arg);
        if (item && !item.isRead) {
          item.isRead = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        if (typeof action.payload.unreadCount === 'number') state.unreadCount = action.payload.unreadCount;
      })

      .addCase(markAllNotificationsRead.pending, (state) => {
        state.items.forEach((n) => { n.isRead = true; });
        state.unreadCount = 0;
      })

      .addCase(deleteNotification.fulfilled, (state, action) => {
        delete state.hidden[action.meta.arg];
        if (typeof action.payload.unreadCount === 'number') state.unreadCount = action.payload.unreadCount;
      })
      .addCase(deleteNotification.rejected, (state, action) => {
        const id = action.meta.arg;
        const item = state.hidden[id];
        delete state.hidden[id];
        // Gone already (404): leave it out. Anything else: show it again.
        if (item && action.payload && !/not found/i.test(action.payload)) {
          state.items.push(item);
          state.items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          if (!item.isRead) state.unreadCount += 1;
        }
      })

      .addCase(clearReadNotifications.pending, (state) => {
        state.items = state.items.filter((n) => !n.isRead);
      })
      .addCase(clearReadNotifications.fulfilled, (state, action) => {
        if (typeof action.payload.unreadCount === 'number') state.unreadCount = action.payload.unreadCount;
      })

      // Accepted or declined (Requests dialog or a notification tile).
      .addCase(reviewReceivedRequest.fulfilled, (state, action) => {
        const { requestId, status } = action.payload;
        if (status === 'accepted' || status === 'rejected') {
          state.pendingInvites = Math.max(0, state.pendingInvites - 1);
        }
        for (const n of state.items) {
          const inv = n.invitationId;
          if (inv && (inv._id || inv) === requestId) {
            n.invitationId = { _id: requestId, status };
            if (n.action === 'INVITED' && !n.isRead) {
              n.isRead = true;
              state.unreadCount = Math.max(0, state.unreadCount - 1);
            }
          }
        }
      });
  },
});

export const { setLive, hideNotification, restoreNotification } = notificationSlice.actions;
export default notificationSlice.reducer;
