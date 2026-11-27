// Picks the API implementation.
// No VITE_API_URL set  -> DEMO mode (Thandi's dataset, runs fully in the browser).
// VITE_API_URL=https://... -> LIVE mode against the FastAPI backend.
import * as mock from './mock.js';
import * as http from './http.js';

export const DEMO = !import.meta.env.VITE_API_URL;
export const api = DEMO ? mock : http;
