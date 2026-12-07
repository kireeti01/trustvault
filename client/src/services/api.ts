import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

// Kept strictly in memory (never localStorage) to prevent XSS token persistence
let csrfTokenMemory: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfTokenMemory = token;
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfTokenMemory) {
    config.headers.set('X-CSRF-Token', csrfTokenMemory);
  }
  return config;
});
