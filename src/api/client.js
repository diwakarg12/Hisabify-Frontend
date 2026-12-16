// The one API client (#6). Every request goes to /api on this site's own
// domain (a Vercel rewrite in production, the Vite proxy in dev), so the
// login cookie is first-party (SameSite=Lax) and no token is kept in JS.
//
// The server answers /api with { data, error }. api.* resolves to `data`, or
// throws an ApiError { status, code, message, details }.
//
// A 401 means the session is over (expired, revoked by a password reset, or
// the account was deleted). Outside the auth endpoints, the first 401 calls
// the handler the store registers with setOnSessionEnded; later ones are
// ignored until a new session starts.

import { toast } from 'react-toastify';

const API_BASE = '/api';

// These answer 401 (or never) as part of their own flow; no global handling.
const AUTH_FLOW_PATHS = [
    '/auth/login',
    '/auth/signup',
    '/auth/send-reset-otp',
    '/auth/verify-reset-otp',
    '/auth/logout',
    '/auth/check',
];
// A successful answer from one of these means a session (re)started.
const SESSION_START_PATHS = ['/auth/login', '/auth/signup', '/auth/check'];

export class ApiError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

let onSessionEnded = null;
let sessionEnded = false;

export const setOnSessionEnded = (handler) => {
    onSessionEnded = handler;
};

const startsWithAny = (path, list) => list.some((p) => path === p || path.startsWith(`${p}?`) || path.startsWith(`${p}/`));

const request = async (method, path, { body, background = false, headers = {} } = {}) => {
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, {
            method,
            credentials: 'same-origin',
            headers: {
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...(background ? { 'x-background-sync': 'true' } : {}),
                ...headers,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new ApiError(0, 'NETWORK', 'Could not reach the server, please check your connection');
    }

    let payload = null;
    try {
        payload = await response.json();
    } catch {
        payload = null;
    }

    const error = payload && typeof payload === 'object' ? payload.error : null;
    if (!response.ok || error) {
        const apiError = new ApiError(
            response.status,
            error?.code || (response.status >= 500 ? 'SERVER_ERROR' : 'ERROR'),
            error?.message || 'Something went wrong, please try again',
            error?.details
        );
        if (response.status === 401 && !startsWithAny(path, AUTH_FLOW_PATHS) && !sessionEnded) {
            sessionEnded = true;
            onSessionEnded?.(apiError);
        }
        throw apiError;
    }

    // Anything else (e.g. index.html because /api isn't routed) is not our API.
    if (!payload || typeof payload !== 'object' || !('data' in payload)) {
        throw new ApiError(response.status, 'BAD_RESPONSE', 'Unexpected reply from the server, please try again');
    }

    if (startsWithAny(path, SESSION_START_PATHS)) sessionEnded = false;
    return payload.data;
};

export const api = {
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    put: (path, body, options) => request('PUT', path, { ...options, body }),
    patch: (path, body, options) => request('PATCH', path, { ...options, body }),
    delete: (path, options) => request('DELETE', path, options),
};

// Message for a toast, or null when no toast should be shown: a 401 is
// announced once by the session-ended handler, not by every failing call.
export const toastMessage = (error, fallback = 'Something went wrong') => {
    if (error?.status === 401 && error?.code === 'UNAUTHENTICATED') return null;
    return error?.message || fallback;
};

export const showError = (error, fallback) => {
    const message = toastMessage(error, fallback);
    if (message) toast.error(message);
};

// The pre-#6 client kept the JWT in localStorage. It is sent once, to
// /auth/check, which answers with the cookie; then it is deleted.
const LEGACY_TOKEN_KEY = 'token';
export const readLegacyToken = () => {
    try {
        return localStorage.getItem(LEGACY_TOKEN_KEY);
    } catch {
        return null;
    }
};
export const clearLegacyToken = () => {
    try {
        localStorage.removeItem(LEGACY_TOKEN_KEY);
    } catch {
        // storage unavailable: nothing to clear
    }
};
