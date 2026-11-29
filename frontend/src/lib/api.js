const configuredApiBase = (import.meta.env.VITE_API_BASE || "").trim();
const API_BASE = (configuredApiBase || (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "")).replace(/\/+$/, "");

export function getToken() { return localStorage.getItem("sangath_token"); }
export function setToken(token) { localStorage.setItem("sangath_token", token); }
export function clearToken() { localStorage.removeItem("sangath_token"); }

export async function api(path, options = {}) {
  if (!API_BASE) {
    throw new Error("VITE_API_BASE is not configured. Add your deployed FastAPI URL in Vercel Project Settings → Environment Variables and redeploy the frontend.");
  }
  const { workspaceRole, demoRole, timeoutMs = 0, ...requestOptions } = options;
  const headers = { "Content-Type": "application/json", ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (import.meta.env.VITE_WORKSPACE_ENTRY_MODE !== "account") {
    headers["X-Sangath-Workspace-Role"] = workspaceRole || demoRole || localStorage.getItem("sangath_workspace_role") || "leader";
  }
  let response;
  let timeoutId;
  const controller = timeoutMs ? new AbortController() : null;
  if (controller) timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...requestOptions,
      headers,
      ...(controller && !requestOptions.signal ? { signal: controller.signal } : {}),
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`The workspace service did not respond within ${Math.round(timeoutMs / 1000)} seconds. Check the backend health endpoint and try again.`);
    }
    throw new Error("The FastAPI service could not be reached. Check that the backend is deployed, its /health endpoint responds, and CORS allows this Vercel domain.");
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    if (response.status === 401) clearToken();
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }
  return body;
}

export const money = (paise = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(paise || 0) / 100);
export const rupees = (value = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
