import { createSlice } from "@reduxjs/toolkit";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { toast } from 'react-toastify';
import { api, showError } from "../api/client";

const initialState = {
    messages: [],
    messageLoading: false,
    error: null,
    isFetched: false,
};

export const sendMessage = createAsyncThunk("sendMessage", async (data, { rejectWithValue }) => {
    try {
        const result = await api.post('/message/send', data);
        toast.success("Message sent !")
        return result;
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});


export const deleteMessage = createAsyncThunk("deleteMessage", async (id, { rejectWithValue }) => {
    try {
        await api.delete(`/message/delete/${id}`);
        toast.success("Message deleted!");
        return { messageId: id };
    } catch (error) {
        showError(error);
        return rejectWithValue(error.message);
    }
});

export const getAllMessage = createAsyncThunk(
    "message/getAllMessages",
    async (_, { getState, rejectWithValue }) => {
        const state = getState();

        // 🛑 Prevent unnecessary fetch
        if (state.message.isFetched) {
            return rejectWithValue("Messages already fetched");
        }

        try {
            return await api.get('/message/getAll');
        } catch (error) {
            showError(error);
            return rejectWithValue(error.message);
        }
    }
);

const messageSlice = createSlice({
    name: "Message",
    initialState,
    extraReducers: (builder) => {
        builder
            // getAllMessages
            .addCase(getAllMessage.pending, (state) => {
                state.messageLoading = true
            })
            .addCase(getAllMessage.fulfilled, (state, action) => {
                state.messageLoading = false
                state.messages = action.payload.messages
                state.error = null
            })
            .addCase(getAllMessage.rejected, (state, action) => {
                state.messageLoading = false;
                state.error = action.payload
            })

            // sendMessage
            .addCase(sendMessage.pending, (state) => {
                state.messageLoading = true
            })
            .addCase(sendMessage.fulfilled, (state, action) => {
                state.messageLoading = false
                state.messages = [...state.messages, action.payload.data]
                state.error = null
            })
            .addCase(sendMessage.rejected, (state, action) => {
                state.messageLoading = false
                state.error = action.payload
            })

            // deleteMessage
            .addCase(deleteMessage.pending, (state) => {
                state.messageLoading = true
            })
            .addCase(deleteMessage.fulfilled, (state, action) => {
                state.messageLoading = false
                state.messages = state.messages.filter(
                    (msg) => msg._id !== action.payload.messageId
                );
                state.error = null
            })
            .addCase(deleteMessage.rejected, (state, action) => {
                state.messageLoading = false
                state.error = action.payload
            })
    },

});

export default messageSlice.reducer;