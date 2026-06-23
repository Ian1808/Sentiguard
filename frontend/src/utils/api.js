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

// CSRF protection (double-submit cookie pattern): the backend sets a
// JS-readable `csrf_token` cookie; we read it ourselves and attach it as
// a header on every request. (axios's built-in xsrfCookieName/
// xsrfHeaderName/withXSRFToken config turned out unreliable for this
// specific cross-origin Vercel<->Render setup in practice — this manual
// interceptor is deterministic and doesn't depend on axios's internal
// same-origin detection working a particular way.)
function getCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

axios.interceptors.request.use(config => {
  const token = getCookie("csrf_token");
  if (token) {
    config.headers = config.headers || {};
    config.headers["X-CSRF-Token"] = token;
  }
  return config;
});

export { API };
