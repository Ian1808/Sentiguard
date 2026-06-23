import axios from "axios";

/**
 * SentiGuard API URL helper.
 *
 * Now that the frontend (Vercel) and backend (Railway/Render) are deployed
 * separately, the backend is never on the same origin — always use the
 * REACT_APP_API_URL env var.
 *
 * Local dev:  set REACT_APP_API_URL=http://localhost:5000 in frontend/.env
 * Vercel:     set REACT_APP_API_URL=https://your-backend.up.railway.app
 *             in Project Settings -> Environment Variables
 */
const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

// Cross-origin now (Vercel <-> Railway/Render), so the session cookie
// won't be sent unless every request explicitly opts in.
axios.defaults.withCredentials = true;

// CSRF protection (double-submit pattern): the backend issues a
// session-bound token. We CANNOT read it via document.cookie — the
// frontend (Vercel) and backend (Render) are on different domains, and
// a cookie set by a cross-origin response is stored under THAT domain,
// not under the page's own origin. document.cookie only ever exposes
// cookies belonging to the current document's domain, so the old
// "read the csrf cookie ourselves" approach silently returned null on
// every request once frontend/backend were split onto separate
// domains — which is why CSRF-protected requests were failing.
//
// Fix: the backend hands us the token directly in a JSON response body
// (GET /auth/csrf-token, and also echoed in /auth/user). We hold it in
// memory and attach it ourselves as a header on every request.
let csrfToken = null;

export function setCsrfToken(token) {
  if (token) csrfToken = token;
}

export async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  try {
    const r = await axios.get(`${API}/auth/csrf-token`);
    csrfToken = r.data.csrf_token;
  } catch (_) { /* swallowed — interceptor just won't attach a header yet */ }
  return csrfToken;
}

axios.interceptors.request.use(config => {
  if (csrfToken) {
    config.headers = config.headers || {};
    config.headers["X-CSRF-Token"] = csrfToken;
  }
  return config;
});

export { API };
