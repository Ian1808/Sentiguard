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

export { API };
