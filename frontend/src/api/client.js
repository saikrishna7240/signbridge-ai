const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim();
const API_BASE = (
  rawApiUrl || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/+$/, "");

const TOKEN_STORAGE_KEY = "signbridge_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, status, code = "API_ERROR", details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, isFormData = false, token } = options;
  const authToken = token !== undefined ? token : getStoredToken();

  const headers = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Cannot reach the SignBridge API server. Please ensure the Express backend is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.detail ||
      data?.message ||
      `Request failed (${response.status})`;
    const code = data?.error?.code || "HTTP_ERROR";
    const details = data?.error?.details || null;
    throw new ApiError(message, response.status, code, details);
  }

  return data;
}

export { API_BASE };
