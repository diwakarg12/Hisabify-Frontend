import { createSlice } from "@reduxjs/toolkit";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { toast } from 'react-toastify';
import { api, showError, readLegacyToken, clearLegacyToken } from "../api/client";

// sessionStatus: the first session check on page load. 'checking' until the
// server answers; 'offline' when it couldn't be reached (the session may still
// be valid, so the user is not sent to /login). Only WithAuthRoutes and the
// /login redirect wait on it.
// authLoading: a login / signup / logout / reset form is busy.
// profileSaving: a profile, email or phone update is in flight.
const initialState = {
    user: null,
    sessionStatus: 'checking',
    authLoading: false,
    profileSaving: false,
    error: null,
    isAuthenticated: false
};

export const register = createAsyncThunk('create', async (user, { rejectWithValue }) => {
    try {
        const result = await api.post('/auth/signup', user);
        toast.success("Signup Successful!");
        return result;
    } catch (error) {
        showError(error, "Registration failed");
        return rejectWithValue(error.message);
    }
})

export const login = createAsyncThunk('login', async (user, { rejectWithValue }) => {
    try {
        const result = await api.post('/auth/login', user);
        toast.success("Login Successful!");
        return result;
    } catch (error) {
        showError(error, "Login failed");
        return rejectWithValue(error.message);
    }
})

export const sendResetOtp = createAsyncThunk(
    'sendResetOtp',
    async (email, { rejectWithValue }) => {
        try {
            const result = await api.post('/auth/send-reset-otp', { email });
            toast.success(result?.message || "If an account exists for this email, an OTP has been sent to it");
            return result;
        } catch (error) {
            showError(error, "Failed to send OTP");
            return rejectWithValue(error.message);
        }
    }
);

export const verifyResetOtp = createAsyncThunk(
    'verifyResetOtp',
    async (data, { rejectWithValue }) => {
        try {
            const result = await api.post('/auth/verify-reset-otp', data);
            toast.success("Password reset successful!");
            return result;
        } catch (error) {
            showError(error, "OTP verification failed");
            return rejectWithValue(error.message);
        }
    }
);

// Every slice is cleared on logout.fulfilled / logout.rejected (store.js).
export const logout = createAsyncThunk('logout', async (_, { rejectWithValue }) => {
    clearLegacyToken();
    try {
        const result = await api.post('/auth/logout');
        toast.success("Logged out successfully!");
        return result;
    } catch (error) {
        showError(error, "Logout failed");
        return rejectWithValue(error.message);
    }
})

// On page load. A session from before #6 has its token in localStorage and no
// cookie: the token is sent once here, the server answers with the cookie,
// and the token is deleted (kept only if the server couldn't be reached).
export const checkAuth = createAsyncThunk('checkAuth', async (_, { getState, rejectWithValue }) => {
    const state = getState();
    if (state?.auth?.isAuthenticated && state?.auth?.user) {
        return { alreadyChecked: true };
    }
    const legacyToken = readLegacyToken();
    try {
        const result = await api.get('/auth/check', legacyToken ? { headers: { Authorization: `Bearer ${legacyToken}` } } : undefined);
        if (legacyToken) clearLegacyToken();
        return result;
    } catch (error) {
        if (legacyToken && error.status !== 0) clearLegacyToken();
        return rejectWithValue({ message: error.message, status: error.status });
    }
});

export const updateProfile = createAsyncThunk('updateProfile', async (data, { rejectWithValue }) => {
    try {
        const result = await api.patch('/profile/update', data);
        toast.success("Profile updated successfully!");
        return result;
    } catch (error) {
        showError(error, "Failed to update profile");
        return rejectWithValue(error.message);
    }
});

export const updatePhone = createAsyncThunk('updatePhone', async ({ phone, currentPassword }, { rejectWithValue }) => {
    try {
        const result = await api.patch('/profile/update-phone', { phone, currentPassword });
        toast.success("Phone number updated successfully!");
        return result;
    } catch (error) {
        showError(error, "Failed to update phone number");
        return rejectWithValue(error.message);
    }
});

// Email change with a code sent to the new address (#12). The calling dialog
// shows errors inline, so these thunks don't toast; the rejection carries
// { message, status, details }.
const rejectApi = (error, rejectWithValue) =>
    rejectWithValue({ message: error.message, status: error.status, details: error.details || null });

export const startEmailChange = createAsyncThunk('startEmailChange', async ({ newEmail, currentPassword }, { rejectWithValue }) => {
    try {
        return await api.post('/profile/email-change/start', { newEmail, currentPassword }, { background: true });
    } catch (error) {
        return rejectApi(error, rejectWithValue);
    }
});

export const confirmEmailChange = createAsyncThunk('confirmEmailChange', async ({ code }, { rejectWithValue }) => {
    try {
        const result = await api.post('/profile/email-change/confirm', { code }, { background: true });
        toast.success("Email address updated");
        return result;
    } catch (error) {
        return rejectApi(error, rejectWithValue);
    }
});

// Settings (#12). The caller updates the switch first and reverts on failure.
export const updateSettings = createAsyncThunk('updateSettings', async (changes, { rejectWithValue }) => {
    try {
        return await api.patch('/profile/settings', changes, { background: true });
    } catch (error) {
        showError(error, "Couldn't save the setting");
        return rejectApi(error, rejectWithValue);
    }
});

// Needs the password (#12). Every slice is cleared on deleteProfile.fulfilled
// (store.js). Errors (wrong password, open balances) are shown by the dialog.
export const deleteProfile = createAsyncThunk('deleteProfile', async ({ currentPassword } = {}, { rejectWithValue }) => {
    try {
        const result = await api.delete('/profile/delete', { body: { currentPassword } });
        toast.success("Your account has been deleted");
        return result;
    } catch (error) {
        return rejectApi(error, rejectWithValue);
    }
})


const authSlice = createSlice({
    name: "auth",
    initialState,

    reducers: {
        // The API answered 401: the session expired, was revoked or the account
        // is gone. store.js clears every slice on this action.
        sessionEnded: () => {},
        // Optimistic settings change (#12): { defaultCategory } or { notifications: {...} }.
        setSettingsLocal: (state, action) => {
            if (!state.user) return;
            const current = state.user.settings || { defaultCategory: null, notifications: {} };
            const { notifications, ...rest } = action.payload || {};
            state.user.settings = {
                ...current,
                ...rest,
                notifications: { ...(current.notifications || {}), ...(notifications || {}) },
            };
        },
    },
    extraReducers: (builder) => {
        builder
            //Register
            .addCase(register.pending, (state) => {
                state.authLoading = true;
            })
            .addCase(register.fulfilled, (state, action) => {
                state.authLoading = false;
                state.user = action.payload.user;
                state.error = null;
                state.isAuthenticated = true;
            })
            .addCase(register.rejected, (state, action) => {
                state.authLoading = false;
                state.error = action.payload;
            })

            //Login
            .addCase(login.pending, (state) => {
                state.authLoading = true;
            })
            .addCase(login.fulfilled, (state, action) => {
                state.authLoading = false;
                state.user = action.payload.user;
                state.error = null;
                state.isAuthenticated = true;
            })
            .addCase(login.rejected, (state, action) => {
                state.authLoading = false;
                state.error = action.payload;
            })

            //Logout
            .addCase(logout.pending, (state) => {
                state.authLoading = true
            })
            .addCase(logout.fulfilled, (state) => {
                state.authLoading = false;
                state.user = null;
                state.error = null;
                state.isAuthenticated = false;
            })
            .addCase(logout.rejected, (state, action) => {
                state.authLoading = false;
                state.error = action.payload;
            })

            //Password reset forms
            .addCase(sendResetOtp.pending, (state) => { state.authLoading = true; })
            .addCase(sendResetOtp.fulfilled, (state) => { state.authLoading = false; })
            .addCase(sendResetOtp.rejected, (state) => { state.authLoading = false; })
            .addCase(verifyResetOtp.pending, (state) => { state.authLoading = true; })
            .addCase(verifyResetOtp.fulfilled, (state) => { state.authLoading = false; })
            .addCase(verifyResetOtp.rejected, (state) => { state.authLoading = false; })

            //checkAuth 
            .addCase(checkAuth.pending, (state) => {
                if (!state?.isAuthenticated) {
                    state.sessionStatus = 'checking';
                }
            })
            .addCase(checkAuth.fulfilled, (state, action) => {
                state.sessionStatus = 'ready';
                if (action?.payload?.alreadyChecked) return
                state.user = action.payload.user;
                state.isAuthenticated = true;
                state.error = null;
            })
            .addCase(checkAuth.rejected, (state, action) => {
                // 0 = no answer at all, 5xx = API down or timed out: the cookie may
                // still be valid, so offer a retry instead of the login page.
                const status = action.payload?.status;
                state.sessionStatus = status === 0 || status >= 500 ? 'offline' : 'ready';
                state.user = null;
                state.error = action.payload?.message || null;
                state.isAuthenticated = false;
            })

            //update-profile
            .addCase(updateProfile.pending, (state) => {
                state.profileSaving = true;
            })
            .addCase(updateProfile.fulfilled, (state, action) => {
                state.profileSaving = false;
                state.user = action.payload.user;
                state.error = null;
            })
            .addCase(updateProfile.rejected, (state, action) => {
                state.profileSaving = false;
                state.error = action.payload;
            })

            //email change (#12)
            .addCase(confirmEmailChange.fulfilled, (state, action) => {
                if (action.payload?.user) state.user = action.payload.user;
            })

            //settings (#12): applied first by setSettingsLocal, confirmed here
            .addCase(updateSettings.fulfilled, (state, action) => {
                if (state.user && action.payload?.settings) state.user.settings = action.payload.settings;
            })

            //update-phone
            .addCase(updatePhone.pending, (state) => {
                state.profileSaving = true;
            })
            .addCase(updatePhone.fulfilled, (state, action) => {
                state.profileSaving = false;
                state.user = action.payload.user;
                state.error = null;
            })
            .addCase(updatePhone.rejected, (state, action) => {
                state.profileSaving = false;
                state.error = action.payload;
            })

            //delete-profile
            .addCase(deleteProfile.pending, (state) => {
                state.authLoading = true;
            })
            .addCase(deleteProfile.fulfilled, (state) => {
                state.authLoading = false;
                state.user = null;
                state.isAuthenticated = false;
                state.error = null;
            })
            .addCase(deleteProfile.rejected, (state) => {
                state.authLoading = false;
            })
    }
});

export const { sessionEnded, setSettingsLocal } = authSlice.actions;
export default authSlice.reducer;