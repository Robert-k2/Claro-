
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 4000;
const TIMEOUT_MS = 10000;

// Automatically detect backend address
function getApiUrl() {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL;

  if (configuredUrl) {
    return configuredUrl
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api$/, '');
  }

  // Expo Web
  if (Platform.OS === 'web') {
    return `http://${window.location.hostname}:${PORT}`;
  }

  // Expo Go
  const expoHost =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost;

  if (expoHost) {
    const hostname = expoHost
      .replace(/^https?:\/\//, '')
      .replace(/^exp:\/\//, '')
      .split('/')[0]
      .split(':')[0];

    if (!/\.exp\.direct$|\.ngrok/.test(hostname)) {
      return `http://${hostname}:${PORT}`;
    }
  }

  if (Platform.OS === 'android') {
    return `http://10.0.2.2:${PORT}`;
  }

  return 'http://localhost:4000';
}

export const BASE_URL = getApiUrl();
export const MODE = 'MongoDB';

console.log('[api] BASE_URL =', BASE_URL);

// Authentication session
let token = null;
let onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export function logout() {
  token = null;
}

export function isLoggedIn() {
  return token !== null;
}

// API error
export class ApiError extends Error {
  constructor(message, status, isNetwork = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetwork = isNetwork;
  }
}

// Check backend connection
export async function checkServer() {
  const url = `${BASE_URL}/api/health`;
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    5000
  );

  try {
    const response = await fetch(url, {
      signal: controller.signal
    });

    return { ok: response.ok, url };

  } catch (error) {
    return {
      ok: false,
      url,
      error: String(error?.message || error)
    };

  } finally {
    clearTimeout(timer);
  }
}

// Common API request handler
async function req(method, path, body) {
  const headers = {
    'Content-Type': 'application/json'
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    TIMEOUT_MS
  );

  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });

  } catch (error) {
    console.error(
      `API connection failed: ${BASE_URL}${path}`,
      error
    );

    const timedOut = error?.name === 'AbortError';

    throw new ApiError(
      `${timedOut ? 'Timed out connecting to' : 'Unable to connect to'} ${BASE_URL}`,
      0,
      true
    );

  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const isLoginCall = path === '/api/auth/login';

    if (response.status === 401 && !isLoginCall) {
      token = null;

      if (onUnauthorized) {
        onUnauthorized();
      }
    }

    throw new ApiError(
      data.error || 'Request failed',
      response.status
    );
  }

  return data;
}

// Backend API
export const api = {

  // LOGIN
  // Role is optional. Pass it explicitly when needed.
  login: async (name, password, role) => {
    const payload = {
      name,
      password
    };

    if (role) {
      payload.role = role;
    }

    const data = await req(
      'POST',
      '/api/auth/login',
      payload
    );

    token = data.token;

    return data.user;
  },

  // CHANGE PASSWORD
  changePassword: (oldPassword, newPassword) =>
    req('POST', '/api/auth/change-password', {
      oldPassword,
      newPassword
    }),

  // GET APPLICATION STATE
  state: () =>
    req('GET', '/api/state'),

  // UPDATE CASE STATUS
  setStatus: (key, status) =>
    req('PATCH', `/api/cases/${key}/status`, {
      status
    }),

  // UPLOAD DOCUMENT
  upload: (key, i, file) =>
    req('POST', `/api/cases/${key}/docs/${i}/upload`, {
      file
    }),

  // REVIEW DOCUMENT
  review: (key, i, approve, note) =>
    req('POST', `/api/cases/${key}/docs/${i}/review`, {
      approve,
      note
    }),

  // ADD APPOINTMENT SLOT
  addSlot: (consultant, date, time) =>
    req('POST', '/api/slots', {
      consultant,
      date,
      time
    }),

  // DELETE APPOINTMENT SLOT
  delSlot: (id) =>
    req('DELETE', `/api/slots/${id}`),

  // BOOK APPOINTMENT
  book: (id, by) =>
    req('POST', `/api/slots/${id}/book`, {
      by
    }),

  // CANCEL APPOINTMENT
  cancel: (id, by) =>
    req('POST', `/api/slots/${id}/cancel`, {
      by
    })
};
