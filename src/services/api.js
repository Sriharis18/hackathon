import axios from 'axios';

const rawApiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
export const API_BASE_URL = rawApiBase;

function deriveSocketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL.replace(/\/+$/, '');
  }
  if (/^https?:\/\//i.test(rawApiBase)) {
    try {
      return new URL(rawApiBase).origin;
    } catch {
      // Fallback to same origin if VITE_API_BASE_URL is malformed
    }
  }
  return window.location.origin;
}

export const SOCKET_BASE_URL = deriveSocketUrl();

const TOKEN_STORAGE_KEY = 'flowpilot_jwt_session';

/**
 * Note for demo environments:
 * The backend issues an HTTP-only cookie AND a JWT token for cross-origin dev convenience.
 * Storing bearer tokens in sessionStorage is scoped to the browser tab for this dev demo;
 * in production deployments, rely strictly on HTTP-only Secure cookies.
 */
export function getAuthToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      setAuthToken(null);
    }
    return Promise.reject(error);
  }
);

export default api;
